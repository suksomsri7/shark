// lots.ts — ล็อตแต้ม: ได้แต้ม (earnWithLot) · ใช้แต้มแบบ FIFO (burnFifo) · กลับรายการ (reverseWithLots)
//            · หมดอายุ (expireDue) · ใกล้หมดอายุ + แจ้งเตือน (expiringSoon / notifyExpiring)
//
// WO M2.1 · พิมพ์เขียว docs/modules/06-member-v2.md §4.3 §5.5 §7.1 §7.5 §11.4
//
// กติกาประจำไฟล์
//   • ctx = { tenantId, systemId (= ระบบแต้ม), memberSystemId?, actorUserId? }
//   • prisma ดิบผ่าน `./internal` (ซึ่งผ่าน `./db`) เท่านั้น — จุดเดียวของโมดูล (fitness F5.1)
//   • ข้ามโมดูลผ่าน facade เท่านั้น: `@/lib/modules/member` (สิทธิ์ระดับ "แต้มไม่มีวันหมดอายุ")
//   • ทุกฟังก์ชันที่เขียนเงิน/แต้ม ต้อง idempotent ผ่าน `idempotencyKey` — ยิงซ้ำไม่เบิ้ล
//
// 🔴 ทำไม "ล็อต" ไม่ใช่ยอดก้อนเดียว: §11.4 บังคับว่า BURN ต้องตัดล็อตที่หมดอายุเร็วสุดก่อน
//    และ void บิลต้องคืนแต้มกลับ "ล็อตเดิม" (ไม่ใช่ต่ออายุให้ลูกค้าฟรี) ⇒ ต้องรู้ว่าแต้มแต่ละก้อนมาจากไหน
// 🔴 ยอดติดลบยอมได้ (§11.4): void บิลที่ลูกค้าใช้แต้มไปแล้ว → ล็อต remaining ติดลบ · ล็อตถัดไปหักก่อน

import { emitOutbox } from "@/lib/core/outbox";
import { benefitsFor } from "@/lib/modules/member";
import { isUnitScoped, type MemberActor } from "@/lib/modules/member/access";
import { MemberNotFoundError } from "@/lib/modules/member/errors";
import { mayHandleValues } from "@/lib/modules/member/visibility";
import {
  addMonths,
  balanceIn,
  endOfBkkYear,
  getSettings,
  pointError,
  PointShortError,
  prisma,
  readSettings,
  withTx,
  writeLedger,
  type Client,
  type PointCtx,
} from "./internal";

export type { PointCtx };

const DAY_MS = 24 * 60 * 60 * 1000;
/** ล็อตที่คืนจากการ void บิล แต่ล็อตต้นทางหมดอายุไปแล้ว → ให้ล็อตใหม่อายุเท่านี้ (§11.4) */
const RESTORE_LOT_DAYS = 30;
/** ขนาดชุดของ cron หมดอายุ (§12: 100,000 ล็อต ≤ 5 นาที · batch 1000) */
const EXPIRE_BATCH = 1000;

export type EarnBreakdownRow = { kind: string; ruleId?: string | null; points: number; note?: string };

export type EarnWithLotInput = {
  customerId: string;
  points: number;
  refType: string;
  refId: string;
  idempotencyKey: string;
  unitId?: string | null;
  ruleId?: string | null;
  multiplier?: number | null;
  breakdown?: EarnBreakdownRow[];
  /** ระบุวันหมดอายุเอง (M2.2 ปรับ/แจกแต้มมือ) — ไม่ส่ง = คิดจากการตั้งค่า/ระดับของสมาชิก */
  expiresAt?: Date | null;
  reason?: string;
};

export type EarnWithLotResult = { ledgerId: string; lotId: string; expiresAt: Date | null; balance: number };

export type BurnFifoInput = {
  customerId: string;
  points: number;
  refType: string;
  refId: string;
  idempotencyKey: string;
  unitId?: string | null;
  reason?: string;
};

export type LotUse = { lotId: string; points: number };
export type BurnFifoResult = { ledgerId: string; lotsUsed: LotUse[]; balance: number };

export type ExpiringLot = { customerId: string; lotId: string; points: number; expiresAt: Date; daysLeft: number };

type CustomerRow = { id: string; memberSystemId: string | null; tierDefId: string | null };

