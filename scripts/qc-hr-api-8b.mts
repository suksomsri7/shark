// QC — HRAPI-8 (2/2): who may confirm (matrix = the screen), own requests and own pay, stale figures (card basis + compare inside the service), state machine, consent, shared rooms, keys, other tenants, MCP log
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-8b.mts
import { randomUUID } from "node:crypto";
import { type Any, type Base, type Sev, type Who, errText, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { bahtOf, boot, fd, J, leaks, nextP, NORMAL_RISK, NOW, PAY_SCOPES, type Sys, WRITES, YEAR } from "./qc-hr-api-8-lib.mjs";

const SUITE = "qc-hr-api-8b";
/** n months from now — ORACLE-EDIT (HRAPI-78): periods more than 12 months away are refused (F5) */
const Q = (n: number): string => nextP(NOW.slice(0, 7), n);
const CHECKS = `
G1|C|[rest] a key holding every payroll scope: direct REST ⇒ 403 human_confirmation_required naming the tool on all 13 writes, nothing written
G2|C|[db] legacy keys (read, leave, payslip) ⇒ 403 on REST and refused as tool on all 13 writes
G3|C|[db] confirm matrix: 14 people × 13 ops ⇒ allowed exactly as the table of the screen's rights; refused = before the claim, still PENDING, audited, no row written
G4|C|[db] the people refused in G3 are refused by the real server actions of the screen too, no row written
G5|C|[db] own request / own pay: a non-owner approver cannot approve or turn down what they filed, nor approve, delete, move or turn down a deduction of their own pay, nor record their own opening figures (single, none, bulk) ⇒ refused before the claim, PENDING · their own addition can be turned down · the owner is exempt · engine 2 card of a deduction says the cap and the carry-over
B1|C|[db] stale: amount, landing period, refund left, item cost, withdraw effect, amount owed, opening revision or the consent shown changed after proposing ⇒ FAILED, nothing written
B2|C|[db] changed between the first and the second confirmation ⇒ nothing written
B3|C|[db] compare inside the service: wrappers and services refuse the wrong expected figures even when nobody checked before, nothing written
B4|C|[db] every op handler passes the figures of the card into that compare (card basis bypassed)
T1|C|[db] state machine: decided twice · deleted / approved after an approved or paid run · not left behind · withdrawn twice · repaid twice · not owed · certificate issued · run inside the opening period ⇒ refused with a clear code, never "done" · a used proposal cannot run again
T2|C|[db] approve and reject confirmed at the same moment: exactly one wins, the other FAILED
N1|C|[db] consent: missing / unsigned / future-dated consent ⇒ refused like the screen, nothing proposed or written · the confirming person is recorded as the one who attested · a stock deduction without a consent record cannot be approved here · no op records consent
H1|C|[db] shared room: all 15 tools answer with the private-chat refusal, no proposal
K1|C|[db] a requester who cannot see pay: item cost, overtime priced from the wage and withdrawn amounts are in no card, answer or payload · an item id without inventory rights is refused
I1|C|[db] ids of another tenant / another HR system / unknown ⇒ the same not-found refusal for all 13 tools, nothing proposed
D1|C|[db] reads by key: mine ⇒ 403 person_required (REST and MCP) · give-back period needs hr.payrun.read · blind and one-branch people refused
M1|C|[db] MCP: a key proposes; its answer has no amount, name or typed text; the owner confirms; revoked key ⇒ refused, PENDING; call log fully masked
Z0|C|[db] no tax id, bank account or national id in any answer, card, payload, audit or call log
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API8B-${id}`, "HRAPI-8", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API8B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1800));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api8b-");
const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
const RUN = (await import("@/lib/api/run")) as Any;
const { M, W, TA, TB, SEC, OUT } = X;
const op = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id);
const nameOf = (id: string) => op(id).tool.name as string;
const PRIVATE = M.BR.HR_PRIVATE_CHAT_TH as string;
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
const consent = { signedConsentOnFile: true, consentRef: "ย-1", consentSignedOn: NOW };
const FIG = { asOfDay: `${YEAR}-01-10`, months: 1, incomeSatang: 2_000_000, whtSatang: 1_000, ssoSatang: 70_000 };
const status = async (id: string): Promise<string> => (await X.prop(id)).status;
const A = M.act;

