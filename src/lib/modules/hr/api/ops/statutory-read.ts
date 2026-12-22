// ops/statutory-read.ts — ไฟล์โอนที่สร้างแล้ว · แบบยื่นที่สร้างแล้ว · 50 ทวิ (จำนวน) · หนังสือรับรองเงินเดือน · ยอดยกมาต้นปี (ใบ HRAPI-6 · B1 F1 C1 P34)
//   ด่านของหน้า (bankGateOf): เจ้าของร้าน หรือผู้ถือ hr.payroll.read + hr.payroll.pay ที่ดูแลทุกสาขา — บริการอ่าน Membership ซ้ำเองทุกตัว
//   ไม่มีเนื้อไฟล์ ชื่อไฟล์ (อาจมีเลขผู้เสียภาษี/เลขนายจ้าง) หรือเลขบัญชี · ดาวน์โหลด/สร้าง/ออกใบ = ใบ HRAPI-9
import { z } from "zod";
import { auditPayRead, hrOpViewer } from "../actor";
import { hrNotFound, hrUnprocessable } from "../http-errors";
import { defineHrOp, type HrApiOp } from "../op";
import { afterCursor, CURSOR, LIMIT, PAGED_EN, PAGED_HINT, pageOut } from "../paging";
import { assertPayEmployee, assertRead, filtersOf, ID, nameFrom, PAY_SCOPE, PAY_TEST, STATUTORY_VIEWER } from "../payroll-common";
import { ctxOf } from "../read-scope";
import { serializeBankBatch, serializeFilingFile, serializeOpeningYtd, serializeSalaryCert, serializeTaxCertSummary } from "../serialize-payroll";
import { listBankFiles } from "../../bank-files/service";

// โหลดตอนเรียก: filings/service · payroll-opening · payslip ลาก self.ts → `@/lib/env` (ทะเบียนนี้ถูกทะเบียน AI โหลดในโหมดไร้ env — fitness F10)
const filings = () => import("../../filings/service");
const TAX_YEAR = z.coerce.number().int().min(2000).max(2400).describe("Tax year (Gregorian), e.g. 2026.");
/** เพดานของตัวอ่าน listBankFiles / listFilingFiles · listTaxCertificates · listSalaryCertificates */
const FILE_CAP = 50;
const TAX_CERT_CAP = 500;
const CERT_CAP = 200;

