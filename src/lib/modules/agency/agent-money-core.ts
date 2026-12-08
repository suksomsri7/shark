// ─────────────────────────────────────────────────────────────
// agency/agent-money-core.ts — ส่วนบริสุทธิ์ของบริการเงินเอเจนซี่ฝั่งร้าน · RUN TRIPS A1.5a2 (ใบสั่ง ledger/trips-briefs/A1.5.md §5.4 §5.6 §5.8 · มติ §13 §14)
// 🔴 บริสุทธิ์: import ได้เฉพาะ zod · ไม่มี db/settings/I/O · ใช้ได้จากจอ (b)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";

export const MONEY_INT4_MAX = 2_147_483_647;
/** รับเงินย้อนหลังได้ไม่เกิน (§5.4) */
export const RECEIVED_MAX_AGE_DAYS = 400;
export const MONEY_TENDERS = ["CASH", "TRANSFER", "PROMPTPAY", "CHEQUE"] as const;
/** รหัสเหตุของรายการมือ (เงาของ CHECK reasonCode · trips/agent-ledger-core REASON_CODES) + ป้าย th/en */
export const AGENT_MONEY_REASON_CODES = ["RECEIPT_ERROR", "AMOUNT_ERROR", "GOODWILL", "BANK_FEE", "WHT_MANUAL", "OTHER"] as const;
export const AGENT_MONEY_REASON_LABELS: Readonly<Record<(typeof AGENT_MONEY_REASON_CODES)[number], { th: string; en: string }>> = {
  RECEIPT_ERROR: { th: "บันทึกรับเงินผิด", en: "Receipt recorded in error" },
  AMOUNT_ERROR: { th: "ยอดผิด", en: "Wrong amount" },
  GOODWILL: { th: "น้ำใจ/ส่วนลดพิเศษ", en: "Goodwill" },
  BANK_FEE: { th: "ค่าธรรมเนียมธนาคาร", en: "Bank fee" },
  WHT_MANUAL: { th: "ภาษีหัก ณ ที่จ่าย (ปรับมือ)", en: "Withholding tax (manual)" },
  OTHER: { th: "อื่น ๆ", en: "Other" },
};
/** สิทธิ์ §5.6 (คีย์ money* = อ่อนไหวอัตโนมัติ staff/levels.ts) */
export const AGENT_MONEY_PERMS = { view: "agency.ledger.view", receive: "agency.money.receive", refund: "agency.money.refund", adjust: "agency.money.adjust" } as const;
/** ข้อความของเหตุ (§5.8 · ไม่มีค่าของผู้เรียก) — รวมเข้าตาราง AGENCY_FAIL_MESSAGES ของ facade agency (มติ §14 ข้อ 8) */
export const AGENT_MONEY_REASON_MESSAGES = {
  CREDIT_LIMIT: "ยอดเกินวงเงินของเอเจนซี่",
  WALLET_INSUFFICIENT: "ยอดในกระเป๋าเอเจนซี่ไม่พอ",
  OVERDUE: "เอเจนซี่มียอดค้างชำระเกินกำหนด",
  CREDIT_LIMIT_EXCEEDED: "ยืนยันแล้ว แต่ยอดเกินวงเงินของเอเจนซี่",
  OVER_BALANCE: "คืนได้ไม่เกินยอดเงินคงเหลือของเอเจนซี่",
  APPROVAL_POLICY_REQUIRED: "ร้านต้องตั้งผู้อนุมัติสำหรับเรื่องนี้ก่อน",
  APPROVAL_SELF: "ผู้บันทึกอนุมัติรายการของตัวเองไม่ได้",
  APPROVAL_USED: "คำอนุมัตินี้ถูกใช้แล้ว",
  APPROVAL_NOT_APPROVED: "คำขอนี้ยังไม่ได้รับอนุมัติ",
  APPROVAL_MISMATCH: "คำอนุมัตินี้ไม่ตรงกับรายการที่บันทึก",
  REFERENCE_FORMAT: "ใส่เฉพาะเลขอ้างอิงการโอน (ห้ามใส่ชื่อคน)",
  UNIT_NOT_IN_ACCOUNT: "หน่วยนี้ไม่อยู่ในสิทธิ์ขายของเอเจนซี่",
  ACCOUNT_NOT_ACTIVE: "บัญชีเอเจนซี่ยังไม่เปิดใช้งาน",
} as const;
/** คำเตือนของสรุปเงิน/รับเงิน (§5.4 · จอแสดง) */
export const AGENT_MONEY_WARNINGS = ["CREDIT_LIMIT_ZERO", "PAY_NOW_CREDIT_BALANCE", "WHT_NOT_COMPUTED", "WALLET_TOPUP_NOT_WALLET", "POLICY_VARIES_BY_UNIT"] as const;
export type AgentMoneyWarning = (typeof AGENT_MONEY_WARNINGS)[number];
export const AGENT_MONEY_WARNING_TH: Readonly<Record<AgentMoneyWarning, string>> = {
  CREDIT_LIMIT_ZERO: "เอเจนซี่แบบเครดิตยังไม่มีวงเงิน — ทุกการยืนยันจะถูกปฏิเสธจนตั้งวงเงิน",
  PAY_NOW_CREDIT_BALANCE: "เอเจนซี่มีเงินคงเหลือ — บัญชีจ่ายทันทีใช้ตัดการจองไม่ได้ ต้องคืน",
  WHT_NOT_COMPUTED: "ร้านยังมีหน้าที่หักภาษีค่านายหน้าตามกฎหมาย ระบบไม่ได้คำนวณให้ — ตรวจกับนักบัญชี",
  WALLET_TOPUP_NOT_WALLET: "บัญชีนี้ไม่ได้ใช้กระเป๋าเงิน — ยอดเติมจะเป็นเงินคงเหลือ",
  POLICY_VARIES_BY_UNIT: "แต่ละสาขาตั้งวิธีจ่ายของเอเจนซี่นี้ต่างกัน — เลือกสาขาเพื่อดูค่าที่ใช้จริง",
};

