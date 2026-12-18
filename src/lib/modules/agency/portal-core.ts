// ─────────────────────────────────────────────────────────────
// agency/portal-core.ts — แกนบริสุทธิ์ของพอร์ทัลเอเจนซี่ · RUN TRIPS A2.1a (ใบสั่ง ledger/trips-briefs/A2.1.md §2 §3 + มติผู้คุม รอบ 1 D1–D3 m3 m4 · รอบ 2)
//   PortalScope (ขอบเขตของคำขอ — สร้างที่ platform/agent-auth.ts เท่านั้น) · ตัวกรองบัญชีตามขอบเขต · "3 ตัวเลข" threeNumbersOf · รูปคีย์ฟอร์ม
//
// 🔴 ไม่มีสูตรเงินใหม่: ทุกตัวเลขอ่านตรงจาก PricedQuote.commission / totals (quoteTripLine ตัวเดียวกับทางยืนยัน) — การลบเดียวที่นี่คือ
//    "วงเงินหลังจอง" = วงเงินเหลือ − ยอดส่งร้าน (ใบ §2 "คิดใน threeNumbersOf ไม่ใช่จอ")
// 🔴 VM = อ็อบเจ็กต์ใหม่จากรายการช่องอนุญาตเท่านั้น (ห้าม spread/ลบช่อง · D3) — ไม่มี priceTrace refId rateSource agentAccountId policySnapshot คำเตือนต้นทุน
// 🔴 ไฟล์บริสุทธิ์: ไม่ import ฐาน/ค่าตั้ง/บริการ (import type เท่านั้น)
// ─────────────────────────────────────────────────────────────
import type { PricedQuote } from "@/lib/modules/trips";
import type { AgencyErrorCode, AgencyFail } from "./accounts-core";
import type { AgentRole } from "./identity-core";
import { csvCell } from "@/lib/core/csv"; // TRIPS A2.3a ▸ ตัวครอบเซลล์ตัวเดียวของระบบ (ไม่แก้ core/csv.ts · M5) ◂

/** ขอบเขตของคำขอพอร์ทัล: ร้านใน URL × บัญชีของตัวตนผู้ใช้ที่ร้านนั้น × สมาชิก active (agent-auth สร้างจาก session + agentScope เท่านั้น) */
export type PortalScope = { readonly agentUserId: string; readonly tenantId: string; readonly agentAccountId: string; readonly memberId: string; readonly role: AgentRole };

/** D2: ตัดรายการบัญชีของผู้ใช้ (listAgentAccountsOfUser) ให้เหลือแถวที่ตรงขอบเขตทั้งร้านและบัญชี — ไม่ใช้ค่าขอบเขตแทนรายการ */
export function accountsInScope<T extends { tenantId: string; agentAccountId: string }>(all: readonly T[], scope: { tenantId: string; agentAccountId: string } | undefined): T[] {
  return scope ? all.filter((x) => x.tenantId === scope.tenantId && x.agentAccountId === scope.agentAccountId) : [...all];
}

/** คีย์ฟอร์ม (สร้างที่เซิร์ฟเวอร์ตอนเปิดฟอร์ม · m1): 22 ตัว [A-Za-z0-9_-] · คีย์ถือ pbh_<คีย์> · คีย์ยืนยัน pbc_<คีย์> (ไม่มี ':' ให้ตรง PLACE_INPUT) */
export const PORTAL_FORM_KEY_RE = /^[A-Za-z0-9_-]{22}$/;
export const portalHoldKey = (formKey: string): string => `pbh_${formKey}`;
export const portalConfirmKey = (formKey: string): string => `pbc_${formKey}`;

/** บทบาทที่ถือ/ยืนยัน/ปล่อยได้ (ตาราง §3) — ACCOUNTING อ่านอย่างเดียว */
export const PORTAL_SELL_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN", "SALES"]);

/** เหตุที่จองผ่านพอร์ทัลไม่ได้ (D1 · มติรอบ 2 ข้อ 5–6) */
/** PRICE_INVALID = ช่องเงินหลักของใบเสนอไม่ใช่สตางค์จำนวนเต็ม (m5 · ไม่แสดง 0 แทน) */
export type PortalBlockReason = "NET_NOT_YET" | "SHOP_COLLECTS_A18" | "AGENCY_NOT_ENABLED" | "PRICE_INVALID";
/** คำเตือนที่ส่งออกได้ (D3 · รายการอนุญาต) */
const WARN_ALLOW: ReadonlySet<string> = new Set(["AGENT_ACTUAL_SALE_MISSING"]); // มติรอบ 3 ข้อ 4: ตัด W05 (คำเตือนต้นทุน ไม่ส่งให้เอเจนซี่)

