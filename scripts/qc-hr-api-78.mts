// QC — HRAPI-78: tickets 7 + 8 together after the two reviews — money given back once, stock taken once, nothing readable through refusals, periods, engine-2 drafts, tax year of engine 1, races across the two tickets
//   Runs of parts R* are really created → approved → paid by the tools of ticket 7 (no fixture run rows there). QC_ONLY=<part,…> runs some parts only (used for mutations).
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-78.mts
import { randomUUID } from "node:crypto";
import { type Any, type Base, type Sev, type Who, errText, failedKeys, jsonOf, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { bahtOf, boot, fd, nextP, NOW, type Sys, YEAR } from "./qc-hr-api-8-lib.mjs";

const SUITE = "qc-hr-api-78";
const CHECKS = `
R1|C|[db] (review #2) engine-2 run created, approved, paid by the tools: a deduction over the cap is taken only in part; what can still be given back = the amount on the payslip, one satang more ⇒ refused
R2|C|[db] (review #2) the refund approved by the tool enters the next run and the net pay rises by exactly that amount
F1a|C|[db] (F1) a stock charge cannot be given back through payroll, neither its own row nor the carried-over rest of it; the withdraw card says taken / carried / owed; owed is recorded once
F1b|C|[db] (F1) a refund filed on the screen (own row or carried-over row) ⇒ withdraw refused when proposing and inside the service transaction · rejected refund ⇒ allowed again · the screen's own call is refused too (ORACLE-EDIT HR-SCREENFIX-1223)
F1c|C|[db] (F1) a give-back still being written while the withdrawal is confirmed ⇒ the withdrawal waits, sees it and is refused
F2a|C|[db] (F2) the step after taking stock fails once ⇒ the handler finishes with the same key: one stock movement, one deduction, done text names the period
F2b|C|[db] (F2) it keeps failing, or is refused after stock was taken ⇒ says stock is taken, 10 minutes, do not file again; never "nothing written"; stock taken once, one open row
F3|C|[db] (F3) no right to read the inventory: real / unknown / costless / too expensive item ⇒ the same answer · no right to see pay: costless and too expensive ⇒ one neutral answer · pay viewers get the real reason
F4|C|[db] (F4) run reversed after the withdrawal ⇒ the repaid card warns that it will be deducted again; a card shown before the reversal is stale
F5|C|[db] (F5) Buddhist year and periods more than 12 months away refused on every payroll op that takes a period, with a message that says so · older than the latest run ⇒ warning when filing and when approving
F6|C|[db] (F6) delete / withdraw inside an engine-2 draft: the card says the draft is recomputed from fresh data and who becomes the maker; afterwards that person cannot approve the run
F7|C|[db] (F7) dryRun / expected amount on the refund, CRM and caller-transaction paths throws, no row written
N3|C|[db] (N3) characters the card strips are refused in consent and proof numbers; an ordinary number is stored exactly as shown
N5|C|[db] (N5 N6 N7) refund = payment not income · both caps on the card, recorded consent switches to the shop's caps · own money is said
N8|C|[db] (N8 N9) opening figures: warning when the PND1Kor file of the year exists · unchanged figures ⇒ refused, no new revision
W1|C|[db] (review #8) withdraw stuck halfway: resumed after 2 minutes, "in progress" before that · refund of a person who left moves into the draft run · lent employee: may be filed, no amount shown
W2|C|[db] (review #9) approving a refund, a late-rule row and a CRM row = the screen's outcome
W3|C|[db] (review #10) two approvals of one row at the same moment: one wins · approve against creating the run: the row is in exactly one place
X1|C|[db] (cross-ticket) approval of a run proposed, an adjustment inside that draft deleted, approval confirmed ⇒ STALE, nothing approved; withdraw of a stock charge does the same
T1|C|[db] engine 1 paid in another tax year: refused until acknowledged, prominent line on the card, not needed inside one year
T2|C|[db] engine 1: done text of create gives every total · approve card names the maker and says when it is the acting person
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API78-${id}`, "HRAPI-78", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API78-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2200));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const X = await boot(P, coreHash, SUITE, "qc-hr-api78-");
const { M, W, TA, u1, u2 } = X;
const A = M.act;
const LAW_KEY = `qc-api78-${X.tag}`;
const law = (jsonOf("scripts/fixtures/hr-h3.4-vectors.json")?.law ?? {}) as Any;
for (const [k, kind] of [["sso", "SSO"], ["tax", "TAX_BRACKET"], ["ded", "DEDUCTION"]] as const)
  await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2024-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc api78 fixture', 'QC', now()) ON CONFLICT DO NOTHING`, `${LAW_KEY}-${k}`, kind, JSON.stringify(law[kind] ?? {}));
