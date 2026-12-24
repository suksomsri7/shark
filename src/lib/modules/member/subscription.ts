import { tenantDb } from "@/lib/core/db";
import type { PosPayType } from "@prisma/client";
import * as pos from "@/lib/modules/pos/service";
import { systemForUnit, unitsForSystem } from "@/lib/modules/system/service";
import type { Prisma, SubscriptionStatus } from "@prisma/client";
import { isTransientInfraError } from "@/lib/api/respond";
import { prisma } from "./db";
import { MemberConflictError, MemberNotFoundError } from "./errors";

// Subscription (WO-0027) — สมาชิกรายเดือน/รายปี ในระบบ MEMBER (fitness/สปา/คอร์ส)
// scope: ใช้ tenantDb({ tenantId, systemId }) — inject tenantId+systemId ทุก query (defense-in-depth)
//   MemberPlan/MemberSubscription เป็น system-scoped ใน scope.ts
// cron-ready: expireDue รับ now เป็น argument — ไม่ผูก request context เรียกจาก cron ได้
//
// สถานะ: ACTIVE (กำลังใช้งาน) · EXPIRED (หมดอายุตามรอบ) · CANCELLED (ยกเลิกก่อนกำหนด)

export type Ctx = { tenantId: string; systemId: string };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ── สร้างแพ็กเกจ (แผน) ──
export type CreatePlanInput = { name: string; priceSatang: number; periodDays: number };

export async function createPlan(ctx: Ctx, input: CreatePlanInput): Promise<{ id: string }> {
  const periodDays = Math.round(input.periodDays);
  if (!Number.isFinite(periodDays) || periodDays < 1) {
    throw new Error("รอบของแพ็กเกจต้องอย่างน้อย 1 วัน");
  }
  const name = input.name.trim();
  if (!name) throw new Error("กรุณาระบุชื่อแพ็กเกจ");
  const priceSatang = Math.max(0, Math.round(input.priceSatang));

  const plan = await tenantDb(ctx).memberPlan.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      name,
      priceSatang,
      periodDays,
    },
  });
  return { id: plan.id };
}

// ── รายการแผน (ค่าเริ่มต้น = เฉพาะที่เปิดขาย) ──
export async function listPlans(ctx: Ctx, activeOnly = true) {
  return tenantDb(ctx).memberPlan.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: { createdAt: "desc" },
  });
}

// ── เปิด/ปิดการขายแผน (ไม่กระทบ subscription ที่ออกไปแล้ว) ──
export async function setPlanActive(ctx: Ctx, planId: string, active: boolean): Promise<boolean> {
  const r = await tenantDb(ctx).memberPlan.updateMany({
    where: { id: planId },
    data: { active },
  });
  return r.count > 0;
}

// ── resolve จุดตัดเงิน POS ที่ผูก unit เดียวกับระบบ MEMBER (+ POINT ถ้ามี) ──
// MEMBER เป็น feature system → หา unit ที่ระบบนี้ผูกผ่าน appSystemUnit → หา POS/POINT บน unit นั้น
// (pattern เดียวกับ reward.resolvePointSystemId · ผ่าน system facade = ไม่ใช้ raw prisma ในโมดูล)
// null = ไม่ผูก POS → ร้าน standalone: สมัครได้ ข้ามการเก็บเงิน (เหมือน school/ticket/hotel)
export async function resolvePosForMember(
  ctx: Ctx,
): Promise<{ unitId: string; posSystemId: string; pointSystemId: string | null } | null> {
  const unitIds = await unitsForSystem(ctx.tenantId, ctx.systemId);
  for (const unitId of unitIds) {
    const posSystemId = await systemForUnit(ctx.tenantId, unitId, "POS");
    if (posSystemId) {
      const pointSystemId = await systemForUnit(ctx.tenantId, unitId, "POINT");
      return { unitId, posSystemId, pointSystemId };
    }
  }
  return null;
}

// ── สมัครสมาชิกให้ลูกค้า — endAt = startAt + periodDays ──
// ลูกค้าที่มีแพ็กเกจ ACTIVE อยู่แล้ว สมัครซ้อนไม่ได้ (ต้องรอหมดอายุ/ยกเลิกก่อน)
// เก็บเงินจริง (WO-Wave4-D): plan.priceSatang > 0 + ผูก POS → pos.createSale (chokepoint C-2) ลงบัญชีอัตโนมัติ
export type SubscribeInput = { customerId: string; planId: string; startAt?: Date; payMethod?: PosPayType };

const saleKeyOf = (subId: string) => `subscription-${subId}`;

