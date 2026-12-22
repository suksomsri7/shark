// ─────────────────────────────────────────────────────────────
// ticket/slip-review.ts — สลิปของออเดอร์ตั๋วฝั่งร้าน: ตัวอ่าน (RUN TRIPS K1.3 c2) + คำสั่ง (b2a · จอ /ticket/slips) · มติ OQ286
//   listTicketSlipQueue       สลิปรอตรวจของหน่วย (เก่าสุดก่อน — ที่นั่งใกล้หมดเวลาถือกว่า) + เลขออเดอร์/สถานะ/เบอร์ปิดบัง
//   ticketSlipFlags           ออเดอร์ไหนมีสลิปรอตรวจ (ปุ่มรับเงินต้องพาไปอนุมัติสลิป · J-3)
//   ticketSlipOrderFlags      ธงของจอร้าน (รอตรวจ · รอคิวลงเงิน · งานถูกยกเลิก) · ticketSlipBlocksPay = ตัวตัดสินของทางรับเงินที่ไม่ผ่านจอ (ผู้ช่วย AI)
//   listTicketSlipUnapplied   อนุมัติแล้วเงินไม่ลงออเดอร์ (รอคิว · ลงไม่สำเร็จ · ยอดขาด · ยกเลิก · จ่ายซ้ำ) — ใหม่สุดก่อน
//   ticketSlipWaitingCount    จำนวนสลิปรอตรวจ (ตัวเลขบนแท็บ)
//   ticketSlipImageAs         ลิงก์รูปสลิปชั่วคราว ≤ 300 วิ ผูกผู้ดู (payment/slip-verify.slipFileUrl) — ออกตอนกดเท่านั้น
//   decideTicketSlipAs        อนุมัติ · ปฏิเสธ · ปฏิเสธ+ยกเลิกออเดอร์ (ผ่าน payment/slip-verify.decideSlip) — ผู้เรียกต้อง scheduleDrain เมื่อ ok
//   resolveTicketSlipUnapplied "จัดการแล้ว" ของรายการเงินไม่ลง = audit ticket.slip.unapplied.resolved (ไม่แตะเงิน/ออเดอร์)
//   markPaidNoSlipAs          รับเงินจากจอร้าน: มีสลิปรอตรวจ ⇒ ไม่รับ (มติ Q7) · ไม่มี ⇒ markPaidAs เดิมตรงตัว
//
// 🔴 ผ่าน ticketUnitGate (ไม่ผ่าน ⇒ NOT_FOUND) · คิว/เงิน ต้อง payments.slip.review ในหน่วย (คีย์เดียวกับ decideSlip/slipFileUrl) — มีแค่ ticket.order.markPaid ตรวจสลิปไม่ได้
// 🔴 สลิปผูกร้าน+หน่วย และดึงออเดอร์เฉพาะร้าน+หน่วยเดียวกัน (refId เป็นสตริงไม่มี FK) · ไม่พบออเดอร์ ⇒ สลิปยังแสดง ช่องออเดอร์ว่าง
// 🔴 ไม่คืนเบอร์เต็ม/ชื่อผู้ซื้อ/ชื่อผู้โอน/ลิงก์รูป (รูปดูผ่าน ticketSlipImageAs ทีละใบ)
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate } from "@/lib/core/rbac";
import { SLIP_REVIEW_KEY, canonTransRef, isSlipReason, type SlipReason, type SlipStatus } from "@/lib/payment/slip-shared";
import { decideSlip, slipFileUrl } from "@/lib/payment/slip-verify";
import { isGateFail, ticketUnitGate, type TicketScreenCtx, type TicketUnitGate } from "./gate";
import { maskPhone } from "./public-buy";
import type { Tx } from "./quota";
import { cancelOrderAs, markPaidAs } from "./service";
import { PAID_AFTER_CANCEL_EVENT, approvedOf, type PaidAfterCancelReason } from "./slip";

type Fail = { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "VALIDATION"; reason: string; details?: Record<string, unknown> };
const LIST_MAX = 200;
const ID = z.string().trim().min(1).max(128);
const errName = (e: unknown) => (e instanceof Error ? e.name : "error");
const UNIT_IN = z.object({ unitId: ID }).strict();
const FLAGS_IN = z.object({ unitId: ID, orderIds: z.array(ID).max(LIST_MAX) }).strict();
const canReview = (g: TicketUnitGate) => evaluate(g.member, { module: "payments", action: SLIP_REVIEW_KEY, unitId: g.unitId });

