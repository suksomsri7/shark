// ─────────────────────────────────────────────────────────────
// trips/agency-report-core.ts — แกนบริสุทธิ์ของรายงานเอเจนซี่ฝั่งร้าน · RUN TRIPS A2.5a1 (ใบ ledger/trips-briefs/A2.5.md ร่าง 2 §4.1–§4.3)
// จัดกลุ่มการจองตามเอเจนซี่ · กระทบยอดกับสมุด (E5) · คอมฯ ค้างจ่าย ณ ตอนนี้ · คอมฯ ของช่วง
// 🔴 บริสุทธิ์: ไม่มี I/O · ไม่อ่านนาฬิกา · เงินต่อการจองมาจากตัวคิดของ T1.7 (BookingMoney) เท่านั้น — ไฟล์นี้แค่รวม ไม่มีสูตรเงินต่อการจองของตัวเอง
// 🔴 ช่องที่ผู้ดูไม่มีสิทธิ์ = null (ไม่ใช่ 0)
// ─────────────────────────────────────────────────────────────
import { effectiveLinkCommission, linkCommissionBucket, type LinkEffectiveIn } from "./agency-link-core";
import { mulDivHalfUp } from "./money-math";
import { REPORT_LIVE_STATUSES, loadFactorBp, sumMoney, type BookingMoney } from "./report-core";

export const AGENCY_REPORT_TABS = ["agents", "commission"] as const;
export type AgencyReportTab = (typeof AGENCY_REPORT_TABS)[number];
export const AGENCY_REPORT_PAGE_SIZE = 50;
/** เพดานแถวคอมฯ ค้างจ่าย — เกิน ⇒ complete=false + ยอดรวม null (ไม่ตัดเงียบ) */
export const AGENCY_PAYABLE_CAP = 20_000;

// ═══════════════ อินพุต ═══════════════
/** agentId: รหัสบัญชี · null = มีลิงก์แต่หาบัญชีไม่พบ (ผลรวมต้องครบ) · "DIRECT" แยกด้วย direct */
export type AgencyReportBooking = {
  id: string;
  status: string;
  direct: boolean;
  agentId: string | null;
  /** เงินของลูกค้าอยู่ที่เอเจนซี่ (collectMode AGENT) ⇒ มีแถวในสมุด · คอมฯ หักจากยอดส่งแล้ว */
  agentCollect: boolean;
  departureCancelled: boolean;
  m: BookingMoney;
  /** payable − เงินเก็บแทน ของการจอง (ใช้เฉพาะก้อนยกเลิก/รอบร้านยกเลิกของการกระทบยอด) */
  chargeSatang: number;
  /** คอมฯ เต็มตามแถวการจอง ไม่รวม VAT (ใช้เฉพาะส่วนต่างของลิงก์ที่ไม่มา) */
  commissionSatang: number;
};
export type AgencyReportAccount = {
  id: string;
  code: string;
  name: string;
  status: string;
  /** บัญชีรับหน่วยนี้ (unitIds ว่าง = ทุกหน่วย) */
  admits: boolean;
  /** เลิกรับหน่วยนี้แล้วแต่ยังมียอด และรายการของหน่วยนี้ในสมุดรวมไม่เป็นศูนย์ (อ่านเฉพาะผู้มีสิทธิ์สมุด) — ยังนับในค้างร้านรวม */
  owesUnit: boolean;
  /** ยอดหัวสมุดทั้งบัญชี · null = ผู้ดูไม่มีสิทธิ์สมุดหรือไม่เห็นทุกหน่วยของบัญชี (OQ113) */
  balanceSatang: number | null;
};
/** ผลรวมสมุดต่อการจอง · sold = เคยยืนยันจริง (เอเจนซี่จ่ายทันทีที่ยังไม่รับยอดส่ง ไม่เคยลงสมุด) */
/** status = สถานะการจองตอนอ่านสมุด (ต่างจากตอน build ⇒ มีคนทำรายการคั่นกลาง) */
export type AgencyLedgerSum = { status: string; sold: boolean; chargeSatang: number; billedSatang: number; feeSatang: number };

