// ─────────────────────────────────────────────────────────────
// trips/agency-report-core.ts — แกนบริสุทธิ์ของรายงานเอเจนซี่ฝั่งร้าน · RUN TRIPS A2.5a1/a2 (ใบ ledger/trips-briefs/A2.5.md ร่าง 2 §4 · A2.5-current.md §a2)
// จัดกลุ่มการจองตามเอเจนซี่ · กระทบยอดกับสมุด (E5) · คอมฯ ค้างจ่าย ณ ตอนนี้ · คอมฯ ของช่วง · โควตา (E9 E12) · กำไรต่อช่องทาง (E2 E3)
// 🔴 บริสุทธิ์: ไม่มี I/O · ไม่อ่านนาฬิกา · เงินต่อการจองมาจากตัวคิดของ T1.7 (BookingMoney) เท่านั้น — ไฟล์นี้แค่รวม ไม่มีสูตรเงินต่อการจองของตัวเอง
// 🔴 ช่องที่ผู้ดูไม่มีสิทธิ์ = null (ไม่ใช่ 0)
// ─────────────────────────────────────────────────────────────
import { SELL_CHANNELS } from "@/lib/core/sellable";
import { effectiveLinkCommission, linkCommissionBucket, type LinkEffectiveIn } from "./agency-link-core";
import { allocateLastRemainder, mulDivHalfUp } from "./money-math";
import { REPORT_LIVE_STATUSES, channelGroupOf, loadFactorBp, profitOf, sumMoney, type BookingMoney } from "./report-core";

export const AGENCY_REPORT_TABS = ["agents", "commission", "quota", "profit"] as const;
export type AgencyReportTab = (typeof AGENCY_REPORT_TABS)[number];
export const AGENCY_REPORT_PAGE_SIZE = 50;
/** เพดานแถวคอมฯ ค้างจ่าย — เกิน ⇒ complete=false + ยอดรวม null (ไม่ตัดเงียบ) */
export const AGENCY_PAYABLE_CAP = 20_000;

