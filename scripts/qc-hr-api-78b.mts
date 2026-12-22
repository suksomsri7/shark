// QC — HRAPI-78 (2/2): the independent review of ticket 7 — recalculation for another tax year refuses before anything is reversed, midnight, races, unfinished approval, long syncs, partial progress, audit targets, own money of the confirming person, cards
//   QC_ONLY=<part,…> runs some parts only (used for mutations).
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-78b.mts
import { type Any, type Base, type Sev, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { boot, errText, OP_IDS, type Sys } from "./qc-hr-api-7-lib.mjs";

const SUITE = "qc-hr-api-78b";
const CHECKS = `
R1|C|[db] (FIX-1) recalculate for another tax year: engine back to 1 / no law row for the pay date / employee without monthly pay / open overtime request ⇒ refused when proposing AND inside the service before the reversal: run still APPROVED, journal unchanged, one run of the period, reason said
R2|C|[db] (FIX-2) creating the new run throws after the reversal ⇒ told that the old run WAS reversed and why, audit row, never "try again" / "nothing written"
R3|C|[db] (NOTE 1 2) recalculation card says who becomes the maker and that late items are pulled in; done text gives the new run's totals · engine 1 ⇒ honest "not supported", not "same year"
C1|C|[db] (FIX-3 · mocked clock) proposed 31 Dec 23:59, confirmed 1 Jan 00:01 Bangkok: engine 1, engine 2 without and with a book ⇒ stale, still APPROVED · confirmed at 23:59 ⇒ paid
P1|C|[db] (review #4) two approvals at the same moment, engine 1 and 2 with a book ⇒ one wins, one accrual entry, one set of carried rows
P2|C|[db] (review #4) reverse against pay, recalculate against pay ⇒ one wins, the ledger balances to the surviving state, no stranded entry
P3|C|[db] (review #5) engine-2 run approved but not finished ⇒ approve completes it, posted once; again ⇒ refused
B1|C|[db] (review #7) reversing through the tool: later run, carried rows already in a run, refund already in a run ⇒ LATER_RUN / CARRY_BOUND / REFUND_BOUND, nothing written · open refunds are said on the card and rejected with the reversal
S1|C|[db] (FIX-5 · review #6) 53 people and a slow shop: the done text carries after=<id>, the second proposal's card counts only the remaining people and finishes them · a one-branch manager touches only that branch
S2|C|[db] (FIX-6) settings saved, reading back fails ⇒ still reported as saved with the right state (book, pay account, posting, attendance rule)
S3|C|[db] (NOTE 12) engine card warns about approved unpaid engine-2 runs · switching the attendance rule off: a new waiting row after proposing ⇒ stale
A1|C|[db] (FIX-4) every executed op leaves an audit row that names the run / employee / system · salary: names of the changed fields, no amount
O1|C|[db] (NOTE 5) proposed by a key or another person, confirmed by the employee concerned: first press adds the line and does nothing, second press goes on · proposer = confirmer ⇒ no extra press
N1|C|[db] (NOTE 3 7 9) approve card says what is carried over · create refused early for pay date out of range / zero base · recompute refused after hours were pulled says so
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API78B-${id}`, "HRAPI-78", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API78B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2400));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api78b-");
const { M, W, TA, u1, u2 } = X;
const op = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id);
const nameOf = (id: string) => op(id).tool.name as string;
const go = (w: Any, s: Sys, id: string, args: Any) => X.run(w, s, nameOf(id), args);
const ask = (w: Any, s: Sys, id: string, args: Any) => X.tool(w, nameOf(id), args, s.id);
const cx = (s: Sys) => ({ tenantId: TA, systemId: s.id });
const own = { role: "OWNER", unitAccess: [], permissions: {}, userId: W.owner.id };
const has = (t: string | undefined, ...xs: string[]): boolean => xs.every((x) => !!t?.includes(x));
const st = async (id: string): Promise<string> => (await X.prop(id)).status;
const runById = (id: string) => P.hrPayrollRun.findUnique({ where: { id }, include: { items: true } }) as Promise<Any>;
const YEAR = Number(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 4));
const LAST = YEAR - 1;
const okd = <T extends { ok: boolean }>(r: T, what: string): T => { if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r).slice(0, 400)}`); return r; };
async function addRun(s: Sys, period: string, approve: boolean, payDate = `${period}-25`): Promise<string> {
  const r = okd(await M.PG.createPayrollRunAs(cx(s), own, { periodKey: period, payDate }), "create");
  if (approve) {
    const f = await runById(r.runId);
    okd(await M.PG.approvePayrollRunAs(cx(s), own, { runId: r.runId, expect: { totalNetSatang: f.totalNetSatang, itemCount: f.items.length } }), "approve");
  }
  return r.runId;
}
async function shop(name: string, engine: 1 | 2, book: boolean): Promise<Sys> {
  const s = await X.system(name, engine, book);
  for (const [k, v] of [["E1", 3_000_000], ["E2", 6_000_000]] as const) await X.profile(s, k, v);
  return s;
}
const entries = async (s: Sys) => (await X.journalOf(s)) as Any[];
/** Σ debit − credit per account over every entry (0 everywhere = nothing left standing) */
const standing = (js: Any[]): Record<string, number> => {
  const t: Record<string, number> = {};
  for (const j of js) for (const l of j.lines as string[]) { const [c, d, k] = l.split(":"); t[c!] = (t[c!] ?? 0) + Number(d) - Number(k); }
  return Object.fromEntries(Object.entries(t).filter(([, v]) => v !== 0));
};

async function recalc(): Promise<void> {
  const s = await shop("ก่อนกลับ", 2, true);
  const p = `${LAST}-12`;
  const id = await addRun(s, p, true, `${p}-25`);
  const paidOn = `${YEAR}-01-05`;
  const before = JSON.stringify([await entries(s), (await runById(id)).status]);
  const bad: string[] = [];
  const both = async (label: string, code: RegExp, words: RegExp) => {
    const t = await ask(W.owner, s, "payrollRuns.recalculatePayYear", { runId: id, paidOn });
    if (t.proposalId || !code.test(String(t.error))) bad.push(`${label} tool ${JSON.stringify(t).slice(0, 240)}`);
    const v = await M.PG.payPayrollRunAs(cx(s), own, { runId: id, paidOn, financeAccountId: s.fin, yearChoice: "recalculate" });
    if (v.ok || !code.test(`code=${v.code}`) || !words.test(v.reason) || !v.reason.includes("ยังไม่มีอะไรถูกกลับรายการ")) bad.push(`${label} service ${JSON.stringify(v)}`);
    if (JSON.stringify([await entries(s), (await runById(id)).status]) !== before || (await P.hrPayrollRun.count({ where: { systemId: s.id, periodKey: p } })) !== 1) bad.push(`${label} something was written`);
  };
  await X.setEngine(s.id, 1);
  await both("engine", /ENGINE_V1/, /รุ่น/);
  await X.setEngine(s.id, 2);
  const rows = (await P.$queryRawUnsafe(`SELECT id FROM "HrLawTable" WHERE status = 'ACTIVE'::"HrLawStatus" AND kind = 'TAX_BRACKET'::"HrLawKind"`)) as Any[];
  try {
    await P.$executeRawUnsafe(`UPDATE "HrLawTable" SET status = 'DRAFT'::"HrLawStatus" WHERE id = ANY($1::text[])`, rows.map((r) => r.id));
    await both("law", /LAW_MISSING/, /./);
  } finally {
    await P.$executeRawUnsafe(`UPDATE "HrLawTable" SET status = 'ACTIVE'::"HrLawStatus" WHERE id = ANY($1::text[])`, rows.map((r) => r.id));
  }
  await X.profile(s, "E3", 0, { payType: "DAILY", dailyRateSatang: 50_000 });
  await both("daily", /VARIABLE_PAY/, /./);
  await P.hrSalaryProfile.deleteMany({ where: { employeeId: s.emp.E3 } });
  const ot = await P.hrOtRequest.create({ data: { tenantId: TA, systemId: s.id, employeeId: s.emp.E1, date: new Date(`${p}-10T00:00:00Z`), startAt: new Date(`${p}-10T11:00:00Z`), endAt: new Date(`${p}-10T12:00:00Z`), minutes: 60, timing: "AFTER", status: "PENDING", requestedByUserId: W.owner.id } }).catch((e: unknown) => { bad.push(`ot fixture ${errText(e).slice(-300)}`); return null; });
  if (ot) { await both("overtime", /OT_OPEN/, /./); await P.hrOtRequest.deleteMany({ where: { systemId: s.id } }); }
  ck("R1", { all: bad.length === 0 }, bad.join(" | "));

  // control + NOTE 1: now it goes through
  await X.adjust(s, "E1", p, "BONUS", 12_300);
  const r = await go(W.owner, s, "payrollRuns.recalculatePayYear", { runId: id, paidOn });
  const nw = await X.runRow(s, p);
  const net = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format((nw?.totalNetSatang ?? 0) / 100);
  const v1 = await shop("รุ่นเดิมข้ามปี", 1, false);
  const v1id = await addRun(v1, p, true);
  const v1t = [await ask(W.owner, v1, "payrollRuns.recalculatePayYear", { runId: v1id }), await ask(W.owner, v1, "payrollRuns.payAsCalculated", { runId: v1id, reason: "จ่ายช้าทดสอบ" })];
  ck("R3", { ok: r.ok && nw?.id !== id && nw?.status === "DRAFT", card: has(r.card, "นับเป็นผู้สร้างรอบใหม่", "อนุมัติหลังรอบเดิม"), totals: has(r.note, "รอบใหม่", net, "2 คน"), v1: v1t.every((t) => !t.proposalId && /ENGINE_V1/.test(String(t.error)) && has(String(t.error), "รุ่นเดิม", "acknowledgeOtherTaxYear") && !String(t.error).includes("ปีภาษีเดียวกับแผน")) }, `${r.note} ${net} | ${r.card} | ${JSON.stringify(v1t)}`);

  // FIX-2: the insert of the new run throws
  const h = await shop("สร้างโยน", 2, true);
  const hid = await addRun(h, p, true, `${p}-25`);
  const fn = `qc78b_${X.tag.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  let out: Any;
  try {
    await P.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger AS $f$ BEGIN IF NEW."systemId" = '${h.id}' THEN RAISE EXCEPTION 'qc78 injected'; END IF; RETURN NEW; END $f$ LANGUAGE plpgsql`);
    await P.$executeRawUnsafe(`CREATE TRIGGER "${fn}" BEFORE INSERT ON "HrPayrollRun" FOR EACH ROW EXECUTE FUNCTION "${fn}"()`);
    out = await go(W.owner, h, "payrollRuns.recalculatePayYear", { runId: hid, paidOn });
  } finally {
    await P.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${fn}" ON "HrPayrollRun"`);
    await P.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${fn}"()`);
  }
  const au = await P.auditLog.findFirst({ where: { action: "hr.payroll.pay.yearRecalc", targetId: hid } });
  const again = await go(W.owner, h, "payrollRuns.create", { period: p, payDate: paidOn });
  ck("R2", { failed: !out.ok && (await st(out.id)) === "FAILED", said: has(out.note, "กลับรายการรอบเดิมแล้ว", "สร้างรอบใหม่ไม่สำเร็จ", "เหตุ:") && !/ยังไม่ได้|ไม่ว่างชั่วคราว/.test(out.note), audit: au?.after?.toRunId === null && au.after.createCode === "FAILED", reversed: (await runById(hid)).status === "REVERSED", again: again.ok }, `${out.note} | ${JSON.stringify(au?.after)} | ${again.note}`);
}

