// serialize-payroll.ts — คำตอบของ op เงินเดือน (ใบ HRAPI-6) · กติกาเดียวกับ serialize.ts: สร้างทีละช่องจากรายชื่อที่อนุญาต ไม่ spread แถวดิบ
//   ไม่มีวันออก: เลขบัตร/เลขผู้เสียภาษี/ประกันสังคม · บัญชีธนาคารของใครก็ตาม (แม้ปิดบางส่วน) · ชื่อไฟล์ที่อาจมีเลขเหล่านี้ · หมายเหตุ/เหตุผล/รายละเอียดที่พิมพ์เอง · ชื่อผู้ทำ
//   ชื่อพนักงาน = คน หรือคีย์ที่อ่านรายชื่อได้ (hr.employee.read) — ไม่งั้น null
import type { BankFileRowDto } from "../bank-files/service";
import type { CandidateDto, CertRowDto as TaxCertRowDto, FileRowDto } from "../filings/service";
import type { AttPreviewRow } from "../attendance-pay";
import type { RunLine, RunRowFig } from "../pay-run-view";
import type { AdjustmentRow, RunHead, RunTotals } from "../payroll-pages";
import type { Run2PayRow } from "../payroll";
import type { SalaryProfileItem, StrandedPayAdjustmentItem } from "../payroll-gated";
import type { OpeningRowDto } from "../payroll-opening";
import type { CertRowDto } from "../payslip";
import type { StockAttentionItem, StockChargeItem } from "../stock-charge";
import type { WorkEntryPreviewRow } from "../work-entries";

/** ชื่อของพนักงานในสายตาผู้รับ */
export type NameOf = (employeeId: string) => string | null;
const day = (d: Date): string => d.toISOString().slice(0, 10);
const totalsOut = (t: RunTotals) => ({ grossSatang: t.grossSatang, addSatang: t.addSatang, deductSatang: t.deductSatang, ssoEmployeeSatang: t.ssoEmployeeSatang, ssoEmployerSatang: t.ssoEmployerSatang, whtSatang: t.whtSatang, netSatang: t.netSatang });

export const serializeRunHead = (r: RunHead) => ({ runId: r.id, period: r.periodKey, payDate: day(r.payDate), status: r.status, engineVersion: r.engineVersion, headcount: r.headcount, excludedHeadcount: r.excludedHeadcount, totals: totalsOut(r.totals) });

/** หัวของรอบ (previewPayrollRunV2 — ฝั่งผู้ดูเงินเดือน) */
export function serializeRunDetail(raw: Record<string, unknown>) {
  const pay = raw.payDate instanceof Date ? day(raw.payDate) : String(raw.payDate ?? "").slice(0, 10);
  return { runId: String(raw.id), period: String(raw.periodKey), payDate: pay, status: String(raw.status), engineVersion: Number(raw.engineVersion), excludedHeadcount: Number(raw.excludedHeadcount ?? 0), totals: totalsOut(raw.totals as RunTotals) };
}
/** สรุปต่อคน — ค่าเดียวกับแถวในตารางรอบ (pay-run-view.ts runFigures) · otSatang null = แยกยอด OT ของรอบเก่าไม่ได้ */
export const serializeRunRow = (r: Run2PayRow, f: RunRowFig | undefined, workedDays: number | null, nameOf: NameOf) => ({
  employeeId: r.employeeId,
  name: nameOf(r.employeeId),
  unitId: r.unitId,
  payType: r.payType,
  baseSatang: r.grossSatang + r.deductSatang - r.addSatang,
  otSatang: f?.otSatang ?? null,
  addSatang: r.addSatang,
  deductSatang: r.deductSatang,
  grossSatang: r.grossSatang,
  ssoEmployeeSatang: r.ssoEmployeeSatang,
  whtSatang: r.whtSatang,
  netSatang: r.netSatang,
  workedDays,
  needsReview: f?.review === true,
  reviewCodes: [...new Set(r.review.map((x) => x.code))],
  flags: [...r.flags],
});
/** ผลรวมของแถวที่ตรงตัวกรอง (ยอดในหัวของรอบ = ทั้งรอบเสมอ) — ไม่มีส่วนนายจ้าง เพราะแถวรายคนไม่มี */
export const matchedTotalsOf = (rows: readonly Run2PayRow[]) => {
  const sum = (k: "grossSatang" | "addSatang" | "deductSatang" | "ssoEmployeeSatang" | "whtSatang" | "netSatang") => rows.reduce((n, r) => n + r[k], 0);
  return { headcount: rows.length, grossSatang: sum("grossSatang"), addSatang: sum("addSatang"), deductSatang: sum("deductSatang"), ssoEmployeeSatang: sum("ssoEmployeeSatang"), whtSatang: sum("whtSatang"), netSatang: sum("netSatang") };
};
/** บรรทัดของคนหนึ่ง (ลิ้นชักบนหน้ารอบ) — ไม่ส่งรหัสอ้างอิงภายใน */
export const serializeRunEntry = (side: "EARNING" | "DEDUCTION", l: RunLine) => ({ side, code: l.code, day: l.day, minutes: l.minutes, amountSatang: l.amountSatang, ...(l.requestedSatang === undefined ? {} : { requestedSatang: l.requestedSatang }) });