// ═══════════════ อินพุต ═══════════════
/** agentId: รหัสบัญชี · null = มีลิงก์แต่หาบัญชีไม่พบ (ผลรวมต้องครบ) · "DIRECT" แยกด้วย direct */
export type AgencyReportBooking = {
  id: string;
  productId: string;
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
  bookingCode: string;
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
/** ช่องของแถว (null = ไม่มียอดให้จ่าย): EARNED = ยอดที่ปิดทริปตัดสินแล้ว · PENDING = คอมฯ ที่มีผลตอนนี้ (ตัวเดียวกับจอลิงก์/ปิดทริป) · VAT ตามสัดส่วน round½↑ */
function payCellOf(r: AgencyPayableIn): PayCell | null {
  const c = payCellRaw(r);
  return c && (c.amount !== 0 || c.vat !== 0) ? c : null;
}
function payCellRaw(r: AgencyPayableIn): PayCell | null {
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
    if (!c) continue;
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
/** ใบจ่ายเงิน (CSV): หนึ่งแถวต่อการจองที่ค้างจ่ายตอนนี้ — ชุดเดียวกับ payable.totals.due* (ไม่รวมรอเดินทาง) · วันเดินทางเก่าสุดก่อน แล้วรหัสจอง */
export type AgencyDueRow = { bookingCode: string; travelDate: string; agentId: string; bucket: "earned" | "toClose"; amountSatang: number; vatSatang: number };
export function agencyDueRowsOf(input: readonly AgencyPayableIn[]): AgencyDueRow[] {
  return input
    .flatMap((r) => {
      const c = payCellOf(r);
      return c && c.bucket !== "awaiting" ? [{ bookingCode: r.bookingCode, travelDate: r.travelDate, agentId: r.agentId, bucket: c.bucket, amountSatang: c.amount, vatSatang: c.vat }] : [];
    })
    .sort((a, b) => cmp(a.travelDate, b.travelDate) || cmp(a.bookingCode, b.bookingCode));
}

// ═══════════════ แท็บโควตา (A2.5-current §a2.3) ═══════════════
/** Σ โควตาต่อ (เอเจนซี่ × สินค้า) ของรอบที่ไม่ยกเลิก · slots = จำนวนรอบ (บัญชีเดียวมีได้แถวเดียวต่อรอบ) · departed* = เฉพาะรอบที่ออกแล้ว */
export type AgencyAllotIn = {
  agentId: string;
  productId: string;
  slots: number;
  qty: number;
  used: number;
  held: number;
  returned: number;
  released: number;
  dueBack: number;
  left: number;
  departedSlots: number;
  departedQty: number;
  departedUsed: number;
};
/** distinct = จำนวนรอบไม่ซ้ำข้ามเอเจนซี่ (Σ แถวนับซ้ำ) */
export type AgencyAllots = { rows: AgencyAllotIn[]; distinctSlots: number; distinctDepartedSlots: number };
export type AgencyQuotaSums = {
  slots: number;
  qty: number;
  used: number;
  held: number;
  returned: number;
  released: number;
  dueBack: number;
  left: number;
  usedBp: number | null;
  /** ที่นั่งที่เอเจนซี่ขายจากที่กลาง · null = ตัวนับโควตาไม่ตรงการจอง */
  publicSeats: number | null;
};
export type AgencyQuotaRow = AgencyQuotaSums & { agentId: string | null; code: string | null; name: string | null; productId: string; titleTh: string; titleEn: string | null };
export type AgencyQuotaBlock = { slots: number; departed: { slots: number; qty: number; used: number; usedBp: number | null }; rows: AgencyQuotaRow[]; totals: AgencyQuotaSums };

const ALLOT_KEYS = ["slots", "qty", "used", "held", "returned", "released", "dueBack", "left"] as const;
type QuotaCell = { agentId: string | null; productId: string; allot: AgencyAllotIn | null; publicSeats: number };
/** ที่กลางต่อคู่ = ที่นั่ง LIVE ที่เอเจนซี่เก็บเงิน − ใช้ (ติดลบได้ = สองคิวรีเห็นคนละเวลา หรือข้อมูลเพี้ยน) */
function quotaCellsOf(bookings: readonly AgencyReportBooking[], allots: AgencyAllots, agentId: string | null): QuotaCell[] {
  const by = new Map<string, QuotaCell>();
  const at = (a: string | null, p: string): QuotaCell => {
    const k = JSON.stringify([a, p]);
    const c = by.get(k) ?? { agentId: a, productId: p, allot: null, publicSeats: 0 };
    by.set(k, c);
    return c;
  };
  for (const r of allots.rows) {
    const c = at(r.agentId, r.productId);
    c.allot = r;
    c.publicSeats -= r.used;
  }
  for (const x of bookings) if (x.agentCollect && x.m.counted === "LIVE" && x.m.seats > 0) at(x.agentId, x.productId).publicSeats += x.m.seats;
  return [...by.values()].filter((c) => agentId === null || c.agentId === agentId);
}
export const agencyQuotaDrifted = (bookings: readonly AgencyReportBooking[], allots: AgencyAllots, agentId: string | null): boolean => quotaCellsOf(bookings, allots, agentId).some((c) => c.publicSeats < 0);

export function agencyQuotaOf(i: {
  bookings: readonly AgencyReportBooking[];
  allots: AgencyAllots;
  accounts: readonly AgencyReportAccount[];
  products: readonly { id: string; titleTh: string; titleEn: string | null }[];
  agentId: string | null;
}): AgencyQuotaBlock {
  const cells = quotaCellsOf(i.bookings, i.allots, i.agentId);
  const accOf = new Map(i.accounts.map((a) => [a.id, a]));
  const prodOf = new Map(i.products.map((p) => [p.id, p]));
  const allotSum = (k: Exclude<keyof AgencyAllotIn, "agentId" | "productId">) => sum(cells, (c) => c.allot?.[k] ?? 0);
  const sumsWith = (get: (k: (typeof ALLOT_KEYS)[number]) => number, publicSeats: number | null): AgencyQuotaSums => ({
    slots: get("slots"), qty: get("qty"), used: get("used"), held: get("held"), returned: get("returned"), released: get("released"), dueBack: get("dueBack"), left: get("left"),
    usedBp: loadFactorBp(get("used"), get("qty")),
    publicSeats,
  });
  const rows = cells.map((c): AgencyQuotaRow => {
    const a = c.agentId === null ? undefined : accOf.get(c.agentId);
    const p = prodOf.get(c.productId);
    return { agentId: c.agentId, code: a?.code ?? null, name: a?.name ?? null, productId: c.productId, titleTh: p?.titleTh ?? "", titleEn: p?.titleEn ?? null, ...sumsWith((k) => c.allot?.[k] ?? 0, c.publicSeats < 0 ? null : c.publicSeats) };
  });
  rows.sort((a, b) => b.qty - a.qty || cmp(a.code, b.code) || a.titleTh.localeCompare(b.titleTh, "th") || cmp(a.agentId, b.agentId) || cmp(a.productId, b.productId));
  // กรองเอเจนซี่เดียว ⇒ Σ แถว = รอบไม่ซ้ำอยู่แล้ว
  const slots = i.agentId === null ? i.allots.distinctSlots : allotSum("slots");
  const departed = { slots: i.agentId === null ? i.allots.distinctDepartedSlots : allotSum("departedSlots"), qty: allotSum("departedQty"), used: allotSum("departedUsed") };
  return {
    slots,
    departed: { ...departed, usedBp: loadFactorBp(departed.used, departed.qty) },
    rows,
    totals: sumsWith((k) => (k === "slots" ? slots : allotSum(k)), cells.some((c) => c.publicSeats < 0) ? null : sum(cells, (c) => c.publicSeats)),
  };
}

// ═══════════════ แท็บกำไรต่อช่องทาง (A2.5-current §a2.4) ═══════════════
export const AGENCY_PROFIT_GROUPS = ["DIRECT", "LINK", "AGENT", "OTHER"] as const;
export type AgencyProfitGroup = (typeof AGENCY_PROFIT_GROUPS)[number];
/** หนึ่งรอบจาก build() ของ T1.7 · bookings ต้องอยู่ในลำดับที่ readMoneyBookings คืน (createdAt, id) — คนสุดท้ายที่มีที่นั่งรับเศษ */
export type AgencyProfitDeparture = {
  cancelled: boolean;
  ended: boolean;
  supplier: boolean;
  costSatang: number;
  costRows: number;
  bookings: readonly { channel: string; viaLink: boolean; m: BookingMoney }[];
};
export type AgencyProfitSums = {
  bookings: number;
  seats: number;
  salesSatang: number;
  revenueExVatSatang: number;
  commissionCostSatang: number;
  afterCommissionSatang: number;
  costSatang: number;
  grossProfitSatang: number | null;
  marginBp: number | null;
  /** รอบที่ยังไม่มีแถวต้นทุน · รายกลุ่ม = รอบที่กลุ่มนั้นมีการจองที่นับขาย (รอบเดียวนับได้หลายกลุ่ม) */
  departuresWithoutCosts: { ended: number; upcoming: number };
  /** ที่นั่งของสินค้าผู้ให้บริการ — กำไรยังไม่หักต้นทุนผู้ให้บริการ */
  supplierSeats: number;
};
export type AgencyProfitBlock = {
  groups: ({ group: AgencyProfitGroup; channels: ({ channel: string } & AgencyProfitSums)[] } & AgencyProfitSums)[];
  unallocated: { departures: number; costSatang: number };
  totals: AgencyProfitSums & { costRows: number };
  pendingRefundSeats: number;
};
const sellRank = (c: string): number => {
  const i = (SELL_CHANNELS as readonly string[]).indexOf(c);
  return i >= 0 ? i : SELL_CHANNELS.length;
};

/**
 * ต้นทุนของรอบปันครั้งเดียวต่อรอบตามที่นั่ง LIVE (allocateLastRemainder ⇒ Σ = ต้นทุนรอบทุกสตางค์) แล้วค่อยรวมเป็นช่องทาง/กลุ่ม
 * 🔴 รอบที่ไม่มีที่นั่ง LIVE ⇒ unallocated · ห้ามเรียกตัวปัน (น้ำหนักรวม 0 มันเทลงบรรทัดสุดท้าย) · ทั้งช่วงไม่มีแถวต้นทุน ⇒ กำไร null ทุกแถว
 */
export function agencyProfitOf(deps: readonly AgencyProfitDeparture[]): AgencyProfitBlock {
  type Line = { group: AgencyProfitGroup; channel: string; m: BookingMoney; costSatang: number; dep: AgencyProfitDeparture };
  const lines: Line[] = [];
  const unallocated = { departures: 0, costSatang: 0 };
  let pendingRefundSeats = 0;
  for (const dep of deps) {
    const seats = dep.bookings.map((x) => (x.m.counted === "LIVE" ? x.m.seats : 0));
    const shares = seats.some((n) => n > 0) ? allocateLastRemainder(dep.costSatang, seats) : null;
    if (!shares && dep.costSatang > 0) {
      unallocated.departures += 1;
      unallocated.costSatang += dep.costSatang;
    }
    dep.bookings.forEach((x, k) => {
      if (x.m.counted === "PENDING_REFUND") pendingRefundSeats += x.m.seats;
      if (x.m.counted === "LIVE" || x.m.counted === "CANCELLED") lines.push({ group: x.viaLink ? "LINK" : channelGroupOf(x.channel), channel: x.channel, m: x.m, costSatang: shares?.[k] ?? 0, dep });
    });
  }
  const costRows = sum(deps, (d) => d.costRows);
  const waitOf = (ds: Iterable<AgencyProfitDeparture>) => {
    const w = { ended: 0, upcoming: 0 };
    for (const d of ds) if (!d.cancelled && d.costRows === 0) w[d.ended ? "ended" : "upcoming"] += 1;
    return w;
  };
  const sumsWith = (xs: readonly Line[], costSatang: number, ds: Iterable<AgencyProfitDeparture>): AgencyProfitSums => {
    const t = sumMoney(xs.map((x) => x.m));
    const base = { revenueExVatSatang: t.revenueExVatSatang, commissionCostSatang: t.commissionCostSatang, costSatang };
    return {
      bookings: t.bookings,
      seats: t.seats,
      salesSatang: t.salesSatang,
      ...base,
      afterCommissionSatang: t.revenueExVatSatang - t.commissionCostSatang,
      ...(costRows > 0 ? profitOf(base) : { grossProfitSatang: null, marginBp: null }),
      departuresWithoutCosts: waitOf(ds),
      supplierSeats: sum(xs, (x) => (x.dep.supplier && x.m.counted === "LIVE" ? x.m.seats : 0)),
    };
  };
  const partOf = (xs: readonly Line[]) => sumsWith(xs, sum(xs, (x) => x.costSatang), new Set(xs.filter((x) => x.m.counted === "LIVE").map((x) => x.dep)));
  return {
    groups: AGENCY_PROFIT_GROUPS.map((group) => {
      const mine = lines.filter((x) => x.group === group);
      const channels = [...new Set(mine.map((x) => x.channel))].sort((a, b) => sellRank(a) - sellRank(b) || cmp(a, b));
      return { group, ...partOf(mine), channels: channels.map((channel) => ({ channel, ...partOf(mine.filter((x) => x.channel === channel)) })) };
    }),
    unallocated,
    totals: { ...sumsWith(lines, sum(deps, (d) => d.costSatang), deps), costRows },
    pendingRefundSeats,
  };
}
