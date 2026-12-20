// QC TAXOPT F3 — รอบเงินเดือนที่จ่ายจริงในปีภาษีอื่นจากวันจ่ายตามแผน (PAY_YEAR_CHANGED · recalculate · pay_as_calculated)
//
// ใบงาน: ledger/wo-notes/TAXOPT.md §F3 · กฎ: skill shark-thai-law domain-labour-payroll.md "วิธีหัก ม.50(1)" (+ ป.96/2543 ข้อ 1(1)(6) ข้อ 2)
//   · common-withholding-tax.md §7 §8 §15 [V] — ภาษีหักต่อคราวที่จ่าย · ภ.ง.ด.1/1ก/50 ทวิ ตามเดือน/ปีที่จ่าย
// QC4 เท่านั้น (qc4Env) · ร้านทิ้ง qc-hr-tx3-<stamp> · แถวกฎหมาย QC (ค่าเดียวกับ h3.4 vectors) ลบตอนจบ · ปี 2031–2032 · now ฉีด
// รัน: bash scripts/iso.sh bash scripts/qc4-hr.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-hr-taxopt-f3.mts
//
// เฉลยมือ (สตางค์ · เงินเดือน M = 3,000,000 · โสด · ยอดยกมา 2031 = OPEN ของ h3.4-ytd · สูตร F1 ของ lib oracleWht: (ภาษีทั้งปี − หักแล้ว) ÷ (12 − m + 1))
//   2031 (ยอดยกมา ส.ค.: เงินได้ 240,000 ฿ · ภาษี 136,664): ภาษีทั้งปี 360,000 ฿ ⇒ สุทธิ 191,000 ⇒ 2,050 ฿ = 205,000
//       ก.ย. (205,000 − 136,664) ÷ 4 = 17,084 · ต.ค. (205,000 − 153,748) ÷ 3 = 17,084 · พ.ย. ÷ 2 = 17,084 · ธ.ค. (แผน 2031-12-25) = 17,084 (Σ 205,000)
//   จ่ายรอบ ธ.ค. จริง 2032-01-05 ⇒ ปีภาษี 2032 (ม.50(1))
//   (ก) คำนวณใหม่: รอบใหม่งวด 2031-12 วันจ่าย 2032-01-05 ⇒ เดือนที่ 1 ของปี 2032 · ยอดสะสม 0 ⇒ ภาษีทั้งปี 360,000 ฿: หักค่าใช้จ่าย 100,000 · ส่วนตัว 60,000
//       · ปสส. ≥ 9,000 (เพดาน) ⇒ สุทธิ 191,000 ⇒ (191,000 − 150,000) × 5% = 2,050 ฿ = 205,000 ⇒ 205,000 ÷ 12 = 17,083.33 → 17,083
//       รอบ ม.ค. 2032 (วางแผน 2032-01-25): สะสม = รอบใหม่ (30,000 ฿ · 17,083) ⇒ ฉายทั้งปี 30,000 + 30,000 + 30,000 × 11 = 390,000 ฿ ⇒ สุทธิ 221,000
//       ⇒ ภาษี 3,550 ฿ = 355,000 ⇒ (355,000 − 17,083) ÷ 12 = 28,159.75 → 28,160 · ปี 2032 รวม 17,083 + 28,160 = 45,243
//   (ข) จ่ายตามที่คำนวณไว้ (17,084 · นับในปี 2032): รอบ ม.ค. 2032: (355,000 − 17,084) ÷ 12 = 28,159.67 → 28,160 · ปี 2032 รวม 45,244
//       (ก่อนแก้: รอบ ธ.ค. ไม่ถูกนับในยอดสะสม 2032 ⇒ 205,000 ÷ 12 = 17,083 — ปี 2032 หักรวม 34,167 ขาด 11,077)
//   ปี 2031 หลังทั้งสองทาง: 1ก = ยอดยกมา + ก.ย.–พ.ย. = 33,000,000 / 136,664 + 3 × 17,084 = 187,916 (ไม่มีรอบ ธ.ค.)
//   ทุกตัวเลขข้างบนคิดซ้ำด้วย oracleWht ของ lib (ไม่ใช่โค้ดที่ทดสอบ) ในข้อ X0
import { type Any, errText, short, canon, tagOf, vOf, qc4Env, makeFixtures, cleanupFx, residueOf, jsonOf } from "./qc-hr-lib.mjs";
import { OPEN, LIT, M, oracleWht, oracleTax } from "./qc-hr-h3.4-ytd-lib.mjs";

