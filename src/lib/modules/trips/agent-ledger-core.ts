// ─────────────────────────────────────────────────────────────
// trips/agent-ledger-core.ts — แกนบริสุทธิ์ของสมุดบัญชีเอเจนซี่ · RUN TRIPS A1.5a1 (ใบสั่ง ledger/trips-briefs/A1.5.md §1.1 §1.5 §1.6.1 §1.7 §1.10 · มติ §10)
// 🔴 บริสุทธิ์ล้วน: ไม่มี db/settings/approval/ops/I/O · import ได้เฉพาะ ./money-math (ไฟล์บริสุทธิ์) + node:crypto (แฮช · แบบ passengers-core.ts:8) · ห้าม import จากโค้ดฝั่ง client · เงินเป็นจำนวนเต็มสตางค์ · ยอดสะสม = bigint
// 🔴 ตารางชนิด/เครื่องหมาย/ช่องอ้างอิงในไฟล์นี้ = เงาของ CHECK ในฐาน (agency.sql:1036–1039 + migration a15) — ตัวเขียน (agent-ledger.ts) ตรวจก่อนแตะฐาน
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { mulDivHalfUp } from "./money-math";

/** ค่าคงที่ปิดทางยืนยันของเอเจนซี่ (§1.6 · MINOR 13) — false ⇒ prepareAgencyConfirm คืน FORBIDDEN AGENCY_NOT_ENABLED (ถอยบนฐานโดยไม่ถอยโค้ด) */
export const AGENCY_CONFIRM_ENABLED = true;

export const LEDGER_KINDS = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION", "PAYMENT", "WALLET_TOPUP",
  "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD", "COMMISSION_CLAWBACK", "ADJUSTMENT", "REFUND_TO_AGENT"] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];
/** ชนิดที่ facade trips รับจากผู้เรียกนอกโมดูล (agency · §5.1) — ชนิดของการจองเขียนได้จากใน modules/trips เท่านั้น */
export const FACADE_KINDS = ["WALLET_TOPUP", "PAYMENT", "REFUND_TO_AGENT", "ADJUSTMENT"] as const;
export type FacadeKind = (typeof FACADE_KINDS)[number];
/** เครื่องหมาย (§1.1 · บวก = เอเจนซี่ค้างร้าน) — เงาของ AgentLedgerEntry_sign_check · ไม่อยู่ในตาราง = ±(≠ 0) */
export const KIND_SIGN: Readonly<Record<LedgerKind, 1 | -1 | 0>> = {
  CHARGE: 1, CHARGE_PASS_THROUGH: 1, WHT_GROSSUP: 1, COMMISSION_PAID: 1, WHT_WITHHELD: 1, COMMISSION_CLAWBACK: 1, REFUND_TO_AGENT: 1,
  COMMISSION_NETTED: -1, COMMISSION_VAT: -1, PAYMENT: -1, WALLET_TOPUP: -1, COMMISSION_EARNED: -1, CANCELLATION: 0, ADJUSTMENT: 0,
};
export const MONEY_IN_KINDS: readonly LedgerKind[] = ["PAYMENT", "WALLET_TOPUP", "REFUND_TO_AGENT"];
export const MANUAL_KINDS: readonly LedgerKind[] = ["REFUND_TO_AGENT", "ADJUSTMENT"];
export const CHARGE_SET_KINDS: readonly LedgerKind[] = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"];
export const TENDERS = ["CASH", "TRANSFER", "PROMPTPAY", "CHEQUE"] as const;
export const REASON_CODES = ["RECEIPT_ERROR", "AMOUNT_ERROR", "GOODWILL", "BANK_FEE", "WHT_MANUAL", "OTHER"] as const;
export const REASON_MAX = 120;
export const INT4_MAX = 2_147_483_647;

/**
 * เลขอ้างอิงการโอน — ตัวจับ PDPA ตัวเดียวของสมุด (MINOR 10 · มติ §10 ข้อ 8 · §11 R-5 · §14 ข้อ 5 · ใช้ทั้งตัวเขียนและบริการ agency):
 * ตัวอักษร/ตัวเลข/._/- 4–40 ตัว · ตัวเลข ≥ 4 · หลังตัด [-._/ ] ไม่ใช่ มือถือ 0[689]+8 หลัก · เบอร์บ้าน 0[2-7]+7 หลัก · 66+8–9 หลัก · เลข 13 หลักล้วน (รูปเลขบัตรประชาชน)
 * CHECK ในฐานคงรูปมือถือ (ตาข่ายขั้นต่ำ) — ชั้นนี้เข้มกว่า
 */