/** ธง: ผู้ตรวจสลิป หรือผู้มีสิทธิ์ออเดอร์ข้อใดข้อหนึ่ง (พนักงานรับเงินต้องรู้ว่าห้ามกดรับซ้ำ) */
const canSeeFlags = (g: TicketUnitGate) => canReview(g) || g.canAny(["ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel"]);

async function open<T>(ctx: unknown, input: unknown, schema: z.ZodType<T>, allow: (g: TicketUnitGate) => boolean | string): Promise<{ g: TicketUnitGate; p: T } | Fail> {
  const g = await ticketUnitGate(ctx, { unitId: (input as { unitId?: unknown } | null | undefined)?.unitId });
  if (isGateFail(g)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  const can = allow(g); // string = คีย์สิทธิ์ที่ขาด (ไม่ใช่สิทธิ์ตรวจสลิป)
  if (can !== true) return { ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action: can || SLIP_REVIEW_KEY } };
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  return { g, p: p.data };
}
type SlipScope = Pick<TicketUnitGate, "tenantId" | "unitId">;
const dbOf = (g: SlipScope) => tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
/** สลิปตั๋วของหน่วยนี้ (alias p) */
const mine = (g: SlipScope) => Prisma.sql`p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} AND p."domain" = 'TICKET' AND p."refType" = 'TICKET_ORDER'`;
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
  const x = await open(ctx, input, FLAGS_IN, canSeeFlags);
  if ("ok" in x) return x;
  if (!x.p.orderIds.length) return { ok: true, waiting: [] };
  const rows = await dbOf(x.g).$queryRaw<{ refId: string }[]>`SELECT DISTINCT p."refId" FROM "PaymentSlip" p WHERE ${mine(x.g)} AND ${WAITING} AND p."refId" = ANY(${x.p.orderIds}::text[])`;
  return { ok: true, waiting: rows.map((r) => r.refId) };
}

/** ธงของออเดอร์ (เฉพาะที่ถาม) · ไม่ตรวจสิทธิ์ — ผู้เรียกผ่านด่านของตัวเองแล้ว */
async function orderFlags(g: SlipScope, orderIds: string[]) {
  const rows = orderIds.length
    ? await dbOf(g).$queryRaw<{ id: string; waiting: boolean; applying: boolean; eventClosed: boolean }[]>`
      SELECT p."refId" AS "id", bool_or(${WAITING}) AS "waiting",
             bool_or(o."status" = 'PENDING' AND p."status" IN ('APPROVED', 'AUTO_APPROVED') AND n."id" IS NULL AND f."id" IS NULL) AS "applying",
             bool_or(o."status" = 'PENDING' AND (e."status"::text = 'CANCELLED' OR COALESCE(s."status", '') = 'CANCELLED')) AS "eventClosed"
        FROM "PaymentSlip" p ${ORDER_JOIN} ${REASON_JOIN}
        LEFT JOIN "TicketEvent" e ON e."id" = o."eventId" AND e."tenantId" = o."tenantId"
        LEFT JOIN "TicketSession" s ON s."id" = o."sessionId" AND s."tenantId" = o."tenantId"
       WHERE ${mine(g)} AND p."refId" = ANY(${orderIds}::text[]) GROUP BY p."refId"`
    : [];
  const pick = (k: "waiting" | "applying" | "eventClosed") => orderIds.filter((id) => rows.some((r) => r.id === id && r[k] === true));
  return { waiting: pick("waiting"), applying: pick("applying"), eventClosed: pick("eventClosed") };
}
/**
 * K1.3 b2a r1 ▸ ธงของออเดอร์สำหรับจอร้าน (≤ 200 · สิทธิ์เท่า ticketSlipFlags):
 *   waiting = มีสลิปรอตรวจ · applying = อนุมัติแล้วรอคิวลงเงิน ยังไม่มีเหตุ (PAY_FAILED/AMOUNT_SHORT ไม่นับ — ร้านต้องกดรับเงินได้) ·
 *   eventClosed = ออเดอร์ยังค้างจ่ายแต่งาน/รอบถูกยกเลิกแล้ว (อนุมัติแล้วไม่ออกตั๋ว) ◂
 */