type Fix = { s: Sys; args: Record<string, Any>; rows: Record<string, string> };
/** one row per state so that every op has something it can act on */
async function fixtures(s: Sys): Promise<Fix> {
  const ctx = { tenantId: TA, systemId: s.id };
  const P1 = Q(2);
  const paid = await X.rawRun(s, Q(1), "PAID", 2);
  const paidItem = { addSatang: 0, deductSatang: 0, grossSatang: 1_000_000, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 1_000_000, snapshotJson: {} };
  await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: paid, employeeId: s.emp.E1, ...paidItem } });
  const charge = async (who: Who, amt: number): Promise<{ id: string; adj: string }> => {
    const r = await M.ST.requestStockCharge(ctx, X.own(who), { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: amt, description: "ของแตก", consent: { confirmed: true, ref: "ย-0", at: NOW } });
    if (!r.ok) throw new Error(r.reason);
    return { id: r.chargeId, adj: r.adjustmentId };
  };
  const [c1, c2, c3] = [await charge(W.owner2, 40_100), await charge(W.req, 40_200), await charge(W.owner2, 40_300)];
  await P.hrPayAdjustment.update({ where: { id: c3.adj }, data: { status: "APPROVED", runId: paid, periodKey: Q(1) } });
  const w = await M.ST.withdrawStockCharge(ctx, X.own(W.owner), c3.id);
  if (!w.ok) throw new Error(w.reason);
  const rows = { pend: await X.adjust(s, "E1", P1, "DEDUCTION", 30_100), stranded: await X.adjust(s, "E1", Q(1), "BONUS", 30_200, { status: "APPROVED" }), claim: await X.adjust(s, "E1", Q(1), "DEDUCTION", 30_300, { status: "APPROVED", runId: paid }), charge: c1.id, mine: c2.id, owed: c3.id, paid };
  const adj = { adjustmentId: rows.pend };
  return {
    s, rows,
    args: {
      "payAdjustments.create": { employeeId: s.emp.E1, period: P1, kind: "BONUS", amountSatang: 5_500 }, "payAdjustments.approve": adj, "payAdjustments.reject": adj, "payAdjustments.delete": adj,
      "payAdjustments.move": { adjustmentId: rows.stranded }, "payAdjustments.giveBack": { adjustmentId: rows.claim, amountSatang: 100, period: P1 },
      "stockCharges.create": { employeeId: s.emp.E1, kind: "DAMAGE", description: "ของแตก", amountSatang: 7_700, ...consent }, "stockCharges.withdraw": { chargeId: c1.id }, "stockCharges.withdrawMine": { chargeId: c2.id }, "stockCharges.repaid": { chargeId: c3.id, proofRef: "SLIP" },
      "openingYtd.put": { employeeId: s.emp.E1, taxYear: YEAR, ...FIG }, "openingYtd.none": { employeeId: s.emp.E1, taxYear: YEAR }, "openingYtd.putBulk": { taxYear: YEAR, rows: [{ employeeId: s.emp.E1, ...FIG }] },
    },
  };
}
/** the same request through the screen's own server action */
function screenOf(id: string, f: Fix): () => Promise<Any> {
  const { s, args } = f;
  const a = args[id];
  const e = s.emp.E1!;
  const row = { [`asof_${e}`]: FIG.asOfDay, [`months_${e}`]: 1, [`inc_${e}`]: "20000", [`wht_${e}`]: "10", [`sso_${e}`]: "700", [`rev_${e}`]: "", [`start_${e}`]: "2024-01-01" };
  const m: Record<string, () => Promise<Any>> = {
    "payAdjustments.create": () => A.requestAdjustmentAction(s.id, null, fd({ employeeId: e, periodKey: a.period, kind: a.kind, amountBaht: "55" })),
    "payAdjustments.approve": () => A.decideAdjustmentAction(form(s, { id: a.adjustmentId, status: "APPROVED" })), "payAdjustments.reject": () => A.decideAdjustmentAction(form(s, { id: a.adjustmentId, status: "REJECTED" })),
    "payAdjustments.delete": () => A.cancelAdjustmentAction(form(s, { id: a.adjustmentId })), "payAdjustments.move": () => A.moveStrandedAdjustmentAction(form(s, { id: a.adjustmentId })),
    "payAdjustments.giveBack": () => A.giveBackClaimAction(form(s, { claimId: a.adjustmentId, amount: "1", periodKey: a.period })),
    "stockCharges.create": () => A.requestStockChargeAction(form(s, { requestKey: randomUUID(), employeeId: e, kind: "DAMAGE", description: "ของแตก", amountBaht: "77", consent: "on", consentRef: "ย-1", consentAt: NOW })),
    "stockCharges.withdraw": () => A.withdrawStockChargeAction(form(s, { chargeId: a.chargeId })), "stockCharges.withdrawMine": () => A.withdrawStockChargeAction(form(s, { chargeId: a.chargeId })),
    "stockCharges.repaid": () => A.markStockRefundRepaidAction(form(s, { chargeId: a.chargeId, repaidRef: "SLIP" })),
    "openingYtd.put": () => A.saveOpeningYtdOneAction(e, form(s, { taxYear: YEAR, ...row })), "openingYtd.none": () => A.zeroOpeningYtdOneAction(e, form(s, { taxYear: YEAR, ...row })), "openingYtd.putBulk": () => A.saveOpeningYtdBulkAction(form(s, { taxYear: YEAR, emp: [e], ...row })),
  };
  return m[id]!;
}
// a MANAGER needs the hr.payroll.pay key spelled out (canUseFilings) — the role alone is refused on the screen as well (G4)
const YTD = ["owner", "ytd", "self"];
const APPROVERS = ["owner", "mgrPay", "mgrPay1", "apr", "self"];
const FILERS = ["owner", "mgrBlind", "mgrPay", "mgrPay1", "req", "reqInv", "self"];
/** the screen's rights for a row of employee E1 (branch u1) that somebody else filed */
const ALLOWED: Record<string, string[]> = {
  "payAdjustments.create": FILERS, "payAdjustments.approve": APPROVERS, "payAdjustments.reject": ["owner", "mgrPay", "mgrPay1", "rej", "self"], "payAdjustments.delete": APPROVERS, "payAdjustments.move": APPROVERS, "payAdjustments.giveBack": ["owner", "mgrPay", "mgrPay1", "self"],
  "stockCharges.create": FILERS, "stockCharges.withdraw": APPROVERS, "stockCharges.withdrawMine": ["req"], "stockCharges.repaid": APPROVERS, "openingYtd.put": YTD, "openingYtd.none": YTD, "openingYtd.putBulk": YTD,
};
const PEOPLE = ["owner", "mgrBlind", "mgrPay", "mgrPay1", "mgrPay2", "req", "reqInv", "apr", "rej", "aprBlind", "self", "ytd", "ytd1", "staff"] as const;
const propose = async (s: Sys, id: string, args: Any, who: Who = W.owner): Promise<string> => {
  const p = await X.tool(who, nameOf(id), args, s.id);
  if (!p.proposalId) throw new Error(`propose ${id}: ${JSON.stringify(p)}`);
  return p.proposalId;
};
const proposals = () => P.aiProposal.count({ where: { tenantId: { in: [TA, TB] } } }) as Promise<number>;