const nameOf = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id).tool.name as string;
const go = (w: Who, s: Sys, id: string, args: Any) => X.run(w, s, nameOf(id), args);
const ask = (w: Who, s: Sys, id: string, args: Any) => X.tool(w, nameOf(id), args, s.id);
const has = (t: string | undefined, ...xs: string[]): boolean => xs.every((x) => !!t?.includes(x));
const cx = (s: Sys) => ({ tenantId: TA, systemId: s.id });
const own = X.own(W.owner);
const form = (s: Sys, o: Record<string, unknown>) => fd({ systemId: s.id, ...o });
const MONTH = NOW.slice(0, 7);
const adjOf = (id: string) => P.hrPayAdjustment.findUnique({ where: { id } }) as Promise<Any>;
const chargeRow = (id: string) => P.hrStockCharge.findUnique({ where: { id } }) as Promise<Any>;
const statusOf = async (id: string): Promise<string> => (await X.prop(id)).status;
const consentArgs = { signedConsentOnFile: true, consentRef: "ย-78", consentSignedOn: NOW };
const okd = <T extends { ok: boolean; note?: string }>(r: T, what: string): T => { if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r).slice(0, 500)}`); return r; };
/** draft → approved → paid through the tools of ticket 7 */
const createRun = async (s: Sys, period: string): Promise<Any> => { okd(await go(W.owner, s, "payrollRuns.create", { period, payDate: `${period}-28` }), `create ${period}`); return P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey: period, status: { not: "REVERSED" } }, include: { items: true } }); };
const approveRun = async (s: Sys, runId: string) => okd(await go(W.owner, s, "payrollRuns.approve", { runId }), "approve");
const payRun = async (s: Sys, runId: string) => okd(await go(W.owner, s, "payrollRuns.pay", { runId }), "pay");
const lineOf = async (runId: string, employeeId: string, ref: string): Promise<Any> => (((await P.hrPayrollItem.findFirst({ where: { runId, employeeId } }))?.snapshotJson as Any)?.lines ?? []).find((l: Any) => l.ref === ref);
const carryOf = (runId: string, employeeId: string) => P.hrPayAdjustment.findFirst({ where: { sourceType: "CARRY_FORWARD", sourceRef: `cf:${runId}:${employeeId}:DAMAGES` } }) as Promise<Any>;
const charge = async (s: Sys, k: string, amt: number, who: Who = W.owner): Promise<{ id: string; adj: string; period: string }> => {
  const r = await M.ST.requestStockCharge(cx(s), X.own(who), { requestKey: randomUUID(), employeeId: s.emp[k], kind: "DAMAGE", amountSatang: amt, description: "จานแตก", consent: { confirmed: true, ref: "ย-78", at: NOW } });
  if (!r.ok) throw new Error(r.reason);
  return { id: r.chargeId, adj: r.adjustmentId, period: r.periodKey };
};
const approveAdj = async (s: Sys, id: string) => { const r = await M.PAY.decideAdjustment(cx(s), id, "APPROVED", { userId: W.owner.id, isOwner: true }); if (!r.ok) throw new Error(r.reason); };
const WAGE = 1_500_000;
const CAP = 150_000; // 10% of the month's wage: the most one class of deductions may take without the employee's consent

// ═══ review #2: give back on a real engine-2 run that hit the cap ═══
async function giveBackReal(): Promise<void> {
  const s = await X.system("คืนจริง", 2);
  await X.profile(s, "E1", WAGE);
  await X.profile(s, "E2", WAGE);
  const [p1, p2] = [nextP(MONTH, -2), nextP(MONTH, -1)];
  const filed = okd(await go(W.owner, s, "payAdjustments.create", { employeeId: s.emp.E1, period: p1, kind: "DEDUCTION", amountSatang: 400_000 }), "file");
  const claim = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, kind: "DEDUCTION" } })).id as string;
  okd(await go(W.owner, s, "payAdjustments.approve", { adjustmentId: claim }), "approve adj");
  const r1 = await createRun(s, p1);
  await approveRun(s, r1.id);
  await payRun(s, r1.id);
  const slip = await lineOf(r1.id, s.emp.E1!, claim);
  const carry = await carryOf(r1.id, s.emp.E1!);
  const per = await ask(W.owner, s, "payAdjustments.giveBackPeriod", { adjustmentId: claim });
  const over = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: claim, amountSatang: CAP + 1, period: per.period });
  // the next run without the refund, thrown away again — the figure to compare with
  const plain = await createRun(s, p2);
  const net0 = await X.netOf(s, "E1", p2);
  const other0 = await X.netOf(s, "E2", p2);
  okd(await go(W.owner, s, "payrollRuns.delete", { runId: plain.id }), "delete draft");
  const give = okd(await go(W.owner, s, "payAdjustments.giveBack", { adjustmentId: claim, amountSatang: CAP, period: per.period }), "give back");
  const again = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: claim, amountSatang: 1, period: per.period });
  const refund = await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, kind: "REFUND" } });
  ck("R1", {
    real: (await P.hrPayrollRun.findUnique({ where: { id: r1.id } })).status === "PAID" && !!r1.inputDigest && r1.engineVersion === 2, capped: slip?.amountSatang === -CAP && slip.requestedSatang === 400_000, carried: carry?.amountSatang === 400_000 - CAP,
    period: per.period === p2, over: !over.proposalId && /AMOUNT/.test(String(over.error)), card: has(give.card, `ไม่เกิน ${bahtOf(CAP)}`), used: !again.proposalId, filed: filed.ok,
  }, `${JSON.stringify(slip)} carry=${carry?.amountSatang} ${JSON.stringify(per)} ${JSON.stringify(over)} ${JSON.stringify(again)} ${give.card}`);
  const ap = okd(await go(W.owner, s, "payAdjustments.approve", { adjustmentId: refund.id }), "approve refund");
  const r2 = await createRun(s, p2);
  const [net1, other1] = [await X.netOf(s, "E1", p2), await X.netOf(s, "E2", p2)];
  const line = await lineOf(r2.id, s.emp.E1!, refund.id);
  await approveRun(s, r2.id);
  ck("R2", { bound: (await adjOf(refund.id)).runId === r2.id, net: net0 !== null && net1 === net0 + CAP, others: other1 === other0, line: line?.amountSatang === CAP, kept: (await P.hrPayrollRun.findUnique({ where: { id: r2.id } })).totalNetSatang === net1! + other1!, words: has(ap.card, "ไม่ใช่เงินได้") }, `${net0} → ${net1} (+${CAP}) ${JSON.stringify(line)} ${ap.card}`);
}

// ═══ F1 ═══
async function doubleRefund(): Promise<void> {
  const s = await X.system("คืนซ้ำ", 2);
  for (const k of ["E1", "E2", "E3", "ES"]) await X.profile(s, k, WAGE);
  const [big, small, viaCarry, race] = [await charge(s, "E1", 400_000), await charge(s, "E2", 40_000), await charge(s, "E3", 400_000), await charge(s, "ES", 50_000)];
  for (const c of [big, small, viaCarry, race]) await approveAdj(s, c.adj);
  const p1 = big.period;
  const r1 = await createRun(s, p1);
  await approveRun(s, r1.id);
  const p2 = nextP(p1);
  const r2 = await createRun(s, p2);
  await approveRun(s, r2.id);
  const p3 = nextP(p2);
  const carry1 = await carryOf(r1.id, s.emp.E1!);
  const carry3 = await carryOf(r1.id, s.emp.E3!);
  const taken = -(await lineOf(r1.id, s.emp.E1!, big.adj)).amountSatang;
  const g1 = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: big.adj, amountSatang: 100, period: p3 });
  const g2 = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: carry1.id, amountSatang: 100, period: p3 });
  const wd = await go(W.owner, s, "stockCharges.withdraw", { chargeId: big.id });
  const g3 = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: big.adj, amountSatang: 100, period: p3 });
  const g4 = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: carry1.id, amountSatang: 100, period: p3 });
  const refunds = await P.hrPayAdjustment.count({ where: { systemId: s.id, kind: "REFUND" } });
  ck("F1a", {
    refused: [g1, g2, g3, g4].every((g) => !g.proposalId && /STOCK_CHARGE/.test(String(g.error))), carried: carry1.amountSatang === 400_000 - taken && taken === CAP && carry1.runId === r2.id, wd: wd.ok,
    card: has(wd.card, `หักจริงในรอบนั้น ${bahtOf(taken)}`, bahtOf(400_000 - taken), "ยกไปงวด", "ไม่หยุดส่วนที่ยกไป", `ค้างคืนพนักงาน ${bahtOf(400_000)}`), once: refunds === 0 && (await chargeRow(big.id)).refundOwedSatang === 400_000,
  }, `${JSON.stringify([g1, g2, g3, g4]).slice(0, 900)} ${wd.note} ${wd.card}`);

  const bad: string[] = [];
  const giveScreen = (claimId: string, baht: string) => X.screen(W.owner, () => A.giveBackClaimAction(form(s, { claimId, amount: baht, periodKey: p3 })));
  const viaRows = [["own row", small, small.adj], ["carried row", viaCarry, carry3.id]] as const;
  for (const [n, c, row] of viaRows) {
    const early = await ask(W.owner, s, "stockCharges.withdraw", { chargeId: c.id });
    if (!early.proposalId) bad.push(`${n} propose ${JSON.stringify(early)}`);
    // ORACLE-EDIT (HR-SCREENFIX-1223): the screen now refuses to give stock money back through payroll (B2) — the refund row is one written before that fix
    const v = await giveScreen(row, "100");
    if (v.ok || !/หักค่าของ/.test(v.note)) bad.push(`${n} screen ${v.note}`);
    const refund = await P.hrPayAdjustment.create({ data: { tenantId: TA, systemId: s.id, employeeId: (await adjOf(row)).employeeId, periodKey: p3, kind: "REFUND", amountSatang: 10_000, status: "PENDING", sourceType: "MANUAL", sourceRef: `refund:${row}#old` } });
    const late = await X.confirm(W.owner, early.proposalId);
    if (late.ok) bad.push(`${n} confirmed ${late.note}`);
    const now = await ask(W.owner, s, "stockCharges.withdraw", { chargeId: c.id });
    if (now.proposalId || !/REFUND_FILED/.test(String(now.error))) bad.push(`${n} now ${JSON.stringify(now)}`);
    const amt = (await chargeRow(c.id)).amountSatang;
    const deep = await M.ST.withdrawStockCharge(cx(s), own, c.id, { expect: { amountSatang: amt, effect: "RUN_LOCKED" } });
    if (deep.ok || !/คืนเงินรายการนี้ผ่านเงินเดือนแล้ว/.test(deep.reason) || (await chargeRow(c.id)).withdrawnAt) bad.push(`${n} service ${JSON.stringify(deep)}`);
    await P.hrPayAdjustment.update({ where: { id: refund.id }, data: { status: "REJECTED" } });
  }
  // a turned-down refund no longer blocks · ORACLE-EDIT (HR-SCREENFIX-1223): the screen's own call (no expected figures) is refused by the same guard
  const free = await go(W.owner, s, "stockCharges.withdraw", { chargeId: small.id });
  await P.hrPayAdjustment.updateMany({ where: { systemId: s.id, sourceRef: { startsWith: `refund:${carry3.id}` } }, data: { status: "PENDING" } });
  const scr = await X.screen(W.owner, () => A.withdrawStockChargeAction(form(s, { chargeId: viaCarry.id })));
  ck("F1b", { all: bad.length === 0, free: free.ok, screen: !scr.ok && scr.note === "s.refundFiled" && !(await chargeRow(viaCarry.id)).withdrawnAt }, `${bad.join(" | ").slice(0, 1200)} ${free.note} ${scr.note}`);

  // a give-back of the screen is being written (it holds the deduction row until it commits) while the withdrawal is confirmed ⇒ the withdrawal must wait and see it
  const amt = (await chargeRow(race.id)).amountSatang;
  let w: Promise<Any> | null = null;
  await P.$transaction(async (tx: Any) => {
    await tx.$queryRawUnsafe(`SELECT "id" FROM "HrPayAdjustment" WHERE "id" = $1 FOR UPDATE`, race.adj);
    await tx.hrPayAdjustment.create({ data: { tenantId: TA, systemId: s.id, employeeId: s.emp.ES, periodKey: p3, kind: "REFUND", amountSatang: 100, status: "PENDING", sourceType: "MANUAL", sourceRef: `refund:${race.adj}#race` } });
    w = M.ST.withdrawStockCharge(cx(s), own, race.id, { expect: { amountSatang: amt, effect: "RUN_LOCKED" } });
    await new Promise((r) => setTimeout(r, 2500));
  }, { timeout: 30_000 });
  const late = (await w!) as Any;
  chk("F1c", late.ok === false && /คืนเงินรายการนี้ผ่านเงินเดือนแล้ว/.test(late.reason) && !(await chargeRow(race.id)).withdrawnAt, "withdrawal refused", JSON.stringify(late));
}