// ═══ mocked clock ═══
const RealDate = Date;
function setClock(iso: string | null): void {
  if (!iso) { globalThis.Date = RealDate; return; }
  const shift = new RealDate(iso).getTime() - RealDate.now();
  class D extends RealDate {
    constructor(...a: Any[]) { if (a.length) super(...(a as [number])); else super(RealDate.now() + shift); }
    static now(): number { return RealDate.now() + shift; }
  }
  globalThis.Date = D as DateConstructor;
}
async function midnight(): Promise<void> {
  const p = `${YEAR}-12`;
  const [a, b, c, d] = [await shop("เที่ยงคืนหนึ่ง", 1, false), await shop("เที่ยงคืนสอง", 2, false), await shop("เที่ยงคืนสมุด", 2, true), await shop("ก่อนเที่ยงคืน", 1, false)];
  const ids = [await addRun(a, p, true, `${p}-28`), await addRun(b, p, true, `${p}-28`), await addRun(c, p, true, `${p}-28`), await addRun(d, p, true, `${p}-28`)];
  const out: Any[] = [];
  try {
    setClock(`${YEAR}-12-31T16:58:30Z`); // 23:58:30 in Bangkok
    const props = [];
    for (const [i, s] of [a, b, c, d].entries()) props.push(await ask(W.owner, s, "payrollRuns.pay", { runId: ids[i], ...(s.book ? { financeAccountId: s.fin } : {}) }));
    for (const x of props) await X.confirm1(W.owner, x.proposalId);
    out.push(await X.confirm1(W.owner, props[3]!.proposalId, true));
    setClock(`${YEAR}-12-31T17:01:00Z`); // 00:01 on 1 January
    for (const x of props.slice(0, 3)) out.push({ ...(await X.confirm1(W.owner, x.proposalId, true)), st: await st(x.proposalId) });
    const again = await ask(W.owner, a, "payrollRuns.pay", { runId: ids[0] });
    out.push(again);
  } finally {
    setClock(null);
  }
  const status = await Promise.all(ids.map(async (i) => (await runById(i)).status));
  ck("C1", { before: out[0].ok && status[3] === "PAID", stale: out.slice(1, 4).every((r) => !r.ok && r.st === "FAILED"), still: status.slice(0, 3).every((x) => x === "APPROVED"), ask: /TAX_YEAR_ACK_REQUIRED/.test(String(out[4].error)) }, `${JSON.stringify(out)} ${status}`);
}

