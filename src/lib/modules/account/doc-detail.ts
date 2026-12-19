// ─────────────────────────────────────────────────────────────
// doc-detail.ts — WO 1.5 · โหลด+ประกอบข้อมูล "หน้าเอกสาร V2" (DocDetailPage) ให้ทั้ง 2 ฝั่ง
// (รายรับ 8 ชนิด + รายจ่าย 9 ชนิด — VISIBLE_DOC_TYPES + EXPENSE_LIST_TYPES) ใช้จุดเดียวกัน
// อ้าง DESIGN-SPEC-V2 §5.3 · BLUEPRINT §1 (ห้าม schema ใหม่ — ประกอบจากของที่มีอยู่ทั้งหมด)
// ─────────────────────────────────────────────────────────────
import type { AccountDocStatus, AccountDocType } from "@prisma/client";
import { getExpenseDoc, EXP_DOC_LABEL } from "./expense";
import { taxInvoiceBuyerOf, type TaxInvoiceBuyerCheck } from "./legal-gate"; // ACC T2.1 ◂
import { readSellerSnapshot } from "./seller-snapshot"; // ACC T2.9 ◂
import { depositSettlementView, type DepositSettlementView } from "./deposit-outcome"; // ACC T3 (A2) ◂
import { badDebtStatusOf, type BadDebtStatusView } from "./bad-debt-shared"; // ACC T5c ◂
import { collectionHoldView, type CollectionHoldView } from "./collection-hold"; // ACC T7.9 ◂
import { DOC_LABEL, STATUS_LABEL, isOverdue, listDocPayments, getDocRef, docOutstandingOf, invoiceCreditNoteTotal, type DocPaymentRow } from "./service";
import { listJournalEntriesForDocument } from "./gl";
import { originalPrinted } from "./print-log"; // ACC T2.7 ◂
import { computeTotals } from "./totals"; // ACC T2.3 ◂
import { LIST_TABS } from "./list-tabs";
import { listDocumentAttachmentFiles, humanSize } from "./attachment";
import { viewableAttachmentUrl } from "./attachment-shared"; // CRM C3.5 ◂
import { listDocAuditLogs, auditActionLabelTh } from "./access";
// WO 1.7 — เอกสารกลุ่ม (BN/CP): ตาราง "เอกสารในกลุ่ม" + ชิป "อยู่ในใบวางบิล/ใบรวมจ่าย" ของใบลูก
import { groupChipOfChild, groupDefOf, groupPanelData, isGroupDocType, type GroupChildView, type GroupMembershipChip } from "./group";
import type { AuditLogRow } from "./access";
// WO 5.5 — ลิงก์+QR PromptPay ของเอกสารใบนี้ (§0.3 ข้อ 5)
import { listPaymentRequests, PAYMENT_REQUEST_DOC_TYPES, type PaymentRequestView } from "./payment-request";
import type { AttachmentView } from "@/components/account-v2/doc-editor-types";

export function docLabelOf(docType: AccountDocType): string {
  return DOC_LABEL[docType] ?? EXP_DOC_LABEL[docType] ?? docType;
}

// ─────────────────── เอกสารที่เกี่ยวข้อง (§5.3 "แถบเอกสารที่เกี่ยวข้อง") ───────────────────

export type RelatedDocRef = { id: string; docType: AccountDocType; docNo: string | null; status: AccountDocStatus };
export type RelatedSlot = { kind: string; label: string; doc: RelatedDocRef | null };

