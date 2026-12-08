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
export const CANCEL_OUTCOMES = ["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD", "AGENCY_SETTLED"] as const; // TRIPS A1.5a4 ▸ AGENCY_SETTLED = ร้านยกเลิกการจองเอเจนซี่ทาง cancelAgencyBooking (migration 20270204000000_trips_a15a4) ◂
/** TRIPS A1.5a4 ▸ ป้ายการ์ดของแถวผล AGENCY_SETTLED (ไทย/อังกฤษ) ◂ */
export const AGENCY_SETTLED_LABEL = { th: "ปิดกับเอเจนซี่แล้ว", en: "Settled with agency" } as const;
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
/** ตัวคั่นระหว่างตัวเลขที่ตัดทิ้งก่อนตรวจ (เว้นวรรคทุกแบบ · ขีดทุกแบบ · จุด · ทับ · วงเล็บ · จุลภาค · คำ "ต่อ") — F1 */
const DIGIT_SEP = /(\d)(?:[\s\-\u2010-\u2015\u2212._/\\()[\]{},:;·]|ต่อ)+(?=\+?\d)/g;
/** อักขระความกว้างศูนย์ (U+200B–200D · U+2060 · U+FEFF) — ตัดทิ้งก่อนตรวจ (K4) */
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;
/** F1 K4: NFKC (เลข/＠ เต็มความกว้าง) · ตัดอักขระความกว้างศูนย์ · เลขไทย ๐–๙ และอาราบิก-อินดิก (U+0660–0669 · U+06F0–06F9) → อารบิก (ทุกชุดเริ่มที่ …0 ⇒ รหัส mod 16 = ค่าเลข) */
function normalizedOf(s: string): string {
  return s.normalize("NFKC").replace(ZERO_WIDTH, "").replace(/[\u0E50-\u0E59\u0660-\u0669\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) % 16));
}
/** F1: หลัง normalize ต่อเลขที่ถูกคั่นให้เป็นก้อนเดียว ⇒ ก้อนตัวเลข (อาจขึ้นต้น +) */
function digitRunsOf(s: string): string[] {
  return normalizedOf(s).replace(DIGIT_SEP, "$1").match(/\+?\d+/g) ?? [];
}
/** F1 K4: อีเมลหลัง normalize — ＠ (NFKC) · (at) [at] {at} <at> · (dot) [dot] (.) [.] · เว้นวรรครอบ @ และ . */
function hasEmail(s: string): boolean {
  const e = normalizedOf(s).replace(/\s*[([{<]\s*at\s*[)\]}>]\s*/gi, "@").replace(/\s*[([{<]\s*(?:dot|\.)\s*[)\]}>]\s*/gi, ".").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, ".");
  return /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(e);
}
/** บันทึกความยินยอม (A6 · F1): ก้อนตัวเลข ≥ 9 หลักหลัง normalize (เบอร์ทุกแบบ) หรืออีเมล ⇒ CONSENT_NOTE_PII */
export function consentNoteHasPii(note: string): boolean {
  return digitRunsOf(note).some((r) => r.replace(/\D/g, "").length >= 9) || hasEmail(note);
}
/** เลขอ้างอิงหลักฐาน (F3): ปฏิเสธเฉพาะรูปเบอร์โทรไทย (0 + 8–9 หลัก · +66/66 + 8–9 หลัก) และอีเมล — เลขอ้างอิงธนาคารล้วนตัวเลข (เช่น 12 หลัก) ผ่าน */
export function evidenceRefHasPii(ref: string): boolean {
  return digitRunsOf(ref).some((r) => /^(?:0\d{8,9}|\+?66\d{8,9})$/.test(r)) || hasEmail(ref);
}
/** F2 F3 ▸ ผลพลาดของทางออกในลิ้นชัก ⇒ แพ้การแข่ง (อีกหน้าจอบันทึกก่อน) · เหตุที่มีข้อความเฉพาะ · ช่องของฟอร์มที่ผิด (ชื่อตาม §9 · C5) */
const FORM_FIELD: Record<string, string> = { "consent.note": "consentNote", "consent.evidenceRef": "consentEvidenceRef", "consent.at": "consentAt", "consent.channel": "consentChannel", consent: "consentNote", balanceDueAt: "balanceDueAt", targetDepartureId: "targetDepartureId", reason: "reason" };
const LOSER_REASONS: readonly unknown[] = [undefined, "CHOICE_ALREADY_MADE", "NOT_CANCELLED_BY_SHOP", "CHOICE_CHANGED"];
const OWN_TEXT = ["CONSENT_NOTE_PII", "CONSENT_AT_INVALID", "BALANCE_DUE_AT_INVALID", "MOVE_TARGET_INVALID", "SOLD_OUT", "REFUND_IN_PROGRESS", "MOVE_NOT_OFFERED", "REASON_REQUIRED"];
export function resolveFailureOf(r: { ok: boolean; code?: string; details?: unknown }): { lost: boolean; reason: string | null; field: string | null } {
  const d = typeof r.details === "object" && r.details !== null ? (r.details as Record<string, unknown>) : {};
  const f0 = Array.isArray(d.fields) && typeof d.fields[0] === "string" ? d.fields[0] : null;
  const reason = typeof d.reason === "string" && OWN_TEXT.includes(d.reason) ? d.reason : null;
  return { lost: !r.ok && r.code === "STATE_CONFLICT" && LOSER_REASONS.includes(d.reason), reason, field: f0 ? (FORM_FIELD[f0] ?? null) : null };
}
/** เวลาจากฟอร์ม/บริการ: ISO ที่มีเขตเวลา (Z หรือ ±hh:mm) หรือ datetime-local "YYYY-MM-DDTHH:mm" ตามเวลาหน่วย (C5) · อื่น ⇒ null */
export function instantOf(s: string, tz: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (m) return Number(m[2]) < 24 && Number(m[3]) < 60 ? localToUtc(tz, m[1] ?? "", Number(m[2]) * 60 + Number(m[3])) : null;
  const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(s) ? Date.parse(s) : Number.NaN;
  return Number.isFinite(t) ? new Date(t) : null;
}
// ── /T1.6a2 ──
// ── T1.6b1 ▸ งานเลยเส้นตาย + กระทบยอดของการ์ดรอบ (ใบ T1.6b §1.5 §6.2 §8.2 · มติผู้คุมรอบ 1–2) ──
/** เพดานรุ่นของคำขอที่งานยื่นต่อ (การจอง, รอบ) (M4) · ช่วงพักหลังคนถอน/ปฏิเสธคำขอติดป้าย (M3 · Q-C: ค่าคงที่ในโค้ด ไม่ใช่ค่าตั้ง) */
export const DEFAULT_GEN_CAP = 3;
export const DEFAULT_COOLDOWN_MS = 24 * 3_600_000;
/** ชื่องาน (ผู้กระทำ SYSTEM ของงาน · ส่วนหนึ่งของกุญแจคำขอ) */
export const DEFAULT_JOB = "trips.departureCancelDefault";
/** กุญแจคำขอรุ่น n ของงาน — prefix `refund:<b>:sys:<งาน>:<d>:` เป็นช่วงของดัชนี unique (tenantId, idempotencyKey) ('g' … 'h') */
export function defaultRefundKeyOf(bookingId: string, departureId: string, n: number): string {
  return `refund:${bookingId}:sys:${DEFAULT_JOB}:${departureId}:g${n}`;
}
/** แถวของกระทบยอด: heldSatang = paid − refunded ตอนนี้ · request = คำขอที่แถวผลชี้ · movedSatang = เงินที่ย้ายไป ณ ตอนย้าย (MOVED · อื่น 0) */
export type DepCancelReconRow = { choice: string; heldSatang: number; request: { status: string; amountSatang: number } | null; movedSatang: number; review?: boolean };
/** T1.6b1 r4 Q1 Q2 ▸ waiting = pending (แถวผล PENDING) + agency (AGENCY_MONEY_HELD) · review = แถวที่งานจัดเป็น ANOMALY (ไม่อยู่ใน waiting) ◂ */
export type DepCancelRecon = { heldSatang: number; refundedSatang: number; refundingSatang: number; awaitingApprovalSatang: number; toTransferSatang: number; movedSatang: number; waitingSatang: number;
  pendingSatang: number; agencySatang: number; reviewSatang: number; pendingCount: number; agencyCount: number; reviewCount: number };
