// ─────────────────────────────────────────────────────────────
// trips/close-core.ts — ส่วนบริสุทธิ์ของปิดทริป (RUN TRIPS T1.5 รอบ a2)
// ใบ ledger/trips-briefs/T1.5.md §3 §7 + มติผู้คุม รอบ 1 (B2 M1 M3 M5 MINOR 4 6 13) · รอบ 4 (ข้อ 4 5 · กรณีที่ใบไม่ได้คิด)
// 🔴 ไม่มี I/O · ไม่อ่านนาฬิกา · ไม่ throw (ยกเว้น money-math เมื่ออินพุตผิดชนิด — ผู้เรียกส่งจำนวนเต็มสตางค์เท่านั้น)
// 🔴 ยอดมาจาก snapshot/แถวที่จดไว้ (ไม่คิดจากค่าตั้งปัจจุบัน) · VAT ผ่าน receiptVatSatang + receiptVatCtxOf (M1 · ห้าม 7/107 เอง)
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import enMessages from "@/messages/en/trips.json";
import thMessages from "@/messages/th/trips.json";
import { cancellationOf } from "./agent-ledger-core";
import { effectiveLinkCommission } from "./agency-link-core";
import { receiptVatCtxOf, receiptVatSatang } from "./money-core";
import { mulDivHalfUp } from "./money-math";

// ── T1.5a2 close ──
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const INT4 = 2_147_483_647;
const int4 = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= INT4;

/** สถานะที่ปิดทริปตัดสิน (HOLD/PENDING ปล่อยให้ตัวกวาดเดิม · ใบ §3) */
export const CLOSE_SOLD_STATUSES = ["CONFIRMED", "PART_PAID", "PAID"] as const;
/** สถานะของรายการ "ยังไม่จบ" ในหน้าตัวอย่าง (M4(1) · ไม่กั้นการปิด) */
export const CLOSE_UNFINISHED_STATUSES = ["HOLD", "PENDING"] as const;
/** คำขอคืนเงินที่ยังเปิด (OQ190 · ชุดเดียวกับ TRIP_REFUND_OPEN_STATUSES) */
export const CLOSE_OPEN_REFUND = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"] as const;
/** รายการ "รอปิดทริป" ขึ้นเมื่อจบรอบเกินกี่ชั่วโมง (M8(2)) */
export const CLOSE_OVERDUE_HOURS = 72;
/** ชื่อผู้กระทำของงานอัตโนมัติ */
export const AUTO_CLOSE_JOB = "trips.autoClose";

export type CloseOutcome = "TRAVELLED" | "NO_SHOW";
export type PlanRowIn = { id: string; status: string; version: number; checkedInPax: number; paidSatang: number; revenueOk: boolean };
export type PlanRow = PlanRowIn & { outcome: CloseOutcome; reason: string | null };

/**
 * ผลต่อการจอง (ใบ §3 ตาราง · OQ178 · มติ M1): มาอย่างน้อย 1 คน ⇒ เดินทาง · ร้านติ๊ก "ทุกคนเดินทาง" (เฉพาะรอบที่ไม่มีเหตุการณ์เช็กอินที่มีผล · มติรอบ 6 MJ-2) ⇒ เดินทาง ·
 * นอกนั้น ⇒ ไม่มา · เดินทางแต่ snapshot อ่านยอดไม่ได้ ⇒ ยังเดินทาง (มติรอบ 4 ข้อ 5 · รอบ 6 MN-1) + reason SNAPSHOT_INVALID =
 * ข้ามแถวรับรู้และค่าคอมฯ ของการจองนั้น (accountingState คงเดิม · ขึ้นรายการ NEEDS_REVIEW · ซ่อมทีหลังด้วย closeLateBooking)
 */
export function planRowsOf(rows: readonly PlanRowIn[], o: { allTravelled: boolean }): PlanRow[] {
  return [...rows]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((r) => {
      const travelled = r.checkedInPax >= 1 || o.allTravelled;
      return { ...r, outcome: travelled ? ("TRAVELLED" as const) : ("NO_SHOW" as const), reason: travelled && !r.revenueOk ? "SNAPSHOT_INVALID" : null };
    });
}
/**
 * planHash (มติ B2) = sha256 ของ (รอบ · ตัวเลือก "ทุกคนเดินทาง" · ต่อการจองเรียง id: id สถานะ รุ่น จำนวนที่เช็กอิน เงินที่รับ ผล) —
 * หน้าตัวอย่างคำนวณจากการอ่านไม่ล็อก · closeTrip คำนวณใหม่จากแถวที่ล็อกแล้ว ไม่ตรง ⇒ PLAN_CHANGED
 */