// ═══════════════ ผล ═══════════════
export type AgencyAgentSums = {
  bookings: number;
  seats: number;
  salesSatang: number;
  vatSatang: number;
  revenueExVatSatang: number;
  commissionCostSatang: number | null;
  afterCommissionSatang: number | null;
  noShow: number;
  cancelled: number;
  held: number;
  pendingRefund: number;
  cancelRateBp: number | null;
  feeSatang: number | null;
  balanceSatang: number | null;
  shareBp: number | null;
};
export type AgencyAgentRow = { agentId: string | null; code: string | null; name: string | null; status: string | null; via: { portal: boolean; link: boolean } } & AgencyAgentSums;
export type AgencyDirectSums = Pick<AgencyAgentSums, "bookings" | "seats" | "salesSatang" | "vatSatang" | "revenueExVatSatang" | "commissionCostSatang" | "cancelled" | "pendingRefund">;
export type AgencyReconcile = {
  liveSalesSatang: number;
  cancelledChargeSatang: number;
  heldChargeSatang: number;
  ledgerChargeSatang: number;
  billedSatang: number;
  unbilledSatang: number;
  diffSatang: number;
};
export type AgencyAgentsBlock = {
  totals: AgencyAgentSums;
  direct: AgencyDirectSums | null;
  grandSalesSatang: number;
  shareBp: number | null;
  rows: AgencyAgentRow[];
  idleActiveAgents: number;
  reconcile: AgencyReconcile | null;
};

const LIVE: readonly string[] = REPORT_LIVE_STATUSES;
const isLive = (s: string) => LIVE.includes(s);
const sum = <T>(xs: readonly T[], f: (x: T) => number): number => xs.reduce((s, x) => s + f(x), 0);
const cmp = (a: string | null, b: string | null): number => ((a ?? "￿") < (b ?? "￿") ? -1 : (a ?? "￿") > (b ?? "￿") ? 1 : 0);
/** รอบที่ร้านยกเลิก: T1.7 ไม่นับ (EXCLUDED) แต่สมุดเอเจนซี่ยังมียอด */
const isHeld = (x: AgencyReportBooking) => x.agentCollect && x.departureCancelled && isLive(x.status) && x.m.counted === "EXCLUDED";
/** มีผลในรายงาน (ไม่ใช่ที่ถือ/หมดเวลา/ยกเลิกโดยไม่มีเงินของรอบร้านยกเลิก) */
const shown = (x: AgencyReportBooking) => x.m.counted !== "EXCLUDED" || isHeld(x);
export const agencyIdsWithBookings = (xs: readonly AgencyReportBooking[]): Set<string> => new Set(xs.flatMap((x) => (!x.direct && x.agentId !== null && shown(x) ? [x.agentId] : [])));

function sumsOf(xs: readonly AgencyReportBooking[], o: { costView: boolean; ledger: ReadonlyMap<string, AgencyLedgerSum> | null; balanceSatang: number | null; grandSalesSatang: number }): AgencyAgentSums {
  const t = sumMoney(xs.map((x) => x.m));
  const held = xs.filter(isHeld).length;
  const all = t.bookings + t.cancelledBookings + held + t.pendingRefundBookings;
  const led = o.ledger;
  return {
    bookings: t.bookings,
    seats: t.seats,
    salesSatang: t.salesSatang,
    vatSatang: t.vatSatang,
    revenueExVatSatang: t.revenueExVatSatang,
    commissionCostSatang: o.costView ? t.commissionCostSatang : null,
    afterCommissionSatang: o.costView ? t.revenueExVatSatang - t.commissionCostSatang : null,
    noShow: xs.filter((x) => x.status === "NO_SHOW" && x.m.counted === "LIVE").length,
    cancelled: t.cancelledBookings,
    held,
    pendingRefund: t.pendingRefundBookings,
    cancelRateBp: loadFactorBp(t.cancelledBookings, all),
    feeSatang: led ? sum(xs, (x) => (x.status === "CANCELLED" ? (led.get(x.id)?.feeSatang ?? 0) : 0)) : null,
    balanceSatang: o.balanceSatang,
    shareBp: o.grandSalesSatang > 0 ? mulDivHalfUp(t.salesSatang, 10_000, o.grandSalesSatang) : null,
  };
}

