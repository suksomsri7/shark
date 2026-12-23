// QC — HRAPI-8 (1/2): pay additions/deductions, stock charges, opening year-to-date — the tool path writes exactly what the screen writes (satang-exact), the card says the money, the next draft run changes by that amount
//   (2/2 = qc-hr-api-8b: who may confirm, stale, state machine, consent, shared rooms, keys, MCP log)
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-8.mts
import { randomUUID } from "node:crypto";
import { type Any, type Base, type Sev, type Who, errText, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";
import { bahtOf, boot, fd, leaks, nextP, NORMAL_RISK, NOW, READS, type Sys, WRITES, YEAR } from "./qc-hr-api-8-lib.mjs";

const SUITE = "qc-hr-api-8";
/** n months from now — ORACLE-EDIT (HRAPI-78): periods more than 12 months away are refused (F5) */
const Q = (n: number): string => nextP(NOW.slice(0, 7), n);
const CHECKS = `
S1|C|[pure] 13 writes: tier 3 · channel tool · skill hr_payroll · scope hr.payroll.write · explicit personKeys + gate · target + card + basis + expect · two-step except the four that only file / close a request (reason stated) · 2 reads on hr.payrun.read
P1|C|[db] file: tool = screen row for row (bonus with note, deduction, advance, overtime by hours priced from the wage) and the card shows employee, sign, baht, period, one-off
P2|C|[db] approve = screen (addition, deduction) · approving in a period that has a run lands in the next period and card + result say so
P3|C|[db] the next draft run's net of the person falls by exactly the approved deduction + advance, and rises again by exactly the deleted item (satang) · draft recomputed = screen
P4|C|[db] reject = screen · delete unbound = screen · delete inside a draft run = screen (run recomputed, both audits)
P5|C|[db] move a left-behind item = screen, card names both periods
P6|C|[db] give back a deduction taken in a paid run = screen (engine 2) · period read = the form's period · more than what is left ⇒ refused
K1|C|[db] stock: file with an item that is taken out of stock = screen (charge, deduction, movement, stock on hand, outbox) · damage by description = screen
K2|C|[db] stock: withdraw waiting / approved / in a draft run / in a paid run = screen; card says which of the four happens · paid run ⇒ amount owed on card and row
K3|C|[db] stock: mark repaid = screen
Y1|C|[db] opening figures: one person = screen, new and changed (new revision, old one superseded) · card shows old → new of all five figures and the downstream effect
Y2|C|[db] opening "no income before" = screen (as-of day = start day when the person started this year)
Y3|C|[db] opening bulk = screen, unchanged rows untouched · more than 20 ⇒ refused and says so · wrong rows all named · duplicate row named · nothing proposed
C1|C|[db] cardGaps: changing any input field changes the card (13 ops)
C2|C|[db] first confirmation of a two-step op writes nothing, proposal stays PENDING
R1|C|[db] stockCharges.mine = the screen's list for the requester, no amounts · both reads leave a pay-read audit row
A1|C|[db] audit: one hr.api row per executed op by the confirming person, no amount and no typed text in it
Z0|C|[db] no tax id, bank account or national id anywhere · typed note / description / reason / consent number never in an answer
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API8-${id}`, "HRAPI-8", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API8-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1800));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api8-");
const { M, W, TA, SEC, OUT } = X;
const op = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id);
const nameOf = (id: string) => op(id).tool.name as string;
const heldBad: string[] = [];
const go = async (w: Who, s: Sys, id: string, args: Any) => {
  const r = await X.run(w, s, nameOf(id), args);
  if (r.id && (NORMAL_RISK.includes(id) ? r.two : !r.two || !r.held)) heldBad.push(id);
  return r;
};
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
const [NOTE, DESC, REASON, CONSENT_NO] = ["หมายเหตุลับทดสอบแปด", "จานแตกสามใบแปด", "ยื่นผิดคนทดสอบแปด", "ยินยอม-แปด-77"];
type Step = { bad: string[]; notes: Record<string, string>; cards: Record<string, string> };
const newStep = (): Step => ({ bad: [], notes: {}, cards: {} });
/** one step on both sides → equal rows */
async function step(x: Step, name: string, a: Sys, b: Sys, tool: () => Promise<Any>, scr: () => Promise<Any>, who: Who = W.owner): Promise<Any> {
  const t = await tool();
  const s = await X.screen(who, scr);
  if (!t.ok || !s.ok) x.bad.push(`${name}: tool ${t.ok} ${t.note} | screen ${s.ok} ${s.note}`);
  const d = await X.diff(a, b);
  if (d.length) x.bad.push(`${name}: ${d[0]}`);
  x.notes[name] = t.note;
  x.cards[name] = t.card;
  return t;
}
const has = (card: string | undefined, ...xs: string[]): boolean => xs.every((y) => !!card?.includes(y));
const lastAdj = async (s: Sys, w: Any = {}): Promise<Any> => P.hrPayAdjustment.findFirst({ where: { systemId: s.id, ...w }, orderBy: { createdAt: "desc" } });
const A = M.act;

