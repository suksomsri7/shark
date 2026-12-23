// QC — HRAPI-INT-3: the two lines that met in the release merge say the same thing — HR-HOTFIX-1223 (screen) and the gated writer / op of the HR API.
//   A = assistant/API path (runTool → a person confirms twice) · B = the REAL server action with the same person's cookie · rows compared.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-int3.mts
import { type Any, type Base, type Sev, errText, failedKeys, makeRegistry, qc4Env } from "./qc-hr-lib.mjs";
import { boot, fd, NOW, type Sys, YEAR } from "./qc-hr-api-8-lib.mjs";

const SUITE = "qc-hr-api-int3";
const CHECKS = `
P1|engine-1 run planned for last year, no acknowledgement: gated writer and screen both answer PAY_YEAR_ACK, the assistant may not even propose; run stays APPROVED, no paid event
P2|acknowledged on the card (warning first: years, tax not recomputed, PND 1 / 50 Tawi keep the planned year) and confirmed twice ⇒ PAID; acknowledgement with both dates in the history row
P3|rows of both paths equal: run, items, paid event, hr.payroll.pay history (refusal and success)
P4|same tax year: paid without a question, history row carries no acknowledgement
S1|salary form = op/gated writer step by step: absent social-security flag and tax id keep the stored value, off/on is stored, tax id set and cleared, first save without the flag = deducted
Z1|no residue
`.trim().split("\n").map((l) => { const [id, ...t] = l.split("|"); return [`I3-${id}`, "HRAPI-INT-3", "CRITICAL" as Sev, "GREEN" as Base, t.join("|")] as const; });
const { chk, finish } = makeRegistry(SUITE, "I3-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2400));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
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

let crashed = "";
for (const f of [pay, salary]) try { await f(); } catch (e) { crashed += `${f.name}: ${errText(e)} `; console.log(`💥 ${f.name}: ${(e as Error)?.stack ?? errText(e)}`); }
const left = await X.cleanup();
chk("Z1", left.length === 0, "0", left.join(" ").slice(0, 400));
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
