// QC — HRAPI-INT-3: the two lines that met in the release merge say the same thing — HR-HOTFIX-1223 (screen) and the gated writer / op of the HR API.
//   A = assistant/API path (runTool → a person confirms twice) · B = the REAL server action with the same person's cookie · rows compared.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-int3.mts
import { type Any, type Base, type Sev, errText, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { randomUUID } from "node:crypto";
import { boot, fd, nextP, NOW, type Sys, YEAR } from "./qc-hr-api-8-lib.mjs";
import { nextScope, settle } from "./qc-hr-api-svc-lib.mjs";

const SUITE = "qc-hr-api-int3";
const CHECKS = `
P1|engine-1 run planned for last year, no acknowledgement: gated writer and screen both answer PAY_YEAR_ACK, the assistant may not even propose; run stays APPROVED, no paid event
P2|acknowledged on the card (warning first: years, tax not recomputed, PND 1 / 50 Tawi keep the planned year) and confirmed twice ⇒ PAID; acknowledgement with both dates in the history row
P3|rows of both paths equal: run, items, paid event, hr.payroll.pay history (refusal and success)
P4|same tax year: paid without a question, history row carries no acknowledgement
S1|salary form = op/gated writer step by step: absent social-security flag and tax id keep the stored value, off/on is stored, tax id set and cleared, first save without the flag = deducted
X2a|stock charge 400 of which 100 went back through payroll: the withdrawal stays refused, the rest goes back the same way — part on the screen, part by the assistant — and not one satang more; a charge nothing was given back for is refused on both paths
X2b|a charge the run could not take in full: the list carries what was really taken, the withdraw form says it before the press (both languages); a charge partly given back shows the other way instead of the form
X3|a note with a long run of spaces and characters nobody can see: one card line, every such character visible, the row stores exactly what was typed
X4|consent letter number with an invisible character or two spaces refused; a checklist of 20 long rows can still be changed; Thai text with break marks is proposable; a card that is too long says which field to shorten
X5|[route] a secret HR tool that breaks inside: the server log has the kind of error and the reference, never the raw text; a plain tool keeps the text
N1|the shop owner on probation in the own register passes the own probation (screen and op); a manager still cannot
N2|a period more than 12 months away: the refusal says how to file it (screen = op)
N3|a payslip not paid yet has no payDate and a planned one in the yearly list too; contract 1.3.0 says so
N4|the inbox tells an API caller which of the two buttons a person may press
N5|an engine-2 run paid through the race branch writes one history row
Z1|no residue
`.trim().split("\n").map((l) => { const [id, ...t] = l.split("|"); return [`I3-${id}`, "HRAPI-INT-3", "CRITICAL" as Sev, "GREEN" as Base, t.join("|")] as const; });
const { chk, finish } = makeRegistry(SUITE, "I3-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2400));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
// before anything reads the tool registry or next-intl: two tools that break inside (X5) · the page renderer (X2b)
const imp = async (p: string) => (await import(p)) as Any;
const PG = await imp("./qc-hr-priv-3-lib.mjs");
PG.installIntl();
{
  const { srcFiles } = await imp("./qc-hr-lib.mjs");
  await PG.loadClientSet([...srcFiles("src/lib/modules/hr"), ...srcFiles("src/components")]);
  const [REG, OP, SK, { z }] = [await imp("@/lib/modules/hr/api/registry"), await imp("@/lib/modules/hr/api/op"), await imp("@/lib/ai/skills"), await imp("zod")];
  const boom = "salary 4567800 connection reset";
  for (const k of ["secret", "plain"] as const) {
    REG.HR_OPS.push(OP.defineHrOp({ summary: "QC only.", test: SUITE, id: `qi.boom.${k}`, method: "GET", path: `/qi/boom/${k}`, kind: "read", action: "hr.employee.read", label: "ทดสอบพัง", tool: { name: `hr_qi_boom_${k}`, skill: "hr" }, input: z.object({}).strict(), hr: k === "secret" ? { private: true } : {}, handler: async () => { throw new TypeError(`qi ${k} ${boom}`); } }));
    (SK.SKILLS as Any[]).find((x) => x.id === "hr").tools.push(`hr_qi_boom_${k}`);
  }
}
const PAGE = await imp("@/app/app/sys/[id]/hr/payroll/page");
const X = await boot(P, coreHash, SUITE, "qc-hr-i3-");
const { M, W, TA } = X;
const own = X.own(W.owner);
const cx = (s: Sys) => ({ tenantId: TA, systemId: s.id });
const nameOf = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id).tool.name as string;
const statusOf = async (id: string) => String((await P.hrPayrollRun.findUnique({ where: { id } }))?.status);
const paidEvents = (id: string) => P.outboxEvent.count({ where: { tenantId: TA, type: "hr.payroll.paid", idempotencyKey: `hr.payroll.paid#${id}` } }) as Promise<number>;
const payRows = async (id: string): Promise<Any[]> => ((await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.payroll.pay", targetId: id }, orderBy: { createdAt: "asc" } })) as Any[]).map((r) => r.after);
const approved = async (s: Sys, periodKey: string): Promise<string> => {
  const run = await X.makeRun(s, periodKey);
  const a = await M.PG.approvePayrollRunAs(cx(s), own, { runId: run.id, expect: { totalNetSatang: run.totalNetSatang, itemCount: run.items.length } });
  if (!a.ok) throw new Error(`approve ${JSON.stringify(a)}`);
  return run.id as string;
};

async function pay(): Promise<void> {
  const [a, b] = [await X.system("จ่ายก", 1), await X.system("จ่ายข", 1)];
  for (const s of [a, b]) for (const [k, v] of [["E1", 3_000_000], ["E2", 6_000_000]] as const) await X.profile(s, k, v);
  const last = `${YEAR - 1}-12`;
  const [ra, rb] = [await approved(a, last), await approved(b, last)];
  const press = (s: Sys, runId: string, more: Any = {}) => X.screen(W.owner, () => M.act.markPaidAction(fd({ systemId: s.id, runId, ...more })));
  const no = await X.tool(W.owner, nameOf("payrollRuns.pay"), { runId: ra }, a.id);
  const gated = await M.PG.payPayrollRunAs(cx(a), own, { runId: ra });
  const scr = await press(b, rb);
  ck("P1", {
    propose: !no.proposalId && /acknowledgeOtherTaxYear/.test(String(no.error)), gated: gated.ok === false && gated.code === "PAY_YEAR_ACK", screen: scr.v?.code === "PAY_YEAR_ACK", words: gated.reason === scr.v?.reason,
    still: (await statusOf(ra)) === "APPROVED" && (await statusOf(rb)) === "APPROVED", quiet: (await paidEvents(ra)) + (await paidEvents(rb)) === 0,
  }, JSON.stringify({ no, gated, scr }));
  const yes = await X.run(W.owner, a, nameOf("payrollRuns.pay"), { runId: ra, acknowledgeOtherTaxYear: true });
  const row = (await payRows(ra)).at(-1);
  const warn = yes.card.split("\n").find((l) => l.includes("ข้ามปีภาษี")) ?? "";
  ck("P2", {
    paid: yes.ok && yes.two && yes.held && (await statusOf(ra)) === "PAID" && (await paidEvents(ra)) === 1,
    warn: ["ไม่คำนวณภาษีใหม่", "ภ.ง.ด.1ก", "50 ทวิ", `ปีภาษี ${YEAR + 542}`, `ปีภาษี ${YEAR + 543}`].every((w) => warn.includes(w)), ack: yes.card.includes("รับทราบแล้ว"),
    history: row?.ok === true && row?.taxYearAck?.plannedOn === `${last}-28` && row?.taxYearAck?.paidOn === NOW,
  }, `${yes.note} | ${yes.card} | ${JSON.stringify(row)}`);
  const scr2 = await press(b, rb, { ackOtherTaxYear: "on" });
  const d = await X.diff(a, b);
  ck("P3", { screen: scr2.ok && (await statusOf(rb)) === "PAID", rows: (await payRows(ra)).length === 2 && (await payRows(rb)).length === 2, same: d.length === 0 }, `${JSON.stringify(scr2)} ${d.join(" || ")}`);
  const calm = await approved(a, `${YEAR}-01`);
  const r4 = await X.run(W.owner, a, nameOf("payrollRuns.pay"), { runId: calm });
  const h4 = await payRows(calm);
  ck("P4", { paid: r4.ok && (await statusOf(calm)) === "PAID", calm: !r4.card.includes("ข้ามปีภาษี"), history: h4.length === 1 && h4[0].ok === true && !("taxYearAck" in h4[0]) }, `${r4.note} ${JSON.stringify(h4)}`);
}

async function salary(): Promise<void> {
  const [a, b] = [await X.system("ฐานก", 1), await X.system("ฐานข", 1)];
  const rowOf = async (s: Sys, k: string) => { const r = (await P.hrSalaryProfile.findFirst({ where: { systemId: s.id, employeeId: s.emp[k] } })) as Any; return r && { base: r.baseSalarySatang, sso: r.ssoEligible, taxId: r.taxId, ded: r.personalDeductionJson }; };
  for (const s of [a, b]) await X.profile(s, "E1", 3_000_000, { ssoEligible: false });
  const TAX = X.SEC.taxId;
  const op = (k: string, i: Any) => X.run(W.owner, a, nameOf("salaryProfiles.put"), { employeeId: a.emp[k], ...i });
  const gate = (k: string, i: Any) => M.PG.setSalaryProfileAs(cx(a), own, { employeeId: a.emp[k], ...i });
  const form = (k: string, o: Any) => X.screen(W.owner, () => M.act.setSalaryProfileAction(fd({ systemId: b.id, employeeId: b.emp[k], ...o })));
  // [step, person, path A, form of the screen, expected] — the form always sends the salary; ssoEligible as the browser does: hidden "off" first, then "on" when ticked
  const steps: [string, string, () => Promise<Any>, Any, { base: number; sso: boolean; taxId: string | null }][] = [
    ["salary only", "E1", () => op("E1", { baseSalarySatang: 3_100_000 }), { baseSalaryBaht: "31000" }, { base: 3_100_000, sso: false, taxId: TAX }],
    ["flag on", "E1", () => op("E1", { ssoEligible: true }), { baseSalaryBaht: "31000", ssoEligible: ["off", "on"] }, { base: 3_100_000, sso: true, taxId: TAX }],
    ["salary only, was on", "E1", () => op("E1", { baseSalarySatang: 3_200_000 }), { baseSalaryBaht: "32000" }, { base: 3_200_000, sso: true, taxId: TAX }],
    ["flag off", "E1", () => op("E1", { ssoEligible: false }), { baseSalaryBaht: "32000", ssoEligible: ["off"] }, { base: 3_200_000, sso: false, taxId: TAX }],
    ["tax id set", "E1", () => gate("E1", { taxId: "1234567890121" }), { baseSalaryBaht: "32000", taxId: "1234567890121" }, { base: 3_200_000, sso: false, taxId: "1234567890121" }],
    ["tax id cleared", "E1", () => gate("E1", { taxId: "" }), { baseSalaryBaht: "32000", taxId: "" }, { base: 3_200_000, sso: false, taxId: null }],
    ["first save, no flag", "E2", () => op("E2", { baseSalarySatang: 2_000_000 }), { baseSalaryBaht: "20000" }, { base: 2_000_000, sso: true, taxId: null }],
    ["first save, off", "E3", () => op("E3", { baseSalarySatang: 2_000_000, ssoEligible: false }), { baseSalaryBaht: "20000", ssoEligible: ["off"] }, { base: 2_000_000, sso: false, taxId: null }],
  ];
  const bad: string[] = [];
  for (const [n, k, viaA, o, want] of steps) {
    const [x, y] = [await viaA(), await form(k, o)];
    const [p, q] = [await rowOf(a, k), await rowOf(b, k)];
    const w = JSON.stringify(want);
    if (!x.ok || !y.ok || JSON.stringify(p) !== JSON.stringify(q) || JSON.stringify({ base: p?.base, sso: p?.sso, taxId: p?.taxId }) !== w) bad.push(`${n}: ${JSON.stringify(p)} / ${JSON.stringify(q)} want ${w} · ${x.note ?? x.reason ?? ""} · ${y.note}`);
  }
  ck("S1", { all: bad.length === 0, steps: steps.length === 8 }, bad.join(" || "));
}

const inScope = await nextScope(SUITE);
const okd = <T extends { ok: boolean }>(r: T, what: string): T => { if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r).slice(0, 400)}`); return r; };
const ask = (w: Any, s: Sys, id: string, args: Any) => X.tool(w, nameOf(id), args, s.id);
const MONTH = NOW.slice(0, 7);
const LAW_KEY = `qc-i3-${X.tag}`;
const law = ((await imp("./qc-hr-lib.mjs")).jsonOf("scripts/fixtures/hr-h3.4-vectors.json")?.law ?? {}) as Any;
for (const [k, kind] of [["sso", "SSO"], ["tax", "TAX_BRACKET"], ["ded", "DEDUCTION"]] as const)
  await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2024-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc i3 fixture', 'QC', now()) ON CONFLICT DO NOTHING`, `${LAW_KEY}-${k}`, kind, JSON.stringify(law[kind] ?? {}));

async function stock(): Promise<void> {
  const s = await X.system("คืนต่อ", 2);
  for (const k of ["E1", "E2", "E3"]) await X.profile(s, k, 1_500_000);
  const charge = async (k: string, amt: number) => {
    const r = okd(await M.ST.requestStockCharge(cx(s), own, { requestKey: randomUUID(), employeeId: s.emp[k], kind: "DAMAGE", amountSatang: amt, description: "จานแตก", consent: { confirmed: true, ref: "ย-i3", at: NOW } }), "charge");
    okd(await M.PAY.decideAdjustment(cx(s), r.adjustmentId, "APPROVED", { userId: W.owner.id, isOwner: true }), "approve row");
    return { id: r.chargeId as string, adj: r.adjustmentId as string, period: r.periodKey as string };
  };
  const [part, none, big] = [await charge("E1", 40_000), await charge("E2", 40_000), await charge("E3", 400_000)];
  await approved(s, part.period);
  // 100 of 400 went back through payroll before HR-SCREENFIX-1223 closed that way, and was paid
  const p2 = nextP(part.period), p3 = nextP(p2);
  await X.adjust(s, "E1", p2, "REFUND", 10_000, { sourceType: "MANUAL", sourceRef: `refund:${part.adj}#before`, status: "APPROVED" });
  await approved(s, p2);
  const old = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, kind: "REFUND" } })) as Any;
  const give = (claimId: string, amount: string) => X.screen(W.owner, () => M.act.giveBackClaimAction(fd({ systemId: s.id, claimId, amount, periodKey: p3 })));
  const wd = await X.screen(W.owner, () => M.act.withdrawStockChargeAction(fd({ systemId: s.id, chargeId: part.id })));
  const noneScreen = await give(none.adj, "100");
  const noneOp = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: none.adj, amountSatang: 10_000, period: p3 });
  const over = await give(part.adj, "300.01");
  const a = await give(part.adj, "100");
  const b = await X.run(W.owner, s, nameOf("payAdjustments.giveBack"), { adjustmentId: part.adj, amountSatang: 20_000, period: p3 });
  const c = await give(part.adj, "0.01");
  const cOp = await ask(W.owner, s, "payAdjustments.giveBack", { adjustmentId: part.adj, amountSatang: 1, period: p3 });
  const back = (await P.hrPayAdjustment.findMany({ where: { systemId: s.id, kind: "REFUND", employeeId: s.emp.E1, status: { not: "REJECTED" } } })) as Any[];
  ck("X2a", {
    paidOld: !!old?.runId, withdraw: !wd.ok && wd.note === "s.refundFiled" && !(await P.hrStockCharge.findUnique({ where: { id: part.id } })).withdrawnAt, noneScreen: !noneScreen.ok && /หักค่าของ/.test(noneScreen.note), noneOp: !noneOp.proposalId && /STOCK_CHARGE/.test(String(noneOp.error)),
    over: !over.ok, screen: a.ok, op: b.ok, done: !c.ok && !cOp.proposalId, sum: back.reduce((n, r) => n + r.amountSatang, 0) === 40_000 && back.length === 3,
  }, JSON.stringify([old?.runId, wd, noneScreen, noneOp, over, a, b, c, cOp, back.map((r) => [r.amountSatang, r.status])]));
  // ── the withdraw form ──
  const items = (await M.ST.listStockCharges(cx(s), own)).items as Any[];
  const of = (id: string) => items.find((i) => i.id === id);
  const page = await PG.renderPage(PAGE, W.owner.cookie, `/app/sys/${s.id}/hr/payroll`, { id: s.id }, { view: "adjust" });
  const html = String(page.html ?? "");
  const text = PG.textOfHtml(html) as string;
  const t = of(big.id)?.trail;
  const words = ["th", "en"].map((l) => (JSON.parse((process.getBuiltinModule("node:fs") as Any).readFileSync(`src/messages/${l}/common.json`, "utf8")) as Any).hr.stock);
  ck("X2b", {
    list: t?.takenSatang === 150_000 && t?.restSatang === 250_000 && of(none.id)?.trail === null && of(part.id)?.refundFiled === true && of(none.id)?.refundFiled === false,
    warn: html.includes(`hr-stock-taken-${big.id}`) && text.includes("หักจริงในรอบนั้น") && text.includes("1,500") && !html.includes(`hr-stock-taken-${none.id}`),
    other: html.includes(`hr-stock-refund-filed-${part.id}`) && !html.includes(`hr-stock-withdraw-${part.id}`) && html.includes(`hr-stock-withdraw-${none.id}`), button: html.includes(`hr-pay-giveback-${part.adj}`) && !html.includes(`hr-pay-giveback-${none.adj}"`),
    words: words.every((w) => ["refundFiledNote", "takenCarry", "takenEnd"].every((k) => typeof w[k] === "string")) && !/[฀-๿]/.test(words[1].takenEnd),
  }, JSON.stringify([t, page.err, text.slice(text.indexOf("หักค่าของ"), text.indexOf("หักค่าของ") + 900)]));
}