// ═══ F2 ═══
async function halfway(): Promise<void> {
  const s = await X.system("ครึ่งทาง");
  await X.profile(s, "E1", WAGE);
  const mark = `ครึ่ง${X.tag}`;
  await P.invItem.update({ where: { id: s.item }, data: { name: `เสื้อ ${mark}` } });
  const fn = `qc78_${X.tag.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  /** the insert of the deduction fails for the first `times` tries (a sequence does not roll back) */
  const arm = async (times: number) => {
    await P.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS "${fn}_s"`);
    await P.$executeRawUnsafe(`ALTER SEQUENCE "${fn}_s" RESTART WITH 1`);
    await P.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger AS $f$ BEGIN IF NEW."note" LIKE '%${mark}%' THEN IF nextval('"${fn}_s"') <= ${times} THEN RAISE EXCEPTION 'qc78 injected'; END IF; END IF; RETURN NEW; END $f$ LANGUAGE plpgsql`);
    await P.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${fn}" ON "HrPayAdjustment"`);
    await P.$executeRawUnsafe(`CREATE TRIGGER "${fn}" BEFORE INSERT ON "HrPayAdjustment" FOR EACH ROW EXECUTE FUNCTION "${fn}"()`);
  };
  const disarm = async () => {
    await P.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${fn}" ON "HrPayAdjustment"`);
    await P.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${fn}"()`);
    await P.$executeRawUnsafe(`DROP SEQUENCE IF EXISTS "${fn}_s"`);
  };
  const take = { employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 2, takeStock: true, ...consentArgs };
  const hand = async () => Number((await P.invItem.findUnique({ where: { id: s.item } })).onHand);
  const seen = async () => ({ hand: await hand(), moves: await P.invMovement.count({ where: { itemId: s.item } }), adj: await P.hrPayAdjustment.count({ where: { systemId: s.id } }), rows: await P.hrStockCharge.count({ where: { systemId: s.id } }), open: await P.hrStockCharge.count({ where: { systemId: s.id, claimOpen: true } }) });
  try {
    const a0 = await seen();
    await arm(1);
    const one = await go(W.owner, s, "stockCharges.create", take);
    const a1 = await seen();
    ck("F2a", { ok: one.ok && (await statusOf(one.id)) === "EXECUTED", stock: a1.hand === a0.hand - 2 && a1.moves === a0.moves + 1, row: a1.adj === a0.adj + 1 && a1.rows === a0.rows + 1 && a1.open === 0, period: one.note.includes(MONTH) || one.note.includes(nextP(MONTH)) }, `${one.note} ${JSON.stringify([a0, a1])}`);
    await arm(99);
    const all = await go(W.owner, s, "stockCharges.create", take);
    const a2 = await seen();
    await disarm();
    // refused with a reason after stock was taken: the source reference of this proposal is already used
    const p = await ask(W.owner, s, "stockCharges.create", take);
    const dup = await X.adjust(s, "E2", MONTH, "DEDUCTION", 1, { sourceType: "INVENTORY_ISSUE", sourceRef: `hrstock:api-${p.proposalId}` });
    const why = await X.confirm(W.owner, p.proposalId);
    const a3 = await seen();
    await P.hrPayAdjustment.delete({ where: { id: dup } });
    const SAY = ["ตัดสต็อก", "10 นาที", "อย่ายื่นซ้ำ"];
    ck("F2b", {
      failed: !all.ok && (await statusOf(all.id)) === "FAILED" && !why.ok && (await statusOf(p.proposalId)) === "FAILED", said: has(all.note, ...SAY) && has(why.note, ...SAY) && ![all.note, why.note].some((n) => /ยังไม่ได้(ทำ|เขียน|บันทึก)/.test(n)),
      once: a2.hand === a1.hand - 2 && a2.moves === a1.moves + 1 && a3.hand === a2.hand - 2 && a3.moves === a2.moves + 1, open: a2.open === 1 && a3.open === 2 && a2.adj === a1.adj,
    }, `${all.note} | ${why.note} | ${JSON.stringify([a1, a2, a3])}`);
  } finally {
    await disarm();
  }
}

