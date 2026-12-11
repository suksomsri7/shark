// ─────────────────────────────────────────────────────────────
// ticket/snapshot.ts — policySnapshot ของออเดอร์ตั๋ว (kind "ticket.order") + ตัวอ่านบริสุทธิ์สำหรับยกเลิก · RUN TRIPS K1.1
// ใบ ledger/trips-briefs/K1.1-current.md §3.1 · สัญญา CC §F.2 (TripsBookingSnapshot v1 · productKind TICKET) · §N.3
//
// 🔴 บริสุทธิ์: ไม่มี db/ค่าตั้ง — ผู้เรียกอ่าน snapshotPolicy(…, "ticket.order", refs) "ก่อน" เปิดธุรกรรมแล้วส่งเข้ามา
// 🔴 ออเดอร์ที่ policySnapshot = NULL (เส้น createOrder เดิม) ⇒ ใช้ค่า `_fallback` ของโดเมน (MVP: K5 NO_REFUND · ตรวจ m-9) — ไม่ throw
// ─────────────────────────────────────────────────────────────
import type { CancelResult, CancelStep, DueSpec } from "@/lib/core/sellable";
import type { PolicySnapshot } from "@/lib/core/settings";

export const TICKET_SNAPSHOT_KIND = "ticket.order";
export const K5_KEY = "ticket.cancel.refund";
export const K7_KEY = "ticket.tax.vatMode";
/** `_fallback` ของ K5 (CC §E.5 ข้อ 8 · MVP) — ออเดอร์ที่ไม่มี snapshot */
const K5_FALLBACK = "NO_REFUND";

export type TicketTaxKind = "VAT7" | "EXEMPT";
export const taxKindOf = (vatMode: unknown): TicketTaxKind => (vatMode === "EXEMPT_81_1" ? "EXEMPT" : "VAT7");

export type SnapshotLine = { itemRef: string; ticketTypeId: string; label: string; qty: number; unitSatang: number; amountSatang: number; taxKind: TicketTaxKind };
export type TicketOrderSnapshot = {
  v: 1;
  productKind: "TICKET";
  at: string;
  refs: { unitId: string; productId: string; slotId: string };
  policy: { ticket: PolicySnapshot };
  currency: "THB";
  fx: null;
  lines: {
    itemRef: string;
    kind: "TICKET";
    label: string;
    paxTypeCode: string;
    qty: number;
    unitMinor: number;
    amountMinor: number;
    amountSatang: number;
    vatSatang: number;
    agentDiscountSatang: number;
    commissionable: boolean;
    discountable: boolean;
    passThrough: boolean;
    taxKind: TicketTaxKind;
    priceSource: "RETAIL";
    priceTrace: { step: string; refId?: string; amountMinor: number }[];
  }[];
  totals: { grossSatang: number; discountSatang: number; passThroughSatang: number; vatBaseSatang: number; vatSatang: number; payableSatang: number };
  commission: null;
  cancelLadder: CancelStep[];
  cancelMinimumLadder: null;
  shopCancelRefundBpByReason: { EXTERNAL: number; MIN_NOT_MET: number; SHOP_FAULT: number };
  refundCredit: null;
  refundForm: string;
  nameChangeFree: null;
  changeDateFee: unknown;
  paymentSchedule: { seq: number; kind: string; amountSatang: number; dueAt: string }[];
  tax: { vatRegistered: boolean; pricesIncludeVat: boolean; invoiceOnEachPayment: boolean; cancelFeeVat: boolean };
  deckPlanVersionId: null;
  flags: { marketingEligible: boolean; messageMode: string; contactRoute: string; hidePriceOnVoucher: boolean };
  warnings: string[];
};

/** VAT ที่รวมอยู่ในราคา (ราคาตั๋ว = รวม VAT) — ปันต่อบรรทัดเพื่อรายงาน (CC §F.2 m-15) */
const vatIncluded = (amount: number, tax: TicketTaxKind) => (tax === "VAT7" ? Math.round((amount * 7) / 107) : 0);

