// ─────────────────────────────────────────────────────────────
// ticket/slip-review.ts — ตัวอ่านสลิปของออเดอร์ตั๋วฝั่งร้าน (RUN TRIPS K1.3 c2 · จอ = b2) · มติ OQ286
//   listTicketSlipQueue       สลิปรอตรวจของหน่วย (เก่าสุดก่อน — ที่นั่งใกล้หมดเวลาถือกว่า) + เลขออเดอร์/สถานะ/เบอร์ปิดบัง
//   ticketSlipFlags           ออเดอร์ไหนมีสลิปรอตรวจ (ปุ่มรับเงินต้องพาไปอนุมัติสลิป · J-3)
//   listTicketSlipUnapplied   อนุมัติแล้วเงินไม่ลงออเดอร์ (รอคิว · ลงไม่สำเร็จ · ยอดขาด · ยกเลิก · จ่ายซ้ำ) — ใหม่สุดก่อน
//
// 🔴 อ่านอย่างเดียว · ผ่าน ticketUnitGate (ไม่ผ่าน ⇒ NOT_FOUND) · คิว/เงิน ต้อง payments.slip.review ในหน่วย (คีย์เดียวกับ decideSlip/slipFileUrl) — มีแค่ ticket.order.markPaid ตรวจสลิปไม่ได้
// 🔴 สลิปผูกร้าน+หน่วย และดึงออเดอร์เฉพาะร้าน+หน่วยเดียวกัน (refId เป็นสตริงไม่มี FK) · ไม่พบออเดอร์ ⇒ สลิปยังแสดง ช่องออเดอร์ว่าง
// 🔴 ไม่คืนเบอร์เต็ม/ชื่อผู้ซื้อ/ชื่อผู้โอน/ลิงก์รูป (รูปดูผ่าน slipFileUrl ทีละใบ)
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { SLIP_REVIEW_KEY, isSlipReason, type SlipReason, type SlipStatus } from "@/lib/payment/slip-shared";
import { isGateFail, ticketUnitGate, type TicketScreenCtx, type TicketUnitGate } from "./gate";
import { maskPhone } from "./public-buy";
import type { Tx } from "./quota";
import { PAID_AFTER_CANCEL_EVENT, approvedOf, type PaidAfterCancelReason } from "./slip";

type Fail = { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "VALIDATION"; reason: string; details?: Record<string, unknown> };
const LIST_MAX = 200;
const ID = z.string().trim().min(1).max(128);
const UNIT_IN = z.object({ unitId: ID }).strict();
const FLAGS_IN = z.object({ unitId: ID, orderIds: z.array(ID).max(LIST_MAX) }).strict();
const canReview = (g: TicketUnitGate) => evaluate(g.member, { module: "payments", action: SLIP_REVIEW_KEY, unitId: g.unitId });

async function open<T>(ctx: unknown, input: unknown, schema: z.ZodType<T>, allow: (g: TicketUnitGate) => boolean): Promise<{ g: TicketUnitGate; p: T } | Fail> {
  const g = await ticketUnitGate(ctx, { unitId: (input as { unitId?: unknown } | null | undefined)?.unitId });
  if (isGateFail(g)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  if (!allow(g)) return { ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action: SLIP_REVIEW_KEY } };
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  return { g, p: p.data };
}
const dbOf = (g: TicketUnitGate) => tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
/** สลิปตั๋วของหน่วยนี้ (alias p) */
const mine = (g: TicketUnitGate) => Prisma.sql`p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} AND p."domain" = 'TICKET' AND p."refType" = 'TICKET_ORDER'`;
const ORDER_JOIN = Prisma.sql`LEFT JOIN "TicketOrder" o ON o."id" = p."refId" AND o."tenantId" = p."tenantId" AND o."unitId" = p."unitId"`;
const WAITING = Prisma.sql`p."status" IN ('PENDING', 'NEEDS_REVIEW')`;

