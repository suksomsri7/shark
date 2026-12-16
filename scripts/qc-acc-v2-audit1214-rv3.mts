// QC audit 1214 รอบแก้ RV3 — ข้อของผู้ตรวจอิสระรอบ 3 (AUDIT-1214-REVIEW3.md) + ผลด่านรวม (AUDIT-1214-FINAL-GATE.md "พบ 1/2")
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-rv3.mts
//   ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้ · RV3_ONLY=M1,M2 รันเฉพาะส่วน
//   ส่วน S2 ใช้ร้านสมาชิก QC (seed-member-qc) — สิ่งที่สร้างลบตอนจบ
//   M1   ตัวปิดบังเงินเดือน fail-closed: JV รุ่น 1 ไม่มีคีย์ที่รอบจ่ายผูก (HrPayrollRun.journalEntryId) + ใบกลับรายการ · ทุกตัวอ่าน · approveRunV2 ลงแบบมีคีย์
//   S5   บัญชีย่อยลูกหนี้/เจ้าหนี้ปิดบังบรรทัดเงินเดือน
//   M2   รายการลงบัญชีที่ล้มไม่กันปิดงวดตลอดกาล: งวดที่ปิดแล้ว · ไม่มีตัวรับ · รับทราบ (มีเหตุผล/สิทธิ์/audit) · หลายสมุด
//   S4   ลองใหม่ไม่แย่งแถวที่ถือ lease
//   S1   บิลร้านลงห้องข้ามสมุด = ทางเดิม (ไม่โอนลูกหนี้ข้ามเล่ม) · ปัดเศษไม่ลงบรรทัด POS_CHARGE
//   S2   REST wallet.apply + บัตรกำนัลบนบิล SHARK POS = ปฏิเสธ (ไม่ลงรายได้/ภาษีขายซ้ำ) · บิลภายนอกใช้ได้
//   S6   การรับทราบของเจ้าของผ่านคีย์ API = ปฏิเสธ · นักบัญชีผ่านคีย์ได้
//   S7   action ฝั่งจ่ายที่เหลือตรวจฝั่งของเอกสาร
//   F2   ใบสั่งซื้อจากฟอร์ม → อนุมัติแล้ว (ไม่ใช่รอชำระเงิน) → รับสินค้าได้
//   SF7  รอบเงินเดือนที่อนุมัติแต่ไม่ได้ลงบัญชี → แสดงเหตุผล + ลงบัญชีตอนนี้เมื่อเชื่อมสมุด
//   SF3  ข้อเสนออนุมัติของผู้ช่วยผูก contentHash · ตีกลับเทียบ hash
//   F1   ชั้น layout เว้นโซนปุ่มลอย (ตรวจโค้ด — ภาพจริงตรวจด้วย Playwright)
import { readFileSync } from "node:fs";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 700);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
const tryChk = async (id: string, name: string, fn: () => Promise<[boolean, unknown?]>) => {
  try {
    const [ok, d] = await fn();
    chk(id, name, ok, d ?? "");
  } catch (e) {
    chk(id, name, false, `THROW ${e instanceof Error ? e.message : String(e)}`.slice(0, 500));
  }
};
console.log(`\n===== QC audit 1214 RV3 =====\n🗄️  DB QC: ${host}\n`);
const ONLY = (process.env.RV3_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const src = (p: string) => readFileSync(p, "utf8");

let tid = "";
let prismaRef: Any = null;
const memberCleanup: (() => Promise<void>)[] = [];
try {
  const shop = await F.setupWhtShop("QC audit1214 rv3", "qc-a1214rv3");
  const { prisma, SYS, ctx, owner, cust, expLedger, vJur } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const P = prisma as Any;
  const stamp = Date.now().toString(36);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const sysSvc: Any = await import("@/lib/modules/system/service" as string);
  const gl: Any = await import("@/lib/modules/account/gl" as string);
  const idem = () => ({ "idempotency-key": `rv3-${Date.now()}-${Math.random().toString(16).slice(2)}` });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : idem()) };
    let b: string | undefined;
    if (body !== undefined) {
      b = JSON.stringify(body);
      headers["content-type"] = "application/json";
    }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const segs = path.split("?")[0]!.split("/").filter(Boolean);
    const res = await route[method]!(req, { params: Promise.resolve({ path: segs }) });
    const text = await res.text();
    let parsed: Any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { _raw: text };
    }
    return { status: res.status as number, body: parsed };
  };
  const mkKey = async (name: string, scopes: string[], createdById: string | null = owner.id) =>
    (await ak.createApiKey({ tenantId: tid }, `RV3 ${name} ${stamp}`, { scopes, systemId: SYS, ...(createdById ? { createdById } : {}) })).rawKey as string;
  const payDay = new Date("2026-09-25T10:00:00+07:00");
  const from = new Date("2026-09-01T00:00:00+07:00");
  const to = new Date("2026-09-30T23:59:59.999+07:00");

  // ═══ M1 + S5 ═══
  if (on("M1")) {
    console.log("\nM1 ตัวปิดบังเงินเดือน fail-closed (JV รุ่น 1 ไม่มีคีย์ + ใบกลับรายการ):");
    const J: Any = await import("@/lib/modules/account/journal-v2" as string);
    const BR: Any = await import("@/lib/modules/account/books-report" as string);
    const BX: Any = await import("@/lib/modules/account/books-export" as string);
    const AC: Any = await import("@/lib/modules/account/accountant" as string);
    const ZIP: Any = await import("@/lib/core/zip" as string);
    const PMK: Any = await import("@/lib/modules/account/payroll-mask" as string);
    const LABEL = PMK.PAYROLL_MASK_LABEL as string;
    const hr = await sysSvc.createSystem(tid, "HR", `HR RV3 ${stamp}`);
    // ข้อมูลเก่าบน production: postPayrollJV (ไม่มีคีย์) + รอบที่ผูก journalEntryId
    const legacy = (await gl.postPayrollJV(ctx, { payDate: payDay, periodKey: "2026-09", grossSatang: 3_000_000, ssoEmployeeSatang: 75_000, ssoEmployerSatang: 75_000, whtSatang: 120_000, netSatang: 2_805_000 })).entryId as string;
    await P.hrPayrollRun.create({ data: { tenantId: tid, systemId: hr.id, periodKey: "2026-09", payDate: payDay, status: "APPROVED", totalGrossSatang: 3_000_000, totalNetSatang: 2_805_000, journalEntryId: legacy } });
    const legRow = await P.accountJournalEntry.findUnique({ where: { id: legacy }, select: { refType: true, idempotencyKey: true, docNo: true } });
    chk("M1.0", "ฟิกซ์เจอร์: JV รุ่น 1 ไม่มีเครื่องหมาย (refType AccountManualJV · คีย์ไม่มี #HR_PAYROLL_V1:) — รูปเดียวกับข้อมูลเก่า", legRow?.refType === "AccountManualJV" && !(legRow.idempotencyKey ?? "").includes("#HR_PAYROLL_V1:"), legRow);
    // JV มือที่ไม่ใช่เงินเดือน (ความจำเดียวกัน) — ต้องไม่ถูกปิด
    const ctrl = (await gl.postPayrollJV(ctx, { payDate: payDay, periodKey: "2026-09", grossSatang: 100_000, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 100_000 })).entryId as string;
    const dM = await J.journalEntryDetail(ctx, legacy);
    const dF = await J.journalEntryDetail(ctx, legacy, { showPayroll: true });
    chk("M1.1", "ใบสำคัญ: JV รุ่น 1 ที่รอบจ่ายผูก = บรรทัดเดียว ป้ายจำกัดสิทธิ์ · ยอดรวมเท่าเดิม", dM?.payrollMasked === true && dM.lines.length === 1 && dM.lines[0].name === LABEL && dM.totalDebit === dF.totalDebit, { masked: dM?.payrollMasked, n: dM?.lines?.length });
    chk("M1.2", "positive control: showPayroll เห็นครบ · JV มือที่รอบไม่ได้ผูก (ความจำเหมือนกัน) ไม่ถูกปิด", dF.payrollMasked !== true && dF.lines.length >= 4 && (await J.journalEntryDetail(ctx, ctrl))?.payrollMasked !== true, { f: dF.lines.length });
    const list = await J.listJournalPaged(ctx, { pageSize: 100 });
    const lr = list.rows.find((r: Any) => r.id === legacy);
    chk("M1.3", "รายการสมุดรายวัน: แถว JV รุ่น 1 ที่ผูกรอบ = ปิดบัง", lr?.payrollMasked === true && lr.lines.length === 1, { masked: lr?.payrollMasked });
    const rev = await gl.reverseEntry(ctx, legacy, "QC RV3 กลับรายการ");
    const revId = rev.entryId as string;
    const rM = await J.journalEntryDetail(ctx, revId);
    chk("M1.4", "ใบกลับรายการของ JV เงินเดือน (คีย์ …#REVERSAL: ไม่มีเครื่องหมาย) = ปิดบังด้วย", rM?.payrollMasked === true && rM.lines.length === 1, { masked: rM?.payrollMasked, key: (await P.accountJournalEntry.findUnique({ where: { id: revId }, select: { idempotencyKey: true } }))?.idempotencyKey });
    const l2130 = await P.accountLedger.findFirst({ where: { systemId: SYS, code: "2130" }, select: { id: true } });
    const toAll = new Date("2026-12-31T23:59:59+07:00");
    const glM = await J.generalLedger(ctx, { accountId: l2130.id, from, to: toAll });
    const g1 = glM.rows.filter((r: Any) => r.entryId === legacy || r.entryId === revId);
    chk("M1.5", "แยกประเภท (2130): คำอธิบายบรรทัด JV รุ่น 1 + ใบกลับ = ป้าย", g1.length === 2 && g1.every((r: Any) => r.memo === LABEL), g1.map((r: Any) => r.memo));
    const led = await BR.ledgerBookAll(ctx, { from, to: toAll });
    const ledLines = led.flatMap((a: Any) => a.lines).filter((l: Any) => l.docNo === legRow.docNo);
    chk("M1.6", "แยกประเภททั้งเล่ม (พิมพ์/ส่งออก): บรรทัดของ JV รุ่น 1 = ป้าย", ledLines.length >= 4 && ledLines.every((l: Any) => l.memo === LABEL), ledLines.map((l: Any) => l.memo));
    const jb = await BR.journalBookAll(ctx, { from, to: toAll });
    const jbE = jb.entries.find((e: Any) => e.id === legacy);
    const jbR = jb.entries.find((e: Any) => e.id === revId);
    chk("M1.7", "สมุดรายวันแบบเต็ม: JV รุ่น 1 + ใบกลับ = บรรทัดเดียว", jbE?.lines.length === 1 && jbE.lines[0].accountName === LABEL && jbR?.lines.length === 1, { e: jbE?.lines?.length, r: jbR?.lines?.length });
    const readZip = (buf: Buffer) => Object.fromEntries((ZIP.readZipStore(buf) as Any[]).map((f) => [f.name, f.data.toString("utf8")]));
    const z = readZip((await BX.buildBooksArchive(ctx, { includeAttachments: false })).zip);
    const csv = z["สมุดรายวัน.csv"] ?? "";
    chk("M1.8", "ZIP สมุด: JV รุ่น 1 บรรทัดเดียว (ไม่มี 'เงินเดือนสุทธิ (จ่ายผ่านธนาคาร)')", csv.split("\r\n").filter((l: string) => l.includes(legRow.docNo)).length === 1 && !Object.values(z).some((t) => (t as string).includes("ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภงด.1)")), { lines: csv.split("\r\n").filter((l: string) => l.includes(legRow.docNo)).length });
    const pk = readZip((await AC.buildClosingPack(ctx, "2026-09")).zip);
    chk("M1.9", "ชุดปิดบัญชี: ไม่มีรายละเอียดบรรทัดเงินเดือนของ JV รุ่น 1", Object.values(pk).some((t) => (t as string).includes(LABEL)) && !Object.values(pk).some((t) => (t as string).includes("ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภงด.1)")), Object.keys(pk));
    const kJ = await mkKey("journal", ["account.journal.view"]);
    const r1 = await call("GET", `/journal/${legacy}`, kJ);
    chk("M1.10", "REST journal.get (คีย์ไม่มี hr.payroll.read): JV รุ่น 1 ปิดบัง", r1.status === 200 && r1.body?.data?.payrollMasked === true, { s: r1.status, m: r1.body?.data?.payrollMasked });
    const rr = await J.reverseJournalEntry(ctx, ctrl, "ตรวจ");
    const ctrl2 = (await gl.postPayrollJV(ctx, { payDate: payDay, periodKey: "2026-09", grossSatang: 50_000, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 50_000 })).entryId as string;
    await P.hrPayrollRun.create({ data: { tenantId: tid, systemId: hr.id, periodKey: "2026-08", payDate: payDay, status: "APPROVED", totalGrossSatang: 50_000, totalNetSatang: 50_000, journalEntryId: ctrl2 } });
    const rb = await J.reverseJournalEntry(ctx, ctrl2, "ตรวจ");
    chk("M1.11", "กลับรายการที่สมุดรายวัน: JV รุ่น 1 ที่รอบผูก = ปฏิเสธ (ให้กลับที่หน้าเงินเดือน) · JV มือทั่วไปกลับได้ (positive)", rr.ok === true && rb.ok === false && /เงินเดือน/.test(rb.reason ?? ""), { rr, rb });
    const pay = src("src/lib/modules/hr/payroll.ts");
    const v2 = pay.slice(pay.indexOf("const v1book = await payrollV1BookOf(ctx); // audit 1214 กลาง 18"), pay.indexOf("const linked = await tx.$executeRaw`"));
    chk("M1.12", "approveRunV2 (ทางไม่มี userId) ลงด้วย postPayrollV1KeyedJV (มีคีย์ = มีเครื่องหมาย) · ไม่เหลือผู้เรียก postPayrollJV", /postPayrollV1KeyedJV\(/.test(v2) && !/await postPayrollJV\(/.test(v2) && !/import \{[^}]*\bpostPayrollJV\b/.test(pay), v2.slice(0, 200));

    console.log("\nS5 บัญชีย่อยลูกหนี้/เจ้าหนี้:");
    const arId = await (await import("@/lib/modules/account/coa" as string) as Any).resolveMapping?.(ctx, "AR").catch(() => null);
    const ar = arId ? { id: arId } : await P.accountLedger.findFirst({ where: { systemId: SYS, code: "1100" }, select: { id: true } });
    const sal = await P.accountLedger.findFirst({ where: { systemId: SYS, code: "6000" }, select: { id: true } });
    const adv = (await gl.postManualJV(ctx, { date: payDay, book: "PAYMENTS", memo: "หักเงินทดรองพนักงาน", lines: [{ accountId: sal.id, debit: 20_000, credit: 0, note: "เงินเดือน" }, { accountId: ar.id, debit: 0, credit: 20_000, contactId: cust.id, note: "หักคืนเงินทดรอง นาย ก" }] })).entryId as string;
    await P.hrPayrollRun.create({ data: { tenantId: tid, systemId: hr.id, periodKey: "2026-07", payDate: payDay, status: "APPROVED", totalGrossSatang: 20_000, totalNetSatang: 20_000, journalEntryId: adv } });
    const sM = await BR.subsidiaryLedger(ctx, { side: "AR", from, to, contactId: cust.id });
    const sF = await BR.subsidiaryLedger(ctx, { side: "AR", from, to, contactId: cust.id, showPayroll: true });
    const lineM = sM.detail?.lines.find((l: Any) => l.credit === 20_000);
    const lineF = sF.detail?.lines.find((l: Any) => l.credit === 20_000);
    chk("S5.1", "บัญชีย่อย (ค่าเริ่ม = ปิดบัง): บรรทัดจากใบเงินเดือน คำอธิบาย = ป้าย · ยอดคงไว้", lineM?.memo === LABEL && sM.detail?.closing === sF.detail?.closing, { m: lineM?.memo, c: [sM.detail?.closing, sF.detail?.closing] });
    chk("S5.2", "positive control: showPayroll เห็นคำอธิบายจริง", /เงินทดรอง/.test(lineF?.memo ?? ""), lineF);
    // ของจริงของ JV รุ่น 1: Cr 2100 ประกันสังคมค้างนำส่ง (บัญชีคุมเจ้าหนี้) ไม่มีผู้ติดต่อ ⇒ บัญชีย่อยเจ้าหนี้ แถว "ไม่ระบุผู้ติดต่อ"
    const apM = await BR.subsidiaryLedger(ctx, { side: "AP", from, to, contactId: "none" });
    const apL = (apM.detail?.lines ?? []).filter((l: Any) => l.docNo === legRow.docNo);
    chk("S5.4", "บัญชีย่อยเจ้าหนี้ (ไม่ระบุผู้ติดต่อ): บรรทัด 2100 ของ JV รุ่น 1 ที่รอบผูก = ป้าย (ไม่ใช่ 'ประกันสังคมค้างนำส่ง')", apL.length >= 1 && apL.every((l: Any) => l.memo === LABEL), { n: apL.length, m: apL.map((l: Any) => l.memo), acct: apM.account?.code });
    chk("S5.3", "ทุกผู้เรียก subsidiaryLedger ส่ง showPayroll (หน้า · ชุดปิดบัญชี · REST)", /showPayroll: canSeePayroll\(mc\(auth\)\)/.test(src("src/app/app/sys/[id]/account/ledger/subsidiary/page.tsx")) && (src("src/lib/modules/account/accountant.ts").match(/subsidiaryLedger\(ctx, \{ side: "A[RP]", from, to, showPayroll: opts\.showPayroll \}\)/g) ?? []).length === 2 && /subsidiaryLedger\(ctx, \{[^}]*showPayroll: actorCanSeePayroll\(actor\)/.test(src("src/lib/modules/account/api/ops/gl-read.ts")), null);
  }

  // ── ฟิกซ์เจอร์ POS ที่ผูกสมุด (M2 · S4 · S1) ──
  const needPos = on("M2") || on("S4") || on("S1");
  let POS = "";
  let unit: Any = null;
  const mkSale = async (key: string, gross: number, posId = POS, paidAt: Date = new Date()) =>
    P.posSale.create({
      data: {
        tenantId: tid, unitId: unit.id, systemId: posId, idempotencyKey: `qc-rv3-${stamp}-${key}`, receiptNo: `QCRV3-${key}`, status: "PAID",
        subtotalSatang: gross, grandTotalSatang: gross, vatSatang: Math.round((gross * 7) / 107), paidAt,
        payments: { create: [{ tenantId: tid, unitId: unit.id, type: "CASH", amountSatang: gross }] },
      },
    });
  const mkEvent = (key: string, o: { status?: string; attempts?: number; lastError?: string | null; createdAt?: Date; availableAt?: Date; systemId?: string | null; unitId?: string | null; type?: string; payload?: Any } = {}) =>
    P.outboxEvent.create({ data: { tenantId: tid, systemId: o.systemId === undefined ? POS : o.systemId, unitId: o.unitId === undefined ? unit.id : o.unitId, type: o.type ?? "pos.sale.paid", idempotencyKey: `qc-rv3-evt-${stamp}-${key}`, payload: o.payload ?? { saleId: `none-${key}` }, status: o.status ?? "FAILED", attempts: o.attempts ?? 5, lastError: o.lastError === undefined ? "จำลอง: ตัวรับล้ม" : o.lastError, ...(o.createdAt ? { createdAt: o.createdAt } : {}), ...(o.availableAt ? { availableAt: o.availableAt } : {}) } });
  if (needPos) {
    await P.tenant.update({ where: { id: tid }, data: { enabledModules: ["ACCOUNT", "POS"] } });
    unit = await P.businessUnit.create({ data: { tenantId: tid, name: "สาขา RV3", type: "SHOP", slug: `qc-rv3-shop-${stamp}` } });
    POS = (await sysSvc.createSystem(tid, "POS", "จุดขาย RV3")).id as string;
    await P.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: POS } });
  }

  // ═══ M2 ═══
  if (on("M2")) {
    console.log("\nM2 รายการลงบัญชีที่ล้มไม่กันปิดงวดตลอดกาล:");
    const PQ: Any = await import("@/lib/modules/account/posting-queue" as string);
    const aug = new Date("2026-08-20T10:00:00+07:00");
    const sep = new Date("2026-09-20T10:00:00+07:00");
    await P.accountPeriod.create({ data: { tenantId: tid, systemId: SYS, periodKey: "2026-08", status: "CLOSED", closedAt: new Date("2026-09-05T10:00:00+07:00") } });
    const eOld = await mkEvent("aug", { createdAt: aug, lastError: "งวด 2026-08 ปิดแล้ว — เปิดงวดก่อนจึงลงบัญชีได้" });
    const c0 = await PQ.countBlockingPostings(ctx, "2026-09");
    const l0 = await PQ.listPostingIssues(ctx);
    const r0 = l0.issues.find((i: Any) => i.id === eOld.id);
    chk("M2.1", "event FAILED ของงวดที่ปิดแล้ว (2026-08) ไม่กันปิดงวด 2026-09 · ยังอยู่ในรายการ (งวดปิดแล้ว · ไม่กัน)", c0.count === 0 && !!r0 && r0.blocks === false && r0.periodClosed === true, { c0, r0: r0 && { b: r0.blocks, pc: r0.periodClosed } });
    const eSep = await mkEvent("sep", { createdAt: sep });
    const c1 = await PQ.countBlockingPostings(ctx, "2026-09");
    chk("M2.2", "positive control: event FAILED ของงวดที่จะปิด (2026-09 · เปิดอยู่) กันปิดงวด", c1.count === 1 && c1.failed === 1, c1);
    const eNoC = await mkEvent("noc", { status: "PENDING", attempts: 0, createdAt: sep, availableAt: new Date(Date.now() - 60_000), lastError: 'ไม่มี consumer สำหรับ type "pos.sale.paid"' });
    const c2 = await PQ.countBlockingPostings(ctx, "2026-09");
    const l2 = await PQ.listPostingIssues(ctx);
    chk("M2.3", "NO_CONSUMER (PENDING ค้าง 'ไม่มี consumer') ไม่กันปิดงวด แต่ยังแสดง", c2.count === 1 && l2.issues.some((i: Any) => i.id === eNoC.id && i.blocks === false), { c2 });
    await tryChk("M2.4", "รับทราบต้องมีเหตุผล ≥ 5 ตัวอักษร (สั้น = ไม่แตะ)", async () => {
      const r = await PQ.acknowledgePostingEvents(ctx, [eSep.id], { userId: owner.id, reason: "ok" });
      const row = await P.outboxEvent.findUnique({ where: { id: eSep.id } });
      return [r.reasonTooShort === true && r.acked.length === 0 && row.ackAt === null, r];
    });
    await tryChk("M2.5", "รับทราบ (มีเหตุผล) ⇒ เลิกกันปิดงวด · รายการแสดง 'รับทราบแล้ว' พร้อมผู้กด/เหตุผล · สถานะ outbox คงเดิม", async () => {
      const r = await PQ.acknowledgePostingEvents(ctx, [eSep.id], { userId: owner.id, reason: "บิลนี้ลงมือด้วย JV แล้ว" });
      const c = await PQ.countBlockingPostings(ctx, "2026-09");
      const it = (await PQ.listPostingIssues(ctx)).issues.find((i: Any) => i.id === eSep.id);
      const row = await P.outboxEvent.findUnique({ where: { id: eSep.id } });
      return [r.acked.length === 1 && c.count === 0 && it?.state === "ACKED" && it.blocks === false && it.ack?.byId === owner.id && /JV/.test(it.ack?.reason ?? "") && row.status === "FAILED", { r, c, it: it && { s: it.state, a: it.ack } }];
    });
    await tryChk("M2.6", "ลองใหม่ = ล้างการรับทราบ (ล้มอีก = กลับมากัน)", async () => {
      const r = await PQ.resetPostingEventsForRetry(ctx, [eSep.id]);
      const row = await P.outboxEvent.findUnique({ where: { id: eSep.id } });
      await P.outboxEvent.update({ where: { id: eSep.id }, data: { status: "FAILED", attempts: 5 } });
      const c = await PQ.countBlockingPostings(ctx, "2026-09");
      return [r.reset.length === 1 && row.ackAt === null && row.ackReason === null && c.count === 1, { r, c }];
    });
    const act = src("src/app/app/sys/[id]/account/reports/postings/actions.ts");
    const ackFn = act.slice(act.indexOf("export async function ackPostingsAction"), act.indexOf("export async function postPayrollRunAction"));
    chk("M2.7", "action รับทราบ: สิทธิ์ account.period.close · audit account.posting.ack ผู้กดจริง (actorId: userId) + เหตุผล", /assertAccountCan\(auth, "account\.period\.close"\)/.test(ackFn) && /action: "account\.posting\.ack"/.test(ackFn) && /actorId: userId/.test(ackFn) && /reason/.test(ackFn), null);
    const page = src("src/app/app/sys/[id]/account/reports/postings/page.tsx");
    chk("M2.8", "หน้า: ฟอร์มรับทราบ (เหตุผล required) เฉพาะผู้มีสิทธิ์ปิดงวด + แสดงรายการที่รับทราบแล้ว", /canAck && i\.state === "FAILED"/.test(page) && /name="reason" required/.test(page) && /data-testid="posting-acked"/.test(page), null);
    // หลายสมุด: event ที่ไม่มีเล่มไหนอ้าง (systemId ของระบบสมาชิก) = ทุกเล่มเห็น
    const SYS2 = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีเล่มสอง RV3")).id as string;
    const MEM = (await sysSvc.createSystem(tid, "MEMBER", "สมาชิก RV3")).id as string;
    const eMem = await mkEvent("mem", { type: "giftcard.sold", systemId: MEM, unitId: null, createdAt: sep, payload: { giftCardId: "gc-x" } });
    const ePos = await mkEvent("pos2", { createdAt: sep });
    const lA = await PQ.listPostingIssues(ctx);
    const lB = await PQ.listPostingIssues({ tenantId: tid, systemId: SYS2 });
    chk("M2.9", "ร้านหลายสมุด: event ที่ไม่มีเล่มไหนอ้าง (ระบบสมาชิก) เห็นทุกเล่ม · event ของ POS ที่ผูกเล่มหลัก เห็นเฉพาะเล่มหลัก", lA.issues.some((i: Any) => i.id === eMem.id) && lB.issues.some((i: Any) => i.id === eMem.id) && lA.issues.some((i: Any) => i.id === ePos.id) && !lB.issues.some((i: Any) => i.id === ePos.id), { a: lA.issues.map((i: Any) => i.id).includes(eMem.id), b: lB.issues.map((i: Any) => i.id).includes(eMem.id), bp: lB.issues.map((i: Any) => i.id).includes(ePos.id) });
    await P.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS2, linkedKind: "MEMBER", linkedId: MEM } }).catch(() => undefined);
    const lA2 = await PQ.listPostingIssues(ctx);
    const lB2 = await PQ.listPostingIssues({ tenantId: tid, systemId: SYS2 });
    chk("M2.10", "เมื่อเล่มสองผูกระบบสมาชิกแล้ว ⇒ event ไปอยู่เล่มสองเท่านั้น", !lA2.issues.some((i: Any) => i.id === eMem.id) && lB2.issues.some((i: Any) => i.id === eMem.id), null);
    await P.outboxEvent.deleteMany({ where: { id: { in: [eMem.id, ePos.id, eOld.id, eSep.id, eNoC.id] } } });
    await P.accountSystemLink.deleteMany({ where: { systemId: SYS2 } });
    await P.appSystem.delete({ where: { id: SYS2 } }).catch(() => undefined);
  }

  // ═══ S4 ═══
  if (on("S4")) {
    console.log("\nS4 ลองใหม่ไม่แย่งแถวที่ถือ lease:");
    const PQ: Any = await import("@/lib/modules/account/posting-queue" as string);
    const leased = await mkEvent("lease", { status: "PENDING", attempts: 2, availableAt: new Date(Date.now() + 5 * 60_000), lastError: "ล้มรอบก่อน" });
    const failed = await mkEvent("failed", { status: "FAILED", attempts: 5 });
    const r = await PQ.resetPostingEventsForRetry(ctx, [leased.id, failed.id]);
    const lr = await P.outboxEvent.findUnique({ where: { id: leased.id } });
    chk("S4.1", "แถว RETRYING ที่ availableAt อยู่ในอนาคต (drain ถือ lease / รอ backoff) = ไม่รีเซ็ต · attempts/availableAt คงเดิม", !r.reset.includes(leased.id) && lr.attempts === 2 && lr.availableAt.getTime() === leased.availableAt.getTime(), { r, a: lr.attempts });
    chk("S4.2", "positive control: แถว FAILED รีเซ็ตได้", r.reset.includes(failed.id), r);
    await P.outboxEvent.deleteMany({ where: { id: { in: [leased.id, failed.id] } } });
  }

  // ═══ S1 ═══
  if (on("S1")) {
    console.log("\nS1 บิลร้านที่ลงห้องข้ามสมุด + ปัดเศษ:");
    const IDX: Any = await import("@/lib/modules/account/index" as string);
    const acc: Any = await import("@/lib/modules/account/service" as string);
    const LV: Any = await import("@/lib/modules/account/legal-values" as string);
    // สมุดโรงแรม (เล่มสอง) + POS โรงแรมผูกเล่มสอง
    const SYSH = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีโรงแรม RV3")).id as string;
    const ctxH = { tenantId: tid, systemId: SYSH };
    await acc.saveSettings(tid, SYSH, { orgPrefix: "บริษัท", orgName: "โรงแรม ทดสอบ จำกัด", vatRegistered: true, vatRateBp: 700, taxId: F.thaiTaxId("010556100004"), branchCode: "00000", branchName: "สำนักงานใหญ่", address: "1 ถ.ทดสอบ ภูเก็ต 83000" }).catch(() => undefined);
    await LV.saveBookTax(shop.ownerActor, ctxH, { entityKind: "COMPANY" }, "QC RV3").catch(() => undefined);
    await gl.ensureAccounting(ctxH);
    const POSH = (await sysSvc.createSystem(tid, "POS", "จุดขายโรงแรม RV3")).id as string;
    await P.accountSystemLink.create({ data: { tenantId: tid, systemId: SYSH, linkedKind: "POS", linkedId: POSH } });
    const net = async (sys: string, code: string, refIds: string[]) => {
      const l = await P.accountLedger.findFirst({ where: { systemId: sys, code }, select: { id: true } });
      if (!l) return 0;
      const ls = await P.accountJournalLine.findMany({ where: { systemId: sys, accountId: l.id, entry: { refType: "PosSale", refId: { in: refIds } } }, select: { debit: true, credit: true } });
      return ls.reduce((n: number, x: Any) => n + x.debit - x.credit, 0);
    };
    const shopS = await mkSale("s1-shop", 10_700);
    await P.posPayment.updateMany({ where: { saleId: shopS.id }, data: { type: "ROOM_CHARGE", reference: "101" } });
    await P.posSaleLine.createMany({ data: [{ tenantId: tid, unitId: unit.id, saleId: shopS.id, name: "อาหารเย็น", qty: 1, unitPriceSatang: 10_700, lineTotalSatang: 10_700 }] });
    const a = await IDX.applyExternalSale({ tenantId: tid, sourceSystemId: POS, refId: shopS.id, occurredAt: shopS.paidAt, grossSatang: 10_700, payMethods: [{ channel: "ROOM_CHARGE", amountSatang: 10_700 }], lines: [{ name: "อาหารเย็น", qty: 1, unitPriceSatang: 10_700, discountSatang: 0 }], receiptNo: shopS.receiptNo });
    const settle = await mkSale("s1-settle", 64_200, POSH);
    await P.posSaleLine.createMany({ data: [{ tenantId: tid, unitId: unit.id, saleId: settle.id, name: "ค่าห้อง 1 คืน", qty: 1, unitPriceSatang: 53_500, lineTotalSatang: 53_500 }, { tenantId: tid, unitId: unit.id, saleId: settle.id, name: "อาหารเย็น · บิลร้าน", qty: 1, unitPriceSatang: 10_700, lineTotalSatang: 10_700, vatTreatment: "ON_BEHALF" }] });
    const b = await IDX.applyExternalSale({ tenantId: tid, sourceSystemId: POSH, refId: settle.id, occurredAt: settle.paidAt, grossSatang: 64_200, payMethods: [{ channel: "CASH", amountSatang: 64_200 }], lines: [{ name: "ค่าห้อง 1 คืน", qty: 1, unitPriceSatang: 53_500, discountSatang: 0, vatTreatment: "STANDARD" }, { name: "อาหารเย็น · บิลร้าน", qty: 1, unitPriceSatang: 10_700, discountSatang: 0, vatTreatment: "ON_BEHALF" }], receiptNo: settle.receiptNo }).catch((e: Error) => ({ err: e.message }));
    const input = { tenantId: tid, posSystemId: POS, saleId: shopS.id, settleSaleId: settle.id, roomChargeSatang: 10_700, grossSatang: 10_700, reason: "รวมเข้าบิลเช็กเอาต์ของโรงแรมแล้ว" };
    const r1 = await IDX.reverseRoomChargePosting(input);
    const xfer = await P.accountJournalEntry.count({ where: { systemId: SYS, refType: "PosSale", refId: shopS.id, idempotencyKey: { contains: "#RCXFER#" } } });
    const nets = { ar: await net(SYS, "1100", [shopS.id]), cob: await net(SYS, "2160", [shopS.id]) };
    chk("S1.1", "บิลเช็กเอาต์อยู่สมุดโรงแรม (คนละเล่มกับบิลร้าน) ⇒ ไม่โอนลูกหนี้เข้า 2160 ของเล่มร้าน (ไม่มี #RCXFER#) · เล่มร้าน: ลูกหนี้ 0 · เก็บแทน 0 (ทางเดิม กลับรายการบิลร้าน)", xfer === 0 && nets.ar === 0 && nets.cob === 0 && r1.posted, { xfer, nets, r1, a: !!a, b });
    const ui = src("src/lib/modules/hotel/checkout.ts");
    chk("S1.2", "บิลเช็กเอาต์: บรรทัดบิลร้านเป็น ON_BEHALF เฉพาะบิลร้านที่ลงเล่มเดียวกัน (roomChargesInBookOf)", /l\.kind === "POS_CHARGE" && sameBookCharges\.has\(l\.refId \?\? ""\)/.test(ui) && /async function roomChargesInBookOf/.test(ui), null);
    // ปัดเศษโหมดแยก VAT: ไม่ลงบรรทัด POS_CHARGE
    const CO: Any = await import("@/lib/modules/hotel/checkout" as string);
    const st = { mode: "EXCLUSIVE", vatBp: 700, scBp: 0, rounding: "HALF_UP", manualMax: 0, invoiceFromPos: false, allowLegacyCash: false };
    let touched = 0;
    let adjusted = 0;
    let tried = 0;
    for (let room = 10_001; room <= 10_400 && tried < 400; room += 1) {
      for (const nights of [2, 3]) {
        tried++;
        const items = [...Array.from({ length: nights }, () => ({ type: "ROOM", description: "ค่าห้อง", qty: 1, unitAmountSatang: room, amountSatang: room, voidedAt: null })), { type: "POS_CHARGE", description: "บิลร้าน", qty: 1, unitAmountSatang: 10_700, amountSatang: 10_700, voidedAt: null, refType: "PosSale", refId: "s" }, { type: "SERVICE", description: "ซักรีด", qty: 2, unitAmountSatang: 3_333, amountSatang: 6_666, voidedAt: null }];
        const plan = CO._internal.buildPlan([{ folioId: "f", reservationId: "r", roomTypeName: "ดีลักซ์", items }], st);
        if (!("lines" in plan)) continue;
        const pc = plan.lines.find((l: Any) => l.kind === "POS_CHARGE");
        if (pc.unitPriceSatang !== 10_700) touched++;
        const sum = plan.lines.reduce((s: number, l: Any) => s + l.qty * l.unitPriceSatang - (l.discountSatang ?? 0), 0) - plan.billDiscountSatang + plan.serviceChargeSatang;
        if (sum !== plan.grandTotalSatang) touched += 1000;
        if (plan.lines.filter((l: Any) => l.kind === "ROOM").length > 1) adjusted++;
      }
    }
    chk("S1.3", "ปัดเศษโหมดแยก VAT: ไม่เคยลงบรรทัด POS_CHARGE (ยอด ON_BEHALF = ยอดลูกหนี้ที่โอนพอดี) · ยอดบิลตรง · มีกรณีที่ต้องแยกหน่วยค่าห้องมาปัด (positive)", touched === 0 && adjusted > 0, { touched, adjusted, tried });
    await P.accountSystemLink.deleteMany({ where: { systemId: SYSH } });
  }

  // ═══ S2 ═══
  if (on("S2")) {
    console.log("\nS2 REST wallet.apply + บัตรกำนัลบนบิล SHARK POS:");
    const mq = (await import("./member-qc-env.mts" as string)) as Any;
    const scope = await mq.resolveMemberScope(prisma);
    if (!scope) chk("S2.0", "ร้านสมาชิก QC (seed-member-qc) มีอยู่", false, "ยังไม่ได้ seed-member-qc");
    else {
      const mtid = scope.tenantId as string;
      const MSYS = scope.systemId as string;
      const MPOS = scope.systems.POS as string;
      const E = JSON.parse(readFileSync(mq.MQC.expectedPath, "utf8"));
      const pos: Any = await import("@/lib/modules/pos/service" as string);
      const PR: Any = await import("@/lib/modules/member/profile" as string);
      const G: Any = await import("@/lib/modules/giftcard" as string);
      const W: Any = await import("@/lib/modules/member/wallet" as string);
      const mm = (await P.membership.findFirst({ where: { tenantId: mtid, userId: E.users.owner.userId } }))!;
      const mOwner = { userId: E.users.owner.userId as string, role: mm.role as string, unitAccess: mm.unitAccess as string[], permissions: mm.permissions as Record<string, unknown> };
      const mctx = { tenantId: mtid, systemId: MSYS, actorUserId: mOwner.userId };
      const gctx = { tenantId: mtid, systemId: MSYS, posSystemId: MPOS, actorUserId: mOwner.userId };
      const gs0 = await G.getSettings(gctx);
      if (!gs0.enabled || !gs0.accountingLink) {
        await G.setSettings(gctx, mOwner, { ...gs0, enabled: true, accountingLink: true });
        memberCleanup.push(async () => void (await G.setSettings(gctx, mOwner, gs0)));
      }
      const made = { sales: [] as string[], cards: [] as string[], customers: [] as string[], txns: [] as string[] };
      memberCleanup.push(async () => {
        const d = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* */ } };
        const txns = await P.giftCardTxn.findMany({ where: { giftCardId: { in: made.cards } }, select: { id: true } }).catch(() => []);
        await d(() => P.accountJournalLine.deleteMany({ where: { entry: { tenantId: mtid, refId: { in: [...made.cards, ...txns.map((t: Any) => t.id), ...made.sales] } } } }));
        await d(() => P.accountJournalEntry.deleteMany({ where: { tenantId: mtid, refId: { in: [...made.cards, ...txns.map((t: Any) => t.id), ...made.sales] } } }));
        await d(() => P.giftCardTxn.deleteMany({ where: { giftCardId: { in: made.cards } } }));
        await d(() => P.posPayment.updateMany({ where: { giftCardId: { in: made.cards } }, data: { giftCardId: null, giftCardTxnId: null } }));
        await d(() => P.giftCard.deleteMany({ where: { id: { in: made.cards } } }));
        const sids = [...new Set(made.sales)];
        if (sids.length) {
          await d(() => P.memberActivity.deleteMany({ where: { tenantId: mtid, refId: { in: sids } } }));
          await d(() => P.posPayment.deleteMany({ where: { saleId: { in: sids } } }));
          await d(() => P.posSaleLine.deleteMany({ where: { saleId: { in: sids } } }));
          await d(() => P.posSale.deleteMany({ where: { id: { in: sids } } }));
        }
        for (const mdl of ["pointLot", "pointLedger", "pointBalance", "memberConsent", "memberAttribution", "memberTierHistory", "memberActivity", "memberAccessLog"]) await d(() => P[mdl].deleteMany({ where: { customerId: { in: made.customers } } }));
        await d(() => P.customer.deleteMany({ where: { id: { in: made.customers } } }));
      });
      const c = await PR.createMember(mctx, mOwner, { phone: `0896${String(Date.now() % 1_000_000).padStart(6, "0")}`, firstName: "บัตร", lastName: "RV3", source: "WALK_IN", homeUnitId: E.units.patong });
      made.customers.push(c.customerId);
      const sellCard = async (k: string, satang: number) => {
        const g = await G.sell(gctx, mOwner, { satang, payMethods: [{ type: "CASH", amountSatang: satang }], unitId: E.units.patong, buyerCustomerId: c.customerId, recipient: { customerId: c.customerId }, idempotencyKey: `rv3-gc-${k}-${stamp}` });
        made.cards.push(g.giftCardId);
        if (g.saleId) made.sales.push(g.saleId);
        return g as { giftCardId: string; number: string; pin: string };
      };
      const bal = async (id: string) => (await P.giftCard.findUnique({ where: { id }, select: { balanceSatang: true } }))?.balanceSatang;
      const lines = [{ name: "เช่าอุปกรณ์ RV3", qty: 1, unitPriceSatang: 60_000 }];
      const gc = await sellCard("a", 25_000);
      const s = await pos.createSale({ tenantId: mtid, unitId: E.units.patong, systemId: MPOS, memberSystemId: MSYS, memberId: c.customerId, sourceModule: "POS", idempotencyKey: `pos1:rv3-wallet-${stamp}`, lines, payMethods: [{ type: "CASH", amountSatang: 60_000 }] });
      made.sales.push(s.saleId);
      await tryChk("S2.1", "wallet.apply + บัตรกำนัล บนบิล SHARK POS ⇒ ปฏิเสธ (ให้ใช้แถวชำระ GIFT_CARD ตอนขาย) · บัตรไม่ถูกตัด · ไม่มี USE / JV ของการใช้", async () => {
        let err = "";
        try {
          await W.applyOnSaleStandalone(mctx, { saleId: s.saleId, customerId: c.customerId, unitId: E.units.patong, cart: { unitId: E.units.patong, lines }, choices: { giftCard: { number: gc.number, pin: gc.pin, satang: 25_000 } }, giftCardAsTender: true });
        } catch (e) {
          err = (e as Error).message;
        }
        const used = await P.giftCardTxn.count({ where: { giftCardId: gc.giftCardId, type: "USE" } });
        const jv = await P.accountJournalEntry.count({ where: { tenantId: mtid, refType: "GiftCardTxn", refId: { in: (await P.giftCardTxn.findMany({ where: { giftCardId: gc.giftCardId }, select: { id: true } })).map((t: Any) => t.id) } } });
        return [/แถวชำระ/.test(err) && (await bal(gc.giftCardId)) === 25_000 && used === 0 && jv === 0, { err, used, jv }];
      });
      await tryChk("S2.2", "positive control: บิลของระบบภายนอก (ไม่ใช่ PosSale) ⇒ ตัดบัตรได้ (ตามเดิม) · ลงบัญชีการใช้เมื่อเชื่อมบัญชี (ไม่ซ้ำกับบิล — ไม่มีบิลในสมุด)", async () => {
        const ext = `ext-rv3-${stamp}`;
        const r = await W.applyOnSaleStandalone(mctx, { saleId: ext, customerId: c.customerId, unitId: E.units.patong, cart: { unitId: E.units.patong, lines }, choices: { giftCard: { number: gc.number, pin: gc.pin, satang: 25_000 } }, giftCardAsTender: true });
        const t = await P.giftCardTxn.findFirst({ where: { giftCardId: gc.giftCardId, type: "USE" }, select: { id: true } });
        const card = await P.giftCard.findUnique({ where: { id: gc.giftCardId }, select: { accountingDocId: true } });
        const jv = t ? await P.accountJournalEntry.findFirst({ where: { tenantId: mtid, refType: "GiftCardTxn", refId: t.id }, include: { lines: { include: { account: { select: { code: true } } } } } }) : null;
        const saleJv = await P.accountJournalEntry.count({ where: { tenantId: mtid, refType: "PosSale", refId: ext } });
        return [r.giftCardSatang === 25_000 && (await bal(gc.giftCardId)) === 0 && saleJv === 0 && (!card?.accountingDocId || !!jv), { g: r.giftCardSatang, linked: !!card?.accountingDocId, jv: jv?.lines?.map((l: Any) => [l.account.code, l.debit, l.credit]) }];
      });
    }
  }

  // ═══ S6 ═══
  if (on("S6")) {
    console.log("\nS6 การรับทราบปิดงวดของเจ้าของผ่านคีย์ API:");
    const key = await mkKey("signoff", ["account.period.close", "account.journal.view"]);
    const ra = await call("POST", "/periods/2026-09/signoff", key, { role: "ACCOUNTANT", note: "QC RV3" });
    const ro = await call("POST", "/periods/2026-09/signoff", key, { role: "OWNER" });
    chk("S6.1", "คีย์ (ผู้ออก = เจ้าของ) ลงนาม OWNER ⇒ ปฏิเสธ · ไม่มีแถว OWNER", ro.status >= 400 && ro.status < 500 && (await P.accountPeriodSignoff.count({ where: { systemId: SYS, periodKey: "2026-09", role: "OWNER", revokedAt: null } })) === 0, { s: ro.status, b: ro.body?.error ?? ro.body });
    chk("S6.2", "positive control: คีย์ลงนามนักบัญชี (ACCOUNTANT) ได้", ra.status === 200, { s: ra.status, b: ra.body?.error });
    const AC: Any = await import("@/lib/modules/account/accountant" as string);
    const rs = await AC.signoffPeriod(ctx, "2026-09", "OWNER", { userId: owner.id, isOwner: true }, null);
    chk("S6.3", "positive control: เจ้าของจากหน้าจอ (ผู้ใช้) รับทราบได้", rs.ok === true, rs);
  }

  // ═══ S7 ═══
  if (on("S7")) {
    console.log("\nS7 action ฝั่งจ่ายที่เหลือ:");
    const ea = src("src/lib/modules/account/expense-actions.ts");
    const body = (fn: string) => ea.slice(ea.indexOf(`export async function ${fn}`), ea.indexOf("export async function", ea.indexOf(`export async function ${fn}`) + 10));
    const ok = ["recordVendorPaymentAction", "receivePtxAction", "notClaimablePtxAction"].map((f) => [f, /await assertExpenseDocId\(auth, "account\.expense\.view", \{ tenantId, systemId \}, id\)/.test(body(f))]);
    chk("S7.1", "recordVendorPaymentAction · receivePtxAction · notClaimablePtxAction ตรวจว่าเป็นเอกสารฝั่งจ่ายจริง + expense.view", ok.every((x) => x[1]), ok);
    const ACC: Any = await import("@/lib/modules/account/access" as string);
    const inv = await (await import("@/lib/modules/account/service" as string) as Any).createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: new Date("2026-09-10T10:00:00+07:00"), lines: [{ description: "บริการ", qty: 1, unitPrice: 10_000 }] }).catch((e: Error) => ({ err: e.message }));
    const auth = { userId: owner.id, membership: { role: "STAFF", unitAccess: ["*"], permissions: { "account.payment.record": true, "account.expense.view": true } } };
    let refused = false;
    try {
      await ACC.assertExpenseDocId(auth, "account.expense.view", ctx, inv.id);
    } catch {
      refused = true;
    }
    chk("S7.2", "ด่าน assertExpenseDocId ปฏิเสธเอกสารฝั่งรายรับ (ใบแจ้งหนี้) แม้มี expense.view", !!inv.id && refused, { inv: inv.id ?? inv, refused });
  }

  // ═══ F2 ═══
  if (on("F2")) {
    console.log("\nF2 ใบสั่งซื้อจากฟอร์ม:");
    const exp: Any = await import("@/lib/modules/account/expense" as string);
    const GR: Any = await import("@/lib/modules/account/goods-receipt" as string);
    const ed = src("src/lib/modules/account/editor-actions.ts");
    const fn = ed.slice(ed.indexOf("export async function approveDocAction"), ed.indexOf("function docTypeEditSuffix"));
    chk("F2.1", "ปุ่มอนุมัติของฟอร์ม: ใบสั่งซื้อ (PO/APO) ไปทางส่งอนุมัติ + อนุมัติ ก่อนถึง issueExpenseDoc", /docType === "PURCHASE_ORDER" \|\| docType === "ASSET_PURCHASE_ORDER"\) redirect\(await submitAndApprovePo/.test(fn) && fn.indexOf("submitAndApprovePo") < fn.indexOf("issueExpenseDoc(") && /submitForApproval\(/.test(fn) && /approvePurchaseOrder\(/.test(fn) && /checkApprovalCap\(/.test(fn), null);
    const po = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vJur.id, issueDate: new Date("2026-09-12T10:00:00+07:00"), vatMode: "NONE", lines: [{ description: "อุปกรณ์ดำน้ำ", qty: 2, unitPrice: 50_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const s1 = await exp.submitForApproval(tid, SYS, po.id);
    const a1 = await exp.approvePurchaseOrder(tid, SYS, po.id, owner.id, {});
    const row = await P.accountDocument.findUnique({ where: { id: po.id }, select: { status: true, docNo: true } });
    chk("F2.2", "ทางเดียวกับที่ฟอร์มเรียก: ส่งอนุมัติ → อนุมัติ ⇒ APPROVED (ไม่ใช่ AWAITING_PAYMENT) · มีเลขที่", s1.ok && a1.ok && row.status === "APPROVED" && !!row.docNo, { s1, a1, row });
    await tryChk("F2.3", "ใบสั่งซื้อที่อนุมัติแล้ว สร้างใบรับสินค้าได้ (แผงรับสินค้าต้องการ APPROVED)", async () => {
      const r = await GR.createGoodsReceiptFromPo({ tenantId: tid, systemId: SYS }, po.id, { createdById: owner.id }).catch((e: Error) => ({ ok: false, reason: e.message }));
      return [r?.ok === true, r];
    });
    const panel = src("src/components/account-v2/T6DocPanel.tsx");
    chk("F2.4", "แผงรับสินค้ายังต้องการ APPROVED (ไม่ขยายสถานะ — แก้ที่ทางของฟอร์ม)", /doc\.status === "APPROVED"/.test(panel), null);
  }

  // ═══ SF7 ═══
  if (on("SF7")) {
    console.log("\nSF7 รอบเงินเดือนที่อนุมัติแต่ไม่ได้ลงบัญชี:");
    const HRP: Any = await import("@/lib/modules/hr/payroll" as string);
    const hr2 = await sysSvc.createSystem(tid, "HR", `HR RV3 SF7 ${stamp}`);
    const link = await P.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "HR", linkedId: hr2.id, enabled: false, updatedById: owner.id } });
    const run = await P.hrPayrollRun.create({ data: { tenantId: tid, systemId: hr2.id, periodKey: "2026-09", payDate: payDay, status: "APPROVED", engineVersion: 1, totalGrossSatang: 1_000_000, totalSsoEmployeeSatang: 50_000, totalSsoEmployerSatang: 50_000, totalWhtSatang: 0, totalNetSatang: 950_000, note: "อนุมัติแล้ว (เจ้าของยกเลิกการเชื่อมสมุดบัญชีเงินเดือนไว้ — ไม่ได้ลงบัญชี)" } });
    await tryChk("SF7.2", "ยกเลิกการเชื่อม: รอบแสดงในสมุด พร้อมเหตุผล · ยังลงไม่ได้ (ไม่มีปุ่ม)", async () => {
      const xs = await HRP.unpostedPayrollRunsForBook(tid, SYS);
      const x = xs.find((r: Any) => r.runId === run.id);
      const tryPost = await HRP.postUnpostedPayrollRun({ tenantId: tid, systemId: hr2.id }, run.id, SYS);
      return [!!x && x.postable === false && /ยกเลิกการเชื่อม/.test(x.why) && tryPost.ok === false, { x, tryPost }];
    });
    await P.accountSystemLink.update({ where: { id: link.id }, data: { enabled: true } });
    await tryChk("SF7.3", "เชื่อมสมุดแล้ว ⇒ ลงบัญชีตอนนี้ได้: JV มีเครื่องหมายเงินเดือน · รอบผูก journalEntryId · กดซ้ำไม่ลงซ้ำ", async () => {
      const xs = await HRP.unpostedPayrollRunsForBook(tid, SYS);
      const x = xs.find((r: Any) => r.runId === run.id);
      const p1 = await HRP.postUnpostedPayrollRun({ tenantId: tid, systemId: hr2.id }, run.id, SYS);
      const p2 = await HRP.postUnpostedPayrollRun({ tenantId: tid, systemId: hr2.id }, run.id, SYS);
      const r2 = await P.hrPayrollRun.findUnique({ where: { id: run.id }, select: { journalEntryId: true } });
      const e = p1.ok ? await P.accountJournalEntry.findUnique({ where: { id: p1.entryId }, select: { systemId: true, idempotencyKey: true } }) : null;
      const n = await P.accountJournalEntry.count({ where: { tenantId: tid, refType: "AccountManualJV", refId: run.id } });
      const after = (await HRP.unpostedPayrollRunsForBook(tid, SYS)).some((r: Any) => r.runId === run.id);
      return [x?.postable === true && p1.ok && r2.journalEntryId === p1.entryId && e?.systemId === SYS && (e?.idempotencyKey ?? "").includes("#HR_PAYROLL_V1:") && p2.ok === false && n === 1 && !after, { x: x && { p: x.postable, why: x.why }, p1, p2, n, after }];
    });
    const page = src("src/app/app/sys/[id]/account/reports/postings/page.tsx");
    const act = src("src/app/app/sys/[id]/account/reports/postings/actions.ts");
    chk("SF7.4", "หน้า รายการลงบัญชีที่ค้าง: ส่วนเงินเดือน + ปุ่ม 'ลงบัญชีตอนนี้' (สิทธิ์ journal.adjust · audit account.payroll.post_late)", /data-testid="postings-payroll"/.test(page) && /ลงบัญชีตอนนี้/.test(page) && /assertAccountCan\(auth, "account\.journal\.adjust"\);\s*const hr = await import/.test(act) && /account\.payroll\.post_late/.test(act), null);
  }

  // ═══ SF3 (หมายเหตุ) ═══
  if (on("SF3")) {
    console.log("\nSF3 ข้อเสนออนุมัติของผู้ช่วยผูก hash · ตีกลับเทียบ hash:");
    const exp: Any = await import("@/lib/modules/account/expense" as string);
    const AO: Any = await import("@/lib/ai/account-ops" as string);
    const CH: Any = await import("@/lib/modules/account/approval-chain" as string);
    const { tenantDb } = (await import("@/lib/core/db" as string)) as Any;
    const d = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vJur.id, issueDate: new Date("2026-09-14T10:00:00+07:00"), vatMode: "NONE", lines: [{ description: "หน้ากากดำน้ำ", qty: 1, unitPrice: 30_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const h = await CH.approvalContentHash(tenantDb(ctx), ctx, d.id);
    const filled = await AO.fillApprovalHash("documents.approval.decide", tid, SYS, { decision: "APPROVE" }, { id: d.id });
    const keep = await AO.fillApprovalHash("documents.approval.decide", tid, SYS, { decision: "APPROVE", contentHash: "v2:x" }, { id: d.id });
    chk("SF3.1", "ข้อเสนอ account_decide_approval ของผู้ช่วย: เติม contentHash ของเนื้อหาตอนเสนอ (ส่งมาเองแล้ว = คงไว้) · op อื่นไม่แตะ", !!h && filled.contentHash === h && keep.contentHash === "v2:x" && (await AO.fillApprovalHash("documents.create", tid, SYS, { a: 1 }, {})).contentHash === undefined, { h, filled });
    const rej = await CH.decideApproval(ctx, d.id, { userId: owner.id }, "REJECT", "ไม่ผ่าน", { expectedHash: "v2:stale" });
    chk("SF3.2", "ตีกลับด้วย hash ที่ไม่ตรงเนื้อหาปัจจุบัน ⇒ ปฏิเสธ 'เอกสารถูกแก้ไข'", rej.ok === false && /ถูกแก้ไข/.test(rej.reason ?? ""), rej);
  }

  // ═══ F1 ═══
  if (on("F1")) {
    console.log("\nF1 ปุ่มท้ายหน้าไม่อยู่ใต้ปุ่มลอย (ตรวจโค้ด · ภาพจริงตรวจด้วย Playwright):");
    const lay = src("src/app/app/sys/[id]/account/layout.tsx");
    const css = src("src/app/globals.css");
    const reg = src("src/lib/modules/pos/register-ui.tsx");
    chk("F1.1", "layout ของ /account ครอบทุกหน้าด้วย data-fab-pad · CSS เว้นล่างเท่าโซนปุ่มลอยเฉพาะในแอป · หน้าขาย POS รุ่นเดิม (ตะกร้า + จอชำระ) มี data-fab-pad", /<div className="flex flex-col gap-4" data-fab-pad="">/.test(lay) && /html\[data-in-app\] \[data-fab-pad\] \{ padding-bottom: calc\(var\(--fab-zone\)/.test(css) && /data-fab-pad="">\{\/\* audit 1214 RV3 \(Found 1\)/.test(reg) && /data-testid="pos-register"[^>]*data-fab-pad=""/.test(reg), null);
  }
} catch (e) {
  findings.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log("💥", e);
} finally {
  for (const f of memberCleanup.reverse()) {
    try {
      await f();
    } catch {
      /* */
    }
  }
  if (prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1");
}
console.log(`\nผ่าน ${passed} · ตก ${findings.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: passed + findings.length, passed, findings })}`);
process.exit(findings.length ? 1 : 0);
