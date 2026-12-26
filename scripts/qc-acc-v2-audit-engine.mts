// QC — ACC T7.3 ชุดตรวจสมุด (ledger/wo-notes/T7.3.md) · "0 ทำเกิน" ของการตรวจ
//   ร้านทดสอบเฉพาะ: ฝังข้อผิด 1 จุดต่อเช็ก + ตัวควบคุมที่ "เกือบผิด" แต่ไม่ผิด → แต่ละเช็กเจอแถวที่ฝังของตัวเองเท่านั้น (precision + recall)
//   ร้านไม่จด VAT สองร้าน (เกินเกณฑ์ / ใกล้เกณฑ์) สำหรับเช็กเกณฑ์จด VAT
//   + ปิดข้อค้นพบพร้อมเหตุผล (ตรวจรอบใหม่ไม่ขึ้น · AuditLog) · เปิดคืน · "ให้เลขาแก้" = ข้อเสนอ → ยืนยัน → ข้อค้นพบหาย
//   วันที่อิงวันนี้จริง (ไม่ตรึงนาฬิกา — ตรวจ "ช้ากว่ากำหนด" เทียบเวลาที่บันทึกจริง) · ไม่มีโมเดลจริง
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
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const tids: string[] = [];
const DAY = 86_400_000;
const bkkYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
// ACC merge (ข้อ 7) ▸ "วันนี้" ของฟิกซ์เจอร์ = นาฬิกาของโมดูล (accountNow · ไม่ตรึง = เวลาจริง) — ตัวเดียวกับที่ runAudit ใช้ ◂
const CLK = (await import("@/lib/modules/account/clock" as string)) as { accountNow: () => Date; pinAccountClockForQc: (d: Date | null) => void };
const today = CLK.accountNow();
const ym0 = bkkYmd(today).slice(0, 7);
const back = (ym: string, n: number) => { let [y, m] = ym.split("-").map(Number) as [number, number]; for (let i = 0; i < n; i++) { m--; if (m === 0) { m = 12; y--; } } return `${y}-${String(m).padStart(2, "0")}`; };
const at = (ym: string, d: number) => new Date(`${ym}-${String(d).padStart(2, "0")}T10:00:00+07:00`);
const ymd = (ym: string, d: number) => `${ym}-${String(d).padStart(2, "0")}`;
const todayYmd = bkkYmd(today);