export function planHashOf(departureId: string, allTravelled: boolean, rows: readonly PlanRow[]): string {
  const body = ["trips.close.v1", departureId, allTravelled, rows.map((r) => [r.id, r.status, r.version, r.checkedInPax, r.paidSatang, r.outcome])];
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

// ═══════════════ แถวรับรู้รายได้ (M1) ═══════════════
export type RevenueAmount = { amountSatang: number; vatSatang: number };
/** ยอดรับรู้ = payable − เก็บแทนของ snapshot (= Σ ยอดที่ลูกค้าจ่ายของบรรทัดที่ไม่ใช่เก็บแทน) · VAT = receiptVatSatang(ยอด, บริบทของ snapshot) · อ่านไม่ได้ ⇒ null */
export function revenueOfSnapshot(snap: unknown): RevenueAmount | null {
  if (!isRec(snap) || !isRec(snap.totals)) return null;
  const payable = snap.totals.payableSatang;
  const pt = snap.totals.passThroughSatang;
  if (!int4(payable) || !int4(pt) || pt > payable) return null;
  const ctx = receiptVatCtxOf(snap);
  if (!ctx) return null;
  const amount = payable - pt;
  return { amountSatang: amount, vatSatang: receiptVatSatang(amount, ctx) };
}
/** ยอดของ snapshot ที่ใช้คิดคอมฯ (payable · เก็บแทน) · อ่านไม่ได้ ⇒ null */
export function snapshotTotalsOf(snap: unknown): { payableSatang: number; passThroughSatang: number } | null {
  if (!isRec(snap) || !isRec(snap.totals)) return null;
  const payable = snap.totals.payableSatang;
  const pt = snap.totals.passThroughSatang;
  return int4(payable) && int4(pt) && pt <= payable ? { payableSatang: payable, passThroughSatang: pt } : null;
}
/** กติกา A23 ของลิงก์จาก snapshot.commission.clawbackRule (ไม่มี ⇒ null = ตามค่าเริ่มของ cancellationOf) */
export function clawbackRuleOf(snap: unknown): string | null {
  const c = isRec(snap) && isRec(snap.commission) ? snap.commission.clawbackRule : undefined;
  return typeof c === "string" ? c : null;
}
/** แถว RETAINED ต่อใบรับของคนไม่มา (MINOR 4): ยอด = ใบรับ − เก็บแทนของใบรับ · VAT = VAT ของใบรับ (ไม่คำนวณใหม่) */
export function retainedOfReceipt(r: { amountSatang: number; vatSatang: number; passThroughSatang: number }): RevenueAmount | null {
  if (!int4(r.amountSatang) || !int4(r.vatSatang) || !int4(r.passThroughSatang) || r.passThroughSatang > r.amountSatang) return null;
  return { amountSatang: r.amountSatang - r.passThroughSatang, vatSatang: r.vatSatang };
}

// ═══════════════ คอมฯ ที่ได้สิทธิ์ (M5 · OQ184 · OQ185 · MINOR 13) ═══════════════
export type CommissionFacts = {
  settleMode: string;
  /** แถว AgentCommission */
  commissionSatang: number;
  vatSatang: number;
  clawbackSatang: number;
  agentAccountId: string;
  /** การจอง (สถานะหลังการกระทำนี้) */
  bookingStatus: string;
  bookingAgentAccountId: string | null;
  linkId: string | null;
  payableSatang: number;
  passThroughSatang: number;
  clawbackRule: string | null;
  receivedSatang: number;
  receivedPassThroughSatang: number;
  refundedSatang: number;
  refundedPassThroughSatang: number;
};
export type EarnedDecision = { kind: "EARN"; earnedSatang: number; earnedVatSatang: number } | { kind: "VOID" } | { kind: "SKIP"; reason: string };
/**
 * NETTED (เอเจนซี่เก็บเงิน/เครดิต): เดินทาง/ไม่มา ⇒ C · Vc (ได้เต็ม · OQ185) · ยกเลิกแล้ว (A23 ปิด) ⇒ C − Cr · Vc − Vcr (Cr/Vcr คิดใหม่ด้วย cancellationOf · M5)
 * PAYOUT (ลิงก์): ต้องมี linkId (MINOR 13 · ไม่เดา) · earned = effectiveLinkCommission · earnedVat = round½↑(Vc × earned / C)
 * ยอดที่มีผล 0 ⇒ VOID (OQ184) · รูปไม่ตรง ⇒ SKIP (คง PENDING · ขึ้นรายการ "มีเรื่องต้องดู")
 */
export function earnedOf(f: CommissionFacts): EarnedDecision {
  const C = f.commissionSatang, Vc = f.vatSatang;
  if (!int4(C) || !int4(Vc) || !int4(f.clawbackSatang)) return { kind: "SKIP", reason: "COMMISSION_SHAPE" };
  if (f.settleMode === "NETTED") {
    if (f.bookingAgentAccountId !== f.agentAccountId) return { kind: "SKIP", reason: "COMMISSION_SHAPE" };
    if (f.bookingStatus === "TRAVELLED" || f.bookingStatus === "NO_SHOW") return C === 0 && Vc === 0 ? { kind: "VOID" } : { kind: "EARN", earnedSatang: C, earnedVatSatang: Vc };
    if (f.bookingStatus === "CANCELLED") {
      const split = clawbackSplitOf({ C, Vc, S: f.clawbackSatang, base: f.payableSatang - f.passThroughSatang, payableSatang: f.payableSatang, passThroughSatang: f.passThroughSatang });
      if (!split) return { kind: "SKIP", reason: "CLAWBACK_SPLIT" };
      const e = C - split.Cr, ev = Vc - split.Vcr;
      if (e < 0 || ev < 0) return { kind: "SKIP", reason: "CLAWBACK_SPLIT" };
      return e === 0 && ev === 0 ? { kind: "VOID" } : { kind: "EARN", earnedSatang: e, earnedVatSatang: ev };
    }
    return { kind: "SKIP", reason: "BOOKING_STATUS" };
  }
  if (f.settleMode === "PAYOUT") {
    if (!f.linkId) return { kind: "SKIP", reason: "COMMISSION_SHAPE" };
    if (!["TRAVELLED", "NO_SHOW", "CANCELLED"].includes(f.bookingStatus)) return { kind: "SKIP", reason: "BOOKING_STATUS" };
    const e = effectiveLinkCommission({
      status: f.bookingStatus,
      commissionSatang: C,
      clawbackRule: f.clawbackRule,
      payableSatang: f.payableSatang,
      passThroughSatang: f.passThroughSatang,
      receivedSatang: f.receivedSatang,
      receivedPassThroughSatang: f.receivedPassThroughSatang,
      refundedSatang: f.refundedSatang,
      refundedPassThroughSatang: f.refundedPassThroughSatang,
    });
    if (!int4(e) || e > C) return { kind: "SKIP", reason: "COMMISSION_SHAPE" };
    if (e === 0) return { kind: "VOID" };
    return { kind: "EARN", earnedSatang: e, earnedVatSatang: C === 0 ? 0 : Math.min(Vc, mulDivHalfUp(Vc, e, C)) };
  }
  return { kind: "SKIP", reason: "COMMISSION_SHAPE" };
}
/**
 * แยก clawbackSatang (= Cr + Vcr ของ agency-cancel · A23 ปิด) กลับเป็น Cr/Vcr ด้วยสูตรเดียวกับ cancellationOf:
 * หา "ยอดคืนส่วนไม่ใช่เก็บแทน" r ∈ [0, base] ที่ Cr(r) + Vcr(r) = S (ฟังก์ชันไม่ลดตาม r ⇒ ค้นแบบทวิภาค) · ทุก r ที่ตรงต้องได้ Cr เดียวกัน ไม่งั้น null (ไม่เดา)
 */
export function clawbackSplitOf(i: { C: number; Vc: number; S: number; base: number; payableSatang: number; passThroughSatang: number }): { Cr: number; Vcr: number } | null {
  if (i.S === 0) return { Cr: 0, Vcr: 0 };
  if (i.Vc === 0) return i.S <= i.C ? { Cr: i.S, Vcr: 0 } : null;
  if (!int4(i.base) || i.base === 0) return null;
  const part = (r: number) => {
    const x = cancellationOf({ bookingId: "-", payableSatang: i.payableSatang, passThroughSatang: i.passThroughSatang, commissionSatang: i.C, commissionVatSatang: i.Vc, whtSatang: 0, whtGrossUp: false, refundNonPtSatang: r, refundPassThroughSatang: 0, clawbackOnCancel: false });
    const Cr = mulDivHalfUp(i.C, r, i.base);
    return { sum: x.clawbackSatang, Cr, Vcr: x.clawbackSatang - Cr };
  };
  const first = (pred: (r: number) => boolean): number => {
    let lo = 0, hi = i.base + 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (pred(mid)) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const lo = first((r) => part(r).sum >= i.S);
  const hi = first((r) => part(r).sum > i.S) - 1;
  if (lo > i.base || hi < lo) return null;
  const a = part(lo), b = part(hi);
  if (a.sum !== i.S || b.sum !== i.S || a.Cr !== b.Cr) return null;
  return { Cr: a.Cr, Vcr: a.Vcr };
}

// ═══════════════ ข้อความของรหัส (ไทยภาษาคนทั่วไป / อังกฤษ) ═══════════════
export type CloseLocale = "th" | "en";
type CloseMessages = { errors: Record<string, string>; reasons: Record<string, string> };
const MSG: Record<CloseLocale, CloseMessages> = {
  th: (thMessages as unknown as { close: CloseMessages }).close,
  en: (enMessages as unknown as { close: CloseMessages }).close,
};
/** ข้อความของรหัส/เหตุ (ไม่มีชื่อโดเมน · ไม่มีค่าที่ผู้ใช้ส่งมา) */
export function closeMessage(code: string, reason: string | null, locale: CloseLocale = "th"): string {
  const m = MSG[locale] ?? MSG.th;
  return (reason ? m.reasons[reason] : undefined) ?? m.errors[code] ?? m.errors.BUSY ?? code;
}
