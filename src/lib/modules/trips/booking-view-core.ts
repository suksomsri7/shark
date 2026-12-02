// ─────────────────────────────────────────────────────────────
// trips/booking-view-core.ts — ตัวช่วยบริสุทธิ์ของจอการจองฝั่งร้าน (ภาพ 18 · RUN TRIPS T1.3a §3)
// 🔴 pure ล้วน: ไม่มี import ค่า (import type เท่านั้น) · ไม่มี I/O · ไม่อ่านนาฬิกา · ไม่สุ่ม — ใช้ได้ทั้งตัวโหลด (server) และคอมโพเนนต์ (client)
// 🔴 ป้ายสถานะ · สถานะเงิน · ยอดค้าง · หน้าต่างวัน ตัดสินที่นี่/ในตัวโหลด — คอมโพเนนต์แสดงอย่างเดียว
// 🔴 เงินเป็นสตางค์จำนวนเต็มเสมอ (ไม่ผ่านทศนิยมลอย)
// ─────────────────────────────────────────────────────────────

// ═══════════════ ค่าคงที่ ═══════════════
export const BOOKING_LIST_WHENS = ["upcoming", "today", "tomorrow", "next7", "past30", "all"] as const;
export type BookingListWhen = (typeof BOOKING_LIST_WHENS)[number];
export const BOOKING_LIST_CHIPS = ["all", "day", "hold", "attention"] as const;
export type BookingListChip = (typeof BOOKING_LIST_CHIPS)[number];
/** ลำดับ = ความสำคัญ (ตัวแรกขึ้นป้าย) */
export const BOOKING_ATTENTION_KINDS = ["REFUND_OPEN", "PENDING_APPROVAL", "DEPARTURE_CANCELLED", "OVERDUE"] as const;
export type BookingAttention = (typeof BOOKING_ATTENTION_KINDS)[number];
/** ลำดับ = ลำดับตัดสิน (ตัวแรกที่จริงชนะ) */
export const BOOKING_MONEY_STATES = ["AGENT_COLLECTS", "REFUNDED", "NONE", "PAID", "PART_PAID", "UNPAID"] as const;
export type BookingMoneyState = (typeof BOOKING_MONEY_STATES)[number];
/** สถานะการจองที่ยังมียอดให้จ่าย (= OWES ของ money.ts) */
export const BOOKING_OWES_STATUSES = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID"] as const;
/** สถานะการจองที่ยังถือ/ใช้ที่นั่งของรอบ (รอบถูกยกเลิก ⇒ ต้องทำ) */
export const BOOKING_LIVE_STATUSES = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"] as const;

/** แถวการจองสูงสุดต่อจอ */
export const TRIPS_BOOKING_LIST_CAP = 100;
/** แถวคิวเอกสารเงินรอออกสูงสุดต่อจอ */
export const TRIPS_MONEY_DOCS_CAP = 100;
/** แถวรายการเงินของวันสูงสุดในกล่องเงินสดหน้าร้าน */
export const TRIPS_CASH_EVENTS_CAP = 100;

const INT4_MAX = 2_147_483_647;
const OWES: readonly string[] = BOOKING_OWES_STATUSES;
const SOLID: readonly string[] = ["CONFIRMED", "PART_PAID", "PAID"];
const DASHED: readonly string[] = ["HOLD", "PENDING"];
const ENDED_UNPAID: readonly string[] = ["EXPIRED", "CANCELLED"];

// ═══════════════ เงิน ═══════════════
/** ยอดค้างของการจอง — เฉพาะสถานะที่ยังมียอดให้จ่าย · ไม่ติดลบ */
export function outstandingOf(b: { status: string; payableSatang: number; paidSatang: number }): number {
  return OWES.includes(b.status) ? Math.max(0, b.payableSatang - b.paidSatang) : 0;
}

