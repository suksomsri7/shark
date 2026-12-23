// QC — HR-SCREENFIX-1223: the EXISTING HR screens follow the same rules as the API path. Every check goes through the REAL server action (cookie of the person) and,
//   where an op exists, compares with the op of the assistant/API (twin) and with the rows in the database.
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-screenfix-1223.mts   (QC_ONLY=<part,…> = some parts only)
import { randomUUID } from "node:crypto";
import { type Any, type Base, type Sev, type Who, errText, failedKeys, jsonOf, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { boot, fd, nextP, NOW, type Sys } from "./qc-hr-api-8-lib.mjs";
import { nextScope, settle } from "./qc-hr-api-svc-lib.mjs";

const SUITE = "qc-hr-screenfix-1223";
const CHECKS = `
B2a|C|[action] a stock charge cannot be given back through payroll (own row and carried row) = the op's refusal; no refund row; an ordinary deduction still can
B2b|C|[action] money already given back through payroll (an old refund row, own or carried row) ⇒ withdraw refused, charge untouched; the refund turned down ⇒ allowed
B5|C|[action = op] restoring a person with an old end date: no answer ⇒ refused (as the op) · clear ⇒ in the next payroll run · keep ⇒ not in it
B13|C|[action = op] manager of a branch that only borrowed the person: end employment, pass probation, note, checklist all refused, nothing written; the home branch's manager can
B14|C|[action = op] requests inbox: reject needs hr.payadjust.reject, approve needs hr.payadjust.approve; the inbox offers only the button the person may press
B15|C|[action = op] profile form cannot turn probation into permanent (nor into "not set"); keeps other saves; the pass-probation button works with its history
B16|C|[action = op] restore of a working probationer refused, stays on probation
B24|C|[action = op] period of a pay item / give-back more than 12 months away (2569-12) refused with the op's words, nothing written; a near period works
B30a|C|[action] hand-made refund without a deduction refused, no row
B30b|C|[action] approving an engine-2 run without the totals seen refused; wrong totals refused; right totals approved
B30c|C|[action] 31 February refused: run pay date, paid-on date (both pay buttons), profile dates; nothing written
B7a|C|[db] salary change: who + field names, never amounts or the tax id; saving the same values writes no row
B7b|C|[db] employee create / basic edit / profile / restore: who, old and new values of open fields, private fields by name only
B7c|C|[db] documents and weekly schedule: attach, delete, old and new week; no title or link
B7d|C|[db] pay item filed; engine-2 "paid" = one hr.payroll.pay row on each of the three doors
B19|C|[route] tool endpoint: internal error ⇒ fixed code + reference, raw text only in the server log; our own Thai refusals unchanged
B32|C|[rest = self-service op] approved, unpaid payslip says unpaid with the planned date; paid says paid; yearly figures say whether opening figures are included
SEC|C|[db] no national id, bank account or tax id value in any audit row of the shop
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, ...t] = l.split("|");
  return [`SF-${id}`, "HR-SCREENFIX-1223", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t.join("|")] as const;
});
const { chk, finish } = makeRegistry(SUITE, "SF-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2400));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-sf-");
const { M, W, TA, u1, u2 } = X;
const inScope = await nextScope(SUITE);
const imp = async (p: string) => (await import(p)) as Any;
const E = await imp("@/lib/modules/hr/actions");
const L = await imp("@/lib/modules/hr/lifecycle-actions");
const IB = await imp("@/lib/modules/hr/inbox-actions");
const INB = await imp("@/lib/modules/hr/inbox");
const PY = await imp("@/lib/modules/hr/payroll-pay-year-actions");
const EG = await imp("@/lib/modules/hr/employees-gated");
const LG = await imp("@/lib/modules/hr/lifecycle-gated");
const ROUTE = await imp("@/app/api/v1/ai/tools/[name]/route");
const A = M.act;
const LAW_KEY = `qc-sf-${X.tag}`;
const law = (jsonOf("scripts/fixtures/hr-h3.4-vectors.json")?.law ?? {}) as Any;
for (const [k, kind] of [["sso", "SSO"], ["tax", "TAX_BRACKET"], ["ded", "DEDUCTION"]] as const)
  await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2024-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc sf fixture', 'QC', now()) ON CONFLICT DO NOTHING`, `${LAW_KEY}-${k}`, kind, JSON.stringify(law[kind] ?? {}));

