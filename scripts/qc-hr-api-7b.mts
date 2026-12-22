// QC — HRAPI-7 (2/2): who may confirm, stale figures (basis + compare inside the service transaction), state machine, self-dealing, payroll settings and period prep = the screen, shared rooms, MCP masking
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-7b.mts
import { type Any, type Base, type Sev, type Who, errText, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { boot, cardHas, fd, J, leaks, NORMAL_RISK, OP_IDS, PAY_SCOPES, type Sys } from "./qc-hr-api-7-lib.mjs";

const SUITE = "qc-hr-api-7b";
const CHECKS = `
G1|C|[rest] a key holding every payroll scope: direct REST ⇒ 403 human_confirmation_required naming the tool on all 16 ops, nothing written
G2|C|[db] legacy keys (read, leave, payslip) ⇒ 403 on REST and refused as tool on all 16 ops · a key without the pay scope cannot propose pay / reverse
G3|C|[db] confirm matrix: blind MANAGER · MANAGER with pay view (all / one branch) · STAFF with run keys / create only / read / read + request / none × 16 ops ⇒ allowed exactly as the screen; refused = before the claim, still PENDING, no row written, audited
G4|C|[db] the same people are refused by the real server actions of the screen (runs, salary, settings, sync, finalize)
B1|C|[db] stale basis: a line changed after proposing (totals and headcount equal) ⇒ approve, pay, pay-as-calculated, recalculate, reverse, delete, recompute, salary: FAILED, nothing written
B2|C|[db] a line changed between the first and the second confirmation ⇒ refused, nothing written
B3|C|[db] in-transaction compare: the wrappers refuse STALE under the row lock for pay (engine 1 · booked · no book), reverse (engine 1 · booked · no book), delete and recompute (engine 1 · 2), approve — even when nobody checked before
B4|C|[db] the op handler passes the figures of the card into that compare (basis bypassed) for all 7 run ops
B5|C|[db] pay: changing the default pay account, the book link or the run engine setting after proposing makes the proposal stale / keeps what the card said
T1|C|[db] state machine: pay a PAID run, approve an APPROVED run, reverse a REVERSED run, recompute / delete a non-draft, second run of a period ⇒ refused with a code at proposal and by the wrapper
T2|C|[db] replay: the same proposal again ⇒ no second effect · handler called twice (crash after commit) ⇒ one effect
T3|C|[db] two people confirm two pay proposals of one run at once ⇒ one PAID, one journal entry, one event
F1|C|[db] accounting refuses (closed period): approve of engine 1 and 2 ⇒ proposal FAILED, run back to DRAFT, no journal entry, the text says so · pay ⇒ FAILED, still APPROVED, no entry
D1|C|[db] self-dealing as on the screen: engine 2 maker / own pay cannot approve (op and action) and the proposal waits for the owner · engine 1 has no such rule · own salary can be set
N1|C|[db] run, employee, book, account of another system or shop and unknown ids ⇒ same refusal, nothing proposed
S1|C|[db] settings: engine + caps, book, pay account, attendance rule = the screen's actions row for row (settings, links, audit)
S2|C|[db] settings refusals: back to engine 1 with an engine 2 draft · unknown book / account · posting without a link · owner demoted before confirming
A1|C|[db] period prep: finalize days and compute deductions = the screen row for row · result says what was skipped · rule off withdraws what waits and the card says how many
H1|C|[db] every op proposed in a room with other people ⇒ refused with the private-chat message, no proposal row
M1|C|[db] MCP key: proposal answer carries no figures or names · call log keeps neither arguments nor intent · owner confirms · revoked key ⇒ cannot be confirmed
Z0|C|[db] no tax id, bank account, national id anywhere in answers, cards, payloads, audit, MCP log
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API7B-${id}`, "HRAPI-7", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API7B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api7b-");
const { M, W, TA, TB, SEC, OUT, u1 } = X;
const RUN = (await import("@/lib/api/run")) as Any;
const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
const AC = (await import("@/lib/modules/hr/api/access")) as Any;
const MINE: Any[] = M.REG.HR_OPS.filter((o: Any) => OP_IDS.includes(o.id));
const op = (id: string) => MINE.find((o) => o.id === id);
const nameOf = (id: string) => op(id).tool.name as string;
/** API7B_ONLY=G3,B1 runs only those sections (used when guards are broken on purpose) — the rest is reported as not reached */
const ONLY = (process.env.API7B_ONLY ?? "").split(",").filter(Boolean);
const on = (k: string): boolean => !ONLY.length || ONLY.includes(k);
const own = { role: "OWNER", unitAccess: [], permissions: {}, userId: W.owner.id };
const cx = (s: Sys) => ({ tenantId: s.tenant, systemId: s.id });
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
const PRIVATE = M.BR.HR_PRIVATE_CHAT_TH as string;

type St = "DRAFT" | "APPROVED" | "PAID";
/** a system with two employees and one run in the wanted state (through the services, as owner) */
async function withRun(name: string, engine: 1 | 2, book: boolean, period: string, to: St, payDate = `${period}-25`): Promise<{ s: Sys; id: string }> {
  const s = await X.system(name, engine, book);
  await X.profile(s, "E1", 3_000_000);
  await X.profile(s, "E2", 2_500_000);
  return { s, id: await addRun(s, period, to, payDate) };
}
async function addRun(s: Sys, period: string, to: St, payDate = `${period}-25`): Promise<string> {
  const r = await M.PG.createPayrollRunAs(cx(s), own, { periodKey: period, payDate });
  if (!r.ok) throw new Error(`create ${JSON.stringify(r)}`);
  if (to !== "DRAFT") {
    const f = await P.hrPayrollRun.findUnique({ where: { id: r.runId }, include: { items: true } });
    const a = await M.PG.approvePayrollRunAs(cx(s), own, { runId: r.runId, expect: { totalNetSatang: f.totalNetSatang, itemCount: f.items.length } });
    if (!a.ok) throw new Error(`approve ${JSON.stringify(a)}`);
  }
  if (to === "PAID") {
    const p = await M.PG.payPayrollRunAs(cx(s), own, { runId: r.runId, ...(s.book && s.engine === 2 ? { financeAccountId: s.fin, paidOn: `${period}-26` } : {}) });
    if (!p.ok) throw new Error(`pay ${JSON.stringify(p)}`);
  }
  return r.runId;
}
/** swap the money of two employees: totals and headcount stay, the lines differ */
async function swapLines(id: string): Promise<void> {
  const [a, b] = (await P.hrPayrollItem.findMany({ where: { runId: id }, orderBy: { employeeId: "asc" } })) as Any[];
  const pick = (x: Any) => ({ grossSatang: x.grossSatang, ssoBaseSatang: x.ssoBaseSatang, ssoEmployeeSatang: x.ssoEmployeeSatang, ssoEmployerSatang: x.ssoEmployerSatang, whtSatang: x.whtSatang, netSatang: x.netSatang, addSatang: x.addSatang, deductSatang: x.deductSatang });
  await P.hrPayrollItem.update({ where: { id: a.id }, data: pick(b) });
  await P.hrPayrollItem.update({ where: { id: b.id }, data: pick(a) });
}
const propose = async (w: Any, s: Sys, id: string, args: Any): Promise<string> => {
  const r = await X.tool(w, nameOf(id), args, s.id);
  if (!r.proposalId) throw new Error(`propose ${id}: ${JSON.stringify(r).slice(0, 300)}`);
  return r.proposalId as string;
};
const st = async (id: string) => (await X.prop(id)).status as string;

async function db(): Promise<void> {
  const A = M.act;
  // one run per state for the shared cases
  const V1 = await withRun("หนึ่ง", 1, true, "2026-10", "DRAFT");
  const V2 = await withRun("สอง", 2, true, "2026-10", "DRAFT");
  const NB = await withRun("สองไม่มีสมุด", 2, false, "2026-10", "DRAFT");
  const v1Ap = await addRun(V1.s, "2026-09", "APPROVED");
  const v2Ap = await addRun(V2.s, "2026-09", "APPROVED");
  const nbAp = await addRun(NB.s, "2026-09", "APPROVED");
  const v2Old = await addRun(V2.s, "2025-12", "APPROVED", "2025-12-25");
  const bk2 = (await M.SYS.createSystem(TA, "ACCOUNT", `สมุดสำรอง ${X.tag}`)).id as string;
  /** args that can be proposed for every op on system V2 */
  const ARGS: Record<string, Any> = {
    "salaryProfiles.put": { employeeId: V2.s.emp.E1, baseSalarySatang: 3_300_000 }, "payrollRuns.create": { period: "2026-11", payDate: "2026-11-28" }, "payrollRuns.recompute": { runId: V2.id }, "payrollRuns.delete": { runId: V2.id }, "payrollRuns.approve": { runId: V2.id },
    "payrollRuns.pay": { runId: v2Ap, financeAccountId: V2.s.fin, paidOn: "2026-10-01" }, "payrollRuns.payAsCalculated": { runId: v2Old, financeAccountId: V2.s.fin, paidOn: "2026-01-05", reason: "จ่ายตามสลิปเดิม" }, "payrollRuns.recalculatePayYear": { runId: v2Old, paidOn: "2026-01-05" },
    "payrollRuns.reverse": { runId: v2Ap, reason: "ทดสอบกลับรายการ" }, "attendanceDeductions.sync": { period: "2026-10" }, "workEntries.finalize": { period: "2026-11" }, "payrollSettings.engine": { engineVersion: 2, catCapBp: 900 }, "payrollSettings.book": { bookId: bk2 }, "payrollSettings.payAccount": { financeAccountId: V2.s.fin },
    "payrollSettings.posting": { on: false }, "payrollSettings.attendancePay": { enabled: true },
  };
  const restOf = (o: Any, args: Any) => {
    const rest = { ...args };
    const path = (o.path as string).replace(/\{(\w+)\}/g, (_: string, k: string) => { const v = rest[k]; delete rest[k]; return v; });
    return [o.method, path, rest] as const;
  };
  // ── G1 G2 ──
  if (on("G1")) {
    const full = await X.key("full", PAY_SCOPES, V2.s.id);
    const r0 = await X.raw(V2.s);
    const bad: string[] = [];
    for (const o of MINE) {
      const r = await X.rest(full, ...restOf(o, ARGS[o.id]));
      if (r.code !== "403:human_confirmation_required" || !String(r.body.error?.hint).includes(o.tool.name)) bad.push(`${o.id}=${r.code}`);
    }
    ck("G1", { all: bad.length === 0, same: (await X.raw(V2.s)) === r0 }, bad.join(" "));
    const legacy = { read: ["hr.employee.read", "hr.roster.read", "hr.leave.read"], leave: ["hr.employee.read", "hr.leave.read", "hr.leave.request", "hr.leave.decide"], pay: ["hr.employee.read", "hr.payroll.read"] };
    const b2: string[] = [];
    for (const [n, sc] of Object.entries(legacy)) {
      const k = await X.key(n, sc, V2.s.id);
      for (const o of MINE) {
        const r = await X.rest(k, ...restOf(o, ARGS[o.id]));
        const t = await X.tool(k, o.tool.name, ARGS[o.id], V2.s.id);
        if (r.st !== 403 || t.proposalId || !t.error) b2.push(`${n}/${o.id}=${r.code}/${JSON.stringify(t).slice(0, 60)}`);
      }
    }
    const wr = await X.key("write", ["hr.payroll.write", "hr.employee.read"], V2.s.id);
    const py = await X.key("pay", ["hr.payroll.pay"], V2.s.id);
    const only = [await X.tool(wr, nameOf("payrollRuns.pay"), ARGS["payrollRuns.pay"], V2.s.id), await X.tool(wr, nameOf("payrollRuns.reverse"), ARGS["payrollRuns.reverse"], V2.s.id), await X.tool(py, nameOf("payrollRuns.approve"), ARGS["payrollRuns.approve"], V2.s.id), await X.tool(py, nameOf("payrollRuns.recalculatePayYear"), ARGS["payrollRuns.recalculatePayYear"], V2.s.id)];
    ck("G2", { all: b2.length === 0, split: only.every((t) => t.error && !t.proposalId), same: (await X.raw(V2.s)) === r0 }, `${b2.slice(0, 4).join(" ")} ${JSON.stringify(only).slice(0, 400)}`);
  }
  // ── G3 G4 matrix: the proposer (an owner) is turned into each person before pressing confirm ──
  if (on("G3")) {
    const OWNERS = ["payrollSettings.engine", "payrollSettings.book", "payrollSettings.payAccount", "payrollSettings.posting", "payrollSettings.attendancePay"];
    const MAKE = ["payrollRuns.create", "payrollRuns.recompute", "payrollRuns.delete"];
    const RUNS = [...MAKE, "payrollRuns.approve", "payrollRuns.pay", "payrollRuns.payAsCalculated", "payrollRuns.recalculatePayYear", "payrollRuns.reverse"];
    const want: Record<string, string[]> = {
      mgrBlind: [], mgrPay: ["salaryProfiles.put", ...RUNS, "workEntries.finalize"], mgrPay1: ["salaryProfiles.put", "workEntries.finalize"], staffAll: ["salaryProfiles.put", ...RUNS, "workEntries.finalize"],
      staffCreate: ["salaryProfiles.put", ...MAKE, "workEntries.finalize"], staffRead: ["workEntries.finalize"], staffAtt: ["workEntries.finalize", "attendanceDeductions.sync"], staff: [], owner: MINE.map((o) => o.id),
    };
    const co = W.owner2;
    const as = async (w: Who) => P.membership.updateMany({ where: { userId: co.id, tenantId: TA }, data: { role: w.role, unitAccess: w.unitAccess, permissions: w.permissions } });
    const bad: string[] = [];
    let no = 0;
    const r0 = await X.raw(V2.s);
    for (const [who, ok] of Object.entries(want)) for (const o of MINE) {
      await as(W.owner);
      const id = await propose(co, V2.s, o.id, ARGS[o.id]);
      const w = (W as Any)[who] as Who;
      await as(w);
      const p = await X.prop(id);
      const pre = await M.BR.hrOpPreClaim({ tenantId: TA, proposalId: id, userId: co.id, role: w.role }, p.kind, p.payload);
      if ((pre === null) !== ok.includes(o.id)) bad.push(`${who}/${o.id}: pre=${pre}`);
      // the declared gate alone (personKeys + personGate) must already decide — the target reader behind it is a second layer
      const gate = AC.hrPersonCanOp(await ACT.loadHrPerson(TA, co.id, w.role), o);
      if (gate !== ok.includes(o.id)) bad.push(`${who}/${o.id}: gate=${gate}`);
      if (!ok.includes(o.id)) {
        no++;
        const r = await X.confirm1(co, id, true);
        if (r.ok || (await st(id)) !== "PENDING") bad.push(`${who}/${o.id}: ${r.ok} ${await st(id)}`);
      }
      await P.aiProposal.update({ where: { id }, data: { status: "REJECTED" } });
    }
    // the branch of the employee: a one-branch viewer may set E1 (own branch), not E2
    await as(W.owner);
    const e2 = await propose(co, V2.s, "salaryProfiles.put", { employeeId: V2.s.emp.E2, baseSalarySatang: 9_900_000 });
    await as(W.mgrPay1);
    const far = await X.confirm1(co, e2, true);
    const farP = await X.tool(W.mgrPay1, nameOf("salaryProfiles.put"), { employeeId: V2.s.emp.E2, baseSalarySatang: 9_900_000 }, V2.s.id);
    const near = await X.tool(W.mgrPay1, nameOf("salaryProfiles.put"), { employeeId: V2.s.emp.E1, baseSalarySatang: 9_900_000 }, V2.s.id);
    await as(W.owner);
    const audits = await P.auditLog.count({ where: { tenantId: TA, action: "hr.ai.proposal.refused" } });
    ck("G3", { matrix: bad.length === 0, refusedMany: no > 80, same: (await X.raw(V2.s)) === r0, branch: !far.ok && (await st(e2)) === "PENDING" && !farP.proposalId && !!near.proposalId, audited: audits > no }, `${no}/${audits} ${bad.slice(0, 6).join(" | ")} ${far.note} ${JSON.stringify(farP).slice(0, 120)} ${JSON.stringify(near).slice(0, 200)}`);

    const b4: string[] = [];
    const s = V1.s;
    const seen: Record<string, number> = {};
    const row = await P.hrPayrollRun.findUnique({ where: { id: V1.id }, include: { items: true } });
    const CALL: [string, () => Promise<Any>][] = [
      ["salaryProfiles.put", () => A.setSalaryProfileAction(form(s, { employeeId: s.emp.E1, baseSalaryBaht: "99", children: "0" }))], ["payrollRuns.create", () => A.createPayrollRunAction(null, form(s, { periodKey: "2026-05", payDate: "2026-05-30" }))], ["payrollRuns.recompute", () => A.recomputeDraftRunAction(form(s, { runId: V1.id }))],
      ["payrollRuns.delete", () => A.deleteDraftRunAction(form(s, { runId: V1.id }))], ["payrollRuns.approve", () => A.approvePayrollRunAction(form(s, { runId: V1.id, expectNet: row.totalNetSatang, expectItems: 2 }))], ["payrollRuns.pay", () => A.markPaidAction(form(s, { runId: v1Ap }))], ["payrollRuns.reverse", () => A.reverseRunAction(form(s, { runId: v1Ap }))],
      ["payrollSettings.engine", () => A.setPayrollEngineAction(form(s, { engineVersion: 2 }))], ["payrollSettings.book", () => A.setPayrollBookAction(form(s, { accountSystemId: "" }))], ["payrollSettings.payAccount", () => A.setPayrollPayAccountAction(form(s, { financeAccountId: "" }))], ["payrollSettings.posting", () => A.setPayrollPostingAction(form(s, { on: "0" }))], ["payrollSettings.attendancePay", () => A.saveAttendancePayPolicyAction(form(s, { enabled: "on", freeMin: "0", stepMin: "1" }))],
      ["attendanceDeductions.sync", () => A.syncAttendanceDeductionsAction(form(s, { periodKey: "2026-10" }))], ["workEntries.finalize", () => A.finalizeWorkEntriesAction(form(s, { periodKey: "2026-10" }))],
    ];
    const q0 = await X.raw(s);
    for (const [who, ok] of Object.entries(want)) for (const [id, fn] of CALL) {
      if (ok.includes(id)) continue; // who the screen lets through is proven row by row in qc-hr-api-7
      const r = await X.screen((W as Any)[who], fn);
      seen[r.ok ? "yes" : "no"] = (seen[r.ok ? "yes" : "no"] ?? 0) + 1;
      if (r.ok) b4.push(`${who}/${id}: ${r.note} ${JSON.stringify(r.v)}`);
    }
    ck("G4", { refused: b4.length === 0, same: (await X.raw(s)) === q0, many: (seen.no ?? 0) > 60 }, `${JSON.stringify(seen)} ${b4.slice(0, 5).join(" | ")}`);
  }
  // ── B1 B2 stale ──
  if (on("B1")) {
    const bad: string[] = [];
    const one = async (s: Sys, id: string, args: Any, runId: string, mode: "before" | "between") => {
      const p = await propose(W.owner, s, id, args);
      if (mode === "between") { const r = await X.confirm1(W.owner, p); if (!r.needsSecondConfirm && !NORMAL_RISK.includes(id)) bad.push(`${id}: no second step`); if (!r.needsSecondConfirm) return; }
      await swapLines(runId);
      const r0 = await X.raw(s);
      const r = mode === "before" ? await X.confirm(W.owner, p) : await X.confirm1(W.owner, p, true);
      if (r.ok || (await st(p)) !== "FAILED" || (await X.raw(s)) !== r0) bad.push(`${mode}/${id}: ok=${r.ok} ${r.note} ${await st(p)}`);
      await swapLines(runId);
    };
    const cases = (mode: "before" | "between") => [
      () => one(V1.s, "payrollRuns.approve", { runId: V1.id }, V1.id, mode), () => one(V1.s, "payrollRuns.delete", { runId: V1.id }, V1.id, mode), () => one(V1.s, "payrollRuns.pay", { runId: v1Ap }, v1Ap, mode), () => one(V1.s, "payrollRuns.reverse", ARGS2(v1Ap), v1Ap, mode),
      () => one(V2.s, "payrollRuns.approve", { runId: V2.id }, V2.id, mode), () => one(V2.s, "payrollRuns.delete", { runId: V2.id }, V2.id, mode), () => one(V2.s, "payrollRuns.pay", ARGS["payrollRuns.pay"], v2Ap, mode), () => one(V2.s, "payrollRuns.payAsCalculated", ARGS["payrollRuns.payAsCalculated"], v2Old, mode),
      () => one(V2.s, "payrollRuns.recalculatePayYear", ARGS["payrollRuns.recalculatePayYear"], v2Old, mode), () => one(V2.s, "payrollRuns.reverse", ARGS["payrollRuns.reverse"], v2Ap, mode), () => one(NB.s, "payrollRuns.pay", { runId: nbAp }, nbAp, mode),
    ];
    const ARGS2 = (runId: string) => ({ runId, reason: "ทดสอบกลับรายการ" });
    for (const f of cases("before")) await f().catch((e) => bad.push(`before: ${errText(e)}`));
    await one(V1.s, "payrollRuns.recompute", { runId: V1.id }, V1.id, "before").catch((e) => bad.push(errText(e)));
    await one(V2.s, "payrollRuns.recompute", { runId: V2.id }, V2.id, "before").catch((e) => bad.push(errText(e)));
    const sp = await propose(W.owner, V1.s, "salaryProfiles.put", { employeeId: V1.s.emp.E1, baseSalarySatang: 7_000_000 });
    await P.hrSalaryProfile.updateMany({ where: { employeeId: V1.s.emp.E1 }, data: { baseSalarySatang: 3_050_000 } });
    const sr = await X.confirm(W.owner, sp);
    const kept = (await P.hrSalaryProfile.findFirst({ where: { employeeId: V1.s.emp.E1 } })).baseSalarySatang === 3_050_000;
    await P.hrSalaryProfile.updateMany({ where: { employeeId: V1.s.emp.E1 }, data: { baseSalarySatang: 3_000_000 } });
    const cr = await propose(W.owner, V1.s, "payrollRuns.create", { period: "2026-08", payDate: "2026-08-30" });
    await P.hrSalaryProfile.updateMany({ where: { employeeId: V1.s.emp.E1 }, data: { ssoEligible: true } });
    const crr = await X.confirm(W.owner, cr);
    // a real recompute (not a hand edit) with the same totals also counts as another version of the run
    const rp = await propose(W.owner, NB.s, "payrollRuns.approve", { runId: NB.id });
    await P.hrPayrollRun.update({ where: { id: NB.id }, data: { note: "คำนวณใหม่ 2026-10-01 10:00 น." } });
    const rr = await X.confirm(W.owner, rp);
    ck("B1", { runs: bad.length === 0, salary: !sr.ok && kept, create: !crr.ok && !(await X.runRow(V1.s, "2026-08")), recomputed: !rr.ok && (await st(rp)) === "FAILED" }, `${bad.slice(0, 5).join(" | ")} ${sr.note} ${crr.note} ${rr.note}`);
    bad.length = 0;
    for (const f of cases("between")) await f().catch((e) => bad.push(`between: ${errText(e)}`));
    chk("B2", bad.length === 0, "all refused", bad.slice(0, 5).join(" | "));
  }
  // ── B3 B4 inside the service ──
  if (on("B3")) {
    const bad: string[] = [];
    const cases: [string, Sys, string, (e: Any) => Promise<Any>, string, Any][] = [
      ["approve v1", V1.s, V1.id, (e) => M.PG.approvePayrollRunAs(cx(V1.s), own, { runId: V1.id, expect: { totalNetSatang: e.totalNetSatang, itemCount: e.itemCount, itemsDigest: e.itemsDigest } }), "payrollRuns.approve", { runId: V1.id }],
      ["approve v2", V2.s, V2.id, (e) => M.PG.approvePayrollRunAs(cx(V2.s), own, { runId: V2.id, expect: { totalNetSatang: e.totalNetSatang, itemCount: e.itemCount, itemsDigest: e.itemsDigest } }), "payrollRuns.approve", { runId: V2.id }],
      ["pay v1", V1.s, v1Ap, (e) => M.PG.payPayrollRunAs(cx(V1.s), own, { runId: v1Ap }, { expect: e }), "payrollRuns.pay", { runId: v1Ap }],
      ["pay booked", V2.s, v2Ap, (e) => M.PG.payPayrollRunAs(cx(V2.s), own, { runId: v2Ap, financeAccountId: V2.s.fin }, { expect: e }), "payrollRuns.pay", ARGS["payrollRuns.pay"]],
      ["pay no book", NB.s, nbAp, (e) => M.PG.payPayrollRunAs(cx(NB.s), own, { runId: nbAp }, { expect: e }), "payrollRuns.pay", { runId: nbAp }],
      ["keep year", V2.s, v2Old, (e) => M.PG.payPayrollRunAs(cx(V2.s), own, { runId: v2Old, financeAccountId: V2.s.fin, paidOn: "2026-01-05", yearChoice: "pay_as_calculated", yearReason: "ทดสอบ ข้ามปี" }, { expect: e }), "payrollRuns.payAsCalculated", ARGS["payrollRuns.payAsCalculated"]],
      ["recalc year", V2.s, v2Old, (e) => M.PG.payPayrollRunAs(cx(V2.s), own, { runId: v2Old, paidOn: "2026-01-05", financeAccountId: V2.s.fin, yearChoice: "recalculate" }, { expect: e }), "payrollRuns.recalculatePayYear", ARGS["payrollRuns.recalculatePayYear"]],
      ["reverse v1", V1.s, v1Ap, (e) => M.PG.reversePayrollRunAs(cx(V1.s), own, { runId: v1Ap }, { expect: e }), "payrollRuns.reverse", { runId: v1Ap, reason: "ทดสอบ" }],
      ["reverse booked", V2.s, v2Ap, (e) => M.PG.reversePayrollRunAs(cx(V2.s), own, { runId: v2Ap }, { expect: e }), "payrollRuns.reverse", ARGS["payrollRuns.reverse"]],
      ["reverse no book", NB.s, nbAp, (e) => M.PG.reversePayrollRunAs(cx(NB.s), own, { runId: nbAp }, { expect: e }), "payrollRuns.reverse", { runId: nbAp, reason: "ทดสอบ" }],
      ["delete v1", V1.s, V1.id, (e) => M.PG.deleteDraftPayrollRunAs(cx(V1.s), own, { runId: V1.id }, { expect: e }), "payrollRuns.delete", { runId: V1.id }],
      ["delete v2", V2.s, V2.id, (e) => M.PG.deleteDraftPayrollRunAs(cx(V2.s), own, { runId: V2.id }, { expect: e }), "payrollRuns.delete", { runId: V2.id }],
      ["recompute v1", V1.s, V1.id, (e) => M.PG.recomputePayrollRunAs(cx(V1.s), own, { runId: V1.id }, { expect: e }), "payrollRuns.recompute", { runId: V1.id }],
      ["recompute v2", V2.s, V2.id, (e) => M.PG.recomputePayrollRunAs(cx(V2.s), own, { runId: V2.id }, { expect: e }), "payrollRuns.recompute", { runId: V2.id }],
    ];
    const b4: string[] = [];
    for (const [n, s, runId, call, opId, args] of cases) try {
      const f = await M.PG.payrollRunFactsAs(cx(s), own, { runId });
      const e = { status: f.status, totalNetSatang: f.netSatang, itemCount: f.count, itemsDigest: f.digest };
      const p = await X.prop(await propose(W.owner, s, opId, args));
      await swapLines(runId);
      const r0 = await X.raw(s);
      const r = await call(e);
      if (r.ok || r.code !== "STALE" || (await X.raw(s)) !== r0) bad.push(`${n}: ${JSON.stringify(r).slice(0, 160)}`);
      // the op handler itself, with the figures of the card and no basis check in front of it
      const actor = ACT.hrPersonActor("user", cx(s), await ACT.loadHrPerson(TA, W.owner.id), op(opId));
      ACT.bindHrOp(actor, opId, p.payload.expect);
      const h = await RUN.runOpAsActor(op(opId), actor, { input: p.payload.input, params: p.payload.params, requestId: "qc" }).then(() => "ok", (x: Any) => String(x.hint));
      if (h !== "code=STALE" || (await X.raw(s)) !== r0) b4.push(`${n}: ${h}`);
      await swapLines(runId);
      for (const [k, v] of [["totalNetSatang", 1], ["itemCount", 1], ["status", "REVERSED"]] as const) if (!n.startsWith("approve")) { const y = await call({ ...e, [k]: v }); if (y.ok || y.code !== "STALE") bad.push(`${n}.${k}: ${JSON.stringify(y).slice(0, 120)}`); }
      if ((await X.raw(s)) === r0) bad.push(`${n}: control (swap back) failed`);
    } catch (e) {
      (bad.push(`${n}: ${errText(e)}`), b4.push(`${n}: ${errText(e)}`)); // an earlier case went through although it was stale
    }
    chk("B3", bad.length === 0, "STALE ×", bad.slice(0, 6).join(" | "));
    chk("B4", b4.length === 0, "STALE ×", b4.slice(0, 6).join(" | "));
  }
  // ── B5 default account / book link change after proposing ──
  if (on("B5")) {
    const { s } = V2;
    await M.PAY.setPayrollPayAccount(cx(s), own, { financeAccountId: s.fin });
    const fin2 = await X.finance(TA, s.book!, "เงินสด");
    const p = await propose(W.owner, s, "payrollRuns.pay", { runId: v2Ap });
    await M.PAY.setPayrollPayAccount(cx(s), own, { financeAccountId: fin2 });
    const r = await X.confirm(W.owner, p);
    const q = await propose(W.owner, s, "payrollRuns.approve", { runId: V2.id });
    await M.PAY.setPayrollPosting(cx(s), own, { on: false });
    const r2 = await X.confirm(W.owner, q);
    await M.PAY.setPayrollPosting(cx(s), own, { on: true });
    const c = await propose(W.owner, V1.s, "payrollRuns.create", { period: "2026-08", payDate: "2026-08-30" });
    await X.setEngine(V1.s.id, 2);
    const r3 = await X.confirm(W.owner, c);
    await X.setEngine(V1.s.id, 1);
    ck("B5", { account: !r.ok && (await P.hrPayrollRun.findUnique({ where: { id: v2Ap } })).status === "APPROVED", link: !r2.ok && (await P.hrPayrollRun.findUnique({ where: { id: V2.id } })).status === "DRAFT", engine: !r3.ok && !(await X.runRow(V1.s, "2026-08")) }, `${r.note} | ${r2.note} | ${r3.note}`);
  }
  // ── T1 T2 T3 state machine ──
  if (on("T1")) {
    const { s, id } = await withRun("สถานะ", 2, true, "2026-10", "APPROVED");
    const h1 = await withRun("สถานะหนึ่ง", 1, true, "2026-10", "APPROVED");
    const bad: string[] = [];
    const no = async (sy: Sys, opId: string, args: Any, re: RegExp) => { const r = await X.tool(W.owner, nameOf(opId), args, sy.id); if (r.proposalId || !re.test(r.error ?? "")) bad.push(`${opId}: ${JSON.stringify(r).slice(0, 200)}`); };
    // T2: one proposal, pressed again, then the handler again with the same figures
    const eff = async (sy: Sys, opId: string, args: Any) => {
      const p = await propose(W.owner, sy, opId, args);
      const pl = (await X.prop(p)).payload;
      const r = await X.confirm(W.owner, p);
      const after = await X.raw(sy);
      const again = await X.confirm1(W.owner, p, true);
      const actor = ACT.hrPersonActor("user", cx(sy), await ACT.loadHrPerson(TA, W.owner.id), op(opId));
      ACT.bindHrOp(actor, opId, pl.expect);
      const h = await RUN.runOpAsActor(op(opId), actor, { input: pl.input, params: pl.params, requestId: "qc", idempotencyKey: p }).then(() => "ok", (x: Any) => String(x.hint));
      if (!r.ok || again.ok || h === "ok" || (await X.raw(sy)) !== after) bad.push(`replay ${opId}: ${r.ok} ${r.note} ${again.ok} ${h}`);
      return h;
    };
    const codes: string[] = [];
    codes.push(await eff(s, "payrollRuns.pay", { runId: id, financeAccountId: s.fin }), await eff(h1.s, "payrollRuns.pay", { runId: h1.id }));
    await no(s, "payrollRuns.pay", { runId: id, financeAccountId: s.fin }, /จ่ายไปแล้ว/);
    await no(h1.s, "payrollRuns.pay", { runId: h1.id }, /จ่ายไปแล้ว/);
    await no(s, "payrollRuns.approve", { runId: id }, /อนุมัติหรือจ่ายไปแล้ว/);
    for (const o of ["payrollRuns.recompute", "payrollRuns.delete"]) await no(s, o, { runId: id }, /ยังเป็นร่าง/);
    await no(s, "payrollRuns.create", { period: "2026-10", payDate: "2026-10-30" }, /มีรอบจ่ายงวด/);
    codes.push(await eff(s, "payrollRuns.reverse", { runId: id, reason: "ทดสอบ กลับ" }), await eff(h1.s, "payrollRuns.reverse", { runId: h1.id, reason: "ทดสอบ กลับ" }));
    await no(s, "payrollRuns.reverse", { runId: id, reason: "ทดสอบ กลับ" }, /กลับรายการไปแล้ว|กลับรายการ/);
    await no(s, "payrollRuns.pay", { runId: id }, /อนุมัติรอบก่อน/);
    codes.push(await eff(s, "payrollRuns.create", { period: "2026-10", payDate: "2026-10-30" }));
    const d = await X.runRow(s, "2026-10");
    await no(s, "payrollRuns.reverse", { runId: d.id, reason: "ทดสอบ กลับ" }, /ลบร่าง/);
    codes.push(await eff(s, "payrollRuns.approve", { runId: d.id }));
    const wr = [await M.PG.payPayrollRunAs(cx(h1.s), own, { runId: h1.id }), await M.PG.approvePayrollRunAs(cx(s), own, { runId: d.id, expect: { totalNetSatang: d.totalNetSatang, itemCount: 2 } }), await M.PG.reversePayrollRunAs(cx(s), own, { runId: id })];
    ck("T1", { all: bad.length === 0, wrap: wr.map((r) => r.code).join() === "NOT_APPROVED,NOT_DRAFT,ALREADY_REVERSED" }, `${bad.slice(0, 5).join(" | ")} ${wr.map((r) => r.code)}`);
    ck("T2", { all: !bad.some((b) => b.startsWith("replay")), codes: codes.join() === "code=ALREADY_PAID,code=ALREADY_PAID,code=ALREADY_REVERSED,code=ALREADY_REVERSED,code=DUPLICATE,code=NOT_DRAFT" }, codes.join());
    const [p1, p2] = [await propose(W.owner, s, "payrollRuns.pay", { runId: d.id, financeAccountId: s.fin }), await propose(W.owner2, s, "payrollRuns.pay", { runId: d.id, financeAccountId: s.fin })];
    const two = await Promise.all([X.confirm(W.owner, p1), X.confirm(W.owner2, p2)]);
    const ent = await P.accountJournalEntry.count({ where: { idempotencyKey: `hr-payroll#${d.id}#pay` } });
    ck("T3", { one: two.filter((r) => r.ok).length === 1, paid: (await P.hrPayrollRun.findUnique({ where: { id: d.id } })).status === "PAID", entry: ent === 1, event: (await P.outboxEvent.count({ where: { idempotencyKey: `hr.payroll.paid#${d.id}` } })) === 1 }, JSON.stringify(two));
  }
  // ── F1 posting fails ──
  if (on("F1")) {
    const out: Record<string, boolean> = {};
    const notes: string[] = [];
    for (const e of [1, 2] as const) {
      const { s, id } = await withRun(`งวดปิด${e}`, e, true, "2026-07", "DRAFT");
      await P.accountPeriod.create({ data: { tenantId: TA, systemId: s.book!, periodKey: "2026-07", status: "CLOSED", closedAt: new Date() } });
      const p = await propose(W.owner, s, "payrollRuns.approve", { runId: id });
      const r = await X.confirm(W.owner, p);
      notes.push(r.note);
      out[`approve${e}`] = !r.ok && (await st(p)) === "FAILED" && (await P.hrPayrollRun.findUnique({ where: { id } })).status === "DRAFT" && (await X.journalOf(s)).length === 0 && (e === 1 ? /ยังเป็นร่าง/ : /งวดบัญชี|ปิด/).test(r.note) && !/เรียบร้อยแล้ว/.test(r.note);
      if (e === 1) continue;
      await P.accountPeriod.updateMany({ where: { systemId: s.book! }, data: { status: "OPEN" } });
      const r2 = await X.confirm(W.owner, await propose(W.owner, s, "payrollRuns.approve", { runId: id }));
      await P.accountPeriod.create({ data: { tenantId: TA, systemId: s.book!, periodKey: "2026-08", status: "CLOSED", closedAt: new Date() } });
      const q = await propose(W.owner, s, "payrollRuns.pay", { runId: id, financeAccountId: s.fin, paidOn: "2026-08-03" });
      const r3 = await X.confirm(W.owner, q);
      notes.push(r2.note, r3.note);
      out.pay = r2.ok && !r3.ok && (await st(q)) === "FAILED" && (await P.hrPayrollRun.findUnique({ where: { id } })).status === "APPROVED" && (await X.journalOf(s)).length === 1;
    }
    ck("F1", out, notes.join(" | "));
  }
  // ── D1 self-dealing ──
  if (on("D1")) {
    const { s, id } = await withRun("ตัวเอง", 2, false, "2026-10", "DRAFT");
    const w = W.staffAll;
    await P.hrPayrollRun.update({ where: { id }, data: { createdById: w.id, stepsJson: { makers: [w.id] } } });
    const mk = await X.tool(w, nameOf("payrollRuns.approve"), { runId: id }, s.id);
    const row = await P.hrPayrollRun.findUnique({ where: { id }, include: { items: true } });
    const scr = await X.screen(w, () => A.approveRunV2Action(form(s, { runId: id, net: row.totalNetSatang, items: 2 })));
    await P.hrPayrollRun.update({ where: { id }, data: { createdById: W.owner.id, stepsJson: { makers: [W.owner.id] } } });
    await P.hrEmployee.update({ where: { id: s.emp.E1 }, data: { linkedUserId: w.id } });
    const op1 = await X.tool(w, nameOf("payrollRuns.approve"), { runId: id }, s.id);
    const scr2 = await X.screen(w, () => A.approveRunV2Action(form(s, { runId: id, net: row.totalNetSatang, items: 2 })));
    const sal = await X.run(w, s, nameOf("salaryProfiles.put"), { employeeId: s.emp.E1, baseSalarySatang: 9_000_000 });
    // the approver becomes the maker between proposing and confirming ⇒ refused before the claim, waits for somebody else
    await P.hrEmployee.update({ where: { id: s.emp.E1 }, data: { linkedUserId: null } });
    const p = await propose(w, s, "payrollRuns.approve", { runId: id });
    await P.hrPayrollRun.update({ where: { id }, data: { stepsJson: { makers: [w.id] } } });
    const late = await X.confirm1(w, p, true);
    const v1 = await withRun("ตัวเองหนึ่ง", 1, false, "2026-10", "DRAFT");
    await P.hrEmployee.update({ where: { id: v1.s.emp.E1 }, data: { linkedUserId: w.id } });
    const own1 = await X.run(w, v1.s, nameOf("payrollRuns.approve"), { runId: v1.id });
    ck("D1", { maker: /คนสร้างรอบ/.test(mk.error ?? "") && !scr.ok && /คนสร้างรอบ/.test(scr.note), own: /เงินเดือนของคุณเอง/.test(op1.error ?? "") && !scr2.ok && /เงินเดือนของคุณเอง/.test(scr2.note), salary: sal.ok && sal.card.includes("เงินเดือนของผู้สั่งเอง"), late: !late.ok && (await st(p)) === "PENDING", v1: own1.ok && own1.card.includes("เงินเดือนของผู้สั่งเอง") }, `${mk.error} | ${scr.note} | ${op1.error} | ${scr2.note} | ${sal.note} | ${late.note} | ${own1.note}`);
  }
  // ── N1 foreign ids ──
  if (on("N1")) {
    const F = await X.system("ร้านอื่น", 2, true, TB);
    await X.profile(F, "E1", 3_000_000);
    const fr = (await P.hrPayrollRun.create({ data: { tenantId: TB, systemId: F.id, periodKey: "2026-10", payDate: new Date(), status: "APPROVED" } })).id as string;
    const bad: string[] = [];
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const key = await X.key("n1", PAY_SCOPES, V2.s.id);
    for (const w of [W.owner, key]) for (const o of MINE.filter((y) => y.path.includes("{"))) {
      const f = o.path.includes("{runId}") ? "runId" : "employeeId";
      const errs = [];
      for (const v of f === "runId" ? [fr, V1.id, "nope"] : [F.emp.E1, V1.s.emp.E1, "nope"]) errs.push((await X.tool(w, o.tool.name, { ...ARGS[o.id], [f]: v }, V2.s.id)).error ?? "PROPOSED");
      if (new Set(errs).size !== 1 || errs[0] === "PROPOSED") bad.push(`${o.id}: ${[...new Set(errs)].join(" / ")}`);
      const sy = await X.tool(w, o.tool.name, { ...ARGS[o.id], [f]: f === "runId" ? fr : F.emp.E1, hrSystemId: F.id }, V2.s.id);
      if (!sy.error) bad.push(`${o.id}: other shop's system`);
    }
    for (const [o, a] of [["payrollSettings.book", { bookId: F.book }], ["payrollSettings.payAccount", { financeAccountId: F.fin }], ["payrollRuns.pay", { ...ARGS["payrollRuns.pay"], financeAccountId: F.fin }], ["payrollRuns.pay", { ...ARGS["payrollRuns.pay"], financeAccountId: V1.s.fin }], ["attendanceDeductions.sync", { period: "2026-10", after: F.emp.E1 }]] as const) {
      const r = await X.tool(W.owner, nameOf(o), a, V2.s.id);
      if (!r.error || JSON.stringify(r).includes("ร้านอื่น")) bad.push(`${o}: ${JSON.stringify(r).slice(0, 150)}`);
    }
    ck("N1", { all: bad.length === 0, none: (await P.aiProposal.count({ where: { tenantId: TA } })) === n0 }, bad.slice(0, 5).join(" | "));
  }
  // ── S1 S2 settings ──
  if (on("S1")) {
    const [a, b] = [await X.system("ตั้งเอ", 1, false), await X.system("ตั้งบี", 1, false)];
    const bk = async (n: string) => { const id = (await M.SYS.createSystem(TA, "ACCOUNT", `สมุด ${n} ${X.tag}`)).id as string; X.labels.set(id, "BOOK2"); return id; };
    const [ba, bb] = [await bk("ตั้งเอ"), await bk("ตั้งบี")];
    const bad: string[] = [];
    const cards: Record<string, string> = {};
    const link = async (s: Sys, book: string) => (await P.accountSystemLink.findMany({ where: { tenantId: TA, linkedKind: "HR", linkedId: s.id }, select: { systemId: true, enabled: true, config: true } })).map((l: Any) => JSON.stringify([l.systemId === book, l.enabled, l.config])).sort().join();
    const step = async (n: string, id: string, args: Any, scr: () => Promise<Any>) => {
      const t = await X.run(W.owner, a, nameOf(id), args);
      cards[n] = `${t.card}\n${t.note}`;
      const s = await X.screen(W.owner, scr);
      const d = [...(await X.diff(a, b)), ...((await link(a, ba)) === (await link(b, bb)) ? [] : [`links ${await link(a, ba)} ≠ ${await link(b, bb)}`])];
      if (!t.ok || !s.ok || d.length || !t.held) bad.push(`${n}: ${t.ok} ${t.note} / ${s.ok} ${s.note} / ${d[0] ?? ""}`);
    };
    await step("engine", "payrollSettings.engine", { engineVersion: 2, catCapBp: 1500, totalCapBp: 2500 }, () => A.setPayrollEngineAction(form(b, { engineVersion: 2, catCapPct: "15", totalCapPct: "25" })));
    await step("book", "payrollSettings.book", { bookId: ba }, () => A.setPayrollBookAction(form(b, { accountSystemId: bb })));
    const [fa, fb] = [await X.finance(TA, ba, "บัญชี 111-2-33333-4"), await X.finance(TA, bb, "บัญชี 111-2-33333-4")];
    X.labels.set(fa, "F2").set(fb, "F2");
    await step("account", "payrollSettings.payAccount", { financeAccountId: fa }, () => A.setPayrollPayAccountAction(form(b, { financeAccountId: fb })));
    await step("off", "payrollSettings.posting", { on: false }, () => A.setPayrollPostingAction(form(b, { on: "0" })));
    await step("on", "payrollSettings.posting", { on: true }, () => A.setPayrollPostingAction(form(b, { on: "1" })));
    await step("unlink", "payrollSettings.book", { bookId: null }, () => A.setPayrollBookAction(form(b, { accountSystemId: "" })));
    await step("rule", "payrollSettings.attendancePay", { enabled: true, late: true, earlyOut: false, absent: true, freeMin: 10, stepMin: 5 }, () => A.saveAttendancePayPolicyAction(form(b, { enabled: "on", late: "on", absent: "on", freeMin: "10", stepMin: "5" })));
    await step("engine back", "payrollSettings.engine", { engineVersion: 1, catCapBp: 1000, totalCapBp: 2000 }, () => A.setPayrollEngineAction(form(b, { engineVersion: 1, catCapPct: "10", totalCapPct: "20" })));
    ck("S1", {
      twin: bad.length === 0, engine: /รุ่นเดิม \(1\) → รุ่นใหม่ \(2\)/.test(cards.engine!) && cards.engine!.includes("ม.76") && cards.engine!.includes("10% → 15%"), book: cards.book!.includes("ไม่ลงบัญชี → «สมุด" /* ORACLE-EDIT (HRAPI-INT-2B): names people typed stand in «…» */), account: cards.account!.includes("ยังไม่ตั้ง → «บัญชี") && !cards.account!.includes("33333"),
      off: cards.off!.includes("เปิด → ปิด"), unlink: cards.unlink!.includes("จะถูกล้าง"), rule: cards.rule!.includes("นาทีที่ไม่หักต่อวัน: 0 นาที → 10 นาที"),
    }, `${bad.slice(0, 4).join(" || ")} ${JSON.stringify(cards)}`);
    const no = [await X.tool(W.owner, nameOf("payrollSettings.engine"), { engineVersion: 1 }, V2.s.id), await X.tool(W.owner, nameOf("payrollSettings.book"), { bookId: "nope" }, a.id), await X.tool(W.owner, nameOf("payrollSettings.payAccount"), { financeAccountId: "nope" }, V2.s.id), await X.tool(W.owner, nameOf("payrollSettings.posting"), { on: true }, a.id), await X.tool(W.owner, nameOf("payrollSettings.engine"), { engineVersion: 3 }, a.id), await X.tool(W.owner, nameOf("payrollSettings.attendancePay"), { stepMin: 7 }, a.id), await X.tool(W.owner, nameOf("payrollSettings.attendancePay"), {}, a.id)];
    // the service refuses at confirm: a draft of engine 2 appears after proposing
    const e2 = await withRun("ร่างโผล่", 2, false, "2026-10", "DRAFT");
    await P.hrPayrollRun.update({ where: { id: e2.id }, data: { status: "REVERSED" } });
    const p = await propose(W.owner, e2.s, "payrollSettings.engine", { engineVersion: 1 });
    await P.hrPayrollRun.update({ where: { id: e2.id }, data: { status: "DRAFT" } });
    const r = await X.confirm(W.owner, p);
    ck("S2", { refused: no.every((y) => y.error && !y.proposalId), draft: /รอบจ่ายร่างของเครื่องรุ่นใหม่/.test(no[0].error), late: !r.ok && (await M.PAY.getPayrollEngine(cx(e2.s))).engineVersion === 2 && (await st(p)) === "FAILED" }, `${JSON.stringify(no).slice(0, 700)} ${r.note}`);
  }
  // ── A1 period prep (finalize → pull hours → sync) ──
  if (on("A1")) {
    const [a, b] = [await X.system("เวลาเอ", 1, false), await X.system("เวลาบี", 1, false)];
    const period = "2026-09";
    for (const s of [a, b]) {
      await X.profile(s, "E1", 3_000_000);
      await X.profile(s, "E2", 2_400_000);
      const shift = (await P.hrShift.create({ data: { tenantId: TA, systemId: s.id, unitId: null, name: "เช้า", startMin: 540, endMin: 1080, breakMin: 60 } })).id;
      for (const k of ["E1", "E2"]) for (const day of ["02", "03", "04"]) await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: s.id, employeeId: s.emp[k], date: new Date(`${period}-${day}T00:00:00Z`), shiftId: shift, unitId: u1, startMin: 540, endMin: 1080, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date("2026-09-01T00:00:00Z") } });
      await P.appSystem.update({ where: { id: s.id }, data: { settings: { hrAttendancePay: { enabled: true, late: true, earlyOut: true, absent: true, freeMin: 0, stepMin: 1 }, hrAttendancePayInForce: [{ from: "2026-01", to: null }] } } });
    }
    const bad: string[] = [];
    const step = async (n: string, w: Who, id: string, args: Any, scr: () => Promise<Any>) => {
      const t = await X.run(w, a, nameOf(id), args);
      const s = await X.screen(w, scr);
      const d = await X.diff(a, b);
      const cnt = async (q: Sys, m: string) => (await P[m].findMany({ where: { systemId: q.id } })).map((r: Any) => JSON.stringify([X.labels.get(r.employeeId), r.date ?? r.workPeriodKey, r.status ?? r.rule, r.amountSatang ?? r.lateMin])).sort().join();
      for (const m of ["hrAttendanceDay", "hrAttendanceDeduction"]) if ((await cnt(a, m)) !== (await cnt(b, m))) d.push(`${m} differs`);
      if (!t.ok || !s.ok || d.length) bad.push(`${n}: ${t.ok} ${t.note} / ${s.ok} ${s.note} / ${d[0] ?? ""}`);
      return t;
    };
    const f1 = await step("finalize", W.owner, "workEntries.finalize", { period }, () => A.finalizeWorkEntriesAction(form(b, { periodKey: period })));
    const dayRows = (await P.hrAttendanceDay.findMany({ where: { systemId: a.id }, select: { employeeId: true, date: true, status: true } })) as Any[];
    const days = dayRows.length;
    const early = await step("sync before hours", W.owner, "attendanceDeductions.sync", { period }, () => A.syncAttendanceDeductionsAction(form(b, { periodKey: period })));
    for (const s of [a, b]) await M.WE.buildWorkEntrySnapshot(cx(s), own, { periodKey: period });
    const sy = await step("sync", W.staffAtt, "attendanceDeductions.sync", { period }, () => A.syncAttendanceDeductionsAction(form(b, { periodKey: period })));
    const made = (await P.hrPayAdjustment.findMany({ where: { systemId: a.id, sourceType: "ABSENT_RULE" } })) as Any[];
    const f2 = await step("finalize again", W.owner, "workEntries.finalize", { period }, () => A.finalizeWorkEntriesAction(form(b, { periodKey: period })));
    const off = await step("rule off", W.owner, "payrollSettings.attendancePay", { enabled: false }, () => A.saveAttendancePayPolicyAction(form(b, { late: "on", earlyOut: "on", absent: "on", freeMin: "0", stepMin: "1" })));
    ck("A1", {
      twin: bad.length === 0, closed: days >= 6 && dayRows.filter((r) => r.status === "ABSENT").length === 6 && new RegExp(`${days} รายการ`).test(f1.note), waits: /ยังคิดไม่ได้ [23] คน/.test(early.note), made: made.length === 2 && made.every((m) => m.status === "PENDING" && m.amountSatang > 0) && /สร้าง 2/.test(sy.note) && /รออนุมัติ/.test(sy.note), none: /ไม่มีวันที่ค้าง/.test(f2.note),
      off: off.card.includes("ยังรออนุมัติ 2 รายการจะถูกถอน") && (await P.hrPayAdjustment.count({ where: { systemId: a.id, status: "PENDING" } })) === 0, money: sy.card.includes(" บาท"),
    }, `${bad.slice(0, 3).join(" || ")} days=${dayRows.map((r) => `${r.date.toISOString().slice(8, 10)}${r.status}`)} ${f1.note} | ${early.note} | ${sy.note} | ${f2.note} | ${sy.card} | ${off.card}`);
  }
  // ── H1 shared room ──
  if (on("H1")) {
    const actor = M.AIA.aiMemberActor(TA, W.owner.id, await X.mem(W.owner));
    const id = (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc room" } })).id as string;
    await P.aiRoom.create({ data: { tenantId: TA, conversationId: id, startedById: W.owner.id, title: "qc room" } });
    const bad: string[] = [];
    for (const o of MINE) {
      const r = await X.tool(W.owner, o.tool.name, ARGS[o.id], V2.s.id, id);
      if (r.error !== PRIVATE) bad.push(`${o.id}: ${JSON.stringify(r).slice(0, 120)}`);
    }
    ck("H1", { all: bad.length === 0, none: (await P.aiProposal.count({ where: { conversationId: id } })) === 0 }, bad.slice(0, 4).join(" | "));
  }
  // ── M1 MCP ──
  if (on("M1")) {
    const k = await X.key("mcp", ["hr.payroll.write", "hr.payroll.pay"], V2.s.id);
    let n = 0;
    const mcp = async (method: string, params: Any) => {
      const s = await (await M.MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }))).text();
      OUT.push({ who: `mcp:${method}`, s });
      return J(s).result;
    };
    const names = ((await mcp("tools/list", {}))?.tools ?? []).map((t: Any) => t.name) as string[];
    const call = (id: string, args: Any) => mcp("tools/call", { name: nameOf(id), arguments: { ...args, intent: "ตั้งเงินเดือนกอไก่ 33000" } });
    const r = await call("salaryProfiles.put", ARGS["salaryProfiles.put"]);
    const a = await call("payrollRuns.approve", { runId: V2.id });
    const text = JSON.stringify([r, a]);
    const id = r?.structuredContent?.proposalId as string;
    const ok = id ? await X.confirm(W.owner, id) : { ok: false, note: JSON.stringify(r) };
    const set = (await P.hrSalaryProfile.findFirst({ where: { employeeId: V2.s.emp.E1 } })).baseSalarySatang === 3_300_000;
    await P.apiKey.update({ where: { id: k.id }, data: { revokedAt: new Date() } });
    const aid = a?.structuredContent?.proposalId as string;
    const rev = await X.confirm(W.owner, aid);
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const lt = JSON.stringify(logs);
    ck("M1", {
      listed: MINE.every((o) => names.includes(o.tool.name)), quiet: !/33,?000|3300000|กอไก่|บาท/.test(text), ok: ok.ok && set, revoked: !rev.ok && (await st(aid)) === "PENDING" && (await P.hrPayrollRun.findUnique({ where: { id: V2.id } })).status === "DRAFT",
      log: logs.filter((l) => MINE.some((o) => o.tool.name === l.tool)).length >= 2 && !/33000|3300000|กอไก่/.test(lt) && !lt.includes(V2.id) && logs.filter((l) => MINE.some((o) => o.tool.name === l.tool)).every((l) => l.argsJson?._masked === "hr_payroll"),
    }, `${names.length} ${text.slice(0, 500)} | ${ok.note} | ${rev.note} | ${lt.slice(0, 400)}`);
  }
  // ── Z0 ──
  {
    const text = [/* ORACLE-EDIT (HRAPI-INT-2): tools/list now carries the INPUT schema of hr_filing_profile_update (ticket 9) with a field named taxId — the name inside that schema is not data; values are still searched there */ ...OUT.map((o) => (o.who === "mcp:tools/list" ? o.s.replaceAll('"taxId":{', '"input field":{') : o.s)), JSON.stringify(await P.aiProposal.findMany({ where: { tenantId: { in: [TA, TB] } } })), JSON.stringify(await P.auditLog.findMany({ where: { tenantId: { in: [TA, TB] } } })), JSON.stringify(await P.mcpCallLog.findMany({ where: { tenantId: { in: [TA, TB] } } }))].join("\n");
    const hits = leaks(text, SEC);
    chk("Z0", hits.length === 0 && text.length > 100_000, "clean", `${text.length} ${hits}`);
  }
  void cardHas;
}

let crashed = "";
try {
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
