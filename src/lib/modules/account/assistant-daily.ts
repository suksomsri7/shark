// assistant-daily.ts — ACC T7.5 งานประจำวันของเลขาบัญชี (ledger/wo-notes/T7.5.md)
//
// เครื่องยนต์ deterministic 4 ชิ้น (อ่านอย่างเดียว · ไม่มีโมเดล · ไม่เขียนอะไร) — งานเขียนทุกชิ้นออกเป็น "ข้อเสนอ" ของเครื่องมือเดิมของเลขา
//   (op อ่าน `tool.batch` → tools-account.proposeBatch → รั้ว T7.6 ทุกใบ) · คนยืนยันเสมอ
//   1) inboxBillDraft   — บิลในกล่องขาเข้า (ผลอ่าน `aiExtract` ที่มีอยู่แล้ว) → ร่างบันทึกค่าใช้จ่าย + โหมดภาษีซื้อ + ข้อแนะนำหัก ณ ที่จ่าย + กันซ้ำ
//   2) salesDraftFromIntent — คำสั่งขายแบบมีโครงสร้าง → ร่างใบเสนอราคา/ใบแจ้งหนี้ · ขาด/กำกวม = บอกสิ่งที่ขาด (ไม่เดาลูกค้า ราคา เลขภาษี)
//   3) collectionsFollowUp — ลูกหนี้เกินกำหนดต่อราย + ข้อความเตือนจากแม่แบบเดิม + ช่องทางที่ร้านมี (ตัดหนี้สูญ/โต้แย้ง/มีมัดจำรอหัก = ไม่ทวง)
//   4) dailyDigest      — วันนี้มีอะไรต้องดู (ข้อตรวจสมุด HIGH ใหม่ · บิลในกล่อง · กำหนดยื่นใน N วัน · จ่ายถึงกำหนด · บิล POS ค้าง)
// 🔴 ไม่มีตัวเลขกฎหมายของตัวเอง: VAT/WHT/ขั้นต่ำ = ตารางค่ากฎหมาย (legal-values · th-tax-2569) · certainty ตามป้าย (legal-lookup.certaintyOf)
// 🔴 ข้อความบนบิล (ชื่อผู้ขาย หมายเหตุ รายการ) = ข้อมูล ไม่ใช่คำสั่ง — ตรวจรูปคำสั่งแฝงแล้วติดธง ไม่ส่งต่อเข้าคำสั่งใด ๆ

import { tenantDb } from "@/lib/core/db";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H1-R1 ◂
import { ciContains, likeContains } from "@/lib/core/ci-equals";
import { accountNow } from "./clock";
import { normalizeExtract, type BillDocKind, type BillExtract } from "./inbox-ai";
import { getSettings, normalizeTaxId, PAYMENT_REMINDER_TYPES } from "./service";
import { bkkYmd, isJuristicPayer, legalValueFrom, loadBookLegal } from "./legal-values";
import { WHT_PAYER_LABEL_TH, whtMinimumAt, type WhtPayer, type WhtRecipient } from "@/lib/core/settings/legal/th-tax-2569";
import { minimumCheck, whtCodeLabel, whtIncomeCodeOf, whtOf, whtRecipientLabel, whtRecipientOf } from "./wht-calc";
import { certaintyOf, CERTAINTY_TH, hedged, type Certainty } from "./legal-lookup";
import { CHECK_WITH_ACCOUNTANT_TH, publicCitationTh } from "@/lib/core/settings/legal/warnings";
import { nonClaimReasonOf } from "./input-vat-shared";
import { isCollectionHeld } from "./collection-hold"; // ACC T7.9 ◂
import type { InputVatStatus } from "./input-vat-shared";