const own = X.own(W.owner);
const cx = (s: Sys) => ({ tenantId: TA, systemId: s.id });
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
const nameOf = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id).tool.name as string;
const go = (w: Who, s: Sys, id: string, args: Any) => X.run(w, s, nameOf(id), args);
const ask = (w: Who, s: Sys, id: string, args: Any) => X.tool(w, nameOf(id), args, s.id);
/** any server action: value · redirect target · thrown text */
const act = async (w: Who, fn: () => Promise<Any>): Promise<{ v: Any; to: string; err: string }> => {
  const r = (await settle(() => inScope(w.cookie, fn))) as Any;
  return { v: r.kind === "value" ? r.value : null, to: r.kind === "redirect" ? decodeURIComponent(String(r.err)) : "", err: r.kind === "value" || r.kind === "redirect" ? "" : String(r.err) };
};
const emp = (id: string) => P.hrEmployee.findUnique({ where: { id } }) as Promise<Any>;
const adjOf = (id: string) => P.hrPayAdjustment.findUnique({ where: { id } }) as Promise<Any>;
const chargeRow = (id: string) => P.hrStockCharge.findUnique({ where: { id } }) as Promise<Any>;
const audits = (action: string, targetId: string) => P.auditLog.findMany({ where: { tenantId: TA, action, targetId }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
const okd = <T extends { ok: boolean }>(r: T, what: string): T => { if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r).slice(0, 400)}`); return r; };
const WAGE = 1_500_000;
const CAP = 150_000; // 10% of the wage: the most one class may take without consent switches
const MONTH = NOW.slice(0, 7);
const charge = async (s: Sys, k: string, amt: number): Promise<{ id: string; adj: string; period: string }> => {
  const r = okd(await M.ST.requestStockCharge(cx(s), own, { requestKey: randomUUID(), employeeId: s.emp[k], kind: "DAMAGE", amountSatang: amt, description: "จานแตก", consent: { confirmed: true, ref: "ย-sf", at: NOW } }), "charge");
  okd(await M.PAY.decideAdjustment(cx(s), r.adjustmentId, "APPROVED", { userId: W.owner.id, isOwner: true }), "approve row");
  return { id: r.chargeId, adj: r.adjustmentId, period: r.periodKey };
};
const totals = (r: Any) => ({ totalNetSatang: r.totalNetSatang, itemCount: r.items.length });
const makeApproved = async (s: Sys, period: string): Promise<Any> => { const r = await X.makeRun(s, period); okd(await M.PG.approvePayrollRunAs(cx(s), own, { runId: r.id, expect: totals(r) }), `approve ${period}`); return r; };
const deleteDraft = async (s: Sys, id: string) => okd(await M.PG.deleteDraftPayrollRunAs(cx(s), own, { runId: id }), "delete draft");
/** what a run took from one person for one row (satang, positive) */
const taken = async (runId: string, employeeId: string, ref: string): Promise<number> => -((((await P.hrPayrollItem.findFirst({ where: { runId, employeeId } }))?.snapshotJson as Any)?.lines ?? []).filter((l: Any) => l.ref === ref).reduce((n: number, l: Any) => n + l.amountSatang, 0)) || 0;
const deductions = async (runId: string, employeeId: string): Promise<number> => -((((await P.hrPayrollItem.findFirst({ where: { runId, employeeId } }))?.snapshotJson as Any)?.lines ?? []).filter((l: Any) => l.code === "DEDUCTION").reduce((n: number, l: Any) => n + l.amountSatang, 0)) || 0;
const carryOf = (runId: string, employeeId: string) => P.hrPayAdjustment.findFirst({ where: { sourceType: "CARRY_FORWARD", sourceRef: `cf:${runId}:${employeeId}:DAMAGES` } }) as Promise<Any>;
const withdraw = (s: Sys, chargeId: string) => X.screen(W.owner, () => A.withdrawStockChargeAction(form(s, { chargeId })));

// ═══ B2 ═══
async function b2(): Promise<void> {
  const s = await X.system("คืนซ้ำ", 2);
  for (const k of ["E1", "E2", "E3"]) await X.profile(s, k, WAGE);
  const [big, viaOwn, viaCarry] = [await charge(s, "E1", 400_000), await charge(s, "E2", 40_000), await charge(s, "E3", 400_000)];
  const plain = await X.adjust(s, "E2", big.period, "DEDUCTION", 20_000, { status: "APPROVED" });
  const r1 = await makeApproved(s, big.period);
  const p2 = nextP(big.period);
  const c1 = await carryOf(r1.id, s.emp.E1!);
  const c3 = await carryOf(r1.id, s.emp.E3!);
  const give = (claimId: string) => X.screen(W.owner, () => A.giveBackClaimAction(form(s, { claimId, amount: "100", periodKey: p2 })));
  const [a, b] = [await give(big.adj), await give(c1.id)];
  const op = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: big.adj, amountSatang: 10_000, period: p2 });
  const none = await P.hrPayAdjustment.count({ where: { systemId: s.id, kind: "REFUND" } });
  const ok = await give(plain);
  ck("B2a", { own: !a.ok && /หักค่าของ/.test(a.note), carried: true, op: !op.proposalId && /STOCK_CHARGE/.test(String(op.error)), none: none === 0, ordinary: ok.ok && (await P.hrPayAdjustment.count({ where: { systemId: s.id, kind: "REFUND" } })) === 1 }, JSON.stringify([a, b, op, ok]));
  // refunds written before this fix (own row · carried row — the carried row is bound to a later run then)
  const bad: string[] = [];
  for (const [n, c, row] of [["own", viaOwn, viaOwn.adj], ["carry", viaCarry, c3.id]] as const) {
    const old = await X.adjust(s, n === "own" ? "E2" : "E3", p2, "REFUND", 10_000, { sourceType: "MANUAL", sourceRef: `refund:${row}#old${n}` });
    const no = await withdraw(s, c.id);
    if (no.ok || no.note !== "s.refundFiled" || (await chargeRow(c.id)).withdrawnAt) bad.push(`${n} ${JSON.stringify(no)}`);
    await P.hrPayAdjustment.update({ where: { id: old }, data: { status: "REJECTED" } });
    const yes = await withdraw(s, c.id);
    if (!yes.ok || (await chargeRow(c.id)).withdrawOutcome !== "REFUND_OWED") bad.push(`${n} after ${JSON.stringify(yes)}`);
    const again = await give(row);
    if (again.ok) bad.push(`${n} given back after the withdrawal`);
  }
  ck("B2b", { all: bad.length === 0 }, bad.join(" | "));
}