const RECON_AWAITING = ["REQUESTED", "QUOTED"];
const RECON_TRANSFER = ["APPROVED", "EXECUTING", "FAILED"];
/** T1.6b1 M6 ▸ ถังของคำขอบนการ์ดรอบ — นิยามเดียวของทั้งยอด (depCancelReconOf) และจำนวน (qa/c): DONE = คืนแล้ว · AWAITING = REQUESTED/QUOTED · TRANSFER = APPROVED/EXECUTING/FAILED · ไม่ใช่แถวผล REFUND/สถานะอื่น ⇒ null ◂ */
export function reconBucketOf(choice: string, status: string | null | undefined): "DONE" | "AWAITING" | "TRANSFER" | null {
  if (choice !== "REFUND" || !status) return null;
  if (status === "DONE") return "DONE";
  return RECON_AWAITING.includes(status) ? "AWAITING" : RECON_TRANSFER.includes(status) ? "TRANSFER" : null;
}
/** held = คืนแล้ว + กำลังคืน (รออนุมัติ + ต้องโอน) + ย้าย + ยังรอ (PENDING + AGENCY_MONEY_HELD) + ต้องตรวจ (ANOMALY · r4 Q1) · ค่าที่ไม่ใช่จำนวนเต็มบวก ⇒ 0 ยกเว้นต้องตรวจ (มีเครื่องหมาย · r5) */
export function depCancelReconOf(rows: readonly DepCancelReconRow[]): DepCancelRecon {
  const r: DepCancelRecon = { heldSatang: 0, refundedSatang: 0, refundingSatang: 0, awaitingApprovalSatang: 0, toTransferSatang: 0, movedSatang: 0, waitingSatang: 0, pendingSatang: 0, agencySatang: 0, reviewSatang: 0, pendingCount: 0, agencyCount: 0, reviewCount: 0 };
  const pos = (n: number) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  for (const x of rows) {
    const k = reconBucketOf(x.choice, x.request?.status);
    const amount = pos(x.request?.amountSatang ?? 0);
    if (k === "DONE") r.refundedSatang += amount;
    if (k === "AWAITING") r.awaitingApprovalSatang += amount;
    if (k === "TRANSFER") r.toTransferSatang += amount;
    if (x.choice === "MOVED") r.movedSatang += pos(x.movedSatang);
    const waiting = x.choice === "PENDING" || x.choice === "AGENCY_MONEY_HELD";
    const k2 = !waiting ? null : x.review === true ? "review" : x.choice === "PENDING" ? "pending" : "agency";
    // r5 Q1-2 ▸ ต้องตรวจ = ยอดสุทธิจริงมีเครื่องหมาย (ANOMALY อาจติดลบ: refunded > paid) ⇒ held = ผลรวมจริง ตรงใบเงินทุกสตางค์ · ถังอื่นคงตัดค่าไม่ใช่บวกเป็น 0 ◂
    if (k2) r[`${k2}Satang` as const] += k2 === "review" ? (Number.isSafeInteger(x.heldSatang) ? x.heldSatang : 0) : pos(x.heldSatang);
    if (k2) r[`${k2}Count` as const] += 1;
  }
  r.refundingSatang = r.awaitingApprovalSatang + r.toTransferSatang;
  r.waitingSatang = r.pendingSatang + r.agencySatang;
  r.heldSatang = r.refundedSatang + r.refundingSatang + r.movedSatang + r.waitingSatang + r.reviewSatang;
  return r;
}
// ── /T1.6b1 ──
/** คืนเต็มจากใบรับจริง — ตัวคิดอยู่ใน money-core (ไฟล์บริสุทธิ์ของเงิน · import ได้แค่ money-math/snapshot/booking-core) ส่งออกต่อที่นี่ตามสัญญา §5.4 */
export { fullRefundSplitOf, type CancelReceipt, type FullRefundSplit } from "./money-core";
// ── /T1.6a1 cancel-departure-core ──