async function gates(f: Fix): Promise<void> {
  const { s, args } = f;
  const full = await X.key("full", PAY_SCOPES, s.id);
  const before = await X.raw(s);
  const pathOf = (id: string) => op(id).path.replace(/\{(\w+)\}/g, (_m: string, k: string) => args[id][k]);
  const bodyOf = (id: string) => Object.fromEntries(Object.entries(args[id]).filter(([k]) => !op(id).path.includes(`{${k}}`)));
  const bad: string[] = [];
  for (const id of WRITES) {
    const r = await X.rest(full, op(id).method, pathOf(id), bodyOf(id));
    if (r.code !== "403:human_confirmation_required" || !JSON.stringify(r.body).includes(nameOf(id))) bad.push(`${id} ${r.code}`);
  }
  ck("G1", { all: bad.length === 0, none: (await X.raw(s)) === before }, bad.join(","));
  const bad2: string[] = [];
  const n0 = await proposals();
  for (const b of ["hr-read", "hr-leave", "hr-payroll-read"]) {
    const k = await X.key(b, M.SC.expandBundles([b]), s.id);
    for (const id of WRITES) {
      const [r, t] = [await X.rest(k, op(id).method, pathOf(id), bodyOf(id)), await X.tool(k, nameOf(id), args[id], s.id)];
      if (r.st !== 403 || t.proposalId || !t.error) bad2.push(`${b} ${id} ${r.code} ${JSON.stringify(t).slice(0, 80)}`);
    }
  }
  ck("G2", { all: bad2.length === 0, none: (await X.raw(s)) === before && (await proposals()) === n0 }, bad2.join(","));

  const [wrong, scr]: [string[], string[]] = [[], []];
  let refused = 0;
  for (const id of WRITES) {
    const pid = await propose(s, id, args[id], id === "stockCharges.withdrawMine" ? W.req : W.owner);
    for (const who of PEOPLE) {
      const w = W[who];
      const want = ALLOWED[id]!.includes(who);
      await X.handTo(w, pid);
      if (want && NORMAL_RISK.includes(id)) {
        const row = await X.prop(pid);
        const no = await M.BR.hrOpPreClaim({ tenantId: TA, proposalId: pid, userId: w.id, role: w.role }, row.kind, row.payload);
        if (no !== null) wrong.push(`${id}/${who} refused: ${no}`);
        continue;
      }
      const r = await X.confirm1(w, pid);
      if (want ? r.needsSecondConfirm !== true : r.ok || r.needsSecondConfirm) wrong.push(`${id}/${who} want ${want} got ${JSON.stringify(r).slice(0, 140)}`);
      if ((await status(pid)) !== "PENDING") wrong.push(`${id}/${who} ${await status(pid)}`);
      if (want) continue;
      refused++;
      // the withdraw button of the screen also serves approvers — for them that is the other op (stockCharges.withdraw), compared there
      if (id === "stockCharges.withdrawMine" && ALLOWED["stockCharges.withdraw"]!.includes(who)) continue;
      const v = await X.screen(w, screenOf(id, f));
      if (v.ok) scr.push(`${id}/${who} screen did it: ${v.note}`);
      if ((await X.raw(s)) !== before) { scr.push(`${id}/${who} rows changed`); break; }
    }
  }
  const audits = await P.auditLog.count({ where: { tenantId: TA, action: "hr.ai.proposal.refused" } });
  ck("G3", { all: wrong.length === 0, many: refused > 70, audit: audits > 20, none: (await X.raw(s)) === before }, `${refused} ${audits} ${wrong.slice(0, 8).join(" | ")}`);
  ck("G4", { all: scr.length === 0 }, scr.slice(0, 8).join(" | "));
}

async function self(s: Sys): Promise<void> {
  const w = W.self;
  const bad: string[] = [];
  const mustRefuse = async (label: string, id: string, args: Any) => {
    const pid = await propose(s, id, args);
    await X.handTo(w, pid);
    const before = await X.raw(s);
    const r = await X.confirm1(w, pid);
    const direct = await X.tool(w, nameOf(id), args, s.id);
    if (r.ok || r.needsSecondConfirm || (await status(pid)) !== "PENDING" || (await X.raw(s)) !== before || direct.proposalId) bad.push(`${label}: ${JSON.stringify(r)} ${JSON.stringify(direct).slice(0, 100)}`);
    const v = await X.screen(w, scr[id]!(args));
    if (v.ok || (await X.raw(s)) !== before) bad.push(`${label} screen: ${v.note}`);
  };
  const e = s.emp.ES!;
  const row = { [`asof_${e}`]: FIG.asOfDay, [`months_${e}`]: 1, [`inc_${e}`]: "20000", [`wht_${e}`]: "10", [`sso_${e}`]: "700", [`rev_${e}`]: "", [`start_${e}`]: "2024-01-01" };
  const scr: Record<string, (a: Any) => () => Promise<Any>> = {
    "payAdjustments.approve": (a) => () => A.decideAdjustmentAction(form(s, { id: a.adjustmentId, status: "APPROVED" })), "payAdjustments.reject": (a) => () => A.decideAdjustmentAction(form(s, { id: a.adjustmentId, status: "REJECTED" })),
    "payAdjustments.delete": (a) => () => A.cancelAdjustmentAction(form(s, { id: a.adjustmentId })), "payAdjustments.move": (a) => () => A.moveStrandedAdjustmentAction(form(s, { id: a.adjustmentId })),
    "openingYtd.put": () => () => A.saveOpeningYtdOneAction(e, form(s, { taxYear: YEAR, ...row })), "openingYtd.none": () => () => A.zeroOpeningYtdOneAction(e, form(s, { taxYear: YEAR, ...row })), "openingYtd.putBulk": () => () => A.saveOpeningYtdBulkAction(form(s, { taxYear: YEAR, emp: [e], ...row })),
    "stockCharges.create": () => () => A.requestStockChargeAction(form(s, { requestKey: randomUUID(), employeeId: e, kind: "DAMAGE", description: "ก", amountBaht: "1", consent: "on", consentRef: "ย", consentAt: NOW })),
  };
  const P1 = Q(5);
  const filed = await X.adjust(s, "E1", P1, "BONUS", 1_000, { requestedById: w.id });
  await mustRefuse("approve own request", "payAdjustments.approve", { adjustmentId: filed });
  await mustRefuse("reject own request", "payAdjustments.reject", { adjustmentId: filed });
  const ownPlus = await X.adjust(s, "ES", P1, "BONUS", 1_100);
  const ownMinus = await X.adjust(s, "ES", P1, "DEDUCTION", 1_200);
  await mustRefuse("approve own pay", "payAdjustments.approve", { adjustmentId: ownPlus });
  await mustRefuse("reject own deduction", "payAdjustments.reject", { adjustmentId: ownMinus });
  await mustRefuse("delete own deduction", "payAdjustments.delete", { adjustmentId: ownMinus });
  await mustRefuse("move own", "payAdjustments.move", { adjustmentId: await X.adjust(s, "ES", Q(1), "BONUS", 1_300) });
  await mustRefuse("own opening", "openingYtd.put", { employeeId: e, taxYear: YEAR, ...FIG });
  await mustRefuse("own opening none", "openingYtd.none", { employeeId: e, taxYear: YEAR });
  await mustRefuse("own opening bulk", "openingYtd.putBulk", { taxYear: YEAR, rows: [{ employeeId: e, ...FIG }] });
  await mustRefuse("own stock", "stockCharges.create", { employeeId: e, kind: "DAMAGE", description: "ก", amountSatang: 100, ...consent });
  const ok1 = await X.run(w, s, nameOf("payAdjustments.reject"), { adjustmentId: ownPlus });
  const capped = await X.tool(W.owner, nameOf("payAdjustments.approve"), { adjustmentId: ownMinus }, s.id);
  const capCard = String((await X.prop(capped.proposalId ?? "∅"))?.summary);
  const ownerFiled = await X.adjust(s, "E1", P1, "BONUS", 1_400, { requestedById: W.owner.id });
  const ok2 = await X.run(W.owner, s, nameOf("payAdjustments.approve"), { adjustmentId: ownerFiled });
  ck("G5", { all: bad.length === 0, plus: ok1.ok, owner: ok2.ok && ok2.card.includes("คุณเป็นผู้ยื่นเอง"), cap: /ไม่เกินเพดานหัก 10%/.test(capCard) && capCard.includes("ยกไปงวดถัดไป") }, `${bad.slice(0, 4).join(" | ")} ${ok1.note} ${ok2.note}`);
}

