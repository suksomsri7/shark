// ops/me-pay.ts — เงินของตัวพนักงานเอง (HRAPI-10/11 · แถว M2 M3 M18 M19 M21 M22): สลิป · หนังสือรับรอง · เบิกล่วงหน้า
//   ตัวอ่าน/ตัวเขียนเดียวกับหน้า /app/me/hr/pay (payslip.ts · filings/service.ts · self.ts) · คน + แชทส่วนตัวเท่านั้น
//   ทุกการอ่านสลิป/รายการหนังสือรับรอง = ประวัติการอ่านข้อมูลเงินเดือน 1 แถว ก่อนตอบ (หน้าจอเองไม่ลง — ที่นี่ลงเพราะข้อมูลออกไปที่ผู้ช่วย)
//   ไม่มี: ไฟล์ PDF (M4 M5 — ดาวน์โหลดที่หน้าจอ) · บัญชีธนาคารแม้แบบปิดบัง
import { z } from "zod";
import { formatThaiDateFull, formatThaiPeriodBE } from "@/lib/ui/date";
import { auditPayRead } from "../actor";
import { cannotNow, GONE, mineForWrite, mineOf, openAdvances, ownAdvance, ownSalaryCert, bkkOf, selfResult, selfSvc, slipSvc } from "../self-actor";
import { hrNotFound, hrStateConflict, hrUnprocessable } from "../http-errors";
import { bahtTh, defineHrOp, HR_SELF_ACTION, line, typed, type HrApiOp } from "../op";
import { serializeMySalaryCert, serializeMySlip, serializeMySlipYear, serializeMyTaxCert } from "../serialize-me";
import { SLIP_PURPOSES, SLIP_TEXT } from "../../payslip-rules";
import { ME_TEST } from "./me-read";

const NONE = z.object({}).strict();
const READ = { person: true, channel: "tool", private: true, money: true } as const;
const PURPOSE_TH: Readonly<Record<string, string>> = { GENERAL: "ใช้ทั่วไป", BANK: "ยื่นธนาคาร/สถาบันการเงิน", VISA: "ยื่นขอวีซ่า", RENTAL: "ยื่นเช่าที่พัก", OTHER: "อื่น ๆ" };

// ═════════════ อ่าน ═════════════
const slips = defineHrOp({
  id: "me.payslips.list", method: "GET", path: "/me/payslips", kind: "read", rate: "report", action: HR_SELF_ACTION,
  summary: "The employee's own issued payslips of one tax year (default the latest year with a payslip) with the yearly totals in satang, and the totals of the other years. unpaid true = approved but not paid yet: payDate is null, plannedPayDate is only the date the shop plans, and the slip is not in the totals; netSatang null = the payslip data has a problem. opening = figures from before the shop used the system. Private chat only. Audited.",
  label: "สลิปเงินเดือนของฉัน",
  tool: { name: "hr_me_payslips_list", skill: "hr_self" },
  hr: READ, test: ME_TEST,
  input: z.object({ taxYear: z.coerce.number().int().min(2000).max(2600).optional().describe("Tax year (Gregorian), e.g. 2026.") }).strict(),
  async handler({ actor, input }) {
    const m = await mineOf(actor);
    const r = await (await slipSvc()).mySlips(m.sa);
    if (!r.ok) throw r.code === "SLIP_DATA" ? hrStateConflict(r.reason) : hrNotFound();
    const y = input.taxYear === undefined ? r.years[0] : r.years.find((x) => x.taxYear === input.taxYear);
    if (!y && input.taxYear !== undefined) throw hrUnprocessable("ไม่มีสลิปที่ออกแล้วของคุณในปีภาษีนี้");
    await auditPayRead(actor, "hr.api.me.payslips", "HrEmployee", m.employeeId, { employeeId: m.employeeId, taxYear: y?.taxYear ?? null, by: "SELF" });
    return y ? serializeMySlipYear(y, r.years.filter((x) => x !== y)) : { year: null, otherYears: [] };
  },
});