const PII_DIGITS = [/^0[689][0-9]{8}$/, /^0[2-7][0-9]{7}$/, /^66[0-9]{8,9}$/, /^[0-9]{13}$/];
export function referenceOk(s: string): boolean {
  const d = s.replace(/[-._/ ]/g, "");
  return /^[A-Za-z0-9._/-]{4,40}$/.test(s) && /([0-9].*){4}/.test(s) && !PII_DIGITS.some((r) => r.test(d));
}

/** ข้อความของเหตุ (details.reason · §5.8) — ไม่มีค่าของผู้เรียก */
export const LEDGER_REASON_TH: Record<string, string> = {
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
  APPROVAL_STAFF_ONLY: "รายการที่ใช้คำอนุมัติต้องบันทึกโดยพนักงาน",
  REFERENCE_FORMAT: "ใส่เฉพาะเลขอ้างอิงการโอน (ห้ามใส่ชื่อคน)",
  KIND_NOT_ALLOWED: "บันทึกรายการชนิดนี้ผ่านทางนี้ไม่ได้",
  SIGN: "เครื่องหมายของยอดไม่ตรงกับชนิดรายการ",
  ZERO: "ยอดต้องไม่เป็นศูนย์",
  REFS: "ข้อมูลอ้างอิงของรายการไม่ครบหรือเกิน",
  INTEGRITY: "หัวสมุดของเอเจนซี่ไม่ตรงกับรายการ — แจ้งผู้ดูแลระบบ",
  PAY_METHOD: "วิธีจ่ายของเอเจนซี่ไม่ถูกต้อง",
  // TRIPS A1.5a3 ▸ ยืนยันการจองของเอเจนซี่ · รับยอดส่ง ◂
  SHOP_COLLECTS_A18: "การจองที่ร้านเก็บเงินเองยังไม่เปิดผ่านช่องทางนี้",
  AMOUNT_MISMATCH: "ยอดที่รับต้องเท่ายอดส่งร้านของการจองนี้",
  NOT_AGENCY_PAY_NOW: "การจองนี้ไม่ใช่แบบเอเจนซี่จ่ายทันที",
  REFERENCE_SEEN: "เลขอ้างอิงนี้เคยบันทึกในสมุดเอเจนซี่แล้ว — ตรวจว่าไม่ใช่เงินก้อนเดียวกัน",
  REFS_OWNER: "ข้อมูลอ้างอิงของรายการไม่ตรงกับการจอง",
  ALREADY_CONFIRMED: "การจองนี้รับยอดส่งแล้ว",
  HOLD_MISMATCH: "จำนวนคนไม่ตรงกับที่ถือไว้",
  PREPARED_REQUIRED: "ข้อมูลเตรียมยืนยันหมดอายุหรือไม่ถูกต้อง — เริ่มยืนยันใหม่",
  BASKET_PENDING: "การยืนยันนี้กำลังดำเนินการอยู่ — ลองใหม่อีกครั้ง",
  AGENT_STOP_SELL: "เอเจนซี่นี้ถูกหยุดขายรอบนี้",
  INTEGRITY_BOOKING: "ข้อมูลการจองไม่ครบ — แจ้งผู้ดูแลระบบ",
};

// ═══════════════ §1.5 ตัวตัดสินวงเงิน ═══════════════
export type PayMethod = "PAY_NOW" | "WALLET" | "CREDIT";
export type CreditDecision =
  | { ok: true; warning: null | "CREDIT_LIMIT_EXCEEDED" | "OVERDUE"; warnings: ("OVERDUE" | "CREDIT_LIMIT_EXCEEDED")[]; afterSatang: bigint; creditLeftSatang: bigint | null }
  | { ok: false; reason: "CREDIT_LIMIT" | "WALLET_INSUFFICIENT" | "OVERDUE"; afterSatang: bigint; limitSatang: bigint };
/**
 * PAY_NOW ⇒ ok (ยอดไม่เปลี่ยน · creditLeft null) · WALLET ⇒ after ≤ 0 ok ไม่งั้น WALLET_INSUFFICIENT เสมอ (limit 0) ·
 * CREDIT ⇒ ไม่ค้าง/ไม่เกิน ok · BLOCK_NEW ⇒ OVERDUE ก่อน CREDIT_LIMIT · WARN_ONLY ⇒ ok + คำเตือน (ทั้งสอง ⇒ warnings = [OVERDUE, CREDIT_LIMIT_EXCEEDED] · มติ §10 ข้อ 6)
 */