async function stale(s: Sys): Promise<void> {
  const ctx = { tenantId: TA, systemId: s.id };
  const own = X.own(W.owner);
  const bad: string[] = [];
  /** propose → change something → confirm ⇒ FAILED and nothing written */
  const after = async (label: string, id: string, args: Any, change: () => Promise<unknown>, mid = false) => {
    const pid = await propose(s, id, args);
    if (mid) await X.confirm1(W.owner, pid);
    await change();
    const before = await X.raw(s);
    const r = mid ? await X.confirm1(W.owner, pid, true) : await X.confirm(W.owner, pid);
    if (r.ok || (await status(pid)) !== "FAILED" || (await X.raw(s)) !== before) bad.push(`${label}: ${JSON.stringify(r)} ${await status(pid)}`);
    return pid;
  };
  const adj = (o: Any = {}, kind = "BONUS", p = Q(9)) => X.adjust(s, "E1", p, kind, 2_000, o);
  const amount = (id: string) => () => P.hrPayAdjustment.update({ where: { id }, data: { amountSatang: 2_001 } });
  for (const id of ["approve", "reject", "delete"]) { const x = await adj(); await after(`${id} amount`, `payAdjustments.${id}`, { adjustmentId: x }, amount(x)); }
  // only the card basis can see this one: the consent the card showed is no longer on record
  { const x = await adj({ consentAt: new Date() }, "DEDUCTION"); await after("consent gone", "payAdjustments.approve", { adjustmentId: x }, () => P.hrPayAdjustment.update({ where: { id: x }, data: { consentAt: null } })); }
  { const x = await adj({}, "BONUS", Q(10)); await after("approve lands", "payAdjustments.approve", { adjustmentId: x }, () => X.rawRun(s, Q(10), "DRAFT")); }
  { const x = await adj({ status: "APPROVED" }, "BONUS", Q(10)); await after("move lands", "payAdjustments.move", { adjustmentId: x }, () => X.rawRun(s, Q(11), "DRAFT")); }
  const claim = async () => adj({ status: "APPROVED", runId: (await P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey: Q(1) } })).id }, "DEDUCTION", Q(1));
  const claims = [await claim(), await claim()];
  await after("give back left", "payAdjustments.giveBack", { adjustmentId: claims[0], amountSatang: 500, period: Q(4) }, () => M.PAY.giveBackClaim(ctx, { userId: W.owner.id }, { claimId: claims[0], amountSatang: 100, periodKey: Q(4) }));
  const take = { employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 2, takeStock: true, ...consent };
  await after("item cost", "stockCharges.create", take, () => P.invItem.update({ where: { id: s.item }, data: { costSatang: 12_346 } }));
  const charge = async (): Promise<Any> => M.ST.requestStockCharge(ctx, own, { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 900, description: "ก", consent: { confirmed: true, ref: "ย", at: NOW } });
  const c1 = await charge();
  await after("withdraw effect", "stockCharges.withdraw", { chargeId: c1.chargeId }, () => P.hrPayAdjustment.update({ where: { id: c1.adjustmentId }, data: { status: "APPROVED" } }));
  const owedCharge = async (): Promise<string> => { const c = await charge(); await P.hrPayAdjustment.update({ where: { id: c.adjustmentId }, data: { status: "APPROVED", runId: (await P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey: Q(1) } })).id } }); await M.ST.withdrawStockCharge(ctx, own, c.chargeId); return c.chargeId; };
  const o1 = await owedCharge();
  await after("owed", "stockCharges.repaid", { chargeId: o1, proofRef: "S" }, () => P.hrStockCharge.update({ where: { id: o1 }, data: { amountSatang: 901, refundOwedSatang: 901 } }));
  const save = (k: string, rev: number | null, inc = 1_000) => M.OP.saveOpeningYtd(ctx, own, { employeeId: s.emp[k], taxYear: YEAR, ...FIG, incomeSatang: inc, expectRev: rev });
  await after("opening rev", "openingYtd.put", { employeeId: s.emp.E2, taxYear: YEAR, ...FIG }, () => save("E2", null));
  await after("opening bulk rev", "openingYtd.putBulk", { taxYear: YEAR, rows: [{ employeeId: s.emp.E2, ...FIG }, { employeeId: s.emp.E3, ...FIG }] }, () => save("E2", 1, 2_000));
  await after("opening none rev", "openingYtd.none", { employeeId: s.emp.E2, taxYear: YEAR }, () => save("E2", 2, 3_000));
  ck("B1", { all: bad.length === 0 }, bad.slice(0, 5).join(" | "));

  bad.length = 0;
  { const x = await adj(); await after("mid approve", "payAdjustments.approve", { adjustmentId: x }, amount(x), true); }
  await after("mid opening", "openingYtd.put", { employeeId: s.emp.E2, taxYear: YEAR, ...FIG }, () => save("E2", 3, 4_000), true);
  ck("B2", { all: bad.length === 0 }, bad.join(" | "));

  // ── inside the service ──
  bad.length = 0;
  const x = await adj();
  const st = await adj({ status: "APPROVED" }, "BONUS", Q(10));
  const good = { status: "PENDING", amountSatang: 2_000, periodKey: Q(9), runId: null, landsIn: Q(9) };
  const c2 = await charge();
  const o2 = await owedCharge();
  const before = await X.raw(s);
  const refusedAs = async (label: string, code: RegExp, r: Any) => { if (r.ok !== false || !code.test(`${r.code ?? ""} ${r.reason}`) || (await X.raw(s)) !== before) bad.push(`${label}: ${JSON.stringify(r)}`); };
  const G = M.PG;
  for (const [n, e] of [["amount", { ...good, amountSatang: 1 }], ["period", { ...good, periodKey: Q(3) }], ["status", { ...good, status: "APPROVED" }], ["lands", { ...good, landsIn: Q(3) }]] as const) {
    await refusedAs(`approve ${n}`, /STALE/, await G.decidePayAdjustmentAs(ctx, own, { adjustmentId: x, status: "APPROVED" }, { expect: e }));
    if (n !== "lands") for (const [f, r] of [["reject", () => G.decidePayAdjustmentAs(ctx, own, { adjustmentId: x, status: "REJECTED" }, { expect: e })], ["delete", () => G.cancelPayAdjustmentAs(ctx, own, { adjustmentId: x }, { expect: e })]] as const) await refusedAs(`${f} ${n}`, /STALE/, await r());
  }
  const stGood = { status: "APPROVED", amountSatang: 2_000, periodKey: Q(10), runId: null, landsIn: Q(12) };
  for (const e of [{ ...stGood, amountSatang: 1 }, { ...stGood, landsIn: Q(11) }, { ...stGood, status: "PENDING" }]) await refusedAs("move", /STALE/, await G.moveStrandedPayAdjustmentAs(ctx, own, { adjustmentId: st }, { expect: e }));
  await refusedAs("file amount", /STALE/, await G.requestPayAdjustmentAs(ctx, own, { employeeId: s.emp.E1, periodKey: Q(9), kind: "BONUS", amountSatang: 5 }, { expectAmountSatang: 6 }));
  await refusedAs("give back", /STALE/, await M.PAY.giveBackClaim(ctx, { userId: W.owner.id }, { claimId: claims[1], amountSatang: 1, periodKey: Q(4) }, { expect: { remainingSatang: 1_999 } }));
  const CH = /เปลี่ยนไปแล้ว/;
  await refusedAs("stock amount", CH, await M.ST.requestStockCharge(ctx, own, { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 5, description: "ก", consent: { confirmed: true, ref: "ย", at: NOW } }, { expect: { amountSatang: 6, periodKey: NOW.slice(0, 7) } }));
  for (const e of [{ amountSatang: 900, effect: "CANCELLED" }, { amountSatang: 901, effect: "REJECTED" }, { amountSatang: 900, effect: "RESUME" }]) await refusedAs("withdraw", CH, await M.ST.withdrawStockCharge(ctx, own, c2.chargeId, { expect: e }));
  await refusedAs("repaid", CH, await M.ST.markStockRefundRepaid(ctx, own, o2, { ref: "S" }, { expect: { owedSatang: 1 } }));
  await refusedAs("opening", /REV_CHANGED/, await save("E2", 1));
  ck("B3", { all: bad.length === 0 }, bad.slice(0, 6).join(" | "));

  // ── the handler hands the card's figures over ──
  bad.length = 0;
  const wrong: Record<string, [Any, Any, Any]> = {
    "payAdjustments.create": [{}, { employeeId: s.emp.E1, period: Q(9), kind: "BONUS", amountSatang: 5 }, { amountSatang: 6 }],
    "payAdjustments.approve": [{ adjustmentId: x }, {}, { ...good, runId: "", landsIn: Q(3) }], "payAdjustments.reject": [{ adjustmentId: x }, {}, { ...good, runId: "", amountSatang: 1 }], "payAdjustments.delete": [{ adjustmentId: x }, {}, { ...good, runId: "", amountSatang: 1 }],
    "payAdjustments.move": [{ adjustmentId: st }, {}, { ...stGood, runId: "", landsIn: Q(11) }], "payAdjustments.giveBack": [{ adjustmentId: claims[1] }, { amountSatang: 1, period: Q(4) }, { remainingSatang: 1 }],
    "stockCharges.create": [{}, { employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 5, description: "ก", ...consent }, { amountSatang: 6, periodKey: NOW.slice(0, 7) }], "stockCharges.withdraw": [{ chargeId: c2.chargeId }, {}, { amountSatang: 901, effect: "REJECTED" }],
    "stockCharges.withdrawMine": [{ chargeId: c2.chargeId }, {}, { effect: "CANCELLED" }], "stockCharges.repaid": [{ chargeId: o2 }, { proofRef: "S" }, { owedSatang: 1 }],
    "openingYtd.put": [{ employeeId: s.emp.E2 }, { taxYear: YEAR, ...FIG }, { rev: 1 }], "openingYtd.none": [{ employeeId: s.emp.E2 }, { taxYear: YEAR }, { rev: 1, asOfDay: `${YEAR}-01-01` }], "openingYtd.putBulk": [{}, { taxYear: YEAR, rows: [{ employeeId: s.emp.E2, ...FIG }] }, { revs: JSON.stringify([[s.emp.E2, 1]]) }],
  };
  for (const id of WRITES) {
    const [params, input, expect] = wrong[id]!;
    const actor = ACT.hrPersonActor("user", ctx, await ACT.loadHrPerson(TA, W.owner.id, "OWNER"), op(id));
    ACT.bindHrOp(actor, id, expect);
    const r = await RUN.runOpAsActor(op(id), actor, { params, input, requestId: "t", idempotencyKey: `qc${randomUUID().slice(0, 8)}` }).then((v: Any) => ({ v }), (e: Any) => ({ e }));
    if (!("e" in r) || r.e.status !== 409 || !/STALE/.test(String(r.e.hint)) || (await X.raw(s)) !== before) bad.push(`${id}: ${"e" in r ? `${r.e.status} ${r.e.hint} ${r.e.message}` : JSON.stringify(r.v)}`);
  }
  ck("B4", { all: bad.length === 0 }, bad.slice(0, 6).join(" | "));
}