// ═══ F3 ═══
async function oracle(): Promise<void> {
  const s = await X.system("ลองเดา");
  const base = { employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 1, takeStock: false, ...consentArgs };
  const free = (await P.invItem.create({ data: { tenantId: TA, systemId: s.inv, sku: `S0-${X.tag}`, name: "ของไม่มีต้นทุน", costSatang: 0, onHand: 9, kind: "PRODUCT" } })).id as string;
  const probes = [base, { ...base, qty: 999 }, { ...base, itemId: "nope" }, { ...base, itemId: free }, { ...base, inventorySystemId: "nope" }];
  const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
  const answers = async (w: Who, xs: Any[]) => { const out: string[] = []; for (const x of xs) out.push(String((await ask(w, s, "stockCharges.create", x)).error)); return out; };
  const blind = await answers(W.req, probes); // 999 × 123.45 is over the 50,000 baht limit
  const noTake = await answers(W.req, [{ ...base, takeStock: true }]);
  const inv = await answers(W.reqInv, [probes[1], probes[3]]);
  const pay = await answers(W.owner, [probes[1], probes[3]]);
  const n1 = await P.aiProposal.count({ where: { tenantId: TA } });
  const given = await ask(W.reqInv, s, "stockCharges.create", { ...base, itemId: free, amountSatang: 500 });
  ck("F3", { blind: new Set([...blind, ...noTake]).size === 1 && /คลังนี้/.test(blind[0]!), neutral: new Set(inv).size === 1 && /NOT_AVAILABLE/.test(inv[0]!) && !/50,000|ไม่มีต้นทุน/.test(inv.join()), real: /50,000/.test(pay[0]!) && /ยังไม่มีต้นทุน/.test(pay[1]!), none: n1 === n0, given: !!given.proposalId }, JSON.stringify([blind, noTake, inv, pay, given]));
}

// ═══ F4 ═══
async function reversed(): Promise<void> {
  const s = await X.system("กลับรอบ", 2);
  await X.profile(s, "E1", WAGE);
  const c = await charge(s, "E1", 30_000);
  await approveAdj(s, c.adj);
  const r = await createRun(s, c.period);
  await approveRun(s, r.id);
  okd(await go(W.owner, s, "stockCharges.withdraw", { chargeId: c.id }), "withdraw");
  const before = await ask(W.owner, s, "stockCharges.repaid", { chargeId: c.id, proofRef: "SLIP-1" });
  const calm = String((await X.prop(before.proposalId)).summary);
  okd(await go(W.owner, s, "payrollRuns.reverse", { runId: r.id, reason: "ทดสอบกลับรายการ" }), "reverse");
  const stale = await X.confirm(W.owner, before.proposalId);
  const after = await ask(W.owner, s, "stockCharges.repaid", { chargeId: c.id, proofRef: "SLIP-1" });
  const card = String((await X.prop(after.proposalId ?? "∅"))?.summary);
  ck("F4", { calm: !calm.includes("จะถูกหักอีก"), stale: !stale.ok && !(await chargeRow(c.id)).repaidAt, warn: has(card, "กลับรายการแล้ว", "จะถูกหักอีก") }, `${stale.note} | ${card}`);
}