/** สถานะเงินของแถว (ตัวแรกที่จริงชนะ ตามลำดับ BOOKING_MONEY_STATES) */
export function moneyStateOf(b: { status: string; collectMode: string; agentAccountId: string | null; payableSatang: number; paidSatang: number; refundedSatang: number }): BookingMoneyState {
  if (b.collectMode === "AGENT" || b.agentAccountId !== null) return "AGENT_COLLECTS";
  if (b.refundedSatang > 0) return "REFUNDED";
  if (b.paidSatang === 0 && (ENDED_UNPAID.includes(b.status) || b.payableSatang === 0)) return "NONE";
  if (b.paidSatang >= b.payableSatang) return "PAID";
  if (b.paidSatang > 0) return "PART_PAID";
  return "UNPAID";
}

// ═══════════════ ป้ายสถานะ ═══════════════
export type BookingBadgeShape = "solid" | "dashed" | "alert" | "muted";
/** ป้ายของแถว: มีเรื่องต้องทำ ⇒ กรอบเตือน + เรื่องแรก · ไม่งั้นรูปทรงตามสถานะ (ทึบ = ยืนยัน · เส้นประ = ถือที่/รออนุมัติ · เทา = จบแล้ว) */
export function bookingBadgeOf(b: { status: string; attention: readonly string[] }): { kind: string; shape: BookingBadgeShape } {
  const first = b.attention[0];
  if (first !== undefined) return { kind: first, shape: "alert" };
  if (DASHED.includes(b.status)) return { kind: b.status, shape: "dashed" };
  if (SOLID.includes(b.status)) return { kind: b.status, shape: "solid" };
  return { kind: b.status, shape: "muted" };
}

// ═══════════════ วัน ═══════════════
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** วันที่ล้วนที่มีจริงในปฏิทิน ⇒ ms (UTC เที่ยงคืน) · ไม่ใช่ ⇒ null */
function ymdMs(ymd: string): number | null {
  const m = YMD_RE.exec(ymd);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === ymd ? ms : null;
}
const DAY_MS = 86_400_000;
const addDays = (ms: number, n: number): string => new Date(ms + n * DAY_MS).toISOString().slice(0, 10);

/** หน้าต่างวันเดินทางของตัวกรอง (วันตามเขตเวลาร้าน · today = YYYY-MM-DD) · when/today ผิด ⇒ null */
export function listWindowOf(when: string, today: string): { from: string | null; to: string | null } | null {
  if (typeof when !== "string" || typeof today !== "string") return null;
  const t = ymdMs(today);
  if (t === null) return null;
  switch (when) {
    case "upcoming":
      return { from: today, to: null };
    case "today":
      return { from: today, to: today };
    case "tomorrow":
      return { from: addDays(t, 1), to: addDays(t, 1) };
    case "next7":
      return { from: today, to: addDays(t, 6) };
    case "past30":
      return { from: addDays(t, -30), to: addDays(t, -1) };
    case "all":
      return { from: null, to: null };
    default:
      return null;
  }
}

// ═══════════════ ค้นหา · อ่านยอด · ปิดบังเบอร์ ═══════════════
/** รูปเลขจอง (เขียนซ้ำจาก BOOKING_CODE_RE ของ numbering.ts — ไฟล์นี้ห้าม import ค่า) */
const BOOKING_CODE_RE = /^[A-Z]{1,4}-\d{4}-\d{4,}$/;
/** ข้อความค้นที่เป็นเลขจอง ⇒ เลขจองตัวใหญ่ · ไม่ใช่ ⇒ null (ค้นด้วยชื่อ/เลขอ้างอิงแทน) */
export function bookingCodeQuery(q: string): string | null {
  if (typeof q !== "string") return null;
  const s = q.trim().toUpperCase();
  return BOOKING_CODE_RE.test(s) ? s : null;
}