async function states(s: Sys, f: Fix): Promise<void> {
  const ctx = { tenantId: TA, systemId: s.id };
  const own = X.own(W.owner);
  const bad: string[] = [];
  /** refused already when proposing, with the reason */
  const no = async (label: string, id: string, args: Any, re: RegExp) => {
    const before = await X.raw(s);
    const r = await X.tool(W.owner, nameOf(id), args, s.id);
    if (r.proposalId || !re.test(String(r.error)) || (await X.raw(s)) !== before) bad.push(`${label}: ${JSON.stringify(r)}`);
  };
  const done = await X.adjust(s, "E1", Q(6), "BONUS", 100, { status: "APPROVED" });
  await no("approve twice", "payAdjustments.approve", { adjustmentId: done }, /ALREADY_DECIDED/);
  await no("reject after approve", "payAdjustments.reject", { adjustmentId: done }, /ALREADY_DECIDED/);
  const inPaid = f.rows.claim!;
  await no("delete in paid run", "payAdjustments.delete", { adjustmentId: inPaid }, /RUN_LOCKED/);
  await no("move in run", "payAdjustments.move", { adjustmentId: inPaid }, /NOT_STRANDED/);
  await no("move not left behind", "payAdjustments.move", { adjustmentId: done }, /NOT_STRANDED/);
  await no("file into closed period", "payAdjustments.create", { employeeId: s.emp.E1, period: Q(1), kind: "BONUS", amountSatang: 100 }, /PERIOD_CLOSED/);
  await no("give back pending", "payAdjustments.giveBack", { adjustmentId: done, amountSatang: 1, period: Q(4) }, /NOT_DEDUCTED/);
  await no("not owed", "stockCharges.repaid", { chargeId: f.rows.charge, proofRef: "S" }, /NOT_OWED/);
  const wd = await X.run(W.owner, s, nameOf("stockCharges.withdraw"), { chargeId: f.rows.charge });
  await no("withdraw twice", "stockCharges.withdraw", { chargeId: f.rows.charge }, /ALREADY_WITHDRAWN/);
  const rp = await X.run(W.owner, s, nameOf("stockCharges.repaid"), { chargeId: f.rows.owed, proofRef: "S1" });
  await no("repaid twice", "stockCharges.repaid", { chargeId: f.rows.owed, proofRef: "S2" }, /ALREADY_REPAID/);
  await P.hrTaxCertificate.create({ data: await certData(s) });
  await no("certificate issued", "openingYtd.put", { employeeId: s.emp.E1, taxYear: YEAR, ...FIG }, /CERT_ISSUED/);
  await P.hrTaxCertificate.deleteMany({ where: { systemId: s.id } });
  const run = await X.rawRun(s, `${YEAR}-01`, "PAID");
  await P.hrPayrollRun.update({ where: { id: run }, data: { payDate: new Date(`${YEAR}-01-08T05:00:00Z`) } });
  await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: run, employeeId: s.emp.E1, addSatang: 0, deductSatang: 0, grossSatang: 1, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 1, snapshotJson: {} } });
  await no("run inside opening", "openingYtd.put", { employeeId: s.emp.E1, taxYear: YEAR, ...FIG }, /RUN_OVERLAP/);
  // decided by someone else after proposing: fails once, says why · a used proposal cannot run again
  const late = await X.adjust(s, "E1", Q(7), "BONUS", 100);
  const pid = await propose(s, "payAdjustments.approve", { adjustmentId: late });
  await M.PG.decidePayAdjustmentAs(ctx, own, { adjustmentId: late, status: "REJECTED" });
  const r1 = await X.confirm(W.owner, pid);
  const once = await X.adjust(s, "E1", Q(7), "BONUS", 100);
  const pid2 = await propose(s, "payAdjustments.create", { employeeId: s.emp.E1, period: Q(7), kind: "BONUS", amountSatang: 123 });
  const [e1, e2] = [await X.confirm(W.owner, pid2), await X.confirm(W.owner, pid2)];
  const gone = await propose(s, "payAdjustments.approve", { adjustmentId: once });
  await P.hrPayAdjustment.delete({ where: { id: once } });
  const r2 = await X.confirm(W.owner, gone);
  ck("T1", { all: bad.length === 0, wd: wd.ok, rp: rp.ok, late: !r1.ok && /ตัดสินไปแล้ว/.test(r1.note) && (await status(pid)) === "FAILED", replay: e1.ok && !e2.ok && (await P.hrPayAdjustment.count({ where: { systemId: s.id, amountSatang: 123 } })) === 1, gone: !r2.ok && (await status(gone)) === "FAILED" }, `${bad.slice(0, 5).join(" | ")} ${JSON.stringify([r1, e2, r2])} ${wd.note} ${rp.note}`);

  let odd = 0;
  for (let i = 0; i < 4; i++) {
    const x = await X.adjust(s, "E1", Q(8), "BONUS", 100);
    const [pa, pr] = [await propose(s, "payAdjustments.approve", { adjustmentId: x }), await propose(s, "payAdjustments.reject", { adjustmentId: x })];
    await X.confirm1(W.owner, pa);
    const rs = await Promise.all([X.confirm1(W.owner, pa, true), X.confirm1(W.owner, pr)]);
    const row = await P.hrPayAdjustment.findUnique({ where: { id: x } });
    if (rs.filter((r) => r.ok).length !== 1 || row.status !== (rs[0].ok ? "APPROVED" : "REJECTED")) odd++;
  }
  chk("T2", odd === 0, 0, odd);
}
async function certData(s: Sys): Promise<Any> {
  return { tenantId: TA, systemId: s.id, employeeId: s.emp.E1, taxYear: YEAR, kind: "ANNUAL", docSeq: 1, docNo: `QC8-${X.tag}`, formSeq: 1, contentJson: {}, contentSha256: "0".repeat(64), issuedAt: new Date(), issuedById: W.owner.id };
}