function statics(): void {
  const mine = WRITES.map(op);
  ck("S1", {
    n: mine.every(Boolean) && READS.every(op), tier: mine.every((o) => o.hr.tier === 3 && o.hr.channel === "tool" && o.kind === "write" && o.tool.skill === "hr_payroll" && o.action === "hr.payroll.write"),
    gate: mine.every((o) => o.hr.personKeys?.length && (typeof o.hr.personGate === "function" || o.hr.noPayGate)), card: mine.every((o) => o.hr.target && o.hr.card && o.hr.basis && o.hr.expect?.length),
    two: mine.every((o) => M.PROPS.DESTRUCTIVE_KINDS.has(`hr.${o.id}`) !== NORMAL_RISK.includes(o.id)), why: NORMAL_RISK.every((i) => (op(i).hr.risk?.reason ?? "").length > 20),
    keys: op("payAdjustments.approve").hr.personKeys.join() === "hr.payadjust.approve" && op("payAdjustments.reject").hr.personKeys.join() === "hr.payadjust.reject", reads: READS.every((i) => op(i).kind === "read" && op(i).action === "hr.payrun.read"),
  });
}

async function adjustments(): Promise<void> {
  const [a, b] = [await X.system("เอ"), await X.system("บี")];
  for (const s of [a, b]) for (const [k, v] of [["E1", 1_500_000], ["E2", 1_400_050], ["E3", 1_250_000]] as const) await X.profile(s, k, v);
  const P1 = Q(2);
  const file = (s: Sys, k: string, o: Any) => A.requestAdjustmentAction(s.id, null, fd({ employeeId: s.emp[k], periodKey: P1, ...o }));
  const x = newStep();
  await step(x, "bonus", a, b, () => go(W.owner, a, "payAdjustments.create", { employeeId: a.emp.E1, period: P1, kind: "BONUS", amountSatang: 123_456, note: NOTE }), () => file(b, "E1", { kind: "BONUS", amountBaht: "1,234.56", note: NOTE }));
  await step(x, "deduct", a, b, () => go(W.owner, a, "payAdjustments.create", { employeeId: a.emp.E2, period: P1, kind: "DEDUCTION", amountSatang: 77_777 }), () => file(b, "E2", { kind: "DEDUCTION", amountBaht: "777.77", note: "" }));
  await step(x, "advance", a, b, () => go(W.owner, a, "payAdjustments.create", { employeeId: a.emp.E2, period: P1, kind: "ADVANCE", amountSatang: 50_001 }), () => file(b, "E2", { kind: "ADVANCE", amountBaht: "500.01", note: "" }));
  await step(x, "ot", a, b, () => go(W.owner, a, "payAdjustments.create", { employeeId: a.emp.E1, period: P1, kind: "OT", hours: 2.5 }), () => file(b, "E1", { kind: "OT", hours: "2.5", note: "" }));
  const ot = await lastAdj(a, { kind: "OT" });
  await step(x, "blind ot", a, b, () => go(W.req, a, "payAdjustments.create", { employeeId: a.emp.E3, period: P1, kind: "OT", hours: 1 }), () => file(b, "E3", { kind: "OT", hours: "1", note: "" }), W.req);
  // ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the note is saved, so the person who confirms must read it on the card (it used to be left out)
  ck("P1", {
    twin: x.bad.length === 0, bonus: has(x.cards.bonus, "กอไก่", "โบนัส", `+${bahtOf(123_456)}`, P1, "ครั้งเดียว", "รออนุมัติ") && x.cards.bonus!.includes(NOTE), deduct: has(x.cards.deduct, "ขอไข่", `-${bahtOf(77_777)}`, "รายการหัก", "หนังสือยินยอม"),
    ot: ot.amountSatang > 0 && has(x.cards.ot, `+${bahtOf(ot.amountSatang)}`, "2.5 ชั่วโมง"), blind: !/\d บาท/.test(x.cards["blind ot"] ?? "") && has(x.cards["blind ot"], "คอควาย"),
  }, `${x.bad.join(" || ")} ${x.cards.bonus} ${x.cards.ot} ${x.cards["blind ot"]}`);

  // approve: addition + deduction in an open period; then the draft run
  const idOf = async (s: Sys, w: Any): Promise<string> => (await lastAdj(s, w))?.id ?? "∅";
  const dec = (s: Sys, id: string, status: string) => A.decideAdjustmentAction(form(s, { id, status }));
  for (const s of [a, b]) await X.makeRun(s, P1);
  const net0 = await X.netOf(a, "E2", P1);
  for (const s of [a, b]) {
    await P.hrPayrollItem.deleteMany({ where: { systemId: s.id } });
    await P.hrPayrollRun.deleteMany({ where: { systemId: s.id } });
  }
  const y = newStep();
  for (const [n, w] of [["ap bonus", { kind: "BONUS" }], ["ap deduct", { kind: "DEDUCTION" }], ["ap advance", { kind: "ADVANCE" }]] as const) {
    const [ia, ib] = [await idOf(a, w), await idOf(b, w)];
    await step(y, n, a, b, () => go(W.owner, a, "payAdjustments.approve", { adjustmentId: ia }), () => dec(b, ib, "APPROVED"));
  }
  const [ra] = [await X.makeRun(a, P1), await X.makeRun(b, P1)];
  const net1 = await X.netOf(a, "E2", P1);
  // approving while the period has a draft run ⇒ next period
  const late = { a: await X.adjust(a, "E1", P1, "ALLOWANCE", 40_404), b: await X.adjust(b, "E1", P1, "ALLOWANCE", 40_404) };
  const mv = await step(y, "ap moved", a, b, () => go(W.owner, a, "payAdjustments.approve", { adjustmentId: late.a }), () => dec(b, late.b, "APPROVED"));
  ck("P2", {
    twin: y.bad.length === 0, card: has(y.cards["ap deduct"], "ขอไข่", `-${bahtOf(77_777)}`, "ยอดสุทธิของงวดนั้นลด", "ระบบไม่มีบันทึก", "QC API8 owner") && has(y.cards["ap bonus"], `+${bahtOf(123_456)}`, "เงินได้ของงวดนั้นเพิ่ม"),
    moved: (await P.hrPayAdjustment.findUnique({ where: { id: late.a } })).periodKey === nextP(P1) && has(mv.card, nextP(P1), "มีรอบจ่ายแล้ว") && mv.note.includes(nextP(P1)), bound: (await idOf(a, { kind: "DEDUCTION", runId: ra.id })) !== "∅",
  }, `${y.bad.join(" || ")} ${mv.card} | ${mv.note} | ${y.cards["ap deduct"]}`);

  // delete inside the draft run
  const z = newStep();
  const [da, dbb] = [await idOf(a, { kind: "DEDUCTION" }), await idOf(b, { kind: "DEDUCTION" })];
  await step(z, "del bound", a, b, () => go(W.owner, a, "payAdjustments.delete", { adjustmentId: da }), () => A.cancelAdjustmentAction(form(b, { id: dbb })));
  const net2 = await X.netOf(a, "E2", P1);
  ck("P3", { twin: z.bad.length === 0, down: net0 !== null && net1 === net0 - 77_777 - 50_001, up: net2 === net1! + 77_777, card: has(z.cards["del bound"], bahtOf(net1!), "คำนวณรอบร่าง") }, `${net0} ${net1} ${net2} ${z.bad.join("|")} ${z.cards["del bound"]}`);
  const rej = { a: await X.adjust(a, "E3", Q(4), "BONUS", 5_000), b: await X.adjust(b, "E3", Q(4), "BONUS", 5_000) };
  await step(z, "reject", a, b, () => go(W.owner, a, "payAdjustments.reject", { adjustmentId: rej.a }), () => dec(b, rej.b, "REJECTED"));
  const free = { a: await X.adjust(a, "E3", Q(4), "BONUS", 6_000, { status: "APPROVED" }), b: await X.adjust(b, "E3", Q(4), "BONUS", 6_000, { status: "APPROVED" }) };
  await step(z, "del free", a, b, () => go(W.owner, a, "payAdjustments.delete", { adjustmentId: free.a }), () => A.cancelAdjustmentAction(form(b, { id: free.b })));
  ck("P4", { twin: z.bad.length === 0, rejected: (await P.hrPayAdjustment.findUnique({ where: { id: rej.a } })).status === "REJECTED", gone: (await P.hrPayAdjustment.count({ where: { id: { in: [free.a, da] } } })) === 0, card: has(z.cards.reject, `+${bahtOf(5_000)}`) && has(z.cards["del free"], "ลบถาวร", bahtOf(6_000)) }, z.bad.join(" || "));
  const st = { a: await X.adjust(a, "E1", P1, "BONUS", 7_070, { status: "APPROVED" }), b: await X.adjust(b, "E1", P1, "BONUS", 7_070, { status: "APPROVED" }) };
  const m = newStep();
  await step(m, "move", a, b, () => go(W.owner, a, "payAdjustments.move", { adjustmentId: st.a }), () => A.moveStrandedAdjustmentAction(form(b, { id: st.b })));
  ck("P5", { twin: m.bad.length === 0, to: (await P.hrPayAdjustment.findUnique({ where: { id: st.a } })).periodKey === nextP(P1), card: has(m.cards.move, `(${P1})`, `(${nextP(P1)})`, bahtOf(7_070)), said: m.notes.move!.includes(nextP(P1)) }, `${m.bad.join("|")} ${m.cards.move}`);

  // card gaps (free period, own rows)
  const tc = { tenantId: TA, systemId: a.id, person: { userId: W.owner.id, role: "OWNER" }, ownChat: true, conversationId: await X.convOf(W.owner) };
  const gaps: string[] = [];
  const gap = async (id: string, base: Any, alts: Any) => { for (const g of await cardGaps(M.BR, { ...tc, systemId: base.__sys ?? a.id }, op(id), Object.fromEntries(Object.entries(base).filter(([k]) => k !== "__sys")), alts)) gaps.push(`${id}.${g}`); };
  await gap("payAdjustments.create", { employeeId: a.emp.E1, period: Q(7), kind: "BONUS", amountSatang: 100 }, { employeeId: a.emp.E2, period: Q(8), kind: "ALLOWANCE", amountSatang: 200, hours: { value: 3, $with: { kind: "OT", amountSatang: undefined } }, note: "ก" });
  const pend = await X.adjust(a, "E1", Q(7), "BONUS", 100);
  for (const id of ["payAdjustments.approve", "payAdjustments.reject", "payAdjustments.delete"]) await gap(id, { adjustmentId: pend }, {});
  await gap("payAdjustments.move", { adjustmentId: await X.adjust(a, "E1", P1, "BONUS", 100) }, {});

  // give back (engine 2)
  const [g, h] = [await X.system("จี", 2), await X.system("เอช", 2)];
  const q = newStep();
  const claim: Record<string, string> = {};
  for (const s of [g, h]) {
    const run = await X.rawRun(s, Q(1), "PAID", 2);
    await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: run, employeeId: s.emp.E1, addSatang: 0, deductSatang: 30_030, grossSatang: 1_000_000, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 969_970, snapshotJson: {} } });
    claim[s.id] = await X.adjust(s, "E1", Q(1), "DEDUCTION", 30_030, { status: "APPROVED", runId: run });
  }
  const per = await X.tool(W.owner, nameOf("payAdjustments.giveBackPeriod"), { adjustmentId: claim[g.id] }, g.id);
  const want = await M.PAY.giveBackPeriodOf({ tenantId: TA, systemId: g.id }, claim[g.id]);
  await step(q, "give", g, h, () => go(W.owner, g, "payAdjustments.giveBack", { adjustmentId: claim[g.id], amountSatang: 10_010, period: per.period }), () => A.giveBackClaimAction(form(h, { claimId: claim[h.id], amount: "100.10", periodKey: want })));
  const over = await X.tool(W.owner, nameOf("payAdjustments.giveBack"), { adjustmentId: claim[g.id], amountSatang: 20_021, period: per.period }, g.id);
  ck("P6", { twin: q.bad.length === 0, period: per.period === want && want === Q(2), card: has(q.cards.give, bahtOf(10_010), `ไม่เกิน ${bahtOf(30_030)}`, Q(2)), over: !over.proposalId && /AMOUNT|จำนวนเงินที่คืน/.test(String(over.error)) }, `${q.bad.join("|")} ${JSON.stringify(per)} ${JSON.stringify(over)} ${q.cards.give}`);
  await gap("payAdjustments.giveBack", { __sys: g.id, adjustmentId: claim[g.id], amountSatang: 100, period: Q(2) }, { amountSatang: 200, period: Q(3) });
  gapsAll.push(...gaps);
}
const gapsAll: string[] = [];