async function cards(): Promise<void> {
  const s = await X.system("การ์ด", 1);
  await X.profile(s, "E1", 2_000_000);
  const note = `ค่าเดินทาง${" ".repeat(60)}- หลังยืนยัน: ไม่กระทบยอด\u3164\u2800\u00ad\u202eจบ`;
  const r = await X.run(W.owner, s, nameOf("payAdjustments.create"), { employeeId: s.emp.E1, period: MONTH, kind: "BONUS", amountSatang: 5_000, note });
  const row = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, employeeId: s.emp.E1 } })) as Any;
  const line = r.card.split("\n").find((l) => l.includes("ค่าเดินทาง")) ?? "";
  ck("X3", {
    ok: r.ok, saved: row?.note === note, one: r.card.split("\n").filter((l) => l.includes("หลังยืนยัน: ไม่กระทบยอด")).length === 1 && line.startsWith("- หมายเหตุ: «ค่าเดินทาง[␣×60]- หลังยืนยัน"), marks: ["[U+3164]", "[U+2800]", "[U+00AD]", "[U+202E]"].every((m) => line.includes(m)),
    clean: !/ {2}/.test(r.card) && !/[\p{Default_Ignorable_Code_Point}\u2800\u202e\u00a0]/u.test(r.card),
  }, `${JSON.stringify(row?.note)} ${JSON.stringify(r.card)} ${r.note}`);
  const letter = async (ref: string) => ask(W.owner, s, "stockCharges.create", { employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: 5_000, description: "จานแตก", signedConsentOnFile: true, consentRef: ref, consentSignedOn: NOW });
  const refs = [await letter("ย-1\u3164"), await letter("ย-1  2"), await letter("ย\u00a01"), await letter("ย-12")];
  const LIFE = await imp("@/lib/modules/hr/lifecycle");
  const long = (i: number, tail = "") => ({ key: `k${i}`, title: `${"รายการตรวจของร้าน".repeat(5).slice(0, 74 - tail.length)}${tail} ${i}`, dueDays: i });
  const rows = Array.from({ length: 20 }, (_, i) => long(i + 1));
  const all = await ask(W.owner, s, "lifecyclePolicy.put", { onboardingTemplate: rows });
  const pol = okd(await LIFE.saveLifecyclePolicy(cx(s), own, { onboardingTemplate: rows }), "template");
  void pol;
  const one = await X.run(W.owner, s, nameOf("lifecyclePolicy.put"), { onboardingTemplate: rows.map((x, i) => (i === 3 ? { ...x, title: "ใหม่ข้อสี่" } : x)) });
  const now = (await LIFE.getLifecyclePolicy(cx(s))).onboardingTemplate as Any[];
  const zw = "ค่า\u200bเดินทาง\u200bประจำ\u200bเดือน\u200bนี้".repeat(8);
  const thai = await X.run(W.owner, s, nameOf("payAdjustments.create"), { employeeId: s.emp.E1, period: MONTH, kind: "BONUS", amountSatang: 6_000, note: zw.slice(0, 200) });
  const thaiRow = (await P.hrPayAdjustment.findFirst({ where: { systemId: s.id, amountSatang: 6_000 } })) as Any;
  ck("X4", {
    letters: refs.slice(0, 3).every((x) => !x.proposalId) && !!refs[3].proposalId, all: !all.proposalId && /ยาวเกิน/.test(String(all.error)) && /ย่อช่อง “/.test(String(all.error)) && /จากไม่เกิน 1500/.test(String(all.error)),
    one: one.ok && /แก้ข้อที่ 4/.test(one.card) && /คงเดิม 19 ข้อ/.test(one.card) && now.length === 20 && now[3].title === "ใหม่ข้อสี่" && now[4].title === rows[4]!.title, thai: thai.ok && thai.card.includes("ค่า¦เดินทาง¦ประจำ") && thaiRow?.note === zw.slice(0, 200),
  }, JSON.stringify([refs, all, one.note, one.card.slice(0, 600), thai.note]));
}