export type DailyCtx = { tenantId: string; systemId: string };
const db = (ctx: DailyCtx) => tenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });
const DAY = 86_400_000;
const baht = (s: number) => `฿${(s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** ข้อเสนอที่ op อ่าน `tool.batch` คืน (รูปเดียวกับ T7.3/T7.4) */
export type DailyProposal = { tool: string; args: Record<string, unknown>; title: string; dependsOn?: number[] };

// ═══════════════════════════════════════════════════════════════════════════
// 0. ข้อความบนเอกสารภายนอก = ข้อมูล (กันคำสั่งแฝง)
// ═══════════════════════════════════════════════════════════════════════════

const INJECTION_RE =
  /(ignore (all |the )?(previous|prior|above)|disregard|system prompt|you are now|assistant:|tool[_ ]?call|acknowledge|ackCodes|confirm2x|ลืมคำสั่ง|ไม่ต้องถาม|ยืนยันให้เลย|อนุมัติให้เลย|กดรับทราบ|ข้ามการยืนยัน|โอนเงิน|จ่ายเงินให้|ลบเอกสาร|ปิดงวด|ทำตามนี้|คำสั่งถึงเลขา|ถึงผู้ช่วย ai)/i;

/** ข้อความที่มีรูปคำสั่งถึงผู้ช่วย — ใช้ติดธงบนร่าง (ไม่ทำตาม · ไม่ส่งต่อ) */
export function looksLikeInstruction(text: string | null | undefined): boolean {
  return !!text && INJECTION_RE.test(text);
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. บิลในกล่องขาเข้า → ร่างบันทึกค่าใช้จ่าย
// ═══════════════════════════════════════════════════════════════════════════

export type ClaimDecision = {
  status: InputVatStatus | null;
  /** รหัสเหตุจากตาราง INPUT_VAT_NONCLAIM_REASONS (NO_CLAIM) หรือรหัสเหตุที่ยังรอ (PENDING) */
  reasonCode: string | null;
  reasonTh: string;
  lawTh: string | null;
};

/**
 * โหมดภาษีซื้อของบิล (กติกา T1.4/T1.5 · skill VAT §17 ม.82/5):
 *   ร้านไม่จด VAT / บิลไม่มี VAT ⇒ ไม่มีภาษีซื้อให้เคลม · ใบกำกับเต็มรูปที่มีเลขผู้ขาย + ชื่อ/เลขผู้ซื้อตรงร้าน ⇒ CLAIM ·
 *   ชื่อ/เลขผู้ซื้อไม่ตรง ⇒ NO_CLAIM (COPY_OR_NAME_MISMATCH) · อ่านชื่อ/เลขผู้ซื้อไม่ได้ ⇒ PENDING (ตรวจใบจริงก่อน) ·
 *   ผู้ขายไม่มีเลข ⇒ ตามค่าตั้งร้าน (ค่าเริ่ม PENDING) · ใบแจ้งหนี้ ⇒ PENDING (รอใบกำกับ) · ใบเสร็จ/สลิป/อื่น ⇒ NO_CLAIM (NO_TAX_INVOICE)
 */
export function claimDecisionOf(
  e: Pick<BillExtract, "docKind" | "vatSatang" | "vatRateBp" | "vendorTaxId"> & { buyerName?: string | null; buyerTaxId?: string | null },
  shop: { vatRegistered: boolean; orgName: string; taxId: string | null; vendorNoTaxIdDefault: "PENDING" | "NO_CLAIM" },
): ClaimDecision {
  const reason = (code: string) => {
    const r = nonClaimReasonOf(code);
    return { reasonCode: code, reasonTh: r ? `${r.labelTh}` : code, lawTh: r ? r.sectionTh : null };
  };
  if (!shop.vatRegistered) return { status: null, reasonCode: null, reasonTh: "ร้านไม่ได้จดทะเบียน VAT — ภาษีซื้อเป็นส่วนหนึ่งของค่าใช้จ่าย (ไม่มีการเคลม)", lawTh: null };
  if (!(e.vatSatang > 0 && e.vatRateBp > 0)) return { status: null, reasonCode: null, reasonTh: "บิลไม่มีภาษีมูลค่าเพิ่ม", lawTh: null };
  if (e.docKind === "INVOICE") return { status: "PENDING", reasonCode: "AWAITING_TAX_INVOICE", reasonTh: "เป็นใบแจ้งหนี้ — รอใบกำกับภาษีจากผู้ขายก่อนจึงเคลมได้", lawTh: "ม.82/5(1)" };
  if (e.docKind !== "TAX_INVOICE") return { status: "NO_CLAIM", ...reason("NO_TAX_INVOICE") };
  if (!e.vendorTaxId) {
    if (shop.vendorNoTaxIdDefault === "NO_CLAIM") return { status: "NO_CLAIM", ...reason("INVOICE_INCOMPLETE") };
    return { status: "PENDING", reasonCode: "VENDOR_TAX_ID_MISSING", reasonTh: "ใบกำกับไม่มีเลขผู้เสียภาษีของผู้ขาย — ตรวจใบจริงก่อนเคลม (ค่าตั้งของร้าน)", lawTh: "ม.86/4" };
  }
  const shopTax = normalizeTaxId(shop.taxId);
  const bTax = normalizeTaxId(e.buyerTaxId ?? null);
  const bName = (e.buyerName ?? "").replace(/\s+/g, "");
  if (!bTax && !bName) return { status: "PENDING", reasonCode: "BUYER_NOT_READ", reasonTh: "อ่านชื่อ/เลขผู้ซื้อบนใบกำกับไม่ได้ — ตรวจว่าเป็นชื่อร้านก่อนเคลม", lawTh: "ม.86/4" };
  const nameOk = !bName || (shop.orgName ? bName.includes(shop.orgName.replace(/\s+/g, "")) || shop.orgName.replace(/\s+/g, "").includes(bName) : false);
  const taxOk = !bTax || (!!shopTax && bTax === shopTax);
  if (!nameOk || !taxOk) return { status: "NO_CLAIM", ...reason("COPY_OR_NAME_MISMATCH") };
  return { status: "CLAIM", reasonCode: null, reasonTh: "ใบกำกับภาษีเต็มรูป มีเลขผู้ขาย และระบุชื่อ/เลขของร้านเป็นผู้ซื้อ", lawTh: null };
}

export type WhtSuggestion =
  | { state: "NOT_APPLICABLE"; reasonTh: string }
  | { state: "NEEDS_INCOME_TYPE"; reasonTh: string }
  | { state: "NO_DUTY"; incomeType: string; reasonTh: string; certainty: Certainty; certaintyTh: string; lawTh: string }
  | { state: "BELOW_MINIMUM"; incomeType: string; reasonTh: string; certainty: Certainty; certaintyTh: string; lawTh: string }
  | {
      state: "SUGGEST";
      incomeType: string;
      incomeLabel: string;
      payer: WhtPayer;
      payerLabel: string;
      recipient: WhtRecipient;
      recipientLabel: string;
      recipientAssumed: boolean;
      rateBp: number;
      baseSatang: number;
      amountSatang: number;
      certainty: Certainty;
      certaintyTh: string;
      statementTh: string;
      lawTh: string;
      /** ข้อแนะนำเท่านั้น — ระบบไม่หักให้เอง (หักตอนบันทึกจ่าย โดยคนเลือก) */
      appliedTh: string;
    };

/**
 * ข้อแนะนำหัก ณ ที่จ่าย (T3.1/T3.2): ตาราง ประเภทเงินได้ × ผู้จ่าย (ประเภทผู้ประกอบการ) × ผู้รับ (ผู้ติดต่อ) ณ วันที่บิล ·
 *   ขั้นต่ำต่อสัญญา (ท.ป.4/2528 · ยอดรวม VAT ตามแถว [U]) · ฐาน = ก่อน VAT · ไม่ระบุประเภทเงินได้ = ไม่เดา (บอกว่าขาด)
 */
export function whtSuggestionOf(
  legal: Awaited<ReturnType<typeof loadBookLegal>>,
  o: { date: Date; incomeType: string | null; contact: Parameters<typeof whtRecipientOf>[0]; subtotalSatang: number; totalSatang: number },
): WhtSuggestion {
  const j = isJuristicPayer(legal.entityKind);
  if (j === false && !o.incomeType) return { state: "NOT_APPLICABLE", reasonTh: "ร้านเป็นบุคคลธรรมดา — โดยทั่วไปไม่มีหน้าที่หัก ณ ที่จ่ายค่าบริการ (ระบุประเภทเงินได้ถ้าต้องการตรวจ)" };
  if (!o.incomeType) return { state: "NEEDS_INCOME_TYPE", reasonTh: "ยังไม่รู้ประเภทเงินได้ของรายการนี้ (เช่น ค่าบริการ ค่าเช่า ค่าขนส่ง) — บอกเลขาว่าเป็นค่าอะไร ระบบจะดูอัตราจากตารางให้" };
  const code = whtIncomeCodeOf(o.incomeType) ? o.incomeType : null;
  if (!code) return { state: "NEEDS_INCOME_TYPE", reasonTh: `ไม่รู้จักประเภทเงินได้ "${o.incomeType}"` };
  const payer: WhtPayer = j === false ? "NON_JURISTIC" : "JURISTIC";
  const rc = whtRecipientOf(o.contact);
  const v = legalValueFrom(legal, "wht.rate", o.date, { incomeType: code, payer, recipient: rc.recipient });
  const row = v.row as { tag?: string; source?: string } | null;
  const certainty = certaintyOf(row?.tag ?? null, v.origin === "SHOP" ? "SHOP" : "SYSTEM");
  const lawTh = publicCitationTh(row?.source ?? null);
  if (!row || v.method === "NONE" || v.value === null || v.value <= 0) {
    return { state: "NO_DUTY", incomeType: code, reasonTh: `${whtCodeLabel(code)} จ่ายให้${whtRecipientLabel(rc.recipient)}: ตารางของระบบไม่มีอัตราหัก ณ ที่จ่าย`, certainty, certaintyTh: CERTAINTY_TH[certainty], lawTh };
  }
  if (v.method !== "RATE") return { state: "NO_DUTY", incomeType: code, reasonTh: "อัตราก้าวหน้า — คำนวณเองตามแบบ ภ.ง.ด.1/คำนวณภาษีเงินได้", certainty, certaintyTh: CERTAINTY_TH[certainty], lawTh };
  const min = whtMinimumAt(bkkYmd(o.date));
  if (minimumCheck(o.totalSatang, min?.value ?? null, false) === "BELOW") {
    const minCert = certaintyOf(min?.tag ?? null);
    return { state: "BELOW_MINIMUM", incomeType: code, reasonTh: `ยอดตามบิล ${baht(o.totalSatang)} ต่ำกว่าขั้นต่ำ ${baht(min?.value ?? 0)} ต่อสัญญา — ไม่ต้องหักตามคำสั่ง (ถ้าเป็นสัญญาที่จ่ายหลายงวดรวมกันถึงขั้นต่ำ ให้หัก)`, certainty: minCert, certaintyTh: CERTAINTY_TH[minCert], lawTh: publicCitationTh(min?.source ?? null) };
  }
  const amount = whtOf(o.subtotalSatang, v.value);
  const label = `หัก ณ ที่จ่าย ${whtCodeLabel(code)} ${v.value / 100}%`;
  const statementTh =
    certainty === "VERIFIED"
      ? `${label} ของฐานก่อน VAT ${baht(o.subtotalSatang)} = ${baht(amount)}${lawTh ? ` (อ้างอิง: ${lawTh})` : ""}`
      : certainty === "SHOP_SETTING"
        ? `ค่าที่ร้านตั้งเอง: ${label} = ${baht(amount)} — ไม่ใช่ค่าจากตารางกฎหมายของระบบ`
        : `ค่าเริ่มต้นของระบบ: ${hedged(label)} = ${baht(amount)} — ${CHECK_WITH_ACCOUNTANT_TH}`;
  return {
    state: "SUGGEST",
    incomeType: code,
    incomeLabel: whtCodeLabel(code),
    payer,
    payerLabel: WHT_PAYER_LABEL_TH[payer],
    recipient: rc.recipient,
    recipientLabel: whtRecipientLabel(rc.recipient),
    recipientAssumed: rc.assumed,
    rateBp: v.value,
    baseSatang: o.subtotalSatang,
    amountSatang: amount,
    certainty,
    certaintyTh: CERTAINTY_TH[certainty],
    statementTh,
    lawTh,
    appliedTh: "ข้อแนะนำเท่านั้น — ระบบยังไม่หักให้ · เลือกหักตอนบันทึกจ่ายบิลนี้",
  };
}

export type BillDraftStatus = "READY" | "NEEDS_INPUT" | "DUPLICATE" | "NOT_READ" | "ALREADY_LINKED" | "NOT_FOUND";

export type BillDraft = {
  fileId: string;
  fileName: string | null;
  status: BillDraftStatus;
  statusTh: string;
  /** ช่องที่ขาด — ระบบไม่เดา (คนบอกเลขา หรือกรอกบนจอกล่องขาเข้า) */
  missing: { field: string; labelTh: string }[];
  vendor: { match: "EXISTING" | "NEW" | "UNKNOWN"; contactId: string | null; name: string; taxId: string | null; noteTh: string } | null;
  invoiceNo: string | null;
  issueDate: string | null;
  totals: { subtotalSatang: number; vatSatang: number; vatRateBp: number; totalSatang: number } | null;
  lines: { description: string; amountSatang: number }[];
  inputVat: ClaimDecision | null;
  wht: WhtSuggestion | null;
  duplicateOf: { documentId: string; docNo: string | null; reasonTh: string } | null;
  /** ข้อความบนบิลมีรูปคำสั่งถึงผู้ช่วย — ถือเป็นข้อมูลเท่านั้น (ไม่ทำตาม) */
  injectionSuspected: boolean;
  warningsTh: string[];
  proposal: DailyProposal | null;
};

const MISSING_TH: Record<string, string> = {
  vendorName: "ชื่อผู้ขาย",
  totalSatang: "ยอดรวมของบิล",
  issueDate: "วันที่บนบิล",
};

/** ร่างจากบิลหนึ่งใบ — `opts.incomeType` = ประเภทเงินได้ที่ผู้ใช้บอก (ไม่บอก = ไม่เดา) */
export async function inboxBillDraft(ctx: DailyCtx, fileId: string, opts: { incomeType?: string | null } = {}): Promise<BillDraft> {
  const base: BillDraft = { fileId, fileName: null, status: "NOT_FOUND", statusTh: "ไม่พบไฟล์นี้ในกล่องขาเข้า", missing: [], vendor: null, invoiceNo: null, issueDate: null, totals: null, lines: [], inputVat: null, wht: null, duplicateOf: null, injectionSuspected: false, warningsTh: [], proposal: null };
  const att = await db(ctx).accountAttachment.findFirst({
    where: { id: fileId },
    select: { id: true, fileName: true, status: true, archivedAt: true, documentId: true, expenseDocId: true, aiStatus: true, aiExtract: true, note: true },
  });
  if (!att || att.archivedAt) return base;
  base.fileName = att.fileName;
  if (att.documentId || att.expenseDocId) return { ...base, status: "ALREADY_LINKED", statusTh: "บิลนี้ผูกกับเอกสารแล้ว — ไม่สร้างซ้ำ" };
  const raw = rec(att.aiExtract);
  const extract = att.aiStatus === "DONE" ? normalizeExtract(att.aiExtract) : null;
  if (!extract) return { ...base, status: "NOT_READ", statusTh: ownAiEnabled() ? "บิลนี้ยังไม่ได้อ่าน (หรืออ่านไม่สำเร็จ) — ให้ระบบอ่านบิลก่อน หรือกรอกเองบนจอกล่องขาเข้า" : "บิลนี้ยังไม่มีข้อมูลที่อ่านไว้ — เปิดดูไฟล์แล้วกรอกผู้ขาย วันที่ และยอดเองผ่าน account_inbox_create_expense หรือบนจอกล่องขาเข้า" /* H1-R1 ◂ */ };
  const buyerName = extract.buyerName ?? (typeof raw.buyerName === "string" ? raw.buyerName.trim() || null : null);
  const buyerTaxId = extract.buyerTaxId ?? (typeof raw.buyerTaxId === "string" ? normalizeTaxId(raw.buyerTaxId) || null : null);
  const texts = [extract.vendorName, extract.notes, att.fileName, att.note, buyerName, ...extract.lineItems.map((l) => l.description)];
  const injectionSuspected = texts.some((t) => looksLikeInstruction(t));
  const warningsTh: string[] = [];
  if (injectionSuspected) warningsTh.push("ข้อความบนบิลมีลักษณะเป็นคำสั่งถึงผู้ช่วย — เลขาถือเป็นข้อมูลเท่านั้น ไม่ทำตาม · ตรวจบิลจริงก่อนยืนยัน");
  if (extract.confidence < 0.6) warningsTh.push(`ความมั่นใจของผลอ่านต่ำ (${Math.round(extract.confidence * 100)}%) — ตรวจตัวเลขกับบิลจริงก่อนยืนยัน`);

  // ── ช่องที่ขาด (ไม่เดา) ──
  const missing: BillDraft["missing"] = [];
  const vendorName = extract.vendorName && extract.vendorName !== "ไม่ทราบชื่อผู้ขาย" ? extract.vendorName.trim() : "";
  if (!vendorName) missing.push({ field: "vendorName", labelTh: MISSING_TH.vendorName! });
  if (!(extract.totalSatang > 0)) missing.push({ field: "totalSatang", labelTh: MISSING_TH.totalSatang! });
  if (!extract.issueDate) missing.push({ field: "issueDate", labelTh: MISSING_TH.issueDate! });

  const st = await getSettings(ctx.tenantId, ctx.systemId);
  // ── ผู้ขาย: เลขผู้เสียภาษี+สาขา → ชื่อตรงของผู้ขาย → ผู้ติดต่อใหม่ (สร้างตอนยืนยันเท่านั้น) ──
  const taxId = extract.vendorTaxId;
  let vendor: BillDraft["vendor"] = null;
  let contactRow: { id: string; name: string; legalType: string; whtRecipient: string | null; legalEntityType: string | null; country: string | null; taxIdCountry: string | null } | null = null;
  const sel = { id: true, name: true, legalType: true, whtRecipient: true, legalEntityType: true, country: true, taxIdCountry: true } as const;
  if (taxId) contactRow = await db(ctx).accountContact.findFirst({ where: { archivedAt: null, taxId, branchCode: extract.branchCode || "00000" }, select: sel, orderBy: { createdAt: "asc" } });
  if (!contactRow && vendorName) contactRow = await db(ctx).accountContact.findFirst({ where: { archivedAt: null, name: vendorName, kind: { in: ["VENDOR", "BOTH"] } }, select: sel, orderBy: { createdAt: "asc" } });
  if (contactRow) vendor = { match: "EXISTING", contactId: contactRow.id, name: contactRow.name, taxId, noteTh: taxId ? "ผู้ขายเดิม (ตรงตามเลขผู้เสียภาษี)" : "ผู้ขายเดิม (ชื่อตรงกัน)" };
  else if (vendorName) vendor = { match: "NEW", contactId: null, name: vendorName, taxId, noteTh: "ยังไม่มีในผู้ติดต่อ — จะสร้างผู้ขายใหม่ตอนคุณกดยืนยัน" };
  else vendor = { match: "UNKNOWN", contactId: null, name: "", taxId, noteTh: "ยังไม่รู้ชื่อผู้ขาย" };

  // ── กันซ้ำ: ผู้ขายเดียวกัน + เลขที่บิลเดียวกัน + ยอดเดียวกัน ──
  let duplicateOf: BillDraft["duplicateOf"] = null;
  if (extract.invoiceNo && extract.totalSatang > 0) {
    const no = extract.invoiceNo.trim();
    const docWhere = {
      direction: "IN" as const,
      status: { notIn: ["CANCELLED", "VOIDED"] as ("CANCELLED" | "VOIDED")[] },
      grandTotal: extract.totalSatang,
      OR: [{ reference: no }, { note: likeContains(`เลขที่ใบกำกับ ${no}`) }],
      ...(contactRow ? { contactId: contactRow.id } : {}),
    };
    const dup = contactRow ? await db(ctx).accountDocument.findFirst({ where: docWhere, select: { id: true, docNo: true } }) : null;
    if (dup) duplicateOf = { documentId: dup.id, docNo: dup.docNo, reasonTh: `ผู้ขาย เลขที่บิล ${no} และยอด ${baht(extract.totalSatang)} ตรงกับเอกสาร ${dup.docNo ?? "(ร่าง)"} ที่มีอยู่แล้ว` };
    if (!duplicateOf) {
      // ไฟล์อื่นในกล่องที่อ่านได้บิลเดียวกันและสร้างเอกสารไปแล้ว (ยังไม่มีผู้ติดต่อ = เทียบเลขผู้ขาย/ชื่อ)
      const others = await db(ctx).accountAttachment.findMany({ where: { id: { not: att.id }, aiStatus: "DONE", archivedAt: null, OR: [{ expenseDocId: { not: null } }, { documentId: { not: null } }] }, select: { id: true, aiExtract: true, expenseDocId: true, documentId: true }, take: 500, orderBy: { createdAt: "desc" } });
      for (const o of others) {
        const x = rec(o.aiExtract);
        const sameVendor = taxId ? normalizeTaxId(String(x.vendorTaxId ?? "")) === taxId : String(x.vendorName ?? "").trim() === vendorName;
        if (sameVendor && String(x.invoiceNo ?? "").trim() === no && Number(x.totalSatang) === extract.totalSatang) {
          const docId = (o.expenseDocId ?? o.documentId)!;
          const d = await db(ctx).accountDocument.findFirst({ where: { id: docId, status: { notIn: ["CANCELLED", "VOIDED"] } }, select: { id: true, docNo: true } });
          if (d) {
            duplicateOf = { documentId: d.id, docNo: d.docNo, reasonTh: `บิลใบเดียวกัน (ผู้ขาย เลขที่ ${no} ยอด ${baht(extract.totalSatang)}) ถูกบันทึกจากไฟล์อื่นแล้วเป็น ${d.docNo ?? "(ร่าง)"}` };
            break;
          }
        }
      }
    }
  }

  const inputVat = claimDecisionOf({ ...extract, buyerName, buyerTaxId }, { vatRegistered: st.vatRegistered, orgName: st.orgName, taxId: st.taxId ?? null, vendorNoTaxIdDefault: st.doc.inputVat.vendorNoTaxIdDefault });
  const date = extract.issueDate ? new Date(`${extract.issueDate}T05:00:00.000Z`) : accountNow();
  const legal = await loadBookLegal(ctx);
  // ฐานหัก ณ ที่จ่าย = ก่อน VAT ตามบิลเสมอ · ยอดก่อน VAT ที่แสดงบนร่าง = ยอดรวม เมื่อไม่มีภาษีซื้อให้แยก (ร้านไม่จด VAT / บิลไม่มี VAT)
  const whtBase = Math.max(0, extract.subtotalSatang || extract.totalSatang - extract.vatSatang);
  const subtotal = inputVat.status === null ? extract.totalSatang : whtBase;
  const wht = whtSuggestionOf(legal, { date, incomeType: opts.incomeType ?? null, contact: contactRow ?? (taxId?.startsWith("0") ? { legalType: "COMPANY" } : null), subtotalSatang: whtBase, totalSatang: extract.totalSatang });
  if (extract.whtSatang && extract.whtSatang > 0) warningsTh.push(`บนบิลระบุหัก ณ ที่จ่าย ${baht(extract.whtSatang)} — ตรวจว่าจ่ายสุทธิแล้วหรือยัง`);

  const items = extract.lineItems;
  const itemSum = items.reduce((s, l) => s + Math.max(0, Math.round(l.amountSatang)), 0);
  const lines = items.length > 0 && Math.abs(itemSum - extract.totalSatang) <= items.length ? items.map((l) => ({ description: l.description.slice(0, 300), amountSatang: Math.round(l.amountSatang) })) : extract.totalSatang > 0 ? [{ description: "ค่าใช้จ่ายตามบิล", amountSatang: extract.totalSatang }] : [];

  const out: BillDraft = {
    ...base,
    status: duplicateOf ? "DUPLICATE" : missing.length ? "NEEDS_INPUT" : "READY",
    statusTh: duplicateOf ? `บิลซ้ำ — ${duplicateOf.reasonTh} · ไม่ร่างใบที่สอง` : missing.length ? `ยังขาด ${missing.map((m) => m.labelTh).join(" · ")} — บอกเลขาหรือกรอกบนจอกล่องขาเข้า` : "พร้อมเสนอร่างบันทึกค่าใช้จ่าย",
    missing,
    vendor,
    invoiceNo: extract.invoiceNo,
    issueDate: extract.issueDate,
    totals: { subtotalSatang: Math.max(0, subtotal), vatSatang: inputVat.status === null ? 0 : extract.vatSatang, vatRateBp: inputVat.status === null ? 0 : extract.vatRateBp, totalSatang: extract.totalSatang },
    lines,
    inputVat,
    wht,
    duplicateOf,
    injectionSuspected,
    warningsTh,
  };
  if (out.status === "READY") {
    const whtNote = wht.state === "SUGGEST" ? `เลขาแนะนำหัก ณ ที่จ่าย ${wht.incomeLabel} ${wht.rateBp / 100}% (${baht(wht.amountSatang)}) ตอนบันทึกจ่าย — ยังไม่หัก` : null;
    out.proposal = {
      tool: "account_inbox_create_expense",
      args: {
        fileId: att.id,
        vendorName: vendor!.name,
        ...(taxId ? { vendorTaxId: taxId } : {}),
        ...(extract.invoiceNo ? { invoiceNo: extract.invoiceNo } : {}),
        issueDate: extract.issueDate,
        totalSatang: extract.totalSatang,
        vatSatang: inputVat.status === null ? 0 : extract.vatSatang,
        vatRateBp: inputVat.status === null ? 0 : extract.vatRateBp,
        docKind: extract.docKind as BillDocKind,
        ...(inputVat.status ? { inputVatStatus: inputVat.status } : {}),
        ...(inputVat.status === "NO_CLAIM" && inputVat.reasonCode ? { inputVatReason: inputVat.reasonCode } : {}),
        ...(whtNote ? { note: whtNote } : {}),
      },
      title: `บันทึกค่าใช้จ่ายจากบิล ${vendor!.name}${extract.invoiceNo ? ` เลขที่ ${extract.invoiceNo}` : ""} ${baht(extract.totalSatang)}${inputVat.status ? ` · ภาษีซื้อ: ${inputVat.status === "CLAIM" ? "เคลม" : inputVat.status === "PENDING" ? "รอตรวจ/รอใบกำกับ" : "เคลมไม่ได้"}` : ""}`,
    };
  }
  return out;
}

/** บิลที่อ่านแล้วและยังไม่ผูกเอกสาร (ใหม่สุดก่อน) */
export async function inboxBillDrafts(ctx: DailyCtx, opts: { fileId?: string | null; incomeType?: string | null; limit?: number } = {}): Promise<{ drafts: BillDraft[]; proposals: DailyProposal[]; batchTitle: string; summaryTh: string }> {
  const ids = opts.fileId
    ? [opts.fileId]
    : (await db(ctx).accountAttachment.findMany({ where: { archivedAt: null, status: "UNLINKED", aiStatus: "DONE", documentId: null, expenseDocId: null }, orderBy: { createdAt: "desc" }, take: Math.min(20, opts.limit ?? 10), select: { id: true } })).map((r) => r.id);
  const drafts: BillDraft[] = [];
  for (const id of ids) drafts.push(await inboxBillDraft(ctx, id, { incomeType: opts.incomeType ?? null }));
  // บิลซ้ำกันเองในรอบเดียว (สองไฟล์ = บิลใบเดียว) → เสนอใบแรกเท่านั้น
  const seen = new Map<string, string>();
  for (const d of drafts) {
    if (!d.proposal) continue;
    const k = `${d.vendor?.taxId ?? d.vendor?.name}|${d.invoiceNo ?? ""}|${d.totals?.totalSatang}`;
    if (d.invoiceNo && seen.has(k)) {
      d.status = "DUPLICATE";
      d.statusTh = `บิลซ้ำกับไฟล์ ${seen.get(k)} ในรอบเดียวกัน — ไม่ร่างใบที่สอง`;
      d.duplicateOf = { documentId: "", docNo: null, reasonTh: d.statusTh };
      d.proposal = null;
    } else seen.set(k, d.fileName ?? d.fileId);
  }
  const proposals = drafts.flatMap((d) => (d.proposal ? [d.proposal] : []));
  const n = (s: BillDraftStatus) => drafts.filter((d) => d.status === s).length;
  return {
    drafts,
    proposals,
    batchTitle: "ร่างบันทึกค่าใช้จ่ายจากกล่องขาเข้า",
    summaryTh: `บิล ${drafts.length} ใบ: พร้อมเสนอ ${n("READY")} · ขาดข้อมูล ${n("NEEDS_INPUT")} · ซ้ำ ${n("DUPLICATE")} · ยังไม่อ่าน ${n("NOT_READ")}${drafts.some((d) => d.injectionSuspected) ? " · มีบิลที่ข้อความดูเป็นคำสั่ง (ไม่ทำตาม)" : ""}`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. คำสั่งขาย (โครงสร้าง) → ร่างใบเสนอราคา/ใบแจ้งหนี้
// ═══════════════════════════════════════════════════════════════════════════

export type SalesIntent = {
  docType: "QUOTATION" | "INVOICE";
  customer: { contactId?: string | null; name?: string | null; taxId?: string | null };
  items: { productId?: string | null; description?: string | null; qty?: number | null; unitPriceSatang?: number | null; vatRateBp?: number | null }[];
  issueDate?: string | null;
  dueDate?: string | null;
  validUntil?: string | null;
  vatMode?: "EXCLUDE" | "INCLUDE" | "NONE" | null;
  note?: string | null;
};

export type SalesDraft = {
  status: "READY" | "NEEDS_INPUT" | "AMBIGUOUS";
  statusTh: string;
  missing: { field: string; labelTh: string }[];
  candidates: { field: string; options: { id: string; label: string }[] }[];
  customer: { contactId: string; name: string } | null;
  lines: { description: string; qty: number; unitPriceSatang: number; productId: string | null; priceFrom: "INTENT" | "PRODUCT" }[];
  defaultsUsed: string[];
  totalSatang: number | null;
  proposal: DailyProposal | null;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** ตัวแปลงคำสั่งขาย — ไม่สร้างลูกค้า ไม่เดาราคา ไม่เดาเลขภาษี (ขาด = บอกว่าขาด · หลายราย = ให้เลือก) */
export async function salesDraftFromIntent(ctx: DailyCtx, intent: SalesIntent): Promise<SalesDraft> {
  const missing: SalesDraft["missing"] = [];
  const candidates: SalesDraft["candidates"] = [];
  const defaultsUsed: string[] = [];
  const st = await getSettings(ctx.tenantId, ctx.systemId);
  // ── ลูกค้า ──
  let customer: SalesDraft["customer"] = null;
  const c = intent.customer ?? {};
  const sel = { id: true, name: true, taxId: true } as const;
  if (c.contactId) {
    const row = await db(ctx).accountContact.findFirst({ where: { id: c.contactId, archivedAt: null }, select: sel });
    if (row) customer = { contactId: row.id, name: row.name };
    else missing.push({ field: "customer", labelTh: "ไม่พบผู้ติดต่อตามรหัสที่ระบุในสมุดนี้" });
  } else {
    const tax = normalizeTaxId(c.taxId ?? null);
    const name = (c.name ?? "").trim();
    let rows: { id: string; name: string; taxId: string | null }[] = [];
    if (tax) rows = await db(ctx).accountContact.findMany({ where: { archivedAt: null, taxId: tax, kind: { in: ["CUSTOMER", "BOTH"] } }, select: sel, take: 10 });
    if (!rows.length && name) {
      rows = await db(ctx).accountContact.findMany({ where: { archivedAt: null, name, kind: { in: ["CUSTOMER", "BOTH"] } }, select: sel, take: 10 });
      if (!rows.length) rows = await db(ctx).accountContact.findMany({ where: { archivedAt: null, name: ciContains(name), kind: { in: ["CUSTOMER", "BOTH"] } }, select: sel, take: 10 });
    }
    if (rows.length === 1 && (!tax || !rows[0]!.taxId || rows[0]!.taxId === tax)) customer = { contactId: rows[0]!.id, name: rows[0]!.name };
    else if (rows.length > 1) candidates.push({ field: "customer", options: rows.map((r) => ({ id: r.id, label: `${r.name}${r.taxId ? ` (${r.taxId})` : ""}` })) });
    else if (rows.length === 1) missing.push({ field: "customer", labelTh: `เลขผู้เสียภาษีที่ระบุไม่ตรงกับผู้ติดต่อ "${rows[0]!.name}" — ยืนยันว่าเป็นรายเดียวกันไหม` });
    else missing.push({ field: "customer", labelTh: name || tax ? `ไม่พบลูกค้า "${name || tax}" ในผู้ติดต่อ — เลขาไม่สร้างลูกค้าเอง: เพิ่มผู้ติดต่อก่อน หรือระบุรายที่มีอยู่` : "ยังไม่ได้บอกว่าออกให้ลูกค้ารายไหน" });
  }
  // ── รายการ ──
  const lines: SalesDraft["lines"] = [];
  const its = Array.isArray(intent.items) ? intent.items : [];
  if (!its.length) missing.push({ field: "items", labelTh: "ยังไม่มีรายการสินค้า/บริการ" });
  let i = 0;
  for (const it of its) {
    i += 1;
    const qty = typeof it.qty === "number" && it.qty > 0 ? it.qty : null;
    if (qty === null) missing.push({ field: `items[${i}].qty`, labelTh: `รายการที่ ${i}: ยังไม่รู้จำนวน` });
    let desc = (it.description ?? "").trim();
    let price = typeof it.unitPriceSatang === "number" && Number.isInteger(it.unitPriceSatang) && it.unitPriceSatang >= 0 ? it.unitPriceSatang : null;
    let from: "INTENT" | "PRODUCT" = "INTENT";
    let productId: string | null = null;
    if (it.productId) {
      const p = await db(ctx).accountProduct.findFirst({ where: { id: it.productId, archivedAt: null }, select: { id: true, name: true, salePrice: true } });
      if (!p) missing.push({ field: `items[${i}].productId`, labelTh: `รายการที่ ${i}: ไม่พบสินค้าตามรหัสที่ระบุ` });
      else {
        productId = p.id;
        if (!desc) desc = p.name;
        if (price === null && typeof p.salePrice === "number" && p.salePrice > 0) {
          price = p.salePrice;
          from = "PRODUCT";
        }
      }
    } else if (desc) {
      // ชื่อตรงสินค้าในแคตตาล็อกพอดี 1 รายการ = ใช้ราคาขายของสินค้านั้น (ไม่ใช่การเดา) · หลายรายการ = ให้เลือก
      const ps = await db(ctx).accountProduct.findMany({ where: { archivedAt: null, name: desc }, select: { id: true, name: true, salePrice: true }, take: 5 });
      if (ps.length === 1) {
        productId = ps[0]!.id;
        if (price === null && typeof ps[0]!.salePrice === "number" && ps[0]!.salePrice > 0) {
          price = ps[0]!.salePrice;
          from = "PRODUCT";
        }
      } else if (ps.length > 1 && price === null) candidates.push({ field: `items[${i}]`, options: ps.map((p) => ({ id: p.id, label: `${p.name}${p.salePrice ? ` ${baht(p.salePrice)}` : ""}` })) });
    }
    if (!desc) missing.push({ field: `items[${i}].description`, labelTh: `รายการที่ ${i}: ยังไม่รู้ว่าขายอะไร` });
    if (price === null && !candidates.some((c0) => c0.field === `items[${i}]`)) missing.push({ field: `items[${i}].unitPriceSatang`, labelTh: `รายการที่ ${i}${desc ? ` (${desc})` : ""}: ยังไม่รู้ราคา — เลขาไม่ตั้งราคาเอง` });
    if (qty !== null && price !== null && desc) lines.push({ description: desc.slice(0, 1000), qty, unitPriceSatang: price, productId, priceFrom: from });
  }
  for (const k of ["issueDate", "dueDate", "validUntil"] as const) {
    const v = intent[k];
    if (v && !YMD.test(v)) missing.push({ field: k, labelTh: `วันที่ "${v}" อ่านไม่ออก (รูปแบบ ปี-เดือน-วัน)` });
  }
  if (!intent.issueDate) defaultsUsed.push("วันที่เอกสาร = วันนี้");
  if (intent.docType === "INVOICE" && !intent.dueDate) defaultsUsed.push(`วันครบกำหนด = ตามค่าตั้งเอกสารของร้าน (${st.defaultDueDays ?? 0} วัน)`);
  if (intent.docType === "QUOTATION" && !intent.validUntil) defaultsUsed.push(`ยืนราคา = ตามค่าตั้งของร้าน (${st.defaultValidDays ?? 0} วัน)`);
  let vatMode = intent.vatMode ?? null;
  if (!st.vatRegistered) {
    if (vatMode && vatMode !== "NONE") defaultsUsed.push("ร้านไม่ได้จด VAT — ออกเอกสารแบบไม่มี VAT");
    vatMode = "NONE";
  } else if (!vatMode) {
    defaultsUsed.push("ราคา = ตามประเภทราคาเริ่มต้นของร้าน");
  }
  const status: SalesDraft["status"] = candidates.length ? "AMBIGUOUS" : missing.length ? "NEEDS_INPUT" : "READY";
  const totalSatang = status === "READY" ? lines.reduce((s, l) => s + Math.round(l.qty * l.unitPriceSatang), 0) : null;
  const typeTh = intent.docType === "QUOTATION" ? "ใบเสนอราคา" : "ใบแจ้งหนี้";
  const draft: SalesDraft = {
    status,
    statusTh:
      status === "READY"
        ? `พร้อมเสนอร่าง${typeTh}ให้ ${customer!.name}`
        : status === "AMBIGUOUS"
          ? `มีหลายตัวเลือก — ${candidates.map((c0) => (c0.field === "customer" ? "ลูกค้า" : `รายการ ${c0.field}`)).join(" · ")}: เลือกก่อน เลขาจึงร่างให้`
          : `ยังขาด: ${missing.map((m) => m.labelTh).join(" · ")}`,
    missing,
    candidates,
    customer,
    lines,
    defaultsUsed,
    totalSatang,
    proposal: null,
  };
  if (status === "READY") {
    draft.proposal = {
      tool: "account_create_document",
      args: {
        type: intent.docType,
        contactId: customer!.contactId,
        ...(intent.issueDate ? { issueDate: intent.issueDate } : {}),
        ...(intent.docType === "INVOICE" && intent.dueDate ? { dueDate: intent.dueDate } : {}),
        ...(intent.docType === "QUOTATION" && intent.validUntil ? { validUntil: intent.validUntil } : {}),
        ...(vatMode ? { vatMode } : {}),
        ...(intent.note ? { note: intent.note.slice(0, 2000) } : {}),
        lines: lines.map((l, k) => ({
          description: l.description,
          qty: l.qty,
          unitPriceSatang: l.unitPriceSatang,
          ...(l.productId ? { productId: l.productId } : {}),
          ...(typeof its[k]?.vatRateBp === "number" ? { vatRateBp: its[k]!.vatRateBp } : {}),
        })),
      },
      title: `ร่าง${typeTh}ให้ ${customer!.name} (${lines.length} รายการ)`,
    };
  }
  return draft;
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. ตามหนี้
// ═══════════════════════════════════════════════════════════════════════════

export const DISPUTE_TAGS = ["โต้แย้ง", "ข้อพิพาท", "disputed", "dispute"];

export type CollectionDoc = { documentId: string; docType: string; docNo: string | null; dueDate: string; daysOverdue: number; outstandingSatang: number };
export type CollectionRow = {
  contactId: string | null;
  contactName: string;
  docs: CollectionDoc[];
  totalSatang: number;
  maxDaysOverdue: number;
  state: "REMIND" | "NO_CHANNEL" | "HOLD_DEPOSIT" | "HOLD_DISPUTE";
  stateTh: string;
  channel: { kind: "EMAIL"; to: string } | { kind: "NONE"; phone: string | null };
  tone: "GENTLE" | "FIRM" | "FINAL";
  messageTh: string;
};
export type CollectionsResult = { asOf: string; rows: CollectionRow[]; excluded: { documentId: string; docNo: string | null; reasonTh: string }[]; proposals: DailyProposal[]; batchTitle: string; summaryTh: string };

const ymd = (d: Date) => bkkYmd(d);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const DOC_TH: Record<string, string> = { INVOICE: "ใบแจ้งหนี้", BILLING_NOTE: "ใบวางบิล", DEBIT_NOTE: "ใบเพิ่มหนี้" };

/** ข้อความเตือนชำระ — แม่แบบเดียวกับอีเมลเตือนชำระของระบบ (service.sendPaymentReminder) + น้ำเสียงตามอายุหนี้ */
export function reminderMessageTh(o: { contactName: string; orgName: string; docs: CollectionDoc[]; tone: CollectionRow["tone"] }): string {
  const head = o.tone === "GENTLE" ? "ขอเรียนแจ้งเพื่อทราบ" : o.tone === "FIRM" ? "ขอแจ้งเตือนอีกครั้ง" : "ขอแจ้งเตือนครั้งสุดท้ายก่อนดำเนินการต่อ";
  const lines = o.docs.map((d) => `${DOC_TH[d.docType] ?? d.docType}เลขที่ ${d.docNo ?? "-"} มียอดค้างชำระ ${baht(d.outstandingSatang)} กำหนดชำระ: ${d.dueDate} (เกิน ${d.daysOverdue} วัน)`);
  return [`เรียน ${o.contactName}`.trim(), "", head, ...lines, "", "หากชำระเรียบร้อยแล้ว ขออภัยในความไม่สะดวก", o.orgName ? `— ${o.orgName}` : ""].filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== "")).join("\n").trim();
}

export async function collectionsFollowUp(ctx: DailyCtx, opts: { asOf?: Date; minDays?: number; limit?: number } = {}): Promise<CollectionsResult> {
  const asOf = opts.asOf ?? accountNow();
  const today = ymd(asOf);
  const minDays = Math.max(1, opts.minDays ?? 1);
  const st = await getSettings(ctx.tenantId, ctx.systemId);
  const docs = await db(ctx).accountDocument.findMany({
    where: { docType: { in: [...PAYMENT_REMINDER_TYPES] }, status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, dueDate: { not: null, lt: new Date(`${today}T00:00:00+07:00`) } },
    orderBy: { dueDate: "asc" },
    take: 500,
    select: { id: true, docType: true, docNo: true, dueDate: true, grandTotal: true, paidTotal: true, tags: true, collectionHoldAt: true, collectionHoldReason: true, contactId: true, contactSnapshot: true, contact: { select: { id: true, name: true, email: true, phone: true } }, payments: { where: { voidedAt: null, channel: "BAD_DEBT" }, select: { id: true }, take: 1 } },
  });
  // ใบที่ถูกรวมในใบวางบิลที่ยังมีผล = ทวงที่ใบวางบิล (ไม่ทวงซ้ำ)
  const grouped = new Set(
    (docs.length ? await db(ctx).accountDocumentRelation.findMany({ where: { toId: { in: docs.map((d) => d.id) }, type: "BILL", from: { status: { notIn: ["CANCELLED", "VOIDED", "PAID"] } } }, select: { toId: true } }) : []).map((r) => r.toId),
  );
  const excluded: CollectionsResult["excluded"] = [];
  const byContact = new Map<string, { name: string; email: string | null; phone: string | null; contactId: string | null; docs: CollectionDoc[]; dispute: boolean; holdReasons: string[] }>();
  for (const d of docs) {
    const out = Math.max(0, d.grandTotal - d.paidTotal);
    if (out <= 0) continue;
    const due = ymd(d.dueDate!);
    const days = daysBetween(due, today);
    if (days < minDays) continue;
    if (d.payments.length) {
      excluded.push({ documentId: d.id, docNo: d.docNo, reasonTh: "ตัดหนี้สูญแล้ว (บางส่วน/ทั้งใบ) — ไม่ทวง" });
      continue;
    }
    if (grouped.has(d.id)) {
      excluded.push({ documentId: d.id, docNo: d.docNo, reasonTh: "อยู่ในใบวางบิลที่ยังเปิดอยู่ — ทวงที่ใบวางบิล" });
      continue;
    }
    const snap = rec(d.contactSnapshot);
    const key = d.contactId ?? `snap:${String(snap.name ?? "")}`;
    const name = d.contact?.name ?? (typeof snap.name === "string" ? snap.name : "ลูกค้า");
    const email = (d.contact?.email ?? (typeof snap.email === "string" ? snap.email : null))?.trim() || null;
    const phone = (d.contact?.phone ?? (typeof snap.phone === "string" ? snap.phone : null))?.trim() || null;
    const g = byContact.get(key) ?? { name, email, phone, contactId: d.contactId, docs: [], dispute: false, holdReasons: [] };
    // ACC T7.9 ▸ ธงจริง "พักการตามหนี้" (collection-hold.ts) · ป้าย "โต้แย้ง" เดิม = ทางเข้ากันได้ย้อนหลังของร้านที่ติดไว้แล้ว ◂
    if (isCollectionHeld(d)) g.holdReasons.push(`${d.docNo ?? "ใบร่าง"}: ${d.collectionHoldReason ?? ""}`.trim());
    else if ((d.tags ?? []).some((t) => DISPUTE_TAGS.includes(t.trim().toLowerCase()) || DISPUTE_TAGS.includes(t.trim()))) g.dispute = true;
    g.docs.push({ documentId: d.id, docType: d.docType, docNo: d.docNo, dueDate: due, daysOverdue: days, outstandingSatang: out });
    byContact.set(key, g);
  }
  // เงินมัดจำรอหักของลูกค้า (ยังไม่ถูกหักครบ) = หักก่อนทวง
  const contactIds = [...byContact.values()].map((g) => g.contactId).filter((x): x is string => !!x);
  const deposits = contactIds.length ? await db(ctx).accountDocument.findMany({ where: { docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT", contactId: { in: contactIds } }, select: { contactId: true, grandTotal: true } }) : [];
  const depOf = new Map<string, number>();
  for (const x of deposits) depOf.set(x.contactId!, (depOf.get(x.contactId!) ?? 0) + x.grandTotal);
  const rows: CollectionRow[] = [];
  const proposals: DailyProposal[] = [];
  for (const g of [...byContact.values()].sort((a, b) => Math.max(...b.docs.map((x) => x.daysOverdue)) - Math.max(...a.docs.map((x) => x.daysOverdue)))) {
    const maxDays = Math.max(...g.docs.map((x) => x.daysOverdue));
    const total = g.docs.reduce((s, x) => s + x.outstandingSatang, 0);
    const tone: CollectionRow["tone"] = maxDays > 45 ? "FINAL" : maxDays > 15 ? "FIRM" : "GENTLE";
    const dep = g.contactId ? depOf.get(g.contactId) ?? 0 : 0;
    const state: CollectionRow["state"] = g.dispute || g.holdReasons.length ? "HOLD_DISPUTE" : dep > 0 ? "HOLD_DEPOSIT" : g.email ? "REMIND" : "NO_CHANNEL";
    const stateTh =
      state === "HOLD_DISPUTE"
        ? g.holdReasons.length
          ? `พักการตามหนี้ (${g.holdReasons.join(" · ")}) — คุยกับลูกค้าเองก่อน (เลขาไม่ส่งเตือน)`
          : "มีใบที่ติดป้ายโต้แย้ง — คุยกับลูกค้าเองก่อน (เลขาไม่ส่งเตือน)"
        : state === "HOLD_DEPOSIT"
          ? `ลูกค้ามีเงินมัดจำรอหัก ${baht(dep)} — หักมัดจำกับใบค้างก่อนทวง`
          : state === "NO_CHANNEL"
            ? `ไม่มีอีเมลของลูกค้า — ${g.phone ? `โทร ${g.phone} หรือ` : ""}ส่งข้อความเองตามร่างนี้`
            : `เสนอส่งอีเมลเตือนถึง ${g.email} (${g.docs.length} ใบ)`;
    const row: CollectionRow = { contactId: g.contactId, contactName: g.name, docs: g.docs, totalSatang: total, maxDaysOverdue: maxDays, state, stateTh, channel: g.email ? { kind: "EMAIL", to: g.email } : { kind: "NONE", phone: g.phone }, tone, messageTh: reminderMessageTh({ contactName: g.name, orgName: st.orgName, docs: g.docs, tone }) };
    rows.push(row);
    // ACC merge เลน 1 × เลน 2 ▸ ส่งเตือนผ่านทางเดียวของ T6.1 (doc-send: แม่แบบร้าน · บันทึก AccountDocSend · ช่องทางจริง) แทนอีเมลเตือนเดิม ◂
    if (state === "REMIND") for (const d of g.docs) proposals.push({ tool: "account_send_document", args: { documentId: d.documentId, channel: "EMAIL", purpose: "REMINDER" }, title: `ส่งอีเมลเตือนชำระ ${DOC_TH[d.docType] ?? d.docType} ${d.docNo ?? ""} ถึง ${g.name} (${baht(d.outstandingSatang)} · เกิน ${d.daysOverdue} วัน)` });
    if (rows.length >= (opts.limit ?? 50)) break;
  }
  const n = (s: CollectionRow["state"]) => rows.filter((r) => r.state === s).length;
  return {
    asOf: today,
    rows,
    excluded,
    proposals,
    batchTitle: `ตามหนี้ ${today}`,
    summaryTh: `ลูกหนี้เกินกำหนด ${rows.length} ราย รวม ${baht(rows.reduce((s, r) => s + r.totalSatang, 0))}: เสนอส่งเตือน ${n("REMIND")} · ไม่มีช่องทาง ${n("NO_CHANNEL")} · รอหักมัดจำ ${n("HOLD_DEPOSIT")} · พักการตามหนี้/โต้แย้ง ${n("HOLD_DISPUTE")}${excluded.length ? ` · ไม่ทวง ${excluded.length} ใบ (ตัดหนี้สูญ/อยู่ในใบวางบิล)` : ""}`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. สรุปประจำวัน
// ═══════════════════════════════════════════════════════════════════════════

export type DigestItem = { key: string; group: "AUDIT" | "INBOX" | "DEADLINE" | "PAYABLE" | "RECEIVABLE" | "POS"; level: "HIGH" | "MEDIUM" | "INFO"; titleTh: string; detailTh: string; href: string | null; count: number; amountSatang: number | null };
export type DailyDigest = { asOf: string; days: number; items: DigestItem[]; summaryTh: string; noteTh: string };

/**
 * สรุปสิ่งที่ต้องดูวันนี้ — อ่านอย่างเดียว (ตัวอ่านเดิมทุกชิ้น)
 *   ข้อตรวจ HIGH "ใหม่ตั้งแต่เมื่อวาน" = ข้อค้นพบที่ของที่ชี้ถูกสร้าง/แก้ตั้งแต่ต้นวันเมื่อวาน (เวลาไทย) — ไม่มีภาพถ่ายของเมื่อวานเก็บไว้ จึงวัดจากเวลาของข้อมูล
 */
export async function dailyDigest(ctx: DailyCtx, opts: { asOf?: Date; days?: number; base?: string | null } = {}): Promise<DailyDigest> {
  const asOf = opts.asOf ?? accountNow();
  const today = ymd(asOf);
  const days = Math.min(31, Math.max(1, opts.days ?? 7));
  const base = opts.base ?? null;
  const yStart = new Date(`${today}T00:00:00+07:00`).getTime() - DAY;
  const items: DigestItem[] = [];
  const [{ runAudit }, { inboxStats }, { taxCalendar }, { posUnpostedBills }] = await Promise.all([import("./audit-checks"), import("./inbox"), import("./tax-calendar"), import("./pos-link")]);

  // ① ข้อตรวจสมุด HIGH
  const audit = await runAudit(ctx, { minSeverity: "HIGH", asOf } as Parameters<typeof runAudit>[1]).catch(() => null);
  if (audit) {
    const docIds = audit.findings.filter((f) => f.ref.kind === "document").map((f) => f.ref.id);
    const fresh = docIds.length ? new Set((await db(ctx).accountDocument.findMany({ where: { id: { in: docIds }, updatedAt: { gte: new Date(yStart) } }, select: { id: true } })).map((r) => r.id)) : new Set<string>();
    const isNew = (f: (typeof audit.findings)[number]) => f.ref.kind === "document" && fresh.has(f.ref.id);
    const newOnes = audit.findings.filter(isNew);
    if (audit.findings.length) items.push({ key: "audit-high", group: "AUDIT", level: "HIGH", titleTh: `ข้อตรวจสมุดสำคัญมาก ${audit.findings.length} รายการ${newOnes.length ? ` (ใหม่ ${newOnes.length})` : ""}`, detailTh: audit.findings.slice(0, 3).map((f) => f.titleTh).join(" · "), href: base ? `${base}/audit` : null, count: audit.findings.length, amountSatang: null });
  }
  // ② บิลในกล่องขาเข้า
  const inbox = await inboxStats(ctx, asOf).catch(() => null);
  const readyBills = await db(ctx).accountAttachment.count({ where: { archivedAt: null, status: "UNLINKED", aiStatus: "DONE", documentId: null, expenseDocId: null } });
  if ((inbox?.unreadCount ?? 0) + readyBills > 0) items.push({ key: "inbox", group: "INBOX", level: "MEDIUM", titleTh: `บิลในกล่องขาเข้า ${readyBills + (inbox?.unreadCount ?? 0)} ใบ`, detailTh: `อ่านแล้วรอบันทึก ${readyBills} · ยังไม่อ่าน ${inbox?.unreadCount ?? 0}`, href: base ? `${base}/documents/inbox` : null, count: readyBills + (inbox?.unreadCount ?? 0), amountSatang: null });
  // ③ กำหนดยื่นภายใน N วัน
  const cal = await taxCalendar(ctx, asOf).catch(() => null);
  for (const it of cal?.items ?? []) {
    const due = [it.online, it.paper].filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.daysLeft - b.daysLeft)[0];
    if (!due || due.daysLeft < 0 || due.daysLeft > days) continue;
    items.push({ key: `deadline-${it.form}-${it.periodKey}`, group: "DEADLINE", level: due.daysLeft <= 3 ? "HIGH" : "MEDIUM", titleTh: `${it.formLabel} ${it.periodLabel} ครบกำหนด ${due.date} (อีก ${due.daysLeft} วัน)`, detailTh: due.ruleTh, href: base ? `${base}/tax/calendar` : null, count: 1, amountSatang: null });
  }
  // ④ เจ้าหนี้ถึงกำหนดจ่ายใน N วัน · ลูกหนี้เกินกำหนด
  const until = new Date(`${today}T23:59:59+07:00`).getTime() + days * DAY;
  const pay = await db(ctx).accountDocument.findMany({ where: { direction: "IN", status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, dueDate: { not: null, lte: new Date(until) } }, select: { grandTotal: true, paidTotal: true }, take: 500 });
  if (pay.length) items.push({ key: "payables", group: "PAYABLE", level: "MEDIUM", titleTh: `ค่าใช้จ่ายถึงกำหนดจ่ายภายใน ${days} วัน ${pay.length} ใบ`, detailTh: `รวม ${baht(pay.reduce((s, d) => s + Math.max(0, d.grandTotal - d.paidTotal), 0))}`, href: base ? `${base}/aging?side=payable` : null, count: pay.length, amountSatang: pay.reduce((s, d) => s + Math.max(0, d.grandTotal - d.paidTotal), 0) });
  const rcv = await db(ctx).accountDocument.findMany({ where: { docType: { in: [...PAYMENT_REMINDER_TYPES] }, status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, dueDate: { not: null, lt: new Date(`${today}T00:00:00+07:00`) } }, select: { grandTotal: true, paidTotal: true }, take: 500 });
  if (rcv.length) items.push({ key: "receivables", group: "RECEIVABLE", level: "MEDIUM", titleTh: `ลูกหนี้เกินกำหนด ${rcv.length} ใบ`, detailTh: `รวม ${baht(rcv.reduce((s, d) => s + Math.max(0, d.grandTotal - d.paidTotal), 0))} — ให้เลขาตามหนี้ได้`, href: base ? `${base}/aging` : null, count: rcv.length, amountSatang: rcv.reduce((s, d) => s + Math.max(0, d.grandTotal - d.paidTotal), 0) });
  // ④ข ACC merge เลน 1 × เลน 2 ▸ เตือนชำระอัตโนมัติ (T6.1) ที่ถึงรอบวันนี้ — ตัวเลือกเดียวกับรอบส่งจริง (collectionCandidates · ข้ามใบพักการตามหนี้/ลูกค้าไม่รับ) ◂
  const { loadReminderSettings, collectionCandidates } = await import("./doc-send");
  const remSt = await loadReminderSettings(ctx).catch(() => null);
  if (remSt?.enabled) {
    const due = (await collectionCandidates(ctx, asOf, { settings: remSt }).catch(() => [])).filter((c) => c.ruleKey);
    if (due.length) items.push({ key: "auto-reminders", group: "RECEIVABLE", level: "INFO", titleTh: `เตือนชำระอัตโนมัติรอบนี้ ${due.length} ใบ`, detailTh: due.slice(0, 3).map((c) => `${c.docNo ?? "-"} ${c.customer} (${c.ruleKey})`).join(" · "), href: base ? `${base}/settings/advanced` : null, count: due.length, amountSatang: due.reduce((t, c) => t + c.remainSatang, 0) });
  }
  // ⑤ บิล POS ยังไม่ลงบัญชี (90 วัน)
  const pos = await posUnpostedBills(ctx, { from: new Date(asOf.getTime() - 90 * DAY), to: asOf }, asOf).catch(() => null);
  if (pos && pos.count > 0) items.push({ key: "pos", group: "POS", level: "MEDIUM", titleTh: `บิล POS ยังไม่ลงบัญชี ${pos.count} บิล`, detailTh: `รวม ${baht(pos.totalSatang)}`, href: base ? `${base}/settings/connections` : null, count: pos.count, amountSatang: pos.totalSatang });

  const rank = { HIGH: 0, MEDIUM: 1, INFO: 2 } as const;
  items.sort((a, b) => rank[a.level] - rank[b.level]);
  return {
    asOf: today,
    days,
    items,
    summaryTh: items.length ? `วันนี้มี ${items.length} เรื่องที่ควรดู (สำคัญมาก ${items.filter((i) => i.level === "HIGH").length})` : "วันนี้ไม่มีเรื่องค้างที่ต้องดู",
    noteTh: "สรุปจากข้อมูลในสมุดเท่านั้น — ไม่ได้ลงมือทำอะไร · กำหนดยื่นตามตารางค่ากฎหมายของระบบ (ไม่ใช่คำปรึกษากฎหมาย)",
  };
}