async function stock(): Promise<void> {
  const [a, b] = [await X.system("สต็อกเอ"), await X.system("สต็อกบี")];
  for (const s of [a, b]) await X.profile(s, "E1", 1_500_000);
  const month = NOW.slice(0, 7);
  const consent = { signedConsentOnFile: true, consentRef: CONSENT_NO, consentSignedOn: NOW };
  const scr = (s: Sys, o: Any) => A.requestStockChargeAction(form(s, { requestKey: randomUUID(), employeeId: s.emp.E1, consent: "on", consentRef: CONSENT_NO, consentAt: NOW, ...o }));
  const x = newStep();
  const takeArgs = (s: Sys) => ({ employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 3, takeStock: true, ...consent });
  await step(x, "item", a, b, () => go(W.owner, a, "stockCharges.create", takeArgs(a)), () => scr(b, { kind: "ISSUE", inventorySystemId: b.inv, itemId: b.item, qty: "3", takeStock: "on" }));
  await step(x, "damage", a, b, () => go(W.owner, a, "stockCharges.create", { employeeId: a.emp.E1, kind: "DAMAGE", description: DESC, amountSatang: 8_905, ...consent }), () => scr(b, { kind: "DAMAGE", description: DESC, amountBaht: "89.05" }));
  const c0 = await P.hrStockCharge.findFirst({ where: { systemId: a.id, kind: "ISSUE" } });
  ck("K1", {
    twin: x.bad.length === 0, money: c0?.amountSatang === 37_035 && has(x.cards.item, bahtOf(37_035), bahtOf(12_345), "ตัดออกจากคลัง", CONSENT_NO, "ผู้กดยืนยันเป็นผู้รับรอง", "กอไก่", month), hand: (await P.invItem.findUnique({ where: { id: a.item } })).onHand === 47,
    by: c0?.consentRecordedById === W.owner.id && c0?.requestKey?.startsWith("api-"), damage: has(x.cards.damage, DESC, bahtOf(8_905)), pending: (await P.hrPayAdjustment.count({ where: { systemId: a.id, status: "PENDING", sourceType: "INVENTORY_ISSUE" } })) === 2,
  }, `${x.bad.join(" || ")} ${x.cards.item} ${JSON.stringify(c0)}`);
  await cardGapsStock(a, takeArgs(a));

  const y = newStep();
  const by = async (s: Sys, kind: string): Promise<Any> => P.hrStockCharge.findFirst({ where: { systemId: s.id, kind, withdrawnAt: null }, orderBy: { createdAt: "desc" } });
  const wd = async (n: string, kind: string) => {
    const [ca, cb] = [await by(a, kind), await by(b, kind)];
    return step(y, n, a, b, () => go(W.owner, a, "stockCharges.withdraw", { chargeId: ca.id, reason: REASON }), () => A.withdrawStockChargeAction(form(b, { chargeId: cb.id, reason: REASON })));
  };
  await wd("waiting", "DAMAGE");
  const again = async (approve: boolean) => {
    for (const s of [a, b]) {
      const r = await M.ST.requestStockCharge({ tenantId: TA, systemId: s.id }, X.own(W.owner), { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 11_111, description: DESC, consent: { confirmed: true, ref: CONSENT_NO, at: NOW } });
      if (!r.ok) throw new Error(r.reason);
      if (approve) await M.PAY.decideAdjustment({ tenantId: TA, systemId: s.id }, r.adjustmentId, "APPROVED", { userId: W.owner.id, isOwner: true });
    }
  };
  await again(true);
  const sees = await X.run(W.owner, a, nameOf("payAdjustments.approve"), { adjustmentId: c0.adjustmentId }); // the item charge, approved through the tool: the card carries the consent letter
  await M.PAY.decideAdjustment({ tenantId: TA, systemId: b.id }, (await P.hrStockCharge.findFirst({ where: { systemId: b.id, kind: "ISSUE" } })).adjustmentId, "APPROVED", { userId: W.owner.id, isOwner: true });
  await P.auditLog.deleteMany({ where: { tenantId: TA, action: "hr.payadjust.approve", targetId: c0.adjustmentId } }); // the service call on side B leaves no action audit
  await wd("approved", "DAMAGE");
  for (const s of [a, b]) await X.makeRun(s, month);
  const n0 = await X.netOf(a, "E1", month);
  await wd("draft", "ISSUE");
  const n1 = await X.netOf(a, "E1", month);
  // paid run: a charge deducted in a run that is already paid (next free month)
  const m2 = nextP(month);
  for (const s of [a, b]) {
    const r = await M.ST.requestStockCharge({ tenantId: TA, systemId: s.id }, X.own(W.owner), { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 22_222, description: DESC, consent: { confirmed: true, ref: CONSENT_NO, at: NOW } });
    const run = await X.rawRun(s, m2, "PAID");
    await P.hrPayAdjustment.update({ where: { id: r.adjustmentId }, data: { status: "APPROVED", runId: run } });
  }
  await wd("paid", "DAMAGE");
  const owed = await P.hrStockCharge.findFirst({ where: { systemId: a.id, withdrawOutcome: "REFUND_OWED" } });
  ck("K2", {
    twin: y.bad.length === 0, consent: sees.ok && has(sees.card, CONSENT_NO, "หักค่าของ"), draft: n0 !== null && n1 === n0 + 37_035,
    cards: has(y.cards.waiting, "ปิดคำขอที่ยังรออนุมัติ") && has(y.cards.approved, "ยกเลิกรายการที่อนุมัติแล้ว", bahtOf(11_111)) && has(y.cards.draft, "คำนวณรอบร่างใหม่", "ไม่ถูกคืนเข้าคลัง") && has(y.cards.paid, "ค้างคืนพนักงาน", bahtOf(22_222)),
    owed: owed?.refundOwedSatang === 22_222, /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): what is saved is on the card */ reason: Object.values(y.cards).every((c) => c.includes(REASON)),
  }, `${y.bad.join(" || ")} ${n0}/${n1} ${JSON.stringify(y.cards)} ${sees.note} ${sees.card}`);
  const z = newStep();
  const ob = await P.hrStockCharge.findFirst({ where: { systemId: b.id, withdrawOutcome: "REFUND_OWED" } });
  const alt = await cardGaps(M.BR, { ...tcOf(a), conversationId: await X.convOf(W.owner) }, op("stockCharges.repaid"), { chargeId: owed.id, proofRef: "SLIP-1" }, { proofRef: "SLIP-2" });
  gapsAll.push(...alt.map((g) => `repaid.${g}`));
  await step(z, "repaid", a, b, () => go(W.owner, a, "stockCharges.repaid", { chargeId: owed.id, proofRef: "SLIP-88" }), () => A.markStockRefundRepaidAction(form(b, { chargeId: ob.id, repaidRef: "SLIP-88" })));
  ck("K3", { twin: z.bad.length === 0, row: (await P.hrStockCharge.findUnique({ where: { id: owed.id } })).repaidRef === "SLIP-88", card: has(z.cards.repaid, bahtOf(22_222), "SLIP-88", "ไม่ได้โอนเงิน") }, `${z.bad.join("|")} ${z.cards.repaid}`);

  // the requester's own list + withdraw mine
  const w = newStep();
  for (const s of [a, b]) await M.ST.requestStockCharge({ tenantId: TA, systemId: s.id }, X.own(W.req), { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 3_003, description: DESC, consent: { confirmed: true, ref: CONSENT_NO, at: NOW } });
  const list = await X.tool(W.req, nameOf("stockCharges.mine"), {}, a.id);
  const real = await M.ST.myFiledStockCharges({ tenantId: TA, systemId: a.id }, X.own(W.req));
  const [ma, mb] = [await by(a, "DAMAGE"), await by(b, "DAMAGE")];
  gapsAll.push(...(await cardGaps(M.BR, { ...tcOf(a), person: { userId: W.req.id, role: "STAFF" }, conversationId: await X.convOf(W.req) }, op("stockCharges.withdrawMine"), { chargeId: ma.id }, { reason: "ก" })).map((g) => `mine.${g}`));
  await step(w, "mine", a, b, () => go(W.req, a, "stockCharges.withdrawMine", { chargeId: ma.id, reason: REASON }), () => A.withdrawStockChargeAction(form(b, { chargeId: mb.id, reason: REASON })), W.req);
  const aud = async (action: string) => P.auditLog.count({ where: { tenantId: TA, action } });
  ck("R1", { same: list.rows?.length === 1 && list.rows[0].chargeId === real[0].id && list.rows[0].employeeName === real[0].employeeName && list.rows[0].description === DESC, none: !/satang|baht|บาท|3003/i.test(JSON.stringify(list)), twin: w.bad.length === 0, card: !/\d บาท/.test(w.cards.mine ?? "x บาท"), audit: (await aud("hr.api.stock_charges.read")) >= 1 && (await aud("hr.api.pay_adjustments.read")) >= 1 }, `${w.bad.join("|")} ${JSON.stringify(list)} ${w.cards.mine}`);
}
const tcOf = (s: Sys) => ({ tenantId: TA, systemId: s.id, person: { userId: W.owner.id, role: "OWNER" }, ownChat: true, conversationId: "" });
async function cardGapsStock(a: Sys, base: Any): Promise<void> {
  const tc = { ...tcOf(a), conversationId: await X.convOf(W.owner) };
  const item2 = (await P.invItem.create({ data: { tenantId: TA, systemId: a.inv, sku: `S2-${X.tag}`, name: "ผ้ากันเปื้อน", costSatang: 5_000, onHand: 9, kind: "PRODUCT" } })).id;
  const inv2 = (await M.SYS.createSystem(TA, "INVENTORY", `คลังสอง ${X.tag}`)).id as string;
  const item3 = (await P.invItem.create({ data: { tenantId: TA, systemId: inv2, sku: `S3-${X.tag}`, name: "หมวก", costSatang: 5_000, onHand: 9, kind: "PRODUCT" } })).id;
  const out = await cardGaps(M.BR, tc, op("stockCharges.create"), base, { employeeId: a.emp.E2, kind: "DAMAGE", inventorySystemId: { value: inv2, $with: { itemId: item3 } }, itemId: item2, qty: 4, takeStock: false, amountSatang: 999, description: "อื่น", signedConsentOnFile: false, consentRef: "ฉบับอื่น", consentSignedOn: `${YEAR}-01-01` });
  // no consent is the one alternative that must not give another card but a refusal
  const no = out.filter((g) => g.startsWith("signedConsentOnFile!") && g.includes("หนังสือยินยอม"));
  gapsAll.push(...out.filter((g) => !no.includes(g)).map((g) => `stock.${g}`), ...(no.length === 1 ? [] : ["stock: missing consent not refused"]));
  const c = await P.hrStockCharge.findFirst({ where: { systemId: a.id, kind: "DAMAGE" } });
  gapsAll.push(...(await cardGaps(M.BR, tc, op("stockCharges.withdraw"), { chargeId: c.id }, { reason: "ก" })).map((g) => `withdraw.${g}`));
}

