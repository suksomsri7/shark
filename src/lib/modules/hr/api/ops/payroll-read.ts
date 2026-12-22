// ops/payroll-read.ts — อ่านรอบจ่าย · รายคน · โปรไฟล์เงินเดือน · รายการเพิ่ม/หัก · ค่าตั้งเงินเดือน · หักค่าของ (ใบ HRAPI-6 · P1–P4 P6 P31)
//   ตัวอ่านเดียวกับหน้า /hr/payroll · ผู้ดู = hrOpViewer (คีย์ = เจ้าของร้านผู้ออก) · คน = ผู้ดูเงินเดือนตามขอบเขตค่าจ้าง (สาขาประจำ) ในแชทส่วนตัวเท่านั้น
//   ลงประวัติทุกคำตอบ (auditPayRead: id/งวด/จำนวน) · รายการยาวเดินด้วย nextCursor (../paging.ts) — ไม่มีการตัดเงียบ
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { tenantDb } from "@/lib/core/db";
import { auditPayRead, hrOpViewer } from "../actor";
import { hrNotFound } from "../http-errors";
import { defineHrOp, HR_MONTH, payView, type HrApiOp } from "../op";
import { afterCursor, CURSOR, LIMIT, PAGED_EN, PAGED_HINT, pageOut, takeOf } from "../paging";
import { assertPayEmployee, assertRead, filtersOf, HOURS_VIEWER, ID, nameFrom, namesFor, PAY_SCOPE, PAY_TEST, PAY_VIEWER, seesNames } from "../payroll-common";
import { askedUnit, ctxOf } from "../read-scope";
import { matchedTotalsOf, serializeAdjustment, serializePayAccount, serializePayrollSettings, serializeRunDetail, serializeRunEntry, serializeRunHead, serializeRunRow, serializeSalaryProfile, serializeStockAttention, serializeStockCharge, serializeStranded } from "../serialize-payroll";
import { runFigures, workedDaysOf } from "../../pay-run-view";
import { previewPayrollRunV2, type Run2PayRow, type Run2Review } from "../../payroll";
import { listSalaryProfilesAs, payrollRunExclusionsAs, payrollRunPayAccountsAs, payrollSettingsAs, strandedPayAdjustmentsAs } from "../../payroll-gated";
import { PAYROLL_RUN_STATUSES, payAdjustmentsPageAs, payrollRunsPageAs } from "../../payroll-pages";
import type { HrViewer } from "../../privacy";
import { hrScopeOf, isAllBranches, payScopeWhere } from "../../scope";
import { listStockCharges, stockAttention, stockPeriodCapFlags } from "../../stock-charge";

const PERIOD = HR_MONTH.describe("Payroll period, YYYY-MM.");
const RUN_ID = { runId: { description: "Payroll run id (runId from hr_payroll_runs_list)." } };
/** เพดานของตัวอ่านหน้าจอ listStockCharges */
const SCREEN_CAP = 200;