async function findCustomer(client: Client, ctx: PointCtx, customerId: string): Promise<CustomerRow> {
  const row = await client.customer.findFirst({
    where: { id: customerId, tenantId: ctx.tenantId },
    select: { id: true, memberSystemId: true, tierDefId: true },
  });
  if (!row) throw pointError("ไม่พบสมาชิกคนนี้ในร้านนี้ — ตรวจว่าเลือกสมาชิกถูกคนแล้วหรือยัง");
  return row;
}

/**
 * ระดับของสมาชิกให้สิทธิ์ "แต้มไม่มีวันหมดอายุ" ไหม (TierBenefitType.NO_POINT_EXPIRY)
 * อ่านผ่าน facade `member` เท่านั้น (fitness F2 เส้น point→member) — ไม่ล้วงตารางระดับเอง
 */
async function hasNoExpiryBenefit(ctx: PointCtx, customer: CustomerRow): Promise<boolean> {
  const memberSystemId = ctx.memberSystemId ?? customer.memberSystemId;
  if (!memberSystemId) return false;
  try {
    const benefits = await benefitsFor({ tenantId: ctx.tenantId, systemId: memberSystemId, actorUserId: null }, customer.id);
    return benefits.noPointExpiry === true;
  } catch {
    // สมาชิกอยู่คนละระบบ/ยังไม่มีระดับ → ถือว่าไม่มีสิทธิ์ยกเว้น (ไม่ทำให้การให้แต้มล้ม)
    return false;
  }
}

/** วันหมดอายุของล็อตใหม่ ตาม settings + สิทธิ์ระดับ (§5.5) */
async function resolveExpiry(
  ctx: PointCtx,
  customer: CustomerRow,
  settings: { expiryMode: "MONTHS" | "END_OF_YEAR" | "NEVER"; expiryMonths: number },
  earnedAt: Date,
  explicit: Date | null | undefined,
): Promise<Date | null> {
  if (explicit !== undefined) return explicit;
  if (await hasNoExpiryBenefit(ctx, customer)) return null;
  if (settings.expiryMode === "NEVER") return null;
  if (settings.expiryMode === "END_OF_YEAR") return endOfBkkYear(earnedAt);
  return addMonths(earnedAt, settings.expiryMonths);
}

/** วันหมดอายุที่ล็อตใหม่ของสมาชิกคนนี้จะได้ถ้าให้แต้มตอนนี้ — ผู้เรียกที่ถือ tx คิดไว้ก่อน (ตัวคิดอ่านสิทธิ์ระดับผ่านอีก connection) */
export async function lotExpiryFor(ctx: PointCtx, customerId: string): Promise<Date | null> {
  const [customer, settings] = await Promise.all([findCustomer(prisma, ctx, customerId), getSettings(prisma, ctx.tenantId)]);
  return resolveExpiry(ctx, customer, settings, new Date(), undefined);
}

// ───────────────────────── ได้แต้ม ─────────────────────────

/**
 * ให้แต้ม 1 ครั้ง = ledger EARN 1 แถว + PointLot 1 ใบ (ผูกกันสองทาง)
 * ผู้เรียกเป็นคนคิดจำนวนแต้มมาแล้ว (computeEarn ของ `rules.ts`) — ที่นี่ไม่คิดแต้มซ้ำ
 */
export async function earnWithLot(
  ctx: PointCtx,
  input: EarnWithLotInput,
  client: Client = prisma,
): Promise<EarnWithLotResult> {
  if (!Number.isInteger(input.points) || input.points <= 0) {
    throw pointError("จำนวนแต้มที่จะให้ต้องเป็นจำนวนเต็มมากกว่า 0");
  }
  const customer = await findCustomer(client, ctx, input.customerId);

  // ยิงซ้ำคีย์เดิม → คืนล็อต/รายการเดิม (ตรวจก่อนเปิด tx เพื่อไม่ถือล็อกฐานข้อมูลโดยเปล่าประโยชน์)
  const existing = await client.pointLedger.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: input.idempotencyKey } },
  });
  if (existing?.lotId) {
    return {
      ledgerId: existing.id,
      lotId: existing.lotId,
      expiresAt: existing.expiresAt,
      balance: await balanceIn(client, ctx.systemId, input.customerId),
    };
  }

  const settings = await getSettings(client, ctx.tenantId);
  const earnedAt = new Date();
  const expiresAt = await resolveExpiry(ctx, customer, settings, earnedAt, input.expiresAt);

  return withTx(client, async (tx) => {
    const led = await writeLedger(tx, {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      customerId: input.customerId,
      unitId: input.unitId ?? null,
      delta: input.points,
      type: "EARN",
      reason: input.reason ?? "สะสมแต้ม",
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
      expiresAt,
      multiplier: input.multiplier ?? null,
      ruleId: input.ruleId ?? null,
      ...(input.breakdown ? { data: { breakdown: input.breakdown } } : {}),
    });
    if (led.duplicated) {
      const row = await tx.pointLedger.findUnique({ where: { id: led.ledgerId } });
      if (row?.lotId) return { ledgerId: row.id, lotId: row.lotId, expiresAt: row.expiresAt, balance: led.balance };
    }
    const lot = await tx.pointLot.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: input.customerId,
        ledgerId: led.ledgerId,
        points: input.points,
        remaining: input.points,
        earnedAt,
        expiresAt,
      },
    });
    await tx.pointLedger.update({ where: { id: led.ledgerId }, data: { lotId: lot.id } });
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      type: "point.earned",
      idempotencyKey: `point.earned:${led.ledgerId}`,
      systemId: ctx.systemId,
      unitId: input.unitId ?? null,
      payload: {
        customerId: input.customerId,
        points: input.points,
        lotId: lot.id,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        refType: input.refType,
        refId: input.refId,
      },
    });
    return { ledgerId: led.ledgerId, lotId: lot.id, expiresAt, balance: led.balance };
  });
}

