// QC — HRAPI-9: bank transfer files, statutory filings, 50 Tawi and salary certificates — writes (proposal → a person confirms). Downloads = qc-hr-api-9b.
//   Every op runs through the real doors (runTool → executeProposal · REST route · MCP). "Same as the screen" = twin systems: A through the op, B through the REAL server action
//   (cookie session of the same user) — rows, figures, document numbers and file sha256 of both systems must end up equal.
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-9.mts
import { type Any, type Base, type Sev, canon, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";
import { ACCT, NID, PAYER, world } from "./qc-hr-api-9-lib.mjs";

const SUITE = "qc-hr-api-9"; // ORACLE-EDIT (HRAPI-INT-2B): C2 M2 F1 — text people typed stands in «…» on every card
const SLUG_PREFIX = "qc-hr-api9-";
const CHECKS = `
S1|C|[pure] 19 ops: 13 writes tier 3 + tool only + basis + expect + card + screen gate · 2 reads on hr.payrun.read · 4 downloads rest only on hr.files.read without a tool · two-step on file, issue, void, column preset and the two profiles
S2|C|[pure] long lists still fit the card with every reason counted · person gate truth table: OWNER · explicit read+pay with all branches · nobody else · void and profiles = OWNER
E1|C|[db] effect = the screen: every write on A (tool → confirm) and the real server action on B leave equal rows: file sha256, counts, totals, frozen certificate content, document numbers
R1|C|[rest] a key with every payroll + files scope gets 403 human_confirmation_required on all 13 writes, nothing written
G1|C|[db] MANAGER with pay view but no explicit pay, pay holder of one branch, read-only holder, plain MANAGER: cannot propose; as confirmer (demoted after proposing) refused before claim, proposal stays PENDING, nothing written · pay holder refused on void and profiles
G2|C|[db] two-step: the first press on a DESTRUCTIVE proposal does nothing · second press runs once · a third press has no second effect
G3|C|[db] own certificate: a pay holder cannot propose or confirm his own salary certificate, nor reject his own request
B1|C|[db] stale: the figures/rows on the card changed after proposing ⇒ FAILED, nothing written, no number used — every write
B2|C|[db] in the transaction: each service refuses a wrong expected digest with STALE and writes nothing
A1|C|[db] untested bank format: no acknowledgement ⇒ refused at propose; the tick removed from a stored proposal ⇒ refused at confirm; the handler itself refuses without it and runs with it (same actor, same expected figures); CSV needs none (as the screen)
P1|C|[db] shared room ⇒ private-chat refusal on all 15 tools, no proposal row
C1|C|[db] card: changing any one input field changes the card (every write, every field)
C2|C|[db] bank card tells people, total, left-out people and reasons, warnings, earlier files; filing card counts, totals, who lacks what; certificate card figures; the void reason is on the card in full; no employee account number or national id on any card · the key gets a label without money or numbers
C3|C|[db] payer account: the owner's card shows old → new number; key answer, MCP call log and audit do not
M1|C|[db] state machine as the screen: file twice = two files · certificate exists ⇒ refused with its number · void twice ⇒ refused · void then issue again = next number · bulk again ⇒ nothing to issue · decided request ⇒ refused · draft/reversed run ⇒ refused
M2|C|[db] bulk: incomplete person skipped by name and reason, result text counts them; a stopped batch says partial, never done
L1|C|[db] taxCerts.list and bankSettings.get: rows equal the database, filters, no names/amounts/numbers, account number never in the answer, wrong scope 403
N1|C|[db] run / employee / certificate / preset of another system, another shop, unknown id ⇒ same refusal, nothing written
F1|C|[db] filing-person op: exactly title, first name, last name and SSO title code — national id, address or any other field refused; only sent fields change, the address stays
D1|C|[db] audit rows: service row by the real user + op row with proposalId; no account number, national id, name or void reason in any audit or call log row · the assistant's action log keeps the first card line only (no amounts, no numbers)
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API9-${id}`, "HRAPI-9", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API9-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1400));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const HR_OPS = ((await import("@/lib/modules/hr/api/registry")) as Any).HR_OPS as Any[];
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const CARD = (await import("@/lib/modules/hr/api/statutory-card")) as Any;
const ACC = (await import("@/lib/modules/hr/api/access")) as Any;
const T = ((await import("@/lib/modules/hr/ai-rules")) as Any).HR_AI_TEXT.th;
const PRIVATE = ((await import("@/lib/modules/hr/api/tools")) as Any).HR_PRIVATE_CHAT_TH as string;
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const MINE = HR_OPS.filter((o) => o.test === SUITE);
const op = (id: string): Any => MINE.find((o) => o.id === id);
const WRITES = MINE.filter((o) => o.kind !== "read");
const TWO = ["bankFiles.create", "bankProfile.update", "filings.create", "filingProfile.update", "taxCerts.create", "taxCerts.createBulk", "taxCerts.void", "salaryCerts.create", "salaryCerts.void", "bankPresets.create"];
const ONE = ["bankPresets.delete", "salaryCerts.reject", "filingPerson.update"];
const OWNER_ONLY = ["bankProfile.update", "filingProfile.update", "taxCerts.void", "salaryCerts.void"];
const VOIDED = (id: string) => ({ voidedAt: new Date(), voidedById: id, voidReason: "qc" });
const NOT_VOIDED = { voidedAt: null, voidedById: null, voidReason: null };
const isErr = (r: Any) => typeof r?.error === "string";

function statics(): void {
  const files = ["bankFiles.download", "filings.download", "taxCerts.download", "salaryCerts.download"];
  const reads = ["bankSettings.get", "taxCerts.list"];
  ck("S1", {
    set: srt(MINE.map((o) => o.id)) === srt([...TWO, ...ONE, ...reads, ...files]),
    writes: WRITES.every((o) => o.hr.tier === 3 && o.hr.channel === "tool" && !!o.tool && o.hr.basis && o.hr.expect?.length && o.hr.card && o.hr.target && /^hr\.payroll\.(write|pay)$/.test(o.action) && canon(o.hr.personKeys) === canon(["hr.payroll.pay"])),
    two: TWO.every((i) => PROPS.DESTRUCTIVE_KINDS.has(`hr.${i}`)), one: ONE.every((i) => !PROPS.DESTRUCTIVE_KINDS.has(`hr.${i}`) && op(i).hr.risk.level === "NORMAL"),
    reads: reads.every((i) => op(i).action === "hr.payrun.read" && op(i).tool), files: files.every((i) => op(i).action === "hr.files.read" && op(i).hr.channel === "rest" && !op(i).tool && op(i).kind === "read" && op(i).rate === "report"),
    skill: MINE.filter((o) => o.tool).every((o) => o.tool.skill === "hr_payroll"),
  }, MINE.map((o) => o.id).join());
  const RPx = { "hr.payroll.read": true, "hr.payroll.pay": true };
  const who: [string, Any, boolean, boolean][] = [
    ["owner", { role: "OWNER", unitAccess: [], permissions: {}, userId: "u" }, true, true],
    ["pay*", { role: "STAFF", unitAccess: ["*"], permissions: RPx, userId: "u" }, true, false],
    ["mgr pay*", { role: "MANAGER", unitAccess: ["*"], permissions: RPx, userId: "u" }, true, false],
    ["pay1", { role: "STAFF", unitAccess: ["b1"], permissions: RPx, userId: "u" }, false, false],
    ["mgr*", { role: "MANAGER", unitAccess: ["*"], permissions: {}, userId: "u" }, false, false],
    ["mgr read*", { role: "MANAGER", unitAccess: ["*"], permissions: { "hr.payroll.read": true }, userId: "u" }, false, false],
    ["read", { role: "STAFF", unitAccess: ["*"], permissions: { "hr.payroll.read": true }, userId: "u" }, false, false],
    ["payonly", { role: "STAFF", unitAccess: ["*"], permissions: { "hr.payroll.pay": true }, userId: "u" }, false, false],
    ["key", { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: "apikey:x" }, false, false],
  ];
  const many = (causes: number, len: number) => Array.from({ length: 400 }, (_, i) => ({ cause: `เหตุ${i % causes}${"ก".repeat(30)}`, name: `ชื่อ${i}${"ข".repeat(len)}` }));
  const g = [CARD.groupedTh(many(2, 20), 320), CARD.groupedTh(many(6, 90), 320), CARD.groupedTh(many(200, 5), 300), CARD.groupedTh(many(1, 5).slice(0, 7), 320)] as string[];
  const fits = g.every((x) => Array.from(x).length <= 320) && /เหตุ1ก+ 200 คน/.test(g[0]!) && /เหตุ5ก+ 66 คน/.test(g[1]!) && /ดูครบที่หน้าเงินเดือน/.test(g[2]!) && /และอีก 1 คน/.test(g[3]!);
  const bad = [...(fits ? [] : [`groupedTh ${g.map((x) => x.slice(0, 80)).join(" | ")}`]), ...who.flatMap(([n, v, any, own]) => MINE.filter((o) => o.tool).flatMap((o) => (ACC.hrPersonCanOp(v, o) === (OWNER_ONLY.includes(o.id) ? own : any) ? [] : [`${n}/${o.id}`])))];
  chk("S2", bad.length === 0, "truth table", bad.join(" ") || "ok");
}