const SLOT_KIND_FOR_DOCTYPE: Partial<Record<AccountDocType, string>> = {
  QUOTATION: "QT",
  INVOICE: "IV",
  RECEIPT: "RE",
  TAX_INVOICE: "TX",
  DEPOSIT_RECEIPT: "DR",
  CREDIT_NOTE: "CN",
  DEBIT_NOTE: "DN",
  BILLING_NOTE: "BN",
  PURCHASE_ORDER: "PO",
  ASSET_PURCHASE_ORDER: "APO",
  PURCHASE: "PUR",
  EXPENSE: "EXP",
  ASSET_PURCHASE: "AP",
  PURCHASE_TAX_INVOICE: "PTX",
  DEPOSIT_PAYMENT: "DP",
  CREDIT_NOTE_RECEIVED: "CNR",
  DEBIT_NOTE_RECEIVED: "DNR",
  COMBINED_PAYMENT: "CP",
  WHT_CERT: "WHT",
  GOODS_RECEIPT: "GR", // ACC T6.11 ◂
};

function downstreamLabel(dt: AccountDocType): string {
  switch (dt) {
    case "INVOICE":
      return "ใบแจ้งหนี้";
    case "RECEIPT":
      return "ใบเสร็จ";
    case "TAX_INVOICE":
    case "PURCHASE_TAX_INVOICE":
      return "ใบกำกับ";
    case "CREDIT_NOTE":
    case "CREDIT_NOTE_RECEIVED":
      return "ใบลดหนี้";
    case "DEBIT_NOTE":
    case "DEBIT_NOTE_RECEIVED":
      return "ใบเพิ่มหนี้";
    case "BILLING_NOTE":
    case "COMBINED_PAYMENT":
      return "ใบวางบิล";
    case "DEPOSIT_RECEIPT":
    case "DEPOSIT_PAYMENT":
      return "ใบมัดจำ";
    case "PURCHASE":
    case "ASSET_PURCHASE":
      return "บันทึกซื้อ";
    case "WHT_CERT":
      return "หนังสือรับรองหัก ณ ที่จ่าย";
    default:
      return docLabelOf(dt);
  }
}

function toRef(d: { id: string; docType: AccountDocType; docNo: string | null; status: AccountDocStatus }): RelatedDocRef {
  return { id: d.id, docType: d.docType, docNo: d.docNo, status: d.status };
}

type RelLoadedDoc = {
  id: string;
  docType: AccountDocType;
  sourceDocId: string | null;
  relationsFrom: { type: string; to: { id: string; docType: AccountDocType; docNo: string | null; status: AccountDocStatus } }[];
  relationsTo: { type: string; from: { id: string; docType: AccountDocType; docNo: string | null; status: AccountDocStatus } }[];
};

/**
 * แถบเอกสารที่เกี่ยวข้อง — คำนวณจริงจาก AccountDocumentRelation (CONVERT/ADJUST/TAX_FOR/BILL/PAY_GROUP/DEPOSIT_APPLY)
 * + fallback `sourceDocId` (CNR/DNR ที่ยังสร้างตรง ๆ ไม่ผ่าน relation ตาราง — รอ wizard WO 1.6)
 * ใบแจ้งหนี้ (g4 mockup): เติมช่องอ้างอิง/ใบเสร็จ/ใบกำกับ/ใบลดหนี้ให้ครบ 4 เสมอ (ว่าง = "—") ให้ตรงภาพที่อนุมัติ
 */