export function buildTicketSnapshot(input: {
  at: Date;
  refs: { unitId: string; productId: string; slotId: string };
  policy: PolicySnapshot;
  lines: readonly SnapshotLine[];
  dues: readonly DueSpec[];
  warnings: readonly string[];
}): TicketOrderSnapshot {
  const gross = input.lines.reduce((s, l) => s + l.amountSatang, 0);
  const vat = input.lines.reduce((s, l) => s + vatIncluded(l.amountSatang, l.taxKind), 0);
  const pct = Number(input.policy.values["ticket.cancel.venueCancelRefundPct"] ?? 100);
  const bp = Math.max(0, Math.min(10_000, Math.round((Number.isFinite(pct) ? pct : 100) * 100)));
  return {
    v: 1,
    productKind: "TICKET",
    at: input.at.toISOString(),
    refs: { ...input.refs },
    policy: { ticket: input.policy },
    currency: "THB",
    fx: null,
    lines: input.lines.map((l) => ({
      itemRef: l.itemRef,
      kind: "TICKET",
      label: l.label,
      paxTypeCode: l.ticketTypeId,
      qty: l.qty,
      unitMinor: l.unitSatang,
      amountMinor: l.amountSatang,
      amountSatang: l.amountSatang,
      vatSatang: vatIncluded(l.amountSatang, l.taxKind),
      agentDiscountSatang: 0,
      commissionable: true,
      discountable: true,
      passThrough: false,
      taxKind: l.taxKind,
      priceSource: "RETAIL",
      priceTrace: [{ step: "RETAIL", refId: l.ticketTypeId, amountMinor: l.unitSatang }],
    })),
    totals: { grossSatang: gross, discountSatang: 0, passThroughSatang: 0, vatBaseSatang: gross - vat, vatSatang: vat, payableSatang: gross },
    commission: null,
    cancelLadder: [],
    cancelMinimumLadder: null,
    shopCancelRefundBpByReason: { EXTERNAL: bp, MIN_NOT_MET: bp, SHOP_FAULT: bp },
    refundCredit: null,
    refundForm: "MONEY",
    nameChangeFree: null,
    changeDateFee: input.policy.values["ticket.change.session"] ?? null,
    paymentSchedule: input.dues.map((d) => ({ seq: d.seq, kind: d.kind, amountSatang: d.amount.satang, dueAt: d.dueAt })),
    tax: { vatRegistered: true, pricesIncludeVat: true, invoiceOnEachPayment: false, cancelFeeVat: false },
    deckPlanVersionId: null,
    flags: { marketingEligible: false, messageMode: "NONE", contactRoute: "SHOP", hidePriceOnVoucher: false },
    warnings: [...input.warnings],
  };
}

/** K5 ของออเดอร์: จาก snapshot (ค่าที่จดตอนจอง) · ไม่มี snapshot ⇒ `_fallback` (NO_REFUND) */
export function refundModeOf(snapshot: unknown): string {
  const s = snapshot && typeof snapshot === "object" ? (snapshot as { policy?: { ticket?: { values?: Record<string, unknown> } } }) : null;
  const v = s?.policy?.ticket?.values?.[K5_KEY];
  return typeof v === "string" ? v : K5_FALLBACK;
}

/**
 * ผลคำนวณการยกเลิกโดยลูกค้า (QUOTE/EXECUTE) — K1.1: NO_REFUND = คืน 0 · LADDER ยังไม่รองรับ (ตาราง [] ⇒ คืน 0 · มติ 2.6)
 * fee = เงินที่รับแล้ว − ที่คืน (PENDING ไม่มีเงิน ⇒ 0/0)
 */
export function cancelComputed(snapshot: unknown, paidSatang: number): CancelResult["computed"] {
  refundModeOf(snapshot); // NO_REFUND และ LADDER (ยังไม่มีขั้น) ให้ผลเดียวกันใน K1.1
  const refund = 0;
  return { refundSatang: refund, feeSatang: Math.max(0, paidSatang - refund), ladderStep: null, source: "SNAPSHOT" };
}