export async function ticketSlipOrderFlags(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; waiting: string[]; applying: string[]; eventClosed: string[] } | Fail> {
  const x = await open(ctx, input, FLAGS_IN, canSeeFlags);
  return "ok" in x ? x : { ok: true, ...(await orderFlags(x.g, x.p.orderIds)) };
}
/**
 * ห้ามรับเงินออเดอร์นี้ตอนนี้ไหม: สลิปรอตรวจ หรืออนุมัติแล้วรอคิวลงเงิน — ตัวตัดสินเดียวของทุกทางรับเงินที่คน/ผู้ช่วย AI สั่ง (มติ Q7 · r1 M1 m1)
 * 🔴 ไม่ตรวจสิทธิ์ — ผู้เรียกฝั่งเซิร์ฟเวอร์ตรวจเอง · ห้ามรับ tenantId/unitId จากคำขอ
 */
export async function ticketSlipBlocksPay(g: SlipScope, orderId: string): Promise<boolean> {
  const f = await orderFlags(g, [orderId]);
  return f.waiting.length > 0 || f.applying.length > 0;
}

/** จำนวนสลิปรอตรวจของหน่วย (แท็บ "สลิป") — ผู้ไม่มีสิทธิ์ตรวจสลิป ⇒ FORBIDDEN (จอไม่แสดงตัวเลข) */
export async function ticketSlipWaitingCount(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; total: number } | Fail> {
  const x = await open(ctx, input, UNIT_IN, canReview);
  if ("ok" in x) return x;
  const [r] = await dbOf(x.g).$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "PaymentSlip" p WHERE ${mine(x.g)} AND ${WAITING}`;
  return { ok: true, total: r?.n ?? 0 };
}

const RESOLVED_AUDIT = "ticket.slip.unapplied.resolved";
/** เหตุเงินไม่ลงจาก event ของสลิป (n = เหตุสุดท้าย · f = PAY_FAILED) */
const REASON_JOIN = Prisma.sql`
      LEFT JOIN "OutboxEvent" n ON n."tenantId" = p."tenantId" AND n."idempotencyKey" = ${`${PAID_AFTER_CANCEL_EVENT}#`}::text || p."id"
      LEFT JOIN "OutboxEvent" f ON f."tenantId" = p."tenantId" AND f."idempotencyKey" = ${`${PAID_AFTER_CANCEL_EVENT}#`}::text || p."id" || '#PAY_FAILED'`;
/** อนุมัติแล้วและเงินไม่ลง (ยังไม่ดูว่าจัดการแล้วหรือยัง) */
const UNAPPLIED = Prisma.sql`p."status" IN ('APPROVED', 'AUTO_APPROVED')
       AND (o."id" IS NULL OR o."status" = 'PENDING' OR n."id" IS NOT NULL OR (o."status" = 'CANCELLED' AND o."paidAt" IS NULL))`;
const RESOLVED = Prisma.sql`EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."tenantId" = p."tenantId" AND a."action" = ${RESOLVED_AUDIT} AND a."targetId" = p."id")`;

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
 * ร้านคืนเงินเองนอกระบบ (OQ286 Q8) แล้วกด "จัดการแล้ว" (resolveTicketSlipUnapplied · b2a) ⇒ แถวหายจากรายการ ประวัติอยู่ใน audit
 */
export async function listTicketSlipUnapplied(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; items: TicketSlipUnappliedItem[]; total: number; hasMore: boolean } | Fail> {
  const x = await open(ctx, input, UNIT_IN, canReview);
  if ("ok" in x) return x;
  const rows = await dbOf(x.g).$queryRaw<
    { id: string; refId: string; code: string | null; status: string; amountSatang: number | null; checks: unknown; totalSatang: number | null; createdAt: Date; buyerPhone: string | null; orderStatus: string | null; reason: PaidAfterCancelReason | null; total: number }[]
  >`
    SELECT p."id", p."refId", COALESCE(o."code", o."orderNo") AS "code", p."status", p."amountSatang", p."checks", o."totalSatang", p."createdAt", o."buyerPhone", o."status"::text AS "orderStatus",
           COALESCE(n."payload" ->> 'reason', f."payload" ->> 'reason') AS "reason", (count(*) OVER ())::int AS "total"
      FROM "PaymentSlip" p ${ORDER_JOIN} ${REASON_JOIN}
     WHERE ${mine(x.g)} AND ${UNAPPLIED} AND NOT ${RESOLVED}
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

