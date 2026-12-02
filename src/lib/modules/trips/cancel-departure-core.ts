// ─────────────────────────────────────────────────────────────
// trips/cancel-departure-core.ts — ตัวช่วยบริสุทธิ์ของ "ร้านยกเลิกรอบที่มีคนจอง" (RUN TRIPS T1.6a1 §5.4)
// 🔴 บริสุทธิ์: ไม่มี I/O · ไม่อ่านนาฬิกา (now มาจากผู้เรียก) · สตางค์จำนวนเต็มเสมอ
// 🔴 คืนเงินเต็ม 100% ของเงินที่รับ (N4 · N9): แบ่งตามใบรับจริง — ไม่ใช้สัดส่วนของ snapshot (มัดจำ TRIP_ONLY ไม่มีเก็บแทนในใบรับ ⇒ กัน OVER_REFUND)
// ─────────────────────────────────────────────────────────────
import { addDaysYmd, localToUtc, utcToLocal } from "./departures-core";

// ── T1.6a1 cancel-departure-core ──
/** = CHECK TripDeparture_cancelKind_check */
export const CANCEL_KINDS = ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"] as const;
export type CancelKind = (typeof CANCEL_KINDS)[number];
/** = CHECK TripDepartureCancelOutcome_choice_check (MOVED เขียนใน a2 · AGENCY_MONEY_HELD = เอเจนซี่มีเงิน · N11) */
export const CANCEL_OUTCOMES = ["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD"] as const;
export type CancelOutcome = (typeof CANCEL_OUTCOMES)[number];
/** ช่องทางความยินยอมของการย้าย (a2 · N6) */
export const CONSENT_CHANNELS = ["PHONE", "LINE", "EMAIL", "IN_PERSON", "AGENT"] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];
/** ทางเลือกของ T22 ที่ใบนี้รับ (CREDIT ปิดตามมติ 7) */
export const CANCEL_OPTION_KEYS = ["MOVE_DATE", "REFUND_100"] as const;

/** เส้นตาย = สิ้นวัน (23:59:59.999 เวลาหน่วย) ของ วันนี้ตามเวลาหน่วย + days (เลยเวลาออกเดิมได้ · N7) */
export function decideByOf(now: Date, days: number, tz: string): Date {
  const d = Number.isSafeInteger(days) && days > 0 ? days : 0;
  const today = utcToLocal(tz, now).ymd;
  return new Date(localToUtc(tz, addDaysYmd(today, d + 1), 0).getTime() - 1);
}
/** T22 ⇒ ทางเลือกของรอบที่ยกเลิก: ตัด CREDIT (มติ 7) · REFUND_100 ใส่เสมอ (N9) · ลำดับ MOVE_DATE → REFUND_100 */
export function cancelOptionsOf(t22: { options?: readonly unknown[] | null } | null | undefined): string[] {
  const has = new Set((Array.isArray(t22?.options) ? t22.options : []).filter((x): x is string => typeof x === "string"));
  return CANCEL_OPTION_KEYS.filter((k) => k === "REFUND_100" || has.has(k));
}
/** ผลของแถว + "เลยเส้นตาย" (N1: choice PENDING ∧ now > decideBy) */
export function cancelOutcomeOf(row: { choice: string }, now: Date, decideBy: Date | null): { choice: string; overdue: boolean } {
  return { choice: row.choice, overdue: row.choice === "PENDING" && decideBy !== null && now.getTime() > decideBy.getTime() };
}
// ── T1.6a2 ▸ ย้ายรอบ (ใบสั่ง §4.2 · มติ A6 A8) ──
/** ข้อเท็จจริงของรอบปลายทาง (อ่านจากแถวรอบ · saleBlock = เหตุขายไม่ได้ทางช่อง COUNTER จาก blockOf · free = capacity − sold − held − reserved) */
export type MoveTargetFacts = { id: string; productId: string; optionId: string | null; deckPlanVersionId: string | null; localDate: string; startsAt: Date; status: string; cancelKind: string | null; free: number; saleBlock: string | null };
export type MoveSource = { departureId: string; productId: string; optionId: string | null; deckPlanVersionId: string | null; localDate: string; seats: number };
/** ปลายทางใช้ได้หรือไม่ (null = ได้): สินค้า/ตัวเลือก/ผังเดียวกัน · ไม่ยกเลิก · ยังไม่เริ่ม · ขายทาง COUNTER ได้ · |Δวัน| ≤ X16 (จาก snapshot) · ที่ไม่พอ ⇒ SOLD_OUT */
export function moveTargetProblemOf(src: MoveSource, t: MoveTargetFacts | null, now: Date, x16: number | null): "MOVE_TARGET_INVALID" | "SOLD_OUT" | null {
  if (!t || t.id === src.departureId || t.productId !== src.productId || t.optionId !== src.optionId || t.deckPlanVersionId !== src.deckPlanVersionId) return "MOVE_TARGET_INVALID";
  if (t.cancelKind !== null || !["OPEN", "GUARANTEED", "FULL"].includes(t.status) || t.startsAt.getTime() <= now.getTime() || t.saleBlock !== null) return "MOVE_TARGET_INVALID";
  const days = Math.abs(Date.parse(`${t.localDate}T00:00:00Z`) - Date.parse(`${src.localDate}T00:00:00Z`)) / 86_400_000;
  if (x16 === null || !Number.isFinite(days) || days > x16) return "MOVE_TARGET_INVALID";
  return t.status !== "FULL" && t.free >= src.seats ? null : "SOLD_OUT";
}
/** บันทึกความยินยอมต้องไม่มีเบอร์โทร (เลข ≥ 9 หลักติดกันหรือคั่นด้วยขีด/ช่องว่าง) หรืออีเมล (A6 · CONSENT_NOTE_PII) */
export function consentNoteHasPii(note: string): boolean {
  const phone = (note.match(/\+?\d[\d\s().-]{7,}\d/g) ?? []).some((m) => m.replace(/\D/g, "").length >= 9);
  return phone || /[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(note);
}
/** เวลาจากฟอร์ม/บริการ: ISO ที่มีเขตเวลา (Z หรือ ±hh:mm) หรือ datetime-local "YYYY-MM-DDTHH:mm" ตามเวลาหน่วย (C5) · อื่น ⇒ null */
export function instantOf(s: string, tz: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (m) return Number(m[2]) < 24 && Number(m[3]) < 60 ? localToUtc(tz, m[1] ?? "", Number(m[2]) * 60 + Number(m[3])) : null;
  const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(s) ? Date.parse(s) : Number.NaN;
  return Number.isFinite(t) ? new Date(t) : null;
}
// ── /T1.6a2 ──
/** คืนเต็มจากใบรับจริง — ตัวคิดอยู่ใน money-core (ไฟล์บริสุทธิ์ของเงิน · import ได้แค่ money-math/snapshot/booking-core) ส่งออกต่อที่นี่ตามสัญญา §5.4 */
export { fullRefundSplitOf, type CancelReceipt, type FullRefundSplit } from "./money-core";
// ── /T1.6a1 cancel-departure-core ──