/**
 * E5: สามก้อนแรกคิดจาก "การจอง" (ขายอยู่ = ยอดขายของ T1.7 · ยกเลิก/รอบร้านยกเลิก = payable − เก็บแทน) · ก้อนสมุด = Σ แถว CHARGE — ห้ามเอาก้อนกลางมาจากสมุด (จะตรงกันโดยนิยาม)
 * การจองที่สถานะเปลี่ยนระหว่างสองคิวรี ⇒ ไม่นับทั้งสองฝั่ง (กันเหตุปลอม · โหลดครั้งถัดไปนับตามจริง)
 * การจองที่ยกเลิกก่อนยืนยัน (จ่ายทันทียังไม่รับยอดส่ง · sold=false) ไม่เคยลงสมุด ⇒ ไม่นับ
 */
export function agencyReconcileOf(xs: readonly AgencyReportBooking[], ledger: ReadonlyMap<string, AgencyLedgerSum>): AgencyReconcile {
  const r = { liveSalesSatang: 0, cancelledChargeSatang: 0, heldChargeSatang: 0, ledgerChargeSatang: 0, billedSatang: 0 };
  for (const x of xs) {
    if (!x.agentCollect) continue;
    const l = ledger.get(x.id);
    if (l && l.status !== x.status) continue;
    if (x.m.counted === "LIVE") r.liveSalesSatang += x.m.salesSatang;
    else if (isLive(x.status)) r.heldChargeSatang += x.chargeSatang;
    else if (x.status === "CANCELLED" && l?.sold !== false) r.cancelledChargeSatang += x.chargeSatang;
    r.ledgerChargeSatang += l?.chargeSatang ?? 0;
    r.billedSatang += l?.billedSatang ?? 0;
  }
  return { ...r, unbilledSatang: r.ledgerChargeSatang - r.billedSatang, diffSatang: r.liveSalesSatang + r.cancelledChargeSatang + r.heldChargeSatang - r.ledgerChargeSatang };
}

/**
 * แท็บเอเจนซี่ (§4.2): แถว = มีการจองในช่วง หรือผู้ดูเห็นยอดค้างที่ไม่เป็นศูนย์ · เรียงยอดขายมาก→น้อย แล้วรหัส (ยังไม่แบ่งหน้า) · totals = ทั้งชุด
 * 🔴 ค้างร้านรวม = Σ ยอดบวกของทุกบัญชีที่รับหน่วยนี้หรือยังค้างจากหน่วยนี้ (owesUnit) ไม่ขึ้นกับช่วงวัน (B1) · มีบัญชีที่ผู้ดูไม่เห็นยอด ⇒ null + balanceComplete=false
 */
export function agencyAgentsOf(i: {
  bookings: readonly AgencyReportBooking[];
  accounts: readonly AgencyReportAccount[];
  agentId: string | null;
  costView: boolean;
  /** null = ผู้ดูไม่มีสิทธิ์สมุด */
  ledger: ReadonlyMap<string, AgencyLedgerSum> | null;
}): AgencyAgentsBlock & { balanceComplete: boolean | null } {
  const grandSalesSatang = sum(i.bookings, (x) => x.m.salesSatang);
  const base = { costView: i.costView, ledger: i.ledger, grandSalesSatang };
  const mine = i.bookings.filter((x) => !x.direct && (i.agentId === null || x.agentId === i.agentId));
  const by = new Map<string | null, AgencyReportBooking[]>();
  for (const x of mine) {
    if (!shown(x)) continue;
    const g = by.get(x.agentId);
    if (g) g.push(x);
    else by.set(x.agentId, [x]);
  }
  const accOf = new Map(i.accounts.map((a) => [a.id, a]));
  const kpi = i.accounts.filter((a) => (i.agentId === null ? a.admits || a.owesUnit : a.id === i.agentId));
  const ids: (string | null)[] = [...new Set([...by.keys(), ...kpi.filter((a) => (a.balanceSatang ?? 0) !== 0).map((a) => a.id)])];
  const rows: AgencyAgentRow[] = ids.map((id) => {
    const xs = by.get(id) ?? [];
    const a = id === null ? undefined : accOf.get(id);
    return {
      agentId: id,
      code: a?.code ?? null,
      name: a?.name ?? null,
      status: a?.status ?? null,
      via: { portal: xs.some((x) => x.agentCollect), link: xs.some((x) => !x.agentCollect) },
      ...sumsOf(xs, { ...base, balanceSatang: a?.balanceSatang ?? null }),
    };
  });
  rows.sort((a, b) => b.salesSatang - a.salesSatang || cmp(a.code, b.code) || cmp(a.agentId, b.agentId));
  const balanceComplete = i.ledger ? kpi.every((a) => a.balanceSatang !== null) : null;
  const totals = sumsOf(mine, { ...base, balanceSatang: balanceComplete ? sum(kpi, (a) => Math.max(0, a.balanceSatang ?? 0)) : null });
  const d = i.agentId === null ? sumsOf(i.bookings.filter((x) => x.direct), { ...base, balanceSatang: null }) : null;
  const active = agencyIdsWithBookings(i.bookings);
  return {
    totals,
    direct: d && {
      bookings: d.bookings, seats: d.seats, salesSatang: d.salesSatang, vatSatang: d.vatSatang, revenueExVatSatang: d.revenueExVatSatang,
      commissionCostSatang: d.commissionCostSatang, cancelled: d.cancelled, pendingRefund: d.pendingRefund,
    },
    grandSalesSatang,
    shareBp: totals.shareBp,
    rows,
    idleActiveAgents: i.accounts.filter((a) => a.admits && a.status === "ACTIVE" && !active.has(a.id)).length,
    reconcile: i.ledger ? agencyReconcileOf(mine, i.ledger) : null,
    balanceComplete,
  };
}

