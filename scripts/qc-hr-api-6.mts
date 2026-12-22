// QC — HRAPI-6 payroll reads + prep: 16 reads (runs, run detail, per-employee lines, left out, salary profiles, adjustments, settings, stock charges, hours, late/absence
//   deductions, bank files, filings, 50 Tawi summary, salary certificates, opening YTD) + 2 proposals (pull work hours, confirm a branch's hours). Rulings R1–R8.
//   Real doors only: REST route · runTool · MCP · executeProposal, on the lane DB. "Equal to the screen" = compared with the loader the payroll screen calls for the same viewer.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-6.mts
import { existsSync, readFileSync } from "node:fs";
import { type Any, type Base, type Sev, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, rd, residueOf, srt, tagOf, vOf } from "./qc-hr-lib.mjs";
import { BAD_KEY, HR_PAY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { v1Item } from "./qc-hr-h3.8-lib.mjs";
import { legacyScopeProblems } from "./hr-api-ratchet.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";

const SUITE = "qc-hr-api-6"; // test id of the ops: "qc-hr-api-6"
const SLUG_PREFIX = "qc-hr-api6-";
const CHECKS = `
S1|C|[pure] 18 ops: reads GET · rest+tool · hr.payrun.read · money · writes tool-only tier 3 · legacy scopes unchanged · long numbers hidden in shop account names
Q0|C|[seed shop] payroll run of scripts/hr-expected.json: list, detail and left-out figures satang-exact for the OWNER
R1|C|[rest+tool] runs list, run detail (rows, totals, review, branches) and per-employee entries = previewPayrollRunV2 + run-screen figures, for the owner's key and the OWNER person · engine-1 run too
R2|C|[rest+tool] salary profiles (with / without), adjustments (page, totals, stranded), left out = the screen loaders
R3|C|[rest+tool] stock charges + attention, payroll settings, work hours, late/absence deductions + day detail = the screen loaders
R4|C|[rest+tool] bank files, filings, 50 Tawi summary, salary certificates, opening YTD = the screen loaders
V1|C|[tool] viewer matrix of all 16 reads: OWNER · pay manager of one branch · manager without pay · STAFF with hr.payroll.read · STAFF with read+pay · STAFF without
V2|C|[tool] branch-limited pay viewer: home-branch employees only (loaned-in person absent everywhere), sums and excludedHeadcount of the visible rows · person of another branch = 404 · manager without pay sees minutes, no money
K1|C|[rest] keys: hr-read and hr-payroll-read ⇒ 403 scope_missing on all 16 · key without hr.employee.read gets figures but no names
N1|C|[rest] other system · other shop · unknown id ⇒ identical 404 · stale cursor, bad period, mixed filters ⇒ 422
H1|C|[tool] shared AiRoom ⇒ private-chat refusal on all 16 reads and both proposals, no audit row, no proposal · answered in the private chat
A1|C|[db] exactly one pay-read audit row per answer (rest, person, key tool) with ids/period/count only · none on refusals
P1|C|[db] 300 employees: REST and tool walks of run detail, salary profiles, adjustments (450) and hours visit every id exactly once · truncated until the last page · nothing cut by the 8 KB cap · totals on every page cover everything
W1|C|[db] workEntries.build: REST ⇒ 403 human_confirmation_required · person without the right ⇒ refused, PENDING · branch-limited person cannot confirm a whole-shop card · data changed while waiting ⇒ stale, nothing written · entitled confirm = rows of the screen's service · replay = nothing more · approved period refused
W2|C|[db] workEntries.build for one branch writes only home-branch employees · limited viewer must name a branch · key proposal confirmed by a person · card complete
W3|C|[db] payrollRuns.confirmBranch: REST ⇒ 403 · manager of another branch / STAFF ⇒ refused, PENDING · recalculated while waiting ⇒ stale · manager of the branch without pay view confirms = service effect · replay and second proposal refused · non-draft run and branch without people refused
F1|C|forbidden fields and seeded secrets absent from every REST body, tool result, MCP answer, card, AuditLog, AiActionLog and McpCallLog
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API6-${id}`, "HRAPI-6", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API6-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const mod = async (p: string) => (await import(p)) as Any;
const H = "@/lib/modules/hr/";
const [REG, RT, MCP, TOOLS, AIA, CONV, AK, PROPS, BR, SER, sysSvc] = [await mod(`${H}api/registry`), await mod("@/app/api/v1/hr/[...path]/route"), await mod("@/app/api/v1/mcp/route"), await mod("@/lib/ai/tools"), await mod("@/lib/ai/actor"), await mod("@/lib/ai/conversation-owner"), await mod("@/lib/api-keys/service"), await mod("@/lib/ai/proposals"), await mod(`${H}api/tools`), await mod(`${H}api/serialize-payroll`), await mod("@/lib/modules/system/service")];
const [PAY, GATED, VIEW, WE, ATP, STK, BANK, FIL, SLIP, OPEN] = [await mod(`${H}payroll`), await mod(`${H}payroll-gated`), await mod(`${H}pay-run-view`), await mod(`${H}work-entries`), await mod(`${H}attendance-pay`), await mod(`${H}stock-charge`), await mod(`${H}bank-files/service`), await mod(`${H}filings/service`), await mod(`${H}payslip`), await mod(`${H}payroll-opening`)];

/** op id → tool · person group: PAY = pay viewer · HOURS = pay viewer or HR manager · STAT = owner or read+pay on all branches */
const READS: Record<string, [string, "PAY" | "HOURS" | "STAT"]> = {
  "payrollRuns.list": ["hr_payroll_runs_list", "PAY"], "payrollRuns.get": ["hr_payroll_runs_get", "PAY"], "payrollRuns.employee": ["hr_payroll_runs_employee_get", "PAY"], "payrollRuns.leftOut": ["hr_payroll_left_out_list", "PAY"],
  "salaryProfiles.list": ["hr_salary_profiles_list", "PAY"], "payAdjustments.list": ["hr_pay_adjustments_list", "PAY"], "payrollSettings.get": ["hr_payroll_settings_get", "HOURS"], "stockCharges.list": ["hr_stock_charges_list", "PAY"],
  "workEntries.preview": ["hr_payroll_work_entries_list", "HOURS"], "attendanceDeductions.list": ["hr_attendance_deductions_list", "HOURS"], "attendanceDeductions.get": ["hr_attendance_deductions_get", "PAY"],
  "bankFiles.list": ["hr_bank_files_list", "STAT"], "filings.list": ["hr_filings_list", "STAT"], "taxCerts.summary": ["hr_tax_certs_summary", "STAT"], "salaryCerts.list": ["hr_salary_certs_list", "STAT"], "openingYtd.list": ["hr_opening_ytd_list", "STAT"],
};
const WRITES: Record<string, string> = { "workEntries.build": "hr_payroll_work_entries_build", "payrollRuns.confirmBranch": "hr_payroll_runs_confirm_branch" };
const MANAGE = [...new Set([...HR_READ, ...HR_PAY, "hr.payrun.read", "hr.files.read", "hr.payroll.write", "hr.payroll.pay"])];
const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const J = (s: unknown): Any => {
  try {
    return JSON.parse(String(s));
  } catch {
    return { __raw: String(s) };
  }
};
const isErr = (r: Any) => typeof r?.error === "string";
const OUT: { at: string; v: Any; s: string }[] = [];
/** fields named in `want` equal in both lists, same order and length */
const eqRows = (got: Any[], want: Any[]): string => (got?.length !== want.length ? `len ${got?.length}≠${want.length}` : got.map((g, i) => { const bad = Object.keys(want[i]).filter((k) => canon(g[k] ?? null) !== canon(want[i][k] ?? null)); return bad.length ? `#${i}:${bad.map((k) => `${k}=${JSON.stringify(g[k])}≠${JSON.stringify(want[i][k])}`).join(",")}` : ""; }).filter(Boolean).slice(0, 3).join(" "));
const eqObj = (g: Any, w: Any): string => eqRows([g ?? {}], [w]);

function statics(): void {
  const mine = REG.HR_OPS.filter((o: Any) => o.test === SUITE) as Any[];
  const reads = mine.filter((o) => o.kind === "read");
  const writes = mine.filter((o) => o.kind !== "read");
  ck("S1", {
    ids: srt(mine.map((o) => o.id)) === srt([...Object.keys(READS), ...Object.keys(WRITES)]), tools: reads.every((o) => o.tool?.name === READS[o.id]![0] && o.tool.skill === "hr_payroll") && writes.every((o) => o.tool?.name === WRITES[o.id]),
    reads: reads.every((o) => o.method === "GET" && o.hr.channel === "rest+tool" && o.action === "hr.payrun.read" && o.hr.money === true && o.hr.personKeys?.length && typeof o.hr.personGate === "function"),
    writes: writes.every((o) => o.kind === "write" && o.hr.channel === "tool" && o.hr.tier === 3 && o.action === "hr.payroll.write" && o.hr.basis && o.hr.risk?.level === "NORMAL"),
    legacy: legacyScopeProblems(REG.HR_OPS).length === 0,
    account: SER.safeAccountName("กสิกร 123-4-56789-0 (ออมทรัพย์)") === "กสิกร ••• (ออมทรัพย์)" && SER.safeAccountName("บัญชี 2") === "บัญชี 2" && !/\d{4}/.test(JSON.stringify(SER.serializePayAccount({ id: "a", name: "KBank1234567890", type: "BANK" }))),
  }, mine.map((o) => o.id).join());
}

/** the shared HR QC shop (seed-hr-qc.mts) — read as its owner through the person door; leaves nothing but audit rows, removed here */
async function seedShop(): Promise<void> {
  if (!existsSync("scripts/hr-expected.json")) return void chk("Q0", false, "seeded shop", "scripts/hr-expected.json missing — run seed-hr-qc.mts");
  const X = J(readFileSync("scripts/hr-expected.json", "utf8"));
  const [tenantId, systemId, userId] = [X.tenant.id, X.systems.HR, X.users.owner.userId];
  const tc = { tenantId, systemId, key: null, person: { userId, role: "OWNER" }, ownChat: true, conversationId: "qc-hr-api-6" };
  const since = new Date();
  const run = async (name: string, args: Any) => { const r = await BR.runHrTool(tc, name, args); return r.mode === "read" ? r.body : r; };
  const list = await run("hr_payroll_runs_list", { period: X.paidRun.periodKey });
  const one = await run("hr_payroll_runs_get", { runId: X.paidRun.id });
  const left = await run("hr_payroll_left_out_list", { period: X.paidRun.periodKey });
  const T = X.paidRun.totals;
  const want = { grossSatang: T.gross, ssoEmployeeSatang: T.ssoEmployee, ssoEmployerSatang: T.ssoEmployer, whtSatang: T.wht, netSatang: T.net };
  const head = list.items?.find((r: Any) => r.runId === X.paidRun.id);
  const back = new Map(Object.entries(X.employees).map(([k, id]) => [id, k]));
  const sum = (k: string) => (one.items ?? []).reduce((n: number, r: Any) => n + r[k], 0);
  ck("Q0", {
    list: head && !eqObj(head.totals, want) && head.headcount === X.paidRun.itemCount && head.status === X.paidRun.status && head.payDate === X.dates.paidRunPayDate, get: !eqObj(one.totals, want) && one.headcount === X.paidRun.itemCount,
    rows: one.truncated === false && sum("netSatang") === T.net && sum("grossSatang") === T.gross && sum("whtSatang") === T.wht, left: canon((left.items ?? []).map((x: Any) => `${back.get(x.employeeId)}:${x.cause}`).sort()) === canon(X.paidRun.excluded.map((x: Any) => `${x.employee}:${x.reason}`).sort()),
  }, JSON.stringify([head, one.totals, left, one.error]).slice(0, 600));
  await P.auditLog.deleteMany({ where: { tenantId, actorId: userId, action: { startsWith: "hr.api." }, createdAt: { gte: since } } });
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, u1, u2, sA, sA2, cA, U, SEC, E, runA, runD, runB, RAND } = S;
  const own = vOf(U.owner);
  const base = { tenantId: TA, systemId: sA };
  const X = { taxId: "9876543210987", adjNote: `qcADJNOTE${tag}`, stockText: `qcSTOCK${tag}`, consent: `qcCONSENT${tag}`, refund: `qcREFUND${tag}`, file: "1234567890123", acct: "5550001112" };
  const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`);
  // เครื่องรุ่น 2 ต้องมีตารางกฎหมาย ACTIVE — แถวของตัวเอง ลบตอนจบ (แบบเดียวกับ qc-hr-api-svc)
  const LAWJ = J(rd("scripts/fixtures/hr-h3.4-vectors.json")).law as Any;
  for (const kind of ["SSO", "TAX_BRACKET", "DEDUCTION"]) await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2026-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc hr api 6', 'QC', now())`, `${SLUG}-${kind}`, kind, JSON.stringify(LAWJ[kind]));
  await P.hrPayrollItem.deleteMany({ where: { runId: runD } });
  await P.hrPayrollRun.delete({ where: { id: runD } });
  // people: e1 eS eOwn = สาขาเหนือ · e2 = สาขาใต้ · eL = สาขาใต้ ยืมตัวมาสาขาเหนือตั้งแต่ปีก่อน (ค่าจ้าง = สาขาประจำเท่านั้น)
  const eL = await fx.mkEmp(TA, sA, `ยืมตัว ${tag}`, { code: "A06", startDate: "2025-01-01", unitId: u2 });
  await P.hrEmployeeUnit.create({ data: { ...base, employeeId: eL, unitId: u1, fromDate: dbDate("2025-06-01") } });
  const eNew = await fx.mkEmp(TA, sA, `ยังไม่ตั้ง ${tag}`, { code: "A07", startDate: "2025-01-01", unitId: u1 });
  const prof = (employeeId: string, baseSalarySatang: number, o: Any = {}) => P.hrSalaryProfile.create({ data: { ...base, employeeId, baseSalarySatang, ssoEligible: true, personalDeductionJson: { spouse: false, children: 1 }, ...o } });
  await prof(E.e1, 2_000_000, { taxId: X.taxId, otHourlyRateSatang: 15_000 });
  await prof(E.e2, 3_000_000);
  await prof(E.eS, 1_800_000, { ssoEligible: false });
  await prof(eL, 2_500_000);
  await P.hrEmployee.update({ where: { id: E.eEnd }, data: { endDate: dbDate("2026-03-31") } });
  await prof(E.eEnd, 1_500_000);
  const adj = async (employeeId: string, periodKey: string, kind: string, amountSatang: number, o: Any = {}) => (await P.hrPayAdjustment.create({ data: { ...base, employeeId, periodKey, kind, amountSatang, note: X.adjNote, status: "APPROVED", requestedById: U.mgr.id, ...o } })).id as string;
  await adj(E.e1, "2026-08", "BONUS", 123_456);
  await adj(E.e1, "2026-08", "DEDUCTION", 50_000, { consentAt: new Date() });
  await adj(E.e2, "2026-08", "ALLOWANCE", 77_700);
  await adj(eL, "2026-08", "BONUS", 33_300);
  // punches of period 2026-08 (branch 1 and 2) → work hours
  const shift = (await P.hrRosterEntry.findFirst({ where: { tenantId: TA } })).shiftId as string;
  const work = async (e: string, unitId: string, day: string) => {
    const r = await P.hrRosterEntry.create({ data: { ...base, employeeId: e, date: dbDate(day), shiftId: shift, unitId, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } });
    for (const [kind, hm] of [["IN", "08:40"], ["OUT", "17:00"]] as const) await P.hrAttendance.create({ data: { ...base, employeeId: e, kind, at: at(day, hm), rosterEntryId: r.id, source: "MOBILE" } });
  };
  await work(E.e1, u1, "2026-08-04");
  await work(E.e2, u2, "2026-08-05");
  const eng = await PAY.setPayrollEngine(cA, own, { engineVersion: 2 });
  if (!eng.ok) throw new Error(`engine2: ${eng.reason}`);
  const fin = await WE.finalizeWorkEntryDays(cA, own, { periodKey: "2026-08" }); // the "close waiting days" button: past days need a stored result before payroll
  const pre = await WE.buildWorkEntrySnapshot(cA, own, { periodKey: "2026-08" });
  if (!fin.ok || !pre.ok || pre.blocking) console.log("setup hours", JSON.stringify([fin, pre]), JSON.stringify(((await P.hrWorkDay.findMany({ where: { ...base, periodKey: "2026-08", NOT: { review: { equals: [] } } }, select: { review: true, date: true, employeeId: true }, take: 8 })) as Any[])));
  const made = await GATED.createPayrollRunAs(cA, own, { periodKey: "2026-08", payDate: "2026-08-31" });
  if (!made.ok) throw new Error(`run: ${JSON.stringify(made)}`);
  const run8 = made.runId as string;
  // left behind by the run + other statuses
  await adj(E.e1, "2026-08", "OT", 9_900, { status: "PENDING" });
  await adj(eL, "2026-08", "BONUS", 8_800, { status: "PENDING" });
  await adj(E.e2, "2026-12", "ADVANCE", 40_000, { status: "PENDING" });
  await adj(E.e1, "2026-12", "COMMISSION", 5_000, { status: "REJECTED", hours: 1.5 });
  // stock charges
  const stock = async (e: string, period: string, amountSatang: number, o: Any = {}, a: Any = {}) => {
    const adjustmentId = await adj(e, period, "DEDUCTION", amountSatang, { status: "PENDING", sourceType: "INVENTORY_ISSUE", sourceRef: `qc6${tag}${Math.random().toString(36).slice(2)}`, ...a });
    return (await P.hrStockCharge.create({ data: { ...base, employeeId: e, kind: "DAMAGE", requestKey: `qc6-${Math.random().toString(36).slice(2, 14)}`, adjustmentId, itemName: `แก้ว ${tag}`, description: X.stockText, qty: 2, unitCostSatang: 1_000, amountSatang, consentRef: X.consent, consentAt: dbDate("2026-10-01"), consentRecordedById: U.mgr.id, requestedById: U.mgr.id, ...o } })).id as string;
  };
  const [sc1] = [await stock(E.e1, "2026-10", 450_000), await stock(E.e2, "2026-10", 20_000), await stock(eL, "2026-10", 10_000)];
  await stock(E.e1, "2026-11", 30_000, { withdrawnAt: new Date(), withdrawOutcome: "REFUND_OWED", refundOwedSatang: 30_000, refundReason: X.refund });
  await stock(E.eEnd, "2026-11", 15_000);
  // late/absence deduction rows
  const attAdj = await adj(E.e1, "2026-08", "DEDUCTION", 4_000, { status: "PENDING", sourceType: "LATE_RULE", sourceRef: `att:2026-08:${E.e1}:1` });
  await P.hrAttendanceDeduction.create({ data: { ...base, employeeId: E.e1, adjustmentId: attAdj, workPeriodKey: "2026-08", rule: "LATE_RULE", gen: 1, kind: "DEDUCTION", entitledSatang: 4_000, amountSatang: 4_000, baseSalarySatang: 2_000_000, normalDayMin: 480, policyJson: {}, linesJson: [{ day: "2026-08-04", workDayId: "w1", minutes: 40, amountSatang: 4_000 }], digest: "x" } });
  // statutory files (metadata rows)
  const soon = new Date(Date.now() + 86_400_000);
  for (const [i, expiresAt] of [soon, new Date(Date.now() - 1_000)].entries()) await P.hrBankFile.create({ data: { ...base, runId: runA, format: "KBANK_PCT", optionsJson: { debitAccountNo: X.acct }, fileName: `PCT${X.acct}.txt`, byteLength: 10, sha256: "a".repeat(64), itemCount: 1, totalSatang: 2_875_000, excludedCount: i, createdById: U.owner.id, createdAt: new Date(Date.now() - 86_400_000), expiresAt } });
  for (const [kind, period] of [["PND1", "2026-06"], ["SSO110", "2026-06"], ["PND1A", "2025"]] as const) await P.hrFilingFile.create({ data: { ...base, kind, period, optionsJson: {}, fileName: `${kind}-${X.file}.txt`, byteLength: 10, sha256: "a".repeat(64), lineCount: 1, totalSatang: 3_000_000, taxSatang: 50_000, excludedCount: 0, createdById: U.owner.id, expiresAt: soon } });
  const cert = (employeeId: string, status: string, o: Any = {}) => P.hrSalaryCertificate.create({ data: { ...base, employeeId, status, purpose: "BANK", requestedById: U.staff.id, requestedAt: new Date(), ...o } });
  await cert(E.e1, "REQUESTED");
  await cert(E.e2, "ISSUED", { docNo: `SC-${tag}`, docSeq: 1, issuedAt: new Date(), issuedById: U.owner.id, contentSha256: "a".repeat(64), contentJson: { salary: { runId: runA, amountSatang: 777_777 } } });
  await P.hrPayrollOpeningYtd.create({ data: { ...base, employeeId: E.e1, taxYear: 2026, asOfDay: dbDate("2026-05-31"), months: 5, incomeSatang: 10_000_000, whtSatang: 100_000, ssoSatang: 375_000, rev: 1, createdById: U.owner.id } });

  // ── who ──
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API6 ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = {
    owner: U.owner, payA: await mk("paya", "MANAGER", [u1], { "hr.payroll.read": true }), mgrA: await mk("mgra", "MANAGER", [u1], {}), mgrB: await mk("mgrb", "MANAGER", [u2], {}),
    payStaff: await mk("paystaff", "STAFF", ["*"], { "hr.payroll.read": true }), payAll: await mk("payall", "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true }), none: await mk("none", "STAFF", ["*"], { "hr.payroll.pay": true }),
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], sys = sA) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API6 ${label} ${tag}`, { scopes, systemId: sys, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys };
  };
  type K = Awaited<ReturnType<typeof key>>;
  const K = { all: await key("all", MANAGE), read: await key("read", HR_READ), oldPay: await key("oldpay", HR_PAY), bare: await key("bare", ["hr.payrun.read"]), other: await key("other", MANAGE, sA2) };

  // ── doors ──
  const unlimit = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE split_part("key", ':', 4) = ANY($1::text[]) OR "key" LIKE ANY($2::text[])`, Object.values(K).map((k) => (k as K).id), Object.values(K).map((k) => `%:${(k as K).id}`));
  let nReq = 0;
  const rest = async (path: string, k: K, method = "GET", body?: unknown) => {
    if (++nReq % 25 === 0) await unlimit();
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": `api6-${tag}-${nReq}` }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const s = await r.text();
    const b = J(s);
    if (r.status === 200) OUT.push({ at: `REST ${path}`, v: b.data ?? null, s });
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b, d: b.data };
  };
  const actorOf = async (who: Any) => (who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who)));
  const newConv = async (who: Any) => (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor: await actorOf(who) }), tenantId: TA, title: "qc api6" } })).id as string;
  const convs = new Map<string, string>();
  const tool = async (who: Any, name: string, args: Any = {}, conv?: string) => {
    if (!convs.has(who.id)) convs.set(who.id, await newConv(who));
    const s = await TOOLS.runTool({ tenantId: TA, actor: await actorOf(who), conversationId: conv ?? convs.get(who.id)!, systemId: sA }, name, args);
    const v = J(s);
    OUT.push({ at: `${who.raw ? "key" : who.role} ${name}`, v, s });
    return v;
  };
  const room = async (who: Any, others: Any[]) => {
    const conversationId = await newConv(who);
    const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId, startedById: who.id, title: "qc room" } });
    for (const o of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: o.id, addedById: who.id, seeHistory: true } });
    return conversationId;
  };
  const confirm = async (who: Any, id: string) => PROPS.executeProposal(await mem(who), { tenantId: TA }, id, { userId: who.id, confirm2x: true });
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  /** the confirm gate itself for a person (a card in a private chat or a key's chat is not even visible to other people — platform rule) → code in the audit row, "OPEN" when it would pass */
  const gate = async (who: Any, id: string) => {
    const row = await prop(id);
    const t0 = new Date();
    if ((await BR.hrOpPreClaim({ tenantId: TA, proposalId: id, userId: who.id, role: who.role }, row.kind, row.payload)) === null) return "OPEN";
    return (await P.auditLog.findFirst({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: id, actorId: who.id, createdAt: { gte: t0 } }, orderBy: { createdAt: "desc" } }))?.after?.code ?? "NO_AUDIT";
  };
  /** the person who proposed loses the right while the card waits, confirms, and gets it back */
  const without = async (who: Any, data: Any, id: string) => {
    await P.membership.updateMany({ where: { tenantId: TA, userId: who.id }, data });
    const r = await confirm({ ...who }, id);
    await P.membership.updateMany({ where: { tenantId: TA, userId: who.id }, data: { role: who.role, unitAccess: who.unitAccess, permissions: who.permissions } });
    return !r.ok && (await prop(id)).status === "PENDING" ? "refused" : JSON.stringify(r);
  };
  const nAudit = (pre = "hr.api.") => P.auditLog.count({ where: { tenantId: TA, action: { startsWith: pre } } }) as Promise<number>;
  /** REST (owner's key) + tool (OWNER) — same data; the tool page may be shorter */
  const both = async (id: string, path: string, args: Any) => {
    const r = await rest(path, K.all);
    const t = await tool(U.owner, READS[id]![0], args);
    const { notice, items: ti, returned: _r, truncated: _t, nextCursor: _c, ...th } = t;
    const { items: ri, returned: _r2, truncated: _t2, nextCursor: _c2, ...rh } = r.d ?? {};
    const same = r.st === 200 && !!notice && canon(th) === canon(rh) && (ri === undefined ? ti === undefined : ti.length > 0 === ri.length > 0 && canon(ti) === canon(ri.slice(0, ti.length)));
    return { d: r.d, same: same ? "" : `${id}:${r.code}:${JSON.stringify(t).slice(0, 160)}` };
  };
  const names = new Map((await P.hrEmployee.findMany({ where: { tenantId: TA }, select: { id: true, name: true } })).map((e: Any) => [e.id, e.name]));
  const nm = (id: string) => names.get(id);

  // ── R1 ──
  {
    const pv = await PAY.previewPayrollRunV2(cA, own, { runId: run8 });
    const fig = VIEW.runFigures(pv.rows);
    const days = await VIEW.workedDaysOf(cA, "2026-08", pv.rows.map((r: Any) => r.employeeId));
    const screenRow = (r: Any) => { const f = fig.rows.get(r.employeeId); return { employeeId: r.employeeId, name: r.name, unitId: r.unitId, payType: r.payType, baseSatang: r.grossSatang + r.deductSatang - r.addSatang, otSatang: f.otSatang, addSatang: r.addSatang, deductSatang: r.deductSatang, grossSatang: r.grossSatang, ssoEmployeeSatang: r.ssoEmployeeSatang, whtSatang: r.whtSatang, netSatang: r.netSatang, workedDays: days?.get(r.employeeId) || null, needsReview: f.review, reviewCodes: [...new Set(r.review.map((x: Any) => x.code))], flags: r.flags }; };
    const list = await both("payrollRuns.list", "/payroll/runs", {});
    const wrap = await GATED.listPayrollRunsAs(cA, own, {});
    const wantList = wrap.runs.map((r: Any) => ({ runId: r.runId, period: r.periodKey, payDate: r.payDate, status: r.status, engineVersion: r.engineVersion, headcount: r.items.length, excludedHeadcount: 0 }));
    const totOk = wrap.runs.every((r: Any, i: number) => !eqObj(list.d.items[i].totals, { netSatang: r.netSatang, grossSatang: r.grossSatang, ssoEmployeeSatang: r.ssoEmployeeSatang, whtSatang: r.whtSatang }));
    const one = await both("payrollRuns.get", `/payroll/runs/${run8}`, { runId: run8 });
    const rowsBad = eqRows(one.d.items, pv.rows.map(screenRow));
    const cnt: Any = {};
    for (const x of pv.review) cnt[x.code] = (cnt[x.code] ?? 0) + 1;
    const need = await rest(`/payroll/runs/${run8}?needsReview=true`, K.all);
    const unit2 = await rest(`/payroll/runs/${run8}?unitId=${u2}`, K.all);
    const emp = await both("payrollRuns.employee", `/payroll/runs/${run8}/employees/${E.e1}`, { runId: run8, employeeId: E.e1 });
    const r1 = pv.rows.find((r: Any) => r.employeeId === E.e1);
    const f1 = fig.rows.get(E.e1);
    const entries = [...f1.income.map((l: Any) => ["EARNING", l]), ...f1.out.map((l: Any) => ["DEDUCTION", l])].map(([side, l]: Any, i) => ({ no: i + 1, side, code: l.code, day: l.day, minutes: l.minutes, amountSatang: l.amountSatang, requestedSatang: l.requestedSatang }));
    const old = await both("payrollRuns.get", `/payroll/runs/${runA}`, { runId: runA });
    const pvOld = await PAY.previewPayrollRunV2(cA, own, { runId: runA });
    ck("R1", {
      list: !list.same && !eqRows(list.d.items, wantList) && totOk, get: !one.same && !rowsBad && pv.rows.length === 4, totals: !eqObj(one.d.totals, pv.run.totals) && one.d.otSatang === fig.otSatang && one.d.commissionSatang === fig.commissionSatang && one.d.ready === fig.ready && one.d.needReview === fig.review,
      review: canon(one.d.reviewCounts) === canon(cnt), branches: canon(one.d.branches) === canon([u1, u2].sort().map((unitId) => ({ unitId, confirmedAt: null }))), need: need.d.items.every((x: Any) => x.needsReview) && need.d.matched === fig.review && unit2.d.items.map((x: Any) => x.employeeId).join() === [E.e2, eL].sort().join(),
      employee: !emp.same && !eqRows(emp.d.items, entries) && entries.length >= 3 && emp.d.earningsSatang === f1.inSatang && emp.d.deductionsSatang === f1.outSatang && !eqObj(emp.d, screenRow(r1)) && canon(emp.d.review) === canon(r1.review),
      engine1: !old.same && old.d.engineVersion === 1 && !eqObj(old.d.totals, pvOld.run.totals) && old.d.items.length === 1 && Array.isArray(old.d.payAccounts), leak: !("stepsJson" in one.d) && !JSON.stringify(one.d).includes(U.owner.id),
    }, [list.same, one.same, rowsBad, emp.same, eqRows(emp.d?.items, entries), old.same].join(" | ").slice(0, 900));
  }
  // ── R2 ──
  {
    const prof2 = await both("salaryProfiles.list", "/payroll/salary-profiles", {});
    const raw = (await PAY.listSalaryProfiles(cA)) as Any[];
    const live = new Set(((await P.hrEmployee.findMany({ where: { ...base, active: true }, select: { id: true } })) as Any[]).map((e) => e.id));
    const want = raw.filter((r) => live.has(r.employeeId)).sort((a, b) => (a.employeeId < b.employeeId ? -1 : 1)).map((r) => ({ employeeId: r.employeeId, name: nm(r.employeeId), payType: r.payType, baseSalarySatang: r.baseSalarySatang, dailyRateSatang: r.dailyRateSatang, hourlyRateSatang: r.hourlyRateSatang, otHourlyRateSatang: r.otHourlyRateSatang, ssoEligible: r.ssoEligible, spouse: false, children: 1, hasTaxId: !!r.taxId }));
    const miss = await rest("/payroll/salary-profiles?missing=true", K.all);
    const single = await rest(`/payroll/salary-profiles?employeeId=${E.e1}`, K.all);
    const noProfile = [...live].filter((id) => !raw.some((r) => r.employeeId === id)).sort();
    const a = await both("payAdjustments.list", "/payroll/adjustments?limit=200", {});
    const screen = (await PAY.listAdjustments(cA, undefined, 200)) as Any[];
    const byId = new Map(screen.map((x) => [x.id, x]));
    const aBad = a.d.items.filter((x: Any) => { const s = byId.get(x.id); return !s || s.amountSatang !== x.amountSatang || s.kind !== x.kind || s.status !== x.status || s.periodKey !== x.period || s.runId !== x.runId || s.employeeId !== x.employeeId || !!s.consentAt !== x.hasConsent || nm(x.employeeId) !== x.name; }).length;
    const totals = new Map<string, number>();
    for (const x of screen) totals.set(`${x.kind}|${x.status}`, (totals.get(`${x.kind}|${x.status}`) ?? 0) + x.amountSatang);
    const filt = await rest(`/payroll/adjustments?period=2026-08&employeeId=${E.e1}&status=APPROVED&kind=BONUS`, K.all);
    const str = await both("payAdjustments.list", "/payroll/adjustments?stranded=true", { stranded: "true" });
    const strWant = ((await PAY.strandedAdjustments(cA)) as Any[]).map((x) => ({ id: x.id, employeeId: x.employeeId, period: x.periodKey, kind: x.kind, status: x.status, amountSatang: x.amountSatang, cause: x.reason ?? "RUN_EXISTS" }));
    const left = await both("payrollRuns.leftOut", "/payroll/left-out?period=2026-08", { period: "2026-08" });
    const leftWant = ((await PAY.runExclusions(cA, "2026-08")) as Any[]).map((x) => ({ employeeId: x.employeeId, name: x.name, cause: x.reason }));
    ck("R2", {
      profiles: !prof2.same && !eqRows(prof2.d.items, want) && want.length === 4 && prof2.d.total === 4, missing: miss.d.items.map((x: Any) => x.employeeId).join() === noProfile.join() && noProfile.includes(eNew) && prof2.d.withoutProfile === noProfile.length, single: single.d.items.length === 1 && single.d.items[0].hasTaxId === true,
      adjust: !a.same && aBad === 0 && a.d.items.length === screen.length && a.d.total === screen.length, totals: a.d.totals.length === totals.size && a.d.totals.every((t: Any) => totals.get(`${t.kind}|${t.status}`) === t.amountSatang), filter: filt.d.items.length === 1 && filt.d.items[0].amountSatang === 123_456 && filt.d.items[0].noteOnFile === true,
      stranded: !str.same && !eqRows(str.d.items, strWant) && strWant.length >= 2, left: !left.same && !eqRows(left.d.items, leftWant) && leftWant.some((x) => x.employeeId === E.eEnd),
    }, [prof2.same, eqRows(prof2.d?.items ?? [], want), a.same, aBad, str.same, left.same, JSON.stringify(filt.body)].join(" | ").slice(0, 1_200));
  }
  // ── R3 ──
  {
    const s = await both("stockCharges.list", "/payroll/stock-charges", {});
    const raw = await STK.listStockCharges(cA, own);
    const flags = await STK.stockPeriodCapFlags(cA, own, raw.items);
    const want = raw.items.map((x: Any) => ({ id: x.id, kind: x.kind, employeeId: x.employeeId, name: x.employeeName, itemName: x.itemName, qty: x.qty, unitCostSatang: x.unitCostSatang, amountSatang: x.amountSatang, period: x.periodKey, status: x.status, overCap: x.overCap, overPeriodCap: flags.has(x.id), hasDescription: true, refund: x.refund ? { owedSatang: x.refund.owedSatang, decidedAt: x.refund.decidedAt, repaidAt: x.refund.repaidAt, returnedAfterReversal: x.refund.returnedAfterReversal } : null }));
    const per = await rest(`/payroll/stock-charges?period=2026-10&employeeId=${E.e1}`, K.all);
    const att = await both("stockCharges.list", "/payroll/stock-charges?attention=true", { attention: "true" });
    const attWant = (await STK.stockAttention(cA, own)).map((x: Any) => ({ id: x.id, name: x.employeeName, cause: x.reason, at: x.at }));
    const set = await both("payrollSettings.get", "/payroll/settings", {});
    const [e, acc] = [await PAY.getPayrollEngine(cA), await PAY.getPayrollAccounting(cA)];
    const w = await both("workEntries.preview", "/payroll/work-entries?period=2026-08", { period: "2026-08" });
    const wp = await WE.workEntryPreview(cA, own, { periodKey: "2026-08" });
    const wBad = wp.rows.filter((r: Any, i: number) => { const g = w.d.items[i]; return !g || g.employeeId !== r.employeeId || g.state !== r.state || g.reviewDays !== r.reviewCount || g.leaveDays !== r.summary.leaveDays || ["workMin", "lateMin", "absentMin", "plannedMin", "unpaidLeaveMin"].some((k) => (g.minutes[k] ?? 0) !== r.summary[k]) || ["employedDays", "worked", "absent", "unscheduled", "pending"].some((k) => (g.days[k] ?? 0) !== r.summary[k]); }).length;
    const st = await rest(`/payroll/work-entries?period=2026-08&unitId=${u2}`, K.all);
    const d = await both("attendanceDeductions.list", "/payroll/attendance-deductions?period=2026-08", { period: "2026-08" });
    const dp = await ATP.attendanceDeductionPreview(cA, own, { periodKey: "2026-08" });
    const dWant = dp.rows.map((r: Any) => ({ employeeId: r.employeeId, name: r.name, problem: r.code, lateMin: r.lateMin, absentMin: r.absentMin, days: r.days, adjustmentIds: r.adjustmentIds, lateSatang: r.lateSatang, absentSatang: r.absentSatang, pendingSatang: r.pendingSatang, approvedSatang: r.approvedSatang }));
    const g = await both("attendanceDeductions.get", `/payroll/attendance-deductions/${attAdj}`, { adjustmentId: attAdj });
    ck("R3", {
      stock: !s.same && !eqRows(s.d.items, want) && want.length === 5 && want.some((x: Any) => x.overPeriodCap) && want.some((x: Any) => x.refund), period: per.d.items.length === 1 && per.d.items[0].id === sc1, attention: !att.same && !eqRows(att.d.items, attWant) && attWant.length >= 1,
      settings: !set.same && set.d.engineVersion === 2 && set.d.deductionCapPerKindBp === e.catCapBp && set.d.deductionCapTotalBp === e.totalCapBp && set.d.accounting.link === acc.link && set.d.accounting.defaultPayAccountId === acc.payFinanceAccountId,
      hours: !w.same && wBad === 0 && w.d.items.length === wp.rows.length && w.d.state === wp.state && wp.rows.some((r: Any) => r.summary.workMin > 0), unit: st.d.items.map((x: Any) => x.employeeId).sort().join() === [E.e2, eL].sort().join(),
      deductions: !d.same && !eqRows(d.d.items, dWant) && d.d.enabled === dp.enabled && d.d.totals.pendingSatang === 4_000, detail: !g.same && canon(g.d.items) === canon([{ day: "2026-08-04", minutes: 40, amountSatang: 4_000 }]) && g.d.rule === "LATE_RULE" && g.d.employeeId === E.e1,
    }, [s.same, eqRows(s.d?.items ?? [], want), att.same, eqRows(att.d?.items ?? [], attWant), set.same, w.same, wBad, d.same, eqRows(d.d?.items ?? [], dWant), g.same].join(" | ").slice(0, 900));
  }
  // ── R4 ──
  {
    const b = await both("bankFiles.list", `/payroll/runs/${runA}/bank-files`, { runId: runA });
    const bw = (await BANK.listBankFiles(cA, own, { runId: runA })).items.map((x: Any) => ({ id: x.id, format: x.format, createdAt: x.createdAt, payments: x.itemCount, totalSatang: x.totalSatang, excluded: x.excludedCount, status: Date.parse(x.expiresAt) > Date.now() ? "AVAILABLE" : "EXPIRED" }));
    const f = await both("filings.list", "/payroll/filings", {});
    const fw = (await FIL.listFilingFiles(cA, own, {})).items.map((x: Any) => ({ id: x.id, kind: x.kind, period: x.period, people: x.lineCount, totalSatang: x.totalSatang, taxSatang: x.taxSatang, status: "AVAILABLE" }));
    const f1 = await rest("/payroll/filings?kind=PND1&period=2026-06", K.all);
    const t = await both("taxCerts.summary", "/payroll/tax-certs/summary?taxYear=2026", { taxYear: 2026 });
    const [tc, tp] = [(await FIL.listTaxCertificates(cA, own, { taxYear: 2026 })).items, (await FIL.listCertCandidates(cA, own, { taxYear: 2026 })).items];
    const c = await both("salaryCerts.list", "/payroll/salary-certs", {});
    const cw = (await SLIP.listSalaryCertificates(cA, own, {})).items.map((x: Any) => ({ id: x.id, employeeId: x.employeeId, name: x.name, status: x.status, purpose: x.purpose, docNo: x.docNo, issuedAt: x.issuedAt, voided: x.voided, sourceRunWithdrawn: x.sourceWithdrawn }));
    const c1 = await rest("/payroll/salary-certs?status=REQUESTED", K.all);
    const y = await both("openingYtd.list", "/payroll/opening-ytd?taxYear=2026", { taxYear: 2026 });
    const yr = await OPEN.listOpeningYtd(cA, own, { taxYear: 2026 });
    const yw = yr.rows.map((x: Any) => ({ employeeId: x.employeeId, name: x.name, startDay: x.startDay, state: x.state, locked: x.locked, opening: x.opening }));
    const y1 = await rest("/payroll/opening-ytd?taxYear=2026&state=SET", K.all);
    ck("R4", {
      bank: !b.same && !eqRows(b.d.items, bw) && srt(bw.map((x: Any) => x.status)) === "AVAILABLE,EXPIRED", filings: !f.same && !eqRows(f.d.items, fw) && fw.length === 3 && f1.d.items.length === 1, tax: !t.same && t.d.employees.withIncome === tp.length && tp.length >= 1 && t.d.certificates.valid === tc.length && t.d.employees.notCertified === tp.filter((p: Any) => !p.certified).length,
      certs: !c.same && !eqRows(c.d.items, cw) && cw.length === 2 && c1.d.items.length === 1, opening: !y.same && !eqRows(y.d.items, yw) && y1.d.items.length === 1 && y1.d.items[0].opening.incomeSatang === 10_000_000 && y.d.counts.set === 1 && y.d.counts.missing + y.d.counts.notNeeded + 1 === yw.length,
    }, [b.same, eqRows(b.d?.items ?? [], bw), f.same, t.same, c.same, y.same, eqRows(y.d?.items ?? [], yw)].join(" | ").slice(0, 700));
  }

  // ── one valid call per read ──
  const CALL: Record<string, [string, Any]> = {
    "payrollRuns.list": ["/payroll/runs", {}], "payrollRuns.get": [`/payroll/runs/${run8}`, { runId: run8 }], "payrollRuns.employee": [`/payroll/runs/${run8}/employees/${E.e1}`, { runId: run8, employeeId: E.e1 }], "payrollRuns.leftOut": ["/payroll/left-out?period=2026-08", { period: "2026-08" }],
    "salaryProfiles.list": ["/payroll/salary-profiles", {}], "payAdjustments.list": ["/payroll/adjustments", {}], "payrollSettings.get": ["/payroll/settings", {}], "stockCharges.list": ["/payroll/stock-charges", {}], "workEntries.preview": ["/payroll/work-entries?period=2026-08", { period: "2026-08" }],
    "attendanceDeductions.list": ["/payroll/attendance-deductions?period=2026-08", { period: "2026-08" }], "attendanceDeductions.get": [`/payroll/attendance-deductions/${attAdj}`, { adjustmentId: attAdj }], "bankFiles.list": [`/payroll/runs/${runA}/bank-files`, { runId: runA }], "filings.list": ["/payroll/filings", {}],
    "taxCerts.summary": ["/payroll/tax-certs/summary?taxYear=2026", { taxYear: 2026 }], "salaryCerts.list": ["/payroll/salary-certs", {}], "openingYtd.list": ["/payroll/opening-ytd?taxYear=2026", { taxYear: 2026 }],
  };
  // ── V1 + A1 ──
  {
    const MAY: Record<string, string[]> = { PAY: ["owner", "payA", "payStaff", "payAll"], HOURS: ["owner", "payA", "payStaff", "payAll", "mgrA"], STAT: ["owner", "payAll"] };
    const bad: string[] = [];
    const aud: string[] = [];
    for (const [id, [name, grp]] of Object.entries(READS)) for (const who of ["owner", "payA", "mgrA", "payStaff", "payAll", "none"]) {
      const n0 = await nAudit();
      const r = await tool(W[who], name, CALL[id]![1]);
      const n1 = await nAudit();
      const ok = !isErr(r);
      if (ok !== MAY[grp]!.includes(who)) bad.push(`${id}/${who}:${ok ? "OPEN" : r.error.slice(0, 40)}`);
      if (n1 - n0 !== (ok ? 1 : 0)) aud.push(`${id}/${who}:${n1 - n0}`);
    }
    ck("V1", { matrix: !bad.length }, bad.slice(0, 8).join(" "));
    const rAud: string[] = [];
    await unlimit();
    for (const [id, [path, args]] of Object.entries(CALL)) for (const via of ["rest", "tool"]) {
      const n0 = await nAudit();
      const ok = via === "rest" ? (await rest(path, K.all)).st === 200 : !isErr(await tool(K.all, READS[id]![0], args));
      if (!ok || (await nAudit()) - n0 !== 1) rAud.push(`${id}/${via}:${ok}:${(await nAudit()) - n0}`);
    }
    const rows = (await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." } } })) as Any[];
    const keys = new Set(rows.flatMap((r) => Object.keys(r.after ?? {})));
    const text = JSON.stringify(rows.map((r) => r.after));
    ck("A1", { person: !aud.length, key: !rAud.length, shape: [...keys].every((k) => ["period", "count", "employeeId", "kind", "status", "taxYear", "engineVersion", "unitId", "needsReview", "missing", "state"] /* ORACLE-EDIT (HRAPI-INT · N9): the filters used */.includes(k)), clean: ![...names.values()].some((n) => text.includes(String(n))) && !/satang/i.test(text) && rows.length > 80 }, `${aud.slice(0, 5)} ${rAud.slice(0, 5)} ${[...keys]}`);
  }
  // ── V2 ──
  {
    const A = W.payA;
    const seen: string[] = [];
    const r = Object.fromEntries(await (async () => { const o: [string, Any][] = []; for (const [id, [name, grp]] of Object.entries(READS)) if (grp !== "STAT") o.push([id, await tool(A, name, CALL[id]![1])]); return o; })());
    for (const [id, v] of Object.entries(r)) if ([E.e2, eL].some((x) => JSON.stringify(v).includes(x)) || JSON.stringify(v).includes(String(nm(eL)))) seen.push(id);
    const pv = await PAY.previewPayrollRunV2(cA, vOf(A), { runId: run8 });
    const g = r["payrollRuns.get"];
    const sum = (k: string) => g.items.reduce((n: number, x: Any) => n + x[k], 0);
    const l8 = r["payrollRuns.list"].items.find((x: Any) => x.runId === run8);
    const wrap = (await GATED.listPayrollRunsAs(cA, vOf(A), {})).runs.find((x: Any) => x.runId === run8);
    const nf = [await tool(A, "hr_payroll_runs_employee_get", { runId: run8, employeeId: eL }), await tool(A, "hr_payroll_runs_employee_get", { runId: run8, employeeId: RAND }), await tool(A, "hr_salary_profiles_list", { employeeId: eL }), await tool(A, "hr_pay_adjustments_list", { employeeId: E.e2 }), await tool(A, "hr_stock_charges_list", { employeeId: eL }), await tool(A, "hr_attendance_deductions_list", { period: "2026-08", employeeId: eL }), await tool(A, "hr_payroll_runs_get", { runId: run8, unitId: u2 })];
    const m = [await tool(W.mgrA, "hr_payroll_work_entries_list", { period: "2026-08" }), await tool(W.mgrA, "hr_attendance_deductions_list", { period: "2026-08" }), await tool(W.mgrA, "hr_payroll_settings_get")];
    ck("V2", {
      noOther: !seen.length, rows: g.items.length === 2 && g.excludedHeadcount === 2 && g.headcount === 2, sums: g.totals.netSatang === sum("netSatang") && g.totals.netSatang === pv.run.totals.netSatang && g.totals.netSatang > 0, list: l8.totals.netSatang === g.totals.netSatang && l8.headcount === 2 && l8.excludedHeadcount === 2 && wrap.netSatang === l8.totals.netSatang && wrap.excluded === 2,
      nf: nf.every((x) => isErr(x) && x.error === nf[0].error), noAccounts: !("payAccounts" in (await tool(A, "hr_payroll_runs_get", { runId: runA }))), minutes: m.every((x) => !isErr(x) && !/[a-z]Satang"/.test(JSON.stringify(x))) && m[0].items.length >= 2 && !JSON.stringify(m[0]).includes(eL), profiles: r["salaryProfiles.list"].items.length === 2 && r["salaryProfiles.list"].total === 2,
      stranded: (await tool(A, "hr_pay_adjustments_list", { stranded: "true" })).items.every((x: Any) => x.employeeId === E.e1),
    }, `${seen} ${JSON.stringify([g?.totals, l8, wrap?.netSatang, nf.map((x) => x.error ?? "OPEN"), m.map((x) => x.error ?? "ok")]).slice(0, 700)}`);
  }
  // ── K1 N1 ──
  {
    const no: string[] = [];
    for (const [id, [path, args]] of Object.entries(CALL)) for (const k of [K.read, K.oldPay]) {
      const r = await rest(path, k);
      if (r.code !== "403:scope_missing" || !isErr(await tool(k, READS[id]![0], args))) no.push(`${id}:${r.code}`);
    }
    await unlimit();
    const bare = [await rest(`/payroll/runs/${run8}`, K.bare), await rest("/payroll/salary-profiles", K.bare), await rest("/payroll/stock-charges?attention=true", K.bare), await rest("/payroll/opening-ytd?taxYear=2026", K.bare), await rest("/payroll/work-entries?period=2026-08", K.bare)];
    ck("K1", { old: !no.length, figures: bare.every((r) => r.st === 200 && r.d.items.length > 0) && bare[0]!.d.items[0].netSatang > 0, noNames: bare.every((r) => ![...names.values()].some((n) => JSON.stringify(r.body).includes(String(n)))) }, no.slice(0, 5).join(" "));
    const nf: string[] = [];
    const ref = (await rest(`/payroll/runs/${RAND}`, K.all)).body.error;
    for (const p of [`/payroll/runs/${runB}`, `/payroll/runs/${RAND}/employees/${E.e1}`, `/payroll/runs/${run8}/employees/${E.eX}`, `/payroll/runs/${run8}/employees/${E.eB}`, `/payroll/salary-profiles?employeeId=${E.eX}`, `/payroll/adjustments?employeeId=${E.eB}`, `/payroll/stock-charges?employeeId=${E.eX}`, `/payroll/runs/${runB}/bank-files`, `/payroll/attendance-deductions/${RAND}`, `/payroll/opening-ytd?taxYear=2026&employeeId=${E.eX}`, `/payroll/runs/${run8}?unitId=${S.uB}`, `/payroll/work-entries?period=2026-08&unitId=${RAND}`]) {
      const r = await rest(p, K.all);
      if (r.st !== 404 || canon(r.body.error) !== canon(ref)) nf.push(`${p}:${r.code}`);
    }
    for (const p of [`/payroll/runs/${run8}`, `/payroll/runs/${runA}/bank-files`, `/payroll/attendance-deductions/${attAdj}`]) if ((await rest(p, K.other)).st !== 404) nf.push(`other ${p}`);
    const empty = [await rest("/payroll/runs", K.other), await rest("/payroll/adjustments", K.other), await rest("/payroll/filings", K.other), await rest("/payroll/stock-charges", K.other)];
    const badIn = [await rest("/payroll/left-out?period=2026-13", K.all), await rest("/payroll/work-entries", K.all), await rest(`/payroll/runs/${run8}?cursor=${RAND}`, K.all), await rest(`/payroll/runs?cursor=${runB}`, K.all), await rest(`/payroll/adjustments?cursor=${RAND}`, K.all), await rest("/payroll/adjustments?stranded=true&period=2026-08", K.all), await rest("/payroll/stock-charges?attention=true&period=2026-10", K.all), await rest("/payroll/runs?limit=500", K.all), await rest("/payroll/salary-profiles?nope=1", K.all)];
    ck("N1", { same404: !nf.length && ref?.code === "not_found", otherSys: empty.every((r) => r.st === 200 && r.d.items.length === 0), bad: badIn.every((r) => r.code === "422:validation") }, `${nf.slice(0, 5)} ${badIn.map((r) => r.code)}`);
  }
  // ── H1 ──
  {
    const shared = await room(U.owner, [W.mgrA]);
    const [n0, p0] = [await nAudit(), await P.aiProposal.count({ where: { tenantId: TA } })];
    const open: string[] = [];
    for (const [id, [, args]] of Object.entries(CALL)) { const r = await tool(U.owner, READS[id]![0], args, shared); if (r.error !== BR.HR_PRIVATE_CHAT_TH) open.push(id); }
    for (const [n, a] of [["hr_payroll_work_entries_build", { period: "2026-09" }], ["hr_payroll_runs_confirm_branch", { runId: run8, unitId: u1 }]] as [string, Any][]) { const r = await tool(U.owner, n, a, shared); if (r.error !== BR.HR_PRIVATE_CHAT_TH) open.push(n); }
    ck("H1", { refused: !open.length, audit: (await nAudit()) === n0, none: (await P.aiProposal.count({ where: { tenantId: TA } })) === p0, priv: !isErr(await tool(U.owner, "hr_payroll_runs_list")) }, open.join());
  }

  // ── W1 W2 ──
  const dayRows = async (period: string) => canon(((await P.hrWorkDay.findMany({ where: { ...base, periodKey: period }, orderBy: [{ employeeId: "asc" }, { date: "asc" }] })) as Any[]).map((d) => [d.employeeId, d.date.toISOString().slice(0, 10), d.digest, d.inputHash, d.dayStatus, d.workMin, d.lateMin]));
  const kinds = async (period: string) => canon(((await P.hrWorkEntry.findMany({ where: { ...base, periodKey: period }, orderBy: [{ employeeId: "asc" }, { date: "asc" }, { kind: "asc" }] })) as Any[]).map((d) => [d.employeeId, d.date.toISOString().slice(0, 10), String(d.kind), d.minutes]));
  const nDays = (w: Any) => P.hrWorkDay.count({ where: { ...base, ...w } }) as Promise<number>;
  const tcOf = (who: Any) => (who.raw ? { tenantId: TA, systemId: sA, key: { keyId: who.id }, person: null } : { tenantId: TA, systemId: sA, key: null, person: { userId: who.id, role: who.role }, ownChat: true, conversationId: "qc-card-helper" });
  {
    await work(E.e1, u1, "2026-09-02");
    await work(E.e2, u2, "2026-09-03");
    const direct = await rest("/payroll/work-entries/build", K.all, "POST", { period: "2026-09" });
    const asNone = [await tool(W.mgrA, "hr_payroll_work_entries_build", { period: "2026-09" }), await tool(W.none, "hr_payroll_work_entries_build", { period: "2026-09" })];
    const a = await tool(U.owner, "hr_payroll_work_entries_build", { period: "2026-09" });
    const card = (await prop(a.proposalId))?.summary as string;
    const n0 = await nDays({ periodKey: "2026-09" });
    const lack = [await gate(W.mgrA, a.proposalId), await gate(W.none, a.proposalId), await gate(W.payA, a.proposalId), await gate(U.owner, a.proposalId)];
    const mine = await tool(W.payStaff, "hr_payroll_work_entries_build", { period: "2026-09" });
    const lost = [await without(W.payStaff, { permissions: {} }, mine.proposalId), await without(W.payStaff, { unitAccess: [u1] }, mine.proposalId)];
    const st1 = (await prop(a.proposalId)).status;
    const ok = await confirm(U.owner, a.proposalId);
    const [d1, k1] = [await dayRows("2026-09"), await kinds("2026-09")];
    const v1 = canon((await P.hrWorkDay.findMany({ where: { ...base, periodKey: "2026-09" }, orderBy: { id: "asc" }, select: { id: true, version: true, builtAt: true } })));
    const replay = await confirm(U.owner, a.proposalId);
    const v2 = canon((await P.hrWorkDay.findMany({ where: { ...base, periodKey: "2026-09" }, orderBy: { id: "asc" }, select: { id: true, version: true, builtAt: true } })));
    // the screen button's service on the same data, from empty
    await P.hrWorkEntry.deleteMany({ where: { ...base, periodKey: "2026-09" } });
    await P.hrWorkDay.deleteMany({ where: { ...base, periodKey: "2026-09" } });
    const svc = await WE.buildWorkEntrySnapshot(cA, own, { periodKey: "2026-09" });
    const [d2, k2] = [await dayRows("2026-09"), await kinds("2026-09")];
    // stale: hours are current, then attendance changes while the card waits
    const b = await tool(U.owner, "hr_payroll_work_entries_build", { period: "2026-09" });
    await work(E.eS, u1, "2026-09-10");
    const stale = await confirm(U.owner, b.proposalId);
    const d3 = await dayRows("2026-09");
    const locked = await tool(U.owner, "hr_payroll_work_entries_build", { period: "2026-06" });
    ck("W1", {
      direct: direct.code === "403:human_confirmation_required", asNone: asNone.every(isErr), card: ["ก.ย. 2569", "ทุกสาขา", "คน", "ยังไม่เคยดึง", "ไม่มี ดึงครั้งแรก"].every((x) => card?.includes(x)), before: n0 === 0, lack: lack.join() === "ROLE,ROLE,SCOPE,OPEN" && lost.join() === "refused,refused" && st1 === "PENDING", ok: ok.ok && d1.length > 200, same: svc.ok && d1 === d2 && k1 === k2, replay: v1 === v2,
      stale: !stale.ok && (await prop(b.proposalId)).status === "FAILED" && d3 === d2, locked: isErr(locked) && locked.error.includes("ล็อก"),
    }, JSON.stringify([direct.code, card, lack, lost, st1, ok, replay, svc.ok, stale, locked]).slice(0, 900));

    const lim = await tool(W.payA, "hr_payroll_work_entries_build", { period: "2026-11" });
    const oth = await tool(W.payA, "hr_payroll_work_entries_build", { period: "2026-11", unitId: u2 });
    const one = await tool(W.payA, "hr_payroll_work_entries_build", { period: "2026-11", unitId: u1 });
    const c1 = (await prop(one.proposalId))?.summary as string;
    const r1 = await confirm(W.payA, one.proposalId);
    const who = [...new Set(((await P.hrWorkDay.findMany({ where: { ...base, periodKey: "2026-11" }, select: { employeeId: true } })) as Any[]).map((x) => x.employeeId))].sort();
    const home = ((await P.hrEmployee.findMany({ where: { ...base, unitId: u1, active: true }, select: { id: true } })) as Any[]).map((x) => x.id).sort();
    const viaKey = await tool(K.all, "hr_payroll_work_entries_build", { period: "2026-11", unitId: u2 });
    const rk = await confirm(U.owner, viaKey.proposalId);
    const gaps = await cardGaps(BR, tcOf(U.owner), op("workEntries.build"), { period: "2026-12" }, { period: "2026-10", unitId: u1 });
    const again = await tool(U.owner, "hr_payroll_work_entries_build", { period: "2026-08" });
    ck("W2", { lim: isErr(lim) && /unitId/.test(lim.error), oth: isErr(oth), card: c1?.includes(`สาขาเหนือ ${tag}`) && !c1.includes("สาขาสาขา"), only: r1.ok && canon(who) === canon(home) && !who.includes(eL), key: rk.ok && (await nDays({ periodKey: "2026-11", employeeId: eL })) > 0, gaps: !gaps.length, draft: (await prop(again.proposalId))?.summary.includes("มีรอบร่างอยู่") }, JSON.stringify([lim, oth, c1, r1, who.length, home.length, viaKey, rk, gaps]).slice(0, 900));
  }
  // ── W3 ──
  {
    const path = `/payroll/runs/${run8}/branches/${u1}/confirm`;
    const args = { runId: run8, unitId: u1 };
    const steps = async () => ((await P.hrPayrollRun.findUnique({ where: { id: run8 }, select: { stepsJson: true } }))?.stepsJson ?? {}) as Any;
    const direct = await rest(path, K.all, "POST", {});
    const no = [await tool(W.mgrB, "hr_payroll_runs_confirm_branch", args), await tool(W.payAll, "hr_payroll_runs_confirm_branch", args), await tool(U.owner, "hr_payroll_runs_confirm_branch", { runId: runA, unitId: u1 }), await tool(U.owner, "hr_payroll_runs_confirm_branch", { runId: run8, unitId: S.uB }), await tool(U.owner, "hr_payroll_runs_confirm_branch", { runId: RAND, unitId: u1 })];
    const a = await tool(U.owner, "hr_payroll_runs_confirm_branch", args);
    const card = (await prop(a.proposalId))?.summary as string;
    const lack = [await gate(W.mgrB, a.proposalId), await gate(W.payAll, a.proposalId), await gate(W.mgrA, a.proposalId)];
    const mine = await tool(W.mgrA, "hr_payroll_runs_confirm_branch", args);
    const lost = [await without(W.mgrA, { unitAccess: [u2] }, mine.proposalId), await without(W.mgrA, { role: "STAFF" }, mine.proposalId)];
    const st1 = (await prop(a.proposalId)).status;
    // the branch's hours change and the run is recalculated while the card waits
    const h0 = await dayRows("2026-08");
    await work(E.e1, u1, "2026-08-12");
    await WE.finalizeWorkEntryDays(cA, own, { periodKey: "2026-08" });
    const re = await GATED.recomputePayrollRunAs(cA, own, { runId: run8 });
    const moved = h0 !== (await dayRows("2026-08"));
    const stale = await confirm(U.owner, a.proposalId);
    const s0 = await steps();
    const own2 = await tool(W.mgrA, "hr_payroll_runs_confirm_branch", args);
    const net0 = (await P.hrPayrollRun.findUnique({ where: { id: run8 } })).totalNetSatang;
    const ok = await confirm(W.mgrA, own2.proposalId);
    const s1 = await steps();
    const auditN = await P.auditLog.count({ where: { tenantId: TA, action: "hr.payroll.branch_confirm" } });
    await confirm(W.mgrA, own2.proposalId);
    const s2 = await steps();
    const again = await tool(W.mgrA, "hr_payroll_runs_confirm_branch", args);
    const seen = await rest(`/payroll/runs/${run8}`, K.all);
    const gaps = await cardGaps(BR, tcOf(W.mgrB), op("payrollRuns.confirmBranch"), { runId: run8, unitId: u2 }, {});
    ck("W3", {
      direct: direct.code === "403:human_confirmation_required", no: no.every(isErr), card: [`สาขาเหนือ ${tag}`, "ส.ค. 2569", "2 คน", "ชั่วโมงทำงาน"].every((x) => card?.includes(x)) && !/บาท|฿/.test(card), lack: lack.join() === "SCOPE,ROLE,OPEN" && lost.join() === "refused,refused" && st1 === "PENDING", stale: re.ok && moved && !stale.ok && !s0.branches,
      ok: ok.ok && s1.branches?.[u1]?.userId === W.mgrA.id && Object.keys(s1.branches).length === 1 && auditN === 1, money: (await P.hrPayrollRun.findUnique({ where: { id: run8 } })).totalNetSatang === net0, replay: canon(s1) === canon(s2) && (await P.auditLog.count({ where: { tenantId: TA, action: "hr.payroll.branch_confirm" } })) === auditN, again: isErr(again) && /ยืนยัน/.test(again.error),
      seen: seen.d.branches.find((b: Any) => b.unitId === u1)?.confirmedAt === s1.branches?.[u1]?.at, gaps: !gaps.length,
    }, JSON.stringify([lack, lost, direct.code, st1, re, stale, own2, ok, s1, again, gaps]).slice(0, 1_100));
  }

  // ── P1: 300 employees in the second system ──
  {
    const N = 300;
    const b2 = { tenantId: TA, systemId: sA2 };
    const ids = Array.from({ length: N }, (_, i) => `qc6${tag}e${String(i).padStart(3, "0")}`);
    await P.hrEmployee.createMany({ data: ids.map((id, i) => ({ ...b2, id, name: `พนักงานทดสอบหน้ารายการยาว ${i} ${tag}`, unitId: i % 2 ? u1 : u2, startDate: dbDate("2025-01-01"), active: true, employmentStatus: "ACTIVE" })) as Any });
    await P.hrSalaryProfile.createMany({ data: ids.map((employeeId, i) => ({ ...b2, employeeId, baseSalarySatang: 1_500_000 + i, ssoEligible: true, personalDeductionJson: {} })) as Any });
    const it = v1Item(1_500_000, [], { add: 0, deduct: 0, gross: 1_500_000, ssoBase: 1_500_000, ee: 75_000, wht: 0 });
    const run = (await P.hrPayrollRun.create({ data: { ...b2, periodKey: "2026-08", payDate: new Date("2026-08-31T05:00:00Z"), status: "APPROVED", engineVersion: 1, totalGrossSatang: it.grossSatang * N, totalNetSatang: it.netSatang * N, totalSsoEmployeeSatang: it.ssoEmployeeSatang * N, totalSsoEmployerSatang: it.ssoEmployerSatang * N } })).id as string;
    await P.hrPayrollItem.createMany({ data: ids.map((employeeId) => ({ ...b2, runId: run, employeeId, ...it })) as Any });
    const adjIds = Array.from({ length: 450 }, (_, i) => `qc6${tag}a${String(i).padStart(3, "0")}`);
    await P.hrPayAdjustment.createMany({ data: adjIds.map((id, i) => ({ ...b2, id, employeeId: ids[i % N], periodKey: "2026-09", kind: "BONUS", amountSatang: 100 + i, status: "APPROVED", createdAt: new Date(Date.parse("2026-09-01T00:00:00Z") + Math.floor(i / 7) * 1000) })) as Any });
    const bad: string[] = [];
    const walk = async (label: string, next: (cursor?: string) => Promise<Any>, idOf: (x: Any) => string, all: string[], head: (d: Any) => boolean, minPages: number) => {
      const got: string[] = [];
      let cursor: string | undefined;
      let pages = 0;
      for (; pages < 80; ) {
        const d = await next(cursor);
        pages += 1;
        if (!d?.items || d.returned !== d.items.length || d.truncated !== (d.nextCursor !== null) || !head(d) || d.cut) { bad.push(`${label}#${pages}:${JSON.stringify(d ?? null).slice(0, 120)}`); break; }
        got.push(...d.items.map(idOf));
        if (!d.truncated) break;
        cursor = d.nextCursor;
      }
      if (canon([...got].sort()) !== canon([...all].sort()) || got.length !== all.length || pages < minPages) bad.push(`${label}: ${got.length}/${all.length} unique ${new Set(got).size} pages ${pages}`);
    };
    const viaRest = (path: string, limit?: number) => async (c?: string) => (await rest(`${path}${path.includes("?") ? "&" : "?"}${limit ? `limit=${limit}` : ""}${c ? `&cursor=${c}` : ""}`, K.other)).d;
    const viaTool = (name: string, args: Any) => async (c?: string) => tool(U.owner, name, { hrSystemId: sA2, ...args, ...(c ? { cursor: c } : {}) });
    await unlimit();
    const [e, adjTotal] = [(x: Any) => x.employeeId, adjIds.reduce((n, _, i) => n + 100 + i, 0)];
    const runHead = (d: Any) => d.headcount === N && d.totals.netSatang === it.netSatang * N;
    const adjHead = (d: Any) => d.total === 450 && d.totals[0]?.amountSatang === adjTotal;
    await walk("run rest", viaRest(`/payroll/runs/${run}`), e, ids, runHead, 6);
    await walk("run tool", viaTool("hr_payroll_runs_get", { runId: run }), e, ids, runHead, 10);
    await walk("profiles rest", viaRest("/payroll/salary-profiles", 200), e, ids, (d) => d.total === N, 2);
    await walk("profiles tool", viaTool("hr_salary_profiles_list", {}), e, ids, (d) => d.total === N, 8);
    await unlimit();
    await walk("adjustments rest", viaRest("/payroll/adjustments", 200), (x) => x.id, adjIds, adjHead, 3);
    await walk("adjustments tool", viaTool("hr_pay_adjustments_list", { period: "2026-09" }), (x) => x.id, adjIds, adjHead, 10);
    await walk("hours tool", viaTool("hr_payroll_work_entries_list", { period: "2026-09" }), e, [...ids, E.eX], (d) => d.headcount === N + 1, 5);
    await walk("opening tool", viaTool("hr_opening_ytd_list", { taxYear: 2026 }), e, [...ids, E.eX], (d) => d.total === N + 1, 5);
    const keyTool = await tool(K.other, "hr_payroll_runs_get", { runId: run });
    ck("P1", { walks: !bad.length, key: keyTool.truncated === true && keyTool.nextCursor === keyTool.items.at(-1).employeeId && Buffer.byteLength(JSON.stringify(keyTool)) <= 8_200 }, bad.slice(0, 4).join(" | "));
  }

  // ── F1 ──
  {
    let id = 0;
    const call = async (name: string, args: Any) => {
      const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${K.all.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: { ...args, intent: "ดูเงินเดือน 2000000" } } }) }));
      const s = await r.text();
      const v = (J(s).result ?? {}).structuredContent ?? null;
      OUT.push({ at: `mcp ${name}`, v, s });
      return J(s).result ?? {};
    };
    await unlimit();
    const ms: Any[] = [];
    for (const [opId, [, args]] of Object.entries(CALL)) ms.push(await call(READS[opId]![0], args));
    const extra = ["taxId", "nationalId", "ssoNo", "bankName", "accountNo", "accountName", "fileName", "phone", "email", "note", "notes", "reason", "consentRef", "description", "requestedByName", "createdByName", "createdById", "approvedById", "userId", "stepsJson"];
    const secrets: [string, string][] = [...Object.entries(SEC as Record<string, string>).filter(([k]) => k !== "reason" && k !== "lat"), ...Object.entries(X)].map(([k, v]) => [k, String(v)]);
    const hits: string[] = [];
    const walk = (v: Any, at: string): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, at));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (BAD_KEY(k, extra) && k !== "notice" && hits.push(`${at}.${k}`), walk(x, at));
    };
    const scan = (at: string, s: string) => { for (const [k, v] of secrets) if (s.includes(v)) hits.push(`${at}~${k}`); };
    for (const o of OUT) { walk(o.v, o.at); scan(o.at, o.s); }
    const [cards, aud, act, log] = [(await P.aiProposal.findMany({ where: { tenantId: TA } })) as Any[], (await P.auditLog.findMany({ where: { tenantId: TA } })) as Any[], (await P.aiActionLog.findMany({ where: { tenantId: TA } })) as Any[], (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[]];
    for (const c of cards) scan(`card ${c.kind}`, `${c.summary} ${c.resultNote ?? ""}`);
    for (const a of [...aud, ...act, ...log]) scan(`log ${a.action ?? a.kind ?? a.tool}`, JSON.stringify(a));
    const masked = log.filter((l) => Object.values(READS).some(([n]) => n === l.tool));
    ck("F1", { clean: !hits.length, mcp: ms.every((m) => m.isError === false), many: OUT.length > 200, log: masked.length === 16 && masked.every((l) => canon(l.argsJson) === canon({ _masked: "hr_payroll" })) && !JSON.stringify(log).includes("2000000") }, `${[...new Set(hits)].slice(0, 8)} mcp=${ms.filter((m) => m.isError !== false).length} log=${masked.length}/${log.length}`);
  }
}

let crashed = "";
try {
  statics();
  await seedShop();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE id LIKE $1`, `${SLUG}-%`);
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
for (const t of ["HrStockCharge", "HrSalaryCertificate", "HrPayrollOpeningYtd", "HrWorkEntry", "HrWorkDay", "HrEmployeeUnit"]) for (const tid of fx.tenants) await fx.rawRows(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
