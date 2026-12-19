// ─────────────────────────────────────────────────────────────
// platform/ticket-buy-core.ts — ส่วนบริสุทธิ์ของชั้นหน้าเว็บซื้อตั๋ว (RUN TRIPS K1.3 a2 · ไม่มี I/O)
// ใบ ledger/trips-briefs/K1.3-current.md (รอบ a2) §2 §4 §6 · K1.3.md §3.6
//   ชื่อคุกกี้ · รหัสผลพลาดของลูกค้า 19 ตัว · ชนิดผล · ตารางแปลงรหัสบริการ (si + public-buy) → รหัสลูกค้า
// 🔴 ตารางแปลงไม่ส่ง details/messageTh/retryable ของบริการต่อ (capKey · เวลาถือของคนอื่น · id) · อินพุตเสีย/getter โยน ⇒ BUSY ไม่ throw
// ─────────────────────────────────────────────────────────────

/** ชื่อคุกกี้ (ทุกตัว httpOnly · SameSite=Lax · Secure · path = /s/<ร้าน>/<หน่วย>/ticket) */
export const TICKET_COOKIES = Object.freeze({ device: "tk_dev", hold: "tk_hold", order: "tk_ord" } as const);

/** รหัสผลพลาดที่ลูกค้า/จอเห็น (19 ตัว · ใบ §6) */
export const TICKET_BUY_ERROR_CODES = [
  "NOT_FOUND",
  "RATE_LIMITED",
  "INVALID",
  "TOO_FAST",
  "STALE_FORM",
  "PRICE_CHANGED",
  "SOLD_OUT",
  "SLOT_CLOSED",
  "CUTOFF_PASSED",
  "HOLD_EXPIRED",
  "HOLD_LIMIT",
  "TOO_MANY",
  "TOO_LATE",
  "NO_RECEIVER",
  "EVENT_CLOSED",
  "STATE_CHANGED",
  "NO_PAYMENT_NEEDED",
  "BUSY",
  "UNAVAILABLE",
] as const;
export type TicketBuyErrorCode = (typeof TICKET_BUY_ERROR_CODES)[number];

/** คุกกี้ที่ผู้เรียก (route) ต้องตั้ง · maxAgeSec 0 = ลบ */
export type TicketCookie = { name: string; value: string; maxAgeSec: number; path: string; httpOnly: true; sameSite: "lax"; secure: true };
/** เหตุของ RATE_LIMITED: เกินเพดาน · ตัวจำกัดล่ม (ปิด) · อ่าน IP ไม่ได้ */
export type TicketRateReason = "LIMIT" | "LIMITER_DOWN" | "NO_CLIENT";
export type TicketBuyFail = {
  ok: false;
  code: TicketBuyErrorCode;
  setCookies: TicketCookie[];
  fields?: string[];
  totalSatang?: number;
  retryAfterSec?: number;
  reason?: TicketRateReason;
};

// ── ค่าคงที่ของด่าน (ใบ §3 §4 §5 · OQ279) ──
/** ถังอ่าน: 60 ครั้ง/นาที/IP (ทุกฟังก์ชัน · ข้ามร้าน) */
export const TICKET_READ_LIMIT = Object.freeze({ limit: 60, windowMs: 60_000 });
/** ถังถือ: 10 ครั้ง/ชม./IP/ร้าน */
export const TICKET_HOLD_LIMIT = Object.freeze({ limit: 10, windowMs: 3_600_000 });
/** ถังยืนยัน: 10 ครั้ง/ชม./IP/ร้าน */
export const TICKET_CONFIRM_LIMIT = Object.freeze({ limit: 10, windowMs: 3_600_000 });
/** ตัวจำกัดล่ม/อ่าน IP ไม่ได้ ⇒ บอกให้ลองใหม่หลังกี่วินาที */
export const TICKET_LIMITER_DOWN_RETRY_SEC = 30;
/** nonce ของฟอร์ม: อายุขั้นต่ำ (กันบอต) · อายุสูงสุด */
export const TICKET_FORM_MIN_SEC = 1;
export const TICKET_FORM_MAX_SEC = 7_200;
/** เพดานตั๋วต่อ hold (Q8 · เท่า PUBLIC_MAX_QTY ของบริการ) */
export const TICKET_MAX_QTY = 20;
/** อายุคุกกี้ */
export const TICKET_DEVICE_MAX_AGE_SEC = 365 * 86_400;
export const TICKET_ORDER_MAX_AGE_SEC = 180 * 86_400;
export const TICKET_HOLD_COOKIE_MAX_SEC = 7_200;
/** จำนวนออเดอร์ล่าสุดที่ tk_ord จำ (≥ 5) */
export const TICKET_ORDER_KEEP = 8;
/** ช่วงวันค่าเริ่มของรายการงาน (วันนี้ไทย .. +90) · ช่วงของหน้าเลือกรอบ (7 วัน) */
export const TICKET_SHOP_DAYS = 90;
export const TICKET_PICK_DAYS = 7;

