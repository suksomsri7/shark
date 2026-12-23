// ─────────────────────────────────────────────────────────────
// trips/snapshot.ts — «TripsBookingSnapshot v1» : สร้าง + อ่าน + คำนวณย้อนหลัง (RUN TRIPS T0.5)
// ใบสั่ง ledger/trips-briefs/T0.5.md §7 (มติ §12 ข้อ snapshot เพิ่ม) · สัญญา CC §F.2 :616–:667 · §H.2 (ภาพ 15) · §H.3 (คอมฯ บางส่วน :639)
//
// 🔴 บริสุทธิ์: ไม่ import ค่าตั้ง (value) · prisma · db · ./pricing ./prices ./promo — อ่าน snapshot อย่างเดียว (CC :666)
// 🔴 คีย์ที่ไม่ได้จด ⇒ throw SnapshotKeyMissing (ไม่ตกไปอ่านค่าตั้งสด) · recompute* ไม่แก้อินพุต
// 🔴 ไม่มีไฟล์ของใบนี้เขียน policySnapshot ลง TripBooking (T0.6 เท่านั้น)
// ─────────────────────────────────────────────────────────────
import type { PolicySnapshot } from "@/lib/core/settings";
import { normalizeTimezone, utcToLocal } from "./departures-core";
import { addDaysYmd, localToUtc } from "./departures-core"; // TRIPS T1.6a2 ▸ rebaseSnapshotTravel (มติ A1: ไม่ใช้ pricing-core) ◂
import { BP_UNIT, allocateWithin, mulBpHalfUp, mulDivHalfUp, vatOfExclusive, vatOfInclusive } from "./money-math";

// ═══════════════ ชนิด (เลี่ยง import จาก pricing-core — ข้อสอบ S-3 จำกัด import ของไฟล์นี้) ═══════════════
type Step = "RETAIL" | "SEASON" | "DEPARTURE" | "RULE" | "TIER" | "CONTRACT" | "PROMO" | "MANUAL";
type TraceEntry = { step: Step; refId?: string; amountMinor: number; note?: string };
type TaxKind = "VAT7" | "EXEMPT" | "NONE";
type ItemIn = {
  itemRef: string;
  kind: string;
  label: string;
  paxTypeCode: string | null;
  qty: number;
  unitMinor: number;
  grossMinor: number;
  discountSatang: number;
  agentDiscountSatang: number;
  amountMinor: number;
  amountSatang: number;
  vatSatang: number;
  commissionBp: number;
  commissionable: boolean;
  discountable: boolean;
  passThrough: boolean;
  taxKind: TaxKind;
  priceSource: Step;
  priceTrace: TraceEntry[];
  usesCapacity: boolean;
  commissionSeatQty: number;
};
type CommissionIn = {
  agentAccountId: string;
  agentTierId: string | null;
  mode: "COMMISSION_PCT" | "COMMISSION_FIXED" | "NET" | "MARKUP";
  rateSource: "TIER" | "CONTRACT";
  baseSatang: number;
  rateBp: number | null;
  fixedSatang: number | null;
  commissionSatang: number;
  collectMode: "SHOP_COLLECTS" | "AGENT_COLLECTS";
  sellerOfRecord: "SHOP_PRINCIPAL" | "AGENT_RESELLS";
  vatMode: "NONE" | "EXCLUSIVE" | "INCLUSIVE";
  vatRateBp: number;
  agencyVatRegistered: boolean;
  commissionVatSatang: number;
  earnedAt: "AFTER_TRAVEL" | "ON_CONFIRM";
  clawbackRule: string;
  wht: {
    applies: boolean;
    payerType: string;
    payeeType: string;
    mode: "RATE" | "PROGRESSIVE_50_1" | "NONE_FOREIGN" | "NONE";
    rateBp: number | null;
    eWht: boolean;
    whtSatang: number | null;
    grossUp: boolean;
    remitter: "SHOP" | "AGENT_ON_BEHALF" | "NONE";
    minPerContractSatang: number;
    continuous: string;
  };
  agentDiscountSatang: number;
  agentActualSaleSatang: number | null;
  paidSeats: number;
  collectedBy: "AGENT" | "SHOP";
  collectFromCustomerSatang: number;
  shopCollectsSatang: number;
  remitToShopSatang: number;
  payToAgentSatang: number;
  agentEarnsSatang: number;
};
type Step2 = { daysBefore: number; refundBp: number };
type PricedIn = {
  currency: string;
  fx: null | { rateMicros: number; source: "SETTING"; effectiveFrom: string };
  items: ItemIn[];
  totals: { grossSatang: number; discountSatang: number; agentDiscountSatang: number; passThroughSatang: number; vatableSatang: number; vatBaseSatang: number; vatSatang: number; payableSatang: number };
  commission: CommissionIn | null;
  paymentSchedule: { seq: number; kind: string; amountSatang: number; amountMinor?: number; vatableSatang: number; passThroughSatang: number; dueAt: string }[];
  cancelLadder: Step2[];
  cancelMinimumLadder: Step2[] | null;
  shopCancelRefundBpByReason: { EXTERNAL: number; MIN_NOT_MET: number; SHOP_FAULT: number };
  warnings: { code: string }[];
  // TRIPS T0.6 ▸ ส่วนลดที่ให้จริงหลังขั้น 8 (PricedQuote.promo/providers) — จดลง snapshot ให้ T0.6 ตัดสิทธิ์ด้วยยอดจาก snapshot (มติ §16 ข้อ 2) ◂
  promo?: null | { ruleId: string; discountSatang: number };
  providers?: { key: string; ref: string; discountSatang: number }[];
};
type InputIn = {
  now: string;
  tz: string;
  unitId: string;
  product: { id: string };
  departure: { id: string; localDate: string; startsAt: string; deckPlanVersionId: string | null };
  agency: { agentAccountId: string; agentTierId: string | null } | null;
};

