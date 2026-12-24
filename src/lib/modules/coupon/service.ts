import { prisma } from "@/lib/core/db";
import type { Coupon, Prisma } from "@prisma/client";

// Coupon — โค้ดส่วนลด. scope ตาม systemId (ระบบคูปอง) เหมือน Reward
// validate = read-only เรียกซ้ำได้ · redeem = atomic (รับ tx? ร่วม transaction บิล) · release = คืนสิทธิ์

type TxClient = Prisma.TransactionClient;
type Db = typeof prisma | TxClient;

// ── รหัสเหตุผล (แปลที่ชั้น UI) ──
export type ValidateReason =
  | "NOT_FOUND"
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "WRONG_UNIT"
  | "MIN_SPEND"
  | "LIMIT_REACHED"
  | "MEMBER_REQUIRED"
  | "PER_MEMBER_LIMIT";

export type ValidateOk = {
  ok: true;
  couponId: string;
  code: string;
  name: string;
  discountSatang: number;
};
export type ValidateFail = { ok: false; reason: ValidateReason };
export type ValidateResult = ValidateOk | ValidateFail;

const upper = (s: string) => s.trim().toUpperCase();

// ข้อความไทยของเหตุผลที่คูปองใช้ไม่ได้ — ให้ผู้เรียก (POS) โยน Error ที่คนอ่านออก
const REASON_TH: Record<ValidateReason | "RACE_LOST", string> = {
  NOT_FOUND: "ไม่พบคูปองนี้",
  INACTIVE: "คูปองถูกปิดใช้งาน",
  NOT_STARTED: "คูปองยังไม่ถึงวันเริ่มใช้",
  EXPIRED: "คูปองหมดอายุแล้ว",
  WRONG_UNIT: "คูปองนี้ใช้กับสาขานี้ไม่ได้",
  MIN_SPEND: "ยอดซื้อไม่ถึงขั้นต่ำของคูปอง",
  LIMIT_REACHED: "คูปองถูกใช้ครบสิทธิ์แล้ว",
  MEMBER_REQUIRED: "คูปองนี้ต้องเป็นสมาชิกจึงใช้ได้",
  PER_MEMBER_LIMIT: "คุณใช้คูปองนี้ครบสิทธิ์ต่อคนแล้ว",
  RACE_LOST: "คูปองถูกใช้ครบสิทธิ์แล้ว",
};
export function couponReasonText(reason: ValidateReason | "RACE_LOST"): string {
  return REASON_TH[reason] ?? "คูปองใช้ไม่ได้";
}

// คำนวณส่วนลดจากคูปอง + ยอดเงิน (satang) — คืน Int เสมอ ปัดลง ไม่เกินยอดบิล
export function computeDiscount(coupon: Coupon, amountSatang: number): number {
  if (amountSatang <= 0) return 0;
  let d = 0;
  if (coupon.type === "PERCENT") {
    const pct = coupon.percent ?? 0;
    d = Math.floor((amountSatang * pct) / 100); // ปัดลง เข้าทางลูกค้า
    if (coupon.maxDiscountSatang != null) d = Math.min(d, coupon.maxDiscountSatang);
  } else {
    d = coupon.valueSatang ?? 0;
  }
  return Math.max(0, Math.min(d, amountSatang));
}

// ── CRUD ──
export async function listCoupons(tenantId: string, systemId: string, activeOnly = false) {
  return prisma.coupon.findMany({
    where: { tenantId, systemId, ...(activeOnly ? { active: true } : {}) },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });
}

export async function getCoupon(tenantId: string, systemId: string, couponId: string) {
  return prisma.coupon.findFirst({ where: { id: couponId, tenantId, systemId } });
}

// ── ทางเข้า REST ของระบบคูปองเอง (`/api/v1/coupon` · native M2b) — เพิ่มอย่างเดียว ──

/** systemId นี้เป็นระบบคูปองของร้านนี้จริงไหม (ทุก op ถามก่อนแตะแถว — id ของร้านอื่น/ระบบชนิดอื่น = ไม่ใช่) */
export async function isCouponSystem(tenantId: string, systemId: string): Promise<boolean> {
  return (await prisma.appSystem.count({ where: { id: systemId, tenantId, type: "COUPON" } })) > 0;
}

/** สาขาทุกตัวในรายการเป็นของร้านนี้ไหม */
export async function unitsBelongToShop(tenantId: string, unitIds: readonly string[]): Promise<boolean> {
  const ids = [...new Set(unitIds)];
  return ids.length === 0 || (await prisma.businessUnit.count({ where: { tenantId, id: { in: ids } } })) === ids.length;
}