export async function relatedSlotsFor(tenantId: string, systemId: string, doc: RelLoadedDoc): Promise<RelatedSlot[]> {
  const slots: RelatedSlot[] = [];

  const upstreamRel = doc.relationsTo.find((r) => r.type === "CONVERT" || r.type === "ADJUST" || r.type === "TAX_FOR");
  let refDoc: RelatedDocRef | null = upstreamRel ? toRef(upstreamRel.from) : null;
  if (!refDoc && doc.sourceDocId) {
    refDoc = await getDocRef(tenantId, systemId, doc.sourceDocId);
  }
  if (refDoc) slots.push({ kind: "REFERENCE", label: "อ้างอิง", doc: refDoc });

  // WO 1.7: เอกสารกลุ่มมีใบลูกหลายใบ — ไม่ยุบเป็นชิปเดียว (ตาราง "เอกสารในกลุ่ม" แสดงครบอยู่แล้ว)
  const isGroup = isGroupDocType(doc.docType);
  const downstream = new Map<AccountDocType, RelatedDocRef>();
  for (const r of doc.relationsFrom) {
    if (!["CONVERT", "ADJUST", "TAX_FOR", "BILL", "PAY_GROUP"].includes(r.type)) continue;
    if (isGroup && (r.type === "BILL" || r.type === "PAY_GROUP")) continue;
    downstream.set(r.to.docType, toRef(r.to));
  }
  // WO 1.7: ใบลูก → ชิป "อยู่ในใบวางบิล BN-…" / "อยู่ในใบรวมจ่าย CP-…" (relation ทิศทาง กลุ่ม→ลูก)
  const memberRel = doc.relationsTo.find((r) => r.type === "BILL" || r.type === "PAY_GROUP");
  if (memberRel && memberRel.from.status !== "VOIDED" && memberRel.from.status !== "CANCELLED") {
    slots.push({
      kind: SLOT_KIND_FOR_DOCTYPE[memberRel.from.docType] ?? "GROUP",
      label: groupDefOf(memberRel.from.docType)?.texts.memberChip ?? "อยู่ในกลุ่ม",
      doc: toRef(memberRel.from),
    });
  }
  for (const [dt, ref] of downstream) {
    slots.push({ kind: SLOT_KIND_FOR_DOCTYPE[dt] ?? dt, label: downstreamLabel(dt), doc: ref });
  }

  const depositRel = doc.relationsTo.find((r) => r.type === "DEPOSIT_APPLY");
  if (depositRel) {
    slots.push({ kind: SLOT_KIND_FOR_DOCTYPE[depositRel.from.docType] ?? "DEPOSIT", label: "ใบมัดจำ", doc: toRef(depositRel.from) });
  }

  // g4 parity: ใบแจ้งหนี้ต้องเห็นช่องอ้างอิง/ใบเสร็จ/ใบกำกับ/ใบลดหนี้เสมอ (ไม่มีของจริง = "—")
  if (doc.docType === "INVOICE") {
    for (const [kind, label] of [
      ["RE", "ใบเสร็จ"],
      ["TX", "ใบกำกับ"],
      ["CN", "ใบลดหนี้"],
    ] as const) {
      if (!slots.some((s) => s.kind === kind)) slots.push({ kind, label, doc: null });
    }
  }
  return slots;
}

// ─────────────────── ไทม์ไลน์เอกสาร (§5.3 "ไทม์ไลน์เอกสาร") ───────────────────

export type TimelineStep = {
  code: string;
  label: string;
  date: Date | null;
  note?: string;
  state: "done" | "current" | "next";
};

type TimelineDoc = {
  docType: AccountDocType;
  status: AccountDocStatus;
  createdAt: Date;
  issueDate: Date;
  payments: { paidAt: Date; voidedAt: Date | null }[];
};