// ═══ B5 B16 B15 B13 ═══
async function people(): Promise<void> {
  const s = await X.system("คน");
  for (const k of ["E1", "E2", "E3"]) await X.profile(s, k, 2_000_000);
  const [e1, e2, e3] = [s.emp.E1!, s.emp.E2!, s.emp.E3!];
  const past = new Date(`${nextP(MONTH, -3)}-15T00:00:00Z`);
  await P.hrEmployee.updateMany({ where: { id: { in: [e1, e2] } }, data: { active: false, employmentStatus: "ACTIVE", endDate: past } });
  const restore = (id: string, more: Any = {}) => act(W.owner, () => E.restoreEmployeeAction(form(s, { employeeId: id, ...more })));
  const noAnswer = await restore(e1);
  const st1 = await emp(e1);
  const opNo = await ask(W.owner, s, "employees.restore", { employeeId: e1 });
  const wrapNo = await EG.restoreEmployeeAs(cx(s), own, { employeeId: e1 });
  const clear = await restore(e1, { oldEndDate: "clear" });
  const keep = await restore(e2, { oldEndDate: "keep" });
  const run = await X.makeRun(s, MONTH);
  const inRun = new Set(run.items.map((i: Any) => i.employeeId));
  const [r1, r2] = [await emp(e1), await emp(e2)];
  ck("B5", {
    asked: /วันสิ้นสุดงานเดิม/.test(noAnswer.err) && !st1.active, twin: !opNo.proposalId && wrapNo.code === "END_DATE_CHOICE", clear: !clear.err && r1.active && r1.endDate === null, keep: !keep.err && r2.active && !!r2.endDate, paid: inRun.has(e1) && !inRun.has(e2),
  }, `${noAnswer.err} ${JSON.stringify(opNo).slice(0, 200)} ${JSON.stringify(wrapNo)} ${clear.err} ${keep.err}`);
  const ev = await audits("hr.api.employees.restore", e1);
  const ch = await audits("hr.api.employees.restore.changes", e1);
  const keptEv = await audits("hr.api.employees.restore", e2);
  const restoreAudit = ev.length === 1 && ev[0].actorId === W.owner.id && ch.length === 1 && ch[0].before.endDate === past.toISOString().slice(0, 10) && ch[0].after.endDate === null && keptEv[0]?.after.endDateKept === true;

  await P.hrEmployee.update({ where: { id: e3 }, data: { employmentStatus: "PROBATION" } });
  const still = await restore(e3, { oldEndDate: "clear" });
  const opStill = await ask(W.owner, s, "employees.restore", { employeeId: e3, clearEndDate: true });
  ck("B16", { refused: /ยังทำงานอยู่/.test(still.err), status: (await emp(e3)).employmentStatus === "PROBATION", twin: !opStill.proposalId && /ยังทำงานอยู่/.test(String(opStill.error)) }, `${still.err} ${JSON.stringify(opStill)}`);

  const save = (w: Who, id: string, o: Any) => act(w, () => E.saveEmployeeProfileAction(s.id, id, { status: "idle" }, fd(o)));
  const flip = await save(W.mgrPay, e3, { name: "คอควาย", employmentStatus: "ACTIVE" });
  const blank = await save(W.mgrPay, e3, { name: "คอควาย", employmentStatus: "" });
  const mid = (await emp(e3)).employmentStatus;
  const opFlip = await ask(W.owner, s, "employees.update", { employeeId: e3, employmentStatus: "ACTIVE" });
  const other = await save(W.owner, e3, { name: "คอควาย", nickname: "ควาย", employmentStatus: "PROBATION" });
  const passed = await act(W.owner, () => L.confirmProbationAction(form(s, { employeeId: e3 })));
  const hist = await audits("hr.employee.probation_pass", e3);
  ck("B15", { flip: flip.v?.status === "error" && /ผ่านทดลองงาน/.test(flip.v.message), blank: blank.v?.status === "error", stays: mid === "PROBATION", twin: !opFlip.proposalId && /ทดลองงาน/.test(String(opFlip.error)), other: other.v?.status === "ok" && (await emp(e3)).nickname === "ควาย", button: /life=ok/.test(passed.to) && (await emp(e3)).employmentStatus === "ACTIVE", history: hist.length === 1 && hist[0].actorId === W.owner.id }, JSON.stringify([flip.v, blank.v, opFlip, other.v, passed]).slice(0, 900));

  // borrowed: home u1, lent to u2 today · mgrPay2 = manager of u2 only, with the explicit records right
  await P.hrEmployee.update({ where: { id: e3 }, data: { employmentStatus: "PROBATION" } });
  await P.hrEmployeeUnit.create({ data: { ...cx(s), employeeId: e3, unitId: u2, fromDate: new Date("2026-01-01T00:00:00Z") } });
  const [lent, home] = [W.mgrPay2, W.mgrPay1];
  const snap = async () => JSON.stringify([await emp(e3), await P.hrReviewNote.count({ where: { employeeId: e3 } }), await P.hrOnboardingTask.count({ where: { employeeId: e3 } })]);
  const before = await snap();
  const tries = (w: Who) => [
    ["offboard", () => L.offboardEmployeeAction(form(s, { employeeId: e3, reason: "RESIGNED", endDate: NOW })), () => LG.offboardEmployeeAs(cx(s), X.own(w), { employeeId: e3, reason: "RESIGNED" })],
    ["pass", () => L.confirmProbationAction(form(s, { employeeId: e3 })), () => LG.confirmProbationAs(cx(s), X.own(w), { employeeId: e3 })],
    ["note", () => L.addReviewNoteAction(form(s, { employeeId: e3, kind: "NOTE", title: "ทดสอบ", body: "ทดสอบ" })), () => LG.addReviewNoteAs(cx(s), X.own(w), { employeeId: e3, kind: "NOTE", title: "ทดสอบ", body: "ทดสอบ" })],
    ["list", () => L.startChecklistAction(form(s, { employeeId: e3, kind: "ONBOARDING" })), () => LG.startChecklistAs(cx(s), X.own(w), { employeeId: e3, kind: "ONBOARDING" })],
  ] as const;
  const seen = await P.membership.updateMany({ where: { userId: { in: [lent.id, home.id] } }, data: { permissions: { "hr.payroll.read": true, "hr.employee.create": true, "hr.leave.decide": true } } });
  void seen;
  const bad: string[] = [];
  for (const [n, f, twin] of tries(lent)) {
    const r = await act(lent, f);
    const t = await twin();
    if (!/life=(s\.otherBranch|l\.noAccess)/.test(r.to)) bad.push(`${n} ${r.to || r.err || JSON.stringify(r.v)}`);
    if (t.ok) bad.push(`${n} op allowed`);
  }
  const same = (await snap()) === before;
  const seesIt = (await act(lent, () => L.offboardEmployeeAction(form(s, { employeeId: e3, reason: "RESIGNED", endDate: NOW })))).to;
  const bye = await act(home, () => L.offboardEmployeeAction(form(s, { employeeId: e3, reason: "RESIGNED", endDate: NOW })));
  ck("B13", { refused: bad.length === 0, same, reason: /s\.otherBranch/.test(seesIt), home: /life=ok/.test(bye.to) && !(await emp(e3)).active }, `${bad.join(" | ")} ${seesIt} ${bye.to}`);

  await history(s, restoreAudit, JSON.stringify([ev, ch, keptEv]));
}