/** วงเงินของบัญชี (รูปผลของ myMoney/myMoneyInScope — รับทั้งผลพลาดแล้วถือว่าไม่มี) */
export type PortalMoneyIn = { ok: true; method: string; creditLeftSatang: number | null; overdue: boolean } | { ok: false } | null | undefined;

/** "3 ตัวเลข" + บรรทัดย่อย (สตางค์จำนวนเต็ม) */
export type Numbers = {
  /** เก็บลูกค้า (โหมดคอมฯ + เอเจนซี่เก็บ = ยอดที่ลูกค้าจ่าย) · NET/MARKUP/ร้านเก็บ ⇒ null (m4) */
  collectFromCustomerSatang: number | null;
  /** ส่งร้าน (ร้านเก็บ ⇒ null) */
  remitToShopSatang: number | null;
  /** ฉันได้ (โหมดคอมฯ = คอมฯ ก่อนหัก ณ ที่จ่าย) · ช่องเงินหลักเสีย ⇒ null (m5) */
  agentEarnsSatang: number | null;
  commissionSatang: number | null;
  commissionVatSatang: number;
  whtSatang: number;
  /** หัก ณ ที่จ่ายบวกกลับในยอดส่งร้าน (gross-up) */
  whtGrossUp: boolean;
  /** ใครออกหนังสือรับรองหัก ณ ที่จ่าย */
  whtRemitter: "SHOP" | "AGENT_ON_BEHALF" | "NONE";
  /** ค่าเก็บแทน (ไม่คิดคอมฯ) */
  passThroughSatang: number;
  mode: "COMMISSION_PCT" | "COMMISSION_FIXED" | "NET" | "MARKUP" | null;
  rateBp: number | null;
  fixedSatang: number | null;
  payMethod: string | null;
  /** วงเงินเหลือก่อนจอง (CREDIT) · PAY_NOW/ไม่รู้ ⇒ null */
  creditLeftSatang: number | null;
  /** วงเงินหลังจอง = วงเงินเหลือ − ส่งร้าน · PAY_NOW/ไม่รู้ ⇒ null */
  creditLeftAfterSatang: number | null;
  overdue: boolean;
  bookable: boolean;
  blockReason: PortalBlockReason | null;
  warnings: string[];
};

const int = (v: unknown): number => (typeof v === "number" && Number.isSafeInteger(v) ? v : 0);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

/**
 * VM ของใบเสนอราคาเอเจนซี่ (บริสุทธิ์ · ไม่แก้อินพุต · เรียกซ้ำได้ผลเดิม) — แหล่งเดียว = quote.commission/totals ของ quoteTripLine (D3)
 * NET/MARKUP หรือมีราคาขายขั้นต่ำ (คำเตือน AGENT_ACTUAL_SALE_MISSING จากด่านขั้นต่ำของแกน) ⇒ bookable false · NET_NOT_YET (D1) · ร้านเก็บ ⇒ SHOP_COLLECTS_A18
 */