// TRIPS S1.2a1 ▸ ก้อนทุนผู้ให้บริการ — รูปเดียวกับ SupplierBookingCosts ของ supplier/costs-core (สำเนาชนิด: ไฟล์นี้ห้าม import supplier) ◂
export type SnapshotSupplierCosts = {
  v: 1;
  supplierId: string;
  payeeType: string;
  sellerRole: string;
  vatRegistered: boolean | null;
  costsKey: string;
  costStatus: "COMPLETE" | "PARTIAL" | "MISSING";
  costs: {
    itemRef: string;
    qty: number;
    rowId: string;
    mode: "NET" | "PCT_OF_RETAIL";
    valueMinor: number | null;
    pctToShopBp: number | null;
    baseRetailUnitMinor: number | null;
    costUnitMinor: number;
    currency: string;
    travelDate: string;
    costsKey: string;
  }[];
  unknown: string[];
};

export type TripsBookingSnapshot = {
  v: 1;
  productKind: "TRIP";
  at: string;
  refs: { unitId: string; productId: string; slotId: string; agentId?: string; agentTierId?: string };
  policy: { trips: PolicySnapshot; agency?: PolicySnapshot };
  currency: string;
  fx: PricedIn["fx"];
  travel: { localDate: string; startsAt: string; tz: string };
  lines: (Omit<ItemIn, "paxTypeCode"> & { paxTypeCode?: string; /** S1.2a1: ทุนผู้ให้บริการของทั้งบรรทัด · ไม่มีคีย์ = ไม่รู้ทุน (ห้ามอ่านเป็น 0) · 🔴 สิทธิ์ trips.cost.view */ costSatang?: number })[];
  totals: PricedIn["totals"];
  commission: CommissionIn | null;
  cancelLadder: Step2[];
  cancelMinimumLadder: Step2[] | null;
  shopCancelRefundBpByReason: { EXTERNAL: number; MIN_NOT_MET: number; SHOP_FAULT: number };
  refundCredit: null;
  refundForm: unknown;
  nameChangeFree: unknown;
  changeDateFee: unknown;
  paymentSchedule: PricedIn["paymentSchedule"];
  tax: { vatRegistered: boolean; pricesIncludeVat: boolean; invoiceOnEachPayment: boolean; cancelFeeVat: boolean; vatRateBp: number };
  deckPlanVersionId: string | null;
  flags: { marketingEligible: boolean; messageMode: string; contactRoute: string; hidePriceOnVoucher: boolean };
  warnings: string[];
  /** ใบเสนอราคาที่การจองนี้ยืนยัน (buildTripBookingSnapshot ใส่ · ช่องเพิ่ม v1) */
  quote?: { fingerprint: string; policyAt: string | null };
  // TRIPS T0.6 ▸ ช่องเพิ่ม v1 (ใบสั่ง T0.6 §11 ข้อ 1 · มติ §16 ข้อ 2): โค้ดส่วนลด/แต้มที่ให้จริง — ยอดตัดสิทธิ์ของการจอง ◂
  promo?: null | { ruleId: string; discountSatang: number };
  providers?: { key: string; ref: string; discountSatang: number }[];
  /** S1.2a1: มีเฉพาะการจองสินค้าผู้ให้บริการ (มีเสมอแม้ไม่รู้ทุน — เป็นป้ายว่าการจองนี้มีคำขอ) · 🔴 สิทธิ์ trips.cost.view */
  supplier?: SnapshotSupplierCosts;
};
export type SnapshotFlags = Partial<TripsBookingSnapshot["flags"]>;