export const serializeSalaryProfile = (p: SalaryProfileItem, nameOf: NameOf) => ({
  employeeId: p.employeeId, name: nameOf(p.employeeId), payType: p.payType, baseSalarySatang: p.baseSalarySatang, dailyRateSatang: p.dailyRateSatang, hourlyRateSatang: p.hourlyRateSatang, otHourlyRateSatang: p.otHourlyRateSatang,
  ssoEligible: p.ssoEligible, spouse: p.spouse, children: p.children, hasTaxId: p.hasTaxId,
});

export const serializeAdjustment = (a: AdjustmentRow, nameOf: NameOf) => ({
  id: a.id, employeeId: a.employeeId, name: nameOf(a.employeeId), period: a.periodKey, kind: a.kind, status: a.status, amountSatang: a.amountSatang, hours: a.hours, runId: a.runId, source: a.sourceType, hasConsent: a.hasConsent, noteOnFile: a.hasNote, createdAt: a.createdAt.toISOString(),
});
export const serializeStranded = (a: StrandedPayAdjustmentItem, nameOf: NameOf) => ({
  id: a.id, employeeId: a.employeeId, name: nameOf(a.employeeId), period: a.periodKey, kind: a.kind, status: a.status, amountSatang: a.amountSatang, fromCrm: a.fromCrm, cause: a.reason ?? "RUN_EXISTS",
});

export const serializeStockCharge = (c: StockChargeItem, overPeriodCap: boolean, nameOf: NameOf) => ({
  id: c.id, kind: c.kind, employeeId: c.employeeId, name: nameOf(c.employeeId), itemName: c.itemName, qty: c.qty, unitCostSatang: c.unitCostSatang, amountSatang: c.amountSatang, period: c.periodKey, status: c.status, stockCut: !!c.movementId, consentDay: c.consentAt || null, createdAt: c.createdAt,
  overCap: c.overCap, overPeriodCap, hasDescription: !!c.description?.trim(),
  refund: c.refund ? { owedSatang: c.refund.owedSatang, decidedAt: c.refund.decidedAt, repaidAt: c.refund.repaidAt, returnedAfterReversal: c.refund.returnedAfterReversal } : null,
});
export const serializeStockAttention = (a: StockAttentionItem, named: boolean) => ({ id: a.id, name: named ? a.employeeName : null, itemName: a.itemName, qty: a.qty, cause: a.reason, at: a.at });

const MIN_KEYS = ["plannedMin", "workMin", "otWorkdayMin", "holidayWorkMin", "otHolidayMin", "holidayPaidMin", "paidLeaveMin", "unpaidLeaveMin", "absentMin", "lateMin", "earlyOutMin"] as const;
const DAY_KEYS = ["employedDays", "worked", "leave", "absent", "dayOff", "holiday", "unscheduled", "pending", "lateCount"] as const;
/** ชั่วโมงต่อคนของงวด — ค่าที่เป็น 0 ไม่ส่ง (บอกไว้ใน summary) */
export function serializeWorkEntryRow(r: WorkEntryPreviewRow, nameOf: NameOf) {
  const some = (keys: readonly (typeof MIN_KEYS)[number][] | readonly (typeof DAY_KEYS)[number][]) => Object.fromEntries((keys as readonly string[]).map((k) => [k, (r.summary as unknown as Record<string, number>)[k] ?? 0]).filter(([, v]) => v !== 0));
  return { employeeId: r.employeeId, name: nameOf(r.employeeId), state: r.state, reviewDays: r.reviewCount, days: some(DAY_KEYS), leaveDays: r.summary.leaveDays, minutes: some(MIN_KEYS) };
}
export const serializeAttDeduction = (r: AttPreviewRow, nameOf: NameOf) => ({
  employeeId: r.employeeId, name: nameOf(r.employeeId), problem: r.code, lateMin: r.lateMin, absentMin: r.absentMin, days: r.days, adjustmentIds: [...r.adjustmentIds],
  ...(r.lateSatang === undefined ? {} : { lateSatang: r.lateSatang, absentSatang: r.absentSatang ?? 0, pendingSatang: r.pendingSatang ?? 0, approvedSatang: r.approvedSatang ?? 0 }),
});

