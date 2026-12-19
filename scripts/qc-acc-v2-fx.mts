// QC ACC T6.5 — สกุลเงินต่างประเทศบนเอกสาร: แปลงบาท · VAT เป็นบาท · ใบพิมพ์ (อัตรา + วันที่ของอัตรา) · กำไร/ขาดทุนที่เกิดขึ้นจริง · ยอดค้าง ณ สิ้นงวด
// design note ledger/wo-notes/T6.5.md · ฟิกซ์เจอร์ของตัวเอง (ร้าน "QC T6.5 สกุลเงิน" สร้าง/ลบเอง · KEEP=1 = เก็บไว้)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-fx.mts
//
// เฉลยมือ (หน่วยย่อย ×100 · ปัดครึ่งขึ้นต่อราคาต่อหน่วย):
//   F1 ใบแจ้งหนี้ USD อัตรา 36.123456: 2 × 100.00 + 1 × 50.25 · VAT 7% แยกนอก
//      บาท/หน่วย 10000×36.123456 = 361234.56 → 361235 · 5025×36.123456 = 181520.37 → 181520
//      ฐาน 722470 + 181520 = 903990 · VAT ต่อบรรทัด 50572.9→50573 + 12706.4→12706 = 63279 · รวม 967269
//      USD: ฐาน 20000 + 5025 = 25025 · VAT 1400 + 351.75→352 = 1752 · รวม 26777
//   F2 รับเต็ม 267.77 USD @35.5 = 950583.5 → 950584 · หนี้ที่ตัด 967269 · ขาดทุน 16685 · JV Dr เงิน 950584 Dr 6915 16685 / Cr 1100 967269
//   F3 ใบ 100.00 USD @36.123456 VAT 0% = 361235 · รับ 40.00 @37: ตัด 4000×36.123456 = 144493.82 → 144494 · ได้ 148000 · กำไร 3506
//      รับ 60.00 @36 (ปิดยอด): ตัด 361235 − 144494 = 216741 · ได้ 216000 · ขาดทุน 741 · ลูกหนี้ใบนี้ = 0
//   F9 ซื้อ 1,000.00 USD @35 VAT 7%: บาท/หน่วย 3500000 · VAT 245000 · รวม 3745000 · USD รวม 107000
//      จ่ายเต็ม @36 = 3852000 · ฝั่งเจ้าหนี้ ขาดทุน 107000 · JV Dr 2100 3745000 Dr 6915 107000 / Cr เงิน 3852000
//   F10 ค้าง ณ สิ้นงวด อัตราปิด 35: ใบขาย 200.00 USD @36 (720000) → 700000 ผลต่าง −20000 · ใบซื้อ 50.00 USD @36 (180000) → 175000 ผลต่าง +5000 · รวม −15000
//       JV ปรับมูลค่า: Cr 1100 20000 · Dr 2100 5000 · Cr 4950 5000 · Dr 6915 20000
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-fx");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const KEEP = process.env.KEEP === "1";
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]|ถูกกฎหมาย/;
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const FX: Any = await import("@/lib/modules/account/fx" as string);
const FXS: Any = await import("@/lib/modules/account/fx-shared" as string);
const PAY: Any = await import("@/lib/modules/account/payment" as string);
const PV: Any = await import("@/lib/modules/account/print-view" as string);
const W: Any = await import("@/lib/core/settings/legal/warnings" as string);
const TAX: Any = await import("@/lib/core/settings/legal/th-tax-2569" as string);
const SET: Any = await import("@/lib/core/settings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const finance: Any = await import("@/lib/modules/account/finance" as string);
const TENANT_NAME = "QC T6.5 สกุลเงิน";

async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

const ymd = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
let tid = "";
const users: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t65-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t65-${stamp}@qc.local`, name: "เจ้าของ T6.5" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.5")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน T6.5", vatRegistered: true, vatRateBp: 700, taxId: "0105561000650", branchCode: "00000", address: "1 ถนนสุขุมวิท กรุงเทพ" });
  await gl.ensureAccounting(ctx);
  const bank = await finance.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคาร USD", bankName: "ธนาคารทดสอบ", accountNo: "123-4-56789-0" });
  const bankId = bank.ok ? bank.id : (await PAY.listPaymentChannels(tid, SYS))[0]?.id;
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Overseas Buyer Ltd", taxId: "0105561999650", branchCode: "00000", address: "1 Main St" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "US Vendor Inc", taxId: "0105561999651", branchCode: "00000", address: "2 Main St" });
  const today = new Date();
  const T = ymd(today);
  const codeOf = new Map((await prisma.accountLedger.findMany({ where: { systemId: SYS }, select: { id: true, code: true } })).map((l: Any) => [l.id, l.code]));
  const jv = async (refType: string, refId: string) => {
    const es = await prisma.accountJournalEntry.findMany({ where: { systemId: SYS, refType, refId }, include: { lines: true } });
    const m: Record<string, { dr: number; cr: number }> = {};
    for (const e of es) for (const l of e.lines) {
      const c = codeOf.get(l.accountId) ?? (await prisma.accountLedger.findUnique({ where: { id: l.accountId } })).code;
      m[c] = { dr: (m[c]?.dr ?? 0) + l.debit, cr: (m[c]?.cr ?? 0) + l.credit };
    }
    return m;
  };

  // ═══ F0 ตัวคิดล้วน ═══
  const mic = FXS.rateMicro("36.123456");
  chk("F0.1", "rateMicro/ fcToSatang ปัดครึ่งขึ้น: 10000×36.123456 = 361235 · 5025× = 181520 · 26777×35.5 = 950584", FXS.fcToSatang(10000, mic) === 361235 && FXS.fcToSatang(5025, mic) === 181520 && FXS.fcToSatang(26777, FXS.rateMicro("35.5")) === 950584, [361235, 181520, 950584], [FXS.fcToSatang(10000, mic), FXS.fcToSatang(5025, mic)]);
  chk("F0.2", "อัตราผิดรูป/≤0/ทศนิยมเกิน 6 ตัดทิ้ง", FXS.rateMicro("abc") === null && FXS.rateMicro("0") === null && FXS.rateMicro("36.1234567") === BigInt(36123456), "null,null,36123456n", [FXS.rateMicro("abc"), FXS.rateMicro("0")]);

  // ═══ F1 ใบแจ้งหนี้ USD ═══
  const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "Dive package", qty: 2, unitPrice: 10000, vatRateBp: 700 }, { description: "Rental", qty: 1, unitPrice: 5025, vatRateBp: 700 }], createdById: owner.id });
  const a1 = await FX.applyDocFx(ctx, inv.id, { currency: "usd", rate: "36.123456", rateDate: T });
  const d1 = await prisma.accountDocument.findUnique({ where: { id: inv.id }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  chk("F1.1", "แปลงร่าง: สกุล USD · อัตรา 36.123456 · แหล่ง = ค่าตั้ง (BOT_REF)", a1.ok && d1.currency === "USD" && d1.fxRate.toString() === "36.123456" && d1.fxRateSource === "BOT_REF" && ymd(d1.fxRateDate) === T, "USD", { a1, cur: d1.currency, rate: d1.fxRate?.toString(), src: d1.fxRateSource });
  chk("F1.2", "บรรทัด: บาท/หน่วย 361235 · 181520 · ยอด 722470 · 181520 · USD เก็บ 10000 · 5025", d1.lines[0].unitPrice === 361235 && d1.lines[1].unitPrice === 181520 && d1.lines[0].amount === 722470 && d1.lines[1].amount === 181520 && d1.lines[0].fcUnitPrice === 10000 && d1.lines[1].fcAmount === 5025, "361235/181520", d1.lines.map((l: Any) => [l.unitPrice, l.amount, l.fcUnitPrice, l.fcAmount]));
  chk("F1.3", "ยอดบาท: ฐาน 903990 · VAT 63279 · รวม 967269 (VAT คิดเป็นบาท)", d1.subTotal === 903990 && d1.vatAmount === 63279 && d1.grandTotal === 967269, [903990, 63279, 967269], [d1.subTotal, d1.vatAmount, d1.grandTotal]);
  chk("F1.4", "ยอด USD อ้างอิง: ฐาน 25025 · VAT 1752 · รวม 26777", d1.fcSubTotal === 25025 && d1.fcVatAmount === 1752 && d1.fcGrandTotal === 26777, [25025, 1752, 26777], [d1.fcSubTotal, d1.fcVatAmount, d1.fcGrandTotal]);
  const a1b = await FX.applyDocFx(ctx, inv.id, "keep");
  const d1b = await prisma.accountDocument.findUnique({ where: { id: inv.id }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  chk("F1.5", "ใช้ซ้ำ (keep) ไม่แปลงซ้ำ: ยอดเท่าเดิม", a1b.ok && d1b.grandTotal === 967269 && d1b.lines[0].unitPrice === 361235, 967269, d1b.grandTotal);
  const w1 = await FX.fxIssueWarnings(ctx, d1b);
  chk("F1.6", "แหล่ง/วันที่ตรงค่าตั้ง = ไม่มีคำเตือน", w1.length === 0, [], w1);
  const iss1 = await acc.issueDocument(tid, SYS, inv.id);
  chk("F1.7", "ออกใบแจ้งหนี้ได้ · ลูกหนี้ 967269 เป็นบาท", iss1.ok && (await jv("AccountDocument", inv.id))["1100"]?.dr === 967269, 967269, [iss1, await jv("AccountDocument", inv.id)]);

  // ═══ F11 ใบพิมพ์ ═══
  const pv = await PV.loadPrintView(tid, SYS, inv.id);
  chk("F11.1", "ใบพิมพ์: ยอดหลักเป็นบาท 9,672.69 · กล่องสกุลเงิน: 1 USD = 36.123456 บาท · วันที่ของอัตรา · แหล่ง ธปท. · ยอด USD 267.77", pv.view.totals.grandTotal.replace(/,/g, "") === "9672.69" && /1 USD = 36\.123456 บาท/.test(pv.view.fx.rateText) && !!pv.view.fx.rateDate && /ธนาคารแห่งประเทศไทย/.test(pv.view.fx.source) && pv.view.fx.foreignTotal === "267.77 USD", "fx block", pv.view.fx);
  const pvEn = await PV.loadPrintView(tid, SYS, inv.id, { language: "EN" });
  chk("F11.2", "ใบพิมพ์อังกฤษ: 1 USD = 36.123456 THB · แหล่ง Bank of Thailand · ยอดเป็นบาท", /1 USD = 36\.123456 THB/.test(pvEn.view.fx.rateText) && /Bank of Thailand/.test(pvEn.view.fx.source) && pvEn.view.totals.grandTotal.replace(/,/g, "") === "9672.69", "EN", pvEn.view.fx);

  // ═══ F2 รับเต็ม ═══
  const p2 = await PAY.recordPayments(tid, SYS, inv.id, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 26777, rate: "35.5", rateDate: T } }], { userId: owner.id });
  const pay2 = p2.ok ? await prisma.accountDocumentPayment.findUnique({ where: { id: p2.paymentIds[0] } }) : null;
  chk("F2.1", "รายการชำระ: หนี้ที่ตัด 967269 · USD 26777 · อัตรา 35.5 · ขาดทุน −16685 · ใบชำระครบ", p2.ok && pay2.amount === 967269 && pay2.fcAmount === 26777 && pay2.fxRate.toString() === "35.5" && pay2.fxGainLoss === -16685 && p2.status === "PAID", { amount: 967269, gl: -16685 }, { p2, pay2 });
  const j2 = pay2 ? await jv("AccountDocumentPayment", pay2.id) : {};
  const cashCode = Object.keys(j2).find((c) => c.startsWith("10"));
  chk("F2.2", "JV: Dr เงิน 950584 · Dr 6915 16685 · Cr 1100 967269", !!cashCode && j2[cashCode].dr === 950584 && j2["6915"]?.dr === 16685 && j2["1100"]?.cr === 967269, "950584/16685/967269", j2);

  // ═══ F3 รับสองงวด ═══
  const inv3 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "Service abroad", qty: 1, unitPrice: 10000, vatRateBp: 0 }], createdById: owner.id });
  await FX.applyDocFx(ctx, inv3.id, { currency: "USD", rate: "36.123456", rateDate: T });
  await acc.issueDocument(tid, SYS, inv3.id);
  const d3 = await prisma.accountDocument.findUnique({ where: { id: inv3.id } });
  const pa = await PAY.recordPayments(tid, SYS, inv3.id, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 4000, rate: "37" } }], { userId: owner.id });
  const pA = await prisma.accountDocumentPayment.findUnique({ where: { id: pa.paymentIds?.[0] ?? "" } });
  chk("F3.1", "ใบ 100 USD = 361235 · งวด 1: 40 USD @37 ตัด 144494 · กำไร 3506 · สถานะชำระบางส่วน", d3.grandTotal === 361235 && pa.ok && pA.amount === 144494 && pA.fxGainLoss === 3506 && pa.status === "PARTIAL", [361235, 144494, 3506], [d3.grandTotal, pA?.amount, pA?.fxGainLoss, pa.status]);
  const pb = await PAY.recordPayments(tid, SYS, inv3.id, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 6000, rate: "36" } }], { userId: owner.id });
  const pB = await prisma.accountDocumentPayment.findUnique({ where: { id: pb.paymentIds?.[0] ?? "" } });
  chk("F3.2", "งวด 2 (ปิดยอด): ตัด 216741 · ขาดทุน −741 · ชำระครบ · ลูกหนี้ใบนี้ 0 (ไม่เหลือเศษสตางค์)", pb.ok && pB.amount === 216741 && pB.fxGainLoss === -741 && pb.status === "PAID", [216741, -741], [pB?.amount, pB?.fxGainLoss, pb.status]);
  const arAll = { ...(await jv("AccountDocumentPayment", pA.id)) };
  const arB = await jv("AccountDocumentPayment", pB.id);
  chk("F3.3", "สองงวด: Cr 1100 รวม 361235 · Cr 4950 3506 · Dr 6915 741", (arAll["1100"]?.cr ?? 0) + (arB["1100"]?.cr ?? 0) === 361235 && arAll["4950"]?.cr === 3506 && arB["6915"]?.dr === 741, "361235/3506/741", [arAll, arB]);
  const p4x = await PAY.recordPayments(tid, SYS, inv3.id, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 100, rate: "36" } }], { userId: owner.id });
  chk("F3.4", "ใบชำระครบแล้ว รับเพิ่ม = ไม่ทำ (ข้อความไทย)", !p4x.ok && /สถานะ|คงเหลือ/.test(p4x.reason), "fail", p4x);
  const two = await PAY.recordPayments(tid, SYS, inv.id, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 1, rate: "36" } }, { paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null }], { userId: owner.id });
  chk("F3.5", "สกุลต่างประเทศครั้งละ 1 รายการ", !two.ok && /ครั้งละ 1 รายการ/.test(two.reason), "fail", two);

  // ═══ F18 ยกเลิกรายการชำระ = กลับรายการทั้งใบ ═══
  const vv = await PAY.voidPaymentAny(tid, SYS, inv3.id, pB.id, "ทดสอบยกเลิก").catch((e: Error) => ({ ok: false, reason: e.message }));
  const arB2 = await jv("AccountDocumentPayment", pB.id);
  chk("F18.1", "ยกเลิกงวด 2: ผลรวม JV ของรายการ = 0 ทุกบัญชี (รวม 6915)", vv.ok !== false && Object.values(arB2).every((x: Any) => x.dr === x.cr), "net 0", { vv, arB2 });

  // ═══ F4 แหล่งอัตราไม่ตรงค่าตั้ง (ต้องยืนยัน) ═══
  const inv4 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 1000, vatRateBp: 700 }], createdById: owner.id });
  await FX.applyDocFx(ctx, inv4.id, { currency: "EUR", rate: "38.5", rateDate: T, rateSource: "BANK_BUY", rateBank: "ธนาคาร ก" });
  const i4a = await acc.issueDocument(tid, SYS, inv4.id);
  chk("F4.1", "แหล่ง BANK_BUY ≠ ค่าตั้ง BOT_REF: ออกไม่ยืนยัน = ต้องยืนยัน FX_RATE_SOURCE_INCONSISTENT (ป.132/2548 ข้อ 5)", !i4a.ok && JSON.stringify(i4a).includes("FX_RATE_SOURCE_INCONSISTENT") && /ป\.132\/2548/.test(JSON.stringify(i4a)), "ack", i4a);
  const i4b = await acc.issueDocument(tid, SYS, inv4.id, { ack: { codes: ["FX_RATE_SOURCE_INCONSISTENT"], actorId: owner.id, via: "qc" } });
  const ackRow = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "legal.warning.ack", targetId: inv4.id } });
  chk("F4.2", "ยืนยันแล้วออกได้ (ไม่บล็อก) + รอยรับทราบ", i4b.ok && !!ackRow, "ok", [i4b, !!ackRow]);

  // ═══ F5 วันที่ของอัตรา ═══
  const old = new Date(today.getTime() - 3 * 86_400_000);
  const w5 = await FX.fxIssueWarnings(ctx, { direction: "OUT", issueDate: today, currency: "USD", fxRateDate: old, fxRateSource: "BOT_REF" });
  chk("F5.1", "อัตราห่าง 3 วัน (ค่าเริ่ม 0) = FX_RATE_DATE_MISMATCH [U] ไม่ต้องยืนยัน + คำต่อท้ายตรวจกับนักบัญชี", w5.length === 1 && w5[0].code === "FX_RATE_DATE_MISMATCH" && !w5[0].ack && /ห่าง 3 วัน/.test(w5[0].messageTh), "1 warning", w5);
  const rowsSet = await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.legal.bookRules", scope: "ACCOUNT_BOOK", scopeId: SYS, value: [{ id: "shop-fx-tol", rule: "FX_RATE_DATE_TOLERANCE_DAYS", value: 5, from: null, to: null, source: "ร้านใช้อัตราวันทำการก่อนหน้าในวันหยุด", tag: "SHOP", checkedAt: T }] }]);
  const w5b = await FX.fxIssueWarnings(ctx, { direction: "OUT", issueDate: today, currency: "USD", fxRateDate: old, fxRateSource: "BOT_REF" });
  chk("F5.2", "ร้านทับแถวตาราง 5 วัน = ไม่เตือน (ค่าตั้งมีผลจริง)", rowsSet.ok && w5b.length === 0, [], w5b);
  const w5c = await FX.fxIssueWarnings(ctx, { direction: "IN", issueDate: today, currency: "USD", fxRateDate: old, fxRateSource: "BANK_BUY" });
  chk("F5.3", "ฝั่งซื้อ (อัตราของผู้ขาย) ไม่ตรวจ", w5c.length === 0, [], w5c);

  // ═══ F15 แหล่งที่ร้านปิดในตาราง ═══
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.legal.bookRules", scope: "ACCOUNT_BOOK", scopeId: SYS, value: [{ id: "shop-fx-off", rule: "FX_RATE_SOURCE_BOT_REF", value: 0, from: null, to: null, source: "ทดสอบ", tag: "SHOP", checkedAt: T }] }]);
  const w15 = await FX.fxIssueWarnings(ctx, { direction: "OUT", issueDate: today, currency: "USD", fxRateDate: today, fxRateSource: "BOT_REF" });
  chk("F15.1", "แถว BOT_REF = 0 ในตารางร้าน ⇒ FX_RATE_SOURCE_NOT_ACCEPTED (ต้องยืนยัน — ไม่บล็อกถาวร)", w15.some((w: Any) => w.code === "FX_RATE_SOURCE_NOT_ACCEPTED" && w.ack), "warn", w15);
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.legal.bookRules", scope: "ACCOUNT_BOOK", scopeId: SYS, value: [] }]);

  // ═══ F13 ค่าตั้งแหล่งอัตรา ═══
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.fx.rateSource", scope: "ACCOUNT_BOOK", scopeId: SYS, value: "BANK_BUY" }, { key: "account.fx.bankName", scope: "ACCOUNT_BOOK", scopeId: SYS, value: "ธนาคาร ข" }]);
  const inv13 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 1000, vatRateBp: 700 }] });
  await FX.applyDocFx(ctx, inv13.id, { currency: "JPY", rate: "0.2345", rateDate: T });
  const d13 = await prisma.accountDocument.findUnique({ where: { id: inv13.id } });
  const w13 = await FX.fxIssueWarnings(ctx, d13);
  chk("F13.1", "ค่าตั้ง BANK_BUY + ธนาคาร ข ⇒ เอกสารใหม่ใช้แหล่งนี้เอง · ไม่เตือน · JPY 10.00 × 0.2345 = 2.345 → 2.35 บาท/หน่วย", d13.fxRateSource === "BANK_BUY" && d13.fxRateBank === "ธนาคาร ข" && w13.length === 0 && (await prisma.accountDocumentLine.findFirst({ where: { documentId: inv13.id } })).unitPrice === 235, "BANK_BUY", [d13.fxRateSource, d13.fxRateBank, w13]);
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.fx.rateSource", scope: "ACCOUNT_BOOK", scopeId: SYS, value: "BOT_REF" }]);

  // ═══ F6 เปลี่ยนอัตราของร่าง = คิดบาทใหม่จากราคาต่างประเทศเดิม ═══
  const q6 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", discountAmount: 500, lines: [{ description: "a", qty: 3, unitPrice: 1999, vatRateBp: 700 }] });
  await FX.applyDocFx(ctx, q6.id, { currency: "USD", rate: "36", rateDate: T });
  await FX.applyDocFx(ctx, q6.id, { currency: "USD", rate: "37", rateDate: T });
  const d6 = await prisma.accountDocument.findUnique({ where: { id: q6.id }, include: { lines: true } });
  // 1999×37 = 73963 · ×3 = 221889 · ส่วนลด 500×37 = 18500 · ฐาน 203389 · VAT 14237.23 → 14237 · รวม 217626
  chk("F6.1", "อัตรา 36 → 37: บาท/หน่วย 73963 · ส่วนลด 18500 · รวม 217626 · USD ส่วนลด 500 คงเดิม", d6.lines[0].unitPrice === 73963 && d6.discountAmount === 18500 && d6.grandTotal === 217626 && d6.fcDiscountAmount === 500 && d6.lines[0].fcUnitPrice === 1999, [73963, 18500, 217626], [d6.lines[0].unitPrice, d6.discountAmount, d6.grandTotal, d6.fcDiscountAmount]);

  // ═══ F7 แก้ร่าง (ฟอร์ม/REST) = ราคาใหม่เป็นสกุลเอกสาร คิดบาทให้เอง ═══
  const u7 = await acc.updateDocument(tid, SYS, q6.id, { lines: [{ description: "b", qty: 1, unitPrice: 10000, vatRateBp: 700 }], discountAmount: 0 });
  const d7 = await prisma.accountDocument.findUnique({ where: { id: q6.id }, include: { lines: true } });
  chk("F7.1", "updateDocument บรรทัดใหม่ 100.00 USD @37 = 370000 · VAT 25900 · รวม 395900 · USD 10700", u7.ok && d7.lines[0].unitPrice === 370000 && d7.grandTotal === 395900 && d7.fcGrandTotal === 10700, [370000, 395900, 10700], [d7.lines[0]?.unitPrice, d7.grandTotal, d7.fcGrandTotal]);

  // ═══ F8 แปลงเอกสารติดสกุลไปด้วย ═══
  const cv = await acc.convertDocument(tid, SYS, q6.id, "INVOICE", owner.id).catch((e: Error) => ({ ok: false, reason: e.message }));
  if (!cv.ok) {
    await acc.issueDocument(tid, SYS, q6.id);
  }
  const cv2 = cv.ok ? cv : await acc.convertDocument(tid, SYS, q6.id, "INVOICE", owner.id);
  const d8 = cv2.ok ? await prisma.accountDocument.findUnique({ where: { id: cv2.newId }, include: { lines: true } }) : null;
  chk("F8.1", "ใบเสนอราคา → ใบแจ้งหนี้: USD · อัตรา 37 · บรรทัด USD 10000 · ยอดบาท 395900", !!d8 && d8.currency === "USD" && d8.fxRate.toString() === "37" && d8.lines[0].fcUnitPrice === 10000 && d8.grandTotal === 395900, "USD/37", d8 ? [d8.currency, d8.fxRate?.toString(), d8.lines[0].fcUnitPrice, d8.grandTotal] : cv2);

  // ═══ F16 กลับเป็นบาท ═══
  const q16 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 100, vatRateBp: 700 }] });
  await FX.applyDocFx(ctx, q16.id, { currency: "USD", rate: "30", rateDate: T });
  const r16 = await FX.applyDocFx(ctx, q16.id, null);
  const d16 = await prisma.accountDocument.findUnique({ where: { id: q16.id }, include: { lines: true } });
  chk("F16.1", "ล้างสกุล: เอกสารบาท · คงราคาบาทที่คิดไว้ (3000) · ช่อง fc ว่าง", r16.ok && d16.currency === null && d16.lines[0].unitPrice === 3000 && d16.lines[0].fcUnitPrice === null && d16.fcGrandTotal === null, "THB", [d16.currency, d16.lines[0].unitPrice]);
  const bad = await FX.applyDocFx(ctx, q16.id, { currency: "USD", rate: "" });
  const bad2 = await FX.applyDocFx(ctx, inv.id, { currency: "USD", rate: "30" });
  chk("F16.2", "ไม่มีอัตรา = ข้อความไทย · ใบที่ออกแล้วเปลี่ยนไม่ได้", !bad.ok && /อัตราแลกเปลี่ยน/.test(bad.reason) && !bad2.ok && /ร่าง/.test(bad2.reason), "fail ×2", [bad, bad2]);

  // ═══ F9 ฝั่งซื้อ ═══
  const pur = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "PURCHASE", contactId: vend.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "Equipment", qty: 1, unitPrice: 100000, vatRateBp: 700 }], createdById: owner.id }).catch((e: Error) => ({ error: e.message }));
  const purId = pur?.id ?? pur?.doc?.id ?? pur?.docId;
  const a9 = purId ? await FX.applyDocFx(ctx, purId, { currency: "USD", rate: "35", rateDate: T }) : { ok: false, reason: JSON.stringify(pur) };
  const d9 = purId ? await prisma.accountDocument.findUnique({ where: { id: purId } }) : null;
  chk("F9.1", "ใบซื้อ 1,000 USD @35: ฐาน 3500000 · VAT 245000 · รวม 3745000 · USD 107000", a9.ok && d9.subTotal === 3500000 && d9.vatAmount === 245000 && d9.grandTotal === 3745000 && d9.fcGrandTotal === 107000, [3500000, 245000, 3745000], d9 ? [d9.subTotal, d9.vatAmount, d9.grandTotal, d9.fcGrandTotal] : a9);
  const iss9 = purId ? await exp.issueExpenseDoc(tid, SYS, purId) : { ok: false };
  const p9 = purId ? await PAY.recordPayments(tid, SYS, purId, [{ paidAt: T, financeAccountId: bankId, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null, fx: { fcAmount: 107000, rate: "36" } }], { userId: owner.id }) : { ok: false };
  const pay9 = p9.ok ? await prisma.accountDocumentPayment.findUnique({ where: { id: p9.paymentIds[0] } }) : null;
  const j9 = pay9 ? await jv("AccountDocumentPayment", pay9.id) : {};
  const c9 = Object.keys(j9).find((c) => c.startsWith("10"));
  chk("F9.2", "จ่ายเต็ม @36: ฝั่งเจ้าหนี้ขาดทุน 107000 · JV Dr 2100 3745000 · Dr 6915 107000 · Cr เงิน 3852000", !!iss9.ok && pay9?.fxGainLoss === -107000 && j9["2100"]?.dr === 3745000 && j9["6915"]?.dr === 107000 && !!c9 && j9[c9].cr === 3852000, "3745000/107000/3852000", { iss9, pay9: pay9 && [pay9.amount, pay9.fxGainLoss], j9 });

  // ═══ F10 ยอดค้าง ณ สิ้นงวด + บันทึกปรับมูลค่า ═══
  const o1 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "open", qty: 1, unitPrice: 20000, vatRateBp: 0 }], createdById: owner.id });
  await FX.applyDocFx(ctx, o1.id, { currency: "GBP", rate: "36", rateDate: T });
  await acc.issueDocument(tid, SYS, o1.id);
  const o2 = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vend.id, issueDate: today, vatMode: "EXCLUDE", lines: [{ description: "fee", qty: 1, unitPrice: 5000, vatRateBp: 0, accountId: await gl.resolveMapping(ctx, "EXPENSE_DEFAULT") }], createdById: owner.id });
  const o2id = o2?.id ?? o2?.doc?.id ?? o2?.docId;
  await FX.applyDocFx(ctx, o2id, { currency: "GBP", rate: "36", rateDate: T });
  await exp.issueExpenseDoc(tid, SYS, o2id);
  const open0 = await FX.fxOpenItems(ctx, T, { GBP: "35" });
  const gbp = open0.items.filter((i: Any) => i.currency === "GBP");
  const ar = gbp.find((i: Any) => i.side === "AR");
  const ap = gbp.find((i: Any) => i.side === "AP");
  chk("F10.1", "GBP ค้าง: ลูกหนี้ 720000 → 700000 (−20000) · เจ้าหนี้ 180000 → 175000 (+5000) · รวม −15000 + คำเตือน NPAEs 21.8", ar?.bahtCarrying === 720000 && ar?.diff === -20000 && ap?.bahtCarrying === 180000 && ap?.diff === 5000 && gbp.reduce((a: number, i: Any) => a + i.diff, 0) === -15000 && open0.warnings[0]?.code === "FX_UNREALISED_NOT_POSTED", "−20000/+5000", { ar, ap, w: open0.warnings });
  const others = open0.items.filter((i: Any) => i.currency !== "GBP");
  const rv = await FX.postFxRevaluation(ctx, T, { GBP: "35", ...Object.fromEntries(others.map((i: Any) => [i.currency, i.bookRate])) }, owner.id);
  const jr = rv.ok ? await prisma.accountJournalEntry.findUnique({ where: { id: rv.entryId }, include: { lines: { include: { account: true } } } }) : null;
  const sum = (code: string, side: "debit" | "credit") => (jr?.lines ?? []).filter((l: Any) => l.account.code === code).reduce((a: number, l: Any) => a + l[side], 0);
  chk("F10.2", "JV ปรับมูลค่า: Cr 1100 20000 · Dr 2100 5000 · Cr 4950 5000 · Dr 6915 20000 · สมดุล", rv.ok && sum("1100", "credit") === 20000 && sum("2100", "debit") === 5000 && sum("4950", "credit") === 5000 && sum("6915", "debit") === 20000, "ตามเฉลย", jr?.lines.map((l: Any) => [l.account.code, l.debit, l.credit]) ?? rv);
  const rv2 = await FX.postFxRevaluation(ctx, T, { GBP: "35" }, owner.id);
  const cnt = await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "FxRevaluation", refId: T } });
  chk("F10.3", "บันทึกซ้ำวันเดิม = ไม่ลงซ้ำ (1 JV ต่อวันที่)", cnt === 1, 1, { cnt, rv2 });

  // ═══ F12 ภ.พ.30 / รายงานภาษีขาย ═══
  const w12 = await FX.fxTaxMonthWarnings(ctx, T.slice(0, 7));
  chk("F12.1", "เดือนนี้มีใบสกุลต่างประเทศที่มี VAT ⇒ FX_TAX_BASE_MONTH_END (ม.79/4(1))", w12[0]?.code === "FX_TAX_BASE_MONTH_END" && /79\/4/.test(w12[0].lawTh), "warn", w12);

  // ═══ F14 ตารางค่ากฎหมาย + ข้อความถึงผู้ใช้ ═══
  const rows = TAX.SYSTEM_BOOK_ROWS.filter((r: Any) => r.rule.startsWith("FX_"));
  chk("F14.1", "แถวระบบ 3 แถว: BANK_BUY 1 [V] · BOT_REF 1 [V] (ป.132/2548 ข้อ 5) · อายุอัตรา 0 [U]", rows.length === 3 && rows.find((r: Any) => r.rule === "FX_RATE_SOURCE_BANK_BUY")?.tag === "V" && rows.find((r: Any) => r.rule === "FX_RATE_SOURCE_BOT_REF")?.value === 1 && rows.find((r: Any) => r.rule === "FX_RATE_DATE_TOLERANCE_DAYS")?.tag === "U" && rows.every((r: Any) => /ป\.132\/2548/.test(r.source)), "3 rows", rows);
  const codes = ["FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED"];
  const ws = codes.map((c) => W.legalWarning(c, { used: "a", setting: "b", rateDate: "x", docDate: "y", days: 1, count: 1, diff: "0" }));
  const dirty = ws.filter((w: Any) => FORBID.test(w.messageTh) || FORBID.test(w.lawTh ?? "")).map((w: Any) => [w.code, w.messageTh]);
  chk("F14.2", "ข้อความผู้ใช้ไม่มี path/ป้าย/คำว่า ถูกกฎหมาย", dirty.length === 0, [], dirty);
  chk("F14.3", "[U] (วันที่ของอัตรา) มีคำต่อท้ายตรวจกับนักบัญชี", /นักบัญชี/.test(`${ws[2].messageTh} ${W.legalWarningRefTh(ws[2])}`), "นักบัญชี", [ws[2].messageTh, W.legalWarningRefTh(ws[2])]);
} catch (e) {
  console.error(e);
  chk("X", "ไม่มี exception", false, "no throw", String(e));
} finally {
  if (!KEEP && tid) await purgeTenant(tid).catch(() => null);
  if (!KEEP) for (const u of users) await prisma.user.deleteMany({ where: { id: u } }).catch(() => null);
  const failed = cks.filter((c) => !c.ok).map((c) => c.id);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed })}`);
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}