// ═══════════════════════ คำสั่งของคิว (K1.3 b2a) ═══════════════════════
export type TicketSlipCmdFail = { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "VALIDATION" | "INVALID_STATE" | "DUPLICATE" | "ORDER_CHANGED" | "STATE_CONFLICT" | "UNKNOWN"; reason: string; details?: Record<string, unknown> };
const no = (code: TicketSlipCmdFail["code"], details?: Record<string, unknown>): TicketSlipCmdFail => ({ ok: false, code, reason: code, ...(details ? { details } : {}) });
const SLIP_IN = z.object({ unitId: ID, slipId: ID }).strict();
const NOTE_MAX = 500;
const DECIDE_IN = z
  .object({
    unitId: ID,
    slipId: ID,
    decision: z.enum(["APPROVE", "REJECT", "REJECT_CANCEL"]),
    transRef: z.string().max(200).nullish(),
    reason: z.string().max(NOTE_MAX).nullish(),
    /** สถานะออเดอร์ที่พนักงานเห็นตอนกดอนุมัติ (J-6) */
    seenOrderStatus: z.enum(["PENDING", "PAID", "CANCELLED"]).nullish(),
  })
  .strict();

/** สลิปตั๋วของหน่วยนี้ + ออเดอร์ (ไม่ใช่ของหน่วย/โดเมนอื่น ⇒ null เท่ากับไม่มีจริง) */
async function slipAndOrder(g: TicketUnitGate, slipId: string) {
  const [r] = await dbOf(g).$queryRaw<{ status: string; orderId: string; orderStatus: string | null; expectedSatang: number; amountSatang: number | null }[]>`
    SELECT p."status", p."refId" AS "orderId", o."status"::text AS "orderStatus", p."expectedSatang", p."amountSatang" FROM "PaymentSlip" p ${ORDER_JOIN} WHERE ${mine(g)} AND p."id" = ${slipId}`;
  return r ?? null;
}

/**
 * ตัดสินสลิปของออเดอร์ตั๋ว · ไม่ throw · ผู้เรียกต้อง scheduleDrain เมื่อ ok (คิวลงเงิน/แจ้งเตือน)
 *   สิทธิ์: payments.slip.review ทุกคำสั่ง · REJECT_CANCEL ต้องมี ticket.order.cancel ด้วย (มติ Q2)
 *   APPROVE: เลขอ้างอิงบังคับ · seenOrderStatus บังคับ — ไม่ตรงสถานะจริง ⇒ ORDER_CHANGED ไม่ตัดสิน (พนักงานต้องเห็นคำเตือนก่อน)
 *   REJECT_CANCEL: เฉพาะออเดอร์ค้างจ่าย · 🔴 ปฏิเสธก่อน (decideSlip เป็น CAS — แพ้ ⇒ ไม่ยกเลิก) แล้วยกเลิกแบบ onlyPending ·
 *     เงินเข้าแทรกระหว่างสองขั้น ⇒ ไม่ยกเลิก ตอบ orderCancelled:false (สลิปถูกปฏิเสธไปแล้วจริง)
 *   ข้อความไทยของชั้นสลิปกลางไม่ส่งถึงจอ (จอแปลจากรหัส)
 */
