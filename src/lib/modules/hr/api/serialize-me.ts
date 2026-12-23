// serialize-me.ts — คำตอบของ op "ของฉัน" (HRAPI-10/11) สร้างทีละช่องจาก DTO ของ hr/self.ts — กติกาเดียวกับ serialize.ts (ห้าม spread แถว)
//
// ไม่ส่ง แม้เป็นของเจ้าตัวเอง: เลขบัตร/ปสส. · บัญชีธนาคาร (รวมแบบปิดบัง) · รหัสพนักงานของตัวเอง · ชื่อ LINE · จุดลงเวลา/รัศมี/พิกัด/อุปกรณ์ · ลิงก์ ·
//   เหตุผลที่เคยพิมพ์ในคำขอ (หน้าจอก็ไม่แสดง) · รายละเอียดค่าเสียหาย (หน้าจอไม่แสดง)
import type { SlipDto, YearDto } from "../payslip";
import type { LeaveBalanceItem } from "../leave";
import type { MyReviewNoteItem } from "../lifecycle";
import type { MyLineStatus } from "../line-link";
import type { MyAdvanceItem, MyCorrectionItem, MyLeaveItem, MyLeavePolicy, MyOtItem, MySelf, MyShift, MySwapItem, MySwapTarget, MyToday, MyWeek } from "../self";
import type { MyStockCharge } from "../stock-charge";
import { bkkOf, hmOf } from "./self-actor";

const isoOf = (d: Date | null): string | null => (d ? d.toISOString() : null);

export function serializeMe(s: MySelf, l: MyLineStatus | null) {
  return { name: s.name, position: s.position, unitName: s.unitName, active: s.active, line: l ? { state: l.state, linkedAt: l.linkedAt, shopEnabled: l.shopEnabled } : null };
}
const shiftOf = (x: MyShift) => ({ shiftName: x.shiftName, start: hmOf(x.startMin), end: hmOf(x.endMin), crossesMidnight: x.crossesMidnight, breakMin: x.breakMin, unitName: x.unitName });
export function serializeMyToday(t: MyToday, overnight: MyShift | null) {
  const c = t.clock;
  return {
    day: t.day,
    shift: t.shift ? shiftOf(t.shift) : null,
    overnightShift: overnight ? shiftOf(overnight) : null,
    clock: c.ok ? { state: c.state, next: c.next, message: null } : { state: null, next: null, message: c.reason },
    colleagues: t.colleagues.map((p) => ({ name: p.name, position: p.position, shiftName: p.shiftName, start: hmOf(p.startMin), end: hmOf(p.endMin) })),
  };
}
export function serializeMyWeek(w: MyWeek) {
  return {
    weekStart: w.weekStart,
    days: w.days.map((d) => ({
      date: d.date,
      shifts: d.entries.map((e) => ({ shiftName: e.shiftName, start: hmOf(e.startMin), end: hmOf(e.endMin), crossesMidnight: e.crossesMidnight, unitName: e.unitName })),
      leaves: (d.leave?.all ?? []).map((l) => ({ label: l.label, status: l.status, half: l.half, hours: l.hours })),
      holiday: d.holiday,
    })),
  };
}
export const serializeMyShiftAhead = (s: { entryId: string; date: string; shiftName: string; startMin: number; endMin: number }) => ({ entryId: s.entryId, date: s.date, shiftName: s.shiftName, start: hmOf(s.startMin), end: hmOf(s.endMin) });
export function serializeMyPunch(p: { id: string; kind: string; at: string }) {
  const t = bkkOf(p.at);
  return { id: p.id, kind: p.kind, day: t.day, time: t.time, at: p.at };
}
export function serializeMyBalance(b: LeaveBalanceItem, p: MyLeavePolicy | undefined) {
  return {
    policyId: b.policyId, name: b.name, category: String(b.category), unlimited: b.unlimited,
    granted: b.granted, carried: b.carried, used: b.used, adjusted: b.adjusted, expired: b.expired, balance: b.balance, pending: b.pending, available: b.available,
    allowHalfDay: p?.allowHalfDay ?? null, allowHours: p?.allowHours ?? null,
  };
}
export const serializeMyLeavePreview = (p: { days: string; shifts: { date: string; shiftName: string }[]; after: string | null; unlimited: boolean }) => ({ days: p.days, unlimited: p.unlimited, availableAfter: p.after, shifts: p.shifts.map((s) => ({ date: s.date, shiftName: s.shiftName })) });

// ── คำขอของฉัน ──
export const serializeMyLeave = (l: MyLeaveItem) => ({
  id: l.id, policyName: l.policyName, type: String(l.type), fromDate: l.fromDate, toDate: l.toDate, days: l.days, halfDay: l.halfDay, hours: l.hours, unpaidDays: l.unpaidDays ?? null,
  status: l.status, statusText: l.statusText, canCancel: l.canCancel, createdAt: l.createdAt,
});
export const serializeMyOt = (o: MyOtItem) => ({ id: o.id, date: o.date, start: o.start, end: o.end, minutes: o.minutes, timing: o.timing, status: o.status, amountSatang: o.amountSatang, canCancel: o.canCancel });
export const serializeMySwap = (s: MySwapItem) => ({ id: s.id, role: s.role, status: s.status, fromDate: s.fromDate, fromShiftName: s.fromShiftName, toDate: s.toDate, toShiftName: s.toShiftName, peerName: s.peerName, canRespond: s.canRespond, canCancel: s.canCancel });
export const serializeMyCorrection = (c: MyCorrectionItem) => ({ id: c.id, action: c.action, kind: c.kind, day: c.day, proposedAt: c.proposedAt, status: c.status, canCancel: c.canCancel });
export const serializeMyAdvance = (a: MyAdvanceItem) => ({ id: a.id, periodKey: a.periodKey, amountSatang: a.amountSatang, status: a.status, canCancel: a.canCancel, createdAt: a.createdAt });
export const serializeMySwapTarget = (t: MySwapTarget) => ({ employeeId: t.employeeId, name: t.name, position: t.position, entryId: t.entryId, shiftName: t.shiftName });
export const serializeMyStockCharge = (c: MyStockCharge) => ({ id: c.id, kind: String(c.kind), itemName: c.itemName, qty: c.qty, amountSatang: c.amountSatang, periodKey: c.periodKey, status: String(c.status), consentAt: c.consentAt, createdAt: c.createdAt });