const SUITE = "qc-hr-taxopt-f3";
const SLUG_PREFIX = "qc-hr-tx3-";
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, name: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — exp ${short(exp, 300)} | act ${short(act, 900)}`}`);
};
const all = (o: Record<string, unknown>) => Object.values(o).every((v) => v === true);

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage; // รอบแก้ ▸ ก่อน next/* (ขอบเขตคำขอของ server action · เหมือน qc-hr-priv-2) ◂
const { P, coreHash } = await qc4Env(SUITE);
const PAY = (await import("@/lib/modules/hr/payroll")) as Any;
const OPM = (await import("@/lib/modules/hr/payroll-opening")) as Any;
const FS = (await import("@/lib/modules/hr/filings/service")) as Any;
const PS = (await import("@/lib/modules/hr/payslip")) as Any;
const SYS = (await import("@/lib/modules/system/service")) as Any;
const LAWJ = (jsonOf("scripts/fixtures/hr-h3.4-vectors.json")?.law ?? {}) as Any;
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const LAW_KEY = `qc-tx3-${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const rows = async (sql: string, ...p: unknown[]) => ((await fx.rawRows(sql, ...p)) ?? []) as Any[];
const T = (iso: string) => new Date(iso);
const NOW = T("2033-01-10T05:00:00Z"); // ทุกวันจ่ายผ่านแล้ว (paidOn ≤ วันนี้) · ออก 50 ทวิ ปี 2032 ได้
const PLAN: Record<string, string> = { "2031-09": "2031-09-25T05:00:00Z", "2031-10": "2031-10-25T05:00:00Z", "2031-11": "2031-11-25T05:00:00Z", "2031-12": "2031-12-25T05:00:00Z", "2032-01": "2032-01-25T05:00:00Z" };
const bkk = (d: Date | string | null | undefined) => { const t = d ? new Date(d).getTime() : NaN; return Number.isFinite(t) ? new Date(t + 7 * 3_600_000).toISOString().slice(0, 10) : ""; };
let actBefore = -1;
let crashed = "";

// ═══ X0 เฉลยมือคิดซ้ำด้วย oracle ของ lib (ไม่แตะโค้ดที่ทดสอบ) ═══
{
  const sso = 75_000; // ปสส. ปี 2032 ต่อเดือน (ค่าใดก็ได้ ≥ 75,000 — เพดานลดหย่อน 900,000/ปีถึงอยู่แล้ว) — ภาษีไม่ขึ้นกับค่านี้
  const sep = oracleWht(9, { inc: OPEN.incomeSatang, wht: OPEN.whtSatang, sso: OPEN.ssoSatang }, M, sso);
  const a1 = oracleWht(1, { inc: 0, wht: 0, sso: 0 }, M, sso);
  const aJan = oracleWht(1, { inc: M, wht: a1, sso }, M, sso);
  const bJan = oracleWht(1, { inc: M, wht: 17_084, sso }, M, sso);
  chk("X0.1", "เฉลยมือ = oracle: 2031 ก.ย. 17,084 · (ก) รอบใหม่ 17,083 · ม.ค. 28,160 · (ข) ม.ค. 28,160 · ก่อนแก้ (ข) ม.ค. = 17,083", canon([sep, a1, aJan, bJan, a1]) === canon([17_084, 17_083, 28_160, 28_160, 17_083]), [17_084, 17_083, 28_160, 28_160, 17_083], [sep, a1, aJan, bJan]);
}

async function runDb(): Promise<void> {
  actBefore = Number((await rows(`SELECT count(*)::int AS n FROM "HrLawTable" WHERE status = 'ACTIVE'`))[0]?.n ?? -1);
  for (const [k, kind, from, j] of [["sso", "SSO", "2031-01-01", "SSO"], ["sso2", "SSO", "2031-10-01", "SSO_2572"], ["tax", "TAX_BRACKET", "2031-01-01", "TAX_BRACKET"], ["ded", "DEDUCTION", "2031-01-01", "DEDUCTION"]] as const)
    await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", $3::date, $4::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc taxopt f3 fixture', 'QC', now())`, `${LAW_KEY}-${k}`, kind, from, JSON.stringify(LAWJ[j] ?? {}));
  const TT = await fx.newTenant("", "QC TAXOPT F3 จ่ายข้ามปี");
  const owner = await fx.mkUser(TT, "owner", `QC TX3 owner ${tag}`, "OWNER", [], {});
  const payOnly = await fx.mkUser(TT, "payonly", `QC TX3 pay ${tag}`, "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true });
  const V = vOf(owner);
  const actor = { userId: owner.id, isOwner: true };
  const hrSys = async (n: string) => {
    const id = (await SYS.createSystem(TT, "HR", `${n} ${tag}`)).id as string;
    await P.$executeRawUnsafe(`UPDATE "AppSystem" SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{hrPayroll}', COALESCE(settings->'hrPayroll', '{}'::jsonb) || '{"engineVersion": 2}'::jsonb) WHERE id = $1`, id);
    return id;
  };
  // รอบแก้ (TAXOPT-REVIEW): M = ด่านความลับเงินเดือน (ข้อ 4) · R/W = จ่าย/คำนวณใหม่ชนกัน (ข้อ 8) · K = งวดบัญชีปิด (ข้อ 9) · Q = ไม่มีสมุด (ข้อ 13)
  const S = { A: await hrSys("ทีมคำนวณใหม่"), B: await hrSys("ทีมจ่ายตามเดิม"), N: await hrSys("ทีมปฏิเสธ"), M: await hrSys("ทีมด่านสิทธิ์"), R: await hrSys("ทีมสองแท็บ"), W: await hrSys("ทีมพร้อมกัน"), K: await hrSys("ทีมงวดปิด"), Q: await hrSys("ทีมไม่มีสมุด"), F: await hrSys("ทีมจ่ายวันที่ 5") /* TAXOPT2 S14 ◂ */ };
  const book = async (n: string) => (await SYS.createSystem(TT, "ACCOUNT", `${n} ${tag}`)).id as string;
  const BK: Record<string, string> = { A: await book("สมุด A"), B: await book("สมุด B"), N: await book("สมุด N"), M: await book("สมุด M"), R: await book("สมุด R"), W: await book("สมุด W"), K: await book("สมุด K"), F: await book("สมุด F") };
  const SYSKEYS = ["A", "B", "N", "M", "R", "W", "K", "Q"] as const;
  const c = (s: keyof typeof S) => ({ tenantId: TT, systemId: S[s] });
  const E: Record<string, string> = {};
  for (const s of SYSKEYS) {
    E[s] = await fx.mkEmp(TT, S[s], `QC TX3 ${s}01 ${tag}`, { startDate: "2030-01-01", code: `${s}01` });
    await P.hrSalaryProfile.create({ data: { tenantId: TT, systemId: S[s], employeeId: E[s], baseSalarySatang: M, ssoEligible: true, personalDeductionJson: { spouse: false, children: 0 } } });
    if (BK[s]) {
      const lk = await PAY.setPayrollBook(c(s), V, { accountSystemId: BK[s] });
      if (!lk?.ok) throw new Error(`setPayrollBook ${s}: ${short(lk)}`);
    }
    const sv = await OPM.saveOpeningYtd(c(s), V, { employeeId: E[s], taxYear: 2031, ...OPEN, expectRev: null }, { now: T("2031-09-10T05:00:00Z") });
    if (!sv?.ok) throw new Error(`opening ${s}: ${short(sv)}`);
  }
  // TAXOPT2 S14 ▸ ระบบ F: พนักงานเริ่ม 1 ธ.ค. 2031 · จ่ายทุกงวดวันที่ 5 ของเดือนถัดไป (ปี 2032 มี 12 คราว: งวด 2031-12 … 2032-11) ◂
  E.F = await fx.mkEmp(TT, S.F, `QC TX3 F01 ${tag}`, { startDate: "2031-12-01", code: "F01" });
  await P.hrSalaryProfile.create({ data: { tenantId: TT, systemId: S.F, employeeId: E.F, baseSalarySatang: M, ssoEligible: true, personalDeductionJson: { spouse: false, children: 0 } } });
  { const lk = await PAY.setPayrollBook(c("F"), V, { accountSystemId: BK.F }); if (!lk?.ok) throw new Error(`setPayrollBook F: ${short(lk)}`); }
  const ledgerId = async (sys: string, code: string) => ((await P.accountLedger.findFirst({ where: { systemId: sys, code } }))?.id ?? null) as string | null;
  const FIN: Record<string, string> = {};
  for (const s of ["A", "B", "N", "M", "R", "W", "K", "F"] as const) FIN[s] = (await P.accountFinance.create({ data: { tenantId: TT, systemId: BK[s], type: "BANK", name: `ธนาคาร ${s} ${tag}`, ledgerAccountId: await ledgerId(BK[s], "1010") } })).id;
  chk("S0", "ฟิกซ์เจอร์: 3 ระบบ HR รุ่น 2 + สมุด + บัญชีจ่าย + ยอดยกมา 2031 + กฎหมาย QC", Object.values(FIN).every(Boolean) && Object.values(E).every(Boolean), "ok", FIN);

  const create = (s: keyof typeof S, pk: string, payIso = PLAN[pk]!) => PAY.createPayrollRunV2(c(s), V, { periodKey: pk, payDate: T(payIso) }, { now: NOW, actor }).catch((e: unknown) => ({ ok: false, code: "THROW", reason: errText(e) }));
  const approve = (s: keyof typeof S, id: string) => PAY.approveRun(c(s), id, undefined, actor).catch((e: unknown) => ({ ok: false, code: "THROW", note: errText(e) }));
  const pay = (s: keyof typeof S, id: string, paidOn: string, extra: Any = {}) => PAY.markPaidRun(c(s), id, { financeAccountId: FIN[s], paidOn, actor, viewer: V, now: NOW, ...extra }).catch((e: unknown) => ({ ok: false, code: "THROW", note: errText(e) }));
  const item = async (runId: string | undefined) => (runId ? (await rows(`SELECT * FROM "HrPayrollItem" WHERE "runId" = $1`, runId))[0] : undefined);
  const runOf = async (id: string | undefined) => (id ? (await rows(`SELECT id, status::text AS status, "payDate", "periodKey", note, "journalEntryId" FROM "HrPayrollRun" WHERE id = $1`, id))[0] : undefined);
  const payEntry = (runId: string) => P.accountJournalEntry.findFirst({ where: { idempotencyKey: `hr-payroll#${runId}#pay` } }) as Promise<Any>;
  const netOfRun = async (runId: string) => {
    const es = (await P.accountJournalEntry.findMany({ where: { refId: runId }, include: { lines: true } })) as Any[];
    const by: Record<string, number> = {};
    for (const e of es) for (const l of e.lines) by[l.accountId] = (by[l.accountId] ?? 0) + l.debit - l.credit;
    return { n: es.length, nonZero: Object.values(by).filter((v) => v !== 0).length };
  };
  const audits = async (action: string) => (await P.auditLog.findMany({ where: { tenantId: TT, action }, orderBy: { createdAt: "asc" } })) as Any[];
  // รอบ ก.ย.–ธ.ค. 2031 ต่อระบบ: สร้าง · อนุมัติ · จ่ายตามแผน (ก.ย.–พ.ย.) · ธ.ค. อนุมัติแล้วรอจ่าย
  const dec: Record<string, string> = {};
  for (const s of SYSKEYS) {
    const got: number[] = [];
    for (const pk of ["2031-09", "2031-10", "2031-11", "2031-12"]) {
      const r = await create(s, pk);
      if (!r?.ok) throw new Error(`create ${s} ${pk}: ${short(r)}`);
      const ap = await approve(s, r.id);
      if (!ap?.ok) throw new Error(`approve ${s} ${pk}: ${short(ap)}`);
      got.push(Number((await item(r.id))?.whtSatang ?? -1));
      if (pk !== "2031-12") {
        const pd = await pay(s, r.id, bkk(PLAN[pk]!), { now: T(PLAN[pk]!) }); // จ่ายตามแผน ณ วันจ่าย (รอบไม่มีสมุดจ่าย = "วันนี้")
        if (!pd?.ok) throw new Error(`pay ${s} ${pk}: ${short(pd)}`);
      } else dec[s] = r.id;
    }
    if (s === "A" || s === "B" || s === "N") chk(`S1.${s}`, `ระบบ ${s}: ก.ย.–ธ.ค. 2031 = 17,084 × 4 (ยอดยกมา + 4 งวด = 205,000 · positive control)`, canon(got) === canon([17_084, 17_084, 17_084, 17_084]) && OPEN.whtSatang + 4 * 17_084 === LIT.annual, [17_084, 17_084, 17_084, 17_084], got);
  }

  // ── S2 ค่าเริ่ม: ปฏิเสธ ไม่เขียนอะไร ──
  {
    const r = await pay("N", dec.N!, "2032-01-05");
    const run = await runOf(dec.N);
    const pe = await payEntry(dec.N!);
    const same = await pay("N", dec.N!, "2031-12-31"); // ปีเดียวกับแผน = จ่ายได้ตามปกติ (control)
    chk("S2.1", "จ่ายรอบ ธ.ค. (แผน 2031-12-25) วันที่ 2032-01-05 ไม่เลือกทาง ⇒ PAY_YEAR_CHANGED · ข้อความคงที่ · ยัง APPROVED · ไม่มีรายการจ่าย", all({ code: r?.ok === false && r?.code === "PAY_YEAR_CHANGED", text: r?.note === PAY.PAY_YEAR_TEXT?.changed, status: run?.status === "APPROVED", noEntry: !pe }), "refused", { r, st: run?.status, pe: !!pe });
    chk("S2.2", "control: วันที่จ่ายจริงปีเดียวกับแผน (2031-12-31) ⇒ จ่ายได้ไม่ต้องเลือก", same?.ok === true && (await runOf(dec.N))?.status === "PAID", "PAID", same);
    const bad = await pay("A", dec.A!, "2032-01-05", { yearChoice: "bogus" });
    chk("S2.3", "ค่าทางเลือกแปลก = เหมือนไม่เลือก (PAY_YEAR_CHANGED)", bad?.code === "PAY_YEAR_CHANGED", "PAY_YEAR_CHANGED", bad);
  }

  // ── S3 (ก) recalculate ──
  let newA = "";
  {
    const oldWht = Number((await item(dec.A))?.whtSatang);
    const r = await pay("A", dec.A!, "2032-01-05", { yearChoice: "recalculate" });
    newA = r?.newRunId ?? "";
    const old = await runOf(dec.A);
    const nw = await runOf(newA);
    const it = await item(newA);
    const led = await netOfRun(dec.A!);
    const au = (await audits("hr.payroll.pay.yearRecalc")).find((a) => a.targetId === dec.A);
    chk("S3.1", "(ก) รอบเดิมกลับรายการ (REVERSED) · JV ของรอบเดิมสุทธิ 0 ทุกบัญชี (ตั้งค้าง + กลับ) · ไม่มีรายการจ่าย", all({ ok: r?.ok === true && r?.code === "PAY_YEAR_RECALC", reversed: old?.status === "REVERSED", ledger: led.n >= 2 && led.nonZero === 0, noPay: !(await payEntry(dec.A!)) }), "reversed", { r, st: old?.status, led });
    chk("S3.2", "(ก) รอบใหม่ งวด 2031-12 วันจ่าย 2032-01-05 · ร่าง (ต้องอนุมัติก่อนจ่าย) · ภาษี = 17,083 (เดือนที่ 1 ของปี 2032 · เดิม 17,084 ด้วยยอดสะสม 2031)", all({ draft: nw?.status === "DRAFT", period: nw?.periodKey === "2031-12", day: bkk(nw?.payDate) === "2032-01-05", wht: Number(it?.whtSatang) === 17_083, was: oldWht === 17_084 }), 17_083, { st: nw?.status, pk: nw?.periodKey, day: nw && bkk(nw.payDate), wht: it?.whtSatang, oldWht });
    chk("S3.3", "(ก) โยงกัน: หมายเหตุทั้งสองรอบอ้างกัน · AuditLog hr.payroll.pay.yearRecalc {from, to, 2031→2032} ผู้กดจริง", all({ oldNote: String(old?.note ?? "").includes(newA), newNote: String(nw?.note ?? "").includes(dec.A!), audit: au?.actorId === owner.id && au?.after?.fromRunId === dec.A && au?.after?.toRunId === newA && au?.after?.plannedYear === 2031 && au?.after?.paidYear === 2032 }), "linked", { on: old?.note, nn: nw?.note, au: au?.after });
    const payDraft = await pay("A", newA, "2032-01-05");
    const ap = await approve("A", newA);
    const pd = await pay("A", newA, "2032-01-05");
    const pe = await payEntry(newA);
    chk("S3.4", "(ก) รอบใหม่: จ่ายก่อนอนุมัติไม่ได้ · อนุมัติแล้วจ่าย 2032-01-05 ได้โดยไม่ถาม (ปีเดียวกัน) · รายการจ่ายลงวันที่ 2032-01-05", all({ refused: payDraft?.ok === false && payDraft?.code !== "PAY_YEAR_CHANGED", approved: ap?.ok === true, paid: pd?.ok === true, entry: !!pe && bkk(pe.date) === "2032-01-05" }), "paid", { payDraft, ap, pd, d: pe?.date });
    const pf = await payDraftPerm();
    chk("S3.5", "(ก) action ของกล่อง (payRunV2YearAction): จ่าย = hr.payroll.pay · คำนวณใหม่ต้องมี hr.payroll.reverse + hr.payroll.create (อ่านโค้ด)", pf, true, pf);
  }
  async function payDraftPerm(): Promise<boolean> {
    const body = (await import("node:fs")).readFileSync("src/lib/modules/hr/payroll-pay-year-actions.ts", "utf8");
    return /can\(auth, "hr\.payroll\.pay"\)/.test(body) && /yearChoice === "recalculate"[\s\S]{0,120}can\(auth, "hr\.payroll\.reverse"\)[\s\S]{0,80}can\(auth, "hr\.payroll\.create"\)/.test(body);
  }

  // ── S4 (ข) pay_as_calculated ──
  {
    const short4 = await pay("B", dec.B!, "2032-01-05", { yearChoice: "pay_as_calculated", yearReason: " abc " });
    const stillB = (await runOf(dec.B))?.status;
    const r = await pay("B", dec.B!, "2032-01-05", { yearChoice: "pay_as_calculated", yearReason: "ผู้บริหารอนุมัติจ่ายตามสลิปเดิม" });
    const run = await runOf(dec.B);
    const pe = await payEntry(dec.B!);
    const au = (await audits("hr.payroll.pay.yearKeep")).find((a) => a.targetId === dec.B);
    chk("S4.1", "(ข) เหตุผลสั้นกว่า 5 ตัวอักษร ⇒ PAY_YEAR_REASON · ไม่จ่าย", all({ code: short4?.code === "PAY_YEAR_REASON", text: short4?.note === PAY.PAY_YEAR_TEXT?.reason, st: stillB === "APPROVED" }), "refused", { short4, stillB });
    chk("S4.2", "(ข) จ่ายตามที่คำนวณไว้: PAID · ภาษีเดิม 17,084 · รายการจ่ายลงวันที่ 2032-01-05", all({ ok: r?.ok === true, paid: run?.status === "PAID", wht: Number((await item(dec.B))?.whtSatang) === 17_084, entry: !!pe && bkk(pe.date) === "2032-01-05" }), "PAID", { r, st: run?.status, d: pe?.date });
    chk("S4.3", "(ข) AuditLog hr.payroll.pay.yearKeep: เหตุผล · ผู้กดจริง · 2031→2032", all({ actor: au?.actorId === owner.id && au?.after?.actorId === owner.id, reason: au?.after?.reason === "ผู้บริหารอนุมัติจ่ายตามสลิปเดิม", years: au?.after?.plannedYear === 2031 && au?.after?.paidYear === 2032 }), "audit", au?.after);
  }

  // ── S5 รอบถัดไปของปีใหม่ (ytdPriorV2) ──
  const jan: Record<string, string> = {};
  for (const [s, exp, pw] of [["A", 28_160, 17_083], ["B", 28_160, 17_084]] as const) {
    const r = await create(s, "2032-01");
    jan[s] = r?.id;
    const it = await item(r?.id);
    const ap = r?.ok ? await approve(s, r.id) : null;
    const pd = r?.ok ? await pay(s, r.id, "2032-01-25") : null;
    const pr = it?.ytdJson?.prior ?? {};
    chk(`S5.${s}`, `รอบ ม.ค. 2032 ระบบ ${s}: ยอดสะสม 2032 = รอบ ธ.ค. ที่จ่าย 2032-01-05 (30,000 ฿ · ${pw.toLocaleString("en-US")}) ⇒ ภาษี (355,000 − ${pw.toLocaleString("en-US")}) ÷ 12 = 28,160`, Number(it?.whtSatang) === exp && pr.incomeSatang === M && pr.whtSatang === pw && ap?.ok === true && pd?.ok === true, { wht: exp, prior: [M, pw] }, { r: r?.ok ? "ok" : r, wht: it?.whtSatang, prior: pr, ap, pd });
  }

  // ── S6 แบบฟอร์ม: 1ก · 50 ทวิ · ปีสลิป ตรงกันหลังแต่ละทาง ──
  const PROFILE = { taxId: "0105555000013", branchNo: "000000", employerName: "บริษัท คิวซี จ่ายข้ามปี จำกัด", employerAddress: "1 ถนนทดสอบ แขวงทุ่งพญาไท เขตราชเทวี กรุงเทพมหานคร 10400", deptName: "สำนักงานใหญ่", lto: false, branchType: "", rdUserId: "QCREF00000000000034", rdFormFlag: 1, ssoAccountNo: "9876543210", ssoBranchNo: "000000", ssoEncoding: "TIS620", ssoWageMode: "CLAMPED", signerName: "นายผู้ลงนาม ทดสอบ", certPrefix: "HR50" };
  for (const [s, decWht, janWht] of [["A", 17_083, 28_160], ["B", 17_084, 28_160]] as const) {
    await FS.saveFilingProfile(c(s), V, PROFILE);
    await P.hrEmployee.update({ where: { id: E[s] }, data: { nationalId: s === "A" ? "1102000123454" : "3100600999991", subdistrict: "ทุ่งพญาไท", district: "ราชเทวี", province: "กรุงเทพมหานคร", postcode: "10400" } });
    await FS.saveFilingPerson(c(s), V, { employeeId: E[s], title: "นาย", firstName: `ทดสอบ${s}`, lastName: "ข้ามปี" });
    const sumOf = (pv: Any, k: string) => ((pv?.rows ?? []) as Any[]).filter((r) => r.employeeId === E[s]).reduce((t, r) => t + Number(r[k] ?? 0), 0);
    const p32 = await FS.previewFiling(c(s), V, { kind: "PND1A", period: "2032" });
    const p31 = await FS.previewFiling(c(s), V, { kind: "PND1A", period: "2031" });
    const is = await FS.issueTaxCertificate(c(s), V, { employeeId: E[s], taxYear: 2032, kind: "ANNUAL" }, { now: NOW }).catch((e: unknown) => ({ ok: false, reason: errText(e) }));
    const cert = is?.ok ? (((await P.hrTaxCertificate.findUnique({ where: { id: is.certId } })) as Any)?.contentJson ?? null) : null;
    const h = await PS.slipHistory(c(s), V, { employeeId: E[s], taxYear: 2032 }).catch((e: unknown) => ({ ok: false, reason: errText(e) }));
    const y = h?.year ?? {};
    const inc32 = 2 * M;
    const tax32 = decWht + janWht;
    chk(`S6.${s}`, `ระบบ ${s}: ปี 2032 — 1ก = 50 ทวิ = ปีสลิป = 60,000 ฿ / ภาษี ${tax32.toLocaleString("en-US")} (ธ.ค. ${decWht.toLocaleString("en-US")} + ม.ค. ${janWht.toLocaleString("en-US")}) · ปี 2031 ไม่มีรอบ ธ.ค. (ก.ย.–พ.ย. + ยอดยกมา)`, all({
      p1a: sumOf(p32, "amountSatang") === inc32 && sumOf(p32, "taxSatang") === tax32,
      cert: cert?.totalSatang === inc32 && cert?.totalTaxSatang === tax32,
      slip: h?.ok === true && y.incomeSatang === inc32 && y.taxSatang === tax32 && y.count === 2,
      y31: sumOf(p31, "taxSatang") === OPEN.whtSatang + 3 * 17_084 && sumOf(p31, "amountSatang") === OPEN.incomeSatang + 3 * M,
    }), { inc32, tax32 }, { p32: [sumOf(p32, "amountSatang"), sumOf(p32, "taxSatang")], p31: [sumOf(p31, "amountSatang"), sumOf(p31, "taxSatang")], cert: [cert?.totalSatang, cert?.totalTaxSatang, is?.ok ? "" : is], slip: [h?.ok, y.incomeSatang, y.taxSatang, y.count] });
  }
  void payOnly;

  // ═══ รอบแก้ (TAXOPT-REVIEW) ═══
  // ── S7 ข้อ 4: action ของกล่อง ต้องผ่านด่านความลับเงินเดือน (OWNER หรือ hr.payroll.read) แบบเดียวกับปุ่มจ่าย ──
  {
    const mgr = await fx.mkUser(TT, "mgrnoread", `QC TX3 mgr ${tag}`, "MANAGER", ["*"], { "hr.payroll.pay": true, "hr.payroll.reverse": true, "hr.payroll.create": true });
    const YA = (await import("@/lib/modules/hr/payroll-pay-year-actions")) as Any;
    const form = (choice: string) => { const f = new FormData(); for (const [k, v] of Object.entries({ systemId: S.M, runId: dec.M!, paidOn: "2032-01-05", financeAccountId: FIN.M!, yearChoice: choice, yearReason: "ผู้จัดการจ่ายตามเดิม" })) f.set(k, v); return f; };
    const asWho = (cookie: string, choice: string): Promise<Any> => inScope<Any>(cookie, `/app/sys/${S.M}/hr/payroll`, () => YA.payRunV2YearAction(form(choice))).catch((e: unknown) => ({ ok: false, reason: `THROW ${errText(e)}` }));
    const m1 = await asWho(mgr.cookie, "pay_as_calculated");
    const m2 = await asWho(mgr.cookie, "recalculate");
    const o1 = await asWho(owner.cookie, "pay_as_calculated");
    const st = (await runOf(dec.M))?.status;
    chk("S7.1", "MANAGER มี hr.payroll.pay/reverse/create แต่ไม่มี hr.payroll.read: กล่องเลือกปีภาษี (จ่ายตามเดิม · คำนวณใหม่) ⇒ RUN2_TEXT.no ทั้งสองทาง · รอบยัง APPROVED · control: เจ้าของผ่านด่านไปถึงบริการ (PAY_DATE ของวันจริง)", all({ m1: m1?.ok === false && m1?.reason === PAY.RUN2_TEXT?.no, m2: m2?.ok === false && m2?.reason === PAY.RUN2_TEXT?.no, owner: o1?.ok === false && o1?.code === "PAY_DATE", st: st === "APPROVED" }), "refused", { m1, m2, o1, st });
  }
  // ── S8 ข้อ 8: จ่าย (แท็บหนึ่ง) แล้ว "คำนวณใหม่" (อีกแท็บที่ยังเห็น APPROVED) ⇒ ปฏิเสธ ไม่กลับรอบที่จ่ายแล้ว ──
  {
    const k1 = await pay("R", dec.R!, "2032-01-05", { yearChoice: "pay_as_calculated", yearReason: "แท็บหนึ่งจ่ายตามเดิม" });
    const k2 = await pay("R", dec.R!, "2032-01-05", { yearChoice: "recalculate" });
    const run = await runOf(dec.R);
    const drafts = (await rows(`SELECT count(*)::int AS n FROM "HrPayrollRun" WHERE "systemId" = $1 AND "periodKey" = '2031-12' AND status = 'DRAFT'::"PayrollRunStatus"`, S.R))[0]?.n;
    chk("S8.1", "control (ทีละขั้น): จ่ายตามเดิมแล้ว ⇒ คำนวณใหม่: ปฏิเสธ ALREADY_PAID · รอบยัง PAID · รายการจ่ายยังอยู่ · ไม่มีร่างใหม่", all({ k1: k1?.ok === true, k2: k2?.ok === false && k2?.code === "ALREADY_PAID", paid: run?.status === "PAID", entry: !!(await payEntry(dec.R!)), drafts: Number(drafts) === 0 }), "refused", { k1, k2, st: run?.status, drafts });
    const [w1, w2] = await Promise.all([pay("W", dec.W!, "2032-01-05", { yearChoice: "pay_as_calculated", yearReason: "พร้อมกันจ่ายตามเดิม" }), pay("W", dec.W!, "2032-01-05", { yearChoice: "recalculate" })]);
    const wr = await runOf(dec.W);
    const wDraft = Number((await rows(`SELECT count(*)::int AS n FROM "HrPayrollRun" WHERE "systemId" = $1 AND "periodKey" = '2031-12' AND status = 'DRAFT'::"PayrollRunStatus"`, S.W))[0]?.n);
    const payWon = wr?.status === "PAID" && w1?.ok === true && w2?.ok === false && wDraft === 0;
    const recalcWon = wr?.status === "REVERSED" && w2?.ok === true && w1?.ok === false && wDraft === 1 && !(await payEntry(dec.W!));
    chk("S8.2", "จ่าย + คำนวณใหม่พร้อมกัน ⇒ ชนะทางเดียว (PAID ไม่มีร่างใหม่ หรือ REVERSED + ร่างใหม่ + ไม่มีรายการจ่าย) · ไม่มีรอบที่จ่ายแล้วถูกกลับ", payWon || recalcWon, "one winner", { w1, w2, st: wr?.status, wDraft });
  }
  // ── S9 ข้อ 9: งวดบัญชีของวันตั้งค้างรอบใหม่ (2031-12) ปิด ⇒ บอกตอนคำนวณใหม่ ก่อนกลับอะไร ──
  {
    await P.accountPeriod.create({ data: { tenantId: TT, systemId: BK.K, periodKey: "2031-12", status: "CLOSED", closedAt: new Date() } });
    const r = await pay("K", dec.K!, "2032-01-05", { yearChoice: "recalculate" });
    const run = await runOf(dec.K);
    const n = Number((await rows(`SELECT count(*)::int AS n FROM "HrPayrollRun" WHERE "systemId" = $1 AND "periodKey" = '2031-12'`, S.K))[0]?.n);
    chk("S9.1", "งวดบัญชี 2031-12 ปิด: คำนวณใหม่ ⇒ PERIOD_CLOSED ข้อความคงที่ (บอกให้เปิดงวดหรือจ่ายตามเดิม) · รอบเดิมยัง APPROVED · ไม่มีรอบใหม่", all({ code: r?.ok === false && r?.code === "PERIOD_CLOSED" && r?.note === PAY.PAY_YEAR_TEXT?.recalcPeriodClosed, st: run?.status === "APPROVED", none: n === 1 }), "refused before reversing", { r, st: run?.status, n });
    const k2 = await pay("K", dec.K!, "2032-01-05", { yearChoice: "pay_as_calculated", yearReason: "งวดปิดแล้วจ่ายตามเดิม" });
    chk("S9.2", "control: ทาง \"จ่ายตามที่คำนวณไว้\" ยังใช้ได้ (รายการจ่ายลง 2032-01-05 — งวด 2032-01 เปิด)", k2?.ok === true && (await runOf(dec.K))?.status === "PAID", "PAID", k2);
  }
  // ── S10 ข้อ 12: หมายเหตุในรอบที่ภาษีรวมยอดสะสมจากรอบที่จ่ายข้ามปี ──
  {
    const cb = typeof PAY.payYearCatchUpOf === "function" ? await PAY.payYearCatchUpOf(c("B"), jan.B) : "missing";
    const ca = typeof PAY.payYearCatchUpOf === "function" ? await PAY.payYearCatchUpOf(c("A"), jan.A) : "missing";
    const ui = (await import("node:fs")).readFileSync("src/lib/modules/hr/payroll-run-ui.tsx", "utf8");
    chk("S10.1", "รอบ ม.ค. 2032 ระบบ B (รอบ ธ.ค. จ่ายตามเดิมเมื่อ 2032-01-05) ⇒ หมายเหตุ [{2031-12, 2032-01-05}] · ระบบ A (คำนวณใหม่ = วันจ่ายตามแผนปี 2032) ⇒ ไม่มี · หน้ารอบแสดง PayYearCatchUpNote", all({ b: canon(cb) === canon([{ periodKey: "2031-12", paidOn: "2032-01-05" }]), a: canon(ca) === canon([]), ui: /<PayYearCatchUpNote\b/.test(ui) }), { b: [{ periodKey: "2031-12", paidOn: "2032-01-05" }], a: [] }, { cb, ca });
  }
  // ── S11 ข้อ 13: รอบที่ไม่มีสมุด จ่าย "วันนี้" ข้ามปีภาษี ⇒ ต้องเลือกเหมือนกัน ──
  {
    const q0 = await PAY.markPaidRun(c("Q"), dec.Q!, { actor, viewer: V, now: NOW }).catch((e: unknown) => ({ ok: false, code: "THROW", note: errText(e) }));
    const st0 = (await runOf(dec.Q))?.status;
    const q1 = await PAY.markPaidRun(c("Q"), dec.Q!, { actor, viewer: V, now: NOW, yearChoice: "pay_as_calculated", yearReason: "ไม่มีสมุดจ่ายตามเดิม" }).catch((e: unknown) => ({ ok: false, code: "THROW", note: errText(e) }));
    const run = await runOf(dec.Q);
    const au = (await audits("hr.payroll.pay.yearKeep")).find((a) => a.targetId === dec.Q);
    chk("S11.1", "รอบไม่มีสมุด (แผน 2031-12-25) ทำจ่ายวันที่ 2033-01-10 ⇒ PAY_YEAR_CHANGED ไม่เขียนอะไร · จ่ายตามเดิม + เหตุผล ⇒ PAID · วันจ่ายของรอบ = 2033-01-10 (นับในปีที่จ่าย) · AuditLog noBook", all({ ask: q0?.ok === false && q0?.code === "PAY_YEAR_CHANGED" && st0 === "APPROVED", paid: q1?.ok === true && run?.status === "PAID", day: bkk(run?.payDate) === "2033-01-10", audit: au?.after?.noBook === true && au?.after?.reason === "ไม่มีสมุดจ่ายตามเดิม" }), "asked then paid", { q0, st0, q1, st: run?.status, day: bkk(run?.payDate), au: au?.after });
  }

  // ═══ TAXOPT2 ═══
  // ── S12 งาน 2: กล่องเลือกปีภาษี — ทาง (ก) ป้าย "แนะนำ" · ทาง (ข) คำเตือนไม่แนะนำเป็นวิธีปกติ (ข้อความจาก messages th/en · ไม่มีข้อความไทยในโค้ดหน้าจอ) ──
  {
    const fs = await import("node:fs");
    const ui = fs.readFileSync("src/lib/modules/hr/payroll-pay-year-ui.tsx", "utf8");
    const th = (JSON.parse(fs.readFileSync("src/messages/th/common.json", "utf8")) as Any).hr?.payyear ?? {};
    const en = (JSON.parse(fs.readFileSync("src/messages/en/common.json", "utf8")) as Any).hr?.payyear ?? {};
    const inv = ((JSON.parse(fs.readFileSync("scripts/hr-ui-inventory.json", "utf8")) as Any).rows ?? []) as Any[];
    chk("S12.1", "ทาง (ก) มีป้าย \"แนะนำ\" (hr-payyear-recommended · t(\"recommended\") th แนะนำ / en Recommended) · ทาง (ข) มีคำเตือน (hr-payyear-keep-caution · ไม่แนะนำเป็นวิธีปกติ · ยังต้องมีเหตุผล) · ไม่มีอักษรไทยในโค้ดหน้าจอ · ทะเบียนปุ่ม 2 แถว wo TAXOPT2", all({
      badge: /data-testid="hr-payyear-recommended"[\s\S]{0,40}t\("recommended"\)/.test(ui) && th.recommended === "แนะนำ" && en.recommended === "Recommended",
      caution: /data-testid="hr-payyear-keep-caution"[\s\S]{0,40}t\("keepCaution"\)/.test(ui) && /ไม่แนะนำ/.test(th.keepCaution ?? "") && /เหตุผล/.test(th.keepCaution ?? "") && /Not recommended/.test(en.keepCaution ?? ""),
      order: ui.indexOf("hr-payyear-recommended") < ui.indexOf("hr-payyear-recalc\"") && ui.indexOf("hr-payyear-keep-caution") < ui.indexOf("hr-payyear-keep\""),
      noThai: !/[฀-๿]/.test(ui.replace(/\/\/[^\n]*/g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "")),
      inv: ["hr-payyear-recommended", "hr-payyear-keep-caution"].every((t) => inv.some((r) => r.testid === t && r.wo === "TAXOPT2")),
      reasonStill: /name="yearReason" required minLength=\{5\}/.test(ui),
    }), "wired", { th: [th.recommended, th.keepCaution], en: [en.recommended] });
  }

  // ── S13 งาน 3: ปีที่จ่ายมี 13 คราว (ธ.ค. 2031 จ่าย 5 ม.ค. 2032 + ม.ค.–ธ.ค. 2032 จ่ายวันที่ 25) — ภาษีหักทั้งปี = ภาษีของเงินได้ทั้งปีจริงไหม ──
  //   ภาษีทั้งปีจริง 2032 = 13 × 30,000 = 390,000 ฿ ⇒ สุทธิ 221,000 ⇒ 3,550 ฿ = 355,000 (oracleTax) · ลำดับคาด = ห่วงโซ่ (ภาษีทั้งปี − หักแล้ว) ÷ (12 − m + 1) ปัดครึ่งขึ้น ·
  //   รอบ ธ.ค. ที่คำนวณใหม่ (ก): เดือนที่ 1 · ประมาณการ 12 คราว (360,000 ฿ — ยังไม่รู้ว่าจะมีคราวที่ 13) · รอบ ม.ค. ปกติ: เดือนที่ 1 · ประมาณการ 13 คราว (สะสม + ปัจจุบัน + 11)
  const T13 = oracleTax(13 * M, 2_000_000);
  const chain = (first: number[], annual: number, fromM: number): number[] => {
    const w = [...first];
    for (let m = fromM; m <= 12; m++) {
      const k = 12 - m;
      const due = annual - w.reduce((n, x) => n + x, 0);
      w.push(due <= 0 ? 0 : Math.floor((2 * due + (k + 1)) / (2 * (k + 1))));
    }
    return w;
  };
  // วันจ่ายจริง = วันที่ของรายการจ่าย (hr-payroll#<run>#pay) — ตัวอ่านเดียวกับ 1ก/50 ทวิ (รอบ ธ.ค. ของ B: แผน 2031-12-25 จ่ายจริง 2032-01-05)
  const year32 = async (s: "A" | "B") => {
    const rs = await rows(`SELECT r.id, r."periodKey", r."payDate", r.status::text AS status, i."whtSatang", i."ytdJson" FROM "HrPayrollRun" r JOIN "HrPayrollItem" i ON i."runId" = r.id WHERE r."systemId" = $1 AND r.status = 'PAID'::"PayrollRunStatus"`, S[s]);
    for (const r of rs) r.paidDay = bkk((await payEntry(r.id))?.date ?? r.payDate);
    return rs.filter((r) => r.paidDay.startsWith("2032")).sort((a, b) => (a.paidDay < b.paidDay ? -1 : a.paidDay > b.paidDay ? 1 : 0));
  };
  for (const [s, firstWht, label] of [["A", 17_083, "(ก) คำนวณใหม่"], ["B", 17_084, "(ข) จ่ายตามเดิม"]] as const) {
    for (let mo = 2; mo <= 12; mo++) {
      const pk = `2032-${String(mo).padStart(2, "0")}`;
      const r = await create(s, pk, `${pk}-25T05:00:00Z`);
      if (!r?.ok) throw new Error(`create ${s} ${pk}: ${short(r)}`);
      const ap = await approve(s, r.id);
      if (!ap?.ok) throw new Error(`approve ${s} ${pk}: ${short(ap)}`);
      const pd = await pay(s, r.id, `${pk}-25`);
      if (!pd?.ok) throw new Error(`pay ${s} ${pk}: ${short(pd)}`);
    }
    const ys = await year32(s);
    const w = ys.map((r) => Number(r.whtSatang));
    const exp = chain([firstWht, 28_160], T13, 2);
    const first = ys[0];
    const jan = ys[1];
    const fy = first?.ytdJson ?? {};
    const jy = jan?.ytdJson ?? {};
    chk(`S13.${s}`, `${label}: ปี 2032 จ่าย 13 คราว · รอบแรก (งวด 2031-12 จ่าย 5 ม.ค.) ${s === "A" ? "เดือนที่ 1 ของ 2032 · คราวที่เหลือ 11 · ประมาณการ 12 คราว 360,000 ฿" : "คิดด้วยปี 2031 (เดือนที่ 12 · คราวที่เหลือ 0 · ยอดสะสม 2031)"} · รอบ ม.ค. ปกติ เดือนที่ 1 · คราวที่เหลือ 11 · ประมาณการ 13 คราว 390,000 ฿ · ลำดับ = ห่วงโซ่ · Σ ภาษีหักปี 2032 = ${T13.toLocaleString("en-US")} = ภาษีของเงินได้ทั้งปีจริง (ไม่มีการคูณ 12 ผิด/นับงวดซ้ำ — ธันวาคมปรับให้ตรง)`, all({
      count: ys.length === 13,
      firstRun: s === "A" ? fy.monthIndex === 1 && fy.remainingMonths === 11 && fy.projectedIncomeSatang === 12 * M && fy.prior?.incomeSatang === 0 : fy.monthIndex === 12 && fy.remainingMonths === 0,
      janRun: jy.monthIndex === 1 && jy.remainingMonths === 11 && jy.projectedIncomeSatang === 13 * M && jy.prior?.incomeSatang === M,
      laterProjected: ys.slice(2).every((r) => r.ytdJson?.projectedIncomeSatang === 13 * M),
      dec: ys[12]?.ytdJson?.monthIndex === 12 && ys[12]?.ytdJson?.remainingMonths === 0,
      seq: canon(w) === canon(exp),
      total: w.reduce((n, x) => n + x, 0) === T13 && T13 === 355_000,
    }), { exp, total: T13 }, { w, total: w.reduce((n, x) => n + x, 0), first: [fy.monthIndex, fy.remainingMonths, fy.projectedIncomeSatang], jan: [jy.monthIndex, jy.remainingMonths, jy.projectedIncomeSatang] });
  }

  // ── S14 งาน 3: จ่ายทุกงวดวันที่ 5 ของเดือนถัดไป — ปี 2032 มี 12 คราว (งวด 2031-12 … 2032-11) ──
  //   ภาษีทั้งปีจริง = 12 × 30,000 = 360,000 ฿ ⇒ สุทธิ 191,000 ⇒ 2,050 ฿ = 205,000 · ทุกรอบเดือนที่ m (วันจ่าย) · ประมาณการ 12 คราว
  {
    const pks = ["2031-12", ...Array.from({ length: 11 }, (_, i) => `2032-${String(i + 1).padStart(2, "0")}`)];
    const asked: string[] = [];
    for (const pk of pks) {
      const [y, mo] = pk.split("-").map(Number) as [number, number];
      const payDay = `${mo === 12 ? y + 1 : y}-${String(mo === 12 ? 1 : mo + 1).padStart(2, "0")}-05`;
      const r = await create("F", pk, `${payDay}T05:00:00Z`);
      if (!r?.ok) throw new Error(`create F ${pk}: ${short(r)}`);
      const ap = await approve("F", r.id);
      if (!ap?.ok) throw new Error(`approve F ${pk}: ${short(ap)}`);
      const pd = await pay("F", r.id, payDay);
      if (!pd?.ok) asked.push(`${pk}:${pd?.code}`);
    }
    const T12 = oracleTax(12 * M, 2_000_000);
    const ys = (await rows(`SELECT r."periodKey", r."payDate", i."whtSatang", i."ytdJson" FROM "HrPayrollRun" r JOIN "HrPayrollItem" i ON i."runId" = r.id WHERE r."systemId" = $1 AND r.status = 'PAID'::"PayrollRunStatus" ORDER BY r."payDate"`, S.F)).filter((r) => bkk(r.payDate).startsWith("2032"));
    const w = ys.map((r) => Number(r.whtSatang));
    const exp = chain([], T12, 1);
    chk("S14.1", `จ่ายวันที่ 5 ของเดือนถัดไป: ปี 2032 = 12 คราว (ไม่ถามเลือกปี — วันจ่ายตามแผนอยู่ปี 2032 อยู่แล้ว) · เดือนที่ 1…12 ตามวันจ่าย · ประมาณการ 12 คราว 360,000 ฿ ทุกรอบ · ลำดับ = ห่วงโซ่ · Σ = ${T12.toLocaleString("en-US")} = ภาษีของเงินได้ทั้งปีจริง`, all({
      noAsk: asked.length === 0,
      count: ys.length === 12,
      months: canon(ys.map((r) => r.ytdJson?.monthIndex)) === canon([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      projected: ys.every((r) => r.ytdJson?.projectedIncomeSatang === 12 * M),
      seq: canon(w) === canon(exp),
      total: w.reduce((n, x) => n + x, 0) === T12 && T12 === 205_000,
    }), { exp, total: T12 }, { asked, w, total: w.reduce((n, x) => n + x, 0) });
  }
}

// รอบแก้ ▸ ขอบเขตคำขอของ Next (cookie ของผู้ใช้) — เหมือน qc-hr-priv-2 · ใช้เรียก server action ตรง
const NX = (await Promise.all(["app-render/work-async-storage.external.js", "app-render/work-unit-async-storage.external.js", "web/spec-extension/cookies.js"].map((p) => import(`next/dist/server/${p}` as string).catch(() => null)))) as Any[];
async function inScope<R>(cookie: string, pathname: string, fn: () => Promise<R>): Promise<R> {
  const [nw, nu, nc] = NX;
  if (!nw?.workAsyncStorage || !nu?.workUnitAsyncStorage || !nc?.RequestCookies) throw new Error("no Next request scope");
  const req = new Request(`http://qc.local${pathname}`, { headers: { cookie } });
  const jar = new nc.RequestCookies(req.headers);
  const ws = { route: pathname, page: `${pathname}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search: "" } };
  return nw.workAsyncStorage.run(ws, () => nu.workUnitAsyncStorage.run(unit, fn));
}

async function cleanup(): Promise<string[]> {
  const left: string[] = [];
  if (fx.tenants.length) {
    const inList = fx.tenants.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select distinct table_name from information_schema.columns where table_schema = current_schema() and column_name='tenantId'`).catch(() => [])) as Any[])
      .map((r) => String(r.table_name)).filter((t) => /^[A-Za-z_]+$/.test(t));
    for (let pass = 0; pass < 4; pass += 1) {
      await P.$transaction(async (tx: Any) => {
        await tx.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', 'on', true)`);
        await tx.$executeRawUnsafe(`UPDATE "AccountJournalEntry" SET "reversalOfId" = NULL WHERE "tenantId" IN (${inList})`);
      }).catch(() => null);
      for (const t of tables)
        await P.$transaction(async (tx: Any) => {
          await tx.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', 'on', true)`);
          await tx.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`);
        }).catch(() => null);
    }
    for (const t of tables) {
      const r = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" IN (${inList})`).catch(() => [{ n: -1 }])) as Any[];
      if (Number(r?.[0]?.n ?? 0) !== 0) left.push(`${t}=${r?.[0]?.n}`);
    }
  }
  await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE $1`, `${LAW_KEY}-%`).catch(() => null);
  const lawLeft = Number(((await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "HrLawTable" WHERE "sourceKey" LIKE 'qc-tx3-%'`).catch(() => [{ n: -1 }])) as Any[])[0]?.n ?? -1);
  const actAfter = Number(((await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "HrLawTable" WHERE status = 'ACTIVE'`).catch(() => [{ n: -1 }])) as Any[])[0]?.n ?? -1);
  if (lawLeft !== 0) left.push(`HrLawTable(qc-tx3)=${lawLeft}`);
  if (actBefore >= 0 && actAfter !== actBefore) left.push(`ACTIVE law ${actBefore}→${actAfter}`);
  return left;
}

try {
  await runDb();
} catch (e) {
  crashed = errText(e);
  console.log(`💥 harness: ${crashed}`);
  chk("FATAL", "ชุดทดสอบล้มกลางทาง", false, "no throw", crashed);
} finally {
  let left: string[] = [];
  try {
    left = await cleanup();
  } catch (e) {
    left = [`cleanup threw: ${errText(e)}`];
  }
  await cleanupFx(P, fx, SLUG);
  left.push(...(await residueOf(P, fx, SLUG, SLUG_PREFIX)));
  chk("Z1", "ไม่มีของค้าง (ร้านทิ้ง · กฎหมาย QC · ผู้ใช้)", left.length === 0, "none", left.join(",") || "clean");
}
const bad = cks.filter((x) => !x.ok);
console.log(`\nสรุป TAXOPT F3: ผ่าน ${cks.length - bad.length}/${cks.length}${bad.length ? ` · ตก ${bad.map((x) => x.id).join(" ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: SUITE, total: cks.length, passed: cks.length - bad.length, failed: bad.map((x) => x.id), residue: cks.find((x) => x.id === "Z1")?.ok ? 0 : 1 })}`);
await P.$disconnect?.().catch?.(() => {});
process.exit(bad.length ? 1 : 0);