/** ยอด "บาท" ที่ผู้ใช้พิมพ์ → สตางค์จำนวนเต็ม (1..2,147,483,647) · อ่านไม่ได้/ศูนย์/เกิน ⇒ null */
export function parseAmountSatang(text: string): number | null {
  if (typeof text !== "string") return null;
  const s = text.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [baht, frac = ""] = s.split(".");
  const whole = baht.replace(/^0+(?=\d)/, "");
  if (whole.length > 8) return null;
  const v = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(v) && v >= 1 && v <= INT4_MAX ? v : null;
}

/**
 * เหตุที่ยอดที่พิมพ์ใช้ไม่ได้ (ให้จอบอกตรงเรื่อง) — "format" = ไม่ใช่ตัวเลข/ทศนิยมเกิน 2 ตำแหน่ง · "zero" = ศูนย์ · "tooHigh" = เป็นตัวเลขแต่สูงเกินที่ระบบรับ
 * ใช้ได้ (parseAmountSatang ไม่ null) ⇒ null
 */
export function amountProblemOf(text: string): "format" | "zero" | "tooHigh" | null {
  if (parseAmountSatang(text) !== null) return null;
  if (typeof text !== "string") return "format";
  const s = text.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "format";
  return /^[0.]+$/.test(s) ? "zero" : "tooHigh";
}

/** เบอร์โทร → รูปปิดบัง "081-xxx-5523" (แสดงในรายละเอียดเท่านั้น) · ว่าง ⇒ null */
export function maskPhone(phone: string | null | undefined): string | null {
  if (typeof phone !== "string") return null;
  let d = phone.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("66") && d.length === 11) d = `0${d.slice(2)}`;
  if (d.length >= 9) return `${d.slice(0, 3)}-xxx-${d.slice(-4)}`;
  if (d.length >= 7) return `xxx-${d.slice(-4)}`;
  return "xxx";
}

// TRIPS W1.2b ▸ ผู้จองตามที่พิมพ์ตอนจอง (policySnapshot.booker v1 · ใบสั่ง W1.2b §4 · มติ E2 E5 E7 E9) — ไม่มีคีย์/ผิดรูป ⇒ null (ผู้เรียกถอยไป Party)
//   ป้ายลบ {v:1, erased:true} ⇒ { name: null, phone: null } = "มีคีย์ · ไม่มีข้อมูลติดต่อที่ใช้ได้" (ไม่ถอยไปเบอร์ของ Party) ◂
export type TypedBooker = { name: string | null; phone: string | null };
export function typedBookerOf(v: unknown): TypedBooker | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  if (r.v !== 1) return null;
  if (r.erased === true) return { name: null, phone: null };
  for (const k of ["name", "phone", "email"] as const) if (r[k] != null && typeof r[k] !== "string") return null;
  const str = (x: unknown): string | null => (typeof x === "string" && x.trim() ? x : null);
  return { name: str(r.name), phone: str(r.phone) };
}
/** เลขสำคัญของเบอร์ที่ normalizePartyPhone แล้ว (เกณฑ์เดียวกับ selfPhoneMatches ของ platform · มติ E2) — สั้นกว่า 8 หลัก ⇒ null */
export function bookerPhoneKey(norm: string): string | null {
  let d = norm.replace(/\D/g, "");
  if (d.startsWith("0066")) d = d.slice(4);
  else if (d.startsWith("66") && d.length >= 10) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d.length >= 8 ? d : null;
}