export type TicketSlipQueueItem = {
  slipId: string;
  orderId: string;
  /** null = ไม่พบออเดอร์ในหน่วยนี้ */
  orderCode: string | null;
  expectedSatang: number;
  /** ยอดที่ตัวตรวจอ่านได้ · null = ไม่รู้ (ตรวจมือ) */
  amountSatang: number | null;
  reasons: SlipReason[];
  status: SlipStatus;
  at: string;
  phoneMasked: string | null;
  orderStatus: string | null;
  /** ที่นั่งถูกกันถึงเมื่อไร (เฉพาะออเดอร์ค้างจ่ายที่ hold ยัง ACTIVE) */
  holdExpiresAt: string | null;
};
/** คิวสลิปรอตรวจ (≤ 200 · total/hasMore บอกเมื่อเกิน) */
export async function listTicketSlipQueue(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; items: TicketSlipQueueItem[]; total: number; hasMore: boolean } | Fail> {
  const x = await open(ctx, input, UNIT_IN, canReview);
  if ("ok" in x) return x;
  const rows = await dbOf(x.g).$queryRaw<
    { id: string; refId: string; code: string | null; expectedSatang: number; amountSatang: number | null; reviewReason: string | null; status: SlipStatus; createdAt: Date; buyerPhone: string | null; orderStatus: string | null; holdExpiresAt: Date | null; total: number }[]
  >`
    SELECT p."id", p."refId", COALESCE(o."code", o."orderNo") AS "code", p."expectedSatang", p."amountSatang", p."reviewReason", p."status", p."createdAt",
           o."buyerPhone", o."status"::text AS "orderStatus", CASE WHEN o."status" = 'PENDING' THEN h."expiresAt" END AS "holdExpiresAt", (count(*) OVER ())::int AS "total"
      FROM "PaymentSlip" p ${ORDER_JOIN}
      LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId" AND h."status" = 'ACTIVE'
     WHERE ${mine(x.g)} AND ${WAITING}
     ORDER BY p."createdAt", p."id" LIMIT ${LIST_MAX}`;
  const total = rows[0]?.total ?? 0;
  return {
    ok: true,
    items: rows.map((r) => ({
      slipId: r.id,
      orderId: r.refId,
      orderCode: r.code,
      expectedSatang: r.expectedSatang,
      amountSatang: r.amountSatang,
      reasons: (r.reviewReason ?? "").split(",").filter(isSlipReason),
      status: r.status,
      at: r.createdAt.toISOString(),
      phoneMasked: maskPhone(r.buyerPhone),
      orderStatus: r.orderStatus,
      holdExpiresAt: r.holdExpiresAt ? r.holdExpiresAt.toISOString() : null,
    })),
    total,
    hasMore: total > rows.length,
  };
}

/** ธง "มีสลิปรอตรวจ": id ออเดอร์ (จากที่ถาม ≤ 200) ที่มีสลิปรอตรวจในหน่วยนี้ · เห็นได้ทั้งผู้ตรวจสลิปและผู้มีสิทธิ์ออเดอร์ (พนักงานรับเงินต้องรู้ว่าห้ามกดรับซ้ำ) */
export async function ticketSlipFlags(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; waiting: string[] } | Fail> {
  const x = await open(ctx, input, FLAGS_IN, (g) => canReview(g) || g.canAny(["ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel"]));
  if ("ok" in x) return x;
  if (!x.p.orderIds.length) return { ok: true, waiting: [] };
  const rows = await dbOf(x.g).$queryRaw<{ refId: string }[]>`SELECT DISTINCT p."refId" FROM "PaymentSlip" p WHERE ${mine(x.g)} AND ${WAITING} AND p."refId" = ANY(${x.p.orderIds}::text[])`;
  return { ok: true, waiting: rows.map((r) => r.refId) };
}