const slip = defineHrOp({
  id: "me.payslips.get", method: "GET", path: "/me/payslips/{runId}", kind: "read", rate: "report", action: HR_SELF_ACTION,
  summary: "One issued payslip of the employee: earnings, deductions, net and social security, in satang. unpaid true = approved but the money has not been paid yet: payDate is null and plannedPayDate is only the date the shop plans; never say it was paid. A payslip that is not issued yet, was withdrawn, or belongs to someone else answers 404. No bank account. Private chat only. Audited.",
  label: "รายละเอียดสลิปของฉัน",
  tool: { name: "hr_me_payslips_get", skill: "hr_self", hint: "runId comes from hr_me_payslips_list. The PDF is on the My page." },
  hr: READ, test: ME_TEST, input: NONE,
  async handler({ actor, params }) {
    const m = await mineOf(actor);
    const r = await (await slipSvc()).mySlip(m.sa, { runId: params.runId });
    if (!r.ok) throw r.code === "SLIP_DATA" ? hrStateConflict(r.reason) : hrNotFound();
    await auditPayRead(actor, "hr.api.me.payslip", "HrPayrollRun", r.runId, { runId: r.runId, employeeId: m.employeeId, by: "SELF" });
    return serializeMySlip(r);
  },
});

const certs = defineHrOp({
  id: "me.certs.list", method: "GET", path: "/me/certificates", kind: "read", action: HR_SELF_ACTION,
  summary: "The employee's own salary certificates and requests (status REQUESTED, ISSUED, REJECTED or FULFILLED, purpose, document number) and withholding tax certificates (tax year, document number). No figures and no files: the PDF is downloaded on the My page. Private chat only. Audited.",
  label: "หนังสือรับรองของฉัน",
  tool: { name: "hr_me_certs_list", skill: "hr_self" },
  hr: READ, test: ME_TEST, input: NONE,
  async handler({ actor }) {
    const m = await mineOf(actor);
    const [sal, tax] = await Promise.all([(await slipSvc()).listMySalaryCertificates(m.sa), (await import("../../filings/service")).listMyTaxCertificates(m.sa)]);
    if (!sal.ok || !tax.ok) throw hrNotFound();
    await auditPayRead(actor, "hr.api.me.certs", "HrEmployee", m.employeeId, { employeeId: m.employeeId, count: sal.items.length + tax.items.length, by: "SELF" });
    return { salary: sal.items.map(serializeMySalaryCert), tax: tax.items.map(serializeMyTaxCert) };
  },
});

// ═════════════ เบิกล่วงหน้า ═════════════
const advanceCreate = defineHrOp({
  id: "me.advances.create", method: "POST", path: "/me/advances", kind: "write", action: HR_SELF_ACTION,
  summary: "Ask for a salary advance (whole baht, 1 to 50,000; one open request at a time). It waits for the shop's payroll approver; nothing is paid here. Once approved the amount is taken from this month's pay, or next month's when this month already has a payroll run.",
  label: "ขอเบิกเงินเดือนล่วงหน้า",
  tool: { name: "hr_me_advances_create", skill: "hr_self" },
  hr: {
    person: true, channel: "tool", tier: 3, private: true, money: true, risk: { level: "NORMAL", reason: "เป็นแค่คำขอ ไม่มีเงินออกจนกว่าผู้ดูแลเงินเดือนอนุมัติ และถอนเองได้ระหว่างรอ" },
    target: async ({ actor }) => {
      if ((await openAdvances(await mineForWrite(actor))) > 0) return cannotNow(actor, hrStateConflict((await selfSvc()).SELF_TEXT.advOpen));
      return { ok: true, label: "ของฉัน" };
    },
    basis: async ({ actor }) => { const m = await mineForWrite(actor); return { employee: m.employeeId, open: await openAdvances(m) }; },
    card: (i) => [
      line("amountBaht", "ยอดที่ขอเบิก", bahtTh(Number(i.amountBaht) * 100)),
      line("note", "หมายเหตุของคุณ", typed(i.note)),
      line([], "เมื่อยืนยัน", "ส่งคำขอให้ผู้ดูแลเงินเดือนอนุมัติ ยังไม่มีเงินออก · อนุมัติแล้วยอดนี้หักจากเงินเดือนเดือนนี้ หรือเดือนหน้าถ้าเดือนนี้ทำรอบจ่ายแล้ว"),
    ],
    doneTh: (d) => { const p = (d as { periodKey?: unknown } | null)?.periodKey; return `ส่งคำขอเบิกล่วงหน้าแล้ว — รออนุมัติ${typeof p === "string" ? ` · งวดที่จะหัก ${formatThaiPeriodBE(p)}` : ""}`; },
  },
  test: ME_TEST,
  input: z.object({ amountBaht: z.number().int().min(1).max(50_000).describe("Whole baht."), note: z.string().max(200).optional().describe("The person's own note to the approver, in their words.") }).strict(),
  auditTarget: ({ data }) => idTarget("HrPayAdjustment", data),
  async handler({ actor, input }) {
    const m = await mineForWrite(actor);
    const r = await selfResult(await (await selfSvc()).selfRequestAdvance(m.sa, { amountBaht: input.amountBaht, note: input.note }));
    return r.ok ? { id: r.id, periodKey: r.periodKey, status: "PENDING" } : r;
  },
});