/**
 * รายการคูปองแบบแบ่งหน้า — ลำดับเดียวกับ `listCoupons` (หน้าเว็บ)
 * 🔴 `includePersonal: false` = ตัดโค้ดเฉพาะคนออก แล้วบอกแค่ **จำนวน** ที่ซ่อน — นับโดยไม่ผ่าน `q` ไม่งั้นเดาโค้ดทีละตัวจากตัวนับได้
 */
export async function listCouponsPage(
  tenantId: string,
  systemId: string,
  o: { activeOnly?: boolean; q?: string; includePersonal: boolean; skip: number; take: number },
): Promise<{ rows: Coupon[]; total: number; hiddenPersonal: number }> {
  const scope: Prisma.CouponWhereInput = { tenantId, systemId, ...(o.activeOnly ? { active: true } : {}) };
  const where: Prisma.CouponWhereInput = {
    ...scope,
    ...(o.includePersonal ? {} : { perMemberCode: false }),
    ...(o.q ? { OR: [{ code: { contains: upper(o.q) } }, { name: { contains: o.q, mode: "insensitive" } }] } : {}),
  };
  const [rows, total, hiddenPersonal] = await Promise.all([
    prisma.coupon.findMany({ where, orderBy: [{ active: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip: o.skip, take: o.take }),
    prisma.coupon.count({ where }),
    o.includePersonal ? 0 : prisma.coupon.count({ where: { ...scope, perMemberCode: true } }),
  ]);
  return { rows, total, hiddenPersonal };
}

export type CreateCouponInput = {
  tenantId: string;
  systemId: string;
  code: string;
  name: string;
  type: "PERCENT" | "FIXED";
  percent?: number | null;
  valueSatang?: number | null;
  minSpendSatang?: number | null;
  maxDiscountSatang?: number | null;
  usageLimit?: number | null;
  perMemberLimit?: number | null;
  applicableUnitIds?: string[];
  startAt?: Date | null;
  endAt?: Date | null;
};

export async function createCoupon(
  input: CreateCouponInput,
): Promise<{ ok: true; couponId: string } | { ok: false; reason: string }> {
  const code = upper(input.code);
  if (code.length < 3) return { ok: false, reason: "โค้ดสั้นเกินไป (อย่างน้อย 3 ตัว)" };
  if (!/^[A-Z0-9_-]+$/.test(code)) return { ok: false, reason: "โค้ดใช้ได้เฉพาะ A-Z 0-9 - _" };
  if (input.type === "PERCENT") {
    const p = input.percent ?? 0;
    if (p < 1 || p > 100) return { ok: false, reason: "เปอร์เซ็นต์ต้องอยู่ระหว่าง 1-100" };
  } else if ((input.valueSatang ?? 0) <= 0) {
    return { ok: false, reason: "มูลค่าส่วนลดต้องมากกว่า 0" };
  }
  // กันโค้ดซ้ำใน systemId
  const dup = await prisma.coupon.findFirst({
    where: { systemId: input.systemId, code },
    select: { id: true },
  });
  if (dup) return { ok: false, reason: "มีโค้ดนี้อยู่แล้วในระบบคูปองนี้" };

  const c = await prisma.coupon.create({
    data: {
      tenantId: input.tenantId,
      systemId: input.systemId,
      code,
      name: input.name.trim(),
      type: input.type,
      percent: input.type === "PERCENT" ? (input.percent ?? null) : null,
      valueSatang: input.type === "FIXED" ? (input.valueSatang ?? null) : null,
      minSpendSatang: input.minSpendSatang ?? null,
      maxDiscountSatang: input.type === "PERCENT" ? (input.maxDiscountSatang ?? null) : null,
      usageLimit: input.usageLimit ?? null,
      perMemberLimit: input.perMemberLimit ?? null,
      applicableUnitIds: input.applicableUnitIds ?? [],
      startAt: input.startAt ?? null,
      endAt: input.endAt ?? null,
    },
  });
  return { ok: true, couponId: c.id };
}

export async function toggleCoupon(tenantId: string, systemId: string, couponId: string) {
  const c = await prisma.coupon.findFirst({ where: { id: couponId, tenantId, systemId } });
  if (!c) return;
  await prisma.coupon.update({ where: { id: c.id }, data: { active: !c.active } });
}

// ── M2.10 (REST ระบบสมาชิก) — แก้ไข · ตั้งสถานะตรง ๆ · ออกโค้ดรายคน ──
// 🔴 ทั้งสามตัวเป็นของใหม่ที่ **เพิ่มเข้ามาอย่างเดียว** ไม่แตะทางเดินเดิมของ POS/หน้าจัดการคูปอง

export type UpdateCouponInput = Partial<Omit<CreateCouponInput, "tenantId" | "systemId" | "code" | "type">> & {
  active?: boolean;
  saveToWallet?: boolean;
  stackWithVoucher?: boolean;
};

/** แก้ไขคูปอง — ส่งเฉพาะช่องที่จะแก้ · โค้ดกับชนิดเปลี่ยนไม่ได้ (ใบที่แจกออกไปแล้วจะเปลี่ยนความหมาย) */
export async function updateCoupon(
  tenantId: string,
  systemId: string,
  couponId: string,
  patch: UpdateCouponInput,
): Promise<{ ok: true; couponId: string } | { ok: false; reason: string }> {
  const c = await prisma.coupon.findFirst({ where: { id: couponId, tenantId, systemId } });
  if (!c) return { ok: false, reason: "ไม่พบคูปองนี้" };
  if (c.type === "PERCENT" && patch.percent !== undefined && patch.percent !== null) {
    if (patch.percent < 1 || patch.percent > 100) return { ok: false, reason: "เปอร์เซ็นต์ต้องอยู่ระหว่าง 1-100" };
  }
  if (c.type === "FIXED" && patch.valueSatang !== undefined && patch.valueSatang !== null && patch.valueSatang <= 0) {
    return { ok: false, reason: "มูลค่าส่วนลดต้องมากกว่า 0" };
  }
  const data: Prisma.CouponUpdateInput = {};
  if (patch.name !== undefined) data.name = patch.name.trim();
  if (patch.percent !== undefined && c.type === "PERCENT") data.percent = patch.percent;
  if (patch.valueSatang !== undefined && c.type === "FIXED") data.valueSatang = patch.valueSatang;
  if (patch.minSpendSatang !== undefined) data.minSpendSatang = patch.minSpendSatang;
  if (patch.maxDiscountSatang !== undefined && c.type === "PERCENT") data.maxDiscountSatang = patch.maxDiscountSatang;
  if (patch.usageLimit !== undefined) data.usageLimit = patch.usageLimit;
  if (patch.perMemberLimit !== undefined) data.perMemberLimit = patch.perMemberLimit;
  if (patch.applicableUnitIds !== undefined) data.applicableUnitIds = patch.applicableUnitIds;
  if (patch.startAt !== undefined) data.startAt = patch.startAt;
  if (patch.endAt !== undefined) data.endAt = patch.endAt;
  if (patch.active !== undefined) data.active = patch.active;
  if (patch.saveToWallet !== undefined) data.saveToWallet = patch.saveToWallet;
  if (patch.stackWithVoucher !== undefined) data.stackWithVoucher = patch.stackWithVoucher;
  await prisma.coupon.update({ where: { id: c.id }, data });
  return { ok: true, couponId: c.id };
}

/** ตั้งสถานะเปิด/ปิดตรง ๆ (ต่างจาก `toggleCoupon` ที่สลับค่า — API ต้องสั่งผลลัพธ์ได้ ไม่ใช่สลับมั่ว) */
export async function setCouponActive(
  tenantId: string,
  systemId: string,
  couponId: string,
  active: boolean,
): Promise<{ ok: true; active: boolean } | { ok: false; reason: string }> {
  const c = await prisma.coupon.findFirst({ where: { id: couponId, tenantId, systemId } });
  if (!c) return { ok: false, reason: "ไม่พบคูปองนี้" };
  await prisma.coupon.update({ where: { id: c.id }, data: { active } });
  return { ok: true, active };
}

export type PerMemberCodeRow = { customerId: string; couponId: string; code: string };

/**
 * ออก "โค้ดเฉพาะคน" จากคูปองต้นแบบ 1 ใบ — สมาชิก 1 คนได้ 1 โค้ดที่ใช้ได้ครั้งเดียว
 *
 * 🔴 ทำไมเป็นคูปองใบใหม่ ไม่ใช่แถวผูกเจ้าของ: ตาราง `Coupon` ยังไม่มีคอลัมน์เจ้าของ และใบนี้ห้ามมี
 *    migration ⇒ วิธีที่ตรงไปตรงมาที่สุดคือโคลนกติกาทั้งชุดแล้วตั้งโค้ดใหม่ต่อคน (`perMemberCode`)
 * 🔴 ใบที่โคลนออกมาตั้ง `saveToWallet: false` เสมอ: กระเป๋าสิทธิ์ของ M2.7 ยังอ่าน "คูปองที่เปิดใช้อยู่
 *    ทั้งระบบ" (ไม่ผูกรายคน) ⇒ ถ้าปล่อย true โค้ดส่วนตัวของคนหนึ่งจะไปโผล่ในกระเป๋าของทุกคน
 *    ผู้เรียกเป็นคนส่งโค้ดถึงเจ้าของเอง (คำตอบบอกว่าโค้ดไหนของใคร)
 */
export async function issuePerMemberCodes(input: {
  tenantId: string;
  systemId: string;
  couponId: string;
  customerIds: string[];
  usageLimit?: number;
  startAt?: Date | null;
  endAt?: Date | null;
}): Promise<{ ok: true; issued: number; coupons: PerMemberCodeRow[] } | { ok: false; reason: string }> {
  const base = await prisma.coupon.findFirst({ where: { id: input.couponId, tenantId: input.tenantId, systemId: input.systemId } });
  if (!base) return { ok: false, reason: "ไม่พบคูปองต้นแบบนี้" };
  const ids = [...new Set(input.customerIds.map((s) => s.trim()).filter(Boolean))];
  if (ids.length === 0) return { ok: false, reason: "ยังไม่ได้เลือกสมาชิกที่จะออกโค้ดให้" };

  const rows: PerMemberCodeRow[] = [];
  for (const customerId of ids) {
    // โค้ดต้องเดาไม่ได้ (ใครเดาโค้ดของคนอื่นได้ = ใช้สิทธิ์ของเขาได้) ⇒ สุ่มจริง ไม่ใช่เลขเรียง
    let created: { id: string; code: string } | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const code = `${base.code}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const dup = await prisma.coupon.findFirst({ where: { systemId: input.systemId, code }, select: { id: true } });
      if (dup) continue;
      const c = await prisma.coupon.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          code,
          name: base.name,
          type: base.type,
          percent: base.percent,
          valueSatang: base.valueSatang,
          minSpendSatang: base.minSpendSatang,
          maxDiscountSatang: base.maxDiscountSatang,
          usageLimit: input.usageLimit ?? 1,
          perMemberLimit: 1,
          applicableUnitIds: base.applicableUnitIds,
          startAt: input.startAt === undefined ? base.startAt : input.startAt,
          endAt: input.endAt === undefined ? base.endAt : input.endAt,
          perMemberCode: true,
          saveToWallet: false,
          stackWithVoucher: base.stackWithVoucher,
        },
        select: { id: true, code: true },
      });
      created = c;
    }
    if (!created) return { ok: false, reason: "ออกโค้ดไม่สำเร็จเพราะสุ่มโค้ดชนกันหลายครั้ง — ลองใหม่อีกครั้ง" };
    rows.push({ customerId, couponId: created.id, code: created.code });
  }
  return { ok: true, issued: rows.length, coupons: rows };
}

// ── validate (read-only, เรียกซ้ำได้) ──
export type ValidateInput = {
  code: string;
  tenantId: string;
  systemId: string;
  memberId?: string | null;
  amountSatang: number;
  unitId?: string | null;
};

async function validateWith(db: Db, input: ValidateInput): Promise<ValidateResult> {
  const code = upper(input.code);
  const coupon = await db.coupon.findFirst({
    where: { tenantId: input.tenantId, systemId: input.systemId, code },
  });
  if (!coupon) return { ok: false, reason: "NOT_FOUND" };
  if (!coupon.active) return { ok: false, reason: "INACTIVE" };

  const now = new Date();
  if (coupon.startAt && now < coupon.startAt) return { ok: false, reason: "NOT_STARTED" };
  if (coupon.endAt && now > coupon.endAt) return { ok: false, reason: "EXPIRED" };

  // เฉพาะหน่วยที่กำหนด (ว่าง = ทุกหน่วย) — เช็คเมื่อระบุ unitId มา
  if (coupon.applicableUnitIds.length > 0 && input.unitId) {
    if (!coupon.applicableUnitIds.includes(input.unitId)) return { ok: false, reason: "WRONG_UNIT" };
  }

  if (coupon.minSpendSatang != null && input.amountSatang < coupon.minSpendSatang) {
    return { ok: false, reason: "MIN_SPEND" };
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, reason: "LIMIT_REACHED" };
  }
  if (coupon.perMemberLimit != null) {
    if (!input.memberId) return { ok: false, reason: "MEMBER_REQUIRED" };
    const used = await db.couponRedemption.count({
      where: {
        tenantId: input.tenantId,
        systemId: input.systemId,
        couponId: coupon.id,
        customerId: input.memberId,
        status: { in: ["RESERVED", "REDEEMED"] },
      },
    });
    if (used >= coupon.perMemberLimit) return { ok: false, reason: "PER_MEMBER_LIMIT" };
  }

  const discountSatang = computeDiscount(coupon, input.amountSatang);
  return { ok: true, couponId: coupon.id, code: coupon.code, name: coupon.name, discountSatang };
}

export function validate(input: ValidateInput): Promise<ValidateResult> {
  return validateWith(prisma, input);
}

// ── redeem (atomic) — re-validate + สร้าง redemption + increment usedCount ──
// รับ tx? เพื่อ join transaction ของผู้เรียก (POS createSale) ตาม contract 2.3
export type RedeemInput = ValidateInput & {
  saleId?: string | null;
  refType?: string | null;
  refId?: string | null;
  status?: "RESERVED" | "REDEEMED"; // default REDEEMED
};
export type RedeemResult =
  | { ok: true; redemptionId: string; couponId: string; discountSatang: number }
  | { ok: false; reason: ValidateReason | "RACE_LOST" };

async function redeemWith(db: Db, input: RedeemInput): Promise<RedeemResult> {
  const v = await validateWith(db, input);
  if (!v.ok) return { ok: false, reason: v.reason };

  // conditional increment กันแย่งสิทธิ์ระดับ DB (เทียบ usedCount กับค่า literal ที่อ่านมา)
  const coupon = await db.coupon.findUnique({ where: { id: v.couponId } });
  if (!coupon) return { ok: false, reason: "NOT_FOUND" };
  const guard =
    coupon.usageLimit != null ? { usedCount: { lt: coupon.usageLimit } } : {};
  const bumped = await db.coupon.updateMany({
    where: { id: v.couponId, tenantId: input.tenantId, systemId: input.systemId, active: true, ...guard },
    data: { usedCount: { increment: 1 } },
  });
  if (bumped.count === 0) return { ok: false, reason: "RACE_LOST" };

  const r = await db.couponRedemption.create({
    data: {
      tenantId: input.tenantId,
      systemId: input.systemId,
      couponId: v.couponId,
      customerId: input.memberId ?? null,
      saleId: input.saleId ?? null,
      refType: input.refType ?? null,
      refId: input.refId ?? null,
      discountSatang: v.discountSatang,
      status: input.status ?? "REDEEMED",
    },
  });
  return { ok: true, redemptionId: r.id, couponId: v.couponId, discountSatang: v.discountSatang };
}

export function redeem(input: RedeemInput, tx?: TxClient): Promise<RedeemResult> {
  if (tx) return redeemWith(tx, input);
  return prisma.$transaction((t) => redeemWith(t, input));
}

// ── release — คืนสิทธิ์ (บิล void/ยกเลิก) ──
export type ReleaseInput = {
  tenantId: string;
  systemId: string;
  saleId?: string | null;
  refType?: string | null;
  refId?: string | null;
  redemptionId?: string | null;
  reason?: string;
};

async function releaseWith(db: Db, input: ReleaseInput): Promise<{ released: number }> {
  const where: Prisma.CouponRedemptionWhereInput = {
    tenantId: input.tenantId,
    systemId: input.systemId,
    status: { in: ["RESERVED", "REDEEMED"] },
  };
  if (input.redemptionId) where.id = input.redemptionId;
  else if (input.saleId) where.saleId = input.saleId;
  else if (input.refType && input.refId) {
    where.refType = input.refType;
    where.refId = input.refId;
  } else return { released: 0 };

  const rows = await db.couponRedemption.findMany({ where });
  let released = 0;
  for (const row of rows) {
    await db.couponRedemption.update({ where: { id: row.id }, data: { status: "RELEASED" } });
    await db.coupon.updateMany({
      where: { id: row.couponId, usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
    released++;
  }
  return { released };
}

export function release(input: ReleaseInput, tx?: TxClient): Promise<{ released: number }> {
  if (tx) return releaseWith(tx, input);
  return prisma.$transaction((t) => releaseWith(t, input));
}

// ── redemptions (สำหรับ UI/รายงาน) ──
export async function listRedemptions(tenantId: string, systemId: string, take = 30) {
  return prisma.couponRedemption.findMany({
    where: { tenantId, systemId },
    orderBy: { createdAt: "desc" },
    take,
  });
}