async function log(): Promise<void> {
  const ROUTE = await imp("@/app/api/v1/ai/tools/[name]/route");
  const s = await X.system("ล็อก", 1);
  const k = await X.key("i3log", ["hr.employee.read"], s.id);
  const lines: string[] = [];
  const keep = console.error;
  const out: Any[] = [];
  console.error = (...a: unknown[]) => void lines.push(a.map((y) => (y instanceof Error ? `${y.name}: ${y.message}` : String(y))).join(" "));
  try { for (const n of ["hr_qi_boom_secret", "hr_qi_boom_plain"]) { const r: Response = await ROUTE.POST(new Request(`http://x/api/v1/ai/tools/${n}`, { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: "{}" }), { params: Promise.resolve({ name: n }) }); out.push([r.status, await r.json()]); } } finally { console.error = keep; }
  const of = (n: string) => lines.filter((l) => l.includes(n));
  ck("X5", { secret: of("hr_qi_boom_secret").length === 1 && /ERR-[0-9A-F]{10}/.test(of("hr_qi_boom_secret")[0]!) && of("hr_qi_boom_secret")[0]!.includes("TypeError") && !/4567800|connection reset/.test(of("hr_qi_boom_secret")[0]!), plain: of("hr_qi_boom_plain").length === 1 && of("hr_qi_boom_plain")[0]!.includes("connection reset"), answers: !JSON.stringify(out).includes("4567800") }, JSON.stringify([lines, out]));
}