// ═══ B7 a b c ═══
async function history(s: Sys, restoreAudit: boolean, restoreText: string): Promise<void> {
  const [e2, es] = [s.emp.E2!, s.emp.ES!];
  const sal = (o: Any) => act(W.mgrPay, () => A.setSalaryProfileAction(form(s, { employeeId: es, baseSalaryBaht: "25,111", children: "0", ssoEligible: "on", taxId: X.SEC.taxId, ...o })));
  await sal({});
  await sal({ baseSalaryBaht: "26,222", children: "2" });
  await sal({ baseSalaryBaht: "26,222", children: "2" });
  const rows = await audits("hr.api.salaryProfiles.put", es);
  const text = JSON.stringify(rows.map((r) => [r.before, r.after]));
  ck("B7a", { two: rows.length === 2, who: rows.every((r) => r.actorId === W.mgrPay.id && r.actorType === "USER" && r.targetType === "HrEmployee"), first: rows[0]?.after.created === true && rows[0].after.changed.includes("baseSalarySatang") && rows[0].after.changed.includes("taxId"), second: JSON.stringify([...(rows[1]?.after.changed ?? [])].sort()) === '["baseSalarySatang","children"]', silent: !/25111|26222|2511100|2622200/.test(text) && !text.includes(X.SEC.taxId) }, text);

  const name = `คนใหม่ ${X.tag}`;
  await act(W.owner, () => E.createEmployeeAction(form(s, { name, unitId: u1, phone: "0811112222", position: "ครัว" })));
  const made = (await P.hrEmployee.findFirst({ where: { systemId: s.id, name } })) as Any;
  const [mk] = await audits("hr.api.employees.create", made?.id ?? "∅");
  await act(W.mgrPay, () => E.updateEmployeeAction(form(s, { employeeId: made.id, name, position: "หัวหน้าครัว", phone: "0899998888" })));
  const bank = `qcBANK9${X.tag}`;
  await act(W.owner, () => E.saveEmployeeProfileAction(s.id, made.id, { status: "idle" }, fd({ name, position: "หัวหน้าครัว", nickname: "ใหม่", bankName: "ธนาคารลับ", bankAccountNo: bank, nationalId: "3100600445635", email: "secret@x.invalid", department: "ครัว" })));
  const ch = await audits("hr.api.employees.update.changes", made.id);
  const all = JSON.stringify([mk, ...ch]);
  ck("B7b", {
    create: mk?.actorId === W.owner.id && mk.after.channel === "screen", basic: ch[0]?.actorId === W.mgrPay.id && ch[0].before.position === "ครัว" && ch[0].after.position === "หัวหน้าครัว" && ch[0].after.changed.join() === "phone",
    profile: ch.length === 2 && ch[1].after.nickname === "ใหม่" && ["bankAccountNo", "nationalId", "bankName", "email"].every((k) => ch[1].after.changed.includes(k)), silent: ![bank, "3100600445635", "ธนาคารลับ", "secret@x", "0899998888", "0811112222"].some((x) => all.includes(x)), restore: restoreAudit,
  }, `${all} ${restoreText}`);

  await act(W.owner, () => E.addEmployeeDocAction(form(s, { employeeId: e2, kind: "CONTRACT", title: "สัญญาลับ", url: "https://x.invalid/secret.pdf" })));
  const doc = (await P.hrEmployeeDoc.findFirst({ where: { employeeId: e2 } })) as Any;
  await act(W.owner, () => E.removeEmployeeDocAction(form(s, { employeeId: e2, docId: doc.id })));
  await act(W.owner, () => E.removeEmployeeDocAction(form(s, { employeeId: e2, docId: doc.id })));
  const [add, rm] = [await audits("hr.employee.doc.add", e2), await audits("hr.employee.doc.remove", e2)];
  const week = (start: string) => act(W.owner, () => E.setWorkScheduleAction(form(s, { employeeId: e2, graceMin: "5", "on-1": "on", "start-1": start, "end-1": "18:00" })));
  await week("09:00");
  await week("10:00");
  const sc = await audits("hr.api.schedule.put.changes", e2);
  const txt = JSON.stringify([add, rm]);
  ck("B7c", { add: add.length === 1 && add[0].after.docId === doc.id && add[0].after.kind === "CONTRACT" && add[0].actorId === W.owner.id, remove: rm.length === 1 && rm[0].after.docId === doc.id, silent: !/สัญญาลับ|secret\.pdf/.test(txt), week: sc.length === 2 && sc[1].before.days[0].startMin === 540 && sc[1].after.days[0].startMin === 600 && sc[1].after.graceMin === 5 }, `${txt} ${JSON.stringify(sc.map((x) => [x.before, x.after]))}`);
}