export function threeNumbersOf(quote: PricedQuote, money: PortalMoneyIn): Numbers {
  const c = quote.commission;
  const totals = quote.totals;
  const warnCodes = (Array.isArray(quote.warnings) ? quote.warnings : []).map((w) => w.code);
  const pt = int(totals?.passThroughSatang);
  const m = money && money.ok === true ? money : null;
  const payMethod = m ? m.method : null;
  const credit = m && m.method !== "PAY_NOW" && typeof m.creditLeftSatang === "number" ? m.creditLeftSatang : null;
  const warnings = [...new Set(warnCodes.filter((w) => WARN_ALLOW.has(w)))];
  if (!c) {
    return { collectFromCustomerSatang: null, remitToShopSatang: null, agentEarnsSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, whtGrossUp: false, whtRemitter: "NONE", passThroughSatang: pt,
      mode: null, rateBp: null, fixedSatang: null, payMethod, creditLeftSatang: credit, creditLeftAfterSatang: null, overdue: m ? m.overdue === true : false, bookable: false, blockReason: "AGENCY_NOT_ENABLED", warnings };
  }
  const net = c.mode === "NET" || c.mode === "MARKUP";
  const minSell = warnCodes.includes("AGENT_ACTUAL_SALE_MISSING");
  const shopCollects = c.collectMode !== "AGENT_COLLECTS";
  const blockReason0: PortalBlockReason | null = shopCollects ? "SHOP_COLLECTS_A18" : net || minSell ? "NET_NOT_YET" : null;
  // m5: ช่องเงินหลักที่จอใช้ (เก็บลูกค้า · ส่งร้าน · ฉันได้ · คอมฯ) ต้องเป็นสตางค์จำนวนเต็ม — ไม่ใช่ ⇒ ปิดจอง + เหตุ PRICE_INVALID · ช่องนั้นเป็น null (ไม่แสดง 0)
  const badMoney = (!shopCollects && !net && !isInt(c.collectFromCustomerSatang)) || (!shopCollects && !isInt(c.remitToShopSatang)) || !isInt(c.agentEarnsSatang) || !isInt(c.commissionSatang);
  const blockReason: PortalBlockReason | null = badMoney ? "PRICE_INVALID" : blockReason0;
  const remit = shopCollects || badMoney ? null : int(c.remitToShopSatang);
  return {
    collectFromCustomerSatang: shopCollects || net || badMoney ? null : int(c.collectFromCustomerSatang),
    remitToShopSatang: remit,
    agentEarnsSatang: badMoney ? null : int(c.agentEarnsSatang),
    commissionSatang: badMoney ? null : int(c.commissionSatang),
    commissionVatSatang: int(c.commissionVatSatang),
    whtSatang: int(c.wht?.whtSatang),
    whtGrossUp: c.wht?.grossUp === true,
    whtRemitter: c.wht?.remitter === "SHOP" || c.wht?.remitter === "AGENT_ON_BEHALF" ? c.wht.remitter : "NONE",
    passThroughSatang: pt,
    mode: c.mode,
    rateBp: typeof c.rateBp === "number" ? c.rateBp : null,
    fixedSatang: typeof c.fixedSatang === "number" ? c.fixedSatang : null,
    payMethod,
    creditLeftSatang: credit,
    creditLeftAfterSatang: credit !== null && remit !== null ? credit - remit : null,
    overdue: m ? m.overdue === true : false,
    bookable: blockReason === null,
    blockReason,
    warnings,
  };
}

/** จำนวนที่นั่งของใบเสนอ (ประเภทผู้เดินทางที่ใช้ความจุ) = qty ของ hold ที่ต้องถือ */
export function seatsOf(quote: PricedQuote): number {
  return quote.items.filter((i) => i.kind === "SEAT" && i.usesCapacity).reduce((s, i) => s + int(i.qty), 0);
}

// ═══════════════ งานเสริมหลังจอ b (เพิ่มฟิลด์อ่านอย่างเดียว · ไม่มีสูตรเงิน) ═══════════════
/** ข้อความสองภาษา (title/label JSON ของร้าน · en ว่าง ⇒ th — กติกาเดียวกับแค็ตตาล็อก) */
export type PortalText = { th: string; en: string };
export function portalTextOf(v: unknown): PortalText {
  const r = typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  const th = r && typeof r.th === "string" ? r.th : "";
  return { th, en: r && typeof r.en === "string" ? r.en : th };
}
/** นาทีจากเที่ยงคืน (เวลาร้าน) ⇒ "HH:mm" */
export const portalHhmm = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** ประเภทผู้เดินทางที่ขายได้ของสินค้า (active · เรียงตามร้านตั้ง) — paxTypeId ชุดเดียวกับที่ portalQuote/portalBook/portalConfirm รับ */
export type PortalPaxType = { paxTypeId: string; label: PortalText; countsCapacity: boolean; minAge: number | null; maxAge: number | null };

/** รหัสผลล้มของ trips ที่ตัวห่อส่งผ่าน (failOfTrips — ไม่อยู่ใน AGENCY_ERROR_CODES) · ชนิดเท่านั้น ค่าเดิมทุกไบต์ */
export type PortalTripsFailCode =
  | "PRICE_CHANGED" | "CREDIT_LIMIT" | "WALLET_INSUFFICIENT" | "OVERDUE" | "AGENT_SUSPENDED" | "HOLD_EXPIRED" | "SLOT_CLOSED" | "AGENT_STOP_SELL" | "REQUIRES_APPROVAL"
  | "QUOTA" | "HOLD_LIMIT" | "SOLD_OUT" | "CUTOFF_PASSED" | "CURRENCY_NOT_ALLOWED" | "BELOW_MIN_SELL_PRICE" | "MARKUP_OVER_CAP";