async function consentAndRooms(s: Sys, f: Fix): Promise<void> {
  const T = nameOf("stockCharges.create");
  const base = { employeeId: s.emp.E1, kind: "DAMAGE", description: "ของแตก", amountSatang: 100, ...consent };
  const before = await X.raw(s);
  const n0 = await proposals();
  const future = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  const rs: Any[] = [];
  for (const o of [{ signedConsentOnFile: false }, { consentRef: "" }, { consentRef: "  " }, { consentSignedOn: future }]) rs.push(await X.tool(W.owner, T, { ...base, ...o }, s.id));
  rs.push(await X.tool(W.owner, T, Object.fromEntries(Object.entries(base).filter(([k]) => k !== "signedConsentOnFile")), s.id));
  const scr = await X.screen(W.owner, () => A.requestStockChargeAction(form(s, { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", description: "ก", amountBaht: "1", consentRef: "ย", consentAt: NOW })));
  const untouched = (await X.raw(s)) === before && (await proposals()) === n0;
  const by = await X.run(W.req, s, T, base);
  const row = await P.hrStockCharge.findFirst({ where: { systemId: s.id, requestedById: W.req.id, amountSatang: 100 } });
  const orphan = await X.adjust(s, "E1", Q(6), "DEDUCTION", 100, { sourceType: "INVENTORY_ISSUE", sourceRef: `hrstock:${randomUUID()}` });
  const orph = await X.tool(W.owner, nameOf("payAdjustments.approve"), { adjustmentId: orphan }, s.id);
  ck("N1", {
    refused: rs.slice(0, 4).every((r) => !r.proposalId && /หนังสือยินยอม/.test(String(r.error))) && !rs[4]!.proposalId, same: !scr.ok && scr.note === "s.consent" && untouched, by: by.ok && row?.consentRecordedById === W.req.id && by.card.includes("ผู้กดยืนยันเป็นผู้รับรอง"),
    orphan: !orph.proposalId && /CONSENT_MISSING/.test(String(orph.error)), none: !M.REG.HR_OPS.some((o: Any) => /consent/i.test(o.id)),
  }, `${JSON.stringify(rs)} ${scr.note} ${by.note} ${JSON.stringify(orph)}`);

  const actor = M.AIA.aiMemberActor(TA, W.owner.id, await X.mem(W.owner));
  const id = (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc room" } })).id as string;
  await P.aiRoom.create({ data: { tenantId: TA, conversationId: id, startedById: W.owner.id, title: "qc room" } });
  const bad: string[] = [];
  for (const [o, a] of [...WRITES.map((w) => [w, f.args[w]] as const), ["payAdjustments.giveBackPeriod", { adjustmentId: f.rows.claim }] as const, ["stockCharges.mine", {}] as const]) {
    const r = await X.tool(W.owner, nameOf(o), a, s.id, id);
    if (r.error !== PRIVATE) bad.push(`${o}: ${JSON.stringify(r).slice(0, 120)}`);
  }
  ck("H1", { all: bad.length === 0, none: (await P.aiProposal.count({ where: { conversationId: id } })) === 0 }, bad.slice(0, 4).join(" | "));

  // ── requester who cannot see pay ──
  await P.invItem.update({ where: { id: s.item }, data: { costSatang: 98_765 } });
  await X.profile(s, "E1", 1_722_000);
  const item = { employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 1, takeStock: false, ...consent };
  const kr = await X.run(W.reqInv, s, T, item);
  const ot = await X.run(W.req, s, nameOf("payAdjustments.create"), { employeeId: s.emp.E1, period: Q(7), kind: "OT", hours: 1 });
  const otAmt = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, kind: "OT" }, orderBy: { createdAt: "desc" } }))?.amountSatang as number;
  const offGrid = await X.tool(W.req, nameOf("payAdjustments.create"), { employeeId: s.emp.E1, period: Q(7), kind: "OT", hours: 0.01 }, s.id);
  const noProfile = await X.tool(W.req, nameOf("payAdjustments.create"), { employeeId: s.emp.E2, period: Q(7), kind: "OT", hours: 1 }, s.id);
  const noInv = await X.tool(W.req, T, item, s.id);
  const wm = await X.run(W.reqInv, s, nameOf("stockCharges.withdrawMine"), { chargeId: (await P.hrStockCharge.findFirst({ where: { systemId: s.id, requestedById: W.reqInv.id } })).id });
  const ps = await P.aiProposal.findMany({ where: { id: { in: [kr.id, ot.id, wm.id] } } });
  const text = JSON.stringify(ps) + kr.note + ot.note + wm.note;
  ck("K1", { ok: kr.ok && ot.ok && wm.ok && otAmt > 0, hidden: ![98_765, otAmt].some((v) => text.includes(String(v)) || text.includes(bahtOf(v))) && !/\d บาท/.test(kr.card + ot.card + wm.card), off: !offGrid.proposalId, noProfile: !noProfile.proposalId && !/ตั้งเงินเดือน|PAY_/.test(JSON.stringify(noProfile)), noInv: !noInv.proposalId && /คลังนี้/.test(String(noInv.error)) }, `${otAmt} ${kr.note} ${ot.note} ${wm.note} ${JSON.stringify([offGrid, noProfile, noInv])} ${kr.card}`);
}

async function idsAndKeys(s: Sys, f: Fix): Promise<void> {
  const other = await X.system("อื่น");
  const far = await X.system("ไกล", 1, TB);
  const bad: string[] = [];
  const n0 = await proposals();
  const foreign = async (t: Sys) => {
    const by = t.tenant === TA ? W.owner : W.ownerB;
    const a = await X.adjust(t, "E1", Q(2), "BONUS", 100, { requestedById: by.id });
    const r = await M.ST.requestStockCharge({ tenantId: t.tenant, systemId: t.id }, X.own(by), { requestKey: randomUUID(), employeeId: t.emp.E1, kind: "DAMAGE", amountSatang: 100, description: "ก", consent: { confirmed: true, ref: "ย", at: NOW } });
    return { adjustmentId: a, chargeId: r.chargeId as string, employeeId: t.emp.E1! };
  };
  const errs = new Set<string>();
  for (const ids of [await foreign(other), await foreign(far), { adjustmentId: "nope", chargeId: "nope", employeeId: "nope" }]) {
    for (const id of WRITES) {
      const a = { ...f.args[id] } as Any;
      for (const k of ["adjustmentId", "chargeId", "employeeId"] as const) if (k in a) a[k] = ids[k];
      if (a.rows) a.rows = [{ ...a.rows[0], employeeId: ids.employeeId }];
      const r = await X.tool(W.owner, nameOf(id), a, s.id);
      if (r.proposalId || !/ไม่พบ/.test(String(r.error))) bad.push(`${id}: ${JSON.stringify(r).slice(0, 140)}`);
      else if (id !== "openingYtd.putBulk") errs.add(String(r.error));
    }
  }
  ck("I1", { all: bad.length === 0, one: errs.size === 1, none: (await proposals()) === n0 }, `${bad.slice(0, 5).join(" | ")} ${[...errs].join(" / ")}`);

  const full = await X.key("reads", ["hr.payrun.read"], s.id);
  const slim = await X.key("noreads", ["hr.payroll.write", "hr.payroll.read"], s.id);
  const claimPath = `/payroll/adjustments/${f.rows.claim}/give-back-period`;
  const G = nameOf("payAdjustments.giveBackPeriod");
  const r = { mine: await X.rest(full, "GET", "/payroll/stock-charges/mine"), mineTool: await X.tool(full, nameOf("stockCharges.mine"), {}, s.id), ok: await X.rest(full, "GET", claimPath), no: await X.rest(slim, "GET", claimPath), far: await X.rest(full, "GET", `/payroll/adjustments/nope/give-back-period`) };
  const who: Any[] = [];
  for (const w of [W.mgrBlind, W.req, W.apr, W.mgrPay2, W.staff]) who.push(await X.tool(w, G, { adjustmentId: f.rows.claim }, s.id));
  const apr = who[2]!;
  ck("D1", { mine: r.mine.code === "403:person_required" && /บัญชีของตัวเอง/.test(String(r.mineTool.error)), ok: r.ok.st === 200 && /^\d{4}-\d{2}$/.test(r.ok.body.data.period), no: r.no.st === 403, far: r.far.st === 404, apr: apr.period === r.ok.body.data?.period, people: [0, 1, 3, 4].every((i) => who[i]!.error && !who[i]!.period) }, `${r.mine.code} ${JSON.stringify(r.mineTool)} ${JSON.stringify(r.ok.body)} ${r.no.code} ${r.far.code} ${JSON.stringify(who)}`);

  // ── MCP ──
  const k = await X.key("mcp", ["hr.payroll.write"], s.id);
  let n = 0;
  const mcp = async (method: string, params: Any) => {
    const t = await (await M.MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }))).text();
    OUT.push({ who: `mcp:${method}`, s: t });
    return J(t).result;
  };
  const names = ((await mcp("tools/list", {}))?.tools ?? []).map((t: Any) => t.name) as string[];
  const call = (id: string, a: Any) => mcp("tools/call", { name: nameOf(id), arguments: { ...a, intent: "โบนัสกอไก่ 6543.21" } });
  const a = await call("payAdjustments.create", { employeeId: s.emp.E1, period: Q(8), kind: "BONUS", amountSatang: 654_321, note: "ข้อความพิมพ์เอง" });
  const b = await call("openingYtd.put", { employeeId: s.emp.E3, taxYear: YEAR, ...FIG });
  const said = JSON.stringify([a, b]);
  const pa = a?.structuredContent?.proposalId as string;
  const ok = pa ? await X.confirm(W.owner, pa) : { ok: false, note: said };
  const made = await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, amountSatang: 654_321 } });
  await P.apiKey.update({ where: { id: k.id }, data: { revokedAt: new Date() } });
  const pb = b?.structuredContent?.proposalId as string;
  const rev = pb ? await X.confirm(W.owner, pb) : { ok: true };
  const logs = ((await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[]).filter((l) => l.tool.startsWith("hr_"));
  ck("M1", {
    listed: WRITES.every((o) => names.includes(nameOf(o))) && !names.includes(nameOf("stockCharges.mine")), quiet: !/6,?543|654321|กอไก่|บาท|ข้อความพิมพ์เอง/.test(said), ok: ok.ok && made?.requestedById === W.owner.id && made.note === "ข้อความพิมพ์เอง", revoked: !rev.ok && (await status(pb)) === "PENDING",
    log: logs.length >= 2 && logs.every((l) => l.argsJson?._masked === "hr_payroll") && !/6543|654321|กอไก่|ข้อความพิมพ์เอง/.test(JSON.stringify(logs)),
  }, `${names.length} ${said.slice(0, 500)} | ${ok.note} | ${JSON.stringify(rev)} | ${JSON.stringify(logs).slice(0, 300)}`);
}