// ═══ B14 B24 B30a + B7d (filed) ═══
async function items(): Promise<void> {
  const s = await X.system("รายการเงิน");
  await X.profile(s, "E1", WAGE);
  const mk = () => X.adjust(s, "E1", MONTH, "BONUS", 5_000);
  const press = (w: Who, id: string, decision: string) => act(w, () => IB.decideInboxAction(s.id, { batchKey: `sf-${randomUUID().slice(0, 18)}`, decision, items: [{ type: "ADJUSTMENT", id }], ...(decision === "REJECTED" ? { reason: "ทดสอบ" } : {}) }));
  const res = (r: Any) => r.v?.results?.[0];
  const [a, b, c, d] = [await mk(), await mk(), await mk(), await mk()];
  const aprRej = res(await press(W.apr, a, "REJECTED"));
  const rejApr = res(await press(W.rej, b, "APPROVED"));
  const rows = [(await adjOf(a)).status, (await adjOf(b)).status];
  const aprApr = res(await press(W.apr, c, "APPROVED"));
  const rejRej = res(await press(W.rej, d, "REJECTED"));
  const opA = await M.PG.decidePayAdjustmentAs(cx(s), X.own(W.apr), { adjustmentId: a, status: "REJECTED" });
  const opB = await M.PG.decidePayAdjustmentAs(cx(s), X.own(W.rej), { adjustmentId: b, status: "APPROVED" });
  const listed = async (w: Who) => ((await INB.listInbox(cx(s), X.own(w)))?.items ?? []).find((i: Any) => i.id === a);
  const [la, lr, lo] = [await listed(W.apr), await listed(W.rej), await listed(W.owner)];
  const trail = await audits("hr.payadjust.reject", d);
  ck("B14", { apr: aprRej?.ok === false, rej: rejApr?.ok === false, held: rows.join() === "PENDING,PENDING", right: aprApr?.ok === true && rejRej?.ok === true, twin: opA.code === "FORBIDDEN" && opB.code === "FORBIDDEN", buttons: la?.only === "APPROVED" && lr?.only === "REJECTED" && lr.canDecide && lo?.canDecide && lo.only === undefined, trail: trail.length === 1 && trail[0].actorId === W.rej.id }, JSON.stringify([aprRej, rejApr, rows, aprApr, rejRej, opA, opB, la?.only, lr?.only]));

  const file = (o: Any) => act(W.req, () => A.requestAdjustmentAction(s.id, { status: "idle" }, fd({ employeeId: s.emp.E1, periodKey: MONTH, kind: "BONUS", amountBaht: "55.25", ...o })));
  const n0 = await P.hrPayAdjustment.count({ where: { systemId: s.id } });
  const be = `${Number(MONTH.slice(0, 4)) + 543}-12`;
  const [bud, far, back] = [await file({ periodKey: be }), await file({ periodKey: nextP(MONTH, 13) }), await file({ periodKey: nextP(MONTH, -13) })];
  const opBud = await ask(W.owner, s, "payAdjustments.create", { employeeId: s.emp.E1, period: be, kind: "BONUS", amountSatang: 5_525 });
  const give = await act(W.owner, () => A.giveBackClaimAction(form(s, { claimId: a, amount: "1", periodKey: be })));
  const n1 = await P.hrPayAdjustment.count({ where: { systemId: s.id } });
  const edge = await file({ periodKey: nextP(MONTH, 12) });
  ck("B24", { buddhist: bud.v?.status === "error" && /ปี พ\.ศ\./.test(bud.v.message), twin: !opBud.proposalId && String(opBud.error).includes(String(bud.v?.message)), far: /เกิน 12 เดือน/.test(far.v?.message ?? ""), back: /เกิน 12 เดือน/.test(back.v?.message ?? ""), give: give.v?.reason === bud.v?.message, none: n1 === n0, edge: edge.v?.status === "ok" }, JSON.stringify([bud.v, far.v, back.v, opBud, give.v, edge.v]));

  const s2 = await X.system("คืนลอย", 2);
  const loose = await act(W.owner, () => A.requestAdjustmentAction(s2.id, { status: "idle" }, fd({ employeeId: s2.emp.E1, periodKey: MONTH, kind: "REFUND", amountBaht: "500" })));
  ck("B30a", { refused: loose.v?.status === "error" && loose.v.message === "ชนิดรายการไม่ถูกต้อง", none: (await P.hrPayAdjustment.count({ where: { systemId: s2.id } })) === 0 }, JSON.stringify(loose));
  const filed = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, amountSatang: 5_525 } })) as Any;
  const [row] = await audits("hr.api.payAdjustments.create", filed.id);
  filedOk = row?.actorId === W.req.id && row.after.kind === "BONUS" && row.after.employeeId === s.emp.E1 && row.after.periodKey === nextP(MONTH, 12) && !JSON.stringify(row.after).includes("5525");
  filedText = JSON.stringify(row);
}
let filedOk = false;
let filedText = "";