// ═══ races ═══
async function races(): Promise<void> {
  const bad: string[] = [];
  for (const engine of [1, 2] as const) {
    const s = await shop(`พร้อมกัน${engine}`, engine, true);
    if (engine === 2) await X.adjust(s, "E1", `${YEAR}-02`, "DEDUCTION", 900_000); // over the cap ⇒ one carried row
    const id = await addRun(s, `${YEAR}-02`, false);
    const [p1, p2] = [await ask(W.owner, s, "payrollRuns.approve", { runId: id }), await ask(W.owner2, s, "payrollRuns.approve", { runId: id })];
    await Promise.all([X.confirm1(W.owner, p1.proposalId), X.confirm1(W.owner2, p2.proposalId)]);
    const rs = await Promise.all([X.confirm1(W.owner, p1.proposalId, true), X.confirm1(W.owner2, p2.proposalId, true)]);
    const [r, js] = [await runById(id), await entries(s)];
    const carried = await P.hrPayAdjustment.count({ where: { systemId: s.id, sourceType: "CARRY_FORWARD" } });
    if (rs.filter((x) => x.ok).length !== 1 || r.status !== "APPROVED" || js.length !== 1 || !r.journalEntryId || carried !== (engine === 2 ? 1 : 0)) bad.push(`v${engine} ${JSON.stringify(rs)} ${r.status} entries=${js.length} carried=${carried}`);
  }
  chk("P1", bad.length === 0, "one", bad.join(" | "));

  const odd: string[] = [];
  const wins: string[] = [];
  for (let i = 0; i < 3; i++) {
    const s = await shop(`แข่ง${i}`, 2, true);
    const id = await addRun(s, `${YEAR}-03`, true);
    const pay = await ask(W.owner, s, "payrollRuns.pay", { runId: id, financeAccountId: s.fin, paidOn: `${YEAR}-03-26` });
    const rev = await ask(W.owner2, s, "payrollRuns.reverse", { runId: id, reason: "ทดสอบแข่งกัน" });
    await Promise.all([X.confirm1(W.owner, pay.proposalId), X.confirm1(W.owner2, rev.proposalId)]);
    const [a, b] = await Promise.all([X.confirm1(W.owner, pay.proposalId, true), X.confirm1(W.owner2, rev.proposalId, true)]);
    const [r, js] = [await runById(id), await entries(s)];
    const left = standing(js);
    const good = a.ok !== b.ok && (a.ok ? r.status === "PAID" && js.length === 2 : r.status === "REVERSED" && Object.keys(left).length === 0 && !js.some((j) => j.lines.length === 0));
    wins.push(a.ok ? "pay" : "reverse");
    if (!good) odd.push(`reverse∥pay ${JSON.stringify([a, b])} ${r.status} ${js.length} ${JSON.stringify(left)}`);
  }
  for (let i = 0; i < 3; i++) {
    const s = await shop(`แข่งปี${i}`, 2, true);
    const p = `${LAST}-12`;
    const id = await addRun(s, p, true);
    const paidOn = `${YEAR}-01-05`;
    const keep = await ask(W.owner, s, "payrollRuns.payAsCalculated", { runId: id, financeAccountId: s.fin, paidOn, reason: "จ่ายช้าทดสอบ" });
    const re = await ask(W.owner2, s, "payrollRuns.recalculatePayYear", { runId: id, paidOn });
    await Promise.all([X.confirm1(W.owner, keep.proposalId), X.confirm1(W.owner2, re.proposalId)]);
    const [a, b] = await Promise.all([X.confirm1(W.owner, keep.proposalId, true), X.confirm1(W.owner2, re.proposalId, true)]);
    const [r, js] = [await runById(id), await entries(s)];
    const drafts = await P.hrPayrollRun.count({ where: { systemId: s.id, periodKey: p, status: "DRAFT" } });
    const good = a.ok !== b.ok && (a.ok ? r.status === "PAID" && js.length === 2 && drafts === 0 : r.status === "REVERSED" && drafts === 1 && Object.keys(standing(js)).length === 0);
    wins.push(a.ok ? "keep" : "recalc");
    if (!good) odd.push(`recalc∥pay ${JSON.stringify([a, b])} ${r.status} ${js.length} drafts=${drafts}`);
  }
  chk("P2", odd.length === 0, "one winner", `${odd.join(" | ")} [${wins}]`);

  // approved, but the process died before the posting
  const s = await shop("ค้างอนุมัติ", 2, true);
  const id = await addRun(s, `${YEAR}-04`, false);
  await P.hrPayrollRun.update({ where: { id }, data: { status: "APPROVED", approvedById: W.owner.id, approvedAt: new Date() } });
  const f = await go(W.owner2, s, "payrollRuns.approve", { runId: id });
  const [r, js] = [await runById(id), await entries(s)];
  const g = await ask(W.owner2, s, "payrollRuns.approve", { runId: id });
  ck("P3", { ok: f.ok, posted: js.length === 1 && !!r.journalEntryId && r.stepsJson?.finalized === true && r.status === "APPROVED", again: !g.proposalId && /NOT_DRAFT/.test(String(g.error)) }, `${f.note} ${js.length} ${JSON.stringify(g)}`);
}