export function creditDecision(i: { method: PayMethod; balanceSatang: bigint; remitSatang: number; creditLimitSatang: number; overLimitAction: "BLOCK_NEW" | "WARN_ONLY"; overdue: boolean }): CreditDecision {
  const b = BigInt(i.balanceSatang);
  if (i.method === "PAY_NOW") return { ok: true, warning: null, warnings: [], afterSatang: b, creditLeftSatang: null };
  const after = b + BigInt(i.remitSatang);
  if (i.method === "WALLET") {
    return after <= BigInt(0) ? { ok: true, warning: null, warnings: [], afterSatang: after, creditLeftSatang: -after } : { ok: false, reason: "WALLET_INSUFFICIENT", afterSatang: after, limitSatang: BigInt(0) };
  }
  const L = BigInt(i.creditLimitSatang);
  const over = after > L;
  if (!over && !i.overdue) return { ok: true, warning: null, warnings: [], afterSatang: after, creditLeftSatang: L - after };
  if (i.overLimitAction === "BLOCK_NEW") return { ok: false, reason: i.overdue ? "OVERDUE" : "CREDIT_LIMIT", afterSatang: after, limitSatang: L };
  const warnings: ("OVERDUE" | "CREDIT_LIMIT_EXCEEDED")[] = [...(i.overdue ? (["OVERDUE"] as const) : []), ...(over ? (["CREDIT_LIMIT_EXCEEDED"] as const) : [])];
  return { ok: true, warning: warnings[0] ?? null, warnings, afterSatang: after, creditLeftSatang: L - after };
}

/** สถานะแรกของการจองเอเจนซี่ (§1.6 · ไม่แตะ state.ts) */
export function initialAgencyBookingStatus(payMethod: unknown): { ok: true; status: "CONFIRMED" | "HOLD" } | { ok: false; code: "VALIDATION"; reason: "PAY_METHOD" } {
  if (payMethod === "CREDIT" || payMethod === "WALLET") return { ok: true, status: "CONFIRMED" };
  if (payMethod === "PAY_NOW") return { ok: true, status: "HOLD" };
  return { ok: false, code: "VALIDATION", reason: "PAY_METHOD" };
}

// ═══════════════ §1.1 §4.4 ก ชุด CHARGE · §1.7 §4.4 ง CANCELLATION ═══════════════
export type BookingMoney = { bookingId: string; payableSatang: number; passThroughSatang: number; commissionSatang: number; commissionVatSatang: number; whtSatang: number; whtGrossUp: boolean };
export type BookingEntry = { kind: LedgerKind; amountSatang: number; idempotencyKey: string; bookingKind: "TRIP"; bookingId: string; unitId: string; commissionId: string | null };
/** ชุด CHARGE ของการยืนยัน (Σ = payable − C − Vc + (grossUp ? W : 0) = R) · ยอด 0 ไม่มีแถว · คีย์ตาม §1.4 */
export function chargeEntriesOf(i: BookingMoney & { unitId: string; commissionId: string }): BookingEntry[] {
  const W = i.whtGrossUp ? i.whtSatang : 0;
  const ref = { bookingKind: "TRIP" as const, bookingId: i.bookingId, unitId: i.unitId };
  const rows: BookingEntry[] = [
    { kind: "CHARGE", amountSatang: i.payableSatang - i.passThroughSatang, idempotencyKey: `charge:${i.bookingId}`, ...ref, commissionId: null },
    { kind: "CHARGE_PASS_THROUGH", amountSatang: i.passThroughSatang, idempotencyKey: `pt:${i.bookingId}`, ...ref, commissionId: null },
    { kind: "COMMISSION_NETTED", amountSatang: -i.commissionSatang, idempotencyKey: `net:${i.commissionId}`, ...ref, commissionId: i.commissionId },
    { kind: "COMMISSION_VAT", amountSatang: -i.commissionVatSatang, idempotencyKey: `cvat:${i.commissionId}`, ...ref, commissionId: i.commissionId },
    { kind: "WHT_GROSSUP", amountSatang: W, idempotencyKey: `wht:${i.commissionId}`, ...ref, commissionId: i.commissionId },
  ];
  return rows.filter((r) => r.amountSatang !== 0);
}
/**
 * CANCELLATION = −(Gr + Pr − Cr − Vcr + Wr) + (A23 ? Ck + Vck − Wk : 0) · Cr/Vcr/Wr = ส่วนตาม Gr / (payable − P) ปัดครึ่งขึ้นระดับการจอง ·
 * clawbackSatang (M-6) = A23 ? C + Vc : Cr + Vcr · commissionStatus = A23 ? VOID : PENDING · ยอด 0 ⇒ entry null (ไม่มีแถว)
 * TRIPS A1.6a1 R4 ▸ clawbackWhtSatang = ภาษีหัก ณ ที่จ่ายตามภาษี (ไม่ขึ้นกับ gross-up · ไม่ใช่ Wr ของสมุด): A23 ? whtSatang : mulDivHalfUp(whtSatang, refundNonPt, payable − P) · ไม่มี WHT ⇒ 0 ◂
 */