// ═══ B30b B30c + B7d (paid) ═══
async function runs(): Promise<void> {
  const s = await X.system("รอบสอง", 2);
  await X.profile(s, "E1", WAGE);
  const mkRun = (payDate: string, periodKey = MONTH) => act(W.owner, () => A.createPayrollRunV2Action(form(s, { periodKey, payDate })));
  const feb = await mkRun("2026-02-31");
  const none = (await P.hrPayrollRun.count({ where: { systemId: s.id } })) === 0;
  if (feb.v?.id) await deleteDraft(s, feb.v.id); // a wrongly made run must not hide the checks below
  const P0 = nextP(MONTH, -2);
  const run = await X.makeRun(s, P0);
  const t = totals(run);
  const approve = (o: Any) => act(W.owner, () => A.approveRunV2Action(form(s, { runId: run.id, ...o })));
  const st = async (id = run.id) => (await P.hrPayrollRun.findUnique({ where: { id } })) as Any;
  const [blind, half, wrong] = [await approve({}), await approve({ net: t.totalNetSatang }), await approve({ net: t.totalNetSatang + 1, items: t.itemCount })];
  const held = (await st()).status;
  const right = await approve({ net: t.totalNetSatang, items: t.itemCount });
  ck("B30b", { blind: blind.v?.ok === false && /ยอดที่คุณเห็น/.test(blind.v.reason), half: half.v?.ok === false, wrong: wrong.v?.ok === false, held: held === "DRAFT", right: right.v?.ok === true && (await st()).status === "APPROVED" }, JSON.stringify([blind.v, half.v, wrong.v, right.v]));

  const pay1 = await act(W.owner, () => A.payRunV2Action(form(s, { runId: run.id, paidOn: "2026-02-31" })));
  const pay2 = await act(W.owner, () => PY.payRunV2YearAction(form(s, { runId: run.id, paidOn: "2026-02-31", yearChoice: "pay_as_calculated", yearReason: "ทดสอบเหตุผล" })));
  const unpaid = (await st()).status;
  const prof = await act(W.owner, () => E.saveEmployeeProfileAction(s.id, s.emp.E1, { status: "idle" }, fd({ name: "กอไก่", startDate: "2026-02-31" })));
  ck("B30c", { create: feb.v?.ok === false && none, pay: pay1.v?.ok === false && pay2.v?.ok === false && unpaid === "APPROVED", profile: prof.v?.status === "error" && (await emp(s.emp.E1!)).startDate.toISOString().startsWith("2024-01-01") }, JSON.stringify([feb.v, pay1.v, pay2.v, prof.v]));

  // three doors of "paid": the pay button, the tax-year box, the assistant
  const paid = await act(W.owner, () => A.payRunV2Action(form(s, { runId: run.id })));
  const one = await audits("hr.payroll.pay", run.id);
  const again = await act(W.owner, () => PY.payRunV2YearAction(form(s, { runId: run.id, yearChoice: "pay_as_calculated", yearReason: "ทดสอบเหตุผล" })));
  const two = await audits("hr.payroll.pay", run.id);
  const r2 = await makeApproved(s, nextP(P0));
  const op = await go(W.owner, s, "payrollRuns.pay", { runId: r2.id });
  const three = await audits("hr.payroll.pay", r2.id);
  ck("B7d", { filed: filedOk, paid: paid.v?.ok === true && one.length === 1 && one[0].after.ok === true && one[0].actorId === W.owner.id && one[0].after.engineVersion === 2, refused: again.v?.ok === false && two.length === 2 && two[1].after.ok === false && two[1].after.code === "ALREADY_PAID", op: op.ok && three.length === 1 && three[0].after.ok === true }, `${filedText} ${JSON.stringify([paid.v, again.v, op.note, one.concat(two, three).map((x) => x.after)])}`);
}