async function tail(): Promise<void> {
  const w = { where: { tenantId: { in: [TA, TB] } } };
  const text = [/* ORACLE-EDIT (HRAPI-INT-2): tools/list now carries the INPUT schema of hr_filing_profile_update (ticket 9) with a field named taxId — the name inside that schema is not data; values are still searched there */ ...OUT.map((o) => (o.who === "mcp:tools/list" ? o.s.replaceAll('"taxId":{', '"input field":{') : o.s)), JSON.stringify(await P.aiProposal.findMany(w)), JSON.stringify(await P.auditLog.findMany(w)), JSON.stringify(await P.mcpCallLog.findMany(w))].join("\n");
  chk("Z0", leaks(text, SEC).length === 0 && text.length > 100_000, "clean", `${text.length} ${leaks(text, SEC)}`);
}

let crashed = "";
const only = process.env.QC_ONLY?.split(",");
const part = async (name: string, fn: () => Promise<void>) => {
  if (only && !only.includes(name)) return;
  try {
    await fn();
  } catch (e) {
    crashed += `${name}: ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""} `;
    console.log(`💥 ${crashed}`);
  }
};
try {
  const main = await X.system("หลัก", 2, TA, true);
  const f = await fixtures(main);
  await part("gates", () => gates(f));
  await part("self", () => self(main));
  await part("stale", () => stale(main));
  await part("states", () => states(main, f));
  const two = await X.system("สอง", 2);
  const g = await fixtures(two);
  await part("consent", () => consentAndRooms(two, g));
  await part("ids", () => idsAndKeys(two, g));
  await part("tail", tail);
} catch (e) {
  crashed += errText(e);
  console.log(`💥 ${crashed}`);
}
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: only ? [...only] : [] });