const bankFiles = defineHrOp({
  id: "bankFiles.list",
  method: "GET",
  path: "/payroll/runs/{runId}/bank-files",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Bank transfer files already generated for one payroll run, newest first: bank format, when made, number of payments, total (satang), people left out, downloads, and status AVAILABLE or EXPIRED. No account numbers and no file content. An empty list means none was made. capped: true means the run has 50 or more and older ones are not shown. ${PAGED_EN} Audited.`,
  label: "ไฟล์โอนเงินเดือนที่สร้างแล้ว",
  tool: { name: "hr_bank_files_list", skill: "hr_payroll" },
  hr: { ...STATUTORY_VIEWER, params: { runId: { description: "Payroll run id (runId from hr_payroll_runs_list)." } } },
  test: PAY_TEST,
  input: z.object({ limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, params, input }) {
    const r = await listBankFiles(ctxOf(actor), await hrOpViewer(actor), { runId: params.runId ?? "" });
    if (!r.ok) throw hrNotFound();
    const now = Date.now();
    const from = afterCursor(r.items, input.cursor, (x) => x.id);
    const out = pageOut(actor, from.map((x) => serializeBankBatch(x, now)), (x) => x.id, { limit: input.limit, capped: r.items.length >= FILE_CAP, head: { runId: params.runId ?? "", total: r.items.length } });
    await auditPayRead(actor, "hr.api.bank_files.read", "HrPayrollRun", params.runId ?? "", { count: out.returned });
    return out;
  },
});

const filingsList = defineHrOp({
  id: "filings.list",
  method: "GET",
  path: "/payroll/filings",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Statutory filing files already generated, newest first: kind PND1 (monthly withholding tax), PND1A (yearly) or SSO110 (social security), period, number of people, totals (satang), people left out, and status AVAILABLE or EXPIRED. A generated file does not mean it was submitted to the authority. No row for a kind and period means no file was made. No names or ids of people. capped: true means older files are not shown; send kind or period. ${PAGED_EN} Audited.`,
  label: "ไฟล์แบบยื่นที่สร้างแล้ว",
  tool: { name: "hr_filings_list", skill: "hr_payroll" },
  hr: STATUTORY_VIEWER,
  test: PAY_TEST,
  input: z.object({ kind: z.enum(["PND1", "PND1A", "SSO110"]).optional().describe("Only this form. Default all."), period: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/).optional().describe("YYYY-MM for PND1 and SSO110, YYYY for PND1A."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const r = await (await filings()).listFilingFiles(ctxOf(actor), await hrOpViewer(actor), { kind: input.kind, period: input.period });
    assertRead(r);
    const now = Date.now();
    const from = afterCursor(r.items, input.cursor, (x) => x.id);
    const out = pageOut(actor, from.map((x) => serializeFilingFile(x, now)), (x) => x.id, { limit: input.limit, capped: r.items.length >= FILE_CAP, head: { total: r.items.length } });
    await auditPayRead(actor, "hr.api.filings.read", "HrFilingFile", "list", { kind: input.kind ?? null, period: input.period ?? null, count: out.returned });
    return out;
  },
});

const taxCerts = defineHrOp({
  id: "taxCerts.summary",
  method: "GET",
  path: "/payroll/tax-certs/summary",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: "Withholding tax certificates (50 Tawi) of a tax year in numbers: valid, voided and outdated (the pay changed after issue), and employees with income, certified, not certified, leavers not certified yet and with a run that is not paid yet. No names or document numbers. Audited.",
  label: "สรุปหนังสือรับรองการหักภาษี (50 ทวิ) ของปี",
  tool: { name: "hr_tax_certs_summary", skill: "hr_payroll" },
  hr: STATUTORY_VIEWER,
  test: PAY_TEST,
  input: z.object({ taxYear: TAX_YEAR }).strict(),
  async handler({ actor, input }) {
    const [ctx, viewer, F] = [ctxOf(actor), await hrOpViewer(actor), await filings()];
    const [certs, people] = [await F.listTaxCertificates(ctx, viewer, input), await F.listCertCandidates(ctx, viewer, input)];
    assertRead(certs);
    assertRead(people);
    await auditPayRead(actor, "hr.api.tax_certs.read", "HrTaxCertificate", "summary", { taxYear: input.taxYear });
    return { ...serializeTaxCertSummary(input.taxYear, certs.items, people.items), ...(certs.items.length >= TAX_CERT_CAP ? { capped: true } : {}) };
  },
});

const salaryCerts = defineHrOp({
  id: "salaryCerts.list",
  method: "GET",
  path: "/payroll/salary-certs",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Salary certificates and requests for them, newest first: employee, purpose (GENERAL, BANK, VISA, RENTAL, OTHER), status (REQUESTED, ISSUED, REJECTED, CANCELLED, FULFILLED), document number, dates, voided, and sourceRunWithdrawn = the payroll run it was based on was reversed later. No salary amount. Requests the employee cancelled show only with status=CANCELLED. capped: true means older ones are not shown; send status. ${PAGED_EN} Audited.`,
  label: "หนังสือรับรองเงินเดือนและคำขอ",
  tool: { name: "hr_salary_certs_list", skill: "hr_payroll", hint: PAGED_HINT },
  hr: STATUTORY_VIEWER,
  test: PAY_TEST,
  input: z.object({ status: z.enum(["REQUESTED", "ISSUED", "REJECTED", "CANCELLED", "FULFILLED"]).optional().describe("Only this status."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const r = await (await import("../../payslip")).listSalaryCertificates(ctxOf(actor), await hrOpViewer(actor), { status: input.status });
    assertRead(r);
    const from = afterCursor(r.items, input.cursor, (x) => x.id);
    const nameOf = nameFrom(actor, r.items);
    const out = pageOut(actor, from.map((x) => serializeSalaryCert(x, nameOf)), (x) => x.id, { limit: input.limit, capped: r.items.length >= CERT_CAP, head: { total: r.items.length } });
    await auditPayRead(actor, "hr.api.salary_certs.read", "HrSalaryCertificate", "list", { status: input.status ?? null, count: out.returned });
    return out;
  },
});

const openingYtd = defineHrOp({
  id: "openingYtd.list",
  method: "GET",
  path: "/payroll/opening-ytd",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Income, tax and social security an employee already had in a tax year before the shop started payroll in SHARK, one row per employee: state SET, MISSING (must be entered, or tax is computed wrong) or NOT_NEEDED, figures (satang), last pay day covered and months, revision, and locked = a tax certificate of that year exists. counts covers all employees of the year unless capped: true, which means the shop has more than 500 employees in that year: the list, counts and state filter then cover only the first 500 (by employee code), and employeeId of anybody else answers 422. ${PAGED_EN} Audited.`,
  label: "ยอดยกมาต้นปีของเงินเดือน",
  tool: { name: "hr_opening_ytd_list", skill: "hr_payroll", hint: "Send state MISSING to see who still has to be entered." },
  hr: STATUTORY_VIEWER,
  test: PAY_TEST,
  input: z.object({ taxYear: TAX_YEAR, state: z.enum(["SET", "MISSING", "NOT_NEEDED"]).optional().describe("Only this state. Default all."), employeeId: ID.optional().describe("Only this employee."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const viewer = await hrOpViewer(actor);
    const r = await (await import("../../payroll-opening")).listOpeningYtd(ctxOf(actor), viewer, { taxYear: input.taxYear });
    assertRead(r);
    if (input.employeeId && !r.rows.some((x) => x.employeeId === input.employeeId)) {
      if (!r.truncated) throw hrNotFound();
      await assertPayEmployee(actor, viewer, input.employeeId); // ไม่มีจริง/นอกขอบเขต = 404 เดิม
      throw hrUnprocessable(`ปีนี้มีพนักงานเกิน ${r.rows.length} คน รายการนี้อ่านได้แค่ ${r.rows.length} คนแรก และพนักงานคนนี้ไม่อยู่ในนั้น — ดูที่หน้ายอดยกมาของระบบเงินเดือน`);
    }
    const rows = r.rows.filter((x) => (!input.state || x.state === input.state) && (!input.employeeId || x.employeeId === input.employeeId));
    const from = afterCursor(rows, input.cursor, (x) => x.employeeId);
    const nameOf = nameFrom(actor, r.rows);
    const n = (s: string) => r.rows.filter((x) => x.state === s).length;
    const out = pageOut(actor, from.map((x) => serializeOpeningYtd(x, nameOf)), (x) => x.employeeId, { limit: input.limit, capped: r.truncated, head: { taxYear: r.taxYear, counts: { set: n("SET"), missing: n("MISSING"), notNeeded: n("NOT_NEEDED") }, total: rows.length } });
    await auditPayRead(actor, "hr.api.opening_ytd.read", "HrPayrollOpeningYtd", input.employeeId ?? "list", { taxYear: r.taxYear, ...filtersOf({ state: input.state, employeeId: input.employeeId }), count: out.returned });
    return out;
  },
});

export const STATUTORY_READ_OPS: HrApiOp[] = [bankFiles, filingsList, taxCerts, salaryCerts, openingYtd];