// ───────────────────────── ใช้แต้ม (FIFO) ─────────────────────────

/** อ่านว่ารายการ BURN นี้ไปตัดล็อตไหนบ้าง (`PointLedger.data.lots`) — รูปเก่า/ว่าง = คืนลิสต์เปล่า */
export function usesOf(data: unknown): LotUse[] {
  if (!data || typeof data !== "object") return [];
  const lots = (data as { lots?: unknown }).lots;
  if (!Array.isArray(lots)) return [];
  const out: LotUse[] = [];
  for (const row of lots) {
    if (!row || typeof row !== "object") continue;
    const lotId = (row as { lotId?: unknown }).lotId;
    const points = (row as { points?: unknown }).points;
    if (typeof lotId === "string" && typeof points === "number") out.push({ lotId, points });
  }
  return out;
}

/**
 * ตัดแต้มโดยกินล็อตที่ **หมดอายุเร็วที่สุดก่อน** (ล็อตที่ไม่มีวันหมดอายุอยู่ท้ายสุด)
 * เก็บว่าไปกินล็อตไหนเท่าไรไว้ใน `PointLedger.data.lots` — ตอน void บิลจะได้คืนกลับที่เดิมได้
 */
export async function burnFifo(ctx: PointCtx, input: BurnFifoInput, client: Client = prisma): Promise<BurnFifoResult> {
  if (!Number.isInteger(input.points) || input.points <= 0) {
    throw pointError("จำนวนแต้มที่จะใช้ต้องเป็นจำนวนเต็มมากกว่า 0");
  }
  const existing = await client.pointLedger.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: input.idempotencyKey } },
  });
  if (existing) {
    return {
      ledgerId: existing.id,
      lotsUsed: usesOf(existing.data),
      balance: await balanceIn(client, ctx.systemId, input.customerId),
    };
  }

  return withTx(client, async (tx) => {
    // 🔴 AUDIT M9: "อ่านยอด → ค่อยหัก" ไม่ atomic — สองคำขอที่เข้าพร้อมกันอ่านยอดเดียวกันแล้วหักทั้งคู่
    //    ⇒ ให้ฐานข้อมูลตัดสินในคำสั่งเดียว: updateMany + เงื่อนไข `balance >= points`
    //    (คำสั่งนี้ล็อกแถวยอด และตรวจเงื่อนไขใหม่หลังคู่แข่ง commit ⇒ ผู้แพ้ได้ 0 แถว ไม่มีทางติดลบ)
    const claimed = await tx.pointBalance.updateMany({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, customerId: input.customerId, balance: { gte: input.points } },
      data: { balance: { decrement: input.points } },
    });
    if (claimed.count !== 1) {
      const current = await balanceIn(tx, ctx.systemId, input.customerId);
      throw new PointShortError(current, input.points);
    }
    // คืนยอดที่เพิ่ง "จอง" ไว้ เพราะตัวเขียน ledger (`writeLedger`) จะหักยอดให้อีกครั้งใน tx เดียวกันนี้
    // (แถวยอดถูกล็อกไว้ตั้งแต่คำสั่งจองจนจบ tx ⇒ ไม่มีคำขออื่นเห็น/แทรกยอดระหว่างกลางได้)
    await tx.pointBalance.update({
      where: { systemId_customerId: { systemId: ctx.systemId, customerId: input.customerId } },
      data: { balance: { increment: input.points } },
    });
    const lots = await tx.pointLot.findMany({
      where: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: input.customerId,
        expiredAt: null,
        remaining: { gt: 0 },
      },
      orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { earnedAt: "asc" }],
    });
    const used: LotUse[] = [];
    let left = input.points;
    for (const lot of lots) {
      if (left <= 0) break;
      const take = Math.min(lot.remaining, left);
      used.push({ lotId: lot.id, points: take });
      left -= take;
    }
    const led = await writeLedger(tx, {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      customerId: input.customerId,
      unitId: input.unitId ?? null,
      delta: -input.points,
      type: "BURN",
      reason: input.reason ?? "ใช้แต้ม",
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
      data: { lots: used, lotIds: used.map((u) => u.lotId) },
    });
    if (led.duplicated) return { ledgerId: led.ledgerId, lotsUsed: used, balance: led.balance };
    for (const u of used) {
      // 🔴 AUDIT M9: หักล็อตแบบมีเงื่อนไขในคำสั่งเดียวเช่นกัน — ล็อตห้ามติดลบจากการแย่งกันแลก
      //    (การคืนแต้มตอน void ยังหักติดลบได้ตามกติกา §11.4 — คนละเส้นทาง ดู reverseWithLots)
      const cut = await tx.pointLot.updateMany({
        where: { id: u.lotId, remaining: { gte: u.points } },
        data: { remaining: { decrement: u.points } },
      });
      if (cut.count !== 1) {
        // ล็อตถูกตัด/หมดอายุไปก่อนโดยคำสั่งอื่นที่เพิ่ง commit ⇒ ถอยทั้งรายการ (tx rollback) แล้วบอกเป็นภาษาคน
        const current = (await balanceIn(tx, ctx.systemId, input.customerId)) + input.points; // +คืนยอดที่ tx นี้หักไปแล้ว
        throw new PointShortError(current, input.points);
      }
    }
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      type: "point.burned",
      idempotencyKey: `point.burned:${led.ledgerId}`,
      systemId: ctx.systemId,
      unitId: input.unitId ?? null,
      payload: {
        customerId: input.customerId,
        points: input.points,
        lotIds: used.map((u) => u.lotId),
        refType: input.refType,
        refId: input.refId,
      },
    });
    return { ledgerId: led.ledgerId, lotsUsed: used, balance: led.balance };
  });
}