/** คีย์ค่าตั้งไม่ได้จดใน snapshot — ห้ามตกไปอ่านค่าตั้งสด */
export class SnapshotKeyMissing extends Error {
  readonly code = "SNAPSHOT_KEY_MISSING";
  readonly key: string;
  constructor(key: string) {
    super(`ไม่พบค่าตั้ง ${key} ใน snapshot ของการจอง`);
    this.name = "SNAPSHOT_KEY_MISSING";
    this.key = key;
  }
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

/** อ่านค่าตั้งที่จดไว้ (โดเมน trips/agency) — ไม่มี ⇒ throw SnapshotKeyMissing */
export function snapshotValue(snap: unknown, domain: string, key: string): unknown {
  const pol = isRec(snap) && isRec(snap.policy) ? snap.policy[domain] : undefined;
  const values = isRec(pol) && isRec(pol.values) ? pol.values : null;
  if (!values || !Object.prototype.hasOwnProperty.call(values, key)) throw new SnapshotKeyMissing(key);
  return values[key];
}

/** ประกอบ snapshot (CC §F.2 ตรงตัว + ช่องเพิ่ม §7) — JSON ล้วน */
export function toTripsSnapshot(args: { input: InputIn; priced: PricedIn; policy: { trips: PolicySnapshot; agency?: PolicySnapshot | null }; flags?: SnapshotFlags }): TripsBookingSnapshot {
  const { input, priced, policy } = args;
  const tv = (k: string): unknown => snapshotValue({ policy: { trips: policy.trips } }, "trips", k);
  const vatReg = tv("trips.tax.vatRegistered");
  const vatRate = tv("trips.tax.vatRate");
  const registered = isRec(vatReg) ? vatReg.registered : null;
  const refs: TripsBookingSnapshot["refs"] = { unitId: input.unitId, productId: input.product.id, slotId: input.departure.id };
  if (input.agency) {
    refs.agentId = input.agency.agentAccountId;
    if (input.agency.agentTierId) refs.agentTierId = input.agency.agentTierId;
  }
  const snap: TripsBookingSnapshot = {
    v: 1,
    productKind: "TRIP",
    at: input.now,
    refs,
    policy: policy.agency ? { trips: policy.trips, agency: policy.agency } : { trips: policy.trips },
    currency: priced.currency,
    fx: priced.fx,
    travel: { localDate: input.departure.localDate, startsAt: input.departure.startsAt, tz: input.tz },
    lines: priced.items.map((i) => {
      const { paxTypeCode, ...rest } = i;
      return paxTypeCode ? { ...rest, paxTypeCode } : rest;
    }),
    totals: priced.totals,
    commission: priced.commission,
    cancelLadder: priced.cancelLadder,
    cancelMinimumLadder: priced.cancelMinimumLadder,
    shopCancelRefundBpByReason: priced.shopCancelRefundBpByReason,
    refundCredit: null,
    refundForm: tv("trips.cancel.refundForm") ?? null,
    nameChangeFree: tv("trips.cancel.nameChangeFree") ?? null,
    changeDateFee: tv("trips.cancel.changeDateFee") ?? null,
    paymentSchedule: priced.paymentSchedule,
    tax: {
      vatRegistered: registered !== false,
      pricesIncludeVat: tv("trips.tax.priceIncludesVat") !== false,
      invoiceOnEachPayment: tv("trips.tax.invoiceOnEachPayment") !== false,
      cancelFeeVat: tv("trips.tax.cancelFeeVat") === "SERVICE_WITH_VAT",
      vatRateBp: isRec(vatRate) && typeof vatRate.rateBp === "number" ? vatRate.rateBp : Number.NaN,
    },
    deckPlanVersionId: input.departure.deckPlanVersionId,
    flags: { marketingEligible: false, messageMode: "SHOP", contactRoute: "SHOP", hidePriceOnVoucher: false, ...(args.flags ?? {}) },
    warnings: priced.warnings.map((w) => w.code),
    // TRIPS T0.6 ▸ ◂
    promo: priced.promo ?? null,
    providers: priced.providers ?? [],
  };
  if (!Number.isInteger(snap.tax.vatRateBp)) throw new SnapshotKeyMissing("trips.tax.vatRate");
  return json(snap);
}

// TRIPS S1.2a1 ▸ ต่อก้อนทุนเข้า snapshot (บริสุทธิ์ · คืนก้อนใหม่ ไม่แก้อินพุต) — บรรทัดที่ไม่อยู่ใน costByItemRef ไม่มีคีย์ costSatang (ไม่รู้ ≠ 0) ◂
export function attachSupplierCosts(snap: TripsBookingSnapshot, supplier: SnapshotSupplierCosts, costByItemRef: Readonly<Record<string, number>>): TripsBookingSnapshot {
  return json({
    ...snap,
    lines: snap.lines.map((l) => (Object.prototype.hasOwnProperty.call(costByItemRef, l.itemRef) && intOk(costByItemRef[l.itemRef]) ? { ...l, costSatang: costByItemRef[l.itemRef] } : l)),
    supplier,
  });
}

// ═══════════════ คำนวณย้อนหลังจาก snapshot อย่างเดียว ═══════════════
export type RecomputeEvent =
  | { kind: "TOTALS" }
  | { kind: "SCHEDULE" }
  | { kind: "CANCEL"; at: string; reasonKind: "CUSTOMER" | "EXTERNAL" | "MIN_NOT_MET" | "SHOP_FAULT"; paidSatang?: number; deductionsSatang?: number }
  | { kind: "COMMISSION"; remainingQtyByItemRef?: Record<string, number> };
export type CancelLine = { itemRef: string; paidSatang: number; refundSatang: number; keptSatang: number; rule: "BP" | "FULL" };
export type CancelComputed = {
  daysBefore: number;
  step: Step2 | null;
  refundBp: number;
  paidSatang: number;
  refundSatang: number;
  keptSatang: number;
  refundPassThroughSatang: number;
  refundVatSatang: number;
  keptVatSatang: number;
  lines: CancelLine[];
};
export type CommissionComputed = {
  baseSatang: number;
  commissionSatang: number;
  commissionVatSatang: number;
  whtSatang: number | null;
  remitToShopSatang: number;
  clawbackSatang: number;
  /** ร้านจ่ายเอเจนซี่ (SHOP_COLLECTS) · 0 เมื่อเอเจนซี่เก็บเงิน */
  payToAgentSatang: number;
};
type Fail = { ok: false; code: "VALIDATION"; messageTh: string; retryable: false; details: Record<string, unknown> };
export type RecomputeResult =
  | { ok: true; value: { totals: TripsBookingSnapshot["totals"] } | { paymentSchedule: TripsBookingSnapshot["paymentSchedule"] } | CancelComputed | CommissionComputed }
  | Fail;
const bad = (msg: string, details: Record<string, unknown> = {}): Fail => ({ ok: false, code: "VALIDATION", messageTh: msg, retryable: false, details });
const INT4 = 2_147_483_647;
const intOk = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= INT4;
const badInput = (field: string) => bad("ข้อมูลยังไม่ครบหรือรูปแบบยังไม่ตรง", { reason: "INVALID_INPUT", field });

const DAY_MS = 86_400_000;
const utcMid = (ymd: string): number => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
/** วันของร้านจากเวลา — เขตเวลาไม่รู้จัก ⇒ null (SETTINGS_INVALID · ไม่ตกไปกรุงเทพเงียบ ๆ) · ใช้ตัวช่วยของ T0.3 */
function localYmd(tz: string, at: Date): string | null {
  if (typeof tz !== "string" || !tz.trim() || normalizeTimezone(tz) !== tz.trim()) return null;
  return utcToLocal(tz, at).ymd;
}

function readSnap(raw: unknown): TripsBookingSnapshot {
  return raw as TripsBookingSnapshot;
}

/**
 * คำนวณจาก snapshot อย่างเดียว (บริสุทธิ์ · ไม่แก้อินพุต · ไม่อ่านนาฬิกา — CANCEL ใช้ `event.at` ในเขตเวลาที่จดใน snapshot)
 * อัตรา VAT อ่านผ่าน snapshotValue เสมอ (คีย์ไม่ได้จด ⇒ throw SnapshotKeyMissing)
 */
export function recomputeFromSnapshot(raw: unknown, event: RecomputeEvent): RecomputeResult {
  const rate = snapshotValue(raw, "trips", "trips.tax.vatRate");
  const vatRateBp = isRec(rate) && typeof rate.rateBp === "number" ? rate.rateBp : null;
  if (vatRateBp === null) throw new SnapshotKeyMissing("trips.tax.vatRate");
  const snap = readSnap(raw);
  if (!isRec(event)) return bad("ชนิดการคำนวณไม่ถูกต้อง");
  if (event.kind === "TOTALS") return { ok: true, value: { totals: json(snap.totals) } };
  if (event.kind === "SCHEDULE") return { ok: true, value: { paymentSchedule: json(snap.paymentSchedule) } };
  if (event.kind === "CANCEL") return cancelOf(snap, event, vatRateBp);
  if (event.kind === "COMMISSION") return commissionOf(snap, event);
  return bad("ชนิดการคำนวณไม่ถูกต้อง");
}

function cancelOf(snap: TripsBookingSnapshot, ev: Extract<RecomputeEvent, { kind: "CANCEL" }>, vatRateBp: number): RecomputeResult {
  const atMs = typeof ev.at === "string" ? Date.parse(ev.at) : Number.NaN;
  if (Number.isNaN(atMs)) return badInput("at");
  if (ev.paidSatang !== undefined && !intOk(ev.paidSatang)) return badInput("paidSatang");
  if (ev.deductionsSatang !== undefined && !intOk(ev.deductionsSatang)) return badInput("deductionsSatang");
  const atYmd = localYmd(snap.travel.tz, new Date(atMs));
  if (atYmd === null) return bad("ค่าตั้งของหน่วยไม่ถูกต้อง (เขตเวลา)", { reason: "SETTINGS_INVALID" });
  const daysBefore = (utcMid(snap.travel.localDate) - utcMid(atYmd)) / DAY_MS;
  let step: Step2 | null = null;
  let refundBp: number;
  if (ev.reasonKind === "CUSTOMER") {
    step = snap.cancelLadder.find((s) => daysBefore >= s.daysBefore) ?? null;
    refundBp = step ? step.refundBp : 0;
  } else {
    const r = snap.shopCancelRefundBpByReason[ev.reasonKind];
    if (typeof r !== "number") return bad("เหตุยกเลิกไม่ถูกต้อง", { reasonKind: ev.reasonKind });
    refundBp = r;
  }
  const excl = !snap.tax.pricesIncludeVat;
  const nonPt = snap.lines.filter((l) => !l.passThrough);
  const pt = snap.lines.filter((l) => l.passThrough);
  const lineDue = (l: (typeof snap.lines)[number]) => l.amountSatang + (excl && l.taxKind === "VAT7" ? l.vatSatang : 0);
  const nonPtDue = sum(nonPt.map(lineDue));
  const ptDue = sum(pt.map((l) => l.amountSatang));
  const paid = Math.max(0, Math.min(ev.paidSatang ?? snap.totals.payableSatang, nonPtDue + ptDue));
  // แยกส่วนที่จ่ายแล้วตามงวดที่จด (มติ r2 ข้อ 5): งวดเต็มตามลำดับ · งวดที่จ่ายไม่ครบ = ปันส่วนเก็บแทนตามสัดส่วนของงวดนั้น
  let left = paid;
  let paidPt = 0;
  for (const row of [...snap.paymentSchedule].sort((a, b) => a.seq - b.seq)) {
    if (left <= 0) break;
    if (left >= row.amountSatang) {
      paidPt += row.passThroughSatang;
      left -= row.amountSatang;
    } else {
      paidPt += row.amountSatang > 0 ? mulDivHalfUp(row.passThroughSatang, left, row.amountSatang) : 0;
      left = 0;
    }
  }
  paidPt = Math.min(paidPt, ptDue);
  const paidNonPt = Math.min(paid - paidPt, nonPtDue);
  paidPt = paid - paidNonPt;
  const nonPtPaid = allocateWithin(paidNonPt, nonPt.map(lineDue));
  const ptPaid = allocateWithin(paidPt, pt.map((l) => l.amountSatang));
  const rawRefund = nonPtPaid.map((p) => mulBpHalfUp(p, refundBp));
  const ded = allocateWithin(Math.max(0, ev.deductionsSatang ?? 0), rawRefund);
  const refundNonPt = rawRefund.map((r, i) => r - ded[i]);
  const lines: CancelLine[] = [
    ...nonPt.map((l, i) => ({ itemRef: l.itemRef, paidSatang: nonPtPaid[i], refundSatang: refundNonPt[i], keptSatang: nonPtPaid[i] - refundNonPt[i], rule: "BP" as const })),
    ...pt.map((l, i) => ({ itemRef: l.itemRef, paidSatang: ptPaid[i], refundSatang: ptPaid[i], keptSatang: 0, rule: "FULL" as const })),
  ];
  const refundSatang = sum(lines.map((l) => l.refundSatang));
  const vatIdx = nonPt.map((l, i) => (l.taxKind === "VAT7" ? i : -1)).filter((i) => i >= 0);
  const reg = snap.tax.vatRegistered;
  const refundVat = reg ? vatOfInclusive(sum(vatIdx.map((i) => refundNonPt[i])), vatRateBp) : 0;
  const paidVat = reg ? vatOfInclusive(sum(vatIdx.map((i) => nonPtPaid[i])), vatRateBp) : 0;
  return {
    ok: true,
    value: {
      daysBefore,
      step,
      refundBp,
      paidSatang: paid,
      refundSatang,
      keptSatang: paid - refundSatang,
      refundPassThroughSatang: sum(ptPaid),
      refundVatSatang: refundVat,
      keptVatSatang: paidVat - refundVat,
      lines,
    },
  };
}

// TRIPS T1.6a2 ▸ ย้ายรอบที่ร้านยกเลิก (ลูกผสม N6 · มติ A1 A2 C2 C7): แก้เฉพาะ travel · refs.slotId · dueAt ของงวดที่ยังไม่จ่ายครบ — คงอย่างอื่นทั้งหมด (บริสุทธิ์ · ไม่แก้อินพุต) ◂
export type RebaseTarget = { id: string; localDate: string; startsAt: string; deckPlanVersionId: string | null };
/** วันครบ = balanceDueAt ที่ร้านกรอก (ต้องอยู่ใน [now + max(X11, 24 ชม.), เวลาเริ่ม]) หรือ max(สูตร balanceDueDaysBefore 23:59 เวลาร้าน, ขั้นต่ำ) ไม่เกินเวลาเริ่ม · paidSeqs = seq ของงวดใน paymentSchedule ที่จ่ายครบ (ไม่แตะ · C2 · จับคู่ด้วย seq · D5) */
export function rebaseSnapshotTravel(raw: unknown, target: RebaseTarget, now: Date, balanceDueAt: Date | null, paidSeqs: ReadonlySet<number> = new Set()): { ok: true; snap: TripsBookingSnapshot; dueAt: Date } | { ok: false; reason: "MOVE_TARGET_INVALID" | "BALANCE_DUE_AT_INVALID" } {
  const snap = json(readSnap(raw));
  if (!isRec(snap) || !isRec(snap.travel) || !Array.isArray(snap.paymentSchedule) || (snap.deckPlanVersionId ?? null) !== target.deckPlanVersionId) return { ok: false, reason: "MOVE_TARGET_INVALID" };
  const vals: unknown = isRec(snap.policy) && isRec(snap.policy.trips) ? snap.policy.trips.values : null;
  const opt = (k: string): unknown => (isRec(vals) && Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : null);
  const grace = opt("trips.pay.overdueGraceHours");
  const min = now.getTime() + Math.max(intOk(grace) ? grace : 0, 24) * 3_600_000;
  const start = Date.parse(target.startsAt);
  const days = opt("trips.pay.balanceDueDaysBefore");
  const formula = intOk(days) ? localToUtc(snap.travel.tz, addDaysYmd(target.localDate, -days), 1439).getTime() : min;
  const due = balanceDueAt ? balanceDueAt.getTime() : Math.min(Math.max(formula, min), start);
  if (!Number.isFinite(due) || !Number.isFinite(start) || (balanceDueAt !== null && (due < min || due > start))) return { ok: false, reason: "BALANCE_DUE_AT_INVALID" };
  snap.travel = { ...snap.travel, localDate: target.localDate, startsAt: new Date(start).toISOString() };
  snap.refs = { ...snap.refs, slotId: target.id };
  snap.paymentSchedule = snap.paymentSchedule.map((s) => (paidSeqs.has(s.seq) ? s : { ...s, dueAt: new Date(due).toISOString() }));
  return { ok: true, snap, dueAt: new Date(due) };
}

function commissionOf(snap: TripsBookingSnapshot, ev: Extract<RecomputeEvent, { kind: "COMMISSION" }>): RecomputeResult {
  const c = snap.commission;
  if (!c) return { ok: true, value: { baseSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: null, remitToShopSatang: 0, clawbackSatang: 0, payToAgentSatang: 0 } };
  const rem = ev.remainingQtyByItemRef;
  if (rem !== undefined && (!isRec(rem) || Object.values(rem).some((q) => !intOk(q)))) return badInput("remainingQtyByItemRef");
  const remOf = (l: (typeof snap.lines)[number]) => {
    if (!rem || !Object.prototype.hasOwnProperty.call(rem, l.itemRef)) return l.qty;
    return Math.max(0, Math.min(l.qty, rem[l.itemRef]));
  };
  const scaled = (v: number, l: (typeof snap.lines)[number]) => (l.qty === 0 ? 0 : mulDivHalfUp(v, remOf(l), l.qty));
  const comm = snap.lines.filter((l) => l.commissionable && !l.passThrough);
  const base = sum(comm.map((l) => mulBpHalfUp(scaled(l.amountSatang + l.agentDiscountSatang, l), l.commissionBp)));
  const agentDisc = sum(snap.lines.map((l) => scaled(l.agentDiscountSatang, l)));
  // ที่นั่งที่จ่ายเงินตามที่จดต่อบรรทัด (ใช้ความจุ · ไม่ฟรี — มติ r2 ข้อ 4) ⇒ ไม่ยกเลิก = ค่าที่ quote ใช้ตรงตัว
  const paidSeats = sum(snap.lines.map((l) => Math.min(l.commissionSeatQty, remOf(l))));
  const gross = c.mode === "COMMISSION_PCT" ? (c.rateBp === null ? 0 : mulBpHalfUp(base, c.rateBp)) : c.mode === "COMMISSION_FIXED" ? (c.fixedSatang ?? 0) * paidSeats : 0;
  const gAfter = Math.max(0, gross - agentDisc);
  let C = gAfter;
  let Vc = 0;
  if (c.vatMode === "INCLUSIVE") {
    C = mulDivHalfUp(gAfter, BP_UNIT, BP_UNIT + c.vatRateBp);
    Vc = gAfter - C;
  } else if (c.vatMode === "EXCLUSIVE") Vc = vatOfExclusive(C, c.vatRateBp);
  const w = c.wht;
  let W: number | null = 0;
  if (w.applies && w.mode === "PROGRESSIVE_50_1") W = null;
  else if (w.applies && w.mode === "RATE" && w.rateBp !== null && (w.continuous === "EVERY_PAYMENT" || C >= w.minPerContractSatang)) W = mulBpHalfUp(C, w.rateBp);
  let payable = snap.totals.payableSatang;
  if (rem) {
    const lines = snap.lines.map((l) => ({ l, a: scaled(l.amountSatang, l) }));
    payable = sum(lines.map((x) => x.a));
    if (!snap.tax.pricesIncludeVat && snap.tax.vatRegistered) {
      const r = snapshotValue(snap, "trips", "trips.tax.vatRate");
      const bp = isRec(r) && typeof r.rateBp === "number" ? r.rateBp : snap.tax.vatRateBp;
      payable += vatOfExclusive(sum(lines.filter((x) => x.l.taxKind === "VAT7").map((x) => x.a)), bp);
    }
  }
  const agentCollects = c.collectMode === "AGENT_COLLECTS";
  const remit = agentCollects ? payable - C - Vc + (w.grossUp ? (W ?? 0) : 0) : 0;
  const payToAgent = agentCollects ? 0 : C + Vc - (W ?? 0);
  return {
    ok: true,
    value: { baseSatang: base, commissionSatang: C, commissionVatSatang: Vc, whtSatang: W, remitToShopSatang: remit, clawbackSatang: Math.max(0, c.commissionSatang - C), payToAgentSatang: payToAgent },
  };
}