const runsList = defineHrOp({
  id: "payrollRuns.list",
  method: "GET",
  path: "/payroll/runs",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Payroll runs, newest period first: period, pay date, status (DRAFT, APPROVED, PAID, REVERSED), people in the run (payroll reads keep people who left since: it is the pay record) and totals in satang. A viewer limited to branches gets the sums of their own home-branch employees and excludedHeadcount. ${PAGED_EN} Audited.`,
  label: "รอบจ่ายเงินเดือน",
  tool: { name: "hr_payroll_runs_list", skill: "hr_payroll", hint: "Start here to get a runId. For one issued payslip use hr_payslips_get; for a printable monthly or yearly table use hr_reports_get (payroll-month, payroll-year)." },
  hr: PAY_VIEWER,
  test: PAY_TEST,
  input: z.object({ period: PERIOD.optional(), status: z.enum(PAYROLL_RUN_STATUSES).optional().describe("Only this status. Default all."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const r = await payrollRunsPageAs(ctxOf(actor), await hrOpViewer(actor), { periodKey: input.period, status: input.status, cursor: input.cursor, take: takeOf(input.limit) });
    assertRead(r);
    const out = pageOut(actor, r.runs.map(serializeRunHead), (x) => x.runId, { limit: input.limit, more: r.more, head: {} });
    await auditPayRead(actor, "hr.api.payroll_runs.read", "HrPayrollRun", "list", { period: input.period ?? null, ...filtersOf({ status: input.status }), count: out.returned });
    return out;
  },
});

/** รอบในสายตาผู้ดูเงินเดือน (ตัวอ่านเดียวกับหน้ารอบ — รอบรุ่น 1 ก็ได้) — ไม่พบ/ระบบอื่น/ร้านอื่น = 404 */
async function runOf(actor: ApiActor, viewer: HrViewer, runId: string): Promise<{ run: Record<string, unknown>; rows: Run2PayRow[]; review: Run2Review[] }> {
  const p = await previewPayrollRunV2(ctxOf(actor), viewer, { runId });
  if (!p.ok || !("review" in p)) throw hrNotFound();
  return p;
}
const countBy = (codes: readonly string[]): Record<string, number> => codes.reduce<Record<string, number>>((m, c) => ({ ...m, [c]: (m[c] ?? 0) + 1 }), {});
/** สาขาที่ยืนยันชั่วโมงแล้ว (stepsJson.branches) — เฉพาะสาขาของคนที่ผู้ดูเห็น · ไม่บอกว่าใครยืนยัน */
function confirmedBranches(run: Record<string, unknown>, rows: readonly { unitId: string | null }[]) {
  const steps = run.stepsJson && typeof run.stepsJson === "object" ? (run.stepsJson as Record<string, unknown>) : {};
  const done = steps.branches && typeof steps.branches === "object" ? (steps.branches as Record<string, unknown>) : {};
  const units = [...new Set(rows.map((r) => r.unitId).filter((x): x is string => !!x))].sort();
  return units.map((unitId) => ({ unitId, confirmedAt: typeof (done[unitId] as { at?: unknown } | undefined)?.at === "string" ? ((done[unitId] as { at: string }).at) : null }));
}

const runsGet = defineHrOp({
  id: "payrollRuns.get",
  method: "GET",
  path: "/payroll/runs/{runId}",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `One payroll run as the run screen shows it: totals (satang), how many people are ready or need review and why (reviewCodes), which branches confirmed their hours (branches, first page only; confirmedAt stays when hours are pulled again and is cleared when the run is recalculated), and one summary row per employee ordered by employeeId, including people who left since. totals, otSatang, ready and reviewCounts always cover the whole run; with needsReview or unitId, matchedTotals holds the sums of the matching employees. A viewer limited to branches sees home-branch employees only, with their sums and excludedHeadcount. payAccounts (approved runs, all-branch viewers) are the accounts the run can be paid from. ${PAGED_EN} Audited.`,
  label: "รายละเอียดรอบจ่ายเงินเดือน",
  tool: { name: "hr_payroll_runs_get", skill: "hr_payroll", hint: `Never call a list complete while truncated is true; never add up pages. totals = the whole run. For one branch or for people who need review send the filter and read matchedTotals. For the pay items of one person use hr_payroll_runs_employee_get.` },
  hr: { ...PAY_VIEWER, params: RUN_ID },
  test: PAY_TEST,
  input: z.object({ needsReview: z.enum(["true", "false"]).optional().describe("true = only people who need review, false = only the others."), unitId: ID.optional().describe("Only employees whose home branch is this unit."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, params, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    const unitId = await askedUnit(actor, viewer, input.unitId);
    const p = await runOf(actor, viewer, params.runId ?? "");
    const fig = runFigures(p.rows);
    const detail = serializeRunDetail(p.run);
    const want = input.needsReview === undefined ? null : input.needsReview === "true";
    const kept = p.rows.filter((r) => (!unitId || r.unitId === unitId) && (want === null || (fig.rows.get(r.employeeId)?.review === true) === want));
    const from = afterCursor(kept, input.cursor, (r) => r.employeeId);
    const some = from.slice(0, takeOf(input.limit));
    // จ่ายได้เฉพาะรอบที่อนุมัติแล้ว + ผู้ดูทุกสาขา (PayFields ของหน้ารอบ)
    const accounts = detail.status === "APPROVED" && isAllBranches(hrScopeOf(viewer)) ? await payrollRunPayAccountsAs(ctx, viewer, { runId: detail.runId }) : null;
    const days = await workedDaysOf(ctx, detail.period, some.map((r) => r.employeeId));
    const nameOf = nameFrom(actor, some);
    const head = {
      ...detail,
      headcount: p.rows.length,
      otSatang: fig.otSatang,
      commissionSatang: fig.commissionSatang,
      ready: fig.ready,
      needReview: fig.review,
      reviewCounts: countBy(p.review.map((x) => x.code)),
      ...(input.cursor ? {} : { branches: confirmedBranches(p.run, p.rows) }), // หน้าแรกเท่านั้น (ร้านหลายสิบสาขากินที่ของแถว)
      ...(accounts?.ok ? { payAccounts: accounts.accounts.map(serializePayAccount) } : {}),
      matched: kept.length,
      ...(unitId || want !== null ? { matchedTotals: matchedTotalsOf(kept) } : {}),
    };
    const out = pageOut(actor, some.map((r) => serializeRunRow(r, fig.rows.get(r.employeeId), days?.get(r.employeeId) || null, nameOf)), (x) => x.employeeId, { limit: input.limit, more: from.length > some.length, head });
    await auditPayRead(actor, "hr.api.payroll_run.read", "HrPayrollRun", detail.runId, { period: detail.period, ...filtersOf({ unitId, needsReview: input.needsReview }), count: out.returned });
    return out;
  },
});

const runsEmployee = defineHrOp({
  id: "payrollRuns.employee",
  method: "GET",
  path: "/payroll/runs/{runId}/employees/{employeeId}",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `How one employee's pay in one run was built, drafts included: every earning and deduction with its day, minutes and amount (satang), social security, tax, net, warnings and what needs review. requestedSatang is what was asked for when a legal cap cut a deduction. ${PAGED_EN} Audited.`,
  label: "ที่มาของเงินเดือนรายคนในรอบจ่าย",
  tool: { name: "hr_payroll_runs_employee_get", skill: "hr_payroll", hint: "For the issued payslip itself use hr_payslips_get." },
  hr: { ...PAY_VIEWER, params: { ...RUN_ID, employeeId: { description: "Employee id (from hr_payroll_runs_get)." } } },
  test: PAY_TEST,
  input: z.object({ limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, params, input }) {
    const ctx = ctxOf(actor);
    const p = await runOf(actor, await hrOpViewer(actor), params.runId ?? "");
    const row = p.rows.find((r) => r.employeeId === params.employeeId);
    if (!row) throw hrNotFound();
    const f = runFigures([row]).rows.get(row.employeeId);
    const detail = serializeRunDetail(p.run);
    const days = await workedDaysOf(ctx, detail.period, [row.employeeId]);
    // ตัวชี้ = ลำดับบรรทัด (บรรทัดไม่มีรหัสของตัวเอง — ลำดับคงที่ตามภาพนิ่งของรอบ)
    const all = [...(f?.income ?? []).map((l) => serializeRunEntry("EARNING", l)), ...(f?.out ?? []).map((l) => serializeRunEntry("DEDUCTION", l))].map((e, i) => ({ no: i + 1, ...e }));
    const from = afterCursor(all, input.cursor, (e) => String(e.no));
    const head = {
      runId: detail.runId, period: detail.period, payDate: detail.payDate, runStatus: detail.status,
      ...serializeRunRow(row, f, days?.get(row.employeeId) || null, nameFrom(actor, [row])),
      earningsSatang: f?.inSatang ?? 0,
      deductionsSatang: f?.outSatang ?? 0,
      review: row.review.map((x) => ({ day: x.day, code: x.code })),
    };
    const out = pageOut(actor, from, (e) => String(e.no), { limit: input.limit, head });
    await auditPayRead(actor, "hr.api.payroll_run_employee.read", "HrPayrollRun", detail.runId, { employeeId: row.employeeId, period: detail.period });
    return out;
  },
});