// ═══ F5 ═══
async function periods(): Promise<void> {
  const s = await X.system("งวดไกล", 2);
  await X.profile(s, "E1", WAGE);
  const be = `${YEAR + 543}-${NOW.slice(5, 7)}`;
  const [far, old] = [nextP(MONTH, 13), nextP(MONTH, -13)];
  const run = await X.rawRun(s, nextP(MONTH, -4), "PAID", 2);
  await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: run, employeeId: s.emp.E1, addSatang: 0, deductSatang: 0, grossSatang: 1, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 1, snapshotJson: {} } });
  const claim = await X.adjust(s, "E1", nextP(MONTH, -4), "DEDUCTION", 5_000, { status: "APPROVED", runId: run });
  const ops: [string, (p: string) => Any][] = [
    ["payAdjustments.create", (p) => ({ employeeId: s.emp.E1, period: p, kind: "BONUS", amountSatang: 100 })], ["payAdjustments.giveBack", (p) => ({ adjustmentId: claim, amountSatang: 100, period: p })],
    ["payrollRuns.create", (p) => ({ period: p, payDate: `${p}-28` })], ["attendanceDeductions.sync", (p) => ({ period: p })], ["workEntries.finalize", (p) => ({ period: p })],
  ];
  const bad: string[] = [];
  const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
  for (const [id, args] of ops) {
    const [b, f] = [await ask(W.owner, s, id, args(be)), await ask(W.owner, s, id, args(far))];
    if (b.proposalId || !has(String(b.error), "พ.ศ.", MONTH)) bad.push(`${id} BE ${JSON.stringify(b).slice(0, 200)}`);
    if (f.proposalId || !/PERIOD_TOO_FAR/.test(String(f.error))) bad.push(`${id} far ${JSON.stringify(f).slice(0, 200)}`);
    const o = await ask(W.owner, s, id, args(old));
    if (o.proposalId || (id !== "payAdjustments.giveBack" && !/PERIOD_TOO_FAR/.test(String(o.error)))) bad.push(`${id} old ${JSON.stringify(o).slice(0, 200)}`);
  }
  const n1 = await P.aiProposal.count({ where: { tenantId: TA } });
  const edge = [await ask(W.owner, s, "payAdjustments.create", ops[0]![1](nextP(MONTH, 12))), await ask(W.owner, s, "payAdjustments.create", ops[0]![1](nextP(MONTH, -12)))];
  const cardOf = async (r: Any) => String((await X.prop(r.proposalId ?? "∅"))?.summary);
  const lateRow = await X.adjust(s, "E1", nextP(MONTH, -6), "BONUS", 100);
  const lateCard = await cardOf(await ask(W.owner, s, "payAdjustments.approve", { adjustmentId: lateRow }));
  const OLD = "เก่ากว่ารอบจ่ายล่าสุด";
  ck("F5", { all: bad.length === 0, none: n1 === n0, edge: edge.every((e) => !!e.proposalId), warn: has(await cardOf(edge[1]), OLD) && !has(await cardOf(edge[0]), OLD), approve: has(lateCard, OLD, nextP(MONTH, -4)) }, `${bad.join(" | ")} ${lateCard}`);
}

// ═══ F6 + cross-ticket ═══
async function drafts(): Promise<void> {
  const s = await X.system("ร่างสอง", 2);
  for (const k of ["E1", "E2"]) await X.profile(s, k, WAGE);
  await P.membership.updateMany({ where: { tenantId: TA, userId: W.apr.id }, data: { permissions: { "hr.payroll.read": true, "hr.payadjust.approve": true, "hr.payroll.approve": true } } });
  const c = await charge(s, "E1", 20_000);
  await approveAdj(s, c.adj);
  const p = c.period;
  const [b1, b2] = [await X.adjust(s, "E2", p, "BONUS", 11_100, { status: "APPROVED" }), await X.adjust(s, "E2", p, "BONUS", 22_200, { status: "APPROVED" })];
  const r = await createRun(s, p);
  const LINE = ["เครื่องคิดรุ่น 2", "นับเป็นผู้สร้างรอบ", "อนุมัติรอบนี้เองไม่ได้"];
  const ap1 = await ask(W.owner, s, "payrollRuns.approve", { runId: r.id });
  const del = await go(W.apr, s, "payAdjustments.delete", { adjustmentId: b1 });
  const run1 = await P.hrPayrollRun.findUnique({ where: { id: r.id } });
  const st1 = await X.confirm(W.owner, ap1.proposalId);
  const mine = await ask(W.apr, s, "payrollRuns.approve", { runId: r.id });
  const ap2 = await ask(W.owner, s, "payrollRuns.approve", { runId: r.id });
  await X.confirm1(W.owner, ap2.proposalId); // changed between the first and the second confirmation
  const wd = await go(W.apr, s, "stockCharges.withdraw", { chargeId: c.id });
  const st2 = await X.confirm1(W.owner, ap2.proposalId, true);
  const run2 = await P.hrPayrollRun.findUnique({ where: { id: r.id } });
  ck("F6", { del: del.ok && has(del.card, ...LINE), wd: wd.ok && has(wd.card, ...LINE), maker: run1.createdById === W.apr.id, cannot: !mine.proposalId && /คนสร้างรอบ/.test(String(mine.error)) }, `${del.note} ${del.card} | ${wd.note} ${wd.card} | ${JSON.stringify(mine)}`);
  ck("X1", { del: del.ok, first: !st1.ok && (await statusOf(ap1.proposalId)) === "FAILED", second: !st2.ok && (await statusOf(ap2.proposalId)) === "FAILED", draft: run2.status === "DRAFT" && !run2.approvedAt, moved: run2.totalNetSatang === r.totalNetSatang - 11_100 + 20_000, kept: (await adjOf(b2)).runId === r.id }, `${st1.note} | ${st2.note} | ${r.totalNetSatang} → ${run2.totalNetSatang} ${run2.status}`);
}