// ═══════════════ zod (§5.4 · strict) ═══════════════
const ACC = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const UNIT = z.string().trim().min(1).max(128);
const KEY = z.string().min(8).max(100).regex(/^[A-Za-z0-9_:.-]+$/);
const INSTANT = z.union([z.date(), z.string().max(40)]);
const REF = z.string().min(1).max(40);
const RC = z.enum(AGENT_MONEY_REASON_CODES);
export const AGENT_MONEY_SCHEMAS = {
  summary: z.strictObject({ agentAccountId: ACC, unitId: UNIT.optional() }),
  list: z.strictObject({ agentAccountId: ACC, beforeSeq: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(100).optional() }),
  receipt: z.strictObject({ agentAccountId: ACC, kind: z.enum(["WALLET_TOPUP", "PAYMENT"]), unitId: UNIT, amountSatang: z.number().int().min(1).max(MONEY_INT4_MAX), tender: z.enum(MONEY_TENDERS), receivedAt: INSTANT, reference: REF.optional(), idempotencyKey: KEY }),
  refundRequest: z.strictObject({ agentAccountId: ACC, unitId: UNIT, amountSatang: z.number().int().min(1).max(MONEY_INT4_MAX), reasonCode: RC, idempotencyKey: KEY }),
  adjustRequest: z.strictObject({ agentAccountId: ACC, unitId: UNIT.nullable().optional(), amountSatang: z.number().int().min(-MONEY_INT4_MAX).max(MONEY_INT4_MAX).refine((x) => x !== 0), reasonCode: RC, idempotencyKey: KEY }),
  refund: z.strictObject({ agentAccountId: ACC, unitId: UNIT, amountSatang: z.number().int().min(1).max(MONEY_INT4_MAX), tender: z.enum(MONEY_TENDERS), paidAt: INSTANT, reference: REF.optional(), reasonCode: RC, approvalId: UNIT, idempotencyKey: KEY }),
  adjust: z.strictObject({ agentAccountId: ACC, unitId: UNIT.nullable().optional(), amountSatang: z.number().int().min(-MONEY_INT4_MAX).max(MONEY_INT4_MAX).refine((x) => x !== 0), reasonCode: RC, reason: z.string().trim().min(5).max(120), approvalId: UNIT, idempotencyKey: KEY }),
  docs: z.strictObject({ unitId: UNIT.optional(), cursor: z.string().max(200).nullable().optional() }),
} as const;
/** เวลารับ/จ่ายเงิน: ≤ now · ≥ now − 400 วัน · ผิดรูป ⇒ null */
export function moneyInstantOf(v: Date | string, now: Date): Date | null {
  const d = v instanceof Date ? v : new Date(v);
  const t = d.getTime();
  return Number.isFinite(t) && t <= now.getTime() && t >= now.getTime() - RECEIVED_MAX_AGE_DAYS * 86_400_000 ? d : null;
}
/** คีย์ในสมุดของบริการร้าน (§1.4 · มติ §14 ข้อ 2) */
export const shopLedgerKey = (k: string) => `st:${k}`;

