// print-view.ts — ACC T2.7 · ข้อมูลหน้าพิมพ์เอกสารบัญชี (server) → PrintView ของ PrintDocument.tsx
//
// รวมไว้ที่เดียว: หน้าพิมพ์ /account/print/[docId] + ข้อสอบ (qc-acc-v2-taxdoc-print · qc-acc-v2-adjust-content) เรียกตัวเดียวกัน
//   · T1.8b §4 แถวสรุป VAT ตามกลุ่มอัตรา (ไม่มี "VAT 7% ฿0.00") · คอลัมน์ VAT "—" เมื่อเอกสารไม่มี VAT
//   · T2.7 จอนอกข้อ 3 เงื่อนไขชำระเงินจริง · ข้อ 4 หมายเหตุไม่ซ้ำ · ข้อ 6 ใบลด/เพิ่มหนี้ไม่พิมพ์ครบกำหนด/ช่องทางชำระ
//   · T2.3 กล่องมูลค่าเดิม/ที่ถูก/ผลต่าง/VAT + มาตราตามชนิด (ตารางค่ากฎหมาย) + ป้ายชนิดจริงของใบเดิม
//   · T2.10 ข้อความ "ออกตามมาตรา 86/4" เฉพาะใบที่ครบ (ค่าตั้ง print.section864)
import { getPublicBranding } from "@/lib/branding/service";
import { formatThaiDateLong } from "@/lib/ui/date";
import { tenantDb } from "@/lib/core/db";
import { ADJUST_NOTE_SECTIONS, adjustGroupOfDocType, adjustReasonOf } from "@/lib/core/settings/legal/th-tax-2569";
import type { PrintAdjustBlock, PrintView } from "@/components/account-v2/PrintDocument";
import { documentPaymentChannels } from "./doc-settings";
import { EXP_DOC_LABEL } from "./expense";
import { isGroupDocType } from "./group";
import { PURCHASE_SIDE_DOC_TYPES, buildPrintOptions } from "./print-options";
import { buyerBranchLabel, dedupeNotes, realPaymentTerms, section864Text, stripSection864, taxInvoiceMissing } from "./print-shared";
import { DOC_LABEL, baht, getDocument, getSettings, orgDisplayName } from "./service";
import { docVatRateGroups, vatSummaryRows } from "./totals";
import { loadPrintNotes, stripReplacementNote } from "./print-notes"; // merge T2.7 × เลน 1 (T2.8/T2.2) ◂
import { readSellerSnapshot } from "./seller-snapshot"; // ACC T2.9 ◂
import { ADJUST_REASON_EN, DOC_TITLE_EN, PRINT_EXTRA, amountInWords, formatDateEn } from "./print-i18n"; // ACC T6.6 · T6 Job 0 ◂
import { FX_RATE_SOURCE_LABEL_EN, FX_RATE_SOURCE_LABEL_TH, fcText, type FxRateSource } from "./fx-shared"; // ACC T6.5 ◂
import { legalWarning } from "@/lib/core/settings/legal/warnings";

type Doc = NonNullable<Awaited<ReturnType<typeof getDocument>>>;