async function guards(): Promise<void> {
  const s = await X.system("กันพลาด", 2);
  await X.profile(s, "E1", WAGE);
  const n = () => P.hrPayAdjustment.count({ where: { systemId: s.id } });
  const n0 = await n();
  const base = { employeeId: s.emp.E1, periodKey: MONTH, amountSatang: 100, requestedById: W.owner.id };
  const thrown = async (f: () => Promise<Any>) => f().then((v) => `returned ${JSON.stringify(v)}`, (e) => (/dryRun\/expectAmountSatang/.test(String(e)) ? "threw" : String(e)));
  const R = M.PAY.requestAdjustment;
  const got = [
    await thrown(() => R(cx(s), { ...base, kind: "REFUND" }, { dryRun: true })), await thrown(() => R(cx(s), { ...base, kind: "REFUND" }, { expectAmountSatang: 100 })), await thrown(() => R(cx(s), { ...base, kind: "COMMISSION", crmCommissionId: "x" }, { dryRun: true })),
    await thrown(() => P.$transaction((tx: Any) => R(cx(s), { ...base, kind: "COMMISSION" }, { dryRun: true, tx }))),
  ];
  const plain = await R(cx(s), { ...base, kind: "REFUND" });
  ck("F7", { all: got.every((g) => g === "threw"), none: (await n()) === n0 + 1 && plain.ok }, JSON.stringify([got, plain]));

  // N3
  const T = { employeeId: s.emp.E1, kind: "DAMAGE", description: "แก้วแตก", amountSatang: 100, ...consentArgs };
  const odd: string[] = [];
  // ORACLE-EDIT (HRAPI-FINAL-FIX · L4): marks such as _ # * [ ] stand on the card as typed ⇒ accepted; only « » and characters nobody can see are refused in a document number
  for (const ref of ["HR_12#3", "ก*1", "ก|1", "ก~1", "ก\\1", "ก[1]"]) { const x = await ask(W.owner, s, "stockCharges.create", { ...T, consentRef: ref }); if (!x.proposalId || !(await P.aiProposal.findUnique({ where: { id: x.proposalId } })).summary.includes(`«${ref}»`)) odd.push(ref); }
  for (const ref of ["ก«1", "ก\u200b1", "ก  1" /* ORACLE-EDIT (HRAPI-INT-3 X3 X4): two spaces look like one ⇒ refused again, as before L4 */]) if ((await ask(W.owner, s, "stockCharges.create", { ...T, consentRef: ref })).proposalId) odd.push(`took ${ref}`);
  const fine = okd(await go(W.owner, s, "stockCharges.create", { ...T, consentRef: "HR-12/3 (แฟ้ม ก.)" }), "consent ref");
  const row = await P.hrStockCharge.findFirst({ where: { systemId: s.id }, orderBy: { createdAt: "desc" } });
  const run = await X.rawRun(s, nextP(MONTH, -3), "PAID", 1);
  await P.hrPayAdjustment.update({ where: { id: row.adjustmentId }, data: { status: "APPROVED", runId: run, periodKey: nextP(MONTH, -3) } });
  await M.ST.withdrawStockCharge(cx(s), own, row.id);
  const pr = await ask(W.owner, s, "stockCharges.repaid", { chargeId: row.id, proofRef: "SLIP_1#2" });
  ck("N3", { all: odd.length === 0, proof: !!pr.proposalId && pr.summary.includes("«SLIP_1#2»"), same: row.consentRef === "HR-12/3 (แฟ้ม ก.)" && fine.card.includes(row.consentRef) }, `${odd.join(",")} ${JSON.stringify(pr)} ${row.consentRef}`);

  // N5 N6 N7
  const card = async (w: Who, id: string, a: Any, sys = s) => { const x = await ask(w, sys, id, a); return String((await X.prop(x.proposalId ?? "∅"))?.summary ?? JSON.stringify(x)); };
  const refund = await card(W.owner, "payAdjustments.approve", { adjustmentId: plain.id });
  await P.$executeRawUnsafe(`UPDATE "AppSystem" SET settings = settings || '{"hrPayroll":{"engineVersion":2,"catCapBp":3000,"totalCapBp":4000}}'::jsonb WHERE id = $1`, s.id);
  const no = await card(W.owner, "payAdjustments.approve", { adjustmentId: await X.adjust(s, "E1", MONTH, "DEDUCTION", 100) });
  const yes = await card(W.owner, "payAdjustments.approve", { adjustmentId: await X.adjust(s, "E1", MONTH, "DEDUCTION", 100, { consentAt: new Date() }) });
  const me = await X.system("ของฉัน", 1);
  await P.hrEmployee.update({ where: { id: me.emp.E1 }, data: { linkedUserId: W.owner.id } });
  const mine = [await card(W.owner, "payAdjustments.create", { employeeId: me.emp.E1, period: MONTH, kind: "BONUS", amountSatang: 100 }, me), await card(W.owner, "payAdjustments.approve", { adjustmentId: await X.adjust(me, "E1", MONTH, "BONUS", 100) }, me)];
  const notMine = await card(W.owner, "payAdjustments.approve", { adjustmentId: await X.adjust(me, "E2", MONTH, "BONUS", 100) }, me);
  ck("N5", { refund: has(refund, "ยอดจ่ายของงวดนั้นเพิ่ม", "ไม่ใช่เงินได้") && !refund.includes("เงินได้ของงวดนั้นเพิ่ม"), no: has(no, "เพดานหัก 10% ", "รวมทุกประเภทไม่เกิน 20%"), yes: has(yes, "เพดานหัก 30% ", "รวมทุกประเภทไม่เกิน 40%", "มีบันทึกหนังสือยินยอม"), mine: mine.every((c) => c.includes("เป็นเงินเดือนของคุณเอง")) && !notMine.includes("เป็นเงินเดือนของคุณเอง") }, `${refund} | ${no} | ${yes} | ${mine.join(" | ")}`);

  // N8 N9
  const FIG = { asOfDay: `${YEAR}-01-10`, months: 1, incomeSatang: 2_000_000, whtSatang: 1_000, ssoSatang: 70_000 };
  const put = { employeeId: me.emp.E2, taxYear: YEAR, ...FIG };
  const c0 = await card(W.owner, "openingYtd.put", put, me);
  await P.hrFilingFile.create({ data: { tenantId: TA, systemId: me.id, kind: "PND1A", period: String(YEAR), optionsJson: {}, fileName: "x.txt", byteLength: 1, sha256: "0".repeat(64), lineCount: 1, totalSatang: 0, taxSatang: 0, excludedCount: 0, createdById: W.owner.id, expiresAt: new Date() } });
  const c1 = [await card(W.owner, "openingYtd.put", put, me), await card(W.owner, "openingYtd.none", { employeeId: me.emp.E2, taxYear: YEAR }, me), await card(W.owner, "openingYtd.putBulk", { taxYear: YEAR, rows: [{ employeeId: me.emp.E2, ...FIG }] }, me)];
  okd(await go(W.owner, me, "openingYtd.put", put), "put");
  const same = await ask(W.owner, me, "openingYtd.put", put);
  const FILED = "สร้างไฟล์ ภ.ง.ด.1ก";
  ck("N8", { before: !c0.includes(FILED), after: c1.every((c) => c.includes(FILED)), same: !same.proposalId && /เท่ากับยอดที่บันทึกไว้แล้ว/.test(String(same.error)), rev: (await P.hrPayrollOpeningYtd.count({ where: { systemId: me.id } })) === 1 }, `${c1.join(" | ").slice(0, 900)} ${JSON.stringify(same)}`);
}