export async function decideTicketSlipAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; status: "APPROVED" | "REJECTED"; orderStatus?: string | null; orderCancelled?: boolean } | TicketSlipCmdFail> {
  try {
    const cancelToo = (input as { decision?: unknown } | null | undefined)?.decision === "REJECT_CANCEL";
    const x = await open(ctx, input, DECIDE_IN, (g) => canReview(g) && (!cancelToo || g.can("ticket.order.cancel") || "ticket.order.cancel"));
    if ("ok" in x) return x;
    const { g, p } = x;
    const approve = p.decision === "APPROVE";
    const transRef = canonTransRef(p.transRef);
    const reason = (p.reason ?? "").normalize("NFKC").trim();
    const bad = approve ? [...(transRef ? [] : ["transRef"]), ...(p.seenOrderStatus ? [] : ["seenOrderStatus"])] : reason ? [] : ["reason"];
    if (bad.length) return no("VALIDATION", { fields: bad });

    const s = await slipAndOrder(g, p.slipId);
    if (!s) return no("NOT_FOUND");
    if (s.status !== "PENDING" && s.status !== "NEEDS_REVIEW") return no("INVALID_STATE");
    if ((approve && s.orderStatus !== p.seenOrderStatus) || (cancelToo && s.orderStatus !== "PENDING")) return no("ORDER_CHANGED", { status: s.orderStatus });
    if (approve && s.amountSatang !== null && s.amountSatang < s.expectedSatang) return no("VALIDATION", { fields: ["amountSatang"] }); // ไม่มีอนุมัติบางส่วน (มติ Q8) ⇒ ปฏิเสธแล้วคุยกับลูกค้า

    const r = await decideSlip({ userId: g.actorUserId }, { tenantId: g.tenantId }, p.slipId, approve ? { decision: "APPROVE", transRef: transRef!, reason: reason || "อนุมัติจากคิวสลิปตั๋ว" } : { decision: "REJECT", reason });
    if (!r.ok) {
      if (r.code === "PERMISSION_DENIED") return no("FORBIDDEN", { action: SLIP_REVIEW_KEY });
      if (r.code === "VALIDATION") return no("VALIDATION", { fields: [approve ? "transRef" : "reason"] });
      return no(r.code === "NOT_FOUND" || r.code === "INVALID_STATE" || r.code === "DUPLICATE" ? r.code : "UNKNOWN");
    }
    if (approve) return { ok: true, status: "APPROVED" };
    const orderCancelled = cancelToo ? await cancelPending(ctx, g, p.slipId, s.orderId) : undefined;
    // สถานะออเดอร์หลังตัดสิน (จอบอก "ลูกค้าส่งใหม่ได้" เฉพาะเมื่อยังค้างจ่ายจริง) · อ่านไม่ได้ ⇒ ไม่ส่ง
    const orderStatus = await slipAndOrder(g, p.slipId).then((n) => n?.orderStatus, () => undefined);
    return { ok: true, status: "REJECTED", ...(orderStatus !== undefined ? { orderStatus } : {}), ...(orderCancelled !== undefined ? { orderCancelled } : {}) };
  } catch (e) {
    console.error("[ticket.slip] decide", errName(e));
    return no("UNKNOWN");
  }
}
/** ยกเลิกออเดอร์ค้างจ่ายหลังปฏิเสธสลิป ⇒ "ตอนนี้ออเดอร์ถูกยกเลิกแล้วไหม" (อ่านจากฐาน) · ไม่ throw — สลิปถูกปฏิเสธไปแล้ว คำตอบต้องไม่กลายเป็น error */
async function cancelPending(ctx: TicketScreenCtx, g: TicketUnitGate, slipId: string, orderId: string): Promise<boolean> {
  try {
    if ((await cancelOrderAs(ctx, { unitId: g.unitId, orderId }, { onlyPending: true })).ok) return true;
  } catch (e) {
    // เงินเข้าแทรก: แกนยกเลิกโยนเพื่อย้อนการปล่อยที่นั่ง (CapacityAbort) — ไม่ใช่ความผิดพลาด · อื่น ๆ ⇒ log
    if (errName(e) !== "CapacityAbort") await logOps("ERROR", "ticket.slip", "ปฏิเสธสลิปแล้วแต่ยกเลิกออเดอร์ไม่สำเร็จ — ให้ร้านยกเลิกที่รายการออเดอร์", { tenantId: g.tenantId, detail: `${orderId} slip=${slipId} ${errName(e)}` }).catch(() => undefined);
  }
  try {
    return (await slipAndOrder(g, slipId))?.orderStatus === "CANCELLED";
  } catch {
    return false;
  }
}

/**
 * "จัดการแล้ว" ของรายการเงินไม่ลง (ร้านตรวจบัญชี/คืนเงินเองแล้ว) · ซ้ำ/พร้อมกันได้ audit แถวเดียว (ล็อกต่อสลิป) · ไม่แตะเงิน/ออเดอร์/สลิป
 *   ไม่อยู่ในรายการ ⇒ NOT_FOUND · ออเดอร์ยังค้างจ่าย (ต้องรับเงินหรือรอยกเลิก) หรือระบบยังสรุปเหตุไม่ได้ (NOT_APPLIED) ⇒ STATE_CONFLICT
 */