// ── เรื่องส่วนตัว/เงิน ──
/** เนื้อบันทึกหนึ่งใบที่ส่งครบได้ในคำตอบ ≤ 8 KB (ไบต์ของ JSON) — ใหญ่กว่านี้ส่งส่วนต้นแล้วบอก `bodyCut` + `bodyChars` */
const NOTE_BYTES = 6000;
const jsonBytes = (s: string): number => Buffer.byteLength(JSON.stringify(s), "utf8");
function noteBody(body: string): { text: string; cut: boolean; chars: number } {
  const chars = Array.from(body);
  if (jsonBytes(body) <= NOTE_BYTES) return { text: body, cut: false, chars: chars.length };
  let [lo, hi] = [0, chars.length];
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (jsonBytes(chars.slice(0, mid).join("")) <= NOTE_BYTES) lo = mid; else hi = mid - 1; }
  return { text: chars.slice(0, lo).join(""), cut: true, chars: chars.length };
}
export const serializeMyNote = (n: MyReviewNoteItem) => serializeNote(n, noteBody(n.body));
const serializeNote = (n: MyReviewNoteItem, b: ReturnType<typeof noteBody>) => ({ id: n.id, kind: String(n.kind), title: n.title, body: b.text, bodyChars: b.chars, bodyCut: b.cut, periodLabel: n.periodLabel, score: n.score, createdAt: isoOf(n.createdAt), acknowledgedAt: isoOf(n.acknowledgedAt) });
/** `item` = ชนิดของบรรทัด (SALARY OT SSO …) — ไม่ใช้ชื่อ `code` ให้สับกับรหัสพนักงาน */
const slipLine = (l: SlipDto["earnings"][number]) => ({ item: l.code, amountSatang: l.amountSatang, count: l.count ?? null, qty: l.qty ?? null });
/** สลิปหนึ่งใบของเจ้าตัว (F5): ไม่มีรหัสพนักงาน/บัญชีธนาคาร · ยังไม่จ่าย = `unpaid` + วันจ่ายตามแผนแยกช่อง (ไม่มี `payDate` ให้เข้าใจว่าจ่ายแล้ว) */
export function serializeMySlip(s: SlipDto) {
  const unpaid = s.status !== "PAID";
  return {
    runId: s.runId, periodKey: s.periodKey, taxYear: s.taxYear, status: s.status, unpaid,
    payDate: unpaid ? null : s.payDate, plannedPayDate: unpaid ? s.payDate : null,
    employee: { name: s.employee.name, position: s.employee.position },
    earnings: s.earnings.map(slipLine), deductions: s.deductions.map(slipLine),
    earningsSatang: s.earningsSatang, deductionsSatang: s.deductionsSatang, netSatang: s.netSatang, ssoBaseSatang: s.ssoBaseSatang, employerSsoSatang: s.employerSsoSatang,
    flags: s.flags.map((f) => String(f)),
  };
}
const totalsOf = (y: YearDto) => ({ taxYear: y.taxYear, count: y.count, grossSatang: y.grossSatang, incomeSatang: y.incomeSatang, taxSatang: y.taxSatang, ssoSatang: y.ssoSatang, netSatang: y.netSatang });
/** สลิปของปีเดียว + ปีอื่นเป็นยอดรวม (ผลไม่ยาวเกินแม้ทำงานหลายปี) · `unpaid` = ยังไม่จ่าย ไม่รวมในยอดปี */
export function serializeMySlipYear(y: YearDto, others: readonly YearDto[]) {
  return {
    year: {
      ...totalsOf(y),
      opening: y.opening ? { asOfDay: y.opening.asOfDay, months: y.opening.months, incomeSatang: y.opening.incomeSatang, taxSatang: y.opening.taxSatang, ssoSatang: y.opening.ssoSatang } : null,
      slips: y.slips.map((s) => ({ runId: s.runId, periodKey: s.periodKey, payDate: s.unpaid ? null : s.payDate, plannedPayDate: s.unpaid ? s.payDate : null, netSatang: s.netSatang, unpaid: s.unpaid })),
    },
    otherYears: others.map(totalsOf),
  };
}
export const serializeMySalaryCert = (c: { id: string; status: string; purpose: string; docNo: string | null; issuedAt: string | null; requestedAt: string | null; canCancel: boolean }) => ({ id: c.id, status: c.status, purpose: c.purpose, docNo: c.docNo, issuedAt: c.issuedAt, requestedAt: c.requestedAt, canCancel: c.canCancel });
export const serializeMyTaxCert = (c: { id: string; taxYear: number; kind: string; docNo: string; issuedAt: string }) => ({ id: c.id, taxYear: c.taxYear, kind: c.kind, docNo: c.docNo, issuedAt: c.issuedAt });