// ═══════════════ แท็บคอมมิชชัน (§4.3) ═══════════════
/** แถว AgentCommission PAYOUT ที่ยังไม่จ่าย (PENDING/EARNED) + ข้อเท็จจริงของการจองที่ตัวคิดคอมฯ มีผลใช้ */
export type AgencyPayableIn = {
  bookingId: string;
  agentId: string;
  status: string;
  vatSatang: number;
  earnedSatang: number;
  earnedVatSatang: number;
  travelDate: string;
  facts: LinkEffectiveIn;
};
export type AgencyPayableSums = {
  /** จำนวนการจองที่ค้างจ่าย */
  bookings: number;
  /** จำนวนการจองที่รอเดินทาง */
  awaitingBookings: number;
  earnedSatang: number;
  earnedVatSatang: number;
  toCloseSatang: number;
  toCloseVatSatang: number;
  dueSatang: number;
  dueVatSatang: number;
  awaitingSatang: number;
  awaitingVatSatang: number;
  oldestTravelDate: string | null;
};
export type AgencyPayableRow = { agentId: string; code: string | null; name: string | null } & AgencyPayableSums;
export type AgencyPayable = { complete: boolean; rows: AgencyPayableRow[]; totals: AgencyPayableSums | null; paidSatang: null };
export type AgencyRangeSums = { nettedSatang: number; linkSatang: number; totalSatang: number };
export type AgencyRangeRow = { agentId: string | null; code: string | null; name: string | null } & AgencyRangeSums;
export type AgencyCommissionRange = { rows: AgencyRangeRow[]; totals: AgencyRangeSums; linkNoShowDeltaSatang: number | null };