// ═══════════════ นโยบายเงินจากค่าตั้ง (A11 A12 A13 A14 A18) ═══════════════
export const MONEY_SETTING_KEYS = {
  method: "agency.money.paymentMethod",
  collector: "agency.money.collector",
  limit: "agency.money.creditLimit",
  action: "agency.money.overLimitAction",
  term: "agency.money.creditTermDays",
} as const;
export type MoneyPolicy = { method: "PAY_NOW" | "WALLET" | "CREDIT"; collector: string; creditLimitSatang: number; overLimitAction: "BLOCK_NEW" | "WARN_ONLY"; termDays: number | null };
/** ค่าที่ resolve แล้ว → นโยบาย (ค่าผิดรูป ⇒ ค่าปลอดภัย: PAY_NOW · วงเงิน 0 · BLOCK_NEW) */
export function moneyPolicyOf(v: Readonly<Record<string, unknown>>): MoneyPolicy {
  const m = v[MONEY_SETTING_KEYS.method];
  const lim = v[MONEY_SETTING_KEYS.limit];
  const term = Number(v[MONEY_SETTING_KEYS.term]);
  return {
    method: m === "WALLET" || m === "CREDIT" ? m : "PAY_NOW",
    collector: typeof v[MONEY_SETTING_KEYS.collector] === "string" ? String(v[MONEY_SETTING_KEYS.collector]) : "AGENT_COLLECTS",
    creditLimitSatang: typeof lim === "number" && Number.isSafeInteger(lim) && lim >= 0 ? lim : 0,
    overLimitAction: v[MONEY_SETTING_KEYS.action] === "WARN_ONLY" ? "WARN_ONLY" : "BLOCK_NEW",
    termDays: Number.isInteger(term) && term > 0 ? term : null,
  };
}
/** creditLeft: CREDIT ⇒ L − b · WALLET ⇒ −b · PAY_NOW ⇒ null · ยอดซ่อน (OQ113) ⇒ null */
export function creditLeftOf(p: MoneyPolicy, balance: number | null): number | null {
  if (balance === null || p.method === "PAY_NOW") return null;
  return p.method === "WALLET" ? -balance : p.creditLimitSatang - balance;
}
/** คำเตือนของสรุปเงิน (§5.4 · §1.2 · MINOR 9 · OQ119) */
export function moneyWarningsOf(p: MoneyPolicy, balance: number | null, payeeType: string | null): AgentMoneyWarning[] {
  const w: AgentMoneyWarning[] = [];
  if (p.method === "CREDIT" && p.creditLimitSatang === 0) w.push("CREDIT_LIMIT_ZERO");
  if (p.method === "PAY_NOW" && balance !== null && balance < 0) w.push("PAY_NOW_CREDIT_BALANCE");
  if (payeeType === "TH_PERSON") w.push("WHT_NOT_COMPUTED");
  return w;
}