async function db(): Promise<void> {
  const w = await world(P, fx, tag, SUITE);
  const { A, B, W, K, SA, SB, FAR, tool, confirm, confirm1, prop, rest, screen, act, diff, frozen, fd, TA, setMem } = w;
  const PRESET = { name: "แม่แบบธนาคาร", kind: "CSV", columns: [{ field: "seq", header: "No" }, { field: "payeeName", header: "Name" }, { field: "accountNo", header: "Acc" }, { field: "amount", header: "Amt" }, { field: "const", value: "THB", header: "Cur" }], includeHeader: true, includeSummary: true, amountStyle: "SATANG", dateStyle: "DMY_BE", encoding: "TIS620" };
  const presetForm = (s: string, name: string) => fd({ systemId: s, name, kind: "CSV", f0: "seq", h0: "No", f1: "payeeName", h1: "Name", f2: "accountNo", h2: "Acc", f3: "amount", h3: "Amt", f4: "const", c4: "THB", h4: "Cur", includeHeader: "on", includeSummary: "on", amountStyle: "SATANG", dateStyle: "DMY_BE", encoding: "TIS620" });
  const presetId = async (s: string, name = PRESET.name) => (await P.hrBankExportPreset.findFirst({ where: { systemId: s, name } }))?.id as string;
  const taxId = async (s: string, employeeId: string, taxYear: number) => (await P.hrTaxCertificate.findFirst({ where: { systemId: s, employeeId, taxYear, voidedAt: null } }))?.id as string;
  const reqRow = async (S: typeof SA, e: string, purpose: string) => (await P.hrSalaryCertificate.create({ data: { tenantId: TA, systemId: S.sys, employeeId: S.E[e]!, status: "REQUESTED", purpose, requestedById: W.pay.id, requestedAt: new Date() } })).id as string;
  const salId = async (s: string, employeeId: string, purpose: string) => (await P.hrSalaryCertificate.findFirst({ where: { systemId: s, employeeId, purpose, status: "ISSUED", voidedAt: null } }))?.id as string;
  const name = (o: string) => op(o).tool.name as string;
  const run = async (who: Any, o: string, args: Any) => {
    const p = await tool(who, name(o), args);
    return p.proposalId ? { ...(await confirm(who, p.proposalId)), id: p.proposalId, card: (await prop(p.proposalId)).summary as string } : { ok: false, note: p.error as string, id: "", card: "" };
  };

  // ── E1: ลำดับเดียวกันสองฝั่ง ──
  const made: Record<string, string> = {};
  {
    const bad: string[] = [];
    const ok = (r: Any) => r.kind === "value" ? r.value?.ok === true : /bfile=|fmsg=(saved|made|issued|bulk|voided)|sc=(issued|rejected|voided)/.test(String(r.err));
    const step = async (label: string, who: Any, o: string, args: () => Promise<Any> | Any, scr: () => Promise<Any>) => {
      const r = await run(who, o, await args());
      const s = await screen(who, scr);
      made[label] = r.id;
      if (!r.ok || !ok(s)) bad.push(`${label}: tool ${r.ok} ${r.note} · screen ${s.kind} ${JSON.stringify(s.value ?? s.err).slice(0, 200)}`);
      const d = await diff();
      if (d.length) bad.push(`${label}: ${d[0]}`);
    };
    const start = await diff();
    if (start.length) bad.push(`start: ${start[0]}`);
    const S = (s: string, o: Any = {}) => fd({ systemId: s, ...o });
    const PROF = { debitBankCode: "004", debitAccountNo: ACCT.debit, companyNameEn: "QC NINE", formatsEnabled: ["KBANK_PCT"], acknowledgeUntested: true };
    await step("bankProfile", W.owner, "bankProfile.update", () => PROF, () => act.saveBankProfileAction(fd({ systemId: B, debitBankCode: "004", debitAccountNo: ACCT.debit, companyNameEn: "QC NINE", formats: ["KBANK_PCT"], ackUntested: "on" })));
    await step("bankProfile2", W.owner, "bankProfile.update", () => ({ formatsEnabled: ["KBANK_PCT", "KTB_IPAY"], acknowledgeUntested: true }), () => act.saveBankProfileAction(fd({ systemId: B, debitBankCode: "004", debitAccountNo: ACCT.debit, companyNameEn: "QC NINE", formats: ["KBANK_PCT", "KTB_IPAY"], ackUntested: "on" })));
    await step("presetTmp", W.pay, "bankPresets.create", () => ({ ...PRESET, name: "ชั่วคราว" }), () => act.saveBankPresetAction(presetForm(B, "ชั่วคราว")));
    await step("preset", W.pay, "bankPresets.create", () => PRESET, () => act.saveBankPresetAction(presetForm(B, PRESET.name)));
    await step("presetDel", W.pay, "bankPresets.delete", async () => ({ presetId: await presetId(A, "ชั่วคราว") }), async () => act.deleteBankPresetAction(S(B, { id: await presetId(B, "ชั่วคราว") })));
    await step("csv", W.pay, "bankFiles.create", () => ({ runId: SA.nov, format: "CSV" }), () => act.generateBankFileAction(S(B, { runId: SB.nov, format: "CSV", pick: "CSV:GENERIC", presetId: "GENERIC" })));
    await step("csvPreset", W.pay, "bankFiles.create", async () => ({ runId: SA.dec, format: "CSV", presetId: await presetId(A), effectiveDate: "2026-12-29" }), async () => act.generateBankFileAction(S(B, { runId: SB.dec, format: "CSV", pick: "x", presetId: await presetId(B), effectiveDate: "2026-12-29" })));
    await step("xlsx", W.owner, "bankFiles.create", () => ({ runId: SA.dec, format: "XLSX", presetId: "KTB_BUSINESS" }), () => act.generateBankFileAction(S(B, { runId: SB.dec, format: "XLSX", pick: "x", presetId: "KTB_BUSINESS" })));
    await step("kbank", W.owner, "bankFiles.create", () => ({ runId: SA.dec, format: "KBANK_PCT", effectiveDate: "2027-01-04", encoding: "ASCII", acknowledgeUntested: true }), () => act.generateBankFileAction(S(B, { runId: SB.dec, format: "KBANK_PCT", pick: "KBANK_PCT", effectiveDate: "2027-01-04", encoding: "ASCII", ack: "on" })));
    await step("filingProfile", W.owner, "filingProfile.update", () => ({ signerName: "นางสาวผู้ลงนาม ใหม่", rdFormFlag: 2 }), () => act.saveFilingProfileAction(S(B, { ...PAYER, lto: null, signerName: "นางสาวผู้ลงนาม ใหม่", rdFormFlag: "2" })));
    // หน้าจอส่งทั้งฟอร์ม (12 ช่อง) · op ส่งแค่ช่องที่แก้ ⇒ แถวต้องเท่ากัน = บ้านเลขที่เดิมยังอยู่
    await step("person", W.pay, "filingPerson.update", () => ({ employeeId: SA.E.e2, lastName: "สองใจดี", ssoPrefix: "004" }), () => act.saveFilingPersonAction(S(B, { employeeId: SB.E.e2, title: "นางสาว", firstName: "บุษบา", lastName: "สองใจดี", ssoPrefix: "004", houseNo: "99/1" })));
    await step("pnd1", W.pay, "filings.create", () => ({ kind: "PND1", period: "2026-11" }), () => act.generateFilingAction(S(B, { fk: "PND1", fp: "2026-11" })));
    await step("sso", W.pay, "filings.create", () => ({ kind: "SSO110", runId: SA.dec, encoding: "UTF8", wageMode: "ACTUAL" }), () => act.generateFilingAction(S(B, { fk: "SSO110", frun: SB.dec, encoding: "UTF8", wageMode: "ACTUAL" })));
    await step("leaver", W.pay, "taxCerts.create", () => ({ employeeId: SA.E.e5, taxYear: 2026, kind: "LEAVER" }), () => act.issueTaxCertAction(S(B, { employeeId: SB.E.e5, ty: "2026", kind: "LEAVER" })));
    await step("annual", W.pay, "taxCerts.create", () => ({ employeeId: SA.E.e2, taxYear: 2025, kind: "ANNUAL" }), () => act.issueTaxCertAction(S(B, { employeeId: SB.E.e2, ty: "2025", kind: "ANNUAL" })));
    await step("void", W.owner, "taxCerts.void", async () => ({ certId: await taxId(A, SA.E.e2!, 2025), voidReason: "ยอดผิด ออกใหม่" }), async () => act.voidTaxCertAction(S(B, { certId: await taxId(B, SB.E.e2!, 2025), reason: "ยอดผิด ออกใหม่" })));
    await step("bulk", W.pay, "taxCerts.createBulk", () => ({ taxYear: 2025 }), () => act.issueTaxCertsBulkAction(S(B, { ty: "2025" })));
    await step("pnd1a", W.owner, "filings.create", () => ({ kind: "PND1A", period: "2025", slashMode: "EXCLUDE" }), () => act.generateFilingAction(S(B, { fk: "PND1A", fp: "2025", slashMode: "EXCLUDE" })).catch((e: Any) => { throw e; }));
    await step("salDirect", W.pay, "salaryCerts.create", () => ({ employeeId: SA.E.e1, purpose: "VISA" }), () => act.issueSalaryCertAction(S(B, { employeeId: SB.E.e1, purpose: "VISA" })));
    const [ra, rb] = [await reqRow(SA, "e1", "BANK"), await reqRow(SB, "e1", "BANK")];
    await step("salRequest", W.pay, "salaryCerts.create", () => ({ requestId: ra }), () => act.issueSalaryCertAction(S(B, { requestId: rb })));
    const [qa, qb] = [await reqRow(SA, "e2", "RENTAL"), await reqRow(SB, "e2", "RENTAL")];
    await step("salReject", W.pay, "salaryCerts.reject", () => ({ certId: qa }), () => act.rejectSalaryCertAction(S(B, { requestId: qb })));
    await step("salVoid", W.owner, "salaryCerts.void", async () => ({ certId: await salId(A, SA.E.e1!, "VISA"), voidReason: "พนักงานไม่ใช้แล้ว" }), async () => act.voidSalaryCertAction(S(B, { certId: await salId(B, SB.E.e1!, "VISA"), reason: "พนักงานไม่ใช้แล้ว" })));
    const bank = (await P.hrBankFile.findMany({ where: { systemId: A }, orderBy: { createdAt: "asc" } })) as Any[];
    const certs = (await P.hrTaxCertificate.findMany({ where: { systemId: A } })) as Any[];
    ck("E1", { same: bad.length === 0, files: bank.length === 4 && bank.every((f) => /^[0-9a-f]{64}$/.test(f.sha256) && f.itemCount > 0), certs: certs.length === 6, filings: (await P.hrFilingFile.count({ where: { systemId: A } })) === 3, sal: (await P.hrSalaryCertificate.count({ where: { systemId: A, status: "ISSUED" } })) === 2 }, `${bank.length} files ${certs.length} certs · ${bad.slice(0, 4).join(" | ")}`);
  }

  // ── งานหนึ่งตัวต่อ op: args ที่เสนอได้เสมอ + การเปลี่ยนข้อมูลหลังเสนอ + ค่าอื่นของทุกช่อง ──
  type Case = { op: string; args: () => Promise<Any>; shake: () => Promise<() => Promise<unknown>>; alt: () => Promise<Any> };
  const emp = (k: string, data: Any, back: Any) => async () => {
    await P.hrEmployee.update({ where: { id: SA.E[k] }, data });
    return () => P.hrEmployee.update({ where: { id: SA.E[k] }, data: back });
  };
  const signer = (s: string) => async () => {
    const cur = (await P.hrFilingProfile.findFirst({ where: { systemId: A } })) as Any;
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { signerName: s } });
    return () => P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { signerName: cur.signerName } });
  };
  /** คำขอที่รออยู่มีได้ใบเดียวต่อคน (unique ในฐาน) — มีแล้วเปลี่ยนวัตถุประสงค์ของใบนั้น */
  const freshReq = async (e: string, purpose: string): Promise<string> => {
    const r = (await P.hrSalaryCertificate.findFirst({ where: { systemId: A, employeeId: SA.E[e], status: "REQUESTED" } })) as Any;
    if (!r) return reqRow(SA, e, purpose);
    if (r.purpose !== purpose) await P.hrSalaryCertificate.update({ where: { id: r.id }, data: { purpose } });
    return r.id;
  };
  const freshPreset = async (n: string) => (await presetId(A, n)) ?? w.must(await w.BANK.saveBankPreset(SA.ctx, w.V(W.owner), { ...PRESET, columns: [["seq", "No"]], name: n }), "preset").id;
  const CASES: Case[] = [
    { op: "bankFiles.create", args: async () => ({ runId: SA.dec, format: "CSV" }), shake: emp("e1", { bankAccountNo: "9993456789" }, { bankAccountNo: ACCT.e1 }), alt: async () => ({ format: "XLSX", presetId: "KTB_BUSINESS", effectiveDate: "2026-12-31", encoding: { value: "ASCII", $with: { format: "KBANK_PCT", acknowledgeUntested: true } }, ktbMode: "x", ktbDateEra: "x", ktbReceivingBranch: "x", acknowledgeUntested: true }) },
    { op: "bankProfile.update", args: async () => ({ debitAccountNo: ACCT.debit2 }), shake: async () => { await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { debitBranchCode: "0999" } }); return () => P.hrBankProfile.updateMany({ where: { systemId: A }, data: { debitBranchCode: null } }); }, alt: async () => ({ debitBankCode: "006", debitAccountNo: "1112223334", debitBranchCode: "0123", companyNameEn: "OTHER CO", ktbCompanyId: "KTB9", formatsEnabled: ["KBANK_PCT"], acknowledgeUntested: true }) },
    { op: "bankPresets.create", args: async () => ({ ...PRESET, name: "อีกชุด" }), shake: async () => { const id = await freshPreset("อีกชุด"); return () => P.hrBankExportPreset.deleteMany({ where: { id } }); }, alt: async () => ({ name: "ชื่ออื่น", kind: "XLSX", columns: PRESET.columns.slice(1), includeHeader: false, includeSummary: false, amountStyle: "BAHT_2DP", dateStyle: "ISO_CE", encoding: "UTF8_BOM" }) },
    { op: "bankPresets.delete", args: async () => ({ presetId: await freshPreset("รอลบ") }), shake: async () => { const id = await freshPreset("รอลบ"); await P.hrBankExportPreset.update({ where: { id }, data: { includeSummary: false } }); return () => P.hrBankExportPreset.update({ where: { id }, data: { includeSummary: true } }); }, alt: async () => ({}) },
    { op: "filings.create", args: async () => ({ kind: "PND1", period: "2026-11" }), shake: emp("e1", { nationalId: NID.e4 }, { nationalId: NID.e1 }), alt: async () => ({ kind: { value: "PND1A", $with: { period: "2025" } }, period: "2025-12", runId: { value: SA.nov, $with: { kind: "SSO110", period: undefined } }, slashMode: "EXCLUDE", encoding: { value: "UTF8", $with: { kind: "SSO110", runId: SA.nov, period: undefined } }, wageMode: { value: "ACTUAL", $with: { kind: "SSO110", runId: SA.nov, period: undefined } } }) },
    { op: "filingProfile.update", args: async () => ({ deptName: "สาขาทดสอบ" }), shake: signer("คนอื่น"), alt: async () => ({ taxId: "0105555000021", branchNo: "000001", employerName: "บริษัท อื่น จำกัด", employerAddress: "2 ถนนอื่น", deptName: "แผนกอื่น", rdUserId: "ABC123", ssoAccountNo: "1234509876", ssoBranchNo: "000002", signerName: "นายอื่น", certPrefix: "WT", rdFormFlag: 1, rdSlashMode: "EXCLUDE", ssoEncoding: "UTF8", ssoWageMode: "ACTUAL", branchType: "V", lto: true }) },
    { op: "filingPerson.update", args: async () => ({ employeeId: SA.E.e1, lastName: "หนึ่งดีมาก" }), shake: async () => { await P.hrFilingPerson.updateMany({ where: { employeeId: SA.E.e1 }, data: { houseNo: "100" } }); return () => P.hrFilingPerson.updateMany({ where: { employeeId: SA.E.e1 }, data: { houseNo: "99" } }); }, alt: async () => ({ title: "ดร.", firstName: "เอก", lastName: "อื่น", ssoPrefix: "003" }) },
    { op: "taxCerts.create", args: async () => ({ employeeId: SA.E.e5, taxYear: 2025, kind: "ANNUAL" }), shake: signer("ผู้ลงนามอื่น"), alt: async () => ({ employeeId: SA.E.e2, taxYear: { value: 2026, $with: { kind: "LEAVER" } }, kind: { value: "LEAVER", $with: { taxYear: 2026 } } }) },
    { op: "taxCerts.createBulk", args: async () => ({ taxYear: 2025 }), shake: signer("ผู้ลงนามอื่น"), alt: async () => ({ taxYear: 2024 }) },
    { op: "taxCerts.void", args: async () => ({ certId: await taxId(A, SA.E.e1!, 2025), voidReason: "เหตุผลลับมาก หนึ่ง" }), shake: async () => { const id = await taxId(A, SA.E.e1!, 2025); await P.hrTaxCertificate.update({ where: { id }, data: VOIDED(W.owner.id) }); return () => P.hrTaxCertificate.update({ where: { id }, data: NOT_VOIDED }); }, alt: async () => ({ voidReason: "เหตุผลลับมาก สอง" }) },
    { op: "salaryCerts.create", args: async () => ({ employeeId: SA.E.e4, purpose: "GENERAL" }), shake: emp("e4", { position: "หัวหน้า" }, { position: "พนักงานขาย" }), alt: async () => ({ employeeId: SA.E.e1, purpose: "OTHER", requestId: { value: await freshReq("e4", "VISA"), $with: { employeeId: undefined, purpose: undefined } } }) },
    { op: "salaryCerts.reject", args: async () => ({ certId: await freshReq("e4", "BANK") }), shake: async () => { const id = await freshReq("e4", "BANK"); await P.hrSalaryCertificate.update({ where: { id }, data: { status: "REJECTED" } }); return () => P.hrSalaryCertificate.update({ where: { id }, data: { status: "REQUESTED" } }); }, alt: async () => ({}) },
    { op: "salaryCerts.void", args: async () => ({ certId: await salId(A, SA.E.e1!, "BANK"), voidReason: "เหตุผลลับมาก หนึ่ง" }), shake: async () => { const id = await salId(A, SA.E.e1!, "BANK"); await P.hrSalaryCertificate.update({ where: { id }, data: VOIDED(W.owner.id) }); return () => P.hrSalaryCertificate.update({ where: { id }, data: NOT_VOIDED }); }, alt: async () => ({ voidReason: "เหตุผลลับมาก สอง" }) },
  ];
  // ปี 2025 ของ A: ใบของ e5 ถูกยกเลิก (ตรงกันสองฝั่ง) เพื่อให้ออกรายคน/ทั้งชุดเสนอได้อีก
  for (const S of [SA, SB]) await P.hrTaxCertificate.updateMany({ where: { systemId: S.sys, employeeId: S.E.e5, taxYear: 2025 }, data: VOIDED(W.owner.id) });

  // ── R1 ──
  {
    const s0 = await frozen(A);
    const bad: string[] = [];
    for (const c of CASES) {
      const a = await c.args();
      const o = op(c.op);
      const path = o.path.replace(/\{(\w+)\}/g, (_: string, k: string) => a[k]);
      const body = Object.fromEntries(Object.entries(a).filter(([k]) => !o.path.includes(`{${k}}`)));
      const s1 = await frozen(A);
      const r = await rest(K.full, o.method, path, body);
      if (r.code !== "403:human_confirmation_required" || !r.hint.includes(o.tool.name) || s1 !== (await frozen(A))) bad.push(`${c.op}:${r.code}`);
    }
    ck("R1", { all: bad.length === 0, scopes: ["hr.payroll.write", "hr.payroll.pay", "hr.files.read", "hr.payrun.read"].every((x) => K.full.scopes.includes(x)), n: CASES.length === WRITES.length, start: s0.length > 100 }, bad.join(" "));
  }
  // ── C1 C2 ──
  {
    const bad: string[] = [];
    const tc = { tenantId: TA, systemId: A, person: { userId: W.owner.id, role: "OWNER" }, ownChat: true, conversationId: "x" };
    const cards: Record<string, string> = {};
    for (const c of CASES) {
      const args = await c.args();
      const r = await w.BR.runHrTool(tc, name(c.op), args);
      cards[c.op] = r.summary ?? JSON.stringify(r);
      if (process.env.QC_SHOW_CARDS) console.log(`${cards[c.op]}\n`);
      const alts = await c.alt();
      if (c.op === "taxCerts.createBulk") {
        // ปี 2024 ไม่มีรอบ ⇒ ไม่มีใครให้ออก = คำปฏิเสธ (ปีอื่นอยู่ใน label ของการ์ดอยู่แล้ว)
        const g = await w.BR.runHrTool(tc, name(c.op), alts);
        if (r.mode !== "propose" || !r.summary.includes("2568") || g.mode !== "error" || !/ไม่มีพนักงาน/.test(g.error)) bad.push(`${c.op} ${JSON.stringify(g).slice(0, 200)}`);
        continue;
      }
      if (c.op === "bankFiles.create") {
        const ktb = { runId: SA.dec, format: "KTB_IPAY", acknowledgeUntested: true };
        await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { debitBankCode: "006", debitBranchCode: "0123", ktbCompanyId: "KTB9" } });
        const base = { ...ktb, ktbMode: "DIRECT", ktbDateEra: "CE", ktbReceivingBranch: "SPACES", encoding: "TIS620" };
        const g2 = await cardGaps(w.BR, tc, op(c.op), base, { format: { value: "CSV", $with: { ktbMode: undefined, ktbDateEra: undefined, ktbReceivingBranch: undefined, encoding: undefined } }, presetId: { value: "GENERIC", $with: { format: "CSV", ktbMode: undefined, ktbDateEra: undefined, ktbReceivingBranch: undefined, encoding: undefined } }, effectiveDate: "2027-02-01", encoding: "ASCII", ktbMode: { value: undefined, $with: { ktbDateEra: "BE" } }, ktbDateEra: "BE", ktbReceivingBranch: "ZEROS", acknowledgeUntested: { value: true, $with: { ktbDateEra: "BE" } } });
        bad.push(...g2.filter((x) => !/^ktbMode!/.test(x)).map((x) => `ktb ${x}`));
        await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { debitBankCode: "004", debitBranchCode: null, ktbCompanyId: null } });
        for (const k of ["ktbMode", "ktbDateEra", "ktbReceivingBranch"]) delete alts[k];
        bad.push(...(await cardGaps(w.BR, tc, op(c.op), args, alts)).filter((x) => !/^ktb\w+: ไม่มีค่าทดสอบ/.test(x)).map((x) => `${c.op} ${x}`));
        continue;
      }
      // คน/ปี/แบบอื่นที่เสนอได้ต้องยังไม่มีใบที่ใช้ได้ — พักใบเดิมไว้ชั่วคราว
      const busy = c.op === "taxCerts.create" ? ((await P.hrTaxCertificate.findMany({ where: { systemId: A, voidedAt: null }, select: { id: true } })) as Any[]).map((x) => x.id) : [];
      if (busy.length) await P.hrTaxCertificate.updateMany({ where: { id: { in: busy } }, data: VOIDED(W.owner.id) });
      bad.push(...(await cardGaps(w.BR, tc, op(c.op), args, alts)).map((x) => `${c.op} ${x}`));
      if (busy.length) await P.hrTaxCertificate.updateMany({ where: { id: { in: busy } }, data: NOT_VOIDED });
    }
    chk("C1", bad.length === 0, "every field", bad.slice(0, 6).join(" | ") || "ok");
    const kb = (await w.BR.runHrTool(tc, name("bankFiles.create"), { runId: SA.dec, format: "KBANK_PCT", acknowledgeUntested: true })).summary as string;
    const pv = await w.BANK.previewBankFile(SA.ctx, w.V(W.owner), { runId: SA.dec, format: "KBANK_PCT" });
    const nine = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 });
    const money = (n: number) => `${nine.format(n / 100)} บาท`;
    const all = Object.values(cards).join("\n") + kb;
    const byKey = await tool(K.full, name("bankFiles.create"), { runId: SA.dec, format: "CSV" });
    const cert = (await P.hrTaxCertificate.findFirst({ where: { systemId: B, employeeId: SB.E.e5, taxYear: 2025 } })) as Any;
    const sso = (await w.BR.runHrTool(tc, name("filings.create"), { kind: "SSO110", runId: SA.dec })).summary as string;
    ck("C2", {
      bank: kb.includes(`อยู่ในไฟล์ ${pv.itemCount} คน`) && kb.includes(money(pv.totalSatang)) && kb.includes(money(pv.runNetSatang)) && kb.includes(`ไม่อยู่ในไฟล์ ${pv.notIncluded.length} คน`) && pv.notIncluded.length === 3,
      why: /ไม่มีเลขบัญชีในทะเบียนพนักงาน 1 คน [\d,.]+ บาท \(«ชัยวัฒน์/.test(kb) && /ธนาคาร/.test(kb) && /ยังไม่ทดสอบกับธนาคารจริง/.test(kb), warn: /BANK|ระบบไม่รู้จักชื่อธนาคาร/.test(cards["bankFiles.create"]!), earlier: /ยังใช้ได้อยู่แล้ว 3 ไฟล์/.test(kb),
      filing: /ในไฟล์ \d+ รายการ เงินได้รวม [\d,.]+ บาท ภาษีรวม [\d,.]+ บาท/.test(cards["filings.create"]!) && /ไม่อยู่ในไฟล์ 1 รายการ: ข้อมูลไม่ครบ \(เลขประจำตัวประชาชน/.test(cards["filings.create"]!) && /ชัยวัฒน์/.test(cards["filings.create"]!), sso: /เงินสมทบรวม/.test(sso) && /ยังไม่ทดสอบกับ e-Service จริง/.test(sso),
      cert: cards["taxCerts.create"]!.includes(money(cert.contentJson.totalSatang)) && cards["taxCerts.create"]!.includes(money(cert.contentJson.totalTaxSatang)), sal: cards["salaryCerts.create"]!.includes(money(2_000_000)) && /ใช้ทั่วไป/.test(cards["salaryCerts.create"]!),
      noNumbers: ![ACCT.e1, ACCT.e2, ACCT.e4, ACCT.e5, ...Object.values(NID)].some((x) => all.includes(x)), reason: Object.entries(cards).every(([k, v]) => v.includes("เหตุผลลับมาก หนึ่ง") === /Certs\.void$/.test(k)),
      key: typeof byKey.proposalId === "string" && !/บาท|\d{6,}\b.*คน/.test(JSON.stringify(byKey.message ?? byKey.say ?? byKey)), len: [...Object.values(cards), kb].every((x) => Array.from(x).length <= 1500),
    }, `${kb}\n${cards["filings.create"]}\n${JSON.stringify(byKey).slice(0, 300)} max=${Math.max(...[...Object.values(cards), kb].map((x) => Array.from(x).length))}`);
  }
  // ── A1 ──
  {
    const no = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "KBANK_PCT" });
    const no2 = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "KBANK_PCT", acknowledgeUntested: false });
    const newFmt = await (async () => { await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { formatsEnabled: [] } }); const r = await tool(W.owner, name("bankProfile.update"), { formatsEnabled: ["KBANK_PCT"] }); await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { formatsEnabled: ["KBANK_PCT", "KTB_IPAY"] } }); return r; })();
    const s0 = await frozen(A);
    const p = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "KBANK_PCT", acknowledgeUntested: true });
    const row = await prop(p.proposalId);
    const { acknowledgeUntested: _a, ...input } = row.payload.input;
    const { acknowledgeUntested: _b, ...pay } = row.payload;
    await P.aiProposal.update({ where: { id: row.id }, data: { payload: { ...pay, input } } });
    const r = await confirm(W.owner, p.proposalId);
    const scr = await screen(W.owner, () => act.generateBankFileAction(fd({ systemId: A, runId: SA.dec, format: "KBANK_PCT", pick: "KBANK_PCT" })));
    const s1 = await frozen(A);
    // ตัว handler เอง: ผู้กระทำจริง + ยอดที่คนเห็นถูกต้อง ต่างกันแค่ช่องรับทราบ — ไม่มี = ปฏิเสธด้วยข้อความรับทราบ (ไม่ใช่โยนเพราะเหตุอื่น) · มี = สร้างไฟล์ได้
    const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
    const direct = async (acknowledgeUntested: boolean | undefined): Promise<string> => {
      const o = op("bankFiles.create");
      const inp = { format: "KBANK_PCT", ...(acknowledgeUntested === undefined ? {} : { acknowledgeUntested }) };
      const a = ACT.hrPersonActor("user", SA.ctx, await ACT.loadHrPerson(TA, W.owner.id), o);
      ACT.bindHrOp(a, o.id, await o.hr.basis({ actor: a, ctx: SA.ctx, params: { runId: SA.dec }, input: { format: "KBANK_PCT", acknowledgeUntested: true } }));
      try { return (await o.handler({ actor: a, params: { runId: SA.dec }, input: inp })).fileId ? "ran" : "?"; } catch (e) { return String((e as Any).message_th ?? errText(e)); }
    };
    const [hNone, hFalse] = [await direct(undefined), await direct(false)];
    const s2 = await frozen(A);
    const hYes = await direct(true);
    ck("A1", { none: isErr(no) && /ติ๊กรับทราบ/.test(no.error), no2: isErr(no2), enable: isErr(newFmt) && /ยังไม่ทดสอบ/.test(newFmt.error), tampered: !r.ok && /ติ๊กรับทราบ/.test(r.note), screen: /bmsg=ack/.test(String(scr.err)), direct: /ติ๊กรับทราบ/.test(hNone) && /ติ๊กรับทราบ/.test(hFalse), control: hYes === "ran", nothing: s1 === s0 && s2 === s0 }, JSON.stringify([hNone, hFalse, hYes, no, newFmt, r, scr.err]).slice(0, 700));
  }
  // ── P1 ──
  {
    const bad: string[] = [];
    const before = await P.aiProposal.count({ where: { tenantId: TA } });
    for (const o of MINE.filter((x) => x.tool)) {
      const args = o.kind === "read" ? (o.id === "taxCerts.list" ? { taxYear: 2025 } : {}) : await CASES.find((c) => c.op === o.id)!.args();
      const r = await tool(W.owner, o.tool.name, args, { room: true });
      if (r.error !== PRIVATE) bad.push(`${o.id}: ${JSON.stringify(r).slice(0, 120)}`);
    }
    ck("P1", { all: bad.length === 0, none: before === (await P.aiProposal.count({ where: { tenantId: TA } })) }, bad.slice(0, 4).join(" | "));
  }
  // ── G1 G2 ──
  {
    const bad: string[] = [];
    const roles: [string, string, string[], Any][] = [["mgrAll", "MANAGER", ["*"], {}], ["mgrRead", "MANAGER", ["*"], { "hr.payroll.read": true }], ["pay1", "MANAGER", [w.u1], { "hr.payroll.read": true, "hr.payroll.pay": true }], ["readOnly", "STAFF", ["*"], { "hr.payroll.read": true }]];
    for (const c of CASES) {
      const args = await c.args();
      const s0 = await frozen(A);
      for (const [k] of [...roles, ...(OWNER_ONLY.includes(c.op) ? [["pay", "", [], {}] as const] : [])]) if (!isErr(await tool((W as Any)[k], name(c.op), args))) bad.push(`${c.op}/${k} proposed`);
      const p = await tool(W.co, name(c.op), args);
      if (!p.proposalId) {
        bad.push(`${c.op}: ${p.error}`);
        continue;
      }
      for (const [k, role, ua, perm] of [...roles, ...(OWNER_ONLY.includes(c.op) ? [["payHolder", "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true }] as [string, string, string[], Any]] : [])]) {
        await setMem(W.co, role, ua, perm);
        const r = await confirm(W.co, p.proposalId);
        const st = (await prop(p.proposalId)).status;
        if (r.ok || st !== "PENDING" || !/สิทธิ์/.test(r.note)) bad.push(`${c.op}/${k}: ${r.ok} ${st} ${r.note}`);
      }
      await setMem(W.co, "OWNER", [], {});
      if ((await frozen(A)) !== s0) bad.push(`${c.op}: wrote`);
      await P.aiProposal.update({ where: { id: p.proposalId }, data: { status: "REJECTED" } });
    }
    const refused = await P.auditLog.count({ where: { tenantId: TA, action: "hr.ai.proposal.refused" } });
    ck("G1", { all: bad.length === 0, audit: refused >= CASES.length * 3 }, `${refused} · ${bad.slice(0, 5).join(" | ")}`);
    const n0 = await P.hrBankFile.count({ where: { systemId: A } });
    const p = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "CSV" });
    const r1 = await confirm1(W.owner, p.proposalId);
    const n1 = await P.hrBankFile.count({ where: { systemId: A } });
    const rs = await Promise.all([0, 1, 2].map(() => confirm1(W.owner, p.proposalId, true)));
    const r3 = await confirm(W.owner, p.proposalId);
    ck("G2", { first: !r1.ok && r1.needsSecondConfirm === true && n1 === n0, once: rs.filter((x: Any) => x.ok).length === 1 && (await P.hrBankFile.count({ where: { systemId: A } })) === n0 + 1, again: !r3.ok, risk: (await prop(p.proposalId)).risk === "DESTRUCTIVE", text: rs.some((x: Any) => x.ok && /สร้างไฟล์โอนแล้ว \d+ คน/.test(x.note)) }, JSON.stringify([r1, rs, r3]).slice(0, 500));
  }
  // ── G3 ──
  {
    await P.hrEmployee.update({ where: { id: SA.E.e4 }, data: { linkedUserId: W.pay.id } });
    const own = await tool(W.pay, name("salaryCerts.create"), { employeeId: SA.E.e4, purpose: "OTHER" });
    const q = await freshReq("e4", "BANK");
    const rej = await tool(W.pay, name("salaryCerts.reject"), { certId: q });
    const appr = await tool(W.pay, name("salaryCerts.create"), { requestId: q });
    const p = await tool(W.co, name("salaryCerts.create"), { employeeId: SA.E.e4, purpose: "OTHER" });
    await P.hrEmployee.update({ where: { id: SA.E.e4 }, data: { linkedUserId: W.co.id } });
    await setMem(W.co, "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true });
    const s0 = await frozen(A);
    const r = await confirm(W.co, p.proposalId);
    const st = (await prop(p.proposalId)).status;
    await setMem(W.co, "OWNER", [], {});
    await P.hrEmployee.update({ where: { id: SA.E.e4 }, data: { linkedUserId: null } });
    ck("G3", { own: isErr(own) && /ให้ตัวเองไม่ได้/.test(own.error), rej: isErr(rej), appr: isErr(appr), confirm: !r.ok && st === "PENDING", none: s0 === (await frozen(A)) }, JSON.stringify([own, rej, appr, r, st]).slice(0, 600));
    await P.aiProposal.update({ where: { id: p.proposalId }, data: { status: "REJECTED" } });
  }
  // ── B1 B2 ──
  {
    const bad: string[] = [];
    for (const c of CASES) {
      const p = await tool(c.op === "bankProfile.update" || c.op === "filingProfile.update" ? W.owner : K.full, name(c.op), await c.args());
      if (!p.proposalId) {
        bad.push(`${c.op}: ${p.error}`);
        continue;
      }
      const back = await c.shake();
      const s0 = await frozen(A);
      const r = await confirm(W.owner, p.proposalId);
      const st = (await prop(p.proposalId)).status;
      if (r.ok || st !== "FAILED" || (await frozen(A)) !== s0) bad.push(`${c.op}: ${r.ok} ${st} ${r.note} ${(await frozen(A)) === s0}`);
      await back();
    }
    // รอบถูกกลับรายการหลังเสนอ + มีไฟล์ใหม่เกิดหลังเสนอ
    const p1 = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "CSV" });
    w.must(await w.BANK.generateBankFile(SA.ctx, w.V(W.owner), { runId: SA.dec, format: "CSV" }), "file");
    const n0 = await P.hrBankFile.count({ where: { systemId: A } });
    const r1 = await confirm(W.owner, p1.proposalId);
    const p2 = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "CSV" });
    await P.hrPayrollRun.update({ where: { id: SA.dec }, data: { status: "REVERSED" } });
    const r2 = await confirm(W.owner, p2.proposalId);
    const rev = await tool(W.owner, name("bankFiles.create"), { runId: SA.dec, format: "CSV" });
    await P.hrPayrollRun.update({ where: { id: SA.dec }, data: { status: "APPROVED" } });
    ck("B1", { all: bad.length === 0, newer: !r1.ok && r1.note.includes(T.stale), reversed: !r2.ok && (await prop(p2.proposalId)).status === "FAILED", propose: isErr(rev), none: n0 === (await P.hrBankFile.count({ where: { systemId: A } })) }, `${bad.slice(0, 5).join(" | ")} ${JSON.stringify([r1, r2, rev]).slice(0, 400)}`);
    const v = w.V(W.owner);
    const s0 = await frozen(A);
    const wrong = { expectDigest: "0".repeat(64) };
    const rs = [
      await w.BANK.generateBankFile(SA.ctx, v, { runId: SA.dec, format: "CSV" }, wrong), await w.FIL.generateFiling(SA.ctx, v, { kind: "PND1", period: "2026-11" }, wrong), await w.FIL.issueTaxCertificate(SA.ctx, v, { employeeId: SA.E.e5, taxYear: 2025, kind: "ANNUAL" }, wrong),
      await w.FIL.issueTaxCertificatesBulk(SA.ctx, v, { taxYear: 2025 }, wrong), await w.SLIP.issueSalaryCertificate(SA.ctx, v, { employeeId: SA.E.e4, purpose: "GENERAL" }, wrong),
    ] as Any[];
    ck("B2", { stale: rs.every((r) => r.ok === false && r.code === "STALE"), none: s0 === (await frozen(A)) }, JSON.stringify(rs).slice(0, 500));
  }
  // ── C3 ──
  {
    const own = await tool(W.owner, name("bankProfile.update"), { debitAccountNo: ACCT.debit2 });
    const card = (await prop(own.proposalId)).summary as string;
    const m = await w.mcp(K.full, "tools/call", { name: name("bankProfile.update"), arguments: { debitAccountNo: ACCT.debit2, intent: `เปลี่ยนเป็น ${ACCT.debit2}` } });
    const logs = JSON.stringify(await P.mcpCallLog.findMany({ where: { tenantId: TA } }));
    const ok = await confirm(W.owner, m.structuredContent?.proposalId);
    const now = (await P.hrBankProfile.findFirst({ where: { systemId: A } })) as Any;
    const au = JSON.stringify(await P.auditLog.findMany({ where: { tenantId: TA } }));
    ck("C3", { card: card.includes(`${ACCT.debit} → ${ACCT.debit2}`), key: !!m.structuredContent?.proposalId && !JSON.stringify(m).includes(ACCT.debit2) && !JSON.stringify(m).includes(ACCT.debit), log: logs.includes("_masked") && !logs.includes(ACCT.debit2), ok: ok.ok && now.debitAccountNo === ACCT.debit2 && !ok.note.includes(ACCT.debit2) && now.companyNameEn === "QC NINE", audit: !au.includes(ACCT.debit2) && !au.includes(ACCT.debit) }, `${card} ${JSON.stringify(m).slice(0, 300)} ${ok.note}`);
    await P.hrBankProfile.updateMany({ where: { systemId: A }, data: { debitAccountNo: ACCT.debit } });
  }
  // ── M1 M2 ──
  {
    const gen = { runId: SA.nov, format: "CSV" };
    const nf = () => P.hrBankFile.count({ where: { systemId: A, runId: SA.nov } });
    const f0 = await nf();
    await P.hrPayrollRun.update({ where: { id: SA.nov }, data: { status: "DRAFT" } });
    const draft = [await tool(W.pay, name("bankFiles.create"), gen), await tool(W.pay, name("filings.create"), { kind: "SSO110", runId: SA.nov })];
    await P.hrPayrollRun.update({ where: { id: SA.nov }, data: { status: "PAID" } });
    const [g1, g2] = [await run(W.pay, "bankFiles.create", gen), await run(W.pay, "bankFiles.create", gen)];
    const f1 = await nf();
    const ex = await tool(W.pay, name("taxCerts.create"), { employeeId: SA.E.e1, taxYear: 2025, kind: "ANNUAL" });
    const live = (await P.hrTaxCertificate.findFirst({ where: { systemId: A, employeeId: SA.E.e1, taxYear: 2025, voidedAt: null } })) as Any;
    const v1 = await run(W.owner, "taxCerts.void", { certId: live.id, voidReason: "ทดสอบ" });
    const v2 = await tool(W.owner, name("taxCerts.void"), { certId: live.id, voidReason: "ทดสอบซ้ำ" });
    const re = await run(W.pay, "taxCerts.create", { employeeId: SA.E.e1, taxYear: 2025, kind: "ANNUAL" });
    const seqs = ((await P.hrTaxCertificate.findMany({ where: { systemId: A, taxYear: 2025 }, orderBy: { docSeq: "asc" } })) as Any[]).map((x) => x.docSeq);
    const early = await tool(W.pay, name("taxCerts.create"), { employeeId: SA.E.e1, taxYear: 2026, kind: "ANNUAL" });
    const notLeft = await tool(W.pay, name("taxCerts.create"), { employeeId: SA.E.e1, taxYear: 2026, kind: "LEAVER" });
    const card = (await tool(W.pay, name("taxCerts.createBulk"), { taxYear: 2025 })) as Any;
    const bulkCard = (await prop(card.proposalId)).summary as string;
    const bulk = await confirm(W.pay, card.proposalId);
    const again = await tool(W.pay, name("taxCerts.createBulk"), { taxYear: 2025 });
    const q = await freshReq("e4", "RENTAL");
    const rj = await run(W.pay, "salaryCerts.reject", { certId: q });
    const rj2 = await tool(W.pay, name("salaryCerts.reject"), { certId: q });
    const s1 = await run(W.pay, "salaryCerts.create", { employeeId: SA.E.e4, purpose: "GENERAL" });
    const nSal = await P.hrSalaryCertificate.count({ where: { systemId: A } });
    const s2 = await run(W.pay, "salaryCerts.create", { employeeId: SA.E.e4, purpose: "GENERAL" });
    ck("M1", {
      draft: draft.every((x) => isErr(x) && /code=STATUS/.test(x.error)), twice: g1.ok && g2.ok && f1 === f0 + 2, exists: isErr(ex) && /CERT_EXISTS/.test(ex.error) && /เลขที่ HR/.test(ex.error), void: v1.ok && isErr(v2) && /ยกเลิกแล้ว/.test(v2.error), again: re.ok && re.note.includes(`HR50-2025-${String(seqs[seqs.length - 1]).padStart(4, "0")}`) && new Set(seqs).size === seqs.length,
      early: isErr(early) && isErr(notLeft), bulk: bulk.ok && isErr(again) && /ไม่มีพนักงานที่ออกใบให้ได้/.test(again.error), reject: rj.ok && isErr(rj2) && /ไม่อยู่ในสถานะรอดำเนินการ/.test(rj2.error), sal: s1.ok && s2.ok && /มีใบเดิมที่ใช้ได้อยู่แล้ว/.test(s2.card) && (await P.hrSalaryCertificate.count({ where: { systemId: A } })) === nSal,
    }, JSON.stringify([g1.note, ex, v1.note, v2, re.note, seqs, early, notLeft, bulk, again, rj.note, rj2, s1.note, s2.note, s2.card]).slice(0, 1200));
    const S = (await import("@/lib/modules/hr/api/serialize-statutory")) as Any;
    const partial = op("taxCerts.createBulk").hr.doneTh(S.serializeBulk({ ok: true, issued: [{ employeeId: "a", certId: "b", docNo: "c" }], skipped: [], notPaid: [], stopped: { code: "PROFILE", reason: "ข้อมูลผู้จ่ายเงินยังไม่ครบ" } }));
    ck("M2", { card: /จะออก 1 ใบ/.test(bulkCard) && /ข้อมูลไม่ครบ \(เลขประจำตัวประชาชน[^)]*\) 1 คน \(«ชัยวัฒน์/.test(bulkCard) && /มีใบที่ใช้ได้อยู่แล้ว 3 คน/.test(bulkCard) && /ทีละคน/.test(bulkCard), result: /ออกหนังสือรับรองแล้ว 1 ใบ · ข้าม 4 คน/.test(bulk.note) && /ข้อมูลไม่ครบ 1/.test(bulk.note), partial: /^ทำได้บางส่วน/.test(partial) && /หยุดกลางทาง/.test(partial) && !/แล้ว 1 ใบ$/.test(partial) }, `${bulkCard} · ${bulk.note} · ${partial}`);
  }
  // ── L1 ──
  {
    const db25 = (await P.hrTaxCertificate.findMany({ where: { systemId: A, taxYear: 2025 }, orderBy: [{ docSeq: "asc" }, { id: "asc" }] })) as Any[];
    const l = await rest(K.full, "GET", "/payroll/tax-certs?taxYear=2025");
    const lv = await rest(K.full, "GET", `/payroll/tax-certs?taxYear=2025&status=VOIDED&employeeId=${SA.E.e1}`);
    const cut = await rest(K.full, "GET", "/payroll/tax-certs?taxYear=2025&limit=2");
    const lt = await tool(W.pay, name("taxCerts.list"), { taxYear: 2025 });
    const bs = await rest(K.full, "GET", "/payroll/bank-settings");
    const bt = await tool(W.owner, name("bankSettings.get"), {});
    const low = await w.mkKey("payread", w.bundle("hr-payroll-read"));
    const no = [await rest(low, "GET", "/payroll/tax-certs?taxYear=2025"), await rest(low, "GET", "/payroll/bank-settings")];
    const rows = l.body.data as Any[];
    ck("L1", {
      rows: canon(rows.map((r) => [r.certId, r.employeeId, r.taxYear, r.kind, r.status, r.issuedAt, r.voidedAt])) === canon(db25.map((r) => [r.id, r.employeeId, r.taxYear, r.kind, r.voidedAt ? "VOIDED" : "VALID", r.issuedAt.toISOString(), r.voidedAt?.toISOString() ?? null])),
      keys: rows.every((r) => srt(Object.keys(r)) === srt(["certId", "employeeId", "taxYear", "kind", "status", "outdated", "issuedAt", "voidedAt"])), filter: lv.body.data.length === db25.filter((r) => r.employeeId === SA.E.e1 && r.voidedAt).length && lv.body.data.length > 0,
      cut: cut.body.data.length === 2 && cut.body.truncated === true && cut.body.total === db25.length, tool: canon(lt.rows) === canon(rows), bank: bs.st === 200 && bs.body.data.payerAccountSet === true && bs.body.data.presets.some((p: Any) => p.presetId && p.name === PRESET.name && p.columns.length === 5 && p.columns[4].value === "THB"), bankTool: bt.presets?.length === bs.body.data.presets.length,
      noAcct: ![l, bs].some((r) => r.raw.includes(ACCT.debit) || r.raw.includes(PAYER.taxId)) && !JSON.stringify(bt).includes(ACCT.debit) && !/•••/.test(bs.raw), scope: no.every((r) => r.code === "403:scope_missing"),
    }, `${l.raw.slice(0, 300)} ${bs.raw.slice(0, 400)} ${no.map((r) => r.code)}`);
  }
  // ── N1 F1 ──
  {
    const bad: string[] = [];
    const s0 = await frozen(A);
    const far: Any[] = [];
    for (const f of [FAR.x, FAR.y]) {
      const v = w.V(f.owner);
      const cert = w.must(await w.FIL.issueTaxCertificate(f.ctx, v, { employeeId: f.E.e1, taxYear: 2025, kind: "ANNUAL" }), "far cert").certId;
      const sal = w.must(await w.SLIP.issueSalaryCertificate(f.ctx, v, { employeeId: f.E.e1, purpose: "BANK" }), "far sal").certId;
      const preset = w.must(await w.BANK.saveBankPreset(f.ctx, v, { ...PRESET, columns: [["seq", "No"]] }), "far preset").id;
      far.push({ run: f.run, emp: f.E.e1, cert, sal, preset });
    }
    far.push({ run: "nope123", emp: "nope123", cert: "nope123", sal: "nope123", preset: "nope123" });
    const mkArgs: [string, (f: Any) => Any][] = [["bankFiles.create", (f) => ({ runId: f.run, format: "CSV" })], ["bankFiles.create", (f) => ({ runId: SA.nov, format: "CSV", presetId: f.preset })], ["bankPresets.delete", (f) => ({ presetId: f.preset })], ["filings.create", (f) => ({ kind: "SSO110", runId: f.run })], ["filingPerson.update", (f) => ({ employeeId: f.emp, lastName: "ไม่ใช่ของเรา" })], ["taxCerts.create", (f) => ({ employeeId: f.emp, taxYear: 2025, kind: "ANNUAL" })], ["taxCerts.void", (f) => ({ certId: f.cert, voidReason: "ไม่ใช่ของเรา" })], ["salaryCerts.create", (f) => ({ employeeId: f.emp, purpose: "BANK" })], ["salaryCerts.create", (f) => ({ requestId: f.sal })], ["salaryCerts.reject", (f) => ({ certId: f.sal })], ["salaryCerts.void", (f) => ({ certId: f.sal, voidReason: "ไม่ใช่ของเรา" })]];
    for (const [o, a] of mkArgs) {
      const rs = [] as string[];
      for (const f of far) rs.push(canon(await tool(W.owner, name(o), a(f))));
      if (new Set(rs).size !== 1 || !isErr(JSON.parse(rs[0]!))) bad.push(`${o}: ${[...new Set(rs)].join(" / ").slice(0, 200)}`);
    }
    ck("N1", { all: bad.length === 0, none: s0 === (await frozen(A)) }, bad.slice(0, 4).join(" | "));
    const list = ((await w.mcp(K.full, "tools/list")).tools ?? []) as Any[];
    const fp = op("filingPerson.update");
    const rowOf = () => P.hrFilingPerson.findFirst({ where: { employeeId: SA.E.e4 } }) as Promise<Any>;
    const strange = [];
    for (const x of [{ nationalId: NID.e2 }, { houseNo: "1" }, { building: "ก" }, { street: "ถนน" }, { postcode: "10400" }, { address: "x" }]) strange.push(await tool(W.owner, name("filingPerson.update"), { employeeId: SA.E.e4, lastName: "ใหม่", ...x }));
    const empty = await tool(W.owner, name("filingPerson.update"), { employeeId: SA.E.e4 });
    const r0 = await rowOf();
    const done = await run(W.pay, "filingPerson.update", { employeeId: SA.E.e4, title: null, lastName: "สี่ทิศใหม่" });
    const r1 = await rowOf();
    await P.hrFilingPerson.deleteMany({ where: { employeeId: SA.E.e4 } });
    const fresh = await run(W.pay, "filingPerson.update", { employeeId: SA.E.e4, firstName: "ดำรง" });
    const r2 = await rowOf();
    await P.hrFilingPerson.updateMany({ where: { employeeId: SA.E.e4 }, data: { title: r0.title, firstName: r0.firstName, lastName: r0.lastName, houseNo: r0.houseNo } });
    const same = ["firstName", "ssoPrefix", "building", "room", "floor", "village", "houseNo", "moo", "soi", "street"].every((k) => r0[k] === r1[k]) && r0.houseNo === "99/1";
    ck("F1", { shape: srt(Object.keys(fp.input.shape)) === srt(["title", "firstName", "lastName", "ssoPrefix"]) && fp.hr.private === true, strange: strange.every(isErr), empty: isErr(empty), card: /นามสกุล: «สี่ทิศ» → «สี่ทิศใหม่»/.test(done.card) && /คำนำหน้าชื่อ: «นาย» → ไม่มี/.test(done.card), done: done.ok && r1.title === null && r1.lastName === "สี่ทิศใหม่", merged: same, fresh: fresh.ok && r2?.firstName === "ดำรง" && r2.lastName === null, idCount: HR_OPS.filter((o) => /filingPerson|filing-(person|people)/.test(`${o.id} ${o.path}`)).length === 1, mine: MINE.filter((o) => o.tool).every((o) => list.some((t) => t.name === o.tool.name)) }, `${list.length} tools ${JSON.stringify([done, r1, fresh.note, strange.map((x) => x.error)]).slice(0, 700)}`);
  }
  // ── D1 ──
  {
    const au = (await P.auditLog.findMany({ where: { tenantId: TA } })) as Any[];
    const by = (a: string) => au.filter((r) => r.action === a);
    const pairs: [string, string][] = [["hr.bankfile.generate", "bankFiles.create"], ["hr.bankfile.profile", "bankProfile.update"], ["hr.bankfile.preset", "bankPresets.create"], ["hr.filing.generate", "filings.create"], ["hr.filing.profile", "filingProfile.update"], ["hr.filing.person", "filingPerson.update"], ["hr.taxcert.issue", "taxCerts.create"], ["hr.taxcert.void", "taxCerts.void"], ["hr.salarycert.issue", "salaryCerts.create"], ["hr.salarycert.reject", "salaryCerts.reject"], ["hr.salarycert.void", "salaryCerts.void"]];
    const miss = pairs.filter(([s, o]) => !by(s).some((r) => r.actorType === "USER" && !String(r.actorId).startsWith("apikey")) || !by(`hr.api.${o}`).some((r) => r.after?.proposalId && r.actorType === "USER"));
    const text = JSON.stringify(au) + JSON.stringify(await P.mcpCallLog.findMany({ where: { tenantId: TA } }));
    const secrets = [...Object.values(ACCT), ...Object.values(NID), PAYER.taxId, PAYER.ssoAccountNo, "EKACHAI", "ลับมาก", "ยอดผิด ออกใหม่", "พนักงานไม่ใช้แล้ว", "สองใจดี", `เอกชัย ${tag}`];
    const done = (await P.aiActionLog.findMany({ where: { tenantId: TA } })) as Any[];
    ck("D1", { action: done.length > 15 && done.every((r) => !/บาท|\d{10,}|\n/.test(r.summary)) && done.some((r) => r.kind === "hr.bankProfile.update"), pairs: miss.length === 0, clean: !secrets.some((s) => text.includes(s)), thirteen: !/(?<![\d-])\d{13}(?!\d)/.test(text.replace(/"\d{4}-\d{2}-\d{2}T[^"]*"/g, "")) }, `${miss.join()} ${secrets.filter((s) => text.includes(s))} ${text.match(/.{40}(?<![\d-])\d{13}(?!\d).{20}/)?.[0] ?? ""}`);
  }
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const ids = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of ids) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