// ═══ B19 ═══
async function errors(): Promise<void> {
  const k = await M.AK.createApiKey({ tenantId: TA }, `QC SF ทั่วไป ${X.tag}`, { scopes: [], createdById: W.owner.id }); // general key: hand-written tools
  let NAME = "";
  const call = async (args: Any) => { const r: Response = await ROUTE.POST(new Request(`http://x/api/v1/ai/tools/${NAME}`, { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json" }, body: JSON.stringify({ args }) }), { params: Promise.resolve({ name: NAME }) }); const body = (await r.json()) as Any; return { st: r.status, body, result: (() => { try { return JSON.parse(String(body.result ?? "null")); } catch { return { raw: body.result }; } })() as Any }; };
  const logged: string[] = [];
  const err = console.error;
  let bad: Any, good: Any;
  try {
    console.error = (...x: unknown[]) => void logged.push(x.map((y) => (y instanceof Error ? y.message : String(y))).join(" "));
    // a zero byte in a text argument: the database itself refuses the query — a real internal error with raw text (first read tool of the general key whose query reaches the database)
    for (const t of M.TOOLS.toolRegistry() as Any[]) {
      const f = Object.entries((t.def.parameters?.properties ?? {}) as Record<string, Any>).filter(([, v]) => v.type === "string" && !v.enum).map(([x]) => x);
      if (t.action || !f.length || /^(hr_|remember|forget|support|kb_auto)/.test(t.def.name)) continue;
      NAME = t.def.name;
      const plain = await call(Object.fromEntries(f.map((x) => [x, "ก"])));
      if (plain.st !== 200) continue;
      const r = await call(Object.fromEntries(f.map((x) => [x, "ก\u0000ข"])));
      if (!/internal_error|invocation|0x00|UTF8/.test(JSON.stringify(r.body))) continue;
      [good, bad] = [plain, r];
      break;
    }
  } finally {
    console.error = err;
  }
  if (!bad) throw new Error("no tool reached the database");
  const refusal = await X.tool({ ...k, tenantId: TA, scopes: [], sys: null, raw: k.rawKey } as Any, "no_such_tool", {}, "");
  const unknown = await (async () => { const was = NAME; NAME = "kb_search"; const r = await call({ query: "" }); NAME = was; return r; })();
  const line = logged.find((l) => l.includes(String(bad.result?.reference)));
  ck("B19", { works: good.st === 200 && good.result?.code === undefined, code: bad.result?.code === "internal_error" && /^ERR-[0-9A-F]{10}$/.test(bad.result.reference), hidden: !/prisma|invocation|0x00|byte|UTF8|SELECT|Customer"/i.test(JSON.stringify(bad.body)), log: !!line && line.includes(NAME) && /0x00|byte|UTF8|prisma/i.test(line), refusal: /[ก-๙]/.test(String(refusal.error)) && !JSON.stringify(unknown.body).includes("internal_error") }, `${NAME} ${JSON.stringify([good.body, bad.body, refusal, unknown.body, logged])}`.slice(0, 1500));
}

// ═══ B32 ═══
async function slips(): Promise<void> {
  const s = await X.system("สลิป", 1, TA, true);
  await X.profile(s, "ES", WAGE);
  const year = Number(MONTH.slice(0, 4));
  const k = await X.key("slip", ["hr.payroll.read"], s.id);
  const pIn = MONTH.endsWith("-01") ? MONTH : `${year}-${String(Math.max(1, Number(MONTH.slice(5)) - 1)).padStart(2, "0")}`;
  const run = await makeApproved(s, pIn);
  const slip = async () => (await X.rest(k, "GET", `/payslips/${run.id}/${s.emp.ES}`)).body;
  const hist = async () => { const r: Response = await M.RT.GET(new Request(`http://x/api/v1/hr/employees/${s.emp.ES}/payslips?taxYear=${year}`, { headers: { authorization: `Bearer ${k.raw}` } }), { params: Promise.resolve({ path: ["employees", s.emp.ES!, "payslips"] }) }); return (await r.json()) as Any; };
  const mine = async () => [await ask(W.self, s, "me.payslips.get", { runId: run.id }), await ask(W.self, s, "me.payslips.list", { taxYear: year })];
  const pickSlip = (x: Any) => JSON.stringify([x?.unpaid, x?.payDate ?? null, x?.plannedPayDate ?? null, x?.status]);
  const pickYear = (x: Any) => JSON.stringify([x?.count, x?.incomeSatang, x?.opening ?? null, (x?.slips ?? []).map((y: Any) => [y.unpaid, y.payDate, y.netSatang])]);
  const data = (x: Any) => x?.data ?? x;
  const [a, ha, [ma, mya]] = [data(await slip()), data(await hist()), await mine()];
  okd(await M.PG.payPayrollRunAs(cx(s), own, { runId: run.id }), "pay");
  const o = await P.hrPayrollOpeningYtd.create({ data: { ...cx(s), employeeId: s.emp.ES, taxYear: year, asOfDay: new Date(`${year}-01-31T00:00:00Z`), months: 1, incomeSatang: 1_000_000, whtSatang: 1_000, ssoSatang: 50_000, rev: 1, createdById: W.owner.id } }).catch((e: unknown) => ({ err: errText(e) }));
  const [b, hb, [mb, myb]] = [data(await slip()), data(await hist()), await mine()];
  ck("B32", {
    unpaid: a.unpaid === true && a.payDate === null && a.plannedPayDate === `${pIn}-28`, year0: ha.year.count === 0 && ha.year.slips[0].unpaid === true && ha.year.opening === null, paid: b.unpaid === false && b.payDate === `${pIn}-28` && b.plannedPayDate === null,
    opening: hb.year.count === 1 && hb.year.slips[0].unpaid === false && hb.year.opening?.incomeSatang === 1_000_000 && hb.year.incomeSatang > 1_000_000,
    twin: pickSlip(a) === pickSlip(ma) && pickSlip(b) === pickSlip(mb) && pickYear(ha.year) === pickYear(mya.year) && pickYear(hb.year) === pickYear(myb.year),
  }, `${pickSlip(a)} ${pickSlip(ma)} ${pickYear(ha.year)} ${pickYear(mya?.year)} | ${pickSlip(b)} ${pickSlip(mb)} ${pickYear(hb.year)} ${pickYear(myb?.year)} ${JSON.stringify(o).slice(0, 300)}`);
}

const only = (process.env.QC_ONLY ?? "").split(",").filter(Boolean);
let crashed = "";
for (const [n, f] of [["b2", b2], ["people", people], ["items", items], ["runs", runs], ["errors", errors], ["slips", slips]] as const) {
  if (only.length && !only.includes(n) && !(n === "items" && only.includes("runs"))) continue;
  try {
    await f();
  } catch (e) {
    crashed += `${n}: ${errText(e)} `;
    console.log(`💥 ${n}: ${errText(e).slice(0, 1500)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`);
  }
}
if (!only.length) {
  const rows = (await P.auditLog.findMany({ where: { tenantId: TA } })) as Any[];
  const text = JSON.stringify(rows.map((r) => [r.before, r.after]));
  const hits = [...Object.values(X.SEC), "3100600445635", `qcBANK9${X.tag}`].filter((v) => text.includes(String(v)));
  ck("SEC", { rows: rows.length > 50, clean: hits.length === 0 }, `${rows.length} rows, ${hits.length} hits`);
}
await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE $1`, `${LAW_KEY}-%`);
const left = await X.cleanup();
chk("Z1", left.length === 0, "0", left.join(" ").slice(0, 400));
process.exitCode = finish({ forced: true, crashed, missing: [...only] });