/** ไทม์ไลน์ = ลำดับแท็บ "ทางเดินหลัก" ของ LIST_TABS (ตัด ทั้งหมด/พ้นกำหนด/ยกเลิก + แท็บซ่อนเมื่อว่าง เช่น ตัดหนี้สูญ — ไม่ใช่ทางเดินหลัก) + วันที่จริงเท่าที่รู้ได้ */
export function timelineStepsFor(doc: TimelineDoc): TimelineStep[] {
  const tabs = (LIST_TABS[doc.docType] ?? []).filter((t) => !["all", "overdue", "cancelled"].includes(t.key) && !t.hideWhenZero);
  if (tabs.length === 0) return [];
  // audit 1214 G6 + U6 ▸ ใบที่ยกเลิก/ยกเลิกร่าง ไม่เดินทางหลักต่อ (เดิมตกไป "ก้าวสุดท้าย" = ใบแจ้งหนี้ติ๊ก "ชำระแล้ว" · ใบเสนอราคา "ปฏิเสธแล้ว")
  //   ⇒ แสดงเฉพาะ ร่าง (เสร็จ) + ก้าวปลาย "ยกเลิกแล้ว" (ปัจจุบัน) — ไม่อ้างขั้นที่ไม่รู้ว่าผ่านจริงหรือไม่ · ไม่มีก้าวชำระที่ถูกติ๊ก ◂
  if (doc.status === "VOIDED" || doc.status === "CANCELLED") {
    const draftTab = tabs.find((t) => t.key === "draft");
    return [
      ...(draftTab ? [{ code: draftTab.key, label: draftTab.label, date: doc.createdAt, note: undefined, state: "done" as const }] : []),
      { code: "voided", label: doc.status === "CANCELLED" ? "ยกเลิกแล้ว (ร่าง)" : "ยกเลิกแล้ว", date: null, note: undefined, state: "current" as const },
    ];
  }
  const activePayments = doc.payments.filter((p) => !p.voidedAt).sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());

  const statusIndex = tabs.findIndex((t) => {
    const s = t.filter.status;
    if (s === "ALL" || s === "OVERDUE") return false;
    if (Array.isArray(s)) return s.includes(doc.status);
    return s === doc.status;
  });
  const curIdx = statusIndex >= 0 ? statusIndex : tabs.length - 1;

  return tabs.map((t, i) => {
    const state: TimelineStep["state"] = i < curIdx ? "done" : i === curIdx ? "current" : "next";
    let date: Date | null = null;
    let note: string | undefined;
    if (t.key === "draft") {
      date = doc.createdAt;
    } else if (state !== "next") {
      if (t.key === "partial") {
        date = activePayments[0]?.paidAt ?? null;
        if (state === "current" && activePayments.length > 0) note = `รับชำระ ${activePayments.length}`;
      } else if (["paid", "deducted", "received", "approved", "issued"].includes(t.key)) {
        date = activePayments.at(-1)?.paidAt ?? doc.issueDate;
      } else {
        date = doc.issueDate;
        if (t.key === "awaiting" || t.key === "awaiting_approval") note = "อนุมัติ";
      }
    }
    return { code: t.key, label: t.label, date, note, state };
  });
}

// ─────────────────── สมุดรายวัน (§5.3 "บัญชี") ───────────────────

export type JvLineView = { id: string; accountCode: string; accountName: string; debit: number; credit: number };
export type JvEntryView = {
  id: string;
  docNo: string;
  /** WO API-B1 (additive): สมุดที่ลงรายการ (GENERAL/SALES/PURCHASE/…) — REST ส่งต่อให้ผู้ตรวจสอบบัญชี */
  book: string;
  date: Date;
  memo: string | null;
  needsReview: boolean;
  status: string;
  lines: JvLineView[];
};

async function loadJvEntries(systemId: string, docId: string, paymentIds: string[]): Promise<JvEntryView[]> {
  const entries = await listJournalEntriesForDocument(systemId, docId, paymentIds);
  return entries.map((e) => ({
    id: e.id,
    docNo: e.docNo,
    book: e.book as string,
    date: e.date,
    memo: e.memo,
    needsReview: e.needsReview,
    status: e.status,
    lines: e.lines.map((l) => ({
      id: l.id,
      accountCode: l.account.code,
      accountName: l.account.name,
      debit: l.debit,
      credit: l.credit,
    })),
  }));
}

// ─────────────────── ก้อนข้อมูลรวม ───────────────────