async function reversals(): Promise<void> {
  const s = await shop("กลับไม่ได้", 2, false);
  const [p1, p2] = [`${YEAR}-02`, `${YEAR}-03`];
  const claim = await X.adjust(s, "E1", p1, "DEDUCTION", 900_000);
  const small = await X.adjust(s, "E2", p1, "DEDUCTION", 10_000);
  const r1 = await addRun(s, p1, true);
  const bad: string[] = [];
  const no = async (label: string, code: RegExp) => {
    const before = await X.raw(s);
    const r = await go(W.owner, s, "payrollRuns.reverse", { runId: r1, reason: "ทดสอบกลับ" });
    if (r.ok || !code.test(r.note) || (await X.raw(s)) !== before) bad.push(`${label}: ${r.note}`);
    return r;
  };
  const r2 = await addRun(s, p2, false); // the draft binds the carried row of r1
  await no("carry", /ยกไป|ยอดยก/);
  const f2 = await runById(r2);
  okd(await M.PG.approvePayrollRunAs(cx(s), own, { runId: r2, expect: { totalNetSatang: f2.totalNetSatang, itemCount: f2.items.length } }), "approve r2");
  await no("later", /รอบ.*(หลัง|ถัดไป)/);
  // a refund of the small deduction, alone in a later draft
  const t = await shop("กลับมีคืนเงิน", 2, false);
  const c1 = await X.adjust(t, "E2", p1, "DEDUCTION", 10_000);
  const t1 = await addRun(t, p1, true);
  const g = okd(await M.PAY.giveBackClaim(cx(t), { userId: W.owner.id }, { claimId: c1, amountSatang: 5_000, periodKey: p2 }), "give back");
  await P.hrPayAdjustment.update({ where: { id: g.id }, data: { status: "APPROVED" } });
  const t2 = await addRun(t, p2, false);
  const before = await X.raw(t);
  const rb = await go(W.owner, t, "payrollRuns.reverse", { runId: t1, reason: "ทดสอบกลับ" });
  if (rb.ok || !/คืนเงินของรายการหัก/.test(rb.note) || (await X.raw(t)) !== before || !rb.card.includes("อยู่ในรอบจ่ายงวดหลังแล้ว")) bad.push(`refund bound: ${rb.note} ${rb.card}`);
  okd(await M.PG.deleteDraftPayrollRunAs(cx(t), own, { runId: t2 }), "delete draft");
  const fin = await go(W.owner, t, "payrollRuns.reverse", { runId: t1, reason: "ทดสอบกลับ" });
  ck("B1", { all: bad.length === 0, free: fin.ok && fin.card.includes("คำขอคืนเงินที่อ้างรายการหักของรอบนี้ 1 รายการจะถูกยกเลิก") && (await P.hrPayAdjustment.findUnique({ where: { id: g.id } })).status === "REJECTED" }, `${bad.join(" | ")} ${fin.note} ${fin.card} ${claim}${small}`);
}