// ───────────────────────── กลับรายการ (void บิล) ─────────────────────────

export type ReverseInput = { refType: string; refId: string; idempotencyKey: string; reason?: string };

/**
 * กลับรายการแต้มของเอกสารโดย "คน" (REST `points.reverse`) — งานอัตโนมัติ/ยกเลิกบิลเรียก `reverseWithLots` ตรง
 * รอบ 16: คนที่จำกัดสาขาทำได้เมื่อสมาชิก **ทุกคน** ในเอกสารสังกัดสาขาที่ดูแล · นอกนั้น = ไม่พบ เหมือนเอกสารที่ไม่มีรายการแต้ม
 */
export async function reverseDocumentAs(ctx: PointCtx, actor: MemberActor, input: ReverseInput): Promise<{ reversed: number }> {
  if (isUnitScoped(actor)) {
    const rows = await prisma.pointLedger.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, refType: input.refType, refId: input.refId, type: { in: ["EARN", "BURN"] } }, select: { customerId: true } });
    const may = await mayHandleValues({ tenantId: ctx.tenantId, systemId: ctx.memberSystemId ?? "" }, actor, rows);
    if (rows.length === 0 || may.includes(false)) throw new MemberNotFoundError("ไม่พบรายการแต้มของเอกสารนี้ — ตรวจเลขเอกสารอีกครั้ง");
  }
  return reverseWithLots(ctx, input);
}

/**
 * กลับรายการแต้มทั้งหมดของ ref หนึ่ง (void บิล) โดย **คืนเข้าล็อตเดิม** (§11.4)
 *   • กลับ BURN → คืน remaining เข้าล็อตที่ถูกตัดไป · ล็อตนั้นหมดอายุแล้ว → ล็อตใหม่อายุ 30 วัน
 *   • กลับ EARN → หัก remaining ของล็อตนั้นคืน (ติดลบได้ ถ้าลูกค้าใช้แต้มก้อนนั้นไปแล้ว)
 */
