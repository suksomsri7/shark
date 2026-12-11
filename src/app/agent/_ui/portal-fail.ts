// ข้อความผลล้มของพอร์ทัลมือถือ (RUN TRIPS A2.1 รอบ b · ใบ A2.1 §5) — รหัส (+ เหตุ) ของบริการ ⇒ คีย์ข้อความ portal.err.* (ไทย/อังกฤษ ภาษาคนทั่วไป + ทางไปต่อ)
// ไม่ใช้ข้อความดิบของบริการ (มีแต่ภาษาไทย/ถ้อยคำระบบ) · รหัสที่ไม่รู้จัก ⇒ ข้อความกลาง
type T = (key: string, values?: Record<string, string | number>) => string;
export type FailIn = { ok: boolean; code?: string; reason?: string; retryAfterSec?: number; cause?: string };

const CLOSED = new Set(["SLOT_CLOSED", "AGENT_STOP_SELL", "CUTOFF", "CUTOFF_PASSED", "STATUS", "STARTED", "STOP_SELL", "SETTINGS"]);
const DIRECT = new Set([
  "NOT_FOUND", "CREDIT_LIMIT", "WALLET_INSUFFICIENT", "OVERDUE", "AGENT_SUSPENDED", "PRICE_CHANGED", "HOLD_EXPIRED", "SOLD_OUT", "HOLD_LIMIT", "REQUIRES_APPROVAL",
  "CURRENCY_NOT_ALLOWED", "IDEMPOTENCY_CONFLICT", "BUSY", "VALIDATION", "NETWORK", "FORM_USED",
]);

/** คีย์ข้อความของผลล้ม (ใต้ portal.err) */
export function failKey(r: FailIn, payMethod?: string | null): string {
  const k = keyOf(r);
  // F3: บัญชีกระเป๋าเงิน — "วงเงินไม่พอ" ของบริการคือเงินในกระเป๋าไม่พอ
  return payMethod === "WALLET" && k === "CREDIT_LIMIT" ? "WALLET_INSUFFICIENT" : k;
}
function keyOf(r: FailIn): string {
  const c = r.code ?? "";
  const why = r.reason ?? "";
  // ทางถือ: บริการบอกเหตุใน cause (หมดที่ · เกินเพดานถือ · โควตาหมด · ปิดขาย) — ใช้ก่อนรหัส
  if (r.cause === "SOLD_OUT" || r.cause === "HOLD_LIMIT" || r.cause === "QUOTA") return r.cause;
  if (r.cause === "CLOSED") return "CLOSED";
  if (c === "WRONG_HOST" || c === "UNAVAILABLE") return "UNAVAILABLE";
  if (c === "FORBIDDEN") return why === "SHOP_COLLECTS_A18" ? "SHOP_COLLECTS" : why === "AGENCY_NOT_ENABLED" ? "NOT_ENABLED" : why === "SESSION" ? "SESSION" : "ROLE";
  if (c === "VALIDATION" && why === "NET_NOT_YET") return "NET_NOT_YET";
  if (c === "BAD_STATE" && why === "PRICE_INVALID") return "PRICE_INVALID";
  // ทางถือ (agencyFailOfTrips): รหัสของ trips ที่ไม่อยู่ในรายการ agency มาเป็น BAD_STATE + reason = รหัสเดิม (SOLD_OUT · QUOTA · HOLD_LIMIT · CUTOFF_PASSED …)
  if (c === "BAD_STATE" && why && why !== "BAD_STATE") {
    const k = keyOf({ ok: false, code: why });
    if (k !== "OTHER") return k;
  }
  if (c === "BAD_STATE" || CLOSED.has(c) || CLOSED.has(why)) return "CLOSED";
  if (c === "QUOTA" || c === "QUOTA_ONLY") return "QUOTA";
  if (c === "BELOW_MIN_SELL_PRICE" || c === "MARKUP_OVER_CAP") return "SELL_PRICE";
  if (c === "RATE_LIMITED") return "RATE_LIMITED";
  return DIRECT.has(c) ? c : "OTHER";
}
/** ข้อความผลล้ม (แปลแล้ว) — t = useTranslations("agent.portal") */
export function failText(t: T, r: FailIn, payMethod?: string | null): string {
  const k = failKey(r, payMethod);
  if (k === "RATE_LIMITED") return t("err.RATE_LIMITED", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) });
  return t(`err.${k}`);
}
/** ปล่อยที่/ถอนคำขอไม่สำเร็จ: รายการเปลี่ยนไปแล้ว (หมดเวลา · ยืนยันแล้ว · ร้านตอบแล้ว) ⇒ ข้อความตรงเหตุ ไม่ใช้ข้อความของการจอง */
export function releaseFailText(t: T, r: FailIn): string {
  return r.code === "NOT_FOUND" || r.code === "BAD_STATE" ? t("err.RELEASE_GONE") : failText(t, r);
}
