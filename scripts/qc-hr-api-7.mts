// QC — HRAPI-7 (1/2): payroll run writes, salary profile — the tool path writes exactly what the screen writes (engine 1 and 2, with and without a book), full cycle, card = run to the satang
//   (2/2 = qc-hr-api-7b: who may confirm, stale figures, state machine, settings, shared rooms, MCP log)
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-7.mts
import { type Any, type Base, type Sev, errText, failedKeys, jsonOf, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";
import { bahtOf, boot, cardHas, fd, leaks, NORMAL_RISK, OP_IDS, type Sys } from "./qc-hr-api-7-lib.mjs";

const SUITE = "qc-hr-api-7";
const CHECKS = `
S1|C|[pure] the 16 ops: tier 3 · channel tool · skill hr_payroll · explicit personKeys + personGate + target + card + basis · new scopes only · two-step for every op but create / recompute (which state a reason)
S2|C|[pure] approve, pay, pay-as-calculated, recalculate, reverse, delete, recompute declare the figures the person saw (net, count, digest) for the service
P1|C|[db] salary profile: tool = screen row for row (new profile · change every field) · fields not sent stay (tax id, social security off, allowances)
P2|C|[db] salary profile: two concurrent changes of different fields both survive · a stale version is refused under the lock
P3|C|[db] salary profile: taxId / ssoNo / bank account in the args ⇒ refused, nothing proposed · new profile without a salary ⇒ refused
E1|C|[db] engine 1 with a book: create → recompute → approve → pay → reverse through the tool = the screen's actions at every step (run, items, adjustments, journal, outbox, audit)
E2|C|[db] engine 2 with a book: the same cycle, accrual at approve, payment entry at pay (chosen account and date), both reversed
E3|C|[db] engine 1 in a shop with several books and no link: approved but not posted — equal to the screen and said so in the result
E4|C|[db] engine 2 without a book: approve, pay and reverse without journal entries — equal to the screen, said on the card and in the result
E5|C|[db] posting switched off: approve = screen, nothing posted, card and result say so · switched on again: posts
D1|C|[db] delete draft: tool = screen, additions and deductions go back unbound, period can be created again
C1|C|[db] every run card repeats net, gross, additions, deductions, social security, tax, headcount, period of the run row to the satang · pay card names the account and the date, approve card names the book and amounts
C2|C|[db] first confirmation of a two-step op writes nothing, proposal stays PENDING
C3|C|[db] cardGaps: changing any input field changes the card (all 16 ops)
C4|C|[db] the QC shop's paid run: reverse card shows 172,416.42 baht and 11 people (hr-expected.json) — proposed only, never confirmed
R1|C|[db] engine 1 card promises nothing of engine 2 and the other way round · pay on engine 1 refuses account / date
Y1|C|[db] other tax year: plain pay refused at proposal naming the two choices · pay-as-calculated = screen (reason in audit, tax kept) · recalculate = screen (old run reversed, new draft with the tax of the paid year)
Y2|C|[db] pay date in another tax year, new run cannot be made (daily-paid profile appears after proposing) ⇒ refused, the approved run is not reversed
Y3|C|[db] paid as calculated in the next year: PND 1, PND 1 Kor, 50 Tawi and payslip year count it in the year paid, not in the planned year; the next run accumulates it and says so
A1|C|[db] audit of the API: one hr.api row per executed op by the confirming person with the proposal id · no amounts, no reason text of salary
Z0|C|[db] no tax id, social security number, bank account or national id in any answer, card, payload or audit
L7|C|[db] (HRAPI-FINAL-FIX) every payroll card says its dates in Thai: no raw 2026-12-23 outside typed values (a Thai date may be followed by it in brackets) · the posting line of engine 1 is among them
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API7-${id}`, "HRAPI-7", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API7-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api7-");
const { M, W, TA, SEC, OUT, u2 } = X;
const MINE: Any[] = M.REG.HR_OPS.filter((o: Any) => OP_IDS.includes(o.id));
const op = (id: string) => MINE.find((o) => o.id === id);
const nameOf = (id: string) => op(id).tool.name as string;
const cards: { id: string; card: string }[] = [];
const heldBad: string[] = [];
const go = async (w: Any, s: Sys, id: string, args: Any) => {
  const r = await X.run(w, s, nameOf(id), args);
  cards.push({ id, card: r.card });
  if (r.id && !r.held && !NORMAL_RISK.includes(id)) heldBad.push(id);
  return r;
};

function statics(): void {
  const FIG = ["netSatang", "count", "digest"];
  ck("S1", {
    n: MINE.length === 16, tier: MINE.every((o) => o.hr.tier === 3 && o.hr.channel === "tool" && o.kind !== "read"), skill: MINE.every((o) => o.tool.skill === "hr_payroll"), gate: MINE.every((o) => o.hr.personKeys?.length && typeof o.hr.personGate === "function"),
    card: MINE.every((o) => o.hr.target && o.hr.card && o.hr.basis), scope: MINE.every((o) => ["hr.payroll.write", "hr.payroll.pay"].includes(o.action)), two: MINE.every((o) => M.PROPS.DESTRUCTIVE_KINDS.has(`hr.${o.id}`) !== NORMAL_RISK.includes(o.id)), why: NORMAL_RISK.every((i) => op(i).hr.risk?.reason.length > 20),
  }, `${MINE.length}`);
  ck("S2", Object.fromEntries(["approve", "pay", "payAsCalculated", "recalculatePayYear", "reverse", "delete", "recompute"].map((k) => [k, FIG.every((f) => op(`payrollRuns.${k}`).hr.expect?.includes(f))])));
}

/** same start on both twins: 3 profiles + approved and pending adjustments of the period */
async function seedPair(a: Sys, b: Sys, period: string): Promise<void> {
  for (const s of [a, b]) {
    await X.profile(s, "E1", 3_000_000);
    await X.profile(s, "E2", 1_834_567, { ssoEligible: false, personalDeductionJson: { spouse: true, children: 2 } });
    await X.profile(s, "E3", 8_500_050);
    await X.adjust(s, "E1", period, "BONUS", 123_457);
    await X.adjust(s, "E3", period, "DEDUCTION", 20_001);
    await X.adjust(s, "E2", period, "ALLOWANCE", 55_500, "PENDING");
  }
}
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
type Step = { bad: string[] };
/** one step on both sides → equal rows */
async function step(x: Step, name: string, a: Sys, b: Sys, tool: () => Promise<Any>, scr: () => Promise<Any>): Promise<Any> {
  const t = await tool();
  const s = await X.screen(W.owner, scr);
  if (!t.ok || !s.ok) x.bad.push(`${name}: tool ${t.ok} ${t.note} | screen ${s.ok} ${s.note}`);
  const d = await X.diff(a, b);
  if (d.length) x.bad.push(`${name}: ${d[0]}`);
  return t;
}

async function cycle(engine: 1 | 2, a: Sys, b: Sys, period: string, payDate: string, o: { book: boolean; paidOn?: string }) {
  const x: Step = { bad: [] };
  const notes: Record<string, string> = {};
  await seedPair(a, b, period);
  const id = async (s: Sys) => (await X.runRow(s, period))?.id as string;
  const A = M.act;
  const r1 = await step(x, "create", a, b, () => go(W.owner, a, "payrollRuns.create", { period, payDate }), () => (engine === 1 ? A.createPayrollRunAction(null, form(b, { periodKey: period, payDate })) : A.createPayrollRunV2Action(form(b, { periodKey: period, payDate }))));
  notes.create = r1.note;
  for (const s of [a, b]) {
    await X.adjust(s, "E1", period, "COMMISSION", 77_777);
    await P.hrSalaryProfile.updateMany({ where: { employeeId: s.emp.E3 }, data: { baseSalarySatang: 9_000_000 } });
  }
  notes.recompute = (await step(x, "recompute", a, b, async () => go(W.owner, a, "payrollRuns.recompute", { runId: await id(a) }), async () => (engine === 1 ? A.recomputeDraftRunAction : A.recomputeRunV2Action)(form(b, { runId: await id(b) })))).note;
  const rb = await X.runRow(b, period);
  const ex = (await M.PG.listPayrollRunsAs({ tenantId: TA, systemId: b.id }, { role: "OWNER", unitAccess: [], permissions: {}, userId: W.owner.id })).runs[0];
  const draft = await X.runRow(a, period);
  notes.approve = (await step(x, "approve", a, b, async () => go(W.owner, a, "payrollRuns.approve", { runId: await id(a) }), async () => (engine === 1 ? A.approvePayrollRunAction(form(b, { runId: rb.id, expectNet: rb.totalNetSatang, expectItems: rb.items.length, expectGross: rb.totalGrossSatang, expectDigest: ex.itemsDigest })) : A.approveRunV2Action(form(b, { runId: rb.id, net: rb.totalNetSatang, items: rb.items.length }))))).note;
  const pay = o.book && engine === 2 ? { financeAccountId: a.fin, paidOn: o.paidOn } : {};
  const payS = o.book && engine === 2 ? { financeAccountId: b.fin, paidOn: o.paidOn } : {};
  notes.pay = (await step(x, "pay", a, b, async () => go(W.owner, a, "payrollRuns.pay", { runId: await id(a), ...pay }), async () => (engine === 1 ? A.markPaidAction : A.payRunV2Action)(form(b, { runId: await id(b), ...payS })))).note;
  const paid = await X.runRow(a, period);
  const reversible = engine === 2 || !!paid?.journalEntryId;
  if (reversible) {
    const [ia, ib] = [await id(a), await id(b)];
    notes.reverse = (await step(x, "reverse", a, b, async () => go(W.owner, a, "payrollRuns.reverse", { runId: ia, reason: "จ่ายผิดงวด ทดสอบ" }), async () => (engine === 1 ? A.reverseRunAction : A.reverseRunV2Action)(form(b, { runId: ib, reason: "จ่ายผิดงวด ทดสอบ" })))).note;
  }
  return { x, notes, draft, paid, journal: await X.journalOf(a) };
}

async function db(): Promise<void> {
  const own = { role: "OWNER", unitAccess: [], permissions: {}, userId: W.owner.id };
  const A = M.act;
  // ── P1–P3 salary profile ──
  {
    const [a, b] = [await X.system("เงินเอ", 1, false), await X.system("เงินบี", 1, false)];
    const x: Step = { bad: [] };
    const sal = (s: Sys, e: string, o: Any) => A.setSalaryProfileAction(form(s, { employeeId: s.emp[e], ...o }));
    await step(x, "new", a, b, () => go(W.owner, a, "salaryProfiles.put", { employeeId: a.emp.E1, baseSalarySatang: 3_000_050, ssoEligible: true, spouse: true, children: 2 }), () => sal(b, "E1", { baseSalaryBaht: "30000.50", spouse: "on", children: "2", ssoEligible: "on" }));
    await step(x, "change", a, b, () => go(W.owner, a, "salaryProfiles.put", { employeeId: a.emp.E1, baseSalarySatang: 4_000_000, spouse: false, children: 0, ssoEligible: false, otHourlyRateSatang: 30_000 }), () => sal(b, "E1", { baseSalaryBaht: "40,000", children: "0", ssoEligible: "off", otHourlyRateBaht: "300" }));
    await step(x, "clear ot", a, b, () => go(W.owner, a, "salaryProfiles.put", { employeeId: a.emp.E1, otHourlyRateSatang: null }), () => sal(b, "E1", { baseSalaryBaht: "40000", children: "0", ssoEligible: "off", otHourlyRateBaht: "" }));
    await X.profile(a, "E2", 2_000_000, { ssoEligible: false, personalDeductionJson: { spouse: true, children: 3 } });
    const k = await go(W.owner, a, "salaryProfiles.put", { employeeId: a.emp.E2, baseSalarySatang: 2_100_000 });
    const kept = await P.hrSalaryProfile.findFirst({ where: { employeeId: a.emp.E2 } });
    ck("P1", { twin: x.bad.length === 0, kept: k.ok && kept.taxId === SEC.taxId && kept.ssoEligible === false && kept.personalDeductionJson.children === 3 && kept.personalDeductionJson.spouse === true && kept.baseSalarySatang === 2_100_000, card: k.card.includes("20,000.00 บาท → 21,000.00 บาท") && k.card.includes("ลดหย่อนบุตร: 3 คน (คงเดิม)") }, `${x.bad.join(" || ")} ${k.note} ${k.card}`);
    const cx = { tenantId: TA, systemId: a.id };
    const bad: string[] = [];
    for (let i = 0; i < 6; i++) {
      await P.hrSalaryProfile.updateMany({ where: { employeeId: a.emp.E2 }, data: { baseSalarySatang: 2_000_000, personalDeductionJson: { spouse: false, children: 0 }, ssoEligible: true } });
      const rs = await Promise.all([M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E2, baseSalarySatang: 2_500_000 + i }), M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E2, children: 4 }), M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E2, ssoEligible: false }), M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E2, spouse: true })]);
      const r = await P.hrSalaryProfile.findFirst({ where: { employeeId: a.emp.E2 } });
      if (!rs.every((y: Any) => y.ok) || r.baseSalarySatang !== 2_500_000 + i || r.personalDeductionJson.children !== 4 || r.personalDeductionJson.spouse !== true || r.ssoEligible !== false) bad.push(JSON.stringify([r.baseSalarySatang, r.personalDeductionJson, r.ssoEligible]));
    }
    // first profile of a person created twice at once: one row, no error
    const two = await Promise.all([M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E3, baseSalarySatang: 1_000_000 }), M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E3, baseSalarySatang: 1_100_000, children: 1 })].map((q: Promise<Any>) => q.catch((e) => ({ ok: false, note: errText(e) }))));
    const st = await M.PG.setSalaryProfileAs(cx, own, { employeeId: a.emp.E2, children: 9 }, { expect: { version: "2020-01-01T00:00:00.000Z" } });
    ck("P2", { both: bad.length === 0, create: two.every((y: Any) => y.ok) && (await P.hrSalaryProfile.count({ where: { employeeId: a.emp.E3 } })) === 1, stale: st.code === "STALE" && (await P.hrSalaryProfile.findFirst({ where: { employeeId: a.emp.E2 } })).personalDeductionJson.children === 4 }, `${bad[0] ?? ""} ${JSON.stringify(two)} ${JSON.stringify(st)}`);
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const r0 = await X.raw(a);
    const no = [];
    for (const f of ["taxId", "ssoNo", "bankAccountNo", "nationalId", "payType"]) no.push(await X.tool(W.owner, nameOf("salaryProfiles.put"), { employeeId: a.emp.E1, baseSalarySatang: 5_000_000, [f]: "1234567890123" }, a.id));
    const s4 = await X.fx.mkEmp(TA, a.id, `ใหม่ ${X.tag}`, { unitId: u2, startDate: "2024-01-01", status: "ACTIVE" });
    no.push(await X.tool(W.owner, nameOf("salaryProfiles.put"), { employeeId: s4, children: 1 }, a.id), await X.tool(W.owner, nameOf("salaryProfiles.put"), { employeeId: a.emp.E1 }, a.id));
    ck("P3", { refused: no.every((r) => typeof r.error === "string" && !r.proposalId), none: (await P.aiProposal.count({ where: { tenantId: TA } })) === n0 && (await X.raw(a)) === r0, text: String(no[5]?.error).includes("ยังไม่ได้ตั้งเงินเดือน") }, JSON.stringify(no).slice(0, 900));
  }
  // ── cycles ──
  const ENTRY = (j: Any[]) => j.map((e) => `${e.refType}:${e.status}${e.reversal ? ":rev" : ""}`).sort().join(",");
  const [a1, b1] = [await X.system("รุ่นหนึ่งเอ", 1, true), await X.system("รุ่นหนึ่งบี", 1, true)];
  const c1 = await cycle(1, a1, b1, "2026-10", "2026-10-30", { book: true });
  ck("E1", { twin: c1.x.bad.length === 0, posted: !!c1.paid?.journalEntryId && c1.journal.length === 2, said: /ลงบัญชีเรียบร้อย/.test(c1.notes.approve ?? "") && c1.notes.create!.includes("ยังไม่จ่าย") }, `${c1.x.bad.join(" || ")} ${ENTRY(c1.journal)} ${JSON.stringify(c1.notes)}`);
  const [a2, b2] = [await X.system("รุ่นสองเอ", 2, true), await X.system("รุ่นสองบี", 2, true)];
  const c2 = await cycle(2, a2, b2, "2026-10", "2026-10-30", { book: true, paidOn: "2026-11-02" });
  ck("E2", { twin: c2.x.bad.length === 0, posted: !!c2.paid?.journalEntryId && c2.journal.length === 4 && c2.journal.filter((e: Any) => e.reversal).length === 2, day: c2.journal.some((e: Any) => e.date === "2026-11-02"), said: /ลงบัญชีเรียบร้อย/.test(c2.notes.approve ?? "") }, `${c2.x.bad.join(" || ")} ${ENTRY(c2.journal)} ${JSON.stringify(c2.notes)}`);
  const [a3, b3] = [await X.system("ไม่ลงเอ", 1, false), await X.system("ไม่ลงบี", 1, false)];
  const c3 = await cycle(1, a3, b3, "2026-10", "2026-10-30", { book: false });
  ck("E3", { twin: c3.x.bad.length === 0, none: !c3.paid?.journalEntryId && c3.paid?.status === "PAID", said: /ไม่ได้ลงบัญชี/.test(c3.notes.approve ?? "") && /ไม่ได้ลงบัญชี/.test(c3.notes.pay ?? "") }, `${c3.x.bad.join(" || ")} ${JSON.stringify(c3.notes)}`);
  const [a4, b4] = [await X.system("ไม่มีสมุดเอ", 2, false), await X.system("ไม่มีสมุดบี", 2, false)];
  const c4 = await cycle(2, a4, b4, "2026-10", "2026-10-30", { book: false });
  const ap4 = cards.filter((c) => c.id === "payrollRuns.approve").at(-1)!.card;
  ck("E4", { twin: c4.x.bad.length === 0, none: !c4.paid?.journalEntryId, card: ap4.includes("ไม่ลงบัญชี"), said: /ไม่ได้ลงบัญชี/.test(c4.notes.approve ?? "") && /ไม่ได้ลงบัญชี/.test(c4.notes.pay ?? "") && /ไม่ได้ลงบัญชี/.test(c4.notes.reverse ?? "") }, `${c4.x.bad.join(" || ")} ${JSON.stringify(c4.notes)} ${ap4}`);
  // ── E5 posting off / on (engine 2, period 2026-11) ──
  {
    const x: Step = { bad: [] };
    const on = (v: boolean) => step(x, `posting ${v}`, a2, b2, () => go(W.owner, a2, "payrollSettings.posting", { on: v }), () => A.setPayrollPostingAction(form(b2, { on: v ? "1" : "0" })));
    const cyc = async (period: string) => {
      await step(x, `create ${period}`, a2, b2, () => go(W.owner, a2, "payrollRuns.create", { period, payDate: `${period}-28` }), () => A.createPayrollRunV2Action(form(b2, { periodKey: period, payDate: `${period}-28` })));
      const [ra, rb] = [await X.runRow(a2, period), await X.runRow(b2, period)];
      return step(x, `approve ${period}`, a2, b2, () => go(W.owner, a2, "payrollRuns.approve", { runId: ra.id }), () => A.approveRunV2Action(form(b2, { runId: rb.id, net: rb.totalNetSatang, items: rb.items.length })));
    };
    const n0 = (await X.journalOf(a2)).length;
    await on(false);
    const off = await cyc("2026-10");
    const n1 = (await X.journalOf(a2)).length;
    await on(true);
    const back = await cyc("2026-11");
    const n2 = (await X.journalOf(a2)).length;
    ck("E5", { twin: x.bad.length === 0, none: n1 === n0, card: off.card.includes("ไม่ลงบัญชี: ปิดการลงบัญชี"), said: /ปิดการลงบัญชี/.test(off.note), posts: n2 === n0 + 1 && /ลงบัญชีเรียบร้อย/.test(back.note) }, `${x.bad.join(" || ")} ${n0}/${n1}/${n2} ${off.note} | ${back.note}`);
  }
  // ── D1 delete ──
  {
    const x: Step = { bad: [] };
    for (const [e, a, b] of [[1, a1, b1], [2, a4, b4]] as const) {
      const period = "2026-09";
      for (const s of [a, b]) await X.adjust(s, "E1", period, "BONUS", 11_100);
      const mk = () => step(x, `create v${e}`, a, b, () => go(W.owner, a, "payrollRuns.create", { period, payDate: "2026-09-30" }), () => (e === 1 ? A.createPayrollRunAction(null, form(b, { periodKey: period, payDate: "2026-09-30" })) : A.createPayrollRunV2Action(form(b, { periodKey: period, payDate: "2026-09-30" }))));
      await mk();
      const [ra, rb] = [await X.runRow(a, period), await X.runRow(b, period)];
      const d = await step(x, `delete v${e}`, a, b, () => go(W.owner, a, "payrollRuns.delete", { runId: ra.id }), () => A.deleteDraftRunAction(form(b, { runId: rb.id })));
      if (cardHas(d.card, ra).length) x.bad.push(`card ${cardHas(d.card, ra)}`);
      const adj = await P.hrPayAdjustment.findFirst({ where: { systemId: a.id, periodKey: period } });
      if (adj.runId || adj.status !== "APPROVED") x.bad.push("adjustment still bound");
      await mk();
    }
    ck("D1", { twin: x.bad.length === 0 }, x.bad.join(" || "));
  }
  // ── C1 cards of the cycles (money read from the row the card was made of) ──
  {
    const bad: string[] = [];
    const by = (id: string, k: number) => cards.filter((c) => c.id === id)[k]!.card;
    // order of the cycles: 0 = engine 1 booked · 1 = engine 2 booked · 2 = engine 1 no book · 3 = engine 2 no book
    for (const [k, c] of [c1, c2, c3, c4].entries()) {
      for (const id of ["payrollRuns.approve", "payrollRuns.pay"]) { const m = cardHas(by(id, k), id === "payrollRuns.approve" ? c.draft : c.paid); if (m.length) bad.push(`${id}#${k}:${m}`); }
      if (Math.max(by("payrollRuns.approve", k).length, by("payrollRuns.pay", k).length) > 1500) bad.push(`long#${k}`);
    }
    for (const [k, c] of [c1, c2, c4].entries()) { const m = cardHas(by("payrollRuns.reverse", k), c.paid); if (m.length) bad.push(`reverse#${k}:${m}`); }
    const [v1a, v2p, v2a] = [by("payrollRuns.approve", 0), by("payrollRuns.pay", 1), by("payrollRuns.approve", 1)];
    ck("C1", {
      money: bad.length === 0, v1book: v1a.includes("สมุด รุ่นหนึ่งเอ") && v1a.includes(`ตัดเงินฝากธนาคาร ${bahtOf(c1.draft.totalNetSatang)}`) && v1a.includes(`ค่าใช้จ่ายเงินเดือน ${bahtOf(c1.draft.totalGrossSatang + c1.draft.totalSsoEmployerSatang)}`), v2book: v2a.includes("ตั้งเงินเดือนค้างจ่าย"),
      pay: v2p.includes("ธนาคาร รุ่นสองเอ") && v2p.includes("2026-11-02") && v2p.includes("ปีภาษี 2569") && !v2p.includes("56789"), branch: v1a.includes("สาขาเหนือ") && v1a.includes("สาขาใต้"),
    }, `${bad.join(" ")} | ${v1a} | ${v2p}`);
    ck("C2", { held: heldBad.length === 0, many: cards.length > 30 }, `${heldBad} ${cards.length}`);
    // engine 1 refuses the fields it would ignore
    const p = "2026-11";
    await go(W.owner, a1, "payrollRuns.create", { period: p, payDate: "2026-11-30" });
    const r = await X.runRow(a1, p);
    await go(W.owner, a1, "payrollRuns.approve", { runId: r.id });
    const no = [await X.tool(W.owner, nameOf("payrollRuns.pay"), { runId: r.id, paidOn: "2026-12-01" }, a1.id), await X.tool(W.owner, nameOf("payrollRuns.pay"), { runId: r.id, financeAccountId: a1.fin }, a1.id)];
    chk("R1", no.every((y) => /รุ่นเดิม/.test(y.error ?? "")) && v1a.includes("เครื่องคิดรุ่นเดิม (1)") && !/ค้างจ่าย|ชั่วโมงทำงาน/.test(v1a) && !v2a.includes("ลงบัญชีทันที") && by("payrollRuns.create", 0).includes("ไม่ใช้ชั่วโมงทำงาน"), "all", JSON.stringify(no).slice(0, 400));
  }
  // ── Y1 other tax year (engine 2, booked + no book): 2025-12 planned 2025-12-25, paid 2026-01-05 ──
  {
    const x: Step = { bad: [] };
    const extra: string[] = [];
    const seq = async (nm: string, booked: boolean, choice: "recalculate" | "pay_as_calculated") => {
      const [a, b] = [await X.system(`${nm}เอ`, 2, booked), await X.system(`${nm}บี`, 2, booked)];
      for (const s of [a, b]) for (const [k, v] of [["E1", 3_000_000], ["E2", 6_000_000], ["E3", 9_900_000]] as const) await X.profile(s, k, v);
      await step(x, `${nm} create`, a, b, () => go(W.owner, a, "payrollRuns.create", { period: "2025-12", payDate: "2025-12-25" }), () => A.createPayrollRunV2Action(form(b, { periodKey: "2025-12", payDate: "2025-12-25" })));
      const [ra, rb] = [await X.runRow(a, "2025-12"), await X.runRow(b, "2025-12")];
      await step(x, `${nm} approve`, a, b, () => go(W.owner, a, "payrollRuns.approve", { runId: ra.id }), () => A.approveRunV2Action(form(b, { runId: rb.id, net: rb.totalNetSatang, items: rb.items.length })));
      const acc = booked ? { financeAccountId: a.fin } : {};
      const plain = await X.tool(W.owner, nameOf("payrollRuns.pay"), { runId: ra.id, ...acc, paidOn: "2026-01-05" }, a.id);
      if (!/hr_payroll_runs_recalculate_pay_year/.test(plain.error ?? "") || !/hr_payroll_runs_pay_as_calculated/.test(plain.error ?? "")) extra.push(`plain ${JSON.stringify(plain)}`);
      const scr = () => A.payRunV2YearAction(form(b, { runId: rb.id, paidOn: "2026-01-05", financeAccountId: b.fin, yearChoice: choice, yearReason: "จ่ายตามสลิปเดิม" }));
      const t = await step(x, `${nm} ${choice}`, a, b, () => (choice === "recalculate" ? go(W.owner, a, "payrollRuns.recalculatePayYear", { runId: ra.id, paidOn: "2026-01-05" }) : go(W.owner, a, "payrollRuns.payAsCalculated", { runId: ra.id, ...acc, paidOn: "2026-01-05", reason: "จ่ายตามสลิปเดิม" })), scr);
      if (cardHas(t.card, ra).length) extra.push(`card ${cardHas(t.card, ra)}`);
      if (!t.card.includes("ปีภาษี 2568") || !t.card.includes("ปีภาษี 2569")) extra.push(`years ${t.card}`);
      const same = await X.tool(W.owner, nameOf(choice === "recalculate" ? "payrollRuns.recalculatePayYear" : "payrollRuns.payAsCalculated"), { runId: ra.id, paidOn: "2025-12-26", ...(choice === "recalculate" ? {} : { reason: "ทดสอบ ปีเดิม" }) }, a.id);
      if (!same.error) extra.push("same-year accepted");
      return { a, ra, t };
    };
    const k1 = await seq("ปีตาม", true, "pay_as_calculated");
    const k2 = await seq("ปีใหม่", true, "recalculate");
    const k3 = await seq("ปีไม่มีสมุด", false, "pay_as_calculated");
    const old = await P.hrPayrollRun.findUnique({ where: { id: k2.ra.id } });
    const nw = await X.runRow(k2.a, "2025-12");
    const keep = await P.hrPayrollRun.findUnique({ where: { id: k1.ra.id } });
    const au = await P.auditLog.findFirst({ where: { action: "hr.payroll.pay.yearKeep", targetId: k1.ra.id } });
    ck("Y1", { twin: x.bad.length === 0, extra: extra.length === 0, reversed: old.status === "REVERSED", draft: nw.status === "DRAFT" && nw.id !== old.id && nw.payDate.toISOString().startsWith("2026-01-05"), tax: nw.totalWhtSatang !== old.totalWhtSatang, keep: keep.status === "PAID" && keep.totalWhtSatang === k1.ra.totalWhtSatang, reason: au?.after?.reason === "จ่ายตามสลิปเดิม", said: k2.t.note.includes("รอบใหม่") && k1.t.note.includes("ตามที่คำนวณไว้"), nobook: k3.t.ok }, `${x.bad.join(" || ")} ## ${extra.join(" | ")} ## ${k1.t.note} | ${k2.t.note} | wht ${old.totalWhtSatang}→${nw.totalWhtSatang}`);
    // Y3 what the card promises: the income counts in the year it is really paid — PND 1, PND 1 Kor, 50 Tawi, payslip year — and the next run of that year catches the tax up (readers of the screens)
    {
      const FS = (await import("@/lib/modules/hr/filings/service")) as Any;
      const PS = (await import("@/lib/modules/hr/payslip")) as Any;
      const c = { tenantId: TA, systemId: k1.a.id };
      const e = k1.a.emp.E3!;
      await FS.saveFilingProfile(c, own, { taxId: "0105555000013", branchNo: "000000", employerName: "บริษัท คิวซี จ่ายข้ามปี จำกัด", employerAddress: "1 ถนนทดสอบ แขวงทุ่งพญาไท เขตราชเทวี กรุงเทพมหานคร 10400", deptName: "สำนักงานใหญ่", lto: false, branchType: "", rdUserId: "QCREF00000000000034", rdFormFlag: 1, ssoAccountNo: "9876543210", ssoBranchNo: "000000", ssoEncoding: "TIS620", ssoWageMode: "CLAMPED", signerName: "นายผู้ลงนาม ทดสอบ", certPrefix: "HR50" });
      for (const [i, k] of ["E1", "E2", "E3"].entries()) {
        await P.hrEmployee.update({ where: { id: k1.a.emp[k]! }, data: { nationalId: ["1102000123454", "3100600999991", "1102000123454"][i], subdistrict: "ทุ่งพญาไท", district: "ราชเทวี", province: "กรุงเทพมหานคร", postcode: "10400" } });
        await FS.saveFilingPerson(c, own, { employeeId: k1.a.emp[k], title: "นาย", firstName: `ทดสอบ${k}`, lastName: "ข้ามปี" });
      }
      const item = keep && (await P.hrPayrollItem.findFirst({ where: { runId: keep.id, employeeId: e } }));
      const inForm = async (kind: string, period: string) => { const r = await FS.previewFiling(c, own, { kind, period }); return (((r?.rows ?? []) as Any[]).filter((x) => x.employeeId === e).map((x) => [Number(x.amountSatang), Number(x.taxSatang)])).join("/"); };
      const want = `9900000,${item.whtSatang}`;
      const forms = { pnd1New: await inForm("PND1", "2026-01"), pnd1Old: await inForm("PND1", "2025-12"), korNew: await inForm("PND1A", "2026"), korOld: await inForm("PND1A", "2025") };
      // the next run of the year: its accumulated income holds the December run, so the tax catches up
      const d1 = await go(W.owner, k1.a, "payrollRuns.create", { period: "2026-01", payDate: "2026-01-28" });
      const jan = await X.runRow(k1.a, "2026-01");
      const prior = (jan?.items.find((x: Any) => x.employeeId === e)?.ytdJson as Any)?.prior;
      const note = await M.PAY.payYearCatchUpOf(c, jan?.id);
      const slip = await PS.slipHistory(c, own, { employeeId: e, taxYear: 2026 });
      const slipOld = await PS.slipHistory(c, own, { employeeId: e, taxYear: 2025 });
      const is = await FS.issueTaxCertificate(c, own, { employeeId: e, taxYear: 2026, kind: "ANNUAL" }, { now: new Date("2027-01-10T05:00:00Z") }).catch((x: unknown) => ({ ok: false, reason: errText(x) }));
      const cert = is?.ok ? (await P.hrTaxCertificate.findUnique({ where: { id: is.certId } }))?.contentJson : null;
      ck("Y3", {
        pnd1: forms.pnd1New === want && forms.pnd1Old === "", kor: forms.korNew === want && forms.korOld === "", slip: slip.ok && slip.year.incomeSatang === 9_900_000 && slip.year.taxSatang === item.whtSatang && !(slipOld.year?.count > 0), cert: cert?.totalSatang === 9_900_000 && cert?.totalTaxSatang === item.whtSatang,
        next: d1.ok && prior?.incomeSatang === 9_900_000 && prior?.whtSatang === item.whtSatang, note: JSON.stringify(note) === JSON.stringify([{ periodKey: "2025-12", paidOn: "2026-01-05" }]),
      }, `${want} ${JSON.stringify(forms)} ${JSON.stringify(slip.year)} ${JSON.stringify(slipOld.year)} ${JSON.stringify(prior)} ${JSON.stringify(note)} ${JSON.stringify(cert ?? is).slice(0, 300)} ${d1.note}`);
    }
    // Y2: a daily-paid profile appears after approval ⇒ ORACLE-EDIT (HRAPI-78): refused before the old run is touched (it used to stop halfway with only a reversed run)
    const s = await X.system("ปีครึ่งทาง", 2, false);
    await X.profile(s, "E1", 3_000_000);
    await go(W.owner, s, "payrollRuns.create", { period: "2025-12", payDate: "2025-12-25" });
    const r = await X.runRow(s, "2025-12");
    await go(W.owner, s, "payrollRuns.approve", { runId: r.id });
    const asked = await X.tool(W.owner, nameOf("payrollRuns.recalculatePayYear"), { runId: r.id, paidOn: "2026-01-05" }, s.id);
    await X.profile(s, "E2", 0, { payType: "DAILY", dailyRateSatang: 50_000 });
    const half = await X.confirm(W.owner, asked.proposalId);
    ck("Y2", { failed: !half.ok && (await X.prop(asked.proposalId)).status === "FAILED", kept: (await P.hrPayrollRun.findUnique({ where: { id: r.id } })).status === "APPROVED", one: (await P.hrPayrollRun.count({ where: { systemId: s.id } })) === 1 }, half.note);
  }
  // ── C3 cardGaps ──
  {
    const gaps: string[] = [];
    const g = async (s: Sys, id: string, base: Any, alts: Any) => {
      const tc = { tenantId: TA, systemId: s.id, person: { userId: W.owner.id, role: "OWNER" }, ownChat: true, conversationId: await X.convOf(W.owner) };
      const o = await cardGaps(M.BR, tc, op(id), base, alts);
      gaps.push(...o.map((y) => `${id}: ${y}`));
      done.add(id);
    };
    const done = new Set<string>();
    const g2 = await X.system("การ์ด", 2, true);
    const fin2 = await X.finance(TA, g2.book!, "เงินสดหน้าร้าน");
    for (const [k, v] of [["E1", 3_000_000], ["E2", 2_000_000]] as const) await X.profile(g2, k, v);
    await g(g2, "salaryProfiles.put", { employeeId: g2.emp.E1, baseSalarySatang: 3_100_000 }, { baseSalarySatang: 3_200_000, ssoEligible: false, spouse: true, children: 3, otHourlyRateSatang: 45_000 });
    await g(g2, "payrollRuns.create", { period: "2025-12", payDate: "2025-12-25" }, { period: "2026-01", payDate: "2026-01-30" });
    await go(W.owner, g2, "payrollRuns.create", { period: "2025-12", payDate: "2025-12-25" });
    const r = await X.runRow(g2, "2025-12");
    for (const id of ["payrollRuns.recompute", "payrollRuns.delete", "payrollRuns.approve"]) await g(g2, id, { runId: r.id }, {});
    await go(W.owner, g2, "payrollRuns.approve", { runId: r.id });
    await g(g2, "payrollRuns.pay", { runId: r.id, financeAccountId: g2.fin, paidOn: "2025-12-25" }, { financeAccountId: fin2, paidOn: "2025-12-26", acknowledgeOtherTaxYear: true });
    await g(g2, "payrollRuns.payAsCalculated", { runId: r.id, financeAccountId: g2.fin, paidOn: "2026-01-05", reason: "จ่ายช้าเพราะวันหยุด" }, { financeAccountId: fin2, paidOn: "2026-01-06", reason: "จ่ายช้าเพราะธนาคารปิด" });
    await g(g2, "payrollRuns.recalculatePayYear", { runId: r.id, paidOn: "2026-01-05" }, { paidOn: "2026-01-06" });
    await g(g2, "payrollRuns.reverse", { runId: r.id, reason: "ทดสอบกลับรายการ" }, { reason: "เหตุผลอื่นที่ต่างไป" });
    await g(g2, "payrollSettings.engine", { engineVersion: 2, catCapBp: 900, totalCapBp: 1900 }, { engineVersion: 1, catCapBp: 1200, totalCapBp: 2500 });
    await g(g2, "payrollSettings.book", { bookId: a2.book }, { bookId: null });
    await g(g2, "payrollSettings.payAccount", { financeAccountId: g2.fin }, { financeAccountId: fin2 });
    await g(g2, "payrollSettings.posting", { on: false }, { on: true });
    await g(g2, "payrollSettings.attendancePay", { enabled: true, freeMin: 5 }, { enabled: false, late: false, earlyOut: false, absent: false, freeMin: 10, stepMin: 15 });
    await g(g2, "attendanceDeductions.sync", { period: "2026-02", after: g2.emp.E1 }, { period: "2026-03", after: g2.emp.E2 });
    await g(g2, "workEntries.finalize", { period: "2026-02" }, { period: "2026-03" });
    ck("C3", { gaps: gaps.length === 0, all: done.size === 16 }, `${done.size} ${gaps.join(" | ")}`);
  }
  // ── C4 the seeded QC shop (read only: the proposal is deleted, nothing confirmed) ──
  {
    const Q = jsonOf("scripts/hr-expected.json") as Any;
    const tid = Q?.tenant?.id as string;
    const actor = M.AIA.aiMemberActor(tid, Q.users.owner.userId, { role: "OWNER", unitAccess: [], permissions: {} });
    const conv = (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "qc api7" } })).id as string;
    const s = await M.TOOLS.runTool({ tenantId: tid, actor, conversationId: conv, systemId: Q.systems.HR }, nameOf("payrollRuns.reverse"), { runId: Q.paidRun.id, reason: "ตรวจการ์ดเท่านั้น" });
    const p = await P.aiProposal.findFirst({ where: { conversationId: conv } });
    const card = String(p?.summary ?? s);
    await P.aiProposal.deleteMany({ where: { conversationId: conv } });
    await P.aiConversation.deleteMany({ where: { id: conv } });
    ck("C4", { net: card.includes("172,416.42 บาท"), people: card.includes("พนักงาน: 11 คน"), sso: card.includes("7,899.00 บาท"), wht: card.includes("264.58 บาท"), paid: card.includes("จ่ายแล้ว") && card.includes("ไม่ย้อนกลับเอง") }, card);
  }
  // ── A1 Z0 ──
  {
    const props = (await P.aiProposal.findMany({ where: { tenantId: TA, kind: { startsWith: "hr." }, status: "EXECUTED" } })) as Any[];
    const audits = (await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." } } })) as Any[];
    const miss = props.filter((p) => audits.filter((y) => y.after?.proposalId === p.id && y.actorId === W.owner.id).length !== 1);
    ck("A1", { each: miss.length === 0 && props.length > 40, clean: audits.every((y) => !/satang|baseSalary/i.test(JSON.stringify({ ...y.after, changed: undefined })) && (y.after?.changed ?? []).every((n: Any) => /^[A-Za-z]+$/.test(n))) /* ORACLE-EDIT (HRAPI-78): names of the changed salary fields are recorded, never amounts */ }, `${props.length} ${miss.map((p) => p.kind).slice(0, 5)}`);
    const text = [...OUT.map((o) => o.s), ...cards.map((c) => c.card), JSON.stringify(await P.aiProposal.findMany({ where: { tenantId: TA } })), JSON.stringify(await P.auditLog.findMany({ where: { tenantId: TA } }))].join("\n");
    const raw = cards.filter((c) => /(?<!\()\b\d{4}-\d{2}-\d{2}\b/.test(String(c.card).replace(/«(?:[^«»]|««|»»)*»(?!»)/g, "")));
    ck("L7", { none: raw.length === 0, line: cards.some((c) => /ลงบัญชีทันทีใน.*วันที่ \d{1,2} \S+ 25\d\d/.test(String(c.card))) }, `${cards.length} cards · ${raw.slice(0, 2).map((c) => `${c.id} ${/.{0,40}\d{4}-\d{2}-\d{2}/.exec(c.card)?.[0]}`)}`);
    const hits = leaks(text, SEC);
    chk("Z0", hits.length === 0 && text.length > 50_000, "clean", `${text.length} ${hits}`);
  }
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
