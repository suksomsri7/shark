// QC audit 1214 สาย S2-B — ความถูกต้องของสมุด/ภาษี/สะพานเงิน · ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้ดูหน้าจอ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-s2b.mts
//   ONLY=H1,H2 = รันเฉพาะหมวด (คั่นด้วยจุลภาค)
//   H1 (R3 S3-H1) ลงเงินตรงบนหัวกลุ่ม (ใบวางบิล/ใบรวมจ่าย) ไม่ได้ทุกทาง: รับชำระ · จ่าย · ตัดหนี้สูญ · ข้อเสนอกระทบยอด · เช็คผูกเอกสาร
//   H2 (R3 S3-H2) เช็คผูกใบรับมัดจำ/ใบแจ้งหนี้บริการ = ทางชำระปกติ (2110 + ใบกำกับมัดจำ · ใบกำกับบริการ + ปล่อย VAT พัก)
//   M11 เบิกชดเชยเงินสดย่อยพร้อมกัน · M12 ยกเลิกตัดหนี้สูญที่มีรับคืน · FX ปรับมูลค่าซ้ำ/รับเกินยอด · M14 งวดค่าเสื่อม/จำหน่าย
//   M15 50 ทวิ ภายหลังพร้อมกัน + ฐาน/รหัส · M16 ยื่น ภ.ง.ด. ซ้ำ · M17/M18 สมุดของคลัง/เงินเดือน · A5 ค่าเผื่อหนี้สูญใช้ซ้ำ
//   M7 ซื้อสินทรัพย์↔ทะเบียน · MK ตลาดออนไลน์ (ฐานภาษีขาย · CSV กำกวม) · DV มัดจำจ่าย→ค่าใช้จ่าย ภาษีซื้อไม่ซ้ำ · RQ /pay หลังยกเลิก + ใบกำกับใบที่สอง
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const ONLY = (process.env.ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const on = (k: string) => ONLY.length === 0 || ONLY.includes(k);

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 500);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
console.log(`\n===== QC audit 1214 สาย S2-B =====\n🗄️  DB QC: ${host}\n`);