async function opening(): Promise<void> {
  const [a, b] = [await X.system("ยกเอ"), await X.system("ยกบี")];
  const started = `${YEAR}-01-05`;
  for (const s of [a, b]) await P.hrEmployee.update({ where: { id: s.emp.E3 }, data: { startDate: new Date(`${started}T00:00:00Z`) } });
  const day = `${YEAR}-01-10`;
  const nice = (n: number) => (n / 100).toFixed(2);
  const row = (s: Sys, k: string, v: Any, rev: Any = "", start = "") => { const e = s.emp[k]!; return { [`asof_${e}`]: v.asOfDay, [`months_${e}`]: v.months, [`inc_${e}`]: nice(v.incomeSatang), [`wht_${e}`]: nice(v.whtSatang), [`sso_${e}`]: nice(v.ssoSatang), [`rev_${e}`]: rev, [`start_${e}`]: start }; };
  const V1 = { asOfDay: day, months: 1, incomeSatang: 3_333_333, whtSatang: 11_111, ssoSatang: 75_000 };
  const V2 = { asOfDay: `${YEAR}-01-11`, months: 0, incomeSatang: 4_444_444, whtSatang: 22_222, ssoSatang: 70_000 };
  const x = newStep();
  await step(x, "new", a, b, () => go(W.owner, a, "openingYtd.put", { employeeId: a.emp.E1, taxYear: YEAR, ...V1 }), () => A.saveOpeningYtdOneAction(b.emp.E1, form(b, { taxYear: YEAR, ...row(b, "E1", V1) })));
  await step(x, "change", a, b, () => go(W.owner, a, "openingYtd.put", { employeeId: a.emp.E1, taxYear: YEAR, ...V2 }), () => A.saveOpeningYtdOneAction(b.emp.E1, form(b, { taxYear: YEAR, ...row(b, "E1", V2, 1) })));
  ck("Y1", {
    twin: x.bad.length === 0, old: has(x.cards.change, `${bahtOf(3_333_333)} → ${bahtOf(4_444_444)}`, `${bahtOf(11_111)} → ${bahtOf(22_222)}`, `${bahtOf(75_000)} → ${bahtOf(70_000)}`, "1 เดือน → 0 เดือน", `(${day})`, "(" + V2.asOfDay + ")"),
    down: has(x.cards.change, "ภ.ง.ด.1ก", "50 ทวิ", "รอบร่าง", String(YEAR + 543)), first: has(x.cards.new, "ยังไม่กรอก", "กอไก่"), rows: (await P.hrPayrollOpeningYtd.count({ where: { systemId: a.id } })) === 2, high: has(x.cards.change, "ระวัง"),
  }, `${x.bad.join(" || ")} ${x.cards.change}`);
  const y = newStep();
  await step(y, "none", a, b, () => go(W.owner, a, "openingYtd.none", { employeeId: a.emp.E3, taxYear: YEAR }), () => A.zeroOpeningYtdOneAction(b.emp.E3, form(b, { taxYear: YEAR, ...row(b, "E3", V1, "", started) })));
  const zero = await P.hrPayrollOpeningYtd.findFirst({ where: { systemId: a.id, employeeId: a.emp.E3 } });
  ck("Y2", { twin: y.bad.length === 0, day: zero?.asOfDay.toISOString().slice(0, 10) === started && zero.incomeSatang === 0, card: has(y.cards.none, "บันทึกยอดศูนย์", started) }, `${y.bad.join("|")} ${y.cards.none}`);
  const z = newStep();
  const V3 = { ...V1, ssoSatang: 74_000 };
  const cur = { ...V2 };
  const rows = [{ employeeId: a.emp.E1, ...cur }, { employeeId: a.emp.E2, ...V1 }, { employeeId: a.emp.ES, ...V3 }];
  await step(z, "bulk", a, b, () => go(W.owner, a, "openingYtd.putBulk", { taxYear: YEAR, rows }), () => A.saveOpeningYtdBulkAction(form(b, { taxYear: YEAR, emp: [b.emp.E1, b.emp.E2, b.emp.ES], ...row(b, "E1", cur, 2), [`orig_${b.emp.E1}`]: [cur.asOfDay, cur.months, nice(cur.incomeSatang), nice(cur.whtSatang), nice(cur.ssoSatang)].join("|"), ...row(b, "E2", V1), ...row(b, "ES", V3) })));
  const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
  const T = nameOf("openingYtd.putBulk");
  const many = await X.tool(W.owner, T, { taxYear: YEAR, rows: Array.from({ length: 21 }, (_, i) => ({ employeeId: `x${i}`, ...V1 })) }, a.id);
  const bad = await X.tool(W.owner, T, { taxYear: YEAR, rows: [{ employeeId: a.emp.E2, ...V1, whtSatang: 9_999_999 }, { employeeId: a.emp.ES, ...V1, months: 9 }, { employeeId: a.emp.E1, ...V1 }, { employeeId: a.emp.E1, ...V1 }] }, a.id);
  const sameAll = await X.tool(W.owner, T, { taxYear: YEAR, rows: [{ employeeId: a.emp.E2, ...V1 }] }, a.id);
  ck("Y3", {
    twin: z.bad.length === 0, card: has(z.cards.bulk, "เท่าเดิม", "ขอไข่", "งองู", "33,333.33 / 111.11 / 740.00") , many: /20 คน/.test(String(many.error)), bad: ["แถวที่ 1", "แถวที่ 2", "แถวที่ 4", "ซ้ำ"].every((t) => String(bad.error).includes(t)) && !String(bad.error).includes("แถวที่ 3"),
    same: /เท่ากับยอดที่บันทึกไว้แล้ว/.test(String(sameAll.error)), none: (await P.aiProposal.count({ where: { tenantId: TA } })) === n0, rev: (await P.hrPayrollOpeningYtd.count({ where: { systemId: a.id, employeeId: a.emp.E1 } })) === 2,
  }, `${z.bad.join(" || ")} ${z.cards.bulk} | ${JSON.stringify(many)} | ${JSON.stringify(bad)} | ${JSON.stringify(sameAll)}`);
  const tc = { ...tcOf(a), conversationId: await X.convOf(W.owner) };
  const alt = { asOfDay: `${YEAR}-01-12`, months: 0, incomeSatang: 1, whtSatang: 1, ssoSatang: 1 };
  gapsAll.push(...(await cardGaps(M.BR, tc, op("openingYtd.put"), { employeeId: a.emp.E1, taxYear: YEAR, ...V1 }, { taxYear: { value: YEAR - 1, $with: { asOfDay: `${YEAR - 1}-01-10` } }, ...alt, incomeSatang: 99_999_999 })).map((g) => `put.${g}`));
  gapsAll.push(...(await cardGaps(M.BR, tc, op("openingYtd.none"), { employeeId: a.emp.E1, taxYear: YEAR }, { taxYear: YEAR - 1 })).map((g) => `none.${g}`));
  gapsAll.push(...(await cardGaps(M.BR, tc, op("openingYtd.putBulk"), { taxYear: YEAR, rows: [{ employeeId: a.emp.E2, ...V2 }] }, { taxYear: { value: YEAR - 1, $with: { rows: [{ employeeId: a.emp.E2, ...V2, asOfDay: `${YEAR - 1}-01-11` }] } }, rows: [{ employeeId: a.emp.E2, ...V2, ssoSatang: 70_001 }] })).map((g) => `bulk.${g}`));
}