/** ขั้นที่ 1 — เปิดแถวการสมัคร (ยังไม่เก็บเงิน) · `onSaleOnly` = ไม่รับแพ็กเกจที่ปิดขาย (ทาง API · ฟอร์มเว็บไม่มีให้เลือกอยู่แล้ว) */
async function openSubscription(ctx: Ctx, input: SubscribeInput, onSaleOnly = false) {
  const db = tenantDb(ctx);

  // 1) สร้าง subscription ก่อน (ไม่มี tx เปิดค้าง) — createSale เปิด tx ของตัวเอง จึงเรียกหลังได้ ไม่ nested
  // POS P5.1 ▸ MA6 (F6): ตรวจ ACTIVE + สร้าง ใต้ advisory lock ต่อ (ร้าน, ระบบ, ลูกค้า) ในธุรกรรมเดียว ⇒ กดสองครั้ง/สองเครื่องพร้อมกัน = 1 แพ็กเกจ 1 บิล
  //   (ผู้มาทีหลังรอล็อก แล้วเห็นแถว ACTIVE ที่ commit แล้ว ⇒ โยนข้อความเดิม) · createSale ยังอยู่นอก tx เหมือนเดิม ◂
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${ctx.tenantId}::text || ':subscription-active:' || ${ctx.systemId}::text || ':' || ${input.customerId}::text))) l`;
    const active = await tx.memberSubscription.findFirst({
      where: { customerId: input.customerId, status: "ACTIVE" },
    });
    if (active) throw new MemberConflictError("ลูกค้ารายนี้มีแพ็กเกจที่ยังใช้งานอยู่ ไม่สามารถสมัครซ้อนได้");

    const plan = await tx.memberPlan.findFirst({ where: { id: input.planId } });
    if (!plan) throw new Error("ไม่พบแพ็กเกจที่เลือก");
    if (onSaleOnly && !plan.active) throw new MemberConflictError("แพ็กเกจนี้ปิดขายอยู่ — เปิดขายก่อนแล้วจึงสมัครให้ลูกค้า");

    const startAt = input.startAt ?? new Date();
    const endAt = new Date(startAt.getTime() + plan.periodDays * MS_PER_DAY);
    const row = await tx.memberSubscription.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: input.customerId,
        planId: input.planId,
        status: "ACTIVE",
        startAt,
        endAt,
      },
    });
    return { ...row, plan };
  });
}

/** ขั้นที่ 2 — เก็บค่าสมาชิก */
async function billSubscription(ctx: Ctx, sub: Awaited<ReturnType<typeof openSubscription>>, payMethod: PosPayType | undefined): Promise<void> {
  const plan = sub.plan;
  // 2) เส้นเงิน C-2 — เก็บค่าสมาชิกผ่าน POS (idempotent ต่อ `subscription-<id>`) ถ้ามีราคา + ผูก POS
  //    ไม่ผูก POS = standalone → ข้าม (สมัครได้ ไม่ error) · ฟรี (ราคา 0) → ไม่ออกบิล
  if (plan.priceSatang > 0) {
    const target = await resolvePosForMember(ctx);
    if (target) {
      await pos.createSale({
        tenantId: ctx.tenantId,
        unitId: target.unitId,
        systemId: target.posSystemId,
        pointSystemId: target.pointSystemId ?? undefined,
        memberId: sub.customerId,
        sourceModule: "MEMBER",
        sourceId: sub.id,
        idempotencyKey: saleKeyOf(sub.id),
        lines: [{ name: `ค่าสมาชิก ${plan.name}`, qty: 1, unitPriceSatang: plan.priceSatang }],
        payMethods: [{ type: payMethod ?? "CASH", amountSatang: plan.priceSatang }],
      });
    }
  }
}

export async function subscribe(ctx: Ctx, input: SubscribeInput): Promise<{ id: string }> {
  const sub = await openSubscription(ctx, input);
  await billSubscription(ctx, sub, input.payMethod);
  return { id: sub.id };
}

// ───────────── ทาง API (native M2b) — สองขั้นเดียวกับ `subscribe` + คำตอบที่บอกว่าเก็บเงินจริงหรือไม่ ─────────────

/** บิลค่าสมาชิกของการสมัครหนึ่งครั้ง — ไม่มี = ไม่ได้เก็บเงินผ่าน POS (แพ็กเกจฟรี · ร้านไม่ผูก POS · เก็บไม่สำเร็จ) */
export type SubscriptionBill = { saleId: string; receiptNo: string | null; totalSatang: number; payMethod: PosPayType | null; status: string };

async function billsOf(tenantId: string, subIds: string[]): Promise<Map<string, SubscriptionBill>> {
  if (subIds.length === 0) return new Map();
  const sales = await prisma.posSale.findMany({
    where: { tenantId, idempotencyKey: { in: subIds.map(saleKeyOf) } },
    select: { id: true, receiptNo: true, grandTotalSatang: true, status: true, sourceId: true, payments: { select: { type: true }, take: 1 } },
  });
  return new Map(
    sales.map((s) => [
      s.sourceId ?? "",
      { saleId: s.id, receiptNo: s.receiptNo, totalSatang: s.grandTotalSatang, payMethod: s.payments[0]?.type ?? null, status: s.status },
    ]),
  );
}

/**
 * สมัครผ่าน API — ทางที่สำเร็จเท่าปุ่มเว็บทุกแถว · ต่างเฉพาะเมื่อ **เก็บเงินไม่ผ่าน** (เช่น POS บังคับเปิดกะ):
 * ปุ่มเว็บทิ้งแพ็กเกจ ACTIVE ที่ไม่มีบิลไว้ · ที่นี่ยกเลิกแถวที่เพิ่งเปิด ⇒ ลูกค้าไม่ได้แพ็กเกจฟรี และลองใหม่ได้
 * 🔴 ฐาน/เครือข่ายสะดุดกลางทาง = ไม่รู้ว่าบิล commit แล้วหรือยัง ⇒ ไม่ยกเลิก ปล่อย error ขึ้นไป (REST ตอบ "ไม่รู้ผล" ให้ตรวจก่อนส่งใหม่)
 */
export async function subscribeWithBill(ctx: Ctx, input: SubscribeInput) {
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
    select: { status: true },
  });
  if (!customer) throw new MemberNotFoundError();
  if (customer.status === "MERGED") throw new MemberConflictError("สมาชิกคนนี้ถูกรวมเข้ากับอีกคนแล้ว — สมัครแพ็กเกจให้คนที่เหลืออยู่แทน");

  const sub = await openSubscription(ctx, input, true);
  try {
    await billSubscription(ctx, sub, input.payMethod);
  } catch (e) {
    if (isTransientInfraError(e)) throw e;
    const billed = (await billsOf(ctx.tenantId, [sub.id])).has(sub.id);
    if (!billed) {
      await cancelSubscription(ctx, sub.id);
      throw e;
    }
  }
  const { plan, ...row } = sub;
  return { row, plan, bill: (await billsOf(ctx.tenantId, [sub.id])).get(sub.id) ?? null };
}

export async function getSubscription(ctx: Ctx, subId: string) {
  return tenantDb(ctx).memberSubscription.findFirst({ where: { id: subId } });
}

export type SubscriptionPageOptions = {
  customerId?: string;
  status?: SubscriptionStatus;
  /** จำกัดเฉพาะลูกค้าที่ผู้เรียกมองเห็น (`actorScopeWhere`) — ไม่ส่ง = ทั้งร้าน */
  customerScope?: Prisma.CustomerWhereInput;
  skip: number;
  take: number;
};

/** รายการสมัคร (ลำดับเดียวกับหน้าเว็บ) + แพ็กเกจ + บิล */
export async function listSubscriptionsPage(ctx: Ctx, o: SubscriptionPageOptions) {
  const db = tenantDb(ctx);
  const base: Prisma.MemberSubscriptionWhereInput = {
    ...(o.customerId ? { customerId: o.customerId } : {}),
    ...(o.status ? { status: o.status } : {}),
  };
  let where = base;
  if (o.customerScope) {
    const all = await db.memberSubscription.findMany({ where: base, distinct: ["customerId"], select: { customerId: true } });
    const seen = await prisma.customer.findMany({
      where: { AND: [{ tenantId: ctx.tenantId, memberSystemId: ctx.systemId, id: { in: all.map((x) => x.customerId) } }, o.customerScope] },
      select: { id: true },
    });
    where = { AND: [base, { customerId: { in: seen.map((c) => c.id) } }] };
  }
  const [rows, total] = await Promise.all([
    db.memberSubscription.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: o.skip, take: o.take }),
    db.memberSubscription.count({ where }),
  ]);
  const [plans, bills] = await Promise.all([
    db.memberPlan.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.planId))] } } }),
    billsOf(ctx.tenantId, rows.map((r) => r.id)),
  ]);
  const planOf = new Map(plans.map((p) => [p.id, p]));
  return { rows: rows.map((r) => ({ ...r, plan: planOf.get(r.planId) ?? null, bill: bills.get(r.id) ?? null })), total };
}

// ── ยกเลิกก่อนกำหนด — ACTIVE→CANCELLED + cancelledAt · สถานะอื่น = false (idempotent) ──
export async function cancelSubscription(ctx: Ctx, subId: string): Promise<boolean> {
  const r = await tenantDb(ctx).memberSubscription.updateMany({
    where: { id: subId, status: "ACTIVE" },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  return r.count > 0;
}

// ── มีแพ็กเกจใช้งานอยู่ ณ เวลาที่กำหนดหรือไม่ (ตรวจช่วง start..end จริง ไม่ดูแค่สถานะ) ──
export async function isSubscriptionActive(ctx: Ctx, customerId: string, at: Date = new Date()): Promise<boolean> {
  const sub = await tenantDb(ctx).memberSubscription.findFirst({
    where: {
      customerId,
      status: "ACTIVE",
      startAt: { lte: at },
      endAt: { gte: at },
    },
  });
  return !!sub;
}

// ── หมดอายุตามรอบ — ACTIVE ที่ endAt < now → EXPIRED (คืนจำนวน) · cron-ready idempotent ──
export async function expireDue(ctx: Ctx, now: Date = new Date()): Promise<number> {
  const r = await tenantDb(ctx).memberSubscription.updateMany({
    where: { status: "ACTIVE", endAt: { lt: now } },
    data: { status: "EXPIRED" },
  });
  return r.count;
}

// ── รายการสมัครล่าสุด (สำหรับหน้าจอ) ──
export async function listSubscriptions(ctx: Ctx, take = 50) {
  return tenantDb(ctx).memberSubscription.findMany({
    orderBy: { createdAt: "desc" },
    take,
  });
}