// ═══ long sync · settings · audit ═══
async function longSync(): Promise<void> {
  const s = await X.system("คนเยอะ", 1, false);
  const period = `${YEAR}-09`;
  await P.appSystem.update({ where: { id: s.id }, data: { settings: { hrAttendancePay: { enabled: true, late: true, earlyOut: true, absent: true, freeMin: 0, stepMin: 1 }, hrAttendancePayInForce: [{ from: `${YEAR}-01`, to: null }] } } });
  const shift = (await P.hrShift.create({ data: { tenantId: TA, systemId: s.id, unitId: null, name: "เช้า", startMin: 540, endMin: 1080, breakMin: 60 } })).id;
  const ids = [s.emp.E1!, s.emp.E2!, s.emp.E3!];
  for (let i = 0; i < 50; i++) ids.push(await X.fx.mkEmp(TA, s.id, `คนที่${i} ${X.tag}`, { unitId: i % 2 ? u1 : u2, startDate: "2024-01-01", status: "ACTIVE" }));
  await P.hrSalaryProfile.createMany({ data: ids.map((employeeId) => ({ tenantId: TA, systemId: s.id, employeeId, baseSalarySatang: 2_400_000, ssoEligible: true, personalDeductionJson: {} })) });
  await P.hrRosterEntry.createMany({ data: ids.map((employeeId, i) => ({ tenantId: TA, systemId: s.id, employeeId, date: new Date(`${period}-02T00:00:00Z`), shiftId: shift, unitId: i % 2 ? u1 : u2, startMin: 540, endMin: 1080, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date(`${period}-01T00:00:00Z`) })) });
  // one branch only (the button needs hr.payadjust.request on top of the pay view)
  await P.membership.updateMany({ where: { tenantId: TA, userId: W.mgrPay1.id }, data: { permissions: { "hr.payroll.read": true, "hr.payadjust.request": true } } });
  const fz = await go(W.mgrPay1, s, "workEntries.finalize", { period });
  const units = new Map(((await P.hrEmployee.findMany({ where: { systemId: s.id }, select: { id: true, unitId: true } })) as Any[]).map((e) => [e.id, e.unitId]));
  const closed = (await P.hrAttendanceDay.findMany({ where: { systemId: s.id }, select: { employeeId: true } })) as Any[];
  okd(await M.WE.finalizeWorkEntryDays(cx(s), own, { periodKey: period }), "finalize all");
  let after: string | undefined;
  for (let i = 0; i < 20; i++) { const r = okd(await M.WE.buildWorkEntrySnapshot(cx(s), own, { periodKey: period, ...(after ? { after } : {}) }), "hours"); if (!r.next) break; after = r.next; }
  const mg = await go(W.mgrPay1, s, "attendanceDeductions.sync", { period });
  const mine = (await P.hrPayAdjustment.findMany({ where: { systemId: s.id }, select: { employeeId: true } })) as Any[];
  await P.hrAttendanceDeduction.deleteMany({ where: { systemId: s.id } });
  await P.hrPayAdjustment.deleteMany({ where: { systemId: s.id } });
  // the clock runs 30 s per reading once the work starts ⇒ the service stops after the first page
  const p1 = await ask(W.owner, s, "attendanceDeductions.sync", { period });
  await X.confirm1(W.owner, p1.proposalId);
  const realNow = Date.now;
  let extra = 0;
  let one: Any;
  try {
    Date.now = () => realNow() + (/syncAttendanceDeductions/.test(new Error().stack ?? "") ? (extra += 25_000) : 0);
    one = await X.confirm1(W.owner, p1.proposalId, true);
  } finally {
    Date.now = realNow;
  }
  const n1 = await P.hrPayAdjustment.count({ where: { systemId: s.id } });
  const next = /after=(\S+)/.exec(one.note)?.[1] ?? "";
  const two = await go(W.owner, s, "attendanceDeductions.sync", { period, after: next });
  const rowsNow = (await P.hrPayAdjustment.findMany({ where: { systemId: s.id }, select: { employeeId: true } })) as Any[];
  const sorted = [...ids].sort();
  ck("S1", {
    branch: fz.ok && closed.length > 0 && closed.every((r) => units.get(r.employeeId) === u1) && mg.ok && mine.length > 0 && mine.every((r) => units.get(r.employeeId) === u1), first: one.ok && n1 === 50 && next === sorted[49],
    card: two.card.includes("ที่ยังเหลือ 3 คน"), rest: two.ok && rowsNow.length === 53 && new Set(rowsNow.map((r) => r.employeeId)).size === 53 && !two.note.includes("after="),
  }, `${fz.note} closed=${closed.length} mine=${mine.length} ${mg.ok} ${mg.note} | ${one.note} n1=${n1} | ${two.note} | ${two.card} | ${rowsNow.length}`);
}