async function tail(): Promise<void> {
  chk("C1", gapsAll.length === 0, "none", gapsAll.join(" ¦ ").slice(0, 1500));
  chk("C2", heldBad.length === 0, "none", heldBad.join(","));
  const done = (await P.aiProposal.findMany({ where: { tenantId: TA, status: "EXECUTED" }, select: { id: true, kind: true } })) as Any[];
  const audits = (await P.auditLog.findMany({ where: { tenantId: TA, action: { startsWith: "hr.api." } } })) as Any[];
  const wr = audits.filter((l) => l.after?.proposalId);
  const kinds = new Set(done.map((d) => d.kind));
  ck("A1", { one: done.length > 20 && done.every((d) => wr.filter((l) => l.after.proposalId === d.id).length === 1), all: WRITES.every((i) => kinds.has(`hr.${i}`)), who: wr.every((l) => l.actorType === "USER" && [W.owner.id, W.req.id].includes(l.actorId)), quiet: !new RegExp(`${NOTE}|${DESC}|${REASON}|${CONSENT_NO}|SLIP-88|satang`, "i").test(JSON.stringify(wr)) }, `${done.length} ${wr.length} ${WRITES.filter((i) => !kinds.has(`hr.${i}`))} ${JSON.stringify(wr[0])}`);
  const text = [...OUT.map((o) => o.s), JSON.stringify(await P.aiProposal.findMany({ where: { tenantId: TA } })), JSON.stringify(await P.auditLog.findMany({ where: { tenantId: TA } }))].join("\n");
  const notes = (await P.aiProposal.findMany({ where: { tenantId: TA }, select: { resultNote: true } })).map((r: Any) => String(r.resultNote ?? "")).join("\n");
  // ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the card given back to the person in the app shows what they typed; every other answer still never repeats it
  const say = OUT.filter((o) => !o.who.includes("stock_charges_mine") && !o.s.includes('"proposalId"')).map((o) => o.s).join("\n");
  ck("Z0", { ids: leaks(text, SEC).length === 0 && text.length > 50_000, typed: ![NOTE, REASON].some((t) => say.includes(t)), result: ![NOTE, DESC, REASON, CONSENT_NO].some((t) => notes.includes(t)) }, `${leaks(text, SEC)}`);
}

statics();
let crashed = "";
for (const part of [adjustments, stock, opening, tail]) {
  try {
    await part();
  } catch (e) {
    crashed += `${part.name}: ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""} `;
    console.log(`💥 ${crashed}`);
  }
}
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