export async function reverseWithLots(
  ctx: PointCtx,
  input: ReverseInput,
  client: Client = prisma,
): Promise<{ reversed: number }> {
  const entries = await client.pointLedger.findMany({
    where: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      refType: input.refType,
      refId: input.refId,
      type: { in: ["EARN", "BURN"] },
    },
    orderBy: { createdAt: "asc" },
  });
  if (entries.length === 0) return { reversed: 0 };

  // 🔴 AUDIT M11: คีย์กันซ้ำต้องผูกกับ "แถว ledger ที่ถูกกลับ" ไม่ใช่ใบเดียวต่อบิล
  //    ของเดิม: เจอแถวคีย์ `<key>` แล้วออกจากฟังก์ชันทันที ⇒ EARN ที่ลงหลังการกลับรายการ
  //    (คิวปิดบิลวิ่งจบทีหลังคิวยกเลิก) ไม่มีวันถูกกลับ — ลูกค้าเหลือแต้มของบิลที่ยกเลิกไปแล้ว
  //    ตอนนี้วนทุกแถวทุกครั้ง แล้วให้ `writeLedger` กันซ้ำเป็นราย ๆ ไป
  //    รูปคีย์เดิม (`<key>` · `<key>:<ลำดับ>`) ยังนับว่า "กลับไปแล้ว" — ข้อมูลเก่าห้ามถูกกลับซ้ำ
  const legacyKeys = entries.map((_, i) => (i === 0 ? input.idempotencyKey : `${input.idempotencyKey}:${i}`));
  const legacyDone = new Set(
    (
      await client.pointLedger.findMany({
        where: { tenantId: ctx.tenantId, idempotencyKey: { in: legacyKeys } },
        select: { idempotencyKey: true },
      })
    ).map((r) => r.idempotencyKey),
  );

  const now = new Date();
  return withTx(client, async (tx) => {
    // POS P1.8 ▸ เรียงคิวกับ reversePartialEarn ของ ref เดียวกัน (คืนเงินบางส่วน/ทั้งบิลพร้อมกัน) ◂
    await lockPartialRef(tx, ctx.tenantId, input.refType, input.refId);
    let reversed = 0;
    for (const [i, entry] of entries.entries()) {
      if (legacyDone.has(legacyKeys[i] as string)) continue; // กลับไปแล้วด้วยคีย์รูปเดิม
      const key = `${input.idempotencyKey}:${entry.id}`;
      // POS P1.8 (CD2) ▸ EARN ที่ถูกหักไปบางส่วนแล้ว (คืนเงินบางส่วน · reversePartialEarn) → กลับเฉพาะส่วนที่เหลือ ⇒ แต้มของบิลสุทธิ 0 ◂
      const partial = entry.type === "EARN" ? (await reversalsOf(tx, ctx.tenantId, input.refType, input.refId, entry.id)).partial : 0;
      const amount = entry.type === "EARN" ? entry.delta - partial : entry.delta;
      if (entry.type === "EARN" && amount <= 0) continue;
      const led = await writeLedger(tx, {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: entry.customerId,
        unitId: entry.unitId,
        delta: -amount,
        type: "REVERSE",
        reason: input.reason ?? "กลับรายการ",
        refType: input.refType,
        refId: input.refId,
        idempotencyKey: key,
        lotId: entry.type === "EARN" ? entry.lotId : null,
      });
      if (led.duplicated) continue;
      reversed += 1;

      if (entry.type === "EARN") {
        if (entry.lotId) {
          await tx.pointLot.update({ where: { id: entry.lotId }, data: { remaining: { decrement: amount } } });
        }
        continue;
      }
      // BURN → คืนเข้าล็อตเดิมทีละใบ
      for (const use of usesOf(entry.data)) {
        const lot = await tx.pointLot.findUnique({ where: { id: use.lotId } });
        const dead = !lot || lot.expiredAt !== null || (lot.expiresAt !== null && lot.expiresAt.getTime() <= now.getTime());
        if (!dead) {
          await tx.pointLot.update({ where: { id: use.lotId }, data: { remaining: { increment: use.points } } });
          continue;
        }
        await tx.pointLot.create({
          data: {
            tenantId: ctx.tenantId,
            systemId: ctx.systemId,
            customerId: entry.customerId,
            ledgerId: led.ledgerId,
            points: use.points,
            remaining: use.points,
            earnedAt: now,
            expiresAt: new Date(now.getTime() + RESTORE_LOT_DAYS * DAY_MS),
          },
        });
      }
    }
    return { reversed };
  });
}