const ZERO_PAY: AgencyPayableSums = { bookings: 0, awaitingBookings: 0, earnedSatang: 0, earnedVatSatang: 0, toCloseSatang: 0, toCloseVatSatang: 0, dueSatang: 0, dueVatSatang: 0, awaitingSatang: 0, awaitingVatSatang: 0, oldestTravelDate: null };
type PayCell = { bucket: "earned" | "toClose" | "awaiting"; amount: number; vat: number };
/** ช่องของแถว: EARNED = ยอดที่ปิดทริปตัดสินแล้ว · PENDING = คอมฯ ที่มีผลตอนนี้ (ตัวเดียวกับจอลิงก์/ปิดทริป) · VAT ตามสัดส่วน round½↑ */
function payCellOf(r: AgencyPayableIn): PayCell | null {
  if (r.status === "EARNED") return { bucket: "earned", amount: r.earnedSatang, vat: r.earnedVatSatang };
  const eff = effectiveLinkCommission(r.facts);
  const b = linkCommissionBucket(r.facts.status, eff);
  if (b === null) return null;
  const C = r.facts.commissionSatang;
  return { bucket: b === "DUE" ? "toClose" : "awaiting", amount: eff, vat: C > 0 ? Math.min(r.vatSatang, mulDivHalfUp(r.vatSatang, eff, C)) : 0 };
}
function addPay(t: AgencyPayableSums, c: PayCell, travelDate: string): void {
  if (c.bucket === "awaiting") {
    t.awaitingBookings += 1;
    t.awaitingSatang += c.amount;
    t.awaitingVatSatang += c.vat;
    return;
  }
  t.bookings += 1;
  t.dueSatang += c.amount;
  t.dueVatSatang += c.vat;
  if (c.bucket === "earned") {
    t.earnedSatang += c.amount;
    t.earnedVatSatang += c.vat;
  } else {
    t.toCloseSatang += c.amount;
    t.toCloseVatSatang += c.vat;
  }
  if (t.oldestTravelDate === null || travelDate < t.oldestTravelDate) t.oldestTravelDate = travelDate;
}
/** ค้างจ่าย ณ ตอนนี้ (ก่อนหัก ณ ที่จ่าย · ไม่หักกลบกับยอดค้างร้าน) · rows null = เกินเพดาน ⇒ complete=false ยอดรวม null · จ่ายแล้ว = null เสมอ (ระบบยังไม่บันทึกการจ่าย · A1.7) */
export function agencyPayableOf(input: readonly AgencyPayableIn[] | null, accounts: readonly AgencyReportAccount[]): AgencyPayable {
  if (input === null) return { complete: false, rows: [], totals: null, paidSatang: null };
  const totals = { ...ZERO_PAY };
  const by = new Map<string, AgencyPayableSums>();
  for (const r of input) {
    const c = payCellOf(r);
    if (!c || (c.amount === 0 && c.vat === 0)) continue;
    const t = by.get(r.agentId) ?? { ...ZERO_PAY };
    by.set(r.agentId, t);
    addPay(t, c, r.travelDate);
    addPay(totals, c, r.travelDate);
  }
  const accOf = new Map(accounts.map((a) => [a.id, a]));
  const rows = [...by].map(([agentId, t]) => ({ agentId, code: accOf.get(agentId)?.code ?? null, name: accOf.get(agentId)?.name ?? null, ...t }));
  rows.sort((a, b) => b.dueSatang - a.dueSatang || b.awaitingSatang - a.awaitingSatang || cmp(a.code, b.code) || cmp(a.agentId, b.agentId));
  return { complete: true, rows, totals, paidSatang: null };
}
/**
 * คอมฯ ของช่วง = ต้นทุนคอมฯ ของ T1.7 แยก "หักจากยอดส่งแล้ว" / "ผ่านลิงก์" · linkNoShowDelta = Σ (C − คอมฯ ที่มีผล) ของลิงก์ที่ไม่มาและนับขาย (ไม่รวม VAT)
 * แถวคอมฯ ที่ไม่อยู่ในชุดค้างจ่าย = VOID (คอมฯ ที่มีผล 0) · ชุดค้างจ่ายไม่ครบ ⇒ null
 */
export function agencyCommissionRangeOf(bookings: readonly AgencyReportBooking[], payable: readonly AgencyPayableIn[] | null, accounts: readonly AgencyReportAccount[], agentId: string | null): AgencyCommissionRange {
  const mine = bookings.filter((x) => !x.direct && (agentId === null || x.agentId === agentId));
  const totals: AgencyRangeSums = { nettedSatang: 0, linkSatang: 0, totalSatang: 0 };
  const by = new Map<string | null, AgencyRangeSums>();
  for (const x of mine) {
    const v = x.m.commissionCostSatang;
    if (v === 0) continue;
    const t = by.get(x.agentId) ?? { nettedSatang: 0, linkSatang: 0, totalSatang: 0 };
    by.set(x.agentId, t);
    for (const y of [t, totals]) {
      if (x.agentCollect) y.nettedSatang += v;
      else y.linkSatang += v;
      y.totalSatang += v;
    }
  }
  const effOf = new Map((payable ?? []).map((r) => [r.bookingId, payCellOf(r)?.amount ?? 0]));
  const accOf = new Map(accounts.map((a) => [a.id, a]));
  const rows = [...by].map(([id, t]) => ({ agentId: id, code: (id && accOf.get(id)?.code) || null, name: (id && accOf.get(id)?.name) || null, ...t }));
  rows.sort((a, b) => b.totalSatang - a.totalSatang || cmp(a.code, b.code) || cmp(a.agentId, b.agentId));
  return {
    rows,
    totals,
    linkNoShowDeltaSatang: payable === null ? null : sum(mine, (x) => (!x.agentCollect && x.status === "NO_SHOW" && x.m.counted === "LIVE" ? x.commissionSatang - (effOf.get(x.id) ?? 0) : 0)),
  };
}