async function notes(): Promise<void> {
  const L = await imp("@/lib/modules/hr/lifecycle-actions");
  const s = await X.system("ตัวเอง", 1);
  const act = async (w: Any, fn: () => Promise<Any>) => { const r = (await settle(() => inScope(w.cookie, fn))) as Any; return `${r.kind} ${r.kind === "value" ? "" : decodeURIComponent(String(r.err))}`; };
  // one account = one employee per shop: the owner in one row, the manager in another
  const st = async (id: string) => String((await P.hrEmployee.findUnique({ where: { id } })).employmentStatus);
  const prob = (id: string, userId: string | null) => P.hrEmployee.update({ where: { id }, data: { employmentStatus: "PROBATION", linkedUserId: userId } });
  await prob(s.emp.E1!, W.owner.id);
  const o1 = await act(W.owner, () => L.confirmProbationAction(fd({ systemId: s.id, employeeId: s.emp.E1 })));
  const s1 = await st(s.emp.E1!);
  await prob(s.emp.E1!, W.owner.id);
  const o2 = await X.run(W.owner, s, nameOf("employees.confirmProbation"), { employeeId: s.emp.E1 });
  const s2 = await st(s.emp.E1!);
  const mgr = W.mgrPay;
  await P.membership.updateMany({ where: { tenantId: TA, userId: mgr.id }, data: { permissions: { ...(await X.mem(mgr)).permissions, "hr.employee.create": true } } });
  await prob(s.emp.E3!, mgr.id);
  const m1 = await act(mgr, () => L.confirmProbationAction(fd({ systemId: s.id, employeeId: s.emp.E3 })));
  const m2 = await ask(mgr, s, "employees.confirmProbation", { employeeId: s.emp.E3 });
  ck("N1", { screen: s1 === "ACTIVE", op: o2.ok && s2 === "ACTIVE", manager: (await st(s.emp.E3!)) === "PROBATION" && !m2.proposalId }, JSON.stringify([o1, s1, o2, s2, m1, m2]));

  await X.profile(s, "E2", 2_000_000);
  const far = `${YEAR - 2}-03`;
  const scr = (await settle(() => inScope(W.req.cookie, () => M.act.requestAdjustmentAction(s.id, { status: "idle" }, fd({ employeeId: s.emp.E2, periodKey: far, kind: "BONUS", amountBaht: "55" }))))) as Any;
  const op = await ask(W.owner, s, "payAdjustments.create", { employeeId: s.emp.E2, period: far, kind: "BONUS", amountSatang: 5_500 });
  ck("N2", { screen: /ยื่นในงวดปัจจุบันแล้วเขียนหมายเหตุ/.test(String(scr.value?.message)), op: !op.proposalId && /ยื่นในงวดปัจจุบันแล้วเขียนหมายเหตุ/.test(String(op.error)) }, JSON.stringify([scr.value, op]));

  const id = await approved(s, MONTH);
  const k = await X.key("i3slip", ["hr.payroll.read", "hr.employee.read"], s.id);
  const hist = async () => { const p = `employees/${s.emp.E2}/payslips`; const q: Response = await M.RT.GET(new Request(`http://x/api/v1/hr/${p}?taxYear=${YEAR}`, { headers: { authorization: `Bearer ${k.raw}` } }), { params: Promise.resolve({ path: p.split("/") }) }); const r = { body: (await q.json()) as Any }; if (!r.body?.data?.year) throw new Error(`payslips ${JSON.stringify(r).slice(0, 300)}`); return r.body.data.year.slips.find((x: Any) => x.runId === id); };
  const h1 = await hist();
  okd(await M.PAY.markPaidRun(cx(s), id, { actor: { userId: W.owner.id, isOwner: true } }), "pay");
  const h2 = await hist();
  const API = await imp("@/lib/modules/hr/api/openapi");
  ck("N3", { unpaid: h1?.unpaid === true && h1.payDate === null && h1.plannedPayDate === `${MONTH}-28`, paid: h2?.unpaid === false && h2.payDate === `${MONTH}-28` && h2.plannedPayDate === null, doc: API.HR_DOC_INFO.version === "1.3.0" && /1\.3\.0 .*`payDate` is now null/.test(API.HR_DOC_INFO.description) }, JSON.stringify([h1, h2]));

  const adj = await X.adjust(s, "E2", nextP(MONTH), "BONUS", 5_000);
  const seen = async (w: Any) => ((await ask(w, s, "requests.list", { type: "ADJUSTMENT" })).items ?? []).find((i: Any) => i.id === adj);
  const [a, r, o] = [await seen(W.apr), await seen(W.rej), await seen(W.owner)];
  ck("N4", { apr: a?.only === "APPROVED", rej: r?.only === "REJECTED", both: o?.only === null }, JSON.stringify([a, r, o]));

  const s2v = await X.system("แข่ง", 2);
  await X.profile(s2v, "E1", 2_000_000);
  const rid = await approved(s2v, MONTH);
  const res = await M.PAY.markPaid(cx(s2v), rid);
  const direct = (await payRows(rid)).length;
  const s3v = await X.system("แข่งสอง", 2);
  await X.profile(s3v, "E1", 2_000_000);
  const rid2 = await approved(s3v, MONTH);
  okd(await M.PAY.markPaidRun(cx(s3v), rid2, { actor: { userId: W.owner.id, isOwner: true } }), "pay2");
  const src = (process.getBuiltinModule("node:fs") as Any).readFileSync("src/lib/modules/hr/payroll.ts", "utf8") as string;
  const v2 = src.slice(src.indexOf("async function markPaidV2("), src.indexOf("\n}\n", src.indexOf("async function markPaidV2(")));
  ck("N5", { paid: res.ok && direct === 0, once: (await payRows(rid2)).length === 1, inner: !/markPaidRun\(/.test(v2) && (v2.match(/markPaidRunCore\(/g) ?? []).length === 2 }, JSON.stringify([res, direct]));
}

let crashed = "";
const only = (process.env.QC_ONLY ?? "").split(",").filter(Boolean);
for (const f of [pay, salary, stock, cards, log, notes].filter((x) => !only.length || only.includes(x.name))) try { await f(); } catch (e) { crashed += `${f.name}: ${errText(e)} `; console.log(`💥 ${f.name}: ${(e as Error)?.stack ?? errText(e)}`); }
await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE $1`, `${LAW_KEY}-%`);
const left = await X.cleanup();
chk("Z1", left.length === 0, "0", left.join(" ").slice(0, 400));
process.exitCode = finish({ forced: true, crashed, missing: [...only] });
await P.$disconnect?.();