async function settings(): Promise<void> {
  const s = await shop("อ่านกลับ", 2, true);
  const other = (await M.SYS.createSystem(TA, "ACCOUNT", `สมุดใหม่ ${X.tag}`)).id as string;
  const real = P.$extends;
  /** after the first committed transaction every read made by the read-back step fails */
  const broken = async (id: string, args: Any): Promise<Any> => {
    const p = await ask(W.owner, s, id, args);
    if (!p.proposalId) return { ok: false, note: JSON.stringify(p), hit: 0 };
    await X.confirm1(W.owner, p.proposalId);
    let hit = 0;
    P.$extends = function (this: Any, ...a: Any[]) {
      if (/refreshed|now = await getAttendancePayPolicy|\bcatch\b.*getAttendancePayPolicy/.test(new Error().stack ?? "") || (armed && /getAttendancePayPolicy/.test(new Error().stack ?? ""))) { hit++; throw new Error("qc78 read back failed"); }
      const c = real.apply(P, a as Any);
      return new Proxy(c, { get: (t: Any, k) => (k === "$transaction" ? async (...x: Any[]) => { const v = await t.$transaction(...x); armed = true; return v; } : t[k]) });
    } as Any;
    let armed = false;
    try {
      const r = await X.confirm1(W.owner, p.proposalId, true);
      return { ...r, hit };
    } finally {
      P.$extends = real;
    }
  };
  const a = await broken("payrollSettings.payAccount", { financeAccountId: s.fin });
  const b = await broken("payrollSettings.posting", { on: false });
  const c = await broken("payrollSettings.book", { bookId: other });
  const d = await broken("payrollSettings.attendancePay", { enabled: true });
  const set = (await P.appSystem.findUnique({ where: { id: s.id } })).settings;
  ck("S2", { payAccount: a.ok && a.hit > 0 && /ตั้งบัญชีจ่ายเงินเดือนแล้ว/.test(a.note), posting: b.ok && b.hit > 0 && /ปิดการลงบัญชี/.test(b.note), book: c.ok && c.hit > 0 && /เลือกสมุดบัญชี/.test(c.note), rule: d.ok && d.hit > 0 && /เปิดอยู่/.test(d.note), written: set.hrAttendancePay?.enabled === true }, JSON.stringify([a, b, c, d]));

  const e = await shop("เตือนรุ่น", 2, false);
  await addRun(e, `${YEAR}-02`, true);
  const en = await ask(W.owner, e, "payrollSettings.engine", { engineVersion: 1 });
  const card = String((await X.prop(en.proposalId ?? "∅"))?.summary ?? JSON.stringify(en));
  await P.appSystem.update({ where: { id: e.id }, data: { settings: { hrPayroll: { engineVersion: 2 }, hrAttendancePay: { enabled: true, late: true, earlyOut: true, absent: true, freeMin: 0, stepMin: 1 }, hrAttendancePayInForce: [{ from: `${YEAR}-01`, to: null }] } } });
  const off = await ask(W.owner, e, "payrollSettings.attendancePay", { enabled: false });
  await P.hrPayAdjustment.create({ data: { tenantId: TA, systemId: e.id, employeeId: e.emp.E1, periodKey: `${YEAR}-05`, kind: "DEDUCTION", amountSatang: 100, status: "PENDING", sourceType: "ABSENT_RULE", sourceRef: `qc78-${X.tag}` } });
  const late = await X.confirm(W.owner, off.proposalId);
  ck("S3", { warn: has(card, "ที่อนุมัติแล้วยังไม่จ่าย", `${YEAR}-02`), stale: !late.ok && (await st(off.proposalId)) === "FAILED" }, `${card} | ${late.note}`);
}