/** NOT_APPLIED = อนุมัติแล้วคิวยังไม่ลงเงิน (ปกติไม่กี่วินาที · ค้างนาน = คิวมีปัญหา) · อื่น = เหตุเดียวกับที่แจ้งเจ้าของร้าน */
export type TicketSlipUnappliedReason = PaidAfterCancelReason | "NOT_APPLIED";
export type TicketSlipUnappliedItem = {
  slipId: string;
  orderId: string;
  orderCode: string | null;
  reason: TicketSlipUnappliedReason;
  approvedSatang: number;
  totalSatang: number | null;
  at: string;
  phoneMasked: string | null;
  orderStatus: string | null;
};
/**
 * สลิปที่อนุมัติแล้วแต่เงินไม่ลงออเดอร์ (≤ 200) · เหตุอ่านจาก event ticket.order.paidAfterCancel ของสลิป (คีย์ unique ต่อร้าน · มีแม้ร้านไม่มีเจ้าของให้แจ้ง)
 *   ออเดอร์ PENDING/ไม่พบ ⇒ แสดงเสมอ · PAID/CANCELLED ⇒ แสดงเมื่อมีเหตุของสลิปนี้ หรือยกเลิกโดยไม่เคยรับเงิน (paidAt ว่าง) ·
 *   ไม่แสดง: สลิปที่เป็นผู้จ่ายเอง (รวมที่ร้านยกเลิก/คืนเงินทีหลัง) และ PAY_FAILED ที่ร้านกดรับเงินแทนแล้ว
 * ไม่มีสถานะ "จัดการแล้ว" — ร้านคืนเงินเองนอกระบบ (OQ286 Q8) แถวจึงอยู่เป็นประวัติ
 */
export async function listTicketSlipUnapplied(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; items: TicketSlipUnappliedItem[]; total: number; hasMore: boolean } | Fail> {
  const x = await open(ctx, input, UNIT_IN, canReview);
  if ("ok" in x) return x;
  const rows = await dbOf(x.g).$queryRaw<
    { id: string; refId: string; code: string | null; status: string; amountSatang: number | null; checks: unknown; totalSatang: number | null; createdAt: Date; buyerPhone: string | null; orderStatus: string | null; reason: PaidAfterCancelReason | null; total: number }[]
  >`
    SELECT p."id", p."refId", COALESCE(o."code", o."orderNo") AS "code", p."status", p."amountSatang", p."checks", o."totalSatang", p."createdAt", o."buyerPhone", o."status"::text AS "orderStatus",
           COALESCE(n."payload" ->> 'reason', f."payload" ->> 'reason') AS "reason", (count(*) OVER ())::int AS "total"
      FROM "PaymentSlip" p ${ORDER_JOIN}
      LEFT JOIN "OutboxEvent" n ON n."tenantId" = p."tenantId" AND n."idempotencyKey" = ${`${PAID_AFTER_CANCEL_EVENT}#`}::text || p."id"
      LEFT JOIN "OutboxEvent" f ON f."tenantId" = p."tenantId" AND f."idempotencyKey" = ${`${PAID_AFTER_CANCEL_EVENT}#`}::text || p."id" || '#PAY_FAILED'
     WHERE ${mine(x.g)} AND p."status" IN ('APPROVED', 'AUTO_APPROVED')
       AND (o."id" IS NULL OR o."status" = 'PENDING' OR n."id" IS NOT NULL OR (o."status" = 'CANCELLED' AND o."paidAt" IS NULL))
     ORDER BY p."createdAt" DESC, p."id" DESC LIMIT ${LIST_MAX}`;
  const total = rows[0]?.total ?? 0;
  return {
    ok: true,
    items: rows.map((r) => ({
      slipId: r.id,
      orderId: r.refId,
      orderCode: r.code,
      reason: r.reason ?? "NOT_APPLIED",
      approvedSatang: approvedOf(r, r.totalSatang ?? 0).amountSatang,
      totalSatang: r.totalSatang,
      at: r.createdAt.toISOString(),
      phoneMasked: maskPhone(r.buyerPhone),
      orderStatus: r.orderStatus,
    })),
    total,
    hasMore: total > rows.length,
  };
}