const advanceCancel = defineHrOp({
  id: "me.advances.cancel", method: "POST", path: "/me/advances/{advanceId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw the employee's own salary advance request that is still waiting for approval. The request row is removed.",
  label: "ยกเลิกคำขอเบิกล่วงหน้า",
  tool: { name: "hr_me_advances_cancel", skill: "hr_self" },
  hr: {
    person: true, channel: "tool", tier: 3, private: true, money: true, risk: { level: "NORMAL", reason: "ถอนคำขอของตัวเองที่ยังไม่มีใครอนุมัติ ไม่มีเงินเคลื่อนไหว และยื่นใหม่ได้ทันที" },
    params: { advanceId: { description: "id of an advance from hr_me_requests_list." } },
    target: async ({ actor, params }) => {
      const m = await mineForWrite(actor);
      const a = await ownAdvance(m, params.advanceId);
      if (!a) return GONE;
      const s = await selfSvc();
      if (a.status !== "PENDING" || a.runId !== null || a.requestedById !== m.userId) return cannotNow(actor, hrStateConflict(`คำขอเบิกนี้ยกเลิกเองไม่ได้แล้ว — ${s.SELF_TEXT.notFound}`));
      return { ok: true, label: `งวด ${formatThaiPeriodBE(a.periodKey)}` };
    },
    basis: async ({ actor, params }) => { const a = await ownAdvance(await mineForWrite(actor), params.advanceId); return a ? { status: String(a.status), amount: a.amountSatang, period: a.periodKey, runId: a.runId } : "gone"; },
    card: async (_i, { actor, params }) => { const a = await ownAdvance(await mineForWrite(actor), params.advanceId); return [line([], "ยอดที่ขอไว้", bahtTh(a?.amountSatang)), line([], "เมื่อยืนยัน", "คำขอนี้ถูกลบทันที ผู้อนุมัติจะไม่เห็นอีก · ถ้ายังต้องการเบิกต้องยื่นใหม่")]; },
    doneTh: "ยกเลิกคำขอเบิกล่วงหน้าแล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrPayAdjustment", targetId: params.advanceId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfCancelAdvance((await mineForWrite(actor)).sa, params.advanceId), "BAD_STATUS"),
});