// ═══ review #8 #9 #10 ═══
async function rest(): Promise<void> {
  const s = await X.system("ที่เหลือ", 2);
  for (const k of ["E1", "E2", "E3"]) await X.profile(s, k, WAGE);
  // withdraw stuck halfway
  const c = await charge(s, "E1", 10_000);
  await approveAdj(s, c.adj);
  const r = await createRun(s, c.period);
  const stuck = (min: number) => P.hrStockCharge.update({ where: { id: c.id }, data: { withdrawOutcome: "CANCELLING", withdrawnAt: new Date(Date.now() - min * 60_000), withdrawnById: W.owner.id } });
  await stuck(0);
  const busy = await ask(W.owner, s, "stockCharges.withdraw", { chargeId: c.id });
  await stuck(5);
  const res = await go(W.owner, s, "stockCharges.withdraw", { chargeId: c.id });
  const resumed = (await chargeRow(c.id)).withdrawOutcome === "CANCELLED" && !(await adjOf(c.adj));
  // refund of a person who left: the only open place is the draft run of the last month
  const P0 = c.period;
  await P.hrEmployee.update({ where: { id: s.emp.E2 }, data: { endDate: new Date(`${P0}-20T00:00:00Z`) } });
  const paid = await X.rawRun(s, nextP(P0, -1), "PAID", 2);
  await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: paid, employeeId: s.emp.E2, addSatang: 0, deductSatang: 0, grossSatang: 1, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 1, snapshotJson: {} } });
  const old = await X.adjust(s, "E2", nextP(P0, -1), "DEDUCTION", 900, { status: "APPROVED", runId: paid });
  const back = await X.adjust(s, "E2", nextP(P0, -2), "REFUND", 900, { status: "APPROVED", sourceType: "MANUAL", sourceRef: `refund:${old}#x` });
  const mv = await go(W.owner, s, "payAdjustments.move", { adjustmentId: back });
  // lent to the branch of the filer, home branch elsewhere: may be filed, amount from the wage hidden
  await P.hrEmployeeUnit.create({ data: { tenantId: TA, systemId: s.id, employeeId: s.emp.E2, unitId: u1, fromDate: new Date("2025-01-01T00:00:00Z"), toDate: null } });
  await P.hrEmployee.update({ where: { id: s.emp.E2 }, data: { endDate: null } });
  const lent = await go(W.mgrPay1, s, "payAdjustments.create", { employeeId: s.emp.E2, period: nextP(P0, 2), kind: "OT", hours: 2 });
  const otRow = await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, kind: "OT" } });
  ck("W1", { busy: !busy.proposalId && /IN_PROGRESS/.test(String(busy.error)), resumed: res.ok && resumed && res.card.includes("ทำต่อให้จบ"), move: mv.ok && (await adjOf(back)).periodKey === P0 && mv.card.includes(P0), lent: lent.ok && otRow?.amountSatang > 0 && !lent.card.includes(bahtOf(otRow.amountSatang)) && !/\d บาท/.test(lent.card) && !!u2 }, `${JSON.stringify(busy)} | ${res.note} ${res.card} | ${mv.note} ${mv.card} | ${lent.note} ${lent.card} ${r.id}`);

  // same outcome as the screen
  const [a, b] = [await X.system("เทียบเอ", 2), await X.system("เทียบบี", 2)];
  const kinds: [string, (x: Sys) => Any][] = [["REFUND", () => ({ sourceType: "MANUAL", sourceRef: `refund:${randomUUID()}#x` })], ["DEDUCTION", () => ({ sourceType: "LATE_RULE", sourceRef: `att:${randomUUID()}` })], ["COMMISSION", (x) => ({ sourceType: "CRM_COMMISSION", crmCommissionId: `qc78-${x.id}` })]];
  const bad: string[] = [];
  for (const [kind, o] of kinds) {
    const [ia, ib] = [await X.adjust(a, "E1", MONTH, kind, 700, o(a)), await X.adjust(b, "E1", MONTH, kind, 700, o(b))];
    const t = await go(W.owner, a, "payAdjustments.approve", { adjustmentId: ia });
    const v = await X.screen(W.owner, () => A.decideAdjustmentAction(form(b, { id: ib, status: "APPROVED" })));
    const [ra, rb] = [await adjOf(ia), await adjOf(ib)];
    if (ra.status !== rb.status || ra.periodKey !== rb.periodKey || t.ok !== (rb.status === "APPROVED")) bad.push(`${kind}: ${ra.status}/${rb.status} ${t.note} | ${v.note}`);
    else if (kind !== "DEDUCTION" && ra.status !== "APPROVED") bad.push(`${kind} not approved`);
  }
  chk("W2", bad.length === 0, "same", bad.join(" | "));

  const odd: string[] = [];
  for (let i = 0; i < 4; i++) {
    const x = await X.adjust(a, "E1", MONTH, "BONUS", 100 + i);
    const [p1, p2] = [await ask(W.owner, a, "payAdjustments.approve", { adjustmentId: x }), await ask(W.owner2, a, "payAdjustments.approve", { adjustmentId: x })];
    await Promise.all([X.confirm1(W.owner, p1.proposalId), X.confirm1(W.owner2, p2.proposalId)]);
    const rs = await Promise.all([X.confirm1(W.owner, p1.proposalId, true), X.confirm1(W.owner2, p2.proposalId, true)]);
    if (rs.filter((y) => y.ok).length !== 1) odd.push(`approve∥approve ${JSON.stringify(rs)}`);
  }
  for (const k of ["E1", "E2"]) await X.profile(a, k, WAGE);
  for (let i = 0; i < 3; i++) {
    const period = nextP(MONTH, -5 - i);
    const x = await X.adjust(a, "E1", period, "BONUS", 5_000 + i);
    const [pa, pc] = [await ask(W.owner, a, "payAdjustments.approve", { adjustmentId: x }), await ask(W.owner2, a, "payrollRuns.create", { period, payDate: `${period}-28` })];
    await X.confirm1(W.owner, pa.proposalId);
    const [ra, rc] = await Promise.all([X.confirm1(W.owner, pa.proposalId, true), X.confirm1(W.owner2, pc.proposalId)]);
    const run = await P.hrPayrollRun.findFirst({ where: { systemId: a.id, periodKey: period } });
    const row = await adjOf(x);
    // approved before the run ⇒ bound to it · run first ⇒ the card's period no longer holds: refused, still waiting
    const good = ra.ok ? row.status === "APPROVED" && row.periodKey === period && (rc.ok ? row.runId === run?.id : row.runId === null) : row.status === "PENDING" && row.runId === null && rc.ok;
    if (!good) odd.push(`approve∥create ${i} ${JSON.stringify([ra, rc, row.status, row.periodKey, row.runId, run?.id])}`);
  }
  chk("W3", odd.length === 0, "none", odd.join(" | "));
}

