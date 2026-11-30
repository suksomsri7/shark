// ─────────────────────────────────────────────────────────────
// trips/late-payment-core.ts — ร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา: ค่าคงที่ + ตัวตัดสินบริสุทธิ์ (RUN TRIPS W1.4b1 · ใบสั่ง ledger/trips-briefs/W1.4b.md §4 §5.2 §5.6)
// 🔴 บริสุทธิ์: import ค่าได้เฉพาะ ./money-core (ไฟล์นี้ไม่มี import ค่า) · ไม่มี I/O · ไม่อ่านนาฬิกา · ไม่ throw · เงินเป็นสตางค์จำนวนเต็ม
// ─────────────────────────────────────────────────────────────
import type { FullRefundPath } from "./money-core";

export const LATE_OUTCOMES = ["REVIVED", "REFUND"] as const;
export type LateOutcome = (typeof LATE_OUTCOMES)[number];
/** เหตุที่ฟื้นไม่ได้ — ลำดับ = ตารางตัดสิน §4 (D1–D8 · ข้อแรกที่ตก) */
export const LATE_REASONS = ["LATE_HISTORY", "OVERPAID", "NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT", "SHORT", "PROMO_UNAVAILABLE"] as const;
export type LateReason = (typeof LATE_REASONS)[number];
/** ป้ายของคำขอคืนเงิน (computed.path) */
export const LATE_PAYMENT_PATH = "LATE_PAYMENT" as const satisfies FullRefundPath;
/** ผู้กระทำ SYSTEM ของคำขอ/การถอนในทางนี้ */
export const LATE_PAYMENT_JOB = "trips.latePayment";

const INT4 = 2_147_483_647;
const MS_PER_HOUR = 3_600_000;
const OPEN_DUE: ReadonlySet<string> = new Set(["OPEN", "PARTLY_PAID", "OVERDUE"]);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const int4 = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= INT4;

export type LateDue = { status: string; amountSatang: number; paidSatang: number; dueAt: string | Date };
/**
 * dueNow (§5.2 · P9) = Σ (ยอด − รับแล้ว) ของงวด OPEN/PARTLY_PAID/OVERDUE ที่ dueAt ≤ now + X11 ชม. · ผิดรูป ⇒ null
 */
export function dueNowOf(dues: readonly LateDue[], now: Date, graceHours: number): number | null {
  if (!Array.isArray(dues) || !(now instanceof Date) || !Number.isFinite(now.getTime()) || !int4(graceHours)) return null;
  const limit = now.getTime() + graceHours * MS_PER_HOUR;
  let total = 0;
  for (const d of dues) {
    if (!isRec(d) || typeof d.status !== "string" || !int4(d.amountSatang) || !int4(d.paidSatang) || d.paidSatang > d.amountSatang) return null;
    const at = d.dueAt instanceof Date ? d.dueAt.getTime() : typeof d.dueAt === "string" ? Date.parse(d.dueAt) : Number.NaN;
    if (!Number.isFinite(at)) return null;
    if (OPEN_DUE.has(d.status) && at <= limit) total += d.amountSatang - d.paidSatang;
  }
  return total <= INT4 ? total : null;
}

/** ข้อเท็จจริงใต้ล็อก (สินค้า → รอบ → การจอง) — ชื่อช่องตามที่ข้อสอบตรึง · block = saleBlockReason ของช่องทาง COUNTER (blockOf · fullIsOpen false) */
export type LateFacts = {
  /** P2: paid = 0 ∧ refunded = 0 ∧ ไม่เคยมีคำขอป้าย LATE_PAYMENT ทุกสถานะ รวม WITHDRAWN (Q-R1-3) */
  clean: boolean;
  amountSatang: number;
  payableSatang: number;
  /** assertProductSellableInTx ผ่าน (พนักงานถือ DRAFT ได้) */
  sellable: boolean;
  cancelKind: string | null;
  block: "STATUS" | "STARTED" | "CUTOFF" | "STOP_SELL" | null;
  depStatus: string;
  publicLeft: number;
  seats: number;
  dueNowSatang: number;
  promoOk: boolean;
};
export type LateDecision = { ok: true; outcome: LateOutcome; reason: LateReason | null } | { ok: false; code: "VALIDATION"; outcome: null; reason: null };

/**
 * ตัดสินตามตาราง §4 ขั้น D (ลำดับ D1–D8 · ข้อแรกที่ตก ⇒ REFUND + เหตุ · ไม่ตกข้อใด ⇒ REVIVED) · ไม่ throw · ข้อมูลผิดรูป ⇒ VALIDATION (ไม่ REVIVED)
 * D5: STATUS ของรอบ FULL ⇒ SOLD_OUT (ตรงกับ blockAbort ของตัวถือ) · STATUS อื่น ⇒ DEPARTURE_CLOSED · STOP_SELL ⇒ NOT_SELLABLE
 */
export function lateDecisionOf(f: LateFacts): LateDecision {
  const bad: LateDecision = { ok: false, code: "VALIDATION", outcome: null, reason: null };
  if (!isRec(f)) return bad;
  const ints = [f.amountSatang, f.payableSatang, f.seats, f.dueNowSatang];
  if (!ints.every(int4) || f.amountSatang < 1 || !Number.isSafeInteger(f.publicLeft) || typeof f.clean !== "boolean" || typeof f.sellable !== "boolean" || typeof f.promoOk !== "boolean") return bad;
  const refund = (reason: LateReason): LateDecision => ({ ok: true, outcome: "REFUND", reason });
  if (!f.clean) return refund("LATE_HISTORY");
  if (f.amountSatang > f.payableSatang) return refund("OVERPAID");
  if (!f.sellable) return refund("NOT_SELLABLE");
  if (f.cancelKind !== null && f.cancelKind !== undefined) return refund("DEPARTURE_CLOSED");
  if (f.block === "STATUS") return refund(f.depStatus === "FULL" ? "SOLD_OUT" : "DEPARTURE_CLOSED");
  if (f.block === "STARTED") return refund("STARTED");
  if (f.block === "CUTOFF") return refund("CUTOFF");
  if (f.block !== null && f.block !== undefined) return refund("NOT_SELLABLE");
  if (f.publicLeft < f.seats) return refund("SOLD_OUT");
  if (f.amountSatang < f.dueNowSatang) return refund("SHORT");
  if (!f.promoOk) return refund("PROMO_UNAVAILABLE");
  return { ok: true, outcome: "REVIVED", reason: null };
}