/** ชื่อบัญชีเงิน/สมุดของร้านเอง — ร้านมักพิมพ์เลขบัญชีไว้ในชื่อ ⇒ ตัวเลข (รวมเลขไทย) รวม ≥ 4 หลักที่คั่นด้วยอะไรก็ได้ที่ไม่ใช่ตัวอักษรไม่เกิน 3 ตัว ถูกแทนด้วย ••• */
export const safeAccountName = (s: string): string => s.replace(/\p{Nd}(?:[^\p{L}\p{M}\p{Nd}]{0,3}\p{Nd}){3,}/gu, "•••");
export const serializePayAccount = (a: { id: string; name: string; type: string }) => ({ id: a.id, name: safeAccountName(a.name), type: a.type });
type SettingsRow = { engineVersion: number; catCapBp: number; totalCapBp: number; link: string; books: { id: string; name: string }[]; bookId: string | null; linkedBookId: string | null; payAccounts: { id: string; name: string; type: string }[]; payFinanceAccountId: string | null };
/** `full` = เจ้าของร้าน/ผู้ดูเงินเดือนทุกสาขา: รายการสมุด + บัญชีจ่าย · คนอื่นเห็นแค่ที่การ์ดค่าตั้งบนจอแสดง: สถานะการเชื่อม + ชื่อสมุดที่เชื่อม */
export function serializePayrollSettings(s: SettingsRow, full: boolean) {
  const linked = s.books.find((b) => b.id === s.linkedBookId);
  const link = { link: s.link, linkedBookName: linked ? safeAccountName(linked.name) : null };
  return {
    engineVersion: s.engineVersion,
    deductionCapPerKindBp: s.catCapBp,
    deductionCapTotalBp: s.totalCapBp,
    accounting: full ? { ...link, bookId: s.bookId, linkedBookId: s.linkedBookId, books: s.books.map((b) => ({ id: b.id, name: safeAccountName(b.name) })), payAccounts: s.payAccounts.map(serializePayAccount), defaultPayAccountId: s.payFinanceAccountId } : link,
  };
}

const fileState = (expiresAt: string, now: number): "AVAILABLE" | "EXPIRED" => (Date.parse(expiresAt) > now ? "AVAILABLE" : "EXPIRED");
export const serializeBankBatch = (f: BankFileRowDto, now: number) => ({ id: f.id, format: f.format, createdAt: f.createdAt, expiresAt: f.expiresAt, status: fileState(f.expiresAt, now), payments: f.itemCount, totalSatang: f.totalSatang, excluded: f.excludedCount, downloads: f.downloads });
export const serializeFilingFile = (f: FileRowDto, now: number) => ({ id: f.id, kind: f.kind, period: f.period, createdAt: f.createdAt, expiresAt: f.expiresAt, status: fileState(f.expiresAt, now), people: f.lineCount, totalSatang: f.totalSatang, taxSatang: f.taxSatang, excluded: f.excludedCount, downloads: f.downloads });
/** 50 ทวิ ของปี — จำนวนเท่านั้น (ไม่มีรายชื่อ/เลขที่) */
export const serializeTaxCertSummary = (taxYear: number, certs: readonly TaxCertRowDto[], people: readonly CandidateDto[]) => ({
  taxYear,
  certificates: { valid: certs.filter((c) => !c.voided).length, voided: certs.filter((c) => c.voided).length, outdated: certs.filter((c) => c.stale).length },
  employees: { withIncome: people.length, certified: people.filter((p) => p.certified).length, notCertified: people.filter((p) => !p.certified).length, leaversNotCertified: people.filter((p) => p.leaver && !p.certified).length, withUnpaidRun: people.filter((p) => p.notPaid).length },
});
export const serializeSalaryCert = (c: CertRowDto, nameOf: NameOf) => ({ id: c.id, employeeId: c.employeeId, name: nameOf(c.employeeId), status: c.status, purpose: c.purpose, docNo: c.docNo, requestedAt: c.requestedAt, issuedAt: c.issuedAt, voided: c.voided, sourceRunWithdrawn: c.sourceWithdrawn, downloads: c.downloads });
export const serializeOpeningYtd = (r: OpeningRowDto, nameOf: NameOf) => ({
  employeeId: r.employeeId, name: nameOf(r.employeeId), startDay: r.startDay, state: r.state, locked: r.locked,
  opening: r.opening ? { asOfDay: r.opening.asOfDay, months: r.opening.months, incomeSatang: r.opening.incomeSatang, whtSatang: r.opening.whtSatang, ssoSatang: r.opening.ssoSatang, rev: r.opening.rev } : null,
});
export const serializeBuild = (r: { periodKey: string; employees: number; written: number; unchanged: number; removed: number; blocking: number; complete: boolean; stopped?: { code: string; message: string } | null; noBranch?: number }, unitId: string | null) => ({ period: r.periodKey, unitId, employees: r.employees, daysWritten: r.written, daysUnchanged: r.unchanged, daysRemoved: r.removed, daysToReview: r.blocking, complete: r.complete, stopped: r.stopped ?? null, noBranch: r.noBranch ?? 0 });