// ═════════════ หนังสือรับรองเงินเดือน ═════════════
const hasOpenCert = async (sa: Parameters<Awaited<ReturnType<typeof slipSvc>>["listMySalaryCertificates"]>[0]): Promise<boolean> => {
  const r = await (await slipSvc()).listMySalaryCertificates(sa);
  return r.ok && r.items.some((c) => c.status === "REQUESTED");
};
const certRequest = defineHrOp({
  id: "me.salaryCerts.request", method: "POST", path: "/me/salary-certificates", kind: "write", action: HR_SELF_ACTION,
  summary: "Ask the shop for a salary certificate for one of the fixed purposes (one open request at a time). A payroll administrator issues it; nothing is issued here.",
  label: "ขอหนังสือรับรองเงินเดือน",
  tool: { name: "hr_me_salary_certs_request", skill: "hr_self" },
  hr: {
    person: true, channel: "tool", tier: 1, private: true,
    target: async ({ actor }) => ((await hasOpenCert((await mineForWrite(actor)).sa)) ? cannotNow(actor, hrStateConflict(SLIP_TEXT.certReqOpen)) : { ok: true, label: "ของฉัน" }),
    basis: async ({ actor }) => (await mineForWrite(actor)).employeeId,
    card: (i) => [line("purpose", "วัตถุประสงค์", PURPOSE_TH[String(i.purpose)] ?? i.purpose), line([], "เมื่อยืนยัน", "ส่งคำขอให้ผู้ดูแลเงินเดือนออกให้ ยังไม่มีหนังสือออกตอนนี้ · ออกแล้วดาวน์โหลดได้ที่หน้า เงินเดือนของฉัน")],
    doneTh: "ส่งคำขอหนังสือรับรองแล้ว — รอผู้ดูแลเงินเดือนออกให้",
  },
  test: ME_TEST,
  input: z.object({ purpose: z.enum(SLIP_PURPOSES).describe("GENERAL, BANK (loan or bank), VISA, RENTAL or OTHER.") }).strict(),
  auditTarget: ({ data }) => idTarget("HrSalaryCertificate", data),
  async handler({ actor, input }) {
    const r = await selfResult(await (await slipSvc()).requestSalaryCertificate((await mineForWrite(actor)).sa, { purpose: input.purpose }));
    return r.ok ? { id: r.certId, status: "REQUESTED" } : r;
  },
});
const certCancel = defineHrOp({
  id: "me.salaryCerts.cancel", method: "POST", path: "/me/salary-certificates/{certId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw the employee's own salary certificate request that has not been handled yet.",
  label: "ยกเลิกคำขอหนังสือรับรองเงินเดือน",
  tool: { name: "hr_me_salary_certs_cancel", skill: "hr_self" },
  hr: {
    person: true, channel: "tool", tier: 1, private: true,
    params: { certId: { description: "id of a salary certificate request from hr_me_certs_list." } },
    target: async ({ actor, params }) => {
      const c = await ownSalaryCert(await mineForWrite(actor), params.certId);
      if (!c) return GONE;
      if (String(c.status) !== "REQUESTED") return cannotNow(actor, hrStateConflict(SLIP_TEXT.notDecidable));
      return { ok: true, label: `ขอไว้เมื่อ ${c.requestedAt ? formatThaiDateFull(bkkOf(c.requestedAt).day) : "ไม่ทราบวันที่"}` };
    },
    basis: async ({ actor, params }) => String((await ownSalaryCert(await mineForWrite(actor), params.certId))?.status ?? "gone"),
    card: async (_i, { actor, params }) => { const c = await ownSalaryCert(await mineForWrite(actor), params.certId); return [line([], "วัตถุประสงค์", PURPOSE_TH[String(c?.purpose)] ?? c?.purpose), line([], "เมื่อยืนยัน", "ถอนคำขอทันที ผู้ดูแลเงินเดือนจะไม่ออกให้ · ถ้ายังต้องการต้องขอใหม่")]; },
    doneTh: "ยกเลิกคำขอหนังสือรับรองแล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrSalaryCertificate", targetId: params.certId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await slipSvc()).cancelMySalaryCertRequest((await mineForWrite(actor)).sa, { certId: params.certId }), "BAD_STATUS"),
});

/** เป้าหมายของแถวประวัติจากผลที่มี id */
export function idTarget(targetType: string, data: unknown): { targetType: string; targetId: string } | null {
  const id = data && typeof data === "object" ? (data as { id?: unknown }).id : null;
  return typeof id === "string" ? { targetType, targetId: id } : null;
}
export const ME_PAY_OPS: HrApiOp[] = [slips, slip, certs, advanceCreate, advanceCancel, certRequest, certCancel];