const ADJUST_TYPES = new Set(["CREDIT_NOTE", "DEBIT_NOTE", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED"]);
const LIVE = { notIn: ["DRAFT", "VOIDED", "CANCELLED"] as ("DRAFT" | "VOIDED" | "CANCELLED")[] };

const labelOf = (docType: string) => DOC_LABEL[docType as keyof typeof DOC_LABEL] ?? EXP_DOC_LABEL[docType as keyof typeof EXP_DOC_LABEL] ?? "เอกสาร";
/** ฐานก่อน VAT หลังส่วนลดทุกชั้น (= ฐานรายได้/ค่าใช้จ่ายของใบ — totals.ts: subTotal − discountAmount) */
const baseOf = (d: { subTotal: number; discountAmount: number }) => d.subTotal - d.discountAmount;

/** T2.3 ▸ กล่องเนื้อหาใบลด/เพิ่มหนี้ (pure ส่วนคิด · ฐานอ่านในตัวโหลด) */
export async function adjustBlockOf(doc: Doc, lang: "TH" | "EN" = "TH"): Promise<PrintAdjustBlock | null> {
  const en = lang === "EN"; // ACC T6.6 ▸ ใบลด/เพิ่มหนี้ภาษาอังกฤษ ◂
  const group = adjustGroupOfDocType(doc.docType);
  if (!group || !ADJUST_TYPES.has(doc.docType)) return null;
  const isCredit = group === "CREDIT";
  const purchase = doc.docType.endsWith("_RECEIVED");
  const reason = adjustReasonOf(doc.adjustReasonCode);
  let reasonText = (doc.adjustReason ?? "").trim() || (reason && reason.code !== "OTHER" ? reason.labelTh : "");
  // ACC T6 Job 0 ข้อ 4 ▸ ใบภาษาอังกฤษ: ป้ายเหตุผลตามรหัสเป็นอังกฤษ (ข้อความที่ร้านพิมพ์ต่อท้ายคงเดิม) ◂
  const reasonEn = en && reason ? ADJUST_REASON_EN[reason.code] : undefined;
  if (reasonEn && reason) {
    if (reasonText === reason.labelTh) reasonText = reasonEn;
    else if (reasonText.startsWith(`${reason.labelTh} — `)) reasonText = `${reasonEn}${reasonText.slice(reason.labelTh.length)}`;
  }
  const difference = baseOf(doc);
  const orig = doc.sourceDocId ? await tenantDb({ tenantId: doc.tenantId, systemId: doc.systemId }).accountDocument.findFirst({ where: { id: doc.sourceDocId }, select: { id: true, docType: true, docNo: true, issueDate: true, subTotal: true, discountAmount: true } }) : null;
  let originalValue: number | null = null;
  let priorNotes = 0;
  if (orig) {
    const prior = await tenantDb({ tenantId: doc.tenantId, systemId: doc.systemId }).accountDocument.findMany({
      where: { sourceDocId: orig.id, id: { not: doc.id }, docType: { in: ["CREDIT_NOTE", "DEBIT_NOTE", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED"] }, status: LIVE, OR: [{ issueDate: { lt: doc.issueDate } }, { issueDate: doc.issueDate, createdAt: { lt: doc.createdAt } }] },
      select: { docType: true, subTotal: true, discountAmount: true },
    });
    priorNotes = prior.length;
    originalValue = baseOf(orig) + prior.reduce((n, p) => n + (adjustGroupOfDocType(p.docType) === "CREDIT" ? -baseOf(p) : baseOf(p)), 0);
  }
  return {
    sectionText: en ? (group === "CREDIT" ? "Revenue Code section 86/10" : "Revenue Code section 86/9") : ADJUST_NOTE_SECTIONS[group].sectionTh,
    // T2c A2 ▸ ศัพท์ตามกฎหมาย "เลขที่ใบกำกับภาษีเดิม" (ม.86/10 · §16) — ไม่ใช่ป้ายในระบบ "ใบกำกับภาษีขาย" · ชนิดอื่นใช้ป้ายจริงของใบเดิม ◂
    origKindLabel: orig ? (orig.docType === "TAX_INVOICE" ? (en ? "tax invoice" : "ใบกำกับภาษี") : en ? (DOC_TITLE_EN[orig.docType] ?? labelOf(orig.docType)).toLowerCase() : labelOf(orig.docType)) : purchase && doc.reference ? (en ? "vendor document" : "เอกสารของผู้ขาย") : null,
    origDocNo: orig ? orig.docNo : purchase ? doc.reference : null,
    origDate: ((f) => (orig ? f(orig.issueDate) : purchase && doc.vendorInvoiceDate ? f(doc.vendorInvoiceDate) : null))(en ? formatDateEn : formatThaiDateLong),
    reasonText,
    originalValue,
    correctValue: originalValue === null ? null : isCredit ? originalValue - difference : originalValue + difference,
    difference,
    differenceVat: doc.vatAmount,
    priorNotes,
    isCredit,
  };
}

export type LoadedPrint = { doc: Doc; view: PrintView; section864Missing: string[] };

export async function loadPrintView(tenantId: string, systemId: string, docId: string, previewOverride?: { template?: string | null; language?: string | null } | null): Promise<LoadedPrint | null> {
  const [doc, s0, branding] = await Promise.all([getDocument(tenantId, systemId, docId), getSettings(tenantId, systemId), getPublicBranding(tenantId)]);
  let s = s0; // audit 1214 B2 ▸ ค่าตั้งที่ใช้พิมพ์ — ใบที่ออกแล้วแทนด้วยค่าที่ตรึงไว้ (ด้านล่าง) ◂
  if (!doc) return null;
  // ACC T6.6 ▸ แม่แบบ/ภาษา: เอกสาร > ชนิด > ทั้งสมุด ◂
  const po = buildPrintOptions(s.doc, doc.docType, s.footerNote, { template: previewOverride?.template || doc.printTemplate, language: previewOverride?.language || doc.printLanguage });
  const L = po.labels;
  const en = po.language === "EN";
  const fmtDate = (d: Date) => (en ? formatDateEn(d) : formatThaiDateLong(d));
  const isTaxInvoice = doc.docType === "TAX_INVOICE";
  const isAdjust = ADJUST_TYPES.has(doc.docType);
  const isGroup = isGroupDocType(doc.docType);
  // จอนอกข้อ 6: ใบลด/เพิ่มหนี้ไม่มีครบกำหนดและช่องทางชำระ
  // ACCOUNT-FIX B3 — เอกสารฝั่งซื้อ/จ่าย: ช่องทางรับเงินของร้านเราไม่เกี่ยว (เราเป็นผู้จ่าย) ⇒ ไม่พิมพ์
  const channels = po.show.paymentChannels && !isAdjust && !PURCHASE_SIDE_DOC_TYPES.has(doc.docType) ? await documentPaymentChannels({ tenantId, systemId }) : [];
  const snap = (doc.contactSnapshot as Record<string, unknown> | null) ?? null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  // audit 1214 R3 กลาง 2 ▸ เอกสารที่ตรึงผู้ซื้อไว้ (contactSnapshot) = snapshot เป็นที่สุด รวมช่องที่ว่าง (เดิมช่องว่างตกไปใช้ผู้ติดต่อปัจจุบัน
  //   ⇒ ใบกำกับที่ออกแล้วพิมพ์ซ้ำได้เลขภาษี/ที่อยู่ใหม่ที่แก้ภายหลัง · ม.86/4 ข้อมูล ณ วันออก) · ไม่มี snapshot (ร่าง/ใบเก่า) = ผู้ติดต่อปัจจุบันตามเดิม ◂
  const pick = (k: "branchCode" | "branchName" | "name" | "taxId" | "address") => (snap ? str(snap[k]) : (doc.contact?.[k] ?? "") || "");
  const buyerBranchCode = pick("branchCode");
  const buyerBranchName = pick("branchName");
  const buyer = {
    name: pick("name"),
    taxId: pick("taxId"),
    address: pick("address"),
    branch: buyerBranchLabel(pick("taxId"), buyerBranchCode, buyerBranchName), // ACC T3 (A4) ◂
  };
  // ACC T2.9 ▸ ผู้ขาย + ข้อความท้ายใบ = ที่ตรึงไว้ตอนออก (sellerSnapshot) · ยังไม่ตรึง (ร่าง/ใบเก่า) = ค่าตั้งปัจจุบัน ◂
  const frozen = doc.status !== "DRAFT" ? readSellerSnapshot(doc.sellerSnapshot) : null;
  const sellerNow = { name: orgDisplayName(s) || "กิจการของคุณ", address: s.address, taxId: s.taxId, branch: s.branchName || (s.branchCode === "00000" ? "สำนักงานใหญ่" : s.branchCode ? `สาขา ${s.branchCode}` : ""), phone: s.phone, logoUrl: s.logoUrl ?? branding.logoUrl ?? null };
  const seller = frozen ? { name: frozen.seller.name, address: frozen.seller.address, taxId: frozen.seller.taxId, branch: frozen.seller.branch, phone: frozen.seller.phone, logoUrl: frozen.seller.logoUrl ?? branding.logoUrl ?? null } : sellerNow;
  if (frozen) {
    po.footerNote = frozen.text.footerNote;
    po.paymentTerms = frozen.text.paymentTerms;
    po.legalText = frozen.text.legalText;
  }
  // ACC T6.6 ▸ ใบอังกฤษ: ป้ายสำนักงานใหญ่/สาขา (ข้อความระบบ ไม่ใช่ข้อมูลที่ตรึง) เป็นอังกฤษ ◂
  if (en) {
    const brEn = (b: string) => b.replace(/^สำนักงานใหญ่$/, "Head Office").replace(/สาขาที่\s*(\d{5})/, "Branch $1").replace(/^สาขา\s*(\d{5})/, "Branch $1");
    seller.branch = brEn(seller.branch);
    buyer.branch = brEn(buyer.branch);
  }
  // audit 1214 B2 (R3 ต่ำ · R3 กลาง 2) ▸ สถานะ VAT/อัตรา/อีเมล ของใบที่ออกแล้ว = ที่ตรึงไว้ตอนออก (ไม่ตามค่าตั้งปัจจุบัน) · ใบที่ตรึงก่อนมีช่องนี้ = ค่าตั้งปัจจุบันตามเดิม ◂
  if (frozen?.vat) s = { ...s, vatRegistered: frozen.vat.registered, vatRateBp: frozen.vat.rateBp };
  if (frozen?.contact) s = { ...s, email: frozen.contact.email, website: frozen.contact.website };
  const sellerBranch = seller.branch;
  const sellerName = seller.name;

  // T1.8b ▸ VAT ตามกลุ่มอัตรา · เอกสาร VAT 0 (ใบรับมัดจำ ฯลฯ) = ไม่มีแถว/คอลัมน์ "7%" (จอนอกข้อ 7)
  const noVatDoc = doc.vatMode === "NONE" || doc.vatAmount === 0;
  const groups = s.vatRegistered && !isGroup ? docVatRateGroups({ lines: doc.lines.map((l) => ({ amount: l.amount, vatRateBp: l.vatRateBp })), discountAmount: doc.discountAmount, vatMode: doc.vatMode, vatRegistered: true, vatRateBp: s.vatRateBp, vatRounding: doc.vatRounding }) : [];
  const vatRows = vatSummaryRows(groups, po.language, doc.vatAmount)
    .filter((r) => !(r.kind === "vat" && noVatDoc && r.satang === 0))
    .map((r) => ({ ...r, text: baht(r.satang) }));
  const vatCell = (bp: number) => (!s.vatRegistered ? null : bp < 0 ? (en ? "Exempt" : "ยกเว้น") : bp === 0 ? "0%" : noVatDoc ? "—" : `${bp / 100}%`);

  const dueText = doc.dueDate ? fmtDate(doc.dueDate) : "";
  // merge (เลน 1 T2.8/T2.2) ▸ ร่าง/ได้รับเงินแล้ว/ออกแทน — บรรทัดออกแทนพิมพ์แยกเสมอ แล้วตัดออกจากหมายเหตุ (ไม่พิมพ์ซ้ำ) ◂
  const docNotes = await loadPrintNotes(doc, po.language); // ACC T6.6 ▸ อังกฤษครบ ◂
  const notes = dedupeNotes(po.show.note ? stripReplacementNote(doc.note, docNotes.replacementNote) : null, po.show.note ? po.footerNote : null);
  const missing = isTaxInvoice
    ? taxInvoiceMissing({
        sellerName,
        sellerAddress: seller.address,
        sellerTaxId: seller.taxId,
        sellerBranch,
        buyerName: buyer.name,
        buyerAddress: buyer.address,
        buyerTaxId: buyer.taxId,
        buyerBranch: buyer.branch,
        docNo: doc.docNo,
        lineCount: doc.lines.length,
        vatShown: s.vatRegistered,
      })
    : [];
  // ACC T2.1 ▸ ใบกำกับเต็มรูปต้องมีที่อยู่ผู้ซื้อ (ม.86/4(3)) และเลข/สาขาของผู้ซื้อที่จด VAT (ฉ.39 ข้อ 7–9) ⇒ ปิด "ที่อยู่ลูกค้า"/"เลขผู้เสียภาษีลูกค้า"
  //   ในเทมเพลตพิมพ์ไม่มีผลกับใบกำกับภาษี (เอกสารชนิดอื่นยังซ่อนตามค่าตั้ง) — หน้าตั้งค่าบอกไว้ใต้ช่อง ◂
  if (isTaxInvoice) po.show = { ...po.show, buyerAddress: true, buyerTaxId: true };
  const view: PrintView = {
    po,
    docTitle: en ? (DOC_TITLE_EN[doc.docType] ?? labelOf(doc.docType)) : isGroup && doc.docType === "COMBINED_PAYMENT" ? "ใบสำคัญจ่าย (ใบรวมจ่าย)" : labelOf(doc.docType),
    docTypeTaxInvoice: isTaxInvoice,
    isGroup,
    groupLabels: en
      ? { item: L.groupItem, outstanding: L.groupOutstanding, count: L.groupCount, grandTotal: L.groupGrandTotal, unit: "" }
      : { item: "เอกสาร", outstanding: "ยอดค้างชำระ", count: "จำนวนเอกสารในรายการ", grandTotal: "รวมยอดที่ต้องชำระ", unit: "ใบ" },
    docNo: doc.docNo,
    issueDateText: fmtDate(doc.issueDate),
    dueDateText: po.show.dueDate && doc.dueDate && !isAdjust ? dueText : null,
    validUntilText: po.show.dueDate && doc.validUntil ? fmtDate(doc.validUntil) : null,
    // ACC T6.11 ▸ ใบรับสินค้าอ้างเลขที่ใบสั่งซื้อ ◂
    reference: (doc.docType as string) === "GOODS_RECEIPT" && doc.sourceDocId ? ((await tenantDb({ tenantId, systemId }).accountDocument.findFirst({ where: { id: doc.sourceDocId }, select: { docNo: true } }))?.docNo ?? null) : po.show.reference ? (doc.reference ?? null) : null,
    seller,
    // ACCOUNT-FIX A6 — ชื่ออังกฤษ · อีเมล · เว็บไซต์ จากข้อมูลกิจการ (ค่าปัจจุบัน แบบเดียวกับโลโก้/ตราประทับ) ขึ้นหัวเอกสาร
    // ACC T6.6 ▸ ชื่ออังกฤษของใบที่ออกแล้ว = ที่ตรึงไว้ (ใบตรึงก่อน T6.6 = ไม่มี) ◂
    sellerExtra: { nameEn: frozen ? (frozen.en?.name ?? null) : s.orgNameEn?.trim() || null, email: s.email?.trim() || null, website: s.website?.trim() || null },
    sellerFrozenAt: frozen ? fmtDate(new Date(frozen.frozenAt)) : null,
    buyer,
    lines: doc.lines.map((l) => ({
      id: l.id,
      description: l.description,
      qty: String(Number(l.qty)),
      unitName: l.unitName ?? "",
      unitPrice: baht(l.unitPrice),
      vatCell: vatCell(l.vatRateBp),
      amount: baht(l.amount),
      // ACC T2.1 ▸ ส่วนลดรายบรรทัด (B12 — ส่วนลดแสดงชัด · VAT คิดหลังส่วนลด) · ไม่มีส่วนลดสักบรรทัด = ไม่มีคอลัมน์ ◂
      discount: l.discount > 0 ? baht(l.discount) : null,
      // ACC T6 Job 0 ข้อ 5 ▸ ราคาต่อหน่วยสกุลต่างประเทศ (อ้างอิงเท่านั้น — ยอดตามกฎหมายเป็นบาท) ◂
      fcUnitPrice: doc.currency && po.fxRef && l.fcUnitPrice !== null && l.fcUnitPrice !== undefined ? fcText(l.fcUnitPrice, doc.currency) : null,
      imageUrl: l.product?.imageUrl ?? null,
      sku: l.product?.sku ?? "",
    })),
    totals: {
      subTotal: baht(doc.subTotal),
      discount: doc.discountAmount > 0 ? baht(doc.discountAmount) : null,
      deposit: doc.depositDeducted > 0 ? baht(doc.depositDeducted) : null,
      vatRows,
      grandTotal: baht(doc.grandTotal),
      grandLabel: s.vatRegistered ? L.grandTotal : L.netTotal,
    },
    note: notes.note,
    footerNote: notes.footer,
    paymentTerms: po.show.paymentTerms && po.paymentTerms && !isAdjust ? realPaymentTerms(po.paymentTerms, doc.issueDate, doc.dueDate, dueText, po.language) || null : null,
    channels: channels.map((c) => [c.bankName, c.accountNo, c.accountName].filter(Boolean).join(" · ") || c.promptpayId || c.name),
    // T2.10 ▸ ข้อความ ม.86/4 ในข้อความท้ายใบของร้าน ⇒ ให้ค่าตั้ง print.section864 ตัดสิน (ไม่พิมพ์บนใบที่ไม่ครบโดยอ้อม)
    legalText: stripSection864(po.legalText) || null,
    sectionText: isTaxInvoice && doc.status !== "DRAFT" ? section864Text(s.doc.print.section864, missing, po.language) : null,
    // ACC T6.6 ▸ ใบที่ออกแล้วใช้ตรา/ลายเซ็น/ผู้ลงนามที่ตรึงตอนออก (T-SIGN-01) · ร่าง/ใบตรึงก่อน T6.6 = ค่าตั้งปัจจุบัน ◂
    stampUrl: frozen?.images ? frozen.images.stampUrl : s.stampUrl,
    signatureUrl: frozen?.images ? frozen.images.signatureUrl : s.signatureUrl,
    signer: ((n, t) => (n || t ? { name: n, title: t } : null))(frozen?.images ? frozen.images.signerName : s.doc.print.signerName, frozen?.images ? frozen.images.signerTitle : s.doc.print.signerTitle),
    amountInWords: isGroup ? null : amountInWords(doc.grandTotal, po.language),
    fx: doc.currency
      ? {
          currency: doc.currency,
          rateText: PRINT_EXTRA[po.language].fxRate(doc.currency, String(doc.fxRate ?? "")),
          rateDate: doc.fxRateDate ? fmtDate(doc.fxRateDate) : null,
          source: doc.fxRateSource ? `${(en ? FX_RATE_SOURCE_LABEL_EN : FX_RATE_SOURCE_LABEL_TH)[doc.fxRateSource as FxRateSource] ?? doc.fxRateSource}${doc.fxRateBank ? ` (${doc.fxRateBank})` : ""}` : null,
          foreignTotal: doc.fcGrandTotal !== null && doc.fcGrandTotal !== undefined ? fcText(doc.fcGrandTotal, doc.currency) : null,
        }
      : null,
    printWarnings: en && frozen && !frozen.en ? [legalWarning("PRINT_EN_NOT_FROZEN")] : [],
    adjust: isAdjust ? await adjustBlockOf(doc, po.language) : null,
    docNotes,
    money: baht,
  };
  return { doc, view, section864Missing: missing };
}