const leftOut = defineHrOp({
  id: "payrollRuns.leftOut",
  method: "GET",
  path: "/payroll/left-out",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Employees who have a salary set but do not belong in the run of a period, and why: ENDED_BEFORE, STARTS_AFTER or REMOVED_NO_END_DATE. Computed now, also before the run exists. ${PAGED_EN} Audited.`,
  label: "คนที่ไม่อยู่ในรอบจ่ายของงวด",
  tool: { name: "hr_payroll_left_out_list", skill: "hr_payroll" },
  hr: PAY_VIEWER,
  test: PAY_TEST,
  input: z.object({ period: PERIOD, limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const r = await payrollRunExclusionsAs(ctxOf(actor), await hrOpViewer(actor), { periodKey: input.period });
    assertRead(r);
    const from = afterCursor(r.items, input.cursor, (x) => x.employeeId);
    const nameOf = await namesFor(actor, from.map((x) => x.employeeId));
    const out = pageOut(actor, from.map((x) => ({ employeeId: x.employeeId, name: nameOf(x.employeeId), cause: x.reason })), (x) => x.employeeId, { limit: input.limit, head: { period: input.period, total: r.items.length } });
    await auditPayRead(actor, "hr.api.payroll_left_out.read", "HrPayrollRun", "left-out", { period: input.period, count: out.returned });
    return out;
  },
});

const profiles = defineHrOp({
  id: "salaryProfiles.list",
  method: "GET",
  path: "/payroll/salary-profiles",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Salary set for each working employee, ordered by employeeId: pay type, base salary or daily / hourly rate, own overtime rate (satang), social security on or off, spouse and children allowances, and whether a tax id is on file (never the number). withoutProfile counts working employees with no salary set; send missing=true to list them. ${PAGED_EN} Audited.`,
  label: "โปรไฟล์เงินเดือน",
  tool: { name: "hr_salary_profiles_list", skill: "hr_payroll", hint: PAGED_HINT },
  hr: PAY_VIEWER,
  test: PAY_TEST,
  input: z.object({ employeeId: ID.optional().describe("Only this employee."), missing: z.enum(["true", "false"]).optional().describe("true = list the working employees without a salary set instead."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    await assertPayEmployee(actor, viewer, input.employeeId);
    const r = await listSalaryProfilesAs(ctx, viewer, input.employeeId ? { employeeId: input.employeeId } : {});
    assertRead(r);
    const has = new Set(r.items.map((x) => x.employeeId));
    // รายชื่อเดียวกับฟอร์มบนหน้าโปรไฟล์ (คนที่ยังทำงานในขอบเขตค่าจ้าง) — คนที่ยังไม่มีแถวเงินเดือน = "ยังไม่ตั้ง"
    const without = (await tenantDb(ctx).hrEmployee.findMany({ where: { AND: [{ active: true }, payScopeWhere(hrScopeOf(viewer)), input.employeeId ? { id: input.employeeId } : {}] }, select: { id: true }, orderBy: { id: "asc" }, take: 5_000 })).map((e) => e.id).filter((id) => !has.has(id));
    const head = { total: has.size, withoutProfile: without.length };
    const page = async <T extends { employeeId: string }, O extends { employeeId: string }>(rows: readonly T[], show: (x: T, nameOf: (id: string) => string | null) => O) => {
      const from = afterCursor(rows, input.cursor, (x) => x.employeeId);
      const some = from.slice(0, takeOf(input.limit));
      const nameOf = await namesFor(actor, some.map((x) => x.employeeId));
      return pageOut(actor, some.map((x) => show(x, nameOf)), (x) => x.employeeId, { limit: input.limit, more: from.length > some.length, head });
    };
    const out = input.missing === "true" ? await page(without.map((employeeId) => ({ employeeId })), (x, n) => ({ employeeId: x.employeeId, name: n(x.employeeId) })) : await page([...r.items].sort((a, b) => (a.employeeId < b.employeeId ? -1 : 1)), serializeSalaryProfile);
    await auditPayRead(actor, "hr.api.salary_profiles.read", "HrSalaryProfile", input.employeeId ?? "list", { ...filtersOf({ employeeId: input.employeeId, missing: input.missing }), count: out.returned });
    return out;
  },
});

const ADJUST_KINDS = ["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE", "REFUND"] as const;
const adjustments = defineHrOp({
  id: "payAdjustments.list",
  method: "GET",
  path: "/payroll/adjustments",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Additions and deductions of pay (overtime, commission, bonus, allowance, deduction, advance, refund), newest first: period, amount in satang (always positive; the kind gives the sign), status, the run it is in and where it came from, plus totals per kind and status over the whole filter. stranded=true lists instead approved or waiting items whose period already has a run, so they will not be paid unless moved to a later period. Notes are never returned (noteOnFile tells that one exists). ${PAGED_EN} Audited.`,
  label: "รายการเพิ่ม/หักเงินเดือน",
  tool: { name: "hr_pay_adjustments_list", skill: "hr_payroll", hint: `${PAGED_HINT} For requests waiting for a decision use hr_requests_list; for clock-based overtime requests use hr_ot_requests_list.` },
  hr: PAY_VIEWER,
  test: PAY_TEST,
  input: z
    .object({
      period: PERIOD.optional(),
      employeeId: ID.optional().describe("Only this employee."),
      status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional().describe("Only this status. Default all."),
      kind: z.enum(ADJUST_KINDS).optional().describe("Only this kind. Default all."),
      stranded: z.enum(["true", "false"]).optional().describe("true = only items left behind by a run that already exists. Send it alone or with employeeId."),
      limit: LIMIT,
      cursor: CURSOR,
    })
    .strict()
    .refine((v) => v.stranded !== "true" || (!v.period && !v.status && !v.kind), { message: "stranded ใช้ร่วมกับ period, status, kind ไม่ได้", path: ["stranded"] }),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    await assertPayEmployee(actor, viewer, input.employeeId);
    if (input.stranded === "true") {
      const r = await strandedPayAdjustmentsAs(ctx, viewer);
      assertRead(r);
      const rows = r.items.filter((x) => !input.employeeId || x.employeeId === input.employeeId);
      const from = afterCursor(rows, input.cursor, (x) => x.id);
      const nameOf = await namesFor(actor, from.map((x) => x.employeeId));
      const out = pageOut(actor, from.map((x) => serializeStranded(x, nameOf)), (x) => x.id, { limit: input.limit, capped: r.capped, head: { total: rows.length } });
      await auditPayRead(actor, "hr.api.pay_adjustments.read", "HrPayAdjustment", "stranded", { ...filtersOf({ employeeId: input.employeeId }), count: out.returned });
      return out;
    }
    const r = await payAdjustmentsPageAs(ctx, viewer, { periodKey: input.period, employeeId: input.employeeId, status: input.status, kind: input.kind, cursor: input.cursor, take: takeOf(input.limit) });
    assertRead(r);
    const nameOf = await namesFor(actor, r.rows.map((x) => x.employeeId));
    const out = pageOut(actor, r.rows.map((x) => serializeAdjustment(x, nameOf)), (x) => x.id, { limit: input.limit, more: r.more, head: { total: r.totals.reduce((n, t) => n + t.count, 0), totals: r.totals } });
    await auditPayRead(actor, "hr.api.pay_adjustments.read", "HrPayAdjustment", input.employeeId ?? "list", { period: input.period ?? null, ...filtersOf({ employeeId: input.employeeId, status: input.status, kind: input.kind }), count: out.returned });
    return out;
  },
});

const payrollSettings = defineHrOp({
  id: "payrollSettings.get",
  method: "GET",
  path: "/payroll/settings",
  kind: "read",
  action: PAY_SCOPE,
  summary: "Payroll settings: calculation engine (1 or 2), legal caps of deductions in basis points (1000 = 10%), the accounting link (NONE, ONE, MANY, INACTIVE, MISSING, OFF) with linkedBookName and, only for the shop owner or someone who sees the pay of every branch, the books that can be linked and the shop accounts salaries can be paid from (id, name with any number of 4 digits or more hidden, type). Late and absence deduction rules are in settings.get. Audited.",
  label: "ค่าตั้งเงินเดือน",
  tool: { name: "hr_payroll_settings_get", skill: "hr_payroll" },
  // การ์ดค่าตั้งเปิดให้ผู้ตั้งค่างานบุคคลด้วย (ไม่มียอดเงิน) = ด่านของ payrollSettingsAs = canManageHrSettings หรือผู้ดูเงินเดือน (ชุดเดียวกับ canReadWorkEntries)
  hr: HOURS_VIEWER,
  test: PAY_TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const viewer = await hrOpViewer(actor);
    const r = await payrollSettingsAs(ctxOf(actor), viewer);
    assertRead(r);
    await auditPayRead(actor, "hr.api.payroll_settings.read", "AppSystem", actor.systemId, { engineVersion: r.engineVersion });
    // รายการสมุด/บัญชีจ่ายบนจอ: เจ้าของร้าน (การ์ดค่าตั้ง) หรือผู้ดูเงินเดือนทุกสาขา (กล่องจ่ายเงิน) — คนอื่นเห็นแค่สถานะการเชื่อม
    return serializePayrollSettings(r, viewer.role === "OWNER" || (payView(viewer) && isAllBranches(hrScopeOf(viewer))));
  },
});

const stockCharges = defineHrOp({
  id: "stockCharges.list",
  method: "GET",
  path: "/payroll/stock-charges",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Charges to employees for stock taken or damaged, newest first: item, quantity, amount (satang), period, status (PENDING, APPROVED, PAID, REJECTED, WITHDRAWN, CANCELLING, CANCELLED, REFUND_OWED, REPAID, REMOVED), refund owed, and warnings: overCap = more than 10% of the monthly salary, overPeriodCap = all deductions of the period above 20%. attention=true lists instead what needs a person: STUCK, ENDED_PENDING, ENDED_UNBOUNDABLE. Typed descriptions and the consent document reference are never returned. capped: true means older charges exist that this list cannot reach; send employeeId. ${PAGED_EN} Audited.`,
  label: "รายการหักค่าของ/ค่าเสียหาย",
  tool: { name: "hr_stock_charges_list", skill: "hr_payroll", hint: PAGED_HINT },
  hr: PAY_VIEWER,
  test: PAY_TEST,
  input: z
    .object({ employeeId: ID.optional().describe("Only this employee."), period: PERIOD.optional(), attention: z.enum(["true", "false"]).optional().describe("true = only charges that need a person to look at them. Send it alone."), limit: LIMIT, cursor: CURSOR })
    .strict()
    .refine((v) => v.attention !== "true" || (!v.employeeId && !v.period), { message: "attention ใช้ร่วมกับ employeeId หรือ period ไม่ได้", path: ["attention"] }),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    if (input.attention === "true") {
      const rows = await stockAttention(ctx, viewer);
      if (!rows) throw hrNotFound();
      const from = afterCursor(rows, input.cursor, (x) => x.id);
      const out = pageOut(actor, from.map((x) => serializeStockAttention(x, seesNames(actor))), (x) => x.id, { limit: input.limit, capped: rows.filter((x) => x.reason === "STUCK").length >= 50 || (await endedChargeCount(ctx, viewer)) > SCREEN_CAP, head: { total: rows.length } });
      await auditPayRead(actor, "hr.api.stock_charges.read", "HrStockCharge", "attention", { count: out.returned });
      return out;
    }
    await assertPayEmployee(actor, viewer, input.employeeId);
    const r = await listStockCharges(ctx, viewer, { ...(input.employeeId ? { employeeId: input.employeeId } : {}), ...(input.period ? { periodKey: input.period } : {}) });
    if (!r) throw hrNotFound();
    const flags = (await stockPeriodCapFlags(ctx, viewer, r.items)) ?? new Set<string>();
    // ตัวอ่านหยุดที่ 200 แถวล่าสุดก่อนกรองงวด ⇒ นับทั้งตัวกรองคน เพื่อบอกว่ามีแถวเก่ากว่าที่ยังไม่ได้ดู
    const n = await tenantDb(ctx).hrStockCharge.count({ where: { systemId: ctx.systemId, claimOpen: false, ...(input.employeeId ? { employeeId: input.employeeId } : {}), employee: { is: payScopeWhere(hrScopeOf(viewer)) } } });
    const nameOf = nameFrom(actor, r.items.map((x) => ({ employeeId: x.employeeId, name: x.employeeName })));
    const from = afterCursor(r.items, input.cursor, (x) => x.id);
    const out = pageOut(actor, from.map((x) => serializeStockCharge(x, flags.has(x.id), nameOf)), (x) => x.id, { limit: input.limit, capped: n > SCREEN_CAP, head: { total: r.items.length } });
    await auditPayRead(actor, "hr.api.stock_charges.read", "HrStockCharge", input.employeeId ?? "list", { period: input.period ?? null, ...filtersOf({ employeeId: input.employeeId }), count: out.returned });
    return out;
  },
});
const endedChargeCount = (ctx: { tenantId: string; systemId: string }, viewer: HrViewer): Promise<number> =>
  tenantDb(ctx).hrStockCharge.count({ where: { systemId: ctx.systemId, claimOpen: false, withdrawnAt: null, employee: { is: { AND: [payScopeWhere(hrScopeOf(viewer)), { OR: [{ active: false }, { employmentStatus: "ENDED" }, { endDate: { not: null } }] }] } } } });

export const PAYROLL_READ_OPS: HrApiOp[] = [runsList, runsGet, runsEmployee, leftOut, profiles, adjustments, payrollSettings, stockCharges];
