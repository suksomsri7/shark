// QC — HRAPI-6 review fixes (HRAPI-INT-1 · /tmp/hr-api/hrapi-6-review.md F1–F7 N3 N6 N9 + the tests the review asked for): real doors on the lane DB.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-6b.mts
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, vOf } from "./qc-hr-lib.mjs";
import { isErr, openDoors } from "./qc-hr-api-fix-lib.mjs";
import { v1Item } from "./qc-hr-h3.8-lib.mjs";

const SUITE = "qc-hr-api-6b";
const CHECKS = `
M4|[pure] account-number masking: Thai digits, slash, underscore, long dash, spaced dashes, 4 digits or more · short numbers stay · book names masked too
B1|shop with a linked book: payrollSettings.get gives books, pay accounts and the default account to the OWNER, the owner's key and an all-branches pay viewer · manager without pay and a branch-limited pay viewer get link state + linked book name only
T1|payrollRuns.get with unitId or needsReview: matchedTotals = sums of the matching employees · totals stay the whole run · no filter = no matchedTotals · branches only on the first page
A1|audit rows keep the filters used (unitId, needsReview, stranded + employeeId, missing, state) also when the answer is an empty list
H1|700 employees x 31 stored days: every employee has all minutes (no silent 20,000-row cut) · the basis of workEntries.build is the same twice
O1|openingYtd.list of a shop over 500: an existing employee outside the first 500 = 422 with the reason, unknown id = 404 · capped true
S1|stranded adjustments: a branch-limited viewer sees every row of their branch behind 230 rows of another one, not capped · over 1,000 rows in the shop = capped true
W1|workEntries.build card says how many confirmed branches must confirm again · recompute then really clears the confirmation
W2|payroll approved while hours are being pulled: the answer says part of the data was replaced and why · refused before anything was written = refused, FAILED
C1|two people confirm the hours of one branch at the same moment: one wins, the other is refused, the recorded name is the winner
C2|confirmBranch: hours changed without a recompute = stale · run recomputed from the same data = still confirmable · card proposed by a key and confirmed by the owner records the owner · MANAGER ["*"] and MANAGER [] are refused before a card is made, exactly like the service behind the button
V1|statutory group: STAFF with read+pay limited to a branch and MANAGER with only pay read are refused on bank files, filings, tax certificates, salary certificates and opening YTD
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`API6B-${id}`, "HRAPI-INT", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "API6B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1400));

const D = await openDoors(SUITE, "qc-hr-api6b-");
const { P, tag, BR } = D;
const SER = await D.imp("@/lib/modules/hr/api/serialize-payroll");
const WE = await D.imp("@/lib/modules/hr/work-entries");
const GATED = await D.imp("@/lib/modules/hr/payroll-gated");
const SYS = await D.imp("@/lib/modules/system/service");

function pure(): void {
  const m = SER.safeAccountName as (s: string) => string;
  const hide = ["๑๒๓-๔-๕๖๗๘๙-๐", "123/4/567", "123_456_789", "123–4–56789–0", "123 - 456 - 7890", "KBank1234567890", "1234"];
  const bad = hide.filter((s) => /\p{Nd}/u.test(m(`บัญชี ${s} ออมทรัพย์`)) || !m(`บัญชี ${s} ออมทรัพย์`).includes("•••"));
  const s = { engineVersion: 2, catCapBp: 1, totalCapBp: 1, link: "ONE", books: [{ id: "b", name: "สมุด ๑๒๓-๔-๕๖๗๘๙-๐" }], bookId: "b", linkedBookId: "b", payAccounts: [], payFinanceAccountId: null };
  ck("M4", { hidden: !bad.length, short: m("บัญชี 2") === "บัญชี 2" && m("สาขา 12 กับ 34") === "สาขา 12 กับ 34", book: ![true, false].some((full) => /[๐-๙]/.test(JSON.stringify(SER.serializePayrollSettings(s, full)))) }, `${bad}`);
}

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, u1, u2, sA, sA2, E, today, tool, rest, confirm, prop, status, key, paySystem } = W;
  const own = vOf(U.owner);
  const PAYK = ["hr.employee.read", "hr.payrun.read", "hr.payroll.write"];
  const MG = {
    owner: U.owner, payAll: await W.mk("payall", "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true }), payA: await W.mk("paya", "MANAGER", [u1], { "hr.payroll.read": true }), mgr: await W.mk("mgra", "MANAGER", [u1], {}),
    payLim: await W.mk("paylim", "STAFF", [u1], { "hr.payroll.read": true, "hr.payroll.pay": true }), mgrStar: await W.mk("mgrstar", "MANAGER", ["*"], {}), mgrNone: await W.mk("mgrnone", "MANAGER", [], {}),
  } as Record<string, Any>;
  const KA = await key("pay A", PAYK, sA);

  // ── B1 ──
  {
    const book = (await SYS.createSystem(TA, "ACCOUNT", `สมุด ๑๒๓-๔-๕๖๗๘๙-๐ ${tag}`)).id as string;
    const second = (await SYS.createSystem(TA, "ACCOUNT", `สมุดสอง ${tag}`)).id as string;
    const l = await D.PAY.setPayrollBook({ tenantId: TA, systemId: sA }, own, { accountSystemId: book });
    const fin = (await P.accountFinance.create({ data: { tenantId: TA, systemId: book, type: "BANK", name: `กสิกร 123 - 456 - 7890 ${tag}` } })).id as string;
    const full = [await tool(MG.owner, "hr_payroll_settings_get", {}), await tool(MG.payAll, "hr_payroll_settings_get", {}), (await rest("GET", "/payroll/settings", KA)).data];
    const thin = [await tool(MG.mgr, "hr_payroll_settings_get", {}), await tool(MG.payA, "hr_payroll_settings_get", {})];
    ck("B1", {
      linked: l.ok, full: full.every((x) => x?.accounting?.link === "ONE" && x.accounting.linkedBookId === book && x.accounting.books.some((b: Any) => b.id === second) && x.accounting.payAccounts.some((a: Any) => a.id === fin && a.name === `กสิกร ••• ${tag}`)),
      thin: thin.every((x) => canon(Object.keys(x.accounting ?? {}).sort()) === canon(["link", "linkedBookName"]) && x.accounting.link === "ONE" && x.accounting.linkedBookName === `สมุด ••• ${tag}` && !JSON.stringify(x).includes(second) && !JSON.stringify(x).includes(fin)),
    }, JSON.stringify([l, full.map((x) => x?.error ?? x?.accounting), thin]));
  }

  // ── T1 A1 (one run of 60 people in two branches) ──
  {
    const ids = Array.from({ length: 60 }, (_, i) => `qc6b${tag}r${String(i).padStart(2, "0")}`);
    await P.hrEmployee.createMany({ data: ids.map((id, i) => ({ tenantId: TA, systemId: sA2, id, name: `คนในรอบ ${i} ${tag}`, unitId: i % 3 ? u1 : u2, startDate: dbDate("2025-01-01"), active: true, employmentStatus: "ACTIVE" })) as Any });
    const items = ids.map((_, i) => v1Item(1_500_000 + i, [], { add: 0, deduct: 0, gross: 1_500_000 + i, ssoBase: 1_500_000, ee: 75_000, wht: i }));
    const sum = (k: "netSatang" | "grossSatang" | "whtSatang", f = (_: number) => true) => items.reduce((n, x, i) => n + (f(i) ? (x as Any)[k] : 0), 0);
    const run = (await P.hrPayrollRun.create({ data: { tenantId: TA, systemId: sA2, periodKey: "2026-08", payDate: new Date("2026-08-31T05:00:00Z"), status: "APPROVED", engineVersion: 1, totalGrossSatang: sum("grossSatang"), totalNetSatang: sum("netSatang"), totalWhtSatang: sum("whtSatang"), totalSsoEmployeeSatang: 75_000 * 60, totalSsoEmployerSatang: 75_000 * 60 } })).id as string;
    await P.hrPayrollItem.createMany({ data: ids.map((employeeId, i) => ({ tenantId: TA, systemId: sA2, runId: run, employeeId, ...items[i] })) as Any });
    const K2 = await key("pay A2", PAYK, sA2);
    const all = (await rest("GET", `/payroll/runs/${run}`, K2)).data;
    const p2 = (await rest("GET", `/payroll/runs/${run}?cursor=${all.nextCursor}`, K2)).data;
    const north = (await rest("GET", `/payroll/runs/${run}?unitId=${u2}&limit=5`, K2)).data;
    const ok = (await rest("GET", `/payroll/runs/${run}?needsReview=false`, K2)).data;
    const need = (await rest("GET", `/payroll/runs/${run}?needsReview=true`, K2)).data;
    const inNorth = (i: number) => i % 3 === 0;
    ck("T1", {
      north: north.matched === 20 && north.items.length === 5 && north.matchedTotals.headcount === 20 && north.matchedTotals.netSatang === sum("netSatang", inNorth) && north.matchedTotals.whtSatang === sum("whtSatang", inNorth), whole: north.totals.netSatang === sum("netSatang") && north.headcount === 60 && all.totals.netSatang === sum("netSatang"),
      parts: ok.matchedTotals.netSatang + need.matchedTotals.netSatang === sum("netSatang") && ok.matched + need.matched === 60, plain: !("matchedTotals" in all), branches: all.branches?.length === 2 && all.truncated === true && !("branches" in p2) && p2.totals.netSatang === sum("netSatang"),
    }, JSON.stringify([north, ok?.matchedTotals, need?.matchedTotals]).slice(0, 900));
    const t0 = new Date();
    const nobody = await W.emp({ unitId: u1 });
    await rest("GET", `/payroll/runs/${run}?unitId=${u2}&needsReview=false`, K2);
    await rest("GET", `/payroll/adjustments?stranded=true&employeeId=${nobody}`, KA);
    await rest("GET", `/payroll/salary-profiles?missing=true`, KA);
    await rest("GET", `/payroll/opening-ytd?taxYear=2026&state=SET`, KA);
    const rows = ((await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." }, createdAt: { gte: t0 } }, orderBy: { createdAt: "asc" } })) as Any[]).map((r) => r.after);
    ck("A1", { four: rows.length === 4, run: rows[0]?.unitId === u2 && rows[0]?.needsReview === "false", stranded: rows[1]?.employeeId === nobody && rows[1]?.count === 0, missing: rows[2]?.missing === "true", state: rows[3]?.state === "SET" && rows[3]?.count === 0 }, JSON.stringify(rows));
  }

  // ── H1 O1 (700 people) ──
  const month = "2026-08";
  {
    const big = (await SYS.createSystem(TA, "HR", `ร้านใหญ่ ${tag}`)).id as string;
    const N = 700;
    const id = (i: number) => `qc6b${tag}b${String(i).padStart(3, "0")}`;
    await P.hrEmployee.createMany({ data: Array.from({ length: N }, (_, i) => ({ tenantId: TA, systemId: big, id: id(i), code: String(i).padStart(4, "0"), name: `คนที่ ${i} ${tag}`, unitId: u1, startDate: dbDate("2025-01-01"), active: true, employmentStatus: "ACTIVE" })) as Any });
    for (let i = 0; i < N; i += 100) {
      const days = Array.from({ length: 100 }, (_, k) => k + i).flatMap((e) => Array.from({ length: 31 }, (_, d) => ({ tenantId: TA, systemId: big, employeeId: id(e), date: dbDate(addDay(`${month}-01`, d)), periodKey: month, unitId: u1, dayClass: "WORKDAY", dayStatus: "WORKED", workMin: 60, sourcesJson: {}, inputHash: "x", digest: "x", builtAt: new Date() })));
      await P.hrWorkDay.createMany({ data: days as Any });
    }
    const pv = await WE.workEntryPreview({ tenantId: TA, systemId: big }, own, { periodKey: month });
    const short = pv.rows.filter((r: Any) => r.summary.workMin !== 31 * 60).length;
    const op = D.op("workEntries.build");
    const a = await tool(U.owner, "hr_payroll_work_entries_build", { period: month, hrSystemId: big });
    const b = await tool(U.owner, "hr_payroll_work_entries_build", { period: month, hrSystemId: big });
    const [pa, pb] = [(await prop(a.proposalId))?.payload?.basis, (await prop(b.proposalId))?.payload?.basis];
    ck("H1", { stored: (await P.hrWorkDay.count({ where: { systemId: big } })) === N * 31, rows: pv.rows.length === N, full: short === 0, basis: !!op && !!pa && pa === pb }, `${pv.rows?.length} short=${short} ${JSON.stringify([a, b]).slice(0, 300)}`);
    const KB = await key("pay big", PAYK, big);
    const o = [await rest("GET", `/payroll/opening-ytd?taxYear=2026&employeeId=${id(650)}`, KB), await rest("GET", `/payroll/opening-ytd?taxYear=2026&employeeId=${W.RAND}`, KB), await rest("GET", `/payroll/opening-ytd?taxYear=2026&employeeId=${id(3)}`, KB), await rest("GET", "/payroll/opening-ytd?taxYear=2026", KB)];
    ck("O1", { beyond: o[0]!.st === 422 && /500/.test(o[0]!.err.message_th), unknown: o[1]!.code === "404:not_found", within: o[2]!.st === 200 && o[2]!.data.items.length === 1, capped: o[3]!.data.capped === true && o[3]!.data.counts.set + o[3]!.data.counts.missing + o[3]!.data.counts.notNeeded === 500 }, o.map((x) => `${x.code} ${x.err?.message_th ?? ""}`).join(" | "));
    await P.hrWorkDay.deleteMany({ where: { systemId: big } });
  }

  // ── S1 ──
  {
    const S = await paySystem("ค้าง");
    const [a, b] = [await S.person(), await S.person({ unitId: u2 })];
    await P.hrPayrollRun.create({ data: { ...S.ctx, periodKey: "2026-07", payDate: new Date("2026-07-31T05:00:00Z"), status: "APPROVED" } });
    const mk = (n: number, pre: string, employeeId: string) => P.hrPayAdjustment.createMany({ data: Array.from({ length: n }, (_, i) => ({ ...S.ctx, id: `qc6b${tag}${pre}${String(i).padStart(4, "0")}`, employeeId, periodKey: "2026-07", kind: "BONUS", amountSatang: 100, status: "APPROVED" })) as Any });
    await mk(230, "a", b);
    await mk(20, "z", a);
    const ask = (who: Any) => tool(who, "hr_pay_adjustments_list", { stranded: "true", hrSystemId: S.sys });
    const [r1, r2] = [await ask(MG.payA), await ask(U.owner)];
    await mk(800, "m", b);
    const [r3, r4] = [await ask(MG.payA), await ask(U.owner)];
    ck("S1", { limited: r1.total === 20 && r1.capped === undefined, owner: r2.total === 250 && r2.capped === undefined, capped: r3.capped === true && r4.capped === true && r4.total === 1000 }, JSON.stringify([r1.total, r1.capped, r2.total, r2.capped, r3.total, r3.capped, r4.total, r4.capped, r1.error]));
    await P.hrPayAdjustment.deleteMany({ where: { systemId: S.sys } });
  }

  // ── a finished month with a v2 draft run and two branches ──
  const last = addDay(`${today.slice(0, 7)}-01`, -1);
  const pk = last.slice(0, 7);
  const draft = async (name: string) => {
    const S = await paySystem(name);
    const sh = await S.shift(480, 1020);
    const [a1, a2, b1] = [await S.person(), await S.person(), await S.person({ unitId: u2 })];
    const work = async (e: string, day: string, unitId = u1) => {
      const r = (await P.hrRosterEntry.create({ data: { ...S.ctx, employeeId: e, date: dbDate(day), shiftId: sh, unitId, startMin: 480, endMin: 1020, breakMin: 0, crossesMidnight: false, published: true, publishedAt: new Date() } })).id as string;
      await S.punch(e, "IN", `${day}T08:00`, r);
      await S.punch(e, "OUT", `${day}T17:00`, r);
    };
    await work(a1, `${pk}-03`);
    await work(b1, `${pk}-04`, u2);
    const close = async () => { await WE.finalizeWorkEntryDays(S.ctx, own, { periodKey: pk }); return WE.buildWorkEntrySnapshot(S.ctx, own, { periodKey: pk }); };
    await close();
    const made = await GATED.createPayrollRunAs(S.ctx, own, { periodKey: pk, payDate: last });
    if (!made.ok) throw new Error(`run ${name}: ${JSON.stringify(made)}`);
    const steps = async () => ((await P.hrPayrollRun.findFirst({ where: { id: made.runId } }))?.stepsJson?.branches ?? {}) as Any;
    const ask = (who: Any, unitId = u1) => tool(who, "hr_payroll_runs_confirm_branch", { runId: made.runId, unitId, ...(who.raw ? {} : { hrSystemId: S.sys }) });
    return { ...S, a1, a2, b1, work, close, runId: made.runId as string, steps, ask };
  };
  // ── W1 C2 ──
  {
    const S = await draft("ยืนยัน");
    const first = await S.ask(U.owner);
    // hours pulled again from the same data and the run recalculated: nothing the person saw has changed
    const again = await GATED.recomputePayrollRunAs(S.ctx, own, { runId: S.runId });
    const same = await confirm(U.owner, first.proposalId);
    const s1 = await S.steps();
    const build = await tool(U.owner, "hr_payroll_work_entries_build", { period: pk, hrSystemId: S.sys });
    const re = await GATED.recomputePayrollRunAs(S.ctx, own, { runId: S.runId });
    const s2 = await S.steps();
    const none = await tool(U.owner, "hr_payroll_work_entries_build", { period: pk, hrSystemId: S.sys });
    ck("W1", { was: !!s1[u1], card: /สาขาที่ยืนยันชั่วโมงแล้ว: 1 สาขา/.test(build.summary) && /ต้องยืนยันใหม่/.test(build.summary), cleared: re.ok && !Object.keys(s2).length, gone: !/สาขาที่ยืนยันชั่วโมงแล้ว/.test(none.summary) }, JSON.stringify([s1, build.summary ?? build.error, s2]));
    // hours change, the run is NOT recalculated
    const p = await S.ask(U.owner);
    await S.work(S.a2, `${pk}-10`);
    await S.close();
    const stale = await confirm(U.owner, p.proposalId);
    const s3 = await S.steps();
    const viaKey = await S.ask({ ...(await key("confirm", PAYK, S.sys)) });
    const kc = await confirm(U.owner, viaKey.proposalId);
    const s4 = await S.steps();
    const star = await S.ask(MG.mgrStar, u2);
    const svc = await D.PAY.confirmBranchHours(S.ctx, vOf(MG.mgrStar), { runId: S.runId, unitId: u2 });
    const nobody = await S.ask(MG.mgrNone, u2);
    ck("C2", { same: again.ok && same.ok && s1[u1].userId === U.owner.id, stale: !stale.ok && (await status(p.proposalId)) === "FAILED" && !s3[u1], key: kc.ok && s4[u1]?.userId === U.owner.id, star: isErr(star) && !svc.ok && !(await S.steps())[u2], none: isErr(nobody) }, JSON.stringify([again, same, stale, viaKey, kc, star, svc, nobody]));
  }
  // ── C1 ──
  {
    const S = await draft("แข่ง");
    let ok = true;
    const seen: string[] = [];
    for (let round = 0; round < 3; round += 1) {
      const [p1, p2] = [await S.ask(U.owner), await S.ask(MG.mgr)];
      const press = async (who: Any, id: string) => D.PROPS.executeProposal(await W.mem(who), { tenantId: TA }, id, { userId: who.id, confirm2x: true });
      const r = await Promise.all([press(U.owner, p1.proposalId), press(MG.mgr, p2.proposalId)]);
      const by = (await S.steps())[u1]?.userId;
      const wins = r.filter((x: Any) => x.ok).length;
      const winner = r[0]!.ok ? U.owner.id : MG.mgr.id;
      seen.push(`${wins}:${by === winner}:${r.map((x: Any) => x.note).join("/")}`);
      if (wins !== 1 || by !== winner) ok = false;
      await GATED.recomputePayrollRunAs(S.ctx, own, { runId: S.runId });
    }
    // the service lock itself, without the bridge in front
    const mark = { ok: false as const, code: "ALREADY_CONFIRMED", reason: "x" };
    const direct = await D.PAY.confirmBranchHours(S.ctx, own, { runId: S.runId, unitId: u1 }, { guard: async () => mark });
    ck("C1", { ok, guard: !direct.ok && direct.code === "ALREADY_CONFIRMED" && !(await S.steps())[u1] }, seen.join(" | "));
  }
  // ── W2 ──
  {
    const S = await paySystem("กลางทาง");
    const ids = Array.from({ length: 130 }, (_, i) => `qc6b${tag}w${String(i).padStart(3, "0")}`);
    await P.hrEmployee.createMany({ data: ids.map((id, i) => ({ ...S.ctx, id, name: `คนกลุ่ม ${i} ${tag}`, unitId: i % 40 ? u1 : null, startDate: dbDate("2025-01-01"), active: true, employmentStatus: "ACTIVE" })) as Any });
    const t = await tool(U.owner, "hr_payroll_work_entries_build", { period: pk, hrSystemId: S.sys });
    const go = confirm(U.owner, t.proposalId);
    let run = "";
    for (let i = 0; i < 400 && !run; i += 1) {
      if (await P.hrWorkDay.count({ where: { systemId: S.sys } })) run = (await P.hrPayrollRun.create({ data: { ...S.ctx, periodKey: pk, payDate: new Date(), status: "APPROVED" } })).id;
      else await new Promise((r) => setTimeout(r, 25));
    }
    const r = await go;
    const people = ((await P.hrWorkDay.findMany({ where: { systemId: S.sys }, distinct: ["employeeId"], select: { employeeId: true } })) as Any[]).length;
    await P.hrPayrollRun.deleteMany({ where: { id: run } });
    const t2 = await tool(U.owner, "hr_payroll_work_entries_build", { period: pk, hrSystemId: S.sys });
    // approved after the card was made, before pressing: nothing is touched
    const before = await P.hrWorkDay.count({ where: { systemId: S.sys } });
    const run2 = (await P.hrPayrollRun.create({ data: { ...S.ctx, periodKey: pk, payDate: new Date(), status: "APPROVED" } })).id as string;
    const r2 = await confirm(U.owner, t2.proposalId);
    const done = D.op("workEntries.build").hr.doneTh;
    const base = { period: pk, unitId: null, employees: 50, daysWritten: 9, daysUnchanged: 0, daysRemoved: 0, daysToReview: 0, complete: false, stopped: null, noBranch: 4 };
    ck("W2", { partial: people > 0 && people < 130 && /บางส่วน/.test(r.note) && /ล็อก|อนุมัติ/.test(r.note), refused: !r2.ok && (await P.hrWorkDay.count({ where: { systemId: S.sys } })) === before, text: /ยังไม่ระบุสาขาประจำ 4 คน/.test(done(base)) && !/ยังไม่ระบุ/.test(done({ ...base, noBranch: 0 })) && !/ยังไม่ครบ/.test(done({ ...base, complete: true })) }, JSON.stringify([people, r, r2]));
    await P.hrPayrollRun.deleteMany({ where: { id: run2 } });
  }
  // ── V1 ──
  {
    const calls: [string, Any][] = [["hr_bank_files_list", { runId: W.runA }], ["hr_filings_list", {}], ["hr_tax_certs_summary", { taxYear: 2026 }], ["hr_salary_certs_list", {}], ["hr_opening_ytd_list", { taxYear: 2026 }]];
    const open: string[] = [];
    for (const [n, a] of calls) for (const who of ["payLim", "payA"]) if (!isErr(await tool(MG[who], n, a))) open.push(`${n}/${who}`);
    const ok = [];
    for (const [n, a] of calls) ok.push(!isErr(await tool(MG.payAll, n, a)));
    ck("V1", { refused: !open.length, control: ok.every(Boolean) }, `${open} ${ok}`);
  }
  void BR; void E;
}

let crashed = "";
try { pure(); await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
for (const t of D.fx.tenants) for (const x of ["HrWorkEntry", "HrWorkDay", "HrPayrollOpeningYtd", "AccountFinance"]) await D.fx.rawRows(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t);
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
