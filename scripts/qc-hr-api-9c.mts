// QC — HRAPI-9-FIX: money on the confirmation cards (column presets, left-out people, defaults, paid runs), honest partial results of bulk 50 Tawi, name-free refusals for
//   keys, partial updates that keep concurrent changes, engine 2 runs. Same doors as qc-hr-api-9 (runTool → executeProposal · MCP · REST).
//   Mid-batch stops are REAL: the test holds the advisory lock of the second person (first one is already issued), then changes the data or cancels the waiting backend.
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-9c.mts
import { mock } from "node:test";
import { type Any, type Base, type Sev, canon, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, rd, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { ACCT, NID, PAYER, world } from "./qc-hr-api-9-lib.mjs";

const SUITE = "qc-hr-api-9c"; // ORACLE-EDIT (HRAPI-INT-2B): P1 P2 — column titles and constants stand in «…» instead of "…" (one mark for typed text on every card)
const SLUG_PREFIX = "qc-hr-api9c-";
const CHECKS = `
P1|C|[db] column preset with a constant in the account column, without an amount column, or with the employee code under an account header: two-step, and the card lists every column, the amount unit and a money warning
P2|C|[db] bank file made with a shop preset: the card shows all columns, the amount unit and the same warnings; columns that do not fit refuse the proposal instead of being cut; built-in presets unchanged
P3|C|[db] ORACLE-EDIT (HRAPI-FINAL-FIX · L4): characters such as _ * # " and double spaces in preset name, header and constant stand on the card exactly as saved, also for a preset made on the screen
L1|C|[db] left-out money: bank card total and per-reason baht equal the preview; filing cards (PND1, SSO110) state income/tax and wage/contribution of people dropped for missing fields
R1|C|[db] resolved values: KTB mode, date era, branch, encoding and the payer account ending are on the card when not sent; filing slash mode, encoding and wage mode too; unpaid run and "/" warnings are on the filing card, money first
R2|C|[db] paid run ⇒ warning that money may be paid twice, approved run ⇒ none; expired files are not counted
R3|C|[db] warnings are part of what was confirmed: transfer date today, confirmed after midnight ⇒ FAILED as changed, no file · duplicate account is the first warning on a crowded card
B1|C|[db] bulk stopped by a refusal after the first person (payer changed meanwhile): proposal EXECUTED with "partial", counts of issued and not issued; proposing again issues the rest, no duplicate or lost number
B2|C|[db] bulk stopped by a thrown database error after the first person: same partial result, never FAILED; service result names who was and was not issued; the screen action reports a stop, not success
B3|C|[db] bulk: thrown error before anyone is issued ⇒ FAILED, nothing issued, no number used
B4|C|[db] bulk cap: 203 people ⇒ card "200 of 203", 200 issued, text tells how to continue; the second confirmation issues 3; the screen call has no cap
B5|C|[db] the same person issued at the same moment by the single and the bulk op ⇒ one certificate, one number
K1|C|[db] key with only hr.payroll.write (or only hr.payroll.pay): refusals of filings, bulk 50 Tawi and bank file have counts and reasons but no employee name; a key that may read employees gets the names
O1|C|[db] profile updates write only the fields sent: a screen save committed while the confirmation waits ⇒ STALE and that save survives; same for the filing person; first row created meanwhile ⇒ no overwrite
O2|C|[db] tax id with a wrong check digit is refused when proposing, no proposal row
E2|C|[db] engine 2 run made by the services (create → approve → pay): approved but not finalized ⇒ refused by bank file and SSO110; finalized ⇒ bank file, PND1, SSO110, leaver 50 Tawi and salary certificate through the ops equal the stored v2 figures; downloads match
N1|C|[pure] contentBase64 is a blocked output name; declaring it on an op with a tool or another scope does not load; ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the reason of voiding a certificate stays on a private card (every typed text of every op is shown in full now, no per-op list)
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API9C-${id}`, "HRAPI-9-FIX", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API9C-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const HR_OPS = ((await import("@/lib/modules/hr/api/registry")) as Any).HR_OPS as Any[];
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const op = (id: string): Any => HR_OPS.find((o) => o.id === id);
const nm = (id: string) => op(id).tool.name as string;
const isErr = (r: Any) => typeof r?.error === "string";
const money = (n: number) => `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 100)} บาท`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LAW_KEY = `${SLUG}-law`;

async function pure(): Promise<void> {
  const OUT = (await import("@/lib/modules/hr/api/output")) as Any;
  const OP = (await import("@/lib/modules/hr/api/op")) as Any;
  const file = { id: "x.y", method: "GET", path: "/x", kind: "read", action: "hr.files.read", hr: { channel: "rest", exposes: ["contentBase64"] } };
  const bad = (o: Any) => String(OP.hrDeclarationProblem(o));
  const v = op("taxCerts.void");
  ck("N1", {
    blocked: OUT.isBlockedKey("contentBase64") && !OUT.isBlockedKey("contentBase64", ["contentBase64"]), cut: canon(OUT.stripBlocked({ a: { contentBase64: "x", b: 1 } })) === canon({ a: { b: 1 } }),
    ok: OP.hrDeclarationProblem(file) === null, tool: /contentBase64/.test(bad({ ...file, tool: { name: "hr_x_get" }, hr: { channel: "rest+tool", personKeys: ["hr.payroll.pay"], exposes: ["contentBase64"] } })), scope: /contentBase64/.test(bad({ ...file, action: "hr.payrun.read" })),
    four: srt(HR_OPS.filter((o) => o.hr.exposes?.includes("contentBase64")).map((o) => o.id)) === srt(["bankFiles.download", "filings.download", "taxCerts.download", "salaryCerts.download"]),
    shows: op("salaryCerts.void").hr.private === true && v.hr.private === true && OP.hrDeclarationProblem(v) === null,
  }, bad(file));
}

async function db(): Promise<void> {
  const w = await world(P, fx, tag, SUITE);
  const { A, B, X, W, V, SA, SB, FAR, tool, confirm, confirm1, prop, frozen, TA, must, mkKey, rest } = w;
  const ctx = SA.ctx;
  const own = V(W.owner);
  const tcO = { tenantId: TA, systemId: A, person: { userId: W.owner.id, role: "OWNER" }, ownChat: true, conversationId: "x" };
  /** การ์ดเต็มโดยไม่เขียนแถวข้อเสนอ */
  const card = async (o: string, args: Any, tc: Any = tcO): Promise<string> => {
    const r = await w.BR.runHrTool(tc, nm(o), args);
    return r.mode === "propose" ? r.summary : `!${r.error}`;
  };
  const COLS = [{ field: "seq", header: "No" }, { field: "payeeName", header: "Name" }, { field: "accountNo", header: "Account" }, { field: "amount", header: "Amount" }];
  const PRE = { kind: "CSV", includeHeader: true, includeSummary: false, amountStyle: "BAHT_2DP", dateStyle: "ISO_CE", encoding: "UTF8_BOM" };
  const save = async (name: string, columns: [string, string][], o: Any = {}) => must(await w.BANK.saveBankPreset(ctx, own, { ...PRE, ...o, name, columns }), `preset ${name}`).id as string;

  // ── P1 P2 P3 ──
  {
    const evil = { ...PRE, name: "SCB", columns: [COLS[0], COLS[1], { field: "const", value: "987-654-3210", header: "เลขที่บัญชี" }, COLS[3]] };
    const c1 = await card("bankPresets.create", evil);
    const c2 = await card("bankPresets.create", { ...PRE, amountStyle: "SATANG", name: "ไม่มียอด", columns: [COLS[1], COLS[2]] });
    const c3 = await card("bankPresets.create", { ...PRE, name: "รหัสแทนบัญชี", columns: [COLS[1], { field: "employeeCode", header: "Account No." }, COLS[3]] });
    const c4 = await card("bankPresets.create", { ...PRE, name: "ปกติ", columns: [...COLS, { field: "const", value: "THB", header: "Cur" }] });
    const p = await tool(W.pay, nm("bankPresets.create"), evil);
    const r1 = await confirm1(W.pay, p.proposalId);
    const n1 = await P.hrBankExportPreset.count({ where: { systemId: A, name: "SCB" } });
    const r2 = await confirm1(W.pay, p.proposalId, true);
    ck("P1", {
      cols: /1\. «No» = ลำดับ/.test(c1) && /3\. «เลขที่บัญชี» = ค่าคงที่ «987-654-3210»/.test(c1) && /4\. «Amount» = /.test(c1), acct: /ไม่มีคอลัมน์เลขบัญชี/.test(c1) && /ดูเหมือนเลขบัญชี/.test(c1) && c1.includes("987-654-3210"), noAmount: /ไม่มีคอลัมน์จำนวนเงิน/.test(c2) && !/ไม่มีคอลัมน์เลขบัญชี/.test(c2),
      unit: /หน่วยสตางค์/.test(c2) && /หน่วยบาท/.test(c1), code: /ไม่มีคอลัมน์เลขบัญชี/.test(c3), clean: !/คำเตือนเรื่องเงิน/.test(c4) && !c4.startsWith("!"), two: PROPS.DESTRUCTIVE_KINDS.has("hr.bankPresets.create") && !r1.ok && r1.needsSecondConfirm === true && n1 === 0 && r2.ok,
    }, `${c1}\n${c2}\n${c3}\n${c4} ${JSON.stringify([r1, r2])}`);

    const evilId = (await P.hrBankExportPreset.findFirst({ where: { systemId: A, name: "SCB" } })).id as string;
    const f1 = await card("bankFiles.create", { runId: SA.dec, format: "CSV", presetId: evilId });
    const satId = await save("สตางค์", [["payeeName", "Name"], ["accountNo", "Acc"]], { amountStyle: "SATANG" });
    const f2 = await card("bankFiles.create", { runId: SA.dec, format: "XLSX", presetId: satId });
    const longId = await save("ยาวมาก", Array.from({ length: 30 }, (_, i) => [i === 0 ? "accountNo" : i === 1 ? "amount" : "blank", `${i}${"ก".repeat(55)}`] as [string, string]));
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const f3 = await tool(W.owner, nm("bankFiles.create"), { runId: SA.dec, format: "CSV", presetId: longId });
    const f4 = await card("bankFiles.create", { runId: SA.dec, format: "CSV" });
    // แม่แบบจริง 15 ช่อง + คนไม่อยู่ในไฟล์/คำเตือนครบ ต้องยังเสนอได้ (ลดชื่อคน ไม่ลดคอลัมน์)
    const { BANK_PRESETS } = (await import("@/lib/modules/hr/bank-files/generic")) as Any;
    const wideId = await save("สิบห้าช่อง", BANK_PRESETS.KTB_BUSINESS.columns);
    const f5 = await card("bankFiles.create", { runId: SA.dec, format: "CSV", presetId: wideId });
    ck("P2", {
      evil: /3\. «เลขที่บัญชี» = ค่าคงที่ «987-654-3210»/.test(f1) && /ดูเหมือนเลขบัญชี/.test(f1) && /ไม่มีคอลัมน์เลขบัญชี/.test(f1) && /หน่วยบาท/.test(f1), sat: /หน่วยสตางค์/.test(f2) && /ไม่มีคอลัมน์จำนวนเงิน/.test(f2), refuse: isErr(f3) && /ยาวเกิน/.test(f3.error) && n0 === (await P.aiProposal.count({ where: { tenantId: TA } })),
      builtin: !/คอลัมน์ในไฟล์/.test(f4) && !f4.startsWith("!"), wide: /คอลัมน์ในไฟล์ 15 ช่อง/.test(f5) && /15\. «Amount»/.test(f5) && /ไม่อยู่ในไฟล์ \d+ คน/.test(f5) && Array.from(f5).length <= 1500,
    }, `${f1}\n${f2}\n${JSON.stringify(f3)}\n${f5} len=${Array.from(f5).length}`);

    const refused: string[] = [];
    for (const [n, h, v] of [["ชื่อ_ลับ", "A", "B"], ["ok1", "Acc_No", "B"], ["ok2", "A", "x*y"], ["ok3", "A  B", "C"], ["ok4", 'a"b', "C"], ["ok5", "A", "#1"]]) {
      const c = await card("bankPresets.create", { ...PRE, name: n, columns: [...COLS, { field: "const", value: v, header: h }] });
      // ORACLE-EDIT (HRAPI-FINAL-FIX · L4): these characters stand on the card exactly as they are saved — nothing to refuse
      if (![n, h, v].every((x) => c.includes(`«${x.replace("  ", "[␣×2]")}»`))) /* ORACLE-EDIT (HRAPI-INT-3 X3): two spaces are shown as such */ refused.push(`${n}/${h}/${v}: ${c.slice(0, 220)}`);
    }
    const oldId = await save("จากหน้าจอ", [["accountNo", "Acc_No"], ["amount", "Amt"], ["const:A#1", "K"]]);
    const f6 = await card("bankFiles.create", { runId: SA.dec, format: "CSV", presetId: oldId });
    ck("P3", { refused: refused.length === 0, marked: f6.includes("«Acc_No»") && f6.includes("«A#1»") }, `${refused.join(" | ")} ${f6}`);
    await P.hrBankExportPreset.deleteMany({ where: { systemId: A } });
  }
  // ── L1 R1 R2 R3 ──
  {
    const TX = ((await import("@/lib/modules/hr/bank-files/codes")) as Any).BANK_TEXT.reasons as Record<string, string>;
    const pv = await w.BANK.previewBankFile(ctx, own, { runId: SA.dec, format: "CSV" });
    await P.hrBankProfile.create({ data: { tenantId: TA, systemId: A, debitBankCode: "006", debitAccountNo: ACCT.debit, debitBranchCode: "0123", companyNameEn: "QC", ktbCompanyId: "KTB9", formatsEnabled: ["KBANK_PCT", "KTB_IPAY"] } });
    const pk = await w.BANK.previewBankFile(ctx, own, { runId: SA.dec, format: "KBANK_PCT" });
    void pv;
    const ktb = await card("bankFiles.create", { runId: SA.dec, format: "KTB_IPAY", acknowledgeUntested: true });
    const pt = await w.BANK.previewBankFile(ctx, own, { runId: SA.dec, format: "KTB_IPAY" });
    const by = new Map<string, { n: number; s: number }>();
    for (const x of pt.notIncluded as Any[]) by.set(x.cause, { n: (by.get(x.cause)?.n ?? 0) + 1, s: (by.get(x.cause)?.s ?? 0) + x.netSatang });
    const total = (pt.notIncluded as Any[]).reduce((a, x) => a + x.netSatang, 0);
    // คนที่มีภาษีจริงถูกตัดออกเพราะข้อมูลไม่ครบ
    await P.hrEmployee.update({ where: { id: SA.E.e1 }, data: { nationalId: null } });
    const pf = await w.FIL.previewFiling(ctx, own, { kind: "PND1", period: "2026-11" });
    const ps = await w.FIL.previewFiling(ctx, own, { kind: "SSO110", runId: SA.dec });
    const [cf, cs] = [await card("filings.create", { kind: "PND1", period: "2026-11" }), await card("filings.create", { kind: "SSO110", runId: SA.dec })];
    await P.hrEmployee.update({ where: { id: SA.E.e1 }, data: { nationalId: NID.e1 } });
    const lost = (q: Any) => (q.notIncluded as Any[]).filter((x) => x.cause === "INCOMPLETE").reduce((a, x) => [a[0]! + 1, a[1]! + x.amountSatang, a[2]! + x.taxSatang], [0, 0, 0]) as number[];
    const [lf, ls] = [lost(pf), lost(ps)];
    ck("L1", {
      sane: total > 0 && by.size >= 2 && total + pt.totalSatang === pt.runNetSatang && lf[2]! > 0 && ls[2]! > 0, total: ktb.includes(`ไม่อยู่ในไฟล์ ${pt.notIncluded.length} คน รวม ${money(total)}`), per: [...by].every(([k, v]) => ktb.includes(`${TX[k]} ${v.n} คน ${money(v.s)}`)),
      pnd: cf.includes(`เงินของ ${lf[0]} คนที่ถูกตัดออก`) && cf.includes(`เงินได้ ${money(lf[1]!)} ภาษีที่หักไว้ ${money(lf[2]!)}`), sso: cs.includes(`เงินของ ${ls[0]} คนที่ถูกตัดออก`) && cs.includes(`ค่าจ้าง ${money(ls[1]!)} เงินสมทบ (ลูกจ้างและนายจ้าง) ${money(ls[2]!)}`), fixed: pk.ok === true || pk.code === "PROFILE",
    }, `${ktb}\n${cf}\n${cs} ${lf} ${ls} ${JSON.stringify([...by])}`);

    const TB = ((await import("@/messages/th/common.json", { with: { type: "json" } })) as Any).default.hr.bank;
    const dir = await card("bankFiles.create", { runId: SA.dec, format: "KTB_IPAY", ktbMode: "DIRECT", acknowledgeUntested: true });
    const [f0, s0] = [await card("filings.create", { kind: "PND1", period: "2026-11" }), await card("filings.create", { kind: "SSO110", runId: SA.dec })];
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { ssoWageMode: "ACTUAL", rdSlashMode: "EXCLUDE" } });
    const [f1, s1] = [await card("filings.create", { kind: "PND1", period: "2026-11" }), await card("filings.create", { kind: "SSO110", runId: SA.dec })];
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { ssoWageMode: "CLAMPED", rdSlashMode: "DASH" } });
    const FT = ((await import("@/lib/modules/hr/filings/texts")) as Any).FILING_TEXT;
    const year = await card("filings.create", { kind: "PND1A", period: "2026" });
    ck("R1", {
      warns: year.indexOf(FT.notPaid) > 0 && year.indexOf(FT.notPaid) < year.indexOf("เลขที่บ้านที่มี /"),
      ktb: [TB.ktbStd, TB.eraCe, TB.branchSpaces, TB.encTis].every((t: string) => ktb.includes(`${t} (ค่าตั้งต้นของระบบ)`)), sent: dir.includes(TB.ktbDirect) && !dir.includes(`${TB.ktbDirect} (ค่าตั้งต้น`), payer: ktb.includes(`บัญชีต้นทางของร้าน: •••${ACCT.debit.slice(-4)}`) && !ktb.includes(ACCT.debit),
      filing: [f0, s0, f1, s1].every((x) => /\(ค่าตั้งของร้าน\)/.test(x)) && f0 !== f1 && s0 !== s1 && /TIS-620/.test(s0),
    }, `${ktb}\n${dir}\n${f1}\n${s1}\n${year}`);

    const mk = (runId: string) => w.BANK.generateBankFile(ctx, own, { runId, format: "CSV" });
    must(await mk(SA.nov), "f");
    const old = must(await mk(SA.nov), "f").fileId;
    await P.hrBankFile.update({ where: { id: old }, data: { createdAt: new Date(Date.now() - 8 * 86_400_000), expiresAt: new Date(Date.now() - 86_400_000) } });
    const [paid, appr] = [await card("bankFiles.create", { runId: SA.nov, format: "CSV" }), await card("bankFiles.create", { runId: SA.dec, format: "CSV" })];
    ck("R2", { paid: /รอบนี้บันทึกว่าจ่ายแล้ว/.test(paid) && /โอนซ้ำ/.test(paid), appr: !/บันทึกว่าจ่ายแล้ว/.test(appr), live: /ยังใช้ได้อยู่แล้ว 1 ไฟล์/.test(paid) }, paid);
    await P.hrBankFile.deleteMany({ where: { systemId: A } });

    // วันนี้ (เวลาไทย) → เที่ยงคืนถัดไป + 1 นาที: ข้อเสนอยังไม่หมดอายุ แต่วันที่โอนกลายเป็นอดีต
    const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    const midnight = new Date(`${day}T17:01:00.000Z`).getTime();
    const args = { runId: SA.dec, format: "CSV", effectiveDate: day };
    const [p1, p2] = [await tool(W.owner, nm("bankFiles.create"), args), await tool(W.owner, nm("bankFiles.create"), args)];
    mock.timers.enable({ apis: ["Date"], now: midnight });
    let r1: Any;
    try {
      r1 = await confirm(W.owner, p1.proposalId);
    } finally {
      mock.timers.reset();
    }
    const n1 = await P.hrBankFile.count({ where: { systemId: A } });
    const r2 = await confirm(W.owner, p2.proposalId);
    const T = ((await import("@/lib/modules/hr/ai-rules")) as Any).HR_AI_TEXT.th;
    await P.hrEmployee.update({ where: { id: SA.E.e2 }, data: { bankAccountNo: ACCT.e1, bankAccountName: null } });
    const crowd = await card("bankFiles.create", { runId: SA.dec, format: "CSV", effectiveDate: "2026-01-05" });
    await P.hrEmployee.update({ where: { id: SA.E.e2 }, data: { bankAccountNo: ACCT.e2, bankAccountName: "BUSABA TWO" } });
    const at = (t: string) => crowd.indexOf(t);
    ck("R3", { stale: !r1.ok && r1.note.includes(T.stale) && (await prop(p1.proposalId)).status === "FAILED" && n1 === 0, control: r2.ok, order: at("เลขบัญชีซ้ำ") > 0 && at("เลขบัญชีซ้ำ") < at("วันที่โอนอยู่ก่อน") && at("วันที่โอนอยู่ก่อน") < at("ไม่มีชื่อบัญชี") }, `${JSON.stringify([r1, r2])} ${crowd}`);
    await P.hrBankFile.deleteMany({ where: { systemId: A } });
    await P.hrBankProfile.deleteMany({ where: { systemId: A } });
  }
  // ── O1 O2 ──
  {
    await P.hrBankProfile.create({ data: { tenantId: TA, systemId: A, debitBankCode: "004", debitAccountNo: ACCT.debit, companyNameEn: "QC NINE", formatsEnabled: [] } });
    const bad: string[] = [];
    /** เจ้าของร้านอีกคนบันทึกที่หน้าจอพอดีตอนที่การยืนยันกำลังรอแถว: ถือแถว → เริ่มยืนยัน → เห็นว่ารอ → commit ค่าใหม่ (ถามจากนอกธุรกรรม — ในธุรกรรมเดียวกัน pg_stat_activity ถูกแช่ไว้) */
    const race = async (label: string, o: string, args: Any, table: string, model: string, where: Any, theirs: Any, mine: string) => {
      const p = await tool(W.owner, nm(o), args);
      if (!p.proposalId) return void bad.push(`${label}: ${p.error}`);
      let r: Promise<Any> | null = null;
      let waited = false;
      await P.$transaction(async (tx: Any) => {
        await tx[model].updateMany({ where, data: theirs });
        r = confirm(W.owner, p.proposalId);
        for (let i = 0; i < 100 && !waited; i++) {
          await sleep(100);
          waited = ((await P.$queryRawUnsafe(`SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE '%FROM "${table}"%FOR UPDATE%'`)) as Any[]).length > 0;
        }
      }, { timeout: 30_000 });
      const out = await r!;
      const row = await P[model].findFirst({ where });
      const k = Object.keys(theirs)[0]!;
      if (!waited || out.ok || !/เปลี่ยนไปหลังเสนอ/.test(out.note) || row[k] !== theirs[k] || row[mine] === args[mine]) bad.push(`${label}: waited=${waited} ${out.ok} ${out.note} ${row[k]} ${row[mine]}`);
      const again = await tool(W.owner, nm(o), args);
      const done = await confirm(W.owner, again.proposalId);
      const now = await P[model].findFirst({ where });
      if (!done.ok || now[k] !== theirs[k] || now[mine] !== args[mine]) bad.push(`${label} again: ${done.note} ${now[k]} ${now[mine]}`);
    };
    await race("bank", "bankProfile.update", { companyNameEn: "MINE" }, "HrBankProfile", "hrBankProfile", { systemId: A }, { debitAccountNo: ACCT.debit2 }, "companyNameEn");
    await race("filing", "filingProfile.update", { deptName: "แผนกของฉัน" }, "HrFilingProfile", "hrFilingProfile", { systemId: A }, { signerName: "คนอื่นบันทึก" }, "deptName");
    await race("person", "filingPerson.update", { employeeId: SA.E.e1, lastName: "ของฉัน" }, "HrFilingPerson", "hrFilingPerson", { employeeId: SA.E.e1 }, { houseNo: "777" }, "lastName");
    // บริการเอง: ค่าไม่ตรงกับที่เห็น = STALE ไม่เขียน · แถวแรกยังไม่มี: เขียนได้เมื่อเห็นว่าว่าง
    const s0 = await frozen(A);
    const no = () => false;
    const st = [await w.BANK.patchBankProfile(ctx, own, { companyNameEn: "X" }, { acknowledgeUntested: false, same: no }), await w.FIL.patchFilingProfile(ctx, own, { deptName: "X" }, no), await w.FIL.patchFilingPerson(ctx, own, { employeeId: SA.E.e1, set: { lastName: "X" } }, no)] as Any[];
    const same = s0 === (await frozen(A));
    const noPay = [await w.BANK.patchBankProfile(ctx, V(W.pay), { companyNameEn: "X" }, { acknowledgeUntested: false, same: () => true }), await w.FIL.patchFilingProfile(ctx, V(W.pay), { deptName: "X" }, () => true), await w.FIL.patchFilingPerson(ctx, V(W.mgrAll), { employeeId: SA.E.e1, set: { lastName: "X" } }, () => true)] as Any[];
    await P.hrBankProfile.deleteMany({ where: { systemId: A } });
    const first = await tool(W.owner, nm("bankProfile.update"), { debitBankCode: "004", debitAccountNo: ACCT.debit });
    await P.hrBankProfile.create({ data: { tenantId: TA, systemId: A, debitBankCode: "014", debitAccountNo: ACCT.debit2, formatsEnabled: [] } });
    const f = await confirm(W.owner, first.proposalId);
    const kept = (await P.hrBankProfile.findFirst({ where: { systemId: A } })).debitAccountNo === ACCT.debit2;
    ck("O1", { race: bad.length === 0, stale: st.every((r) => r.ok === false && r.code === "STALE") && same, gate: noPay.map((r) => r.code).join() === "PROFILE_OWNER,PROFILE_OWNER,NO" && s0 !== "", first: !f.ok && kept }, `${bad.join(" | ")} ${JSON.stringify([st, noPay, f])}`);
    await P.hrBankProfile.deleteMany({ where: { systemId: A } });
    await P.hrFilingPerson.updateMany({ where: { employeeId: SA.E.e1 }, data: { lastName: "หนึ่งดี", houseNo: "99" } });
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { signerName: PAYER.signerName, deptName: PAYER.deptName } });
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const wrong = await tool(W.owner, nm("filingProfile.update"), { taxId: "0105555000014" });
    const right = await card("filingProfile.update", { taxId: "0105555000021" });
    ck("O2", { wrong: isErr(wrong) && /หลักตรวจสอบ/.test(wrong.error), row: n0 === (await P.aiProposal.count({ where: { tenantId: TA } })), right: !right.startsWith("!") }, `${JSON.stringify(wrong)} ${right}`);
  }
  // ── B1 B2 B3 B5 ──
  const clear = () => P.hrTaxCertificate.deleteMany({ where: { systemId: A } });
  const certs = () => P.hrTaxCertificate.findMany({ where: { systemId: A, taxYear: 2025, voidedAt: null }, orderBy: { docSeq: "asc" } }) as Promise<Any[]>;
  const keyOf = (e: string) => `hr50:${A}:${e}:2025`;
  const waiting = (tx: Any, k: string): Promise<Any[]> => tx.$queryRawUnsafe(`SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND ((classid::bigint << 32) | objid::bigint) = hashtextextended($1, 36)`, k);
  /** ถือคิวของคนหนึ่ง → เริ่มงาน → รอจนงานมาถึงคนนั้น → ทำอะไรบางอย่าง → ปล่อย */
  const holdAt = async <R,>(who: string, start: () => Promise<R>, act: (tx: Any, pid: number) => Promise<unknown>): Promise<R> => {
    let r: Promise<R> | null = null;
    await P.$transaction(async (tx: Any) => {
      await tx.$queryRawUnsafe(`SELECT 1 AS "x" FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 36))) AS "l"`, keyOf(who));
      r = start();
      r.catch(() => {});
      for (let i = 0; i < 250; i++) {
        const l = await waiting(tx, keyOf(who));
        if (l.length) return void (await act(tx, Number(l[0].pid)));
        await sleep(100);
      }
      throw new Error("nobody waited");
    }, { timeout: 60_000 });
    return r!;
  };
  const cancel = (tx: Any, pid: number) => tx.$queryRawUnsafe(`SELECT pg_cancel_backend($1::int) AS "ok"`, pid);
  {
    await clear();
    const p = await tool(W.pay, nm("taxCerts.createBulk"), { taxYear: 2025 });
    const all = Number(/จะออก (\d+) ใบ/.exec((await prop(p.proposalId)).summary)?.[1]);
    const r = await holdAt(SA.E.e2!, () => confirm(W.pay, p.proposalId), () => P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { signerName: "ผู้ลงนามกลางทาง" } }));
    const c1 = await certs();
    const st = (await prop(p.proposalId)).status;
    const p2 = await tool(W.pay, nm("taxCerts.createBulk"), { taxYear: 2025 });
    const r2 = await confirm(W.pay, p2.proposalId);
    const c2 = await certs();
    const seqs = c2.map((c) => c.docSeq);
    const nums = seqs.map((s) => s - seqs[0]!);
    ck("B1", { sane: all === 4, partial: r.ok && st === "EXECUTED" && /^ทำได้บางส่วน — ออกไปแล้ว 1 ใบ/.test(r.note) && /ยังไม่ได้ออก 3 คน/.test(r.note) && /เสนอใหม่/.test(r.note), one: c1.length === 1 && c1[0].employeeId === SA.E.e1, rest: r2.ok && /แล้ว 3 ใบ/.test(r2.note) && c2.length === 4 && new Set(c2.map((c) => c.employeeId)).size === 4, seq: canon(nums) === canon([0, 1, 2, 3]) }, JSON.stringify([all, r, st, r2, seqs]));
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { signerName: PAYER.signerName } });

    await clear();
    const p3 = await tool(W.pay, nm("taxCerts.createBulk"), { taxYear: 2025 });
    const r3 = await holdAt(SA.E.e2!, () => confirm(W.pay, p3.proposalId), cancel);
    const c3 = await certs();
    const svc = await (async () => { await clear(); return holdAt(SA.E.e4!, () => w.FIL.issueTaxCertificatesBulk(ctx, own, { taxYear: 2025 }) as Promise<Any>, cancel); })();
    await clear();
    const scr = await holdAt(SA.E.e2!, () => w.screen(W.pay, () => w.act.issueTaxCertsBulkAction(w.fd({ systemId: A, ty: "2025" }))), cancel);
    ck("B2", { screen: /fmsg=bulk&fbi=1&/.test(String(scr.err)) && /fstop=ERROR/.test(String(scr.err)), partial: r3.ok && (await prop(p3.proposalId)).status === "EXECUTED" && /^ทำได้บางส่วน — ออกไปแล้ว 1 ใบ/.test(r3.note) && /ระบบสะดุด/.test(r3.note) && /ยังไม่ได้ออก 3 คน/.test(r3.note), one: c3.length === 1, who: svc.ok && svc.stopped?.code === "ERROR" && canon(svc.issued.map((x: Any) => x.employeeId)) === canon([SA.E.e1, SA.E.e2]) && canon(svc.notIssued) === canon([SA.E.e4, SA.E.e5]) }, JSON.stringify([r3, c3.length, svc, scr]));

    await clear();
    const s0 = await frozen(A);
    const p4 = await tool(W.pay, nm("taxCerts.createBulk"), { taxYear: 2025 });
    const r4 = await holdAt(SA.E.e1!, () => confirm(W.pay, p4.proposalId), cancel);
    const thrown = await holdAt(SA.E.e1!, () => w.FIL.issueTaxCertificatesBulk(ctx, own, { taxYear: 2025 }).then(() => "ran", () => "threw") as Promise<string>, cancel);
    ck("B3", { failed: !r4.ok && (await prop(p4.proposalId)).status === "FAILED", threw: thrown === "threw", nothing: (await certs()).length === 0 && s0 === (await frozen(A)) }, JSON.stringify([r4, thrown]));

    const [a, b] = [await tool(W.pay, nm("taxCerts.create"), { employeeId: SA.E.e2, taxYear: 2025, kind: "ANNUAL" }), await tool(W.owner, nm("taxCerts.createBulk"), { taxYear: 2025 })];
    const seq0 = Number((await P.accountDocSequence.findFirst({ where: { systemId: A, periodKey: "HR50:2025" } }))?.lastNo ?? 0);
    const both = await Promise.all([confirm(W.pay, a.proposalId), confirm(W.owner, b.proposalId)]);
    const c5 = await certs();
    const seq1 = Number((await P.accountDocSequence.findFirst({ where: { systemId: A, periodKey: "HR50:2025" } })).lastNo);
    ck("B5", { one: c5.filter((c) => c.employeeId === SA.E.e2).length === 1, all: c5.length === new Set(c5.map((c) => c.employeeId)).size && new Set(c5.map((c) => c.docNo)).size === c5.length, gap: seq1 - seq0 === c5.length, bulk: both[1]!.ok && c5.length === 4 }, JSON.stringify([both, c5.length, seq0, seq1]));
    await clear();
  }
  // ── K1 ──
  {
    const names = ["เอกชัย", "บุษบา", "ชัยวัฒน์", "ดำรง", "ห้าวหาญ"];
    const hasName = (r: Any) => names.some((n) => JSON.stringify(r).includes(n));
    const write = await mkKey("writeonly", ["hr.payroll.write"]);
    const pay = await mkKey("payonly", ["hr.payroll.pay"]);
    const both = await mkKey("reads", ["hr.payroll.write", "hr.payroll.pay", "hr.employee.read"]);
    const ids = Object.values(SA.E);
    const ok0 = await tool(write, nm("filings.create"), { kind: "PND1", period: "2026-11" });
    await P.hrEmployee.updateMany({ where: { id: { in: ids } }, data: { nationalId: null } });
    const f = [await tool(write, nm("filings.create"), { kind: "PND1", period: "2026-11" }), await tool(both, nm("filings.create"), { kind: "PND1", period: "2026-11" })];
    const g = [await tool(write, nm("taxCerts.createBulk"), { taxYear: 2025 }), await tool(both, nm("taxCerts.createBulk"), { taxYear: 2025 })];
    for (const [k, v] of Object.entries(NID)) await P.hrEmployee.update({ where: { id: SA.E[k] }, data: { nationalId: v } });
    await P.hrEmployee.update({ where: { id: SA.E.e1 }, data: { bankAccountName: "=เอกชัย(1)" } });
    const b = [await tool(pay, nm("bankFiles.create"), { runId: SA.dec, format: "CSV" }), await tool(both, nm("bankFiles.create"), { runId: SA.dec, format: "CSV" }), await tool(W.owner, nm("bankFiles.create"), { runId: SA.dec, format: "CSV" })];
    await P.hrEmployee.update({ where: { id: SA.E.e1 }, data: { bankAccountName: "EKACHAI ONE" } });
    ck("K1", {
      errors: [...f, ...g, ...b].every(isErr), blind: ![f[0], g[0], b[0], ok0].some(hasName), said: typeof ok0.proposalId === "string", control: [f[1], g[1], b[1], b[2]].every(hasName),
      useful: /ข้อมูลไม่ครบ \(เลขประจำตัวประชาชน[^)]*\) \d+ คน/.test(f[0].error) && /ข้อมูลไม่ครบ \([^)]*\) \d+ คน/.test(g[0].error) && /1 คน/.test(b[0].error) && /สูตร/.test(b[0].error),
    }, JSON.stringify([ok0, f, g, b]).slice(0, 1500));
  }
  // ── E2 ──
  {
    const LAWJ = JSON.parse(rd("scripts/fixtures/hr-h3.4-vectors.json")).law as Any;
    for (const kind of ["SSO", "TAX_BRACKET", "DEDUCTION"]) await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2026-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc hr api 9c', 'QC', now())`, `${LAW_KEY}-${kind}`, kind, JSON.stringify(LAWJ[kind]));
    const PAYSVC = (await import("@/lib/modules/hr/payroll")) as Any;
    // ระบบใหม่ที่ไม่มีรอบเดิม — พนักงานคู่แฝด: คนเดียวกับ B แต่ย้ายรอบทั้งหมดออก
    const c = SB.ctx;
    for (const m of ["hrPayrollItem", "hrPayrollRun"]) await P[m].deleteMany({ where: { systemId: B } });
    must(await PAYSVC.setPayrollEngine(c, own, { engineVersion: 2 }), "engine 2");
    const e2 = must(await w.PG.createPayrollRunAs(c, own, { periodKey: "2026-11", payDate: "2026-11-30" }), "v2 run");
    const run = await P.hrPayrollRun.findFirst({ where: { id: e2.runId }, include: { items: true } });
    must(await w.PG.approvePayrollRunAs(c, own, { runId: e2.runId, expect: { totalNetSatang: Number(run.totalNetSatang), itemCount: run.items.length } }), "v2 approve");
    const fin = await P.hrPayrollRun.findFirst({ where: { id: e2.runId } });
    const go = async (o: string, args: Any) => {
      const p = await tool(W.owner, nm(o), args, { systemId: B });
      const cardText = p.proposalId ? ((await prop(p.proposalId)).summary as string) : "";
      return p.proposalId ? { ...(await confirm(W.owner, p.proposalId)), card: cardText } : { ok: false, note: String(p.error), card: "" };
    };
    // อนุมัติแล้วแต่ปิดงานไม่เสร็จ
    await P.hrPayrollRun.update({ where: { id: e2.runId }, data: { stepsJson: { ...(fin.stepsJson ?? {}), finalized: false }, journalEntryId: null } });
    const early = [await tool(W.owner, nm("bankFiles.create"), { runId: e2.runId, format: "CSV" }, { systemId: B }), await tool(W.owner, nm("filings.create"), { kind: "SSO110", runId: e2.runId }, { systemId: B })];
    await P.hrPayrollRun.update({ where: { id: e2.runId }, data: { stepsJson: fin.stepsJson, journalEntryId: fin.journalEntryId } });
    const bank = await go("bankFiles.create", { runId: e2.runId, format: "CSV" });
    must(await w.PG.payPayrollRunAs(c, own, { runId: e2.runId, paidOn: "2026-11-30" }), "v2 pay");
    const pnd = await go("filings.create", { kind: "PND1", period: "2026-11" });
    const sso = await go("filings.create", { kind: "SSO110", runId: e2.runId });
    const leaver = await go("taxCerts.create", { employeeId: SB.E.e5, taxYear: 2026, kind: "LEAVER" });
    const sal = await go("salaryCerts.create", { employeeId: SB.E.e1, purpose: "BANK" });
    const items = (await P.hrPayrollItem.findMany({ where: { runId: e2.runId } })) as Any[];
    const it = (k: string) => items.find((x) => x.employeeId === SB.E[k]);
    const file = await P.hrBankFile.findFirst({ where: { systemId: B } });
    const fil = (await P.hrFilingFile.findMany({ where: { systemId: B } })) as Any[];
    const cert = await P.hrTaxCertificate.findFirst({ where: { systemId: B, taxYear: 2026 } });
    const sc = await P.hrSalaryCertificate.findFirst({ where: { systemId: B, status: "ISSUED" } });
    const inBank = ["e1", "e2", "e4", "e5"].map(it);
    const inPnd = ["e1", "e2", "e4", "e5"].map(it);
    const inc = (x: Any) => Number(x.snapshotJson.whtIncomeSatang);
    const sum = (a: Any[], f: (x: Any) => number) => a.reduce((t, x) => t + f(x), 0);
    const p1 = fil.find((x) => x.kind === "PND1");
    const files = await mkKey("filesB", ["hr.files.read"], B);
    const dl = [await rest(files, "GET", `/payroll/bank-files/${file?.id}/content`), await rest(files, "GET", `/payroll/filings/${p1?.id}/content`), await rest(files, "GET", `/payroll/tax-certs/${cert?.id}/pdf`), await rest(files, "GET", `/payroll/salary-certs/${sc?.id}/pdf`)];
    ck("E2", {
      v2: run.engineVersion === 2 && run.items.length === 5, early: early.every(isErr) && /code=STATUS/.test(early[0].error) && /code=NOT_FINAL/.test(early[1].error),
      bank: bank.ok && file?.itemCount === 4 && file.totalSatang === sum(inBank, (x) => x.netSatang) && bank.card.includes(money(file.totalSatang)) && bank.card.includes(`ไม่อยู่ในไฟล์ 1 คน รวม ${money(it("e3").netSatang)}`),
      pnd: pnd.ok && Number(p1?.totalSatang) === sum(inPnd, inc) && Number(p1.taxSatang) === sum(inPnd, (x) => x.whtSatang) && pnd.card.includes(money(Number(p1.totalSatang))) && !/รุ่น 1/.test(pnd.card), sso: sso.ok && Number(fil.find((x) => x.kind === "SSO110")?.taxSatang) > 0,
      cert: leaver.ok && cert?.contentJson.totalSatang === inc(it("e5")) && cert.contentJson.totalTaxSatang === it("e5").whtSatang && leaver.card.includes(money(cert.contentJson.totalSatang)), sal: sal.ok && sc?.contentJson.salary && sal.card.includes(money(6_000_000)),
      dl: dl.every((r) => r.st === 200) && dl[0]!.body.data.sha256 === file?.sha256 && dl[1]!.body.data.sha256 === p1?.sha256 && dl[2]!.body.data.outdated === false && dl[3]!.body.data.outdated === false,
    }, `${JSON.stringify([early, bank, pnd, sso, leaver, sal]).slice(0, 1300)} ${dl.map((r) => r.code)}`);
  }
  // ── B4 (ระบบ X — 203 คนในรอบ ธ.ค. 2568) ── QC_NO_BIG=1 = ข้าม (รอบลองโค้ดเสีย) ⇒ ข้อ B4 แดงว่า "ไม่ถึง" ไม่ใช่เขียว
  if (process.env.QC_NO_BIG !== "1") {
    const base = await P.hrPayrollItem.findFirst({ where: { runId: FAR.x.run } });
    const e0 = await P.hrEmployee.findFirst({ where: { id: FAR.x.E.e1 } });
    const idOf = (i: number) => {
      const d = `1${String(100_000_000_00 + i)}`;
      const s = [...d].reduce((a, ch, k) => a + Number(ch) * (13 - k), 0);
      return `${d}${(11 - (s % 11)) % 10}`;
    };
    const EXTRA = 202;
    const mk = Array.from({ length: EXTRA }, (_, i) => ({ id: `${SLUG.slice(-14)}e${String(i).padStart(3, "0")}`, i }));
    await P.hrEmployee.createMany({ data: mk.map(({ id, i }) => ({ id, tenantId: TA, systemId: X, unitId: e0.unitId, name: `คนที่ ${i}`, code: `X${String(i).padStart(3, "0")}`, startDate: e0.startDate, nationalId: idOf(i), subdistrict: "ทุ่งพญาไท", district: "ราชเทวี", province: "กรุงเทพมหานคร", postcode: "10400" })) });
    await P.hrFilingPerson.createMany({ data: mk.map(({ id, i }) => ({ tenantId: TA, systemId: X, employeeId: id, title: "นาย", firstName: `คน${"กขคงจฉชซ"[i % 8]}`, lastName: "ทดสอบ" })) });
    const { id: _id, createdAt: _c, updatedAt: _u, ...row } = base;
    await P.hrPayrollItem.createMany({ data: mk.map(({ id }) => ({ ...row, employeeId: id })) });
    const all = await P.hrPayrollItem.count({ where: { runId: FAR.x.run } });
    const n = () => P.hrTaxCertificate.count({ where: { systemId: X, taxYear: 2025, voidedAt: null } }) as Promise<number>;
    const p = await tool(W.owner, nm("taxCerts.createBulk"), { taxYear: 2025 }, { systemId: X });
    const c1 = p.proposalId ? ((await prop(p.proposalId)).summary as string) : JSON.stringify(p);
    const t0 = Date.now();
    const r = await confirm(W.owner, p.proposalId);
    const took = Date.now() - t0;
    const n1 = await n();
    const p2 = await tool(W.owner, nm("taxCerts.createBulk"), { taxYear: 2025 }, { systemId: X });
    const r2 = await confirm(W.owner, p2.proposalId);
    const n2 = await n();
    // หน้าจอ (ไม่ส่ง max) = ไม่จำกัด · บริการกับ max เล็ก: หยุดตามจำนวน ไม่แตะคนถัดไป
    await P.hrTaxCertificate.deleteMany({ where: { systemId: X, employeeId: { in: mk.slice(0, 4).map((x) => x.id) } } });
    const two = (await w.FIL.issueTaxCertificatesBulk(FAR.x.ctx, own, { taxYear: 2025 }, { max: 3 })) as Any;
    const free = (await w.FIL.issueTaxCertificatesBulk(FAR.x.ctx, own, { taxYear: 2025 })) as Any;
    ck("B4", { sane: all === 203, card: /จะออก 200 ใบ จากทั้งหมด 203 คน/.test(c1) && /เสนออีกครั้งเพื่อออกอีก 3 คน/.test(c1), first: r.ok && n1 === 200 && /แล้ว 200 ใบ/.test(r.note) && /เหลืออีก 3 คน/.test(r.note), second: r2.ok && n2 === 203 && !/เหลือ/.test(r2.note), svc: two.issued.length === 3 && two.notIssued.length === 1 && !two.stopped, screen: free.issued.length === 1 && free.notIssued === undefined }, `${took}ms ${c1} ${JSON.stringify([all, r, n1, r2, n2])}`);
    console.log(`  · bulk 200 certificates in ${took} ms`);
  }
}

let crashed = "";
try {
  await pure();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
mock.timers.reset();
await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE id LIKE $1`, `${LAW_KEY}-%`);
const ids = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of ids) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