export type PortalFailCode = AgencyErrorCode | PortalTripsFailCode;
/** เหตุของการถือไม่สำเร็จ (ทางถือส่ง BAD_STATE + reason = รหัส trips) — จอแยกได้โดยไม่อ่าน reason */
export type PortalHoldCause = "SOLD_OUT" | "HOLD_LIMIT" | "QUOTA" | "CLOSED";
/** ผลล้มของตัวห่อพอร์ทัล: AgencyFail + รหัสของ trips ในชนิด · holdId (ยืนยันล้มหลังถือ) · cause (ทางถือ) */
export type PortalFail = Omit<AgencyFail, "code"> & { code: PortalFailCode; holdId?: string; cause?: PortalHoldCause };
const HOLD_CAUSE: ReadonlyMap<string, PortalHoldCause> = new Map<string, PortalHoldCause>([
  ["SOLD_OUT", "SOLD_OUT"],
  ["HOLD_LIMIT", "HOLD_LIMIT"], ["AGENT_SEATS_CAP", "HOLD_LIMIT"], ["PUBLIC_UNPAID_SHARE", "HOLD_LIMIT"],
  ["QUOTA", "QUOTA"], ["QUOTA_ONLY", "QUOTA"],
  ["SLOT_CLOSED", "CLOSED"], ["AGENT_STOP_SELL", "CLOSED"], ["CUTOFF_PASSED", "CLOSED"], ["CUTOFF", "CLOSED"], ["STARTED", "CLOSED"],
]);
/** ผลล้มของทางถือ ⇒ เติม cause (เฉพาะ BAD_STATE ที่ reason เป็นรหัส trips ที่รู้จัก) · ช่องเดิมทุกช่องคงค่า · อื่น ⇒ คืนตัวเดิม */
export function withHoldCause<T extends { ok: false; code: string; reason?: string }>(f: T): T & { cause?: PortalHoldCause } {
  const c = f.code === "BAD_STATE" && f.reason ? HOLD_CAUSE.get(f.reason) : undefined;
  return c ? { ...f, cause: c } : f;
}
// ═══════════════ TRIPS A2.2a ▸ VM บริสุทธิ์ของ "การจองของฉัน" · วอเชอร์ฉบับเอเจนซี่ · ฟีด (ใบ A2.2 §2.1 §2.3 §2.4 · SN-1 SN-5 SN-6) ═══════════════
// 🔴 อ็อบเจ็กต์ใหม่จากรายการช่องอนุญาตเท่านั้น (ห้าม spread แถวฐาน) · วอเชอร์ไม่มีช่อง/ค่าเงินใด ๆ (ไม่ใช่ซ่อนด้วย CSS · OQ-A22-1)
// 🔴 ไม่มี id ภายใน (ใช้ code + passengerId) · ไม่มีชื่อ/เบอร์ผู้จอง (OQ-A22-9) · ไม่มี cancelReason
export const PORTAL_BOOKINGS_PAGE = 20;
export const PORTAL_RANGE_MAX_DAYS = 92;
export const PORTAL_ALERTS_MAX = 20;
export const PORTAL_LOGO_MAX_BYTES = 512 * 1024;
export const PORTAL_LOGO_TYPES: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/webp"]);
/**
 * มติรอบ 3 ข้อ 3 (W-10): โครงสร้างไฟล์จริง ไม่ใช่ลายเซ็นอย่างเดียว — คืนชนิดที่ตรวจได้ หรือ null
 * PNG: ลายเซ็น 8 ไบต์ + chunk แรก = IHDR ความยาว 13 (ไบต์ 8–15) + กว้าง/สูง > 0 · ≥ 33 ไบต์ (ลายเซ็น + IHDR ครบ)
 * JPEG: SOI FFD8 + มาร์กเกอร์ถัดไป FF xx ที่ถูกรูป (APPn/DQT/SOFn/DHT/COM) · ≥ 100 ไบต์
 * WEBP: "RIFF"…"WEBP" + chunk แรก VP8␠/VP8L/VP8X ที่ความยาวไม่เกินไฟล์ · ≥ 30 ไบต์
 */