// TRIPS W1.4b2 ▸ เงินที่รับหลังหมดเวลา (ใบสั่ง W1.4b2 §3.3 §4.4) — ค่าเฝ้าตัวกรอง (ช่อง dep แบบ cancel:pending) · ผลคาดตามยอดที่พิมพ์ · อายุคำขอ ◂
export const LATE_LIST_DEP = "late:refund";
export const LATE_REASON_CODES: readonly string[] = ["LATE_HISTORY", "OVERPAID", "NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT", "SHORT", "PROMO_UNAVAILABLE"];
const LATE_BLOCKED: readonly string[] = ["NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT"];
export type LatePredict = { outcome: "REVIVED" | "REFUND"; reason: string | null };
/** ผลคาดที่ยอด amount จากผลคาดที่ยอด dueNow ของ quote — ลำดับเดียวกับ lateDecisionOf D1–D8 · ผิดรูป ⇒ null (ไม่ throw) */
export function latePredictOf(base: { predicted: LatePredict; dueNowSatang: number; payableSatang: number }, amountSatang: number): LatePredict | null {
  const p = base?.predicted;
  const int = (v: unknown, min: number) => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= INT4_MAX;
  if (!p || !int(amountSatang, 1) || !int(base.dueNowSatang, 0) || !int(base.payableSatang, 0)) return null;
  if (p.outcome === "REVIVED" ? p.reason !== null : p.outcome !== "REFUND" || typeof p.reason !== "string" || !LATE_REASON_CODES.includes(p.reason)) return null;
  const refund = (reason: string): LatePredict => ({ outcome: "REFUND", reason });
  if (p.reason === "LATE_HISTORY") return refund("LATE_HISTORY");
  if (amountSatang > base.payableSatang) return refund("OVERPAID");
  if (p.reason !== null && LATE_BLOCKED.includes(p.reason)) return refund(p.reason);
  if (amountSatang < base.dueNowSatang) return refund("SHORT");
  return p.reason === "PROMO_UNAVAILABLE" ? refund("PROMO_UNAVAILABLE") : { outcome: "REVIVED", reason: null };
}
const LATE_ERR_REASONS: readonly string[] = ["TENDER_NOT_ALLOWED", "AGENCY_NOT_ENABLED", "CURRENCY_NOT_THB", "NOT_EXPIRED", "NOT_LATE_PAYMENT_CASE", "BOOKER_PURGED", "REFERENCE_ALREADY_USED", "SLIP_ALREADY_USED", "SLIP_NOT_APPROVED", "SLIP_MISMATCH", "SIBLING_BOOKING", "SNAPSHOT_INVALID", "POLICIES_REQUIRED", "REFUND_REQUEST_CLOSED", "REFUND_IN_PROGRESS", "INTEGRITY", "PROMO_CHANGED"];
const LATE_ERR_CODES: readonly string[] = ["FORBIDDEN", "NOT_FOUND", "VALIDATION", "STATE_CONFLICT", "IDEMPOTENCY_CONFLICT", "BUSY"];
const LATE_ERR_NEXT: Record<string, "R" | "T"> = { VALIDATION: "R", TENDER_NOT_ALLOWED: "R", REFERENCE_ALREADY_USED: "R", SLIP_ALREADY_USED: "R", SLIP_NOT_APPROVED: "R", SLIP_MISMATCH: "R", SIBLING_BOOKING: "R", NOT_EXPIRED: "T", POLICIES_REQUIRED: "T", PROMO_CHANGED: "T", BUSY: "T" };
const LATE_ERR_KEY: Record<string, string> = { NOT_EXPIRED: "bookings.late.notYet", BOOKER_PURGED: "bookings.late.purged", SIBLING_BOOKING: "bookings.late.sibling" };
/**
 * ผลพลาดของ acceptLatePayment → คีย์ (ใต้ trips.) + ตัวแปร · id = เหตุ/รหัสที่ใช้ · next: R แก้แล้วส่งใหม่ · T ลองอีกครั้ง · L รีเฟรช + ล็อก (§4.7 · เหตุก่อนรหัส · นอกชุด ⇒ err.other)
 * Q1 ▸ openedAs = สภาพของกล่องตอนเปิด (vm.late.state) · กล่องที่เปิดมาพร้อมรับเงิน (READY) แล้วได้ NOT_EXPIRED = อีกหน้าจอยืนยัน/ฟื้นการจองไปแล้ว ⇒ แพ้การแข่ง (คีย์ revivedElsewhere · ล็อก)
 *   "ยังไม่ถูกปิดเป็นหมดเวลา" (notYet · ลองอีกครั้ง) ใช้เมื่อกล่องเปิดมาในสภาพนั้น หรือไม่ระบุสภาพ ◂
 */