export function cancellationOf(i: BookingMoney & { refundNonPtSatang: number; refundPassThroughSatang: number; clawbackOnCancel: boolean; n?: number }): {
  amountSatang: number; clawbackSatang: number; clawbackWhtSatang: number; commissionStatus: "VOID" | "PENDING"; entry: { kind: "CANCELLATION"; amountSatang: number; idempotencyKey: string; bookingKind: "TRIP"; bookingId: string } | null;
} {
  const base = i.payableSatang - i.passThroughSatang;
  const W = i.whtGrossUp ? i.whtSatang : 0;
  const part = (x: number) => (base === 0 ? 0 : mulDivHalfUp(x, i.refundNonPtSatang, base));
  const Cr = part(i.commissionSatang), Vcr = part(i.commissionVatSatang), Wr = part(W);
  const kept = i.commissionSatang - Cr + (i.commissionVatSatang - Vcr) - (W - Wr);
  const amount = -(i.refundNonPtSatang + i.refundPassThroughSatang - Cr - Vcr + Wr) + (i.clawbackOnCancel ? kept : 0);
  const entry = amount === 0 ? null : { kind: "CANCELLATION" as const, amountSatang: amount, idempotencyKey: `cxl:${i.bookingId}:${i.n ?? 1}`, bookingKind: "TRIP" as const, bookingId: i.bookingId };
  const wTax = Math.max(0, i.whtSatang || 0);
  const clawbackWhtSatang = Math.min(wTax, Math.max(0, i.clawbackOnCancel ? wTax : part(wTax)));
  return { amountSatang: amount, clawbackSatang: i.clawbackOnCancel ? i.commissionSatang + i.commissionVatSatang : Cr + Vcr, clawbackWhtSatang, commissionStatus: i.clawbackOnCancel ? "VOID" : "PENDING", entry };
}

// ═══════════════ §1.6.1 แยกบรรทัดตามแหล่งที่นั่ง ═══════════════
type SeatItem = { kind: string; qty: number; amountMinor: number; amountSatang: number; vatSatang: number };
/** ที่นั่งแรก qtyAllot ที่ (เรียงตามบรรทัด SEAT) ได้ allotmentId · บรรทัดที่ต้องแบ่ง ⇒ สองแถว ส่วนแรก = mulDivHalfUp(x, k, qty) ต่อช่องเงิน · unitPrice คงเดิม */
export function splitSeatItems<T extends SeatItem>(items: readonly T[], qtyAllot: number, allotmentId: string): (T & { allotmentId: string | null })[] {
  const out: (T & { allotmentId: string | null })[] = [];
  let left = Math.max(0, Math.trunc(qtyAllot));
  for (const it of items) {
    if (it.kind !== "SEAT" || left <= 0) out.push({ ...it, allotmentId: null });
    else if (left >= it.qty) {
      out.push({ ...it, allotmentId });
      left -= it.qty;
    } else {
      const k = left;
      left = 0;
      const p = (x: number) => mulDivHalfUp(x, k, it.qty);
      out.push({ ...it, qty: k, amountMinor: p(it.amountMinor), amountSatang: p(it.amountSatang), vatSatang: p(it.vatSatang), allotmentId });
      out.push({ ...it, qty: it.qty - k, amountMinor: it.amountMinor - p(it.amountMinor), amountSatang: it.amountSatang - p(it.amountSatang), vatSatang: it.vatSatang - p(it.vatSatang), allotmentId: null });
    }
  }
  return out;
}

// ═══════════════ §1.10 entityId ของคำอนุมัติ ═══════════════
/**
 * "agl1_" + sha256(JSON(["agency.ledger.v1", kind, tenantId, agentAccountId, unitId ?? "", amountSatang, reasonCode, idempotencyKey])) ·
 * ADJUSTMENT ใช้ยอดมีเครื่องหมาย (มติ §10 ข้อ 13) · idempotencyKey = คีย์ของรายการสมุดที่จะบันทึก ⇒ คำขอหนึ่งใบต่อหนึ่งรายการ (มติ §11 R-1 · คีย์ต่อท้ายอาร์เรย์)
 */
export function agentLedgerEntityId(i: { kind: string; tenantId: string; agentAccountId: string; unitId: string | null | undefined; amountSatang: number; reasonCode: string; idempotencyKey: string }): string {
  return `agl1_${createHash("sha256").update(JSON.stringify(["agency.ledger.v1", i.kind, i.tenantId, i.agentAccountId, i.unitId ?? "", i.amountSatang, i.reasonCode, i.idempotencyKey]), "utf8").digest("hex")}`;
}