export type DocDetailData = {
  id: string;
  docType: AccountDocType;
  docNo: string | null;
  status: AccountDocStatus;
  /** ACC T3 (A2) ▸ ใบรับ/จ่ายมัดจำที่คืน/ริบแล้ว (null = ไม่เกี่ยว) ◂ */
  depositSettlement: DepositSettlementView | null;
  /** ACC T5c ▸ ใบที่ตัดหนี้สูญ (ทั้งใบ/บางส่วน) — ป้ายคำนวณ (null = ไม่เกี่ยว) ◂ */
  badDebt: BadDebtStatusView | null;
  /** ACC T7.9 — พักการตามหนี้ (null = ตามปกติ) · เลน 2 (T6.1 กติกาเตือนชำระ) อ่านช่องนี้/isCollectionHeld */
  collectionHold: CollectionHoldView;
  label: string;
  createdAt: Date;
  issueDate: Date;
  dueDate: Date | null;
  validUntil: Date | null;
  /** WO 1.9 — `email` ใช้ตัดสินว่าปุ่ม ⋯ "เตือนชำระ" กดได้ไหม (ไม่มีอีเมล = ปุ่มจาง + บอกเหตุผล) */
  contact: { id: string; name: string; taxId: string | null; email: string | null } | null;
  /** ACC T2.2 — ผู้ซื้อตามที่พิมพ์บนเอกสาร (contactSnapshot) + ที่มา — ฟอร์ม "ยกเลิกและออกแทน" เติมค่าเดิม */
  buyerSnapshot?: { name: string; taxId: string; branchCode: string; address: string };
  /** ACC T2.1 — ผู้ซื้อที่ใช้ตรวจใบกำกับเต็มรูป (snapshot → ผู้ติดต่อ · เหมือนหน้าพิมพ์) */
  taxBuyer: TaxInvoiceBuyerCheck;
  docSource?: string;
  replacedById?: string | null;
  lines: {
    id: string;
    description: string;
    qty: number;
    unitName: string | null;
    unitPrice: number;
    discount: number;
    vatRateBp: number;
    amount: number;
    /** ACC T1.2 — ชนิดบรรทัด สินค้า/บริการ (null = แถวก่อน T1.2 → ตามจุดรับรู้ของทั้งใบ) */
    lineKind: "GOODS" | "SERVICE" | null;
    account: { code: string; name: string } | null;
    /** ACC T2.3 (จอนอกข้อ 8) — มูลค่าก่อน VAT ของบรรทัดหลังส่วนลดทุกชั้น (ใบรวม VAT: ถอด VAT ออกแล้ว) */
    netBeforeVat: number;
  }[];
  subTotal: number;
  discountAmount: number;
  vatAmount: number;
  whtAmount: number;
  depositDeducted: number;
  grandTotal: number;
  paidTotal: number;
  note: string | null;
  /** T0.4 — สาเหตุของใบลด/เพิ่มหนี้ (ใช้แสดงคำเตือนก่อนออก) */
  adjustReason: string | null;
  /** ACC T1.9 — โหมด VAT ของใบ + ต้นทาง (คำเตือนขายไม่มี VAT ก่อนออก) */
  vatMode: string;
  sourceDocId: string | null;
  internalNote: string | null;
  /** WO 9.4 §0.3 ข้อ 8/9 — แท็กอิสระของเอกสาร (ลบทีละแท็กได้ที่หน้านี้ — เลิกทำได้ภายใน 5 นาที) */
  tags: string[];
  publicToken: string | null;
  overdue: boolean;
  remain: number;
  payments: DocPaymentRow[];
  related: RelatedSlot[];
  timeline: TimelineStep[];
  jv: JvEntryView[];
  attachments: AttachmentView[];
  auditLogs: AuditLogRow[];
  /** WO 1.7 — เอกสารกลุ่ม (BN/CP): ใบลูกพร้อมยอดค้าง (แทนตารางรายการสินค้า) · ชนิดอื่น = null */
  groupChildren: GroupChildView[] | null;
  /** WO 1.7 — ใบลูกที่อยู่ในกลุ่มที่ยังไม่ถูกยกเลิก (ใช้ทำชิป/ปิดปุ่มรับชำระซ้ำซ้อน) */
  groupChip: GroupMembershipChip | null;
  /** WO 5.5 — คำขอชำระเงิน (ลิงก์+QR PromptPay) ของเอกสารนี้ · ชนิดที่ยังไม่รองรับ = [] */
  paymentRequests: PaymentRequestView[];
  /** ACC T2.7 — พิมพ์ต้นฉบับไปแล้วหรือยัง (ปุ่มพิมพ์บอกว่าครั้งนี้เป็นต้นฉบับหรือสำเนา) */
  originalPrinted: boolean;
  /** ACC T2.3 — รหัสเหตุผลของใบลด/เพิ่มหนี้ + เลขที่/วันที่เอกสารเดิม (ช่องอ้างอิง · ฝั่งซื้อ = เอกสารของผู้ขาย) */
  adjustReasonCode: string | null;
  reference: string | null;
  vendorInvoiceDate: Date | null;
  /** ACC T2.9 — ผู้ขายที่ตรึงไว้ตอนออก (null = ยังไม่ตรึง — ร่าง/ใบเก่า) */
  seller: { name: string; address: string | null; taxId: string | null; branch: string; frozenAt: string; via: "ISSUE" | "SETTINGS_CHANGE" } | null;
  /** T2c A3 — เอกสารของเงินที่รับแล้ว (ใบเสร็จที่ออก · ใบรับมัดจำรับครบ · ใบกำกับของงวดรับเงิน) ⇒ ป้ายยอดท้าย "(ได้รับชำระแล้ว)" */
  moneyReceived: boolean;
};