export function lateFailKeyOf(fail: { code?: unknown; details?: unknown }, openedAs?: "READY" | "NOT_EXPIRED_YET"): { key: string; vars: Record<string, string>; id: string; next: "R" | "T" | "L" } {
  const d = typeof fail?.details === "object" && fail.details !== null ? (fail.details as Record<string, unknown>) : {};
  const known = typeof d.reason === "string" && LATE_ERR_REASONS.includes(d.reason);
  const id = known ? String(d.reason) : typeof fail?.code === "string" && LATE_ERR_CODES.includes(fail.code) && !(fail.code === "VALIDATION" && typeof d.reason === "string") ? fail.code : "other"; // L4 ▸ VALIDATION + เหตุนอกชุด ⇒ other (ล็อก) ◂
  if (id === "NOT_EXPIRED" && openedAs === "READY") return { key: "bookings.late.revivedElsewhere", vars: {}, id, next: "L" };
  return { key: LATE_ERR_KEY[id] ?? `bookings.late.err.${id}`, vars: id === "SIBLING_BOOKING" ? { code: typeof d.siblingCode === "string" ? d.siblingCode : "" } : {}, id, next: LATE_ERR_NEXT[id] ?? "L" };
}
/** L2 ▸ ยอดในกล่องรับเงินหลังหมดเวลา: จุลภาคเฉพาะตัวคั่นหลักพันที่ถูกรูป · ช่องว่างกลางเลข/"2100,00"/"1,2,3" ⇒ format (ไม่แตะ parseAmountSatang ของกล่องรับเงินปกติ) ◂ */
export function lateAmountOf(text: string): { satang: number | null; problem: "format" | "zero" | "tooHigh" | null } {
  const s = typeof text === "string" ? text.trim() : "";
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s)) return { satang: null, problem: "format" };
  const satang = parseAmountSatang(s);
  return { satang, problem: satang === null ? amountProblemOf(s) : null };
}
/** จำนวนวันเต็มจาก ymd ถึง today (วันตามเขตเวลาร้าน · ≥ 0) · ผิดรูป ⇒ null */
export function lateAgeDaysOf(today: string, ymd: string): number | null {
  const a = ymdMs(today), b = ymdMs(ymd);
  return a === null || b === null ? null : Math.max(0, Math.round((a - b) / DAY_MS));
}

// ═══════════════ คีย์กันกดซ้ำต่อเจตนา ═══════════════
/** FNV-1a 32 บิต ของข้อความ (หน่วยรหัส UTF-16) ⇒ hex 8 ตัว */
function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h ^= c & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= c >>> 8;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
const alnum = (s: string, max: number): string => String(s).replace(/[^A-Za-z0-9]/g, "").slice(0, max);
/**
 * คีย์กันซ้ำของ "เจตนาเดียว" = `${prefix}_${seed}_${hash(parts)}` — seed สุ่มครั้งเดียวตอนเปิดกล่อง · ค่าเดียวกัน ⇒ คีย์เดียวกัน (กดซ้ำ/ส่งซ้ำ = ผลเดิม)
 * ส่วนใดเปลี่ยน ⇒ คีย์ใหม่ · รูป [A-Za-z0-9_-]{8,100} (ยาวสุด 12 + 1 + 40 + 1 + 8 = 62)
 */
export function intentKey(prefix: string, seed: string, parts: readonly (string | number | boolean | null)[]): string {
  return `${alnum(prefix, 12)}_${alnum(seed, 40)}_${fnv1a(JSON.stringify(parts))}`;
}