try {
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const AC: Any = await import("@/lib/modules/account/audit-checks" as string);
  const aops: Any = await import("@/lib/ai/account-ops" as string);
  const tools: Any = await import("@/lib/ai/tools" as string);
  const proposals: Any = await import("@/lib/ai/proposals" as string);
  const owner2: Any = await import("@/lib/ai/conversation-owner" as string);
  const sysSvc: Any = await import("@/lib/modules/system/service" as string);
  const gl: Any = await import("@/lib/modules/account/gl" as string);

  // ═══ ร้านหลัก (จด VAT) ═══
  const shop = await F.setupWhtShop("QC T7.3 ตรวจสมุด", "qc-t73");
  const tid = shop.tid as string;
  tids.push(tid);
  const SYS = shop.SYS as string;
  const ctx = { tenantId: tid, systemId: SYS };
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  let n = 0;
  /** ทำงานผ่านชั้นเครื่องมือของเลขา (ข้อเสนอ → ยืนยันโดยเจ้าของ) — ใช้สคีมาของ REST ตรง ๆ */
  const op = async (tool: string, args: Any, ackCodes: string[] = []): Promise<Any> => {
    const o = await aops.runAccountTool(tid, tool, args, { viewer: ownerM, askerUserId: shop.owner.id });
    if (o.mode !== "propose") throw new Error(`${tool}: ${JSON.stringify(o).slice(0, 300)}`);
    const out: Any = {};
    const note = await aops.dispatchAccountKind(ownerM, tid, `fx-${++n}`, o.kind, o.payload, shop.owner.id, out, { ackCodes });
    return out.entity?.id ?? note;
  };
  /** รายจ่ายผ่าน op (ฝั่งซื้อออกด้วยทางของ op — issueExpenseDoc) */
  const expense = async (x: { contactId: string; date: string; vatMode?: string; vatPurchaseMode?: string; label: string; unit: number; vat: number }) => {
    const id = await op("account_create_document", { type: "EXPENSE", contactId: x.contactId, issueDate: x.date, vatMode: x.vatMode ?? "EXCLUDE", ...(x.vatPurchaseMode ? { vatPurchaseMode: x.vatPurchaseMode } : {}), lines: [{ description: x.label, qty: 1, unitPriceSatang: x.unit, vatRateBp: x.vat, accountId: shop.expLedger.id }] }, ALL_ACK);
    await op("account_issue_document", { documentId: id }, ALL_ACK);
    return id as string;
  };
  const attach = (documentId: string) => prisma.accountAttachment.create({ data: { tenantId: tid, systemId: SYS, documentId, fileName: "receipt.pdf", fileUrl: "https://qc.local/receipt.pdf", mimeType: "application/pdf", sizeBytes: 100, status: "LINKED" } });
  const mkDoc = async (x: Any) => {
    const d = await acc.createDocument({ tenantId: tid, systemId: SYS, createdById: shop.owner.id, vatMode: "EXCLUDE", ...x });
    return d.id as string;
  };
  const issue = async (id: string, codes: string[] = []) => {
    const r = await acc.issueDocument(tid, SYS, id, { ack: { codes, actorId: shop.owner.id, actorType: "USER", via: "screen" } });
    if (!r.ok) throw new Error(`issue ${id}: ${r.reason}`);
    return r.docNo as string;
  };
  const ALL_ACK = ["TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "BUYER_TAX_ID_MISSING", "FILED_PERIOD_VAT_CHANGE", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_VENDOR_NO_TAX_ID", "BAD_DEBT_TAX_CONDITIONS", "JV_DESCRIPTION_MISSING", "WHT_PAID_WITHOUT_CERT", "OUTPUT_VAT_PARKED_PAST_MONTH", "FILED_PERIOD_PND_CHANGE"];
  const expect: Record<string, string[]> = {};
  const plant = (check: string, key: string) => { (expect[check] ??= []).push(key); };

  const custFull = shop.cust.id as string; // นิติบุคคลมีเลข · ที่อยู่ครบ
  const custNoAddr = (await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "PERSON", name: "ลูกค้าไม่มีที่อยู่", address: "" })).id as string;
  const vendorNoTax = (await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขายไม่มีเลขภาษี", address: "1 ถ.หนึ่ง" })).id as string;

  // ① ใบกำกับเต็มรูปขาดรายการ — ฝัง: ผู้ซื้อไม่มีที่อยู่ · ควบคุม: ผู้ซื้อครบ
  const tiBad = await mkDoc({ docType: "TAX_INVOICE", contactId: custNoAddr, issueDate: today, vatTiming: "ON_ISSUE", lines: [{ description: "ขายของ", qty: 1, unitPrice: 100_000, vatRateBp: 700, lineKind: "GOODS" }] });
  await issue(tiBad, ALL_ACK);
  plant("TAXINV_INCOMPLETE", tiBad);
  const tiOk = await mkDoc({ docType: "TAX_INVOICE", contactId: custFull, issueDate: today, vatTiming: "ON_ISSUE", lines: [{ description: "ขายของ ครบ", qty: 1, unitPrice: 100_000, vatRateBp: 700, lineKind: "GOODS" }] });
  await issue(tiOk, ALL_ACK);

  // ② ภาษีขายสินค้าค้างพักข้ามเดือน — ฝัง: ใบแจ้งหนี้สินค้าเดือนก่อน · ควบคุม: ใบแจ้งหนี้สินค้าเดือนนี้ (พักแต่ยังไม่ข้ามเดือน)
  // ใบแจ้งหนี้สินค้าที่ "ไม่ออกใบกำกับพร้อมกัน" (ค่าต่อใบ autoTaxInvoice=false) ⇒ ภาษีขายสินค้าพักไว้จนออกใบกำกับ
  const ivOld = await mkDoc({ docType: "INVOICE", contactId: custFull, issueDate: at(back(ym0, 1), 5), vatTiming: "ON_PAYMENT", lines: [{ description: "ถังดำน้ำ", qty: 1, unitPrice: 200_000, vatRateBp: 700, lineKind: "GOODS" }] });
  await prisma.accountDocument.update({ where: { id: ivOld }, data: { autoTaxInvoice: false } });
  await issue(ivOld, ALL_ACK);
  plant("VAT_PARKED_PAST_MONTH", ivOld);
  const ivNew = await mkDoc({ docType: "INVOICE", contactId: custFull, issueDate: today, vatTiming: "ON_PAYMENT", lines: [{ description: "ถังดำน้ำ ใหม่", qty: 1, unitPrice: 200_000, vatRateBp: 700, lineKind: "GOODS" }] });
  await prisma.accountDocument.update({ where: { id: ivNew }, data: { autoTaxInvoice: false } });
  await issue(ivNew, ALL_ACK);

  // ③ เดือนที่ยื่นแล้วมีรายการใหม่ — ฝัง: ยื่น ภ.พ.30 เดือน -2 (เมื่อวาน) แล้วออกใบกำกับลงเดือนนั้น · ควบคุม: ยื่นเดือน -4 ไม่มีรายการใหม่
  const ym2 = back(ym0, 2);
  await prisma.accountVatFiling.create({ data: { tenantId: tid, systemId: SYS, periodKey: ym2, filedById: shop.owner.id, filedAt: new Date(Date.now() - DAY) } });
  await prisma.accountVatFiling.create({ data: { tenantId: tid, systemId: SYS, periodKey: back(ym0, 4), filedById: shop.owner.id, filedAt: new Date(Date.now() - DAY) } });
  const tiFiled = await mkDoc({ docType: "TAX_INVOICE", contactId: custFull, issueDate: at(ym2, 10), vatTiming: "ON_ISSUE", lines: [{ description: "ขายย้อนเดือนที่ยื่นแล้ว", qty: 1, unitPrice: 50_000, vatRateBp: 700, lineKind: "GOODS" }] });
  await issue(tiFiled, ALL_ACK);
  plant("FILED_MONTH_CHANGED", ym2);

  // ④⑤ ภาษีซื้อรอใบกำกับ — ฝัง: เลยเพดาน (เดือน -7) · ใกล้หมด (เดือน -6) · ควบคุม: เดือน -3 (เหลือหลายเดือน · มีไฟล์แนบ)
  const purch = async (ym: string, label: string) => expense({ contactId: vendorNoTax, date: ymd(ym, 8), vatPurchaseMode: "AWAITING", label, unit: 100_000, vat: 700 });
  const pPast = await purch(back(ym0, 7), "ซื้อของ เดือน -7");
  plant("INPUT_VAT_PAST_WINDOW", pPast);
  const pClose = await purch(back(ym0, 6), "ซื้อของ เดือน -6");
  plant("INPUT_VAT_WINDOW_CLOSING", pClose);
  const pOk = await purch(back(ym0, 3), "ซื้อของ เดือน -3");
  await attach(pOk);

  // ⑥ จ่ายหัก ณ ที่จ่ายแล้วไม่มี 50 ทวิ — ฝัง: ไม่ส่งประเภทเงินได้ (ไม่ออกใบ) · ควบคุม: ออก 50 ทวิ อัตโนมัติ
  const pv1 = await shop.payVendor({ vendorId: shop.vJur.id, ym: ym0, d: Number(todayYmd.slice(8)), base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: null, key: `t73-nocert-${tid}` });
  plant("WHT_WITHOUT_CERT", pv1.paymentId);
  await attach(pv1.docId);
  const pv2 = await shop.payVendor({ vendorId: shop.vJur.id, ym: ym0, d: Number(todayYmd.slice(8)), base: 500_000, wht: 15_000, rateBp: 300, incomeType: "M40_8", key: `t73-cert-${tid}` });
  await attach(pv2.docId);

  // ⑦ ลูกค้าหักภาษีเราแต่ยังไม่ส่ง 50 ทวิ — ฝัง: รับเงินเดือน -3 (เกิน 30 วัน) · ควบคุม: รับเงินวันนี้ (ยังไม่ครบ 30 วัน)
  const svcInv = async (ym: string, d: number, label: string) => {
    const id = await mkDoc({ docType: "INVOICE", contactId: custFull, issueDate: at(ym, d), vatTiming: "ON_PAYMENT", lines: [{ description: label, qty: 1, unitPrice: 1_000_000, vatRateBp: 700, lineKind: "SERVICE" }] });
    await issue(id, ALL_ACK);
    return id;
  };
  const ivW1 = await svcInv(back(ym0, 3), 10, "ค่าบริการ ลูกค้าหัก (เก่า)");
  const r7 = await acc.recordPayment(tid, SYS, ivW1, { amount: 1_040_000, whtAmountSatang: 30_000, whtRateBp: 300, whtIncomeType: "M40_8", paidAt: at(back(ym0, 3), 12), channel: "TRANSFER", financeAccountId: shop.bank.id, createdById: shop.owner.id });
  const ivW2 = await svcInv(ym0, Number(todayYmd.slice(8)), "ค่าบริการ ลูกค้าหัก (ใหม่)");
  const r7b = await acc.recordPayment(tid, SYS, ivW2, { amount: 1_040_000, whtAmountSatang: 30_000, whtRateBp: 300, whtIncomeType: "M40_8", paidAt: today, channel: "TRANSFER", financeAccountId: shop.bank.id, createdById: shop.owner.id });
  const owedCert = await prisma.accountDocumentPayment.findFirst({ where: { documentId: ivW1 }, select: { whtCertDocId: true } });
  if (owedCert?.whtCertDocId) plant("WHT_CREDIT_OWED", owedCert.whtCertDocId);

  // ⑧ เลขขาดช่วง — ฝัง: ใบเสนอราคาเลข 1 แล้วตั้งเลขถัดไปเป็น 4 (ขาด 2 3) · ควบคุม: ชนิดอื่นเรียงครบ
  const q1 = await mkDoc({ docType: "QUOTATION", contactId: custFull, issueDate: today, lines: [{ description: "เสนอราคา 1", qty: 1, unitPrice: 10_000, vatRateBp: 700 }] });
  await issue(q1);
  await op("account_set_next_doc_no", { docType: "QUOTATION", nextNo: 4 });
  const q2 = await mkDoc({ docType: "QUOTATION", contactId: custFull, issueDate: today, lines: [{ description: "เสนอราคา 2", qty: 1, unitPrice: 10_000, vatRateBp: 700 }] });
  await issue(q2);
  plant("DOC_NUMBER_GAP", `QUOTATION:${ym0}`);

  // ⑨ รายจ่ายไม่มีเอกสารแนบ — ฝัง: รายจ่ายวันนี้ไม่แนบ · ควบคุม: รายจ่ายอื่นทุกใบในช่วง 120 วันแนบแล้ว (ข้างบน)
  const exNo = await expense({ contactId: shop.vJur.id, date: todayYmd, vatMode: "NONE", label: "ค่าน้ำแข็ง", unit: 30_000, vat: 0 });
  plant("EXPENSE_NO_ATTACHMENT", exNo);

  // ⑩ มัดจำค้างนาน — ฝัง: ใบมัดจำรับเดือน -3 ชำระแล้วรอหัก · ควบคุม: ใบมัดจำวันนี้
  const dep = async (when: Date, label: string) => {
    const id = await mkDoc({ docType: "DEPOSIT_RECEIPT", contactId: custFull, issueDate: when, lines: [{ description: label, qty: 1, unitPrice: 100_000, vatRateBp: 700 }] });
    await issue(id, ALL_ACK);
    const r = await acc.recordPayment(tid, SYS, id, { amount: 107_000, paidAt: when, channel: "TRANSFER", financeAccountId: shop.bank.id, createdById: shop.owner.id });
    if (!r.ok) throw new Error(`deposit pay: ${r.reason}`);
    return id;
  };
  const depOld = await dep(at(back(ym0, 3), 3), "มัดจำเก่า");
  plant("DEPOSIT_UNCLEARED", depOld);
  await dep(today, "มัดจำใหม่");

  // ⑪ ตัดหนี้สูญไม่มีหลักฐาน — ฝัง: ไม่มีบันทึก/ไฟล์ · ควบคุม: มีบันทึกการทวงถาม
  const bdInv = async (label: string) => svcInv(ym0, Number(todayYmd.slice(8)), label);
  const bd1 = await bdInv("หนี้สูญ ไม่มีหลักฐาน");
  await op("account_write_off_bad_debt", { documentId: bd1 }, ALL_ACK);
  const bdPay = await prisma.accountDocumentPayment.findFirst({ where: { documentId: bd1, channel: "BAD_DEBT" }, select: { id: true } });
  if (bdPay) plant("BAD_DEBT_NO_EVIDENCE", bdPay.id);
  const bd2 = await bdInv("หนี้สูญ มีหลักฐาน");
  await op("account_write_off_bad_debt", { documentId: bd2, note: "ทวงถามเป็นหนังสือ 2 ครั้ง (แนบสำเนา) ฟ้องไม่คุ้มค่า" }, ALL_ACK);

  // ⑫ e-Tax — ฝัง: ส่งล่าสุดล้มเหลว · ควบคุม: ใบที่ประทับเวลาแล้ว
  const sub = (documentId: string, attemptNo: number, status: string) => prisma.accountEtaxSubmission.create({ data: { tenantId: tid, systemId: SYS, documentId, attemptNo, status, subjectKind: "INV", fromAddress: "shop@qc.local", toAddress: "buyer@qc.local", subject: "[INV]", bodyText: "-", attachmentName: "inv.pdf", attachmentBytes: 1000, pdfSha256: "x", pdfConformance: "-", transport: "CAPTURE", ...(status === "FAILED" ? { error: "SMTP ล้ม" } : { sentAt: today }) } });
  await sub(tiOk, 1, "FAILED");
  plant("ETAX_PROBLEM", tiOk);
  await sub(tiFiled, 1, "STAMPED");

  // ⑬–⑯ สมุดรายวัน: ยังไม่อนุมัติ · ติดธง · ลงช้า · บัญชีพัก — ควบคุม: JV อนุมัติแล้ววันนี้
  const ledger = async (code: string) => (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code }, select: { id: true } }))!.id as string;
  const jv = async (date: string, memo: string, dr: string, cr: string, approve: boolean, amount = 10_000) => {
    await op("account_post_journal", { date, memo, approve, lines: [{ accountId: dr, debitSatang: amount, creditSatang: 0 }, { accountId: cr, debitSatang: 0, creditSatang: amount }] }, ALL_ACK);
    return (await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, memo, source: "MANUAL" }, orderBy: { createdAt: "desc" }, select: { id: true } }))!.id as string;
  };
  const exp = shop.expLedger.id as string;
  const bankL = shop.bank.ledgerAccountId as string;
  const jUn = await jv(todayYmd, "JV รออนุมัติ", exp, bankL, false);
  plant("JV_UNAPPROVED", jUn);
  const jFlag = await jv(todayYmd, "JV ติดธง", exp, bankL, true);
  await op("account_flag_journal", { journalId: jFlag, note: "ตรวจยอดอีกครั้ง" });
  plant("JV_NEEDS_REVIEW", jFlag);
  const jLate = await jv(ymd(back(ym0, 3), 1), "JV ลงย้อนหลัง", exp, bankL, true);
  plant("LATE_MANUAL_ENTRY", jLate);
  await jv(todayYmd, "JV ปกติ", exp, bankL, true);
  await jv(todayYmd, "พักไว้ก่อน", await ledger("9999"), bankL, true, 5_000);
  plant("SUSPENSE_BALANCE", "9999");

  // ⑰ เงินสดติดลบ — ฝัง: กล่องเงินสดจ่ายเกิน · ควบคุม: เงินสดย่อยมียอดบวก
  const cash = await op("account_create_finance_account", { type: "CASH", name: "เงินสดหน้าร้าน" });
  const cashRow = await prisma.accountFinance.findFirst({ where: { systemId: SYS, name: "เงินสดหน้าร้าน" }, select: { id: true, ledgerAccountId: true } });
  void cash;
  await jv(todayYmd, "จ่ายเงินสดเกิน", exp, cashRow!.ledgerAccountId!, true, 20_000);
  plant("NEGATIVE_CASH", cashRow!.id);
  await op("account_create_finance_account", { type: "CASH", name: "เงินสดสำรอง" });
  const cash2 = await prisma.accountFinance.findFirst({ where: { systemId: SYS, name: "เงินสดสำรอง" }, select: { ledgerAccountId: true } });
  await jv(todayYmd, "ถอนเงินเข้าเงินสดสำรอง", cash2!.ledgerAccountId!, bankL, true, 50_000);

  // ⑱ statement ไม่กระทบยอด — ฝัง: บรรทัดเดือน -3 ยังไม่จับคู่ · ควบคุม: บรรทัดวันนี้ (ยังไม่ถึง 30 วัน)
  const stmt = (periodKey: string) => prisma.accountBankStatement.create({ data: { tenantId: tid, systemId: SYS, financeId: shop.bank.id, periodKey, source: "GENERIC", fileName: `stmt-${periodKey}.csv`, closingBalanceSatang: 0, rowCount: 1 } });
  const stOld = await stmt(back(ym0, 3));
  const stNew = await stmt(ym0);
  const ln = (statementId: string, seq: number, txDate: Date, d: string, amount: number) => prisma.accountBankStatementLine.create({ data: { tenantId: tid, systemId: SYS, statementId, financeId: shop.bank.id, seq, txDate, description: d, amountSatang: amount, fingerprint: `fp-${tid}-${seq}` } });
  const lOld = await ln(stOld.id, 1, at(back(ym0, 3), 3), "โอนเข้าไม่ทราบที่มา", 77_700);
  plant("BANK_UNRECONCILED", lOld.id);
  await ln(stNew.id, 2, today, "โอนเข้าวันนี้", 12_300);

  // ⑲ POS ยังไม่ลงบัญชี — ฝัง: บิลวันนี้ไม่มี JV · ควบคุม: บิลเกิน 90 วัน (นอกช่วงตรวจ)
  const POS = (await sysSvc.createSystem(tid, "POS", "จุดขาย T7.3")).id as string;
  await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: POS } });
  const unit = await prisma.businessUnit.create({ data: { tenantId: tid, name: "สาขา T7.3", type: "SHOP", slug: `qc-t73-shop-${Date.now().toString(36)}` } });
  const sale = (key: string, when: Date) => prisma.posSale.create({ data: { tenantId: tid, unitId: unit.id, systemId: POS, idempotencyKey: `qc-t73-${tid}-${key}`, receiptNo: `QC73-${key}`, subtotalSatang: 53_500, grandTotalSatang: 53_500, vatSatang: 3_500, tipSatang: 0, paidAt: when } as Any });
  const sNew = await sale("new", today);
  plant("POS_UNPOSTED", sNew.id);
  await sale("old", new Date(Date.now() - 120 * DAY));

  // ⑳ สินค้าติดลบ — ฝัง: คงเหลือ -2 · ควบคุม: คงเหลือ 5
  const p1 = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "หน้ากากดำน้ำ (ติดลบ)", type: "GOODS", qtyOnHand: -2 } as Any });
  plant("NEGATIVE_STOCK", p1.id);
  await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "ตีนกบ", type: "GOODS", qtyOnHand: 5 } as Any });

  // ㉑ ใบเบิกไม่มีผู้อนุมัติ — ฝัง: ออกแล้วไม่มีผู้อนุมัติ · ควบคุม: มีผู้อนุมัติ
  const gi = (no: string, approvedById: string | null) => prisma.accountDocument.create({ data: { tenantId: tid, systemId: SYS, docType: "GOODS_ISSUE", direction: "INTERNAL", status: "ISSUED", docNo: no, issueDate: today, approvedById, createdById: shop.owner.id } as Any });
  const giBad = await gi(`GI-${ym0}-0001`, null);
  plant("STOCK_ISSUE_NO_APPROVER", giBad.id);
  await gi(`GI-${ym0}-0002`, shop.owner.id);

  // ㉒ รายได้รับล่วงหน้ายังไม่รับรู้ — ฝัง: เริ่มเดือน -2 สามงวด · ควบคุม: เริ่มเดือนนี้
  await op("account_create_deferral", { description: "ค่าคอร์สดำน้ำล่วงหน้า (ค้าง)", amount: 300_000, startMonth: back(ym0, 2), months: 3, incomeAccountCode: "4030" }, ALL_ACK);
  const dfr = await prisma.accountDeferral.findFirst({ where: { systemId: SYS, description: "ค่าคอร์สดำน้ำล่วงหน้า (ค้าง)" }, select: { id: true } });
  if (dfr) plant("DEFERRAL_NOT_RECOGNISED", dfr.id);
  await op("account_create_deferral", { description: "สมาชิกรายปี (เริ่มเดือนนี้)", amount: 120_000, startMonth: ym0, months: 12, incomeAccountCode: "4030" }, ALL_ACK);

  // ㉓ รายจ่ายบวกกลับ — ฝัง: ค่ารับรอง (6930 ค่าเริ่ม ม.65 ตรี (4)) วันนี้ · ควบคุม: บัญชีอื่นไม่ติดธง
  const l6930 = await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: "6930" }, select: { id: true } });
  if (l6930) {
    await jv(todayYmd, "ค่ารับรองลูกค้า", l6930.id, bankL, true, 8_000);
    plant("TAX_ADD_BACK", l6930.id);
  }

  // ═══ ร้านไม่จด VAT สองร้าน (เกณฑ์จด VAT) ═══
  const smallShop = async (name: string, sales: number) => {
    const t = (await prisma.tenant.create({ data: { name, slug: `qc-t73v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id as string;
    tids.push(t);
    const S = (await sysSvc.createSystem(t, "ACCOUNT", name)).id as string;
    await acc.saveSettings(t, S, { orgName: name, vatRegistered: false, taxId: F.thaiTaxId("310100099999") });
    await gl.ensureAccounting({ tenantId: t, systemId: S });
    const c = await acc.createContact({ tenantId: t, systemId: S, kind: "CUSTOMER", legalType: "PERSON", name: "ลูกค้าทั่วไป", address: "1 ถ.หนึ่ง" });
    const d = await acc.createDocument({ tenantId: t, systemId: S, docType: "INVOICE", contactId: c.id, issueDate: at(ym0, 1), vatMode: "NONE", lines: [{ description: "ขายบริการ", qty: 1, unitPrice: sales, vatRateBp: 0, lineKind: "SERVICE" }] });
    const r = await acc.issueDocument(t, S, d.id, { ack: { codes: ALL_ACK, actorId: null, actorType: "USER", via: "screen" } });
    if (!r.ok) throw new Error(`small shop issue: ${r.reason}`);
    return { tenantId: t, systemId: S };
  };
  const over = await smallShop("QC T7.3 ร้านเกินเกณฑ์ VAT", 190_000_000);
  const near = await smallShop("QC T7.3 ร้านใกล้เกณฑ์ VAT", 150_000_000);

  // ═══ ตรวจ ═══
  const run = await AC.runAudit(ctx);
  const got: Record<string, string[]> = {};
  for (const f of run.findings) (got[f.checkId] ??= []).push(f.key);
  const checks = AC.AUDIT_CHECKS as Any[];
  const runOver = await AC.runAudit(over);
  const runNear = await AC.runAudit(near);
  const extra: Record<string, string[]> = { VAT_THRESHOLD_EXCEEDED: ["over"], VAT_THRESHOLD_NEAR: ["near"] };
  let recall = 0;
  let precision = 0;
  // ORACLE-EDIT T7c: เช็กความสอดคล้อง 4 ข้อของรอบ T7c มีร้านฝังข้อผิด+ตัวควบคุมของตัวเองใน qc-acc-v2-audit-t7c.mts (ร้านนี้ไม่ได้ฝังให้ — ไม่นับที่นี่)
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): 4 เช็กที่อ่านข้อมูลเลน 2 (FX · ใบรับสินค้า · สายอนุมัติ · ตลาดออนไลน์) ฝังข้อผิด+ตัวควบคุมใน qc-acc-v2-merge-glue.mts (ร้านนี้ไม่มีข้อมูลเลน 2 ⇒ ต้องไม่เจอ — ตรวจ precision ด้านล่าง A0.4)
  const T6X = new Set(["FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING"]);
  const T7C = new Set(["TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", ...T6X]);
  for (const c of checks) {
    if (extra[c.id] || T7C.has(c.id)) continue;
    const exp = (expect[c.id] ?? []).slice().sort();
    const act = (got[c.id] ?? []).slice().sort();
    const ok = exp.length > 0 && JSON.stringify(exp) === JSON.stringify(act);
    if (exp.every((k) => act.includes(k)) && exp.length > 0) recall++;
    if (act.every((k) => exp.includes(k))) precision++;
    chk(`A.${c.id}`, `${c.titleTh}: เจอเฉพาะแถวที่ฝัง (${exp.length})`, ok, JSON.stringify(exp), JSON.stringify(act));
  }
  const timeouts = (run.checks as Any[]).filter((c) => c.status === "TIMEOUT" || c.status === "ERROR");
  chk("A0.1", `ทุกเช็ก (${checks.length}) รันจบ ไม่มี TIMEOUT/ERROR`, timeouts.length === 0, "0", JSON.stringify(timeouts));
  const overKeys = (runOver.findings as Any[]).map((f) => f.checkId);
  const nearKeys = (runNear.findings as Any[]).map((f) => f.checkId);
  chk("A.VAT_THRESHOLD_EXCEEDED", "ร้านไม่จด VAT ยอดขาย 1,900,000 → เกินเกณฑ์เท่านั้น (ไม่มีข้ออื่น)", JSON.stringify(overKeys) === JSON.stringify(["VAT_THRESHOLD_EXCEEDED"]), "[EXCEEDED]", JSON.stringify(runOver.findings.map((f: Any) => [f.checkId, f.titleTh])));
  chk("A.VAT_THRESHOLD_NEAR", "ร้านไม่จด VAT ยอดขาย 1,500,000 → ใกล้เกณฑ์เท่านั้น (ไม่มีข้ออื่น)", JSON.stringify(nearKeys) === JSON.stringify(["VAT_THRESHOLD_NEAR"]), "[NEAR]", JSON.stringify(runNear.findings.map((f: Any) => [f.checkId, f.titleTh])));
  const planted = Object.keys(expect).length;
  console.log(`  ℹ recall ${recall}/${planted} · precision ${precision}/${checks.length - 2 - T7C.size} (ร้านหลัก) · ร้านเกณฑ์ VAT 2/2 ตรวจแยก`);
  chk("A0.2", "ทุกเช็กที่มีข้อค้นพบมีลิงก์ไปของที่ชี้ · ระดับ · ชื่อไทย · ไม่มี path ภายในในข้อความ", (run.findings as Any[]).every((f) => f.ref?.id && f.severity && /[ก-๙]/.test(f.titleTh) && !/references\/|\.md\b|§|\[(?:V|U|S)\]/.test(`${f.titleTh} ${f.detailTh} ${f.lawTh ?? ""}`)), "ครบ", "");
  chk("A0.3", "เช็กที่อ้างกฎหมายแสดงมาตรา (ไทย) ในข้อค้นพบ (ภาษีขายพัก · 50 ทวิ · เดือนที่ยื่นแล้ว)", ["VAT_PARKED_PAST_MONTH", "WHT_WITHOUT_CERT", "FILED_MONTH_CHANGED"].every((id) => (run.findings as Any[]).some((f) => f.checkId === id && f.lawTh && /[ก-๙]|ม\./.test(f.lawTh))), "มี", JSON.stringify((run.findings as Any[]).filter((f) => ["VAT_PARKED_PAST_MONTH", "WHT_WITHOUT_CERT", "FILED_MONTH_CHANGED"].includes(f.checkId)).map((f) => [f.checkId, f.lawTh])));

  chk("A0.4", "เช็กของข้อมูลเลน 2 (FX · ใบรับสินค้า · สายอนุมัติ · ตลาดออนไลน์) ไม่เจออะไรในร้านที่ไม่มีข้อมูลนั้น", !(run.findings as Any[]).some((f) => T6X.has(f.checkId)), "0", JSON.stringify((run.findings as Any[]).filter((f) => T6X.has(f.checkId)).map((f) => f.checkId)));
  // ACC merge (ข้อ 7) ▸ บัญชีพักไม่ขึ้นกับเวลาในวัน: ตรึงนาฬิกาโมดูลที่ 00:10 และ 13:00 (เวลาไทย) ของวันเดียวกัน → เจอยอดที่ฝังเท่ากันทั้งสองเวลา ◂
  const susAt: string[] = [];
  for (const hm of ["00:10", "13:00"]) {
    CLK.pinAccountClockForQc(new Date(`${todayYmd}T${hm}:00+07:00`));
    const r = await AC.runAudit(ctx, { checkIds: ["SUSPENSE_BALANCE"] });
    susAt.push(`${hm}=${(r.findings as Any[]).map((f) => `${f.key}:${f.amountSatang}`).join(",")}`);
  }
  CLK.pinAccountClockForQc(null);
  chk("A0.5", "บัญชีพัก 9999: นาฬิกา 00:10 และ 13:00 ของวันเดียวกัน → เจอ 50.00 บาททั้งคู่ (ไม่ขึ้นกับเวลาในวัน)", susAt.join(" ") === "00:10=9999:5000 13:00=9999:5000", "00:10=9999:5000 13:00=9999:5000", susAt.join(" "));

  // ═══ ปิดพร้อมเหตุผล / เปิดคืน ═══
  const kd = expect.EXPENSE_NO_ATTACHMENT![0]!;
  const d1 = await AC.dismissFinding(ctx, { checkId: "EXPENSE_NO_ATTACHMENT", key: kd, reason: "ค่าน้ำแข็งร้านค้าไม่มีใบเสร็จ — มีใบสำคัญจ่ายแทน" }, { actorType: "USER", actorId: shop.owner.id });
  const dShort = await AC.dismissFinding(ctx, { checkId: "EXPENSE_NO_ATTACHMENT", key: kd, reason: "x" }, { actorType: "USER", actorId: shop.owner.id });
  const dFake = await AC.dismissFinding(ctx, { checkId: "EXPENSE_NO_ATTACHMENT", key: "ไม่มีจริง", reason: "ทดสอบ" }, { actorType: "USER", actorId: shop.owner.id });
  const run2 = await AC.runAudit(ctx);
  const auditRow = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "account.audit.dismiss" }, orderBy: { createdAt: "desc" } });
  chk("D1", "ปิดพร้อมเหตุผล → ตรวจรอบใหม่ไม่ขึ้น (นับใน dismissed) · เหตุผลสั้น/ข้อค้นพบปลอม = ปฏิเสธ · AuditLog มีเหตุผล", d1.ok && !dShort.ok && !dFake.ok && !(run2.findings as Any[]).some((f) => f.key === kd) && run2.totals.dismissed === 1 && JSON.stringify(auditRow?.after).includes("ใบสำคัญจ่าย"), "ok", `${JSON.stringify(d1)} ${run2.totals.dismissed}`);
  const run2b = await AC.runAudit(ctx, { includeDismissed: true });
  chk("D2", "ดูรวมที่ปิดไว้ = แสดงพร้อมเหตุผล", (run2b.findings as Any[]).some((f) => f.key === kd && /ใบสำคัญจ่าย/.test(f.dismissedReason ?? "")), "มี", "");
  const r1 = await AC.reopenFinding(ctx, { checkId: "EXPENSE_NO_ATTACHMENT", key: kd }, { actorType: "USER", actorId: shop.owner.id });
  const run3 = await AC.runAudit(ctx);
  chk("D3", "เปิดคืน → ขึ้นอีกครั้ง · แถวการปิดยังอยู่ (เก็บประวัติ)", r1.ok && (run3.findings as Any[]).some((f) => f.key === kd) && (await prisma.accountAuditDismissal.count({ where: { systemId: SYS } })) === 1, "ขึ้น", JSON.stringify(r1));

  // ═══ ให้เลขาแก้ (ข้อเสนอ → ยืนยัน → หาย) ═══
  const actor = { kind: "member" as const, tenantId: tid, userId: shop.owner.id, membership: ownerM };
  const conv = await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "QC T7.3" } });
  const beforeEntries = await prisma.accountJournalEntry.count({ where: { systemId: SYS } });
  const fx = JSON.parse(await tools.runTool({ tenantId: tid, actor, conversationId: conv.id }, "account_audit_propose_fix", { check: "JV_UNAPPROVED", key: jUn }));
  const fxRows = fx.batchId ? await proposals.listBatchProposals(tid, fx.batchId) : [];
  chk("X1", "ให้เลขาแก้ JV ที่ยังไม่อนุมัติ → ข้อเสนอ 1 ใบ (ยังไม่อนุมัติจริง)", fxRows.length === 1 && fxRows[0].kind === "account.journal.approve" && (await prisma.accountJournalEntry.findUnique({ where: { id: jUn }, select: { approvedAt: true } }))?.approvedAt === null, "1 ใบ", JSON.stringify(fx).slice(0, 300));
  const ex = fxRows[0] ? await proposals.executeProposal(ownerM, { tenantId: tid }, fxRows[0].id, { userId: shop.owner.id }) : null;
  const run4 = await AC.runAudit(ctx, { checkIds: ["JV_UNAPPROVED"] });
  chk("X2", "ยืนยัน → JV อนุมัติ · ข้อค้นพบหาย · ไม่มีรายการบัญชีใหม่", ex?.ok === true && run4.findings.length === 0 && (await prisma.accountJournalEntry.count({ where: { systemId: SYS } })) === beforeEntries, "0", `${JSON.stringify(ex)} ${run4.findings.length}`);
  const nf = JSON.parse(await tools.runTool({ tenantId: tid, actor, conversationId: conv.id }, "account_audit_propose_fix", { check: "EXPENSE_NO_ATTACHMENT", key: kd }));
  chk("X3", "ข้อที่ไม่มีการแก้อัตโนมัติ → ไม่สร้างข้อเสนอ + บอกเหตุผลไทย", !nf.batchId && /ไม่มีการแก้อัตโนมัติ/.test(JSON.stringify(nf)), "ไม่มีข้อเสนอ", JSON.stringify(nf).slice(0, 200));
  const rd = JSON.parse(await tools.runTool({ tenantId: tid, actor }, "account_audit_run", {}));
  chk("X4", "account_audit_run (อ่าน) ผ่านชั้นเครื่องมือ → ผลไทย ไม่มี error", !rd.error && /[ก-๙]/.test(JSON.stringify(rd)), "ok", JSON.stringify(rd).slice(0, 200));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 800) : String(e));
} finally {
  if (process.env.KEEP !== "1") for (const t of tids) { try { await F.purgeTenant(prisma, t); } catch {} }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7.3 ตรวจสมุด =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