export async function resolveTicketSlipUnapplied(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | TicketSlipCmdFail> {
  try {
    const x = await open(ctx, input, SLIP_IN, canReview);
    if ("ok" in x) return x;
    const { g, p } = x;
    return await tenantDb({ tenantId: g.tenantId, unitId: g.unitId }).$transaction(async (t): Promise<{ ok: true } | TicketSlipCmdFail> => {
      const tx = t as unknown as Tx;
      await tx.$queryRaw`SELECT count(*)::int AS n FROM (SELECT pg_advisory_xact_lock(hashtextextended(${`${RESOLVED_AUDIT}:${g.tenantId}:${p.slipId}`}::text, 0))) q`;
      const [r] = await tx.$queryRaw<{ orderId: string; orderStatus: string | null; reason: string | null; done: boolean }[]>`
        SELECT p."refId" AS "orderId", o."status"::text AS "orderStatus", COALESCE(n."payload" ->> 'reason', f."payload" ->> 'reason') AS "reason", ${RESOLVED} AS "done"
          FROM "PaymentSlip" p ${ORDER_JOIN} ${REASON_JOIN} WHERE ${mine(g)} AND p."id" = ${p.slipId} AND ${UNAPPLIED}`;
      if (!r) return no("NOT_FOUND");
      if (r.done) return { ok: true };
      if ((r.orderStatus !== "PAID" && r.orderStatus !== "CANCELLED") || r.reason === null) return no("STATE_CONFLICT", { status: r.orderStatus });
      await tx.auditLog.create({
        data: { tenantId: g.tenantId, unitId: g.unitId, actorType: "USER", actorId: g.actorUserId, action: RESOLVED_AUDIT, targetType: "PaymentSlip", targetId: p.slipId, after: { slipId: p.slipId, orderId: r.orderId, reason: r.reason, orderStatus: r.orderStatus } },
      });
      return { ok: true };
    });
  } catch (e) {
    console.error("[ticket.slip] resolve", errName(e));
    return no("UNKNOWN");
  }
}

/** ลิงก์รูปสลิปชั่วคราว (≤ 300 วิ · ผูกผู้ดู) ของสลิปตั๋วในหน่วยนี้ — route /api/files ตรวจลายเซ็นซ้ำ */
export async function ticketSlipImageAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; url: string; expiresAt: string } | TicketSlipCmdFail> {
  try {
    const x = await open(ctx, input, SLIP_IN, canReview);
    if ("ok" in x) return x;
    if (!(await slipAndOrder(x.g, x.p.slipId))) return no("NOT_FOUND");
    const r = await slipFileUrl({ userId: x.g.actorUserId }, { tenantId: x.g.tenantId }, x.p.slipId);
    if (r.ok) return { ok: true, url: r.url, expiresAt: r.expiresAt };
    return r.code === "PERMISSION_DENIED" ? no("FORBIDDEN", { action: SLIP_REVIEW_KEY }) : no(r.code === "NOT_FOUND" ? "NOT_FOUND" : "UNKNOWN");
  } catch (e) {
    console.error("[ticket.slip] image", errName(e));
    return no("UNKNOWN");
  }
}

/**
 * รับเงินจากจอร้าน (มติ Q7 · J-4): ออเดอร์มีสลิปรอตรวจ หรืออนุมัติแล้วรอคิวลงเงิน (เงื่อนไขเดียวกับ ticketSlipBlocksPay) ⇒ STATE_CONFLICT reason SLIP_WAITING — กันจอเก่าที่เปิดค้างก่อนสลิปเข้ากดรับซ้อน
 *   อ่านธงไม่ผ่าน (สิทธิ์/อินพุต) ⇒ ให้ markPaidAs ปฏิเสธเอง (ด่านเดียวกัน เข้มกว่า) · สลิปที่เข้าในเสี้ยววินาทีหลังอ่านธง ⇒ อนุมัติทีหลังได้เหตุ DUPLICATE_PAYMENT ที่แจ้งร้าน (ไม่เงียบ)
 */
export async function markPaidNoSlipAs(ctx: TicketScreenCtx, input: unknown): ReturnType<typeof markPaidAs> {
  const { unitId, orderId } = (input ?? {}) as { unitId?: unknown; orderId?: unknown };
  const f = await ticketSlipOrderFlags(ctx, { unitId, orderIds: [orderId] });
  if (f.ok && (f.waiting.length || f.applying.length)) return { ok: false, code: "STATE_CONFLICT", reason: "SLIP_WAITING", details: { orderId, reason: "SLIP_WAITING" } };
  return markPaidAs(ctx, input);
}