async function audits(): Promise<void> {
  const s = await shop("ประวัติ", 2, true);
  const p = `${YEAR}-06`;
  await go(W.owner, s, "salaryProfiles.put", { employeeId: s.emp.E1, baseSalarySatang: 3_333_300, children: 2, ssoEligible: true });
  await go(W.owner, s, "payrollRuns.create", { period: p, payDate: `${p}-28` });
  const id = (await X.runRow(s, p)).id as string;
  for (const [o, a] of [["recompute", {}], ["approve", {}], ["pay", { financeAccountId: s.fin, paidOn: `${p}-29` }], ["reverse", { reason: "ทดสอบประวัติ" }]] as const) okd(await go(W.owner, s, `payrollRuns.${o}`, { runId: id, ...a }), o);
  okd(await go(W.owner, s, "payrollRuns.create", { period: p, payDate: `${p}-28` }), "again");
  const id2 = (await X.runRow(s, p)).id as string;
  okd(await go(W.owner, s, "payrollRuns.delete", { runId: id2 }), "delete");
  okd(await go(W.owner, s, "payrollSettings.engine", { engineVersion: 2, catCapBp: 900 }), "engine");
  const rows = ((await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." } } })) as Any[]).filter((r) => [s.id, id, id2, s.emp.E1].includes(r.targetId));
  const at = (o: string, t: string) => rows.some((r) => r.action === `hr.api.${o}` && r.targetId === t);
  const all = (await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." } } })) as Any[];
  const sal = rows.find((r) => r.action === "hr.api.salaryProfiles.put");
  ck("A1", {
    declared: OP_IDS.every((o) => typeof op(o).auditTarget === "function"), runs: ["create", "recompute", "approve", "pay", "reverse"].every((o) => at(`payrollRuns.${o}`, id)) && at("payrollRuns.delete", id2), type: rows.filter((r) => r.targetId === id).every((r) => r.targetType === "HrPayrollRun"),
    system: at("payrollSettings.engine", s.id), none: !all.some((r) => r.targetType === "ApiOp"), salary: sal?.targetType === "HrEmployee" && JSON.stringify([...(sal.after?.changed ?? [])].sort()) === '["baseSalarySatang","children"]' && !/3333300|33,333/.test(JSON.stringify(sal)),
  }, `${JSON.stringify(sal)} ${all.filter((r) => r.targetType === "ApiOp").map((r) => r.action)}`);
}

async function ownMoney(): Promise<void> {
  const s = await shop("เงินตัวเอง", 1, false);
  await P.hrEmployee.update({ where: { id: s.emp.E1 }, data: { linkedUserId: W.owner.id } });
  const k = await X.key("own", ["hr.payroll.write", "hr.payroll.pay"], s.id);
  const id = await addRun(s, `${YEAR}-07`, false);
  const press = async (name: string, args: Any, line: string) => {
    const p = await X.tool(k, nameOf(name), args, s.id);
    if (!p.proposalId) return { ok: false, why: JSON.stringify(p) };
    const c0 = String((await X.prop(p.proposalId)).summary);
    const before = await X.raw(s);
    const a = await X.confirm1(W.owner, p.proposalId);
    const c1 = String((await X.prop(p.proposalId)).summary);
    const quiet = !a.ok && !a.needsSecondConfirm && a.note.includes(line) && (await X.raw(s)) === before && (await st(p.proposalId)) === "PENDING" && !c0.includes(line) && c1.includes(line);
    const b = await X.confirm(W.owner, p.proposalId);
    return { ok: quiet && b.ok, why: `${JSON.stringify([a, b])} ${c1}` };
  };
  const r1 = await press("payrollRuns.approve", { runId: id }, "มีเงินเดือนของผู้กดยืนยันเอง");
  const r2 = await press("salaryProfiles.put", { employeeId: s.emp.E1, baseSalarySatang: 3_100_000 }, "เงินเดือนของผู้กดยืนยันเอง");
  const self = await go(W.owner, s, "salaryProfiles.put", { employeeId: s.emp.E1, baseSalarySatang: 3_200_000 });
  const others = await X.tool(k, nameOf("salaryProfiles.put"), { employeeId: s.emp.E2, baseSalarySatang: 6_100_000 }, s.id);
  const plain = await X.confirm1(W.owner, others.proposalId);
  ck("O1", { run: r1.ok, salary: r2.ok, self: self.ok && self.card.includes("เงินเดือนของผู้สั่งเอง"), others: plain.needsSecondConfirm === true }, `${r1.why} | ${r2.why} | ${self.note} | ${JSON.stringify(plain)}`);
}

async function cards(): Promise<void> {
  const s = await shop("การ์ดครบ", 2, false);
  const p = `${YEAR}-02`;
  await X.adjust(s, "E1", p, "DEDUCTION", 900_000);
  const id = await addRun(s, p, false);
  const ap = await ask(W.owner, s, "payrollRuns.approve", { runId: id });
  const card = String((await X.prop(ap.proposalId)).summary);
  const far = await ask(W.owner, s, "payrollRuns.create", { period: `${YEAR}-03`, payDate: `${YEAR + 2}-03-01` });
  await X.profile(s, "E3", 0);
  const zero = await ask(W.owner, s, "payrollRuns.create", { period: `${YEAR}-03`, payDate: `${YEAR}-03-28` });
  await P.hrSalaryProfile.deleteMany({ where: { employeeId: s.emp.E3 } });
  // refused in the transaction, after the hours were pulled: an open overtime request of the period
  const rp = await ask(W.owner, s, "payrollRuns.recompute", { runId: id });
  await P.hrOtRequest.create({ data: { tenantId: TA, systemId: s.id, employeeId: s.emp.E1, date: new Date(`${p}-10T00:00:00Z`), startAt: new Date(`${p}-10T11:00:00Z`), endAt: new Date(`${p}-10T12:00:00Z`), minutes: 60, timing: "AFTER", status: "PENDING", requestedByUserId: W.owner.id } });
  const re = await X.confirm(W.owner, rp.proposalId);
  // 15 branches with long names: the approve card still fits
  const big = await X.system("หลายสาขา", 2, false);
  for (let i = 0; i < 15; i++) {
    const u = await X.fx.newUnit(TA, `สาขาห้างสรรพสินค้ากลางเมืองชั้น ${i} อาคารตะวันออก`, `long${i}`);
    const e = await X.fx.mkEmp(TA, big.id, `คน${i}`, { unitId: u, startDate: "2024-01-01", status: "ACTIVE" });
    await P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: big.id, employeeId: e, baseSalarySatang: 12_345_600, ssoEligible: true, personalDeductionJson: {} } });
  }
  const bid = await addRun(big, p, false);
  const bc = await ask(W.owner, big, "payrollRuns.approve", { runId: bid });
  const bcard = String((await X.prop(bc.proposalId ?? "∅"))?.summary ?? "");
  ck("N1", { carry: has(card, "ติดเพดาน 1 คน", "งวดถัดไป", " บาท"), far: !far.proposalId && /PAYDATE/.test(String(far.error)), zero: !zero.proposalId && /เงินเดือนฐานเป็น 0/.test(String(zero.error)), pulled: !re.ok && re.note.includes("ดึงชั่วโมงทำงานของงวดใหม่ไปแล้ว") && !/ยังไม่ได้เขียน/.test(re.note), big: bcard.length > 0 && bcard.length <= 1500 && bcard.includes("อีก 9 สาขา") }, `${card} | ${JSON.stringify(far)} | ${JSON.stringify(zero)} | ${re.note} | ${bcard.length} ${JSON.stringify(bc).slice(0, 200)}`);
}

const only = process.env.QC_ONLY?.split(",");
let crashed = "";
for (const part of [recalc, midnight, races, reversals, longSync, settings, audits, ownMoney, cards]) {
  if (only && !only.includes(part.name)) continue;
  try {
    await part();
  } catch (e) {
    crashed += `${part.name}: ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""} `;
    console.log(`💥 ${crashed}`);
  }
}
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: only ? [...only] : [] });