let tid = "";
let prismaRef: Any = null;
try {
  const shop = await F.setupWhtShop("QC audit1214 s2b", "qc-a1214s2b");
  const { prisma, SYS, ctx, owner, bank, cust, vJur, expLedger, day } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const grp: Any = await import("@/lib/modules/account/group" as string);
  const bd: Any = await import("@/lib/modules/account/bad-debt" as string);
  const BM: Any = await import("@/lib/modules/account/bank-match" as string);
  const RC: Any = await import("@/lib/modules/account/reconcile" as string);
  const CQ: Any = await import("@/lib/modules/account/cheque" as string);
  const led = async (code: string) => (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code }, select: { id: true } })).id as string;
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  /** ยอดสุทธิ (เดบิต − เครดิต) ของบัญชีในใบสำคัญที่ยังไม่ถูกกลับ ตามตัวกรอง entry */
  const netDr = async (code: string, entry: Any) => {
    const ls = await prisma.accountJournalLine.findMany({ where: { systemId: SYS, accountId: await led(code), entry }, select: { debit: true, credit: true } });
    return ls.reduce((n: number, l: Any) => n + l.debit - l.credit, 0);
  };
  const mkInvoice = async (amount: number, o: { d?: number; due?: Date; lineKind?: string; docType?: string } = {}) => {
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: o.docType ?? "INVOICE", contactId: cust.id, issueDate: day(ym, o.d ?? 2), dueDate: o.due ?? day(ym, 3), vatMode: "EXCLUDE", lines: [{ description: `รายการ ${amount}`, qty: 1, unitPrice: amount, vatRateBp: 700, ...(o.lineKind ? { lineKind: o.lineKind } : {}) }], createdById: owner.id });
    const r = await acc.issueDocument(tid, SYS, inv.id);
    if (!r.ok) throw new Error("issue: " + JSON.stringify(r));
    return inv.id as string;
  };
  const mkExpense = async (amount: number) => {
    const e = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, issueDate: day(ym, 2), dueDate: day(ym, 20), vatMode: "NONE", lines: [{ description: `ค่าบริการ ${amount}`, qty: 1, unitPrice: amount, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const r = await exp.issueExpenseDoc(tid, SYS, e.id);
    if (!r.ok) throw new Error("issue exp: " + JSON.stringify(r));
    return e.id as string;
  };

  // ═══ H1 ═══
  if (on("H1")) {
    console.log("H1 ลงเงินตรงบนหัวกลุ่มไม่ได้:");
    const iv1 = await mkInvoice(100_000);
    const iv2 = await mkInvoice(200_000);
    const bn = await grp.createGroupDoc(tid, SYS, { docType: "BILLING_NOTE", contactId: cust.id, issueDate: iso(day(ym, 2)), dueDate: iso(day(ym, 3)), note: "H1", childIds: [iv1, iv2], createdById: owner.id });
    if (!bn.ok) throw new Error("BN: " + bn.reason);
    const bnDoc = await prisma.accountDocument.findUniqueOrThrow({ where: { id: bn.id }, select: { grandTotal: true, status: true } });
    const arBefore = await netDr("1100", {});
    const p = await acc.recordPayment(tid, SYS, bn.id, { amount: bnDoc.grandTotal, paidAt: day(ym, 4), financeAccountId: bank.id, channel: "TRANSFER", createdById: owner.id });
    chk("H1.1", "recordPayment ตรงที่ใบวางบิล = ปฏิเสธ (ด่าน recordPaymentInTx) · ลูกหนี้ใน GL ไม่ขยับ", !p.ok && /ใบวางบิล/.test(p.reason) && (await netDr("1100", {})) === arBefore, p);
    const w = await bd.writeOffWarnings(ctx, bn.id, null, day(ym, 28));
    const wo = await bd.writeOffBadDebt(ctx, { documentId: bn.id, date: day(ym, 28), ack: { codes: ["BAD_DEBT_TAX_CONDITIONS"], actorId: owner.id, via: "qc" } });
    const sum = await bd.badDebtSummary(ctx, day(ym, 28));
    chk("H1.2", "ตัดหนี้สูญ: ใบวางบิลไม่อยู่ในรายการเสนอ + ตัดตรงถูกปฏิเสธ · ใบแจ้งหนี้ลูกยังเป็นตัวเลือก", "reason" in w && !wo.ok && !sum.candidates.some((c: Any) => c.documentId === bn.id) && sum.candidates.some((c: Any) => c.documentId === iv1), { w, wo, c: sum.candidates.map((c: Any) => c.docType) });
    // กระทบยอด: แถวเงินเข้ายอดเท่ายอดใบวางบิล
    const fin: Any = await import("@/lib/modules/account/finance" as string);
    const fa = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "บัญชีกระทบยอด H1", bankName: "กสิกรไทย" });
    const MAP = { date: "Booked", description: "Memo", ref: "Code", debit: "Minus", credit: "Plus", balance: "Remain" };
    await RC.saveMapping(ctx, fa.id, MAP, owner.id);
    const amt = (bnDoc.grandTotal / 100).toFixed(2);
    const [y, m] = ym.split("-");
    const csv = ["Booked,Memo,Code,Minus,Plus,Remain", `05/${m}/${y},รับโอน ลูกค้าหักเรา,,,${amt},`].join("\n");
    const imp = await RC.importStatement(ctx, { financeId: fa.id, periodKey: ym, source: "GENERIC", fileName: "h1.csv", text: csv, userId: owner.id, useMapping: true });
    const sm = await BM.smartMatch(ctx, imp.statementId, owner.id);
    const line = await prisma.accountBankStatementLine.findFirstOrThrow({ where: { statementId: imp.statementId } });
    chk("H1.3", "smartMatch ไม่เสนอใบวางบิล (ยอดตรงยอดกลุ่ม)", sm.ok && line.suggestedDocumentId !== bn.id, { sm, s: line.suggestedDocumentId, k: line.suggestedKind });
    // แถวที่เคยเสนอใบวางบิลไว้ก่อนแก้ (ข้อมูลเก่า) — กดรับต้องปฏิเสธ
    await prisma.accountBankStatementLine.update({ where: { id: line.id }, data: { status: "UNMATCHED", suggestedKind: "DOCUMENT", suggestedDocumentId: bn.id, suggestedConfidence: 60, suggestedHint: "เก่า" } });
    const ap = await BM.acceptProposal(ctx, line.id, owner.id);
    const bnAfter = await prisma.accountDocument.findUniqueOrThrow({ where: { id: bn.id }, select: { status: true, paidTotal: true } });
    chk("H1.4", "acceptProposal ที่ชี้ใบวางบิล (ข้อเสนอเก่า) = ปฏิเสธ · ใบวางบิลไม่มีเงิน", !ap.ok && bnAfter.paidTotal === 0 && (await prisma.accountDocumentPayment.count({ where: { documentId: bn.id } })) === 0, { ap, bnAfter });
    const cq = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "IN", chequeNo: "H1-0001", bankName: "กรุงเทพ", chequeDate: day(ym, 6), amount: bnDoc.grandTotal, financeAccountId: bank.id, documentId: bn.id });
    const linkable = await CQ.chequeLinkableDocs(tid, SYS, "IN");
    chk("H1.5", "เช็คผูกใบวางบิล = ปฏิเสธ · ไม่มีแถวเช็ค · ตัวเลือกเอกสารของเช็คไม่มีใบวางบิล (มีใบแจ้งหนี้ลูก)", !cq.ok && (await prisma.accountCheque.count({ where: { systemId: SYS, chequeNo: "H1-0001" } })) === 0 && !linkable.some((d: Any) => d.id === bn.id) && linkable.some((d: Any) => d.id === iv1), { cq, n: linkable.length });
    // ฝั่งจ่าย: ใบรวมจ่าย
    const e1 = await mkExpense(50_000);
    const e2 = await mkExpense(70_000);
    const cp = await grp.createGroupDoc(tid, SYS, { docType: "COMBINED_PAYMENT", contactId: vJur.id, issueDate: iso(day(ym, 2)), dueDate: iso(day(ym, 20)), note: "H1 CP", childIds: [e1, e2], createdById: owner.id });
    if (!cp.ok) throw new Error("CP: " + cp.reason);
    const vp = await exp.recordVendorPayment(tid, SYS, cp.id, { amount: 120_000, paidAt: day(ym, 7), financeAccountId: bank.id, channel: "TRANSFER", createdById: owner.id });
    const cqOut = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "OUT", chequeNo: "H1-0002", bankName: "กรุงเทพ", chequeDate: day(ym, 7), amount: 120_000, financeAccountId: bank.id, documentId: cp.id });
    chk("H1.6", "จ่ายตรงที่ใบรวมจ่าย (recordVendorPayment / เช็คจ่ายผูก) = ปฏิเสธ", !vp.ok && /ใบรวมจ่าย/.test(vp.reason) && !cqOut.ok, { vp, cqOut });
    // positive control: ใบแจ้งหนี้ลูกรับเงินตรงได้ตามปกติ
    const pc = await acc.recordPayment(tid, SYS, iv1, { amount: 107_000, paidAt: day(ym, 8), financeAccountId: bank.id, channel: "TRANSFER", createdById: owner.id });
    chk("H1.7", "positive control: ใบแจ้งหนี้ลูกรับเงินตรงได้", pc.ok, pc);
  }

  // ═══ H2 ═══
  if (on("H2")) {
    console.log("\nH2 เช็คผูกเอกสาร = ทางชำระปกติ:");
    const dep = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "DEPOSIT_RECEIPT", contactId: cust.id, vatMode: "EXCLUDE", issueDate: day(ym, 3), dueDate: day(ym, 3), lines: [{ description: "มัดจำ H2", qty: 1, unitPrice: 1_000_000, vatRateBp: 700 }], createdById: owner.id });
    const di = await acc.issueDocument(tid, SYS, dep.id);
    if (!di.ok) throw new Error("dep issue: " + JSON.stringify(di));
    const c1 = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "IN", chequeNo: "H2-0001", bankName: "กสิกรไทย", chequeDate: day(ym, 5), amount: 1_070_000, financeAccountId: bank.id, documentId: dep.id, note: "เช็คมัดจำ" });
    const depAfter = await prisma.accountDocument.findUniqueOrThrow({ where: { id: dep.id }, select: { status: true, paidTotal: true } });
    const ti = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "TAX_INVOICE", sourceDocId: dep.id, status: "ISSUED" }, select: { id: true, vatAmount: true } });
    const pay = await prisma.accountDocumentPayment.findFirst({ where: { documentId: dep.id, voidedAt: null }, select: { id: true, chequeId: true, channel: true } });
    chk("H2.1", "เช็ครับผูกใบรับมัดจำ: สถานะรอหัก · งวดช่องทางเช็คผูกเช็คใบนี้ · ใบกำกับมัดจำ VAT 70,000", c1.ok && depAfter.status === "AWAITING_DEDUCT" && pay?.channel === "CHEQUE" && pay.chequeId === c1.id && ti?.vatAmount === 70_000, { c1, depAfter, ti, pay });
    const dep2110 = await netDr("2110", { refType: "AccountDocument", refId: dep.id });
    const depAr = await netDr("1100", {});
    chk("H2.2", "GL: Cr 2110 1,000,000 (มัดจำรับ) · ลูกหนี้ไม่ติดลบ", dep2110 === -1_000_000 && depAr >= 0, { dep2110, depAr });
    // ใบแจ้งหนี้บริการ (VAT เมื่อรับเงิน)
    const sv = await mkInvoice(500_000, { lineKind: "SERVICE" });
    const undueBefore = await netDr("2210", {});
    const c2 = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "IN", chequeNo: "H2-0002", bankName: "กสิกรไทย", chequeDate: day(ym, 6), amount: 535_000, financeAccountId: bank.id, documentId: sv });
    const svAfter = await prisma.accountDocument.findUniqueOrThrow({ where: { id: sv }, select: { status: true } });
    const ti2 = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "TAX_INVOICE", sourceDocId: sv, status: "ISSUED" }, select: { vatAmount: true } });
    const undueAfter = await netDr("2210", {});
    chk("H2.3", "เช็ครับผูกใบแจ้งหนี้บริการ: ชำระแล้ว · ใบกำกับ VAT 35,000 · VAT พัก (2210) ถูกปล่อย 35,000", c2.ok && svAfter.status === "PAID" && ti2?.vatAmount === 35_000 && undueBefore - undueAfter === -35_000, { c2, svAfter, ti2, undueBefore, undueAfter });
    const mis = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "OUT", chequeNo: "H2-0003", bankName: "กสิกรไทย", chequeDate: day(ym, 6), amount: 1_000, documentId: sv });
    const over = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "IN", chequeNo: "H2-0004", bankName: "กสิกรไทย", chequeDate: day(ym, 6), amount: 999_999_00, documentId: await mkInvoice(10_000) });
    chk("H2.4", "ทิศเช็คไม่ตรงเอกสาร / ยอดเกินคงเหลือ = ปฏิเสธ ไม่มีแถวเช็ค", !mis.ok && !over.ok && (await prisma.accountCheque.count({ where: { systemId: SYS, chequeNo: { in: ["H2-0003", "H2-0004"] } } })) === 0, { mis, over });
    // เช็คเด้ง ⇒ ถอยงวดของใบแจ้งหนี้บริการ (ทางถอยเดียวกับฟอร์มรับชำระด้วยเช็ค)
    const b = await CQ.bounceCheque(tid, SYS, c2.id, "เช็คเด้ง H2");
    const svB = await prisma.accountDocument.findUniqueOrThrow({ where: { id: sv }, select: { status: true, paidTotal: true } });
    chk("H2.5", "เช็คเด้ง ⇒ ใบแจ้งหนี้กลับเป็นรอชำระ (paidTotal 0)", b.ok && svB.paidTotal === 0 && svB.status === "AWAITING_PAYMENT", { b, svB });
    // จ่ายด้วยเช็คผูกค่าใช้จ่าย
    const e3 = await mkExpense(80_000);
    const c3 = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "OUT", chequeNo: "H2-0005", bankName: "กสิกรไทย", chequeDate: day(ym, 9), amount: 80_000, financeAccountId: bank.id, documentId: e3 });
    const e3After = await prisma.accountDocument.findUniqueOrThrow({ where: { id: e3 }, select: { status: true } });
    const p3 = await prisma.accountDocumentPayment.findFirst({ where: { documentId: e3, voidedAt: null }, select: { chequeId: true } });
    chk("H2.6", "เช็คจ่ายผูกค่าใช้จ่าย: ชำระแล้ว ผ่านงวดจ่ายปกติ (งวดผูกเช็ค)", c3.ok && e3After.status === "PAID" && p3?.chequeId === c3.id, { c3, e3After, p3 });
    const plain = await CQ.createCheque({ tenantId: tid, systemId: SYS, direction: "IN", chequeNo: "H2-0006", bankName: "กสิกรไทย", chequeDate: day(ym, 9), amount: 12_300, financeAccountId: bank.id });
    chk("H2.7", "positive control: เช็คไม่ผูกเอกสาร ขึ้นทะเบียนได้ (ใบสำคัญ REGISTER)", plain.ok && (await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "AccountCheque", refId: plain.id } })) === 1, plain);
  }

  const prevYm = (() => { const [y, m] = ym.split("-").map(Number) as [number, number]; return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();

  // ═══ M11 ═══
  if (on("M11")) {
    console.log("\nM11 เบิกชดเชยเงินสดย่อยพร้อมกัน:");
    const fin: Any = await import("@/lib/modules/account/finance" as string);
    const FO: Any = await import("@/lib/modules/account/finance-overview" as string);
    const box = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "PETTY_CASH", name: "กล่อง M11" });
    await fin.transferBetweenFinance(tid, SYS, { transferId: `m11-top-${tid}`, fromId: bank.id, toId: box.id, amount: 500_000, date: day(prevYm, 3), createdById: owner.id });
    const e = await mkExpense(30_000);
    const pr = await exp.recordVendorPayment(tid, SYS, e, { amount: 30_000, paidAt: day(prevYm, 5), financeAccountId: box.id, channel: "CASH", createdById: owner.id });
    const pay = await prisma.accountDocumentPayment.findFirstOrThrow({ where: { documentId: e, voidedAt: null }, select: { id: true } });
    const rs = await Promise.all([0, 1, 2].map(() => FO.reimbursePettyCash(tid, SYS, { paymentId: pay.id, sourceFinanceId: bank.id, date: day(prevYm, 6) })));
    const transfers = await prisma.accountFinanceTransfer.findMany({ where: { systemId: SYS, toId: box.id, amountSatang: 30_000 }, select: { id: true, entryId: true } });
    chk("M11.1", "3 คำขอพร้อมกัน ⇒ สำเร็จ 1 · โอน 1 แถว (คีย์ petty-reimb:<payment>) · ใบสำคัญ 1", pr.ok && rs.filter((r: Any) => r.ok).length === 1 && transfers.length === 1 && transfers[0].id === `petty-reimb:${pay.id}` && !!transfers[0].entryId, { rs, transfers });
    const again = await FO.reimbursePettyCash(tid, SYS, { paymentId: pay.id, sourceFinanceId: bank.id });
    chk("M11.2", "เบิกซ้ำภายหลัง = ปฏิเสธ", !again.ok, again);
  }

  // ═══ M12 ═══
  if (on("M12")) {
    console.log("\nM12 ยกเลิกตัดหนี้สูญที่มีรับคืนแล้ว:");
    const iv = await mkInvoice(200_000, { d: 1, due: day(prevYm, 2) });
    await prisma.accountDocument.update({ where: { id: iv }, data: { issueDate: day(prevYm, 1), dueDate: day(prevYm, 2) } });
    const wo = await bd.writeOffBadDebt(ctx, { documentId: iv, date: day(ym, 1), ack: { codes: ["BAD_DEBT_TAX_CONDITIONS"], actorId: owner.id, via: "qc" } });
    const rc = await bd.recoverBadDebt(ctx, { documentId: iv, amount: 50_000, date: day(ym, 2), channel: "TRANSFER", financeAccountId: bank.id, createdById: owner.id });
    const v1 = wo.ok ? await acc.voidPayment(tid, SYS, iv, wo.paymentId, "ตัดผิด") : { ok: false, reason: "no wo" };
    const live = wo.ok ? await prisma.accountDocumentPayment.findUnique({ where: { id: wo.paymentId }, select: { voidedAt: true } }) : null;
    chk("M12.1", "มีรับคืน 50,000 ⇒ ยกเลิกการตัดหนี้สูญ = ปฏิเสธ (การตัดยังมีผล)", wo.ok && rc.ok && !v1.ok && /รับคืน/.test(v1.reason ?? "") && !live?.voidedAt, { wo, rc, v1 });
    const vr = rc.ok ? await bd.voidBadDebtRecovery(ctx, { recoveryId: rc.recoveryId, reason: "รับผิดใบ", actorId: owner.id }) : null;
    const v2 = wo.ok ? await acc.voidPayment(tid, SYS, iv, wo.paymentId, "ตัดผิด") : null;
    chk("M12.2", "ยกเลิกรายการรับคืนก่อน ⇒ ยกเลิกการตัดหนี้สูญได้", vr?.ok && v2?.ok, { vr, v2 });
  }

  // ═══ FX (กลาง 13 + R3 กลาง 6) ═══
  if (on("FX")) {
    console.log("\nFX ปรับมูลค่าซ้ำ = ลงเฉพาะส่วนเพิ่ม · รับเกินยอดค้าง = ปฏิเสธ:");
    const FX: Any = await import("@/lib/modules/account/fx" as string);
    const PAY: Any = await import("@/lib/modules/account/payment" as string);
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: day(prevYm, 2), dueDate: day(prevYm, 28), vatMode: "EXCLUDE", lines: [{ description: "Dive package FX", qty: 1, unitPrice: 10000, vatRateBp: 700 }], createdById: owner.id });
    const a = await FX.applyDocFx(ctx, inv.id, { currency: "USD", rate: "36", rateDate: iso(day(prevYm, 2)) });
    const is = await acc.issueDocument(tid, SYS, inv.id);
    const d0 = await prisma.accountDocument.findUniqueOrThrow({ where: { id: inv.id }, select: { grandTotal: true, fcGrandTotal: true, docNo: true } });
    const ymd = (d: number) => `${prevYm}-${String(d).padStart(2, "0")}`;
    const r1 = await FX.postFxRevaluation(ctx, ymd(10), { USD: "37" }, owner.id);
    const r2 = await FX.postFxRevaluation(ctx, ymd(20), { USD: "37.5" }, owner.id);
    const r3 = await FX.postFxRevaluation(ctx, ymd(25), { USD: "37.5" }, owner.id);
    const arLine = async (entryId: string) => { const ls = await prisma.accountJournalLine.findMany({ where: { entryId, accountId: await led("1100") }, select: { debit: true, credit: true } }); return ls.reduce((n: number, l: Any) => n + l.debit - l.credit, 0); };
    chk("FX.1", "ใบ USD 107.00 @36 = 385,200 · ปรับ @37 = +10,700 · ปรับ @37.5 = +5,350 (ส่วนเพิ่ม — ไม่ใช่ 16,050) · ปรับซ้ำอัตราเดิม = ไม่มีผลต่าง", a.ok && is.ok && d0.grandTotal === 385_200 && r1.ok && (await arLine(r1.entryId)) === 10_700 && r2.ok && (await arLine(r2.entryId)) === 5_350 && !r3.ok, { a, d0, r1, r2, r3 });
    const over = await PAY.recordPayments(tid, SYS, inv.id, [{ paidAt: iso(day(prevYm, 26)), financeAccountId: bank.id, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 20000, rate: "37" } }], { userId: owner.id });
    const exact = await PAY.recordPayments(tid, SYS, inv.id, [{ paidAt: iso(day(prevYm, 26)), financeAccountId: bank.id, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 10700, rate: "37" } }], { userId: owner.id });
    chk("FX.2", "รับ 200 USD (ค้าง 107) = ปฏิเสธ «เกินยอดคงเหลือ» · positive: รับพอดี 107 USD ได้ กำไร 10,700", !over.ok && /เกินยอดคงเหลือ/.test(over.reason ?? "") && exact.ok && exact.status === "PAID", { over, exact });
  }

  // ═══ M14 ═══
  if (on("M14")) {
    console.log("\nM14 งวดค่าเสื่อม · งวดอนาคต · จำหน่ายหลังค่าเสื่อมงวดถัดไป:");
    const asset: Any = await import("@/lib/modules/account/asset" as string);
    chk("M14.1", "normalizePeriodKey: '2026-1' → '2026-01' · ' 2026-09 ' → '2026-09' · '2026-13'/'2026/01' → null", asset.normalizePeriodKey("2026-1") === "2026-01" && asset.normalizePeriodKey(" 2026-09 ") === "2026-09" && asset.normalizePeriodKey("2026-13") === null && asset.normalizePeriodKey("2026/01") === null);
    const reg = await asset.registerAsset(ctx, { name: "คอมเพรสเซอร์ M14", category: null, acquiredDate: day(prevYm, 1), startDepDate: day(prevYm, 1), cost: 1_200_000, salvageValue: 100, usefulLifeMonths: 60, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") });
    const [py, pm] = prevYm.split("-");
    const runShort = await asset.runDepreciation(ctx, `${py}-${Number(pm)}`);
    const runAgain = await asset.runDepreciation(ctx, prevYm);
    const fut = await asset.runDepreciation(ctx, "2099-01");
    const rows = await prisma.accountDepreciation.findMany({ where: { assetId: reg.id }, select: { periodKey: true } });
    chk("M14.2", "งวด 'YYYY-M' เก็บเป็น 'YYYY-MM' · รันซ้ำด้วยรูปเต็ม = ไม่คิดซ้ำ · งวดอนาคต = error ไม่คิด", reg.ok && runShort.periodKey === prevYm && runShort.posted.some((p: Any) => p.assetId === reg.id) && !runAgain.posted.some((p: Any) => p.assetId === reg.id) && !!fut.error && fut.posted.length === 0 && rows.length === 1 && rows[0].periodKey === prevYm, { runShort: runShort.periodKey, again: runAgain.posted.length, fut: fut.error, rows });
    const run2 = await asset.runDepreciation(ctx, ym);
    const dsp = await asset.disposeAsset(ctx, { assetId: reg.id, mode: "WRITE_OFF", date: day(prevYm, 20) });
    chk("M14.3", "มีค่าเสื่อมงวดเดือนนี้แล้ว จำหน่ายย้อนวันในเดือนก่อน = ปฏิเสธ (ให้กลับรายการงวดหลังก่อน)", run2.posted.some((p: Any) => p.assetId === reg.id) && !dsp.ok && /หลังวันจำหน่าย/.test(dsp.reason ?? ""), { dsp });
    const dspOk = await asset.disposeAsset(ctx, { assetId: reg.id, mode: "WRITE_OFF", date: day(ym, 15) });
    const twice = await asset.disposeAsset(ctx, { assetId: reg.id, mode: "WRITE_OFF", date: day(ym, 15) });
    chk("M14.4", "positive: จำหน่ายในงวดเดียวกับค่าเสื่อมล่าสุดได้ · จำหน่ายซ้ำ = ปฏิเสธ", dspOk.ok && !twice.ok, { dspOk, twice });
  }

  // ═══ M15 / R3 กลาง 3 ═══
  if (on("M15")) {
    console.log("\nM15 ออก 50 ทวิ ภายหลังพร้อมกัน · ฐาน/รหัสจากการจ่าย:");
    const W: Any = await import("@/lib/modules/account/wht" as string);
    const pv = await shop.payVendor({ vendorId: vJur.id, ym: prevYm, d: 7, base: 1_000_000, wht: 30_000, rateBp: 300, key: "m15" });
    await prisma.accountDocumentPayment.update({ where: { id: pv.paymentId }, data: { whtBaseSatang: 999_900, whtIncomeCode: "40(8)-QC" } });
    const rs = await Promise.all([0, 1, 2].map(() => W.issueWhtCert(tid, SYS, { paymentId: pv.paymentId, whtIncomeType: "M40_8", createdById: owner.id })));
    const certs = await prisma.accountDocument.findMany({ where: { systemId: SYS, docType: "WHT_CERT", sourcePaymentId: pv.paymentId, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true, subTotal: true, whtIncomeCode: true } });
    chk("M15.1", "3 คำขอพร้อมกัน ⇒ 50 ทวิ ที่มีผล 1 ใบ (สำเร็จ 1)", !pv.certId && rs.filter((r: Any) => r.ok).length === 1 && certs.length === 1, { rs, certs });
    chk("M15.2", "ฐาน = ฐานที่บันทึกตอนจ่าย (999,900 — ไม่ย้อนจากภาษี 30,000/3%) · รหัสขยายคัดลอกมา", certs[0]?.subTotal === 999_900 && certs[0]?.whtIncomeCode === "40(8)-QC", certs);
  }

  // ═══ M16 ═══
  if (on("M16")) {
    console.log("\nM16 ทำเครื่องหมายยื่น ภ.ง.ด. ซ้ำ:");
    const W: Any = await import("@/lib/modules/account/wht" as string);
    await shop.payVendor({ vendorId: vJur.id, ym: prevYm, d: 8, base: 500_000, wht: 15_000, rateBp: 300, incomeType: "M40_8", key: "m16" });
    await shop.payVendor({ vendorId: vJur.id, ym: prevYm, d: 9, base: 200_000, wht: 6_000, rateBp: 300, incomeType: "M40_8", key: "m16b" });
    const m1 = await W.markFiled(tid, SYS, { form: 53, periodKey: prevYm, filedById: owner.id });
    const f1 = await prisma.accountWhtFiling.findFirst({ where: { systemId: SYS, form: 53, periodKey: prevYm }, select: { filedAt: true, totalTaxSatang: true } });
    const same = await W.markFiled(tid, SYS, { form: 53, periodKey: prevYm, filedById: owner.id });
    // ยอดเปลี่ยนหลังยื่น: การจ่ายหัก ณ ที่จ่ายเดือนเดียวกันที่ยังไม่ออก 50 ทวิ (อยู่ในรายงาน ภ.ง.ด. แล้ว)
    await shop.payVendor({ vendorId: vJur.id, ym: prevYm, d: 10, base: 100_000, wht: 3_000, rateBp: 300, key: "m16c" });
    const m2 = await W.markFiled(tid, SYS, { form: 53, periodKey: prevYm, filedById: owner.id });
    const f2 = await prisma.accountWhtFiling.findFirst({ where: { systemId: SYS, form: 53, periodKey: prevYm }, select: { filedAt: true, totalTaxSatang: true } });
    chk("M16.1", "ยื่นแล้วกดซ้ำยอดเดิม = ผลเดิม (idempotent) · ยอดเปลี่ยนหลังยื่นแล้วกดซ้ำ = ปฏิเสธ · วันที่ยื่น/ยอดเดิมไม่ถูกทับ", m1.ok && same.ok && same.totalTaxSatang === m1.totalTaxSatang && !m2.ok && /ยื่นเพิ่มเติม/.test(m2.reason ?? "") && f2?.filedAt.getTime() === f1?.filedAt.getTime() && f2?.totalTaxSatang === f1?.totalTaxSatang, { m1, same, m2, f1, f2 });
    const um = await W.unmarkFiled(tid, SYS, { form: 53, periodKey: prevYm, userId: owner.id, reason: "ยื่นใหม่" });
    const m3 = await W.markFiled(tid, SYS, { form: 53, periodKey: prevYm, filedById: owner.id });
    chk("M16.2", "positive: ยกเลิกเครื่องหมายแล้วทำใหม่ได้ (ยอดใหม่ = ครั้งแรก + 3,000)", um.ok && m3.ok && m3.totalTaxSatang === m1.totalTaxSatang + 3_000, { um, m3, m1 });
  }

  // ═══ M17 / M18 ═══
  if (on("M17")) {
    console.log("\nM17/M18 สมุดที่รับต้นทุนคลัง/เงินเดือน:");
    const facade: Any = await import("@/lib/modules/account" as string);
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const inv = (await sysSvc.createSystem(tid, "INVENTORY", "คลัง M17")).id as string;
    const one = await facade.inventoryBookOf(tid, inv);
    const SYS2 = (await sysSvc.createSystem(tid, "ACCOUNT", "สมุดเล่มสอง M17")).id as string;
    const many = await facade.inventoryBookOf(tid, inv);
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS2, linkedKind: "INVENTORY", linkedId: inv } });
    const linked = await facade.inventoryBookOf(tid, inv);
    await prisma.accountSystemLink.updateMany({ where: { systemId: SYS2, linkedId: inv }, data: { enabled: false } });
    const off = await facade.inventoryBookOf(tid, inv);
    chk("M17.1", "สมุดเล่มเดียวไม่มีการเชื่อม = เล่มนั้น (ทางเดิม) · สองเล่มไม่มีการเชื่อม = ไม่ลง · เชื่อมเล่มสอง = เล่มสอง (ไม่ใช่เล่มแรก) · ตัดการเชื่อม = ไม่ลง", one.systemId === SYS && many.systemId === null && linked.systemId === SYS2 && off.systemId === null, { one, many, linked, off });
    const hr: Any = await import("@/lib/modules/hr/payroll" as string);
    const hrSys = (await sysSvc.createSystem(tid, "HR", "HR M18")).id as string;
    const hctx = { tenantId: tid, systemId: hrSys };
    const b0 = await hr.payrollV1BookOf(hctx);
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS2, linkedKind: "HR", linkedId: hrSys } });
    const b1 = await hr.payrollV1BookOf(hctx);
    await prisma.accountSystemLink.updateMany({ where: { systemId: SYS2, linkedId: hrSys }, data: { config: { autoPost: false } } });
    const b2 = await hr.payrollV1BookOf(hctx);
    chk("M18.1", "เงินเดือนรุ่น 1: สองสมุดไม่มีการเชื่อม = ไม่ลง · เชื่อมเล่มสอง = เล่มสอง · ปิดสวิตช์ลงบัญชี = ไม่ลง", b0.id === null && b1.id === SYS2 && b2.id === null && /ปิดการลงบัญชี/.test(b2.why ?? ""), { b0, b1, b2 });
  }

  // ═══ A5 (R3 กลาง 5) ═══
  if (on("A5")) {
    console.log("\nA5 ค่าเผื่อหนี้สงสัยจะสูญใช้ซ้ำไม่ได้ (พร้อมกัน/ย้อนวัน):");
    const allowOf = async () => { const ls = await prisma.accountJournalLine.findMany({ where: { systemId: SYS, accountId: await led("1109") }, select: { debit: true, credit: true } }).catch(() => []); return ls.reduce((n: number, l: Any) => n + l.credit - l.debit, 0); };
    const st = await bd.setDoubtfulAllowance(ctx, { target: 100_000, date: day(prevYm, 1) });
    const mk = async () => { const id = await mkInvoice(100_000, { d: 1 }); await prisma.accountDocument.update({ where: { id }, data: { issueDate: day(prevYm, 1), dueDate: day(prevYm, 2) } }); return id; };
    const [x1, x2] = [await mk(), await mk()];
    const ack = { codes: ["BAD_DEBT_TAX_CONDITIONS"], actorId: owner.id, via: "qc" };
    const ws = await Promise.all([x1, x2].map((id) => bd.writeOffBadDebt(ctx, { documentId: id, amount: 100_000, date: day(prevYm, 20), ack })));
    const used = async (pid: string) => { const e = await prisma.accountJournalEntry.findFirst({ where: { refType: "AccountDocumentPayment", refId: pid }, select: { lines: { where: { accountId: await led("1109") }, select: { debit: true } } } }); return (e?.lines ?? []).reduce((n: number, l: Any) => n + l.debit, 0); };
    const u = ws.every((w: Any) => w.ok) ? (await used(ws[0].paymentId)) + (await used(ws[1].paymentId)) : -1;
    chk("A5.1", "ค่าเผื่อ 100,000 · ตัดหนี้สูญ 2 ใบพร้อมกัน ⇒ ใช้ค่าเผื่อรวม 100,000 (ไม่ใช่ 200,000) · ยอดค่าเผื่อไม่ติดลบ", st.ok && u === 100_000 && (await allowOf()) === 0, { st, ws, u, bal: await allowOf() });
    const x3 = await mk();
    const wb = await bd.writeOffBadDebt(ctx, { documentId: x3, amount: 100_000, date: day(prevYm, 10), ack });
    chk("A5.2", "ตัดย้อนวัน (ก่อนวันที่ค่าเผื่อถูกใช้หมด) ⇒ ใช้ค่าเผื่อ 0 · ยอดค่าเผื่อยังไม่ติดลบ", wb.ok && (await used(wb.paymentId)) === 0 && (await allowOf()) === 0, { wb, bal: await allowOf() });
  }

  // ═══ M7 (R3 กลาง 7) ═══
  if (on("M7")) {
    console.log("\nM7 เอกสารซื้อสินทรัพย์ ↔ ทะเบียน:");
    const asset: Any = await import("@/lib/modules/account/asset" as string);
    const mkAp = async (issue: boolean) => {
      const e = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "ASSET_PURCHASE", contactId: vJur.id, issueDate: day(prevYm, 3), vatMode: "NONE", lines: [{ description: "เครื่องอัดอากาศ", qty: 1, unitPrice: 900_000, vatRateBp: 0, accountId: await led("1610") }], createdById: owner.id });
      if (issue) { const r = await exp.issueExpenseDoc(tid, SYS, e.id); if (!r.ok) throw new Error("ap issue " + JSON.stringify(r)); }
      return e.id as string;
    };
    const base = { name: "เครื่อง M7", category: null, acquiredDate: day(prevYm, 3), startDepDate: day(prevYm, 3), cost: 900_000, salvageValue: 100, usefulLifeMonths: 60, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") };
    const draft = await mkAp(false);
    const rDraft = await asset.registerAsset(ctx, { ...base, sourceDocumentId: draft });
    const ap = await mkAp(true);
    const rOk = await asset.registerAsset(ctx, { ...base, sourceDocumentId: ap });
    const v = await exp.voidExpenseDoc(tid, SYS, ap, "ซื้อผิด");
    const apSt = await prisma.accountDocument.findUniqueOrThrow({ where: { id: ap }, select: { status: true } });
    chk("M7.1", "ขึ้นทะเบียนจากร่าง = ปฏิเสธ · จากเอกสารที่ออกแล้ว = ได้ · ยกเลิกเอกสารที่ขึ้นทะเบียนแล้ว = ปฏิเสธ (เอกสารยังมีผล)", !rDraft.ok && rOk.ok && !v.ok && /ขึ้นทะเบียนสินทรัพย์/.test(v.reason ?? "") && apSt.status !== "VOIDED", { rDraft, rOk, v, apSt });
    const ap2 = await mkAp(true);
    const v2 = await exp.voidExpenseDoc(tid, SYS, ap2, "ซื้อผิด");
    const r2 = await asset.registerAsset(ctx, { ...base, sourceDocumentId: ap2 });
    chk("M7.2", "positive: เอกสารที่ยังไม่ขึ้นทะเบียนยกเลิกได้ · แล้วขึ้นทะเบียนจากเอกสารที่ยกเลิก = ปฏิเสธ", v2.ok && !r2.ok, { v2, r2 });
  }

  // ═══ MK (R3 กลาง 1 + R2 กลาง 21) ═══
  if (on("MK")) {
    console.log("\nMK ตลาดออนไลน์: ฐานรายงานภาษีขาย · ไฟล์ที่เครื่องหมายกำกวม:");
    const gl: Any = await import("@/lib/modules/account/gl" as string);
    const SR: Any = await import("@/lib/modules/account/sales-tax-report" as string);
    const MKT: Any = await import("@/lib/modules/account/marketplace" as string);
    const before = await SR.salesTaxReport(ctx, prevYm);
    const pm = await gl.postMarketplaceSettlement(ctx, { importId: `mk-${tid}`, platform: "SHOPEE", date: day(prevYm, 12), saleGross: 107_000, outputVat: 7_000, feeGross: 0, shippingGross: 0, feeInputVat: 0, shippingInputVat: 0, payout: 107_000, bankLedgerId: bank.ledgerAccountId, memo: "Shopee MK" });
    const after = await SR.salesTaxReport(ctx, prevYm);
    const row = after.rows.find((r: Any) => r.kind === "JOURNAL" && r.vat === 7_000);
    chk("MK.1", "ใบสำคัญยอดขายตลาดออนไลน์ 107,000 (VAT 7,000) ⇒ แถวรายงานภาษีขาย ฐาน 100,000 · ฐานรวม +100,000 · ภาษี +7,000", "entryId" in pm && row?.base === 100_000 && after.total.base - before.total.base === 100_000 && after.total.vat - before.total.vat === 7_000, { row, b: before.total, a: after.total });
    const M = { orderId: "Order ID", sale: "Item Price", commission: "Commission Fee", payout: "Payout" };
    const refund = MKT.parseSettlementCsv("Order ID,Item Price,Commission Fee,Payout\nR1,-100.00,5.00,-95.00\nS1,200.00,10.00,190.00\n", M);
    const mixed = MKT.parseSettlementCsv("Order ID,Item Price,Commission Fee,Payout\nS1,200.00,-10.00,190.00\nS2,100.00,-5.00,95.00\nS3,100.00,5.00,105.00\n", M);
    const negFees = MKT.parseSettlementCsv("Order ID,Item Price,Commission Fee,Payout\nS1,200.00,-10.00,190.00\nS2,100.00,-5.00,95.00\n", M);
    chk("MK.2", "แถวยอดขายติดลบ (คืนเงิน) = ปฏิเสธแถว ไม่กลายเป็นยอดขาย · คอลัมน์ค่าธรรมเนียมมีทั้งบวก/ลบ = ปฏิเสธแถวที่สวน · positive: ค่าธรรมเนียมติดลบทั้งคอลัมน์ อ่านเป็นยอดหัก",
      refund.rows.length === 1 && refund.rows[0].orderId === "S1" && refund.errors.length === 1 && mixed.rows.length === 2 && mixed.errors.length === 1 && !mixed.rows.some((r: Any) => r.orderId === "S3") && negFees.rows.length === 2 && negFees.rows[0].commission === 1_000 && negFees.errors.length === 0,
      { refund, mixed: mixed.errors, negFees: negFees.rows.map((r: Any) => r.commission) });
  }

  // ═══ DV (คำถามผู้ทดสอบ: มัดจำจ่าย VAT 65.42 → หักในค่าใช้จ่าย VAT 196.26 นับภาษีซื้อซ้ำไหม) ═══
  if (on("DV")) {
    console.log("\nDV มัดจำจ่าย + ค่าใช้จ่ายที่หักมัดจำ — ภาษีซื้อรวม:");
    const PT: Any = await import("@/lib/modules/account/purchase-tax-report" as string);
    const vat1150 = async () => { const ls = await prisma.accountJournalLine.findMany({ where: { systemId: SYS, accountId: await led("1150"), entry: { date: { gte: day(prevYm, 1), lt: day(ym, 1) } } }, select: { debit: true, credit: true } }); return ls.reduce((n: number, l: Any) => n + l.debit - l.credit, 0); };
    const before = { rep: (await PT.purchaseTaxReport(ctx, prevYm)).total, gl: await vat1150() };
    const dep = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "DEPOSIT_PAYMENT", contactId: vJur.id, issueDate: day(prevYm, 4), vatMode: "EXCLUDE", lines: [{ description: "มัดจำค่าเช่าเรือ", qty: 1, unitPrice: 93_458, vatRateBp: 700 }], createdById: owner.id });
    const di = await exp.issueExpenseDoc(tid, SYS, dep.id);
    const dp = await exp.recordVendorPayment(tid, SYS, dep.id, { amount: 100_000, paidAt: day(prevYm, 4), financeAccountId: bank.id, channel: "TRANSFER", createdById: owner.id });
    const depDoc = await prisma.accountDocument.findUniqueOrThrow({ where: { id: dep.id }, select: { vatAmount: true, grandTotal: true, status: true } });
    const e = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, issueDate: day(prevYm, 14), vatMode: "EXCLUDE", depositPaymentId: dep.id, lines: [{ description: "ค่าเช่าเรือ", qty: 1, unitPrice: 280_374, vatRateBp: 700, accountId: expLedger.id }], createdById: owner.id });
    const ei = await exp.issueExpenseDoc(tid, SYS, e.id);
    const eDoc = await prisma.accountDocument.findUniqueOrThrow({ where: { id: e.id }, select: { vatAmount: true, grandTotal: true, depositDeducted: true } });
    const after = { rep: await PT.purchaseTaxReport(ctx, prevYm), gl: await vat1150() };
    const dRep = after.rep.total.vat - before.rep.vat;
    const dGl = after.gl - before.gl;
    const rows = after.rep.rows.filter((r: Any) => r.docId === dep.id || r.docId === e.id).map((r: Any) => ({ doc: r.docType, base: r.base, vat: r.vat }));
    chk("DV.1", "มัดจำ VAT 6,542 (65.42) + ค่าใช้จ่าย VAT 19,626 (196.26) หักมัดจำ 100,000 ⇒ ภาษีซื้อรวมเดือนนั้น = 19,626 ทั้งรายงานและ GL (ใบค่าใช้จ่ายลงเฉพาะ 13,084 — ไม่นับซ้ำ)",
      di.ok && dp.ok && depDoc.vatAmount === 6_542 && ei.ok && eDoc.vatAmount === 19_626 && eDoc.depositDeducted === 100_000 && dRep === 19_626 && dGl === 19_626, { depDoc, eDoc, dRep, dGl, rows });
    console.log("     แถวรายงานภาษีซื้อ:", JSON.stringify(rows));
  }

  // ═══ RQ (R3 กลาง 12 /pay · R3 กลาง 13 ใบกำกับใบที่สอง) ═══
  if (on("RQ")) {
    console.log("\nRQ หน้า /pay หลังยกเลิก · ใบกำกับเต็มรูปใบที่สองของการขายเดียว:");
    const fin: Any = await import("@/lib/modules/account/finance" as string);
    const PR: Any = await import("@/lib/modules/account/payment-request" as string);
    const w = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "E_WALLET", name: "พร้อมเพย์ RQ", promptpayId: "0812345678", openingEntries: [] });
    const iv = await mkInvoice(100_000);
    const rq = await PR.createPaymentRequest(ctx, iv, { financeId: w.id, expiresInDays: 7, userId: owner.id });
    const tok = rq.ok ? rq.request.token : "";
    const p1 = await PR.getPublicPaymentPage(tok);
    const vd = await acc.voidDocument(tid, SYS, iv, "ยกเลิก RQ");
    const p2 = await PR.getPublicPaymentPage(tok);
    chk("RQ.1", "หน้า /pay: ก่อนยกเลิก = รอชำระมี QR · ยกเลิกเอกสารแล้ว = ยกเลิก ไม่มี QR/ลิงก์จ่าย", rq.ok && p1?.status === "PENDING" && !!p1.qrPayload && vd.ok && p2?.status === "CANCELLED" && p2.qrPayload === null && p2.providerUrl === null, { rq: rq.ok, p1: p1?.status, vd, p2 });
    const iv2 = await mkInvoice(200_000);
    const pay = await acc.recordPayment(tid, SYS, iv2, { amount: 214_000, paidAt: day(ym, 4), financeAccountId: bank.id, channel: "TRANSFER", createdById: owner.id });
    // รับเงินครบ ⇒ ใบกำกับของงวด (บริการ VAT เมื่อรับเงิน) + ใบเสร็จอัตโนมัติ (ค่าตั้งเริ่ม)
    const ivTi = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "TAX_INVOICE", sourceDocId: iv2, status: "ISSUED" }, select: { id: true } });
    const rcpt = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "RECEIPT", sourceDocId: iv2, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true } });
    // ร่างใบกำกับเต็มรูปจากใบเสร็จ (แบบที่คำขอ /r/ เขียน) — createDocument ปฏิเสธการสร้างตรงพร้อมต้นทาง ⇒ เขียนแถวร่างตรง
    const d2 = rcpt ? await prisma.accountDocument.create({ data: { tenantId: tid, systemId: SYS, docType: "TAX_INVOICE", status: "DRAFT", direction: "OUT", contactId: cust.id, sourceDocId: rcpt.id, issueDate: day(ym, 5), vatMode: "EXCLUDE", subTotal: 200_000, vatAmount: 14_000, grandTotal: 214_000, lines: { create: [{ tenantId: tid, systemId: SYS, sortOrder: 0, description: "ขอใบกำกับ /r/", qty: 1, unitPrice: 200_000, vatRateBp: 700, amount: 200_000 }] } }, select: { id: true } }) : null;
    const d2Iss = d2 ? await acc.issueDocument(tid, SYS, d2.id) : null;
    const d2Row = d2 ? await prisma.accountDocument.findUnique({ where: { id: d2.id }, select: { status: true } }) : null;
    chk("RQ.2", "ใบแจ้งหนี้รับเงินแล้วมีใบกำกับของงวด · ร่างใบกำกับเต็มรูปจากใบเสร็จของการขายเดียวกัน (ทาง /r/) ออกไม่ได้ (ยังเป็นร่าง)", pay.ok && !!ivTi && !!rcpt && d2Iss?.ok === false && /ออกใบกำกับภาษีแล้ว/.test(d2Iss.reason ?? "") && d2Row?.status === "DRAFT", { pay: pay.ok, ivTi, rcpt, d2Iss, d2Row });
  }
} catch (e) {
  findings.push(`เกิดข้อผิดพลาด: ${(e as Error).stack ?? e}`);
  console.log("  ❌ " + ((e as Error).stack ?? e));
} finally {
  if (tid && prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1").catch((e: Error) => console.log("  (ลบร้านทิ้งไม่หมด: " + e.message.slice(0, 160) + ")"));
  if (prismaRef) await prismaRef.$disconnect();
}
console.log(`\n${findings.length === 0 ? "✅" : "❌"} ผ่าน ${passed} ข้อ · พบปัญหา ${findings.length} ข้อ`);
if (findings.length) {
  for (const f of findings) console.log("   - " + f);
  process.exit(1);
}