// ═══ engine 1: other tax year · totals · maker ═══
async function engineOne(): Promise<void> {
  const s = await X.system("รุ่นเดิม", 1);
  for (const [k, v] of [["E1", 3_000_000], ["E2", 6_000_000]] as const) await X.profile(s, k, v);
  const lastYear = `${YEAR - 1}-12`;
  const mk = async (period: string, payDate: string) => {
    const c = await go(W.owner, s, "payrollRuns.create", { period, payDate });
    const run = await P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey: period } });
    const a = await go(W.owner2, s, "payrollRuns.approve", { runId: run?.id ?? "∅" });
    return { c, a, run };
  };
  const old = await mk(lastYear, `${lastYear}-28`);
  const FIELD = "acknowledgeOtherTaxYear";
  const no = [await ask(W.owner, s, "payrollRuns.pay", { runId: old.run.id }), await ask(W.owner, s, "payrollRuns.pay", { runId: old.run.id, [FIELD]: false })];
  const before = (await P.hrPayrollRun.findUnique({ where: { id: old.run.id } })).status;
  const yes = await go(W.owner, s, "payrollRuns.pay", { runId: old.run.id, [FIELD]: true });
  const lines = yes.card.split("\n");
  // planned pay date itself in the next tax year of the period
  const cross = NOW.slice(5, 7) === "12" ? null : await mk(`${YEAR}-12`, `${YEAR + 1}-01-05`);
  const crossNo = cross ? await ask(W.owner, s, "payrollRuns.pay", { runId: cross.run.id }) : null;
  const now = await mk(nextP(`${YEAR}-02`, -1), `${YEAR}-01-28`);
  const calm = await go(W.owner, s, "payrollRuns.pay", { runId: now.run.id });
  ck("T1", {
    refused: no.every((x) => !x.proposalId && /TAX_YEAR_ACK_REQUIRED/.test(String(x.error)) && String(x.error).includes(FIELD)) && before === "APPROVED", paid: yes.ok && (await P.hrPayrollRun.findUnique({ where: { id: old.run.id } })).status === "PAID",
    top: has(lines[1], "ข้ามปีภาษี", String(YEAR + 542), String(YEAR + 543)), ack: yes.card.includes("รับทราบแล้ว"), cross: !crossNo || /TAX_YEAR_ACK_REQUIRED/.test(String(crossNo.error)), calm: calm.ok && !calm.card.includes("ข้ามปีภาษี"),
  }, `${JSON.stringify(no)} | ${yes.note} | ${yes.card} | ${JSON.stringify(crossNo)} | ${calm.note} ${calm.card}`);
  const r = await P.hrPayrollRun.findUnique({ where: { id: old.run.id } });
  const totals = [r.totalNetSatang, r.totalGrossSatang, r.totalAddSatang, r.totalDeductSatang, r.totalSsoEmployeeSatang, r.totalSsoEmployerSatang, r.totalWhtSatang].map((v) => bahtOf(v));
  const c2 = await go(W.owner, s, "payrollRuns.create", { period: `${YEAR}-03`, payDate: `${YEAR}-03-28` });
  const run2 = await P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey: `${YEAR}-03` } });
  const self = await go(W.owner, s, "payrollRuns.approve", { runId: run2.id });
  const SELF = "คุณเป็นคนสร้างรอบนี้เองด้วย";
  ck("T2", { totals: totals.every((t) => old.c.note.includes(t)), create: c2.ok, other: old.a.ok && !old.a.card.includes(SELF) && old.a.card.includes("QC API8 owner "), self: self.ok && self.card.includes(SELF) }, `${old.c.note} | ${totals.join(",")} | ${old.a.card} | ${self.card}`);
}

const only = process.env.QC_ONLY?.split(",");
let crashed = "";
for (const part of [giveBackReal, doubleRefund, halfway, oracle, reversed, periods, drafts, guards, rest, engineOne]) {
  if (only && !only.includes(part.name)) continue;
  try {
    await part();
  } catch (e) {
    crashed += `${part.name}: ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""} `;
    console.log(`💥 ${crashed}`);
  }
}
await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE 'qc-api78-%'`).catch(() => null);
const left = await X.cleanup();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: only ? [...only] : [] });