export function portalLogoTypeOf(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const at = (i: number, ...xs: number[]) => b.length >= i + xs.length && xs.every((x, k) => b[i + k] === x);
  const ascii = (i: number, n: number) => (b.length >= i + n ? String.fromCharCode(...b.slice(i, i + n)) : "");
  const u32be = (i: number) => (b[i]! << 24 >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
  const u32le = (i: number) => b[i]! + (b[i + 1]! << 8) + (b[i + 2]! << 16) + (b[i + 3]! << 24 >>> 0);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    if (b.length < 33 || u32be(8) !== 13 || ascii(12, 4) !== "IHDR") return null;
    return u32be(16) > 0 && u32be(20) > 0 ? "image/png" : null;
  }
  if (at(0, 0xff, 0xd8, 0xff)) {
    if (b.length < 100) return null;
    const m = b[3]!;
    const segmentMarker = (m >= 0xe0 && m <= 0xef) || m === 0xdb || m === 0xc4 || m === 0xfe || (m >= 0xc0 && m <= 0xcf && m !== 0xc8 && m !== 0xcc);
    return segmentMarker ? "image/jpeg" : null;
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    if (b.length < 30) return null;
    const chunk = ascii(12, 4);
    return (chunk === "VP8 " || chunk === "VP8L" || chunk === "VP8X") && 20 + u32le(16) <= b.length + 1 ? "image/webp" : null;
  }
  return null;
}
/** บทบาทที่ตั้งโลโก้ได้ (M6) */
export const PORTAL_LOGO_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN"]);
export type PortalLang = "th" | "en";
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const portalYmdOk = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  const m = YMD_RE.exec(v);
  if (!m) return false;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
};
export const portalAddDays = (ymd: string, n: number): string => {
  const m = YMD_RE.exec(ymd);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n)).toISOString().slice(0, 10) : ymd;
};
/** ช่วงวันเดินทาง: วันจริง · from ≤ to · ห่างกัน ≤ 92 วัน */
export const portalRangeOk = (from: string, to: string): boolean =>
  portalYmdOk(from) && portalYmdOk(to) && from <= to && (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 <= PORTAL_RANGE_MAX_DAYS;

/** cursor ทึบ (OC-3): base64url ของ "<travelDate>|<0 hold · 1 การจอง>|<คีย์>" · รูปผิด ⇒ null */
export type PortalCursor = { td: string; k: 0 | 1; key: string };
const CURSOR_RE = /^(\d{4}-\d{2}-\d{2})\|([01])\|([A-Za-z0-9_-]{1,128})$/;
export const encodePortalCursor = (c: PortalCursor): string => Buffer.from(`${c.td}|${c.k}|${c.key}`, "utf8").toString("base64url");
export function decodePortalCursor(raw: unknown): PortalCursor | null {
  if (typeof raw !== "string" || !/^[A-Za-z0-9_-]{1,400}$/.test(raw)) return null;
  const m = CURSOR_RE.exec(Buffer.from(raw, "base64url").toString("utf8"));
  if (!m || !portalYmdOk(m[1])) return null;
  return { td: m[1] as string, k: m[2] === "0" ? 0 : 1, key: m[3] as string };
}

/** ชื่อทริปตามภาษา (ไม่มีภาษาที่ขอ ⇒ ไทย) */
export function portalTitleOf(t: unknown, lang: PortalLang): string {
  if (typeof t !== "object" || t === null || Array.isArray(t)) return "";
  const o = t as Record<string, unknown>;
  const v = lang === "en" && typeof o.en === "string" && o.en ? o.en : o.th;
  return typeof v === "string" ? v : "";
}

/** แถวรายการ (SN-1 BookingRow) */
export type PortalBookingRow = {
  code: string | null;
  agentRef: string | null;
  /** title = ไทยเดิม (ทุกไบต์ · OC-B1) · titles = สองภาษา (A2.2b D4) */
  product: { title: string; titles: PortalText };
  travelDate: string;
  timeText: string | null;
  pax: number;
  status: string;
  namesMissing: boolean;
  holdExpiresAt: string | null;
  leadName: string | null;
  /** A2.2b D2: เวลาที่จอง (ISO) · แถวถือที่ = null */
  bookedAt: string | null;
  /** A2.2b D12: วิธีจ่าย (ไม่ใช่เงิน) · แถวถือที่ = null */
  payMethod: string | null;
};
const OPEN_FOR_NAMES: ReadonlySet<string> = new Set(["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"]);
export function portalBookingRowOf(r: {
  code: string | null; agentRef: string | null; title: unknown; travelDate: string; timeText: string | null; pax: number; slots: number; pending: number; status: string; holdExpiresAt: Date | null; lead: string | null;
  bookedAt: Date | null; payMethod: string | null;
}): PortalBookingRow {
  return {
    code: r.code,
    agentRef: r.agentRef,
    product: { title: portalTitleOf(r.title, "th"), titles: portalTextOf(r.title) },
    travelDate: r.travelDate,
    timeText: r.timeText,
    pax: r.pax,
    status: r.status,
    namesMissing: r.code !== null && OPEN_FOR_NAMES.has(r.status) && (r.slots < r.pax || r.pending > 0),
    holdExpiresAt: r.holdExpiresAt ? r.holdExpiresAt.toISOString() : null,
    leadName: r.lead,
    bookedAt: r.code !== null && r.bookedAt ? r.bookedAt.toISOString() : null,
    payMethod: r.code !== null && r.payMethod ? r.payMethod : null,
  };
}

/** สถานะวอเชอร์ (SN-5 · MINOR 2: แถวผลการยกเลิกของ "รอบปัจจุบัน" ของการจองเท่านั้น) */
export type PortalVoucherState = "VALID" | "NOT_YET" | "CANCELLED" | "EXPIRED" | "DEPARTURE_CANCELLED" | "TRAVELLED";
export function portalVoucherStateOf(b: { status: string; depCancelled: boolean }): PortalVoucherState {
  if (b.status === "CANCELLED") return "CANCELLED";
  if (b.status === "EXPIRED") return "EXPIRED";
  if (b.depCancelled) return "DEPARTURE_CANCELLED";
  if (b.status === "TRAVELLED" || b.status === "NO_SHOW") return "TRAVELLED";
  if (b.status === "CONFIRMED" || b.status === "PART_PAID" || b.status === "PAID") return "VALID";
  return "NOT_YET";
}
export type PortalVoucherContact = { kind: "AGENT" | "SHOP"; name: string; phone: string | null };
export type PortalVoucherVM = {
  brand: { agentName: string; logoUrl: string | null };
  agentRef: string | null;
  code: string;
  product: { title: string };
  date: string;
  timeText: string | null;
  /** label = ป้ายประเภทผู้เดินทางสองภาษา (A2.2b D3) */
  guests: { paxType: string; qty: number; label: PortalText }[];
  leadName: string | null;
  pickup: { zone: string | null; hotel: string | null; timeWindow: string | null } | null;
  included: string[];
  operatedBy: string;
  contact: PortalVoucherContact;
  qr: string | null;
  state: PortalVoucherState;
};
/** VM วอเชอร์ (ไม่มีเงินโดยโครงสร้าง: ไม่มีช่องรับยอดใดเลย) — qr เฉพาะ VALID */
export function portalVoucherVMOf(v: {
  agentName: string;
  logoUrl: string | null;
  agentRef: string | null;
  code: string;
  title: unknown;
  lang: PortalLang;
  date: string;
  timeText: string | null;
  lines: { paxType: string; qty: number; label: unknown }[];
  leadName: string | null;
  pickup: { zone: string | null; hotel: string | null; timeWindow: string | null } | null;
  operatedBy: string;
  contact: PortalVoucherContact;
  qr: string | null;
  state: PortalVoucherState;
}): PortalVoucherVM {
  return {
    brand: { agentName: v.agentName, logoUrl: v.logoUrl },
    agentRef: v.agentRef,
    code: v.code,
    product: { title: portalTitleOf(v.title, v.lang) },
    date: v.date,
    timeText: v.timeText,
    guests: v.lines.map((l) => ({ paxType: l.paxType, qty: l.qty, label: paxLabelOf(l.label, l.paxType) })),
    leadName: v.leadName,
    pickup: v.pickup ? { zone: v.pickup.zone, hotel: v.pickup.hotel, timeWindow: v.pickup.timeWindow } : null,
    included: [],
    operatedBy: v.operatedBy,
    contact: { kind: v.contact.kind, name: v.contact.name, phone: v.contact.phone },
    qr: v.state === "VALID" ? v.qr : null,
    state: v.state,
  };
}

/** แถวฟีด (SN-6 · OC-7): kind · code · at · ชื่อทริป · วันเดินทาง — ไม่มีชื่อ/เบอร์ผู้เดินทางหรือผู้จอง */
export type PortalAlert = { kind: string; code?: string; at: string; title: string; titles: PortalText; travelDate: string };
export function portalAlertOf(a: { kind: string; code: string | null; at: Date; title: unknown; travelDate: string }): PortalAlert {
  return { kind: a.kind, ...(a.code ? { code: a.code } : {}), at: a.at.toISOString(), title: portalTitleOf(a.title, "th"), titles: portalTextOf(a.title), travelDate: a.travelDate };
}
/** A2.2b D3: ป้ายประเภทผู้เดินทาง (TripPaxType.label) — ไม่มี/เสีย ⇒ รหัสประเภทเป็นป้ายทั้งสองภาษา */
export function paxLabelOf(label: unknown, code: string): PortalText {
  const t = portalTextOf(label);
  return t.th ? t : { th: code, en: code };
}
// ◂ TRIPS A2.2a


// ═══════════════ TRIPS A2.3a ▸ VM บริสุทธิ์ของพอร์ทัลจอใหญ่ (ใบ A2.3 §2.2–§2.7 · M3 M5 M6 MINOR 5 7 8) ═══════════════
// 🔴 อ็อบเจ็กต์ใหม่จากรายการช่องอนุญาต · เงิน = ค่าจาก snapshot/คอลัมน์ของการจองตรงตัว (จัดรูปแบบเท่านั้น) · ไม่มี id ภายใน
/** เงินต่อแถวของตาราง/ไฟล์ (§2.3) — ยอดเก็บลูกค้าใช้ชื่อ collectSatang เท่านั้น */
export type PortalRowMoney = { collectSatang: number | null; remitSatang: number | null; earnSatang: number | null; remitIncludesWht: boolean };
const NO_MONEY_STATUSES: ReadonlySet<string> = new Set(["CANCELLED", "EXPIRED"]);
const NET_MODES: ReadonlySet<string> = new Set(["NET", "MARKUP"]);
/**
 * §2.3: แถวถือที่ · collectMode ≠ AGENT (MINOR 8) · CANCELLED/EXPIRED ⇒ null · NET/MARKUP ⇒ ส่งร้านอย่างเดียว ·
 * อื่น ⇒ สามช่องจาก snapshot ชุดเดียวกัน (MINOR 7) · remitIncludesWht = snapshot wht.grossUp (M3)
 */
export function portalRowMoneyOf(r: { k: 0 | 1; status: string; collectMode: string | null; mode: string | null; grossUp: boolean; collect: number | null; remit: number | null; earn: number | null }): PortalRowMoney | null {
  if (r.k !== 1 || r.collectMode !== "AGENT" || NO_MONEY_STATUSES.has(r.status) || r.remit === null) return null;
  if (r.mode !== null && NET_MODES.has(r.mode)) return { collectSatang: null, remitSatang: r.remit, earnSatang: null, remitIncludesWht: r.grossUp };
  return { collectSatang: r.collect, remitSatang: r.remit, earnSatang: r.earn, remitIncludesWht: r.grossUp };
}
/** MINOR 5: สัดส่วนวงเงินที่ใช้เป็น basis point (CREDIT ∧ วงเงิน > 0 · ปัดลง · clamp 0–10,000) · อื่น ⇒ null */
export function portalUsedBpOf(method: string, balanceSatang: number | null | undefined, limitSatang: number | null | undefined): number | null {
  if (method !== "CREDIT" || typeof balanceSatang !== "number" || typeof limitSatang !== "number" || !(limitSatang > 0)) return null;
  return Math.min(10_000, Math.max(0, Math.floor((balanceSatang * 10_000) / limitSatang)));
}
/** จำนวนวันจาก a ถึง b ("YYYY-MM-DD" · ติดลบได้) */
export const portalDaysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** D11: แถวฟีดของ portalDesk = แถว portalAlerts เดิม + holdId (HOLD_EXPIRING · REQUEST_DECIDED) + decision (REQUEST_DECIDED) */
export type PortalDeskAlert = PortalAlert & { holdId?: string; decision?: "APPROVED" | "REJECTED" };
export function portalDeskAlertOf(a: { kind: string; code: string | null; at: Date; title: unknown; travelDate: string; holdId: string | null; decision: string | null }): PortalDeskAlert {
  const base: PortalDeskAlert = portalAlertOf(a);
  if ((a.kind === "HOLD_EXPIRING" || a.kind === "REQUEST_DECIDED") && a.holdId) base.holdId = a.holdId;
  if (a.kind === "REQUEST_DECIDED" && (a.decision === "APPROVED" || a.decision === "REJECTED")) base.decision = a.decision;
  return base;
}

// ── ส่งออก CSV (§2.4 · M5 M6) ──
/** ชั้นกรองของใบ (M5): อักขระควบคุม/ขึ้นบรรทัด/ตัวสลับทิศ ⇒ ช่องว่าง แล้ว trim · ขึ้นต้น = + - @ (รวมตัวเลขติดลบที่เป็นข้อความ) ⇒ เติม ' */
export function portalCsvText(v: string | null | undefined): string {
  const s = String(v ?? "").replace(/[\x00-\x1f\x7f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, " ").trim();
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}
/** ยอดบาทของไฟล์: "7181.50" (ทศนิยม 2 ตำแหน่ง · ไม่มีจุลภาค · null/ติดลบ/ไม่ใช่จำนวนเต็ม ⇒ ว่าง) — จัดรูปแบบเท่านั้น */
export function portalBahtText(satang: number | null | undefined): string {
  if (typeof satang !== "number" || !Number.isSafeInteger(satang) || satang < 0) return "";
  return `${Math.floor(satang / 100)}.${String(satang % 100).padStart(2, "0")}`;
}
export const PORTAL_EXPORT_MAX_ROWS = 2_000;
const CSV_TEXT: Record<PortalLang, { head: string[]; name: string; yes: string; cut: string; st: Record<string, string> }> = {
  th: {
    head: ["รหัสการจอง", "เลขอ้างอิงเอเจนซี่", "ทริป", "วันเดินทาง", "เวลา", "คน", "สถานะ", "ร้านยกเลิกรอบ", "ผู้ขาย", "@NAME", "เก็บลูกค้า", "ส่งร้าน", "รวมภาษีหักในยอดส่ง", "ฉันได้"],
    name: "ชื่อผู้เดินทางคนแรก",
    yes: "ใช่",
    cut: "ไฟล์ถูกตัดที่ 2,000 แถว — แคบช่วงวันแล้วส่งออกใหม่",
    st: { CONFIRMED: "ยืนยัน", PAID: "จ่ายแล้ว", PART_PAID: "จ่ายบางส่วน", HOLD: "รอร้านรับยอด", PENDING: "รอร้านอนุมัติ", TRAVELLED: "เดินทางแล้ว", NO_SHOW: "ไม่มา", CANCELLED: "ยกเลิกแล้ว", EXPIRED: "หมดอายุ" },
  },
  en: {
    head: ["Booking code", "Agency reference", "Trip", "Travel date", "Time", "Guests", "Status", "Departure cancelled by shop", "Seller", "@NAME", "Collect from customer", "Remit to shop", "Remit includes withholding", "You earn"],
    name: "First guest name",
    yes: "Yes",
    cut: "File cut at 2,000 rows — narrow the date range and export again",
    st: { CONFIRMED: "Confirmed", PAID: "Paid", PART_PAID: "Part paid", HOLD: "Awaiting remittance", PENDING: "Awaiting approval", TRAVELLED: "Travelled", NO_SHOW: "No-show", CANCELLED: "Cancelled", EXPIRED: "Expired" },
  },
};
export type PortalExportRow = { code: string; agentRef: string | null; title: unknown; travelDate: string; timeText: string | null; pax: number; status: string; depCancelled: boolean; seller: string | null; lead: string | null; money: PortalRowMoney | null };
/** ไฟล์ CSV: BOM UTF-8 + CRLF · หัวตามภาษา · ฝ่ายบัญชีไม่มีคอลัมน์ชื่อผู้เดินทาง (OQ268) · ทุกเซลล์ผ่าน portalCsvText → csvCell · ตัด ⇒ บรรทัดแจ้งท้ายไฟล์ */
export function portalExportCsvOf(rows: readonly PortalExportRow[], o: { lang: PortalLang; withNames: boolean; truncated: boolean }): string {
  const T = CSV_TEXT[o.lang];
  const keep = (i: number) => o.withNames || T.head[i] !== "@NAME";
  const head = T.head.map((h) => (h === "@NAME" ? T.name : h)).filter((_, i) => keep(i));
  const line = (cells: readonly string[]) => cells.map((c) => csvCell(portalCsvText(c))).join(",");
  const out: string[] = [line(head)];
  for (const r of rows) {
    const cells = [
      r.code, r.agentRef ?? "", portalTitleOf(r.title, o.lang), r.travelDate, r.timeText ?? "", String(r.pax), T.st[r.status] ?? r.status, r.depCancelled ? T.yes : "", r.seller ?? "", r.lead ?? "",
      portalBahtText(r.money?.collectSatang), portalBahtText(r.money?.remitSatang), r.money?.remitIncludesWht ? T.yes : "", portalBahtText(r.money?.earnSatang),
    ].filter((_, i) => keep(i));
    out.push(line(cells));
  }
  if (o.truncated) out.push(line([T.cut]));
  return `\uFEFF${out.join("\r\n")}\r\n`;
}
// ◂ TRIPS A2.3a