/** โหลด+ประกอบข้อมูลหน้าเอกสาร 1 ใบ — ใช้ร่วมทั้งฝั่งรายรับและรายจ่าย (getExpenseDoc คิวรีได้ทั้งคู่) */
export async function getDocDetailData(
  tenantId: string,
  systemId: string,
  docId: string,
): Promise<DocDetailData | null> {
  const doc = await getExpenseDoc(tenantId, systemId, docId);
  if (!doc) return null;

  // listDocPayments คืนทุกครั้งที่ชำระ (รวมที่ voided แล้ว) — ใช้ id ชุดนี้หา JV ของ payment ได้ครบ ไม่ต้องคิวรีซ้ำ
  const [payments, attachmentRows, auditLogs] = await Promise.all([
    listDocPayments(tenantId, systemId, docId),
    listDocumentAttachmentFiles(tenantId, systemId, docId),
    listDocAuditLogs(tenantId, docId),
  ]);
  const jv = await loadJvEntries(systemId, docId, payments.map((p) => p.id));
  // ACC T2.8 ▸ ใบเสร็จ: แท็บการชำระต้องตรงกับหัวเอกสาร
  //   ใบเสร็จอัตโนมัติ/ของใบแจ้งหนี้ (sourcePaymentId) = แสดงรายการรับของงวดนั้น (เงินอยู่ที่ใบแจ้งหนี้)
  //   ใบเสร็จขายสดเก่าที่ออกก่อนมีรายการรับ (ชำระแล้วแต่ไม่มีแถว) = แถวแสดงผลที่คิดจากใบ (derived · ไม่เขียนฐาน) ◂
  if (doc.docType === "RECEIPT" && payments.length === 0) {
    const srcPay = (doc as { sourcePaymentId?: string | null }).sourcePaymentId;
    if (srcPay && doc.sourceDocId) {
      payments.push(...(await listDocPayments(tenantId, systemId, doc.sourceDocId)).filter((p) => p.id === srcPay));
    } else if (!doc.sourceDocId && doc.status === "PAID") {
      payments.push({
        id: `derived:${doc.id}`, paidAt: doc.issueDate, channel: "CASH", financeAccountId: null,
        financeName: "เงินสด (ตามใบเสร็จ — ไม่มีรายการรับเงินในระบบ)", amount: doc.grandTotal, whtAmount: 0, feeAmount: 0,
        note: "แสดงจากยอดใบเสร็จที่ออกก่อนมีรายการรับเงิน", chequeNo: null, certNo: null, voidedAt: null, createdByName: null, derived: true,
      });
    }
  }
  const related = await relatedSlotsFor(tenantId, systemId, doc);
  const isGroup = isGroupDocType(doc.docType);
  const [groupPanel, groupChip] = await Promise.all([
    isGroup ? groupPanelData(tenantId, systemId, docId) : Promise.resolve(null),
    isGroup ? Promise.resolve(null) : groupChipOfChild(tenantId, systemId, docId),
  ]);
  const paymentRequests = PAYMENT_REQUEST_DOC_TYPES.includes(doc.docType)
    ? await listPaymentRequests({ tenantId, systemId }, docId)
    : [];
  // ACC T2.3 ▸ มูลค่าก่อน VAT ต่อบรรทัด (ตัวคิดเดียวกับฟอร์ม · ใบรวม VAT ถอด VAT ออก) — คอลัมน์ "ก่อนภาษี" ◂
  const lineNets = computeTotals({
    lines: doc.lines.map((l) => ({ description: "", qty: 1, unitPrice: l.amount, vatRateBp: l.vatRateBp })),
    discountAmount: 0,
    vatMode: doc.vatMode,
    vatRegistered: doc.vatMode !== "NONE",
    vatRounding: doc.vatRounding, // TAXOPT F2 ◂
    vatRateBp: 0, // บรรทัดที่บันทึกแล้วมีอัตราของตัวเองเสมอ (คอลัมน์ไม่ว่าง) — ไม่ใช้อัตราสำรอง
  }).lines.map((b) => b.net);
  const timeline = timelineStepsFor({
    docType: doc.docType,
    status: doc.status,
    createdAt: doc.createdAt,
    issueDate: doc.issueDate,
    payments: payments.map((p) => ({ paidAt: p.paidAt, voidedAt: p.voidedAt })),
  });

  return {
    id: doc.id,
    docType: doc.docType,
    docNo: doc.docNo,
    status: doc.status,
    // ACC T3 (A2) ▸ ใบมัดจำที่คืน/ริบแล้ว — ป้ายตามจริง (ฟิลด์ที่คำนวณ) ◂
    depositSettlement: depositSettlementView(doc),
    badDebt: badDebtStatusOf(doc, payments),
    collectionHold: collectionHoldView(doc as { collectionHoldAt?: Date | null; collectionHoldById?: string | null; collectionHoldReason?: string | null }),
    label: docLabelOf(doc.docType),
    createdAt: doc.createdAt,
    issueDate: doc.issueDate,
    dueDate: doc.dueDate,
    validUntil: doc.validUntil,
    contact: doc.contact
      ? { id: doc.contact.id, name: doc.contact.name, taxId: doc.contact.taxId, email: doc.contact.email }
      : null,
    buyerSnapshot: (() => {
      const sn = (doc.contactSnapshot && typeof doc.contactSnapshot === "object" && !Array.isArray(doc.contactSnapshot) ? doc.contactSnapshot : {}) as Record<string, unknown>;
      const t = (k: string, d = "") => (typeof sn[k] === "string" ? (sn[k] as string) : d);
      return { name: t("name", doc.contact?.name ?? ""), taxId: t("taxId", doc.contact?.taxId ?? ""), branchCode: t("branchCode"), address: t("address") };
    })(),
    taxBuyer: taxInvoiceBuyerOf(doc.contactSnapshot, doc.contact),
    seller: ((sn) => (sn ? { name: sn.seller.name, address: sn.seller.address, taxId: sn.seller.taxId, branch: sn.seller.branch, frozenAt: sn.frozenAt, via: sn.via } : null))(readSellerSnapshot((doc as { sellerSnapshot?: unknown }).sellerSnapshot)),
    docSource: doc.source,
    replacedById: doc.replacedById,
    lines: doc.lines.map((l, i) => ({
      id: l.id,
      description: l.description,
      qty: Number(l.qty),
      unitName: l.unitName,
      unitPrice: l.unitPrice,
      discount: l.discount,
      vatRateBp: l.vatRateBp,
      amount: l.amount,
      lineKind: l.lineKind ?? null,
      account: l.account ? { code: l.account.code, name: l.account.name } : null,
      netBeforeVat: lineNets[i] ?? l.amount,
    })),
    subTotal: doc.subTotal,
    discountAmount: doc.discountAmount,
    vatAmount: doc.vatAmount,
    whtAmount: doc.whtAmount,
    depositDeducted: doc.depositDeducted,
    grandTotal: doc.grandTotal,
    paidTotal: doc.paidTotal,
    moneyReceived:
      (doc.docType === "RECEIPT" && doc.status !== "DRAFT" && doc.status !== "VOIDED" && doc.status !== "CANCELLED") ||
      (doc.docType === "DEPOSIT_RECEIPT" && doc.grandTotal > 0 && doc.paidTotal >= doc.grandTotal) ||
      (doc.docType === "TAX_INVOICE" && !!(doc as { sourcePaymentId?: string | null }).sourcePaymentId),
    note: doc.note,
    adjustReason: doc.adjustReason ?? null,
    vatMode: doc.vatMode,
    sourceDocId: doc.sourceDocId ?? null,
    internalNote: doc.internalNote,
    tags: doc.tags,
    publicToken: doc.publicToken,
    overdue: isOverdue(doc),
    // audit 1214 G2/G6 ▸ หักใบลดหนี้ที่ยังมีผล (ใบแจ้งหนี้) · ร่าง/ยกเลิก = 0 — คำสั่ง raw เดียว (ไม่นับในงบ query ตามโมเดล) ◂
    remain: docOutstandingOf({
      status: doc.status,
      grandTotal: doc.grandTotal,
      paidTotal: doc.paidTotal,
      creditNoteTotal:
        // ใบลดหนี้ของครอบครัวต้องมี "ทางมา" (relation จากใบนี้ หรือใบเสร็จ/ใบกำกับอัตโนมัติจากการรับเงิน) — ไม่มีทั้งคู่ = 0 ไม่ต้องถาม ·
        // ชำระครบแล้ว = ค้าง 0 อยู่แล้ว (งบ query หน้ารายละเอียด ≤ 19 · qc-acc-v2-perf)
        doc.docType === "INVOICE" && doc.status !== "DRAFT" && doc.status !== "VOIDED" && doc.status !== "CANCELLED" &&
        doc.grandTotal > doc.paidTotal && (doc.relationsFrom.length > 0 || payments.length > 0)
          ? await invoiceCreditNoteTotal(systemId, doc.id)
          : 0,
    }),
    payments,
    related,
    // ACC T5c ▸ ใบที่ตัดหนี้สูญทั้งใบ — ขั้นสุดท้ายไม่เรียกว่า "ชำระแล้ว" ◂
    timeline: badDebtStatusOf(doc, payments)?.state === "FULL" ? timeline.map((t) => (t.code === "paid" ? { ...t, label: "ตัดหนี้สูญ" } : t)) : timeline,
    jv,
    attachments: attachmentRows.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      fileUrl: viewableAttachmentUrl(a.id, a.fileUrl), // CRM C3.5 ▸ ไฟล์ส่วนตัว (สลิปจากพอร์ทัล) → ทางเข้าที่ตรวจสิทธิ์ ◂
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
    auditLogs,
    groupChildren: groupPanel?.children ?? null,
    groupChip,
    paymentRequests,
    // merge (งบ query หน้ารายละเอียด ≤ 19 · qc-acc-v2-perf) ▸ ป้ายต้นฉบับ/สำเนามีเฉพาะใบกำกับภาษี (T2.7) — ชนิดอื่นไม่ต้องอ่านประวัติการพิมพ์ ◂
    originalPrinted: doc.docType === "TAX_INVOICE" ? await originalPrinted({ tenantId, systemId }, doc.id) : false,
    adjustReasonCode: doc.adjustReasonCode ?? null,
    reference: doc.reference ?? null,
    vendorInvoiceDate: doc.vendorInvoiceDate ?? null,
  };
}

export { STATUS_LABEL, auditActionLabelTh, humanSize };