/** native M5a — แต้มที่คืนกลับไปแล้วจากการยกเลิก ref นี้ (ผลรวม REVERSE ฝั่งบวก) */
export async function refundedPointsOf(ctx: Pick<PointCtx, "tenantId">, ref: { refType: string; refId: string }): Promise<number> {
  const sum = await prisma.pointLedger.aggregate({ where: { tenantId: ctx.tenantId, type: "REVERSE", refType: ref.refType, refId: ref.refId, delta: { gt: 0 } }, _sum: { delta: true } });
  return sum._sum.delta ?? 0;
}

// ───────────────────────── POS P1.8 — คืนเงินบางส่วน (D5: โมดูลแต้มคิดแต้มเอง · POS ส่งแค่ยอดเงิน) ─────────────────────────

/** advisory lock ต่อ (ร้าน, ref) ใน tx — reversePartialEarn กับ reverseWithLots ของบิลเดียวกันวิ่งทีละตัว */
async function lockPartialRef(tx: Client, tenantId: string, refType: string, refId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${`point-reverse|${tenantId}|${refType}|${refId}`}::text))) l`;
}

/**
 * แถว REVERSE ของ ref หนึ่งที่ผูกกับ EARN แถวหนึ่ง (คีย์ลงท้าย `:<earnId>`) แยกเป็น
 *   partial = แต้มที่ถูกหักไปแล้วแบบบางส่วน (data.partialOf = earnId) · whole = มีการกลับทั้งก้อนแล้ว (void/คืนครบ)
 */
async function reversalsOf(tx: Client, tenantId: string, refType: string, refId: string, earnLedgerId: string): Promise<{ partial: number; whole: boolean }> {
  const rows = await tx.pointLedger.findMany({
    where: { tenantId, type: "REVERSE", refType, refId, idempotencyKey: { endsWith: `:${earnLedgerId}` } },
    select: { delta: true, data: true },
  });
  let partial = 0;
  let whole = false;
  for (const r of rows) {
    const d = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : null;
    if (d?.partialOf === earnLedgerId) partial -= r.delta;
    else whole = true;
  }
  return { partial, whole };
}

export type ReversePartialEarnInput = {
  refType: string;
  refId: string;
  /** ยอดเงินที่คืน (สตางค์) */
  amountSatang: number;
  /** ยอดของบิลเดิมทั้งใบ (สตางค์ · CD3 = PosSale.grandTotalSatang) */
  grossSatang: number;
  idempotencyKey: string;
  reason?: string;
};

/**
 * คืนเงินบางส่วน → หักแต้มที่บิลเคยให้ตามสัดส่วนยอดคืน: floor(แต้มที่ได้ × ยอดคืน / ยอดบิล) จากล็อตที่ EARN สร้าง
 *   • ล็อต remaining ติดลบได้ (เหมือนการกลับทั้งก้อน — ลูกค้าใช้แต้มก้อนนั้นไปแล้ว)
 *   • BURN (แต้มที่ใช้แลกส่วนลด) **ไม่คืน** — ส่วนลดถูกเกลี่ยเข้ายอดคืนแล้ว · คืนครบทั้งบิล = reverseWithLots (กลับเฉพาะส่วนที่เหลือ)
 *   • idempotent ต่อ (คีย์, EARN แถวนั้น) · หักรวมไม่เกินแต้มที่ EARN ให้ไว้ (หักบางส่วน + ทั้งก้อนก่อนหน้า)
 */
export async function reversePartialEarn(
  ctx: PointCtx,
  input: ReversePartialEarnInput,
  client: Client = prisma,
): Promise<{ reversed: number; points: number }> {
  const amount = Math.trunc(Number(input.amountSatang));
  const gross = Math.trunc(Number(input.grossSatang));
  if (!Number.isFinite(amount) || !Number.isFinite(gross) || amount <= 0 || gross <= 0) return { reversed: 0, points: 0 };
  const earns = await client.pointLedger.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, refType: input.refType, refId: input.refId, type: "EARN" },
    orderBy: { createdAt: "asc" },
  });
  if (earns.length === 0) return { reversed: 0, points: 0 };
  return withTx(client, async (tx) => {
    await lockPartialRef(tx, ctx.tenantId, input.refType, input.refId);
    let reversed = 0;
    let points = 0;
    for (const e of earns) {
      const key = `${input.idempotencyKey}:${e.id}`;
      // ทั้งก้อนกลับไปแล้ว (void/คืนครบ) = ไม่มีอะไรให้หักอีก
      const prior = await reversalsOf(tx, ctx.tenantId, input.refType, input.refId, e.id);
      if (prior.whole) continue;
      const done = prior.partial;
      const want = Math.floor((e.delta * Math.min(amount, gross)) / gross);
      const pts = Math.min(want, e.delta - done);
      if (pts <= 0) continue;
      const led = await writeLedger(tx, {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: e.customerId,
        unitId: e.unitId,
        delta: -pts,
        type: "REVERSE",
        reason: input.reason ?? "คืนเงินบางส่วน — หักแต้มตามสัดส่วน",
        refType: input.refType,
        refId: input.refId,
        idempotencyKey: key,
        lotId: e.lotId,
        data: { partialOf: e.id, amountSatang: amount, grossSatang: gross },
      });
      if (led.duplicated) continue;
      if (e.lotId) await tx.pointLot.update({ where: { id: e.lotId }, data: { remaining: { decrement: pts } } });
      reversed += 1;
      points += pts;
    }
    return { reversed, points };
  });
}

// ───────────────────────── หมดอายุ ─────────────────────────

/**
 * ตัดล็อตที่ถึงกำหนดหมดอายุ (cron รายวัน) — `ctx` = null คือกวาดทุกร้าน
 * idempotent: ล็อตที่ตัดแล้วมี `expiredAt` ⇒ รอบถัดไปไม่หยิบซ้ำ · คีย์ ledger ผูกกับ lot.id
 */
export async function expireDue(
  ctx: PointCtx | null,
  now: Date = new Date(),
): Promise<{ lots: number; points: number; customers: number }> {
  const scope = ctx ? { tenantId: ctx.tenantId, systemId: ctx.systemId } : {};
  const customers = new Set<string>();
  let lotsDone = 0;
  let pointsDone = 0;

  // วนเป็นชุดจนกว่าจะไม่เหลือ (ห้ามหยิบชุดเดียวแล้วเลิก — บทเรียนคิวตัน)
  for (;;) {
    const batch = await prisma.pointLot.findMany({
      where: { ...scope, expiredAt: null, remaining: { gt: 0 }, expiresAt: { not: null, lte: now } },
      orderBy: { expiresAt: "asc" },
      take: EXPIRE_BATCH,
    });
    if (batch.length === 0) break;
    for (const lot of batch) {
      // ทีละล็อตใน transaction สั้น ๆ — ร้านใหญ่ 100,000 ล็อตต้องไม่ถือล็อกยาว
      await prisma.$transaction(async (tx) => {
        const fresh = await tx.pointLot.findUnique({ where: { id: lot.id } });
        if (!fresh || fresh.expiredAt !== null || fresh.remaining <= 0) return;
        await writeLedger(tx, {
          tenantId: fresh.tenantId,
          systemId: fresh.systemId,
          customerId: fresh.customerId,
          delta: -fresh.remaining,
          type: "EXPIRE",
          reason: "แต้มหมดอายุ",
          refType: "POINT_LOT",
          refId: fresh.id,
          idempotencyKey: `point.expire:${fresh.id}`,
          lotId: fresh.id,
          expiresAt: fresh.expiresAt,
        });
        await tx.pointLot.update({ where: { id: fresh.id }, data: { remaining: 0, expiredAt: now } });
        await emitOutbox(tx, {
          tenantId: fresh.tenantId,
          type: "point.expired",
          idempotencyKey: `point.expired:${fresh.id}`,
          systemId: fresh.systemId,
          payload: {
            customerId: fresh.customerId,
            points: fresh.remaining,
            lotId: fresh.id,
            expiresAt: fresh.expiresAt ? fresh.expiresAt.toISOString() : null,
          },
        });
        lotsDone += 1;
        pointsDone += fresh.remaining;
        customers.add(fresh.customerId);
      });
    }
    if (batch.length < EXPIRE_BATCH) break;
  }
  return { lots: lotsDone, points: pointsDone, customers: customers.size };
}

export type LotRow = { lotId: string; points: number; remaining: number; earnedAt: Date; expiresAt: Date | null };

/**
 * ล็อตที่ยังมีแต้มเหลือของสมาชิกคนหนึ่ง (M2.10 — `GET /members/{id}/points` ของ REST)
 * เรียง "ตัวที่จะถูกใช้ก่อน" ตามกติกา FIFO เดียวกับ `burnFifo` (หมดอายุเร็วสุดก่อน · ไม่มีวันหมดอายุไว้ท้าย)
 * ⇒ ผู้เชื่อมต่อเห็นลำดับเดียวกับที่ระบบจะตัดจริง ไม่ต้องเดาเอง
 */
export async function listLots(ctx: PointCtx, customerId: string): Promise<LotRow[]> {
  const rows = await prisma.pointLot.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, customerId, expiredAt: null, remaining: { gt: 0 } },
    orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { earnedAt: "asc" }],
  });
  return rows.map((l) => ({ lotId: l.id, points: l.points, remaining: l.remaining, earnedAt: l.earnedAt, expiresAt: l.expiresAt }));
}

/** ล็อตที่จะหมดอายุภายใน N วัน (เรียงใกล้หมดก่อน) — หน้ากระเป๋าแต้ม/แผงขวาโปรไฟล์ใช้ตัวนี้ */
export async function expiringSoon(
  ctx: PointCtx,
  input: { customerId?: string; days: number },
  now: Date = new Date(),
): Promise<ExpiringLot[]> {
  const days = Math.max(0, Math.floor(input.days));
  const until = new Date(now.getTime() + days * DAY_MS);
  const rows = await prisma.pointLot.findMany({
    where: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      ...(input.customerId ? { customerId: input.customerId } : {}),
      expiredAt: null,
      remaining: { gt: 0 },
      expiresAt: { not: null, gte: now, lte: until },
    },
    orderBy: { expiresAt: "asc" },
  });
  return rows.flatMap((lot) =>
    lot.expiresAt
      ? [
          {
            customerId: lot.customerId,
            lotId: lot.id,
            points: lot.remaining,
            expiresAt: lot.expiresAt,
            daysLeft: Math.floor((lot.expiresAt.getTime() - now.getTime()) / DAY_MS),
          },
        ]
      : [],
  );
}

/**
 * แจ้งเตือน "แต้มใกล้หมดอายุ" ตาม `PointSettings.remindDays` (cron รายวัน · `ctx` = null คือทุกร้าน)
 * ยิง event `point.expiring` ต่อ **ล็อต × จำนวนวันที่เหลือ** ⇒ รันซ้ำวันเดียวกันไม่ส่งซ้ำ
 */
export async function notifyExpiring(ctx: PointCtx | null, now: Date = new Date()): Promise<{ notified: number }> {
  let groups: { tenantId: string; systemId: string }[];
  if (ctx) {
    groups = [{ tenantId: ctx.tenantId, systemId: ctx.systemId }];
  } else {
    const rows = await prisma.pointLot.groupBy({
      by: ["tenantId", "systemId"],
      where: { expiredAt: null, remaining: { gt: 0 }, expiresAt: { not: null, gte: now } },
    });
    groups = rows.map((r) => ({ tenantId: r.tenantId, systemId: r.systemId }));
  }

  let notified = 0;
  for (const group of groups) {
    const settings = await readSettings(prisma, group.tenantId);
    const remindDays = [...new Set(settings.remindDays)].filter((d) => Number.isInteger(d) && d >= 0).slice(0, 5);
    for (const d of remindDays) {
      const from = new Date(now.getTime() + d * DAY_MS);
      const to = new Date(now.getTime() + (d + 1) * DAY_MS);
      const rows = await prisma.pointLot.findMany({
        where: {
          tenantId: group.tenantId,
          systemId: group.systemId,
          expiredAt: null,
          remaining: { gt: 0 },
          expiresAt: { gte: from, lt: to },
        },
        take: EXPIRE_BATCH,
      });
      for (const lot of rows) {
        const key = `point.expiring:${lot.id}:${d}`;
        const already = await prisma.outboxEvent.findUnique({
          where: { tenantId_idempotencyKey: { tenantId: lot.tenantId, idempotencyKey: key } },
          select: { id: true },
        });
        if (already) continue;
        await emitOutbox(prisma, {
          tenantId: lot.tenantId,
          type: "point.expiring",
          idempotencyKey: key,
          systemId: lot.systemId,
          payload: {
            customerId: lot.customerId,
            points: lot.remaining,
            lotId: lot.id,
            expiresAt: lot.expiresAt ? lot.expiresAt.toISOString() : null,
            daysLeft: d,
          },
        });
        notified += 1;
      }
    }
  }
  return { notified };
}