// ── ตารางแปลง (ใบ §6) ──
const SAME: ReadonlySet<string> = new Set([
  "SLOT_CLOSED",
  "CUTOFF_PASSED",
  "PRICE_CHANGED",
  "HOLD_LIMIT",
  "RATE_LIMITED",
  "BUSY",
  "EVENT_CLOSED",
  "TOO_LATE",
  "NO_RECEIVER",
  "NO_PAYMENT_NEEDED",
  "NOT_FOUND",
]);
const MAP: Readonly<Record<string, TicketBuyErrorCode>> = Object.freeze({
  FORBIDDEN: "NOT_FOUND",
  HOLD_NOT_FOUND: "HOLD_EXPIRED",
  HOLD_EXPIRED: "HOLD_EXPIRED",
  SOLD_OUT: "SOLD_OUT",
  INSUFFICIENT_ALLOTMENT: "SOLD_OUT",
  BERTH_TAKEN: "SOLD_OUT",
  IDEMPOTENCY_CONFLICT: "STALE_FORM",
  STATE_CONFLICT: "STATE_CHANGED",
  KIND_NOT_SUPPORTED: "UNAVAILABLE",
  CURRENCY_NOT_ALLOWED: "UNAVAILABLE",
  BELOW_MIN_SELL_PRICE: "UNAVAILABLE",
  DISCOUNT_OVER_CAP: "UNAVAILABLE",
  AGENT_SUSPENDED: "UNAVAILABLE",
  CREDIT_LIMIT: "UNAVAILABLE",
  REQUIRES_APPROVAL: "UNAVAILABLE",
  UNKNOWN: "BUSY",
});
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * ผลพลาดของบริการ (si `SellResult` หรือ public-buy `PublicBuyFail`) ⇒ `{ ok:false, code }` ของลูกค้า (+ `fields:["phone"]` กรณีเบอร์ผิด)
 * ไม่ส่งค่าอื่นของบริการต่อ · รหัสไม่รู้จัก/อินพุตเสีย/อ่านแล้วโยน ⇒ BUSY
 */
export function ticketBuyFailOf(r: unknown): { ok: false; code: TicketBuyErrorCode; fields?: string[] } {
  try {
    if (!isRec(r)) return { ok: false, code: "BUSY" };
    const code = r.code;
    if (typeof code !== "string") return { ok: false, code: "BUSY" };
    if (code === "VALIDATION") {
      const d = r.details;
      const reason = isRec(d) ? d.reason : undefined;
      const fields = isRec(d) ? d.fields : undefined;
      if (reason === "MAX_QTY") return { ok: false, code: "TOO_MANY" };
      if (Array.isArray(fields) && fields.includes("booker.phone")) return { ok: false, code: "INVALID", fields: ["phone"] };
      return { ok: false, code: "UNAVAILABLE" };
    }
    if (SAME.has(code)) return { ok: false, code: code as TicketBuyErrorCode };
    const m = Object.prototype.hasOwnProperty.call(MAP, code) ? MAP[code] : undefined;
    return { ok: false, code: m ?? "BUSY" };
  } catch {
    return { ok: false, code: "BUSY" };
  }
}
