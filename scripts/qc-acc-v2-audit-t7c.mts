// QC — ACC T7c เช็กความสอดคล้องเพิ่ม 4 ข้อของชุดตรวจสมุด (ledger/wo-notes/T7.3.md §T7c) · ไม่มีโมเดลจริง
//   ร้านทดสอบเฉพาะ: ฝังข้อผิด 1 จุดต่อเช็ก + ตัวควบคุม "เกือบผิด" → แต่ละเช็กเจอแถวที่ฝังของตัวเองเท่านั้น (precision + recall)
//   TAXINV_REPLACED_ORIGINAL_LIVE · RECEIPT_NO_PAYMENT_ROW · DEPOSIT_TAXINV_MISSING (+ ค่าตั้งปิด = ไม่ตรวจ) · BRANCH_CODE_UNKNOWN
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 400)}`}`);
};
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
let tid = "";
try {
  const AC: Any = await import("@/lib/modules/account/audit-checks" as string);
  const DS: Any = await import("@/lib/modules/account/doc-settings" as string);
  const BR: Any = await import("@/lib/modules/account/branches" as string);
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const shop = await F.setupWhtShop("QC T7c ตรวจสมุดเพิ่ม", "qc-t7c-audit");
  tid = shop.tid;
  const SYS = shop.SYS as string;
  const ctx = { tenantId: tid, systemId: SYS };
  let n = 0;
  const doc = async (x: Any) =>
    (await prisma.accountDocument.create({ data: { tenantId: tid, systemId: SYS, direction: "OUT", issueDate: new Date("2026-09-10T10:00:00+07:00"), vatMode: "EXCLUDE", contactId: shop.cust.id, docNo: `QC7C-${++n}`, subTotal: 100_000, vatAmount: 7_000, grandTotal: 107_000, ...x } as Any })).id as string;

  // ① ใบกำกับถูกออกแทนแต่ใบเดิมยังมีผล — ฝัง: ใบเดิม ISSUED + replacedById · ควบคุม: คู่ที่ทำถูก (ใบเดิม VOIDED) · ใบกำกับปกติ
  const rep1 = await doc({ docType: "TAX_INVOICE", status: "ISSUED" });
  const orig1 = await doc({ docType: "TAX_INVOICE", status: "ISSUED", replacedById: rep1 });
  const rep2 = await doc({ docType: "TAX_INVOICE", status: "ISSUED" });
  await doc({ docType: "TAX_INVOICE", status: "VOIDED", replacedById: rep2 });
  // ② ใบเสร็จไม่มีรายการรับเงิน — ฝัง: ใบเสร็จขายสด PAID ไม่มีแถวรับ · ควบคุม: มีแถวรับของตัวเอง · ใบอัตโนมัติ (sourcePaymentId) · ร่าง · ใบเสร็จของใบแจ้งหนี้ที่มีรายการรับ
  const reBad = await doc({ docType: "RECEIPT", status: "PAID", vatMode: "NONE", vatAmount: 0, subTotal: 50_000, grandTotal: 50_000 });
  const reOk = await doc({ docType: "RECEIPT", status: "PAID", vatMode: "NONE", vatAmount: 0, subTotal: 40_000, grandTotal: 40_000 });
  await prisma.accountDocumentPayment.create({ data: { tenantId: tid, systemId: SYS, documentId: reOk, channel: "CASH", amount: 40_000, financeAccountId: shop.bank.id } });
  const ivPaid = await doc({ docType: "INVOICE", status: "PAID" });
  const pay = await prisma.accountDocumentPayment.create({ data: { tenantId: tid, systemId: SYS, documentId: ivPaid, channel: "TRANSFER", amount: 107_000, financeAccountId: shop.bank.id } });
  await doc({ docType: "RECEIPT", status: "PAID", sourceDocId: ivPaid, sourcePaymentId: pay.id });
  await doc({ docType: "RECEIPT", status: "PAID", sourceDocId: ivPaid });
  await doc({ docType: "RECEIPT", status: "DRAFT", docNo: null });
  // ③ รับมัดจำครบแต่ไม่มีใบกำกับของมัดจำ — ฝัง: AWAITING_DEDUCT มี VAT ไม่มีใบกำกับ · ควบคุม: มีใบกำกับ · ไม่มี VAT · ยังรับไม่ครบ · ใบกำกับที่ถูกยกเลิก (ยังนับว่าขาด → ฝังที่สอง)
  const depBad = await doc({ docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT" });
  const depOk = await doc({ docType: "DEPOSIT_RECEIPT", status: "DEDUCTED" });
  await doc({ docType: "TAX_INVOICE", status: "ISSUED", sourceDocId: depOk });
  await doc({ docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT", vatMode: "NONE", vatAmount: 0, grandTotal: 100_000 });
  await doc({ docType: "DEPOSIT_RECEIPT", status: "AWAITING_PAYMENT" });
  const depVoidTi = await doc({ docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT" });
  await doc({ docType: "TAX_INVOICE", status: "VOIDED", sourceDocId: depVoidTi });
  // ④ รหัสสาขาไม่มีในรายชื่อสาขา — ฝัง: 00099 · ควบคุม: 00000 (สาขาตั้งต้น) · 00001 (ตั้งไว้) · ไม่ระบุ
  const br = await BR.saveBranches(shop.ownerActor, ctx, { branches: [{ code: "00001", name: "สาขาป่าตอง" }] });
  if (!br.ok) throw new Error(`branches: ${br.reason}`);
  const brBad = await doc({ docType: "INVOICE", status: "AWAITING_PAYMENT", branchCode: "00099" });
  await doc({ docType: "INVOICE", status: "AWAITING_PAYMENT", branchCode: "00000" });
  await doc({ docType: "INVOICE", status: "AWAITING_PAYMENT", branchCode: "00001" });
  await doc({ docType: "INVOICE", status: "AWAITING_PAYMENT", branchCode: null });
  await doc({ docType: "INVOICE", status: "CANCELLED", branchCode: "00077", docNo: null });

  const expect: Record<string, string[]> = {
    TAXINV_REPLACED_ORIGINAL_LIVE: [orig1],
    RECEIPT_NO_PAYMENT_ROW: [reBad],
    DEPOSIT_TAXINV_MISSING: [depBad, depVoidTi].sort(),
    BRANCH_CODE_UNKNOWN: [brBad],
  };
  const run = await AC.runAudit(ctx, { checkIds: Object.keys(expect) });
  const got: Record<string, string[]> = {};
  for (const f of run.findings) (got[f.checkId] ??= []).push(f.key);
  for (const [id, keys] of Object.entries(expect)) {
    const act = (got[id] ?? []).slice().sort();
    const c = (AC.AUDIT_CHECKS as Any[]).find((x) => x.id === id);
    chk(`A.${id}`, `${c?.titleTh ?? id}: เจอเฉพาะแถวที่ฝัง (${keys.length}) · ตัวควบคุมไม่ขึ้น`, JSON.stringify(act) === JSON.stringify(keys.slice().sort()), JSON.stringify(keys), JSON.stringify(act));
  }
  chk("A0.1", "4 เช็กรันจบ ไม่มี TIMEOUT/ERROR · ระดับ/ชื่อไทย/ลิงก์ครบ · ไม่มี path ภายใน", (run.checks as Any[]).every((c) => c.status !== "TIMEOUT" && c.status !== "ERROR") && (run.findings as Any[]).every((f) => f.ref?.id && f.severity && /[ก-๙]/.test(f.titleTh) && !/references\/|\.md\b|§|\[(?:V|U|S)\]/.test(`${f.titleTh} ${f.detailTh}`)), "ครบ", JSON.stringify(run.checks));
  chk("A0.2", "ระดับตามที่ออกแบบ: ใบกำกับซ้ำ/มัดจำไม่มีใบกำกับ = HIGH · สาขา = MEDIUM · ใบเสร็จเก่า = LOW", (AC.AUDIT_CHECKS as Any[]).filter((c) => expect[c.id]).map((c) => `${c.id}:${c.severity}`).sort().join() === ["BRANCH_CODE_UNKNOWN:MEDIUM", "DEPOSIT_TAXINV_MISSING:HIGH", "RECEIPT_NO_PAYMENT_ROW:LOW", "TAXINV_REPLACED_ORIGINAL_LIVE:HIGH"].join(), "ตามแบบ", "");
  chk("A0.3", "ไม่มีการแก้อัตโนมัติ (ต้องให้คนตัดสิน — ระบบไม่เดา)", (run.findings as Any[]).every((f) => f.fix === null), "null", "");
  // ค่าตั้ง "ออกใบกำกับให้เองเมื่อรับมัดจำครบ" ปิด → ไม่ตรวจข้อ ③
  const st = await acc.getSettings(tid, SYS);
  const sv = await DS.saveDocSettings(ctx, { autoTaxInvoice: { ...st.doc.autoTaxInvoice, depositOnReceipt: false } });
  const run2 = await AC.runAudit(ctx, { checkIds: ["DEPOSIT_TAXINV_MISSING"] });
  chk("A3.2", "ค่าตั้งปิด (ร้านออกใบกำกับมัดจำเอง) → เช็กมัดจำไม่ขึ้น", sv?.ok !== false && run2.findings.length === 0, "0", `${JSON.stringify(sv).slice(0, 100)} ${run2.findings.length}`);
  // ร้านไม่จด VAT → ไม่ตรวจข้อ ③
  await acc.saveSettings(tid, SYS, { vatRegistered: false });
  await DS.saveDocSettings(ctx, { autoTaxInvoice: { ...st.doc.autoTaxInvoice, depositOnReceipt: true } });
  const run3 = await AC.runAudit(ctx, { checkIds: ["DEPOSIT_TAXINV_MISSING"] });
  chk("A3.3", "ร้านไม่จด VAT → เช็กมัดจำไม่ขึ้น", run3.findings.length === 0, "0", String(run3.findings.length));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 800) : String(e));
} finally {
  if (tid && process.env.KEEP !== "1") { try { await F.purgeTenant(prisma, tid); } catch {} }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7c ตรวจสมุดเพิ่ม =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
