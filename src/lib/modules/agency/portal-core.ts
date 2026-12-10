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
