import { randomBytes } from "node:crypto";
import { adjustReasonOf } from "@/lib/core/settings/legal/th-tax-2569"; // ACC T2.3 ◂
import { safeReason } from "./errors";
import { logOps } from "@/lib/core/ops";
import { accountBookPages } from "./period-sweep";
import { recordLegalAckInTx } from "@/lib/core/legal-ack";
import { legalAmbient } from "@/lib/core/legal-ambient";
import { accountNow } from "./clock";
import { freezeUnsnappedDocs, sellerSnapshotOf, snapshotSettingsFromRow } from "./seller-snapshot"; // ACC T2.9 ◂
import { buyerTaxIdMissingWarning, issueLegalWarnings, legalAckResult, legalGateInTx, saleWithoutVatWarnings, taxInvoiceBuyerOf } from "./legal-gate";
import { ambientLegalGateInTx, pndCertGuardInTx } from "./filed-guard";
import { isLegalAckRequiredError, legalWarning, unacknowledged, type LegalAck, type LegalAckRequired, type LegalWarning } from "@/lib/core/settings/legal/warnings";

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
// CRM C5.4-C/C5.4-N ▸ LOCK ORDER of the account money transactions (round 11 · R10-2 · C5.4-N tail numbering) — THE one
//   order, kept ONLY here (docs/sds/modules/account.md points at it); a step may be skipped, never reordered. Every function that
//   pays / un-pays a document follows it (voidPaymentInTx, voidVendorPaymentInTx, voidPaymentBatchInOneTx, recordPaymentInTx,
//   recordVendorPaymentInTx, recordPaymentBatchInOneTx, cheque.ts restoreDocForCheque, credit-note issue/void):
//     1. AccountCheque rows ↑id ............ chequeIdsHoldingPayments / cheque.ts lockChequeRow
//     2. auto tax invoices ↑id ............. TAX_INVOICE rows whose sourcePaymentId is one of the payments
//     3. documents ↑id ..................... lockDocumentRow (the invoices / bills being paid or un-paid)
//     4. group heads ↑id ................... lockGroupHeadsOfDocsInTx (BILLING_NOTE / COMBINED_PAYMENT of those documents)
//     5. payment rows ...................... CAS updateMany({ id, voidedAt: null })
//     6. postings (gl.ts commitEntry / reverseFor) + any pre-existing row a posting path touches (inventory, deposits, statement
//        lines, finance/asset rows, coupons, the original entry in reverseFor) + syncGroupHeadInTx (re-locks a step-4 head).
//        Journal numbers come from a Postgres sequence (gl.ts allocateJournalNo → account_alloc_journal_no, allocate-until-free). Normal
//        case (the next number is free): no lock, never waits. HEALING case (the number is taken and the book's highest number is above
//        it — only after a restore/import or old count+1 code wrote numbers ahead of the sequence; migrations 20261104000002/000003): it
//        takes a transaction-level advisory lock per (system, book) and WAITS for another healer of that book to commit. A transaction
//        holding step 1–6 rows that waits there, while the healer waits for one of those rows, is a cycle: Postgres detects it (40P01),
//        one transaction fails with the generic allocation message and can be retried. Not seen in an app flow (C5.5-fix3a review F3).
//     7. LEGAL COUNTERS — AccountDocSequence rows, ↑(AccountDocType enum order, periodKey), one UPSERT per group, taken by
//        doc-numbering.ts finalizeDocNos as the LAST statement of the wrapper (recordPayment · recordPaymentBatchInOneTx ·
//        cheque.recordPaymentWithChequeInOneTx · expense.recordVendorPayment / issueExpenseDoc · wht.issueWhtCreditCertStandalone /
//        issueWhtCert). After it the transaction only UPDATEs rows it created itself (the docNo stamp) and commits.
//   Why no cycle passes through step 7: a holder of counter c only ever waits on a counter > c, and never on its own uncommitted
//   rows ⇒ every wait chain through a counter is strictly increasing and ends (proof: ledger/wo-notes/crm-C5.4-N.md §2).
//   Why step 4 still sits before any posting: harmless now that postings take no number lock outside healing (it was the R10-2 cycle with
//   count+1 journal numbers — trace: scripts/pending/c54c/trace-r10-2-deadlock.mts).
//   Rows created inside the transaction (a new cheque, tax invoice, WHT certificate) need no lock; legal documents created inside
//   a money transaction are inserted with docNo = null and numbered by step 7 (doc-numbering.ts deferDocNo).
//   DOCUMENTS OF ONE CHAIN (audit 1214 R7) — source before derived, always: invoice → receipt converted from it → tax invoice converted
//   from that receipt (and invoice → its tax invoices). issueDocumentInTx locks the source of a TAX_INVOICE / converted RECEIPT before
//   the document itself; voidDocument locks the source, then voids its receipts/tax invoices (voidDocumentInTx, each locks its own
//   derived rows next); unwindPaymentInTx (invoice held at step 3) voids uncovered converted receipts after its postings. Credit/debit
//   notes are the one exception: note → its credit chain (lockCreditChainInTx), and no path locks a note after its source.
//   Concurrency proof: scripts/qc-acc-v2-detail.mts P9 (issue TI ∥ void source · issue receipt ∥ void invoice).
//   NOT yet at step 7 (C5.4-N phase 2, follow-up): the document's OWN number in issueDocument / issueExpenseDoc (issueDocNo,
//   taken before postDocument) and inventory goods-doc numbers (product.ts) — they still hold their counter for the whole transaction.
// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
import { prisma } from "@/lib/core/db";
// POS P1.1b Part B (MAIN-MERGE fix1 · มติผู้คุม) ▸ ราคาขาย POS หน้า "สินค้า/ราคา" เขียนผ่าน catalog-legacy — ราคา C7 ของแถวแคตตาล็อก POS ตามในธุรกรรมเดียว ◂
import * as legacy from "@/lib/modules/pos/catalog-legacy";
import { ciContains, ciEquals, likeContains, likeStartsWith } from "@/lib/core/ci-equals"; // CRM C5.5-fix4 ◂ · C5.5-fix8 คำค้น ◂
import { emitOutbox, emitOutboxMany } from "@/lib/core/outbox";
// WO C4 — ตัวประกอบ payload + คีย์กันซ้ำของเหตุการณ์บัญชีที่ออกทาง webhook (ที่เดียวทั้งโมดูล)
import {
  emitContactCreated,
  emitContactUpdated,
  emitDocumentIssued,
  emitDocumentVoided,
  emitPaymentRequestPaid,
  emitPaymentRequestsExpired,
  emitPaymentVoided,
  emitQuotationResponded,
  emitRecurringRan,
} from "./events";
// WO 4.3 (§8.2) — ขาย "รายการจัดชุด" = ตัดสต็อกส่วนประกอบ (ไฟล์แยกกัน import วน service↔product)
import { consumeBundleComponentsInTx } from "./bundle";
import type {
  ActorType,
  AccountDocType,
  AccountDocStatus,
  AccountVatMode,
  AccountVatTiming,
  AccountPayChannel,
  AccountContactKind,
  AccountLegalType,
  AccountPriceMode,
  AccountDiscountMode,
  AccountWhtIncomeType,
  AccountDocSource,
  AccountLinkedKind,
  AccountLineKind,
  Prisma,
} from "@prisma/client";
import { kindsAtIssue, resolveLineKind, type KindSplit, type LineKind } from "./tax-point-shared";
// posting engine (owner = GL-Core, ไฟล์ gl.ts) — subagent แค่ import + เรียกตามลายเซ็น
// ctx = { tenantId, systemId } · ทุกฟังก์ชันรับ tx? เพื่อโพสต์ใน transaction เดียวกับเอกสาร
import {
  ensureAccounting,
  ensureJournalSequences,
  postDocument,
  postPayment,
  postChequeEntry,
  postTaxInvoice,
  postDepositSettlement, // ACC T2.4 ◂
  parkedVatOf,
  resolveMapping,
  reverseFor,
  // SVC D.2 ▸ ขาบัญชีของ facade หอพัก ◂
  DORM_DEPOSIT_REF_TYPE,
  DORM_EXCESS_REF_TYPE,
  DormGlReject,
  dormLeaseRef,
  dormDepositHeldByBook,
  reverseEntry,
  postDormPaymentExcess,
  postDormDepositReceive,
  postDormDepositSettle,
  type DormMoneyChannel,
  reverseBadDebtVat, // ACC T5.7 ◂
} from "./gl";
// WO 1.4: เอกสารภาษีถูกหัก ณ ที่จ่าย ฝั่งขาย (WTI) — ออกอัตโนมัติตอนรับชำระที่ลูกค้าหักภาษี
import { issueWhtCreditCert, pndFormOfCert } from "./wht";
import { PND_FORM_LABEL_TH, PND_FORM_OF_NUMBER } from "./wht-forms"; // ACC T3 merge ▸ ตัวเตือน PND_DUE ใช้ตัวจับแบบเดียวกับรายงาน ◂
import { depositSettledWhere, liveForfeitKeepCount, recomputeDepositOutcomeInTx } from "./deposit-outcome-db"; // ACC T3 (A2/A3) · merge ▸ แท็บหักมัดจำครบ ◂
import { depositSettlementView } from "./deposit-outcome";
import { docWhtBase, instalmentWhtBase, type WhtBaseLine } from "./wht-calc"; // ACC T3.2 ◂
// CRM C5.4-C ▸ (round 8b · R8-1 option a) เช็คของงวดในชุดใบวางบิล/ใบรวมจ่าย (ผูกไว้ที่งวดแรกของชุด) — leaf module ไม่ import วน ◂
import { chequeIdsHoldingPayments, groupBatchPayments } from "./group-batch";
// WO 1.1: แหล่งเดียวของแมป flyout tab → สถานะ (ร่วมกับ LIST_TABS ของหน้ารายการ V2)
import { NAV_FLYOUT_TABS } from "./list-tabs";
import { accountDocHref, accountDocHrefFor } from "./doc-links"; // audit 1214 UR8 ◂
// WO 3.1 — Party (INTEGRATION-MAP §F.1/§F.4): ตัวตนกลางระดับ tenant · เรียกผ่าน facade เท่านั้น (F2.2)
// `safeFindOrCreate` ไม่มีวันทำให้ที่นี่ throw (BLUEPRINT §1: ไม่เชื่อม/ล้มเหลว = partyId null ไม่ใช่พัง)
import * as party from "@/lib/modules/party";
// WO 1.9 (เอกสารประจำ + เตือน) — ดูหัวข้อท้ายไฟล์ว่าทำไมโค้ดก้อนนั้นอยู่ในไฟล์นี้ (fitness F5)
import { evaluate } from "@/lib/core/rbac";
import { writeAudit } from "./access";
import { docSideAction } from "./doc-side"; // audit 1214 รอบ 2 (A) ◂
// 🔴 `sendEmail` **ต้อง import แบบ lazy เท่านั้น** (ดูใน runAccountEmailReports)
//    `@/lib/core/email` → `@/lib/env` ที่ตรวจ schema ตอน "โหลดโมดูล" (ต้องมี SESSION_SECRET/RESEND_*)
//    ถ้า import ไว้หัวไฟล์ การ import โมดูลบัญชีเฉย ๆ จะพังในสภาพแวดล้อมที่ไม่มี .env (CI · fitness F10.1)
//    กติกาเดียวกับที่ WO 1.9 ใช้ และที่ core/email.ts เองใช้กับ logOps
import {
  composeAccountReport,
  reportIdempotencyKey,
  reportKindsDue,
  REPORT_MARKER_TITLE,
} from "./email-report";
import { accountRateGuard } from "./rate-limit";
import { clampSearch } from "./search-input";
import { isCodeUniqueConflict } from "./unique-conflict";
// WO 8.2 (§9.3) นโยบายบัญชี — ล็อกวันที่ · ปีบัญชี · ค่าเริ่มต้นของฟอร์ม/การแปลงเอกสาร
import {
  assertNotLockedTx,
  assertNotLockedWith,
  defaultPolicy,
  fiscalYearOf,
  parsePolicy,
  POLICY_SELECT,
  toDupPolicy,
  VAT_RATE_VIA_TABLE_TH,
  type PolicyRow,
  type AccountPolicy,
} from "./policy";
// WO 8.1 (§9.2) — เครื่องออกเลขที่เอกสาร + โครงตั้งค่าเอกสาร (แหล่งเดียวทั้งฝั่งรายรับ/รายจ่าย)
import {
  bkkParts,
  issueDocNo,
  peekDocNo,
  setNextNo,
  findSeqGaps,
  openDocNumbering,
  deferDocNo,
  finalizeDocNos,
} from "./doc-numbering";
import {
  REVENUE_DOC_PREFIX,
  applyDueColumns,
  defaultDocSettings,
  fallbackPrefixOf,
  parseDocSettings,
  computeDueDate as computeDueDateYmd,
  type DueBasis,
  type DocSettings as DocSettingsView,
  type SeqReset as DocSeqReset,
  type SeqConfig as DocSeqConfig,
} from "./settings-schema";
import {
  DAY_MS as REC_DAY_MS,
  RECURRING_TAG,
  recurringRuleDue,
  autoApproveBlockReason,
  firstRunAt,
  isRecurringDocType,
  nextRunAfter,
  parseRecurringTemplate,
  periodKeyOf,
  utcDay,
  type RecurringTemplate,
  type RecurringVatRule,
} from "./recurring-shared";
import type { AccountRecurringFrequency } from "@prisma/client";
import {
  filingDeadlineFrom,
  loadBookLegal,
  vatRateBpAt,
  vatRateBpFrom,
  vatRuleFrom,
  EMPTY_BOOK_LEGAL,
  type BookLegal,
  type EntityKind,
  loadBookLegalForRequest,
} from "./legal-values";
import { calendarDueWarning, taxCalendarFrom } from "./tax-calendar"; // ACC T5.1 (เลน 2) ◂

// Account (บัญชี P1 — ฝั่งรายรับ) service. scope = tenantId + systemId (feature)
// เอกสารเงิน immutable: DRAFT แก้ได้ · พ้น DRAFT แก้ไม่ได้ → void/reissue

// ─────────────────── ค่าคงที่/ตัวช่วย ───────────────────

// WO 8.1: ตารางจริงย้ายไป settings-schema.ts (ฝั่งรายจ่ายต้องใช้ด้วย และ 2 ไฟล์นั้น import กันเป็นวง)
export const DOC_PREFIX = REVENUE_DOC_PREFIX;

export const DOC_LABEL: Partial<Record<AccountDocType, string>> = {
  QUOTATION: "ใบเสนอราคา",
  INVOICE: "ใบแจ้งหนี้",
  RECEIPT: "ใบเสร็จรับเงิน",
  TAX_INVOICE: "ใบกำกับภาษีขาย",
  DEPOSIT_RECEIPT: "ใบรับเงินมัดจำ",
  CREDIT_NOTE: "ใบลดหนี้",
  DEBIT_NOTE: "ใบเพิ่มหนี้",
  BILLING_NOTE: "ใบวางบิล",
};

export const STATUS_LABEL: Record<AccountDocStatus, string> = {
  DRAFT: "ร่าง",
  AWAITING_ACCEPT: "รอตอบรับ",
  ACCEPTED: "ยอมรับแล้ว",
  REJECTED: "ปฏิเสธ",
  AWAITING_PAYMENT: "รอชำระเงิน",
  PARTIAL: "ชำระบางส่วน",
  PAID: "ชำระเงินแล้ว",
  AWAITING_DEDUCT: "รอหักมัดจำ",
  DEDUCTED: "หักมัดจำแล้ว",
  AWAITING_APPROVAL: "รออนุมัติ",
  APPROVED: "อนุมัติแล้ว",
  AWAITING_RECEIVE: "รอรับเอกสาร",
  RECEIVED: "รับแล้ว",
  ISSUED: "ออกแล้ว",
  VOIDED: "ยกเลิก",
  CANCELLED: "ยกเลิก",
};

// สถานะที่เอกสารกลายเป็นเมื่อ "ออกเอกสาร" (issue) ต่อชนิด
const ISSUE_STATUS: Partial<Record<AccountDocType, AccountDocStatus>> = {
  QUOTATION: "AWAITING_ACCEPT",
  INVOICE: "AWAITING_PAYMENT",
  RECEIPT: "PAID",
  TAX_INVOICE: "ISSUED",
  DEPOSIT_RECEIPT: "AWAITING_PAYMENT",
  CREDIT_NOTE: "ISSUED",
  DEBIT_NOTE: "ISSUED",
  // WO 1.7: ใบวางบิลรวม = เอกสารเรียกเก็บ ⇒ ออกแล้วต้อง "รอรับชำระ" (ไม่ใช่ ISSUED ลอย ๆ)
  // ตรงกับชุดแท็บ §3 ของ BN (รอรับชำระ · เกินเวลารับชำระ · รับชำระแล้ว) และทำให้ปุ่ม "รับชำระ" ใช้ได้จริง
  BILLING_NOTE: "AWAITING_PAYMENT",
};

// การแปลงเอกสารที่อนุญาต (P1)
const CONVERT_MAP: Partial<Record<AccountDocType, AccountDocType[]>> = {
  QUOTATION: ["INVOICE", "DEPOSIT_RECEIPT"],
  INVOICE: ["RECEIPT", "TAX_INVOICE", "CREDIT_NOTE", "DEBIT_NOTE"],
  RECEIPT: ["TAX_INVOICE"],
  TAX_INVOICE: [],
  DEPOSIT_RECEIPT: ["TAX_INVOICE"], // M3: ออกใบกำกับจากใบรับมัดจำ (VAT รับรู้ตอนรับเงินแล้ว → GL-neutral)
  CREDIT_NOTE: [],
  DEBIT_NOTE: [],
  BILLING_NOTE: [],
};

const RELATION_FOR: Partial<Record<AccountDocType, "CONVERT" | "TAX_FOR" | "ADJUST">> = {
  INVOICE: "CONVERT",
  RECEIPT: "CONVERT",
  DEPOSIT_RECEIPT: "CONVERT",
  TAX_INVOICE: "TAX_FOR",
  CREDIT_NOTE: "ADJUST",
  DEBIT_NOTE: "ADJUST",
};

export function convertTargets(docType: AccountDocType): AccountDocType[] {
  return CONVERT_MAP[docType] ?? [];
}

// ─────────────────── QC5 Gate B: docType ฝั่งรายรับที่เปิดใช้ (flow ครบ) ───────────────────
// Gate A เคยซ่อนมัดจำ/วางบิล/CN/DN — Gate B เปิดคืนพร้อม flow+posting+ใบกำกับ ม.86/4 ครบ
export const VISIBLE_DOC_TYPES: readonly AccountDocType[] = [
  "QUOTATION",
  "INVOICE",
  "RECEIPT",
  "TAX_INVOICE",
  "DEPOSIT_RECEIPT",
  "CREDIT_NOTE",
  "DEBIT_NOTE",
  "BILLING_NOTE",
];

export function isVisibleDocType(docType: AccountDocType): boolean {
  return VISIBLE_DOC_TYPES.includes(docType);
}

// เป้าหมายการแปลงที่ "โชว์จริง" = ตัด docType ที่ซ่อน + gate ใบกำกับภาษีตาม vatRegistered (A3)
export function visibleConvertTargets(
  docType: AccountDocType,
  vatRegistered: boolean,
): AccountDocType[] {
  return convertTargets(docType).filter(
    (t) => isVisibleDocType(t) && (t !== "TAX_INVOICE" || vatRegistered),
  );
}

export const baht = (satang: number) =>
  (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─────────────────── R-C: เลขประจำตัวผู้เสียภาษี 13 หลัก (mod-11) ───────────────────
// ฟังก์ชันกลาง — ใช้ทั้ง createContact (backoffice) + public form
export function normalizeTaxId(taxId: string | null | undefined): string {
  return (taxId ?? "").replace(/\D/g, "");
}

/**
 * เบอร์โทรไทยให้อยู่รูปเดียวกัน (WO 0.2) — ใช้เป็นกุญแจจับคู่ผู้ติดต่อซ้ำ
 *   "08-1234-5678"      → "0812345678"
 *   "+66 81 234 5678"   → "0812345678"
 *   "02-090-4301"       → "020904301"
 *   "+66 (0)81 234 5678"→ "0812345678"
 * เบอร์ต่างประเทศที่ไม่ใช่ +66 → คืนเฉพาะตัวเลข (ไม่ดัดแปลง)
 * WO 0.3: มีคอลัมน์ `AccountContact.phoneNorm` แล้ว — ทุกจุดที่เขียน `phone` ต้องเขียนค่านี้ลงคอลัมน์ด้วย
 * (ใช้ `contactWriteFields()` ด้านล่าง อย่าประกอบ data เอง)
 */
export function normalizePhoneTh(phone: string | null | undefined): string {
  let d = (phone ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0066")) d = d.slice(4); // 00 = รหัสโทรออก + 66 = รหัสประเทศไทย
  if (!d.startsWith("66")) return d; // เบอร์ในประเทศ (ขึ้นต้น 0) หรือประเทศอื่น → เลขล้วน
  d = d.slice(2);
  return d.startsWith("0") ? d : "0" + d; // +66 (0)81… และ +6681… ให้ผลเดียวกัน
}

/**
 * ฟิลด์คู่ `phone` + `phoneNorm` สำหรับทุกจุดที่เขียน AccountContact (WO 0.3)
 *
 * 🔴 ทำไมต้องมี: `phoneNorm` คือกุญแจจับผู้ติดต่อซ้ำ ถ้ามีจุดไหนเขียน `phone` โดยไม่เขียน `phoneNorm`
 *    แถวนั้นจะ "ล่องหน" จากการจับคู่ → ระบบสร้างผู้ติดต่อซ้ำเงียบ ๆ
 *    ⇒ createContact/updateContact ต้องเรียกตัวนี้เสมอ ห้ามประกอบ data เอง
 *
 * - ไม่ส่ง `phone` มาเลย (update ที่ไม่แตะเบอร์) → คืน {} (ไม่แตะทั้งสองคอลัมน์)
 * - ส่ง `phone` มา (รวม null/"") → เขียนทั้งคู่ให้ตรงกันเสมอ · เบอร์ว่าง → phoneNorm = null
 */
export function contactWriteFields(input: { phone?: string | null }): {
  phone?: string | null;
  phoneNorm?: string | null;
} {
  if (!("phone" in input)) return {};
  const phone = input.phone ?? null;
  const norm = normalizePhoneTh(phone);
  return { phone, phoneNorm: norm || null };
}

/** ตรวจ checksum เลขผู้เสียภาษีไทย 13 หลัก (mod-11 หลักที่ 13 = check digit) */
export function isValidThaiTaxId(taxId: string | null | undefined): boolean {
  const id = normalizeTaxId(taxId);
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += parseInt(id[i], 10) * (13 - i);
  const check = (11 - (sum % 11)) % 10;
  return check === parseInt(id[12], 10);
}

export function isOverdue(
  d: {
    status: AccountDocStatus | string;
    dueDate: Date | null;
    validUntil: Date | null;
  },
  // T0.3d: ผู้เรียกที่คิด "ณ วันที่" เอง (หน้าหลัก/อายุหนี้รับ now เข้ามา) ส่งวันนั้นมาด้วย —
  // เดิมทิ้ง now ที่รับมาแล้วอ่าน accountNow() ⇒ อายุหนี้คิด ณ now แต่ "พ้นกำหนด" คิด ณ นาฬิกาเครื่อง (สองนิยามในบล็อกเดียว)
  at?: Date,
): boolean {
  const now = (at ?? accountNow()).getTime();
  if ((d.status === "AWAITING_PAYMENT" || d.status === "PARTIAL") && d.dueDate)
    return d.dueDate.getTime() < now;
  if (d.status === "AWAITING_ACCEPT" && d.validUntil) return d.validUntil.getTime() < now;
  return false;
}

// ─────────────────── ยอดเงิน ───────────────────

// (import ตัวที่ไฟล์นี้เรียกใช้เองด้วย — `export … from` ไม่สร้าง binding ในไฟล์)
import { computeTotals, computeDocTotals, lineAmount, vatRoundingOf, vatRoundingAppliesTo } from "./totals";
import type { LineInput, VatRounding } from "./totals";

// สูตรเงินทั้งหมดย้ายไป `totals.ts` (WO 1.3) — ไฟล์นั้น "บริสุทธิ์" (ไม่ import prisma)
// เพื่อให้ฟอร์ม V2 ฝั่ง client เรียกสูตรเดียวกับ server ได้ · ที่นี่ re-export ให้ผู้เรียกเดิมไม่ต้องแก้
export {
  lineAmount,
  allocateProportional,
  computeTotals,
  computeDocTotals,
  bahtText,
  vatModeOf,
  priceModeOf,
  lineDiscountSatang,
  ZERO_DISCOUNT,
} from "./totals";
export type {
  LineInput,
  LineBreakdown,
  Totals,
  PriceMode,
  AmountOrPercent,
  DocTotalsLine,
  DocTotalsInput,
  DocTotalsLineOut,
  DocTotals,
} from "./totals";

// ─────────────────── ตั้งค่า ───────────────────

export type AccountSettingsView = {
  // คำนำหน้าชื่อนิติบุคคล ("บริษัท" / "ห้างหุ้นส่วนจำกัด" / …) — เก็บแยกจากชื่อ
  // เพราะเอกสารภาษีต้องพิมพ์ชื่อเต็มตามที่จดทะเบียน แต่คนกรอกมักลืมพิมพ์คำนำหน้า
  orgPrefix: string | null;
  orgName: string;
  orgNameEn: string | null;
  taxId: string | null;
  branchCode: string | null;
  branchName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
  // §3.8 ตราประทับ/ลายเซ็น (URL-paste — ยังไม่มี upload service)
  stampUrl: string | null;
  signatureUrl: string | null;
  vatRegistered: boolean;
  /** ACC T0.2 ▸ อัตรา VAT มาตรฐาน ณ วันที่อ่าน — จากตารางค่ากฎหมาย (legal-values) ไม่ใช่คอลัมน์ AccountSettings.vatRateBp ◂ */
  vatRateBp: number;
  /** ACC T0.1 ▸ ประเภทผู้ประกอบการของสมุด (ค่าตั้ง account.entity.kind) — "UNSET" = ยังไม่ระบุ ◂ */
  entityKind: EntityKind;
  // QC5-A1: จุดรับรู้ภาษีขายเริ่มต้นของกิจการ (สินค้า=ON_ISSUE / บริการ=ON_PAYMENT)
  taxPointBasis: AccountVatTiming;
  /** TAXOPT F2 ▸ วิธีปัด VAT ของสมุด (LINE = ต่อบรรทัด · ค่าเริ่ม/เดิม · DOCUMENT = ต่อเอกสาร) ◂ */
  vatRounding: VatRounding;
  defaultDueDays: number;
  defaultValidDays: number;
  footerNote: string | null;
  // §3.8 per-docType: prefix, ออกใบกำกับอัตโนมัติ, เปิดลิงก์สาธารณะขอใบกำกับ
  docTypes: Record<string, DocTypeConfig>;
  /**
   * WO 8.1 (§9.2) — ตั้งค่าเอกสารทั้งก้อน (เลขที่ · หมายเหตุ · วันครบกำหนด · ช่องทางบนเอกสาร ·
   * ลิงก์สาธารณะ · ใบกำกับอัตโนมัติ · เทมเพลตพิมพ์ · ลิงก์ขอใบกำกับ · กฎอัตโนมัติ)
   * ติดมากับ getSettings เลย เพราะทุกที่ที่ต้องใช้ (ฟอร์ม/พิมพ์/ลิงก์สาธารณะ/รับชำระ) เรียก getSettings อยู่แล้ว
   * ⇒ ไม่มี query เพิ่ม และไม่มีใครต้องไปอ่าน docConfig ดิบ ๆ เองอีก
   */
  doc: DocSettingsView;
  /**
   * WO 8.2 (§9.3) — นโยบายบัญชีทั้งก้อน (ปีบัญชี · VAT · WHT เริ่มต้น · ประเภทราคา · ล็อกวันที่ ·
   * ชื่อซ้ำ · บัญชีเริ่มต้น · ออกเอกสารต่อ · ลูกค้าประจำ · ปิดงวดอัตโนมัติ · รายงานอีเมล)
   * ติดมากับ getSettings ด้วยเหตุผลเดียวกับ `doc` — ทุกจุดที่ต้องใช้เรียก getSettings อยู่แล้ว ⇒ ไม่มี query เพิ่ม
   */
  policy: AccountPolicy;
};

export type DocTypeConfig = {
  prefix?: string;
  autoTaxInvoice?: boolean; // ออกใบกำกับภาษีอัตโนมัติเมื่อออกใบเสร็จ
  publicLink?: boolean; // เปิดลิงก์/QR ให้ลูกค้าขอใบกำกับ
};

// docType ฝั่งรายรับที่ตั้งค่า per-doc ได้ (§3.8)
export const CONFIGURABLE_DOC_TYPES: readonly AccountDocType[] = [
  "QUOTATION",
  "INVOICE",
  "RECEIPT",
  "TAX_INVOICE",
  "DEPOSIT_RECEIPT",
  "CREDIT_NOTE",
  "DEBIT_NOTE",
  "BILLING_NOTE",
];

function readDocTypes(docConfig: unknown): Record<string, DocTypeConfig> {
  const raw = (docConfig as Record<string, unknown> | null)?.docTypes;
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, DocTypeConfig> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === "object") {
      const c = v as Record<string, unknown>;
      out[k] = {
        prefix: typeof c.prefix === "string" ? c.prefix : undefined,
        autoTaxInvoice: c.autoTaxInvoice === true,
        publicLink: c.publicLink === true,
      };
    }
  }
  return out;
}

function readStr(docConfig: unknown, key: string): string | null {
  const v = (docConfig as Record<string, unknown> | null)?.[key];
  return typeof v === "string" && v.trim() ? v : null;
}

const SETTINGS_DEFAULT: Omit<AccountSettingsView, "vatRateBp" | "entityKind" | "policy"> = {
  orgPrefix: null,
  orgName: "",
  orgNameEn: null,
  taxId: null,
  branchCode: "00000",
  branchName: "สำนักงานใหญ่",
  address: null,
  phone: null,
  email: null,
  website: null,
  logoUrl: null,
  stampUrl: null,
  signatureUrl: null,
  vatRegistered: true,
  taxPointBasis: "ON_ISSUE",
  vatRounding: "LINE",
  defaultDueDays: 30,
  defaultValidDays: 30,
  footerNote: null,
  docTypes: {},
  doc: defaultDocSettings(),
};

/** คำนำหน้าชื่อนิติบุคคลที่ให้เลือก — ค่าว่าง = ไม่มีคำนำหน้า (บุคคลธรรมดา/ร้านค้า) */
export const ORG_PREFIXES = [
  "",
  "บริษัท",
  "ห้างหุ้นส่วนจำกัด",
  "ห้างหุ้นส่วนสามัญนิติบุคคล",
  "ร้าน",
  "มูลนิธิ",
  "สมาคม",
  "สหกรณ์",
] as const;

/**
 * ชื่อกิจการที่ใช้พิมพ์บนเอกสาร = คำนำหน้า + ชื่อ
 * รวมที่เดียวเพราะเอกสารภาษีมีหลายหน้า (ใบกำกับ · 50 ทวิ · ใบเสร็จสาธารณะ) ถ้าต่างคนต่างต่อสตริง
 * จะมีสักหน้าที่ลืมคำนำหน้าแล้วชื่อบนเอกสารไม่ตรงกับที่จดทะเบียน
 */
export function orgDisplayName(s: { orgPrefix?: string | null; orgName?: string | null }): string {
  return [s.orgPrefix?.trim(), s.orgName?.trim()].filter(Boolean).join(" ");
}

/**
 * เว็บไซต์: คนกรอกมักพิมพ์ `shark.in.th` เฉย ๆ ซึ่งพอเอาไปทำลิงก์บนเอกสารจะกลายเป็น path ในเว็บเรา
 * → เติม https:// ให้เมื่อไม่มี scheme · ค่าว่าง = null (ไม่ใช่ "https://")
 */
export function normalizeWebsite(v: string | null | undefined): string | null {
  const raw = (v ?? "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw; // scheme อื่น (mailto: ฯลฯ) ปล่อยตามที่พิมพ์
  return `https://${raw}`;
}

// WO 8.2: "จุดรับรู้ภาษีขาย" ย้ายขึ้นคอลัมน์ `AccountSettings.vatTiming` แล้ว (migration backfill จาก JSON ให้)
// เก็บ `taxPointBasis` ไว้ในชื่อเดิมของ view เพราะมีผู้ใช้ ~10 จุด — แต่แหล่งความจริงเป็นคอลัมน์แล้ว

export async function getSettings(
  tenantId: string,
  systemId: string,
): Promise<AccountSettingsView> {
  // ACC T2 ▸ ตารางค่ากฎหมาย memo ต่อคำขอ (layout + หน้า + คอมโพเนนต์ย่อยเรียก getSettings หลายครั้งในการเรนเดอร์เดียว) ◂
  const [row, legal] = await Promise.all([prisma.accountSettings.findFirst({ where: { tenantId, systemId } }), loadBookLegalForRequest(tenantId, systemId)]);
  return settingsViewOf(row, legal, accountNow());
}

/**
 * ACC T2 (งบ query) ▸ อ่านแค่ "จดทะเบียน VAT ไหม" + ชื่อกิจการ (1 คำสั่ง) — หน้าที่ใช้ getSettings แค่เพื่อเมนูสร้างเอกสาร/เช็กลิสต์
 * ไม่ต้องจ่ายค่าโหลดตารางค่ากฎหมาย (getSettings = แถวตั้งค่า + ตารางค่ากฎหมาย) · ไม่มีแถว = ค่าเริ่มต้นเดียวกับ getSettings ◂
 */
export async function getSettingsLite(tenantId: string, systemId: string): Promise<{ vatRegistered: boolean; orgName: string }> {
  const row = await prisma.accountSettings.findFirst({ where: { tenantId, systemId }, select: { vatRegistered: true, orgName: true } });
  return row ? { vatRegistered: row.vatRegistered, orgName: row.orgName } : { vatRegistered: SETTINGS_DEFAULT.vatRegistered, orgName: SETTINGS_DEFAULT.orgName };
}

/**
 * SVC D.12 ▸ แถวตั้งค่า → view (ตัวเดียวกับ getSettings · แยกออกให้รุ่นในธุรกรรมอ่านผ่าน tx ของผู้เรียกได้) ◂
 * ACC T0.1/T0.2 ▸ `legal` = ค่าตั้งของสมุดจากเครื่องยนต์ค่าตั้ง (ประเภทผู้ประกอบการ + แถวตารางค่ากฎหมาย) · `at` = วันที่ของอัตรา VAT ◂
 */
function settingsViewOf(s: Awaited<ReturnType<typeof prisma.accountSettings.findFirst>>, legal: BookLegal, at: Date): AccountSettingsView {
  const vatRateBp = vatRateBpFrom(legal, at);
  if (!s) return { ...SETTINGS_DEFAULT, vatRateBp, entityKind: legal.entityKind, doc: defaultDocSettings(), policy: defaultPolicy(vatRateBp) };
  return {
    orgPrefix: readStr(s.docConfig, "orgPrefix"),
    orgName: s.orgName,
    orgNameEn: s.orgNameEn,
    taxId: s.taxId,
    branchCode: s.branchCode,
    branchName: s.branchName,
    address: s.address,
    phone: s.phone,
    email: s.email,
    website: s.website,
    logoUrl: s.logoUrl,
    stampUrl: readStr(s.docConfig, "stampUrl"),
    signatureUrl: readStr(s.docConfig, "signatureUrl"),
    vatRegistered: s.vatRegistered,
    vatRateBp,
    entityKind: legal.entityKind,
    taxPointBasis: s.vatTiming,
    vatRounding: vatRoundingOf(s.vatRounding),
    defaultDueDays: s.defaultDueDays,
    defaultValidDays: s.defaultValidDays,
    footerNote: s.footerNote,
    docTypes: readDocTypes(s.docConfig),
    doc: applyDueColumns(parseDocSettings(s.docConfig), {
      defaultValidDays: s.defaultValidDays,
      defaultDueDays: s.defaultDueDays,
    }),
    policy: parsePolicy(s, vatRateBp),
  };
}

export async function saveSettings(
  tenantId: string,
  systemId: string,
  input: Partial<AccountSettingsView>,
) {
  if (input.vatRateBp !== undefined && input.vatRateBp !== (await vatRateBpAt({ tenantId, systemId }, accountNow()))) {
    throw new Error(VAT_RATE_VIA_TABLE_TH);
  }
  const existing = await prisma.accountSettings.findFirst({ where: { tenantId, systemId } });
  const prevConfig =
    (existing?.docConfig as Record<string, unknown> | null | undefined) ?? {};
  const docConfig: Record<string, unknown> = { ...prevConfig };
  // §3.8 ตราประทับ/ลายเซ็น + per-docType (เก็บใน docConfig — คงคีย์เดิมถ้าไม่ได้ส่งมา)
  if (input.orgPrefix !== undefined) docConfig.orgPrefix = input.orgPrefix || null;
  if (input.stampUrl !== undefined) docConfig.stampUrl = input.stampUrl || null;
  if (input.signatureUrl !== undefined) docConfig.signatureUrl = input.signatureUrl || null;
  if (input.docTypes !== undefined) {
    docConfig.docTypes = input.docTypes;
    // sync prefix → docConfig.sequences[docType].prefix (ตัวที่ nextDocNo ใช้จริง)
    const seqs = { ...((prevConfig.sequences as Record<string, Partial<DocSeqConfig>>) ?? {}) };
    for (const [dt, c] of Object.entries(input.docTypes)) {
      if (c.prefix) seqs[dt] = { ...(seqs[dt] ?? {}), prefix: c.prefix };
    }
    docConfig.sequences = seqs;
  }
  const data = {
    orgName: input.orgName ?? "",
    orgNameEn: input.orgNameEn ?? null,
    taxId: input.taxId ?? null,
    branchCode: input.branchCode || "00000",
    branchName: input.branchName ?? null,
    address: input.address ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    website: normalizeWebsite(input.website),
    logoUrl: input.logoUrl ?? null,
    // 🔴 WO 8.2: VAT (จด/ไม่จด · อัตรา · จุดรับรู้) ย้ายไปหน้า "นโยบายบัญชี" (§9.3) แล้ว
    //    ⇒ เขียนเฉพาะเมื่อผู้เรียกส่งมาจริง · ถ้าเขียนทุกครั้งแบบเดิม (`?? true` / `?? 700`)
    //    การกดบันทึกหน้า "ข้อมูลกิจการ" จะรีเซ็ต VAT ของร้านทิ้งเงียบ ๆ
    ...(input.vatRegistered === undefined ? {} : { vatRegistered: input.vatRegistered }),
    // ACC T0.2 ▸ อัตรา VAT อยู่ที่ตารางค่ากฎหมายที่เดียว — ไม่เขียนคอลัมน์ vatRateBp อีก (ค่าต่างจากตาราง = ถูกปฏิเสธด้านบน) ◂
    ...(input.taxPointBasis === undefined ? {} : { vatTiming: input.taxPointBasis }),
    defaultDueDays: input.defaultDueDays ?? 30,
    defaultValidDays: input.defaultValidDays ?? 30,
    footerNote: input.footerNote ?? null,
    docConfig: docConfig as Prisma.InputJsonValue,
  };
  if (existing) {
    // ACC T2.9 ▸ ก่อนเปลี่ยนชื่อ/ที่อยู่/เลขผู้เสียภาษี/สาขา: ตรึงใบที่ออกแล้วแต่ยังไม่ตรึงด้วยค่าเดิม (สำเนาเก่าไม่เปลี่ยนตามค่าใหม่) ◂
    await freezeUnsnappedDocs(prisma as unknown as Prisma.TransactionClient, systemId, snapshotSettingsFromRow(existing));
    const updated = await prisma.accountSettings.update({ where: { id: existing.id }, data });
    await ensureJournalSequences(systemId); // CRM C5.4-N r2 ▸ ตั้งค่าระบบ = จุดสร้าง sequence เลขที่ใบสำคัญ (autocommit) ◂
    return updated;
  }
  const created = await prisma.accountSettings.create({ data: { tenantId, systemId, ...data } });
  await ensureJournalSequences(systemId); // CRM C5.4-N r2 ▸ ตั้งค่าระบบ = จุดสร้าง sequence เลขที่ใบสำคัญ (autocommit) ◂
  return created;
}

/**
 * TAXOPT F2 ▸ ตั้งวิธีปัด VAT ของสมุด (หน้า ตั้งค่า › อัตราภาษีและกำหนดยื่น) — มีผลกับร่างที่บันทึกหลังจากนี้
 *   ใบที่ออกแล้วไม่เปลี่ยน (ใช้สำเนาบนใบ) · บิล POS ใช้สูตรของ POS เสมอ · บันทึก AuditLog ผู้กดจริง ◂
 */
export async function setVatRounding(ctx: { tenantId: string; systemId: string }, value: VatRounding, actorId: string | null): Promise<{ ok: true; changed: boolean } | { ok: false; reason: string }> {
  if (value !== "LINE" && value !== "DOCUMENT") return { ok: false, reason: "ไม่รู้จักวิธีปัดนี้" };
  let row = await prisma.accountSettings.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, vatRounding: true } });
  if (!row) {
    await saveSettings(ctx.tenantId, ctx.systemId, {});
    row = await prisma.accountSettings.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, vatRounding: true } });
    if (!row) return { ok: false, reason: "ยังไม่มีค่าตั้งของสมุดบัญชีเล่มนี้" };
  }
  const before = vatRoundingOf(row.vatRounding);
  if (before === value) return { ok: true, changed: false };
  await prisma.accountSettings.update({ where: { id: row.id }, data: { vatRounding: value } });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.settings.vatRounding", targetType: "AccountSettings", targetId: row.id, before: { vatRounding: before }, after: { vatRounding: value, systemId: ctx.systemId } });
  return { ok: true, changed: true };
}

// ─────────────────── WO-0002: POS→Account link + VAT config (ใช้โดย facade index.ts) ───────────────────

/**
 * หาระบบบัญชีที่ผูกกับ POS ระบบนี้ (opt-in ตาม blueprint — ตาราง AccountSystemLink)
 * ไม่เจอ = null → หลัก standalone (POS ที่ไม่เชื่อม ห้าม post บัญชี)
 */
export async function findAccountLinkForPos(
  tenantId: string,
  posSystemId: string,
): Promise<{ systemId: string } | null> {
  // WO 8.3 (§9.5): `enabled: false` = ผู้ใช้กด "ตัดการเชื่อม" ที่หน้าการเชื่อมต่อ
  //   ⇒ ต้องหยุดลงบัญชีทันที (กติกา "ไม่เชื่อม = ไม่ลงบัญชีให้") · แถวเดิมทุกแถว enabled=true จาก migration
  return prisma.accountSystemLink.findFirst({
    where: { tenantId, linkedKind: "POS", linkedId: posSystemId, archivedAt: null, enabled: true },
    select: { systemId: true },
  });
}

// TAXOPT2 REVIEW-FIX S2(b)/S5 ▸ ตัวอ่านของโมดูลบัตรกำนัล (อ่านอย่างเดียว) ◂
/** จุดขายที่เชื่อมสมุดอยู่ของร้าน + ชื่อ/สถานะจด VAT ปัจจุบันของสมุด (ไม่มีแถวตั้งค่า = จด VAT ตามค่าเริ่ม แบบเดียวกับ vatConfigOf) */
export async function posBooksOfTenant(tenantId: string): Promise<{ posSystemId: string; bookSystemId: string; bookName: string; vatRegistered: boolean }[]> {
  const links = await prisma.accountSystemLink.findMany({ where: { tenantId, linkedKind: "POS", archivedAt: null, enabled: true }, select: { systemId: true, linkedId: true } });
  if (!links.length) return [];
  const ids = [...new Set(links.map((l) => l.systemId))];
  const [st, sys] = await Promise.all([
    prisma.accountSettings.findMany({ where: { tenantId, systemId: { in: ids } }, select: { systemId: true, orgName: true, vatRegistered: true } }),
    prisma.appSystem.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, name: true } }),
  ]);
  const byId = new Map(st.map((x) => [x.systemId, x]));
  const nameById = new Map(sys.map((x) => [x.id, x.name]));
  return links.map((l) => ({
    posSystemId: l.linkedId,
    bookSystemId: l.systemId,
    bookName: byId.get(l.systemId)?.orgName || nameById.get(l.systemId) || "",
    vatRegistered: byId.get(l.systemId)?.vatRegistered ?? SETTINGS_DEFAULT.vatRegistered,
  }));
}
/**
 * ประวัติการเปลี่ยนค่าตั้ง "จด VAT" ของสมุด เท่าที่ระบบมี = AuditLog `account.settings.manage` ของหน้า นโยบายบัญชี (policy-actions เก็บ before/after ของคีย์ที่เปลี่ยน) เรียงเก่า → ใหม่ ·
 * 🔴 ไม่ครบ: ทางอื่นที่ตั้งค่านี้ได้ (หน้าข้อมูลกิจการ · ตอนสร้างสมุด · สคริปต์) ไม่เก็บ before/after ⇒ ไม่มีแถว = "ไม่รู้" ไม่ใช่ "ไม่เคยเปลี่ยน" · เป็นวันที่ตั้งค่าในระบบ ไม่ใช่วันจดทะเบียนจริง
 */
export async function bookVatRegisteredChanges(tenantId: string, systemIds: string[]): Promise<{ systemId: string; at: Date; to: boolean }[]> {
  const ids = [...new Set(systemIds.filter(Boolean))];
  if (!ids.length) return [];
  const rows = await prisma.auditLog.findMany({
    where: { tenantId, action: "account.settings.manage", targetType: "AccountSettings", targetId: { in: ids } },
    orderBy: { createdAt: "asc" },
    select: { targetId: true, createdAt: true, before: true, after: true },
    take: 2000,
  });
  const out: { systemId: string; at: Date; to: boolean }[] = [];
  for (const r of rows) {
    const b = (r.before ?? null) as { vatRegistered?: unknown } | null;
    const a = (r.after ?? null) as { vatRegistered?: unknown } | null;
    if (r.targetId && typeof a?.vatRegistered === "boolean" && typeof b?.vatRegistered === "boolean" && a.vatRegistered !== b.vatRegistered) out.push({ systemId: r.targetId, at: r.createdAt, to: a.vatRegistered });
  }
  return out;
}
/** JV ตาม id (ของร้านนี้): สมุดที่ลง · คีย์กันซ้ำ · เวลาที่ลง — หลักฐานว่าการขายบัตรลงสมุดเล่มไหนเมื่อไร */
export async function journalEntryRefs(tenantId: string, entryIds: string[]): Promise<{ id: string; systemId: string; idempotencyKey: string | null; createdAt: Date }[]> {
  const ids = [...new Set(entryIds.filter(Boolean))];
  if (!ids.length) return [];
  return prisma.accountJournalEntry.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, systemId: true, idempotencyKey: true, createdAt: true } });
}

// ─────────────────── ราคาขายสินค้า (master data — POS หน้า "สินค้า/ราคา") ───────────────────
// ราคาขายเก็บที่ AccountProduct.salePrice เท่านั้น — เป็น master data ไม่กระทบ GL/ledger
// (POS อ่านผ่าน register.posCatalog · หน้า "สินค้า/ราคา" เขียนผ่าน facade index → ที่นี่)

/** อัปเดตราคาขายของ AccountProduct ที่มีอยู่ (scope tenant กันข้ามร้าน) — คืน true ถ้าอัปเดตแถวได้ */
export async function updateAccountProductSalePrice(
  tenantId: string,
  productId: string,
  salePriceSatang: number,
): Promise<boolean> {
  return prisma.$transaction((tx) => legacy.writeAccountProductSalePrice(tx, tenantId, productId, salePriceSatang)); // POS P1.1b Part B ◂
}

/**
 * สร้าง AccountProduct ใหม่พร้อมราคาขาย (ผูกกับระบบบัญชี) — คืน id
 * ⚠️ ไม่คัดลอก SKU จากคลัง (กันชน unique [systemId, sku]) · ชื่อ = ชื่อสินค้าในคลัง
 */
export async function createAccountProductWithSalePrice(
  tenantId: string,
  accountSystemId: string,
  input: { name: string; salePriceSatang: number },
): Promise<string> {
  // POS P1.1b Part B ◂
  const p = await prisma.$transaction((tx) =>
    legacy.createAccountProduct(tx, { tenantId, systemId: accountSystemId, name: input.name.trim() || "สินค้า", type: "GOODS", salePrice: Math.max(0, Math.round(input.salePriceSatang)) }),
  );
  return p.id;
}

/** อ่าน config VAT ของระบบบัญชี — อัตรา = ตารางค่ากฎหมายของสมุด ณ `at` (ACC T0.2 · ไม่มีแถวตั้งค่า = จด VAT ตามค่าเริ่มเดิม) */
export async function vatConfigOf(
  systemId: string,
  at: Date = new Date(),
): Promise<{ vatRegistered: boolean; vatRateBp: number; posAbbreviatedInvoice: boolean }> {
  const [s, sys] = await Promise.all([
    prisma.accountSettings.findFirst({
      where: { systemId },
      select: { vatRegistered: true, docConfig: true },
    }),
    prisma.appSystem.findFirst({ where: { id: systemId }, select: { tenantId: true } }),
  ]);
  const legal = sys ? await loadBookLegal({ tenantId: sys.tenantId, systemId }) : EMPTY_BOOK_LEGAL;
  return {
    vatRegistered: s?.vatRegistered ?? true,
    vatRateBp: vatRateBpFrom(legal, at),
    // WO 8.1 (§9.2 "ใบกำกับอย่างย่อจาก POS"): ปิดสวิตช์นี้ = ไม่สร้างเอกสารใบกำกับอย่างย่อจากบิลหน้าร้าน
    // (JV ของ POS ยังลงเหมือนเดิม — เงินไม่หาย · หายแค่ "ชั้นเอกสาร" ที่ใช้ทำรายงานขายรายสินค้า)
    posAbbreviatedInvoice: parseDocSettings(s?.docConfig ?? null).autoTaxInvoice.posAbbreviated,
  };
}

/** POS P1.13 follow-up 3 — เลขผู้เสียภาษีของสมุด (ว่าง = "") · ใบกำกับภาษี (อย่างย่อ/เต็มรูป) ออกได้เมื่อมีเลขนี้ */
export async function bookTaxIdOf(systemId: string): Promise<string> {
  const s = await prisma.accountSettings.findFirst({ where: { systemId }, select: { taxId: true } });
  return (s?.taxId ?? "").trim();
}

/**
 * WO 3.2 — หาว่า tenant นี้เปิดระบบ MEMBER/CRM ไว้ไหม (คืน systemId แรกที่เจอของแต่ละชนิด · null = ไม่เปิด)
 * ใช้เดา "ที่มา" ของผู้ติดต่อ (badges สมาชิก/CRM ในหน้าผู้ติดต่อ) — AppSystem เป็น model กลาง (เหมือนที่ guard.ts
 * เรียก prisma.appSystem ตรง ๆ อยู่แล้ว) ไม่ใช่การข้ามขอบเขตโมดูล
 */
export async function findLinkedSystemIds(
  tenantId: string,
): Promise<{ memberSystemId: string | null; crmSystemId: string | null }> {
  const rows = await prisma.appSystem.findMany({
    where: { tenantId, type: { in: ["MEMBER", "CRM"] } },
    select: { id: true, type: true },
    orderBy: { createdAt: "asc" },
  });
  return {
    memberSystemId: rows.find((r) => r.type === "MEMBER")?.id ?? null,
    crmSystemId: rows.find((r) => r.type === "CRM")?.id ?? null,
  };
}

// ─────────────────── ผู้ติดต่อ ───────────────────

export function listContacts(
  tenantId: string,
  systemId: string,
  opts?: { kind?: AccountContactKind; includeArchived?: boolean },
) {
  return prisma.accountContact.findMany({
    where: {
      tenantId,
      systemId,
      ...(opts?.includeArchived ? {} : { archivedAt: null }),
      ...(opts?.kind ? { kind: opts.kind } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
}

export function getContact(tenantId: string, systemId: string, id: string) {
  return prisma.accountContact.findFirst({ where: { id, tenantId, systemId } });
}

// ═══════════════ WO 3.3 — ช่องใหม่ของ modal ผู้ติดต่อ (SPEC §7.2 · ภาพ g5) ═══════════════

/** ช่องทั้งหมดที่ modal §7.2 เขียนได้ (นอกเหนือจากของเดิม) — ใช้ร่วมทั้ง create และ update */
export type ContactExtraFields = Partial<{
  /** เลขที่ "C00019" — ไม่ส่ง = ให้ระบบออกให้อัตโนมัติตอนสร้าง (ตอนแก้ไข = ไม่แตะ) */
  code: string | null;
  taxIdCountry: string | null;
  officeType: string | null; // UNSPECIFIED | HQ | BRANCH
  legalEntityType: string | null;
  personTitle: string | null;
  addressLine: string | null;
  subdistrict: string | null;
  district: string | null;
  province: string | null;
  postcode: string | null;
  country: string | null;
  contactPerson: string | null;
  website: string | null;
  fax: string | null;
  lineId: string | null;
  defaultPriceMode: AccountPriceMode | null;
  defaultWhtType: string | null;
  defaultWhtRateBp: number | null;
  bankAccountNote: string | null;
  arAccountCode: string | null;
  apAccountCode: string | null;
  ownerUserId: string | null;
  tags: string[];
  /** ACC T3.1 ▸ ประเภทผู้รับเงินได้ (null = เดาจากประเภท/ประเทศ) ◂ */
  whtRecipient: string | null;
  /** ACC T3.6 ▸ ผู้ขายเป็นตัวแทนหักภาษี (ฉ.457) ◂ */
  whtAgent: boolean;
}>;

/** ที่อยู่แบบแยกช่องที่ประกอบเป็นสตริงเดียวได้ */
type AddressParts = Pick<
  ContactExtraFields,
  "addressLine" | "subdistrict" | "district" | "province" | "postcode"
>;
const ADDRESS_KEYS = ["addressLine", "subdistrict", "district", "province", "postcode"] as const;

/**
 * ประกอบที่อยู่แยกช่อง → สตริงเดียวแบบไทย ("191 ถ.ราษฎร์อุทิศ ต.รัษฎา อ.เมือง ภูเก็ต 83000")
 *
 * 🔴 ทำไมต้องมี: คอลัมน์ `address` เดิมคือของที่ **การพิมพ์ใบกำกับ/ใบเสร็จอ่านอยู่** (ม.86/4)
 *    ถ้า modal ใหม่เขียนเฉพาะช่องแยกแล้วปล่อย `address` ค้างของเก่า เอกสารที่พิมพ์จะเป็นที่อยู่ผิด
 *    ⇒ ทุกครั้งที่แตะช่องแยก ต้องเขียน `address` ให้ตรงกันในคำสั่งเดียวกัน (เหมือน phone/phoneNorm)
 */
export function joinAddressTh(p: AddressParts): string {
  const parts = [
    p.addressLine?.trim(),
    p.subdistrict?.trim() ? `ต.${p.subdistrict.trim()}` : "",
    p.district?.trim() ? `อ.${p.district.trim()}` : "",
    p.province?.trim(),
    p.postcode?.trim(),
  ].filter((s): s is string => !!s);
  return parts.join(" ");
}

/**
 * ฟิลด์ที่อยู่ที่ต้องเขียนคู่กันเสมอ — ช่องแยก + `address` (สตริงรวม)
 * - ไม่ส่งช่องแยกมาเลย → คืน {} (ปล่อย `address` ที่ caller ส่งมาเอง หรือของเดิมใน DB)
 * - ส่งช่องแยกมาอย่างน้อย 1 ช่อง → เขียนช่องแยกทั้งชุด + คำนวณ `address` ใหม่ (ว่าง → null)
 */
export function contactAddressFields(
  input: AddressParts & { address?: string | null },
): Record<string, string | null> {
  const touched = ADDRESS_KEYS.some((k) => k in input);
  if (!touched) return {};
  const parts: AddressParts = {
    addressLine: input.addressLine ?? null,
    subdistrict: input.subdistrict ?? null,
    district: input.district ?? null,
    province: input.province ?? null,
    postcode: input.postcode ?? null,
  };
  const joined = joinAddressTh(parts);
  return { ...parts, address: joined || null };
}

/** ช่องใหม่ที่ไม่ต้องแปลงอะไร — คัดเฉพาะคีย์ที่ caller ส่งมาจริง (partial update ไม่ล้างของเดิม) */
function contactExtraWriteFields(input: ContactExtraFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const keys = [
    "taxIdCountry", "officeType", "legalEntityType", "personTitle", "contactPerson",
    "website", "fax", "lineId", "defaultPriceMode", "defaultWhtType", "defaultWhtRateBp",
    "bankAccountNote", "arAccountCode", "apAccountCode", "ownerUserId", "country",
  ] as const;
  for (const k of keys) if (k in input) out[k] = (input as Record<string, unknown>)[k] ?? null;
  // ACC T3.1/T3.6 ▸ ประเภทผู้รับ (ค่าที่รู้จักเท่านั้น) · ธงตัวแทนหักภาษี ◂
  if ("whtRecipient" in input) out.whtRecipient = ["JURISTIC_TH", "INDIVIDUAL_TH", "FOUNDATION", "FOREIGN_PE", "FOREIGN"].includes(input.whtRecipient ?? "") ? input.whtRecipient : null;
  if ("whtAgent" in input) out.whtAgent = input.whtAgent === true;
  // tags เป็น Json — เก็บเป็น array ของสตริงที่ตัดช่องว่าง/ตัวซ้ำแล้ว (ค่าว่าง = [] ไม่ใช่ null)
  if ("tags" in input) {
    const raw = Array.isArray(input.tags) ? input.tags : [];
    out.tags = [...new Set(raw.map((t) => String(t).trim()).filter(Boolean))];
  }
  return out;
}

const CONTACT_CODE_RE = /^C(\d{1,})$/;

/** "C00019" → 19 · รูปแบบอื่น (ผู้ใช้พิมพ์เอง เช่น "VIP-1") → null (ไม่นับในการหาเลขถัดไป) */
export function parseContactCodeSeq(code: string | null | undefined): number | null {
  const m = CONTACT_CODE_RE.exec((code ?? "").trim());
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function formatContactCode(seq: number): string {
  return `C${String(seq).padStart(5, "0")}`;
}

/**
 * เลขที่ผู้ติดต่อถัดไปของระบบนี้ ("C00020")
 *
 * 🔴 ตัวนี้ **ไม่ใช่** ตัวกันเลขซ้ำ — ตัวกันจริงคือ partial unique index
 *    `AccountContact_systemId_code_active_key` (migration 20260904060000)
 *    เวลามีคนกดสร้างพร้อมกัน 2 คนจะได้เลขเดียวกันจากที่นี่ แล้วคนที่ช้ากว่าโดน P2002
 *    → `createContact` จับแล้วขอเลขใหม่ (retry) — ดูคอมเมนต์ที่นั่น
 *    (บทเรียน `reference_atomic_counter_single_statement`: ตัวนับร่วมห้ามเชื่อ SELECT-then-INSERT)
 * นับรวมแถวที่ปิดใช้งานแล้วด้วย เพื่อไม่ให้เลขเดิมถูกนำกลับมาใช้ซ้ำโดยไม่ตั้งใจ
 */
// CRM v2 · C0.3: พารามิเตอร์ `db` เป็นของเพิ่ม (ไม่ส่ง = ใช้ client เดิมเป๊ะ) — ผู้เรียกที่อยู่ใน
//   transaction ต้องอ่านผ่าน `tx` ตัวเดียวกัน ไม่งั้นจะกิน connection ที่สองจากพูล (ดู ensureAccountContact)
export async function nextContactCode(
  systemId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<string> {
  const rows = await db.accountContact.findMany({
    where: { systemId, code: { not: null } },
    select: { code: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseContactCodeSeq(r.code);
    if (n !== null && n > max) max = n;
  }
  // ยังไม่ backfill (ไม่มีแถวไหนมี code เลย) → เริ่มนับต่อจากจำนวนผู้ติดต่อที่มีอยู่ ไม่ใช่ 1
  // (ไม่งั้นผู้ติดต่อใหม่จะได้ C00001 ชนกับเลขที่หน้ารายการคำนวณสดให้แถวเก่าอยู่ — WO 3.2)
  if (max === 0) max = await db.accountContact.count({ where: { systemId } });
  return formatContactCode(max + 1);
}

// ─────────── ตรวจซ้ำก่อนบันทึก (SPEC §7.2 "มีอยู่แล้ว: C00012" · §9.3 นโยบายชื่อซ้ำ) ───────────

export type ContactDuplicateHit = {
  /** เหตุที่ถือว่าซ้ำ — เรียงตามความหนักแน่น: เลขภาษี > เบอร์ > ชื่อ */
  reason: "taxId" | "phone" | "name";
  id: string;
  code: string | null;
  name: string;
};

export type ContactDuplicateResult = {
  /** ซ้ำแบบบันทึกไม่ได้แน่นอน — เลขภาษี+สาขาเดียวกันในแถวที่ยังใช้งาน (DB มี unique index กันอยู่) */
  blocking: ContactDuplicateHit[];
  /** ซ้ำแบบ "เตือน" — เบอร์/ชื่อเดียวกัน · กลายเป็นห้ามเมื่อ policy = "block" */
  warnings: ContactDuplicateHit[];
  /** นโยบาย §9.3 "การสร้างชื่อซ้ำ" ที่ใช้ตัดสิน (ค่าเริ่มต้น "warn") */
  policy: ContactDupPolicy;
};

export type ContactDupPolicy = "warn" | "block";

/**
 * นโยบายชื่อซ้ำของ **ผู้ติดต่อ** (§9.3) — WO 8.2 ย้ายขึ้นคอลัมน์ `dupContactPolicy` แล้ว
 * คอลัมน์ null (ร้านที่ยังไม่เคยเปิดหน้านโยบาย) → อ่าน `docConfig.dupNamePolicy` เดิมต่อไป
 */
export async function getDupNamePolicy(systemId: string): Promise<ContactDupPolicy> {
  const row = await prisma.accountSettings.findFirst({
    where: { systemId },
    select: { dupContactPolicy: true, docConfig: true },
  });
  const legacy = (row?.docConfig as Record<string, unknown> | null)?.dupNamePolicy;
  return toDupPolicy(row?.dupContactPolicy ?? legacy, "WARN") === "BLOCK" ? "block" : "warn";
}

/** นโยบายชื่อซ้ำของ **สินค้า/บริการ** (§9.3) — ไม่มีค่าเดิมใน docConfig ⇒ ไม่ได้ตั้ง = เตือน */
export async function getProductDupPolicy(systemId: string): Promise<ContactDupPolicy> {
  const row = await prisma.accountSettings.findFirst({
    where: { systemId },
    select: { dupProductPolicy: true },
  });
  return toDupPolicy(row?.dupProductPolicy, "WARN") === "BLOCK" ? "block" : "warn";
}

/**
 * หาผู้ติดต่อเดิมที่ "น่าจะเป็นรายเดียวกัน" ก่อนบันทึก — คืน payload ให้ UI ขึ้นแถบเตือน
 * พร้อมลิงก์ "เปิด C00012" (SPEC §7.2) · ไม่โยน exception (การเตือนไม่ใช่ความผิดพลาด)
 * ดูเฉพาะแถวที่ยังใช้งาน (archivedAt = null) — ของที่ปิดใช้งานแล้วไม่ควรขวางการสร้างใหม่
 */
export async function checkContactDuplicates(
  tenantId: string,
  systemId: string,
  input: {
    taxId?: string | null;
    branchCode?: string | null;
    phone?: string | null;
    name?: string | null;
    /** ตอนแก้ไข — ไม่ต้องเตือนว่าซ้ำกับตัวเอง */
    excludeId?: string | null;
  },
): Promise<ContactDuplicateResult> {
  const taxId = normalizeTaxId(input.taxId);
  const branchCode = input.branchCode || "00000";
  const phoneNorm = normalizePhoneTh(input.phone);
  const name = (input.name ?? "").trim();

  const or: Prisma.AccountContactWhereInput[] = [];
  if (taxId) or.push({ taxId, branchCode });
  if (phoneNorm) or.push({ phoneNorm });
  // CRM C5.5-fix4 ▸ `equals … insensitive` = ILIKE ไม่ escape — ชื่อที่มี `%`/`_` เคยเตือน "ชื่อซ้ำ" กับแถวอื่น (และกินที่ take 20) · ciEquals ◂
  if (name) or.push({ name: ciEquals(name) });
  const policy = await getDupNamePolicy(systemId);
  if (or.length === 0) return { blocking: [], warnings: [], policy };

  const rows = await prisma.accountContact.findMany({
    where: {
      tenantId,
      systemId,
      archivedAt: null,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      OR: or,
    },
    select: { id: true, code: true, name: true, taxId: true, branchCode: true, phoneNorm: true },
    take: 20,
  });

  const blocking: ContactDuplicateHit[] = [];
  const warnings: ContactDuplicateHit[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const hit = { id: r.id, code: r.code, name: r.name };
    if (taxId && r.taxId === taxId && (r.branchCode || "00000") === branchCode) {
      blocking.push({ reason: "taxId", ...hit });
      seen.add(r.id);
      continue;
    }
    if (phoneNorm && r.phoneNorm === phoneNorm) {
      warnings.push({ reason: "phone", ...hit });
      seen.add(r.id);
      continue;
    }
    if (name && r.name.trim().toLowerCase() === name.toLowerCase() && !seen.has(r.id)) {
      warnings.push({ reason: "name", ...hit });
      seen.add(r.id);
    }
  }
  return { blocking, warnings, policy };
}

/** ซ้ำแบบนี้บันทึกไม่ได้หรือไม่ (รวมนโยบาย §9.3) — ใช้ตัดสินใน action ก่อนเรียก createContact */
export function contactDuplicateBlocks(res: ContactDuplicateResult): ContactDuplicateHit | null {
  if (res.blocking.length > 0) return res.blocking[0]!;
  if (res.policy === "block" && res.warnings.length > 0) return res.warnings[0]!;
  return null;
}

export async function createContact(input: {
  tenantId: string;
  systemId: string;
  kind: AccountContactKind;
  legalType?: AccountLegalType;
  name: string;
  taxId?: string | null;
  branchCode?: string | null;
  branchName?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  creditTermDays?: number;
  note?: string | null;
  /** WO 3.1 — รู้ partyId อยู่แล้ว (เช่นจาก CRM) → ใช้ตรง ๆ ไม่ต้อง findOrCreate ซ้ำ */
  partyId?: string | null;
} & ContactExtraFields) {
  // R-C: เลขผู้เสียภาษีถ้ากรอกต้องเป็นตัวเลข 13 หลัก (กัน T0 เลขสั้น/ผิดรูปแบบ)
  // WO 3.3: กติกานี้ใช้กับเลขทะเบียน**ไทย**เท่านั้น — เลือก "ต่างประเทศ" แล้วรูปแบบเลขเป็นอย่างอื่นได้
  const isForeignTaxId = !!input.taxIdCountry && input.taxIdCountry !== "TH";
  const taxId = isForeignTaxId ? (input.taxId ?? "").trim() : normalizeTaxId(input.taxId);
  if (!isForeignTaxId && taxId && !/^\d{13}$/.test(taxId))
    throw new Error("เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก");
  // WO 3.1 (MAP §F.1/§F.4): เชื่อม Party ตอนสร้างผู้ติดต่อ — ล้มเหลว = partyId null (ไม่ throw)
  const partyId =
    input.partyId ??
    (await party.safeFindOrCreate(input.tenantId, {
      name: input.name,
      phone: input.phone ?? null,
      email: input.email ?? null,
      taxId: taxId || null,
      branchCode: input.branchCode || undefined,
      kind: (input.legalType ?? "COMPANY") === "PERSON" ? "PERSON" : "COMPANY",
    }));

  const data = {
    tenantId: input.tenantId,
    systemId: input.systemId,
    kind: input.kind,
    legalType: input.legalType ?? "COMPANY",
    name: input.name,
    taxId: taxId || null,
    branchCode: input.branchCode || "00000",
    branchName: input.branchName ?? null,
    address: input.address ?? null,
    ...contactWriteFields({ phone: input.phone ?? null }), // WO 0.3: phone + phoneNorm คู่กันเสมอ
    ...contactAddressFields(input), // WO 3.3: ช่องแยก + `address` สตริงรวม (การพิมพ์เอกสารเดิมยังใช้ได้)
    ...contactExtraWriteFields(input),
    email: input.email ?? null,
    creditTermDays: input.creditTermDays ?? 0,
    note: input.note ?? null,
    partyId,
  } as Prisma.AccountContactUncheckedCreateInput;

  // 🔴 เลขที่: ผู้ใช้กรอกเองมา = ใช้ตามนั้น (ซ้ำ = P2002 เด้งให้ผู้ใช้เห็น ไม่ต้องเดาแทน)
  //    ไม่กรอก = ระบบออกให้ + **retry เมื่อชนกัน** เพราะ nextContactCode เป็น SELECT-then-INSERT
  //    (2 คนกดพร้อมกันได้เลขเดียวกันแน่นอน — ตัวกันจริงคือ unique index ไม่ใช่ตรรกะนี้)
  // WO C4: สร้างแถว + ยิง webhook "เพิ่มผู้ติดต่อใหม่" ในธุรกรรมเดียว
  //   🔴 ห่อเฉพาะ "ครั้งที่สำเร็จ" ไม่ใช่ทั้งลูป — ชนเลขที่ = tx นั้น abort แล้วลูปเปิด tx ใหม่
  //      (ถ้าห่อทั้งลูป P2002 ใบแรกจะทำให้ทุกคำสั่งถัดไปใน tx เดิมพังตามกันหมด)
  const createWithEvent = async (createData: Prisma.AccountContactUncheckedCreateInput) =>
    prisma.$transaction(async (tx) => {
      const row = await tx.accountContact.create({ data: createData });
      await emitContactCreated(tx, { tenantId: input.tenantId, systemId: input.systemId }, row);
      return row;
    });

  const explicitCode = typeof input.code === "string" ? input.code.trim() : "";
  if (explicitCode) return createWithEvent({ ...data, code: explicitCode });

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = await nextContactCode(input.systemId);
    try {
      return await createWithEvent({ ...data, code });
    } catch (e) {
      if (!isContactCodeConflict(e)) throw e;
      // ชนกับคนที่เร็วกว่า → วนไปขอเลขถัดไป (nextContactCode จะเห็นเลขของเขาแล้ว)
    }
  }
  // ชนติดกัน 6 รอบ = ผิดปกติจริง (ไม่ใช่ race ปกติ) — สร้างโดยไม่มีเลข ดีกว่าทำงานผู้ใช้หาย
  // (หน้ารายการถอยไปใช้เลขคำนวณสดของ WO 3.2 อยู่แล้ว · backfill เก็บกวาดทีหลังได้)
  console.warn(`[account] ออกเลขที่ผู้ติดต่อไม่สำเร็จหลัง 6 ครั้ง (system=${input.systemId}) — บันทึกโดยไม่มีเลขที่`);
  return createWithEvent(data);
}

/** ชื่อ partial unique index ของ `code` (migration 20260904060000) — ใช้แยกว่าชนกันที่คอลัมน์ไหน */
const CONTACT_CODE_INDEX = "AccountContact_systemId_code_active_key";

/**
 * error ของ Prisma ที่แปลว่า "เลขที่ผู้ติดต่อชนกัน" (unique index ของ code) — ไม่ใช่ error อื่น
 *
 * 🔴 บทเรียน 4 ก.ย. (เจอจากข้อสอบ P6 ตอนสร้างพร้อมกัน 5 ราย): Prisma 7 + `@prisma/adapter-pg`
 *    **ไม่ได้ใส่ `meta.target` มาให้** — `meta` มีแค่ `modelName` + `driverAdapterError`
 *    ถ้าเช็คแค่ `meta.target` จะได้ false เสมอ → rethrow → retry ไม่เคยทำงานเลย (ผู้ใช้เห็น 500)
 *    ⇒ ดูจาก `message` ที่ Prisma ประกอบให้ ("…failed on the fields: (`systemId`, `code`)")
 *      + ชื่อ index ดิบจาก driver เป็นตัวสำรอง · ระวัง "branchCode" (ตัว C ใหญ่) ไม่ชนกับ `code`
 */
function isContactCodeConflict(e: unknown): boolean {
  // WO 9.2 ข้อ 13 — ใช้ตัวอ่าน P2002 ตัวเดียวกับสินค้า (unique-conflict.ts)
  // ของเดิมค้น substring ในข้อความรวมของ Prisma ซึ่ง **มีซอร์สโค้ดปนมาด้วย** ⇒ ตัดสินผิดได้
  return isCodeUniqueConflict(e, CONTACT_CODE_INDEX);
}

export async function updateContact(
  tenantId: string,
  systemId: string,
  id: string,
  input: Partial<{
    kind: AccountContactKind;
    legalType: AccountLegalType;
    name: string;
    taxId: string | null;
    branchCode: string | null;
    branchName: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    creditTermDays: number;
    note: string | null;
  }> &
    ContactExtraFields,
) {
  const { tags: _tags, ...rest } = input;
  const data: Record<string, unknown> = {
    ...rest,
    // WO 0.3: ถ้า caller ส่ง phone มา ต้องอัปเดต phoneNorm ให้ตรงกันในคำสั่งเดียว
    //         (ไม่ส่ง phone = ไม่แตะทั้งคู่ — พฤติกรรม partial update เดิมคงอยู่)
    ...contactWriteFields(input),
    // WO 3.3: แตะช่องที่อยู่แยก = ต้องเขียน `address` สตริงรวมให้ตรงกันด้วย (การพิมพ์เอกสารอ่านช่องนั้น)
    ...contactAddressFields(input),
    ...contactExtraWriteFields(input),
  };
  if ("code" in input) {
    const c = typeof input.code === "string" ? input.code.trim() : "";
    data.code = c || null;
  }
  // WO C4: เขียน + ยิง webhook "แก้ไขผู้ติดต่อ" ในธุรกรรมเดียว
  //   คีย์กันซ้ำผูกกับ `updatedAt` ⇒ **ต้องอ่านค่าหลังเขียนใน tx เดียวกัน** (อ่านก่อน = ได้ค่าเก่า
  //   → แก้ 2 ครั้งติดกันจะได้ event ใบเดียว) · ไม่พบแถว (id ของร้านอื่น) = ไม่ยิงอะไรเลย
  await prisma.$transaction(async (tx) => {
    const res = await tx.accountContact.updateMany({ where: { id, tenantId, systemId }, data });
    if (res.count === 0) return;
    const row = await tx.accountContact.findFirst({
      where: { id, tenantId, systemId },
      select: { id: true, code: true, name: true, kind: true, taxId: true, phone: true, email: true, updatedAt: true },
    });
    if (row) await emitContactUpdated(tx, { tenantId, systemId }, row);
  });

  // WO 3.3 (ปิดหนี้ที่ wo-notes/3.1.md ข้อ "updateContact ยังไม่เติม partyId"):
  // แก้ชื่อ/เบอร์/อีเมล/เลขภาษีของผู้ติดต่อที่ยังไม่มี Party → เชื่อมให้ตอนนี้
  // (มีอยู่แล้วไม่แตะ — การย้าย Party ของแถวเดิมเป็นงานของ "รวมผู้ติดต่อซ้ำ" WO 3.4 ไม่ใช่ที่นี่)
  const touchesIdentity = ["name", "phone", "email", "taxId"].some((k) => k in input);
  if (!touchesIdentity) return;
  const row = await prisma.accountContact.findFirst({
    where: { id, tenantId, systemId },
    select: { partyId: true, name: true, phone: true, email: true, taxId: true, branchCode: true, legalType: true },
  });
  if (!row || row.partyId) return;
  const partyId = await party.safeFindOrCreate(tenantId, {
    name: row.name,
    phone: row.phone,
    email: row.email,
    taxId: row.taxId,
    branchCode: row.branchCode || undefined,
    kind: row.legalType === "PERSON" ? "PERSON" : "COMPANY",
  });
  if (partyId) await prisma.accountContact.updateMany({ where: { id, tenantId, systemId }, data: { partyId } });
}

export async function archiveContact(tenantId: string, systemId: string, id: string) {
  await prisma.accountContact.updateMany({
    where: { id, tenantId, systemId },
    data: { archivedAt: new Date() },
  });
}

/** WO C3 (REST `POST /contacts/{id}/restore`) — เปิดใช้งานผู้ติดต่อที่ถูกปิดใช้งานกลับคืน (ตรงข้าม archiveContact) */
export async function restoreContact(tenantId: string, systemId: string, id: string) {
  await prisma.accountContact.updateMany({
    where: { id, tenantId, systemId },
    data: { archivedAt: null },
  });
}

// ─────────────────── WO 1.8 — นำเข้า CSV: ตัวช่วยผู้ติดต่อ/idempotency ───────────────────

/**
 * หาผู้ติดต่อที่มีอยู่แล้วให้เอกสารที่นำเข้า — เลขผู้เสียภาษี (สาขา 00000) ก่อน แล้วค่อยชื่อตรงเป๊ะ (ไม่สนตัวพิมพ์)
 * ไม่พบ → null (ผู้เรียกสร้างใหม่เอง + ติดป้ายเตือน "ผู้ติดต่อไม่พบ (จะสร้างใหม่)")
 */
export async function findContactForImport(
  tenantId: string,
  systemId: string,
  input: { name: string; taxId?: string | null },
): Promise<{ id: string; name: string } | null> {
  const taxId = normalizeTaxId(input.taxId);
  if (taxId && /^\d{13}$/.test(taxId)) {
    const byTax = await prisma.accountContact.findFirst({
      where: { tenantId, systemId, taxId, branchCode: "00000", archivedAt: null },
      select: { id: true, name: true },
    });
    if (byTax) return byTax;
  }
  const name = input.name.trim();
  if (!name) return null;
  return prisma.accountContact.findFirst({
    // CRM C5.5-fix4 ▸ `equals … insensitive` = ILIKE ไม่ escape — ไฟล์นำเข้าที่ชื่อผู้ติดต่อเป็น `%` / `บริษัท_ก` เคยผูกเอกสารกับผู้ติดต่อคนอื่น · ciEquals ◂
    where: { tenantId, systemId, archivedAt: null, name: ciEquals(name) },
    select: { id: true, name: true },
  });
}

/**
 * ตรวจผู้ติดต่อซ้ำล่วงหน้าเป็นชุด (ก่อนสร้างจริง) — คืนชุด key ที่ชนกับของเดิมในระบบแล้ว
 * ใช้รายงานเหตุผล "เลขภาษีซ้ำ" ในขั้นพรีวิว ก่อนพยายาม insert จริง (กัน error กลางอากาศ)
 */
export async function findContactDuplicates(
  tenantId: string,
  systemId: string,
  keys: { taxId?: string; phoneNorm?: string }[],
): Promise<{ taxIds: Set<string>; phones: Set<string> }> {
  const taxIds = [...new Set(keys.map((k) => k.taxId).filter((v): v is string => !!v && /^\d{13}$/.test(v)))];
  const phones = [...new Set(keys.map((k) => k.phoneNorm).filter((v): v is string => !!v))];
  const [byTax, byPhone] = await Promise.all([
    taxIds.length
      ? prisma.accountContact.findMany({
          where: { tenantId, systemId, archivedAt: null, taxId: { in: taxIds }, branchCode: "00000" },
          select: { taxId: true },
        })
      : Promise.resolve([]),
    phones.length
      ? prisma.accountContact.findMany({
          where: { tenantId, systemId, archivedAt: null, phoneNorm: { in: phones } },
          select: { phoneNorm: true },
        })
      : Promise.resolve([]),
  ]);
  return {
    taxIds: new Set(byTax.map((r) => r.taxId).filter((v): v is string => !!v)),
    phones: new Set(byPhone.map((r) => r.phoneNorm).filter((v): v is string => !!v)),
  };
}

/**
 * WO 1.8 — เอกสารที่นำเข้าไปแล้วด้วย refId ชุดนี้ (idempotency: อัปโหลดไฟล์เดิมซ้ำ → ไม่สร้างซ้ำ)
 * refId = `${fileHash}:${rowKey}` (ดู import-shared.ts fileHashOf + import-actions.ts)
 */
export async function findExistingImportRefIds(
  tenantId: string,
  systemId: string,
  refIds: string[],
): Promise<Set<string>> {
  if (refIds.length === 0) return new Set();
  const rows = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, refType: "CSV_IMPORT", refId: { in: refIds } },
    select: { refId: true },
  });
  return new Set(rows.map((r) => r.refId).filter((v): v is string => !!v));
}

// ─────────────────── เลขรันเอกสาร ───────────────────
//
// 🔴 WO 8.1: ตรรกะทั้งหมดย้ายไป `doc-numbering.ts` (ที่เดียวทั้งฝั่งรายรับ/รายจ่าย)
//    ที่เหลือตรงนี้เป็นแค่ตัวห่อที่ใส่ prisma/tx ให้ — ห้ามเขียนสูตรเลขซ้ำที่นี่อีก

export type SeqReset = DocSeqReset;

/** วันที่ตามเวลาไทย (Asia/Bangkok) → ปี/เดือน (pipeline-M7: TZ ไทยเสมอ ไม่ใช่ TZ เครื่อง) */
export function bkkYearMonth(date: Date): { year: string; month: string } {
  const { year, month } = bkkParts(date);
  return { year, month };
}

/** ACC T5.11 ▸ ค่าตั้งผู้ขายที่ใช้ตรึงบนใบ เมื่อเอกสารออกที่สาขาอื่น (รหัส + ชื่อสาขา + ที่อยู่สาขาถ้าตั้งไว้) ◂ */
async function branchSettingsFor<T extends { branchCode?: string | null; branchName?: string | null; address?: string | null }>(ctx: { tenantId: string; systemId: string }, settings: T, code: string): Promise<T> {
  const { loadBranches } = await import("./branches");
  const b = (await loadBranches(ctx)).all.find((x) => x.code === code);
  return { ...settings, branchCode: code, branchName: b?.name ? `สาขาที่ ${code} ${b.name}` : `สาขาที่ ${code}`, ...(b?.address ? { address: b.address } : {}) };
}

async function nextDocNo(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  date: Date,
  branchCode?: string | null, // ACC T5.11 ◂
): Promise<string> {
  return issueDocNo(tx, {
    tenantId,
    systemId,
    docType,
    fallbackPrefix: docNoFallbackPrefix(docType),
    date,
    branchCode,
  });
}

/**
 * เลขที่ "ถัดไป" แบบดูอย่างเดียว ฝั่งรายรับ — สำหรับโชว์บนฟอร์มร่าง (DESIGN-SPEC-V2 §5.2 B)
 * 🔴 ห้ามเขียนอะไรลง AccountDocSequence: ร่างต้องไม่กินเลข · เลขจริงจองตอน issueDocument เท่านั้น
 *    ⇒ ค่านี้เป็น "คาดว่าจะได้" ถ้ามีคนอื่นออกเอกสารก่อน เลขจริงจะขยับ (จงใจ)
 */
export async function previewNextDocNo(
  systemId: string,
  docType: AccountDocType,
  date: Date,
  override?: Partial<DocSeqConfig> | null,
): Promise<string> {
  return peekDocNo(prisma, {
    systemId,
    docType,
    fallbackPrefix: docNoFallbackPrefix(docType),
    date,
    override,
  });
}

/** คำนำหน้าปริยายของชนิดเอกสาร (รายรับ + รายจ่าย — แหล่งเดียวที่ settings-schema.ts) */
export function docNoFallbackPrefix(docType: AccountDocType): string {
  return fallbackPrefixOf(docType);
}

/** ตั้ง "เลขถัดไป" เอง (§9.2) — ปฏิเสธถ้าย้อนกลับไปทับเลขที่ออกไปแล้ว */
export async function setNextDocNo(
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  nextNo: number,
  now: Date,
): Promise<{ ok: true; nextNo: number } | { ok: false; reason: string }> {
  return setNextNo(prisma, {
    tenantId,
    systemId,
    docType,
    fallbackPrefix: docNoFallbackPrefix(docType),
    date: now,
    nextNo,
  });
}

/** ลำดับที่หายไปในงวดปัจจุบัน (§9.2 "เตือนเมื่อเลขที่เอกสารข้ามลำดับ") */
export async function docNoGaps(
  systemId: string,
  docType: AccountDocType,
  now: Date,
): Promise<number[]> {
  return findSeqGaps(prisma, {
    systemId,
    docType,
    fallbackPrefix: docNoFallbackPrefix(docType),
    date: now,
  });
}

// ─────────────────── เอกสาร ───────────────────

export type DocTab = "recent" | "awaiting" | "paid" | "overdue" | "all";

export async function listDocuments(
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  opts?: { tab?: DocTab; take?: number },
) {
  const tab = opts?.tab ?? "recent";
  const where: Prisma.AccountDocumentWhereInput = { tenantId, systemId, docType };
  if (tab === "paid") {
    where.status = "PAID";
    where.NOT = writtenOffWhere(); // ACC 19 พ.ย. ▸ ใบตัดหนี้สูญไม่ใช่ "ชำระแล้ว" (ตรงกับแท็บของหน้ารายการ) ◂
  } else if (tab === "awaiting") {
    where.status =
      docType === "QUOTATION"
        ? "AWAITING_ACCEPT"
        : { in: ["AWAITING_PAYMENT", "PARTIAL"] };
  }
  const rows = await prisma.accountDocument.findMany({
    where,
    orderBy: tab === "recent" ? { updatedAt: "desc" } : { issueDate: "desc" },
    take: opts?.take ?? 100,
  });
  if (tab === "overdue") return rows.filter((r) => isOverdue(r));
  return rows;
}

// ─── รายการเอกสารแบบกรอง/เรียง/แบ่งหน้า ฝั่ง server (WO 0.2 — เลิก take 500 แล้ว filter ใน UI) ───
// ⚠️ `listDocuments` ด้านบนคงไว้เหมือนเดิมทุกอย่าง (ยังมี caller/ด่านเก่าใช้อยู่) — ตัวใหม่คือฟังก์ชันแยก

/** ค่าที่ยอมรับใน `status`: สถานะจริง 1 ตัว · หลายตัว · "OVERDUE" (คำนวณใน SQL) · "ALL" (ไม่กรอง) */
export type DocStatusFilter = AccountDocStatus | AccountDocStatus[] | "OVERDUE" | "ALL";

export type ListDocumentsInput = {
  /**
   * WO 3.4 (ขยายแบบเข้ากันได้): เดิมรับชนิดเดียว — ตอนนี้รับ array ("แท็บเอกสาร" ของโปรไฟล์ 360°
   * ต้องดูทุกชนิดในตารางเดียว) หรือ undefined = ไม่กรองชนิด · ผู้เรียกเดิมที่ส่งค่าเดี่ยวทำงานเหมือนเดิม
   */
  docType?: AccountDocType | AccountDocType[];
  /** ACC T7.8 ▸ ให้ `q` ค้นคำอธิบายรายการในเอกสารด้วย (API/ผู้ช่วย — "ใบค่าเช่าเรือ") · หน้าจอไม่ส่ง = ค้นเลขที่/ชื่อผู้ติดต่อเท่าเดิม · ตัวนับแท็บไม่รวม */
  searchLines?: boolean;
  status?: DocStatusFilter;
  /** ค้นหา: เลขที่เอกสาร หรือ ชื่อผู้ติดต่อ (ไม่สนตัวพิมพ์) */
  q?: string;
  contactId?: string;
  /**
   * WO API-B1 (additive) — เอกสารที่ไหลมาจากระบบอื่น: `refType` = ชื่อโมเดลต้นทางตรงตัว ("PosSale")
   * · `refId` = id ในระบบนั้น ⇒ ผู้เชื่อมต่อภายนอกถามได้ว่า "บิลใบนี้กลายเป็นเอกสารบัญชีใบไหน"
   * โดยไม่ต้องเก็บ id ฝั่งเราเอง (C1 ใช้กันสร้างซ้ำเวลายิงเข้ามาใหม่)
   */
  refType?: string;
  refId?: string;
  /** ช่วงวันที่ออกเอกสาร (รับ Date หรือ "YYYY-MM-DD") */
  from?: Date | string;
  to?: Date | string;
  page?: number;
  /** ค่าเริ่มต้น 20 · สูงสุด 100 */
  pageSize?: number;
  sort?: DocSort;
  /** ACCOUNT-FIX A4 — ทิศการเรียง (ค่าเริ่ม desc) · tie-breaker `id` ตามทิศเดียวกันเสมอ */
  sortDir?: "asc" | "desc";
  /** ตัดรายการที่พ้นกำหนดออก (แท็บ "รอชำระ/รอตอบรับ" ที่ไม่รวมพ้นกำหนด) */
  excludeOverdue?: boolean;
  /** ACC T3 merge ▸ ตัดใบมัดจำที่คืน/ริบ (แท็บ "หักมัดจำครบแล้ว") ◂ */
  excludeDepositSettled?: boolean;
  /** ACC 19 พ.ย. ▸ ใบที่ปิดด้วยการตัดหนี้สูญ: "exclude" = แท็บชำระแล้ว · "only" = แท็บตัดหนี้สูญ (writtenOffWhere) ◂ */
  writtenOff?: "only" | "exclude";
  /**
   * WO 3.4: ไม่ต้อง include ผู้ติดต่อ/การชำระ (Prisma โหลด relation ด้วย query แยกเสมอ = +2 SQL ต่อครั้ง)
   * ใช้เมื่อผู้เรียกรู้ผู้ติดต่ออยู่แล้ว เช่นแท็บ "เอกสาร" ของโปรไฟล์ 360° ที่กรอง contactId ตัวเดียว
   * ⇒ ประหยัด 2 query ต่อการเปิด 1 ครั้ง · ไม่ส่ง = พฤติกรรมเดิมเป๊ะ
   */
  slim?: boolean;
  /**
   * ACC T2 (งบ query) ▸ ไม่ต้องนับ `tabCounts` (groupBy สถานะ + นับพ้นกำหนด = 2 SQL) — หน้ารายการ V2 นับแท็บเองด้วย
   * `computeListTabCounts` (ตัวกรองเดียวกัน) อยู่แล้ว ⇒ ส่ง true แล้ว `tabCounts` = { ALL: 0, OVERDUE: 0 } ห้ามอ่าน ◂
   */
  skipStatusCounts?: boolean;
  /** ACC T2 (งบ query) ▸ ไม่ต้องนับ tabCounts.OVERDUE (1 SQL) — ผู้เรียกที่ใช้แค่ตัวนับต่อสถานะ (โปรไฟล์ 360° แท็บเอกสาร) ◂ */
  skipOverdueCount?: boolean;
};

export type DocSort = "recent" | "issueDate" | "docNo" | "amount";

export type DocTabCounts = Partial<Record<AccountDocStatus, number>> & {
  ALL: number;
  OVERDUE: number;
};

// WO 1.1: include สุดท้ายของ listDocumentsPaged (ประกาศเป็น const เดียว กันชนิด rows กับ query จริงเพี้ยนกัน)
const LIST_DOCUMENTS_INCLUDE = {
  contact: { select: { id: true, name: true } },
  // ใช้แสดงคอลัมน์ "ช่องทางรับเงิน" ของหน้ารายการ RECEIPT (§5.1) — เอาแค่รายการล่าสุดที่ไม่ถูก void
  // ACC T5c ▸ ทุกรายการที่ยังไม่ยกเลิก (ช่องทาง + ยอด) — [0] = ล่าสุด (คอลัมน์ช่องทาง) · รวม BAD_DEBT = ป้าย "ตัดหนี้สูญ" (bad-debt-shared) ◂
  payments: {
    where: { voidedAt: null },
    orderBy: { paidAt: "desc" as const },
    select: { channel: true, amount: true },
  },
} satisfies Prisma.AccountDocumentInclude;

export type ListDocumentsPage = {
  rows: Prisma.AccountDocumentGetPayload<{ include: typeof LIST_DOCUMENTS_INCLUDE }>[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  tabCounts: DocTabCounts;
};

/**
 * เงื่อนไข "พ้นกำหนด" ในรูป where ของ Prisma — ตรงกับ `isOverdue()` ทุกกรณี
 * (คิดใน SQL ไม่ใช่ JS หลัง take — ไม่งั้นนับผิดเมื่อข้อมูลเกินหน้าแรก)
 */
// WO 1.1: export ให้ expense.ts:listExpenseDocsPaged() ใช้เงื่อนไข "พ้นกำหนด" ชุดเดียวกันเป๊ะ (ไม่ก๊อปสูตรสอง)
export function overdueWhere(now: Date): Prisma.AccountDocumentWhereInput {
  return {
    OR: [
      { status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, dueDate: { lt: now } },
      { status: "AWAITING_ACCEPT", validUntil: { lt: now } },
    ],
  };
}

/**
 * ACC 19 พ.ย. (ของค้าง T5c) ▸ ใบที่ปิดด้วยการตัดหนี้สูญ — สถานะในฐาน PAID + มีรายการรับช่องทาง BAD_DEBT ที่ยังไม่ยกเลิก
 * (ตัวเดียวกับป้ายที่คำนวณ `bad-debt-shared.badDebtStatusOf` ทั้ง FULL และ PARTIAL ของใบที่ปิดแล้ว)
 * 🔴 ไม่มีสถานะ PAID ใน overdueWhere ⇒ ตัวนับแท็บใส่ชุดนี้ใน groupBy ตัวที่ 2 ได้โดยไม่เพิ่ม SQL (แยกด้วยสถานะ) ◂
 */
export function writtenOffWhere(): Prisma.AccountDocumentWhereInput {
  return { status: "PAID", payments: { some: { channel: "BAD_DEBT", voidedAt: null } } };
}

// WO 1.1 บั๊กที่เจอ+แก้: เดิม `Math.trunc(input.pageSize ?? 20) || 20` — เมื่อผู้เรียกส่ง pageSize=0 มาจริง ๆ
// (เช่นทดสอบขอบเขต) `0 || 20` จะตกกลับเป็นค่าเริ่มต้น 20 เงียบ ๆ แทนที่จะ clamp ขึ้นเป็น 1 ตามที่ตั้งใจ
// (0 เป็น falsy แต่ไม่ใช่ nullish — `??` ไม่จับ แต่ `||` จับ) ⇒ รวมเป็นฟังก์ชันเดียวใช้ร่วม 3 จุด (revenue/expense/goods)
export function clampPageSize(v: number | undefined, def = 20, max = 100): number {
  const n = Math.trunc(v ?? def);
  return Math.min(Math.max(Number.isFinite(n) ? n : def, 1), max);
}
export function clampPage(v: number | undefined): number {
  const n = Math.trunc(v ?? 1);
  return Math.max(Number.isFinite(n) ? n : 1, 1);
}

// WO 9.2 ข้อ 9 — ขอบเขตคำค้น: ตรรกะจริงอยู่ `search-input.ts` (บริสุทธิ์ ไม่มีวงจร import)
export { clampSearch, MAX_SEARCH_LEN } from "./search-input";

// WO 1.1: export ให้ expense.ts ใช้ parser วันที่ชุดเดียวกัน (ตัวกรองช่วงวันที่ของหน้ารายการฝั่งจ่าย)
export function parseDay(v: Date | string | undefined, endOfDay: boolean): Date | undefined {
  if (!v) return undefined;
  const d = v instanceof Date ? new Date(v) : new Date(`${v}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return undefined;
  if (endOfDay && typeof v === "string") d.setTime(d.getTime() + 24 * 60 * 60 * 1000 - 1);
  return d;
}

/** ACCOUNT-FIX A4 — ลำดับของหน้ารายการ: คอลัมน์ตามที่เลือก + `id` เป็นตัวตัดสินเสมอ (หน้าถัดไปไม่ซ้ำ/ไม่หล่น) · ใช้ร่วมฝั่งรายจ่าย */
export function docSortOrder(sort: DocSort | undefined, dir: "asc" | "desc" | undefined): Prisma.AccountDocumentOrderByWithRelationInput[] {
  const d = dir === "asc" ? "asc" : "desc";
  const col: Record<DocSort, Prisma.AccountDocumentOrderByWithRelationInput> = {
    recent: { updatedAt: d },
    issueDate: { issueDate: d },
    docNo: { docNo: { sort: d, nulls: "last" } },
    amount: { grandTotal: d },
  };
  return [col[sort ?? "recent"], { id: d }];
}
/** อ่าน `?sort=` ของหน้ารายการ — ไม่รู้จัก = วันที่ออก */
export function parseDocSort(v: string | undefined): DocSort {
  return v === "docNo" || v === "amount" || v === "issueDate" || v === "recent" ? v : "issueDate";
}

export async function listDocumentsPaged(
  tenantId: string,
  systemId: string,
  input: ListDocumentsInput,
): Promise<ListDocumentsPage> {
  const now = accountNow();
  const pageSize = clampPageSize(input.pageSize);
  const page = clampPage(input.page);
  const q = clampSearch(input.q);
  const from = parseDay(input.from, false);
  const to = parseDay(input.to, true);

  // base = ทุกตัวกรองยกเว้นสถานะ → ใช้ทั้งนับแท็บและนับ total ให้บวกกันลงตัว
  const base: Prisma.AccountDocumentWhereInput = {
    tenantId,
    systemId,
    ...(input.docType
      ? { docType: Array.isArray(input.docType) ? { in: input.docType } : input.docType }
      : {}),
    ...(input.contactId ? { contactId: input.contactId } : {}),
    ...(input.refType ? { refType: input.refType } : {}),
    ...(input.refId ? { refId: input.refId } : {}),
    ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(q
      ? {
          OR: [
            { docNo: ciContains(q) },
            { contact: { is: { name: ciContains(q) } } },
            ...(input.searchLines ? [{ lines: { some: { description: ciContains(q) } } }] : []),
          ],
        }
      : {}),
  };

  const status = input.status ?? "ALL";
  const statusWhere: Prisma.AccountDocumentWhereInput =
    status === "ALL"
      ? {}
      : status === "OVERDUE"
        ? overdueWhere(now)
        : Array.isArray(status)
          ? { status: { in: status } }
          : { status };

  const where: Prisma.AccountDocumentWhereInput = {
    AND: [
      base,
      statusWhere,
      ...(input.excludeOverdue ? [{ NOT: overdueWhere(now) }] : []),
      ...(input.excludeDepositSettled ? [{ NOT: depositSettledWhere() }] : []),
      ...(input.writtenOff === "only" ? [writtenOffWhere()] : input.writtenOff === "exclude" ? [{ NOT: writtenOffWhere() }] : []),
    ],
  };

  const listArgs = {
    where,
    orderBy: docSortOrder(input.sort, input.sortDir),
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
  const [rows, total, grouped, overdueCount] = await Promise.all([
    // slim = ไม่ include relation (ประหยัด 2 SQL) → เติม contact/payments เป็นค่าว่างให้ชนิดคงเดิม
    // ผู้เรียกที่ขอ slim ต้องไม่พึ่ง 2 ฟิลด์นี้ (โปรไฟล์ 360° รู้ผู้ติดต่ออยู่แล้ว)
    input.slim
      ? prisma.accountDocument
          // ACC 19 พ.ย. ▸ + จำนวนรายการตัดหนี้สูญ (relation _count ใน SQL เดียวกัน — ป้ายตัดหนี้สูญของโปรไฟล์ไม่เพิ่ม query) ◂
          .findMany({ ...listArgs, include: { _count: { select: { payments: { where: { channel: "BAD_DEBT", voidedAt: null } } } } } })
          .then((rs) => rs.map((r) => ({ ...r, contact: null, payments: [] as { channel: AccountPayChannel; amount: number }[] })))
      : prisma.accountDocument.findMany({ ...listArgs, include: LIST_DOCUMENTS_INCLUDE }),
    prisma.accountDocument.count({ where }),
    input.skipStatusCounts ? Promise.resolve([] as { status: AccountDocStatus; _count: { _all: number } }[]) : prisma.accountDocument.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    input.skipStatusCounts || input.skipOverdueCount ? Promise.resolve(0) : prisma.accountDocument.count({ where: { AND: [base, overdueWhere(now)] } }),
  ]);

  const tabCounts: DocTabCounts = { ALL: 0, OVERDUE: overdueCount };
  for (const g of grouped) {
    tabCounts[g.status] = g._count._all;
    tabCounts.ALL += g._count._all;
  }
  // audit 1214 G2 ▸ คอลัมน์ "ค้างชำระ" ของใบแจ้งหนี้หักใบลดหนี้ที่ยังมีผล (คำสั่ง raw เดียวต่อหน้า — นิยามเดียวกับด่าน F-05 ของ recordPayment) ◂
  //   slim (โปรไฟล์ผู้ติดต่อ — คิดแถวเอง ไม่ใช้คอลัมน์นี้) ข้าม · ใบที่ชำระครบแล้วไม่ต้องหัก (ค้าง = 0 อยู่แล้ว)
  const liveIv = input.slim ? [] : rows.filter((r) => r.docType === "INVOICE" && r.status !== "DRAFT" && r.status !== "VOIDED" && r.status !== "CANCELLED" && r.grandTotal > r.paidTotal).map((r) => r.id);
  const cnBy = liveIv.length > 0 ? await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, liveIv) : new Map<string, number>();

  return {
    rows: rows.map((r) => ({ ...r, creditNoteTotal: cnBy.get(r.id) ?? 0 })),
    total,
    page,
    pageSize,
    pageCount: Math.max(Math.ceil(total / pageSize), 1),
    tabCounts,
  };
}

// ─── WO 1.1: ตัวนับต่อ "แท็บของหน้ารายการ V2" (LIST_TABS ของ list-tabs.ts) ───────────────────
// ต่างจาก tabCounts ใน ListDocumentsPage (คีย์ = AccountDocStatus ดิบ) — ฟังก์ชันนี้คืนตัวนับ
// "ต่อคีย์แท็บ" ตรง ๆ (เช่น "awaiting"→12, "partial"→2) พร้อมตัด/รวมพ้นกำหนดตาม excludeOverdue ของ
// แต่ละแท็บให้เอง — ใช้ได้ทั้งฝั่งรายรับ (service.ts) และฝั่งรายจ่าย (expense.ts, docType ต่างกันแต่โมเดลเดียวกัน)
// 3 query รวม (groupBy ดิบ + groupBy พ้นกำหนด + count พ้นกำหนดรวม) ไม่ใช่ 1 query ต่อแท็บ (กันงบ query บวม)
export async function computeListTabCounts(
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  tabs: { key: string; filter: { status: DocStatusFilter; excludeOverdue?: boolean; excludeDepositSettled?: boolean; writtenOff?: "only" | "exclude" } }[],
  extra?: { q?: string; contactId?: string; from?: Date | string; to?: Date | string },
): Promise<Record<string, number>> {
  const now = accountNow();
  const from = parseDay(extra?.from, false);
  const to = parseDay(extra?.to, true);
  const q = clampSearch(extra?.q);
  const base: Prisma.AccountDocumentWhereInput = {
    tenantId,
    systemId,
    docType,
    ...(extra?.contactId ? { contactId: extra.contactId } : {}),
    ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(q
      ? {
          OR: [
            { docNo: ciContains(q) },
            { contact: { is: { name: ciContains(q) } } },
          ],
        }
      : {}),
  };
  // WO 9.3: เดิมมี 3 คำสั่ง — คำสั่งที่ 3 คือ count() ของ "พ้นกำหนดทั้งหมด" ซึ่งเป็น **ตัวกรองเดียวกันเป๊ะ**
  // กับ groupBy ตัวที่ 2 ⇒ ผลรวมของ groupBy ตัวที่ 2 = ค่าเดียวกัน (groupBy ครอบทุก status ไม่มี take/skip)
  // ตัดทิ้ง 1 query ต่อการโหลดหน้ารายการทุกหน้า โดยตัวเลขไม่เปลี่ยน
  // ACC T3 merge ▸ แท็บ "หักมัดจำครบแล้ว" ไม่นับใบที่คืน/ริบ — ไม่เพิ่ม query: groupBy ตัวที่ 2 รวมชุด DEDUCTED+depositOutcome ไปด้วย
  //   (overdueWhere ไม่มีสถานะ DEDUCTED ⇒ กลุ่ม DEDUCTED ของตัวที่ 2 = ใบที่คืน/ริบล้วน ๆ แยกออกจากพ้นกำหนดได้ตรง) ◂
  const withSettled = tabs.some((t) => t.filter.excludeDepositSettled);
  // ACC 19 พ.ย. ▸ ใบตัดหนี้สูญ (PAID) — ไม่เพิ่ม query: รวมเข้า groupBy ตัวที่ 2 แบบเดียวกับชุด DEDUCTED (overdueWhere ไม่มี PAID) ◂
  const withWrittenOff = tabs.some((t) => t.filter.writtenOff);
  const extraSets = [...(withSettled ? [depositSettledWhere()] : []), ...(withWrittenOff ? [writtenOffWhere()] : [])];
  const [rawGroup, overdueGroup] = await Promise.all([
    prisma.accountDocument.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    prisma.accountDocument.groupBy({
      by: ["status"],
      where: { AND: [base, extraSets.length ? { OR: [overdueWhere(now), ...extraSets] } : overdueWhere(now)] },
      _count: { _all: true },
    }),
  ]);
  const raw = new Map(rawGroup.map((g) => [g.status, g._count._all]));
  const settledDeducted = withSettled ? (overdueGroup.find((g) => g.status === "DEDUCTED")?._count._all ?? 0) : 0;
  const writtenOffPaid = withWrittenOff ? (overdueGroup.find((g) => g.status === "PAID")?._count._all ?? 0) : 0;
  const overdueGroupOnly = overdueGroup.filter((g) => !(withSettled && g.status === "DEDUCTED") && !(withWrittenOff && g.status === "PAID"));
  const overdueByStatus = new Map(overdueGroupOnly.map((g) => [g.status, g._count._all]));
  const all = rawGroup.reduce((s, g) => s + g._count._all, 0);
  const overdueTotal = overdueGroupOnly.reduce((s, g) => s + g._count._all, 0);

  const out: Record<string, number> = {};
  for (const t of tabs) {
    const f = t.filter;
    if (f.status === "ALL") {
      out[t.key] = all;
      continue;
    }
    if (f.status === "OVERDUE") {
      out[t.key] = overdueTotal;
      continue;
    }
    const statuses = Array.isArray(f.status) ? f.status : [f.status];
    if (f.writtenOff === "only") {
      out[t.key] = statuses.includes("PAID") ? writtenOffPaid : 0;
      continue;
    }
    out[t.key] =
      statuses.reduce((n, s) => n + (raw.get(s) ?? 0) - (f.excludeOverdue ? (overdueByStatus.get(s) ?? 0) : 0), 0) -
      (f.excludeDepositSettled && statuses.includes("DEDUCTED") ? settledDeducted : 0) -
      (f.writtenOff === "exclude" && statuses.includes("PAID") ? writtenOffPaid : 0);
  }
  return out;
}

// ─── WO 1.1 (มือถือ f13): ยอดค้าง (รับ/จ่าย) ของ "AWAITING_PAYMENT" ∪ "PARTIAL" ภายใต้ตัวกรองปัจจุบัน ───
// (รวมพ้นกำหนดด้วย — ต่างจากแท็บ "รอชำระ"/"ชำระบางส่วน" ของหน้ารายการที่ตัดพ้นกำหนดออกไปเข้าแท็บของตัวเอง)
// นิยามเดียวกับ `overviewStats().receivable` (ทั้งชุด AWAITING_PAYMENT+PARTIAL) แต่ผูกกับตัวกรอง (วันที่/ผู้ติดต่อ/ค้นหา)
// ของหน้ารายการแทนที่จะเป็นยอดรวมทั้งระบบ — ใช้แสดงบรรทัดสรุปใต้ h1 บนมือถือ "N ใบ · ค้างรับ/ค้างจ่าย ฿…"
export async function sumOutstandingForFilter(
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  extra?: { q?: string; contactId?: string; from?: Date | string; to?: Date | string },
): Promise<number> {
  const from = parseDay(extra?.from, false);
  const to = parseDay(extra?.to, true);
  const q = clampSearch(extra?.q);
  const where: Prisma.AccountDocumentWhereInput = {
    tenantId,
    systemId,
    docType,
    status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
    ...(extra?.contactId ? { contactId: extra.contactId } : {}),
    ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(q
      ? {
          OR: [
            { docNo: ciContains(q) },
            { contact: { is: { name: ciContains(q) } } },
          ],
        }
      : {}),
  };
  // audit 1214 R4 ▸ ใบแจ้งหนี้: หักใบลดหนี้ที่ยังมีผลของครอบครัวต่อใบ (นิยามเดียวกับคอลัมน์ "ค้างชำระ" ต่อแถว — docOutstandingOf) · ชนิดอื่นคงเดิม ◂
  if (docType === "INVOICE") {
    const rows = await prisma.accountDocument.findMany({ where, select: { id: true, status: true, grandTotal: true, paidTotal: true } });
    const cn = rows.length ? await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, rows.map((r) => r.id)) : new Map<string, number>();
    return rows.reduce((t, r) => t + docOutstandingOf({ ...r, creditNoteTotal: cn.get(r.id) ?? 0 }), 0);
  }
  const agg = await prisma.accountDocument.aggregate({ where, _sum: { grandTotal: true, paidTotal: true } });
  return Math.max((agg._sum.grandTotal ?? 0) - (agg._sum.paidTotal ?? 0), 0);
}

// แมป tab key ของ flyout เมนูบัญชี V2 → สถานะจริง (หรือ "overdue" = derived) ต่อ docType
// อ้างตาม DESIGN-SPEC-V2.md §3 คอลัมน์ "flyout" (3–4 รายการต่อชนิด ไม่ใช่ "แท็บ" เต็มชุดของหน้ารายการ)
// ⚠️ สถานะที่ไม่ใช่ "overdue" ทุกตัว = นับแบบ **ไม่รวมพ้นกำหนด** (excludeOverdue เหมือน tabsFor() ของหน้ารายการจริง)
//    เช่น IV "รอชำระ" = AWAITING_PAYMENT ล้วน ๆ ที่ยังไม่เลยกำหนด (ไม่รวม PARTIAL — PARTIAL มีแท็บของตัวเองในหน้ารายการ
//    แต่ SPEC ไม่ได้เอาขึ้น flyout) — เคยรวม PARTIAL มาด้วยและไม่ตัดพ้นกำหนดออกมาก่อน ทำให้ตัวเลขเพี้ยน (12+2+4=18
//    ทั้งที่ควรได้ 12 ตรงกับ tabCounts ของหน้ารายการจริง) แก้แล้วใน accountFlyoutCounts() ด้านล่าง
// WO 1.1: ย้ายไปประกาศที่ src/lib/modules/account/list-tabs.ts (แหล่งเดียวร่วมกับ LIST_TABS ของหน้ารายการ V2 —
// กันตัวนับ flyout กับแท็บของหน้ารายการเพี้ยนออกจากกัน) — import กลับมาใช้ตรงนี้เฉย ๆ

/**
 * ตัวนับสำหรับ flyout เมนูบัญชี V2 (AccountTabBar ระดับ 2) — g18 mockup โชว์ตัวเลขข้างสถานะ
 * (รอชำระ 12 · ชำระแล้ว 29 · พ้นกำหนด 4 · ดูทั้งหมด 51) — คีย์ผลลัพธ์ = `${docType}:${tabKey}` และ `${docType}:all`
 * ตั้งใจให้เป็น **2 query รวมทุก docType** (ไม่ใช่ต่อชนิดเอกสาร) กันงบ query ของหน้าที่แถบเมนูติดอยู่ทุกหน้าบวม
 * (ใช้ groupBy + overdueWhere เดียวกับ `listDocumentsPaged`/`tabsFor()` — ทั้งสอง query group by (docType,status)
 * เหมือนกัน เพื่อหักจำนวน "พ้นกำหนด" ออกจากสถานะดิบได้ต่อสถานะจริง ไม่ใช่แค่ต่อ docType — ถ้าหักแค่ต่อ docType
 * จะไม่รู้ว่าพ้นกำหนดกี่ใบเป็น AWAITING_PAYMENT กี่ใบเป็น PARTIAL แล้วหักผิดสถานะ)
 */
export async function accountFlyoutCounts(
  tenantId: string,
  systemId: string,
): Promise<Record<string, number>> {
  const now = accountNow();
  const [byStatus, overdueByStatus] = await Promise.all([
    prisma.accountDocument.groupBy({
      by: ["docType", "status"],
      where: { tenantId, systemId },
      _count: { _all: true },
    }),
    // ACC 19 พ.ย. ▸ + ใบตัดหนี้สูญ (PAID) ในชุดเดียวกัน — overdueWhere ไม่มี PAID ⇒ แถว PAID ของ groupBy นี้ = ใบตัดหนี้สูญล้วน
    //   ⇒ "ชำระแล้ว" (nonOverdueSum ของ PAID) ไม่นับใบตัดหนี้สูญโดยไม่เพิ่ม query · ตัวนับพ้นกำหนดข้ามแถว PAID ◂
    prisma.accountDocument.groupBy({
      by: ["docType", "status"],
      where: { tenantId, systemId, OR: [overdueWhere(now), writtenOffWhere()] },
      _count: { _all: true },
    }),
  ]);

  const rawCount = new Map<string, number>(); // key = `${docType}:${status}`
  const totalByType = new Map<string, number>();
  for (const g of byStatus) {
    rawCount.set(`${g.docType}:${g.status}`, g._count._all);
    totalByType.set(g.docType, (totalByType.get(g.docType) ?? 0) + g._count._all);
  }
  const overdueCount = new Map<string, number>(); // key = `${docType}:${status}`
  const overdueByType = new Map<string, number>();
  for (const g of overdueByStatus) {
    overdueCount.set(`${g.docType}:${g.status}`, g._count._all);
    if (g.status === "PAID") continue; // ใบตัดหนี้สูญ — ไม่ใช่พ้นกำหนด
    overdueByType.set(g.docType, (overdueByType.get(g.docType) ?? 0) + g._count._all);
  }
  // นับสถานะ "ไม่รวมพ้นกำหนด" — เท่ากับ filter { status: sel, excludeOverdue: true } ของ listDocumentsPaged เป๊ะ
  const nonOverdueSum = (docType: string, statuses: AccountDocStatus[]) =>
    statuses.reduce((s, st) => {
      const key = `${docType}:${st}`;
      return s + ((rawCount.get(key) ?? 0) - (overdueCount.get(key) ?? 0));
    }, 0);

  const out: Record<string, number> = {};
  for (const [docType, tabs] of Object.entries(NAV_FLYOUT_TABS)) {
    out[`${docType}:all`] = totalByType.get(docType) ?? 0;
    for (const [tabKey, sel] of Object.entries(tabs)) {
      out[`${docType}:${tabKey}`] =
        sel === "overdue" ? overdueByType.get(docType) ?? 0 : nonOverdueSum(docType, sel);
    }
  }
  return out;
}

export function getDocument(tenantId: string, systemId: string, id: string) {
  return prisma.accountDocument.findFirst({
    where: { id, tenantId, systemId },
    include: {
      // WO 8.1: เทมเพลตพิมพ์ "มีรูปสินค้า"/คอลัมน์รหัสสินค้า (§9.2) ต้องใช้ sku+imageUrl ของสินค้าที่ผูกไว้
      // เลือกมาแค่ 2 ช่อง (ไม่ใช่ทั้งแถว) — ไม่กระทบผู้เรียกเดิมและไม่ลากข้อมูลเกินจำเป็น
      lines: {
        orderBy: { sortOrder: "asc" },
        include: { product: { select: { sku: true, imageUrl: true } } },
      },
      payments: { where: { voidedAt: null }, orderBy: { paidAt: "asc" } },
      contact: true,
      relationsFrom: { include: { to: true } },
      relationsTo: { include: { from: true } },
    },
  });
}

/**
 * ACC T1.2 ▸ ชนิดบรรทัดที่ resolve แล้ว (ลำดับ: ค่าที่ส่งมา → ชนิดสินค้าในทะเบียน → ชนิดเริ่มของใบ) — ทุกทางสร้างบรรทัดใช้ตัวนี้
 */
export async function lineKindsFor(
  db: Prisma.TransactionClient | typeof prisma,
  systemId: string,
  lines: readonly { productId?: string | null; lineKind?: AccountLineKind | string | null }[],
  docTiming: AccountVatTiming | string | null | undefined,
): Promise<AccountLineKind[]> {
  const pids = [...new Set(lines.map((l) => l.productId).filter((x): x is string => !!x))];
  const types = new Map<string, string>();
  if (pids.length > 0) {
    for (const p of await db.accountProduct.findMany({ where: { systemId, id: { in: pids } }, select: { id: true, type: true } })) types.set(p.id, p.type);
  }
  return lines.map((l) => resolveLineKind(l.lineKind ?? null, l.productId ? types.get(l.productId) : null, docTiming));
}

/**
 * T0.4b ▸ "คิด VAT ได้ไหม" ของเอกสารใบหนึ่ง — สมุดไม่จด VAT = ไม่คิด ยกเว้นใบกำกับภาษีที่ร้านสร้างเอง
 *   (เจ้าของตัดสิน 13 พ.ย.: ไม่บังคับเปลี่ยนเป็นไม่มี VAT · คำเตือน TAX_INVOICE_NOT_VAT_REGISTERED บอกยอดแทน) ◂
 */
export function vatRegisteredForDoc(vatRegistered: boolean, docType: AccountDocType): boolean {
  return vatRegistered || docType === "TAX_INVOICE";
}

/**
 * TAXOPT F2 ▸ วิธีปัด VAT ของร่างที่กำลังบันทึก: ใบลด/เพิ่มหนี้ที่อ้างเอกสารต้นทาง = วิธีของใบต้นทาง
 *   (ลดเต็มใบต้องได้ยอดเท่าใบเดิมพอดีไม่ว่าสมุดตั้งแบบไหน) · อื่น ๆ = ค่าปัจจุบันของสมุด
 *   ใบที่ออกแล้วไม่ผ่านทางนี้ (ไม่คิดยอดใหม่) ⇒ ใช้สำเนาของตัวเองตลอด ◂
 */
export async function draftVatRoundingFor(
  db: Pick<Prisma.TransactionClient, "accountDocument">,
  systemId: string,
  doc: { docType: AccountDocType | string; sourceDocId?: string | null },
  bookRounding: VatRounding,
): Promise<VatRounding> {
  // TAXOPT-REVIEW ข้อ 10 (มติผู้คุม) ▸ ปัดต่อเอกสารใช้กับเอกสารฝั่งขาย (OUT) เท่านั้น — ฝั่งซื้อ/ค่าใช้จ่าย/ใบที่รับมา คิดต่อบรรทัดเสมอ
  //   เพราะภาษีซื้อต้องตรงใบกำกับของผู้ขาย (CVI §17) ⇒ สำเนาบนใบฝั่งซื้อ = LINE · ตัวเลขเท่าเดิมทุกไบต์ ◂
  if (!vatRoundingAppliesTo(doc.docType)) return "LINE";
  const adjust = doc.docType === "CREDIT_NOTE" || doc.docType === "DEBIT_NOTE" || doc.docType === "CREDIT_NOTE_RECEIVED" || doc.docType === "DEBIT_NOTE_RECEIVED";
  if (adjust && doc.sourceDocId) {
    const src = await db.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { vatRounding: true } });
    if (src) return vatRoundingOf(src.vatRounding);
  }
  return bookRounding;
}

/** TAXOPT F2 ▸ วิธีปัดที่ฟอร์มใช้พรีวิว (ตัวเดียวกับที่ server ใช้ตอนบันทึกร่าง) — หน้าฟอร์มไม่ import prisma ◂ */
export async function editorVatRounding(systemId: string, docType: AccountDocType, sourceDocId: string | null, bookRounding: VatRounding): Promise<VatRounding> {
  return draftVatRoundingFor(prisma, systemId, { docType, sourceDocId }, bookRounding);
}

async function recomputeAndSave(
  tx: Prisma.TransactionClient,
  documentId: string,
  vatMode: AccountVatMode,
  discountAmount: number,
  depositDeducted: number,
  vatRegistered: boolean,
  vatRateBp: number,
  vatRounding: VatRounding,
) {
  const lines = await tx.accountDocumentLine.findMany({ where: { documentId } });
  const totals = computeTotals({
    lines: lines.map((l) => ({
      description: l.description,
      qty: Number(l.qty),
      unitPrice: l.unitPrice,
      discount: l.discount,
      vatRateBp: l.vatRateBp,
    })),
    discountAmount,
    depositDeducted,
    vatMode,
    vatRegistered,
    vatRateBp,
    vatRounding,
  });
  await tx.accountDocument.update({
    where: { id: documentId },
    data: { subTotal: totals.subTotal, vatAmount: totals.vatAmount, grandTotal: totals.grandTotal, vatRounding },
  });
  return totals;
}

// ยอดมัดจำคงเหลือให้หัก (gross) = grandTotal − Σ DEPOSIT_APPLY ที่ผูกกับใบแจ้งหนี้ที่ยังไม่ถูกยกเลิก
async function depositAvailable(
  tx: Prisma.TransactionClient,
  systemId: string,
  depositId: string,
  excludeInvoiceId?: string,
): Promise<number> {
  const dep = await tx.accountDocument.findFirst({
    where: { id: depositId, systemId },
    select: { grandTotal: true },
  });
  if (!dep) return 0;
  const applies = await tx.accountDocumentRelation.findMany({
    where: { systemId, fromId: depositId, type: "DEPOSIT_APPLY" },
    include: { to: { select: { id: true, status: true } } },
  });
  let used = 0;
  for (const r of applies) {
    if (excludeInvoiceId && r.toId === excludeInvoiceId) continue;
    if (r.to.status === "VOIDED" || r.to.status === "CANCELLED") continue;
    used += r.amount ?? 0;
  }
  return Math.max(0, dep.grandTotal - used);
}

// ยอดที่ยังลดหนี้ได้ของเอกสารเดิม (CN cap) = grandTotal ต้นทาง − Σ ใบลดหนี้ที่ออกแล้วอ้างต้นทางนี้
// WO 1.6: export ให้ DocEditorPage เรียกอ่านอย่างเดียว (ส่ง `prisma` แทน `tx` ได้ — โครงสร้างเข้ากันได้)
// สำหรับแสดง "cap-line" ก่อนอนุมัติ — ค่าจริงยังถูกตรวจซ้ำใน issueDocument ตอนอนุมัติเสมอ
/**
 * TAXOPT-REVIEW ข้อ 11 ▸ ตัด VAT ของใบลดหนี้ (โหมดปัดต่อเอกสาร) ไม่ให้ Σ VAT ใบลดหนี้ของใบเดิมเกิน VAT ของใบเดิม — แก้หัวเอกสารของ `doc` ในที่
 *   (ใบสุดท้ายรับส่วนต่าง · กำหนดได้แน่นอน: ลำดับการออก) · EXCLUDE: ยอดรวมลดเท่าส่วนที่ตัด · INCLUDE: ยอดรวมเท่าเดิม ฐานเพิ่ม ◂
 */
async function capCreditNoteVatInTx(
  tx: Prisma.TransactionClient,
  systemId: string,
  doc: { id: string; sourceDocId: string | null; vatMode: AccountVatMode; vatAmount: number; grandTotal: number; subTotal: number },
): Promise<void> {
  if (!doc.sourceDocId) return;
  const src = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { vatAmount: true } });
  if (!src) return;
  const other = await tx.accountDocument.aggregate({
    where: { systemId, docType: "CREDIT_NOTE", sourceDocId: doc.sourceDocId, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] }, id: { not: doc.id } },
    _sum: { vatAmount: true },
  });
  const room = Math.max(0, src.vatAmount - (other._sum.vatAmount ?? 0));
  if (doc.vatAmount <= room) return;
  const cut = doc.vatAmount - room;
  const next = doc.vatMode === "INCLUDE"
    ? { vatAmount: room, grandTotal: doc.grandTotal, subTotal: doc.subTotal + cut }
    : { vatAmount: room, grandTotal: doc.grandTotal - cut, subTotal: doc.subTotal };
  await tx.accountDocument.update({ where: { id: doc.id }, data: next });
  Object.assign(doc, next);
}

export async function creditAvailable(
  tx: Prisma.TransactionClient,
  systemId: string,
  sourceDocId: string,
  excludeId?: string,
): Promise<number> {
  const src = await tx.accountDocument.findFirst({
    where: { id: sourceDocId, systemId },
    select: { grandTotal: true, paidTotal: true, docType: true },
  });
  if (!src) return 0;
  const priorCns = await tx.accountDocument.findMany({
    where: {
      systemId,
      docType: "CREDIT_NOTE",
      sourceDocId,
      status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { grandTotal: true },
  });
  const used = priorCns.reduce((s, c) => s + c.grandTotal, 0);
  // F-04: CN cap = ยอดคงเหลือค้างชำระจริง (grandTotal − ที่ชำระแล้ว − CN เดิม)
  // ACC T2.8 ▸ "ที่ชำระแล้ว" หักเฉพาะต้นทางที่เป็นหนี้ (ใบแจ้งหนี้) — ใบเสร็จขายสดมีรายการรับเงินเสมอแล้ว (paidTotal = ยอดใบ)
  //   ใบลดหนี้บนใบเสร็จ = ลดยอดขาย/คืนเงิน ⇒ เพดาน = ยอดใบ − ใบลดหนี้เดิม (กติกาเดียวกับ famCap ด้านล่าง) ◂
  const own = Math.max(0, src.grandTotal - (src.docType === "INVOICE" ? src.paidTotal : 0) - used);
  // CRM C5.4-C ▸ (hunt F4) เพดานของ "ครอบครัวใบแจ้งหนี้": ใบลดหนี้ทุกใบบนใบแจ้งหนี้ + ใบเสร็จ/ใบกำกับที่แปลงจากมัน รวมกันไม่เกินยอดขาย
  //   (ต้นทาง = ใบแจ้งหนี้เอง ⇒ ไม่เกินหนี้คงค้าง F-04 · ต้นทาง = ใบเสร็จ/ใบกำกับ ⇒ ลดหนี้/คืนเงินได้ไม่เกินยอดขายที่เหลือ)
  //   ผู้เรียกที่ตัดสินจริง (issueDocument) ถือล็อกแถวใบแจ้งหนี้อยู่ · หน้าจอเรียกแบบอ่านอย่างเดียว ◂
  // round 6 · F5: รากขายสด (ใบเสร็จ/ใบกำกับที่ไม่ได้แปลงจากอะไร) ก็เป็นครอบครัว — ใบลดหนี้บนใบเสร็จ + ใบกำกับของมันรวมกันไม่เกินยอดขาย
  const root = await familyRootOfInTx(tx, systemId, sourceDocId);
  if (!root) return own;
  const fam = await familyCreditInTx(tx, systemId, root.id, excludeId);
  const famCap = Math.max(0, root.grandTotal - (root.docType === "INVOICE" && root.id === sourceDocId ? root.paidTotal : 0) - fam.grand);
  return Math.min(own, famCap);
}

// ═══ CRM C5.4-C ▸ (hunt F1/F4) "ครอบครัวใบแจ้งหนี้" — ใบลดหนี้อ้างใบแจ้งหนี้ หรือใบเสร็จ/ใบกำกับที่แปลงจากมัน (ไทย: ใบลดหนี้อ้างใบกำกับภาษีได้)
//   หนี้จริงของใบแจ้งหนี้ = grand − paid − Σ ใบลดหนี้ที่ยังมีผลของ **ทั้งครอบครัว** — ทุกทาง (รับชำระ · สถานะ · ยอดค้างพอร์ทัล/ลิงก์/แผงรับชำระ ·
//   เพดานใบลดหนี้ · สมุดของ CRM · อัตราคอมมิชชัน · มูลค่าที่ชนะ) ใช้ตัวช่วยชุดนี้ชุดเดียว ═══
const CREDIT_TYPES = ["CREDIT_NOTE", "DEBIT_NOTE"] as const;
const LIVE_NOT = ["DRAFT", "VOIDED", "CANCELLED"] as const;

/** id ของเอกสาร + ลูกหลานที่แปลงจากมัน (≤ 3 ชั้น · ไม่รวมใบลด/เพิ่มหนี้) — ใบแจ้งหนี้ → ใบเสร็จ → ใบกำกับ · ใบเสนอราคา → ใบแจ้งหนี้ → … */
export async function docFamilyIds(db: Prisma.TransactionClient, systemId: string, rootId: string): Promise<string[]> {
  const out = [rootId];
  let layer = [rootId];
  for (let depth = 0; depth < 3 && layer.length > 0; depth += 1) {
    const kids = await db.accountDocument.findMany({ where: { systemId, sourceDocId: { in: layer }, docType: { notIn: [...CREDIT_TYPES] } }, select: { id: true }, take: 500 });
    layer = kids.map((k) => k.id).filter((id) => !out.includes(id));
    out.push(...layer);
  }
  return out;
}

/** Σ ใบลดหนี้ที่ยังมีผลของครอบครัว (ยอดรวม VAT + ก่อน VAT) — `excludeId` = ใบที่กำลังออก (ไม่นับตัวเอง) */
async function familyCreditInTx(db: Prisma.TransactionClient, systemId: string, rootId: string, excludeId?: string): Promise<{ grand: number; net: number }> {
  const ids = await docFamilyIds(db, systemId, rootId);
  const agg = await db.accountDocument.aggregate({
    where: { systemId, docType: "CREDIT_NOTE", sourceDocId: { in: ids }, status: { notIn: [...LIVE_NOT] }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    _sum: { grandTotal: true, subTotal: true, discountAmount: true },
  });
  return { grand: agg._sum.grandTotal ?? 0, net: Math.max(0, (agg._sum.subTotal ?? 0) - (agg._sum.discountAmount ?? 0)) };
}

/** ใบแจ้งหนี้ "เจ้าของหนี้" ของเอกสาร: ตัวมันเอง (INVOICE) หรือเดินขึ้นจากใบเสร็จ/ใบกำกับ ≤ 3 ทอด · ไม่ใช่ครอบครัวใบแจ้งหนี้ = null */
async function invoiceOfDocInTx(db: Prisma.TransactionClient, systemId: string, docId: string): Promise<{ id: string; grandTotal: number; paidTotal: number } | null> {
  const root = await familyRootOfInTx(db, systemId, docId);
  return root && root.docType === "INVOICE" ? root : null;
}

type FamilyRoot = { id: string; docType: string; grandTotal: number; paidTotal: number };
/**
 * CRM C5.4-C ▸ (round 6 · F5) "รากของครอบครัว" ของเอกสารฝั่งขาย: ใบแจ้งหนี้ หรือ **ใบเสร็จ/ใบกำกับขายสดที่ไม่ได้แปลงจากอะไร** (ใบบนสุดของสาย)
 *   เดินขึ้นจากใบเสร็จ/ใบกำกับ ≤ 3 ทอด · สายที่ไปจบที่ชนิดอื่น (ใบรับมัดจำ ฯลฯ) = null ◂
 */
async function familyRootOfInTx(db: Prisma.TransactionClient, systemId: string, docId: string): Promise<FamilyRoot | null> {
  let cur: string | null = docId;
  for (let hop = 0; hop < 4 && cur; hop += 1) {
    const d: (FamilyRoot & { sourceDocId: string | null }) | null = await db.accountDocument.findFirst({
      where: { id: cur, systemId }, select: { id: true, docType: true, sourceDocId: true, grandTotal: true, paidTotal: true },
    });
    if (!d) return null;
    if (d.docType === "INVOICE") return { id: d.id, docType: d.docType, grandTotal: d.grandTotal, paidTotal: d.paidTotal };
    if (d.docType !== "RECEIPT" && d.docType !== "TAX_INVOICE") return null;
    if (!d.sourceDocId) return { id: d.id, docType: d.docType, grandTotal: d.grandTotal, paidTotal: d.paidTotal }; // ขายสด = รากเอง
    cur = d.sourceDocId;
  }
  return null;
}

/**
 * CRM C5.4-C ▸ (round 6 · F1/F2) ล็อก **ทั้งสายบรรพบุรุษ** ของต้นทางใบลดหนี้ (ต้นทาง → แม่ → … ≤ 4 ใบ) เรียงจากล่างขึ้นบนเสมอ
 *   — ออกใบลดหนี้ / ยกเลิกใบลดหนี้ ใช้ลำดับเดียวกัน · ยกเลิกเอกสาร (voidDocument) ล็อกแค่แถวตัวเอง ⇒ ไม่มีวงล็อก
 *   ผู้เรียกต้องตรวจสถานะของสาย (G2) **หลัง** ล็อกนี้ — อ่านก่อนล็อก = TOCTOU (ยกเลิกใบแจ้งหนี้พร้อมออกใบลดหนี้ ผ่านทั้งคู่) ◂
 */
async function lockCreditChainInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, sourceId: string): Promise<void> {
  const chain: string[] = [];
  let cur: string | null = sourceId;
  for (let hop = 0; hop < 4 && cur && !chain.includes(cur); hop += 1) {
    chain.push(cur);
    const d: { sourceDocId: string | null; docType: string } | null = await tx.accountDocument.findFirst({ where: { id: cur, tenantId, systemId }, select: { sourceDocId: true, docType: true } });
    if (!d || d.docType === "INVOICE") break;
    cur = d.sourceDocId;
  }
  for (const id of chain) await lockDocumentRow(tx, tenantId, systemId, id);
}

/**
 * CRM C5.4-C ▸ (hunt F1) แบบชุด: Σ ใบลดหนี้ที่ยังมีผลของครอบครัว ต่อใบแจ้งหนี้ (รายงานอายุหนี้ · แดชบอร์ด · พอร์ทัล · ภาพรวม)
 * ACC T2 (งบ query) ▸ เดิมไล่ลูกหลานทีละชั้น (≤ 3 ชั้น · คำสั่งละชั้น) + groupBy อีกคำสั่ง ⇒ ตอนนี้ **คำสั่งเดียว** (recursive CTE):
 *   ลูกหลาน = เอกสารที่ sourceDocId ชี้ขึ้นไป (ไม่ใช่ใบลด/เพิ่มหนี้) ลึก ≤ 3 ชั้น · เอกสารที่ถึงได้จากหลายราก → ยึดชั้นที่ตื้นที่สุด
 *   (เท่ากับ BFS เดิม: ใบที่เป็นรากเองไม่ถูกนับซ้ำเป็นลูกของรากอื่น) · ใบลดหนี้ที่ยังมีผลซึ่งอ้างใบใดในครอบครัว → รวมเข้าราก
 *   คำสั่ง raw ⇒ มิเตอร์นับ query ตามโมเดล (dashboard) ไม่เห็น — ผู้เรียกที่มีมิเตอร์ต้องบวก 1 เอง ◂
 */
export async function familyCreditByInvoice(db: Prisma.TransactionClient, systemId: string, invoiceIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (invoiceIds.length === 0) return out;
  const ids = [...new Set(invoiceIds)];
  const rows = await db.$queryRaw<{ root: string; total: bigint | number | null }[]>`
    WITH RECURSIVE fam(id, root, depth) AS (
      SELECT x, x, 0 FROM unnest(${ids}::text[]) AS x
      UNION
      SELECT d."id", f.root, f.depth + 1
        FROM "AccountDocument" d JOIN fam f ON d."sourceDocId" = f.id
       WHERE d."systemId" = ${systemId} AND f.depth < 3
         AND d."docType"::text <> ALL(${[...CREDIT_TYPES]}::text[])
    ), first_root AS (
      SELECT DISTINCT ON (id) id, root FROM fam ORDER BY id, depth
    )
    SELECT fr.root AS root, SUM(c."grandTotal") AS total
      FROM first_root fr JOIN "AccountDocument" c ON c."sourceDocId" = fr.id
     WHERE c."systemId" = ${systemId} AND c."docType"::text = 'CREDIT_NOTE'
       AND c."status"::text <> ALL(${[...LIVE_NOT]}::text[])
     GROUP BY fr.root`;
  for (const r of rows) out.set(r.root, (out.get(r.root) ?? 0) + Number(r.total ?? 0));
  return out;
}

/**
 * CRM C5.4-C ▸ (hunt F5 · G1 · G2) ตรวจสายอ้างอิงของใบลดหนี้ — คืนข้อความไทย (ออกไม่ได้) หรือ null (ออกได้)
 *   ต้นทาง/ทุกใบในสายต้องออกแล้วและยังมีผล (G2) · ชนิดที่อ้างได้ = ใบแจ้งหนี้ · ใบเสร็จ · ใบกำกับภาษี (F5)
 *   สายต้องจบที่ **ใบแจ้งหนี้** หรือใบเสร็จ/ใบกำกับที่ไม่ได้แปลงจากเอกสารอื่น (ขายสด) — สายที่ไปจบที่ใบรับมัดจำ (เช่นใบกำกับของมัดจำ) = ปฏิเสธ (G1):
 *   มัดจำมีกติกาหักในใบแจ้งหนี้ของมันเอง ใบลดหนี้บนมัดจำทำให้ยอดหักมัดจำ/ลูกหนี้/CRM ไม่ตรงกัน ⇒ ให้ลดหนี้ที่ใบแจ้งหนี้ที่หักมัดจำแล้วแทน ◂
 */
async function creditSourceProblemInTx(db: Prisma.TransactionClient, systemId: string, sourceId: string): Promise<string | null> {
  let cur: string | null = sourceId;
  for (let hop = 0; hop < 4 && cur; hop += 1) {
    const d: { docType: string; status: string; sourceDocId: string | null } | null = await db.accountDocument.findFirst({ where: { id: cur, systemId }, select: { docType: true, status: true, sourceDocId: true } });
    if (!d) return "ไม่พบเอกสารอ้างอิงของใบลดหนี้ในสมุดเล่มนี้ — เลือกเอกสารอ้างอิงใหม่";
    if ((LIVE_NOT as readonly string[]).includes(d.status))
      return hop === 0
        ? "เอกสารอ้างอิงของใบลดหนี้ยังเป็นร่างหรือถูกยกเลิกแล้ว — เลือกเอกสารที่ออกแล้วและยังมีผล"
        : "ใบแจ้งหนี้ต้นทางของเอกสารอ้างอิงถูกยกเลิกแล้ว — ออกใบลดหนี้อ้างเอกสารนี้ไม่ได้";
    if (d.docType === "INVOICE") return null;
    if (d.docType === "DEPOSIT_RECEIPT")
      return "ยังออกใบลดหนี้ของเงินมัดจำไม่ได้ — ให้ออกใบลดหนี้อ้างใบแจ้งหนี้ที่หักมัดจำแล้ว (หรือยกเลิกใบรับมัดจำหากยังไม่ถูกหัก)";
    if (d.docType !== "RECEIPT" && d.docType !== "TAX_INVOICE")
      return "ใบลดหนี้ต้องอ้างอิงใบแจ้งหนี้ ใบเสร็จรับเงิน หรือใบกำกับภาษี — เลือกเอกสารอ้างอิงใหม่";
    if (!d.sourceDocId) return null; // ใบเสร็จ/ใบกำกับขายสด (ไม่ได้แปลงจากเอกสารอื่น) = เพดานของตัวเอง
    cur = d.sourceDocId;
  }
  return null;
}

/** CRM C5.4-C ▸ facade: เอกสารที่ "ถือเงิน" ของใบลดหนี้ที่อ้าง `docId` — ใบแจ้งหนี้ของครอบครัว หรือเอกสารนั้นเอง (ไม่ใช่ครอบครัวใบแจ้งหนี้) ◂ */
export async function creditMoneyDocOf(tenantId: string, docId: string): Promise<string | null> {
  if (!tenantId || !docId) return null;
  const d = await prisma.accountDocument.findFirst({ where: { id: docId, tenantId }, select: { systemId: true } });
  if (!d) return null;
  return (await familyRootOfInTx(prisma as unknown as Prisma.TransactionClient, d.systemId, docId))?.id ?? docId; // round 6 · F5: รากขายสดด้วย
}

/** WO 1.6 — เวอร์ชันไม่ต้องมี tx (นอก transaction) ให้ DocEditorPage เรียกแสดง "cap-line" ได้โดยไม่ต้อง import prisma เอง (F5) */
export function creditAvailableNow(systemId: string, sourceDocId: string, excludeId?: string): Promise<number> {
  return creditAvailable(prisma, systemId, sourceDocId, excludeId);
}

// ใบมัดจำที่ยังหักได้ของผู้ติดต่อ (สำหรับ picker หักมัดจำในใบแจ้งหนี้)
export async function listDeductibleDeposits(
  tenantId: string,
  systemId: string,
  contactId: string,
  /** WO 1.4: เอกสารที่กำลังแก้อยู่ — ยอดที่ "ใบนี้" หักไว้ไม่นับเป็นยอดที่ถูกใช้ไปแล้ว
   *  (ไม่งั้นเปิดร่างเดิมมาแก้ ยอดคงเหลือจะโชว์ 0 ทั้งที่หักใบนี้เอง) */
  excludeDocId?: string,
): Promise<{ id: string; docNo: string | null; issueDate: Date; available: number; appliedHere: number }[]> {
  const deposits = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT", contactId },
    select: { id: true, docNo: true, issueDate: true, grandTotal: true },
    orderBy: { issueDate: "asc" },
  });
  const out: { id: string; docNo: string | null; issueDate: Date; available: number; appliedHere: number }[] = [];
  for (const d of deposits) {
    const applies = await prisma.accountDocumentRelation.findMany({
      where: { systemId, fromId: d.id, type: "DEPOSIT_APPLY" },
      include: { to: { select: { id: true, status: true } } },
    });
    let used = 0;
    let appliedHere = 0;
    for (const r of applies) {
      if (r.to.status === "VOIDED" || r.to.status === "CANCELLED") continue;
      if (excludeDocId && r.toId === excludeDocId) {
        appliedHere += r.amount ?? 0;
        continue;
      }
      used += r.amount ?? 0;
    }
    const available = Math.max(0, d.grandTotal - used);
    if (available > 0) out.push({ id: d.id, docNo: d.docNo, issueDate: d.issueDate, available, appliedHere });
  }
  return out;
}

/** ชนิดเอกสารฝั่งขายที่หักเงินมัดจำได้ (§5.2 D) */
const DEPOSIT_DEDUCTIBLE_SALES: readonly AccountDocType[] = ["INVOICE", "RECEIPT"];

export type DepositPick = { depositId: string; amountSatang: number };

/**
 * WO 1.4 §5.2 D — ตั้ง "หักเงินมัดจำ" ของร่างเอกสารขายใหม่ทั้งชุด (แทนของเดิมทั้งหมด)
 * ต่างจากของเดิม (`depositReceiptId` = 1 ใบเต็มยอด): เลือกได้หลายใบ · หักบางส่วนได้ (≤ ยอดคงเหลือ)
 *
 * 🔴 ทุกใบต้องเป็นของ **ผู้ติดต่อเดียวกัน** และอยู่สถานะ `AWAITING_DEDUCT` เท่านั้น
 * 🔴 ยอดหักรวมต้องไม่เกิน "ยอดก่อนหักมัดจำ" ของเอกสาร (ไม่งั้น grandTotal ติดลบ)
 */
export async function setDocDeposits(
  tenantId: string,
  systemId: string,
  docId: string,
  picks: DepositPick[],
): Promise<{ ok: true; depositDeducted: number; grandTotal: number } | { ok: false; reason: string }> {
  const settings = await getSettings(tenantId, systemId);
  try {
    const res = await prisma.$transaction(async (tx) => {
      const doc = await tx.accountDocument.findFirst({
        where: { id: docId, tenantId, systemId },
        include: { lines: true },
      });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.status !== "DRAFT") throw new Error("เอกสารที่ออกแล้วแก้การหักมัดจำไม่ได้");
      if (!DEPOSIT_DEDUCTIBLE_SALES.includes(doc.docType))
        throw new Error("เอกสารชนิดนี้หักเงินมัดจำไม่ได้");

      await tx.accountDocumentRelation.deleteMany({ where: { systemId, toId: docId, type: "DEPOSIT_APPLY" } });
      const rounding = await draftVatRoundingFor(tx, systemId, doc, settings.vatRounding); // TAXOPT F2 ◂

      // ยอดก่อนหักมัดจำ = คำนวณใหม่จากบรรทัดจริง (ไม่เชื่อ grandTotal ที่อาจหักมัดจำเดิมอยู่)
      const gross = computeTotals({
        lines: doc.lines.map((l) => ({
          description: l.description,
          qty: Number(l.qty),
          unitPrice: l.unitPrice,
          discount: l.discount,
          vatRateBp: l.vatRateBp,
        })),
        discountAmount: doc.discountAmount,
        depositDeducted: 0,
        vatMode: doc.vatMode,
        vatRegistered: settings.vatRegistered,
        vatRateBp: settings.vatRateBp,
        vatRounding: rounding,
      }).grandTotal;

      let total = 0;
      const seen = new Set<string>();
      for (const p of picks) {
        const amount = Math.round(p.amountSatang);
        if (amount <= 0) continue;
        if (seen.has(p.depositId)) throw new Error("เลือกใบมัดจำใบเดียวกันซ้ำ");
        seen.add(p.depositId);
        const dep = await tx.accountDocument.findFirst({
          where: { id: p.depositId, tenantId, systemId, docType: "DEPOSIT_RECEIPT" },
          select: { id: true, docNo: true, status: true, contactId: true },
        });
        if (!dep) throw new Error("ไม่พบใบรับเงินมัดจำที่เลือก");
        if (dep.status !== "AWAITING_DEDUCT") throw new Error("ใบมัดจำที่เลือกไม่พร้อมใช้ (ต้องอยู่สถานะรอหักมัดจำ)");
        if (dep.contactId !== doc.contactId) throw new Error("ใบมัดจำไม่ใช่ของผู้ติดต่อรายเดียวกัน");
        const avail = await depositAvailable(tx, systemId, dep.id, docId);
        if (amount > avail) throw new Error(`ยอดหักเกินยอดคงเหลือของใบมัดจำ ${dep.docNo ?? ""} (คงเหลือ ฿${baht(avail)})`);
        total += amount;
        await tx.accountDocumentRelation.create({
          data: { tenantId, systemId, fromId: dep.id, toId: docId, type: "DEPOSIT_APPLY", amount },
        });
      }
      if (total > gross) throw new Error("ยอดหักมัดจำรวมเกินยอดเอกสาร");

      await tx.accountDocument.update({ where: { id: docId }, data: { depositDeducted: total } });
      const totals = await recomputeAndSave(
        tx,
        docId,
        doc.vatMode,
        doc.discountAmount,
        total,
        settings.vatRegistered,
        settings.vatRateBp,
        rounding,
      );
      return { depositDeducted: total, grandTotal: totals.grandTotal };
    });
    return { ok: true, ...res };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกการหักมัดจำไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ (round 6 · F6) เอกสารอ้างอิง (`sourceDocId`) ที่ **สร้างตรง** ได้ — ครอบครัวใบแจ้งหนี้สร้างจากสายแปลงเท่านั้น:
 *   ใบแจ้งหนี้ → อ้างได้เฉพาะใบเสนอราคาของสมุดเล่มเดียวกัน · ใบเสร็จ/ใบกำกับ → ไม่มีเอกสารอ้างอิงตอนสร้างตรง (ต้อง "แปลง") ·
 *   ชนิดอื่น → เอกสารของสมุดเล่มนี้ (ใบลด/เพิ่มหนี้ตรวจสายเต็มตอนออก)
 *   เดิม REST/AI ส่ง sourceDocId อะไรก็ได้ ⇒ ใบแจ้งหนี้ B เข้าครอบครัวของ A (ใบลดหนี้ของ B ลดหนี้ของ A · A เก็บเงิน/ยกเลิกไม่ได้)
 *   ฝั่งซื้อ (createExpenseDoc) มีด่านของตัวเอง ไม่ผ่านที่นี่ · คืนข้อความไทย หรือ null ◂
 */
export async function sourceDocProblemFor(tenantId: string, systemId: string, docType: AccountDocType, sourceDocId: string | null | undefined): Promise<string | null> {
  if (!sourceDocId) return null;
  const src = await prisma.accountDocument.findFirst({ where: { id: sourceDocId, tenantId, systemId }, select: { docType: true } });
  if (!src) return "ไม่พบเอกสารอ้างอิงในสมุดบัญชีเล่มนี้ — เลือกเอกสารอ้างอิงใหม่";
  if (docType === "INVOICE")
    return src.docType === "QUOTATION" ? null : "ใบแจ้งหนี้อ้างอิงได้เฉพาะใบเสนอราคา — ถ้าต้องการออกจากเอกสารอื่น ให้ใช้การแปลงเอกสาร";
  // ใบเสร็จ/ใบกำกับที่มีเอกสารอ้างอิง = สมาชิกครอบครัวใบแจ้งหนี้ ⇒ เกิดได้จากการแปลงเท่านั้น (สร้างตรงพร้อม sourceDocId = แทรกเข้าครอบครัวคนอื่น)
  if (docType === "RECEIPT" || docType === "TAX_INVOICE")
    return "ใบเสร็จและใบกำกับภาษีที่มีเอกสารอ้างอิงต้องแปลงมาจากเอกสารต้นทาง — สร้างตรงพร้อมเอกสารอ้างอิงไม่ได้";
  // ชนิดอื่น (ใบลด/เพิ่มหนี้ — ตรวจสายเต็มตอนออก · ใบรับมัดจำ · ใบวางบิล ฯลฯ) เข้าครอบครัวเครดิตไม่ได้อยู่แล้ว (ใบลดหนี้อ้างได้เฉพาะใบแจ้งหนี้/ใบเสร็จ/ใบกำกับ) ⇒ คงเดิม
  return null;
}

export async function createDocument(input: {
  tenantId: string;
  systemId: string;
  docType: AccountDocType;
  contactId?: string | null;
  issueDate?: Date;
  dueDate?: Date | null;
  validUntil?: Date | null;
  vatMode?: AccountVatMode;
  vatTiming?: AccountVatTiming; // QC5-A1: จุดรับรู้ภาษี (ต่อใบ) — default จากตั้งค่ากิจการ
  discountAmount?: number;
  depositReceiptId?: string | null; // F2: ใบมัดจำที่จะหักในใบแจ้งหนี้นี้
  note?: string | null;
  adjustReason?: string | null;
  adjustReasonCode?: string | null; // ACC T2.3 ◂
  /** 🐞 WO 4.3: เดิมชนิดเป็น `LineInput[]` เฉย ๆ ⇒ `productId`/`accountId` ที่ฟอร์ม V2 ส่งมาถูกทิ้งเงียบ ๆ
   *  (บรรทัดเอกสารขายที่ทำด้วยมือไม่เคยผูกทะเบียนสินค้าเลย — รายงาน "ขายอะไรดี" เห็นแต่บิล POS
   *   และ "รายการจัดชุด" ตัดสต็อกส่วนประกอบไม่ได้) — รับเข้ามาและบันทึกจริงแล้ว */
  lines: (LineInput & { productId?: string | null; accountId?: string | null; lineKind?: AccountLineKind | null })[];
  createdById?: string | null;
  sourceDocId?: string | null;
  // ── WO 1.8 (นำเข้า CSV) · additive · optional — ไม่ส่ง = พฤติกรรมเดิมเป๊ะ (source MANUAL, tags []) ──
  source?: AccountDocSource;
  tags?: string[];
  /** กุญแจกันนำเข้าซ้ำ (refType="CSV_IMPORT" · refId=`${fileHash}:${rowKey}`) — ดู import-actions.ts */
  refType?: string | null;
  refId?: string | null;
  /** ACC T5.11 ▸ สาขาที่ออก (5 หลัก · ว่าง/สาขาตั้งต้น = null) ◂ */
  branchCode?: string | null;
}) {
  // CRM C5.4-C ▸ (round 6 · F6) ทุกทาง (ฟอร์ม · REST · AI · นำเข้า) ผ่านด่านเดียวกัน ◂
  const srcProblem = await sourceDocProblemFor(input.tenantId, input.systemId, input.docType, input.sourceDocId);
  if (srcProblem) throw new Error(srcProblem);
  await assertDocRefs(input.tenantId, input.systemId, input); // audit 1214 S2-A (R2 กลาง 2) ◂
  const settings = await getSettings(input.tenantId, input.systemId);
  // A3: ไม่จด VAT → บังคับ vatMode NONE (ไม่มีบรรทัด VAT)
  //   T0.4b (เจ้าของตัดสิน 13 พ.ย.): ยกเว้นใบกำกับภาษี — ร้านที่ยืนยันออกใบกำกับเองได้ใบตามโหมด VAT ที่ตั้ง (ระบบไม่เปลี่ยนเป็นไม่มี VAT ให้)
  //   คำเตือน TAX_INVOICE_NOT_VAT_REGISTERED บอกยอด VAT ของใบให้ร้านแก้โหมดเองถ้าไม่ได้ตั้งใจ
  const vatRegForDoc = vatRegisteredForDoc(settings.vatRegistered, input.docType);
  const vatMode: AccountVatMode = !vatRegForDoc
    ? "NONE"
    : input.vatMode ?? "EXCLUDE";
  // A1: จุดรับรู้ภาษี — ต่อใบ (form) หรือ default ตามประเภทกิจการ
  const vatTiming: AccountVatTiming = input.vatTiming ?? settings.taxPointBasis;
  const issueDate = input.issueDate ?? new Date();
  // §9.3 ล็อกข้อมูลก่อนวันที่ — ร่างก็ห้าม (ไม่งั้นผู้ใช้กรอกเสร็จแล้วค่อยเด้งตอนกดออกเอกสาร)
  assertNotLockedWith(settings.policy.lockBeforeDate, issueDate);

  // ACC T1.2 ▸ ชนิดบรรทัด สินค้า/บริการ (เลือกบนบรรทัด → ชนิดสินค้าในทะเบียน → ชนิดเริ่มของใบ)
  const kinds = await lineKindsFor(prisma, input.systemId, input.lines, vatTiming);
  return prisma.$transaction(async (tx) => {
    // F2: หักมัดจำ — เฉพาะใบแจ้งหนี้ + ใบมัดจำต้องเป็นของลูกค้าเดียวกันและยังหักได้
    let depositDeducted = 0;
    let depositReceiptId: string | null = null;
    if (input.docType === "INVOICE" && input.depositReceiptId) {
      const dep = await tx.accountDocument.findFirst({
        where: { id: input.depositReceiptId, systemId: input.systemId, docType: "DEPOSIT_RECEIPT" },
        select: { id: true, status: true, contactId: true },
      });
      if (dep && dep.status === "AWAITING_DEDUCT" && dep.contactId === (input.contactId ?? null)) {
        const avail = await depositAvailable(tx, input.systemId, dep.id);
        depositDeducted = avail;
        depositReceiptId = dep.id;
      }
    }

    const vatRounding = await draftVatRoundingFor(tx, input.systemId, { docType: input.docType, sourceDocId: input.sourceDocId }, settings.vatRounding); // TAXOPT F2 ◂
    const totals = computeTotals({
      lines: input.lines,
      discountAmount: input.discountAmount,
      depositDeducted,
      vatMode,
      vatRegistered: vatRegForDoc,
      vatRateBp: settings.vatRateBp,
      vatRounding,
    });

    const doc = await tx.accountDocument.create({
      data: {
        tenantId: input.tenantId,
        systemId: input.systemId,
        docType: input.docType,
        status: "DRAFT",
        direction: "OUT",
        issueDate,
        dueDate: input.dueDate ?? null,
        validUntil: input.validUntil ?? null,
        contactId: input.contactId ?? null,
        vatMode,
        vatTiming,
        taxPointBasis: vatTiming,
        vatRounding,
        discountAmount: input.discountAmount ?? 0,
        depositDeducted,
        subTotal: totals.subTotal,
        vatAmount: totals.vatAmount,
        grandTotal: totals.grandTotal,
        note: input.note ?? null,
        adjustReason: input.adjustReason ?? null,
        adjustReasonCode: adjustReasonOf(input.adjustReasonCode)?.code ?? null, // ACC T2.3 ◂
        ...(input.branchCode && /^\d{5}$/.test(input.branchCode.trim()) ? { branchCode: input.branchCode.trim() } : {}), // ACC T5.11 ◂
        sourceDocId: input.sourceDocId ?? null,
        createdById: input.createdById ?? null,
        source: input.source ?? "MANUAL",
        tags: input.tags ?? [],
        refType: input.refType ?? null,
        refId: input.refId ?? null,
        lines: {
          create: input.lines.map((l, i) => ({
            tenantId: input.tenantId,
            systemId: input.systemId,
            sortOrder: i,
            description: l.description,
            qty: l.qty,
            unitName: l.unitName ?? null,
            unitPrice: l.unitPrice,
            discount: l.discount ?? 0,
            vatRateBp: l.vatRateBp ?? settings.vatRateBp,
            amount: lineAmount(l),
            // 🐞 WO 4.3 — ผูกทะเบียนสินค้า/บัญชี GL ของบรรทัด (เดิมหล่นหาย ดูหมายเหตุที่ชนิดของ `lines`)
            productId: l.productId ?? null,
            accountId: l.accountId ?? null,
            lineKind: kinds[i],
          })),
        },
      },
    });
    if (depositReceiptId && depositDeducted > 0) {
      await tx.accountDocumentRelation.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          fromId: depositReceiptId,
          toId: doc.id,
          type: "DEPOSIT_APPLY",
          amount: depositDeducted,
        },
      });
    }
    // WO 1.6 §5.2 J — เอกสารอ้างอิงจาก wizard ขั้น ① (CN/DN) — สร้าง relation ADJUST ไว้ตั้งแต่ตอนร่าง
    // (ต่างจาก `convertDocument` เดิมที่สร้าง doc+relation พร้อมกันในทีเดียว — เส้นทางนี้แยกเป็น 2 จังหวะ
    // เพราะ wizard ให้แก้บรรทัดก่อนอนุมัติได้ · ชนิดที่ RELATION_FOR ไม่ใช่ "ADJUST" จะไม่สร้างอะไรเพิ่ม)
    if (input.sourceDocId && RELATION_FOR[input.docType] === "ADJUST") {
      await tx.accountDocumentRelation.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          fromId: input.sourceDocId,
          toId: doc.id,
          type: "ADJUST",
        },
      });
    }
    return doc;
  });
}

// แก้เอกสาร — DRAFT เท่านั้น (immutable rule)
export async function updateDocument(
  tenantId: string,
  systemId: string,
  id: string,
  input: {
    contactId?: string | null;
    issueDate?: Date;
    dueDate?: Date | null;
    validUntil?: Date | null;
    vatMode?: AccountVatMode;
    vatTiming?: AccountVatTiming;
    discountAmount?: number;
    depositReceiptId?: string | null; // F2: เปลี่ยน/ล้างการหักมัดจำ (undefined = ไม่แตะ)
    note?: string | null;
    adjustReason?: string | null;
    adjustReasonCode?: string | null; // ACC T2.3 ◂
    lines?: (LineInput & { productId?: string | null; accountId?: string | null; lineKind?: AccountLineKind | null })[];
  },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const settings = await getSettings(tenantId, systemId);
  try {
    await assertDocRefs(tenantId, systemId, { contactId: input.contactId, lines: input.lines }); // audit 1214 S2-A (R2 กลาง 2) ◂
    await prisma.$transaction(async (tx) => {
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.status !== "DRAFT") throw new Error(doc.docType === "TAX_INVOICE" ? TAX_INVOICE_REPLACE_EDIT_MSG : "เอกสารที่ออกแล้วแก้ไขไม่ได้ — ใช้ยกเลิก/ออกใบใหม่");
      // §9.3: ล็อกทั้ง "วันที่เดิม" และ "วันที่ใหม่" — กันย้ายเอกสารเข้า/ออกจากช่วงที่ล็อก
      assertNotLockedWith(settings.policy.lockBeforeDate, doc.issueDate);
      if (input.issueDate) assertNotLockedWith(settings.policy.lockBeforeDate, input.issueDate);
      // A3: ไม่จด VAT → บังคับ NONE (T0.4b: ยกเว้นใบกำกับภาษี — ดู vatRegisteredForDoc)
      const vatRegForDoc = vatRegisteredForDoc(settings.vatRegistered, doc.docType);
      const vatMode: AccountVatMode = !vatRegForDoc
        ? "NONE"
        : input.vatMode ?? doc.vatMode;
      const vatTiming: AccountVatTiming = input.vatTiming ?? doc.vatTiming;
      const discountAmount = input.discountAmount ?? doc.discountAmount;
      const contactId = input.contactId === undefined ? doc.contactId : input.contactId;

      // F2: จัดการการหักมัดจำใหม่ (เฉพาะใบแจ้งหนี้) — ลบ relation เดิม แล้วผูกใบใหม่ที่ยังหักได้
      let depositDeducted = doc.depositDeducted;
      if (doc.docType === "INVOICE" && input.depositReceiptId !== undefined) {
        await tx.accountDocumentRelation.deleteMany({
          where: { systemId, toId: id, type: "DEPOSIT_APPLY" },
        });
        depositDeducted = 0;
        if (input.depositReceiptId) {
          const dep = await tx.accountDocument.findFirst({
            where: { id: input.depositReceiptId, systemId, docType: "DEPOSIT_RECEIPT" },
            select: { id: true, status: true, contactId: true },
          });
          if (dep && dep.status === "AWAITING_DEDUCT" && dep.contactId === contactId) {
            depositDeducted = await depositAvailable(tx, systemId, dep.id, id);
            if (depositDeducted > 0) {
              await tx.accountDocumentRelation.create({
                data: { tenantId, systemId, fromId: dep.id, toId: id, type: "DEPOSIT_APPLY", amount: depositDeducted },
              });
            }
          }
        }
      }

      await tx.accountDocument.update({
        where: { id },
        data: {
          contactId,
          issueDate: input.issueDate ?? doc.issueDate,
          dueDate: input.dueDate === undefined ? doc.dueDate : input.dueDate,
          validUntil: input.validUntil === undefined ? doc.validUntil : input.validUntil,
          vatMode,
          vatTiming,
          taxPointBasis: vatTiming,
          discountAmount,
          depositDeducted,
          note: input.note === undefined ? doc.note : input.note,
          adjustReason: input.adjustReason === undefined ? doc.adjustReason : input.adjustReason,
          adjustReasonCode: input.adjustReasonCode === undefined ? doc.adjustReasonCode : (adjustReasonOf(input.adjustReasonCode)?.code ?? null), // ACC T2.3 ◂
        },
      });
      if (input.lines) {
        const kinds = await lineKindsFor(tx, systemId, input.lines, vatTiming);
        await tx.accountDocumentLine.deleteMany({ where: { documentId: id } });
        await tx.accountDocumentLine.createMany({
          data: input.lines.map((l, i) => ({
            tenantId,
            systemId,
            documentId: id,
            sortOrder: i,
            description: l.description,
            qty: l.qty,
            unitName: l.unitName ?? null,
            unitPrice: l.unitPrice,
            discount: l.discount ?? 0,
            vatRateBp: l.vatRateBp ?? settings.vatRateBp,
            amount: lineAmount(l),
            productId: l.productId ?? null,
            accountId: l.accountId ?? null,
            lineKind: kinds[i],
          })),
        });
      }
      await recomputeAndSave(
        tx,
        id,
        vatMode,
        discountAmount,
        depositDeducted,
        vatRegForDoc,
        settings.vatRateBp,
        await draftVatRoundingFor(tx, systemId, doc, settings.vatRounding), // TAXOPT F2 ▸ ร่างคิดใหม่ตามค่าปัจจุบันของสมุด ◂
      );
    });
    // ACC T6.5 ▸ ร่างสกุลต่างประเทศ: บรรทัด/ส่วนลดที่เพิ่งบันทึกเป็นสกุลเอกสาร ⇒ คิดบาทใหม่ทันที (ทุกทาง: ฟอร์ม · REST · เลขา) ◂
    {
      const cur = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { currency: true } });
      if (cur?.currency) {
        const r = await (await import("./fx")).applyDocFx({ tenantId, systemId }, id, "keep", prisma, { freshDiscount: input.discountAmount !== undefined });
        if (!r.ok) return { ok: false, reason: r.reason };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "แก้ไขไม่สำเร็จ") };
  }
}

// ออกเอกสาร: DRAFT → มีผล (จองเลข docNo + freeze contactSnapshot + set status)
export async function issueDocument(
  tenantId: string,
  systemId: string,
  id: string,
  opts: { ack?: LegalAck | null; cashSale?: CashSalePaymentInput } = {},
): Promise<{ ok: true; docNo: string } | { ok: false; reason: string; legal?: LegalAckRequired }> {
  try {
    const settings = await getSettings(tenantId, systemId);
    let docNo = "";
    await prisma.$transaction(async (tx) => {
      docNo = await issueDocumentInTx(tx, tenantId, systemId, id, settings, opts);
    });
    return { ok: true, docNo };
  } catch (e) {
    // T0.4: คำเตือนกฎหมายที่ยังไม่ได้กดยืนยัน = ผลปกติ (ไม่ใช่ error) — ผู้เรียกแสดงคำเตือนแล้วส่งซ้ำพร้อม ack
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "ออกเอกสารไม่สำเร็จ") };
  }
}

/**
 * SVC D.2 ▸ เนื้อในของ `issueDocument` **ในธุรกรรมของผู้เรียก** (แยกออกแบบกลไก — ทุกบรรทัดเหมือนเดิม · แบบเดียวกับ recordPaymentInTx)
 *   ผู้เรียก: issueDocument (ห่อธุรกรรมของตัวเอง) · หอพัก (สร้าง+ออกใบแจ้งหนี้/ใบลด/เพิ่มหนี้ใต้ล็อกกันซ้ำในธุรกรรมเดียว) ·
 *   ล้ม = throw ข้อความไทย (ผู้เรียกแปลงเอง) · คืนเลขที่เอกสาร ◂
 */
export async function issueDocumentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  id: string,
  settings: Awaited<ReturnType<typeof getSettings>>,
  opts: { ack?: LegalAck | null; cashSale?: CashSalePaymentInput } = {},
): Promise<string> {
      let docNo = "";
      // audit 1214 R7 ▸ LOCK ORDER (เอกสารในสายเดียวกัน): ต้นทางก่อนปลายทาง — ใบกำกับ/ใบเสร็จที่แปลงจากเอกสาร ล็อกต้นทางก่อนตัวเอง
      //   (ลำดับเดียวกับ voidDocument ที่ล็อกต้นทางแล้วจึงยกเลิกใบกำกับ/ใบเสร็จของมัน — เดิมสลับกัน ⇒ ออกใบพร้อมยกเลิกต้นทาง = 40P01) ◂
      const pre = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { docType: true, sourceDocId: true, sourcePaymentId: true } });
      if (pre?.sourceDocId && (pre.docType === "TAX_INVOICE" || (pre.docType === "RECEIPT" && !pre.sourcePaymentId)))
        await lockDocumentRow(tx, tenantId, systemId, pre.sourceDocId);
      // WO 9.2 ข้อ 14 — กดปุ่ม "ออกเอกสาร" รัว 2 ครั้ง: ไม่มีล็อก = ผ่านด่าน DRAFT ทั้งคู่
      //                  → กินเลขที่เอกสาร 2 เลข (เลขหาย 1 ตัวโดยไม่มีใบ)
      await lockDocumentRow(tx, tenantId, systemId, id);
      const doc = await tx.accountDocument.findFirst({
        where: { id, tenantId, systemId },
        include: { lines: true, contact: true },
      });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.status !== "DRAFT") throw new Error("เอกสารนี้ออกแล้ว");
      if (doc.lines.length === 0) throw new Error("ต้องมีรายการอย่างน้อย 1 รายการ");
      // T0.4 ▸ เดิม A3 (ไม่จด VAT) / M2 (ไม่มีเลขผู้ขาย) / F4 (ใบลด-เพิ่มหนี้ไม่มีสาเหตุ) = บล็อก → เปลี่ยนเป็นคำเตือนที่อ้างมาตรา
      //   ร้านกดยืนยันผ่านได้ (หลัก SHARK) · บันทึกผู้ยืนยันลง AuditLog ในธุรกรรมเดียวกัน ◂
      // ACC T1.2 ▸ ใบที่จะ "ออกใบกำกับพร้อมกัน" — คำเตือนของใบกำกับนั้นรวมในด่านเดียวกัน (ยืนยันครั้งเดียวที่ใบแจ้งหนี้/ใบเสร็จ) ◂
      //   ไม่บล็อกใบแจ้งหนี้เพราะใบกำกับ: คำเตือนของใบกำกับที่ยังไม่ได้ยืนยัน ⇒ ออกใบแจ้งหนี้ตามปกติ แต่ไม่ออกใบกำกับพร้อมกัน
      //   (VAT สินค้าพักไว้ → รายการภาษีขายค้างพัก/คำเตือนข้ามเดือน · หน้าเอกสารร่างแสดงคำเตือนนี้ให้ติ๊กยืนยันล่วงหน้าได้) ◂
      let together = taxInvoiceTogetherPlan(doc, settings);
      // ACC T3 (A5) ▸ ผู้ซื้อของใบกำกับ (snapshot → ผู้ติดต่อ) เข้าด่านเดียวกัน — กิจการไม่มีเลข = ต้องยืนยัน · บุคคล = เงียบ (buyerTaxIdMissingWarning) ◂
      const tiBuyer = taxInvoiceBuyerOf(doc.contactSnapshot, doc.contact);
      const tiWarnings = together ? issueLegalWarnings({ docType: "TAX_INVOICE", vatAmount: together.vat, buyer: tiBuyer }, settings).filter((w) => w.code !== "TAX_INVOICE_NOT_VAT_REGISTERED") : [];
      if (together && unacknowledged(tiWarnings, opts.ack?.codes).length > 0) together = null;
      // ACC T6.7 ▸ สายอนุมัติหลายขั้นของร้าน (ค่าตั้ง · ปิด = ไม่มีผล) — กติกาภายใน ไม่ใช่ด่านกฎหมาย ◂
      await (await import("./approval-chain")).assertApprovalCompleteInTx(tx, { tenantId, systemId }, doc);
      // ACC T6.5 ▸ เอกสารขายสกุลต่างประเทศ: แหล่งอัตรา/วันที่ของอัตรา (ป.132/2548 ข้อ 5) ◂
      const fxW = await (await import("./fx")).fxIssueWarnings({ tenantId, systemId }, doc);
      await legalGateInTx(tx, tenantId, issueLegalWarnings(doc.docType === "TAX_INVOICE" ? { ...doc, buyer: tiBuyer } : doc, settings).concat(together ? tiWarnings : []).concat(fxW), opts.ack, { op: "account.doc.issue", targetType: "AccountDocument", targetId: id });
      // ACC T1.9 ▸ สมุดจด VAT ออกเอกสารขายไม่มี VAT = คำเตือน+ยืนยัน (จอ/REST/AI) · งานเบื้องหลังไม่บล็อก (ขึ้นรายงานรายได้ไม่มี VAT) ◂
      await ambientLegalGateInTx(tx, { tenantId, systemId }, saleWithoutVatWarnings(doc, settings), { op: "account.doc.issue", targetType: "AccountDocument", targetId: id });
      // SVC D.3 ▸ (T7) ใบกำกับจากใบแจ้งหนี้หอ (source DORM) ที่มาจากรอบบิล/มีรายการยกเว้น-ไม่มี VAT ⇒ ปฏิเสธ
      //   (ทางแปลงทั่วไปออกใบกำกับยอดเต็มรวมค่าห้องยกเว้น) — ใบกำกับของหอออกได้ทางเดียว = ใบกำกับเฉพาะส่วน VAT ของหอ ◂
      if (doc.docType === "TAX_INVOICE" && doc.sourceDocId) await dormTaxSourceGuardInTx(tx, systemId, doc.sourceDocId);
      // audit 1214 S-M2 ▸ ใบกำกับจากต้นทางที่ยกเลิกแล้ว (คำขอผ่านลิงก์ /r/ ที่ค้างอยู่ หรือร่างที่แปลงไว้ก่อนยกเลิก) ออกไม่ได้ —
      //   ล็อกแถวต้นทางก่อนอ่านสถานะ (ยกเลิกพร้อมกัน = รอเรา หรือเราเห็นว่ายกเลิกแล้ว · ชนล็อกกัน = Postgres ตัดหนึ่งฝั่ง ไม่มีใบหลุด) ◂
      if (doc.docType === "TAX_INVOICE" && doc.sourceDocId) {
        await lockDocumentRow(tx, tenantId, systemId, doc.sourceDocId);
        const src = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { status: true, docNo: true } });
        if (src && (src.status === "VOIDED" || src.status === "CANCELLED"))
          throw new Error(`เอกสารต้นทาง ${src.docNo ?? ""} ถูกยกเลิกแล้ว — ออกใบกำกับภาษีจากเอกสารนี้ไม่ได้`.replace("  ", " "));
        // audit 1214 R3 กลาง 13 ▸ ด่าน "การขายเดียว ใบกำกับเต็มรูปใบเดียว" ย้ายมาที่การออก (เดิมอยู่แค่ทางแปลงของพนักงาน convertDocument ⇒
        //   ร่างจากคำขอ /r/<token> ข้ามได้) — ใบกำกับที่ไม่ใช่ของงวดรับเงิน: ต้นทางเดียวกันมีใบที่ออกแล้วและยังมีผล (ไม่ใช่ใบที่ถูกแทน) · หรือ
        //   ต้นทางเป็นใบเสร็จของใบแจ้งหนี้ที่ออกใบกำกับแล้ว = ปฏิเสธ (CVI §5 §15: ใบกำกับต่อการขาย 1 ครั้ง) ◂
        if (!(doc as { sourcePaymentId?: string | null }).sourcePaymentId) {
          const twin = await tx.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: doc.sourceDocId, sourcePaymentId: null, replacedById: null, id: { not: id }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } }, select: { docNo: true } });
          if (twin) throw new Error(`เอกสารต้นทางนี้ออกใบกำกับภาษีแล้ว (${twin.docNo ?? "-"}) — ไม่ออกซ้ำสำหรับการขายเดียวกัน`);
          const srcRef = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { docType: true, sourceDocId: true } });
          if (srcRef?.docType === "RECEIPT" && srcRef.sourceDocId) {
            const ivTi = await tx.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: srcRef.sourceDocId, replacedById: null, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } }, select: { docNo: true } });
            if (ivTi) throw new Error(`ใบแจ้งหนี้ต้นทางของใบเสร็จนี้ออกใบกำกับภาษีแล้ว (${ivTi.docNo ?? "-"}) — ไม่ออกซ้ำสำหรับการขายเดียวกัน`);
          }
        }
      }
      // audit 1214 G3 ▸ ใบเสร็จ = หลักฐานรับเงิน: ใบเสร็จที่แปลงจากใบแจ้งหนี้ (ไม่ใช่ใบเสร็จอัตโนมัติของงวดรับเงิน) ออกได้เมื่อใบแจ้งหนี้
      //   "รับเงินแล้ว" ครอบยอดใบเสร็จทุกใบของมัน (รวมใบนี้) · ยังไม่รับเงิน = บันทึกรับชำระก่อน (ฟอร์มอนุมัติใบเสร็จบันทึกรับเงินให้ในขั้นเดียว)
      //   ล็อกแถวใบแจ้งหนี้ก่อนอ่าน (ออกใบเสร็จสองใบพร้อมกัน = รอกัน ไม่เกินยอดรับ) ◂
      if (doc.docType === "RECEIPT" && doc.sourceDocId && !(doc as { sourcePaymentId?: string | null }).sourcePaymentId) {
        const inv0 = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { docType: true } });
        if (inv0?.docType === "INVOICE") {
          await lockDocumentRow(tx, tenantId, systemId, doc.sourceDocId);
          const inv = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { status: true, paidTotal: true, docNo: true, grandTotal: true } });
          if (!inv || inv.status === "VOIDED" || inv.status === "CANCELLED") throw new Error("ใบแจ้งหนี้ต้นทางถูกยกเลิกแล้ว — ออกใบเสร็จจากใบนี้ไม่ได้");
          const other = await tx.accountDocument.aggregate({
            where: { systemId, docType: "RECEIPT", sourceDocId: doc.sourceDocId, id: { not: id }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
            _sum: { grandTotal: true },
          });
          const covered = inv.paidTotal - (other._sum.grandTotal ?? 0);
          if (doc.grandTotal > covered) {
            // audit 1214 R3 ▸ ร่างที่แปลงไว้ก่อนออกใบลดหนี้ยังถือยอดเต็ม — ส่วนที่ลดหนี้รับเงินไม่ได้อีก ⇒ บอกให้แปลงใหม่ (ใบเสร็จใหม่ = ยอดหลังหักใบลดหนี้) ◂
            const credit = await liveCreditTotalInTx(tx, systemId, doc.sourceDocId);
            throw new Error(
              credit > 0 && doc.grandTotal > inv.grandTotal - credit
                ? `ใบแจ้งหนี้ ${inv.docNo ?? ""} มีใบลดหนี้ ฿${baht(credit)} — ร่างใบเสร็จนี้ยังเป็นยอดก่อนลดหนี้ ฿${baht(doc.grandTotal)} ยกเลิกร่างนี้แล้วแปลงใบแจ้งหนี้เป็นใบเสร็จใหม่ (ยอดหลังหักใบลดหนี้)`
                : covered <= 0
                  ? `ใบแจ้งหนี้ ${inv.docNo ?? ""} ยังไม่ได้รับเงินสำหรับใบเสร็จนี้ — ใบเสร็จคือหลักฐานการรับเงิน กรุณาบันทึกรับชำระก่อน (ใส่รายการรับเงินในฟอร์มอนุมัติใบเสร็จ)`
                  : `ใบแจ้งหนี้ ${inv.docNo ?? ""} รับเงินที่ยังไม่มีใบเสร็จ ฿${baht(covered)} น้อยกว่ายอดใบเสร็จนี้ ฿${baht(doc.grandTotal)} — บันทึกรับชำระส่วนที่เหลือก่อน`,
            );
          }
        }
      }

      // ── CN/DN (F4, tax-M3, WO 1.6): สาเหตุไม่ครบ = คำเตือน ADJUST_NOTE_REASON_MISSING (T0.4 · ด่านบน) · อ้างอิงเอกสารเดิมเป็นทางเลือก (§5.2 J
      //    "ไม่อ้างอิงเอกสารเดิม") · CN cap ≤ คงเหลือของเอกสารเดิม **เฉพาะเมื่อมีการอ้างอิง** (ไม่อ้างอิง = ไม่มีเพดาน)
      if (doc.docType === "CREDIT_NOTE" || doc.docType === "DEBIT_NOTE") {
        if (doc.docType === "CREDIT_NOTE" && doc.sourceDocId) {
          // CRM C5.4-C ▸ (review round 3 · 2) ล็อกแถวต้นทางก่อนอ่านเพดาน — recordPayment ล็อกแถวเดียวกัน ⇒ ใบลดหนี้ที่แข่งกับการรับชำระ
          //   (หรือกับใบลดหนี้อีกใบ) อ่านยอดที่ commit แล้วเสมอ ไม่ลดหนี้เกินคงเหลือ · ลำดับล็อก: ใบลดหนี้ → ต้นทาง (เหมือน voidDocument) ◂
          // hunt F5 + G1 + G2: สายอ้างอิงของใบลดหนี้ต้องจบที่ใบแจ้งหนี้ (หรือใบเสร็จ/ใบกำกับที่ไม่ได้แปลงจากอะไร) และทุกใบในสายต้องมีผลอยู่
          //   round 6 · F1/F2: ล็อกทั้งสาย (ล่าง → บน) **ก่อน** อ่านสถานะ — ยกเลิกใบแจ้งหนี้/ใบเสร็จพร้อมกันจะรอเรา หรือเราจะเห็นว่าถูกยกเลิกแล้ว
          await lockCreditChainInTx(tx, tenantId, systemId, doc.sourceDocId);
          await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, await creditNoteGroupChildIdsInTx(tx, systemId, doc.sourceDocId)); // round 11 · R10-10 (ขั้น 4)
          const srcProblem = await creditSourceProblemInTx(tx, systemId, doc.sourceDocId);
          if (srcProblem) throw new Error(srcProblem);
          // TAXOPT-REVIEW ข้อ 11 ▸ ปัดต่อเอกสาร: ใบลดหนี้บางส่วนหลายใบปัดแยกกันอาจรวมเกิน VAT ของใบเดิม (3 × 1,050: 74 × 3 = 222 > 221) ⇒
          //   VAT ของใบนี้ ≤ VAT ของใบเดิม − Σ VAT ใบลดหนี้อื่นที่ยังมีผล (ยอดรวมลดตาม · INCLUDE = ฐานเพิ่มแทน) — ใต้ล็อกสายต้นทางข้างบน ◂
          if (vatRoundingOf(doc.vatRounding) === "DOCUMENT" && doc.vatAmount > 0) await capCreditNoteVatInTx(tx, systemId, doc);
          const cap = await creditAvailable(tx, systemId, doc.sourceDocId, id);
          // round 6 · F7: เผื่อปัดเศษ 1 สตางค์เฉพาะเมื่อยังมียอดคงเหลือ — คงเหลือ 0 = ไม่มีอะไรผ่าน (ไม่สะสมใบละ 1 สตางค์ได้ไม่จำกัด)
          if (doc.grandTotal > cap + (cap > 0 ? 1 : 0))
            throw new Error(`ยอดใบลดหนี้เกินยอดคงเหลือของเอกสารเดิม (คงเหลือ ฿${baht(cap)})`);
        }
      }

      // ── pipeline-M2: กันออกใบกำกับภาษีซ้ำจากต้นทางเดิม ──
      if (doc.docType === "TAX_INVOICE" && doc.sourceDocId) {
        const dup = await tx.accountDocument.count({
          where: {
            systemId,
            docType: "TAX_INVOICE",
            sourceDocId: doc.sourceDocId,
            status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] },
            id: { not: id },
          },
        });
        if (dup > 0) {
          // ACC T1.2 ▸ ใบแจ้งหนี้: ออกใบกำกับเพิ่มได้ตราบที่ยังมี VAT พักเหลือ (ใบกำกับพร้อมใบแจ้งหนี้ของสินค้า + ส่วนบริการที่ร้านกดเอง ฯลฯ)
          //   ไม่ให้ปล่อยเกินยอดที่ยังพัก (กันนับ VAT ขายซ้ำ) · ต้นทางชนิดอื่น = กติกาเดิม (ห้ามซ้ำ) ◂
          const srcType = (await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { docType: true } }))?.docType;
          if (srcType !== "INVOICE") throw new Error("เอกสารต้นทางนี้ออกใบกำกับภาษีไปแล้ว — ออกซ้ำไม่ได้");
          const p = (await parkedVatOf({ tenantId, systemId }, [doc.sourceDocId], tx)).get(doc.sourceDocId);
          const left = Math.max(0, p?.goods ?? 0) + Math.max(0, p?.service ?? 0);
          if (doc.vatAmount > left + 1)
            throw new Error(left > 0 ? `ภาษีขายของใบแจ้งหนี้นี้ยังพักเหลือ ฿${baht(left)} — ใบกำกับนี้ (฿${baht(doc.vatAmount)}) เกินยอดที่เหลือ` : "ภาษีขายของใบแจ้งหนี้นี้ออกใบกำกับครบแล้ว — ออกซ้ำไม่ได้");
        }
      }

      // ── F2: ล็อกการหักมัดจำตอนออกเอกสาร (ตรวจว่ายังหักได้ + อัปเดตสถานะใบมัดจำ) ──
      //    WO 1.4: รวมใบเสร็จรับเงินด้วย (หักมัดจำในใบเสร็จขายสดได้ตาม §5.2 D)
      if (doc.docType === "INVOICE" || doc.docType === "RECEIPT") {
        const applies = await tx.accountDocumentRelation.findMany({
          where: { systemId, toId: id, type: "DEPOSIT_APPLY" },
        });
        for (const ap of applies) {
          const dep = await tx.accountDocument.findFirst({
            where: { id: ap.fromId, systemId, docType: "DEPOSIT_RECEIPT" },
            select: { id: true, status: true, grandTotal: true },
          });
          if (!dep || dep.status !== "AWAITING_DEDUCT")
            throw new Error("ใบมัดจำที่เลือกหักไม่พร้อมใช้ (ต้องอยู่สถานะรอหักมัดจำ)");
          const avail = await depositAvailable(tx, systemId, dep.id, id);
          if ((ap.amount ?? 0) > avail + 1)
            throw new Error("ยอดหักมัดจำเกินยอดคงเหลือของใบมัดจำ");
          // หักครบ (Σ apply ≥ ยอดมัดจำ) → ใบมัดจำเป็น DEDUCTED
          const usedAll = dep.grandTotal - (await depositAvailable(tx, systemId, dep.id));
          if (usedAll >= dep.grandTotal)
            await tx.accountDocument.update({ where: { id: dep.id }, data: { status: "DEDUCTED" } });
        }
      }

      docNo = await nextDocNo(tx, tenantId, systemId, doc.docType, doc.issueDate, doc.branchCode); // ACC T5.11 ▸ ลำดับแยกสาขา ◂
      const snapshot = doc.contact
        ? {
            name: doc.contact.name,
            taxId: doc.contact.taxId,
            legalType: doc.contact.legalType, // M4: freeze ประเภทผู้เสียภาษี (ภงด 3/53 ไม่ขยับย้อนหลัง)
            branchCode: doc.contact.branchCode,
            branchName: doc.contact.branchName,
            address: doc.contact.address,
            phone: doc.contact.phone,
            email: doc.contact.email,
            // ACC T3.4 ▸ ตรึงข้อมูลที่ตัวจับแบบ ภ.ง.ด. ใช้ (ต่างประเทศ · มูลนิธิ/สมาคม) ◂
            ...(doc.contact.taxIdCountry && doc.contact.taxIdCountry !== "TH" ? { taxIdCountry: doc.contact.taxIdCountry } : {}),
            ...(doc.contact.country && doc.contact.country !== "TH" ? { country: doc.contact.country } : {}),
            ...(doc.contact.legalEntityType && /มูลนิธิ|สมาคม/.test(doc.contact.legalEntityType) ? { legalEntityType: doc.contact.legalEntityType } : {}),
          }
        : null;
      await tx.accountDocument.update({
        where: { id },
        data: {
          docNo,
          status: ISSUE_STATUS[doc.docType],
          contactSnapshot: snapshot ?? undefined,
          // ACC T2.9 ▸ ตรึงผู้ขาย + ข้อความท้ายใบ ณ วันออก (แก้ค่าตั้งภายหลัง สำเนาเก่าไม่เปลี่ยน · K4) ◂
          sellerSnapshot: sellerSnapshotOf(doc.branchCode ? await branchSettingsFor({ tenantId, systemId }, settings, doc.branchCode) : settings, doc.docType, "ISSUE") as unknown as Prisma.InputJsonValue, // ACC T5.11 ▸ สาขาที่ออกบนใบ ◂
        },
      });
      // ── A5/A2: โพสต์บัญชีเงียบใน tx เดียวกัน (posting ล้ม = เอกสาร rollback) ──
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);
      if (doc.docType === "INVOICE" || doc.docType === "RECEIPT") {
        // ACC T2.8 ▸ ใบเสร็จขายสด = มีเงินรับจริงเสมอ: ยังไม่มีรายการรับเงิน ⇒ สร้างรายการรับ (ค่าเริ่ม/ที่ผู้ใช้เลือก) ก่อนลงบัญชี
        //   ⇒ หัวเอกสาร · แท็บการชำระ · บัญชี ตรงกัน (เดิม: สถานะ "ชำระแล้ว" แต่แท็บการชำระว่าง · GL ลงเงินสดลอย) ◂
        if (doc.docType === "RECEIPT" && !doc.sourceDocId && doc.source !== "POS" && doc.refType !== "PosSale")
          await ensureCashSalePaymentInTx(tx, { tenantId, systemId }, { id, issueDate: doc.issueDate, grandTotal: doc.grandTotal, createdById: doc.createdById ?? null }, opts.cashSale);
        // ตั้งลูกหนี้/รายได้/VAT (accrual) — ON_PAYMENT พัก VAT ที่ 2210 (logic ใน gl) · หักมัดจำ Dr 2110
        await postDocument(ctx, id, tx);
        // ACC T1.2 ▸ "ออกใบกำกับภาษีพร้อมกัน" (A6 · ม.78/ม.86): ใบกำกับของชนิดที่ถึงจุดรับผิดตอนนี้ ในธุรกรรมเดียวกัน ◂
        if (together) {
          if (doc.docType === "INVOICE") await issueReleaseTaxInvoiceInTx(tx, tenantId, systemId, id, together.kinds, doc.issueDate);
          else await issueReceiptTaxInvoiceInTx(tx, tenantId, systemId, id);
        }
      } else if (doc.docType === "CREDIT_NOTE" || doc.docType === "DEBIT_NOTE") {
        // F4: CN = Dr รายได้+Dr 2200 / Cr 1100|เงิน · DN กลับด้าน (logic ใน gl)
        await postDocument(ctx, id, tx);
        // CRM C5.4-C ▸ (review B1) ใบลดหนี้ที่ปิดยอดคงเหลือ ⇒ ต้นทางเป็น PAID (กติกาเดียวกับ recordPayment) ◂
        if (doc.docType === "CREDIT_NOTE" && doc.sourceDocId) {
          await rederiveInvoiceStatusInTx(tx, tenantId, systemId, doc.sourceDocId);
          await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, await creditNoteGroupChildIdsInTx(tx, systemId, doc.sourceDocId)); // round 11 · R10-10
        }
      } else if (doc.docType === "TAX_INVOICE") {
        // A2: ใบกำกับเป็นตัวกำหนดเดือน VAT → ย้าย 2205/2210 → 2200
        await postTaxInvoice(ctx, id, tx);
      }
      // DEPOSIT_RECEIPT/BILLING_NOTE ไม่โพสต์ตอน issue (มัดจำโพสต์ตอนรับเงิน · วางบิลโพสต์ตอนกระจายชำระ)

      // ── WO 4.3 (§8.2 รายการจัดชุด): ขายชุด = ตัดสต็อก "ส่วนประกอบ" ใน tx เดียวกับเอกสาร ──
      //    เฉพาะเอกสารที่ถือว่า "ส่งมอบของ" = ใบแจ้งหนี้/ใบส่งของ · ใบเสร็จขายสด
      //    ใบเสร็จที่แปลงมาจากใบแจ้งหนี้ = ของถูกส่งมอบไปแล้วตอน IV ⇒ ข้าม (ไม่ตัดซ้ำ)
      //    ใบกำกับภาษีที่ออกตามหลัง IV ก็ไม่ตัดซ้ำเช่นกัน (ไม่อยู่ในรายชื่อนี้)
      if (doc.docType === "INVOICE" || (doc.docType === "RECEIPT" && !doc.sourceDocId)) {
        await consumeBundleComponentsInTx(tx, ctx, id);
      }

      // ── WO C4: "ออกเอกสารแล้ว" ออก webhook — ใน tx เดียวกับการออกเลขที่/โพสต์บัญชี ──
      //    กดซ้ำ/ยิง REST ซ้ำไม่เพิ่มใบ (คีย์ = docId) · `createGroupDoc` เรียกตัวนี้ต่อ ⇒ ยิงที่นี่ที่เดียว
      await emitDocumentIssued(tx, ctx, {
        id,
        docType: doc.docType,
        docNo,
        // `ISSUE_STATUS` เป็นตารางบางส่วน — ชนิดที่ไม่มีในตาราง Prisma จะไม่แตะสถานะ (คงของเดิม)
        status: ISSUE_STATUS[doc.docType] ?? doc.status,
        contactId: doc.contactId,
        grandTotal: doc.grandTotal,
        issueDate: doc.issueDate,
        source: doc.source,
      });
      return docNo;
}

// ใบเสนอราคา: ตอบรับ/ปฏิเสธ
//
// CRM v2 · C0.3 (additive): `opts.audit` = หลักฐานผู้ตอบ (ใครเซ็น · จาก ip ไหน · ด้วยเบราว์เซอร์อะไร)
//   🔴 ต้องเขียน **ในธุรกรรมเดียวกับการเปลี่ยนสถานะ**: ถ้าเขียนทีหลัง (เช่นผ่าน `writeAudit` ซึ่งกลืน error
//      ทุกชนิดโดยตั้งใจ) ใบที่ลูกค้ากด "ตอบรับ" จากพอร์ทัลอาจกลายเป็น ACCEPTED โดยไม่มีหลักฐานว่าใครกด
//      — ช่องเดียวบน facade นี้ที่มีไว้เป็น "หลักฐานทางกฎหมาย" จึงยอมให้หายไม่ได้
//      หลักฐานเขียนไม่ลง = ธุรกรรมย้อนกลับทั้งใบ (สถานะไม่ขยับ) ซึ่งเป็นสัญญาที่ถูกต้องของช่องนี้
//   ไม่ส่ง `opts` = พฤติกรรมเดิมเป๊ะ (ผู้เรียกเดิมทุกรายไม่ต้องแก้อะไร · ไม่มีแถว audit เพิ่ม)
export async function setQuotationResponse(
  tenantId: string,
  systemId: string,
  id: string,
  accepted: boolean,
  opts?: {
    audit?: {
      action: string;
      actorType?: ActorType;
      actorId?: string | null;
      /** 🔴 PDPA (X8): ห้ามใส่เบอร์/อีเมล/เนื้อความของลูกค้า — ใส่ได้แค่หลักฐานการลงนาม */
      after?: unknown;
    };
    /**
     * CRM C3.5 ▸ event เพิ่มเติมของผู้เรียก ที่ต้องเกิด **เฉพาะเมื่อคำตอบนี้เป็นตัวที่ชนะ** (ยิงใน tx เดียวกับการเปลี่ยนสถานะ ·
     *   `createMany skipDuplicates` ⇒ ยิงซ้ำ/พร้อมกันไม่งอก) — พอร์ทัลลูกค้าใช้ส่ง `crm.portal.quote.responded` (id ล้วน) ◂
     */
    alsoEmit?: { type: string; idempotencyKey: string; payload: unknown; systemId?: string | null }[];
  },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (doc.docType !== "QUOTATION") return { ok: false, reason: "ไม่ใช่ใบเสนอราคา" };
  if (doc.status !== "AWAITING_ACCEPT") return { ok: false, reason: "สถานะไม่ถูกต้อง" };
  // WO C4: เปลี่ยนสถานะ + ยิง webhook "ลูกค้าตอบใบเสนอราคา" ในธุรกรรมเดียว
  //   (ปลายทางที่ต่อ CRM ไว้ ห้ามได้ event ของสถานะที่ rollback ไปแล้ว)
  // CRM C3.5 ▸ AUDIT-CLASS X3 — บั๊กเดิม: อ่านสถานะด้านบนแล้ว `update` ด้วย id อย่างเดียว ⇒ "ตอบรับ" กับ "ปฏิเสธ" ที่ยิงพร้อมกัน
  //   ผ่านด่านอ่านทั้งคู่แล้ว commit ทั้งคู่ (ACCEPTED แล้วทับด้วย REJECTED · event 2 ใบเพราะคีย์ต่างกันที่ `#true/#false`)
  //   ⇒ เปลี่ยนเป็น `updateMany … WHERE status = 'AWAITING_ACCEPT'` **ใน tx** และให้ event/audit ตามมาเฉพาะเมื่อแถวถูกเปลี่ยนจริง
  //   (Postgres READ COMMITTED: ตัวที่มาทีหลังรอล็อกแถว แล้วประเมิน WHERE ใหม่หลังตัวแรก commit ⇒ ได้ 0 แถว ⇒ ไม่ยิงอะไรเลย)
  //   ผู้แพ้ได้ `{ ok:false, reason:"สถานะไม่ถูกต้อง" }` แบบเดียวกับที่คนมาทีหลังได้อยู่แล้ว (ข้อความ/รูปผลลัพธ์เดิม) ◂
  const won = await prisma.$transaction(async (tx) => {
    const moved = await tx.accountDocument.updateMany({
      where: { id, tenantId, systemId, docType: "QUOTATION", status: "AWAITING_ACCEPT" },
      data: {
        status: accepted ? "ACCEPTED" : "REJECTED",
        acceptedAt: accepted ? new Date() : null,
      },
    });
    if (moved.count !== 1) return false;
    await emitQuotationResponded(tx, { tenantId, systemId }, { id, docNo: doc.docNo, accepted });
    // CRM C3.5 ▸ event ของผู้เรียก (id ล้วน) — เกิดเฉพาะกับคำตอบที่ชนะ ◂
    if (opts?.alsoEmit?.length) {
      await emitOutboxMany(tx, opts.alsoEmit.map((e) => ({ tenantId, systemId: e.systemId ?? null, type: e.type, idempotencyKey: e.idempotencyKey, payload: e.payload })));
    }
    // หลักฐานผู้ตอบ (ถ้าผู้เรียกส่งมา) — โครงแถวเดียวกับ `core/audit.writeAudit` แต่ผูกกับธุรกรรมนี้
    if (opts?.audit) {
      await tx.auditLog.create({
        data: {
          tenantId,
          actorType: opts.audit.actorType ?? "USER",
          actorId: opts.audit.actorId ?? null,
          action: opts.audit.action,
          targetType: "AccountDocument",
          targetId: id,
          after: (opts.audit.after ?? undefined) as never,
        },
      });
    }
    return true;
  });
  return won ? { ok: true } : { ok: false, reason: "สถานะไม่ถูกต้อง" };
}

// แปลงเอกสาร (QT→IV, IV→RE/TX/CN/DN ฯลฯ) → สร้าง DRAFT ปลายทาง + relation
export async function convertDocument(
  tenantId: string,
  systemId: string,
  id: string,
  toDocType: AccountDocType,
  createdById?: string | null,
): Promise<{ ok: true; newId: string } | { ok: false; reason: string }> {
  try {
    const source = await prisma.accountDocument.findFirst({
      where: { id, tenantId, systemId },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
    });
    if (!source) return { ok: false, reason: "ไม่พบเอกสารต้นทาง" };
    if (!convertTargets(source.docType).includes(toDocType))
      return { ok: false, reason: "แปลงเป็นเอกสารชนิดนี้ไม่ได้" };
    if (source.status === "DRAFT")
      return { ok: false, reason: "ต้องออกเอกสารต้นทางก่อนจึงแปลงได้" };
    // SVC D.3 ▸ (T9 ข · G-3) ใบแจ้งหนี้จากรอบบิลหอ ⇒ แปลงเป็นใบกำกับทางนี้ไม่ได้ (ชี้ไปทางหอ) · ใบหออื่นที่มีรายการยกเว้น: ร่างสร้างได้แต่ออกไม่ได้ (ด่านใน issueDocumentInTx) ◂
    if (toDocType === "TAX_INVOICE" && source.source === "DORM" && source.refType === "DormBill") return { ok: false, reason: DORM_TAX_SOURCE_MSG };

    const settings = await getSettings(tenantId, systemId);
    // §9.3 ล็อกข้อมูลก่อนวันที่ — เอกสารปลายทางลงวันที่ "วันนี้" เสมอ จึงตรวจที่วันนี้
    assertNotLockedWith(settings.policy.lockBeforeDate, new Date());
    const dueDate =
      toDocType === "INVOICE" && source.contactId
        ? await computeDueDate(tenantId, systemId, source.contactId, settings.defaultDueDays, settings.doc.due.basis)
        : null;

    // F-02: ใบกำกับภาษีของใบแจ้งหนี้ที่หักมัดจำ → รับรู้ VAT เฉพาะส่วนคงเหลือ
    //       (VAT ส่วนมัดจำรับรู้ตอนออกใบกำกับมัดจำแล้ว) — subTotal/vatAmount = เต็มงาน − ส่วนมัดจำ
    let tiSubTotal = source.subTotal;
    let tiVatAmount = source.vatAmount;
    const tiGrandTotal = source.grandTotal; // net หักมัดจำอยู่แล้ว
    if (toDocType === "TAX_INVOICE" && source.depositDeducted > 0) {
      const rate =
        settings.vatRegistered && source.vatMode !== "NONE" ? settings.vatRateBp / 10000 : 0;
      const depBase =
        rate > 0 ? Math.round(source.depositDeducted / (1 + rate)) : source.depositDeducted;
      const depVat = source.depositDeducted - depBase;
      tiSubTotal = source.subTotal - depBase;
      tiVatAmount = source.vatAmount - depVat;
    }
    // ACC T1.2 ▸ ใบแจ้งหนี้ที่ออกใบกำกับไปแล้วบางส่วน (สินค้าพร้อมใบแจ้งหนี้ / งวดรับเงิน) ⇒ ร่างใบกำกับ = VAT ที่ยังพักเท่านั้น
    //   (บรรทัดสรุปต่อชนิด) — ไม่ปล่อยซ้ำ · ยังไม่มีใบกำกับ = ทั้งใบเหมือนเดิม ◂
    let tiLines: { description: string; qty: Prisma.Decimal | number; unitName: string | null; unitPrice: number; discount: number; vatRateBp: number; amount: number; lineKind: AccountLineKind | null }[] =
      source.lines.map((l) => ({ description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice, discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, lineKind: l.lineKind }));
    let tiDiscount = source.discountAmount;
    let tiGrand = tiGrandTotal;
    // ACC T1.2 ▸ ใบเสร็จของใบแจ้งหนี้ที่ออกใบกำกับแล้ว (พร้อมกัน/ตามงวด) ⇒ ไม่ออกใบกำกับซ้ำของการขายเดียวกัน ◂
    if (toDocType === "TAX_INVOICE" && source.docType === "RECEIPT" && source.sourceDocId) {
      const ivTi = await prisma.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: source.sourceDocId, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } }, select: { docNo: true } });
      if (ivTi) return { ok: false, reason: `ใบแจ้งหนี้ต้นทางของใบเสร็จนี้ออกใบกำกับภาษีแล้ว (${ivTi.docNo ?? "-"}) — ไม่ออกซ้ำสำหรับการขายเดียวกัน` };
    }
    if (toDocType === "TAX_INVOICE" && source.docType === "INVOICE") {
      const p = (await parkedVatOf({ tenantId, systemId }, [source.id])).get(source.id);
      const g = Math.max(0, p?.goods ?? 0);
      const sv = Math.max(0, p?.service ?? 0);
      // ฐานข้อมูลมีกติกา "ใบแจ้งหนี้ 1 ใบ มีใบกำกับที่ไม่ใช่ของงวดรับเงินได้ 1 ใบ" (unique index AccountDocument_taxinvoice_source_uniq)
      //   ⇒ มีใบกำกับพร้อมกัน/กดออกเองอยู่แล้ว = บอกทางที่เหลือแทนการชนดัชนี (VAT บริการที่เหลือออกตามงวดรับเงิน)
      const own = await prisma.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: source.id, sourcePaymentId: null, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { docNo: true, status: true } });
      if (own) {
        if (g + sv <= 0) return { ok: false, reason: "ภาษีขายของใบแจ้งหนี้นี้ออกใบกำกับครบแล้ว" };
        return {
          ok: false,
          reason: `ใบแจ้งหนี้นี้มีใบกำกับภาษี${own.status === "DRAFT" ? " (ร่าง/คำขอ)" : ""} ${own.docNo ?? ""} อยู่แล้ว — ภาษีขายที่ยังพัก ฿${baht(g + sv)} จะออกใบกำกับตามงวดรับชำระ (ค่าตั้ง "บรรทัดบริการ: เมื่อรับชำระเงิน") · ถ้าต้องการใบเดียวทั้งใบ ให้เปิดสวิตช์ "ออกใบกำกับภาษีพร้อมกัน" ตอนออกใบแจ้งหนี้`.replace(/\s+—/, " —"),
        };
      }
      const livePayTi = await prisma.accountDocument.count({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: source.id, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } } });
      if (livePayTi > 0) {
        if (g + sv <= 0) return { ok: false, reason: "ภาษีขายของใบแจ้งหนี้นี้ออกใบกำกับครบแล้ว" };
        const rate = await vatRateBpAt({ tenantId, systemId }, source.issueDate);
        const raw = rawVatByKindOf(source.lines, source.vatMode, source.discountAmount, rate, source.taxPointBasis ?? source.vatTiming, source.vatRounding);
        tiLines = [];
        tiSubTotal = 0;
        for (const [k, v, rv, rn] of [["GOODS", g, raw.goods, raw.goodsNet], ["SERVICE", sv, raw.service, raw.serviceNet]] as const) {
          if (v <= 0) continue;
          const b = rv > 0 ? Math.round((v * rn) / rv) : 0;
          tiSubTotal += b;
          tiLines.push({ description: `ภาษีขายส่วนที่ยังค้าง (${k === "GOODS" ? "สินค้า" : "บริการ"}) ตามใบแจ้งหนี้ ${source.docNo ?? ""}`.trim(), qty: 1, unitName: null, unitPrice: b, discount: 0, vatRateBp: rate, amount: b, lineKind: k });
        }
        tiVatAmount = g + sv;
        tiDiscount = 0;
        tiGrand = tiSubTotal + tiVatAmount;
      }
    }

    // audit 1214 R3 ▸ ใบเสร็จของใบแจ้งหนี้ที่มีใบลดหนี้ที่ยังมีผล = หลักฐานรับเงินของยอด "หลังหักใบลดหนี้" (ส่วนที่ลดหนี้ไม่มีวันได้รับเงิน)
    //   ⇒ ร่างใบเสร็จ 1 บรรทัด "รับชำระตามใบแจ้งหนี้ … (หักใบลดหนี้ ฿…)" ยอด = ยอดใบแจ้งหนี้ − ใบลดหนี้ · VAT ตามสัดส่วน (แบบใบเสร็จอัตโนมัติของงวดบางส่วน)
    //   เดิมยกบรรทัดเต็มใบ ⇒ ด่านออกใบเสร็จ (เงินรับ ≥ ยอดใบเสร็จ) ไม่มีวันผ่าน เพราะรับเงินเกินยอดค้างหลังลดหนี้ไม่ได้ ◂
    if (toDocType === "RECEIPT" && source.docType === "INVOICE") {
      const credit = (await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, [source.id])).get(source.id) ?? 0;
      if (credit > 0) {
        const net = source.grandTotal - credit;
        if (net <= 0) return { ok: false, reason: "ใบแจ้งหนี้นี้ถูกลดหนี้เต็มจำนวนแล้ว — ไม่มียอดรับเงินให้ออกใบเสร็จ" };
        const vat = source.vatMode === "NONE" || source.grandTotal <= 0 ? 0 : Math.round((source.vatAmount * net) / source.grandTotal);
        const rate = source.lines.find((l) => l.vatRateBp > 0)?.vatRateBp ?? 0;
        tiSubTotal = net - vat;
        tiVatAmount = vat;
        tiDiscount = 0;
        tiGrand = net;
        tiLines = [{ description: `รับชำระตามใบแจ้งหนี้ ${source.docNo ?? ""} (หักใบลดหนี้ ฿${baht(credit)})`.replace(/\s+/g, " "), qty: 1, unitName: null, unitPrice: net - vat, discount: 0, vatRateBp: vat > 0 ? rate : 0, amount: net - vat, lineKind: null }];
      }
    }

    // ACC T2.5 (ภาพจอ) ▸ ใบกำกับเต็มรูปที่ออกจากใบเสร็จขายสด/ใบรับมัดจำ = ลงวันที่บิลเดิม (ภาษีลงบัญชีเดือนนั้นแล้ว · ใบนี้ไม่มี JV)
    //   กติกาเดียวกับคำขอผ่านลิงก์ (skill domain-shark-accounting-cases.md §1.5 [V] — ค่าเริ่มของระบบสำหรับใบเสร็จที่ไม่ใช่ใบย่อ) ◂
    let convDate = new Date();
    if (toDocType === "TAX_INVOICE" && source.docType === "RECEIPT" && !source.sourceDocId) convDate = source.issueDate;
    if (toDocType === "TAX_INVOICE" && source.docType === "DEPOSIT_RECEIPT") {
      const lastPay = await prisma.accountDocumentPayment.findFirst({ where: { documentId: source.id, systemId, voidedAt: null }, orderBy: [{ paidAt: "desc" }, { id: "desc" }], select: { paidAt: true } });
      convDate = lastPay?.paidAt ?? source.issueDate;
    }
    const created = await prisma.$transaction(async (tx) => {
      const newDoc = await tx.accountDocument.create({
        data: {
          tenantId,
          systemId,
          docType: toDocType,
          status: "DRAFT",
          direction: "OUT",
          issueDate: convDate,
          dueDate,
          contactId: source.contactId,
          vatRounding: source.vatRounding, /* TAXOPT F2 */ vatMode: toDocType === "RECEIPT" && tiGrand !== source.grandTotal ? (tiVatAmount > 0 ? "EXCLUDE" : "NONE") : source.vatMode,
          discountAmount: tiDiscount,
          subTotal: tiSubTotal,
          vatAmount: tiVatAmount,
          grandTotal: tiGrand,
          // ACC T1.2 ▸ ใบกำกับ: จุดรับรู้ตามต้นทาง (เดิมไม่คัดลอก = ON_ISSUE เสมอ ⇒ ใบบริการกดออกเองดึงจาก 2205 ผิดบัญชี) ◂
          ...(toDocType === "TAX_INVOICE" ? { vatTiming: source.vatTiming, taxPointBasis: source.taxPointBasis } : {}),
          // §9.3 "การออกเอกสารต่อ": คัดลอกหมายเหตุ/แท็กตามที่ตั้งไว้
          // 🐞 ของเดิมคัดลอก note เสมอ และ **ไม่เคยคัดลอก tags เลย** (แท็กหายทุกครั้งที่แปลงเอกสาร)
          note: settings.policy.copyNotesOnConvert ? source.note : null,
          tags: settings.policy.copyTagsOnConvert ? source.tags : [],
          sourceDocId: source.id,
          createdById: createdById ?? null,
          lines: {
            create: tiLines.map((l, i) => ({
              tenantId,
              systemId,
              sortOrder: i,
              description: l.description,
              qty: l.qty,
              unitName: l.unitName,
              unitPrice: l.unitPrice,
              discount: l.discount,
              vatRateBp: l.vatRateBp,
              amount: l.amount,
              lineKind: l.lineKind,
            })),
          },
        },
      });
      await tx.accountDocumentRelation.create({
        data: {
          tenantId,
          systemId,
          fromId: source.id,
          toId: newDoc.id,
          type: RELATION_FOR[toDocType] ?? "CONVERT",
          amount: toDocType === "RECEIPT" ? tiGrand : source.grandTotal, // audit 1214 R3 ▸ ยอดที่ใบเสร็จถือจริง (หลังหักใบลดหนี้) ◂
        },
      });
      await (await import("./doc-carry")).carryDocExtrasInTx(tx, source.id, newDoc.id); // ACC T6.5–T6.7 ▸ สกุลเงิน · มิติ · ภาษาใบพิมพ์ ◂
      return newDoc;
    });
    return { ok: true, newId: created.id };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "แปลงเอกสารไม่สำเร็จ") };
  }
}

async function computeDueDate(
  tenantId: string,
  systemId: string,
  contactId: string,
  fallbackDays: number,
  basis: DueBasis = "ISSUE",
): Promise<Date> {
  const c = await prisma.accountContact.findFirst({ where: { id: contactId, tenantId, systemId } });
  const days = c?.creditTermDays ?? fallbackDays;
  // ACCOUNT-FIX A6 — "วิธีนับวัน: นับจากสิ้นเดือน" มีผลกับใบแจ้งหนี้ที่แปลงมาด้วย (เดิมอ่านแค่ฟอร์มสร้างเอกสาร)
  if (basis === "MONTH_END") return dueDateMonthEnd(new Date(), days);
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

/** ACCOUNT-FIX A6 — ครบกำหนดแบบ "สิ้นเดือนของวันที่ออก + n วัน" (ปฏิทินไทย) → เที่ยงคืนเวลาไทยของวันนั้น */
export function dueDateMonthEnd(issue: Date, days: number): Date {
  const ymd = new Date(issue.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  return new Date(`${computeDueDateYmd(ymd, days, "MONTH_END")}T00:00:00+07:00`);
}

/**
 * WO 1.4 — "event" ของ JV ใบมัดจำ (โพสต์ที่ตัวเอกสาร ไม่ใช่ที่ payment)
 * รอบแรก = `ISSUE` · หลังยกเลิกการรับเงิน (กลับรายการไปแล้ว n ครั้ง) แล้วรับเงินใหม่ = `ISSUE:R<n>`
 * ถ้าไม่ทำแบบนี้ `alreadyPosted` จะเห็นคีย์เดิมแล้วข้ามการโพสต์เงียบ ๆ ⇒ รับเงินรอบ 2 ไม่ลงบัญชีเลย
 */
async function depositRepostEvent(tx: Prisma.TransactionClient, systemId: string, docId: string): Promise<string> {
  const n = await tx.accountJournalEntry.count({
    where: { systemId, refType: "AccountDocument", refId: docId, journal: "REVERSAL" },
  });
  return n === 0 ? "ISSUE" : `ISSUE:R${n}`;
}

/**
 * ล็อกแถวเอกสาร 1 ใบภายใน transaction (`SELECT … FOR UPDATE`) — WO 9.2 ข้อ 12/14
 *
 * 🔴 ทำไมต้องมี: Postgres ของเราอยู่ระดับ READ COMMITTED ⇒ `findFirst` ใน tx **ไม่กัน**
 *    คำขอที่มาพร้อมกันจากการอ่านค่าเดียวกัน · ทุกที่ที่ตัดสินใจจากยอด/สถานะที่เพิ่งอ่าน
 *    (รับชำระ · ยกเลิกชำระ · ยกเลิกเอกสาร) ต้องล็อกแถวก่อน ไม่งั้นด่านเช็คผ่านได้ทั้งคู่
 * 🔴 ต้องเรียก **ก่อน** อ่านข้อมูลของเอกสารเสมอ · ล็อกจะถูกปล่อยเมื่อ tx จบ (commit/rollback)
 *    ผูก tenantId+systemId ไว้ด้วยเพื่อไม่ให้ id จากร้านอื่นมาจับล็อกแถวเราได้
 */
// CRM C5.4-C ▸ (review round 2 · B1) **สถานะหนี้ของใบแจ้งหนี้ — ฟังก์ชันเดียว** ของทุกทางที่เปลี่ยน "ที่ชำระแล้ว" หรือ "ใบลดหนี้":
//   recordPayment · voidPayment · ออกใบลดหนี้ · ยกเลิกใบลดหนี้ — หนี้จริง = grand − paid − ใบลดหนี้ที่ยังมีผล (F-05)
//   ครบ (paid + CN ≥ grand) = PAID · ยังค้างและเคยรับเงิน = PARTIAL · ไม่เคยรับเงิน = AWAITING_PAYMENT ◂
export function receivableStatusOf(grandTotal: number, paidTotal: number, creditTotal: number): "PAID" | "PARTIAL" | "AWAITING_PAYMENT" {
  if (paidTotal + Math.max(0, creditTotal) >= grandTotal) return "PAID";
  return paidTotal > 0 ? "PARTIAL" : "AWAITING_PAYMENT";
}

/** CRM C5.4-C ▸ Σ ใบลดหนี้ที่ยังมีผลของเอกสาร — อ่านด้วย tx ของผู้เรียก (ใต้ล็อกแถวเอกสารต้นทาง) ◂ */
export async function liveCreditTotalInTx(tx: Prisma.TransactionClient, systemId: string, docId: string): Promise<number> {
  return (await familyCreditInTx(tx, systemId, docId)).grand; // hunt F1: ทั้งครอบครัวใบแจ้งหนี้
}

/**
 * CRM C5.4-C ▸ (review B1) ใบลดหนี้ออก/ถูกยกเลิก ⇒ คิดสถานะของใบแจ้งหนี้ต้นทางใหม่ด้วย `receivableStatusOf` ใต้ล็อกแถวต้นทาง
 *   (ลำดับล็อก: ใบลดหนี้ → ต้นทาง · recordPayment ล็อกเฉพาะต้นทาง ⇒ ไม่ย้อนลำดับ) · เพิ่งกลายเป็น PAID ⇒ `account.invoice.paid`
 *   (คีย์เดียวกับ recordPayment — ครั้งเดียวต่อเอกสาร) · ต้นทางที่ไม่ใช่ใบแจ้งหนี้รอชำระ/ชำระแล้ว = ไม่แตะ ◂
 */
/** round 11 · R10-10: เอกสารลูกของกลุ่มที่ใบลดหนี้กระทบ = ต้นทางที่อ้าง + ใบแจ้งหนี้แม่ของครอบครัว (หัวกลุ่มผูกกับใบแจ้งหนี้) */
async function creditNoteGroupChildIdsInTx(tx: Prisma.TransactionClient, systemId: string, sourceDocId: string): Promise<string[]> {
  const inv = (await invoiceOfDocInTx(tx, systemId, sourceDocId))?.id;
  return [...new Set([sourceDocId, ...(inv ? [inv] : [])])];
}

async function rederiveInvoiceStatusInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, docId: string): Promise<void> {
  // hunt F1: ใบลดหนี้อ้างใบเสร็จ/ใบกำกับ ⇒ คิดที่ใบแจ้งหนี้แม่ของครอบครัว
  const sourceId = (await invoiceOfDocInTx(tx, systemId, docId))?.id;
  if (!sourceId) return;
  await lockDocumentRow(tx, tenantId, systemId, sourceId);
  const src = await tx.accountDocument.findFirst({ where: { id: sourceId, tenantId, systemId }, select: { id: true, docType: true, docNo: true, status: true, grandTotal: true, paidTotal: true } });
  if (!src || src.docType !== "INVOICE" || !["AWAITING_PAYMENT", "PARTIAL", "PAID"].includes(src.status)) return;
  const credit = await liveCreditTotalInTx(tx, systemId, src.id);
  const next = receivableStatusOf(src.grandTotal, src.paidTotal, credit);
  if (next === src.status) return;
  await tx.accountDocument.update({ where: { id: src.id }, data: { status: next } });
  // (review round 3 · 1) ใบลดหนี้ที่ลดหนี้ทั้งใบของใบที่ **ยังไม่เคยรับเงิน** = PAID ได้ (ไม่มีหนี้เหลือ) แต่ "ไม่ได้รับเงิน" ⇒ ไม่ยิง invoice.paid
  if (next === "PAID" && src.paidTotal > 0) {
    await emitOutbox(tx, { tenantId, systemId, type: "account.invoice.paid", idempotencyKey: `account.invoice.paid#${src.id}`, payload: { documentId: src.id, docNo: src.docNo, grandTotalSatang: src.grandTotal, paidTotalSatang: src.paidTotal, creditNoteSatang: credit } });
  }
}

export async function lockDocumentRow(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "AccountDocument"
    WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
}

// บันทึกรับชำระเงิน → ปรับสถานะ PARTIAL/PAID + โพสต์บัญชี + (บริการ) ออกใบกำกับต่องวด
export type RecordPaymentInput = {
  /** ACC T6.5 ▸ รับ/จ่ายสกุลต่างประเทศ (คิดโดย fx.fxPaymentPlan · `amount` = ยอดหนี้ที่ตัดเป็นบาท) ◂ */
  fx?: { fcAmount: number; fxRate: string; fxRateDate: Date; gainLoss: number } | null;
  paidAt?: Date;
  channel?: AccountPayChannel;
  financeAccountId?: string | null;
  amount: number; // เงินเข้าจริง (ไม่รวม WHT)
  whtAmountSatang?: number; // WHT ที่ถูกหัก (ตัดหนี้ด้วย)
  whtRateBp?: number | null;
  /** WO 1.4: ประเภทเงินได้ ม.40 — มีค่า + wht > 0 ⇒ ออกเอกสารภาษีถูกหัก (WTI) อัตโนมัติ */
  whtIncomeType?: AccountWhtIncomeType | null;
  feeAmount?: number; // ค่าธรรมเนียมโอน/gateway
  note?: string | null;
  createdById?: string | null;
  /** WO 1.4: กันบันทึกซ้ำจากการกดปุ่ม/รีทรายซ้ำ — คีย์เดิม = ไม่สร้าง payment/JV ใหม่ */
  idempotencyKey?: string | null;
  /** WO 5.5: รับเงินใบนี้มาจากคำขอชำระเงิน (ลิงก์+QR PromptPay) ใบไหน — null = ทางเรียกเดิมทั้งหมด */
  paymentRequestId?: string | null;
  /** ACC T2.8 ▸ ไม่ออกใบเสร็จอัตโนมัติของงวดนี้ (ผู้เรียกออกใบเสร็จเองแล้ว เช่น รับเงินผ่านใบเสร็จที่แปลงจากใบแจ้งหนี้) ◂ */
  skipAutoReceipt?: boolean;
  /** ACC T3 ▸ รายละเอียดหัก ณ ที่จ่ายของงวด (แผงรับ/จ่าย · REST) — ไม่ส่ง = ระบบคิดฐานเอง (whtInstalmentBaseInTx) ◂ */
  wht?: PaymentWhtExtra | null;
};

/** ACC T3 ▸ หัก ณ ที่จ่ายของงวดหนึ่ง (เพิ่มเติมจากยอด/อัตรา) */
export type PaymentWhtExtra = {
  /** รหัสขยาย (ADVERTISING ฯลฯ) — enum เก็บที่ whtIncomeType */
  code?: string | null;
  /** ฐานที่ผู้เรียกคิดแล้ว (แผงจ่าย) — ไม่ส่ง = คิดใหม่จากบรรทัด */
  baseSatang?: number | null;
  /** NORMAL | EWHT | AGENT — EWHT/AGENT ไม่ออก 50 ทวิ */
  channel?: string | null;
  /** WITHHOLD | PAY_ALWAYS | PAY_ONCE */
  condition?: string | null;
  /** ภาษีที่ร้านออกแทน (ไม่ตัดหนี้) */
  borneSatang?: number;
  ewhtRef?: string | null;
};

/**
 * ACC T3.2 ▸ ฐานหัก ณ ที่จ่ายของงวดจ่าย (ตัวเดียวทุกทาง: รับชำระ · บันทึกจ่าย · ใบวางบิล/รวมจ่าย)
 *   ฐานทั้งใบ = docWhtBase (ก่อน VAT · ธงรายบรรทัด · ไม่มีธง = ไม่นับบรรทัดสินค้า) · หักมัดจำในใบ = ส่วนของมัดจำหักไปแล้วตอนจ่ายมัดจำ (ตัดตามสัดส่วน)
 *   งวด = instalmentWhtBase (สัดส่วนสะสม — รวมทุกงวดเท่าฐานทั้งใบพอดี) · paidBefore = ยอดตัดหนี้ก่อนงวดนี้
 */
export async function whtInstalmentBaseInTx(
  tx: Prisma.TransactionClient,
  systemId: string,
  doc: { id: string; grandTotal: number; paidTotal: number; discountAmount: number; vatMode: string; depositDeducted?: number | null; vatRounding?: string | null },
  tieOff: number,
): Promise<number> {
  // TAXOPT F2 ▸ ฐานก่อน VAT ขึ้นกับวิธีปัดเฉพาะใบราคารวม VAT (ใบแยก VAT: ฐาน = ยอดบรรทัด) — อ่านสำเนาบนใบเมื่อผู้เรียกไม่ได้ส่งมา ◂
  if (doc.vatMode === "INCLUDE" && doc.vatRounding === undefined)
    doc = { ...doc, vatRounding: (await tx.accountDocument.findFirst({ where: { id: doc.id, systemId }, select: { vatRounding: true } }))?.vatRounding ?? null };
  const lines = await tx.accountDocumentLine.findMany({ where: { documentId: doc.id, systemId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { amount: true, vatRateBp: true, whtIncomeType: true, whtRateBp: true, whtIncomeCode: true, lineKind: true } });
  return whtInstalmentBaseOf({ ...doc, lines }, tieOff);
}

/** pure คู่ของ whtInstalmentBaseInTx (บรรทัดโหลดมาแล้ว) */
export function whtInstalmentBaseOf(
  doc: { grandTotal: number; paidTotal: number; discountAmount: number; vatMode: string; depositDeducted?: number | null; vatRounding?: string | null; lines: readonly WhtBaseLine[] },
  tieOff: number,
): number {
  if (doc.lines.length === 0) return Math.max(0, tieOff);
  const full = docWhtBase({ lines: doc.lines, discountAmount: doc.discountAmount, vatMode: doc.vatMode, vatRounding: doc.vatRounding }).base;
  const dep = Math.max(0, doc.depositDeducted ?? 0);
  const eff = dep > 0 && doc.grandTotal + dep > 0 ? Math.round((full * doc.grandTotal) / (doc.grandTotal + dep)) : full;
  return instalmentWhtBase(eff, doc.grandTotal, doc.paidTotal, tieOff);
}

/** ACC T3 ▸ ข้อมูลของเอกสารที่แผงรับ/จ่ายและการบันทึกใช้คิดหัก ณ ที่จ่าย — คิวรีเดียว (บรรทัด + ผู้ติดต่อ + ต้นทาง) */
export type WhtDocContext = {
  id: string;
  direction: "IN" | "OUT";
  grandTotal: number;
  paidTotal: number;
  discountAmount: number;
  vatMode: string;
  depositDeducted: number;
  /** TAXOPT F2 ▸ วิธีปัด VAT บนเอกสาร (null = LINE) ◂ */
  vatRounding?: string | null;
  lines: WhtBaseLine[];
  contact: { whtRecipient: string | null; legalType: string | null; legalEntityType: string | null; country: string | null; taxIdCountry: string | null; whtAgent: boolean } | null;
  /** ยอดตามสัญญา (รวม VAT): ใบสั่งซื้อต้นทาง ถ้ามี · ไม่มี = ยอดเอกสารก่อนหักมัดจำ — ใช้กับขั้นต่ำ 1,000 */
  contractTotal: number;
};

export async function whtDocContext(tenantId: string, systemId: string, docId: string): Promise<WhtDocContext | null> {
  const d = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: {
      id: true, direction: true, grandTotal: true, paidTotal: true, discountAmount: true, vatMode: true, vatRounding: true, depositDeducted: true, sourceDocId: true,
      lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { amount: true, vatRateBp: true, whtIncomeType: true, whtRateBp: true, whtIncomeCode: true, lineKind: true } },
      contact: { select: { whtRecipient: true, legalType: true, legalEntityType: true, country: true, taxIdCountry: true, whtAgent: true } },
    },
  });
  if (!d) return null;
  const src = d.sourceDocId ? await prisma.accountDocument.findFirst({ where: { id: d.sourceDocId, systemId }, select: { docType: true, grandTotal: true } }) : null;
  const own = d.grandTotal + d.depositDeducted;
  return {
    id: d.id, direction: d.direction as "IN" | "OUT", grandTotal: d.grandTotal, paidTotal: d.paidTotal, discountAmount: d.discountAmount, vatMode: d.vatMode, depositDeducted: d.depositDeducted, vatRounding: d.vatRounding,
    lines: d.lines,
    contact: d.contact,
    contractTotal: src && src.docType === "PURCHASE_ORDER" ? Math.max(own, src.grandTotal) : own,
  };
}

/**
 * ACC T3.2 ▸ ฐานหัก ณ ที่จ่ายของ "ยอดค้างทั้งก้อน" ต่อเอกสาร (ใบวางบิล/ใบรวมจ่าย — ลูกหลายใบ) · คิวรีเดียว
 *   เดิมแผงกลุ่มใช้ยอดค้างรวม VAT เป็นฐาน (F4) · ตอนนี้ = ก่อน VAT เฉพาะรายการที่หัก × สัดส่วนของยอดค้าง
 */
export async function whtOutstandingBases(tenantId: string, systemId: string, ids: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const docs = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, id: { in: [...ids] } },
    select: { id: true, grandTotal: true, paidTotal: true, discountAmount: true, vatMode: true, depositDeducted: true, lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { amount: true, vatRateBp: true, whtIncomeType: true, whtRateBp: true, whtIncomeCode: true, lineKind: true } } },
  });
  for (const d of docs) out.set(d.id, whtInstalmentBaseOf(d, Math.max(0, d.grandTotal - d.paidTotal)));
  return out;
}

/** ฐานของงวด: ผู้เรียกส่งมา (แผงจ่ายคิดแล้ว) ชนะ · ไม่ส่ง = คิดจากบรรทัด */
async function whtBaseForInTx(tx: Prisma.TransactionClient, systemId: string, doc: { id: string; grandTotal: number; paidTotal: number; discountAmount: number; vatMode: string; depositDeducted?: number | null }, tieOff: number, extra: PaymentWhtExtra | null | undefined): Promise<number> {
  if (typeof extra?.baseSatang === "number" && extra.baseSatang >= 0) return Math.round(extra.baseSatang);
  return whtInstalmentBaseInTx(tx, systemId, doc, tieOff);
}

/** คอลัมน์ ACC T3 ของแถวการจ่าย */
export function whtPaymentColumns(incomeType: AccountWhtIncomeType | null, extra: PaymentWhtExtra | null | undefined, base: number) {
  const ch = extra?.channel === "EWHT" || extra?.channel === "AGENT" ? extra.channel : "NORMAL";
  const cond = extra?.condition === "PAY_ALWAYS" || extra?.condition === "PAY_ONCE" ? extra.condition : "WITHHOLD";
  return {
    whtIncomeType: incomeType,
    whtIncomeCode: extra?.code ? String(extra.code).slice(0, 40) : null,
    whtBaseSatang: base,
    whtChannel: ch,
    whtCondition: cond,
    whtBorneSatang: Math.max(0, Math.round(extra?.borneSatang ?? 0)),
    ewhtRef: extra?.ewhtRef ? String(extra.ewhtRef).trim().slice(0, 60) || null : null,
  };
}

export async function recordPayment(
  tenantId: string,
  systemId: string,
  id: string,
  input: RecordPaymentInput,
): Promise<{ ok: true; status: AccountDocStatus; paymentId?: string; whtCertNo?: string; warnings?: LegalWarning[] } | { ok: false; reason: string }> {
  if (!input.amount || input.amount <= 0) return { ok: false, reason: "ยอดชำระต้องมากกว่า 0" };
  // ── idempotency: คีย์เดิม = คืนผลเดิม ไม่แตะบัญชี ──
  if (input.idempotencyKey) {
    const dup = await prisma.accountDocumentPayment.findFirst({
      where: { idempotencyKey: input.idempotencyKey, tenantId, systemId },
      select: { id: true, documentId: true, document: { select: { status: true } } },
    });
    if (dup) {
      if (dup.documentId !== id) return { ok: false, reason: "คีย์กันซ้ำนี้ถูกใช้กับเอกสารอื่นแล้ว" };
      return { ok: true, status: dup.document.status, paymentId: dup.id };
    }
  }
  try {
    const settings = await getSettings(tenantId, systemId);
    const r = await prisma.$transaction(async (tx) => {
      openDocNumbering(tx); // CRM C5.4-N ▸ เลขใบกำกับภาษี/WTI จองท้ายธุรกรรม (LOCK ORDER ขั้น 7) ◂
      const r = await recordPaymentInTx(tx, tenantId, systemId, id, input, settings);
      // ACC T2.8 ▸ ใบเสร็จอัตโนมัติของงวดนี้ (ค่าตั้ง receipt.autoOnPayment · ต่อใบ autoReceipt) — ในธุรกรรมเดียวกัน เลขจองท้ายธุรกรรม ◂
      await afterRevenuePaymentInTx(tx, tenantId, systemId, id, r, input, settings);
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [id]); // CRM C5.4-C ▸ round 10 · มติ C: หัวกลุ่มตามใบลูก ◂
      const nos = await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย — ล็อกสุดท้ายของธุรกรรม ◂
      return { ...r, whtCertNo: r.whtCertDocId ? nos.get(r.whtCertDocId) : undefined };
    });
    return { ok: true, status: r.status, paymentId: r.paymentId, whtCertNo: r.whtCertNo, ...(r.warnings?.length ? { warnings: r.warnings } : {}) };
  } catch (e) {
    // audit 1214 S-M4/S-L6 ▸ สองคำขอคีย์เดียวกันแข่งกัน: ฝั่งที่แพ้ชน unique (tenantId, idempotencyKey) ⇒ คืนผลของฝั่งที่ชนะ (เหมือนยิงซ้ำ) ไม่ใช่ error ◂
    if (input.idempotencyKey && (e as { code?: string })?.code === "P2002") {
      const dup = await prisma.accountDocumentPayment.findFirst({
        where: { idempotencyKey: input.idempotencyKey, tenantId, systemId },
        select: { id: true, documentId: true, document: { select: { status: true } } },
      });
      if (dup && dup.documentId === id) return { ok: true, status: dup.document.status, paymentId: dup.id };
    }
    return { ok: false, reason: safeReason(e, "บันทึกชำระไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ (round 10 · มติ B — R9-4/R9-5) บันทึกรับชำระ 1 งวด **ในธุรกรรมของผู้เรียก** (แยกออกจาก recordPayment แบบกลไก — เนื้อในเหมือนเดิมทุกบรรทัด)
 *   recordGroupPayment บันทึกทุกใบลูก + เช็ค + ผูก + หัวกลุ่ม ในธุรกรรมเดียว · ฟอร์มรับชำระบันทึกงวด + เช็คในธุรกรรมเดียว
 *   คีย์กันซ้ำที่มีอยู่แล้ว (อ่านใน tx) = คืนงวดเดิม `duplicate: true` ไม่เขียนอะไร · ล้ม = throw ข้อความไทย ◂
 */
/** audit 1214 S3-H1 ▸ ข้อความปฏิเสธการลงเงินตรงที่หัวกลุ่ม (ใช้ทั้งฝั่งรับและฝั่งจ่าย) ◂ */
export const GROUP_HEAD_PAYMENT_REASON = {
  BILLING_NOTE: "ใบวางบิลรวมต้องรับชำระผ่านปุ่ม “รับชำระ” ของใบวางบิล (ระบบจะกระจายเข้าใบแจ้งหนี้ลูกให้เอง)",
  COMBINED_PAYMENT: "ใบรวมจ่ายต้องบันทึกจ่ายผ่านปุ่ม “บันทึกจ่าย” ของใบรวมจ่าย (ระบบจะกระจายให้บิลลูกเอง)",
} as const;

export async function recordPaymentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  id: string,
  input: RecordPaymentInput,
  settings: Awaited<ReturnType<typeof getSettings>>,
  /**
   * SVC D.2 ▸ (เพิ่มล้วน · ตำแหน่งพารามิเตอร์ — REST/ฟอร์มส่งมาไม่ได้) `glByCaller: true` = ผู้เรียกลงขาบัญชีของงวดนี้เองใน JV ของตัวเอง
   *   (ปิดเงินประกันหอพัก: Dr ประกัน / Cr 1100 / Cr เงิน ในรายการเดียว) ⇒ ไม่เรียก postPayment · ผู้เรียกต้องเขียน `entryId` ของงวดเอง
   *   ไม่ส่ง = เดิมทุกบรรทัด ◂
   */
  internal?: { glByCaller?: boolean },
): Promise<{ status: AccountDocStatus; paymentId: string; whtCertDocId?: string; duplicate: boolean; warnings?: LegalWarning[] }> {
  if (!input.amount || input.amount <= 0) throw new Error("ยอดชำระต้องมากกว่า 0");
  const wht = Math.max(0, input.whtAmountSatang ?? 0);
  if (input.idempotencyKey) {
    const dup = await tx.accountDocumentPayment.findFirst({
      where: { idempotencyKey: input.idempotencyKey, tenantId, systemId },
      select: { id: true, documentId: true, document: { select: { status: true } } },
    });
    if (dup) {
      if (dup.documentId !== id) throw new Error("คีย์กันซ้ำนี้ถูกใช้กับเอกสารอื่นแล้ว");
      return { status: dup.document.status, paymentId: dup.id, duplicate: true };
    }
  }
  let status: AccountDocStatus = "PARTIAL";
  let paymentId = "";
  /** ACC T2.6 ▸ VAT ของใบกำกับที่ออกให้เองในงวดนี้ (บริการ/มัดจำ) — ใช้ทำคำเตือนรับเงินย้อนเดือน ◂ */
  let taxInvoiceVat = 0;
  let paidAtOf: Date = input.paidAt ?? new Date();
  // CRM C5.4-N ▸ เลข WTI ออกตอนท้ายธุรกรรม (finalizeDocNos ของตัวห่อ) — ที่นี่รู้แค่ id ของใบ ◂
  let whtCertDocId: string | undefined;
      // 🔴 WO 9.2 ข้อ 12 — ล็อกแถวเอกสารก่อนอ่านยอด (SELECT … FOR UPDATE)
      //    ก่อนหน้านี้ 2 คำขอที่มาพร้อมกันอ่าน `paidTotal` ค่าเดียวกัน (READ COMMITTED) แล้ว
      //    **ผ่านด่าน "ยอดชำระเกินยอดคงเหลือ" ทั้งคู่** → ได้ payment 2 ใบเต็มยอด + JV 2 ชุด
      //    (วัดจริงด้วย Promise.all ใน qc-acc-v2-security S12) · ล็อกที่นี่ทำให้คำขอที่สอง
      //    รอจน tx แรก commit แล้วค่อยอ่าน paidTotal ที่อัปเดตแล้ว → ตกด่านตามที่ควรเป็น
      await lockDocumentRow(tx, tenantId, systemId, id);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, [id]); // round 11 · LOCK ORDER ขั้น 4 (ก่อนลงบัญชี)
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      // audit 1214 S3-H1 ▸ หัวกลุ่ม (ใบวางบิล/ใบรวมจ่าย) ไม่มี GL ของตัวเอง — ลงเงินตรงที่หัวกลุ่ม = ลูกหนี้/เจ้าหนี้ใน GL ลดแต่ใบลูกยังค้าง
      //   ด่านเดียวของทุกทาง (ฟอร์ม · กระทบยอด · เช็คผูกเอกสาร · ระบบอื่น) — ต้องรับ/จ่ายผ่านปุ่มของกลุ่ม (recordGroupPayment กระจายเข้าใบลูก) ◂
      if (doc.docType === "BILLING_NOTE" || doc.docType === "COMBINED_PAYMENT") throw new Error(GROUP_HEAD_PAYMENT_REASON[doc.docType]);
      if (!["AWAITING_PAYMENT", "PARTIAL"].includes(doc.status))
        throw new Error("เอกสารนี้รับชำระไม่ได้ในสถานะปัจจุบัน");
      // §9.3 ล็อกข้อมูลก่อนวันที่ — ตรวจที่ "วันที่รับเงิน" (บอกก่อนสร้างแถว payment จะได้ไม่ต้องม้วนกลับ)
      assertNotLockedWith(settings.policy.lockBeforeDate, input.paidAt ?? new Date());
      // A5: paidTotal = ยอดที่ตัดหนี้ (เงินเข้า + WHT ถูกหัก) — กันเกินยอด
      const tieOff = input.amount + wht;
      // F-05: หนี้จริง = grandTotal − ที่ชำระแล้ว − ใบลดหนี้ที่ออกแล้ว (กันรับเงินเกินจน GL ลูกหนี้ติดลบ)
      // CRM C5.4-C ▸ (hunt F1) ใบลดหนี้ของทั้งครอบครัว (ใบแจ้งหนี้ + ใบเสร็จ/ใบกำกับที่แปลงจากมัน) ◂
      const cnTotal = (await familyCreditInTx(tx, systemId, id)).grand;
      const remain = Math.max(0, doc.grandTotal - doc.paidTotal - cnTotal);
      if (tieOff > remain + (remain > 0 ? 1 : 0)) // เผื่อ rounding 1 สตางค์ — round 6 · F7: เฉพาะเมื่อยังมีหนี้ค้าง
        throw new Error("ยอดชำระเกินยอดคงเหลือ");
      const payment = await tx.accountDocumentPayment.create({
        data: {
          tenantId,
          systemId,
          documentId: id,
          paidAt: input.paidAt ?? new Date(),
          channel: input.channel ?? "TRANSFER",
          financeAccountId: input.financeAccountId ?? null,
          amount: input.amount,
          whtAmountSatang: wht,
          whtRateBp: input.whtRateBp ?? null,
          ...(wht > 0 ? whtPaymentColumns(input.whtIncomeType ?? null, input.wht, await whtBaseForInTx(tx, systemId, doc, tieOff, input.wht)) : {}),
          feeAmount: Math.max(0, input.feeAmount ?? 0),
          ...(input.fx ? { fcAmount: input.fx.fcAmount, fxRate: input.fx.fxRate, fxRateDate: input.fx.fxRateDate, fxGainLoss: input.fx.gainLoss } : {}), // ACC T6.5 ◂
          note: input.note ?? null,
          createdById: input.createdById ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
          paymentRequestId: input.paymentRequestId ?? null,
        },
      });
      paymentId = payment.id;
      paidAtOf = payment.paidAt;
      const newPaid = doc.paidTotal + tieOff;
      // CRM C5.4-C ▸ L2-M3 (ฝั่งบัญชี · ขั้นต่ำ): หนี้ของใบแจ้งหนี้ที่มีใบลดหนี้ = grand − CN (F-05 ข้างบน) ⇒ "ครบ" ต้องนับใบลดหนี้ด้วย
      //   เดิม newPaid ≥ grandTotal ไม่มีวันจริง ⇒ ค้าง PARTIAL ตลอดไป + ไม่มี account.invoice.paid (แถวปิดยอด WHT ของ CRM ไม่เกิด) ◂
      const fullyPaid = newPaid + (doc.docType === "DEPOSIT_RECEIPT" ? 0 : cnTotal) >= doc.grandTotal;
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);

      if (doc.docType === "DEPOSIT_RECEIPT") {
        // F2: รับเงินมัดจำ → รับครบ = AWAITING_DEDUCT (รอหักในใบแจ้งหนี้) · โพสต์ Dr เงิน/Cr 2110/Cr 2200
        status = fullyPaid ? "AWAITING_DEDUCT" : "PARTIAL";
        await tx.accountDocument.update({ where: { id }, data: { paidTotal: newPaid, status } });
        // มัดจำโพสต์เต็มก้อนเมื่อรับครบ (เงินสด Dr = grandTotal) — postDocument อ่าน finance account จาก payment
        //   ACC T2.6 ▸ JV ลงวันที่รับเงินครบ (gl.ts DEPOSIT_RECEIPT) · ใบกำกับของเงินมัดจำออกให้เองตามค่าตั้ง (ลงวันเดียวกัน) ◂
        if (fullyPaid) {
          await postDocument(ctx, id, tx, { event: await depositRepostEvent(tx, systemId, id) });
          if (settings.vatRegistered && settings.doc.autoTaxInvoice.depositOnReceipt && doc.vatMode !== "NONE" && doc.vatAmount > 0)
            taxInvoiceVat += await issueDepositTaxInvoiceInTx(tx, tenantId, systemId, id, payment.id, payment.paidAt);
        }
      } else {
        status = receivableStatusOf(doc.grandTotal, newPaid, cnTotal); // CRM C5.4-C ▸ ฟังก์ชันสถานะเดียว (review B1) ◂
        await tx.accountDocument.update({ where: { id }, data: { paidTotal: newPaid, status } });
        // ── A5: โพสต์บัญชีการชำระ (Dr เงิน/WHT/fee, Cr ลูกหนี้ + โอน VAT ถ้า ON_PAYMENT) ──
        if (!internal?.glByCaller) await postPayment(ctx, payment.id, tx); // SVC D.2 ▸ glByCaller = ขาบัญชีอยู่ใน JV ของผู้เรียก ◂
        // ── A1: บริการ (ON_PAYMENT) + จด VAT → ออกใบกำกับภาษีต่อ payment งวดนี้ ──
        //    WO 8.1 (§9.2): เคารพนโยบาย "ออกใบกำกับภาษีอัตโนมัติเมื่อ …" ของหน้าตั้งค่า
        //    ค่าเริ่มต้น = ON_PAYMENT ⇒ ร้านที่ไม่เคยแตะตั้งค่า พฤติกรรมเหมือนเดิมเป๊ะ
        //    MANUAL/ON_INVOICE = ไม่ออกให้อัตโนมัติตอนรับเงิน (staff กดออกเองจากหน้าเอกสาร)
        //    ACC T1.2 ▸ ต่อชนิดบรรทัด: ปล่อยเฉพาะ VAT บริการที่ยังพัก (2210) ตามสัดส่วนงวด — ใบผสมที่สินค้าออกใบกำกับไปแล้วไม่ปล่อยซ้ำ
        //      (เดิมเช็ก vatTiming ของทั้งใบ = ON_PAYMENT · ตอนนี้ดูยอดพักบริการจริงจาก GL — ใบบริการล้วนเหมือนเดิม) ◂
        if (
          settings.vatRegistered &&
          settings.doc.autoTaxInvoice.mode === "ON_PAYMENT" &&
          doc.vatMode !== "NONE" &&
          doc.docType === "INVOICE"
        ) {
          taxInvoiceVat += await issueServiceTaxInvoice(tx, tenantId, systemId, doc, payment.id, tieOff, fullyPaid, payment.paidAt);
        }
      }

      // ── WO 1.4 §5.2 F: ลูกค้าหักภาษี ณ ที่จ่าย → ออกเอกสารภาษีถูกหัก (WTI) อัตโนมัติ ──
      //    ฐานเงินได้จริง = ส่วนของ subTotal ตามสัดส่วนที่ตัดหนี้งวดนี้ (ไม่ย้อนจาก wht/rate — ปัดเศษเพี้ยน)
      if (wht > 0 && input.whtIncomeType) {
        // ACC T3.2 ▸ ฐานของงวด = ก่อน VAT เฉพาะรายการที่ถูกหัก · สัดส่วนสะสม (เดิม subTotal ทั้งใบ × สัดส่วน ปัดต่องวด — รวมสินค้า/ไม่หักส่วนลดท้ายบิล) ◂
        const base = payment.whtBaseSatang ?? (await whtBaseForInTx(tx, systemId, doc, tieOff, input.wht));
        const cert = await issueWhtCreditCert(tx, { tenantId, systemId }, {
          documentId: id,
          paymentId: payment.id,
          whtAmount: wht,
          whtRateBp: input.whtRateBp ?? null,
          incomeType: input.whtIncomeType,
          base,
          issueDate: payment.paidAt,
        });
        whtCertDocId = cert.id;
      }
      // ── WO 8.3 (§9.5 "แอปภายนอก/API"): เหตุการณ์บัญชีออกทาง webhook ของแพลตฟอร์ม ──
      //    emit ใน tx เดียวกับการชำระ (transactional outbox) ⇒ เงินรอด = event รอด · idempotent ต่อ paymentId
      // 🔴 WO 9.3: เดิมเรียก emitOutbox ทีละตัว = 2 คำสั่ง/event (findUnique + create) → สูงสุด 4 คำสั่ง
      //    ใน tx ที่ล็อกแถวเอกสารอยู่ (WO 9.2 เพิ่มการล็อกกันรับชำระซ้อน) ⇒ ยิงชุดเดียว 1 คำสั่งแทน
      //    ทั้ง 2 ชนิดยังแยกกันเหมือนเดิม (ผู้สมัคร webhook คนละรายการ) — เปลี่ยนแค่วิธีเขียนลงตาราง
      await emitOutboxMany(tx, [
        {
          tenantId,
          type: "account.payment.recorded",
          idempotencyKey: `account.payment.recorded#${payment.id}`,
          payload: { documentId: id, paymentId: payment.id, amountSatang: input.amount, docType: doc.docType },
          systemId,
        },
        ...(status === "PAID" && doc.docType === "INVOICE"
          ? [
              {
                tenantId,
                type: "account.invoice.paid",
                idempotencyKey: `account.invoice.paid#${id}`,
                // CRM C5.4-C ▸ (review round 3) + ยอดที่ตัดหนี้แล้ว + ใบลดหนี้ที่ยังมีผล (additive) ◂
                payload: { documentId: id, docNo: doc.docNo, grandTotalSatang: doc.grandTotal, paidTotalSatang: newPaid, creditNoteSatang: cnTotal },
                systemId,
              },
            ]
          : []),
      ]);
  return { status, paymentId, whtCertDocId, duplicate: false, warnings: paymentTaxInvoiceWarnings(paidAtOf, taxInvoiceVat, accountNow()) };
}

// ─────────────────── WO 8.3 (§9.5) — เหตุการณ์บัญชีสำหรับ webhook ขาออก ───────────────────
//
// 🔴 เพิ่ม event ใหม่ **ต้องลงทะเบียน consumer** ที่ `src/lib/outbox-consumers.ts` ด้วยเสมอ
//    ไม่งั้น event ค้าง PENDING ตลอดกาล + webhook ไม่เคยถูกยิง (บทเรียน 30 ส.ค. — ติ๊กคู่ ✓✓ ไม่ขึ้น)
//    และป้ายไทยต้องอยู่ใน `src/lib/webhooks/labels.ts` ไม่งั้นร้านเลือกสมัครไม่ได้
export async function emitAccountEvent(input: {
  tenantId: string;
  systemId: string;
  type: "account.document.approved" | "account.period.closed";
  idempotencyKey: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await emitOutbox(tx, {
      tenantId: input.tenantId,
      type: input.type,
      idempotencyKey: input.idempotencyKey,
      payload: input.payload,
      systemId: input.systemId,
    });
  });
}

// ─────────────────── ACC T1.2 · ใบกำกับพร้อมใบแจ้งหนี้ / ปล่อย VAT ที่พัก ───────────────────

export type TogetherPlan = { kinds: { goods: boolean; service: boolean }; vat: number };

/**
 * แผน "ออกใบกำกับภาษีพร้อมกัน" ตอนออกเอกสาร (pure บนแถวที่โหลดแล้ว) · null = ไม่ออก
 *   ใบแจ้งหนี้: ชนิดที่ครอบ = kindsAtIssue(สวิตช์ต่อใบ, ค่าตั้ง) และต้องมี VAT ของชนิดนั้น
 *   ใบเสร็จขายสด: เฉพาะสวิตช์ต่อใบ = true (VAT เข้า 2200 ตอนออกอยู่แล้ว — ออกแค่เอกสาร)
 *   ต้องจด VAT · ใบมี VAT · ไม่ใช่ใบของหอ (ทางหอมีใบกำกับของตัวเอง)
 */
export function taxInvoiceTogetherPlan(
  doc: {
    docType: AccountDocType;
    vatMode: AccountVatMode;
    vatAmount: number;
    discountAmount: number;
    autoTaxInvoice: boolean | null;
    sourceDocId: string | null;
    source: AccountDocSource;
    vatTiming: AccountVatTiming;
    taxPointBasis: AccountVatTiming | null;
    vatRounding?: string | null; // TAXOPT F2 ◂
    lines: { amount: number; vatRateBp: number; lineKind: AccountLineKind | null }[];
  },
  settings: Awaited<ReturnType<typeof getSettings>>,
): TogetherPlan | null {
  if (!settings.vatRegistered || doc.vatMode === "NONE" || doc.vatAmount <= 0 || doc.source === "DORM") return null;
  if (doc.docType === "RECEIPT") {
    if (doc.autoTaxInvoice !== true || doc.sourceDocId) return null;
    return { kinds: { goods: true, service: true }, vat: doc.vatAmount };
  }
  if (doc.docType !== "INVOICE") return null;
  const k = kindsAtIssue(doc.autoTaxInvoice, { goodsOnIssue: settings.doc.autoTaxInvoice.goodsOnIssue, mode: settings.doc.autoTaxInvoice.mode });
  if (!k.goods && !k.service) return null;
  const timing = doc.taxPointBasis ?? doc.vatTiming;
  const raw = rawVatByKindOf(doc.lines, doc.vatMode, doc.discountAmount, settings.vatRateBp, timing, doc.vatRounding);
  const vat = (k.goods ? raw.goods : 0) + (k.service ? raw.service : 0);
  if (vat <= 0) return null;
  return { kinds: { goods: k.goods && raw.goods > 0, service: k.service && raw.service > 0 }, vat };
}

function rawVatByKindOf(
  lines: readonly { amount: number; vatRateBp: number; lineKind: AccountLineKind | string | null }[],
  vatMode: AccountVatMode,
  discountAmount: number,
  vatRateBp: number,
  timing: AccountVatTiming | string | null,
  vatRounding?: string | null, // TAXOPT F2 ▸ สำเนาบนเอกสาร (null = LINE) ◂
): KindSplit & { goodsNet: number; serviceNet: number } {
  const t = computeTotals({
    lines: lines.map((l) => ({ description: "", qty: 1, unitPrice: l.amount, discount: 0, vatRateBp: l.vatRateBp })),
    discountAmount,
    vatMode,
    vatRegistered: true,
    vatRateBp,
    vatRounding,
  });
  const out = { goods: 0, service: 0, goodsNet: 0, serviceNet: 0 };
  lines.forEach((l, i) => {
    const k: LineKind = resolveLineKind(l.lineKind, null, timing);
    const b = t.lines[i];
    if (!b) return;
    if (k === "GOODS") { out.goods += b.vat; out.goodsNet += b.net; } else { out.service += b.vat; out.serviceNet += b.net; }
  });
  return out;
}

/**
 * ออกใบกำกับภาษีของ VAT ที่ยังพักของใบแจ้งหนี้ (ชนิดที่เลือก) ในธุรกรรมของผู้เรียก + ลงบัญชี Dr 2205/2210 · Cr 2200 ลงวันที่ `date`
 *   ใช้ทั้ง "ออกใบกำกับพร้อมกัน" ตอนออกใบแจ้งหนี้ และ "ปล่อย VAT ที่ค้างพัก" (tax-point.releaseParkedVat)
 *   ปล่อยเต็มชนิด = คัดลอกบรรทัดของชนิดนั้น · ปล่อยบางส่วน = บรรทัดสรุป 1 บรรทัดต่อชนิด
 *   คืน null เมื่อไม่มีอะไรพักให้ปล่อย
 */
export async function issueReleaseTaxInvoiceInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  invoiceId: string,
  kinds: { goods: boolean; service: boolean },
  date: Date,
  opts: { note?: string | null } = {},
): Promise<{ id: string; docNo: string; vatAmount: number; goods: number; service: number } | null> {
  const inv = await tx.accountDocument.findFirst({ where: { id: invoiceId, tenantId, systemId }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  if (!inv || inv.docType !== "INVOICE") throw new Error("ไม่พบใบแจ้งหนี้");
  const p = (await parkedVatOf({ tenantId, systemId }, [invoiceId], tx)).get(invoiceId);
  if (!p) return null;
  const rel = { goods: kinds.goods ? Math.max(0, p.goods) : 0, service: kinds.service ? Math.max(0, p.service) : 0 };
  const vat = rel.goods + rel.service;
  if (vat <= 0) return null;
  const timing = inv.taxPointBasis ?? inv.vatTiming;
  const vatRateBp = await vatRateBpAt({ tenantId, systemId }, inv.issueDate, tx); // audit 1214 REL §5 ▸ ใน tx ◂
  const raw = rawVatByKindOf(inv.lines, inv.vatMode, inv.discountAmount, vatRateBp, timing, inv.vatRounding);
  const baseOf = (k: LineKind, v: number) => {
    const rv = k === "GOODS" ? raw.goods : raw.service;
    const rn = k === "GOODS" ? raw.goodsNet : raw.serviceNet;
    return rv > 0 ? Math.round((v * rn) / rv) : 0;
  };
  type NewLine = { description: string; qty: Prisma.Decimal | number; unitName: string | null; unitPrice: number; discount: number; vatRateBp: number; amount: number; productId: string | null; lineKind: AccountLineKind };
  const newLines: NewLine[] = [];
  let base = 0;
  for (const k of ["GOODS", "SERVICE"] as const) {
    const v = k === "GOODS" ? rel.goods : rel.service;
    if (v <= 0) continue;
    const full = v === (k === "GOODS" ? p.goodsAtIssue : p.serviceAtIssue);
    const b = baseOf(k, v);
    base += b;
    if (full) {
      for (const l of inv.lines) {
        if (resolveLineKind(l.lineKind, null, timing) !== k) continue;
        newLines.push({ description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice, discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: l.productId, lineKind: k });
      }
    } else {
      newLines.push({
        description: `ภาษีขายส่วนที่ยังค้าง (${k === "GOODS" ? "สินค้า" : "บริการ"}) ตามใบแจ้งหนี้ ${inv.docNo ?? ""}`.trim(),
        qty: 1, unitName: null, unitPrice: b, discount: 0, vatRateBp, amount: b, productId: null, lineKind: k,
      });
    }
  }
  // ฐานข้อมูลให้ใบแจ้งหนี้ 1 ใบมีใบกำกับที่ไม่ใช่ของงวดรับเงินได้ 1 ใบ (AccountDocument_taxinvoice_source_uniq) — บอกเป็นข้อความแทนการชนดัชนี
  const own = await tx.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: invoiceId, sourcePaymentId: null, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { docNo: true, status: true } });
  if (own) throw new Error(`ใบแจ้งหนี้นี้มีใบกำกับภาษี${own.status === "DRAFT" ? " (ร่าง/คำขอที่รออนุมัติ)" : ""} ${own.docNo ?? ""} อยู่แล้ว — ภาษีที่ยังพักออกใบกำกับตามงวดรับชำระ หรืออนุมัติ/ยกเลิกใบเดิมก่อน`);
  const tiTiming: AccountVatTiming = rel.goods > 0 ? "ON_ISSUE" : "ON_PAYMENT";
  const docNo = await nextDocNo(tx, tenantId, systemId, "TAX_INVOICE", date);
  const ti = await tx.accountDocument.create({
    data: {
      tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo,
      issueDate: date, contactId: inv.contactId,
      contactSnapshot: (inv.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: inv.vatRounding, /* TAXOPT F2 */ vatMode: inv.vatMode, vatTiming: tiTiming, taxPointBasis: tiTiming,
      subTotal: base, vatAmount: vat, grandTotal: base + vat,
      sourceDocId: inv.id, note: opts.note ?? null,
      lines: { create: newLines.map((l, i) => ({ tenantId, systemId, sortOrder: i, ...l })) },
    },
  });
  await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: inv.id, toId: ti.id, type: "TAX_FOR", amount: base + vat } });
  await postTaxInvoice({ tenantId, systemId }, ti.id, tx);
  return { id: ti.id, docNo, vatAmount: vat, goods: rel.goods, service: rel.service };
}

/**
 * ACC T1.2 ▸ ปล่อย VAT ที่พักของใบแจ้งหนี้ 1 ใบ (ธุรกรรมของใบนั้น) — ตัวทำงานของ tax-point.releaseParkedVat
 *   ล็อกแถว · ตรวจสถานะ/ใบหอ/ช่วงล็อก · ออกใบกำกับ · บันทึกผู้ยืนยันคำเตือนวันที่ (AuditLog) ในธุรกรรมเดียว
 */
export async function releaseParkedVatOne(
  ctx: { tenantId: string; systemId: string },
  id: string,
  o: { kinds: { goods: boolean; service: boolean }; date: Date | "INVOICE_DATE"; note: string; ack: LegalAck; warning: LegalWarning; lockBeforeDate: Date | null },
): Promise<{ documentId: string; docNo: string | null; taxInvoiceId: string; taxInvoiceNo: string; vat: number; goods: number; service: number; date: Date }> {
  const { tenantId, systemId } = ctx;
  return prisma.$transaction(async (tx) => {
    await lockDocumentRow(tx, tenantId, systemId, id);
    const inv = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { docType: true, status: true, docNo: true, issueDate: true, source: true } });
    if (!inv || inv.docType !== "INVOICE") throw new Error("ไม่พบใบแจ้งหนี้");
    if (inv.status === "DRAFT" || inv.status === "VOIDED" || inv.status === "CANCELLED") throw new Error("ใบแจ้งหนี้ยังไม่ออกหรือถูกยกเลิกแล้ว");
    if (inv.source === "DORM") throw new Error("ใบแจ้งหนี้ของหอพัก — ออกใบกำกับทางของหอ");
    const date = o.date === "INVOICE_DATE" ? inv.issueDate : o.date;
    assertNotLockedWith(o.lockBeforeDate, date);
    const ti = await issueReleaseTaxInvoiceInTx(tx, tenantId, systemId, id, o.kinds, date, { note: o.note });
    if (!ti) throw new Error("ไม่มีภาษีขายที่พักอยู่ของชนิดที่เลือก");
    await recordLegalAckInTx(tx, { tenantId, ack: o.ack, op: "account.vat.release", targetType: "AccountDocument", targetId: id, warnings: [o.warning] });
    return { documentId: id, docNo: inv.docNo, taxInvoiceId: ti.id, taxInvoiceNo: ti.docNo, vat: ti.vatAmount, goods: ti.goods, service: ti.service, date };
  });
}

/** ใบเสร็จขายสด + สวิตช์ "ออกใบกำกับพร้อมกัน": ออกเอกสารใบกำกับจากใบเสร็จ (VAT เข้า 2200 แล้วตอนออกใบเสร็จ — ไม่มี JV เพิ่ม) */
async function issueReceiptTaxInvoiceInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, receiptId: string): Promise<void> {
  const rc = await tx.accountDocument.findFirst({ where: { id: receiptId, tenantId, systemId }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  if (!rc) return;
  const exists = await tx.accountDocument.count({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: rc.id, status: { notIn: ["VOIDED", "CANCELLED"] } } });
  if (exists > 0) return;
  const docNo = await nextDocNo(tx, tenantId, systemId, "TAX_INVOICE", rc.issueDate);
  const ti = await tx.accountDocument.create({
    data: {
      tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo,
      issueDate: rc.issueDate, contactId: rc.contactId,
      contactSnapshot: (rc.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: rc.vatRounding, /* TAXOPT F2 */ vatMode: rc.vatMode, vatTiming: rc.vatTiming, taxPointBasis: rc.taxPointBasis,
      discountAmount: rc.discountAmount, subTotal: rc.subTotal, vatAmount: rc.vatAmount, grandTotal: rc.grandTotal,
      sourceDocId: rc.id,
      lines: {
        create: rc.lines.map((l, i) => ({
          tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
          discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: l.productId, lineKind: l.lineKind,
        })),
      },
    },
  });
  await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: rc.id, toId: ti.id, type: "TAX_FOR", amount: rc.grandTotal } });
  await postTaxInvoice({ tenantId, systemId }, ti.id, tx); // ต้นทางใบเสร็จ = ข้าม (VAT อยู่ 2200 แล้ว)
}

// A1: สร้าง+ออกใบกำกับภาษี (บริการ) ต่อ payment งวดที่รับ (1 payment = 1 ใบกำกับ) + โพสต์ VAT
async function issueServiceTaxInvoice(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  invoice: { id: string; contactId: string | null; contactSnapshot: unknown; vatMode: AccountVatMode; vatAmount: number; grandTotal: number },
  paymentId: string,
  tieOff: number, // ยอดที่ตัดหนี้งวดนี้ (เงิน + WHT)
  fullyPaid = false,
  /** ACC T2.6 ▸ วันที่รับเงินของงวดนี้ (payment.paidAt) = วันที่ใบกำกับ + วันที่ JV โอน 2210→2200 (เดิม new Date() = วันที่กดบันทึก) ◂ */
  paidAt: Date = new Date(),
): Promise<number> {
  // แบ่งสัดส่วน VAT ของงวดนี้ตามสัดส่วนที่รับต่อยอดเต็มใบ (แสดงบนเอกสาร — journal จริงอยู่ใน gl)
  const portion = invoice.grandTotal > 0 ? tieOff / invoice.grandTotal : 0;
  // ACC T1.2 ▸ ปล่อยเฉพาะ VAT บริการที่ยังพัก: งวดปกติ = min(คงพัก, round(VAT บริการตอนออกใบ × สัดส่วน)) · งวดที่ชำระครบ = ที่เหลือทั้งหมด
  //   (ผลรวมทุกงวด = VAT บริการเป๊ะ) · ใบบริการล้วนสูตรเดิม (ฐาน = ยอดตัดหนี้ − VAT) · ใบผสม: ฐาน = VAT × (ฐานบริการ/VAT บริการ) ◂
  const pk = (await parkedVatOf({ tenantId, systemId }, [invoice.id], tx)).get(invoice.id);
  const svcLeft = Math.max(0, pk?.service ?? 0);
  if (!pk || svcLeft <= 0) return 0;
  const pureService = pk.goodsAtIssue === 0;
  // ACC T2.6 ▸ ส่วนของงวด = VAT บริการที่พักตอนออก × สัดส่วน (เดิมใบบริการล้วนใช้ VAT ทั้งใบ ⇒ ใบที่หักมัดจำ งวดแรกปล่อยเกินส่วน
  //   เพราะ VAT ของมัดจำออกใบกำกับไปแล้วตอนรับมัดจำ · ใบไม่มีมัดจำ: พักตอนออก = VAT ทั้งใบ = เท่าเดิม) ◂
  const want = Math.round(pk.serviceAtIssue * portion);
  const vatPortion = fullyPaid ? svcLeft : Math.min(svcLeft, want);
  if (vatPortion <= 0) return 0;
  const full = await tx.accountDocument.findFirst({
    where: { id: invoice.id },
    select: {
      docNo: true, discountAmount: true, vatTiming: true, taxPointBasis: true, issueDate: true, vatRounding: true,
      lines: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, qty: true, unitName: true, unitPrice: true, discount: true, amount: true, vatRateBp: true, lineKind: true, productId: true } },
    },
  });
  const timing = full?.taxPointBasis ?? full?.vatTiming ?? "ON_PAYMENT";
  let base = Math.max(0, tieOff - vatPortion);
  if (!pureService) {
    const rate = await vatRateBpAt({ tenantId, systemId }, full?.issueDate ?? accountNow(), tx); // audit 1214 REL §5 ▸ ใน tx ◂
    const raw = rawVatByKindOf(full?.lines ?? [], invoice.vatMode, full?.discountAmount ?? 0, rate, timing, full?.vatRounding);
    base = raw.service > 0 ? Math.round((vatPortion * raw.serviceNet) / raw.service) : 0;
  }
  const grand = base + vatPortion;
  // ACC T2.6 ▸ วันที่ใบกำกับ = วันที่รับเงิน (ม.78/1(1) ความรับผิดเกิดเมื่อได้รับชำระ · ม.86 ออกใบกำกับในทันทีที่ความรับผิดเกิด) ◂
  const issueDate = paidAt;
  // ACC T0.2 / T2.6 ▸ อัตราบนบรรทัด = อัตรามาตรฐานจากตารางค่ากฎหมาย ณ วันรับเงิน (เดิมฝัง 700 · ต่อมา = วันที่กดบันทึก) ◂
  const lineVatBp = invoice.vatMode === "NONE" ? 0 : await vatRateBpAt({ tenantId, systemId }, issueDate, tx); // audit 1214 REL §5 ▸ ใน tx ◂
  // ACC T2.6 ▸ บรรทัด = บรรทัดบริการของใบแจ้งหนี้ (ไม่ใช่บรรทัดเดียวแบบกลาง) · สินค้าที่ออกใบกำกับไปพร้อมใบแจ้งหนี้แล้ว (T1.2) ไม่ซ้ำ
  //   ฐานงวดนี้แบ่งตามน้ำหนักบรรทัด **แบบสะสม**: ยอดสะสมของบรรทัด i หลังงวดนี้ = ส่วนแบ่งของ (ฐานงวดก่อน ๆ + ฐานงวดนี้) ตามน้ำหนัก
  //   (เศษเหลือมากสุด) ลบที่ใบก่อน ๆ ได้ไปแล้ว ⇒ Σ บรรทัด = ฐานงวดนี้เป๊ะ และงวดสุดท้ายได้เศษที่เหลือของทุกบรรทัด ◂
  const svcLinesAll = (full?.lines ?? []).filter((l) => resolveLineKind(l.lineKind, null, timing) === "SERVICE");
  const svcVatable = svcLinesAll.filter((l) => l.vatRateBp > 0);
  const svcLines = svcVatable.length > 0 ? svcVatable : svcLinesAll;
  const prevTis = await tx.accountDocument.findMany({
    where: { systemId, docType: "TAX_INVOICE", sourceDocId: invoice.id, sourcePaymentId: { not: null }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
    select: { subTotal: true, lines: { select: { sortOrder: true, amount: true } } },
  });
  const prevBase = prevTis.reduce((n, t) => n + t.subTotal, 0);
  const prevByLine = new Map<number, number>();
  for (const t of prevTis) for (const l of t.lines) prevByLine.set(l.sortOrder, (prevByLine.get(l.sortOrder) ?? 0) + l.amount);
  const weights = svcLines.map((l) => Math.max(0, l.amount));
  const cum = allocateByWeight(prevBase + base, weights);
  let amounts = svcLines.map((_, i) => cum[i] - (prevByLine.get(i) ?? 0));
  // ใบก่อน ๆ ออกด้วยสูตรเดิม (บรรทัดเดียว) หรือสะสมติดลบ ⇒ แบ่งเฉพาะฐานงวดนี้ตรง ๆ
  if (amounts.some((a) => a < 0) || amounts.reduce((n, a) => n + a, 0) !== base) amounts = allocateByWeight(base, weights);
  const portionPct = invoice.grandTotal > 0 ? Math.min(100, (tieOff / invoice.grandTotal) * 100) : 100;
  const newLines =
    svcLines.length === 0
      ? [{ description: `ค่าบริการตามใบแจ้งหนี้ ${full?.docNo ?? ""} (รับชำระงวดนี้)`.trim(), qty: 1, unitName: null as string | null, unitPrice: base, discount: 0, amount: base, productId: null as string | null }]
      : svcLines.map((l, i) => {
          const whole = amounts[i] === l.amount && l.discount >= 0;
          return whole
            ? { description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice, discount: l.discount, amount: l.amount, productId: l.productId }
            : {
                // ส่วนของงวด: ยกชื่อ/จำนวน/ราคาของบรรทัดเดิมไว้ในคำอธิบาย · จำนวน 1 × ยอดของงวด (ฐานตรงกับยอดบรรทัดเสมอ)
                description: `${l.description} (${prevTis.length === 0 && fullyPaid ? "มูลค่าหลังหักส่วนลด/เงินมัดจำตามใบแจ้งหนี้" : `ส่วนที่รับชำระงวดนี้ ~${portionPct.toFixed(2)}%`} · ${Number(l.qty)}${l.unitName ? ` ${l.unitName}` : ""} × ฿${(l.unitPrice / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })})`,
                qty: 1, unitName: null, unitPrice: amounts[i], discount: 0, amount: amounts[i], productId: l.productId,
              };
        });
  // CRM C5.4-N ▸ เลขใบกำกับภาษีจองท้ายธุรกรรม (finalizeDocNos · LOCK ORDER ขั้น 7) — ไม่ถือแถวตัวนับระหว่างลงบัญชี ◂
  const taxInv = await tx.accountDocument.create({
    data: {
      tenantId,
      systemId,
      docType: "TAX_INVOICE",
      status: "ISSUED",
      direction: "OUT",
      docNo: null,
      issueDate,
      contactId: invoice.contactId,
      contactSnapshot: (invoice.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: full?.vatRounding ?? null, /* TAXOPT F2 */ vatMode: invoice.vatMode,
      vatTiming: "ON_PAYMENT",
      taxPointBasis: "ON_PAYMENT",
      subTotal: base,
      vatAmount: vatPortion,
      grandTotal: grand,
      sourceDocId: invoice.id,
      sourcePaymentId: paymentId,
      lines: {
        create: newLines.map((l, i) => ({
          tenantId,
          systemId,
          sortOrder: i,
          description: l.description,
          qty: l.qty,
          unitName: l.unitName,
          unitPrice: l.unitPrice,
          discount: l.discount,
          vatRateBp: lineVatBp,
          amount: l.amount,
          productId: l.productId,
          lineKind: "SERVICE" as const,
        })),
      },
    },
  });
  deferDocNo(tx, {
    docId: taxInv.id,
    tenantId,
    systemId,
    date: issueDate,
    series: { kind: "configured", docType: "TAX_INVOICE", fallbackPrefix: docNoFallbackPrefix("TAX_INVOICE") },
  });
  await tx.accountDocumentRelation.create({
    data: {
      tenantId,
      systemId,
      fromId: invoice.id,
      toId: taxInv.id,
      type: "TAX_FOR",
      amount: grand,
    },
  });
  // A2: ใบกำกับกำหนดเดือน VAT → โอน 2210 → 2200 ตามงวด (JV ลงวันที่ใบกำกับ = วันรับเงิน)
  await postTaxInvoice({ tenantId, systemId }, taxInv.id, tx);
  return vatPortion;
}

/**
 * ACC T2.6 ▸ ใบกำกับภาษีของ "เงินมัดจำ" — ออกเมื่อรับเงินมัดจำครบ (ค่าตั้ง autoTaxInvoice.depositOnReceipt · ค่าเริ่มเปิด)
 *   ความรับผิดของเงินมัดจำ/เงินล่วงหน้าเกิดเมื่อได้รับชำระ (ป.73/2541 ข้อ 2(3)(ข) · ม.78(1)(ข)) + ม.86 ออกในทันที ⇒ ลงวันที่รับเงิน
 *   VAT เข้า 2200 แล้วใน JV ของใบรับมัดจำ (ลงวันเดียวกัน) ⇒ ใบนี้ไม่มี JV ของตัวเอง (postTaxInvoice ข้ามต้นทางมัดจำ)
 *   ผูก sourcePaymentId = งวดที่ทำให้รับครบ (ไม่ชนดัชนี 1 ใบกำกับ/ต้นทาง) · ยกเลิกรับเงินมัดจำ ⇒ ยกเลิกใบนี้ตาม (unwindPaymentInTx ④) ◂
 */
async function issueDepositTaxInvoiceInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, depositId: string, paymentId: string, paidAt: Date): Promise<number> {
  const dep = await tx.accountDocument.findFirst({ where: { id: depositId, tenantId, systemId }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  if (!dep || dep.docType !== "DEPOSIT_RECEIPT") return 0;
  const exists = await tx.accountDocument.count({ where: { systemId, docType: "TAX_INVOICE", sourceDocId: dep.id, status: { notIn: ["VOIDED", "CANCELLED"] } } });
  if (exists > 0) return 0;
  const lineVatBp = await vatRateBpAt({ tenantId, systemId }, paidAt, tx); // audit 1214 REL §5 ▸ ใน tx ◂
  const ti = await tx.accountDocument.create({
    data: {
      tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo: null,
      issueDate: paidAt, contactId: dep.contactId,
      contactSnapshot: (dep.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: dep.vatRounding, /* TAXOPT F2 */ vatMode: dep.vatMode, vatTiming: "ON_PAYMENT", taxPointBasis: "ON_PAYMENT",
      discountAmount: dep.discountAmount, subTotal: dep.subTotal, vatAmount: dep.vatAmount, grandTotal: dep.grandTotal,
      sourceDocId: dep.id, sourcePaymentId: paymentId,
      note: `ใบกำกับภาษีของเงินมัดจำตามใบรับเงินมัดจำ ${dep.docNo ?? ""}`.trim(),
      lines: {
        create: dep.lines.map((l, i) => ({
          tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
          discount: l.discount, vatRateBp: l.vatRateBp > 0 ? lineVatBp : l.vatRateBp, amount: l.amount, productId: l.productId, lineKind: l.lineKind,
        })),
      },
    },
  });
  deferDocNo(tx, { docId: ti.id, tenantId, systemId, date: paidAt, series: { kind: "configured", docType: "TAX_INVOICE", fallbackPrefix: docNoFallbackPrefix("TAX_INVOICE") } });
  await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: dep.id, toId: ti.id, type: "TAX_FOR", amount: dep.grandTotal } });
  return dep.vatAmount;
}

/** ACC T2.8 ▸ หลังบันทึกรับเงิน 1 งวด (ทุกทางของฝั่งรายรับ: ฟอร์ม · เช็ค · REST · ลิงก์ชำระ): ใบเสร็จอัตโนมัติ + คำเตือนร้านไม่มีเลขผู้เสียภาษี ◂ */
export async function afterRevenuePaymentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  documentId: string,
  r: { paymentId: string; duplicate: boolean; warnings?: LegalWarning[] },
  input: { skipAutoReceipt?: boolean },
  settings: Awaited<ReturnType<typeof getSettings>>,
): Promise<void> {
  if (r.duplicate || input.skipAutoReceipt) return;
  const rc = await issueAutoReceiptInTx(tx, tenantId, systemId, documentId, r.paymentId, settings);
  if (rc && !(settings.taxId ?? "").replace(/\D/g, "")) r.warnings = [...(r.warnings ?? []), legalWarning("RECEIPT_SELLER_TAX_ID_MISSING")];
}

/**
 * ACC T2.8 ▸ ใบเสร็จรับเงินอัตโนมัติต่องวดรับเงินของใบแจ้งหนี้ (ม.105 "ในทันทีทุกคราวที่รับเงิน" · checklist B9)
 *   เปิดเมื่อ: ใบแจ้งหนี้ (ไม่ใช่ของหอพัก) · ต่อใบ autoReceipt ?? ค่าตั้ง receipt.autoOnPayment (ค่าเริ่มเปิด)
 *   ใบเสร็จ: ISSUED เป็น PAID · ลงวันที่รับเงิน · เลขจองท้ายธุรกรรม · sourceDocId = ใบแจ้งหนี้ · sourcePaymentId = งวด · ไม่มี JV (เงินลงที่งวดของใบแจ้งหนี้แล้ว)
 *   งวดเดียวครบทั้งใบ ⇒ ยกบรรทัด/ยอดของใบแจ้งหนี้ · งวดบางส่วน ⇒ 1 บรรทัด "รับชำระตามใบแจ้งหนี้ … งวดที่ n" ยอด = เงิน + ภาษีถูกหัก
 *   ยกเลิกงวด ⇒ ใบเสร็จนี้ยกเลิกตาม (unwindPaymentInTx) ◂
 */
async function issueAutoReceiptInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  invoiceId: string,
  paymentId: string,
  settings: Awaited<ReturnType<typeof getSettings>>,
): Promise<string | null> {
  const inv = await tx.accountDocument.findFirst({ where: { id: invoiceId, tenantId, systemId }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  if (!inv || inv.docType !== "INVOICE" || inv.source === "DORM") return null;
  if (!(inv.autoReceipt ?? settings.doc.receipt.autoOnPayment)) return null;
  const pay = await tx.accountDocumentPayment.findFirst({ where: { id: paymentId, documentId: invoiceId, systemId, voidedAt: null } });
  if (!pay) return null;
  if ((await tx.accountDocument.count({ where: { systemId, docType: "RECEIPT", sourcePaymentId: paymentId, status: { notIn: ["VOIDED", "CANCELLED"] } } })) > 0) return null;
  const tieOff = pay.amount + pay.whtAmountSatang;
  const livePays = await tx.accountDocumentPayment.count({ where: { documentId: invoiceId, systemId, voidedAt: null } });
  const whole = livePays === 1 && tieOff === inv.grandTotal;
  const no = await tx.accountDocumentPayment.count({ where: { documentId: invoiceId, systemId, createdAt: { lte: pay.createdAt } } });
  // งวดบางส่วน: แสดงภาษีที่รวมอยู่ในเงินงวดนี้ (= VAT ของใบกำกับงวดเดียวกันถ้ามี · ไม่มี = ส่วนของ VAT ใบตามสัดส่วน) — ไม่ใช่ "0%"
  //   (หน้าจอแรกพิมพ์ VAT 0% / ภาษี 0.00 บนใบเสร็จงวดของใบแจ้งหนี้ที่มี VAT — อ่านเหมือนขายอัตรา 0) ◂
  const tiOfPay = whole ? null : await tx.accountDocument.findFirst({ where: { systemId, docType: "TAX_INVOICE", sourcePaymentId: pay.id, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { vatAmount: true } });
  const partVat = whole || inv.vatMode === "NONE" || inv.grandTotal <= 0 ? 0 : (tiOfPay?.vatAmount ?? Math.round((inv.vatAmount * tieOff) / inv.grandTotal));
  const partRate = inv.lines.find((l) => l.vatRateBp > 0)?.vatRateBp ?? 0;
  const partNet = tieOff - partVat;
  const rc = await tx.accountDocument.create({
    data: {
      tenantId, systemId, docType: "RECEIPT", status: "PAID", direction: "OUT", docNo: null,
      issueDate: pay.paidAt, contactId: inv.contactId,
      contactSnapshot: (inv.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: inv.vatRounding, /* TAXOPT F2 */ vatMode: whole ? inv.vatMode : partVat > 0 ? "EXCLUDE" : "NONE", vatTiming: inv.vatTiming, taxPointBasis: inv.taxPointBasis,
      discountAmount: whole ? inv.discountAmount : 0,
      depositDeducted: whole ? inv.depositDeducted : 0,
      subTotal: whole ? inv.subTotal : partNet,
      vatAmount: whole ? inv.vatAmount : partVat,
      grandTotal: whole ? inv.grandTotal : tieOff,
      paidTotal: tieOff,
      sourceDocId: inv.id, sourcePaymentId: pay.id,
      note: `ออกอัตโนมัติจากการรับชำระใบแจ้งหนี้ ${inv.docNo ?? ""}`.trim(),
      createdById: pay.createdById ?? null,
      lines: {
        create: whole
          ? inv.lines.map((l, i) => ({
              tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
              discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: l.productId, lineKind: l.lineKind,
            }))
          : [{ tenantId, systemId, sortOrder: 0, description: `รับชำระตามใบแจ้งหนี้ ${inv.docNo ?? ""} งวดที่ ${no}`.replace(/\s+/g, " "), qty: 1, unitPrice: partNet, discount: 0, vatRateBp: partVat > 0 ? partRate : 0, amount: partNet }],
      },
    },
  });
  deferDocNo(tx, { docId: rc.id, tenantId, systemId, date: pay.paidAt, series: { kind: "configured", docType: "RECEIPT", fallbackPrefix: docNoFallbackPrefix("RECEIPT") } });
  await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: inv.id, toId: rc.id, type: "CONVERT", amount: tieOff } });
  return rc.id;
}

/** ACC T2.8 ▸ รายการรับเงินของใบเสร็จขายสดที่ผู้ใช้เลือกตอนออก (ไม่ส่ง = ค่าเริ่ม: วันที่ใบ · บัญชีเงินสดบัญชีแรก · ยอดเต็ม) */
export type CashSalePaymentInput = { paidAt?: Date | null; financeAccountId?: string | null; note?: string | null };

/**
 * ACC T2.8 ▸ ใบเสร็จขายสดที่กำลังออกยังไม่มีรายการรับเงิน (หรือรับไม่ครบ) ⇒ สร้างรายการรับส่วนที่ขาด
 *   ค่าเริ่ม: วันที่รับ = วันที่ใบเสร็จ · บัญชีเงิน = บัญชีประเภทเงินสดที่สร้างก่อนสุด (ไม่มี = ผัง "เงินสด" ตาม mapping) · ช่องทางตามชนิดบัญชี
 *   skill: ใบรับออก "ในทันทีทุกคราวที่รับเงิน" (domain-accounting-books.md §ง1 ม.105) ⇒ ใบเสร็จ = มีเงินรับจริงคู่กันเสมอ
 *   ใบเสร็จที่ผูกรายการรับครบแล้ว (ฟอร์ม V2 ทาง ②) ไม่แตะ ◂
 */
async function ensureCashSalePaymentInTx(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  doc: { id: string; issueDate: Date; grandTotal: number; createdById: string | null },
  pick?: CashSalePaymentInput,
): Promise<void> {
  const live = await tx.accountDocumentPayment.findMany({ where: { documentId: doc.id, systemId: ctx.systemId, voidedAt: null }, select: { amount: true, whtAmountSatang: true } });
  const have = live.reduce((n, p) => n + p.amount + p.whtAmountSatang, 0);
  const missing = doc.grandTotal - have;
  if (missing <= 0) return;
  const fin = pick?.financeAccountId
    ? await tx.accountFinance.findFirst({ where: { id: pick.financeAccountId, systemId: ctx.systemId, archivedAt: null }, select: { id: true, type: true } })
    : await tx.accountFinance.findFirst({ where: { systemId: ctx.systemId, type: "CASH", archivedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, type: true } });
  if (pick?.financeAccountId && !fin) throw new Error("ช่องทางการเงินไม่ถูกต้อง");
  await tx.accountDocumentPayment.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      documentId: doc.id,
      paidAt: pick?.paidAt ?? doc.issueDate,
      channel: !fin || fin.type === "CASH" ? "CASH" : "TRANSFER",
      financeAccountId: fin?.id ?? null,
      amount: missing,
      note: pick?.note ?? "รับเงินตามใบเสร็จขายสด (บันทึกพร้อมการออกใบเสร็จ)",
      createdById: doc.createdById,
    },
  });
  await tx.accountDocument.update({ where: { id: doc.id }, data: { paidTotal: doc.grandTotal } });
}

/**
 * ACC T2.6 ▸ คำเตือนรับเงินย้อนเดือน (pure — ฟอร์มรับชำระแสดงล่วงหน้าได้ · service ส่งกลับในผล)
 *   มีใบกำกับออกให้เองในงวดนี้ (vat > 0) และเดือนของวันรับเงิน (เวลาไทย) อยู่ก่อนเดือนของ "วันนี้" ⇒ PAYMENT_TAX_INVOICE_EARLIER_MONTH [U] ไม่บล็อก ◂
 */
export function paymentTaxInvoiceWarnings(paidAt: Date, vat: number, now: Date, docNo?: string | null): LegalWarning[] {
  if (vat <= 0) return [];
  const ym = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 7);
  const pm = ym(paidAt);
  const nm = ym(now);
  if (pm >= nm) return [];
  const ymd = new Date(paidAt.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  return [legalWarning("PAYMENT_TAX_INVOICE_EARLIER_MONTH", { paidAt: ymd, paidMonth: pm, nowMonth: nm, vat: (vat / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }), docNo: docNo ? ` ${docNo} ` : "" })];
}

/** ACC T2.6 ▸ แบ่ง `total` (สตางค์ ≥ 0) ตามน้ำหนัก — เศษเหลือมากสุด · Σ = total เป๊ะ · น้ำหนักรวม 0 ⇒ ก้อนเดียวที่ตัวแรก ◂ */
export function allocateByWeight(total: number, weights: readonly number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const sum = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (sum <= 0) return weights.map((_, i) => (i === 0 ? total : 0));
  const raw = weights.map((w) => (total * Math.max(0, w)) / sum);
  const out = raw.map((x) => Math.floor(x));
  let left = total - out.reduce((a, x) => a + x, 0);
  const order = raw.map((x, i) => ({ i, f: x - Math.floor(x) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; left > 0 && n > 0; k = (k + 1) % n, left--) out[order[k].i] += 1;
  return out;
}

// ยกเลิกการรับชำระ → reversal journal + ถอย paidTotal/สถานะ
/** CRM C5.4-C ▸ (round 7 · มติ B2c) การรับ/จ่ายที่ผูกเช็คที่ยังมีผล ยกเลิกที่หน้าเอกสารไม่ได้ — ข้อความเดียวของ voidPayment/voidVendorPayment/หน้าจอ ◂ */
export const CHEQUE_PAYMENT_VOID_MSG = "รายการนี้รับเป็นเช็ค — ให้ยกเลิกหรือบันทึกเช็คเด้งที่ทะเบียนเช็คแทน ยอดในบัญชีจะถูกกลับรายการให้ถูกต้อง";

export async function voidPayment(
  tenantId: string,
  systemId: string,
  documentId: string,
  paymentId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await prisma.$transaction(async (tx) => {
      await voidPaymentInTx(tx, tenantId, systemId, documentId, paymentId, reason);
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [documentId]); // round 10 · มติ C: หัวกลุ่มตามใบลูก
    }, { maxWait: 20_000, timeout: 40_000 });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกการชำระไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ (round 10 · มติ B — R9-4/R9-5/R9-7) บันทึก "การชำระครั้งเดียว" ของเอกสารกลุ่ม (ใบวางบิล/ใบรวมจ่าย) **ในธุรกรรมเดียว**:
 *   ① ล็อกใบลูกทุกใบ ↑id (ลำดับเดียวกับยกเลิก/เช็คเด้ง) ② คีย์ชุดนี้มีงวดอยู่แล้ว (คำขอซ้อน) ⇒ `duplicate` ไม่เขียนอะไร
 *   ③ งานของผู้เรียก (งวดของทุกใบลูก + เช็ค + ผูก — ตัวบันทึกต่อใบส่งเข้ามา: recordPaymentInTx / recordVendorPaymentInTx / createChequeInTx)
 *   ④ หัวกลุ่มตามใบลูก · ล้มตรงไหน = ย้อนทั้งหมด ไม่มี event (เดิมทีละธุรกรรม ⇒ งวดค้างโดยไม่มีเช็ค / ยกเลิกงวดแทรกก่อนผูกเช็คได้) ◂
 */
export async function recordPaymentBatchInOneTx<T>(
  tenantId: string,
  systemId: string,
  input: { groupId: string; childIds: string[]; batchKey: string; failMsg: string },
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<
  | { ok: true; duplicate: true }
  | {
      ok: true;
      duplicate: false;
      result: T;
      head: { status: AccountDocStatus; paidTotal: number; outstanding: number } | null;
      /** CRM C5.4-N ▸ เลขที่ออกท้ายธุรกรรม (ใบกำกับภาษีอัตโนมัติ · WTI · 50 ทวิ) docId → docNo ◂ */
      docNos: Map<string, string>;
    }
  | { ok: false; reason: string }
> {
  try {
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx); // CRM C5.4-N ▸ LOCK ORDER ขั้น 7 — ตัวนับเอกสารภาษีจองที่ท้ายธุรกรรม ◂
      for (const id of [...new Set(input.childIds)].sort()) await lockDocumentRow(tx, tenantId, systemId, id);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, input.childIds); // round 11 · LOCK ORDER ขั้น 4 — ก่อนลงบัญชีใด ๆ (R10-2)
      // คีย์ตรงตัว (group-batch) — ไม่พึ่ง LIKE ของ startsWith
      if ((await groupBatchPayments(tx, tenantId, systemId, input.batchKey)).length > 0) return { ok: true as const, duplicate: true as const };
      const result = await work(tx);
      const head = await syncGroupHeadInTx(tx, tenantId, systemId, input.groupId);
      const docNos = await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย (ถือแถวตัวนับแค่ช่วงท้าย ไม่ใช่ทั้งชุด 40 ใบ) ◂
      return { ok: true as const, duplicate: false as const, result, head, docNos };
    }, { maxWait: 20_000, timeout: 40_000 });
  } catch (e) {
    return { ok: false, reason: safeReason(e, input.failMsg) };
  }
}

/**
 * CRM C5.4-C ▸ (round 8 · R8-1) ยกเลิก "การชำระครั้งเดียว" ของเอกสารกลุ่ม (ใบวางบิล/ใบรวมจ่าย) = ทุกใบลูก **ในธุรกรรมเดียว**:
 *   ① ล็อกเช็คทุกใบของครั้งนั้น (เรียง id · หาผ่านคีย์ชุดด้วย group-batch.chequeIdsHoldingPayments) ก่อน — เช็คใดยังมีผล (ไม่ใช่ BOUNCED/VOIDED)
 *      ⇒ ปฏิเสธทั้งครั้ง ไม่มีอะไรถูกเขียน (มติ B2c)
 *   ② ใบลูกเรียงตาม documentId (ลำดับล็อกคงที่) · ข้ามงวดที่ถูกยกเลิกไปแล้ว · ใบใดล้ม = ย้อนทั้งครั้ง (เดิมทีละธุรกรรม ⇒ ใบแรกถูกปฏิเสธแต่ใบหลังถูกยกเลิกไปแล้ว)
 *   ตัวยกเลิกต่อใบส่งเข้ามา (ขาย = voidPaymentInTx · ซื้อ = voidVendorPaymentInTx ของ expense.ts — ไม่ import วนกัน) ◂
 */
export async function voidPaymentBatchInOneTx(
  tenantId: string,
  systemId: string,
  payments: { id: string; documentId: string; docNo: string | null }[],
  side: "revenue" | "expense",
  voider: (tx: Prisma.TransactionClient, documentId: string, paymentId: string) => Promise<void>,
): Promise<{ ok: true; voided: number } | { ok: false; reason: string }> {
  try {
    const voided = await prisma.$transaction(async (tx) => {
      // round 8b: เช็คของชุด = chequeId ของงวดเอง + เช็คที่ผูกไว้กับงวดแรกของชุด (หาจากคีย์ `GRP#…`) — ไม่พึ่งว่างวดที่ส่งมามี chequeId
      const cheques = await chequeIdsHoldingPayments(tx, tenantId, systemId, payments.map((p) => p.id));
      for (const c of cheques) {
        await tx.$queryRaw`SELECT "id" FROM "AccountCheque" WHERE "id" = ${c} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
        const cs = (await tx.accountCheque.findFirst({ where: { id: c, tenantId, systemId }, select: { status: true } }))?.status;
        if (cs && cs !== "BOUNCED" && cs !== "VOIDED")
          throw new Error(side === "expense" ? "การจ่ายครั้งนี้จ่ายเป็นเช็ค — ให้ยกเลิกเช็คที่ทะเบียนเช็คแทน ยอดในบัญชีจะถูกกลับรายการให้ถูกต้อง" : CHEQUE_PAYMENT_VOID_MSG);
      }
      // round 11 · LOCK ORDER ขั้น 2–4 ของทั้งครั้งก่อนเริ่ม (ตัวยกเลิกต่อใบล็อกซ้ำได้ไม่มีผล) — เดิมล็อกทีละใบ ⇒ ใบ 1 → หัว → ใบ 2 สลับกับยกเลิกใบ 2 เดี่ยว
      const tiRows = await tx.accountDocument.findMany({ where: { tenantId, systemId, docType: "TAX_INVOICE", sourcePaymentId: { in: payments.map((p) => p.id) }, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true }, orderBy: { id: "asc" } });
      for (const t of tiRows) await lockDocumentRow(tx, tenantId, systemId, t.id);
      for (const d of [...new Set(payments.map((p) => p.documentId))].sort()) await lockDocumentRow(tx, tenantId, systemId, d);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, payments.map((p) => p.documentId));
      let n = 0;
      for (const p of [...payments].sort((a, b) => (a.documentId < b.documentId ? -1 : a.documentId > b.documentId ? 1 : a.id < b.id ? -1 : 1))) {
        const cur = await tx.accountDocumentPayment.findFirst({ where: { id: p.id, tenantId, systemId }, select: { voidedAt: true } });
        if (!cur || cur.voidedAt) continue;
        try {
          await voider(tx, p.documentId, p.id);
        } catch (e) {
          throw new Error(`${p.docNo ?? "(ร่าง)"}: ${e instanceof Error ? e.message : String(e)}`);
        }
        n += 1;
      }
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, payments.map((p) => p.documentId)); // round 10 · มติ C
      return n;
    }, { maxWait: 20_000, timeout: 60_000 });
    return { ok: true, voided };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกการชำระไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ (round 8 · R8-1) ตัวยกเลิกการรับชำระ 1 งวด **ในธุรกรรมของผู้เรียก** — voidPayment ห่อด้วยธุรกรรมของตัวเอง ·
 * voidGroupPayment เรียกทุกใบลูกของการชำระครั้งเดียวกันในธุรกรรมเดียว (ปฏิเสธแล้วไม่มีอะไรถูกเขียน) · ลำดับล็อก: เช็ค → ใบกำกับอัตโนมัติ → เอกสาร ◂
 *   round 10: ด่านทั้งหมดอยู่ที่นี่ · การถอยยอด/ภาษี/มัดจำ/เหตุการณ์ = unwindPaymentInTx (ตัวเดียวกับเช็คเด้ง/ยกเลิกเช็ค)
 */
export async function voidPaymentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  documentId: string,
  paymentId: string,
  reason: string,
): Promise<void> {
    // round 7 · N1: การรับชำระที่ผูกเช็ค ⇒ ล็อกแถวเช็คก่อน (ลำดับเดียวกับ bounce/void/clear เช็ค: เช็ค → เอกสาร → แถวรับชำระ)
    //   round 8b · R8-1 (option a): งวดของใบวางบิลที่รับเป็นเช็คใบเดียว — เช็คผูกไว้ที่งวดแรกของชุด ⇒ งวดอื่นหาเช็คจากคีย์ชุด (กติกาเดียวกัน)
    const own = await tx.accountDocumentPayment.findFirst({ where: { id: paymentId, documentId, tenantId, systemId }, select: { id: true } });
    for (const chq of own ? await chequeIdsHoldingPayments(tx, tenantId, systemId, [own.id]) : []) {
      await tx.$queryRaw`SELECT "id" FROM "AccountCheque" WHERE "id" = ${chq} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
      // มติผู้คุมงาน (round 7 · B2c): บัญชีของการรับเป็นเช็คอยู่ที่ทะเบียนเช็ค ⇒ เช็คที่ยังมีผลต้องกลับรายการที่ทะเบียนเช็ค (เด้ง/ยกเลิก) เท่านั้น
      const cs = (await tx.accountCheque.findFirst({ where: { id: chq, tenantId, systemId }, select: { status: true } }))?.status;
      if (cs && cs !== "BOUNCED" && cs !== "VOIDED") throw new Error(CHEQUE_PAYMENT_VOID_MSG);
    }
    // CRM C5.4-C ▸ (round 6 · F3) ใบกำกับภาษีที่ออกต่อการชำระงวดนี้ (บริการ ON_PAYMENT) ถูกยกเลิกตามด้านล่าง — ล็อกมัน **ก่อน** ใบแจ้งหนี้
    //   (ลำดับล่าง → บน เหมือนการออกใบลดหนี้ที่อ้างใบกำกับนั้น) แล้วปฏิเสธถ้ามีใบลดหนี้ที่ยังมีผลอ้างอยู่ ◂
    const autoTis = await tx.accountDocument.findMany({ where: { systemId, tenantId, docType: "TAX_INVOICE", sourcePaymentId: paymentId, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true }, orderBy: { id: "asc" } });
    for (const t of autoTis) await lockDocumentRow(tx, tenantId, systemId, t.id);
    // WO 9.2 ข้อ 14 — ล็อกแถวเอกสารก่อน (กดยกเลิกรัว 2 ครั้งพร้อมกันเคยลด paidTotal ซ้ำสองได้)
    await lockDocumentRow(tx, tenantId, systemId, documentId);
    await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, [documentId]); // round 11 · LOCK ORDER ขั้น 4
    await assertNoLiveCnOnAutoTaxInvoicesInTx(tx, systemId, autoTis.map((t) => t.id), AUTO_TI_CN_VOID_PAYMENT_MSG);
    const pay = await tx.accountDocumentPayment.findFirst({
      where: { id: paymentId, documentId, tenantId, systemId },
    });
    if (!pay) throw new Error("ไม่พบรายการชำระ");
    if (pay.voidedAt) throw new Error("รายการชำระนี้ถูกยกเลิกแล้ว");
    // SVC D.2 ▸ งวดที่ "หักจากเงินประกันผู้เช่า" ไม่มี JV ของงวดเอง (ขาบัญชีอยู่ใน JV ปิดประกันรายการเดียว) — ยกเลิกเดี่ยว ๆ ที่นี่
    //   จะถอยยอดเอกสารโดยไม่มีอะไรให้กลับในบัญชี (ลูกหนี้ใน GL กับในเอกสารไม่ตรงกัน) ⇒ ปฏิเสธ · แถวเดิมทั้งหมดไม่มี JV ชนิดนี้ = ไม่กระทบ ◂
    if (pay.entryId && (await tx.accountJournalEntry.count({ where: { id: pay.entryId, systemId, refType: DORM_DEPOSIT_REF_TYPE } })) > 0)
      throw new Error("รายการนี้หักจากเงินประกันผู้เช่าตอนปิดสัญญา — ยกเลิกเดี่ยว ๆ ไม่ได้ ให้ถอยการปิดเงินประกันทั้งครั้งที่ระบบหอพัก (reverseSecurityDepositSettlement) แล้วค่อยปิดใหม่");
    // §9.3 (เหตุผลเดียวกับ voidDocument — reversal เลื่อนวันได้ ด่าน gl จึงจับไม่ถึง)
    await assertNotLockedTx(tx, systemId, pay.paidAt);
    const doc = await tx.accountDocument.findFirst({ where: { id: documentId, tenantId, systemId } });
    if (!doc) throw new Error("ไม่พบเอกสาร");
    // ── WO 1.4: ใบรับมัดจำที่ถูกหักไปในใบแจ้งหนี้/ใบเสร็จแล้ว ยกเลิกการรับเงินไม่ได้ ──
    //    (เงินมัดจำไปตัดหนี้ใบอื่นแล้ว — ต้องยกเลิกการหักที่ใบปลายทางก่อน)
    await assertDepositNotAppliedInTx(tx, systemId, doc);
    // round 11 · R10-5: งวดที่ผูกกับใบเสร็จขายสดตอนออก — เงินอยู่ใน JV ของตัวใบเสร็จ (ไม่มี JV ของงวด) ⇒ ยกเลิกงวดเดี่ยว ๆ ไม่มีอะไรให้กลับ
    //   (เดิมผ่าน: ใบเสร็จกลายเป็นค้างชำระ แต่เงิน/รายได้/ภาษียังอยู่ในบัญชี · รับใหม่ = เงินเข้าซ้ำ) ⇒ ให้ยกเลิกใบเสร็จ (voidDocument ยกเลิกงวดให้พร้อมกัน)
    if ((doc.docType === "RECEIPT" && doc.status === "DRAFT") || (await isReceiptAttachedPaymentInTx(tx, systemId, doc, paymentId)))
      throw new Error(RECEIPT_ATTACHED_PAYMENT_VOID_MSG);
    // round 7 · N1: CAS — เช็คเด้งที่ยกเลิกแถวนี้ไปก่อน (ใต้ล็อกเดียวกัน) = ไม่ถอยยอดซ้ำ
    const done = await unwindPaymentInTx(tx, { tenantId, systemId }, paymentId, reason, "VOID");
    if (!done) throw new Error("รายการชำระนี้ถูกยกเลิกแล้ว");
}

/** round 10 · ข้อความเมื่อใบกำกับภาษีอัตโนมัติของงวดที่จะถูกยกเลิกมีใบลดหนี้ที่ยังมีผลอ้างอยู่ (ยกเลิกการรับชำระ / เช็คเด้ง / ยกเลิกเช็ค) */
export const AUTO_TI_CN_VOID_PAYMENT_MSG = "ใบกำกับภาษีของการรับชำระงวดนี้มีใบลดหนี้ที่ยังมีผลอ้างอิงอยู่ — ยกเลิกใบลดหนี้ก่อน แล้วค่อยยกเลิกการรับชำระ";
export const AUTO_TI_CN_CHEQUE_MSG = "ใบกำกับภาษีของการรับชำระที่จ่ายด้วยเช็คนี้มีใบลดหนี้ที่ยังมีผลอ้างอิงอยู่ — ยกเลิกใบลดหนี้ก่อน แล้วค่อยบันทึกเช็คเด้ง/ยกเลิกเช็ค";

/** round 6 · F3 (+ round 10 เช็คเด้ง): ใบกำกับอัตโนมัติที่จะถูกยกเลิกต้องไม่มีใบลดหนี้ที่ยังมีผลในครอบครัว — ผู้เรียกล็อกใบกำกับไว้แล้ว */
export async function assertNoLiveCnOnAutoTaxInvoicesInTx(tx: Prisma.TransactionClient, systemId: string, taxInvoiceIds: string[], message: string): Promise<void> {
  if (taxInvoiceIds.length === 0) return;
  const fam = (await Promise.all(taxInvoiceIds.map((id) => docFamilyIds(tx, systemId, id)))).flat();
  const liveCn = await tx.accountDocument.count({ where: { systemId, docType: "CREDIT_NOTE", sourceDocId: { in: fam }, status: { notIn: [...LIVE_NOT] } } });
  if (liveCn > 0) throw new Error(message);
}

/** round 11 · R10-5 */
export const RECEIPT_ATTACHED_PAYMENT_VOID_MSG =
  "รายการรับเงินนี้บันทึกพร้อมใบเสร็จขายสด — เงินลงบัญชีอยู่ที่ตัวใบเสร็จ ให้ยกเลิกใบเสร็จแทน ระบบจะยกเลิกรายการรับเงินและกลับรายการเงิน รายได้ และภาษีขายให้ครบ";
/** เหตุผลที่เช็คเด้ง/ยกเลิกเช็คใส่ไว้ที่งวดที่ตัวเองถอย (cheque.ts) — voidDocument ของใบเสร็จขายสดใช้แยกงวดที่เช็คเด้งถอยไปแล้ว */
export const CHEQUE_UNWIND_REASON = "เช็คเด้ง/ยกเลิก";

/** round 12 · R11-3: ถอยงวดที่รับด้วยเช็คที่เคลียร์แล้ว (ทะเบียนคง CLEARED) — JV ของเช็ค `PAYMENT_VOID:<paymentId>` : Dr พักเช็ค / Cr ธนาคารของเช็ค */
async function reverseClearedChequeLegInTx(tx: Prisma.TransactionClient, ctx: { tenantId: string; systemId: string }, chequeId: string, paymentId: string, reason: string): Promise<void> {
  const cq = await tx.accountCheque.findFirst({ where: { id: chequeId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { chequeNo: true, financeAccountId: true } });
  const pay = await tx.accountDocumentPayment.findFirst({ where: { id: paymentId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { amount: true } });
  if (!cq || !pay || pay.amount <= 0) return;
  const fa = cq.financeAccountId ? await tx.accountFinance.findFirst({ where: { id: cq.financeAccountId, systemId: ctx.systemId }, select: { ledgerAccountId: true } }) : null;
  const bank = fa?.ledgerAccountId ?? (await resolveMapping(ctx, "BANK", undefined, tx));
  const transit = await resolveMapping(ctx, "CHEQUE_IN_TRANSIT", undefined, tx);
  await postChequeEntry(ctx, {
    chequeId,
    event: `PAYMENT_VOID:${paymentId}`,
    book: "RECEIPTS",
    date: new Date(),
    memo: `ยกเลิกรายการรับด้วยเช็คที่ผ่านแล้ว ${cq.chequeNo} — ${reason}`,
    lines: [
      { accountId: transit, debit: pay.amount, credit: 0, note: "ยกเลิกรายการรับด้วยเช็คที่ผ่านแล้ว" },
      { accountId: bank, debit: 0, credit: pay.amount, note: "คืนเงินที่เช็คผ่านเข้าบัญชี" },
    ],
  }, tx);
}

/**
 * round 11 · R10-5: ยกเลิกใบเสร็จขายสดที่รายการรับเงินถูกเช็คเด้งถอยไปแล้ว — ต่อเช็ค (เช็คที่ผูกงวด ไม่ใช่เช็คขึ้นทะเบียนเอง) ลง JV ของเช็ค
 *   `RECEIPT_VOID`: Dr บัญชีพักเช็ค (เงิน − ค่าธรรมเนียม) + Dr 1160 + Dr ค่าธรรมเนียม / Cr ลูกหนี้ (เงิน + WHT) = กลับ JV เช็คเด้งของงวดเหล่านั้น
 *   (เงิน/รายได้/ภาษีของใบเสร็จกลับด้วย reversal ของตัวใบเสร็จอยู่แล้ว) · idempotent ต่อเช็ค
 */
async function undoBouncedReceiptClaimsInTx(tx: Prisma.TransactionClient, ctx: { tenantId: string; systemId: string }, doc: { id: string; contactId: string | null }, reason: string): Promise<void> {
  const { tenantId, systemId } = ctx;
  const bounced = await tx.accountDocumentPayment.findMany({
    where: { documentId: doc.id, tenantId, systemId, voidedAt: { not: null }, voidReason: CHEQUE_UNWIND_REASON },
    select: { id: true, amount: true, whtAmountSatang: true, feeAmount: true },
  });
  const byCheque = new Map<string, typeof bounced>();
  for (const p of bounced) {
    if ((await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocumentPayment", refId: p.id } })) > 0) continue; // มี JV ของงวดเอง = ไม่ใช่งวดที่ผูกตอนออก
    for (const c of await chequeIdsHoldingPayments(tx, tenantId, systemId, [p.id])) {
      const registered = (await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountCheque", refId: c, idempotencyKey: `AccountCheque#${c}#REGISTER` } })) > 0;
      const cs = (await tx.accountCheque.findFirst({ where: { id: c, tenantId, systemId }, select: { status: true } }))?.status;
      if (registered || cs !== "BOUNCED") continue;
      byCheque.set(c, [...(byCheque.get(c) ?? []), p]);
    }
  }
  for (const [c, ps] of byCheque) {
    const transit = await resolveMapping(ctx, "CHEQUE_IN_TRANSIT", undefined, tx);
    const ar = await resolveMapping(ctx, "AR", undefined, tx);
    const cash = ps.reduce((s, p) => s + p.amount - p.feeAmount, 0);
    const wht = ps.reduce((s, p) => s + p.whtAmountSatang, 0);
    const fee = ps.reduce((s, p) => s + p.feeAmount, 0);
    const lines = [
      { accountId: transit, debit: cash, credit: 0, note: "ยกเลิกใบเสร็จที่เช็คเด้ง" },
      ...(wht > 0 ? [{ accountId: await resolveMapping(ctx, "WHT_ASSET", undefined, tx), debit: wht, credit: 0, note: "ภาษีถูกหัก ณ ที่จ่าย" }] : []),
      ...(fee > 0 ? [{ accountId: await resolveMapping(ctx, "PAYMENT_FEE", undefined, tx), debit: fee, credit: 0, note: "ค่าธรรมเนียม" }] : []),
      { accountId: ar, debit: 0, credit: cash + wht + fee, note: "ปิดลูกหนี้ของใบเสร็จที่ยกเลิก", contactId: doc.contactId },
    ];
    await postChequeEntry(ctx, { chequeId: c, event: "RECEIPT_VOID", book: "RECEIPTS", date: new Date(), memo: `ยกเลิกใบเสร็จหลังเช็คเด้ง — ${reason}`, lines }, tx);
  }
}

/** round 11 · R10-5: งวดของใบเสร็จขายสด (path ②) — ไม่มี JV ของงวดเอง และตัวใบเสร็จมี JV ที่ยังมีผล (เงินอยู่ในนั้น) */
export async function isReceiptAttachedPaymentInTx(tx: Prisma.TransactionClient, systemId: string, doc: { id: string; docType: AccountDocType }, paymentId: string): Promise<boolean> {
  if (doc.docType !== "RECEIPT") return false;
  if ((await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocumentPayment", refId: paymentId } })) > 0) return false;
  return (await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocument", refId: doc.id, status: "POSTED", reversalOfId: null } })) > 0;
}

/**
 * round 11 · R10-7 (a): ยกเลิก/ปิดเอกสารที่หักมัดจำ ⇒ คืนสถานะใบมัดจำในธุรกรรมเดียวกัน — DEDUCTED ที่ยอดที่ถูกหักโดยเอกสารที่ยังมีผลไม่ครบแล้ว
 *   → AWAITING_DEDUCT (หักต่อได้/ถอยได้) · ใบที่ยังถูกหักครบโดยเอกสารอื่นคง DEDUCTED · เรียกหลังตั้งสถานะเอกสารที่หักเป็น VOIDED/CANCELLED แล้ว
 *   (สิ่งเดียวที่การออกเอกสารเปลี่ยนที่ใบมัดจำคือสถานะ — ยอดหัก/ภาษีของการหักอยู่ใน JV ของเอกสารที่หัก ซึ่ง voidDocument กลับรายการเองแล้ว) ◂
 */
export async function releaseDepositDeductionsInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, deductorId: string): Promise<void> {
  const applies = await tx.accountDocumentRelation.findMany({ where: { systemId, toId: deductorId, type: "DEPOSIT_APPLY" }, select: { fromId: true } });
  for (const depId of [...new Set(applies.map((a) => a.fromId))].sort()) {
    const dep = await tx.accountDocument.findFirst({ where: { id: depId, tenantId, systemId }, select: { status: true, grandTotal: true } });
    if (!dep || dep.status !== "DEDUCTED") continue;
    const live = await tx.accountDocumentRelation.findMany({
      where: { systemId, fromId: depId, type: "DEPOSIT_APPLY", to: { status: { notIn: ["VOIDED", "CANCELLED"] } } },
      select: { amount: true },
    });
    const used = live.reduce((s, r) => s + (r.amount ?? 0), 0);
    if (used < dep.grandTotal) await tx.accountDocument.update({ where: { id: depId }, data: { status: "AWAITING_DEDUCT" } });
  }
}

/** WO 1.4 (+ round 10 เช็คเด้ง): ใบมัดจำที่ถูกหักในเอกสารอื่นแล้ว — ถอยการรับ/จ่ายเงินมัดจำไม่ได้จนกว่าจะยกเลิกการหักที่ปลายทาง */
export async function assertDepositNotAppliedInTx(tx: Prisma.TransactionClient, systemId: string, doc: { id: string; docType: AccountDocType }): Promise<void> {
  if (doc.docType !== "DEPOSIT_RECEIPT" && doc.docType !== "DEPOSIT_PAYMENT") return;
  const applied = await tx.accountDocumentRelation.findMany({
    where: { systemId, fromId: doc.id, type: "DEPOSIT_APPLY" },
    include: { to: { select: { status: true } } },
  });
  if (applied.some((r) => r.to.status !== "VOIDED" && r.to.status !== "CANCELLED"))
    throw new Error("ใบมัดจำนี้ถูกหักในเอกสารอื่นแล้ว — ยกเลิกการหักที่เอกสารนั้นก่อน");
}

/**
 * บัญชีที่เช็คเด้ง/ยกเลิกเช็คต้องกลับให้งวดนี้ (unwindPaymentInTx โหมด CHEQUE) — ขาเงินสด/เช็คระหว่างทางเป็นของ JV เช็คเสมอ:
 *   MIRROR  = งวดที่ลงบัญชีด้วย postPayment (หรือเอกสารที่ไม่ได้โพสต์ AR/AP ของตัวเองแยก): กลับขาที่ไม่ใช่เงินสด (AR/AP · ภาษีหัก ณ ที่จ่าย · ค่าธรรมเนียม)
 *   DEPOSIT = ใบมัดจำที่ JV ของตัวเอกสารถูกกลับรายการแล้ว (reverseFor) — JV เช็คคืนขาเงินสดที่ reversal ดึงออก (ไม่มีลูกหนี้/เจ้าหนี้)
 *   NONE    = งวดที่ยังไม่เคยลงบัญชี (ใบมัดจำที่รับไม่ครบ · ร่างใบเสร็จ) — ไม่มีขาอื่นให้กลับ; JV เช็คลงแค่ "พักเช็ค ↔ คู่บัญชี" ของงวดนี้
 *             (ยังไม่เคลียร์ = หักล้างเป็นศูนย์ · เคลียร์แล้ว = ดึงเงินที่เคลียร์เข้าธนาคารกลับ — round 12 · R11-1 / R11-4)
 */
export type PaymentChequeGl =
  | { kind: "MIRROR"; direction: "IN" | "OUT"; contactId: string | null; amount: number; wht: number; fee: number }
  | { kind: "DEPOSIT"; direction: "IN" | "OUT"; cashAccountId: string; amount: number }
  | { kind: "NONE"; direction: "IN" | "OUT"; amount: number };

/**
 * CRM C5.4-C ▸ (round 10 · มติ A — R9-1/R9-2/R9-3) **การถอยงวดชำระ 1 งวด ตัวเดียวของทั้งระบบ**:
 *   voidPayment · voidVendorPayment · voidGroupPayment · เช็คเด้ง · ยกเลิกเช็คจ่าย — ปลายทางเหมือนกันทุกทาง:
 *   ① แถวรับชำระ CAS (voidedAt null → now) — แพ้ = คืน null ไม่เขียนอะไร
 *   ② paidTotal −(เงิน + ภาษีหัก ณ ที่จ่าย) · สถานะ (ใบแจ้งหนี้ = receivableStatusOf)
 *   ③ JV ของงวด: VOID = reverseFor ทั้งชุด · CHEQUE = ไม่แตะ (JV เช็คเป็นเจ้าของขาเงินสด — ผู้เรียกลงขาที่เหลือจาก `gl` ที่คืนไป)
 *   ④ ใบมัดจำที่รับ/จ่ายครบแล้ว (AWAITING_DEDUCT) → กลับ JV ของตัวเอกสาร (2110/2200 · 1130/1150) — รับใหม่ได้ JV ใหม่ (depositRepostEvent)
 *   ⑤ เอกสารภาษีหัก ณ ที่จ่าย (WTI / 50 ทวิ) → VOIDED · ⑥ ใบกำกับภาษีอัตโนมัติ (ON_PAYMENT) ของงวด → VOIDED + กลับ 2200/2210
 *   ⑦ `account.payment.voided` หนึ่งใบต่องวด
 *   ผู้เรียกถือล็อกครบแล้ว (เช็ค → ใบกำกับอัตโนมัติ → เอกสาร ↑id) และตรวจด่านปฏิเสธครบก่อนเรียก ◂
 */
export async function unwindPaymentInTx(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  paymentId: string,
  reason: string,
  mode: "VOID" | "CHEQUE",
): Promise<{ paymentId: string; documentId: string; gl: PaymentChequeGl } | null> {
  const { tenantId, systemId } = ctx;
  const pay = await tx.accountDocumentPayment.findFirst({ where: { id: paymentId, tenantId, systemId } });
  if (!pay || pay.voidedAt) return null;
  const doc = await tx.accountDocument.findFirst({ where: { id: pay.documentId, tenantId, systemId } });
  if (!doc) throw new Error("ไม่พบเอกสาร");
  const isPayable = doc.direction === "IN";
  // audit 1214 R2 กลาง 12 ▸ ยกเลิกการตัดหนี้สูญที่มีการรับคืนแล้ว (AccountBadDebtRecovery · รายได้ 4930) = หนี้กลับมาเต็มทั้งที่ได้เงินคืนไปแล้ว
  //   ⇒ ลูกหนี้ซ้ำกับรายได้ที่รับคืน · รับคืนที่ยังมีผลต้องไม่เกินยอดตัดที่เหลือหลังยกเลิกงวดนี้ — เกิน = ให้ยกเลิกรายการรับคืนก่อน ◂
  if (pay.channel === "BAD_DEBT") {
    const [wo, rec] = await Promise.all([
      tx.accountDocumentPayment.aggregate({ where: { tenantId, systemId, documentId: doc.id, channel: "BAD_DEBT", voidedAt: null, id: { not: pay.id } }, _sum: { amount: true } }),
      tx.accountBadDebtRecovery.aggregate({ where: { tenantId, systemId, documentId: doc.id, voidedAt: null }, _sum: { amount: true } }),
    ]);
    if ((rec._sum.amount ?? 0) > (wo._sum.amount ?? 0))
      throw new Error("ใบนี้มีการรับคืนหนี้สูญแล้ว — ยกเลิกรายการรับคืนหนี้สูญก่อน แล้วจึงยกเลิกการตัดหนี้สูญ");
  }
  const voidedNow = await tx.accountDocumentPayment.updateMany({
    where: { id: paymentId, voidedAt: null },
    data: { voidedAt: new Date(), voidReason: reason || null },
  });
  if (voidedNow.count !== 1) return null;
  const tieOff = pay.amount + pay.whtAmountSatang;
  const newPaid = Math.max(0, doc.paidTotal - tieOff);
  await tx.accountDocument.update({
    where: { id: doc.id },
    data: {
      paidTotal: newPaid,
      // CRM C5.4-C ▸ (review B1) ใบแจ้งหนี้ = ฟังก์ชันสถานะเดียว (ใบลดหนี้ที่ยังมีผลนับเป็นส่วนที่ปิดแล้ว) · ชนิดอื่นคงเดิม ◂
      // round 12 · R11-1: ร่าง (ใบเสร็จขายสดที่ผูกรายการรับ/เช็คแล้วแต่ยังไม่ออก) คงเป็นร่าง — เปลี่ยนเฉพาะยอด (เดิมกลายเป็น "รอชำระ" ไม่มีเลขที่)
      status: doc.status === "DRAFT"
        ? "DRAFT"
        : !isPayable && doc.docType === "INVOICE"
          ? receivableStatusOf(doc.grandTotal, newPaid, await liveCreditTotalInTx(tx, systemId, doc.id))
          : newPaid > 0 ? "PARTIAL" : "AWAITING_PAYMENT",
    },
  });
  // ③ JV ของงวด
  if (mode === "VOID") await reverseFor(ctx, "AccountDocumentPayment", paymentId, reason, tx);
  // ACC T5.7 (เลน 2) ▸ ตัดหนี้สูญ: JV ส่วน VAT บริการที่พัก (อ้างตัวใบ) กลับด้วย ◂
  if (mode === "VOID" && pay.channel === "BAD_DEBT") await reverseBadDebtVat(ctx, doc.id, paymentId, reason, tx);

  // ④ ใบมัดจำ: JV อยู่ที่ "ตัวเอกสาร" (Dr เงิน/Cr 2110/Cr 2200 · Dr 1130/1150/Cr เงิน) ตอนรับ/จ่ายครบ — ต้องกลับรายการเอกสารด้วย
  //    ไม่งั้นเงินมัดจำ + ภาษีค้างอยู่ในบัญชีตลอดไป (WO 1.4 ปิดรูรั่ว 1.2 §8.1 · round 10 R9-2 ทางเช็คเด้ง)
  const isDeposit = doc.docType === "DEPOSIT_RECEIPT" || doc.docType === "DEPOSIT_PAYMENT";
  let gl: PaymentChequeGl = { kind: "NONE", direction: isPayable ? "OUT" : "IN", amount: pay.amount };
  //    round 11 · R10-7: DEDUCTED ที่ไม่มีเอกสารที่ยังมีผลหักอยู่ (ข้อมูลเก่า — ใบที่หักถูกยกเลิกก่อนมีการคืนสถานะ) = เหมือน AWAITING_DEDUCT
  //      (ด่าน assertDepositNotAppliedInTx ปฏิเสธไปแล้วถ้ายังมีเอกสารที่มีผลหักอยู่)
  if (isDeposit && (doc.status === "AWAITING_DEDUCT" || doc.status === "DEDUCTED")) {
    const reversed = await reverseFor(ctx, "AccountDocument", doc.id, reason, tx);
    // round 11 · R10-3: reversal ล้าง JV มัดจำ **ทั้งใบ** ไม่ว่าขาเงินจะลงที่บัญชีไหน (รูปเก่า = ก้อนเดียวที่บัญชีของรายการแรก ·
    //   รูปใหม่ = ขาละรายการ) ⇒ JV เช็คต้องคืนเงินของงวดนี้ที่ "บัญชีพักเช็ค" (1040/2300) เสมอ แล้วลงคู่บัญชีของเช็ค (พัก/ธนาคาร)
    //   ⇒ ทุกบัญชีกลับเป็นศูนย์ทั้งสองรูป (เดิมใช้บัญชีของบรรทัดเงินใน JV ⇒ รูปเก่า โอนก่อน-เช็คทีหลัง: ธนาคาร +2,210,000 / 1040 −2,210,000)
    if (mode === "CHEQUE" && reversed.length > 0)
      gl = { kind: "DEPOSIT", direction: isPayable ? "OUT" : "IN", cashAccountId: await resolveMapping(ctx, isPayable ? "CHEQUE_PAYABLE" : "CHEQUE_IN_TRANSIT", undefined, tx), amount: pay.amount };
  } else if (!isDeposit) {
    // round 11: MIRROR เฉพาะงวดที่เงินลงบัญชีไปแล้วจริง — JV ของงวดเอง หรือ JV ของตัวเอกสาร (ใบเสร็จขายสดที่ออกแล้ว) ·
    //   ร่างใบเสร็จ (path ② ก่อนออก) ยังไม่ลงอะไร ⇒ เช็คเด้งไม่ลงอะไร (เดิมจะตั้งลูกหนี้/ล้าง 1040 ที่ไม่เคยเข้า)
    const ownJv = await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocumentPayment", refId: paymentId } });
    const docJv = ownJv > 0 ? 1 : await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocument", refId: doc.id, status: "POSTED", reversalOfId: null } });
    if (ownJv > 0 || docJv > 0)
      gl = { kind: "MIRROR", direction: isPayable ? "OUT" : "IN", contactId: doc.contactId, amount: pay.amount, wht: pay.whtAmountSatang, fee: pay.feeAmount };
  }

  // ⑤ เอกสารภาษีหัก ณ ที่จ่ายของงวดนี้ → ยกเลิกตาม (ไม่งั้นยื่นเครดิต/นำส่งภาษีบนเงินที่ไม่มีจริง) — 1160 / 2130 กลับที่ JV ของงวด (③)
  if (pay.whtCertDocId) {
    // ACC T1.7 ▸ 50 ทวิ ที่เราหัก (ภ.ง.ด.3/53) ของเดือนที่ทำเครื่องหมายนำส่งแล้ว — ยกเลิก = รายการของเดือนนั้นเปลี่ยน → คำเตือน+ยืนยัน ◂
    const cert = await tx.accountDocument.findFirst({
      where: { id: pay.whtCertDocId, systemId, docType: "WHT_CERT", direction: "IN", status: { notIn: ["VOIDED", "CANCELLED"] } },
      select: { id: true, issueDate: true, docNo: true, whtAmount: true },
    });
    if (cert) await pndCertGuardInTx(tx, ctx, cert, "VOID");
    await tx.accountDocument.updateMany({
      where: { id: pay.whtCertDocId, systemId, docType: "WHT_CERT", status: { notIn: ["VOIDED", "CANCELLED"] } },
      data: { status: "VOIDED", voidedAt: new Date(), voidReason: `${isPayable ? "ยกเลิกตามการยกเลิกจ่าย" : "ยกเลิกตามการยกเลิกรับชำระ"}: ${reason}` },
    });
    await tx.accountDocumentPayment.update({ where: { id: paymentId }, data: { whtCertDocId: null } });
  }

  // ⑥ R-A/C1: ใบกำกับภาษี (บริการ ON_PAYMENT) ที่ออกต่องวดนี้ → ยกเลิก + กลับ 2210→2200 (ไม่งั้น ภพ.30 เกินจริง)
  //   ACC T2.6 ▸ ใบรับมัดจำที่ JV ถูกกลับในข้อ ④ ⇒ ใบกำกับของเงินมัดจำ (ผูกงวดที่รับครบ ซึ่งอาจไม่ใช่งวดนี้) ยกเลิกตามด้วย ◂
  const depositTiWhere = isDeposit && (doc.status === "AWAITING_DEDUCT" || doc.status === "DEDUCTED") ? [{ sourceDocId: doc.id }] : [];
  const linkedTis = await tx.accountDocument.findMany({
    where: { systemId, docType: "TAX_INVOICE", OR: [{ sourcePaymentId: paymentId }, ...depositTiWhere], status: { notIn: ["VOIDED", "CANCELLED"] } },
    select: { id: true, status: true },
    orderBy: { id: "asc" },
  });
  for (const ti of linkedTis) {
    await tx.accountDocument.update({
      where: { id: ti.id },
      data: { status: "VOIDED", voidedAt: new Date(), voidReason: `ยกเลิกตามการยกเลิกรับชำระ: ${reason}` },
    });
    if (ti.status !== "DRAFT") await reverseFor(ctx, "AccountDocument", ti.id, reason, tx);
  }
  // ⑥b ACC T2.8 ▸ ใบเสร็จอัตโนมัติของงวดนี้ (ไม่มี JV ของตัวเอง) → ยกเลิกตาม (เก็บใบที่ยกเลิกไว้ — ไม่ลบ) ◂
  await tx.accountDocument.updateMany({
    where: { systemId, docType: "RECEIPT", sourcePaymentId: paymentId, status: { notIn: ["VOIDED", "CANCELLED"] } },
    data: { status: "VOIDED", voidedAt: new Date(), voidReason: `ยกเลิกตามการยกเลิกรับชำระ: ${reason}` },
  });
  // ⑥c audit 1214 R3 ▸ ใบเสร็จที่แปลงจากใบแจ้งหนี้ซึ่งเงินไม่พอรองรับแล้ว → ยกเลิกตาม (ทางยกเลิกปกติ · ใบกำกับของใบเสร็จ + JV ถูกกลับด้วย) ◂
  if (!isPayable && doc.docType === "INVOICE") await voidUncoveredConvertedReceiptsInTx(tx, ctx, doc, newPaid, reason);
  // ⑦ WO C4: webhook — ยอดที่รายงานคือยอดเงินของงวดที่ถูกยกเลิก (ไม่รวม WHT)
  //   round 12 · event symmetry: รายการรับของใบเสร็จขายสดส่ง `account.payment.recorded` ตอนผูก (attachDraftReceiptPaymentsInTx) แล้ว ⇒ voided คู่กันเสมอ
  await emitPaymentVoided(tx, ctx, { paymentId, documentId: doc.id, docNo: doc.docNo, amountSatang: pay.amount, reason });
  return { paymentId, documentId: doc.id, gl };
}

/**
 * CRM C5.4-C ▸ (round 10 · มติ C — R9-6) หัวเอกสารกลุ่ม (ใบวางบิล/ใบรวมจ่าย) ตามยอดค้างจริงของใบลูก **ในธุรกรรมของผู้เรียก**
 *   คณิตเดียวกับ updateGroupProgress · ผู้เรียกล็อกใบลูกก่อนหัวเสมอ (ลำดับ: ใบลูก ↑id → หัว) ◂
 */
export async function syncGroupHeadInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  groupId: string,
): Promise<{ status: AccountDocStatus; paidTotal: number; outstanding: number } | null> {
  // round 11 · R10-1: หัวกลุ่มต้องถูกล็อกก่อนอ่านใบลูก — แล้วอ่านยอดใบลูกด้วยคำสั่งใหม่ **หลัง** ได้ล็อก (READ COMMITTED เห็นของที่อีกธุรกรรม commit แล้ว)
  //   เดิมอ่านก่อนล็อก ⇒ สองธุรกรรมของลูกคนละใบเขียนหัวจากค่าพี่น้องเก่า (เด้งพร้อมกัน/รับชำระพร้อมกัน ⇒ หัวผิด 20/20)
  await lockDocumentRow(tx, tenantId, systemId, groupId);
  const head = await tx.accountDocument.findFirst({ where: { id: groupId, tenantId, systemId }, select: { id: true, docType: true, grandTotal: true, status: true } });
  if (!head) return null;
  const relType = head.docType === "BILLING_NOTE" ? "BILL" : head.docType === "COMBINED_PAYMENT" ? "PAY_GROUP" : null;
  if (!relType) return null;
  const rels = await tx.accountDocumentRelation.findMany({
    where: { tenantId, systemId, fromId: groupId, type: relType },
    select: { to: { select: { id: true, docType: true, grandTotal: true, paidTotal: true } } },
  });
  const kids = rels.map((r) => r.to);
  const invoiceIds = kids.filter((k) => k.docType === "INVOICE").map((k) => k.id);
  const cnRows = invoiceIds.length
    ? await tx.accountDocument.groupBy({
        by: ["sourceDocId"],
        where: { tenantId, systemId, docType: "CREDIT_NOTE", sourceDocId: { in: invoiceIds }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
        _sum: { grandTotal: true },
      })
    : [];
  const cn = new Map(cnRows.map((c) => [c.sourceDocId ?? "", c._sum.grandTotal ?? 0]));
  const outs = kids.map((k) => Math.max(0, k.grandTotal - k.paidTotal - (cn.get(k.id) ?? 0)));
  const outstanding = outs.reduce((s, o) => s + o, 0);
  if (head.status === "DRAFT" || head.status === "VOIDED" || head.status === "CANCELLED") return { status: head.status, paidTotal: 0, outstanding };
  const paidTotal = Math.max(0, head.grandTotal - outstanding);
  const status: AccountDocStatus = outs.every((o) => o <= 0) ? "PAID" : paidTotal > 0 ? "PARTIAL" : "AWAITING_PAYMENT";
  await tx.accountDocument.update({ where: { id: groupId }, data: { paidTotal, status } });
  return { status, paidTotal, outstanding };
}

/** round 11 · LOCK ORDER ขั้น 4: ล็อกหัวกลุ่ม (ใบวางบิล/ใบรวมจ่าย) ที่ยังมีผลของเอกสารชุดนี้ ↑id — หลังล็อกเอกสาร ก่อนลงบัญชีใด ๆ */
export async function lockGroupHeadsOfDocsInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, docIds: string[]): Promise<string[]> {
  if (docIds.length === 0) return [];
  const rels = await tx.accountDocumentRelation.findMany({
    where: { tenantId, systemId, toId: { in: [...new Set(docIds)] }, type: { in: ["BILL", "PAY_GROUP"] }, from: { status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } } },
    select: { fromId: true },
  });
  const heads = [...new Set(rels.map((r) => r.fromId))].sort();
  for (const h of heads) await lockDocumentRow(tx, tenantId, systemId, h);
  return heads;
}

/** round 10 · มติ C: หัวกลุ่มที่ยังมีผลของเอกสารลูกชุดหนึ่ง → sync ในธุรกรรมเดียวกัน (เรียกหลังแก้ใบลูกครบแล้ว) */
export async function syncGroupHeadsOfDocsInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, docIds: string[]): Promise<void> {
  if (docIds.length === 0) return;
  const rels = await tx.accountDocumentRelation.findMany({
    where: { tenantId, systemId, toId: { in: [...new Set(docIds)] }, type: { in: ["BILL", "PAY_GROUP"] }, from: { status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } } },
    select: { fromId: true },
  });
  for (const g of [...new Set(rels.map((r) => r.fromId))].sort()) await syncGroupHeadInTx(tx, tenantId, systemId, g);
}

/**
 * WO 1.4 §3 — "คืนมัดจำ" (DR ฝั่งรับ / DP ฝั่งจ่าย)
 *
 * คืนเงินมัดจำ = กลับรายการ JV ของใบมัดจำทั้งใบ (Dr 2110 + Dr 2200 / Cr เงิน สำหรับฝั่งรับ ·
 * กลับด้านสำหรับฝั่งจ่าย) + ปิดใบเป็น VOIDED — **ไม่ลบอะไรทั้งสิ้น** ตามกติกาเอกสารเงิน immutable
 * วันที่ของรายการกลับ = วันที่งวดเปิดถัดไป (reverseFor จัดการให้ — ห้ามลงงวดปิด)
 *
 * 🔴 ห้ามคืนถ้าใบมัดจำถูกหักไปในเอกสารอื่นแล้ว (ต้องแก้ที่ปลายทางก่อน)
 */
/** ACC T2.4 ▸ ตัวเลือกของการคืน/ริบมัดจำ — วันที่ (ปฏิทินไทย · ไม่ส่ง = วันนี้) · ผู้ทำรายการ */
export type DepositSettleOpts = { date?: Date | null; createdById?: string | null };
export type DepositRefundResult =
  | { ok: true; refunded: number; creditNoteId?: string; creditNoteNo?: string | null; warnings?: LegalWarning[] }
  | { ok: false; reason: string; legal?: LegalAckRequired };

const ymdUtc = (d: Date) => new Date(`${new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const satangTxt = (v: number) => (v / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ACC T2.4 ▸ ใบกำกับภาษีของเงินมัดจำที่ยังมีผล (ออกตอนรับเงิน T2.6 หรือออกเอง) — ไม่มี = null */
async function liveDepositTaxInvoiceInTx(tx: Prisma.TransactionClient, systemId: string, depositId: string) {
  return tx.accountDocument.findFirst({
    where: { systemId, docType: "TAX_INVOICE", sourceDocId: depositId, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
}

/** ACC T2.4 ▸ ยอดที่คืน/ริบได้ของใบรับมัดจำ (ยอดใบ − ส่วนที่ถูกหัก/คืนไปแล้วในเอกสารที่ยังมีผล) แยกฐาน/VAT ตามสัดส่วนของใบ */
async function depositSettlePartsInTx(tx: Prisma.TransactionClient, systemId: string, dep: { id: string; grandTotal: number; vatAmount: number }) {
  const gross = await depositAvailable(tx, systemId, dep.id);
  const vat = gross === dep.grandTotal ? dep.vatAmount : dep.grandTotal > 0 ? Math.round((dep.vatAmount * gross) / dep.grandTotal) : 0;
  return { gross, vat, base: gross - vat, full: gross === dep.grandTotal };
}

/**
 * ACC T2.4 ▸ ใบลดหนี้ของเงินมัดจำ (คืน หรือ ริบตามค่าตั้ง CREDIT_NOTE) — อ้างใบกำกับของเงินมัดจำ (ม.86/10 ต้องมีเลขใบกำกับเดิม)
 *   ยอด = ส่วนที่ยังไม่ถูกหัก · ทั้งใบ = ยกบรรทัดของใบกำกับ · บางส่วน = 1 บรรทัด · เหตุผล CN_DEPOSIT_REFUND (ฉ.82 ข้อ 2(2)) / อื่น ๆ (ริบ)
 *   ผูก DEPOSIT_APPLY (ใบรับมัดจำ → ใบลดหนี้) ⇒ ยอดคงเหลือของมัดจำลด · ยกเลิกใบลดหนี้ = คืนสถานะมัดจำ (releaseDepositDeductionsInTx)
 *   JV ของใบลดหนี้ลงวันที่ที่เลือก (postDepositSettlement) · เลขที่จองท้ายธุรกรรม ◂
 */
async function depositCreditNoteInTx(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  dep: { id: string; docNo: string | null; contactId: string | null; contactSnapshot: Prisma.JsonValue; grandTotal: number; vatAmount: number },
  ti: NonNullable<Awaited<ReturnType<typeof liveDepositTaxInvoiceInTx>>>,
  o: { mode: "REFUND" | "FORFEIT"; reason: string; date: Date; createdById: string | null },
): Promise<{ cnId: string; gross: number; vat: number; base: number }> {
  const { tenantId, systemId } = ctx;
  const p = await depositSettlePartsInTx(tx, systemId, dep);
  if (p.gross <= 0) throw new Error("ใบมัดจำนี้ไม่มียอดคงเหลือให้คืน/ริบ — ถูกหักในเอกสารอื่นหรือคืนไปแล้ว");
  const rate = ti.lines.find((l) => l.vatRateBp > 0)?.vatRateBp ?? 0;
  const refund = o.mode === "REFUND";
  const what = refund ? "คืนเงินมัดจำ" : "ริบเงินมัดจำ";
  const cn = await tx.accountDocument.create({
    data: {
      tenantId, systemId, docType: "CREDIT_NOTE", status: "ISSUED", direction: "OUT", docNo: null,
      issueDate: o.date, contactId: dep.contactId,
      contactSnapshot: (ti.contactSnapshot ?? dep.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatRounding: ti.vatRounding, /* TAXOPT F2 */ vatMode: p.full ? ti.vatMode : p.vat > 0 ? "EXCLUDE" : "NONE", vatTiming: ti.vatTiming, taxPointBasis: ti.taxPointBasis,
      discountAmount: p.full ? ti.discountAmount : 0,
      subTotal: p.full ? ti.subTotal : p.base, vatAmount: p.vat, grandTotal: p.gross,
      sourceDocId: ti.id, reference: ti.docNo,
      adjustReasonCode: refund ? "CN_DEPOSIT_REFUND" : "OTHER",
      adjustReason: refund ? o.reason : `${what} — ${o.reason}`,
      refType: refund ? "DepositRefund" : "DepositForfeit", refId: dep.id,
      note: `${what}ตามใบรับเงินมัดจำเลขที่ ${dep.docNo ?? "-"} · อ้างใบกำกับภาษีเลขที่ ${ti.docNo ?? "-"}`,
      createdById: o.createdById,
      lines: {
        create: p.full
          ? ti.lines.map((l, i) => ({
              tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
              discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: l.productId, lineKind: l.lineKind,
            }))
          : [{ tenantId, systemId, sortOrder: 0, description: `${what} (ส่วนที่ยังไม่ได้หัก) ตามใบรับเงินมัดจำเลขที่ ${dep.docNo ?? "-"}`, qty: 1, unitPrice: p.base, discount: 0, vatRateBp: p.vat > 0 ? rate : 0, amount: p.base }],
      },
    },
  });
  deferDocNo(tx, { docId: cn.id, tenantId, systemId, date: o.date, series: { kind: "configured", docType: "CREDIT_NOTE", fallbackPrefix: docNoFallbackPrefix("CREDIT_NOTE") } });
  await tx.accountDocumentRelation.createMany({
    data: [
      { tenantId, systemId, fromId: ti.id, toId: cn.id, type: "ADJUST", amount: p.gross },
      { tenantId, systemId, fromId: dep.id, toId: cn.id, type: "DEPOSIT_APPLY", amount: p.gross },
    ],
  });
  await postDepositSettlement(ctx, { mode: refund ? "REFUND" : "FORFEIT_CN", refId: cn.id, depositId: dep.id, date: o.date, base: p.base, vat: p.vat, memo: `${what} — ใบลดหนี้ (ใบรับมัดจำ ${dep.docNo ?? "-"})` }, tx);
  const left = await depositAvailable(tx, systemId, dep.id);
  if (left <= 0) await tx.accountDocument.update({ where: { id: dep.id }, data: { status: "DEDUCTED" } });
  await recomputeDepositOutcomeInTx(tx, systemId, dep.id); // ACC T3 (A2) ◂
  return { cnId: cn.id, ...p };
}

/** ACC T2.4 ▸ ริบมัดจำไปแล้วหรือยัง (แบบไม่ออกใบลดหนี้ = JV event FORFEIT ของใบรับมัดจำที่ยังมีผล) */
async function depositForfeitedInTx(tx: Prisma.TransactionClient, systemId: string, depositId: string): Promise<boolean> {
  // ACC T3 (A3) ▸ คีย์ FORFEIT หรือ FORFEIT:R<n> (ริบใหม่หลังกลับรายการ) ที่ยังมีผล ◂
  return (await liveForfeitKeepCount(tx, systemId, depositId)) > 0;
}

/**
 * คืนมัดจำ
 *   ACC T2.4 ▸ ใบรับมัดจำ (ฝั่งขาย) ที่ออกใบกำกับภาษีแล้ว (รับครบ) ⇒ **ใบลดหนี้อ้างใบกำกับของเงินมัดจำ** (ประกาศ VAT ฉ.82 ข้อ 2(2) · skill §7 §16 [V])
 *     ใบรับมัดจำและใบกำกับเดิมคงอยู่ · คืนได้เฉพาะส่วนที่ยังไม่ถูกหัก (คืนบางส่วนได้) · วันที่ = ที่เลือก (ไม่ส่ง = วันนี้)
 *   ไม่มีใบกำกับ (ร้านไม่จด VAT · ปิดใบกำกับมัดจำ · รับยังไม่ครบ · ใบมัดจำจ่าย) ⇒ เดิม: ยกเลิกใบ + กลับรายการ JV + ยกเลิกใบกำกับที่ค้าง ◂
 */
export async function refundDeposit(
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
  opts: DepositSettleOpts = {},
): Promise<DepositRefundResult> {
  try {
    const out = await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await lockDocumentRow(tx, tenantId, systemId, id);
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.docType !== "DEPOSIT_RECEIPT" && doc.docType !== "DEPOSIT_PAYMENT")
        throw new Error("คืนมัดจำได้เฉพาะใบรับ/ใบจ่ายเงินมัดจำ");
      if (doc.status === "VOIDED" || doc.status === "CANCELLED") throw new Error("เอกสารถูกยกเลิกแล้ว");
      if (doc.status === "DRAFT") throw new Error("ใบมัดจำที่ยังเป็นร่าง ให้ใช้ยกเลิกร่าง");
      if (doc.paidTotal <= 0) throw new Error("ใบมัดจำนี้ยังไม่มีเงินให้คืน");
      if (await depositForfeitedInTx(tx, systemId, id)) throw new Error("ใบมัดจำนี้ถูกริบไปแล้ว — คืนเงินไม่ได้");

      // ── ACC T2.4 ▸ มีใบกำกับของเงินมัดจำ (รับครบ) ⇒ ใบลดหนี้ ──
      const ti = doc.docType === "DEPOSIT_RECEIPT" && (doc.status === "AWAITING_DEDUCT" || doc.status === "DEDUCTED") ? await liveDepositTaxInvoiceInTx(tx, systemId, id) : null;
      if (ti) {
        const date = ymdUtc(opts.date ?? accountNow());
        const r = await depositCreditNoteInTx(tx, { tenantId, systemId }, doc, ti, { mode: "REFUND", reason, date, createdById: opts.createdById ?? null });
        const nos = await finalizeDocNos(tx);
        const w = legalWarning("DEPOSIT_REFUND_CREDIT_NOTE", { tiNo: ti.docNo ?? "-", gross: satangTxt(r.gross), vat: satangTxt(r.vat), date: thDate(date) });
        return { refunded: r.gross, creditNoteId: r.cnId, creditNoteNo: nos.get(r.cnId) ?? null, warnings: [w] };
      }

      const applied = await tx.accountDocumentRelation.findMany({
        where: { systemId, fromId: id, type: "DEPOSIT_APPLY" },
        include: { to: { select: { status: true } } },
      });
      if (applied.some((r) => r.to.status !== "VOIDED" && r.to.status !== "CANCELLED"))
        throw new Error("ใบมัดจำนี้ถูกหักในเอกสารอื่นแล้ว — ยกเลิกการหักที่เอกสารนั้นก่อน");

      const amount = doc.paidTotal;
      await tx.accountDocumentPayment.updateMany({
        where: { documentId: id, systemId, voidedAt: null },
        data: { voidedAt: new Date(), voidReason: `คืนมัดจำ: ${reason}` },
      });
      await tx.accountDocument.update({
        where: { id },
        data: { status: "VOIDED", voidedAt: new Date(), voidReason: `คืนมัดจำ: ${reason}`, paidTotal: 0 },
      });
      // JV ของใบมัดจำอยู่ที่ "ตัวเอกสาร" → กลับรายการทั้งใบ = จ่ายเงินคืน/รับเงินคืนพอดี
      await reverseFor({ tenantId, systemId }, "AccountDocument", id, `คืนมัดจำ: ${reason}`, tx);
      // ACC T2.6 ▸ ใบกำกับของเงินมัดจำที่ยังไม่ได้ลงบัญชีครบ (รับไม่ครบ/ออกเองตอนรับบางส่วน) ไม่ทิ้งลอย ⇒ ยกเลิกตาม ◂
      await tx.accountDocument.updateMany({
        where: { systemId, docType: "TAX_INVOICE", sourceDocId: id, status: { notIn: ["VOIDED", "CANCELLED"] } },
        data: { status: "VOIDED", voidedAt: new Date(), voidReason: `ยกเลิกตามการคืนเงินมัดจำ: ${reason}` },
      });
      await recomputeDepositOutcomeInTx(tx, systemId, id, { refundVoided: amount }); // ACC T3 (A2) ▸ ใบที่คืนแบบยกเลิก = "คืนมัดจำแล้ว" ไม่ใช่ "ยกเลิก" ◂
      await finalizeDocNos(tx);
      return { refunded: amount };
    });
    return { ok: true, ...out };
  } catch (e) {
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "คืนมัดจำไม่สำเร็จ") };
  }
}

/** ACC T2.4 ▸ คำเตือนก่อนคืน/ริบมัดจำ (หน้าจอแสดงล่วงหน้า · REST คืนในผล) — ไม่มีใบกำกับ = [] */
export async function depositSettlePreview(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ taxInvoiceNo: string | null; gross: number; vat: number; base: number; forfeitMode: "KEEP_VAT" | "CREDIT_NOTE"; forfeited: boolean; settlement: { kind: string; partial: boolean; refundedSatang: number; forfeitedSatang: number; label: string } | null; refundWarnings: LegalWarning[]; forfeitWarnings: LegalWarning[] } | null> {
  const doc = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { id: true, docType: true, status: true, grandTotal: true, vatAmount: true, depositOutcome: true } });
  if (!doc || doc.docType !== "DEPOSIT_RECEIPT") return null;
  const tx = prisma as unknown as Prisma.TransactionClient;
  const ti = doc.status === "AWAITING_DEDUCT" || doc.status === "DEDUCTED" ? await liveDepositTaxInvoiceInTx(tx, systemId, id) : null;
  const p = await depositSettlePartsInTx(tx, systemId, doc);
  const mode = (await getSettings(tenantId, systemId)).doc.deposit.forfeit;
  // ภาพจอ ▸ ผู้ใช้เลือกวันที่ในกล่องยืนยันได้ ⇒ คำเตือนล่วงหน้าไม่ตายตัวที่วันนี้ ◂
  const params = { tiNo: ti?.docNo ?? "-", gross: satangTxt(p.gross), vat: satangTxt(p.vat), base: satangTxt(p.base), date: "ที่เลือก", mode };
  return {
    taxInvoiceNo: ti?.docNo ?? null,
    ...p,
    forfeitMode: mode,
    forfeited: await depositForfeitedInTx(tx, systemId, id),
    settlement: (() => { const v = depositSettlementView(doc); return v ? { kind: v.kind, partial: v.partial, refundedSatang: v.refundedSatang, forfeitedSatang: v.forfeitedSatang, label: v.labelTh } : null; })(),
    refundWarnings: ti ? [legalWarning("DEPOSIT_REFUND_CREDIT_NOTE", params)] : [],
    forfeitWarnings: ti && p.vat > 0 ? [legalWarning("DEPOSIT_FORFEIT_VAT", params)] : [],
  };
}

/**
 * ACC T2.4 ▸ ริบเงินมัดจำ (ลูกค้าผิดนัด/ยกเลิก — เงินมัดจำกลายเป็นค่าเสียหายของร้าน)
 *   skill §7 [U] "ออกใบกำกับมัดจำแล้วต่อมาริบ": ค่าเริ่ม = **ไม่ออกใบลดหนี้** (VAT คงไว้) · ค่าตั้งร้าน `deposit.forfeit = CREDIT_NOTE` = ออกใบลดหนี้
 *   + รับรู้เงินที่ริบเป็นรายได้อื่น (ค่าปรับ/ค่าเสียหายไม่อยู่ในบังคับ VAT ม.77/2 [V]) · คำเตือน DEPOSIT_FORFEIT_VAT [U] (ไม่ต้องยืนยัน · ไม่บล็อก)
 *   ริบได้เฉพาะส่วนที่ยังไม่ถูกหัก · ไม่มีใบกำกับ (ร้านไม่จด VAT ฯลฯ) = รับรู้รายได้ส่วนฐานอย่างเดียว · ใบรับมัดจำ → หักครบ (DEDUCTED) ◂
 */
export async function forfeitDeposit(
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
  opts: DepositSettleOpts = {},
): Promise<DepositRefundResult & { forfeited?: number; mode?: "KEEP_VAT" | "CREDIT_NOTE" }> {
  try {
    const settings = await getSettings(tenantId, systemId);
    const mode = settings.doc.deposit.forfeit;
    const out = await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await lockDocumentRow(tx, tenantId, systemId, id);
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.docType !== "DEPOSIT_RECEIPT") throw new Error("ริบมัดจำได้เฉพาะใบรับเงินมัดจำ");
      if (doc.status !== "AWAITING_DEDUCT" && doc.status !== "DEDUCTED") throw new Error("ริบได้เฉพาะใบรับมัดจำที่รับเงินครบแล้ว");
      if (await depositForfeitedInTx(tx, systemId, id)) throw new Error("ใบมัดจำนี้ถูกริบไปแล้ว");
      const date = ymdUtc(opts.date ?? accountNow());
      const ti = await liveDepositTaxInvoiceInTx(tx, systemId, id);
      const params = (r: { gross: number; vat: number; base: number }) => ({ tiNo: ti?.docNo ?? "-", gross: satangTxt(r.gross), vat: satangTxt(r.vat), base: satangTxt(r.base), mode });
      if (ti && mode === "CREDIT_NOTE") {
        const r = await depositCreditNoteInTx(tx, { tenantId, systemId }, doc, ti, { mode: "FORFEIT", reason, date, createdById: opts.createdById ?? null });
        const nos = await finalizeDocNos(tx);
        return { forfeited: r.gross, creditNoteId: r.cnId, creditNoteNo: nos.get(r.cnId) ?? null, warnings: r.vat > 0 ? [legalWarning("DEPOSIT_FORFEIT_VAT", params(r))] : [] };
      }
      const p = await depositSettlePartsInTx(tx, systemId, doc);
      if (p.gross <= 0) throw new Error("ใบมัดจำนี้ไม่มียอดคงเหลือให้ริบ — ถูกหักในเอกสารอื่นแล้ว");
      // ไม่ออกใบลดหนี้: VAT ของมัดจำคงอยู่ใน 2200 · ฐานที่ค้างใน 2110 → รายได้อื่น (JV event FORFEIT ของใบรับมัดจำ — ยกเลิกใบรับมัดจำ = กลับพร้อมกัน)
      await postDepositSettlement({ tenantId, systemId }, { mode: "FORFEIT_KEEP_VAT", refId: id, depositId: id, date, base: p.base, vat: p.vat, memo: `ริบเงินมัดจำ ใบรับมัดจำ ${doc.docNo ?? "-"} — ${reason}` }, tx);
      await tx.accountDocument.update({ where: { id }, data: { status: "DEDUCTED", internalNote: [doc.internalNote, `ริบเงินมัดจำ ฿${satangTxt(p.gross)} เมื่อ ${thDate(date)} — ${reason}${p.vat > 0 ? ` · ไม่ออกใบลดหนี้: รายได้อื่น ฿${satangTxt(p.base)} · ภาษีขาย ฿${satangTxt(p.vat)} คงไว้` : ""}`].filter(Boolean).join("\n") } });
      await recomputeDepositOutcomeInTx(tx, systemId, id, { keepGross: p.gross }); // ACC T3 (A2) ◂
      await finalizeDocNos(tx);
      return { forfeited: p.gross, warnings: ti && p.vat > 0 ? [legalWarning("DEPOSIT_FORFEIT_VAT", params(p))] : [] };
    });
    return { ok: true, refunded: 0, mode, ...out };
  } catch (e) {
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "ริบมัดจำไม่สำเร็จ") };
  }
}

// ─────────────────── WO 1.4: ตัวอ่าน/เขียน DB ให้ payment.ts ───────────────────
// payment.ts เป็นชั้น "ตัวประสาน" จึงห้ามแตะ prisma ตรง ๆ (fitness F5 — ratchet ห้ามเพิ่มไฟล์)
// ทุกตัวที่นี่ผูก { tenantId, systemId } เสมอ

export type PaymentTargetDoc = {
  id: string;
  docType: AccountDocType;
  docNo: string | null;
  direction: string;
  status: AccountDocStatus;
  grandTotal: number;
  subTotal: number;
  discountAmount: number;
  paidTotal: number;
  sourceDocId: string | null;
  contactId: string | null;
  contactName: string | null;
  /** CRM C5.4-C ▸ (cross-lane ACCOUNT) Σ ใบลดหนี้ที่ออกแล้วและยังมีผลซึ่งอ้างอิงเอกสารนี้ — หนี้จริง = grand − paid − ค่านี้ (F-05) ◂ */
  creditNoteTotal: number;
};

/** CRM C5.4-C ▸ ยอดคงค้างจริงของเอกสารรับชำระ (นิยามเดียวกับด่าน F-05 ของ recordPayment) — ทุกจุดที่เติม/จำกัดยอดรับชำระใช้ตัวนี้ ◂ */
export function paymentOutstandingOf(t: { grandTotal: number; paidTotal: number; creditNoteTotal?: number }): number {
  return Math.max(0, t.grandTotal - t.paidTotal - Math.max(0, t.creditNoteTotal ?? 0));
}

/** audit 1214 G2 — Σ ใบลดหนี้ที่ยังมีผลของครอบครัวใบแจ้งหนี้ 1 ใบ (หน้ารายละเอียด · คำสั่ง raw เดียว) */
export async function invoiceCreditNoteTotal(systemId: string, invoiceId: string): Promise<number> {
  return (await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, [invoiceId])).get(invoiceId) ?? 0;
}

/**
 * audit 1214 G2/G6 — "ค้างชำระ" ที่หน้าจอแสดง (หัวเอกสาร · คอลัมน์รายการ): ร่าง/ยกเลิก/ปฏิเสธ = 0 · ที่เหลือ = ยอด − ชำระ − ใบลดหนี้ที่ยังมีผล
 * (`creditNoteTotal` = Σ ใบลดหนี้ของครอบครัวใบแจ้งหนี้ — familyCreditByInvoice · ไม่ส่ง = 0)
 */
export function docOutstandingOf(t: { status: string; grandTotal: number; paidTotal: number; creditNoteTotal?: number }): number {
  if (t.status === "DRAFT" || t.status === "VOIDED" || t.status === "CANCELLED" || t.status === "REJECTED") return 0;
  return paymentOutstandingOf(t);
}

const PAYMENT_DOC_SELECT = {
  id: true,
  docType: true,
  docNo: true,
  direction: true,
  status: true,
  grandTotal: true,
  subTotal: true,
  discountAmount: true,
  paidTotal: true,
  sourceDocId: true,
  contactId: true,
  contact: { select: { name: true } },
  contactSnapshot: true,
} as const;

type PaymentDocRow = Prisma.AccountDocumentGetPayload<{ select: typeof PAYMENT_DOC_SELECT }>;

function toPaymentTarget(d: PaymentDocRow): PaymentTargetDoc {
  const snap = (d.contactSnapshot as Record<string, unknown> | null) ?? null;
  return {
    id: d.id,
    docType: d.docType,
    docNo: d.docNo,
    direction: d.direction,
    status: d.status,
    grandTotal: d.grandTotal,
    subTotal: d.subTotal,
    discountAmount: d.discountAmount,
    paidTotal: d.paidTotal,
    sourceDocId: d.sourceDocId,
    contactId: d.contactId,
    contactName: (snap?.name as string) ?? d.contact?.name ?? null,
    creditNoteTotal: 0,
  };
}

/** CRM C5.4-C ▸ Σ ใบลดหนี้ที่ยังมีผลของเอกสาร (F-05) ◂ */
async function creditNoteTotalOf(tenantId: string, systemId: string, docId: string): Promise<number> {
  void tenantId; // systemId ถูกผูกกับ tenant แล้วโดยผู้เรียก (paymentTargetOf อ่านเอกสารด้วย tenantId + systemId)
  return (await familyCreditInTx(prisma as unknown as Prisma.TransactionClient, systemId, docId)).grand; // hunt F1
}

/**
 * เอกสารที่ "หนี้อยู่จริง" — ใบเสร็จรับเงินที่ออกจากใบแจ้งหนี้ไม่มีลูกหนี้ของตัวเอง
 * (ลูกหนี้ตั้งไว้ที่ IV แล้ว) ⇒ เงินที่รับต้องไปตัดที่ IV ไม่งั้น AR ค้างตลอดกาล
 */
export async function paymentTargetOf(
  tenantId: string,
  systemId: string,
  docId: string,
): Promise<{ doc: PaymentTargetDoc; target: PaymentTargetDoc } | null> {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: PAYMENT_DOC_SELECT,
  });
  if (!doc) return null;
  if (doc.docType === "RECEIPT" && doc.sourceDocId) {
    const src = await prisma.accountDocument.findFirst({
      where: { id: doc.sourceDocId, tenantId, systemId, docType: "INVOICE" },
      select: PAYMENT_DOC_SELECT,
    });
    if (src) {
      const target = toPaymentTarget(src);
      target.creditNoteTotal = await creditNoteTotalOf(tenantId, systemId, src.id);
      return { doc: toPaymentTarget(doc), target };
    }
  }
  const t = toPaymentTarget(doc);
  t.creditNoteTotal = await creditNoteTotalOf(tenantId, systemId, doc.id);
  return { doc: t, target: t };
}

export type DocPaymentRow = {
  id: string;
  paidAt: Date;
  channel: AccountPayChannel;
  /** WO API-B1 (additive): id ของช่องทางเงิน — REST คืน `financeAccount { id, name }` ให้ผู้เรียกอ้างต่อได้ */
  financeAccountId: string | null;
  financeName: string | null;
  amount: number;
  whtAmount: number;
  feeAmount: number;
  note: string | null;
  chequeNo: string | null;
  certNo: string | null;
  /** ACCOUNT-FIX B2 — id ของ 50 ทวิ (ลิงก์ไปหน้าพิมพ์หนังสือรับรอง) */
  certId?: string | null;
  voidedAt: Date | null;
  /** WO 1.5 §5.3 — ชื่อผู้บันทึกการชำระ (resolve จาก membership+user ของร้านนี้ · ไม่เจอ = null) */
  createdByName: string | null;
  /** ACC T2.8 — แถวแสดงผลที่คิดจากใบเสร็จเก่า (ไม่มีในฐาน · ยกเลิกไม่ได้) */
  derived?: boolean;
};

/**
 * WO 1.4 — หา payment ที่เคยบันทึกด้วยคีย์กันซ้ำชุดนี้
 * ต้องเช็ค **ก่อน** ด่านสถานะ: ยิงชุดเดิมซ้ำหลังเอกสารเป็น "ชำระแล้ว" ต้องคืนผลเดิมเงียบ ๆ
 * ไม่ใช่เด้ง "เอกสารนี้รับชำระไม่ได้ในสถานะปัจจุบัน" (ผู้ใช้เน็ตหลุดแล้วกดซ้ำจะงงว่าเงินเข้าไหม)
 */
export async function findPaymentsByKeys(
  tenantId: string,
  systemId: string,
  keys: string[],
): Promise<{ id: string; documentId: string; idempotencyKey: string | null; voidedAt: Date | null }[]> {
  if (keys.length === 0) return [];
  return prisma.accountDocumentPayment.findMany({
    where: { tenantId, systemId, idempotencyKey: { in: keys } },
    select: { id: true, documentId: true, idempotencyKey: true, voidedAt: true },
  });
}

/** ประวัติการรับ/จ่ายชำระของเอกสาร (รวมที่ยกเลิกแล้ว — แผง §5.2 F ต้องโชว์เป็นขีดฆ่า) */
export async function listDocPayments(
  tenantId: string,
  systemId: string,
  documentId: string,
): Promise<DocPaymentRow[]> {
  // 🔴 WO 9.3: เดิม select ซ้อน `financeAccount` / `cheque` (relation to-one ที่เป็น null ได้)
  //    Prisma ยิง query ของ relation **เสมอ** แม้ทุกแถวจะมี FK = null → ได้ `WHERE id IN (NULL)`
  //    เปล่า ๆ 2 คำสั่งต่อการเปิดหน้าเอกสาร 1 ครั้ง ⇒ ดึงแค่ FK แล้วค่อยไปหาชื่อเมื่อ "มีของให้หา"
  const rows = await prisma.accountDocumentPayment.findMany({
    where: { documentId, tenantId, systemId },
    // 🔴 WO 9.3: เดิมเรียงด้วย paidAt อย่างเดียว — แต่ paidAt เก็บเป็น "วันที่" (เที่ยงคืน) ⇒ รับชำระ
    //    2 ครั้งในวันเดียวกันมีค่าเท่ากันเป๊ะ = ไม่มีตัวตัดสิน ⇒ Postgres คืนลำดับตามใจ
    //    ผลกับผู้ใช้: ตารางการชำระเงินบนหน้าเอกสาร "สลับแถวเอง" ระหว่างการโหลดแต่ละครั้ง
    //    ผลกับข้อสอบ: qc-acc-v2-payments P1.17–P1.19/P7.8/P7.9 แดงเป็นครั้งคราว (flaky ที่ 1.7/8.1/8.3 จดไว้)
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true, paidAt: true, channel: true, amount: true, whtAmountSatang: true, feeAmount: true,
      note: true, voidedAt: true, whtCertDocId: true, createdById: true,
      financeAccountId: true, chequeId: true,
    },
  });
  const certIds = rows.map((r) => r.whtCertDocId).filter((x): x is string => !!x);
  const financeIds = [...new Set(rows.map((r) => r.financeAccountId).filter((x): x is string => !!x))];
  const chequeIds = [...new Set(rows.map((r) => r.chequeId).filter((x): x is string => !!x))];
  const [certs, financeRows, chequeRows] = await Promise.all([
    certIds.length
      ? prisma.accountDocument.findMany({
          where: { id: { in: certIds }, tenantId, systemId },
          select: { id: true, docNo: true },
        })
      : Promise.resolve([]),
    financeIds.length
      ? prisma.accountFinance.findMany({ where: { id: { in: financeIds }, tenantId, systemId }, select: { id: true, name: true } })
      : Promise.resolve([]),
    chequeIds.length
      ? prisma.accountCheque.findMany({ where: { id: { in: chequeIds }, tenantId, systemId }, select: { id: true, chequeNo: true } })
      : Promise.resolve([]),
  ]);
  const certNo = new Map(certs.map((c) => [c.id, c.docNo]));
  const financeName = new Map(financeRows.map((f) => [f.id, f.name]));
  const chequeNo = new Map(chequeRows.map((c) => [c.id, c.chequeNo]));
  // ผู้บันทึก (§5.3 ตารางการชำระเงิน คอลัมน์ "ผู้บันทึก") — resolve ผ่าน membership ของร้านนี้เหมือน access.ts
  const creatorIds = [...new Set(rows.map((r) => r.createdById).filter((x): x is string => !!x))];
  const creatorName = new Map<string, string>();
  if (creatorIds.length) {
    const members = await prisma.membership.findMany({
      where: { tenantId, userId: { in: creatorIds } },
      include: { user: true },
    });
    for (const m of members) creatorName.set(m.userId, m.user.name ?? m.user.email);
  }
  return rows.map((p) => ({
    id: p.id,
    paidAt: p.paidAt,
    channel: p.channel,
    financeAccountId: p.financeAccountId,
    financeName: p.financeAccountId ? (financeName.get(p.financeAccountId) ?? null) : null,
    amount: p.amount,
    whtAmount: p.whtAmountSatang,
    feeAmount: p.feeAmount,
    note: p.note,
    chequeNo: p.chequeId ? (chequeNo.get(p.chequeId) ?? null) : null,
    certNo: p.whtCertDocId ? (certNo.get(p.whtCertDocId) ?? null) : null,
    certId: p.whtCertDocId ?? null,
    voidedAt: p.voidedAt,
    createdByName: p.createdById ? (creatorName.get(p.createdById) ?? null) : null,
  }));
}

/**
 * WO 1.4 — ผูกรายการรับเงินกับ "ร่างใบเสร็จขายสด" ก่อนออกเอกสาร
 * (gl.postDocument case RECEIPT อ่านรายการเหล่านี้ไปเดบิตตามช่องทางจริง + Dr 1160 ให้ครบ)
 * 🔴 ยังไม่ลง JV ที่นี่ — JV เกิดตอน issueDocument ครั้งเดียว
 */
export type DraftReceiptPaymentRow = {
  paidAt: Date;
  channel: AccountPayChannel;
  financeAccountId: string | null;
  amount: number;
  whtAmountSatang: number;
  whtRateBp: number | null;
  feeAmount: number;
  note: string | null;
  createdById: string | null;
  idempotencyKey: string | null;
};

export async function attachDraftReceiptPayments(
  tenantId: string,
  systemId: string,
  documentId: string,
  rows: DraftReceiptPaymentRow[],
): Promise<{ ok: true; paymentIds: string[] } | { ok: false; reason: string }> {
  try {
    const paymentIds = await prisma.$transaction((tx) => attachDraftReceiptPaymentsInTx(tx, tenantId, systemId, documentId, rows));
    return { ok: true, paymentIds };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ผูกรายการรับเงินไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ round 14: รายการรับที่ผูกกับร่างใบเสร็จขายสดแล้ว (ยังมีผล) + ทุกอย่างที่ "แถวรับเงิน" ต้องใช้ — ฟอร์มส่งกลับเป็นแถวเดิม
 *   (เส้นทาง "แถวเท่าเดิม" ของ approveReceiptWithPayments ⇒ ออกหนังสือรับรองหัก ณ ที่จ่าย (WTI) เหมือนกดซ้ำด้วยคีย์เดิม)
 *   ประเภทเงินได้ไม่ได้เก็บที่แถวรับเงิน ⇒ เสนอจากบรรทัดของร่าง (อัตราเดียวกันก่อน · ยอดบรรทัดมากสุด) · ไม่มี = null (ฟอร์มให้เลือก) ◂
 */
export async function draftReceiptAttachedPayments(tenantId: string, systemId: string, docId: string): Promise<{
  id: string; paidAt: string; amountSatang: number; whtAmountSatang: number; whtRateBp: number | null; suggestedWhtIncomeType: AccountWhtIncomeType | null;
  channel: string; financeAccountId: string | null; financeName: string | null; chequeNo: string | null; bankName: string | null; chequeDate: string | null;
}[]> {
  const pays = await prisma.accountDocumentPayment.findMany({
    where: { documentId: docId, tenantId, systemId, voidedAt: null },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, paidAt: true, amount: true, whtAmountSatang: true, whtRateBp: true, channel: true, financeAccountId: true, chequeId: true },
  });
  if (pays.length === 0) return [];
  const lines = await prisma.accountDocumentLine.findMany({ where: { documentId: docId, tenantId, systemId, whtIncomeType: { not: null } }, select: { whtIncomeType: true, whtRateBp: true, amount: true } });
  const suggest = (rate: number | null): AccountWhtIncomeType | null => {
    const pool = lines.filter((l) => rate != null && l.whtRateBp === rate).length > 0 ? lines.filter((l) => l.whtRateBp === rate) : lines;
    const sum = new Map<AccountWhtIncomeType, number>();
    for (const l of pool) if (l.whtIncomeType) sum.set(l.whtIncomeType, (sum.get(l.whtIncomeType) ?? 0) + l.amount);
    return [...sum.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  const fins = await prisma.accountFinance.findMany({ where: { tenantId, systemId, id: { in: pays.map((p) => p.financeAccountId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
  const cqs = await prisma.accountCheque.findMany({ where: { tenantId, systemId, id: { in: pays.map((p) => p.chequeId).filter((x): x is string => !!x) } }, select: { id: true, chequeNo: true, bankName: true, chequeDate: true } });
  return pays.map((p) => {
    const cq = p.chequeId ? cqs.find((c) => c.id === p.chequeId) : undefined;
    return {
      id: p.id,
      paidAt: p.paidAt.toISOString().slice(0, 10),
      amountSatang: p.amount,
      whtAmountSatang: p.whtAmountSatang,
      whtRateBp: p.whtRateBp,
      suggestedWhtIncomeType: p.whtAmountSatang > 0 ? suggest(p.whtRateBp) : null,
      channel: p.channel,
      financeAccountId: p.financeAccountId,
      financeName: fins.find((f) => f.id === p.financeAccountId)?.name ?? null,
      chequeNo: cq?.chequeNo ?? null,
      bankName: cq?.bankName ?? null,
      chequeDate: cq ? cq.chequeDate.toISOString().slice(0, 10) : null,
    };
  });
}

/** round 13 · R12-1 */
export const DRAFT_RECEIPT_ALREADY_ATTACHED_MSG = "ใบเสร็จนี้มีรายการรับชำระอยู่แล้ว — ออกใบเสร็จต่อได้เลย หรือยกเลิกรายการเดิมก่อน";

/** CRM C5.4-C ▸ round 11 · R10-6: ผูกรายการรับเงินกับร่างใบเสร็จ **ในธุรกรรมของผู้เรียก** (แยกแบบกลไก) — cheque.ts ผูกเช็คในธุรกรรมเดียวกัน ◂ */
export async function attachDraftReceiptPaymentsInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  documentId: string,
  rows: DraftReceiptPaymentRow[],
): Promise<string[]> {
      await lockDocumentRow(tx, tenantId, systemId, documentId);
      const doc = await tx.accountDocument.findFirst({
        where: { id: documentId, tenantId, systemId, docType: "RECEIPT", status: "DRAFT" },
        select: { id: true },
      });
      if (!doc) throw new Error("ไม่พบร่างใบเสร็จรับเงิน");
      // CRM C5.4-C ▸ round 13 · R12-1: ร่างที่ผูกรายการรับไว้แล้ว (ขั้นออกเอกสารล้มหลังผูก) ห้ามผูกชุดที่สอง — เดิมได้ 2 ชุด/เช็ค 2 ใบ/recorded ×2 ◂
      if ((await tx.accountDocumentPayment.count({ where: { documentId, tenantId, systemId, voidedAt: null } })) > 0)
        throw new Error(DRAFT_RECEIPT_ALREADY_ATTACHED_MSG);
      const ids: string[] = [];
      let tieOff = 0;
      for (const r of rows) {
        if (r.idempotencyKey) {
          const dup = await tx.accountDocumentPayment.findFirst({
            where: { idempotencyKey: r.idempotencyKey, tenantId }, // audit 1214 R5 ▸ คีย์ unique ต่อร้าน — ค้นในร้านนี้เท่านั้น (เดิมคีย์ร้านอื่นทำให้ "บันทึกชุดนี้ไปแล้ว") ◂
            select: { id: true },
          });
          if (dup) throw new Error("บันทึกชุดนี้ไปแล้ว");
        }
        const p = await tx.accountDocumentPayment.create({
          data: { tenantId, systemId, documentId, ...r },
          select: { id: true },
        });
        ids.push(p.id);
        tieOff += r.amount + r.whtAmountSatang;
      }
      await tx.accountDocument.update({ where: { id: documentId }, data: { paidTotal: tieOff } });
      // CRM C5.4-C ▸ round 12 · event symmetry: รายการรับเงินของใบเสร็จขายสด = การรับชำระ ⇒ `account.payment.recorded` ในธุรกรรมเดียวกับการผูก
      //   (payload/คีย์เดียวกับ recordPayment · ใบเสร็จไม่มี invoice.paid) — คู่กับ `account.payment.voided` ตอนยกเลิกใบเสร็จ/เช็คเด้ง
      //   (เดิมไม่มี recorded แต่มี voided ⇒ ผู้รับ webhook เห็นการยกเลิกของการรับเงินที่ไม่เคยถูกแจ้ง · CRM นับเฉพาะใบแจ้งหนี้/ใบรับมัดจำ) ◂
      await emitOutboxMany(tx, ids.map((pid, i) => ({
        tenantId,
        systemId,
        type: "account.payment.recorded",
        idempotencyKey: `account.payment.recorded#${pid}`,
        payload: { documentId, paymentId: pid, amountSatang: rows[i].amount, docType: "RECEIPT" },
      })));
      return ids;
}

// ยกเลิกเอกสาร: DRAFT → CANCELLED · มีผลแล้ว → VOIDED
/**
 * audit 1214 S2-A (S2-H2) — ข้อความเมื่อมีคนยกเลิก 50 ทวิ ผ่านทางยกเลิกเอกสารทั่วไป (หน้าเอกสาร · REST documents.void · AI)
 *   ทางที่ถูก: ออกใบแทน (หน้า 50 ทวิ / `wht.replace-cert`) หรือยกเลิกการจ่าย/รับชำระที่ผูกอยู่ (ใบนี้ยกเลิกตาม) —
 *   ทั้งสองทางผ่านด่านเดือนที่ยื่น ภ.ง.ด. แล้ว และย้าย/ล้างลิงก์ของการชำระในธุรกรรมเดียว
 */
export const WHT_CERT_VOID_REFUSAL =
  "50 ทวิ ยกเลิกด้วยปุ่มยกเลิกเอกสารไม่ได้ — ถ้าข้อมูลบนใบผิด ให้ \"ออกใบแทน\" ที่หน้าหัก ณ ที่จ่าย › 50 ทวิ ใบนั้น · ถ้าการจ่ายไม่เกิดขึ้นจริง ให้ยกเลิกการจ่าย/การรับชำระที่ผูกอยู่ (50 ทวิ จะถูกยกเลิกตามพร้อมตรวจเดือนที่ยื่นแบบแล้ว)";

export async function voidDocument(
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await prisma.$transaction(async (tx) => {
      await voidDocumentInTx(tx, tenantId, systemId, id, reason);
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกเอกสารไม่สำเร็จ") };
  }
}

/**
 * audit 1214 R1 — เนื้อในของ voidDocument **ในธุรกรรมของผู้เรียก** (ทางยกเลิกปกติทางเดียว) — ใช้ซ้ำเมื่อระบบต้องยกเลิกใบเสร็จที่แปลงจากใบแจ้งหนี้ตาม
 *   (ยกเลิกใบแจ้งหนี้ · ยกเลิกการรับเงินจนเงินไม่พอรองรับใบเสร็จ) ⇒ ใบกำกับที่ออกจากใบเสร็จ + JV ของมันถูกกลับครบเหมือนผู้ใช้กดยกเลิกใบเสร็จเอง
 *   `cascade: true` = ผู้เรียก (ใบแจ้งหนี้/การรับเงิน) ผ่านด่านวันที่ล็อกของตัวเองแล้ว — ไม่ตรวจวันที่ของใบเสร็จซ้ำ
 *   (ใบเสร็จชนิดนี้ไม่มี JV ของตัวเอง · JV ใบกำกับถูกกลับลงงวดเปิดโดย reverseFor) ◂
 */
export async function voidDocumentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
  opts: { cascade?: boolean } = {},
): Promise<void> {
      // round 11 · R10-5 · LOCK ORDER ขั้น 1: ใบเสร็จขายสด — ล็อกเช็คของรายการรับเงินก่อนตัวเอกสาร (ลำดับเดียวกับเช็คเด้ง)
      const head0 = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { docType: true } });
      const receiptCheques = head0?.docType === "RECEIPT"
        ? await chequeIdsHoldingPayments(tx, tenantId, systemId, (await tx.accountDocumentPayment.findMany({ where: { documentId: id, tenantId, systemId }, select: { id: true } })).map((p) => p.id))
        : [];
      for (const c of receiptCheques) await tx.$queryRaw`SELECT "id" FROM "AccountCheque" WHERE "id" = ${c} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
      // WO 9.2 ข้อ 14 — ล็อกแถวก่อนอ่านสถานะ (กดยกเลิกพร้อมกัน 2 ครั้ง = กลับรายการซ้ำ)
      await lockDocumentRow(tx, tenantId, systemId, id);
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.status === "VOIDED" || doc.status === "CANCELLED")
        throw new Error("เอกสารถูกยกเลิกแล้ว");
      // audit 1214 S2-A (S2-H2) ▸ 50 ทวิ ไม่ใช่เอกสารที่ยกเลิกเดี่ยว ๆ ได้ (ข้ามด่านเดือนที่ยื่น ภ.ง.ด. + การชำระยังชี้ใบที่ยกเลิก) ◂
      if (doc.docType === "WHT_CERT") throw new Error(WHT_CERT_VOID_REFUSAL);
      // SVC D.3 ▸ (§2.6) ด่านเฉพาะเอกสารหอ (source DORM) — ทางอื่นไม่เปลี่ยน ◂
      if (doc.source === "DORM") await dormVoidGuardInTx(tx, systemId, doc);
      // §9.3: ยกเลิกเอกสารที่ลงวันที่ในช่วงล็อกไม่ได้
      // 🔴 ด่านใน gl.commitEntry จับเคสนี้ไม่ได้ เพราะ reversal เลื่อนวันไปงวดเปิดถัดไปแล้ว
      if (!opts.cascade) await assertNotLockedTx(tx, systemId, doc.issueDate);
      // round 11 · R10-5: ใบเสร็จขายสด — รายการรับเงินที่ผูกตอนออก (เงินอยู่ใน JV ของใบเสร็จ) ถูกยกเลิกไปพร้อมใบเสร็จ
      //   รับเป็นเช็คที่ยังมีผล ⇒ ปฏิเสธ (ให้บันทึกเช็คเด้งก่อน — กติกา B2c)
      // round 12 · R11-1: "เคยมีผล" ของใบเสร็จ = มี JV ของตัวใบเสร็จที่ยังมีผล — ไม่ดูจากสถานะ (ร่างที่ผูกรายการรับ/เช็คแล้วไม่เคยลงบัญชี)
      //   เฉพาะใบเสร็จขายสด (ไม่มีต้นทาง = path ② · JV อยู่ที่ตัวใบเสร็จ) — ใบเสร็จที่แปลงจากใบแจ้งหนี้ไม่มี JV ของตัวเองโดยออกแบบ
      //   (บัญชีอยู่ที่การรับชำระของใบแจ้งหนี้) ⇒ คงกติกาเดิมตามสถานะ (round 12 fix: probe-r6 P2c / probe-family N3 จับได้ว่าเคยหลุดด่านใบลดหนี้)
      const cashSaleReceipt = doc.docType === "RECEIPT" && !doc.sourceDocId;
      const receiptPosted = cashSaleReceipt
        ? (await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocument", refId: id, status: "POSTED", reversalOfId: null } })) > 0
        : false;
      const attached: string[] = [];
      const clearedAttached: { paymentId: string; chequeId: string }[] = [];
      if (cashSaleReceipt) {
        for (const p of await tx.accountDocumentPayment.findMany({ where: { documentId: id, tenantId, systemId, voidedAt: null }, orderBy: { id: "asc" }, select: { id: true } })) {
          // ยังไม่เคยลงบัญชี (ร่าง) = ทุกรายการ · ออกแล้ว = รายการที่เงินอยู่ใน JV ของใบเสร็จ
          if (receiptPosted && !(await isReceiptAttachedPaymentInTx(tx, systemId, doc, p.id))) continue;
          for (const c of await chequeIdsHoldingPayments(tx, tenantId, systemId, [p.id])) {
            const cs = (await tx.accountCheque.findFirst({ where: { id: c, tenantId, systemId }, select: { status: true } }))?.status;
            // round 12 · R11-3: เช็คที่เคลียร์แล้ว = เงินอยู่ในธนาคาร ⇒ ยกเลิกได้เหมือนรับโอน (ทะเบียนเช็คคง CLEARED — ไม่ต้องบันทึกเด้งปลอม)
            if (cs === "CLEARED") { clearedAttached.push({ paymentId: p.id, chequeId: c }); continue; }
            if (cs && cs !== "BOUNCED" && cs !== "VOIDED") throw new Error("ใบเสร็จนี้รับเงินเป็นเช็คที่ยังไม่ผ่านเข้าบัญชี — บันทึกเช็คเด้ง (หรือรอเช็คผ่าน) ที่ทะเบียนเช็คก่อน แล้วค่อยยกเลิกใบเสร็จ");
          }
          attached.push(p.id);
        }
      }
      // เอกสารมี payment ที่ยังไม่ void → ต้อง void payment ก่อน (กันบัญชีค้าง)
      if (doc.status !== "DRAFT") {
        const activePay = await tx.accountDocumentPayment.count({
          where: { documentId: id, voidedAt: null, id: { notIn: attached } },
        });
        if (activePay > 0) throw new Error("มีการรับชำระค้างอยู่ — ยกเลิกการชำระก่อน");
      }
      const wasIssued = cashSaleReceipt ? receiptPosted : doc.status !== "DRAFT"; // เคยมีผล (มี journal) — ใบเสร็จขายสดดูจาก JV (round 12 · R11-1)
      // CRM C5.4-C ▸ (hunt G3) ยกเลิกเอกสารที่มีใบลดหนี้ที่ยังมีผลอ้างอยู่ (ตัวมันหรือเอกสารที่แปลงจากมัน) ไม่ได้ — เดิมยกเลิกผ่าน
      //   ⇒ ใบลดหนี้ลอย ลูกหนี้ติดลบในบัญชี · ต้องยกเลิกใบลดหนี้ก่อน ◂
      if (wasIssued && doc.docType !== "CREDIT_NOTE" && doc.docType !== "DEBIT_NOTE") {
        const fam = await docFamilyIds(tx, systemId, id);
        const liveCn = await tx.accountDocument.count({ where: { systemId, docType: "CREDIT_NOTE", sourceDocId: { in: fam }, status: { notIn: [...LIVE_NOT] } } });
        if (liveCn > 0) throw new Error("เอกสารนี้ (หรือเอกสารที่แปลงจากมัน) มีใบลดหนี้ที่ยังมีผลอ้างอิงอยู่ — ยกเลิกใบลดหนี้ก่อน แล้วค่อยยกเลิกเอกสารนี้");
      }
      // CRM C5.4-C ▸ (hunt F3 · deadlock) ใบลดหนี้ที่อ้างเอกสาร: ล็อกต้นทาง + ใบแจ้งหนี้แม่ **ก่อน** กลับรายการ GL — ลำดับเดียวกับ issueDocument
      //   (ใบลดหนี้ → ต้นทาง → ใบแจ้งหนี้ → GL) · เดิมล็อกต้นทางหลัง reverseFor ⇒ ชนกับการออกใบลดหนี้ใบที่สอง (40P01) ◂
      if (wasIssued && doc.docType === "CREDIT_NOTE" && doc.sourceDocId) {
        await lockCreditChainInTx(tx, tenantId, systemId, doc.sourceDocId); // round 6: ทั้งสาย ลำดับเดียวกับการออก
        await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, await creditNoteGroupChildIdsInTx(tx, systemId, doc.sourceDocId)); // round 11 · R10-10
      }
      // round 11 · R10-5: ถอยรายการรับเงินของใบเสร็จขายสดด้วยตัวถอยตัวเดียวของระบบ (ไม่มี JV ของงวด ⇒ ไม่มีบรรทัดบัญชี · 50 ทวิ/WTI · event)
      for (const pid of attached) await unwindPaymentInTx(tx, { tenantId, systemId }, pid, reason, "VOID");
      await tx.accountDocument.update({
        where: { id },
        data: {
          status: (cashSaleReceipt ? !wasIssued : doc.status === "DRAFT") ? "CANCELLED" : "VOIDED",
          voidedAt: new Date(),
          voidReason: reason || null,
        },
      });
      // A5: เอกสารเคยมีผล → กลับรายการ journal (reversal)
      if (wasIssued) {
        await reverseFor({ tenantId, systemId }, "AccountDocument", id, reason, tx);
      }
      // ACC T1.2 ▸ ยกเลิกใบแจ้งหนี้ ⇒ ใบกำกับที่ออกจากใบนั้น (พร้อมกัน/ปล่อย VAT/กดออกเอง — ไม่ใช่ของงวดรับเงินซึ่งยกเลิกตามการชำระ)
      //   ยกเลิกในธุรกรรมเดียวกัน + กลับรายการ JV ⇒ 2205/2210/2200 กลับเป็นศูนย์ (เดิมใบกำกับค้างมีผล VAT ขายลอย) ◂
      //   audit 1214 R1 ▸ ใบเสร็จด้วย (ใบกำกับที่ "แปลงจากใบเสร็จ" RE→TX / ออกพร้อมใบเสร็จขายสด) — เดิมค้างมีผลหลังใบเสร็จถูกยกเลิก ◂
      if (wasIssued && (doc.docType === "INVOICE" || doc.docType === "RECEIPT")) {
        const srcLabel = doc.docType === "INVOICE" ? "ใบแจ้งหนี้" : "ใบเสร็จรับเงิน";
        const tis = await tx.accountDocument.findMany({
          where: { tenantId, systemId, docType: "TAX_INVOICE", sourceDocId: id, sourcePaymentId: null, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
          select: { id: true, docType: true, docNo: true },
          orderBy: { id: "asc" },
        });
        for (const t of tis) {
          await lockDocumentRow(tx, tenantId, systemId, t.id);
          await tx.accountDocument.update({ where: { id: t.id }, data: { status: "VOIDED", voidedAt: new Date(), voidReason: `ยกเลิกตาม${srcLabel} ${doc.docNo ?? ""}${reason ? ` — ${reason}` : ""}`.trim() } });
          await reverseFor({ tenantId, systemId }, "AccountDocument", t.id, reason || `ยกเลิกตาม${srcLabel}`, tx);
          await emitDocumentVoided(tx, { tenantId, systemId }, { id: t.id, docType: t.docType, docNo: t.docNo, reason });
        }
      }
      // round 11 · R10-5: รายการรับเงินของใบเสร็จขายสดที่เช็คเด้งถอยไปแล้ว — JV เช็คเด้งย้ายหนี้ไปลูกหนี้ (Dr AR / Cr เช็คระหว่างทาง)
      //   reversal ของใบเสร็จข้างบนกลับขาเงิน (Cr เช็คระหว่างทาง) อีกครั้ง ⇒ คืนให้ครบ: Dr เช็คระหว่างทาง (+1160 · ค่าธรรมเนียม) / Cr ลูกหนี้
      if (wasIssued && cashSaleReceipt) await undoBouncedReceiptClaimsInTx(tx, { tenantId, systemId }, doc, reason);
      // round 12 · R11-3: รายการรับด้วยเช็คที่เคลียร์แล้ว — เงินอยู่ในธนาคาร ⇒ กลับขาธนาคารเหมือนยกเลิกรับโอน:
      //   Dr พักเช็ค / Cr ธนาคารของเช็ค (JV เคลียร์ย้าย พักเช็ค → ธนาคารไว้ · reversal ใบเสร็จ/การถอยงวดดึงออกจากพักเช็ค) · ทะเบียนเช็คคง CLEARED
      for (const c of clearedAttached) await reverseClearedChequeLegInTx(tx, { tenantId, systemId }, c.chequeId, c.paymentId, reason);
      // round 11 · R10-7 (a): เอกสารที่หักมัดจำถูกยกเลิก ⇒ คืนสถานะใบมัดจำในธุรกรรมเดียวกัน
      if (doc.docType === "INVOICE" || doc.docType === "RECEIPT") await releaseDepositDeductionsInTx(tx, tenantId, systemId, id);
      // ACC T2.4 ▸ ยกเลิกใบลดหนี้ของการคืน/ริบมัดจำ ⇒ ยอดมัดจำกลับมาหักได้ (JV ของใบลดหนี้ถูกกลับข้างบนแล้ว) ◂
      if (doc.docType === "CREDIT_NOTE" && (doc.refType === "DepositRefund" || doc.refType === "DepositForfeit")) {
        await releaseDepositDeductionsInTx(tx, tenantId, systemId, id);
        if (doc.refId) await recomputeDepositOutcomeInTx(tx, systemId, doc.refId); // ACC T3 (A2) ▸ ป้ายคืน/ริบตามจริงหลังยกเลิกใบลดหนี้ ◂
      }
      // ACC T2.4 ▸ ยกเลิกใบรับมัดจำ ⇒ ใบกำกับของเงินมัดจำที่ยังค้างมีผล (ออกเอง/ออกตอนรับบางส่วน) ยกเลิกตาม + กลับ JV (ถ้ามี) — ไม่ทิ้งใบกำกับลอย ◂
      if (wasIssued && doc.docType === "DEPOSIT_RECEIPT") {
        const tis = await tx.accountDocument.findMany({
          where: { tenantId, systemId, docType: "TAX_INVOICE", sourceDocId: id, status: { notIn: ["VOIDED", "CANCELLED"] } },
          select: { id: true, docType: true, docNo: true, status: true },
          orderBy: { id: "asc" },
        });
        for (const t of tis) {
          await lockDocumentRow(tx, tenantId, systemId, t.id);
          await tx.accountDocument.update({ where: { id: t.id }, data: { status: t.status === "DRAFT" ? "CANCELLED" : "VOIDED", voidedAt: new Date(), voidReason: `ยกเลิกตามใบรับเงินมัดจำ ${doc.docNo ?? ""}${reason ? ` — ${reason}` : ""}`.trim() } });
          if (t.status !== "DRAFT") {
            await reverseFor({ tenantId, systemId }, "AccountDocument", t.id, reason || "ยกเลิกตามใบรับเงินมัดจำ", tx);
            await emitDocumentVoided(tx, { tenantId, systemId }, { id: t.id, docType: t.docType, docNo: t.docNo, reason });
          }
        }
      }
      // CRM C5.4-C ▸ (review B1) ยกเลิกใบลดหนี้ ⇒ หนี้ของต้นทางกลับมา: PAID → PARTIAL/AWAITING_PAYMENT (ฟังก์ชันสถานะเดียว) ◂
      if (wasIssued && doc.docType === "CREDIT_NOTE" && doc.sourceDocId) {
        await rederiveInvoiceStatusInTx(tx, tenantId, systemId, doc.sourceDocId);
        await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, await creditNoteGroupChildIdsInTx(tx, systemId, doc.sourceDocId)); // round 11 · R10-10
      }
      // audit 1214 G6 ▸ ยกเลิกใบแจ้งหนี้ (การรับเงินถูกยกเลิกหมดแล้ว — ด่านข้างบน) ⇒ ใบเสร็จที่แปลงจากใบนี้ (ไม่ใช่ใบเสร็จอัตโนมัติของงวดรับเงิน
      //   ซึ่งยกเลิกไปพร้อมการชำระแล้ว) ไม่มีเงินรองรับอีก → ยกเลิกตาม · ร่าง = ยกเลิก (CANCELLED) ◂
      //   audit 1214 R1 ▸ ยกเลิกผ่านทางปกติ (voidDocumentInTx) ทีละใบ — ใบกำกับที่ออกจากใบเสร็จ + JV ถูกกลับตาม · ใบเสร็จหอพัก/ใบเสร็จที่มีเงิน
      //   การกระจาย หรือ JV ของตัวเอง ระบบยกเลิกตามไม่ได้ ⇒ ปฏิเสธทั้งครั้งพร้อมบอกให้ยกเลิกใบนั้นที่ต้นทางก่อน (เดิม update สถานะตรง ⇒ หอยกเลิกต่อไม่ได้) ◂
      if (doc.docType === "INVOICE") {
        const res = await tx.accountDocument.findMany({
          where: { tenantId, systemId, docType: "RECEIPT", sourceDocId: id, sourcePaymentId: null, status: { notIn: ["VOIDED", "CANCELLED"] } },
          select: { id: true, docNo: true, source: true, refType: true },
          orderBy: { id: "asc" },
        });
        for (const r of res) {
          const why = await convertedReceiptBlockInTx(tx, tenantId, systemId, id, r);
          if (why) throw new Error(why);
        }
        for (const r of res) await voidDocumentInTx(tx, tenantId, systemId, r.id, `ยกเลิกตามใบแจ้งหนี้ ${doc.docNo ?? ""}${reason ? ` — ${reason}` : ""}`.trim(), { cascade: true });
      }
      // audit 1214 S-M2 ▸ คำขอใบกำกับที่ยังเป็นร่าง (ลูกค้าขอผ่านลิงก์ /r/ หรือแปลงค้างไว้) ของต้นทางที่ยกเลิก ⇒ ยกเลิกตาม (ไม่ค้างให้กดออกทีหลัง) ◂
      await tx.accountDocument.updateMany({
        where: { tenantId, systemId, docType: "TAX_INVOICE", sourceDocId: id, status: "DRAFT" },
        data: { status: "CANCELLED", voidedAt: new Date(), voidReason: `ยกเลิกตามเอกสารต้นทาง ${doc.docNo ?? ""}${reason ? ` — ${reason}` : ""}`.replace("  ", " ").trim() },
      });
      // WO C4: "ยกเลิกเอกสาร" ออก webhook — ใน tx เดียวกับ reversal (ยกเลิกล้ม = ไม่มี event หลอก)
      // audit 1214 รอบ 2 (C4) ▸ ใบที่ระบบ "ยกเลิกตาม" (cascade) ซึ่งยังเป็นร่าง = ไม่เคยออก/ไม่เคยส่งออก ⇒ ไม่ส่ง event (พฤติกรรมเดิมก่อน R1 ที่อัปเดตร่างตรง)
      //   ผู้ใช้กดยกเลิกร่างเอง = ส่งเหมือนเดิม ◂
      if (!(opts.cascade && doc.status === "DRAFT")) {
        await emitDocumentVoided(tx, { tenantId, systemId }, {
          id,
          docType: doc.docType,
          docNo: doc.docNo,
          reason,
        });
      }
}

/**
 * audit 1214 R1 — ใบเสร็จที่ระบบ "ยกเลิกตาม" ใบแจ้งหนี้/การรับเงินไม่ได้ (คืนข้อความไทย · null = ยกเลิกตามได้):
 *   ใบเสร็จหอพัก (กระจายเงินไปหลายบิล + JV ส่วนเกิน — ยกเลิกที่หน้าหอพักเท่านั้น) · มีรายการรับเงินของตัวเอง · มี JV ที่ยังมีผลของตัวเอง ·
 *   มีการกระจายเงิน (relation CONVERT ที่มียอด) จากเอกสารอื่นที่ไม่ใช่ใบแจ้งหนี้นี้ ◂
 */
async function convertedReceiptBlockInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  invoiceId: string,
  r: { id: string; docNo: string | null; source: AccountDocSource | string; refType: string | null },
): Promise<string | null> {
  const no = r.docNo ?? "(ร่าง)";
  if (r.source === "DORM" || r.refType === DORM_RECEIPT_REF_TYPE)
    return `ใบเสร็จหอพัก ${no} ผูกอยู่กับใบแจ้งหนี้นี้ — ยกเลิกใบเสร็จนั้นที่ระบบหอพักก่อน (ระบบหอจะถอยเงินทุกบิลที่ใบเสร็จนั้นลงไว้) แล้วค่อยยกเลิกใบแจ้งหนี้/การรับเงินนี้`;
  if ((await tx.accountDocumentPayment.count({ where: { tenantId, systemId, documentId: r.id, voidedAt: null } })) > 0)
    return `ใบเสร็จ ${no} มีรายการรับเงินของตัวเอง — ยกเลิกใบเสร็จนั้นก่อน แล้วค่อยยกเลิกใบแจ้งหนี้/การรับเงินนี้`;
  if ((await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocument", refId: r.id, status: "POSTED", reversalOfId: null } })) > 0)
    return `ใบเสร็จ ${no} มีรายการบัญชีของตัวเอง — ยกเลิกใบเสร็จนั้นก่อน แล้วค่อยยกเลิกใบแจ้งหนี้/การรับเงินนี้`;
  if ((await tx.accountDocumentRelation.count({ where: { systemId, toId: r.id, type: "CONVERT", fromId: { not: invoiceId }, amount: { gt: 0 } } })) > 0)
    return `ใบเสร็จ ${no} กระจายเงินไปเอกสารอื่นด้วย — ยกเลิกใบเสร็จนั้นก่อน แล้วค่อยยกเลิกใบแจ้งหนี้/การรับเงินนี้`;
  return null;
}

/**
 * audit 1214 R3 — การรับเงินของใบแจ้งหนี้ลดลง (ยกเลิกงวด · เช็คเด้ง) ⇒ ใบเสร็จที่ "แปลง" จากใบแจ้งหนี้ (ไม่ใช่ใบเสร็จอัตโนมัติของงวด · ไม่ใช่ใบเสร็จหอ)
 *   ที่เงินไม่พอรองรับแล้ว ถูกยกเลิกผ่านทางปกติ (ใบใหม่สุดก่อน จน Σ ใบเสร็จที่มีผล ≤ เงินที่ยังรับอยู่) — กติกาเดียวกับด่านออกใบเสร็จ (issueDocumentInTx G3)
 *   ใบที่ยกเลิกตามไม่ได้ (convertedReceiptBlockInTx) ⇒ ปฏิเสธการยกเลิกรับเงินทั้งครั้ง · ลำดับล็อก: ใบแจ้งหนี้ (ผู้เรียกถือ) → ใบเสร็จ → ใบกำกับของใบเสร็จ ◂
 */
async function voidUncoveredConvertedReceiptsInTx(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  inv: { id: string; docNo: string | null },
  paidNow: number,
  reason: string,
): Promise<void> {
  const { tenantId, systemId } = ctx;
  const live = (
    await tx.accountDocument.findMany({
      where: { tenantId, systemId, docType: "RECEIPT", sourceDocId: inv.id, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
      select: { id: true, docNo: true, grandTotal: true, sourcePaymentId: true, source: true, refType: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    })
  ).filter((r) => r.source !== "DORM" && r.refType !== DORM_RECEIPT_REF_TYPE);
  let total = live.reduce((s, r) => s + r.grandTotal, 0);
  for (const r of live) {
    if (total <= paidNow) break;
    if (r.sourcePaymentId) continue; // ใบเสร็จอัตโนมัติของงวดอื่นที่ยังมีผล = มีเงินของงวดนั้นรองรับอยู่
    const why = await convertedReceiptBlockInTx(tx, tenantId, systemId, inv.id, r);
    if (why) throw new Error(why);
    await voidDocumentInTx(tx, tenantId, systemId, r.id, `ยกเลิกตามการยกเลิกรับชำระของใบแจ้งหนี้ ${inv.docNo ?? ""}${reason ? ` — ${reason}` : ""}`.replace(/\s+/g, " ").trim(), { cascade: true });
    total -= r.grandTotal;
  }
}

// สรุปหน้าแรก: ค้างรับ/พ้นกำหนด
export async function overviewStats(tenantId: string, systemId: string) {
  const openInvoices = await prisma.accountDocument.findMany({
    where: {
      tenantId,
      systemId,
      docType: "INVOICE",
      status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
    },
    select: { id: true, grandTotal: true, paidTotal: true, dueDate: true, status: true, validUntil: true },
  });
  // F-06: หักใบลดหนี้ที่ออกแล้วของแต่ละใบ → ยอดค้างรับหน้าจอตรงกับ GL 1100
  // CRM C5.4-C ▸ (hunt F1) ทั้งครอบครัวใบแจ้งหนี้ (ใบลดหนี้อ้างใบเสร็จ/ใบกำกับด้วย) ◂
  const cnBySource = await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, openInvoices.map((d) => d.id));
  let receivable = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  for (const d of openInvoices) {
    const remain = Math.max(0, d.grandTotal - d.paidTotal - (cnBySource.get(d.id) ?? 0));
    receivable += remain;
    if (isOverdue({ status: d.status, dueDate: d.dueDate, validUntil: d.validUntil })) {
      overdueCount += 1;
      overdueAmount += remain;
    }
  }
  const [docCount, contactCount] = await Promise.all([
    prisma.accountDocument.count({ where: { tenantId, systemId } }),
    prisma.accountContact.count({ where: { tenantId, systemId, archivedAt: null } }),
  ]);
  return { receivable, overdueCount, overdueAmount, docCount, contactCount };
}

// ─────────────────── WO 5.5 · ตัวเข้าถึง "คำขอชำระเงิน" ที่ยังไม่รู้ร้าน ───────────────────
//
// 🔴 3 ทางเข้านี้ **ไม่มี tenant/system มาก่อน** โดยธรรมชาติของงาน:
//    webhook ของผู้ให้บริการ (รู้แค่ chargeId/referenceId) · ลิงก์สาธารณะ (รู้แค่ token) · cron หมดอายุ (ทั้งระบบ)
//    ⇒ ต้องอ่าน/เขียนโดยไม่ผูก scope · ตัว token (128 บิต) และ referenceId คือ capability
//    วางไว้ที่นี่ (ชั้นข้อมูลของโมดูล) เพื่อให้ `payment-request.ts` เป็นตัวประสานล้วน ไม่แตะ prisma ดิบ
//    (กติกาเดียวกับ payment.ts ของ WO 1.4)

/** คำขอชำระเงิน 1 ใบจาก id — ใช้โดย webhook (referenceId = "acc:<id>") */
export async function findPaymentRequestById(id: string) {
  return prisma.accountPaymentRequest.findUnique({ where: { id } });
}

/** คำขอชำระเงิน 1 ใบจาก token สาธารณะ + หัวเอกสารเท่าที่หน้าสาธารณะต้องใช้ (ห้ามดึงข้อมูลลูกค้า) */
export async function findPaymentRequestByToken(token: string) {
  return prisma.accountPaymentRequest.findUnique({
    where: { token },
    select: {
      token: true,
      tenantId: true,
      systemId: true,
      amountSatang: true,
      method: true,
      qrPayload: true,
      status: true,
      expiresAt: true,
      paidAt: true,
      paidAmountSatang: true,
      document: { select: { docType: true, docNo: true, status: true } }, // audit 1214 R3 กลาง 12 ▸ + status ◂
    },
  });
}

/** ปิดคำขอที่เลยวันหมดอายุทั้งระบบ (cron) — ปลอดภัยต่อการรันซ้ำ (แตะเฉพาะแถวที่ยัง PENDING) */
export async function expirePaymentRequestsAll(now: Date, opts: { batchSize?: number } = {}): Promise<number> {
  // ACC step-1 (19 พ.ย.) ▸ เดิมรอบละ 500 แถวไม่มี orderBy แล้วจบ → ค้างเกิน 500 ต้องรอรอบ cron ถัดไป (ลิงก์ที่หมดอายุยังจ่ายได้)
  //   ตอนนี้ระบายทีละชุด (เรียง expiresAt,id) จนหมด · แต่ละชุดเป็นธุรกรรมของตัวเอง (สถานะ+event เกิดพร้อมกันเหมือนเดิม) ◂
  const size = Number.isInteger(opts.batchSize) && (opts.batchSize ?? 0) > 0 ? opts.batchSize! : 500;
  let total = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const { read, count } = await expirePaymentRequestsBatch(now, size);
    total += count;
    if (read < size) break;
  }
  return total;
}

async function expirePaymentRequestsBatch(now: Date, size: number): Promise<{ read: number; count: number }> {
  // WO C4: ต้องบอกปลายทางว่า "ลิงก์ใบไหนหมดอายุ" ⇒ อ่านแถวก่อนปิด (updateMany ไม่คืนแถวที่แตะ)
  //   ตัวนี้เดินข้ามร้าน (cron ของแพลตฟอร์ม) ⇒ event ผูก tenantId/systemId **ของแต่ละแถว**
  //   รันพร้อมกัน 2 โปรเซส: อีกตัวอาจปิดแถวไปก่อน → updateMany เห็น count น้อยกว่า rows แต่ event
  //   ไม่ซ้ำอยู่ดีเพราะคีย์ = requestId (unique(tenantId,idempotencyKey) + skipDuplicates)
  return prisma.$transaction(async (tx) => {
    const rows = await tx.accountPaymentRequest.findMany({
      where: { status: "PENDING", expiresAt: { lt: now } },
      select: {
        id: true,
        tenantId: true,
        systemId: true,
        documentId: true,
        amountSatang: true,
        document: { select: { docNo: true } },
      },
      orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
      take: size,
    });
    if (rows.length === 0) return { read: 0, count: 0 };
    const res = await tx.accountPaymentRequest.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    await emitPaymentRequestsExpired(
      tx,
      rows.map((r) => ({
        ctx: { tenantId: r.tenantId, systemId: r.systemId },
        requestId: r.id,
        documentId: r.documentId,
        docNo: r.document?.docNo ?? null,
        amountSatang: r.amountSatang,
      })),
    );
    return { read: rows.length, count: res.count };
  });
}

/**
 * WO C4 — ปิดคำขอชำระเงินเป็น "จ่ายแล้ว" + ยิง webhook ในธุรกรรมเดียว
 *
 * อยู่ที่นี่ (ไม่ใช่ `payment-request.ts`) เพราะไฟล์นั้น **ห้าม import prisma ดิบ** (fitness F5)
 * และเราต้องการ `$transaction` จริงเพื่อให้สถานะคำขอกับ event เกิด/ไม่เกิดพร้อมกัน
 * ทั้ง 2 ทางเข้า (webhook ของผู้ให้บริการ · คนกด "ยืนยันรับเงินแล้ว") เรียกตัวนี้ตัวเดียวกัน
 */
export async function markPaymentRequestPaid(
  ctx: { tenantId: string; systemId: string },
  requestId: string,
  data: Prisma.AccountPaymentRequestUncheckedUpdateInput,
  event: {
    documentId: string;
    docNo: string | null;
    amountSatang: number;
    provider: "PROMPTPAY_STATIC" | "BEAM";
    paymentId: string | null;
  },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const res = await tx.accountPaymentRequest.updateMany({
      where: { id: requestId, tenantId: ctx.tenantId, systemId: ctx.systemId },
      data,
    });
    if (res.count === 0) return;
    await emitPaymentRequestPaid(tx, ctx, { requestId, ...event });
  });
}

// ─────────────────── §5.6 ลิงก์สาธารณะขอใบกำกับภาษี ───────────────────

// เอกสารต้นทางที่ลูกค้าขอใบกำกับภาษีได้ (มี VAT รับรู้แล้ว → ออกใบกำกับ GL-neutral)
const PUBLIC_TAX_SOURCE: readonly AccountDocType[] = ["RECEIPT", "INVOICE", "DEPOSIT_RECEIPT"];

/**
 * audit 1214 S2-A (R2 ต่ำ) — เพิกถอนลิงก์สาธารณะของเอกสาร 1 ใบ (ลิงก์ที่ส่งไปแล้วเปิดไม่ได้ทันที)
 *   `rotate` = ออก token ใหม่แทน (ลิงก์เก่าตาย · ลิงก์ใหม่ใช้ได้) · ไม่มีลิงก์อยู่แล้ว = ไม่ทำอะไร (ok)
 */
export async function revokePublicLink(
  tenantId: string,
  systemId: string,
  docId: string,
  opts: { rotate?: boolean } = {},
): Promise<{ ok: true; token: string | null } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({ where: { id: docId, tenantId, systemId }, select: { id: true, publicToken: true } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (!doc.publicToken && !opts.rotate) return { ok: true, token: null };
  const token = opts.rotate ? randomBytes(18).toString("base64url") : null;
  await prisma.accountDocument.update({ where: { id: doc.id }, data: { publicToken: token } });
  return { ok: true, token };
}

/** สร้าง/คืน publicToken ของเอกสาร (สำหรับทำ QR/ลิงก์บนใบเสร็จ) — idempotent */
export async function ensurePublicTaxInvoiceLink(
  tenantId: string,
  systemId: string,
  docId: string,
): Promise<{ ok: true; token: string } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: { id: true, docType: true, status: true, publicToken: true },
  });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (!PUBLIC_TAX_SOURCE.includes(doc.docType))
    return { ok: false, reason: "เอกสารชนิดนี้ขอใบกำกับผ่านลิงก์ไม่ได้" };
  if (doc.status === "DRAFT" || doc.status === "CANCELLED" || doc.status === "VOIDED")
    return { ok: false, reason: "ต้องออกเอกสารก่อนจึงสร้างลิงก์ได้" };
  if (doc.publicToken) return { ok: true, token: doc.publicToken };
  const token = randomBytes(18).toString("base64url");
  await prisma.accountDocument.update({ where: { id: docId }, data: { publicToken: token } });
  return { ok: true, token };
}

// ─────────────────── SEC S3a.5 ▸ ลิงก์สาธารณะของใบเสนอราคา (`/doc/<token>`) ───────────────────
// มติเจ้าของ 7 พ.ย. 2569 (แทน R-Z48): ลูกค้าเปิดดูใบเสนอราคาทางลิงก์ได้ · token = `publicToken` คอลัมน์เดิม (24 ตัว base64url รูปเดียวกับ /r/)
//   ไม่แตะ `ensurePublicTaxInvoiceLink` (ชนิดเอกสารคนละชุด — ใบเสร็จ/ใบแจ้งหนี้ยังใช้ /r/ ตามเดิม) ◂

/** ชนิดเอกสารที่เปิดดูผ่าน `/doc/<token>` ได้ (รุ่นนี้ = ใบเสนอราคาเท่านั้น) */
export const PUBLIC_DOCUMENT_TYPES: readonly AccountDocType[] = ["QUOTATION"];
/** สถานะที่ "ออกแล้ว" ของใบเสนอราคา (ออก = รอตอบรับ) — DRAFT/ยกเลิก/ปฏิเสธ = ไม่มีลิงก์ */
const PUBLIC_DOCUMENT_STATUSES: readonly AccountDocStatus[] = ["AWAITING_ACCEPT", "ACCEPTED", "ISSUED"];

/** สร้าง/คืน publicToken ของใบเสนอราคาที่ออกแล้ว (idempotent · ใบเดิมมี token แล้ว = คืนตัวเดิม) */
export async function ensurePublicDocumentLink(
  tenantId: string,
  systemId: string,
  docId: string,
): Promise<{ ok: true; token: string } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: { id: true, docType: true, status: true, publicToken: true },
  });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (!PUBLIC_DOCUMENT_TYPES.includes(doc.docType)) return { ok: false, reason: "เอกสารชนิดนี้ยังเปิดดูผ่านลิงก์ไม่ได้ (รุ่นนี้เปิดได้เฉพาะใบเสนอราคา)" };
  if (doc.status === "DRAFT") return { ok: false, reason: "ใบเสนอราคายังเป็นฉบับร่าง — ต้องออกเอกสารก่อนจึงสร้างลิงก์ให้ลูกค้าได้" };
  if (!PUBLIC_DOCUMENT_STATUSES.includes(doc.status)) return { ok: false, reason: "ใบเสนอราคานี้ถูกยกเลิกหรือปฏิเสธแล้ว — สร้างลิงก์ให้ลูกค้าไม่ได้" };
  if (doc.publicToken) return { ok: true, token: doc.publicToken };
  const token = randomBytes(18).toString("base64url");
  // ยิงพร้อมกัน 2 ทาง: เขียนเฉพาะเมื่อยังว่าง (คำสั่งเดียว) แล้วอ่านค่าที่ชนะกลับ — ไม่มีลิงก์สองตัวต่อใบ
  await prisma.accountDocument.updateMany({ where: { id: doc.id, publicToken: null }, data: { publicToken: token } });
  const row = await prisma.accountDocument.findFirst({ where: { id: doc.id }, select: { publicToken: true } });
  return row?.publicToken ? { ok: true, token: row.publicToken } : { ok: false, reason: "สร้างลิงก์ไม่สำเร็จ ลองอีกครั้ง" };
}

/**
 * อ่านใบเสนอราคาจาก token สาธารณะ (ไม่ต้องล็อกอิน — token คือ capability) · ไม่เข้าเงื่อนไขใด ⇒ null (หน้าตอบ 404 เหมือน token ผิด)
 *   ชนิดต้องอยู่ใน PUBLIC_DOCUMENT_TYPES · สถานะออกแล้ว · ร้านเปิดลิงก์สาธารณะ (§9.2 `publicView.enabled`) · ยังไม่หมดอายุ (`expiryDays`)
 */
export async function publicDocumentByToken(token: string): Promise<{ tenantId: string; systemId: string; docId: string } | null> {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(token)) return null;
  const doc = await prisma.accountDocument.findFirst({
    where: { publicToken: token },
    select: { id: true, tenantId: true, systemId: true, docType: true, status: true, issueDate: true },
  });
  if (!doc) return null;
  if (!PUBLIC_DOCUMENT_TYPES.includes(doc.docType) || !PUBLIC_DOCUMENT_STATUSES.includes(doc.status)) return null;
  const settings = await getSettings(doc.tenantId, doc.systemId);
  const pub = settings.doc.publicView;
  if (!pub.enabled) return null;
  if (pub.expiryDays > 0 && Date.now() - doc.issueDate.getTime() > pub.expiryDays * 86_400_000) return null;
  return { tenantId: doc.tenantId, systemId: doc.systemId, docId: doc.id };
}

/** อ่านเอกสารสาธารณะจาก publicToken (ไม่ต้องล็อกอิน — token คือ capability) */
/** ACCOUNT-FIX A6 — เกณฑ์ "ยอดขั้นต่ำที่ให้ขอใบกำกับผ่านลิงก์" (0 = ไม่จำกัด) · pure ใช้ทั้งหน้า /r/ และด่านขอ */
export function publicTaxRequestBelowMin(grandTotalSatang: number, minAmountSatang: number): boolean {
  return minAmountSatang > 0 && grandTotalSatang < minAmountSatang;
}

export async function getPublicTaxContext(token: string): Promise<{
  systemId: string;
  tenantId: string;
  docId: string;
  orgName: string;
  docType: AccountDocType;
  docNo: string | null;
  issueDate: Date;
  grandTotal: number;
  vatRegistered: boolean;
  existingTaxInvoiceNo: string | null;
  pendingRequest: boolean; // R-D: มีคำขอ DRAFT รอ staff อนุมัติ
  // ── WO 8.1 (§9.2 "การแสดงข้อมูลสาธารณะ" + "ลิงก์ให้ลูกค้าขอใบกำกับ") ──
  /** ยอดค้างชำระ (สตางค์) — null = ตั้งค่าปิดไม่ให้แสดง */
  outstandingSatang: number | null;
  /** token ของคำขอชำระที่ยังเปิดอยู่ (ปุ่มจ่าย PromptPay) — null = ปิดไว้/ไม่มีคำขอ */
  payToken: string | null;
  /** เปิดให้ลูกค้ากรอกขอใบกำกับภาษีเองไหม */
  taxRequestEnabled: boolean;
  /** ข้อความ/เงื่อนไขที่เจ้าของตั้งไว้ให้แสดงบนหน้านี้ */
  taxRequestNote: string;
} | null> {
  const doc = await prisma.accountDocument.findFirst({
    where: { publicToken: token },
    select: {
      id: true, tenantId: true, systemId: true, docType: true, docNo: true,
      issueDate: true, grandTotal: true, paidTotal: true, status: true,
    },
  });
  if (!doc) return null;
  if (!PUBLIC_TAX_SOURCE.includes(doc.docType)) return null;
  // audit 1214 S-M2 ▸ ต้นทางยกเลิก/ยังเป็นร่าง = ลิงก์ใช้ไม่ได้ (ไม่มีฟอร์มขอใบกำกับ ไม่มีปุ่มจ่าย) ◂
  if (doc.status === "VOIDED" || doc.status === "CANCELLED" || doc.status === "DRAFT") return null;
  const settings = await getSettings(doc.tenantId, doc.systemId);
  const pub = settings.doc.publicView;
  // ปิดลิงก์สาธารณะทั้งระบบ = ปฏิบัติเหมือน token ไม่ถูกต้อง (ไม่บอกใบ้ว่ามีเอกสารอยู่จริง)
  if (!pub.enabled) return null;
  // อายุลิงก์: 0 = ไม่หมดอายุ · เกินกำหนดนับจากวันที่ออกเอกสาร = ปิด
  if (pub.expiryDays > 0 && Date.now() - doc.issueDate.getTime() > pub.expiryDays * 86_400_000) return null;
  // ใบกำกับที่ออกไปแล้วจากต้นทางนี้ (idempotent display)
  const existing = await prisma.accountDocument.findFirst({
    where: {
      systemId: doc.systemId, docType: "TAX_INVOICE", sourceDocId: doc.id,
      status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] },
    },
    select: { docNo: true },
    orderBy: { createdAt: "desc" },
  });
  // คำขอ DRAFT ที่ยังรออนุมัติ (public บันทึกแล้ว staff ยังไม่ออกเลข)
  const pending = existing ? null : await prisma.accountDocument.findFirst({
    where: { systemId: doc.systemId, docType: "TAX_INVOICE", sourceDocId: doc.id, sourcePaymentId: null, status: "DRAFT" },
    select: { id: true },
  });
  // ปุ่มจ่าย PromptPay (§9.2) — ใช้คำขอชำระที่ยัง PENDING และยังไม่หมดอายุของเอกสารใบนี้
  const payReq =
    pub.promptPayButton && doc.grandTotal > doc.paidTotal
      ? await prisma.accountPaymentRequest.findFirst({
          where: { systemId: doc.systemId, documentId: doc.id, status: "PENDING", expiresAt: { gt: new Date() } },
          orderBy: { createdAt: "desc" },
          select: { token: true },
        })
      : null;
  const payToken = payReq?.token ?? null;
  // audit 1214 B2 (R3 ต่ำ) ▸ ยอดค้างบนหน้า /r หักใบลดหนี้ที่ยังมีผลของเอกสารนี้ (บวกใบเพิ่มหนี้) — เดิม grandTotal − paidTotal ⇒ ลูกค้าเห็นยอดค้างเกินจริงหลังลดหนี้ ◂
  //   ใช้ตัวคิดเดียวกับการรับชำระ (familyCreditInTx · ยอดใบลดหนี้ทั้งสายของเอกสาร) ◂
  const noteAdj = pub.showOutstanding ? -(await familyCreditInTx(prisma as unknown as Prisma.TransactionClient, doc.systemId, doc.id)).grand : 0;
  return {
    systemId: doc.systemId,
    tenantId: doc.tenantId,
    docId: doc.id, // ACC T6.1 (เลน 2) ▸ หน้า /r/<token> บันทึก "เปิดลิงก์แล้ว" ของการส่ง ◂
    orgName: orgDisplayName(settings),
    docType: doc.docType,
    docNo: doc.docNo,
    issueDate: doc.issueDate,
    grandTotal: doc.grandTotal,
    vatRegistered: settings.vatRegistered,
    existingTaxInvoiceNo: existing?.docNo ?? null,
    pendingRequest: !!pending,
    outstandingSatang: pub.showOutstanding ? Math.max(0, doc.grandTotal + noteAdj - doc.paidTotal) : null,
    payToken: payToken,
    // ACCOUNT-FIX A6 — "ยอดขั้นต่ำที่ขอได้" มีผลจริง: ต่ำกว่าเกณฑ์ = ไม่มีฟอร์มขอ (ด่านจริงอยู่ issuePublicTaxInvoice)
    taxRequestEnabled: settings.doc.taxRequest.enabled && !publicTaxRequestBelowMin(doc.grandTotal, settings.doc.taxRequest.minAmountSatang),
    taxRequestNote: settings.doc.taxRequest.conditionNote,
  };
}

/**
 * ลูกค้าขอใบกำกับภาษีผ่านลิงก์สาธารณะ (R-D/C7) → บันทึกเป็น **คำขอ DRAFT** (ไม่ jump ISSUED/จองเลข/post GL)
 * staff อนุมัติ (issueDocument) ก่อนจึงจองเลข+โพสต์ · idempotent (คำขอเดิม/ใบที่ออกแล้ว → คืนสถานะเดิม)
 * กัน double-issue: partial unique (systemId, sourceDocId) WHERE docType='TAX_INVOICE' AND sourcePaymentId IS NULL
 *                    → catch P2002 คืนคำขอเดิม (M1)
 */
export async function issuePublicTaxInvoice(
  token: string,
  buyer: { name: string; taxId: string; branchCode?: string | null; address?: string | null; phone?: string | null; email?: string | null; /** ACC T3 (A5) ▸ ผู้ซื้อเป็น กิจการ (COMPANY) / บุคคลทั่วไป (PERSON) · ไม่ส่ง = ไม่ทราบ ◂ */ legalType?: "PERSON" | "COMPANY" | null },
): Promise<{ ok: true; requested: boolean; docNo: string | null; warnings: LegalWarning[] } | { ok: false; reason: string }> {
  const name = buyer.name.trim();
  const taxId = normalizeTaxId(buyer.taxId);
  if (!name) return { ok: false, reason: "กรุณากรอกชื่อผู้ซื้อ" };
  // T0.4 ▸ B2: เลขผู้ซื้อบังคับเฉพาะผู้ซื้อที่จด VAT (ฉ.39 ข้อ 7) ⇒ เว้นว่างได้ + คำเตือน BUYER_TAX_ID_MISSING (ผู้อนุมัติเห็นบนคำขอ)
  //   กรอกมาแต่หลักตรวจผิด = ยังปฏิเสธ (กันพิมพ์ผิด — ไม่ใช่เหตุผลกฎหมาย) ◂
  // ACC T3 (A5) ▸ กติกาเดียว (buyerTaxIdMissingWarning): บุคคลทั่วไป = เงียบ · กิจการ = ต้องยืนยันตอนอนุมัติ (ลูกค้าเห็นเป็นข้อความแจ้ง) ◂
  const buyerKind = buyer.legalType === "PERSON" || buyer.legalType === "COMPANY" ? buyer.legalType : null;
  const bw = buyerTaxIdMissingWarning({ taxId, business: buyerKind === null ? null : buyerKind === "COMPANY" });
  const warnings: LegalWarning[] = bw ? [{ ...bw, ack: false }] : [];
  if (taxId && !isValidThaiTaxId(taxId))
    return { ok: false, reason: "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง (ต้องเป็นตัวเลข 13 หลักและหลักตรวจสอบถูกต้อง) — ผู้ซื้อทั่วไปเว้นว่างได้" };

  try {
    const source = await prisma.accountDocument.findFirst({
      where: { publicToken: token },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
    });
    if (!source) return { ok: false, reason: "ลิงก์ไม่ถูกต้องหรือหมดอายุ" };
    if (!PUBLIC_TAX_SOURCE.includes(source.docType))
      return { ok: false, reason: "เอกสารนี้ขอใบกำกับไม่ได้" };
    // audit 1214 S-M2 ▸ ด่านเดียวกับ getPublicTaxContext (ยิง action ตรงด้วย token เก่าก็ไม่ผ่าน) ◂
    if (source.status === "VOIDED" || source.status === "CANCELLED" || source.status === "DRAFT")
      return { ok: false, reason: "ลิงก์ไม่ถูกต้องหรือหมดอายุ" };
    // SVC D.3 ▸ (T9 ข) ใบแจ้งหนี้หอ (รอบบิล/มีรายการยกเว้น) ขอใบกำกับผ่านลิงก์ไม่ได้ — ร่างคำขอจะขวางใบกำกับเฉพาะส่วน VAT ของหอ ◂
    if (dormTaxSourceBlocked(source)) return { ok: false, reason: "ใบแจ้งหนี้ค่าเช่าหอพักขอใบกำกับภาษีผ่านลิงก์นี้ไม่ได้ — ใบกำกับภาษี (เฉพาะรายการที่มี VAT) ออกให้พร้อมบิลแล้ว ติดต่อผู้ดูแลหอ" };
    const { tenantId, systemId } = source;
    const settings = await getSettings(tenantId, systemId);
    // 🔴 WO 9.2 ข้อ 4 — ด่านเดียวกับที่ `getPublicTaxContext` ใช้ซ่อนฟอร์ม **ต้องมีที่นี่ด้วย**
    //    ของเดิมตรวจแค่ตอนเรนเดอร์หน้า ⇒ ใครก็ยิง server action ตรงด้วย token เก่าได้
    //    (ปิดลิงก์สาธารณะ/ปิดคำขอใบกำกับ/ลิงก์หมดอายุแล้ว ก็ยังสร้างคำขอ DRAFT ได้เงียบ ๆ)
    //    ข้อความเดียวกับตอน token ผิด — ไม่บอกใบ้ว่ามีเอกสารอยู่จริง
    const pub = settings.doc.publicView;
    if (!pub.enabled) return { ok: false, reason: "ลิงก์ไม่ถูกต้องหรือหมดอายุ" };
    if (pub.expiryDays > 0 && Date.now() - source.issueDate.getTime() > pub.expiryDays * 86_400_000)
      return { ok: false, reason: "ลิงก์ไม่ถูกต้องหรือหมดอายุ" };
    if (!settings.doc.taxRequest.enabled)
      return { ok: false, reason: "ร้านนี้ปิดการขอใบกำกับภาษีผ่านลิงก์อยู่ — ติดต่อร้านค้าโดยตรง" };
    if (publicTaxRequestBelowMin(source.grandTotal, settings.doc.taxRequest.minAmountSatang))
      return {
        ok: false,
        reason: `ยอดเอกสารต่ำกว่ายอดขั้นต่ำที่ร้านตั้งไว้สำหรับขอใบกำกับภาษีผ่านลิงก์ (${(settings.doc.taxRequest.minAmountSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท) — ติดต่อร้านค้าโดยตรง`,
      };
    if (!settings.vatRegistered)
      return { ok: false, reason: "กิจการนี้ไม่ได้จดทะเบียนภาษีมูลค่าเพิ่ม" };

    // idempotent: มีคำขอ/ใบกำกับจากต้นทางนี้แล้ว (DRAFT รออนุมัติ หรือ ISSUED) → คืนสถานะเดิม
    const existing = await prisma.accountDocument.findFirst({
      where: {
        systemId, docType: "TAX_INVOICE", sourceDocId: source.id, sourcePaymentId: null,
        status: { notIn: ["VOIDED", "CANCELLED"] },
      },
      select: { docNo: true, status: true },
    });
    if (existing) return { ok: true, requested: false, docNo: existing.docNo, warnings };

    // ยอดใบกำกับ = ยอดต้นทาง หักส่วนมัดจำ (เหมือน convertDocument F-02)
    let tiSubTotal = source.subTotal;
    let tiVatAmount = source.vatAmount;
    const tiGrandTotal = source.grandTotal;
    if (source.depositDeducted > 0) {
      const rate = source.vatMode !== "NONE" ? settings.vatRateBp / 10000 : 0;
      const depBase = rate > 0 ? Math.round(source.depositDeducted / (1 + rate)) : source.depositDeducted;
      const depVat = source.depositDeducted - depBase;
      tiSubTotal = source.subTotal - depBase;
      tiVatAmount = source.vatAmount - depVat;
    }

    const snapshot = {
      name,
      taxId: taxId || null,
      // ผู้ขอใบกำกับผ่านลิงก์ที่มีเลข 13 หลัก = นิติบุคคล/บุคคลที่มีเลข (freeze M4) · ไม่มีเลข (T0.4) = ผู้ซื้อทั่วไป
      // ACC T3 (A5) ▸ ผู้ซื้อเลือกประเภทเองบนฟอร์ม (กิจการไม่มีเลข = ผู้อนุมัติต้องกดยืนยัน) · ไม่เลือก = ตามเลข (เดิม) ◂
      legalType: buyerKind ?? (taxId ? "COMPANY" : "PERSON"),
      // ACC T3 (A4) ▸ ไม่มีเลข = ไม่มีสาขา (เดิมตั้ง 00000 ⇒ ใบพิมพ์ขึ้น "สำนักงานใหญ่" ให้ผู้บริโภค) ◂
      branchCode: taxId ? buyer.branchCode?.trim() || "00000" : null,
      branchName: null,
      address: buyer.address?.trim() || null,
      phone: buyer.phone?.trim() || null,
      email: buyer.email?.trim() || null,
    };

    // ACC T2.5 ▸ ใบกำกับเต็มรูปที่ขอจากใบเสร็จ/ใบรับมัดจำ: ลงวันที่ของบิลเดิม (จุดที่ภาษีเกิดและลงบัญชีไปแล้ว) · อ้างเลขบิลเดิม ·
    //   ไม่มี JV ของตัวเอง (postTaxInvoice ข้ามต้นทางใบเสร็จ/มัดจำ) ⇒ ภาษีขายไม่ย้ายเดือนแม้ขอข้ามเดือน
    //   skill domain-shark-accounting-cases.md §1.5 [V] (ใบย่อ → เต็มรูป: "ลงวันเดือนปีให้ตรงกับ…ฉบับเดิม" + หมายเหตุอ้างเลขเดิม · กค 0706/พ./8612)
    //   ใบเสร็จขายสดของสมุด (ไม่ใช่ใบกำกับอย่างย่อ) ใช้กติกาเดียวกัน = ค่าเริ่มของระบบ (skill ไม่ได้พูดตรง) · ใบรับมัดจำ = วันที่รับเงินครบ (JV ภาษีของมัดจำ — T2.6)
    //   ใบแจ้งหนี้คงเดิม (วันนี้ — จุดรับผิดของบริการ/สินค้าตามกติกา T1.2) ◂
    const srcLabel = DOC_LABEL[source.docType as keyof typeof DOC_LABEL] ?? "เอกสาร";
    let tiDate = new Date();
    if (source.docType === "RECEIPT") tiDate = source.issueDate;
    if (source.docType === "DEPOSIT_RECEIPT") {
      const lastPay = await prisma.accountDocumentPayment.findFirst({ where: { documentId: source.id, systemId, voidedAt: null }, orderBy: [{ paidAt: "desc" }, { id: "desc" }], select: { paidAt: true } });
      tiDate = lastPay?.paidAt ?? source.issueDate;
    }
    const fromBill = source.docType === "RECEIPT" || source.docType === "DEPOSIT_RECEIPT";
    const citeNote = fromBill ? `ออกตามคำขอใบกำกับภาษีเต็มรูปของ${srcLabel}เลขที่ ${source.docNo ?? "-"} ลงวันที่ ${thDate(source.issueDate)}` : null;

    // บันทึกเป็นคำขอ DRAFT — staff ตรวจแล้วกด "ออกใบกำกับ" (issueDocument) เพื่อจองเลข+โพสต์ GL
    await prisma.accountDocument.create({
      data: {
        tenantId, systemId, docType: "TAX_INVOICE", status: "DRAFT", direction: "OUT",
        issueDate: tiDate, contactId: source.contactId,
        vatRounding: source.vatRounding, /* TAXOPT F2 */ vatMode: source.vatMode, vatTiming: source.vatTiming, taxPointBasis: source.taxPointBasis,
        subTotal: tiSubTotal, vatAmount: tiVatAmount, grandTotal: tiGrandTotal,
        discountAmount: source.discountAmount, note: citeNote ? [citeNote, source.note].filter(Boolean).join("\n") : source.note, sourceDocId: source.id,
        ...(fromBill ? { reference: (source.docNo ?? "").slice(0, 35) || null } : {}),
        contactSnapshot: snapshot as Prisma.InputJsonValue,
        // T0.4 — คำเตือนของคำขอให้ผู้อนุมัติเห็นในหมายเหตุภายใน (ทะเบียนกลาง)
        ...(warnings.length ? { internalNote: warnings.map((w) => `คำเตือน: ${w.messageTh}`).join("\n") } : {}),
        lines: {
          create: source.lines.map((l, i) => ({
            tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty,
            unitName: l.unitName, unitPrice: l.unitPrice, discount: l.discount,
            vatRateBp: l.vatRateBp, amount: l.amount, lineKind: l.lineKind,
          })),
        },
      },
    });
    return { ok: true, requested: true, docNo: null, warnings };
  } catch (e) {
    // M1: race → partial unique (systemId, sourceDocId) ชน → คืนคำขอเดิม
    if (e instanceof Error && "code" in e && (e as { code?: string }).code === "P2002") {
      const src = await prisma.accountDocument.findFirst({ where: { publicToken: token }, select: { id: true, systemId: true } });
      const dup = src ? await prisma.accountDocument.findFirst({
        where: { systemId: src.systemId, docType: "TAX_INVOICE", sourceDocId: src.id, sourcePaymentId: null, status: { notIn: ["VOIDED", "CANCELLED"] } },
        select: { docNo: true },
      }) : null;
      return { ok: true, requested: false, docNo: dup?.docNo ?? null, warnings };
    }
    // 🔴 WO 9.2 ข้อ 4 — หน้านี้เป็น "สาธารณะ" ⇒ ห้ามคืนข้อความ error ดิบ (ของเดิมส่ง `e.message`
    //    ของ Prisma ออกไปเลย = ชื่อตาราง/คอลัมน์/ข้อจำกัดรั่วให้คนนอกอ่าน) · ของจริงลง log ฝั่งเรา
    console.error(
      `[account] issuePublicTaxInvoice ล้มเหลว — ${e instanceof Error ? e.name || "Error" : "unknown"}`,
    );
    return { ok: false, reason: "ขอใบกำกับไม่สำเร็จ — กรุณาลองใหม่หรือติดต่อร้านค้า" };
  }
}

// ── helpers สำหรับ facade (index.ts ห้าม import prisma ตรง — F5) · WO-0010 ──
export async function findAccountLinkFor(
  tenantId: string,
  linkedKind: AccountLinkedKind,
  linkedId: string,
) {
  // WO 8.3: กรอง enabled ด้วย (ดูเหตุผลที่ findAccountLinkForPos)
  return prisma.accountSystemLink.findFirst({
    where: { tenantId, linkedKind, linkedId, archivedAt: null, enabled: true },
    select: { systemId: true },
  });
}
export async function findDocByRef(systemId: string, docType: AccountDocType, refType: string, refId: string) {
  return prisma.accountDocument.findFirst({ where: { systemId, docType, refType, refId }, select: { id: true } });
}

/** WO 1.5 — เอกสารอ้างอิงแบบย่อ (สำหรับแถบ "เอกสารที่เกี่ยวข้อง" ของหน้าเอกสาร V2) */
export async function getDocRef(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ id: string; docType: AccountDocType; docNo: string | null; status: AccountDocStatus } | null> {
  return prisma.accountDocument.findFirst({
    where: { id, tenantId, systemId },
    select: { id: true, docType: true, docNo: true, status: true },
  });
}

/** M3.7 — แถวเอกสารแบบย่อของ "ผู้ติดต่อกลาง (party) คนหนึ่ง" (ไทม์ไลน์สมาชิกอ่านผ่าน facade) */
export type PartyDocRow = {
  id: string;
  systemId: string;
  docType: AccountDocType;
  /** ป้ายไทยของชนิดเอกสาร (ใบเสร็จรับเงิน · ใบกำกับภาษีอย่างย่อ …) */
  docLabel: string;
  docNo: string | null;
  status: AccountDocStatus;
  statusLabel: string;
  totalSatang: number;
  issuedAt: Date;
  createdAt: Date;
  refType: string | null;
  refId: string | null;
  /** หน้าเอกสาร (เฉพาะชนิดที่มีหน้ารายละเอียดจริง — ชนิดอื่น = null) */
  href: string | null;
};

const PARTY_DOC_EXTRA_LABEL: Partial<Record<AccountDocType, string>> = {
  TAX_INVOICE_ABB: "ใบกำกับภาษีอย่างย่อ",
};

/**
 * M3.7 (§8 ไทม์ไลน์สมาชิก · read-through) — เอกสารบัญชีทุกระบบบัญชีของร้านที่ผูกผู้ติดต่อซึ่งเป็น party นี้
 * 🔴 อ่านอย่างเดียว · ขาออก (ฝั่งขาย/รับเงิน) เท่านั้น — เอกสารฝั่งจ่าย (ซื้อ/ค่าใช้จ่าย) ไม่ใช่ "ประวัติลูกค้า"
 * 🔴 รวม DRAFT ด้วย (สถานะบอกใน `status`) — ใบเสนอราคาที่ร่างให้ลูกค้าอยู่ก็คือเรื่องที่คุยกับเขาอยู่
 */
export async function listDocsByParty(tenantId: string, partyId: string, opts: { take?: number } = {}): Promise<PartyDocRow[]> {
  if (!partyId) return [];
  const take = Math.min(Math.max(1, Math.trunc(opts.take ?? 100)), 200);
  const rows = await prisma.accountDocument.findMany({
    where: { tenantId, direction: "OUT", contact: { partyId, tenantId } },
    orderBy: [{ issueDate: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      systemId: true,
      docType: true,
      docNo: true,
      status: true,
      grandTotal: true,
      issueDate: true,
      createdAt: true,
      refType: true,
      refId: true,
    },
  });
  return rows.map((r) => ({
    id: r.id,
    systemId: r.systemId,
    docType: r.docType,
    docLabel: DOC_LABEL[r.docType] ?? PARTY_DOC_EXTRA_LABEL[r.docType] ?? "เอกสาร",
    docNo: r.docNo,
    status: r.status,
    statusLabel: STATUS_LABEL[r.status] ?? r.status,
    totalSatang: r.grandTotal,
    issuedAt: r.issueDate,
    createdAt: r.createdAt,
    refType: r.refType,
    refId: r.refId,
    href: isVisibleDocType(r.docType) ? accountDocHrefFor(r.systemId, r.docType, r.id) : null, // audit 1214 UR8 ▸ ตัวสร้างลิงก์กลาง ◂
  }));
}
/**
 * จับคู่ผู้ติดต่อด้วยเบอร์โทรแบบ normalize (WO 0.2 → คอลัมน์จริงใน WO 0.3)
 *
 * ทางหลัก: `where { systemId, phoneNorm, archivedAt: null }` — ยิงตรงเข้าดัชนี `[systemId, phoneNorm]`
 *   (ไม่มีการสแกน/ไม่มีเพดานจำนวนแถวอีกแล้ว — ของเดิมโหลดสูงสุด 5000 แถวมา normalize ใน JS)
 *
 * ทางสำรอง (ชั่วคราว): ถ้าระบบนี้ **ยังไม่ได้ backfill เลยสักแถว** (มีผู้ติดต่อที่มีเบอร์ แต่ phoneNorm
 *   ว่างทั้งระบบ) ให้ย้อนไปใช้วิธีเดิม เพื่อไม่ให้ระบบที่ deploy โค้ดใหม่ก่อนรัน backfill
 *   "จับคู่ไม่ได้ทั้งกระดาน" แล้วสร้างผู้ติดต่อซ้ำเป็นพรวด
 *   👉 หลังรัน `scripts/backfill-acc-v2-phone-norm.mts` บน prod แล้ว ทางนี้จะไม่ถูกใช้อีกเลย
 *   (เงื่อนไขคือ "ทั้งระบบว่าง" ไม่ใช่ "หาไม่เจอ" — ไม่งั้นทุกครั้งที่ไม่เจอจะไปสแกนตารางฟรี ๆ)
 */
async function findContactByPhoneNorm(
  systemId: string,
  phone: string,
): Promise<{ id: string; partyId: string | null } | null> {
  const norm = normalizePhoneTh(phone);
  if (norm.length < 8) return null; // สั้นเกินกว่าจะเป็นกุญแจตัวตน
  const hit = await prisma.accountContact.findFirst({
    where: { systemId, archivedAt: null, phoneNorm: norm },
    select: { id: true, partyId: true },
    orderBy: { createdAt: "asc" },
  });
  if (hit) return hit;
  return findContactByPhoneLegacyScan(systemId, norm);
}

/**
 * ทางสำรองก่อน backfill เท่านั้น (ดู findContactByPhoneNorm) — คืน null ทันทีถ้าระบบนี้ backfill แล้ว
 * ⚠️ ห้ามเรียกจากที่อื่น
 */
async function findContactByPhoneLegacyScan(
  systemId: string,
  norm: string,
): Promise<{ id: string; partyId: string | null } | null> {
  const filled = await prisma.accountContact.count({
    where: { systemId, archivedAt: null, phoneNorm: { not: null } },
  });
  if (filled > 0) return null; // ระบบนี้ backfill แล้ว → ทางหลักคือคำตอบสุดท้าย
  const rows = await prisma.accountContact.findMany({
    where: { systemId, archivedAt: null, NOT: { phone: null } },
    select: { id: true, phone: true, partyId: true },
    orderBy: { createdAt: "asc" },
    take: 5000, // เพดานเดิมของ WO 0.2 — คงไว้เฉพาะทางสำรองนี้ (กันโหลดทั้งตารางถ้ายังไม่ backfill)
  });
  const found = rows.find((r) => normalizePhoneTh(r.phone) === norm);
  return found ? { id: found.id, partyId: found.partyId } : null;
}

/**
 * WO 3.1 — ผู้ติดต่อที่จับคู่ได้แล้วแต่ยังไม่มี partyId (สร้างก่อน WO นี้) → เติมให้ (backfill on read)
 * ล้มเหลว = เงียบ (ยังคืนผู้ติดต่อเดิมได้ตามปกติ — ไม่ block การออกเอกสาร)
 */
async function backfillContactPartyId(
  ctx: { tenantId: string; systemId: string },
  contact: { id: string; partyId: string | null },
  c: { name: string; phone?: string | null; email?: string | null; taxId?: string | null; branchCode?: string | null },
): Promise<{ id: string }> {
  if (contact.partyId) return { id: contact.id };
  const partyId = await party.safeFindOrCreate(ctx.tenantId, {
    name: c.name,
    phone: c.phone ?? null,
    email: c.email ?? null,
    taxId: c.taxId ?? null,
    branchCode: c.branchCode ?? null,
  });
  if (partyId) {
    await prisma.accountContact.updateMany({
      where: { id: contact.id, systemId: ctx.systemId },
      data: { partyId },
    });
  }
  return { id: contact.id };
}

/**
 * หา/สร้างผู้ติดต่อฝั่งบัญชีจากระบบอื่น (CRM/POS/แชท ผ่าน facade `index.ts`)
 * ลำดับจับคู่ (MAP §F.4) — **ห้ามจับด้วยชื่อเปล่า** และกรอง `archivedAt: null` เสมอ:
 *   1) เลขผู้เสียภาษี + รหัสสาขา (คู่นี้คือกุญแจตัวตนตามกฎหมาย)
 *   2) เบอร์โทร normalize (+66… = 0…)
 *   3) ชื่อ **และ** อีเมล ตรงกันทั้งคู่
 *   ไม่เข้าเงื่อนไขไหนเลย → สร้างใหม่ (ยอมมีซ้ำ ดีกว่าหยิบผู้ติดต่อของคนอื่นมาใช้เงียบ ๆ)
 */
export async function findOrCreateCustomerContact(
  ctx: { tenantId: string; systemId: string },
  c: {
    name: string;
    phone?: string | null;
    email?: string | null;
    taxId?: string | null;
    branchCode?: string | null;
    /** WO 3.1 (MAP §F.5) — ผู้เรียก (เช่น CRM) รู้ partyId ของผู้ติดต่อฝั่งตัวเองอยู่แล้ว → ใช้เป็นกุญแจแรก */
    partyId?: string | null;
    /** POS P1.13 (มติ 1 · เพิ่มล้วน): ที่อยู่สตริงรวม + ชนิดนิติบุคคล/บุคคล — ใช้ตอน "สร้างใหม่" เท่านั้น (ผู้ติดต่อเดิมที่จับคู่ได้ไม่ถูกแก้) */
    address?: string | null;
    legalType?: AccountLegalType;
  },
) {
  // (0) partyId ที่ผู้เรียกส่งมา — ถ้าเคยออกเอกสารให้ตัวตนนี้ในระบบบัญชีนี้แล้ว ใช้ผู้ติดต่อเดิม
  if (c.partyId) {
    const byParty = await prisma.accountContact.findFirst({
      where: { systemId: ctx.systemId, archivedAt: null, partyId: c.partyId },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    if (byParty) return byParty;
  }

  // (1) เลขผู้เสียภาษี + สาขา
  const taxId = normalizeTaxId(c.taxId);
  if (taxId) {
    const branchCode = c.branchCode || "00000";
    const byTax = await prisma.accountContact.findFirst({
      where: { systemId: ctx.systemId, archivedAt: null, taxId, branchCode },
      select: { id: true, partyId: true },
      orderBy: { createdAt: "asc" },
    });
    if (byTax) return backfillContactPartyId(ctx, byTax, c);
  }

  // (2) เบอร์โทร (normalize)
  if (c.phone) {
    const byPhone = await findContactByPhoneNorm(ctx.systemId, c.phone);
    if (byPhone) return backfillContactPartyId(ctx, byPhone, c);
  }

  // (3) ชื่อ + อีเมล ต้องตรงทั้งคู่ (ชื่ออย่างเดียวไม่พอ — ชื่อซ้ำกันได้)
  const email = (c.email ?? "").trim();
  if (email) {
    const byNameEmail = await prisma.accountContact.findFirst({
      where: { systemId: ctx.systemId, archivedAt: null, name: c.name, email },
      select: { id: true, partyId: true },
      orderBy: { createdAt: "asc" },
    });
    if (byNameEmail) return backfillContactPartyId(ctx, byNameEmail, c);
  }

  // 🔴 CRM v2 · C0.3: ผู้เรียกที่ "รู้ partyId" ต้องสร้างผ่านประตูเดียวกับ `ensureAccountContact`
  //    (ล็อกที่ฐานข้อมูลต่อ `(systemId, partyId)`) ไม่งั้นจะมี **สองประตู** ที่ SELECT-then-INSERT บนกุญแจ
  //    เดียวกัน: ใบเสนอราคาที่ออกพร้อมกับงาน sync ผู้ติดต่อของ Party เดียวกัน = ผู้ติดต่อ 2 ใบต่อ 1 ตัวตน
  //    ⇒ เอกสารของลูกค้าแตกเป็นสองกอง และ `outstandingByContacts` รายงานยอดค้างเป็นสองก้อน
  //    แถวที่ได้เหมือน `createContact` ทุกคอลัมน์ (kind/legalType/branchCode/phoneNorm/เลขที่/event เดียวกัน)
  if (c.partyId) {
    const ensured = await ensureAccountContact(ctx, {
      partyId: c.partyId,
      name: c.name,
      taxId: c.taxId ?? null,
      branchCode: c.branchCode ?? null,
      phone: c.phone ?? null,
      email: c.email ?? null,
    });
    return { id: ensured.id };
  }

  return createContact({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    kind: "CUSTOMER",
    name: c.name,
    phone: c.phone ?? null,
    email: c.email ?? null,
    taxId: taxId || null,
    branchCode: c.branchCode || undefined,
    partyId: c.partyId ?? undefined,
    ...(c.address ? { address: c.address } : {}), // POS P1.13 ▸ มติ 1 ◂
    ...(c.legalType ? { legalType: c.legalType } : {}),
  } as Parameters<typeof createContact>[0]);
}
export async function setDocExternalRef(docId: string, ref: { refSystemId: string; refType: string; refId: string }) {
  await prisma.accountDocument.update({ where: { id: docId }, data: ref });
}

/**
 * audit 1214 FIN (B2 ต่ำ) ▸ ใบแจ้งหนี้จากระบบภายนอก (CRM) ที่อ้างกุญแจเดียวกันเกิดสองใบพร้อมกัน — ใบแรกตามเวลาสร้างชนะ
 *   ใบ `mine` ที่แพ้ (ร่างไม่มีเลข) ถูกลบ · คืน id ใบที่ชนะ ◂
 */
export async function externalInvoiceWinner(systemId: string, refType: string, refId: string, mine: string): Promise<string> {
  const twins = await prisma.accountDocument.findMany({
    where: { systemId, docType: "INVOICE", refType, refId, status: { notIn: ["VOIDED", "CANCELLED"] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const winner = twins[0]?.id ?? mine;
  if (winner !== mine) await prisma.accountDocument.deleteMany({ where: { id: mine, systemId, status: "DRAFT", docNo: null } });
  return winner;
}

// ═══════════════════════════════════════════════════════════════
// CRM v2 · C0.3-A — สิ่งที่โมดูลอื่น (CRM) ต้องใช้แต่ยังไม่มีในโมดูลบัญชี
//   เรียกผ่าน facade `account/index.ts` เท่านั้น (F2.2) · additive ล้วน — ไม่มีผู้เรียกเดิมรายไหนพฤติกรรมเปลี่ยน
// ═══════════════════════════════════════════════════════════════

/** ข้อมูลเชื่อมโยงของเอกสาร 1 ใบ — event ของบัญชีส่งมาแค่ `documentId` ⇒ ผู้บริโภคฝั่ง CRM ต้องถามกลับ */
export type DocLinkInfo = {
  docId: string;
  systemId: string;
  docType: AccountDocType;
  status: AccountDocStatus;
  docNo: string | null;
  contactId: string | null;
  /** ตัวตนกลางของผู้ติดต่อในเอกสาร (AccountContact.partyId) — null = ผู้ติดต่อยังไม่ผูก Party/ไม่มีผู้ติดต่อ */
  partyId: string | null;
  sourceDocId: string | null;
  refSystemId: string | null;
  refType: string | null;
  refId: string | null;
  grandTotal: number;
  paidTotal: number;
};

/**
 * อ่านข้อมูลเชื่อมโยงของเอกสารด้วย tenant + id (ไม่ต้องรู้ systemId ล่วงหน้า — event ไม่ได้ส่งมาให้)
 * ไม่พบ/ข้ามร้าน → `null` (ไม่ throw · ไม่บอกว่าเอกสารของร้านอื่นมีอยู่จริงไหม)
 */
export async function docLinkInfo(tenantId: string, docId: string): Promise<DocLinkInfo | null> {
  if (!tenantId || !docId) return null;
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId },
    select: {
      id: true,
      systemId: true,
      docType: true,
      status: true,
      docNo: true,
      contactId: true,
      sourceDocId: true,
      refSystemId: true,
      refType: true,
      refId: true,
      grandTotal: true,
      paidTotal: true,
      contact: { select: { partyId: true } },
    },
  });
  if (!doc) return null;
  return {
    docId: doc.id,
    systemId: doc.systemId,
    docType: doc.docType,
    status: doc.status,
    docNo: doc.docNo,
    contactId: doc.contactId,
    partyId: doc.contact?.partyId ?? null,
    sourceDocId: doc.sourceDocId,
    refSystemId: doc.refSystemId,
    refType: doc.refType,
    refId: doc.refId,
    grandTotal: doc.grandTotal,
    paidTotal: doc.paidTotal,
  };
}

// CRM C2.7-fix ▸ (รอบ 3–4 · N9 · มติผู้คุมงานหลังตรวจเงิน) สมุดการรับชำระของเอกสาร 1 ใบแบบผอม — อ่านล้วน
//   ทางเดินเงินของ CRM ตัดสิน "ยกเลิกแล้ว / ครบแล้ว / ส่วนต่างภาษีหัก ณ ที่จ่ายเท่าไร" **ในธุรกรรมที่ถือล็อกเงินอยู่** (ส่ง `db` = tx)
//   `listDocPayments` ของหน้าเอกสารหนักเกินไป (หาชื่อบัญชีเงิน/เช็ค/ผู้บันทึกผ่าน membership) และอ่านนอกธุรกรรมได้อย่างเดียว
//   รอบ 4: **รวมยอดใน SQL** (R-E.8 — ไม่มีรายการแถวให้บวกใน JS · ไม่มีเพดานจำนวนแถว) · ผูกร้านเสมอ (X1) · ไม่ join สมาชิก/ผู้ใช้
//   อยู่ในไฟล์นี้เพราะ F5.1 (raw prisma ในโมดูลห้ามเพิ่มไฟล์) ◂
export type DocPaymentLedger = {
  systemId: string;
  docType: string;
  status: string;
  grandTotal: number;
  paidTotal: number;
  /** Σ `amount` (เงินสด ไม่รวม WHT) ของการรับชำระที่ยังไม่ถูกยกเลิก */
  liveCashSatang: number;
  /** `opts.paymentId` ถูกยกเลิกแล้วไหม — null = ไม่ได้ถาม หรือไม่พบการรับชำระนั้นในเอกสารนี้ */
  paymentVoided: boolean | null;
  /** CRM C5.4-C ▸ Σ (`amount` + `whtAmountSatang`) ของการรับชำระที่ยังไม่ถูกยกเลิก = ยอดที่ตัดหนี้จริง (รวมที่ฐานข้อมูล) ◂ */
  liveTieOffSatang: number;
  /** CRM C5.4-C ▸ Σ `grandTotal` ของใบลดหนี้ที่ออกแล้วและยังไม่ถูกยกเลิก ซึ่งอ้างอิงเอกสารนี้ (นิยามเดียวกับ F-05 ของ recordPayment) ◂ */
  creditNoteSatang: number;
};

export async function docPaymentLedger(
  tenantId: string,
  docId: string,
  opts: { paymentId?: string; db?: Prisma.TransactionClient } = {},
): Promise<DocPaymentLedger | null> {
  if (!tenantId || !docId) return null;
  const q = (opts.db ?? prisma) as Prisma.TransactionClient;
  const doc = await q.accountDocument.findFirst({
    where: { id: docId, tenantId },
    select: { id: true, systemId: true, docType: true, status: true, grandTotal: true, paidTotal: true },
  });
  if (!doc) return null;
  const live = await q.accountDocumentPayment.aggregate({
    where: { tenantId, systemId: doc.systemId, documentId: doc.id, voidedAt: null },
    _sum: { amount: true, whtAmountSatang: true },
  });
  // CRM C5.4-C ▸ ใบลดหนี้ที่อ้างอิงเอกสารนี้ (ยังมีผล) — F-05 ◂
  const cn = { _sum: { grandTotal: (await familyCreditInTx(q, doc.systemId, doc.id)).grand } }; // hunt F1: ทั้งครอบครัว
  const pay = opts.paymentId
    ? await q.accountDocumentPayment.findFirst({ where: { id: opts.paymentId, tenantId, documentId: doc.id }, select: { voidedAt: true } })
    : null;
  return {
    systemId: doc.systemId,
    docType: doc.docType,
    status: doc.status,
    grandTotal: doc.grandTotal,
    paidTotal: doc.paidTotal,
    liveCashSatang: live._sum.amount ?? 0,
    paymentVoided: pay ? pay.voidedAt !== null : null,
    liveTieOffSatang: (live._sum.amount ?? 0) + (live._sum.whtAmountSatang ?? 0),
    creditNoteSatang: cn._sum.grandTotal ?? 0,
  };
}

// CRM C5.4-C ▸ (L2-M2 · L2-M3 · มติผู้คุมงาน: มูลค่าที่ชนะ = ก่อน VAT · ใบลดหนี้ลดมูลค่าที่ชนะ) ฐานมูลค่าของ "เอกสารหลัก" ของดีล 1 ใบ — อ่านล้วน
//   preVat = subTotal − discountAmount (นิยามเดียวกับ docNetBeforeVat/computeTotals) · vatIncl = grandTotal + depositDeducted (ยอดก่อนหักมัดจำ — H3)
//   ใบลดหนี้ = ใบที่ออกแล้วและยังมีผล ซึ่งอ้างอิงเอกสารนี้ **หรือ** อ้างอิงเอกสารที่แปลงมาจากเอกสารนี้ (ใบแจ้งหนี้ของใบเสนอราคา)
//   รวมยอดใน SQL (R-E.8) · ผูกร้านเสมอ (X1) · ไม่พบ/ข้ามร้าน = null ◂
export type DocWonBasis = { preVat: number; vatIncl: number; creditPreVat: number; creditVatIncl: number };
export async function docWonBasis(tenantId: string, docId: string, opts: { db?: Prisma.TransactionClient } = {}): Promise<DocWonBasis | null> {
  if (!tenantId || !docId) return null;
  const q = (opts.db ?? prisma) as Prisma.TransactionClient;
  const doc = await q.accountDocument.findFirst({
    where: { id: docId, tenantId },
    select: { id: true, systemId: true, subTotal: true, discountAmount: true, grandTotal: true, depositDeducted: true },
  });
  if (!doc) return null;
  // hunt F1: ครอบครัวเดียวกับทุกทาง (docFamilyIds — ลูกหลาน ≤ 3 ชั้น: ใบเสนอราคา → ใบแจ้งหนี้ → ใบเสร็จ → ใบกำกับ)
  const fam = await familyCreditInTx(q, doc.systemId, doc.id);
  return {
    preVat: Math.max(0, doc.subTotal - doc.discountAmount),
    vatIncl: Math.max(0, doc.grandTotal + Math.max(0, doc.depositDeducted)),
    creditPreVat: fam.net,
    creditVatIncl: fam.grand,
  };
}
// ◂ CRM C2.7-fix

// CRM C3.3 ▸ ฐานคอมมิชชันก่อน VAT (มติผู้คุมงาน B1): ยอดรายได้สุทธิของเอกสาร 1 ใบ **ก่อน VAT** = subTotal − discountAmount
//   (นิยามเดียวกับ computeTotals/gl.postDocument — สมดุลทั้ง EXCLUDE/INCLUDE) · อ่านล้วน · ผูกร้านเสมอ · ไม่พบ/ข้ามร้าน = null ◂
export async function docNetBeforeVat(tenantId: string, docId: string): Promise<number | null> {
  if (!tenantId || !docId) return null;
  const doc = await prisma.accountDocument.findFirst({ where: { id: docId, tenantId }, select: { subTotal: true, discountAmount: true } });
  return doc ? Math.max(0, doc.subTotal - doc.discountAmount) : null;
}

// CRM C3.3 ▸ อัตราส่วนก่อน VAT ต่อ "เอกสารของแต่ละงวด" (รีวิวเงินรอบ 5 N6): การรับชำระ → เอกสารของมัน · เอกสาร → (net, grand)
//   net = subTotal − discountAmount (นิยามเดียวกับ computeTotals) · grand = ยอดรวมก่อนหักมัดจำ (C3.3-fix H3) · อ่านล้วน · ผูกร้าน · ไม่พบ = ไม่อยู่ในผลลัพธ์ ◂
export async function commissionDocRatios(
  tenantId: string,
  input: { paymentIds: string[]; docIds: string[]; creditSourceIds?: string[] },
): Promise<{ payments: Record<string, { net: number; grand: number }>; docs: Record<string, { net: number; grand: number }>; credits: Record<string, { net: number; grand: number }> }> {
  const out = { payments: {} as Record<string, { net: number; grand: number }>, docs: {} as Record<string, { net: number; grand: number }>, credits: {} as Record<string, { net: number; grand: number }> };
  if (!tenantId) return out;
  // CRM C5.4-C ▸ L2-M3: อัตราส่วนก่อน VAT ของ "ใบลดหนี้ทุกใบที่ยังมีผล" ต่อเอกสารต้นทาง (แถวเงิน CREDIT_NOTE ของดีลผูกกับเอกสารต้นทาง) ◂
  const creditIds = [...new Set((input.creditSourceIds ?? []).filter(Boolean))].slice(0, 500);
  // hunt F1: ใบลดหนี้ของทั้งครอบครัวของเอกสารต้นทาง (แถวเงิน CREDIT_NOTE ของ CRM ผูกกับใบแจ้งหนี้แม่)
  for (const id of creditIds) {
    const d = await prisma.accountDocument.findFirst({ where: { id, tenantId }, select: { systemId: true } });
    if (!d) continue;
    const fam = await familyCreditInTx(prisma as unknown as Prisma.TransactionClient, d.systemId, id);
    if (fam.grand > 0) out.credits[id] = { net: fam.net, grand: fam.grand };
  }
  const payIds = [...new Set(input.paymentIds.filter(Boolean))].slice(0, 500);
  const pays = payIds.length
    ? await prisma.accountDocumentPayment.findMany({ where: { tenantId, id: { in: payIds } }, select: { id: true, documentId: true }, take: payIds.length })
    : [];
  const docIds = [...new Set([...input.docIds.filter(Boolean), ...pays.map((p) => p.documentId)])].slice(0, 1_000);
  const docs = docIds.length
    ? await prisma.accountDocument.findMany({ where: { tenantId, id: { in: docIds } }, select: { id: true, subTotal: true, discountAmount: true, grandTotal: true, depositDeducted: true }, take: docIds.length })
    : [];
  // C3.3-fix H3 (มติผู้คุมงาน 27 ก.ย.): ตัวหาร = ยอดรวม "ก่อนหักมัดจำ" (grandTotal + depositDeducted — computeTotals หักมัดจำจาก grandBeforeDeposit)
  //   เดิมใช้ grandTotal หลังหักมัดจำ ⇒ net/grand บวม (ใบแจ้งหนี้หักมัดจำ 32,100 ⇒ จ่ายเกิน 43 %)
  for (const d of docs) out.docs[d.id] = { net: Math.max(0, d.subTotal - d.discountAmount), grand: d.grandTotal + Math.max(0, d.depositDeducted) };
  for (const p of pays) if (out.docs[p.documentId]) out.payments[p.id] = out.docs[p.documentId]!;
  return out;
}

export type EnsureAccountContactInput = {
  /** ตัวตนกลางระดับ tenant (Party.id) — กุญแจเดียวของฟังก์ชันนี้ */
  partyId: string;
  name: string;
  taxId?: string | null;
  branchCode?: string | null;
  phone?: string | null;
  email?: string | null;
  legalType?: AccountLegalType;
};

/** กุญแจล็อกของ "หนึ่ง Party = หนึ่งผู้ติดต่อต่อสมุดบัญชี" — ต่อระบบบัญชี ไม่ใช่ต่อร้าน (สมุดคนละเล่มไม่ต้องรอกัน) */
const ensureContactLockKey = (systemId: string, partyId: string) => `account:contact-party:${systemId}:${partyId}`;

const findContactOfParty = async (
  db: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  partyId: string,
): Promise<{ id: string } | null> =>
  db.accountContact.findFirst({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, partyId, archivedAt: null, mergedIntoId: null },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

/**
 * ผู้ติดต่อฝั่งบัญชีของ Party หนึ่ง — มีอยู่แล้วคืนตัวเดิม ไม่มีก็สร้างให้ (idempotent ต่อ `(systemId, partyId)`)
 *
 * 🔴 AUDIT-CLASS X3: ยิงพร้อมกันหลายทาง **ข้ามโพรเซส** ต้องได้แถวเดียว
 *    "อ่านแล้วค่อยสร้าง" ธรรมดาแตกเสมอที่ READ COMMITTED และ mutex/Map ในหน่วยความจำกันได้แค่โพรเซสตัวเอง
 *    (บทเรียน H5 ของ RUN สมาชิก) ⇒ กันที่ **ฐานข้อมูล** ด้วย `pg_advisory_xact_lock` บนกุญแจ
 *    `(systemId, partyId)` — ล็อกอยู่ที่เซิร์ฟเวอร์ Postgres จึงครอบทุกโพรเซส/ทุกเครื่องที่ต่อฐานเดียวกัน
 *    (ตารางนี้ยังไม่มี unique index `(systemId, partyId)` และใบนี้เพิ่ม migration ไม่ได้ — ดูหมายเหตุใน
 *     รายงานส่งมอบ C0.3: ถ้าจะแข็งกว่านี้ ต้องเพิ่ม partial unique index ในใบที่มี migration)
 * 🔴 ภายใน transaction ใช้ `tx` อย่างเดียว ห้ามเรียกฟังก์ชันที่เปิด connection ใหม่ (เช่น `createContact`)
 *    ไม่งั้นคนที่ถือล็อกจะไปรอ connection ที่ถูกคนที่รอล็อกถือไว้ = ค้างกันทั้งพูล
 * 🔴 "อ่านซ้ำหลังได้ล็อก" ถูกต้องเพราะฐานนี้อยู่ระดับ **READ COMMITTED** (ค่าปริยายของ Postgres):
 *    ทุกคำสั่งเห็นสิ่งที่ commit แล้ว ณ ตอนที่คำสั่งนั้นเริ่ม ⇒ คนที่เพิ่งได้ล็อกเห็นแถวของผู้ชนะ
 *    ถ้าย้ายไป REPEATABLE READ/SERIALIZABLE snapshot จะถูกจับ **ก่อน** รอล็อก ⇒ อ่านซ้ำไม่เห็นของผู้ชนะ
 *    และจะได้แถวซ้ำอีก (ตอนนั้นต้องเปลี่ยนไปพึ่ง unique index + ดัก P2002 แทน)
 */
export async function ensureAccountContact(
  ctx: { tenantId: string; systemId: string },
  input: EnsureAccountContactInput,
): Promise<{ id: string; created: boolean }> {
  const asked = (input.partyId ?? "").trim();
  if (!asked) throw new Error("ต้องมีตัวตนกลาง (partyId) ก่อนจึงจะผูกผู้ติดต่อฝั่งบัญชีได้");
  // 🔴 ตามสาย `mergedIntoId` ไปตัวจริงก่อนเสมอ: ผู้เรียก (consumer ของ CRM) อาจถือ id ของ Party ที่ถูก
  //    "รวมผู้ติดต่อซ้ำ" ไปแล้ว — ถ้าใช้ id เก่าดื้อ ๆ จะได้ผู้ติดต่อใบที่สามผูกกับตัวตนที่ตายแล้ว
  //    = แอบยกเลิกผลการรวมเงียบ ๆ (facade เดียวกันนี้ export `mergeContacts` อยู่ข้าง ๆ)
  const partyId = await party.resolveCanonical(ctx.tenantId, asked);

  // ทางลัด: เคยมีแล้วก็จบตรงนี้ (ไม่เปิด transaction/ไม่จับล็อก — เส้นทางปกติของผู้เรียกทุกคน)
  const hit = await findContactOfParty(prisma, ctx, partyId);
  if (hit) return { id: hit.id, created: false };

  // เลขผู้เสียภาษีใช้กติกาเดียวกับ `createContact` เป๊ะ (13 หลัก) — ผิดรูปแบบต้องเด้งให้ผู้กรอกเห็น
  // ไม่ใช่ถูกทิ้งเงียบ ๆ (ถ้าทิ้ง ผู้ติดต่อจะไม่มีเลขภาษีทั้งที่ผู้ใช้กรอกมา และออกใบกำกับไม่ได้ทีหลัง)
  const taxId = normalizeTaxId(input.taxId);
  if (taxId && !/^\d{13}$/.test(taxId)) throw new Error("เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก");
  const validTaxId = taxId || null;
  const branchCode = input.branchCode || "00000";
  const legalType: AccountLegalType = input.legalType ?? "COMPANY";
  const lockKey = ensureContactLockKey(ctx.systemId, partyId);

  const attempt = async (withCode: boolean): Promise<{ id: string; created: boolean }> =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
      // อ่านซ้ำ "หลังได้ล็อก" — คนที่ชนะรอบนี้สร้างไปแล้ว คนที่เหลือต้องเห็นของเขา
      const again = await findContactOfParty(tx, ctx, partyId);
      if (again) return { id: again.id, created: false };
      // เลขผู้เสียภาษี+สาขา มี partial unique index อยู่ที่ฐาน ⇒ ชนแล้ว insert พัง
      //   ⇒ ใช้ผู้ติดต่อรายนั้นแล้วเติม partyId ให้ (ลำดับจับคู่เดียวกับ findOrCreateCustomerContact ข้อ 1)
      let taxIdForInsert = validTaxId;
      if (validTaxId) {
        const byTax = await tx.accountContact.findFirst({
          where: { tenantId: ctx.tenantId, systemId: ctx.systemId, archivedAt: null, taxId: validTaxId, branchCode },
          select: { id: true, partyId: true },
          orderBy: { createdAt: "asc" },
        });
        if (byTax && (byTax.partyId === null || byTax.partyId === partyId)) {
          if (byTax.partyId === null)
            await tx.accountContact.updateMany({ where: { id: byTax.id, partyId: null }, data: { partyId } });
          return { id: byTax.id, created: false };
        }
        if (byTax) {
          // 🔴 เลขภาษีเดียวกันแต่เป็นของ **ตัวตนอื่น** ที่ผูกไว้แล้ว: ห้ามคืนใบของเขา (เอกสารของอีกคนจะไป
          //    โผล่ในชื่อคนนี้) และ insert พร้อมเลขภาษีก็ชน partial unique index ⇒ สร้างใบของ Party นี้
          //    โดย **ไม่ใส่เลขภาษี** แล้วปล่อยให้ร้านไปตัดสินที่หน้า "รวมผู้ติดต่อซ้ำ"
          //    (log ไม่มีเลขภาษี/เบอร์/อีเมล — PDPA X8 · มีแต่ id ของระบบ/ตัวตน)
          taxIdForInsert = null;
          console.warn(
            `[account] เลขภาษีซ้ำกับผู้ติดต่อของตัวตนอื่น (system=${ctx.systemId} party=${partyId} contact=${byTax.id}) — สร้างผู้ติดต่อใหม่โดยไม่ใส่เลขภาษี`,
          );
        }
      }
      const code = withCode ? await nextContactCode(ctx.systemId, tx) : null;
      const row = await tx.accountContact.create({
        data: {
          tenantId: ctx.tenantId,
          systemId: ctx.systemId,
          kind: "CUSTOMER",
          legalType,
          name: input.name,
          taxId: taxIdForInsert,
          branchCode,
          ...contactWriteFields({ phone: input.phone ?? null }), // phone + phoneNorm คู่กันเสมอ (WO 0.3)
          email: input.email ?? null,
          partyId,
          ...(code ? { code } : {}),
        },
      });
      await emitContactCreated(tx, ctx, row);
      return { id: row.id, created: true };
    });

  // เลขที่ผู้ติดต่อเป็น SELECT-then-INSERT ⇒ คนละ Party สองรายที่สร้างพร้อมกันได้เลขเดียวกันได้
  //   (unique index ของ `code` เป็นตัวกันจริง) — ชนแล้ววนไปขอเลขถัดไป เหมือน `createContact`
  for (let i = 0; i < 6; i += 1) {
    try {
      return await attempt(true);
    } catch (e) {
      if (!isContactCodeConflict(e)) throw e;
    }
  }
  return attempt(false); // ชน 6 รอบติด = ผิดปกติจริง — บันทึกโดยไม่มีเลขที่ ดีกว่าทำงานผู้เรียกหาย
}

// POS P2.1 ▸ fix round 1 (รีวิว F2) — ผู้ติดต่อ "ตามชื่อ" ของช่องทางขาย 1 รายต่อสมุด (CD6) แบบกันชนข้ามโพรเซส ◂
/**
 * หาผู้ติดต่อชื่อนี้ (ไม่สนตัวพิมพ์ · ยังไม่ปิดใช้ · ตัวเก่าสุดก่อน) — ไม่มีก็สร้าง ภายใต้ `pg_advisory_xact_lock(systemId:ชื่อ)`
 * ผู้เรียกเดียว = facade `platformContact` (account/index.ts · POS P2.1)
 *
 * 🔴 ทำไมไม่ใช้ findContactForImport + findOrCreateCustomerContact แบบเดิม: อ่านแล้วค่อยสร้างไม่มีล็อก ⇒ บิลแรกของช่องทางใหม่
 *    สองใบที่ลงพร้อมกันได้ผู้ติดต่อ "LINE MAN" สองราย (+ Party สองราย) แล้วลูกหนี้รายแพลตฟอร์มแตกสองกอง
 * 🔴 กติกาเดียวกับ ensureAccountContact: ภายใน transaction ใช้ `tx` อย่างเดียว (Party/เลขที่/event ผ่าน tx ทั้งหมด)
 *    ห้ามเรียก createContact (เปิด connection ใหม่ = คนถือล็อกไปรอ connection ที่คนรอล็อกถือไว้)
 * แถวที่สร้าง = แถวที่ findOrCreateCustomerContact({ name }) → createContact สร้างทุกคอลัมน์
 *    (CUSTOMER · COMPANY · สาขา 00000 · Party COMPANY ชื่อเดียวกัน · เลขที่ C… · event account.contact.created)
 * findContactForImport (นำเข้า CSV) ไม่ได้อยู่บนเส้นนี้แล้ว ⇒ ไม่แก้ (ไม่มี orderBy เหมือนเดิม)
 */
export async function ensureNamedCustomerContact(
  ctx: { tenantId: string; systemId: string },
  rawName: string,
): Promise<{ id: string; created: boolean }> {
  const name = rawName.trim();
  if (!name) throw new Error("ต้องมีชื่อผู้ติดต่อ");
  const find = (db: Prisma.TransactionClient) =>
    db.accountContact.findFirst({
      // MAIN-MERGE ▸ main C5.5-fix4 (fitness F15.1 ratchet · OWED ว่าง): equals ไม่สนตัวพิมพ์ต้องผ่าน ciEquals — POS P2.1 S เขียนดิบไว้ ⇒ เปลี่ยนเป็น ciEquals ◂
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, archivedAt: null, name: ciEquals(name) },
      select: { id: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  // ทางลัด: มีแล้วจบ (ไม่เปิด transaction/ไม่จับล็อก — เส้นทางปกติตั้งแต่บิลที่สองของช่องทาง)
  const hit = await find(prisma);
  if (hit) return { id: hit.id, created: false };

  const attempt = async (withCode: boolean): Promise<{ id: string; created: boolean }> =>
    prisma.$transaction(async (tx) => {
      // กุญแจ = สมุด + ชื่อตัวเล็ก (ตรงกับการหาแบบไม่สนตัวพิมพ์ — "LINE MAN" กับ "Line Man" รอกันเอง)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ctx.systemId} || ':' || lower(${name})))`;
      const again = await find(tx);
      if (again) return { id: again.id, created: false };
      const partyId = await party.safeFindOrCreate(ctx.tenantId, { name, phone: null, email: null, taxId: null, branchCode: undefined, kind: "COMPANY" }, tx);
      const code = withCode ? await nextContactCode(ctx.systemId, tx) : null;
      const row = await tx.accountContact.create({
        data: {
          tenantId: ctx.tenantId,
          systemId: ctx.systemId,
          kind: "CUSTOMER",
          legalType: "COMPANY",
          name,
          taxId: null,
          branchCode: "00000",
          branchName: null,
          address: null,
          ...contactWriteFields({ phone: null }),
          email: null,
          creditTermDays: 0,
          note: null,
          partyId,
          ...(code ? { code } : {}),
        },
      });
      await emitContactCreated(tx, ctx, row);
      return { id: row.id, created: true };
    });

  for (let i = 0; i < 6; i += 1) {
    try {
      return await attempt(true);
    } catch (e) {
      if (!isContactCodeConflict(e)) throw e;
    }
  }
  return attempt(false);
}

// ═══════════════════════════════════════════════════════════════
// WO 4.2 (MAP §F.13) — เอกสารบัญชีของ "บิลขายหน้าร้าน" (POS)
//
// ทำไมต้องมีเอกสาร: JV ของ POS (postExternalSale) รู้แค่ยอดรวม ⇒ รายงาน "ขายอะไรดี/ขายใคร" (§4 บล็อก 8)
//   มองไม่เห็นยอดขาย POS เลย · เอกสารใบนี้เก็บ **บรรทัดสินค้า + ผู้ติดต่อ** ให้รายงานอ่านได้
//
// ชนิดเอกสาร = `TAX_INVOICE_ABB` (ใบกำกับอย่างย่อ — ชนิดที่ schema จองไว้ให้ "POS link" ตั้งแต่ baseline)
//   🔴 เหตุผลที่ไม่ใช้ RECEIPT: `gl.postDocument` โพสต์ GL ให้ RECEIPT ⇒ ถ้าใครกดออก/รับชำระใบนั้นซ้ำ
//      รายได้จะเข้า 2 เท่า (JV ของ POS ลงไปแล้ว) · `TAX_INVOICE_ABB` อยู่ในชุด NO_GL ของ postDocument
//      ⇒ **โครงสร้างเองกันการโพสต์ซ้ำ** ไม่ต้องพึ่งวินัยของผู้ใช้
// เอกสารนี้ **ไม่โพสต์ GL** — เงินเข้าบัญชีทาง `gl.postExternalSale` เส้นเดิมเท่านั้น
export const EXTERNAL_SALE_DOC_TYPE: AccountDocType = "TAX_INVOICE_ABB";

/** POS P1.13 fix F4: ผู้ซื้อตามที่พิมพ์ — ใบกำกับเต็มรูปแสดงสิ่งที่ผู้ซื้อกรอก (แถวผู้ติดต่อที่จับคู่ได้ไม่ถูกแก้) */
export type ExternalBuyerSnapshot = { kind?: "PERSON" | "JURISTIC"; name: string; taxId: string; branchCode: string; address: string; email: string | null };
/** สำเนาผู้ติดต่อบนเอกสาร = แถวผู้ติดต่อ (ช่องอื่น เช่น เบอร์) ทับด้วยช่องที่ผู้ซื้อกรอก */
function buyerContactSnapshot(contact: Record<string, unknown> | null, buyer: ExternalBuyerSnapshot): Prisma.InputJsonValue {
  return {
    ...(contact ?? {}),
    name: buyer.name,
    taxId: buyer.taxId,
    branchCode: buyer.branchCode || "00000",
    address: buyer.address,
    email: buyer.email ?? null,
    ...(buyer.kind ? { legalType: buyer.kind === "PERSON" ? "PERSON" : "COMPANY" } : {}),
  } as Prisma.InputJsonValue;
}
export const EXTERNAL_SALE_REF_TYPE = "PosSale";

export type ExternalSaleDocLine = {
  description: string;
  qty: number;
  unitPrice: number; // สตางค์/หน่วย (ราคาที่ขายจริงหน้าร้าน = รวม VAT เมื่อร้านจด VAT)
  discount?: number; // ส่วนลดของบรรทัด (สตางค์) — รวมส่วนลดท้ายบิลที่ผู้เรียกเกลี่ยลงมาแล้ว
  vatRateBp?: number | null;
  unitName?: string | null;
  productId?: string | null; // ทะเบียนสินค้าฝั่งบัญชี (null = รายการที่ไม่มีในทะเบียน)
  /** ACC T1.8b ▸ บรรทัดเก็บแทนในใบแจ้งหนี้ของบิลวางบิล = ผูกบัญชีเก็บแทน (COLLECTED_ON_BEHALF) — รายงานภาษีขายไม่นับเป็นมูลค่าขาย ◂ */
  accountId?: string | null;
};

/**
 * สร้างเอกสารบิล POS **ครั้งเดียวต่อ PosSale** (idempotent ต่อ systemId+docType+refType+refId)
 * เรียกซ้ำ = ได้ใบเดิม ไม่มีบรรทัดเพิ่ม · ยอดรวมของเอกสารต้องเท่ากับยอดบิลเป๊ะ ไม่งั้นไม่สร้าง
 */
export async function upsertExternalSaleDocument(input: {
  tenantId: string;
  systemId: string;
  refSystemId: string; // AppSystem.id ของ POS ต้นทาง
  refId: string; // PosSale.id
  docNo?: string | null; // เลขใบเสร็จของ POS (ใช้ซ้ำได้ถ้ายังไม่ถูกใช้ในสมุดเล่มนี้)
  occurredAt: Date;
  contactId: string | null; // null = ลูกค้าเดินเข้าร้าน (walk-in) — รายงานแสดง "ไม่ระบุคู่ค้า"
  vatMode: AccountVatMode;
  vatRegistered: boolean;
  vatRateBp: number;
  grandTotalSatang: number;
  note?: string | null;
  lines: ExternalSaleDocLine[];
  /** POS P1.13 (R2 · CD1 · เพิ่มล้วน): บิลมีผู้ซื้อขอใบกำกับเต็มรูปตอนชำระ → ชนิด TAX_INVOICE (แทน ABB) · เลขจากชุด TAX_INVOICE ของสมุด
   *  (nextDocNo ณ วันที่ขาย · มติ 3) · ไม่โพสต์ GL เหมือน ABB (เงินเข้าทาง postExternalSale เส้นเดิม) · ไม่ส่ง = ABB เดิมทุกไบต์ */
  fullTaxInvoice?: boolean;
  /** POS P1.13 fix F4: ผู้ซื้อตามที่กรอก → contactSnapshot ของใบเต็มรูป */
  buyer?: ExternalBuyerSnapshot;
  // POS P2.9b ▸ มัดจำของ POS (มติ 3 15 · เพิ่มล้วน · ไม่ส่ง = เอกสารเดิมทุกไบต์) — owner line: เจ้าของบัญชียืนยัน VAT ตอนรับมัดจำ (O24 family) ◂
  /** ใบรับมัดจำของ POS → ชนิด DEPOSIT_RECEIPT (ไม่โพสต์ GL — JV ลงที่ gl.postExternalDepositReceipt) · สถานะ PAID (ไม่เข้าตัวเลือกหักมัดจำของใบแจ้งหนี้) */
  depositReceipt?: boolean;
  /** VAT ของเอกสาร (รวมในราคา · สมุดจด VAT) — ส่งมา = ใช้แทนการถอดต่อบรรทัด (ใบรับมัดจำ = VAT ของมัดจำเป๊ะ) */
  vatSatang?: number;
  /** บิลที่ใช้มัดจำ: ยอดมัดจำที่หัก (รวม VAT · = depositDeducted ของเอกสาร) + VAT ของมัดจำส่วนนั้น ⇒ vatAmount สุทธิ · grandTotal = ยอดหลังหักมัดจำ (มติ 15) */
  depositDeductedSatang?: number;
  depositVatSatang?: number;
}): Promise<{ ok: true; docId: string; created: boolean } | { ok: false; reason: string }> {
  const docType: AccountDocType = input.depositReceipt ? "DEPOSIT_RECEIPT" : input.fullTaxInvoice ? "TAX_INVOICE" : EXTERNAL_SALE_DOC_TYPE; // POS P2.9b ▸ DEPOSIT_RECEIPT ◂
  const existing = await findDocByRef(input.systemId, docType, EXTERNAL_SALE_REF_TYPE, input.refId);
  if (existing) return { ok: true, docId: existing.id, created: false };

  if (input.lines.length === 0) return { ok: false, reason: "บิลไม่มีรายการสินค้า — ไม่สร้างเอกสาร" };
  const totals = computeTotals({
    lines: input.lines.map((l) => ({
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice,
      discount: l.discount ?? 0,
      vatRateBp: l.vatRateBp ?? undefined,
    })),
    vatMode: input.vatMode,
    vatRegistered: input.vatRegistered,
    vatRateBp: input.vatRateBp,
  });
  // ด่านสุดท้าย (ผู้เรียกตรวจมาแล้วชั้นหนึ่ง) — ยอดเอกสารต้องเท่าบิลเป๊ะ ไม่งั้นบัญชีกับหน้าร้านไม่ตรงกัน
  if (totals.grandTotal !== input.grandTotalSatang)
    return {
      ok: false,
      reason: `ยอดรวมของบรรทัด (${totals.grandTotal}) ไม่เท่ากับยอดบิล (${input.grandTotalSatang}) — ไม่สร้างเอกสารบิลขายหน้าร้าน`,
    };
  // POS P2.9b ▸ มติ 3 15: VAT ระดับเอกสารของใบรับมัดจำ (= VAT ตอนรับเงิน) · บิลที่ใช้มัดจำ = VAT สุทธิ + หักมัดจำ (gross รวม VAT) ◂
  const v = input.vatSatang;
  if (input.vatMode === "INCLUDE" && input.vatRegistered && typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= totals.grandTotal) {
    totals.subTotal = totals.grandTotal - v;
    totals.vatAmount = v;
  }
  const depositDeducted = Math.max(0, Math.min(totals.grandTotal, Math.round(input.depositDeductedSatang ?? 0)));
  if (depositDeducted > 0) {
    totals.vatAmount = Math.max(0, totals.vatAmount - Math.max(0, Math.round(input.depositVatSatang ?? 0)));
    totals.grandTotal -= depositDeducted;
  }

  const contact = input.contactId
    ? await prisma.accountContact.findFirst({
        where: { id: input.contactId, systemId: input.systemId },
        select: { name: true, taxId: true, legalType: true, branchCode: true, branchName: true, address: true, phone: true, email: true },
      })
    : null;

  try {
    const doc = await prisma.$transaction(async (tx) => {
      // กันเบิ้ลอีกชั้นภายใน tx (drain 2 ตัวชนกันตอน lease หมดอายุ)
      const again = await tx.accountDocument.findFirst({
        where: { systemId: input.systemId, docType, refType: EXTERNAL_SALE_REF_TYPE, refId: input.refId },
        select: { id: true },
      });
      if (again) return { id: again.id, created: false };

      // เลขที่เอกสาร = เลขใบเสร็จ POS ถ้ายังว่างในสมุดเล่มนี้ (ไม่กินเลขรันของบัญชี) · ชนกัน = ปล่อยว่าง
      // POS P1.13 ▸ ใบกำกับเต็มรูป = เลขรันชุด TAX_INVOICE ของสมุด (มติ 3) ◂
      let docNo: string | null = input.fullTaxInvoice ? await nextDocNo(tx, input.tenantId, input.systemId, "TAX_INVOICE", input.occurredAt) : (input.docNo ?? "").trim() || null;
      if (docNo && !input.fullTaxInvoice) {
        const dup = await tx.accountDocument.findFirst({
          where: { systemId: input.systemId, docType: input.depositReceipt ? "DEPOSIT_RECEIPT" : EXTERNAL_SALE_DOC_TYPE, docNo }, // POS P2.9b ◂
          select: { id: true },
        });
        if (dup) docNo = null;
      }

      const created = await tx.accountDocument.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          docType,
          docNo,
          status: "PAID", // ขายสด = รับเงินครบตั้งแต่ออกบิล
          direction: "OUT",
          issueDate: input.occurredAt,
          contactId: input.contactId,
          contactSnapshot: input.buyer ? buyerContactSnapshot(contact, input.buyer) : (contact ?? undefined), // POS P1.13 fix F4 ◂
          vatMode: input.vatMode,
          vatTiming: "ON_ISSUE",
          taxPointBasis: "ON_ISSUE",
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
          paidTotal: totals.grandTotal,
          ...(depositDeducted > 0 ? { depositDeducted } : {}), // POS P2.9b ▸ มติ 15 ◂
          source: "POS",
          refSystemId: input.refSystemId,
          refType: EXTERNAL_SALE_REF_TYPE,
          refId: input.refId,
          note: input.note ?? null,
          lines: {
            create: input.lines.map((l, i) => ({
              tenantId: input.tenantId,
              systemId: input.systemId,
              sortOrder: i,
              description: l.description,
              qty: l.qty,
              unitName: l.unitName ?? null,
              unitPrice: l.unitPrice,
              discount: l.discount ?? 0,
              vatRateBp: l.vatRateBp ?? input.vatRateBp,
              amount: lineAmount({ description: l.description, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount ?? 0 }),
              productId: l.productId ?? null,
            })),
          },
        },
        select: { id: true },
      });
      return { id: created.id, created: true };
    });
    return { ok: true, docId: doc.id, created: doc.created };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "สร้างเอกสารบิลขายหน้าร้านไม่สำเร็จ") };
  }
}

// ═══════════════════════════════════════════════════════════════
// POS P1.8 ▸ ใบลดหนี้ของ "ใบคืนเงินหน้าร้าน" (REFUND document ของ POS) — ชั้นเอกสารคู่กับ ABB ◂
//
// ชนิด = CREDIT_NOTE (ใบลดหนี้) อ้าง `sourceDocId` = ใบกำกับอย่างย่อของบิลเดิม (ถ้ามี) · refType "PosSale" · refId = id ใบคืน
// 🔴 ไม่โพสต์ GL ที่ตัวเอกสาร (ไม่ผ่าน issueDocument/postDocument — นั่นคือ Dr รายได้/Cr ลูกหนี้ 1100) · เงินคืนลงบัญชีทาง
//    `gl.postExternalRefund` (Dr รายได้ + Dr ภาษีขาย · Cr เงินสด/ธนาคาร) เส้นเดียว · สถานะ PAID = คืนเงินครบแล้วตอนออก
// 🔴 ใบกำกับอย่างย่อของบิลเดิม **ไม่ถูกยกเลิก** (CD6) — ใบลดหนี้หักล้างแทน
export const EXTERNAL_REFUND_DOC_TYPE: AccountDocType = "CREDIT_NOTE";

/**
 * เอกสารบัญชีของบิล POS — id + เลขที่ · null = ยังไม่มี (อ่านอย่างเดียว)
 * POS P1.13 (R8 · มติ 2): ใบกำกับเต็มรูป ("TAX_INVOICE" ที่ยังไม่ CANCELLED · refType PosSale + refId บิล) ชนะ ABB —
 *   ใบลดหนี้/ลิงก์บัญชีของบิลอ้างใบเต็มรูปเมื่อมี · ไม่มีใบเต็มรูป = ABB เส้นเดิม (สถานะใดก็ได้ เหมือนเดิม)
 */
export async function findExternalSaleDoc(systemId: string, refId: string): Promise<{ id: string; docNo: string | null; contactId: string | null } | null> {
  // POS P3.6 ▸ R7 R8: บิลวางบิล (ON_ACCOUNT) = ใบแจ้งหนี้ของบิล — ชนะใบเต็มรูป/ABB (ใบลดหนี้ของใบคืนอ้างใบนี้ · void ยกเลิกใบนี้) · บิลอื่นไม่มีใบนี้ ⇒ ผลเดิม ◂
  const posCreditInvoice = await findPosCreditInvoice(systemId, refId);
  if (posCreditInvoice) return posCreditInvoice;
  const full = await prisma.accountDocument.findFirst({
    where: { systemId, docType: "TAX_INVOICE", refType: EXTERNAL_SALE_REF_TYPE, refId, status: { not: "CANCELLED" } },
    select: { id: true, docNo: true, contactId: true },
    orderBy: { createdAt: "desc" },
  });
  if (full) return full;
  return prisma.accountDocument.findFirst({
    where: { systemId, docType: EXTERNAL_SALE_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId },
    select: { id: true, docNo: true, contactId: true },
  });
}

/**
 * POS P1.13 (R3 · CD1 · CD2 · มติ 4) — ใบกำกับอย่างย่อของบิล POS → ใบกำกับภาษีเต็มรูป (ออกทีหลัง)
 * ธุรกรรมเดียว: ล็อกแถว ABB → สร้าง TAX_INVOICE (บรรทัด/ฐาน/VAT/ยอดเท่า ABB ทุกสตางค์ · วันที่ = วันที่ของ ABB · เลขรันชุด TAX_INVOICE ·
 *   sourceDocId = ABB · refType/refId ของบิลเดิม · ผู้ติดต่อ = ผู้ซื้อ) → ABB = CANCELLED + supersededByDocId
 * 🔴 ไม่แตะ GL เลย (ไม่ผ่าน voidDocument — นั่นกลับรายการ JV) — เงินของบิลอยู่ที่ JV ของ POS เส้นเดิม · ยอดเท่าเดิม ⇒ ภาษีขายเท่าเดิม
 * 🔴 กันออกซ้ำ: ABB ที่ถูกแทนแล้ว = คืนใบเดิม (`created:false`) · ดัชนี unique (systemId, sourceDocId) ของ TAX_INVOICE กันซ้ำที่ฐานอีกชั้น (มติ 3)
 */
export async function supersedeExternalSaleAbb(input: {
  tenantId: string;
  systemId: string; // สมุดบัญชี
  abbDocId: string;
  contactId: string | null;
  /** POS P1.13 fix F1: ผู้ซื้อของคำขอนี้ — ABB ถูกแทนไปแล้ว (created:false) ⇒ บอกว่าใบเดิมเป็นของผู้ซื้อคนนี้ไหม (taxId · สาขา · ชื่อ) */
  buyer?: ExternalBuyerSnapshot; // + fix F4: contactSnapshot ของใบใหม่ = ช่องที่ผู้ซื้อกรอก
}): Promise<{ ok: true; docId: string; docNo: string | null; created: boolean; buyerMatches?: boolean } | { ok: false; reason: string; code: "NOT_FOUND" | "NOT_LIVE" | "INTERNAL" }> {
  try {
    const contact = input.contactId
      ? await prisma.accountContact.findFirst({
          where: { id: input.contactId, systemId: input.systemId },
          select: { name: true, taxId: true, legalType: true, branchCode: true, branchName: true, address: true, phone: true, email: true },
        })
      : null;
    return await prisma.$transaction(async (tx) => {
      await lockDocumentRow(tx, input.tenantId, input.systemId, input.abbDocId);
      const abb = await tx.accountDocument.findFirst({
        where: { id: input.abbDocId, tenantId: input.tenantId, systemId: input.systemId, docType: EXTERNAL_SALE_DOC_TYPE },
        include: { lines: { orderBy: { sortOrder: "asc" } } },
      });
      if (!abb) return { ok: false as const, code: "NOT_FOUND" as const, reason: "ไม่พบใบกำกับภาษีอย่างย่อของบิลนี้" };
      if (abb.supersededByDocId) {
        const prev = await tx.accountDocument.findFirst({ where: { id: abb.supersededByDocId, systemId: input.systemId }, select: { id: true, docNo: true, contactSnapshot: true } });
        if (prev) {
          // POS P1.13 fix F1: ใบเดิมเป็นของผู้ซื้อคนนี้ไหม (กันคำขอสองตัวแข่งกันแล้วผู้แพ้ได้เอกสารของอีกคน) ◂
          const snap = (prev.contactSnapshot && typeof prev.contactSnapshot === "object" ? prev.contactSnapshot : {}) as Record<string, unknown>;
          // POS P1.13 reviewer N1: เทียบช่องเดียวกับ sameTaxInvoiceBuyer (ประเภท · ชื่อ · เลขภาษี · สาขา · ที่อยู่ · อีเมล) ◂
          const b = input.buyer;
          const buyerMatches = b
            ? (!b.kind || snap.legalType === (b.kind === "PERSON" ? "PERSON" : "COMPANY")) &&
              snap.name === b.name &&
              snap.taxId === b.taxId &&
              ((snap.branchCode as string | null | undefined) || "00000") === (b.branchCode || "00000") &&
              (snap.address ?? "") === (b.address ?? "") &&
              ((snap.email as string | null | undefined) ?? null) === (b.email ?? null)
            : undefined;
          return { ok: true as const, docId: prev.id, docNo: prev.docNo, created: false, ...(buyerMatches !== undefined ? { buyerMatches } : {}) };
        }
      }
      if (abb.status === "CANCELLED" || abb.status === "VOIDED") return { ok: false as const, code: "NOT_LIVE" as const, reason: "ใบกำกับภาษีอย่างย่อนี้ถูกยกเลิกแล้ว" };
      const docNo = await nextDocNo(tx, input.tenantId, input.systemId, "TAX_INVOICE", abb.issueDate);
      const created = await tx.accountDocument.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          docType: "TAX_INVOICE",
          docNo,
          status: abb.status,
          direction: abb.direction,
          issueDate: abb.issueDate,
          contactId: input.contactId,
          contactSnapshot: input.buyer ? buyerContactSnapshot(contact, input.buyer) : (contact ?? undefined), // POS P1.13 fix F4 ◂
          vatRounding: abb.vatRounding, /* TAXOPT F2 */ vatMode: abb.vatMode,
          vatTiming: abb.vatTiming,
          taxPointBasis: abb.taxPointBasis,
          subTotal: abb.subTotal,
          vatAmount: abb.vatAmount,
          grandTotal: abb.grandTotal,
          paidTotal: abb.paidTotal,
          source: abb.source,
          refSystemId: abb.refSystemId,
          refType: abb.refType,
          refId: abb.refId,
          sourceDocId: abb.id,
          // ACC T3b A4 (T2.5 ทาง POS) ▸ skill CASE §1.5 [V]: เลขใหม่ · ลงวันที่ใบย่อเดิม (issueDate ข้างบน) · หมายเหตุอ้างเลข+วันที่เดิม · ช่องอ้างอิง = เลขใบย่อ ◂
          note: `ใบกำกับภาษีเต็มรูป ออกแทนใบกำกับภาษีอย่างย่อเลขที่ ${abb.docNo ?? "-"} ลงวันที่ ${thDate(abb.issueDate)}`,
          reference: abb.docNo ? abb.docNo.slice(0, 35) : null,
          lines: {
            create: abb.lines.map((l) => ({
              tenantId: l.tenantId,
              systemId: l.systemId,
              sortOrder: l.sortOrder,
              description: l.description,
              qty: l.qty,
              unitName: l.unitName,
              unitPrice: l.unitPrice,
              discount: l.discount,
              vatRateBp: l.vatRateBp,
              amount: l.amount,
              productId: l.productId,
              accountId: l.accountId,
              whtIncomeType: l.whtIncomeType,
              whtRateBp: l.whtRateBp,
              unitCost: l.unitCost,
            })),
          },
        },
        select: { id: true, docNo: true },
      });
      await tx.accountDocument.update({
        where: { id: abb.id },
        data: { status: "CANCELLED", supersededByDocId: created.id, voidReason: `แทนด้วยใบกำกับภาษีเต็มรูป ${created.docNo ?? ""}`.trim() },
      });
      return { ok: true as const, docId: created.id, docNo: created.docNo, created: true };
    });
  } catch (e) {
    return { ok: false, code: "INTERNAL", reason: safeReason(e, "ออกใบกำกับภาษีเต็มรูปไม่สำเร็จ") };
  }
}

/** สร้างใบลดหนี้ของใบคืนเงิน POS **ครั้งเดียวต่อใบคืน** (idempotent ต่อ systemId+CREDIT_NOTE+PosSale+refId) */
export async function upsertExternalCreditNoteDocument(input: {
  tenantId: string;
  systemId: string;
  refSystemId: string; // AppSystem.id ของ POS ต้นทาง
  refId: string; // PosSale.id ของใบคืน (docType REFUND)
  sourceDocId: string | null; // ใบกำกับอย่างย่อของบิลเดิม
  docNo?: string | null; // เลขใบคืนของ POS (CN…) — ชนกันในสมุดเล่มนี้ = ปล่อยว่าง
  occurredAt: Date;
  contactId: string | null;
  vatMode: AccountVatMode;
  vatRegistered: boolean;
  vatRateBp: number;
  grandTotalSatang: number;
  /** POS P1.16 ▸ CD-O8: VAT ของใบคืน POS (รวมในราคา) — ส่งมา = ใช้แทนการถอดต่อบรรทัด (เอกสาร = ใบคืน POS = JV) ◂ */
  vatSatang?: number;
  reason: string;
  note?: string | null;
  lines: ExternalSaleDocLine[];
}): Promise<{ ok: true; docId: string; created: boolean } | { ok: false; reason: string }> {
  const existing = await findDocByRef(input.systemId, EXTERNAL_REFUND_DOC_TYPE, EXTERNAL_SALE_REF_TYPE, input.refId);
  if (existing) return { ok: true, docId: existing.id, created: false };
  if (input.lines.length === 0) return { ok: false, reason: "ใบคืนเงินไม่มีรายการ — ไม่สร้างใบลดหนี้" };
  const totals = computeTotals({
    lines: input.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount ?? 0, vatRateBp: l.vatRateBp ?? undefined })),
    vatMode: input.vatMode,
    vatRegistered: input.vatRegistered,
    vatRateBp: input.vatRateBp,
  });
  if (totals.grandTotal !== input.grandTotalSatang)
    return { ok: false, reason: `ยอดรวมของบรรทัด (${totals.grandTotal}) ไม่เท่ากับยอดใบคืน (${input.grandTotalSatang}) — ไม่สร้างใบลดหนี้` };
  // POS P1.16 ▸ CD-O8: VAT ระดับเอกสารจากใบคืน POS (แบบรวมในราคา · สมุดจด VAT) — subTotal = ยอด − VAT ◂
  const v = input.vatSatang;
  if (input.vatMode === "INCLUDE" && input.vatRegistered && typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= totals.grandTotal) {
    totals.vatAmount = v;
    totals.subTotal = totals.grandTotal - v;
  }
  const contact = input.contactId
    ? await prisma.accountContact.findFirst({
        where: { id: input.contactId, systemId: input.systemId },
        select: { name: true, taxId: true, legalType: true, branchCode: true, branchName: true, address: true, phone: true, email: true },
      })
    : null;
  const write = (withDocNo: boolean) =>
    prisma.$transaction(async (tx) => {
      const again = await tx.accountDocument.findFirst({
        where: { systemId: input.systemId, docType: EXTERNAL_REFUND_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId: input.refId },
        select: { id: true },
      });
      if (again) return { id: again.id, created: false };
      let docNo: string | null = withDocNo ? (input.docNo ?? "").trim() || null : null;
      if (docNo) {
        const dup = await tx.accountDocument.findFirst({ where: { systemId: input.systemId, docType: EXTERNAL_REFUND_DOC_TYPE, docNo }, select: { id: true } });
        if (dup) docNo = null;
      }
      const created = await tx.accountDocument.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          docType: EXTERNAL_REFUND_DOC_TYPE,
          docNo,
          status: "PAID", // คืนเงินหน้าร้านแล้วตอนออกใบ
          direction: "OUT",
          issueDate: input.occurredAt,
          contactId: input.contactId,
          contactSnapshot: contact ?? undefined,
          vatMode: input.vatMode,
          vatTiming: "ON_ISSUE",
          taxPointBasis: "ON_ISSUE",
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
          paidTotal: totals.grandTotal,
          source: "POS",
          refSystemId: input.refSystemId,
          refType: EXTERNAL_SALE_REF_TYPE,
          refId: input.refId,
          sourceDocId: input.sourceDocId,
          adjustReason: input.reason.slice(0, 500),
          note: input.note ?? null,
          lines: {
            create: input.lines.map((l, i) => ({
              tenantId: input.tenantId,
              systemId: input.systemId,
              sortOrder: i,
              description: l.description,
              qty: l.qty,
              unitName: l.unitName ?? null,
              unitPrice: l.unitPrice,
              discount: l.discount ?? 0,
              vatRateBp: l.vatRateBp ?? input.vatRateBp,
              amount: lineAmount({ description: l.description, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount ?? 0 }),
              productId: l.productId ?? null,
            })),
          },
        },
        select: { id: true },
      });
      return { id: created.id, created: true };
    });
  try {
    try {
      const doc = await write(true);
      return { ok: true, docId: doc.id, created: doc.created };
    } catch (e) {
      // เลขที่ชนกับใบที่เพิ่งเขียนพร้อมกัน (unique systemId+docType+docNo) → เขียนใหม่แบบไม่มีเลขที่
      if ((e as { code?: unknown } | null)?.code !== "P2002") throw e;
      const doc = await write(false);
      return { ok: true, docId: doc.id, created: doc.created };
    }
  } catch (e) {
    return { ok: false, reason: safeReason(e, "สร้างใบลดหนี้ของใบคืนเงินหน้าร้านไม่สำเร็จ") };
  }
}

/** ยกเลิกเอกสารบิล POS เมื่อบิลถูก void — กลับสถานะเป็น VOIDED (ไม่ลบบรรทัด · ไม่มี GL ให้กลับ) */
export async function voidExternalSaleDocument(
  tenantId: string,
  systemId: string,
  refId: string,
  reason: string,
): Promise<{ voided: boolean; reason?: string }> {
  // POS P1.13 ▸ บิลที่มีใบกำกับเต็มรูป (มีผล) = ยกเลิกใบเต็มรูป · ไม่มี = ABB เส้นเดิม ◂
  const doc = await findExternalSaleDoc(systemId, refId);
  if (!doc) return { voided: false, reason: "ไม่มีเอกสารบิลขายหน้าร้านของบิลนี้" };
  const res = await voidDocument(tenantId, systemId, doc.id, reason);
  if (!res.ok) return { voided: false, reason: res.reason };
  return { voided: true };
}

/**
 * แปลง "ของที่ POS รู้จัก" (InvItem.id / AccountProduct.id) → `AccountProduct.id` ของสมุดเล่มนี้
 * - ทุก query ผูก `systemId` ⇒ id ของร้านอื่นหาไม่เจอ = คืน null (บรรทัดยังบันทึกได้ แค่ไม่ผูกทะเบียนสินค้า)
 * - คีย์ item ใช้ `AccountProduct.invItemId` (ทิศ canonical ของ WO 4.1)
 */
export async function resolveProductIdsForExternalSale(
  systemId: string,
  keys: { itemIds: string[]; productIds: string[] },
): Promise<{ byItemId: Map<string, string>; byProductId: Map<string, string> }> {
  const byItemId = new Map<string, string>();
  const byProductId = new Map<string, string>();
  const itemIds = [...new Set(keys.itemIds.filter(Boolean))];
  const productIds = [...new Set(keys.productIds.filter(Boolean))];
  if (itemIds.length > 0) {
    const rows = await prisma.accountProduct.findMany({
      where: { systemId, invItemId: { in: itemIds } },
      select: { id: true, invItemId: true },
    });
    for (const r of rows) if (r.invItemId) byItemId.set(r.invItemId, r.id);
  }
  if (productIds.length > 0) {
    const rows = await prisma.accountProduct.findMany({
      where: { systemId, id: { in: productIds } },
      select: { id: true },
    });
    for (const r of rows) byProductId.set(r.id, r.id);
  }
  return { byItemId, byProductId };
}


// ═══════════════════════════════════════════════════════════════
// ฟอร์มเอกสาร V2 (WO 1.3) — ชั้นข้อมูลของ DocEditorV2
//
// 🔴 ทำไมอยู่ในไฟล์นี้ ไม่ใช่ไฟล์ใหม่: กติกา fitness F5 ห้ามเพิ่ม "ไฟล์ในโมดูลที่ import prisma ตรง ๆ"
//    (ratchet ลดได้อย่างเดียว) และหลักการเดียวกันคือ **การแตะ DB ต้องอยู่ชั้น service**
//    ⇒ `editor-actions.ts` (server action) และ `DocEditorPage.tsx` (หน้า) เรียกฟังก์ชันพวกนี้เท่านั้น
// ═══════════════════════════════════════════════════════════════

/** ยอดค้างรับต่อผู้ติดต่อ (ป้าย "ค้างรับ ฿…" §5.2 B) — 1 query ครอบทุกราย ไม่ใช่ N+1 */
export async function outstandingByContacts(
  tenantId: string,
  systemId: string,
  contactIds?: string[],
): Promise<Map<string, number>> {
  const rows = await prisma.accountDocument.findMany({
    where: {
      tenantId,
      systemId,
      direction: "OUT",
      status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
      ...(contactIds?.length ? { contactId: { in: contactIds } } : {}),
    },
    select: { contactId: true, grandTotal: true, paidTotal: true },
  });
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.contactId) continue;
    out.set(r.contactId, (out.get(r.contactId) ?? 0) + Math.max(0, r.grandTotal - r.paidTotal));
  }
  return out;
}

export type ContactPickerRow = {
  id: string;
  name: string;
  taxId: string | null;
  phone: string | null;
  creditTermDays: number;
  defaultPriceMode: AccountPriceMode | null;
  /** ACC T1.4 — ประเภทคู่ค้า (ผู้รับของหัก ณ ที่จ่ายในฟอร์ม) */
  legalType: AccountLegalType;
  outstandingSatang: number;
};

/** ค้นผู้ติดต่อสำหรับ lookup ในฟอร์ม (ชื่อ/เลขภาษี/เบอร์/อีเมล) + ยอดค้างรับ */
export async function searchContactPickerRows(
  tenantId: string,
  systemId: string,
  q: string,
  take = 20,
): Promise<ContactPickerRow[]> {
  const term = clampSearch(q);
  const rows = await prisma.accountContact.findMany({
    where: {
      tenantId,
      systemId,
      archivedAt: null,
      ...(term
        ? {
            OR: [
              { name: ciContains(term) },
              { taxId: likeContains(term) },
              { phone: likeContains(term) },
              { email: ciContains(term) },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take,
    select: { id: true, name: true, taxId: true, phone: true, creditTermDays: true, defaultPriceMode: true, legalType: true },
  });
  const outstanding = await outstandingByContacts(tenantId, systemId, rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, outstandingSatang: outstanding.get(r.id) ?? 0 }));
}

/** สมาชิกร้าน (ตัวเลือก "พนักงานขาย" §5.2 B) */
export async function listTenantMembers(tenantId: string): Promise<{ id: string; name: string }[]> {
  const rows = await prisma.membership.findMany({
    where: { tenantId },
    select: { userId: true, user: { select: { name: true, email: true } } },
  });
  return rows.map((m) => ({ id: m.userId, name: m.user.name ?? m.user.email }));
}

/** แท็กที่เคยใช้ (ตัวเลือกใน multi-select แท็ก) — ดูจากเอกสารล่าสุด 200 ใบ */
export async function listUsedTags(tenantId: string, systemId: string): Promise<string[]> {
  const rows = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, tags: { isEmpty: false } },
    select: { tags: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return [...new Set(rows.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, "th"));
}

/**
 * เอกสารพี่น้องในสายการแปลง (ขึ้นทาง sourceDocId · ลงทาง sourceDocId ของคนอื่น) สำหรับ stepper §5.2 A
 * จำกัด 4 ชั้น = ความยาวสายที่ยาวที่สุด (QT→IV→RE→TX) ⇒ ไม่มีทางวนไม่จบ
 */
export async function docChainMap(
  tenantId: string,
  systemId: string,
  doc: { id: string; sourceDocId: string | null } | null,
): Promise<Map<string, { id: string; docNo: string | null }>> {
  const found = new Map<string, { id: string; docNo: string | null }>();
  if (!doc) return found;
  let cursor = doc.sourceDocId;
  for (let hop = 0; hop < 4 && cursor; hop++) {
    const parent = await prisma.accountDocument.findFirst({
      where: { id: cursor, tenantId, systemId },
      select: { id: true, docType: true, docNo: true, sourceDocId: true },
    });
    if (!parent) break;
    found.set(parent.docType, { id: parent.id, docNo: parent.docNo });
    cursor = parent.sourceDocId;
  }
  let ids = [doc.id];
  for (let hop = 0; hop < 4 && ids.length; hop++) {
    const kids = await prisma.accountDocument.findMany({
      where: { tenantId, systemId, sourceDocId: { in: ids }, status: { notIn: ["VOIDED", "CANCELLED"] } },
      select: { id: true, docType: true, docNo: true },
    });
    for (const k of kids) found.set(k.docType, { id: k.id, docNo: k.docNo });
    ids = kids.map((k) => k.id);
  }
  return found;
}

/** id ที่ฟอร์มอ้างถึงต้องอยู่ในระบบเดียวกันจริง (กัน IDOR ข้าม tenant/system) — โยนเมื่อไม่ผ่าน */
export async function assertEditorRefs(
  tenantId: string,
  systemId: string,
  refs: { contactId?: string | null; productIds?: string[]; accountIds?: string[]; salesUserId?: string | null },
): Promise<void> {
  if (refs.contactId) {
    const n = await prisma.accountContact.count({ where: { id: refs.contactId, tenantId, systemId } });
    if (n === 0) throw new Error("ไม่พบผู้ติดต่อรายนี้ในระบบบัญชีนี้");
  }
  const productIds = [...new Set(refs.productIds ?? [])];
  if (productIds.length) {
    const n = await prisma.accountProduct.count({ where: { id: { in: productIds }, tenantId, systemId } });
    if (n !== productIds.length) throw new Error("มีสินค้า/บริการที่ไม่อยู่ในระบบบัญชีนี้");
  }
  const accountIds = [...new Set(refs.accountIds ?? [])];
  if (accountIds.length) {
    const n = await prisma.accountLedger.count({ where: { id: { in: accountIds }, tenantId, systemId } });
    if (n !== accountIds.length) throw new Error("มีผังบัญชีที่ไม่อยู่ในระบบบัญชีนี้");
  }
  if (refs.salesUserId) {
    const n = await prisma.membership.count({ where: { userId: refs.salesUserId, tenantId } });
    if (n === 0) throw new Error("ไม่พบพนักงานขายรายนี้ในร้าน");
  }
}

/**
 * audit 1214 S2-A (R2 กลาง 2) — ด่านอ้างอิงของบรรทัด/หัวเอกสาร **ในชั้น service** (ฟอร์ม · REST · AI · แม่แบบเอกสารประจำ ได้ด่านเดียวกัน)
 *   ผู้ติดต่อ/สินค้า/ผังบัญชีต้องเป็นของสมุดเล่มนี้ — เดิมตรวจเฉพาะฟอร์ม (editor-actions) ⇒ REST เก็บ accountId ของสมุดอื่นแล้วลงบัญชีนั้นตอนออก
 */
export async function assertDocRefs(
  tenantId: string,
  systemId: string,
  input: { contactId?: string | null; lines?: readonly { productId?: string | null; accountId?: string | null }[] | null },
): Promise<void> {
  const lines = input.lines ?? [];
  await assertEditorRefs(tenantId, systemId, {
    contactId: input.contactId ?? null,
    productIds: lines.map((l) => l.productId).filter((x): x is string => typeof x === "string" && x.length > 0),
    accountIds: lines.map((l) => l.accountId).filter((x): x is string => typeof x === "string" && x.length > 0),
  });
}

/** สถานะร่างของเอกสาร (ตรวจก่อนแก้ — ผูก tenant/system/docType ครบทุกตัว) */
export async function getDraftMeta(
  tenantId: string,
  systemId: string,
  id: string,
  docType?: AccountDocType,
): Promise<{ id: string; status: AccountDocStatus } | null> {
  return prisma.accountDocument.findFirst({
    where: { id, tenantId, systemId, ...(docType ? { docType } : {}) },
    select: { id: true, status: true },
  });
}

/**
 * เขียนฟิลด์ที่ฟอร์ม V2 เพิ่มเข้ามา (WO 0.3 + WO 1.3) ทับหลัง create/update ปกติ
 * — แยกจาก createDocument/updateDocument เพื่อไม่แตะ contract เดิมที่ POS/CRM/ข้อสอบเก่าใช้อยู่
 */
export async function applyEditorExtras(
  tenantId: string,
  systemId: string,
  docId: string,
  extras: {
    reference: string | null;
    priceMode: AccountPriceMode;
    discountMode: AccountDiscountMode;
    salesUserId: string | null;
    tags: string[];
    internalNote: string | null;
    autoTaxInvoice: boolean | null;
    /** ACC T2.8 — ไม่ส่ง = ไม่แตะคอลัมน์ (ผู้เรียกเดิม) */
    autoReceipt?: boolean | null;
    whtAmount: number;
    lineWht: { whtIncomeType: AccountWhtIncomeType | null; whtRateBp: number | null }[];
  },
): Promise<{ docNo: string | null; grandTotal: number } | null> {
  await prisma.accountDocument.updateMany({
    where: { id: docId, tenantId, systemId },
    data: {
      reference: extras.reference,
      priceMode: extras.priceMode,
      discountMode: extras.discountMode,
      salesUserId: extras.salesUserId,
      tags: extras.tags,
      internalNote: extras.internalNote,
      autoTaxInvoice: extras.autoTaxInvoice,
      ...(extras.autoReceipt !== undefined ? { autoReceipt: extras.autoReceipt } : {}),
      whtAmount: extras.whtAmount,
    },
  });
  const lines = await prisma.accountDocumentLine.findMany({
    where: { documentId: docId, tenantId, systemId },
    select: { id: true, sortOrder: true },
    orderBy: { sortOrder: "asc" },
  });
  for (const row of lines) {
    const src = extras.lineWht[row.sortOrder];
    if (!src) continue;
    await prisma.accountDocumentLine.update({
      where: { id: row.id },
      data: { whtIncomeType: src.whtIncomeType, whtRateBp: src.whtRateBp },
    });
  }
  return prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: { docNo: true, grandTotal: true },
  });
}

/**
 * WO C1 (REST) — แทนที่ "แท็ก" ของเอกสารทั้งชุด
 *
 * ทำไมไม่ใช้ `applyEditorExtras`: ตัวนั้นเขียน 8 ฟิลด์ของฟอร์ม V2 พร้อมกัน (reference/priceMode/
 * discountMode/salesUserId/internalNote/autoTaxInvoice/whtAmount + WHT รายบรรทัด) ⇒ ผู้เรียกที่
 * อยากแก้แค่แท็กจะล้างของที่ตัวเองไม่รู้จักทิ้งเงียบ ๆ · ตัวนี้แตะคอลัมน์เดียวจริง ๆ
 *
 * เอกสารที่ยกเลิก/void แล้วห้ามแก้ (ของที่จบแล้วต้องนิ่ง) — คืน false เมื่อไม่พบ/สถานะไม่ให้แก้
 */
export async function setDocumentTags(
  tenantId: string,
  systemId: string,
  id: string,
  tags: string[],
): Promise<boolean> {
  const res = await prisma.accountDocument.updateMany({
    where: { id, tenantId, systemId, status: { notIn: ["CANCELLED", "VOIDED"] } },
    data: { tags },
  });
  return res.count > 0;
}

/** ยกเลิกร่าง (ไม่ลบ — กติกา "ยกเลิกได้ปลอดภัย" BLUEPRINT §0.3-8) */
export async function cancelDraft(tenantId: string, systemId: string, id: string): Promise<boolean> {
  const res = await prisma.accountDocument.updateMany({
    where: { id, tenantId, systemId, status: "DRAFT" },
    data: { status: "CANCELLED" },
  });
  return res.count > 0;
}

// ── รายการโปรด (ชุดบรรทัดที่บันทึกไว้ §5.2 C) — เก็บใน AccountSettings.docConfig.favorites ──
export type DocFavorite = { name: string; lines: unknown[] };

export async function getDocFavorites(tenantId: string, systemId: string): Promise<DocFavorite[]> {
  const s = await prisma.accountSettings.findFirst({ where: { tenantId, systemId }, select: { docConfig: true } });
  const raw = (s?.docConfig as Record<string, unknown> | null)?.favorites;
  return Array.isArray(raw) ? (raw as DocFavorite[]).slice(0, 20) : [];
}

export async function saveDocFavorite(
  tenantId: string,
  systemId: string,
  fav: DocFavorite,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const s = await prisma.accountSettings.findFirst({ where: { tenantId, systemId }, select: { id: true, docConfig: true } });
  if (!s) return { ok: false, reason: "ยังไม่ได้ตั้งค่ากิจการ" };
  const cfg = (s.docConfig as Record<string, unknown> | null) ?? {};
  const prev = Array.isArray(cfg.favorites) ? (cfg.favorites as DocFavorite[]) : [];
  const next = [...prev.filter((f) => f?.name !== fav.name), fav].slice(-20);
  await prisma.accountSettings.update({
    where: { id: s.id },
    data: { docConfig: { ...cfg, favorites: next } as Prisma.InputJsonValue },
  });
  return { ok: true };
}

// ═════════════════════════════════════════════════════════════════════════
// WO 1.7 — ใบวางบิลรวม (BN) / ใบรวมจ่าย (CP) · ชั้น "แตะฐานข้อมูล" เท่านั้น
//
// 🔴 กติกาแบ่งชั้น: ไฟล์นี้ = query/insert ล้วน (ไม่มีนโยบาย) · ตรรกะ (ชนิดลูกที่รับได้ · FIFO ·
//    การกระจายชำระ · สถานะกลุ่ม) อยู่ที่ `group.ts` ซึ่ง **ไม่ import prisma** (fitness F5 ratchet)
// เอกสารกลุ่มไม่ลง JV ที่ตัวเอง (gl.ts NO_GL ทั้ง BILLING_NOTE และ COMBINED_PAYMENT) —
// บัญชีเกิดที่ "ใบลูก" ตอนกระจายชำระเท่านั้น
// ═════════════════════════════════════════════════════════════════════════

export type GroupRelType = "BILL" | "PAY_GROUP";

export type GroupChildDoc = {
  id: string;
  docType: AccountDocType;
  docNo: string | null;
  issueDate: Date;
  dueDate: Date | null;
  contactId: string | null;
  contactName: string | null;
  status: AccountDocStatus;
  statusLabel: string;
  grandTotal: number;
  paidTotal: number;
  /** ใบลดหนี้ที่ออกจากใบนี้แล้ว (เฉพาะ INVOICE — mirror ด่านของ recordPayment) */
  creditNoteTotal: number;
  outstanding: number;
  /** กลุ่มที่ใบนี้อยู่แล้วและยังไม่ถูกยกเลิก (null = ว่าง หยิบไปเข้ากลุ่มใหม่ได้) */
  groupDocId: string | null;
  groupDocNo: string | null;
  groupDocType: AccountDocType | null;
};

const GROUP_CHILD_SELECT = {
  id: true,
  docType: true,
  docNo: true,
  issueDate: true,
  dueDate: true,
  contactId: true,
  status: true,
  grandTotal: true,
  paidTotal: true,
  contact: { select: { name: true } },
  contactSnapshot: true,
} as const;

type GroupChildRaw = Prisma.AccountDocumentGetPayload<{ select: typeof GROUP_CHILD_SELECT }>;

/** เติมยอดค้าง + กลุ่มที่สังกัด ให้เอกสารลูกชุดหนึ่ง (query 2 ครั้ง ไม่ใช่ N+1 ต่อแถว) */
async function decorateGroupChildren(
  tenantId: string,
  systemId: string,
  relType: GroupRelType,
  rows: GroupChildRaw[],
  opts?: { ignoreGroupId?: string },
): Promise<GroupChildDoc[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const invoiceIds = rows.filter((r) => r.docType === "INVOICE").map((r) => r.id);
  const [cnRows, relRows] = await Promise.all([
    invoiceIds.length
      ? prisma.accountDocument.groupBy({
          by: ["sourceDocId"],
          where: {
            tenantId,
            systemId,
            docType: "CREDIT_NOTE",
            sourceDocId: { in: invoiceIds },
            status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] },
          },
          _sum: { grandTotal: true },
        })
      : Promise.resolve([] as { sourceDocId: string | null; _sum: { grandTotal: number | null } }[]),
    prisma.accountDocumentRelation.findMany({
      where: {
        tenantId,
        systemId,
        type: relType,
        toId: { in: ids },
        from: { status: { notIn: ["VOIDED", "CANCELLED"] } },
        ...(opts?.ignoreGroupId ? { fromId: { not: opts.ignoreGroupId } } : {}),
      },
      select: { toId: true, from: { select: { id: true, docNo: true, docType: true } } },
    }),
  ]);
  const cnMap = new Map<string, number>();
  for (const c of cnRows) if (c.sourceDocId) cnMap.set(c.sourceDocId, c._sum.grandTotal ?? 0);
  const relMap = new Map<string, { id: string; docNo: string | null; docType: AccountDocType }>();
  for (const r of relRows) relMap.set(r.toId, r.from);

  return rows.map((r) => {
    const cn = cnMap.get(r.id) ?? 0;
    const g = relMap.get(r.id) ?? null;
    const snap = (r.contactSnapshot as Record<string, unknown> | null) ?? null;
    return {
      id: r.id,
      docType: r.docType,
      docNo: r.docNo,
      issueDate: r.issueDate,
      dueDate: r.dueDate,
      contactId: r.contactId,
      contactName: (snap?.name as string) ?? r.contact?.name ?? null,
      status: r.status,
      statusLabel: STATUS_LABEL[r.status] ?? r.status,
      grandTotal: r.grandTotal,
      paidTotal: r.paidTotal,
      creditNoteTotal: cn,
      outstanding: Math.max(0, r.grandTotal - r.paidTotal - cn),
      groupDocId: g?.id ?? null,
      groupDocNo: g?.docNo ?? null,
      groupDocType: g?.docType ?? null,
    };
  });
}

/**
 * เอกสารที่ "หยิบเข้ากลุ่มได้" — ยังค้างชำระจริง (รอชำระ/ชำระบางส่วน) ของผู้ติดต่อรายที่เลือก
 * คืนทั้งใบที่อยู่ในกลุ่มอื่นแล้วด้วย (ติดธง groupDocNo) ให้ชั้นนโยบายตัดสินว่าจะตัดออกหรือขึ้นเป็นเทา
 */
export async function groupCandidateDocs(
  tenantId: string,
  systemId: string,
  input: {
    docTypes: readonly AccountDocType[];
    relType: GroupRelType;
    contactId?: string;
    ids?: string[];
    from?: Date | string;
    to?: Date | string;
    /** ไม่นับว่า "อยู่ในกลุ่มแล้ว" ถ้ากลุ่มนั้นคือใบนี้ (ตอนแก้ร่างกลุ่มเดิม) */
    ignoreGroupId?: string;
    take?: number;
  },
): Promise<GroupChildDoc[]> {
  const from = parseDay(input.from, false);
  const to = parseDay(input.to, true);
  const rows = await prisma.accountDocument.findMany({
    where: {
      tenantId,
      systemId,
      docType: { in: [...input.docTypes] },
      status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
      ...(input.contactId ? { contactId: input.contactId } : {}),
      ...(input.ids ? { id: { in: input.ids } } : {}),
      ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    },
    select: GROUP_CHILD_SELECT,
    orderBy: [{ dueDate: "asc" }, { issueDate: "asc" }, { docNo: "asc" }],
    take: Math.min(Math.max(input.take ?? 200, 1), 500),
  });
  return decorateGroupChildren(tenantId, systemId, input.relType, rows, { ignoreGroupId: input.ignoreGroupId });
}

/** ใบลูกของกลุ่มหนึ่ง เรียงตามกำหนดชำระ (FIFO) — ใช้ทั้งหน้ารายละเอียดและตอนกระจายชำระ */
export async function groupChildDocs(
  tenantId: string,
  systemId: string,
  groupId: string,
  relType: GroupRelType,
): Promise<GroupChildDoc[]> {
  const rels = await prisma.accountDocumentRelation.findMany({
    where: { tenantId, systemId, fromId: groupId, type: relType },
    select: { to: { select: GROUP_CHILD_SELECT } },
  });
  const rows = rels.map((r) => r.to);
  const decorated = await decorateGroupChildren(tenantId, systemId, relType, rows, { ignoreGroupId: groupId });
  // FIFO: ครบกำหนดก่อนมาก่อน · ไม่มีวันครบกำหนด = ใช้วันที่ออก · เสมอกันเรียงตามเลขที่ (deterministic)
  return decorated.sort((a, b) => {
    const ka = (a.dueDate ?? a.issueDate).getTime();
    const kb = (b.dueDate ?? b.issueDate).getTime();
    if (ka !== kb) return ka - kb;
    return (a.docNo ?? "").localeCompare(b.docNo ?? "");
  });
}

/** กลุ่มที่ยังไม่ถูกยกเลิกซึ่งใบลูกใบนี้สังกัดอยู่ (ใช้ทำชิป "อยู่ในใบวางบิล …" หน้าเอกสารลูก) */
export async function openGroupOfChild(
  tenantId: string,
  systemId: string,
  childId: string,
): Promise<{ id: string; docNo: string | null; docType: AccountDocType; status: AccountDocStatus } | null> {
  const rel = await prisma.accountDocumentRelation.findFirst({
    where: {
      tenantId,
      systemId,
      toId: childId,
      type: { in: ["BILL", "PAY_GROUP"] },
      from: { status: { notIn: ["VOIDED", "CANCELLED"] } },
    },
    select: { from: { select: { id: true, docNo: true, docType: true, status: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rel?.from ?? null;
}

/**
 * สร้างเอกสารกลุ่ม (ร่าง) + บรรทัด 1 บรรทัดต่อใบลูก + relation BILL/PAY_GROUP
 * 🔴 ตรวจซ้ำใน tx เดียวกันว่าใบลูกยัง "ว่าง" อยู่จริง (กันสองคนกดพร้อมกันแล้วใบเดียวเข้า 2 กลุ่ม)
 */
export async function createGroupDocument(input: {
  tenantId: string;
  systemId: string;
  docType: AccountDocType;
  direction: "IN" | "OUT";
  relType: GroupRelType;
  contactId: string;
  issueDate: Date;
  dueDate: Date | null;
  note: string | null;
  createdById: string | null;
  children: { id: string; description: string; amount: number }[];
  /** WO C1 · additive — ไม่ส่ง = พฤติกรรมเดิม (source MANUAL, tags []) */
  source?: AccountDocSource;
  tags?: string[];
}): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  if (input.children.length === 0) return { ok: false, reason: "ต้องเลือกเอกสารอย่างน้อย 1 ใบ" };
  const total = input.children.reduce((s, c) => s + c.amount, 0);
  try {
    const id = await prisma.$transaction(async (tx) => {
      const taken = await tx.accountDocumentRelation.findFirst({
        where: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          type: input.relType,
          toId: { in: input.children.map((c) => c.id) },
          from: { status: { notIn: ["VOIDED", "CANCELLED"] } },
        },
        select: { to: { select: { docNo: true } }, from: { select: { docNo: true } } },
      });
      if (taken)
        throw new Error(
          `เอกสาร ${taken.to.docNo ?? "(ร่าง)"} อยู่ในกลุ่ม ${taken.from.docNo ?? "(ร่าง)"} แล้ว — เอาออกจากกลุ่มนั้นก่อน`,
        );
      const doc = await tx.accountDocument.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          docType: input.docType,
          status: "DRAFT",
          direction: input.direction,
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          contactId: input.contactId,
          vatMode: "NONE", // VAT อยู่ที่ใบลูกแล้ว — เอกสารกลุ่มเป็นใบสรุปยอด ไม่คิดภาษีซ้ำ
          vatTiming: "ON_ISSUE",
          taxPointBasis: "ON_ISSUE",
          discountAmount: 0,
          depositDeducted: 0,
          subTotal: total,
          vatAmount: 0,
          grandTotal: total,
          note: input.note,
          createdById: input.createdById,
          source: input.source ?? "MANUAL",
          tags: input.tags ?? [],
          lines: {
            create: input.children.map((c, i) => ({
              tenantId: input.tenantId,
              systemId: input.systemId,
              sortOrder: i,
              description: c.description,
              qty: 1,
              unitName: null,
              unitPrice: c.amount,
              discount: 0,
              vatRateBp: -1, // ยกเว้น (ยอดในบรรทัดคือยอดค้างของใบลูกซึ่งรวมภาษีแล้ว)
              amount: c.amount,
            })),
          },
        },
      });
      for (const c of input.children) {
        await tx.accountDocumentRelation.create({
          data: {
            tenantId: input.tenantId,
            systemId: input.systemId,
            fromId: doc.id,
            toId: c.id,
            type: input.relType,
            amount: c.amount,
          },
        });
      }
      return doc.id;
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "สร้างเอกสารกลุ่มไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ round 12: sync หัวเอกสารกลุ่มในธุรกรรมของตัวเอง (ล็อกหัว → อ่านใบลูกหลังได้ล็อก) — แทน updateGroupProgress เดิม
 *   (เดิมรับยอดใบลูกที่ผู้เรียกอ่านไว้ก่อนแล้วเขียนหัวโดยไม่ล็อก ⇒ ทับผลของธุรกรรมที่ล็อกถูกลำดับด้วยค่าเก่าได้) ◂
 */
export async function syncGroupHead(tenantId: string, systemId: string, groupId: string): Promise<{ status: AccountDocStatus; paidTotal: number; outstanding: number } | null> {
  return prisma.$transaction((tx) => syncGroupHeadInTx(tx, tenantId, systemId, groupId));
}

/** รายการชำระของใบลูกที่เกิดจากการกระจายของกลุ่มนี้ (คีย์กันซ้ำขึ้นต้นด้วย prefix ของกลุ่ม) */
export async function findGroupChildPayments(
  tenantId: string,
  systemId: string,
  keyPrefix: string,
): Promise<
  {
    id: string;
    documentId: string;
    idempotencyKey: string | null;
    paidAt: Date;
    channel: AccountPayChannel;
    financeName: string | null;
    amount: number;
    whtAmount: number;
    feeAmount: number;
    note: string | null;
    voidedAt: Date | null;
    docNo: string | null;
  }[]
> {
  const rows = await prisma.accountDocumentPayment.findMany({
    where: { tenantId, systemId, idempotencyKey: likeStartsWith(keyPrefix) }, // CRM C5.5-fix8 ▸ คีย์มาจาก path REST/ฟอร์ม (`%`/`_` เคยกวาดทุกครั้งของกลุ่ม) ◂
    orderBy: { paidAt: "asc" },
    select: {
      id: true,
      documentId: true,
      idempotencyKey: true,
      paidAt: true,
      channel: true,
      amount: true,
      whtAmountSatang: true,
      feeAmount: true,
      note: true,
      voidedAt: true,
      financeAccount: { select: { name: true } },
      document: { select: { docNo: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    documentId: r.documentId,
    idempotencyKey: r.idempotencyKey,
    paidAt: r.paidAt,
    channel: r.channel,
    financeName: r.financeAccount?.name ?? null,
    amount: r.amount,
    whtAmount: r.whtAmountSatang,
    feeAmount: r.feeAmount,
    note: r.note,
    voidedAt: r.voidedAt,
    docNo: r.document.docNo,
  }));
}

/** หัวเอกสารกลุ่ม (เท่าที่ชั้นนโยบายต้องใช้) — ไม่ดึงบรรทัด/ไฟล์แนบ */
export async function getGroupDocHead(
  tenantId: string,
  systemId: string,
  groupId: string,
): Promise<{
  id: string;
  docType: AccountDocType;
  docNo: string | null;
  status: AccountDocStatus;
  direction: string;
  grandTotal: number;
  paidTotal: number;
  dueDate: Date | null;
  contactId: string | null;
  contactName: string | null;
} | null> {
  const d = await prisma.accountDocument.findFirst({
    where: { id: groupId, tenantId, systemId },
    select: {
      id: true,
      docType: true,
      docNo: true,
      status: true,
      direction: true,
      grandTotal: true,
      paidTotal: true,
      dueDate: true,
      contactId: true,
      contact: { select: { name: true } },
      contactSnapshot: true,
    },
  });
  if (!d) return null;
  const snap = (d.contactSnapshot as Record<string, unknown> | null) ?? null;
  return {
    id: d.id,
    docType: d.docType,
    docNo: d.docNo,
    status: d.status,
    direction: d.direction,
    grandTotal: d.grandTotal,
    paidTotal: d.paidTotal,
    dueDate: d.dueDate,
    contactId: d.contactId,
    contactName: (snap?.name as string) ?? d.contact?.name ?? null,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// WO 1.9 — เอกสารประจำ + เตือนครบกำหนด (BLUEPRINT §0.3 ข้อ 4 และ 7)
//
// 🔴 ทำไมโค้ดก้อนนี้อยู่ใน service.ts ไม่ใช่ไฟล์ใหม่:
//    fitness F5 (raw prisma ในโมดูล) เป็น ratchet baseline 45 ไฟล์ และตอนนี้ **เต็ม 45 พอดี**
//    ไฟล์ใหม่ที่ `import { prisma }` = CI แดงทันที ⇒ ส่วนที่แตะ DB ต้องอยู่ในไฟล์ที่นับไปแล้ว
//    ส่วนที่ไม่แตะ DB แยกออกไปเป็น `recurring-shared.ts` (บริสุทธิ์ ใช้ฝั่ง client ได้)
//
// 🔴 ทำไม import `./expense` แบบ dynamic:
//    `expense.ts` import จาก `service.ts` อยู่แล้ว (บรรทัด 16–30 ของไฟล์นั้น)
//    ⇒ import แบบ static ที่นี่จะเป็นวงกลม static ระหว่าง 2 ไฟล์ (ESM ยอมแต่ลำดับ init เปราะ)
//    การ `await import()` ตอนเรียกใช้จริงตัดวงนั้นทิ้ง และ Node แคชโมดูลให้อยู่แล้ว
// ═══════════════════════════════════════════════════════════════════════════


const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;

/** "วันนี้ตามปฏิทินไทย" คืนเป็น Date ที่เป็นเที่ยงคืน **UTC** ของวันนั้น (ชนิดเดียวกับ dueDate ในตาราง) */
export function bkkTodayUtcMidnight(now: Date = new Date()): Date {
  const s = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${s}T00:00:00.000Z`);
}

/** เวลาจริง (instant) ของ 00:00 น. วันนี้ตามเวลาไทย — ใช้เป็นขอบล่างของ "กันเตือนซ้ำในวันเดียวกัน" */
function bkkDayStartInstant(now: Date): Date {
  return new Date(bkkTodayUtcMidnight(now).getTime() - BKK_OFFSET_MS);
}

/** ช่วง [วันนั้น, วันถัดไป) สำหรับเทียบคอลัมน์วันที่ที่เก็บเป็นเที่ยงคืน UTC */
function dayRange(d: Date): { gte: Date; lt: Date } {
  return { gte: d, lt: new Date(d.getTime() + REC_DAY_MS) };
}

// ─────────────────── ผู้รับแจ้งเตือน (G11 — รายคน ไม่ใช่ประกาศทั้งร้าน) ───────────────────

/**
 * userId ของคนในร้านที่ **มีสิทธิ์จริง** ตาม action ที่ระบุ
 * 🔴 fail-closed: อ่านสิทธิ์เพี้ยน/ไม่รู้จัก = ไม่ส่ง (เหมือน selectChatNotifyRecipients ที่ปิดช่องโหว่ G9)
 *    ห้ามเขียนแจ้งเตือนแบบ `recipientUserId: null` (ประกาศทั้งร้าน) สำหรับเนื้อหาที่มีเลขเอกสาร/ยอดเงิน
 */
export async function selectAccountNotifyRecipients(tenantId: string, action: string): Promise<string[]> {
  const members = await prisma.membership.findMany({
    where: { tenantId },
    select: { userId: true, role: true, unitAccess: true, permissions: true },
    take: 200,
  });
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    if (!m.userId || seen.has(m.userId)) continue;
    seen.add(m.userId);
    const ctx = {
      role: m.role,
      unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
      permissions:
        m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions)
          ? (m.permissions as Record<string, unknown>)
          : {},
    };
    if (evaluate(ctx, { module: "account", action })) out.push(m.userId);
  }
  return out;
}

/**
 * เขียน AppNotification ถึงผู้รับหลายคน — กันซ้ำด้วย "เนื้อความเดิมภายในวันไทยเดียวกัน"
 *
 * 🔴 ทำไมกันซ้ำแบบนี้ ไม่ใช่แปะโค้ดกันซ้ำในข้อความ: `title`+`body` ของแต่ละ (ชนิดเตือน · เอกสาร · วัน)
 *    ถูกออกแบบให้ **ตายตัว** อยู่แล้ว (มีเลขที่เอกสาร/งวดอยู่ในข้อความ) ⇒ ใช้ตัวข้อความเองเป็นกุญแจได้เลย
 *    ผู้ใช้จึงไม่ต้องเห็นโค้ดประหลาดอย่าง `[R:DUE:xxx]` ในกล่องแจ้งเตือน
 * @returns จำนวนแถวที่เขียนจริง (0 = เคยเตือนไปแล้ววันนี้)
 */
async function notifyUsersOncePerDay(
  tenantId: string,
  userIds: string[],
  title: string,
  body: string,
  now: Date,
): Promise<number> {
  if (userIds.length === 0) return 0;
  const since = bkkDayStartInstant(now);
  let written = 0;
  for (const userId of userIds) {
    const already = await prisma.appNotification.count({
      where: { tenantId, recipientUserId: userId, title, body, createdAt: { gte: since } },
    });
    if (already > 0) continue;
    await prisma.appNotification.create({
      data: { tenantId, recipientUserId: userId, title, body },
    });
    written += 1;
  }
  return written;
}

// ─────────────────── A. กฎเอกสารประจำ (CRUD) ───────────────────

export type RecurringRuleRow = {
  id: string;
  name: string;
  docType: AccountDocType;
  contactId: string | null;
  contactName: string | null;
  frequency: AccountRecurringFrequency;
  dayOfMonth: number | null;
  weekday: number | null;
  startDate: Date;
  endDate: Date | null;
  nextRunAt: Date;
  lastRunAt: Date | null;
  leadDays: number;
  autoApprove: boolean;
  active: boolean;
  template: RecurringTemplate;
  runCount: number;
};

function toRuleRow(vat: RecurringVatRule, r: {
  id: string;
  name: string;
  docType: AccountDocType;
  contactId: string | null;
  contact: { name: string } | null;
  frequency: AccountRecurringFrequency;
  dayOfMonth: number | null;
  weekday: number | null;
  startDate: Date;
  endDate: Date | null;
  nextRunAt: Date;
  lastRunAt: Date | null;
  leadDays: number;
  autoApprove: boolean;
  active: boolean;
  templateJson: unknown;
  _count?: { runs: number };
}): RecurringRuleRow {
  return {
    id: r.id,
    name: r.name,
    docType: r.docType,
    contactId: r.contactId,
    contactName: r.contact?.name ?? null,
    frequency: r.frequency,
    dayOfMonth: r.dayOfMonth,
    weekday: r.weekday,
    startDate: r.startDate,
    endDate: r.endDate,
    nextRunAt: r.nextRunAt,
    lastRunAt: r.lastRunAt,
    leadDays: r.leadDays,
    autoApprove: r.autoApprove,
    active: r.active,
    template: parseRecurringTemplate(r.templateJson, vat),
    runCount: r._count?.runs ?? 0,
  };
}

const RULE_SELECT = {
  id: true,
  name: true,
  docType: true,
  contactId: true,
  contact: { select: { name: true } },
  frequency: true,
  dayOfMonth: true,
  weekday: true,
  startDate: true,
  endDate: true,
  nextRunAt: true,
  lastRunAt: true,
  leadDays: true,
  autoApprove: true,
  active: true,
  templateJson: true,
  _count: { select: { runs: true } },
} as const;

/** รายการกฎทั้งหมดของระบบนี้ (ทำงานอยู่ก่อน แล้วเรียงตามรอบถัดไป) */
export async function listRecurringRules(tenantId: string, systemId: string): Promise<RecurringRuleRow[]> {
  const rows = await prisma.accountRecurringRule.findMany({
    where: { tenantId, systemId },
    select: RULE_SELECT,
    orderBy: [{ active: "desc" }, { nextRunAt: "asc" }],
    take: 200,
  });
  const vat = vatRuleFrom(await loadBookLegal({ tenantId, systemId }), accountNow());
  return rows.map((r) => toRuleRow(vat, r));
}

export async function getRecurringRule(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<RecurringRuleRow | null> {
  const r = await prisma.accountRecurringRule.findFirst({
    where: { id, tenantId, systemId },
    select: RULE_SELECT,
  });
  return r ? toRuleRow(vatRuleFrom(await loadBookLegal({ tenantId, systemId }), accountNow()), r) : null;
}

export type RecurringRuleInput = {
  name: string;
  docType: AccountDocType;
  contactId: string | null;
  template: RecurringTemplate;
  frequency: AccountRecurringFrequency;
  dayOfMonth: number | null;
  weekday: number | null;
  startDate: Date;
  endDate: Date | null;
  leadDays: number;
  autoApprove: boolean;
  active: boolean;
};

/** ตรวจว่า contactId ที่ส่งมาเป็นของระบบนี้จริง (กัน IDOR — id จากเบราว์เซอร์เป็นแค่ "คำขอ") */
async function assertRuleContact(tenantId: string, systemId: string, contactId: string | null): Promise<string | null> {
  if (!contactId) return null;
  const c = await prisma.accountContact.findFirst({
    where: { id: contactId, tenantId, systemId },
    select: { id: true },
  });
  return c?.id ?? null;
}

/**
 * audit 1214 S-H1 — ใครเป็นผู้สั่ง: หน้าจอ/REST ต้องส่ง `{ canIssue: สิทธิ์ account.doc.issue ของผู้เรียก }` เสมอ
 * ("system" = สคริปต์ seed/ทดสอบเท่านั้น) · กฎที่ "ออกอัตโนมัติ" ทำให้ระบบออกเอกสารแทนคนตั้ง ⇒ ตั้ง/แก้/เปิดใช้กฎแบบนั้นต้องมีสิทธิ์ออกเอกสาร
 */
export type RecurringIssuer = { canIssue: boolean; userId?: string | null } | "system";
export const RECURRING_NEEDS_ISSUE_TEXT = "กฎนี้ออกเอกสารให้อัตโนมัติ — ต้องมีสิทธิ์ออกเอกสารจึงตั้ง แก้ หรือเปิดใช้ได้ (ปิด \"ออกอัตโนมัติ\" เพื่อบันทึกเป็นกฎที่สร้างร่างอย่างเดียว)";
const issuerMayAutoIssue = (who: RecurringIssuer) => who === "system" || who.canIssue === true;
/** audit 1214 R6 ▸ ค่าเริ่มต้นปิด (fail closed): ผู้เรียกที่ไม่ส่งผู้สั่ง = ไม่มีสิทธิ์ออก ⇒ ตั้งกฎออกอัตโนมัติไม่ได้ · "system" ต้องส่งเองอย่างตั้งใจ (seed/ทดสอบ) ◂ */
const NO_ISSUER: RecurringIssuer = { canIssue: false };
/** ผู้ที่ "เปิดออกอัตโนมัติ" ของการเขียนครั้งนี้ — cron ตรวจสิทธิ์ของคนนี้ทุกรอบ (system/ไม่ระบุ = ใช้ผู้สร้างกฎ) */
const autoApproveByOf = (who: RecurringIssuer): string | null => (who === "system" ? null : (who.userId ?? null));
export const RECURRING_ISSUER_LOST_TEXT = "ผู้ที่เปิด \"ออกอัตโนมัติ\" ของกฎนี้ไม่มีสิทธิ์ออกเอกสารแล้ว — ผู้มีสิทธิ์ออกเอกสารต้องเปิด \"ออกอัตโนมัติ\" ของกฎนี้ใหม่";

/** audit 1214 R6 — ผู้ออกคีย์ API (คีย์ของร้านนี้เท่านั้น) · ไม่พบ = null */
export async function apiKeyCreatorOf(tenantId: string, keyId: string): Promise<string | null> {
  return (await prisma.apiKey.findFirst({ where: { id: keyId, tenantId }, select: { createdById: true } }))?.createdById ?? null;
}

/**
 * audit 1214 R6 — สิทธิ์ปัจจุบันของผู้ใช้ 1 คนในร้าน (ไม่มี session — งานเบื้องหลัง) · ตาราง IMPLIES เดียวกับ accountCan · ไม่เป็นสมาชิกแล้ว = ไม่มีสิทธิ์
 */
export async function userHoldsAccountRight(tenantId: string, userId: string | null | undefined, action: string): Promise<boolean> {
  if (!userId) return false;
  const m = await prisma.membership.findFirst({ where: { tenantId, userId }, select: { role: true, unitAccess: true, permissions: true } });
  if (!m) return false;
  const { accountCanMember } = await import("./access");
  return accountCanMember(
    {
      role: m.role,
      unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
      permissions: m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions) ? (m.permissions as Record<string, unknown>) : {},
    } as Parameters<typeof accountCanMember>[0],
    action,
  );
}

export async function createRecurringRule(
  tenantId: string,
  systemId: string,
  input: RecurringRuleInput,
  createdByUserId: string | null,
  issuer: RecurringIssuer = NO_ISSUER,
): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  if (input.autoApprove && !issuerMayAutoIssue(issuer)) return { ok: false, reason: RECURRING_NEEDS_ISSUE_TEXT };
  if (!isRecurringDocType(input.docType)) return { ok: false, reason: "ชนิดเอกสารนี้ตั้งเป็นเอกสารประจำไม่ได้" };
  if (input.template.lines.length === 0) return { ok: false, reason: "ต้องมีรายการอย่างน้อย 1 รายการ" };
  // audit 1214 S2-A (R2 กลาง 2) ▸ สินค้า/ผังบัญชีในแม่แบบต้องเป็นของสมุดนี้ (รอบที่สร้างจากแม่แบบจะลงบัญชีตามนั้น) ◂
  try {
    await assertDocRefs(tenantId, systemId, { lines: input.template.lines });
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "มีรายการที่ไม่อยู่ในระบบบัญชีนี้" };
  }
  const contactId = await assertRuleContact(tenantId, systemId, input.contactId);
  const nextRunAt = firstRunAt({
    frequency: input.frequency,
    dayOfMonth: input.dayOfMonth,
    weekday: input.weekday,
    startDate: input.startDate,
    endDate: input.endDate,
  });
  const rule = await prisma.accountRecurringRule.create({
    data: {
      tenantId,
      systemId,
      name: input.name.slice(0, 120),
      docType: input.docType,
      contactId,
      templateJson: input.template as unknown as Prisma.InputJsonValue,
      frequency: input.frequency,
      dayOfMonth: input.dayOfMonth,
      weekday: input.weekday,
      startDate: utcDay(input.startDate),
      endDate: input.endDate ? utcDay(input.endDate) : null,
      nextRunAt,
      leadDays: input.leadDays,
      autoApprove: input.autoApprove,
      active: input.active,
      createdByUserId,
      autoApproveById: input.autoApprove ? (autoApproveByOf(issuer) ?? createdByUserId) : null, // R6
    },
    select: { id: true },
  });
  return { ok: true, id: rule.id };
}

export async function updateRecurringRule(
  tenantId: string,
  systemId: string,
  id: string,
  input: RecurringRuleInput,
  issuer: RecurringIssuer = NO_ISSUER,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (input.autoApprove && !issuerMayAutoIssue(issuer)) return { ok: false, reason: RECURRING_NEEDS_ISSUE_TEXT }; // S-H1
  const cur = await prisma.accountRecurringRule.findFirst({
    where: { id, tenantId, systemId },
    select: { id: true, nextRunAt: true, frequency: true, dayOfMonth: true, weekday: true, startDate: true },
  });
  if (!cur) return { ok: false, reason: "ไม่พบเอกสารประจำนี้" };
  if (!isRecurringDocType(input.docType)) return { ok: false, reason: "ชนิดเอกสารนี้ตั้งเป็นเอกสารประจำไม่ได้" };
  if (input.template.lines.length === 0) return { ok: false, reason: "ต้องมีรายการอย่างน้อย 1 รายการ" };
  // audit 1214 S2-A (R2 กลาง 2) ▸ สินค้า/ผังบัญชีในแม่แบบต้องเป็นของสมุดนี้ (รอบที่สร้างจากแม่แบบจะลงบัญชีตามนั้น) ◂
  try {
    await assertDocRefs(tenantId, systemId, { lines: input.template.lines });
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "มีรายการที่ไม่อยู่ในระบบบัญชีนี้" };
  }
  const contactId = await assertRuleContact(tenantId, systemId, input.contactId);
  // ตารางเวลาเปลี่ยน → คิด "รอบถัดไป" ใหม่จากต้น · ตารางเดิม → คงวันนัดเดิมไว้ (ไม่ทำให้งวดหาย/ซ้ำ)
  const scheduleChanged =
    cur.frequency !== input.frequency ||
    (cur.dayOfMonth ?? null) !== (input.dayOfMonth ?? null) ||
    (cur.weekday ?? null) !== (input.weekday ?? null) ||
    utcDay(cur.startDate).getTime() !== utcDay(input.startDate).getTime();
  const nextRunAt = scheduleChanged
    ? firstRunAt({
        frequency: input.frequency,
        dayOfMonth: input.dayOfMonth,
        weekday: input.weekday,
        startDate: input.startDate,
        endDate: input.endDate,
      })
    : cur.nextRunAt;
  await prisma.accountRecurringRule.updateMany({
    where: { id, tenantId, systemId },
    data: {
      name: input.name.slice(0, 120),
      docType: input.docType,
      contactId,
      templateJson: input.template as unknown as Prisma.InputJsonValue,
      frequency: input.frequency,
      dayOfMonth: input.dayOfMonth,
      weekday: input.weekday,
      startDate: utcDay(input.startDate),
      endDate: input.endDate ? utcDay(input.endDate) : null,
      nextRunAt,
      leadDays: input.leadDays,
      autoApprove: input.autoApprove,
      active: input.active,
      // R6 ▸ แก้กฎที่ออกอัตโนมัติ = ผู้แก้ (มีสิทธิ์ออก — ด่านบน) เป็นผู้รับผิดชอบการออกใหม่ · ไม่รู้ตัวผู้แก้ = คงคนเดิม ◂
      ...(input.autoApprove ? (autoApproveByOf(issuer) ? { autoApproveById: autoApproveByOf(issuer) } : {}) : { autoApproveById: null }),
    },
  });
  return { ok: true };
}

/** เปิด/ปิดกฎ (ไม่ลบ — ประวัติการสร้างต้องอยู่ครบ) */
export async function setRecurringRuleActive(
  tenantId: string,
  systemId: string,
  id: string,
  active: boolean,
  issuer: RecurringIssuer = NO_ISSUER,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  // S-H1 ▸ หยุดกฎได้เสมอ · เปิดใช้กฎที่ออกอัตโนมัติ = สั่งให้ระบบออกเอกสาร ⇒ ต้องมีสิทธิ์ออก (ตรวจในคำสั่งเดียวกับที่เขียน กันแข่งกับการแก้กฎ) ◂
  //   R6 ▸ เปิดใช้โดยผู้มีสิทธิ์ที่ระบุตัวได้ = ผู้นั้นเป็นผู้เปิดออกอัตโนมัติคนล่าสุด (กฎร่างล้วน ไม่มีผล — cron ไม่ออกเอกสารให้) ◂
  const by = active ? autoApproveByOf(issuer) : null;
  const res = await prisma.accountRecurringRule.updateMany({
    where: { id, tenantId, systemId, ...(active && !issuerMayAutoIssue(issuer) ? { autoApprove: false } : {}) },
    data: { active, ...(by ? { autoApproveById: by } : {}) },
  });
  if (res.count === 0 && active && !issuerMayAutoIssue(issuer)) {
    const exists = await prisma.accountRecurringRule.count({ where: { id, tenantId, systemId } });
    if (exists > 0) return { ok: false, reason: RECURRING_NEEDS_ISSUE_TEXT };
  }
  return res.count > 0 ? { ok: true } : { ok: false, reason: "ไม่พบเอกสารประจำนี้" };
}

/**
 * ลบกฎทิ้ง — `AccountRecurringRun` ตามไปด้วย (FK ON DELETE CASCADE)
 * 🔴 **เอกสารที่เคยสร้างไปแล้วไม่ถูกแตะ** (documentId เป็นคอลัมน์ธรรมดา ไม่ใช่ FK) —
 *    ลบกฎ = หยุดออกใบใหม่ ไม่ใช่ลบบัญชีย้อนหลัง
 */
export async function deleteRecurringRule(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const res = await prisma.accountRecurringRule.deleteMany({ where: { id, tenantId, systemId } });
  return res.count > 0 ? { ok: true } : { ok: false, reason: "ไม่พบเอกสารประจำนี้" };
}

/** ประวัติการสร้างของกฎ 1 ตัว (ใหม่สุดก่อน) */
export async function listRecurringRuns(
  tenantId: string,
  systemId: string,
  ruleId: string,
  limit = 20,
): Promise<{ id: string; periodKey: string; documentId: string; docNo: string | null; status: AccountDocStatus; createdAt: Date }[]> {
  const runs = await prisma.accountRecurringRun.findMany({
    where: { tenantId, systemId, ruleId },
    orderBy: { createdAt: "desc" },
    take: Math.min(100, Math.max(1, limit)),
    // WO API-B1 (additive): `id` ของรอบ — REST ต้องมีคีย์ให้ผู้เรียกอ้างรอบนั้นซ้ำได้ (documentId ไม่ใช่ id ของรอบ)
    select: { id: true, periodKey: true, documentId: true, createdAt: true },
  });
  if (runs.length === 0) return [];
  const docs = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, id: { in: runs.map((r) => r.documentId) } },
    select: { id: true, docNo: true, status: true },
  });
  const byId = new Map(docs.map((d) => [d.id, d]));
  return runs.map((r) => ({
    id: r.id,
    periodKey: r.periodKey,
    documentId: r.documentId,
    docNo: byId.get(r.documentId)?.docNo ?? null,
    status: byId.get(r.documentId)?.status ?? "CANCELLED",
    createdAt: r.createdAt,
  }));
}

/**
 * แม่แบบตั้งต้นจากเอกสารที่ออกแล้ว — ปุ่ม "ตั้งเป็นเอกสารประจำ" บนหน้าเอกสาร (§5.3 ⋯)
 * คืน null เมื่อเอกสารไม่มีจริง/ยังเป็นร่าง/ชนิดที่ทำเอกสารประจำไม่ได้
 */
export async function buildRuleDraftFromDocument(
  tenantId: string,
  systemId: string,
  docId: string,
): Promise<{ name: string; docType: AccountDocType; contactId: string | null; template: RecurringTemplate } | null> {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: {
      docType: true,
      docNo: true,
      status: true,
      contactId: true,
      note: true,
      priceMode: true,
      tags: true,
      issueDate: true,
      dueDate: true,
      contact: { select: { name: true } },
      lines: {
        orderBy: { sortOrder: "asc" },
        select: {
          description: true,
          qty: true,
          unitName: true,
          unitPrice: true,
          discount: true,
          vatRateBp: true,
          productId: true,
          accountId: true,
        },
      },
    },
  });
  if (!doc) return null;
  if (!isRecurringDocType(doc.docType)) return null;
  if (doc.status === "DRAFT" || doc.status === "CANCELLED" || doc.status === "VOIDED") return null;
  const dueDays =
    doc.dueDate && doc.issueDate
      ? Math.max(0, Math.round((utcDay(doc.dueDate).getTime() - utcDay(doc.issueDate).getTime()) / REC_DAY_MS))
      : null;
  const template = parseRecurringTemplate({
    priceMode: doc.priceMode ?? "EXCL_VAT",
    note: doc.note ?? "",
    tags: doc.tags ?? [],
    dueDays,
    lines: doc.lines.map((l) => {
      const nl = l.description.indexOf("\n");
      return {
        name: nl < 0 ? l.description : l.description.slice(0, nl),
        description: nl < 0 ? "" : l.description.slice(nl + 1),
        qty: l.qty,
        unitName: l.unitName,
        unitPriceSatang: l.unitPrice,
        vatRateBp: l.vatRateBp,
        discountSatang: l.discount,
        productId: l.productId,
        accountId: l.accountId,
      };
    }),
  }, vatRuleFrom(await loadBookLegal({ tenantId, systemId }), accountNow()));
  const who = doc.contact?.name ? ` ${doc.contact.name}` : "";
  return {
    name: `${DOC_LABEL[doc.docType] ?? doc.docType}${who}`.slice(0, 120),
    docType: doc.docType,
    contactId: doc.contactId,
    template,
  };
}

// ─────────────────── B. ตัวสร้างเอกสารประจำ ───────────────────

export type RecurringRunSummary = {
  /** จำนวนกฎที่ถึงรอบและถูกประมวลผลรอบนี้ */
  processed: number;
  /** ร่างที่สร้างใหม่จริง */
  created: number;
  /** ที่ออกเอกสารให้อัตโนมัติสำเร็จ */
  issued: number;
  /** ข้ามเพราะงวดนี้เคยสร้างไปแล้ว (idempotent) */
  skipped: number;
  /** สร้างไม่สำเร็จ (มีแจ้งเตือนพร้อมเหตุผล) */
  failed: number;
  /** กฎที่หมดอายุรอบนี้ (เลย endDate → ปิดเอง) */
  finished: number;
};

const EMPTY_RUN_SUMMARY: RecurringRunSummary = {
  processed: 0,
  created: 0,
  issued: 0,
  skipped: 0,
  failed: 0,
  finished: 0,
};

/** เพดาน lead time — ใช้ตัดช่วง query ก่อน แล้วค่อยกรอง leadDays รายแถวใน JS */
const MAX_LEAD_DAYS = 60;

/**
 * สร้างเอกสารตามกฎที่ถึงรอบ — **idempotent ด้วย unique(ruleId, periodKey)**
 *
 * ไม่ส่ง `opts` = กวาดทุกระบบบัญชีทั้งแพลตฟอร์ม (เส้นทางของ cron) เหมือน `sweepAutoClosePeriods`
 * ส่ง `opts` = จำกัดที่ระบบเดียว (ปุ่ม "สร้างตอนนี้" และชุดทดสอบ)
 *
 * 🔴 กติกา "ไล่ทีละงวดต่อ 1 รอบ": กฎที่ตั้งวันเริ่มย้อนหลัง (หรือ cron ตายไปหลายวัน) จะได้เอกสาร
 *    **งวดละ 1 ใบต่อการรัน 1 ครั้ง** ไม่ใช่ถล่มออกมาพร้อมกันทั้งปี — ตั้งใจให้เป็นแบบนี้:
 *    เจ้าของร้านที่เผลอตั้งวันเริ่มเป็นปีที่แล้ว จะได้ร่างมาตรวจวันละใบ (แก้/ปิดกฎทัน)
 *    ไม่ใช่ตื่นมาเจอใบแจ้งหนี้ 12 ใบพร้อมเลขรัน 12 เลขที่เรียกคืนไม่ได้
 */
export async function runRecurringRules(
  now: Date = new Date(),
  /** canIssue (audit 1214 S-H1): ผู้กด "สร้างตอนนี้" ไม่มีสิทธิ์ออกเอกสาร ⇒ กฎ autoApprove ได้แค่ร่าง · ไม่ส่ง = cron/ระบบ (สิทธิ์ตรวจตอนตั้งกฎแล้ว) */
  //   audit 1214 รอบ 2 (A) ▸ canIssue เป็นฟังก์ชันตามชนิดเอกสารได้ (สิทธิ์ออกแยกฝั่งรายรับ/รายจ่าย) · docTypes = รันเฉพาะกฎของชนิดเหล่านี้ (ผู้กดเห็น/สร้างได้แค่ฝั่งเดียว) ◂
  //   audit 1214 RV2 (MF2) ▸ issuerUserId = ผู้กด (คนจริงเบื้องหลังคำสั่ง) — วงเงินรายคนของคนนี้ใช้กับการออกอัตโนมัติชนิดที่มีวงเงิน ·
  //     ไม่ส่ง = cron/ระบบ ⇒ วงเงินของผู้เปิดออกอัตโนมัติ (autoApproveById ?? ผู้สร้างกฎ) · ส่ง null = ไม่รู้ตัวคน ⇒ ชนิดที่มีวงเงินเป็นร่าง ◂
  opts?: { tenantId: string; systemId: string; ruleId?: string; canIssue?: boolean | ((docType: AccountDocType) => boolean); docTypes?: readonly AccountDocType[]; issuerUserId?: string | null },
  sweepOpts: { pageSize?: number } = {},
): Promise<RecurringRunSummary> {
  const horizon = new Date(now.getTime() + MAX_LEAD_DAYS * REC_DAY_MS);
  // ACC step-1 (19 พ.ย.) ▸ เดิม `take: 500` เรียง nextRunAt — กฎที่อยู่ในช่วงสร้างล่วงหน้าแต่ยังไม่ถึงวันกินที่ 500 แถวได้
  //   แล้วกฎที่ถึงรอบจริงหลังแถวที่ 500 ไม่ถูกสร้างเลย · ตอนนี้แบ่งหน้า cursor id asc ครบทุกกฎ (id คงที่แม้ nextRunAt เปลี่ยนระหว่างรอบ) ◂
  const pageSize = Number.isInteger(sweepOpts.pageSize) && (sweepOpts.pageSize ?? 0) > 0 ? sweepOpts.pageSize! : 500;
  async function* rulePages() {
    let cursor: string | null = null;
    for (;;) {
      const page: RecurringRuleRecord[] = await prisma.accountRecurringRule.findMany({
        where: {
          active: true,
          nextRunAt: { lte: horizon },
          ...(opts ? { tenantId: opts.tenantId, systemId: opts.systemId } : {}),
          ...(opts?.ruleId || cursor ? { id: { ...(opts?.ruleId ? { equals: opts.ruleId } : {}), ...(cursor ? { gt: cursor } : {}) } } : {}),
          ...(opts?.docTypes ? { docType: { in: [...opts.docTypes] } } : {}),
        },
        orderBy: { id: "asc" },
        take: pageSize,
      });
      if (page.length === 0) return;
      yield page;
      if (page.length < pageSize) return;
      cursor = page[page.length - 1]!.id;
    }
  }

  const summary = { ...EMPTY_RUN_SUMMARY };
  for await (const rules of rulePages()) for (const rule of rules) {
    // "สร้างล่วงหน้า n วัน" — เทียบรายแถวเพราะ leadDays เป็นค่าของกฎแต่ละตัว (SQL เดียวเทียบไม่ได้)
    if (!recurringRuleDue(rule, now)) continue; // audit 1214 รอบ 2 (C10) ▸ ตัวตัดสินเดียวกับปุ่มหน้ารายการ ◂

    // เลย "วันที่สิ้นสุด" แล้ว → ปิดกฎ ไม่สร้างอะไรอีก
    if (rule.endDate && rule.nextRunAt.getTime() > rule.endDate.getTime()) {
      await prisma.accountRecurringRule.updateMany({ where: { id: rule.id }, data: { active: false } });
      summary.finished += 1;
      continue;
    }

    summary.processed += 1;
    try {
      // R6 ▸ ไม่มีผู้สั่งที่หน้าจอ (cron · ชุดทดสอบ) ⇒ กฎออกอัตโนมัติออกได้เฉพาะเมื่อผู้เปิดออกอัตโนมัติ (หรือผู้สร้างกฎ) "ตอนนี้" ยังมีสิทธิ์ออกเอกสาร —
      //   ไม่มีแล้ว = ร่าง + แจ้งเตือน "ออกอัตโนมัติไม่ได้" (ทางเดียวกับข้อมูลไม่ครบ) · ผู้กด "สร้างตอนนี้" ไม่มีสิทธิ์ออก = ร่างเงียบ (S-H1 เดิม) ◂
      const canIssueRule = typeof opts?.canIssue === "function" ? opts.canIssue(rule.docType) : opts?.canIssue;
      const blocked =
        rule.autoApprove && canIssueRule === undefined && !(await userHoldsAccountRight(rule.tenantId, rule.autoApproveById ?? rule.createdByUserId, docSideAction("account.doc.issue", rule.docType)))
          ? RECURRING_ISSUER_LOST_TEXT
          : null;
      const capUserId = opts && opts.issuerUserId !== undefined ? opts.issuerUserId : (rule.autoApproveById ?? rule.createdByUserId); // audit 1214 RV2 (MF2) ◂
      const res = await generateOneRecurringDocument(canIssueRule === false ? { ...rule, autoApprove: false } : rule, now, blocked, capUserId);
      if (res === "skipped") summary.skipped += 1;
      else {
        summary.created += 1;
        if (res === "issued") summary.issued += 1;
      }
    } catch (e) {
      summary.failed += 1;
      // WO 9.4 — ข้อความนี้ไปโผล่เป็นแจ้งเตือนในแอปจริง ๆ ⇒ กันข้อความดิบจาก error ที่ไม่คาดคิด
      await notifyRecurringFailure(rule, safeReason(e, "สร้างเอกสารไม่สำเร็จ"), now);
    }

    // เลื่อนงวด — ทำเสมอ ไม่ว่ารอบนี้จะสร้างสำเร็จหรือถูกข้าม (ไม่งั้น cron ติดอยู่ที่งวดเดิมตลอดกาล)
    const spec = {
      frequency: rule.frequency,
      dayOfMonth: rule.dayOfMonth,
      weekday: rule.weekday,
      startDate: rule.startDate,
      endDate: rule.endDate,
    };
    const next = nextRunAfter(spec, rule.nextRunAt);
    const finished = !!rule.endDate && next.getTime() > rule.endDate.getTime();
    if (finished) summary.finished += 1;
    await prisma.accountRecurringRule.updateMany({
      where: { id: rule.id },
      data: { nextRunAt: next, lastRunAt: now, active: finished ? false : rule.active },
    });
  }
  return summary;
}

type RecurringRuleRecord = Awaited<ReturnType<typeof prisma.accountRecurringRule.findMany>>[number];

/** สร้างเอกสารของ "งวดปัจจุบัน" ของกฎ 1 ตัว — คืน skipped เมื่องวดนั้นมีเอกสารแล้ว */
async function generateOneRecurringDocument(
  rule: RecurringRuleRecord,
  now: Date,
  /** audit 1214 R6 ▸ เหตุที่ห้ามออกอัตโนมัติรอบนี้ (ผู้เปิดออกอัตโนมัติไม่มีสิทธิ์แล้ว) — ร่าง + แจ้งเตือนทางเดียวกับข้อมูลไม่ครบ */
  autoIssueBlocked: string | null = null,
  /** audit 1214 RV2 (MF2) ▸ คนที่วงเงินอนุมัติรายคนใช้กับการออกอัตโนมัติ (ผู้กด หรือ cron = ผู้เปิดออกอัตโนมัติ) · null = ไม่รู้ตัวคน */
  capUserId: string | null = null,
): Promise<"created" | "issued" | "skipped"> {
  const { tenantId, systemId } = rule;
  const periodKey = periodKeyOf(rule.frequency, rule.nextRunAt);

  // ด่านที่ 1 (เร็ว): งวดนี้เคยสร้างแล้วหรือยัง
  const existing = await prisma.accountRecurringRun.findFirst({
    where: { ruleId: rule.id, periodKey },
    select: { id: true },
  });
  if (existing) return "skipped";

  // ACC T0.2 ▸ อัตรา VAT ที่รับได้/ค่าเริ่ม = ตารางค่ากฎหมาย ณ วันออกงวดนี้ ◂
  const template = parseRecurringTemplate(rule.templateJson, vatRuleFrom(await loadBookLegal({ tenantId, systemId }), rule.nextRunAt));
  if (template.lines.length === 0) throw new Error("แม่แบบไม่มีรายการสินค้า/บริการ");

  const settings = await getSettings(tenantId, systemId);
  const totals = computeDocTotals({
    lines: template.lines.map((l) => ({
      qty: l.qty,
      unitPriceSatang: l.unitPriceSatang,
      discount: { mode: "amount" as const, satang: l.discountSatang, percentBp: 0 },
      vatRateBp: l.vatRateBp,
    })),
    priceMode: template.priceMode,
    vatRegistered: settings.vatRegistered,
    vatRateBp: settings.vatRateBp,
    vatRounding: vatRoundingAppliesTo(rule.docType) ? settings.vatRounding : "LINE", // TAXOPT F2 ◂ · TAXOPT-REVIEW ข้อ 10 ◂
  });

  const issueDate = new Date(rule.nextRunAt.getTime());
  const dueDays = template.dueDays ?? settings.defaultDueDays ?? 30;
  // ACCOUNT-FIX A6 — วิธีนับวันของหน้าตั้งค่า (สิ้นเดือน + n) ใช้กับเอกสารประจำด้วย · นับจากวันที่ออก = สูตรเดิม
  const dueDate = settings.doc.due.basis === "MONTH_END" ? dueDateMonthEnd(issueDate, dueDays) : new Date(issueDate.getTime() + dueDays * REC_DAY_MS);
  const validDate = new Date(issueDate.getTime() + (template.dueDays ?? settings.defaultValidDays ?? 30) * REC_DAY_MS);

  const lineInputs = template.lines.map((l) => ({
    description: l.description ? `${l.name}\n${l.description}` : l.name,
    qty: l.qty,
    unitName: l.unitName,
    unitPrice: l.unitPriceSatang,
    discount: l.discountSatang,
    vatRateBp: l.vatRateBp,
    accountId: l.accountId,
    productId: l.productId,
  }));
  const tags = Array.from(new Set([...template.tags, RECURRING_TAG]));
  const isRevenue = rule.docType === "INVOICE" || rule.docType === "QUOTATION";

  // 🔵 ใช้ createDocument/createExpenseDoc **ตัวเดียวกับที่ saveDraftAction (ฟอร์ม V2) เรียก**
  //    ⇒ ยอดบนเอกสารประจำ = ยอดที่ฟอร์มคิด ไม่มีสูตรคู่ขนาน
  let doc: { id: string };
  if (isRevenue) {
    doc = await createDocument({
      tenantId,
      systemId,
      docType: rule.docType,
      contactId: rule.contactId,
      issueDate,
      dueDate: rule.docType === "QUOTATION" ? null : dueDate,
      validUntil: rule.docType === "QUOTATION" ? validDate : null,
      vatMode: totals.vatMode,
      vatTiming: settings.taxPointBasis,
      discountAmount: totals.discountAmount,
      note: template.note || null,
      lines: lineInputs,
      createdById: rule.createdByUserId,
      source: "RECURRING",
      tags,
    });
  } else {
    const exp = await import("./expense");
    doc = await exp.createExpenseDoc({
      tenantId,
      systemId,
      docType: rule.docType,
      contactId: rule.contactId,
      issueDate,
      dueDate,
      vatMode: totals.vatMode,
      discountAmount: totals.discountAmount,
      note: template.note || null,
      lines: lineInputs,
      createdById: rule.createdByUserId,
      source: "RECURRING",
      tags,
    });
  }

  // ฟิลด์ V2 ที่ create เดิมยังไม่รู้จัก (อ้างอิง/โหมดราคา) — เส้นเดียวกับฟอร์ม
  await applyEditorExtras(tenantId, systemId, doc.id, {
    reference: rule.name.slice(0, 35),
    priceMode: template.priceMode,
    discountMode: "AMOUNT",
    salesUserId: null,
    tags,
    internalNote: null,
    autoTaxInvoice: null,
    whtAmount: 0,
    lineWht: template.lines.map(() => ({ whtIncomeType: null, whtRateBp: null })),
  });

  // ด่านที่ 2 (ของจริง): unique(ruleId, periodKey) — แข่งกันแล้วแพ้ = ลบร่างที่เพิ่งสร้างทิ้ง ไม่ทิ้งขยะ
  try {
    await prisma.accountRecurringRun.create({
      data: { tenantId, systemId, ruleId: rule.id, periodKey, documentId: doc.id },
    });
  } catch {
    await prisma.accountDocumentLine.deleteMany({ where: { documentId: doc.id } });
    await prisma.accountDocument.deleteMany({ where: { id: doc.id, tenantId, systemId, status: "DRAFT" } });
    return "skipped";
  }

  const base = `/app/sys/${systemId}/account`;
  const label = DOC_LABEL[rule.docType] ?? rule.docType;
  const link = accountDocHref(base, rule.docType, doc.id); // audit 1214 UR8 ▸ ตัวสร้างลิงก์กลาง (เดิมรู้แค่ purchase/expense ฝั่งจ่าย) ◂
  const recipients = await recurringRecipients(rule);

  // WO D4: account.recurring.ran — "กฎนี้ทำงานแล้ว" (ยิงครั้งเดียวต่องวด ตรงจุดที่รู้ผลสุดท้ายของรอบนี้แล้ว
  // — ผ่านไปได้ทั้งทาง "สร้างร่าง" และ "ออกอัตโนมัติสำเร็จ") · การออกเลขจริงมี account.document.issued
  // ของตัวเองอยู่แล้วจาก issueDocument/issueExpenseDoc ⇒ ที่นี่ห่อ tx สั้น ๆ เฉพาะ event นี้
  const finish = async (result: "created" | "issued"): Promise<"created" | "issued"> => {
    await prisma.$transaction((tx) =>
      emitRecurringRan(tx, { tenantId, systemId }, { ruleId: rule.id, documentId: doc.id, docType: rule.docType, runDate: issueDate, issued: result === "issued" }),
    );
    return result;
  };

  // ออกให้อัตโนมัติเมื่อสั่งไว้ **และข้อมูลครบเท่านั้น** — ไม่ครบ = ปล่อยเป็นร่างให้คนตรวจ (ไม่ใช่ปล่อยเลยตามใจ)
  if (rule.autoApprove) {
    let block = autoIssueBlocked ?? autoApproveBlockReason({ contactId: rule.contactId, template });
    // audit 1214 RV2 (MF2) ▸ วงเงินรายคน (ชนิดที่มีวงเงิน: ซื้อ/ค่าใช้จ่าย/…) — เดิมออกตรงโดยไม่ดูวงเงิน ⇒ เกินวงเงิน = ร่าง + แจ้ง "รอตรวจ"
    //   (ไม่ยื่นสายอนุมัติจาก cron · คนตรวจร่างแล้วให้ผู้มีวงเงินสูงกว่าออก) · ตรวจซ้ำใต้ล็อกแถวตอนออกอีกชั้น (personCap) ◂
    let capM: import("@/lib/core/rbac").MembershipCtx | null | undefined;
    if (!block && !isRevenue) {
      const { isCappedDocType, membershipCtxOfUser, personCapRefusal } = await import("./approval-cap");
      if (isCappedDocType(rule.docType)) {
        capM = await membershipCtxOfUser(tenantId, capUserId);
        const gt = (await prisma.accountDocument.findFirst({ where: { id: doc.id, tenantId, systemId }, select: { grandTotal: true } }))?.grandTotal ?? 0;
        block = personCapRefusal(capM, rule.docType, gt);
      }
    }
    if (block) {
      await notifyUsersOncePerDay(
        tenantId,
        recipients,
        "เอกสารประจำรอตรวจ",
        `${rule.name} — สร้างเป็นร่างแล้วแต่ออกอัตโนมัติไม่ได้: ${block} · ${link}`,
        now,
      );
      return finish("created");
    }
    const exp = await import("./expense");
    const res = isRevenue
      ? await issueDocument(tenantId, systemId, doc.id)
      : await exp.issueExpenseDoc(tenantId, systemId, doc.id, capM !== undefined ? { personCap: { m: capM } } : {});
    if (!res.ok) {
      await notifyUsersOncePerDay(
        tenantId,
        recipients,
        "เอกสารประจำรอตรวจ",
        `${rule.name} — สร้างเป็นร่างแล้วแต่ออกอัตโนมัติไม่ได้: ${res.reason} · ${link}`,
        now,
      );
      return finish("created");
    }
    await notifyUsersOncePerDay(
      tenantId,
      recipients,
      "ออกเอกสารประจำแล้ว",
      `${rule.name} — ออก${label}เลขที่ ${res.docNo} อัตโนมัติแล้ว · ${link}`,
      now,
    );
    return finish("issued");
  }

  await notifyUsersOncePerDay(
    tenantId,
    recipients,
    "สร้างเอกสารประจำ",
    `${rule.name} — สร้าง${label}เป็นร่างแล้ว รอตรวจและอนุมัติ · ${link}`,
    now,
  );
  return finish("created");
}

/** ผู้รับแจ้งเตือนของกฎ: ผู้สร้างกฎมาก่อน (ถ้ายังมีสิทธิ์อยู่) แล้วจึงคนอื่นที่สร้างเอกสารได้ */
async function recurringRecipients(rule: { tenantId: string; createdByUserId: string | null; docType: AccountDocType }): Promise<string[]> {
  const eligible = await selectAccountNotifyRecipients(rule.tenantId, docSideAction("account.doc.create", rule.docType)); // audit 1214 รอบ 2 (A) ▸ แจ้งเฉพาะคนที่สร้างฝั่งนั้นได้ ◂
  const owner = rule.createdByUserId;
  if (owner && eligible.includes(owner)) return [owner, ...eligible.filter((u) => u !== owner)];
  return eligible;
}

async function notifyRecurringFailure(
  rule: { id: string; tenantId: string; name: string; createdByUserId: string | null; docType: AccountDocType },
  reason: string,
  now: Date,
): Promise<void> {
  const recipients = await recurringRecipients(rule);
  await notifyUsersOncePerDay(
    rule.tenantId,
    recipients,
    "สร้างเอกสารประจำไม่สำเร็จ",
    `${rule.name} — ${reason} · แก้แม่แบบแล้วระบบจะลองใหม่รอบหน้า`,
    now,
  );
}

// ─────────────────── C. เตือนอัตโนมัติรายวัน ───────────────────

export type ReminderKind =
  | "DUE_TOMORROW"
  | "OVERDUE_TODAY"
  | "PTX_AWAITING"
  | "CHEQUE_DUE"
  | "PP30_DUE"
  | "PND_DUE"
  | "TAX_CALENDAR_DUE";

export const REMINDER_TITLE: Record<ReminderKind, string> = {
  DUE_TOMORROW: "ครบกำหนดพรุ่งนี้",
  OVERDUE_TODAY: "พ้นกำหนดชำระแล้ว",
  PTX_AWAITING: "ใบกำกับภาษีซื้อยังไม่ได้รับ",
  CHEQUE_DUE: "เช็คถึงกำหนด",
  PP30_DUE: "ภ.พ.30 ใกล้ครบกำหนดยื่น",
  PND_DUE: "ภ.ง.ด. ใกล้ครบกำหนดยื่น",
  TAX_CALENDAR_DUE: "แบบภาษีรายปีใกล้ครบกำหนด",
};

export type ReminderSummary = Record<ReminderKind, number> & { systems: number };

const EMPTY_REMINDER_SUMMARY = (): ReminderSummary => ({
  systems: 0,
  DUE_TOMORROW: 0,
  OVERDUE_TODAY: 0,
  PTX_AWAITING: 0,
  CHEQUE_DUE: 0,
  PP30_DUE: 0,
  PND_DUE: 0,
  TAX_CALENDAR_DUE: 0,
});

/** เอกสารที่ "ครบกำหนดแล้วต้องจ่าย/ต้องเก็บ" — ฝั่งขายเก็บเงิน · ฝั่งซื้อจ่ายเงิน */
const REMIND_DOC_TYPES: readonly AccountDocType[] = [
  "INVOICE",
  "BILLING_NOTE",
  "DEBIT_NOTE",
  "PURCHASE",
  "EXPENSE",
  "ASSET_PURCHASE",
  "DEPOSIT_PAYMENT",
  "COMBINED_PAYMENT",
];

/** วันที่รอใบกำกับภาษีซื้อได้นานสุดก่อนถือว่า "ช้า" */
const PTX_WAIT_DAYS = 7;
/** เตือนเช็คล่วงหน้ากี่วัน */
const CHEQUE_LEAD_DAYS = 3;
/**
 * ภ.พ.30 — เตือนล่วงหน้ากี่วันก่อน "กำหนดยื่นแบบกระดาษ" (ค่าการแจ้งเตือนของระบบ ไม่ใช่ค่ากฎหมาย)
 * ACC T0.2 ▸ กำหนดยื่นเองอ่านจากตารางค่ากฎหมาย (filingDeadlineFrom · skill VAT §19) — เดิมฝัง "วันที่ 10" ◂
 */
const PP30_LEAD_DAYS = 5;

/**
 * เตือนงานค้างประจำวัน (BLUEPRINT §0.3 ข้อ 4) — 5 ชนิด
 * ไม่ส่ง `opts` = กวาดทุกระบบบัญชี (cron) · ส่ง = ระบบเดียว (ชุดทดสอบ)
 * รันซ้ำในวันเดียวกันไม่เพิ่มแจ้งเตือน (ดู notifyUsersOncePerDay)
 */
/** ACC T6.1 (เลน 2) ▸ ผลเตือนชำระลูกค้าอัตโนมัติของรอบล่าสุดในโพรเซสนี้ (สรุปเดิมของ runAccountReminders ไม่เปลี่ยนรูป) ◂ */
export const LAST_AUTO_REMINDERS = { books: 0, sent: 0, failed: 0, skippedQuiet: 0, skippedNoChannel: 0 };
async function reminderOrigin(): Promise<string> {
  try {
    const { env } = await import("@/lib/env");
    return (env.APP_URL || "https://shark.in.th").replace(/\/$/, "");
  } catch {
    return "https://shark.in.th";
  }
}

export async function runAccountReminders(
  now: Date = new Date(),
  opts?: { tenantId: string; systemId: string },
  sweepOpts: { pageSize?: number } = {},
): Promise<ReminderSummary> {
  const summary = EMPTY_REMINDER_SUMMARY();
  Object.assign(LAST_AUTO_REMINDERS, { books: 0, sent: 0, failed: 0, skippedQuiet: 0, skippedNoChannel: 0 }); // ACC T6.1 ◂
  // ACC step-1 (19 พ.ย.) ▸ เดิม `take: 200` ไม่มี orderBy → สมุดเล่มที่ 201+ ไม่เคยได้รับการเตือน · ตอนนี้แบ่งหน้า cursor ครบทุกเล่ม ◂
  const pages: AsyncIterable<{ id: string; tenantId: string }[]> | { id: string; tenantId: string }[][] = opts
    ? [[{ id: opts.systemId, tenantId: opts.tenantId }]]
    : accountBookPages(sweepOpts.pageSize);

  const today = bkkTodayUtcMidnight(now);
  const tomorrow = new Date(today.getTime() + REC_DAY_MS);
  const yesterday = new Date(today.getTime() - REC_DAY_MS);

  for await (const systems of pages) for (const sys of systems) {
    summary.systems += 1;
    const { id: systemId, tenantId } = sys;
    try {
    // ACC T6.1 (เลน 2) ▸ เตือนชำระลูกค้าอัตโนมัติ (ค่าตั้งของร้าน · ค่าเริ่มปิด) — ไม่ขึ้นกับว่ามีพนักงานรับแจ้งเตือนไหม ◂
    try {
      const { runAutoRemindersForBook } = await import("./doc-send");
      await runAutoRemindersForBook({ tenantId, systemId }, now, await reminderOrigin(), LAST_AUTO_REMINDERS);
    } catch (e) {
      console.warn("[account] เตือนชำระอัตโนมัติล้มเหลว", systemId, e instanceof Error ? e.message : String(e));
    }
    const to = await selectAccountNotifyRecipients(tenantId, "account.payment.record");
    if (to.length === 0) continue;

    // (1) ครบกำหนดพรุ่งนี้ · (2) พ้นกำหนด "วันแรก" (ครบกำหนดเมื่อวาน)
    for (const [kind, range] of [
      ["DUE_TOMORROW", dayRange(tomorrow)],
      ["OVERDUE_TODAY", dayRange(yesterday)],
    ] as [ReminderKind, { gte: Date; lt: Date }][]) {
      const docs = await prisma.accountDocument.findMany({
        where: {
          tenantId,
          systemId,
          docType: { in: [...REMIND_DOC_TYPES] },
          status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
          dueDate: range,
        },
        select: { docNo: true, docType: true, direction: true, grandTotal: true, paidTotal: true, contact: { select: { name: true } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        take: 100, // เพดานแจ้งเตือนต่อร้าน/ชนิด/วัน (กันท่วมกล่องแจ้งเตือน) — เรียงคงที่ ไม่ใช่สุ่ม
      });
      for (const d of docs) {
        const remain = Math.max(0, d.grandTotal - d.paidTotal);
        const side = d.direction === "IN" ? "ต้องจ่าย" : "ต้องเก็บ";
        const who = d.contact?.name ? ` · ${d.contact.name}` : "";
        const body = `${DOC_LABEL[d.docType] ?? EXPENSE_DOC_LABEL_FALLBACK(d.docType)} ${d.docNo ?? "(ไม่มีเลขที่)"}${who} — ${side} ฿${baht(remain)}`;
        summary[kind] += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE[kind], body, now);
      }
    }

    // (3) ใบกำกับภาษีซื้อรอรับเกิน 7 วัน
    const ptx = await prisma.accountDocument.findMany({
      where: {
        tenantId,
        systemId,
        docType: "PURCHASE_TAX_INVOICE",
        status: "AWAITING_RECEIVE",
        issueDate: { lt: new Date(today.getTime() - PTX_WAIT_DAYS * REC_DAY_MS) },
      },
      select: { docNo: true, issueDate: true, grandTotal: true, contact: { select: { name: true } } },
      orderBy: [{ issueDate: "asc" }, { id: "asc" }],
      take: 100, // เพดานแจ้งเตือนต่อร้าน/วัน — เรียงเก่าสุดก่อน
    });
    for (const d of ptx) {
      const days = Math.max(
        PTX_WAIT_DAYS,
        Math.round((today.getTime() - utcDay(d.issueDate).getTime()) / REC_DAY_MS),
      );
      const who = d.contact?.name ? ` · ${d.contact.name}` : "";
      const body = `ใบกำกับภาษีซื้อ ${d.docNo ?? "(ไม่มีเลขที่)"}${who} — รอรับตัวจริงมา ${days} วันแล้ว`;
      summary.PTX_AWAITING += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE.PTX_AWAITING, body, now);
    }

    // (4) เช็คถึงกำหนดใน 3 วัน (รวมที่เลยกำหนดแล้วแต่ยังไม่เคลียร์)
    const cheques = await prisma.accountCheque.findMany({
      where: {
        tenantId,
        systemId,
        status: { in: ["ON_HAND", "DEPOSITED", "ISSUED"] },
        chequeDate: { lt: new Date(today.getTime() + (CHEQUE_LEAD_DAYS + 1) * REC_DAY_MS) },
      },
      select: { chequeNo: true, bankName: true, amount: true, chequeDate: true, direction: true },
      orderBy: [{ chequeDate: "asc" }, { id: "asc" }],
      take: 100, // เพดานแจ้งเตือนต่อร้าน/วัน — เรียงถึงกำหนดก่อน
    });
    for (const c of cheques) {
      const side = c.direction === "IN" ? "เช็ครับ" : "เช็คจ่าย";
      const body = `${side} ${c.chequeNo} ${c.bankName} ฿${baht(c.amount)} — ถึงกำหนด ${utcDay(c.chequeDate).toISOString().slice(0, 10)}`;
      summary.CHEQUE_DUE += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE.CHEQUE_DUE, body, now);
    }

    // ACC T5.1 (เลน 2) ▸ สถานะ VAT + เดือนเริ่มรอบบัญชีของสมุด (ภ.พ.30 เฉพาะสมุดที่จด VAT · แบบรายปีตามรอบ) ◂
    const bookRow = await prisma.accountSettings.findFirst({ where: { tenantId, systemId }, select: { vatRegistered: true, fiscalYearStartMonth: true } });
    // (5) ภ.พ.30 — เตือนล่วงหน้า PP30_LEAD_DAYS วันก่อนกำหนดยื่นแบบกระดาษของงวดเดือนก่อน (วันจากตารางค่ากฎหมาย)
    if (bookRow?.vatRegistered !== false) {
      const py = today.getUTCMonth() === 0 ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
      const pm = today.getUTCMonth() === 0 ? 12 : today.getUTCMonth();
      const periodKey = `${py}-${String(pm).padStart(2, "0")}`;
      const dl = filingDeadlineFrom(await loadBookLegal({ tenantId, systemId }), "PP30", periodKey);
      if (dl.paper && today.getTime() === dl.paper.date.getTime() - PP30_LEAD_DAYS * REC_DAY_MS) {
        const online = dl.online ? ` · ยื่นทางอินเทอร์เน็ตภายในวันที่ ${dl.online.day}` : "";
        const body = `งวด ${periodKey} — ยื่นแบบกระดาษภายในวันที่ ${dl.paper.day} ของเดือนนี้ (เหลือ ${PP30_LEAD_DAYS} วัน)${online}`;
        summary.PP30_DUE += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE.PP30_DUE, body, now);
      }
    }

    // (6) ACC T3.7 ▸ ภ.ง.ด. (ที่ร้านยื่นเอง) — เตือนล่วงหน้า PP30_LEAD_DAYS วันก่อนกำหนดยื่นกระดาษของเดือนก่อน (วันจากตาราง T0.2)
    //   เฉพาะเดือนที่มี 50 ทวิ ที่ยังไม่ทำเครื่องหมายนำส่ง · แบบของแต่ละใบจากตัวจับแบบตัวเดียวกับรายงาน ภ.ง.ด. (T3.4 · SYSTEM_WHT_FORM_ROWS ผ่าน pndFormOfCert) ◂
    {
      const py = today.getUTCMonth() === 0 ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
      const pm = today.getUTCMonth() === 0 ? 12 : today.getUTCMonth();
      const periodKey = `${py}-${String(pm).padStart(2, "0")}`;
      const from = new Date(Date.UTC(py, pm - 1, 1) - 7 * 3600_000);
      const toD = new Date(Date.UTC(pm === 12 ? py + 1 : py, pm === 12 ? 0 : pm, 1) - 7 * 3600_000);
      const certs = await prisma.accountDocument.findMany({
        where: { tenantId, systemId, docType: "WHT_CERT", direction: "IN", status: "ISSUED", whtFiledPeriodKey: null, issueDate: { gte: from, lt: toD } },
        select: { whtIncomeType: true, contactSnapshot: true, contact: { select: { legalType: true, taxIdCountry: true, country: true, legalEntityType: true, whtRecipient: true } } },
        take: 500,
      });
      const forms = new Set(certs.map((c) => pndFormOfCert(c)));
      if (forms.size) {
        const legal = await loadBookLegal({ tenantId, systemId });
        for (const n of [...forms].sort((a, b) => a - b)) {
          const dl = filingDeadlineFrom(legal, PND_FORM_OF_NUMBER[n], periodKey);
          if (dl.paper && today.getTime() === dl.paper.date.getTime() - PP30_LEAD_DAYS * REC_DAY_MS) {
            const w = legalWarning("WHT_FILING_DUE", { form: PND_FORM_LABEL_TH[n], period: periodKey, paper: `วันที่ ${dl.paper.day}`, online: dl.online ? `วันที่ ${dl.online.day}` : "" });
            summary.PND_DUE += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE.PND_DUE, `${w.messageTh} (เหลือ ${PP30_LEAD_DAYS} วัน)`, now);
          }
        }
      }
    }

    // (7) ACC T5.1 (เลน 2) ▸ แบบรายปี (ภ.ง.ด.50/51 · 90/94 · ยื่นงบห้าง) ตามประเภทผู้ประกอบการ — เตือนวันเดียวเมื่อเหลือ N วันก่อนกำหนดกระดาษ
    //   (N = กฎ ANNUAL_FILING_REMIND_DAYS ของตาราง · ปฏิทินตัวเดียวกับหน้าจอ/REST — tax-calendar.taxCalendarFrom) ◂
    {
      const cal = taxCalendarFrom(await loadBookLegal({ tenantId, systemId }), { today, vatRegistered: bookRow?.vatRegistered ?? true, fiscalStartMonth: bookRow?.fiscalYearStartMonth ?? 1 });
      for (const i of cal.items) {
        if (i.cadence !== "ANNUAL" || !i.paper || i.paper.daysLeft !== cal.remindDays) continue;
        const w = calendarDueWarning(i);
        if (w) summary.TAX_CALENDAR_DUE += await notifyUsersOncePerDay(tenantId, to, REMINDER_TITLE.TAX_CALENDAR_DUE, `${w.messageTh} (เหลือ ${cal.remindDays} วัน)`, now);
      }
    }
    } catch (e) {
      // ร้านเดียวพังต้องไม่ทำให้สมุดเล่มถัดไปตกหล่น — ops WARN แล้วไปต่อ (ทางระบบเดียว = โยนต่อให้ผู้เรียกเห็น)
      if (opts) throw e;
      await logOps("WARN", "account-reminders", `เตือนงานค้างบัญชีล้ม (ระบบ ${systemId})`, {
        tenantId,
        detail: e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : String(e),
      }).catch(() => {});
    }
  }
  return summary;
}

/** ป้ายชนิดเอกสารฝั่งจ่ายที่ DOC_LABEL (ฝั่งขาย) ไม่มี — เขียนไว้ที่นี่กันวงกลม import กับ expense.ts */
function EXPENSE_DOC_LABEL_FALLBACK(dt: AccountDocType): string {
  const m: Partial<Record<AccountDocType, string>> = {
    PURCHASE: "บันทึกซื้อ",
    EXPENSE: "บันทึกค่าใช้จ่าย",
    ASSET_PURCHASE: "ซื้อสินทรัพย์",
    DEPOSIT_PAYMENT: "ใบจ่ายเงินมัดจำ",
    COMBINED_PAYMENT: "ใบรวมจ่าย",
    PURCHASE_TAX_INVOICE: "ใบกำกับภาษีซื้อ",
  };
  return m[dt] ?? dt;
}

// ─────────────────── D. เตือนชำระถึงลูกค้า (⋯ บนหน้าเอกสาร §5.3) ───────────────────

/** เอกสารที่กด "เตือนชำระ" ได้ (ต้องมียอดค้างของลูกค้าจริง) */
export const PAYMENT_REMINDER_TYPES: readonly AccountDocType[] = ["INVOICE", "BILLING_NOTE", "DEBIT_NOTE"];

/**
 * เหตุผลไทยที่ยังกด "เตือนชำระ" ไม่ได้ — คืน null = กดได้
 * ใช้ทั้งฝั่งจอ (ปิดปุ่มพร้อมบอกเหตุผล) และฝั่ง server (ตรวจซ้ำ ห้ามเชื่อจอ)
 */
export function paymentReminderBlockReason(doc: {
  docType: AccountDocType;
  status: AccountDocStatus;
  contactEmail: string | null;
}): string | null {
  if (!PAYMENT_REMINDER_TYPES.includes(doc.docType)) return "เอกสารชนิดนี้ไม่มีการเตือนชำระ";
  if (doc.status !== "AWAITING_PAYMENT" && doc.status !== "PARTIAL") return "เอกสารนี้ไม่มียอดค้างชำระ";
  if (!doc.contactEmail) return "ผู้ติดต่อยังไม่มีอีเมล — เพิ่มอีเมลในข้อมูลผู้ติดต่อก่อน";
  return null;
}

/**
 * ส่งอีเมลเตือนชำระถึงลูกค้า + บันทึก AuditLog
 * `origin` = โดเมนจริงของ request (มาจาก publicOrigin() ฝั่ง action) — ไม่ประกอบ URL เองในนี้
 */
export async function sendPaymentReminder(
  tenantId: string,
  systemId: string,
  docId: string,
  opts: { actorId?: string | null; origin: string },
): Promise<{ ok: true; email: string; link: string | null } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: {
      id: true,
      docType: true,
      docNo: true,
      status: true,
      dueDate: true,
      grandTotal: true,
      paidTotal: true,
      contactSnapshot: true,
      contact: { select: { name: true, email: true } },
    },
  });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  const snap = (doc.contactSnapshot as Record<string, unknown> | null) ?? null;
  const email = (doc.contact?.email ?? (typeof snap?.email === "string" ? snap.email : null) ?? "").trim() || null;
  const block = paymentReminderBlockReason({ docType: doc.docType, status: doc.status, contactEmail: email });
  if (block) return { ok: false, reason: block };

  const settings = await getSettings(tenantId, systemId);
  const remain = Math.max(0, doc.grandTotal - doc.paidTotal);
  const label = DOC_LABEL[doc.docType] ?? doc.docType;
  const due = doc.dueDate ? utcDay(doc.dueDate).toISOString().slice(0, 10) : "—";

  // ลิงก์สาธารณะมีเฉพาะชนิดที่ระบบรองรับ (IV/RE/DP) — BN/DN ส่งเนื้อความอย่างเดียว ไม่ทำลิงก์ปลอม
  let link: string | null = null;
  const linkRes = await ensurePublicTaxInvoiceLink(tenantId, systemId, doc.id);
  if (linkRes.ok) link = `${opts.origin.replace(/\/$/, "")}/r/${linkRes.token}`;

  const who = doc.contact?.name ?? (typeof snap?.name === "string" ? snap.name : "") ?? "";
  const org = settings.orgName || "";
  const subject = `แจ้งเตือนการชำระเงิน ${label} ${doc.docNo ?? ""}`.trim();
  const text = [
    `เรียน ${who}`.trim(),
    "",
    `${label}เลขที่ ${doc.docNo ?? "-"} มียอดค้างชำระ ฿${baht(remain)}`,
    `กำหนดชำระ: ${due}`,
    link ? `ดูเอกสาร: ${link}` : "",
    "",
    `หากชำระเรียบร้อยแล้ว ขออภัยในความไม่สะดวก`,
    org ? `— ${org}` : "",
  ]
    .filter((l) => l !== "")
    .join("\n");

  // 🔴 import แบบ dynamic โดยเจตนา: `@/lib/core/email` → `@/lib/env` ซึ่ง `schema.parse(process.env)`
  //    **ตอนโหลดโมดูล** ⇒ ถ้า import ที่หัวไฟล์ ทุกคนที่ import service.ts (รวมทะเบียน tool ของ AI ที่
  //    fitness F10 เรียก) จะพังทันทีในเชลล์ที่ไม่มี DATABASE_URL/SESSION_SECRET เช่น pre-commit hook และ CI
  //    (เจอจริงตอน WO 1.9 — fitness F10.1 แดงเพราะเหตุนี้) · โหลดตอนจะส่งจริงเท่านั้น
  // ACC T6.1 (เลน 2) ▸ ผ่านช่องทางเดียวกับการส่งเอกสาร (นอก production = จับไว้ ไม่ยิงจริง · production ไม่มีช่องทาง = แจ้งเหตุผล) + บันทึกการส่ง ◂
  const { docMailTransport } = await import("./doc-send-transport");
  const mailT = docMailTransport();
  const sendRow = await prisma.accountDocSend.create({ data: { tenantId, systemId, documentId: doc.id, channel: "EMAIL", purpose: "REMINDER", recipient: email as string, subject, body: text, link, status: "QUEUED", transport: mailT.name, createdById: opts.actorId ?? null } });
  const sent = await mailT.send({ to: email as string, subject, text });
  await prisma.accountDocSend.update({ where: { id: sendRow.id }, data: sent.ok ? { status: "SENT", providerId: sent.providerId, sentAt: new Date() } : { status: "FAILED", error: sent.error.slice(0, 500) } });
  if (!sent.ok) return { ok: false, reason: sent.error };
  await writeAudit({
    tenantId,
    actorId: opts.actorId ?? null,
    action: "account.doc.remind",
    targetType: "AccountDocument",
    targetId: doc.id,
    after: { docNo: doc.docNo, remain, hasLink: !!link },
  });
  return { ok: true, email: email as string, link };
}

// ─────────────────── E. "งานที่รอคุณ" (§4 บล็อก 7 — WO 2.1 เอาไปวาด) ───────────────────

export type PendingTasks = {
  /** ใบเสนอราคาที่ส่งไปแล้วลูกค้ายังไม่ตอบ */
  quotationAwaitingAccept: number;
  /** ใบสั่งซื้อ/ใบสั่งซื้อสินทรัพย์ ที่รออนุมัติ */
  poAwaitingApproval: number;
  /** ใบมัดจำ (รับ+จ่าย) ที่ยังไม่ถูกหักเข้าเอกสารจริง */
  depositAwaitingDeduct: number;
  /** รายการบัญชีที่ระบบตั้งธงให้คนตรวจ (บัญชีพัก 9999 ฯลฯ) */
  needsReview: number;
  /** ใบกำกับภาษีซื้อที่ยังรอรับตัวจริง */
  purchaseTaxAwaiting: number;
  /** ร่างที่เอกสารประจำสร้างไว้ รอคนตรวจ/อนุมัติ */
  recurringDraftsAwaiting: number;
  /** ผลรวมทุกช่อง — ใช้เป็นตัวเลขบนหัวการ์ด */
  total: number;
};

/** ตัวเลขทั้งหมดของการ์ด "งานที่รอคุณ" — 1 ฟังก์ชัน 1 คิวรีชุด (หน้าหลักเรียกครั้งเดียว) */
export async function pendingTasks(tenantId: string, systemId: string): Promise<PendingTasks> {
  const [
    quotationAwaitingAccept,
    poAwaitingApproval,
    depositAwaitingDeduct,
    needsReview,
    purchaseTaxAwaiting,
    recurringDraftsAwaiting,
  ] = await Promise.all([
    prisma.accountDocument.count({
      where: { tenantId, systemId, docType: "QUOTATION", status: "AWAITING_ACCEPT" },
    }),
    prisma.accountDocument.count({
      where: {
        tenantId,
        systemId,
        docType: { in: ["PURCHASE_ORDER", "ASSET_PURCHASE_ORDER"] },
        status: "AWAITING_APPROVAL",
      },
    }),
    prisma.accountDocument.count({
      where: {
        tenantId,
        systemId,
        docType: { in: ["DEPOSIT_RECEIPT", "DEPOSIT_PAYMENT"] },
        status: "AWAITING_DEDUCT",
      },
    }),
    prisma.accountJournalEntry.count({ where: { tenantId, systemId, needsReview: true } }),
    prisma.accountDocument.count({
      where: { tenantId, systemId, docType: "PURCHASE_TAX_INVOICE", status: "AWAITING_RECEIVE" },
    }),
    prisma.accountDocument.count({
      where: { tenantId, systemId, source: "RECURRING", status: "DRAFT" },
    }),
  ]);
  const total =
    quotationAwaitingAccept +
    poAwaitingApproval +
    depositAwaitingDeduct +
    needsReview +
    purchaseTaxAwaiting +
    recurringDraftsAwaiting;
  return {
    quotationAwaitingAccept,
    poAwaitingApproval,
    depositAwaitingDeduct,
    needsReview,
    purchaseTaxAwaiting,
    recurringDraftsAwaiting,
    total,
  };
}

// ═══════════════════════════════════════════════════════════════
// WO 8.2 (§9.3) — รายงานทางอีเมล สรุปรายวัน/รายสัปดาห์
// อยู่ในไฟล์นี้ (ไม่แยกไฟล์ใหม่) เพราะต้องใช้ prisma กวาดข้ามร้าน และ fitness F5.1
// ตรึงจำนวนไฟล์ในโมดูลที่ import prisma ไว้ — ตัวประกอบข้อความอยู่ใน `email-report.ts` ที่บริสุทธิ์
// ═══════════════════════════════════════════════════════════════

export type EmailReportResult = { systems: number; sent: number; skipped: number; failed: number };

/**
 * ส่งรายงานทางอีเมลของทุกร้านที่เปิดไว้ (เรียกจาก cron — `acc-v2-cron-recurring.mts email-reports`)
 * · ร้านที่ยังไม่ได้เปิด / ไม่มีผู้รับ → ข้าม
 * · ส่งไปแล้วในงวดนี้ → ข้าม (idempotent)
 * · ส่งเมลล้ม 1 ร้าน ไม่ล้มทั้งรอบ
 */
export async function runAccountEmailReports(now: Date = new Date()): Promise<EmailReportResult> {
  const rows = await prisma.accountSettings.findMany({
    where: { OR: [{ emailReportDaily: true }, { emailReportWeekly: true }] },
    select: { tenantId: true, systemId: true, orgName: true, ...POLICY_SELECT },
  });

  const out: EmailReportResult = { systems: rows.length, sent: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    const ctx = { tenantId: row.tenantId, systemId: row.systemId };
    const policy = parsePolicy(row as unknown as PolicyRow, await vatRateBpAt(ctx, now));
    if (policy.emailReportRecipients.length === 0) {
      out.skipped += 1;
      continue;
    }
    for (const kind of reportKindsDue(policy, now)) {
      const key = reportIdempotencyKey(row.systemId, kind, now);
      const already = await prisma.appNotification.count({
        where: { tenantId: row.tenantId, title: REPORT_MARKER_TITLE, body: { contains: key } },
      });
      if (already > 0) {
        out.skipped += 1;
        continue;
      }
      // WO 9.2 ข้อ 11 — ชั้นที่ 2 ต่อจาก idempotencyKey: ถ้าวันหนึ่งมีใครเรียกตัวนี้นอก cron
      //   (หรือ cron เด้งซ้ำ) กล่องจดหมายของเจ้าของร้านต้องไม่โดนถล่ม
      const rate = await accountRateGuard("emailReport", row.systemId, now.getTime());
      if (!rate.ok) {
        out.skipped += 1;
        continue;
      }
      try {
        const { dashboardSnapshot } = await import("./dashboard");
        const { sendEmail } = await import("@/lib/core/email");
        const snap = await dashboardSnapshot(ctx, { now });
        const { subject, text } = composeAccountReport({
          orgName: row.orgName || "กิจการของคุณ",
          kind,
          now,
          kpi: snap.kpi,
          pending: {
            quotationAwaitingAccept: snap.pending.quotationAwaitingAccept,
            poAwaitingApproval: snap.pending.poAwaitingApproval,
            needsReview: snap.pending.needsReview,
            total: snap.pending.total,
          },
          fiscalYearLabel: fiscalYearOf(now, policy.fiscalYearStartMonth).label,
        });
        for (const to of policy.emailReportRecipients) await sendEmail(to, subject, text);
        // 🔴 ประทับ "ส่งแล้ว" หลังส่งจริงเท่านั้น — ล้มกลางทางแล้วรอบหน้าต้องส่งใหม่ได้
        await prisma.appNotification.create({
          data: {
            tenantId: row.tenantId,
            title: REPORT_MARKER_TITLE,
            body: `${key} · ${policy.emailReportRecipients.length} ผู้รับ`,
          },
        });
        out.sent += 1;
      } catch {
        out.failed += 1;
      }
    }
  }
  return out;
}


// ═══════════════════ POS P3.6 ▸ วางบิล (เครดิตเทอม) ของบิล POS — ชั้นเอกสาร + ตัวอ่านของ facade (R7 · มติ 3 4 · CD-9) ═══════════════════
// 🔴 โค้ดของเลนบัญชีที่เลน POS เขียน (บล็อกเพิ่มล้วน · owner line OP §แจ้งเจ้าของโมดูล ACCOUNT) — facade index.ts ห้ามแตะ prisma (F5) จึงอยู่ที่นี่
// 🔴 เอกสาร = INVOICE (ใบแจ้งหนี้) AWAITING_PAYMENT 1 ใบต่อบิล (refType PosSale · refId = บิล) · **ไม่โพสต์ GL ที่ตัวเอกสาร** — Dr 1100/Cr รายได้+VAT
//    ลงที่ JV ของ POS (gl.postExternalSale คีย์ PosSale#<id>#PAID) เส้นเดียว · รับชำระทีหลัง = recordPayment เดิม (Dr เงิน / Cr 1100 ปิดหนี้)
//    ⇒ ไม่ผ่าน issueDocument/postDocument (นั่นคือ Dr 1100/Cr รายได้ซ้ำ) · ยกเลิก = voidDocument เดิม (ไม่มี JV ของตัวเอกสารให้กลับ · มีรับชำระ = ปฏิเสธ)
export const POS_CREDIT_DOC_TYPE: AccountDocType = "INVOICE";

/** ใบแจ้งหนี้ของบิลวางบิล — idempotent ต่อ (สมุด · INVOICE · PosSale · บิล) · ยอดเอกสาร = ยอดบิลเป๊ะ ไม่งั้นไม่สร้าง */
export async function upsertPosCreditInvoiceDocument(input: {
  tenantId: string;
  systemId: string;
  refSystemId: string;
  refId: string;
  occurredAt: Date;
  dueDate: Date;
  contactId: string;
  vatMode: AccountVatMode;
  vatRegistered: boolean;
  vatRateBp: number;
  grandTotalSatang: number;
  note?: string | null;
  lines: ExternalSaleDocLine[];
  buyer?: ExternalBuyerSnapshot;
  /** ACC T1.8b ▸ VAT ของใบ = VAT ของ JV (ถอดจากกลุ่มมาตรฐานของบิลผสม) — ไม่ส่ง = คิดจากบรรทัดแบบเดิม ◂ */
  vatSatang?: number;
}): Promise<{ ok: true; docId: string; created: boolean } | { ok: false; reason: string }> {
  const existing = await findDocByRef(input.systemId, POS_CREDIT_DOC_TYPE, EXTERNAL_SALE_REF_TYPE, input.refId);
  if (existing) return { ok: true, docId: existing.id, created: false };
  if (input.lines.length === 0) return { ok: false, reason: "บิลไม่มีรายการ — ไม่สร้างใบแจ้งหนี้" };
  const totals = computeTotals({
    lines: input.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount ?? 0, vatRateBp: l.vatRateBp ?? undefined })),
    vatMode: input.vatMode,
    vatRegistered: input.vatRegistered,
    vatRateBp: input.vatRateBp,
  });
  if (totals.grandTotal !== input.grandTotalSatang)
    return { ok: false, reason: `ยอดรวมของบรรทัด (${totals.grandTotal}) ไม่เท่ากับยอดบิล (${input.grandTotalSatang}) — ไม่สร้างใบแจ้งหนี้ของบิลวางบิล` };
  // ACC T1.8b ▸ บิลผสม: VAT ใบ = VAT ของ JV (สูตรเดียวกับ ABB ของ T1.8) ◂
  const v18 = input.vatSatang;
  if (input.vatMode === "INCLUDE" && input.vatRegistered && typeof v18 === "number" && Number.isInteger(v18) && v18 >= 0 && v18 <= totals.grandTotal) {
    totals.subTotal = totals.grandTotal - v18;
    totals.vatAmount = v18;
  }
  const contact = await prisma.accountContact.findFirst({
    where: { id: input.contactId, systemId: input.systemId },
    select: { name: true, taxId: true, legalType: true, branchCode: true, branchName: true, address: true, phone: true, email: true },
  });
  try {
    const doc = await prisma.$transaction(async (tx) => {
      // ล็อกต่อ (สมุด · บิล) ก่อนตรวจซ้ำ — สองคิวพร้อมกันได้ใบแจ้งหนี้ใบเดียว (ไม่มี unique ของเอกสารต่อ ref ให้พึ่ง)
      await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${`acc:pos-credit-invoice:${input.systemId}:${input.refId}`}))) l`;
      const again = await tx.accountDocument.findFirst({ where: { systemId: input.systemId, docType: POS_CREDIT_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId: input.refId }, select: { id: true } });
      if (again) return { id: again.id, created: false };
      const docNo = await nextDocNo(tx, input.tenantId, input.systemId, POS_CREDIT_DOC_TYPE, input.occurredAt);
      const created = await tx.accountDocument.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          docType: POS_CREDIT_DOC_TYPE,
          docNo,
          status: "AWAITING_PAYMENT", // วางบิล = ยังไม่รับเงิน
          direction: "OUT",
          issueDate: input.occurredAt,
          dueDate: input.dueDate,
          contactId: input.contactId,
          contactSnapshot: input.buyer ? buyerContactSnapshot(contact, input.buyer) : (contact ?? undefined),
          vatMode: input.vatMode,
          vatTiming: "ON_ISSUE", // ขายสินค้า: จุดความรับผิด = ส่งมอบ (มติ 4 · W16) — VAT ลงที่ JV ของ POS ตอนขาย
          taxPointBasis: "ON_ISSUE",
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
          paidTotal: 0,
          source: "POS",
          refSystemId: input.refSystemId,
          refType: EXTERNAL_SALE_REF_TYPE,
          refId: input.refId,
          note: input.note ?? null,
          lines: {
            create: input.lines.map((l, i) => ({
              tenantId: input.tenantId,
              systemId: input.systemId,
              sortOrder: i,
              description: l.description,
              qty: l.qty,
              unitName: l.unitName ?? null,
              unitPrice: l.unitPrice,
              discount: l.discount ?? 0,
              vatRateBp: l.vatRateBp ?? input.vatRateBp,
              amount: lineAmount({ description: l.description, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount ?? 0 }),
              productId: l.productId ?? null,
              ...(l.accountId ? { accountId: l.accountId } : {}), // ACC T1.8b ◂
            })),
          },
        },
        select: { id: true },
      });
      return { id: created.id, created: true };
    });
    return { ok: true, docId: doc.id, created: doc.created };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "สร้างใบแจ้งหนี้ของบิลวางบิลไม่สำเร็จ") };
  }
}

/** ใบแจ้งหนี้ (ยังไม่ CANCELLED) ของบิลวางบิล — id/เลข/ผู้ติดต่อ · null = ไม่มี */
export async function findPosCreditInvoice(systemId: string, refId: string): Promise<{ id: string; docNo: string | null; contactId: string | null } | null> {
  return prisma.accountDocument.findFirst({
    where: { systemId, docType: POS_CREDIT_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId, status: { not: "CANCELLED" } },
    select: { id: true, docNo: true, contactId: true },
  });
}

/**
 * fix2 H2: ที่ว่างให้คืนแบบ "วางบิล" ของบิลหนึ่ง — ล็อกใบแจ้งหนี้ (FOR UPDATE ใน tx ของผู้เรียก) แล้วคิด ค้าง = grand − paid − ใบลดหนี้ที่มีผลของครอบครัว ·
 *   docRefundIds = ใบคืน (refundRefIds) ที่มีเอกสารแล้ว ⇒ ฝั่ง POS หักใบคืนที่ยังไม่ถูกระบายเอง · ไม่มีใบแจ้งหนี้ = null
 */
export async function posCreditRefundRoomInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, refId: string, refundRefIds: readonly string[]): Promise<{ remainingSatang: number; docRefundIds: string[] } | null> {
  const doc = await tx.accountDocument.findFirst({ where: { tenantId, systemId, docType: POS_CREDIT_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId, status: { not: "CANCELLED" } }, select: { id: true } });
  if (!doc) return null;
  await lockDocumentRow(tx, tenantId, systemId, doc.id);
  const row = await tx.accountDocument.findUnique({ where: { id: doc.id }, select: { grandTotal: true, paidTotal: true, status: true } });
  if (!row) return null;
  const credit = (await familyCreditByInvoice(tx, systemId, [doc.id])).get(doc.id) ?? 0;
  const ids = [...new Set(refundRefIds.filter(Boolean))];
  const withDoc = ids.length ? await tx.accountDocument.findMany({ where: { tenantId, systemId, refType: EXTERNAL_SALE_REF_TYPE, refId: { in: ids } }, select: { refId: true } }) : [];
  const remainingSatang = row.status === "VOIDED" ? 0 : Math.max(0, row.grandTotal - row.paidTotal - credit);
  return { remainingSatang, docRefundIds: [...new Set(withDoc.map((d) => d.refId!).filter(Boolean))] };
}

/** fix2 H3: ใบแจ้งหนี้ของบิลวางบิล (ทุกสถานะยกเว้น CANCELLED) + สถานะ — void ของ POS ใช้ตรวจว่ายกเลิกใบได้จริงไหม */
export async function posCreditInvoiceState(systemId: string, refId: string): Promise<{ id: string; status: string } | null> {
  return prisma.accountDocument.findFirst({
    where: { systemId, docType: POS_CREDIT_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId, status: { not: "CANCELLED" } },
    select: { id: true, status: true },
  });
}

/** เทอมของผู้ติดต่อสมุด (ตาม partyId · ผู้ติดต่อเก่าสุดที่ยังไม่เก็บ) + ค่าปริยายของสมุด — 0 ของผู้ติดต่อ = "ไม่ตั้ง" (CD-3) */
export async function posCreditTermsOfParty(tenantId: string, systemId: string, partyId: string): Promise<{ contactTermDays: number | null; defaultDueDays: number }> {
  const [c, s] = await Promise.all([
    prisma.accountContact.findFirst({ where: { systemId, archivedAt: null, partyId }, orderBy: { createdAt: "asc" }, select: { creditTermDays: true } }),
    getSettings(tenantId, systemId),
  ]);
  const t = c?.creditTermDays;
  return { contactTermDays: typeof t === "number" && Number.isInteger(t) && t > 0 ? t : null, defaultDueDays: s.defaultDueDays };
}

/**
 * CD-9 — ภาพหนี้ของ Party หนึ่งในสมุดเล่มนี้ (คำสั่งเดียว = ภาพเดียว · อ่านอย่างเดียว · ใช้ client ของผู้เรียกได้ — createSale ถือล็อกวงเงินอยู่):
 *   open = เอกสารขาออกที่ยังค้าง (AWAITING_PAYMENT/PARTIAL · ไม่ยกเลิก) ของผู้ติดต่อทุกรายที่ผูก partyId นี้ — ค้าง = grand − paid − ใบลดหนี้ที่มีผลของครอบครัว
 *   docRefIds = บิล POS (จาก saleRefIds) ที่มีเอกสารของบิลแล้ว (ชนิดใดก็ได้ · สถานะใดก็ได้) ⇒ ฝั่ง POS นับบิลที่ "ยังไม่มีเอกสาร" เพิ่มเอง (outbox lag)
 */
export async function posCreditOpenDocs(
  systemId: string,
  partyId: string,
  saleRefIds: readonly string[],
  client?: Prisma.TransactionClient,
): Promise<{ open: { docId: string; refType: string | null; refId: string | null; outstandingSatang: number }[]; docRefIds: string[] }> {
  const db = client ?? (prisma as unknown as Prisma.TransactionClient);
  const contacts = (await db.accountContact.findMany({ where: { systemId, partyId }, select: { id: true } })).map((c) => c.id);
  const ids = [...new Set(saleRefIds.filter(Boolean))];
  const or: Prisma.AccountDocumentWhereInput[] = [];
  if (contacts.length) or.push({ contactId: { in: contacts }, direction: "OUT", status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, voidedAt: null });
  if (ids.length) or.push({ refType: EXTERNAL_SALE_REF_TYPE, refId: { in: ids } });
  if (!or.length) return { open: [], docRefIds: [] };
  const rows = await db.accountDocument.findMany({
    where: { systemId, OR: or },
    select: { id: true, docType: true, contactId: true, direction: true, status: true, voidedAt: true, refType: true, refId: true, grandTotal: true, paidTotal: true },
  });
  // CD-P36-F1 (a): ใบแจ้งหนี้ของบิลใน saleRefIds = ค้างของบริษัทนี้ "ไม่ว่าผูกผู้ติดต่อใด" (ใบที่เคยผูกผิดคนก่อนแก้ ก็ยังถูกนับ — วงเงินไม่รั่ว)
  const refMatched = (d: (typeof rows)[number]) => d.docType === POS_CREDIT_DOC_TYPE && d.refType === EXTERNAL_SALE_REF_TYPE && !!d.refId && ids.includes(d.refId);
  const isOpen = (d: (typeof rows)[number]) => ((!!d.contactId && contacts.includes(d.contactId)) || refMatched(d)) && d.direction === "OUT" && (d.status === "AWAITING_PAYMENT" || d.status === "PARTIAL") && !d.voidedAt;
  const openRows = rows.filter(isOpen);
  const credit = await familyCreditByInvoice(db, systemId, openRows.map((d) => d.id));
  return {
    open: openRows.map((d) => ({ docId: d.id, refType: d.refType, refId: d.refId, outstandingSatang: Math.max(0, d.grandTotal - d.paidTotal - (credit.get(d.id) ?? 0)) })),
    docRefIds: [...new Set(rows.filter((d) => d.refType === EXTERNAL_SALE_REF_TYPE && d.refId && ids.includes(d.refId)).map((d) => d.refId!))],
  };
}

/** R8 — ล็อกใบแจ้งหนี้ของบิล (FOR UPDATE ใน tx ของผู้เรียก) แล้วตอบว่ามีรับชำระที่ยังมีผลไหม · ไม่มีใบ = false */
export async function posCreditInvoicePaidInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, refId: string): Promise<boolean> {
  const doc = await tx.accountDocument.findFirst({ where: { tenantId, systemId, docType: POS_CREDIT_DOC_TYPE, refType: EXTERNAL_SALE_REF_TYPE, refId, status: { not: "CANCELLED" } }, select: { id: true } });
  if (!doc) return false;
  await lockDocumentRow(tx, tenantId, systemId, doc.id);
  const live = await tx.accountDocumentPayment.count({ where: { documentId: doc.id, voidedAt: null } });
  return live > 0;
}

/**
 * R9 — อายุหนี้ต่อ Party (รายงาน "credit" ของ POS · อ่านอย่างเดียว) — สูตรเดียวกับ agingReport (OUT · AWAITING_PAYMENT/PARTIAL · ไม่ยกเลิก ·
 *   ค้าง = grand − paid − ใบลดหนี้ที่มีผลของครอบครัว · เลยกำหนด = floor((asOf − due)/วัน) > 0 · due = dueDate ?? issueDate) ·
 *   ผลต่อ partyId: ค้าง · เลยกำหนด · ครบกำหนดเก่าสุดของเอกสารที่ยังค้าง (วันไทย YYYY-MM-DD) · ชื่อผู้ติดต่อในสมุด (ชื่อบริษัท)
 */
export async function posCreditAgingByParty(
  systemId: string,
  partyIds: readonly string[],
  asOf: Date,
): Promise<Map<string, { outstandingSatang: number; overdueSatang: number; oldestDueDate: string | null; contactName: string | null }>> {
  const out = new Map<string, { outstandingSatang: number; overdueSatang: number; oldestDueDate: string | null; contactName: string | null }>();
  const ids = [...new Set(partyIds.filter(Boolean))];
  if (!ids.length) return out;
  const contacts = await prisma.accountContact.findMany({ where: { systemId, partyId: { in: ids } }, select: { id: true, partyId: true, name: true }, orderBy: { createdAt: "asc" } });
  if (!contacts.length) return out;
  const partyOf = new Map(contacts.map((c) => [c.id, c.partyId!]));
  for (const c of contacts) if (c.partyId && !out.has(c.partyId)) out.set(c.partyId, { outstandingSatang: 0, overdueSatang: 0, oldestDueDate: null, contactName: c.name ?? null });
  const docs = await prisma.accountDocument.findMany({
    where: { systemId, direction: "OUT", status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, voidedAt: null, contactId: { in: contacts.map((c) => c.id) } },
    select: { id: true, contactId: true, grandTotal: true, paidTotal: true, dueDate: true, issueDate: true },
  });
  const credit = await familyCreditByInvoice(prisma as unknown as Prisma.TransactionClient, systemId, docs.map((d) => d.id));
  const DAY = 86_400_000;
  for (const d of docs) {
    const left = d.grandTotal - d.paidTotal - (credit.get(d.id) ?? 0);
    if (left <= 0 || !d.contactId) continue;
    const row = out.get(partyOf.get(d.contactId) ?? "");
    if (!row) continue;
    const due = d.dueDate ?? d.issueDate;
    row.outstandingSatang += left;
    if (Math.floor((asOf.getTime() - due.getTime()) / DAY) > 0) row.overdueSatang += left;
    const ymd = new Date(due.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    if (!row.oldestDueDate || ymd < row.oldestDueDate) row.oldestDueDate = ymd;
  }
  return out;
}
// ◂ POS P3.6

// ═══════════════════ SVC D.2 ▸ หอพัก — ชั้นเอกสาร/ธุรกรรมของ facade หอ (เพิ่มล้วน · ผู้เรียก = account/index.ts เท่านั้น) ═══════════════════
// 🔴 ความเป็นเจ้าของเอกสาร (ใบสั่ง D.2 §2) = tenantId ตรง + systemId = สมุดที่ผูกหน่วย + source DORM + refSystemId = unitId — ไม่ตรง = NOT_FOUND (ไม่บอกว่ามีอยู่)
// 🔴 กันซ้ำ/พร้อมกันที่ฐานข้อมูลเสมอ (ไม่มี raw SQL ใหม่ในโค้ดบัญชี — กติกา baseline qc-acc-v2-security S9):
//    ① row lock แถว Tenant (คีย์กันซ้ำเป็น "ต่อร้าน" ⇒ คีย์เดียวกันข้ามหน่วย/ข้ามสมุด/ข้ามฟังก์ชันเรียงคิวกันจริง — F1)
//    ② row lock แถวลิงก์ของหน่วย (ลิงก์ถูกตัดระหว่างทาง ⇒ NOT_LINKED)
//    ③ แถวเอกสาร (lockDocumentRow เดิม · เรียง id) → หัวกลุ่ม → ตัวนับเลข (finalizeDocNos ท้ายสุด)
//    ทุกธุรกรรมของหอจับ ①② เป็นคำสั่งแรก แล้วอ่านซ้ำหลังได้ล็อก (READ COMMITTED) · ทางอื่นของระบบไม่เขียนแถว Tenant/ลิงก์ระหว่างถือล็อกเอกสาร ⇒ ไม่มีวงรอ
//    unique ของฐาน (AccountJournalEntry (tenantId, idempotencyKey) · AccountDocumentPayment.idempotencyKey) = ตาข่ายชั้นสุดท้าย (P2002 ⇒ IDEMPOTENCY_CONFLICT)
// 🔴 คีย์กันซ้ำ 1 ตัว = รายการเงิน 1 ชนิดของร้าน: รับชำระ (แถว `dorm-pay:<t>:<k>` + JV ส่วนเกิน `DormPaymentExcess#<k>#…`) · รับประกัน (`…#RECEIVE:<k>`) ·
//    ปิดประกัน (`…#SETTLE:<k>` + แถว `dorm-settle:<t>:<k>:<doc>`) — ใช้ข้ามชนิด ⇒ IDEMPOTENCY_CONFLICT
// 🔴 ในธุรกรรมใช้ `tx` อย่างเดียว (ไม่เปิด connection ใหม่) · ปฏิเสธ = { ok:false, code, reason ไทย } ไม่ throw ออกนอก · เงินสตางค์จำนวนเต็มทุกตัว

export type DormReject = { ok: false; code: string; reason: string };
const dormReject = (code: string, reason: string): DormReject => ({ ok: false, code, reason });
const DORM_TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
/** ชนิดเอกสารของหอที่รับชำระ/หักประกันได้ (F5: ใบเพิ่มหนี้ด้วย) และสถานะที่ถือว่า "ออกแล้วยังมีผล" */
const DORM_PAYABLE_TYPES: AccountDocType[] = ["INVOICE", "DEBIT_NOTE"];
const DORM_LIVE_STATUS: Partial<Record<AccountDocType, readonly AccountDocStatus[]>> = {
  INVOICE: ["AWAITING_PAYMENT", "PARTIAL", "PAID"],
  DEBIT_NOTE: ["ISSUED", "AWAITING_PAYMENT", "PARTIAL", "PAID"],
};
const dormLive = (d: { docType: AccountDocType; status: AccountDocStatus }) => (DORM_LIVE_STATUS[d.docType] ?? []).includes(d.status);

class DormTxReject extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

function dormFromError(e: unknown, fallback: string): DormReject {
  if (dormIsBusyError(e)) return dormReject("BUSY", "ระบบบัญชีกำลังทำรายการอื่นของร้านอยู่ — ลองใหม่อีกครั้ง"); // SVC D.10 ▸ deadlock/รอคิวเกินเวลา = ลองใหม่ได้ (ยังไม่มีอะไรถูกบันทึก) ◂
  if (e instanceof DormTxReject || e instanceof DormGlReject) return dormReject(e.code, e.message);
  // ตาข่ายชั้นสุดท้าย: unique ของฐาน (คีย์กันซ้ำของแถวรับชำระ / ใบสำคัญ) ชน = คีย์เดียวกันถูกใช้พร้อมกันกับรายการอื่น
  if (e && typeof e === "object" && (e as { code?: unknown }).code === "P2002")
    return dormReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้ถูกใช้กับรายการอื่นพร้อมกัน — ไม่บันทึกซ้ำ ตรวจรายการแล้วลองใหม่");
  const msg = e instanceof Error ? e.message : "";
  // ด่านเพดานใบลดหนี้ของ issueDocument (เผื่อ 1 สตางค์) — แปลงเป็นโค้ดของ facade (ใบสั่ง D.2 §3.3)
  if (msg.startsWith("ยอดใบลดหนี้เกินยอดคงเหลือ")) return dormReject("EXCEEDS_REMAINING", safeReason(e, fallback));
  return dormReject("ACCOUNT_REJECTED", safeReason(e, fallback));
}

const DORM_NOT_LINKED_MSG = "หอนี้ยังไม่ได้เชื่อมระบบบัญชี (หรือเพิ่งถูกตัดการเชื่อม) — เชื่อมสมุดบัญชีให้หอก่อน แล้วลองใหม่";
/**
 * ล็อกของธุรกรรมเงินหอ ① แถว Tenant ② แถวลิงก์ของหน่วย (UPDATE จับ row lock ถึงจบธุรกรรม) — **คำสั่งแรกของทุกธุรกรรมเงินของหอ**
 *   ผลข้างเคียงเดียว = updatedAt ของแถว Tenant/ลิงก์ขยับ (หนี้ในใบ: ล็อกขยับ updatedAt) · ทั้งร้านเรียงคิวธุรกรรมเงินของหอ (ปริมาณหอรับได้)
 */
async function dormLockScope(tx: Prisma.TransactionClient, tenantId: string, systemId: string, unitId: string): Promise<void> {
  const t = await tx.tenant.updateMany({ where: { id: tenantId }, data: { updatedAt: new Date() } });
  if (t.count !== 1) throw new DormTxReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
  const r = await tx.accountSystemLink.updateMany({
    where: { tenantId, systemId, linkedKind: "BUSINESS", linkedId: unitId, archivedAt: null, enabled: true },
    data: { enabled: true },
  });
  if (r.count !== 1) throw new DormTxReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
}

/** สมุดบัญชีทุกเล่มที่ผูกหน่วยนี้อยู่ (เปิดใช้ · ไม่ถูกเก็บ) — facade ปฏิเสธเมื่อ ≠ 1 (F4: ไม่สุ่มเลือก) */
export async function findAccountLinksFor(tenantId: string, linkedKind: AccountLinkedKind, linkedId: string): Promise<string[]> {
  const rows = await prisma.accountSystemLink.findMany({
    where: { tenantId, linkedKind, linkedId, archivedAt: null, enabled: true },
    select: { systemId: true },
    orderBy: { createdAt: "asc" },
  });
  return [...new Set(rows.map((r) => r.systemId))];
}

/** บัญชีเงิน (AccountFinance) ต้องเป็นของสมุดนี้ — ไม่ส่ง = ผ่าน */
async function dormFinanceOk(tenantId: string, systemId: string, financeAccountId: string | null | undefined): Promise<boolean> {
  if (!financeAccountId) return true;
  return !!(await prisma.accountFinance.findFirst({ where: { id: financeAccountId, tenantId, systemId }, select: { id: true } }));
}
const DORM_FINANCE_BAD = "บัญชีเงินที่เลือกไม่อยู่ในสมุดบัญชีของหอนี้ — เลือกบัญชีเงินใหม่";

const DORM_DOC_SELECT = {
  id: true, docType: true, status: true, docNo: true, source: true, refSystemId: true, sourceDocId: true, contactId: true,
  subTotal: true, vatAmount: true, grandTotal: true, paidTotal: true,
  vatRounding: true, // TAXOPT-REVIEW ข้อ 5 ◂
} as const;
type DormDocRow = {
  id: string; docType: AccountDocType; status: AccountDocStatus; docNo: string | null; source: AccountDocSource; refSystemId: string | null;
  sourceDocId: string | null; contactId: string | null; subTotal: number; vatAmount: number; grandTotal: number; paidTotal: number;
  vatRounding?: string | null; // TAXOPT-REVIEW ข้อ 5 ◂
};

/** เอกสารของหน่วยหอนี้ (§2) ชนิดที่กำหนด — ไม่ใช่ = ไม่มีในผล */
async function dormOwnedDocs(db: Prisma.TransactionClient, tenantId: string, systemId: string, unitId: string, ids: string[], docTypes: AccountDocType[]): Promise<DormDocRow[]> {
  if (ids.length === 0) return [];
  return db.accountDocument.findMany({
    where: { id: { in: ids }, tenantId, systemId, source: "DORM", refSystemId: unitId, docType: { in: docTypes } },
    select: DORM_DOC_SELECT,
  });
}
const prismaAsTx = () => prisma as unknown as Prisma.TransactionClient;
const DORM_NOT_FOUND = "ไม่พบเอกสารนี้ในบัญชีของหอนี้";
const DORM_NOT_PAYABLE_DRAFT = "เอกสารนี้ยังเป็นร่างหรือถูกยกเลิกแล้ว — ใช้ทำรายการนี้ไม่ได้";

/** คงค้างของเอกสาร = grand − paid − ใบลดหนี้ที่ยังมีผลของครอบครัว (ใบเพิ่มหนี้ไม่มีครอบครัวใบลดหนี้ ⇒ 0) */
async function dormOutstandingInTx(tx: Prisma.TransactionClient, systemId: string, d: { id: string; grandTotal: number; paidTotal: number }): Promise<number> {
  return Math.max(0, d.grandTotal - d.paidTotal - (await liveCreditTotalInTx(tx, systemId, d.id)));
}

/**
 * F5 ▸ ใบเพิ่มหนี้ของหอออกแล้วสถานะ ISSUED (ของเดิม) ซึ่ง recordPaymentInTx ไม่รับ ⇒ ก่อนรับชำระ/หักประกันครั้งแรก เปลี่ยนเป็น "รอชำระ"
 *   (ใต้ล็อกแถวเอกสารของผู้เรียก · เฉพาะ DEBIT_NOTE source DORM · ทิศ GL ของเดิม: ตอนออก Dr 1100 / Cr รายได้+VAT · รับชำระ Dr เงิน / Cr 1100)
 */
async function dormMakeDebitNotePayableInTx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, d: DormDocRow): Promise<void> {
  if (d.docType === "DEBIT_NOTE" && d.status === "ISSUED")
    await tx.accountDocument.updateMany({ where: { id: d.id, tenantId, systemId, source: "DORM", docType: "DEBIT_NOTE", status: "ISSUED" }, data: { status: "AWAITING_PAYMENT" } });
}

// ── คีย์กันซ้ำระดับร้าน (อ่านใต้ล็อก Tenant เท่านั้น) ──
const dormPayKey = (tenantId: string, key: string) => `dorm-pay:${tenantId}:${key}`;
const dormSettlePayPrefix = (tenantId: string, key: string) => `dorm-settle:${tenantId}:${key}:`;
const depReceiveKey = (unitId: string, leaseId: string, key: string) => `${DORM_DEPOSIT_REF_TYPE}#${dormLeaseRef(unitId, leaseId)}#RECEIVE:${key}`;
const depSettleKey = (unitId: string, leaseId: string, key: string) => `${DORM_DEPOSIT_REF_TYPE}#${dormLeaseRef(unitId, leaseId)}#SETTLE:${key}`;
type DormKeyUse = {
  pay: { id: string; documentId: string; amount: number; systemId: string } | null;
  excess: { id: string; idempotencyKey: string | null; systemId: string; amount: number } | null;
  receive: { id: string; docNo: string; systemId: string; refId: string | null; amount: number } | null;
  settle: { id: string; systemId: string; refId: string | null; status: string; held: number } | null;
};
async function dormKeyUse(tx: Prisma.TransactionClient, tenantId: string, key: string): Promise<DormKeyUse> {
  const pay = await tx.accountDocumentPayment.findFirst({ where: { tenantId, idempotencyKey: dormPayKey(tenantId, key) }, select: { id: true, documentId: true, amount: true, systemId: true } });
  const ex = await tx.accountJournalEntry.findFirst({
    where: { tenantId, refType: DORM_EXCESS_REF_TYPE, refId: key, reversalOfId: null },
    select: { id: true, idempotencyKey: true, systemId: true, lines: { select: { debit: true } } },
  });
  const tails = [`#RECEIVE:${key}`, `#SETTLE:${key}`];
  const deps = await tx.accountJournalEntry.findMany({
    where: { tenantId, refType: DORM_DEPOSIT_REF_TYPE, reversalOfId: null, OR: tails.map((t) => ({ idempotencyKey: { endsWith: t } })) },
    select: { id: true, docNo: true, systemId: true, refId: true, status: true, idempotencyKey: true, lines: { select: { debit: true } } },
  });
  // ตรงตัวในโค้ด (กันอักขระ % _ ของ LIKE และคีย์ที่บังเอิญลงท้ายเหมือนกัน) — refId ของแถวรู้อยู่แล้ว
  const recv = deps.find((e) => e.idempotencyKey === `${DORM_DEPOSIT_REF_TYPE}#${e.refId}#RECEIVE:${key}`);
  const stl = deps.find((e) => e.idempotencyKey === `${DORM_DEPOSIT_REF_TYPE}#${e.refId}#SETTLE:${key}`);
  const sumDr = (ls: { debit: number }[]) => ls.reduce((s, l) => s + l.debit, 0);
  return {
    pay,
    excess: ex ? { id: ex.id, idempotencyKey: ex.idempotencyKey, systemId: ex.systemId, amount: sumDr(ex.lines) } : null,
    receive: recv ? { id: recv.id, docNo: recv.docNo, systemId: recv.systemId, refId: recv.refId, amount: sumDr(recv.lines) } : null,
    settle: stl ? { id: stl.id, systemId: stl.systemId, refId: stl.refId, status: stl.status, held: sumDr(stl.lines) } : null,
  };
}
const DORM_KEY_OTHER_KIND = "คีย์กันซ้ำนี้ถูกใช้กับรายการเงินชนิดอื่นของร้านแล้ว — ไม่บันทึกซ้ำ ใช้คีย์ใหม่";

export type DormDocResult = { ok: true; docId: string; created: boolean; docNo: string | null; status: string; subTotal: number; vatAmount: number; grandTotal: number };

/**
 * ใบแจ้งหนี้ / ใบลดหนี้ / ใบเพิ่มหนี้ของหอ — idempotent ต่อ (สมุด · ชนิด · refType · refId) · สร้าง + ออกเลข + ลง GL ในธุรกรรมเดียวใต้ล็อกร้าน+หน่วย
 *   ซ้ำ (ยอดเท่าเดิม) ⇒ ใบเดิม created:false · ซ้ำแต่ยอด/เจ้าของ/ต้นทางต่าง ⇒ IDEMPOTENCY_CONFLICT
 *   ใบลด/เพิ่มหนี้: ต้นทางถูกล็อกแล้วตรวจซ้ำว่ายังมีผล (F6 · กันยกเลิกพร้อมกัน) ⇒ ไม่ใช่ = NOT_PAYABLE
 *   ยอด = computeTotals ชุดเดียวกับ createDocument · ออก = issueDocumentInTx (ทุกด่านเดิม: เพดานใบลดหนี้ · สายอ้างอิง · ลงบัญชี · event)
 */
export async function dormUpsertDocument(input: {
  tenantId: string; systemId: string; unitId: string;
  docType: "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE";
  refType: string; refId: string;
  lines: LineInput[]; vatMode: AccountVatMode;
  issueDate: Date; dueDate: Date | null; draft: boolean;
  note: string | null; adjustReason: string | null; sourceDocId: string | null; createdById: string | null;
  /** เรียกเฉพาะเมื่อต้องสร้างใบใหม่ (นอกธุรกรรม) */
  resolveContactId: () => Promise<string | null>;
}): Promise<DormDocResult | DormReject> {
  const { tenantId, systemId, unitId, docType } = input;
  try {
    const settings = await getSettings(tenantId, systemId);
    const vatMode: AccountVatMode = !settings.vatRegistered ? "NONE" : input.vatMode;
    // TAXOPT-REVIEW ข้อ 5 (ตัดสิน) ▸ เอกสารที่ระบบหอสร้าง = ปัดต่อบรรทัดเสมอ (แบบ POS คงสูตรของตัวเอง) — บิลค่าเช่าที่ส่งผู้เช่า (`dorm/calc.ts computeBill`
    //   ภาษีต่อบรรทัด) กับใบแจ้งหนี้ในสมุดต้องตรงกันทุกสตางค์ไม่ว่าสมุดตั้งวิธีปัดแบบไหน · บอกไว้ในข้อความหน้าตั้งค่า ◂
    const vatRounding: VatRounding = "LINE";
    const totals = computeTotals({ lines: input.lines, vatMode, vatRegistered: settings.vatRegistered, vatRateBp: settings.vatRateBp, vatRounding });
    if (totals.grandTotal > 2_147_483_647)
      return dormReject("INVALID_LINE", "ยอดรวมของเอกสารสูงเกินกว่าที่ระบบเก็บได้ — แยกออกเป็นหลายใบ");
    const judge = (d: DormDocRow): DormDocResult | DormReject => {
      if (d.source !== "DORM" || d.refSystemId !== unitId || (input.sourceDocId ?? null) !== (d.sourceDocId ?? null))
        return dormReject("IDEMPOTENCY_CONFLICT", "เลขอ้างอิงนี้ถูกใช้กับเอกสารอื่นของสมุดบัญชีนี้แล้ว — ตรวจเลขอ้างอิงอีกครั้ง");
      // TAXOPT-REVIEW ข้อ 5 ▸ ยิงซ้ำเทียบด้วยวิธีปัดที่เก็บบนใบเดิม (ไม่ใช่ค่าปัจจุบันของสมุด) — เปลี่ยนวิธีปัดระหว่างการยิงซ้ำไม่ทำให้ "ยอดไม่ตรง" ◂
      const t0 = vatRoundingOf(d.vatRounding) === vatRounding ? totals : computeTotals({ lines: input.lines, vatMode, vatRegistered: settings.vatRegistered, vatRateBp: settings.vatRateBp, vatRounding: d.vatRounding });
      if (d.subTotal !== t0.subTotal || d.vatAmount !== t0.vatAmount || d.grandTotal !== t0.grandTotal)
        return dormReject("IDEMPOTENCY_CONFLICT", "เลขอ้างอิงนี้ออกเอกสารไปแล้วด้วยยอดอื่น — ยอดไม่ตรงกับเอกสารเดิม จึงไม่บันทึกซ้ำ");
      return { ok: true, docId: d.id, created: false, docNo: d.docNo, status: d.status, subTotal: d.subTotal, vatAmount: d.vatAmount, grandTotal: d.grandTotal };
    };
    const refWhere = { tenantId, systemId, docType, refType: input.refType, refId: input.refId };
    const fast = await prisma.accountDocument.findFirst({ where: refWhere, select: DORM_DOC_SELECT, orderBy: { createdAt: "asc" } });
    if (fast) return judge(fast);
    assertNotLockedWith(settings.policy.lockBeforeDate, input.issueDate);
    const contactId = await input.resolveContactId();
    return await prisma.$transaction(async (tx) => {
      await dormLockScope(tx, tenantId, systemId, unitId);
      const again = await tx.accountDocument.findFirst({ where: refWhere, select: DORM_DOC_SELECT, orderBy: { createdAt: "asc" } });
      if (again) return judge(again);
      if (input.sourceDocId) {
        // F6 ▸ ต้นทางต้องเป็นใบแจ้งหนี้ของหน่วยนี้ที่ยังมีผล — ล็อกแถวก่อนอ่าน (ยกเลิกต้นทางพร้อมกันรอเรา หรือเราเห็นว่าถูกยกเลิกแล้ว)
        await lockDocumentRow(tx, tenantId, systemId, input.sourceDocId);
        const [src] = await dormOwnedDocs(tx, tenantId, systemId, unitId, [input.sourceDocId], ["INVOICE"]);
        if (!src) throw new DormTxReject("NOT_FOUND", "ไม่พบใบแจ้งหนี้ต้นทางในบัญชีของหอนี้");
        if (!dormLive(src)) throw new DormTxReject("NOT_PAYABLE", "ใบแจ้งหนี้ต้นทางยังเป็นร่างหรือถูกยกเลิกแล้ว — ออกใบลด/เพิ่มหนี้ไม่ได้");
      }
      const doc = await tx.accountDocument.create({
        data: {
          tenantId, systemId, docType, status: "DRAFT", direction: "OUT",
          issueDate: input.issueDate, dueDate: input.dueDate, contactId,
          // SVC D.3 ▸ (§2.4) ใบแจ้งหนี้หอ = จุดรับรู้ตอนออกเสมอ (ใบกำกับเต็มรูปเฉพาะส่วน VAT ออกตอนส่งบิล) — กันใบกำกับ "ต่อการรับเงิน"
          //   ยอดเต็มงวดที่รวมค่าห้องยกเว้น VAT ของ recordPayment · ใบลด/เพิ่มหนี้คงตามสมุดเดิม ◂
          vatMode, vatTiming: docType === "INVOICE" ? "ON_ISSUE" : settings.taxPointBasis, taxPointBasis: docType === "INVOICE" ? "ON_ISSUE" : settings.taxPointBasis,
          discountAmount: 0, depositDeducted: 0,
          subTotal: totals.subTotal, vatAmount: totals.vatAmount, grandTotal: totals.grandTotal, vatRounding,
          note: input.note, adjustReason: input.adjustReason, sourceDocId: input.sourceDocId, createdById: input.createdById,
          source: "DORM", tags: [], refSystemId: unitId, refType: input.refType, refId: input.refId,
          lines: {
            create: input.lines.map((l, i) => ({
              tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName ?? null,
              unitPrice: l.unitPrice, discount: l.discount ?? 0, vatRateBp: l.vatRateBp ?? settings.vatRateBp, amount: lineAmount(l),
              productId: null, accountId: null,
            })),
          },
        },
        select: { id: true },
      });
      // ใบลด/เพิ่มหนี้: relation ADJUST แบบเดียวกับ createDocument (สร้างตั้งแต่ร่าง)
      if (input.sourceDocId && RELATION_FOR[docType] === "ADJUST")
        await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: input.sourceDocId, toId: doc.id, type: "ADJUST" } });
      if (!input.draft) await issueDocumentInTx(tx, tenantId, systemId, doc.id, settings);
      const row = await tx.accountDocument.findFirst({ where: { id: doc.id, tenantId, systemId }, select: DORM_DOC_SELECT });
      if (!row) throw new Error("ไม่พบเอกสารที่เพิ่งสร้าง");
      return { ok: true as const, docId: row.id, created: true, docNo: row.docNo, status: row.status, subTotal: row.subTotal, vatAmount: row.vatAmount, grandTotal: row.grandTotal };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ออกเอกสารของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/** ต้นทางของใบลด/เพิ่มหนี้ — ใบแจ้งหนี้ของหน่วยนี้ (ทุกสถานะ — ผู้เรียกตรวจสถานะเอง) · ไม่ใช่ = null (ผู้เรียกตอบ NOT_FOUND) */
export async function dormSourceInvoice(tenantId: string, systemId: string, unitId: string, docId: string): Promise<{ id: string; contactId: string | null; status: AccountDocStatus; live: boolean } | null> {
  const [d] = await dormOwnedDocs(prismaAsTx(), tenantId, systemId, unitId, [docId], ["INVOICE"]);
  return d ? { id: d.id, contactId: d.contactId, status: d.status, live: dormLive(d) } : null;
}

export type DormPaymentResult = { ok: true; duplicate: boolean; paymentId: string | null; appliedSatang: number; excessSatang: number; status: string; outstandingSatang: number };

/**
 * รับชำระใบแจ้งหนี้/ใบเพิ่มหนี้ของหอ (R0.6 carry) — คงค้าง = grand − paid − ใบลดหนี้ที่มีผลของครอบครัว · applied = min(amount, คงค้าง) ผ่าน recordPaymentInTx เดิม ·
 *   ส่วนเกิน ⇒ JV เดียว Dr เงิน / Cr 2110 · idempotent ต่อคีย์ภายในร้าน (ล็อกร้าน → หน่วย → แถวเอกสาร)
 */
export async function dormRecordPayment(input: {
  tenantId: string; systemId: string; unitId: string; docId: string; amountSatang: number; key: string;
  paidAt: Date; channel: DormMoneyChannel; financeAccountId: string | null; note: string | null; createdById: string | null;
}): Promise<DormPaymentResult | DormReject> {
  const { tenantId, systemId, unitId, docId, key } = input;
  try {
    if (!(await dormFinanceOk(tenantId, systemId, input.financeAccountId))) return dormReject("INVALID_INPUT", DORM_FINANCE_BAD);
    const [own] = await dormOwnedDocs(prismaAsTx(), tenantId, systemId, unitId, [docId], DORM_PAYABLE_TYPES);
    if (!own) return dormReject("NOT_FOUND", DORM_NOT_FOUND);
    const settings = await getSettings(tenantId, systemId);
    const excessKey = `${DORM_EXCESS_REF_TYPE}#${key}#DOC:${docId}`;
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await dormLockScope(tx, tenantId, systemId, unitId);
      // ── คีย์เดิม = ผลเดิม (รวมกรณีเดิมเป็นส่วนเกินล้วน) · คีย์เดิมแต่เอกสาร/ยอด/ชนิดรายการต่าง = ขัดกัน ──
      const use = await dormKeyUse(tx, tenantId, key);
      if (use.receive || use.settle) throw new DormTxReject("IDEMPOTENCY_CONFLICT", DORM_KEY_OTHER_KIND);
      if (use.pay || use.excess) {
        const total = (use.pay?.amount ?? 0) + (use.excess?.amount ?? 0);
        if ((use.pay && (use.pay.documentId !== docId || use.pay.systemId !== systemId)) || (use.excess && (use.excess.idempotencyKey !== excessKey || use.excess.systemId !== systemId)) || total !== input.amountSatang)
          throw new DormTxReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้ถูกใช้กับการรับเงินรายการอื่นแล้ว (เอกสารหรือยอดไม่ตรงกับครั้งก่อน) — ไม่บันทึกซ้ำ");
        const cur = await tx.accountDocument.findFirst({ where: { id: docId, tenantId, systemId }, select: { id: true, status: true, grandTotal: true, paidTotal: true } });
        return {
          ok: true as const, duplicate: true, paymentId: use.pay?.id ?? null, appliedSatang: use.pay?.amount ?? 0, excessSatang: use.excess?.amount ?? 0,
          status: cur?.status ?? own.status, outstandingSatang: cur ? await dormOutstandingInTx(tx, systemId, cur) : 0,
        };
      }
      // ── ล็อกแถวเอกสารก่อนอ่านยอด (ลำดับเดียวกับ recordPaymentInTx) ──
      await lockDocumentRow(tx, tenantId, systemId, docId);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, [docId]);
      const [doc] = await dormOwnedDocs(tx, tenantId, systemId, unitId, [docId], DORM_PAYABLE_TYPES);
      if (!doc) throw new DormTxReject("NOT_FOUND", DORM_NOT_FOUND);
      if (!dormLive(doc))
        throw new DormTxReject("NOT_PAYABLE", doc.status === "DRAFT" ? "เอกสารนี้ยังเป็นร่าง — ออกเอกสารก่อนจึงรับชำระได้" : "เอกสารนี้ถูกยกเลิกแล้ว — รับชำระไม่ได้");
      const remain = await dormOutstandingInTx(tx, systemId, doc);
      const applied = Math.min(input.amountSatang, remain);
      const excess = input.amountSatang - applied;
      let paymentId: string | null = null;
      if (applied > 0) {
        await dormMakeDebitNotePayableInTx(tx, tenantId, systemId, doc);
        const r = await recordPaymentInTx(tx, tenantId, systemId, docId, {
          amount: applied, channel: input.channel, financeAccountId: input.financeAccountId, paidAt: input.paidAt,
          note: input.note, createdById: input.createdById, idempotencyKey: dormPayKey(tenantId, key),
        }, settings);
        paymentId = r.paymentId;
        await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [docId]);
      }
      if (excess > 0) {
        await postDormPaymentExcess({ tenantId, systemId }, {
          key, docId, docNo: doc.docNo, date: input.paidAt, amountSatang: excess, channel: input.channel,
          financeAccountId: input.financeAccountId, contactId: doc.contactId,
        }, tx);
      }
      const after = await tx.accountDocument.findFirst({ where: { id: docId, tenantId, systemId }, select: { id: true, status: true, grandTotal: true, paidTotal: true } });
      const outstandingSatang = after ? await dormOutstandingInTx(tx, systemId, after) : 0;
      await finalizeDocNos(tx); // คำสั่งสุดท้าย (ใบกำกับภาษีอัตโนมัติของงวด ON_PAYMENT)
      return { ok: true as const, duplicate: false, paymentId, appliedSatang: applied, excessSatang: excess, status: after?.status ?? doc.status, outstandingSatang };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "บันทึกรับชำระของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

// ── เงินประกันผู้เช่า (หนี้สิน) ──

/** F3 ▸ ผู้ติดต่อฝั่งบัญชีของผู้เช่า (Party) ในสมุดนี้ — ไม่มีก็สร้าง (ensureAccountContact เดิม · ล็อกต่อ (สมุด, party)) · Party ไม่ใช่ของร้าน = null */
async function dormTenantContact(tenantId: string, systemId: string, partyId: string): Promise<string | null> {
  const [brief] = await party.listBriefsByIds(tenantId, [partyId]);
  if (!brief) return null;
  const c = await ensureAccountContact({ tenantId, systemId }, { partyId: brief.id, name: brief.name, legalType: "PERSON" });
  return c.id;
}

export type DormDepositResult = { ok: true; duplicate: boolean; entryId: string; entryNo: string; heldSatang: number };

/** ยอดถือของสัญญาในสมุดหนึ่ง (0 ถ้าไม่มี) */
async function heldInBook(db: Prisma.TransactionClient, tenantId: string, systemId: string, unitId: string, leaseId: string): Promise<number> {
  return (await dormDepositHeldByBook(db, tenantId, unitId, leaseId)).get(systemId)?.total ?? 0;
}

/** รับเงินประกัน = JV เดียว Dr เงิน / Cr บัญชีประกัน (lazy · ขาประกันผูกผู้ติดต่อของผู้เช่า) · idempotent ต่อคีย์ระดับร้าน */
export async function dormPostSecurityDeposit(input: {
  tenantId: string; systemId: string; unitId: string; leaseId: string; amountSatang: number; key: string;
  paidAt: Date; channel: DormMoneyChannel; financeAccountId: string | null; partyId: string; note: string | null;
}): Promise<DormDepositResult | DormReject> {
  const { tenantId, systemId, unitId, leaseId, key } = input;
  const ctx = { tenantId, systemId };
  try {
    if (!(await dormFinanceOk(tenantId, systemId, input.financeAccountId))) return dormReject("INVALID_INPUT", DORM_FINANCE_BAD);
    const contactId = await dormTenantContact(tenantId, systemId, input.partyId);
    if (!contactId) return dormReject("INVALID_INPUT", "ไม่พบผู้เช่ารายนี้ในร้าน — เลือกผู้เช่าของสัญญาใหม่");
    return await prisma.$transaction(async (tx) => {
      await dormLockScope(tx, tenantId, systemId, unitId);
      const use = await dormKeyUse(tx, tenantId, key);
      if (use.pay || use.excess || use.settle) throw new DormTxReject("IDEMPOTENCY_CONFLICT", DORM_KEY_OTHER_KIND);
      if (use.receive) {
        if (use.receive.systemId !== systemId || use.receive.refId !== dormLeaseRef(unitId, leaseId) || use.receive.amount !== input.amountSatang)
          throw new DormTxReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้รับเงินประกันไปแล้วด้วยยอดหรือสัญญาอื่น — ไม่บันทึกซ้ำ");
        return { ok: true as const, duplicate: true, entryId: use.receive.id, entryNo: use.receive.docNo, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
      }
      await ensureAccounting(ctx, tx);
      const e = await postDormDepositReceive(ctx, {
        unitId, leaseId, key, date: input.paidAt, amountSatang: input.amountSatang, channel: input.channel,
        financeAccountId: input.financeAccountId, contactId, memo: input.note,
      }, tx);
      return { ok: true as const, duplicate: false, entryId: e.entryId, entryNo: e.entryNo, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "บันทึกรับเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/** ยอดเงินประกันที่ถือของสัญญา — รวม **ทุกสมุดของร้าน** (F4 · ย้ายลิงก์แล้วยอดไม่หาย) · คิดจาก GL · error ของฐาน = โยน (ไม่กลืนเป็น 0 — F8) */
export async function dormSecurityDepositHeld(tenantId: string, unitId: string, leaseId: string): Promise<number> {
  let total = 0;
  for (const b of (await dormDepositHeldByBook(prismaAsTx(), tenantId, unitId, leaseId)).values()) total += b.total;
  return total;
}

export type DormSettleResult = {
  ok: true; duplicate: boolean; entryId: string; heldSatang: number; appliedSatang: number; refundSatang: number; tenantOwesSatang: number;
  applied: { docId: string; amountSatang: number }[];
};

/**
 * ปิดเงินประกัน = JV เดียว (Dr ประกัน = ยอดถือ / Cr 1100 = หัก / Cr เงิน = คืน) · ใบที่ถูกหักได้แถวรับชำระช่องทาง "หักมัดจำ" (DEPOSIT_APPLY)
 *   ผ่าน recordPaymentInTx เดิม (สถานะ · ใบกำกับภาษีอัตโนมัติ ON_PAYMENT · event) โดยขาบัญชีอยู่ใน JV ปิด (glByCaller) และ entryId ชี้ JV ปิด
 *   หักได้เฉพาะใบ DORM ของหน่วยนี้ที่ผู้ติดต่อเป็นผู้เช่าคนเดียวกับที่วางประกัน (F3) · ประกันอยู่สมุดอื่น ⇒ DEPOSIT_IN_OTHER_BOOK (F4)
 *   ล็อก: ร้าน → หน่วย → เอกสาร (เรียง id) → หัวกลุ่ม · พร้อมกันหลายทาง = ปิดครั้งเดียว (ตัวอื่นเห็นยอดถือ 0 ⇒ NO_DEPOSIT_HELD หรือได้ผลเดิม)
 */
export async function dormSettleSecurityDeposit(input: {
  tenantId: string; systemId: string; unitId: string; leaseId: string; key: string; date: Date; docIds: string[];
  channel: DormMoneyChannel; financeAccountId: string | null; note: string | null; createdById: string | null;
}): Promise<DormSettleResult | DormReject> {
  const { tenantId, systemId, unitId, docIds } = input;
  try {
    if (!(await dormFinanceOk(tenantId, systemId, input.financeAccountId))) return dormReject("INVALID_INPUT", DORM_FINANCE_BAD);
    const pre = await dormOwnedDocs(prismaAsTx(), tenantId, systemId, unitId, docIds, DORM_PAYABLE_TYPES);
    if (pre.length !== docIds.length) return dormReject("NOT_FOUND", DORM_NOT_FOUND);
    const settings = await getSettings(tenantId, systemId);
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await dormLockScope(tx, tenantId, systemId, unitId);
      return await dormSettleBodyInTx(tx, input, settings);
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ปิดเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/**
 * SVC D.12 ▸ ตัวในของการปิดเงินประกัน (หลังล็อกร้าน → หน่วยแล้ว) — ตรรกะเดิมของ dormSettleSecurityDeposit ทุกบรรทัด ย้ายมาเป็นฟังก์ชันรับ tx
 *   ผู้เรียก: dormSettleSecurityDeposit (prisma.$transaction ของตัวเอง — พฤติกรรมเดิม) · dormSettleSecurityDepositInTx (tx ของผู้เรียก — มติ R1) ◂
 */
async function dormSettleBodyInTx(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; systemId: string; unitId: string; leaseId: string; key: string; date: Date; docIds: string[]; channel: DormMoneyChannel; financeAccountId: string | null; note: string | null; createdById: string | null },
  settings: AccountSettingsView,
): Promise<DormSettleResult> {
  const { tenantId, systemId, unitId, leaseId, key, docIds } = input;
  const ctx = { tenantId, systemId };
  const leaseRef = dormLeaseRef(unitId, leaseId);
  const payPrefix = dormSettlePayPrefix(tenantId, key);
  const owesOf = async (tx: Prisma.TransactionClient): Promise<number> => {
    let owes = 0;
    for (const d of await dormOwnedDocs(tx, tenantId, systemId, unitId, docIds, DORM_PAYABLE_TYPES)) owes += await dormOutstandingInTx(tx, systemId, d);
    return owes;
  };
    // ── คีย์เดิม = ผลเดิม · คีย์เดิมแต่สัญญา/รายการใบต่าง หรือถูกถอยแล้ว = ขัดกัน (F8) ──
    const use = await dormKeyUse(tx, tenantId, key);
    if (use.pay || use.excess || use.receive) throw new DormTxReject("IDEMPOTENCY_CONFLICT", DORM_KEY_OTHER_KIND);
    if (use.settle) {
      if (use.settle.systemId !== systemId || use.settle.refId !== leaseRef)
        throw new DormTxReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้ใช้ปิดเงินประกันของสัญญาอื่นแล้ว — ไม่บันทึกซ้ำ");
      if (use.settle.status !== "POSTED")
        throw new DormTxReject("IDEMPOTENCY_CONFLICT", "การปิดเงินประกันด้วยคีย์นี้ถูกถอยไปแล้ว — ปิดใหม่ด้วยคีย์ใหม่");
      const pays = (await tx.accountDocumentPayment.findMany({ where: { tenantId, systemId, idempotencyKey: { startsWith: payPrefix } }, select: { documentId: true, amount: true, idempotencyKey: true } }))
        .filter((p) => p.idempotencyKey === `${payPrefix}${p.documentId}`);
      const heldAmt = use.settle.held;
      const appliedSatang = pays.reduce((s, p) => s + p.amount, 0);
      const refundSatang = heldAmt - appliedSatang;
      // รายการใบต้องเป็นชุดเดิม: ใบที่ถูกหักต้องอยู่ในคำขอ · ใบในคำขอที่ไม่ถูกหักต้อง "ไม่มีอะไรให้หัก" (ชำระครบ) หรือครั้งก่อนประกันหมดแล้ว (คืน 0)
      const recorded = new Set(pays.map((p) => p.documentId));
      let same = [...recorded].every((id) => docIds.includes(id));
      if (same && refundSatang > 0)
        for (const d of await dormOwnedDocs(tx, tenantId, systemId, unitId, docIds.filter((id) => !recorded.has(id)), DORM_PAYABLE_TYPES))
          if ((await dormOutstandingInTx(tx, systemId, d)) > 0) same = false;
      if (!same) throw new DormTxReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้ปิดเงินประกันไปแล้วด้วยรายการใบแจ้งหนี้ชุดอื่น — ไม่บันทึกซ้ำ");
      const order = (id: string) => { const i = docIds.indexOf(id); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
      const applied = pays.sort((a, b) => order(a.documentId) - order(b.documentId)).map((p) => ({ docId: p.documentId, amountSatang: p.amount }));
      return { ok: true as const, duplicate: true, entryId: use.settle.id, heldSatang: heldAmt, appliedSatang, refundSatang, tenantOwesSatang: await owesOf(tx), applied };
    }
    // ── เอกสารที่จะหัก: ของหน่วยนี้ทุกใบ (ไม่งั้นไม่ลงอะไรเลย) · ล็อกเรียง id แล้วหัวกลุ่ม ──
    for (const id of [...docIds].sort()) await lockDocumentRow(tx, tenantId, systemId, id);
    await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, docIds);
    const rows = await dormOwnedDocs(tx, tenantId, systemId, unitId, docIds, DORM_PAYABLE_TYPES);
    if (rows.length !== docIds.length) throw new DormTxReject("NOT_FOUND", DORM_NOT_FOUND);
    const byId = new Map(rows.map((r) => [r.id, r]));
    // ── ยอดถือ (ใต้ล็อก) · ประกันอยู่สมุดอื่น ⇒ บอกตรง ๆ (F4) ──
    const books = await dormDepositHeldByBook(tx, tenantId, unitId, leaseId);
    const cur = books.get(systemId);
    const elsewhere = [...books].filter(([sid, b]) => sid !== systemId && b.total !== 0);
    if (elsewhere.length > 0) {
      const names = (await tx.appSystem.findMany({ where: { id: { in: elsewhere.map(([sid]) => sid) }, tenantId }, select: { name: true } })).map((s) => s.name);
      throw new DormTxReject("DEPOSIT_IN_OTHER_BOOK", `เงินประกันของสัญญานี้บันทึกอยู่ในสมุดบัญชีอื่น (${names.join(", ") || "สมุดเดิม"}) ไม่ใช่สมุดที่หอผูกอยู่ตอนนี้ — ย้ายยอดเงินประกันมาสมุดปัจจุบันก่อน แล้วค่อยปิด`);
    }
    const heldTotal = cur?.total ?? 0;
    if (heldTotal <= 0) throw new DormTxReject("NO_DEPOSIT_HELD", "สัญญานี้ไม่มีเงินประกันคงเหลือให้ปิด (ยังไม่เคยรับ หรือปิดไปแล้ว)");
    // ── F3: หักได้เฉพาะใบของผู้เช่าคนเดียวกับที่วางประกัน ──
    for (const r of rows) if (!r.contactId || !cur?.contacts.has(r.contactId)) throw new DormTxReject("NOT_FOUND", "มีใบแจ้งหนี้ที่ไม่ใช่ของผู้เช่าสัญญานี้ — ไม่หักเงินประกันกับใบของผู้เช่าคนอื่น");
    for (const r of rows) if (!dormLive(r)) throw new DormTxReject("NOT_PAYABLE", `เอกสาร ${r.docNo ?? "(ร่าง)"} ยังเป็นร่างหรือถูกยกเลิก — หักเงินประกันไม่ได้`);
    // ── ไล่หักตามลำดับที่ส่งมา ──
    let left = heldTotal;
    let owes = 0;
    const plan: { doc: DormDocRow; amount: number }[] = [];
    for (const id of docIds) {
      const d = byId.get(id);
      if (!d) continue;
      const out = await dormOutstandingInTx(tx, systemId, d);
      const a = Math.min(out, left);
      left -= a;
      owes += out - a;
      plan.push({ doc: d, amount: a });
    }
    const appliedSatang = heldTotal - left;
    const paymentIds: string[] = [];
    for (const p of plan) {
      if (p.amount <= 0) continue;
      await dormMakeDebitNotePayableInTx(tx, tenantId, systemId, p.doc);
      const r = await recordPaymentInTx(tx, tenantId, systemId, p.doc.id, {
        amount: p.amount, channel: "DEPOSIT_APPLY", financeAccountId: null, paidAt: input.date,
        note: "หักจากเงินประกันผู้เช่าตอนปิดสัญญา", createdById: input.createdById, idempotencyKey: `${payPrefix}${p.doc.id}`,
      }, settings, { glByCaller: true });
      paymentIds.push(r.paymentId);
    }
    const e = await postDormDepositSettle(ctx, {
      unitId, leaseId, key, date: input.date,
      held: [...(cur?.byAccount ?? new Map<string, number>())].filter(([, v]) => v !== 0).map(([accountId, amountSatang]) => ({ accountId, amountSatang })),
      applied: plan.filter((p) => p.amount > 0).map((p) => ({ docNo: p.doc.docNo, contactId: p.doc.contactId, amountSatang: p.amount })),
      refundSatang: left, channel: input.channel, financeAccountId: input.financeAccountId, memo: input.note,
    }, tx);
    if (paymentIds.length > 0) await tx.accountDocumentPayment.updateMany({ where: { id: { in: paymentIds }, tenantId, systemId }, data: { entryId: e.entryId } });
    await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, docIds);
    await finalizeDocNos(tx); // คำสั่งสุดท้าย
    return {
      ok: true as const, duplicate: false, entryId: e.entryId, heldSatang: heldTotal, appliedSatang, refundSatang: left, tenantOwesSatang: owes,
      applied: plan.filter((p) => p.amount > 0).map((p) => ({ docId: p.doc.id, amountSatang: p.amount })),
    };
}

/**
 * SVC D.12 ▸ (มติ R1 · เพิ่มอย่างเดียว) ปิดเงินประกันใน **ธุรกรรมของผู้เรียก** — ตรรกะเดียวกับ dormSettleSecurityDeposit (ตัวใน dormSettleBodyInTx)
 *   ใช้ให้หอถือล็อกของตัวเองข้าม "ตรวจ → เขียน" และให้ "มี JV ⇔ สถานะใบย้ายออกปิด" (commit พร้อมกัน)
 *   🔴 ทุกคำสั่งผ่าน `tx` (ไม่เปิด connection ที่สอง · อ่านตั้งค่าสมุดผ่าน tx) · ลำดับล็อก: (ผู้เรียก: advisory ของตัวเอง) → แถว Tenant → ลิงก์หน่วย → เอกสาร → หัวกลุ่ม
 *   🔴 ออกเลขเอกสารท้ายตัวนี้ (finalizeDocNos) — หลังคืนผล ผู้เรียกแตะได้เฉพาะแถวของตัวเองที่ถือล็อกไว้แล้ว + outbox
 *   ปฏิเสธเชิงตรรกะ ⇒ DormReject (ผู้เรียกต้อง rollback ทั้ง tx) · error ของฐาน ⇒ โยนให้ tx ของผู้เรียกล้มทั้งก้อน ◂
 */
export async function dormSettleSecurityDepositInTx(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; unitId: string; leaseId: string; key: string; date: Date; docIds: string[]; channel: DormMoneyChannel; financeAccountId: string | null; note: string | null; createdById: string | null },
): Promise<DormSettleResult | DormReject> {
  const { tenantId, unitId } = input;
  try {
    openDocNumbering(tx);
    // ① แถว Tenant
    const t = await tx.tenant.updateMany({ where: { id: tenantId }, data: { updatedAt: new Date() } });
    if (t.count !== 1) return dormReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
    // ② สมุดของหน่วย (อ่านใต้ล็อกร้าน) + แถวลิงก์
    const links = await tx.accountSystemLink.findMany({
      where: { tenantId, linkedKind: "BUSINESS", linkedId: unitId, archivedAt: null, enabled: true },
      select: { systemId: true },
      orderBy: { createdAt: "asc" },
    });
    const books = [...new Set(links.map((l) => l.systemId))];
    if (books.length === 0) return dormReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
    if (books.length > 1)
      return dormReject("AMBIGUOUS_LINK", `หอนี้ผูกสมุดบัญชีไว้ ${books.length} เล่มพร้อมกัน — ระบบไม่เดาว่าจะลงเล่มไหน ให้ตัดการเชื่อมเล่มที่ไม่ใช้ก่อน`);
    const systemId = books[0];
    await dormLockScope(tx, tenantId, systemId, unitId);
    if (input.financeAccountId && !(await tx.accountFinance.findFirst({ where: { id: input.financeAccountId, tenantId, systemId }, select: { id: true } })))
      return dormReject("INVALID_INPUT", DORM_FINANCE_BAD);
    const pre = await dormOwnedDocs(tx, tenantId, systemId, unitId, input.docIds, DORM_PAYABLE_TYPES);
    if (pre.length !== input.docIds.length) return dormReject("NOT_FOUND", DORM_NOT_FOUND);
    const settings = settingsViewOf(await tx.accountSettings.findFirst({ where: { tenantId, systemId } }), await loadBookLegal({ tenantId, systemId }), accountNow());
    return await dormSettleBodyInTx(tx, { ...input, systemId }, settings);
  } catch (e) {
    if (e instanceof DormTxReject || e instanceof DormGlReject) return dormReject(e.code, e.message);
    throw e;
  }
}

export type DormReverseSettleResult = { ok: true; duplicate: boolean; settlementEntryId: string; reversalEntryId: string; voidedPayments: number; heldSatang: number };

/**
 * F2 ▸ ถอยการปิดเงินประกัน 1 ครั้ง (ทางเดียวที่ถูกต้อง — ทางทั่วไปถูกกันไว้ที่ reverseJournalEntry / voidPayment) ในธุรกรรมเดียว:
 *   ① ทุกแถว DEPOSIT_APPLY ที่ entryId ชี้ JV ปิดนี้ ⇒ unwindPaymentInTx เดิม (โหมด "CHEQUE" = ไม่กลับ JV ของงวด เพราะงวดไม่มี JV ของตัวเอง):
 *      paidTotal/สถานะใบกลับ · ใบกำกับภาษีอัตโนมัติ ON_PAYMENT ของงวด VOIDED + กลับ VAT · event account.payment.voided
 *   ② reverseEntry(JV ปิด) ครั้งเดียว ⇒ Dr ประกัน / Cr 1100 / Cr เงิน กลับด้าน · JV เดิม REVERSED ⇒ ยอดถือกลับเท่าก่อนปิด (นับเฉพาะ POSTED)
 *   ล็อก: ร้าน → หน่วย → ใบกำกับอัตโนมัติ (↑id) → เอกสาร (↑id) → หัวกลุ่ม · ถอยซ้ำ ⇒ ผลเดิม duplicate:true · แล้วปิดใหม่ด้วยคีย์ใหม่ได้
 */
export async function dormReverseSettlement(input: {
  tenantId: string; systemId: string; unitId: string; leaseId: string; entryId: string | null; key: string | null; reason: string;
}): Promise<DormReverseSettleResult | DormReject> {
  const { tenantId, systemId, unitId, leaseId } = input;
  const ctx = { tenantId, systemId };
  const leaseRef = dormLeaseRef(unitId, leaseId);
  try {
    return await prisma.$transaction(async (tx) => {
      await dormLockScope(tx, tenantId, systemId, unitId);
      // SVC D.4 (X1) ▸ สัญญาที่ถูกยกเลิกแล้ว (เช่น ย้อนการนำเข้า) ห้ามถอยการปิดเงินประกัน — ยอดถือจะกลับมาบนสัญญาที่ไม่มีผลแล้ว ◂
      const leaseNow = await tx.dormLease.findFirst({ where: { id: leaseId, tenantId, unitId }, select: { status: true } });
      if (leaseNow?.status === "CANCELLED") throw new DormTxReject("LEASE_CANCELLED", "สัญญานี้ถูกยกเลิกแล้ว — ถอยการปิดเงินประกันไม่ได้");
      const settle = await tx.accountJournalEntry.findFirst({
        where: {
          tenantId, systemId, refType: DORM_DEPOSIT_REF_TYPE, refId: leaseRef, reversalOfId: null,
          ...(input.entryId ? { id: input.entryId } : { idempotencyKey: depSettleKey(unitId, leaseId, input.key ?? "") }),
        },
        select: { id: true, status: true, idempotencyKey: true, date: true },
      });
      if (!settle || !(settle.idempotencyKey ?? "").startsWith(`${DORM_DEPOSIT_REF_TYPE}#${leaseRef}#SETTLE:`))
        throw new DormTxReject("NOT_FOUND", "ไม่พบรายการปิดเงินประกันนี้ของสัญญานี้");
      if (settle.status !== "POSTED") {
        const rev = await tx.accountJournalEntry.findFirst({ where: { systemId, reversalOfId: settle.id }, select: { id: true } });
        if (!rev) throw new DormTxReject("NOT_FOUND", "รายการปิดเงินประกันนี้ไม่อยู่ในสถานะที่ถอยได้");
        return { ok: true as const, duplicate: true, settlementEntryId: settle.id, reversalEntryId: rev.id, voidedPayments: 0, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
      }
      const pays = await tx.accountDocumentPayment.findMany({ where: { tenantId, systemId, entryId: settle.id, voidedAt: null }, select: { id: true, documentId: true, paidAt: true }, orderBy: { id: "asc" } });
      const tis = await tx.accountDocument.findMany({ where: { tenantId, systemId, docType: "TAX_INVOICE", sourcePaymentId: { in: pays.map((p) => p.id) }, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true, issueDate: true }, orderBy: { id: "asc" } });
      // F9 ▸ ด่าน "ล็อกข้อมูลก่อนวันที่" (§9.3 · กลไกเดียวกับ voidPaymentInTx — reversal เลื่อนวันได้ ด่านใน gl จึงจับไม่ถึง) ก่อนแตะอะไร:
      //   วันที่ JV ปิด · paidAt ทุกงวดหักประกัน · วันที่ใบกำกับภาษีอัตโนมัติที่จะถูกยกเลิก · วันที่ลงรายการกลับ (วันนี้ — กติกาเดียวกับ commitEntry)
      //   ติดล็อก ⇒ PERIOD_LOCKED · ธุรกรรมย้อนทั้งก้อน (ยังไม่มีอะไรถูกเขียนนอกจากล็อกแถว)
      for (const d of [settle.date, ...pays.map((p) => p.paidAt), ...tis.map((t) => t.issueDate), new Date()]) {
        try {
          await assertNotLockedTx(tx, systemId, d);
        } catch (e) {
          throw new DormTxReject("PERIOD_LOCKED", safeReason(e, "รายการนี้อยู่ในช่วงข้อมูลที่ถูกล็อกไว้ — ถอยการปิดเงินประกันไม่ได้"));
        }
      }
      for (const t of tis) await lockDocumentRow(tx, tenantId, systemId, t.id);
      const docIds = [...new Set(pays.map((p) => p.documentId))].sort();
      for (const d of docIds) await lockDocumentRow(tx, tenantId, systemId, d);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, docIds);
      await assertNoLiveCnOnAutoTaxInvoicesInTx(tx, systemId, tis.map((t) => t.id), AUTO_TI_CN_VOID_PAYMENT_MSG);
      const reason = input.reason.trim();
      for (const p of pays) {
        const done = await unwindPaymentInTx(tx, ctx, p.id, reason, "CHEQUE");
        if (!done) throw new DormTxReject("ACCOUNT_REJECTED", "รายการหักเงินประกันบางรายการถูกยกเลิกไปแล้วระหว่างทาง — ลองใหม่อีกครั้ง");
      }
      const rev = await reverseEntry(ctx, settle.id, `ถอยการปิดเงินประกัน: ${reason}`, tx);
      if ("skipped" in rev) throw new DormTxReject("NOT_FOUND", "รายการปิดเงินประกันนี้ไม่อยู่ในสถานะที่ถอยได้");
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, docIds);
      return { ok: true as const, duplicate: false, settlementEntryId: settle.id, reversalEntryId: rev.entryId, voidedPayments: pays.length, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ถอยการปิดเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}
// ◂ SVC D.2

// ═══════════════════ SVC D.5 ▸ เงินประกันในธุรกรรมของผู้เรียก (เพิ่มล้วน · ฟังก์ชัน D.2 เดิมไม่เปลี่ยน) ═══════════════════
// ผู้เรียก = account/index.ts (postSecurityDepositInTx · securityDepositHeldInTx · runDormMoneyTx) ← โมดูลหอ (dorm/lease.ts) ในโพรเซสเท่านั้น
// 🔴 ทุกคำสั่งผ่าน `tx` ของผู้เรียก — ไม่เปิด connection ที่สอง (บทเรียน B.3 / HF-INV-1: ถือ tx แล้วรอ connection ที่สอง = pool อดตาย)
// 🔴 วินัย D.2 ครบใน tx เดียว: ① row lock แถว Tenant → ② หาลิงก์สมุดของหน่วย (≠ 1 ⇒ ปฏิเสธ) + row lock แถวลิงก์ → ③ ตรวจคีย์กันซ้ำระดับร้าน → ④ ลง JV
// 🔴 ลำดับล็อกทั้งระบบ: ผู้เรียกที่ใช้ล็อกของตัวเอง (หอ: advisory ต่อสัญญา) ต้องจับล็อกนั้น "ก่อน" ① เสมอ — ห้ามขอล็อกอื่นหลังถือแถว Tenant
// 🔴 ปฏิเสธเชิงตรรกะ = คืน DormReject (ก่อนเขียนใด ๆ) · ผู้เรียกต้อง rollback ทั้ง tx เมื่อได้ ok:false · error ของฐาน = โยนให้ tx ของผู้เรียกล้มทั้งก้อน
// 🔴 ไม่มี raw SQL ใหม่ · ผู้ติดต่อฝั่งบัญชีของผู้เช่าต้องมีอยู่ก่อน (ไม่มี ⇒ NEEDS_CONTACT · ผู้เรียกเรียก dormEnsureTenantContact นอก tx แล้วลองใหม่)

/** เปิดธุรกรรมเงินของหอ (connection เดียว · maxWait 20 วิ · timeout 30 วิ) — ผู้เรียกทำงานของตัวเอง + รุ่น InTx ใน fn */
export async function dormMoneyTx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 20_000, timeout: 30_000 });
}

/** ผู้ติดต่อฝั่งบัญชีของผู้เช่าในสมุดที่ผูกหน่วย (นอกธุรกรรม · ตัวเดียวกับที่ dormPostSecurityDeposit ใช้) — สมุดไม่ผูก/กำกวม ⇒ DormReject */
export async function dormEnsureTenantContact(tenantId: string, unitId: string, partyId: string): Promise<{ ok: true; contactId: string } | DormReject> {
  const ids = await findAccountLinksFor(tenantId, "BUSINESS", unitId);
  if (ids.length !== 1) return dormReject(ids.length === 0 ? "NOT_LINKED" : "AMBIGUOUS_LINK", DORM_NOT_LINKED_MSG);
  const contactId = await dormTenantContact(tenantId, ids[0], partyId);
  if (!contactId) return dormReject("INVALID_INPUT", "ไม่พบผู้เช่ารายนี้ในร้าน — เลือกผู้เช่าของสัญญาใหม่");
  return { ok: true, contactId };
}

export async function dormPostSecurityDepositInTx(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string; unitId: string; leaseId: string; amountSatang: number; key: string;
    paidAt: Date; channel: DormMoneyChannel; financeAccountId: string | null; partyId: string; note: string | null;
  },
): Promise<DormDepositResult | DormReject> {
  const { tenantId, unitId, leaseId, key } = input;
  try {
    // ① แถว Tenant
    const t = await tx.tenant.updateMany({ where: { id: tenantId }, data: { updatedAt: new Date() } });
    if (t.count !== 1) return dormReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
    // ② สมุดของหน่วย (อ่านใต้ล็อกร้าน) + แถวลิงก์
    const links = await tx.accountSystemLink.findMany({
      where: { tenantId, linkedKind: "BUSINESS", linkedId: unitId, archivedAt: null, enabled: true },
      select: { systemId: true },
      orderBy: { createdAt: "asc" },
    });
    const books = [...new Set(links.map((l) => l.systemId))];
    if (books.length === 0) return dormReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
    if (books.length > 1)
      return dormReject("AMBIGUOUS_LINK", `หอนี้ผูกสมุดบัญชีไว้ ${books.length} เล่มพร้อมกัน — ระบบไม่เดาว่าจะลงเล่มไหน ให้ตัดการเชื่อมเล่มที่ไม่ใช้ก่อน`);
    const systemId = books[0];
    const ctx = { tenantId, systemId };
    const r = await tx.accountSystemLink.updateMany({
      where: { tenantId, systemId, linkedKind: "BUSINESS", linkedId: unitId, archivedAt: null, enabled: true },
      data: { enabled: true },
    });
    if (r.count !== 1) return dormReject("NOT_LINKED", DORM_NOT_LINKED_MSG);
    if (input.financeAccountId && !(await tx.accountFinance.findFirst({ where: { id: input.financeAccountId, tenantId, systemId }, select: { id: true } })))
      return dormReject("INVALID_INPUT", DORM_FINANCE_BAD);
    // ผู้ติดต่อของผู้เช่า (F3) — อ่านผ่าน tx เท่านั้น
    const canonical = await party.resolveCanonical(tenantId, input.partyId, tx);
    const [brief] = await party.listBriefsByIds(tenantId, [canonical], tx);
    if (!brief) return dormReject("INVALID_INPUT", "ไม่พบผู้เช่ารายนี้ในร้าน — เลือกผู้เช่าของสัญญาใหม่");
    const contact = await findContactOfParty(tx, ctx, brief.id);
    if (!contact) return dormReject("NEEDS_CONTACT", "ยังไม่มีผู้ติดต่อฝั่งบัญชีของผู้เช่ารายนี้ — ระบบจะสร้างแล้วลองใหม่");
    // ③ คีย์กันซ้ำระดับร้าน (ตรรกะเดียวกับ dormPostSecurityDeposit)
    const use = await dormKeyUse(tx, tenantId, key);
    if (use.pay || use.excess || use.settle) return dormReject("IDEMPOTENCY_CONFLICT", DORM_KEY_OTHER_KIND);
    if (use.receive) {
      if (use.receive.systemId !== systemId || use.receive.refId !== dormLeaseRef(unitId, leaseId) || use.receive.amount !== input.amountSatang)
        return dormReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้รับเงินประกันไปแล้วด้วยยอดหรือสัญญาอื่น — ไม่บันทึกซ้ำ");
      return { ok: true as const, duplicate: true, entryId: use.receive.id, entryNo: use.receive.docNo, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
    }
    // ④ JV
    await ensureAccounting(ctx, tx);
    const e = await postDormDepositReceive(ctx, {
      unitId, leaseId, key, date: input.paidAt, amountSatang: input.amountSatang, channel: input.channel,
      financeAccountId: input.financeAccountId, contactId: contact.id, memo: input.note,
    }, tx);
    return { ok: true as const, duplicate: false, entryId: e.entryId, entryNo: e.entryNo, heldSatang: await heldInBook(tx, tenantId, systemId, unitId, leaseId) };
  } catch (e) {
    // ปฏิเสธเชิงบัญชีที่ gl โยน (เช่น ACCOUNT_SETUP) ⇒ DormReject (ผู้เรียก rollback) · error ของฐาน ⇒ โยนต่อ
    if (e instanceof DormTxReject || e instanceof DormGlReject) return dormReject(e.code, e.message);
    throw e;
  }
}

/** ยอดถือของสัญญา (ทุกสมุดของร้าน) อ่านผ่าน tx ของผู้เรียก */
export async function dormSecurityDepositHeldInTx(tx: Prisma.TransactionClient, tenantId: string, unitId: string, leaseId: string): Promise<number> {
  let total = 0;
  for (const b of (await dormDepositHeldByBook(tx, tenantId, unitId, leaseId)).values()) total += b.total;
  return total;
}
// ◂ SVC D.5

// ═══════════════════ SVC D.4 ▸ กลับรายการรับเงินประกัน (RULING-2 · เพิ่มล้วน · ฟังก์ชัน D.2/D.5 เดิมไม่เปลี่ยน) ═══════════════════
// ผู้เรียก = account/index.ts (reverseSecurityDepositReceiptInTx · reverseSecurityDepositReceipt) ← dorm/import.ts (undoImport) ในโพรเซสเท่านั้น
// 🔴 กลับรายการเท่านั้น — ไม่ลบแถวบัญชีใด ๆ: reverseEntry ของ gl (entry ตรงข้าม reversalOfId = JV รับ · JV รับ = REVERSED · วันที่ = วันนี้/งวดเปิดถัดไป)
// 🔴 ทุกคำสั่งผ่าน `tx` ของผู้เรียก (ไม่เปิด connection ที่สอง) · วินัยล็อกเดียวกับ dormPostSecurityDepositInTx: ① แถว Tenant → ② แถวลิงก์หน่วย (ถ้ายังผูก) → JV
// 🔴 หา JV รับด้วยคีย์ตรงตัว `DormSecurityDeposit#<unit>:<lease>#RECEIVE:<คีย์>` ทุกสมุดของร้าน (F4) · มี JV ปิดประกันที่ยังมีผล ⇒ DEPOSIT_SETTLED (ต้องถอยการปิดก่อน)
// 🔴 ซ้ำ ⇒ ผลเดิม duplicate:true · ปฏิเสธเชิงตรรกะ = DormReject ก่อนเขียนใด ๆ (นอกจากล็อกแถว) · error ของฐาน = โยนให้ tx ของผู้เรียกล้มทั้งก้อน
export type DormReverseReceiptResult = { ok: true; duplicate: boolean; receiptEntryId: string; reversalEntryId: string; heldSatang: number };

export async function dormReverseDepositReceiptInTx(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; unitId: string; leaseId: string; receiptKey: string; reason: string; createdById?: string | null },
): Promise<DormReverseReceiptResult | DormReject> {
  const { tenantId, unitId, leaseId } = input;
  const leaseRef = dormLeaseRef(unitId, leaseId);
  try {
    // ① แถว Tenant
    const t = await tx.tenant.updateMany({ where: { id: tenantId }, data: { updatedAt: new Date() } });
    if (t.count !== 1) return dormReject("NOT_FOUND", "ไม่พบรายการรับเงินประกันนี้ของสัญญานี้");
    const recv = await tx.accountJournalEntry.findFirst({
      where: { tenantId, refType: DORM_DEPOSIT_REF_TYPE, refId: leaseRef, reversalOfId: null, idempotencyKey: depReceiveKey(unitId, leaseId, input.receiptKey) },
      select: { id: true, systemId: true, status: true },
      orderBy: { createdAt: "asc" },
    });
    if (!recv) return dormReject("NOT_FOUND", "ไม่พบรายการรับเงินประกันนี้ของสัญญานี้");
    const systemId = recv.systemId;
    // ② แถวลิงก์ของหน่วยกับสมุดของ JV (ยังผูกอยู่ ⇒ จับ row lock · ย้าย/ตัดลิงก์แล้ว ⇒ กลับรายการในสมุดเดิมได้ตามหลัก F4)
    await tx.accountSystemLink.updateMany({ where: { tenantId, systemId, linkedKind: "BUSINESS", linkedId: unitId, archivedAt: null, enabled: true }, data: { enabled: true } });
    const heldNow = async () => {
      let total = 0;
      for (const b of (await dormDepositHeldByBook(tx, tenantId, unitId, leaseId)).values()) total += b.total;
      return total;
    };
    if (recv.status !== "POSTED") {
      const rev = await tx.accountJournalEntry.findFirst({ where: { tenantId, systemId, reversalOfId: recv.id }, select: { id: true } });
      if (!rev) return dormReject("NOT_FOUND", "รายการรับเงินประกันนี้ไม่อยู่ในสถานะที่กลับรายการได้");
      return { ok: true as const, duplicate: true, receiptEntryId: recv.id, reversalEntryId: rev.id, heldSatang: await heldNow() };
    }
    // ปิดประกันแล้ว (JV ปิดที่ยังมีผล) ⇒ ต้องถอยการปิดก่อน — ไม่กลับรายการรับใต้การปิด
    const settles = await tx.accountJournalEntry.findMany({
      where: { tenantId, refType: DORM_DEPOSIT_REF_TYPE, refId: leaseRef, status: "POSTED", reversalOfId: null },
      select: { idempotencyKey: true },
    });
    if (settles.some((e) => (e.idempotencyKey ?? "").startsWith(`${DORM_DEPOSIT_REF_TYPE}#${leaseRef}#SETTLE:`)))
      return dormReject("DEPOSIT_SETTLED", "สัญญานี้ปิดเงินประกันแล้ว — ถอยการปิดเงินประกันก่อน แล้วจึงกลับรายการรับเงินประกัน");
    try {
      await assertNotLockedTx(tx, systemId, new Date());
    } catch (e) {
      return dormReject("PERIOD_LOCKED", safeReason(e, "วันนี้อยู่ในช่วงข้อมูลที่ถูกล็อกไว้ — กลับรายการรับเงินประกันไม่ได้"));
    }
    const reason = input.reason.trim().slice(0, 200);
    const by = typeof input.createdById === "string" && input.createdById ? ` (โดย ${input.createdById.slice(0, 40)})` : "";
    const rev = await reverseEntry({ tenantId, systemId }, recv.id, `กลับรายการรับเงินประกัน: ${reason}${by}`, tx);
    if ("skipped" in rev) return dormReject("NOT_FOUND", "รายการรับเงินประกันนี้ไม่อยู่ในสถานะที่กลับรายการได้");
    return { ok: true as const, duplicate: false, receiptEntryId: recv.id, reversalEntryId: rev.entryId, heldSatang: await heldNow() };
  } catch (e) {
    if (e instanceof DormTxReject || e instanceof DormGlReject) return dormReject(e.code, e.message);
    throw e;
  }
}

/** รุ่นเปิด tx เอง (dormMoneyTx) — ห้ามเรียกภายใน tx อื่น · ปฏิเสธ ⇒ rollback ทั้งก้อน */
export async function dormReverseDepositReceipt(input: { tenantId: string; unitId: string; leaseId: string; receiptKey: string; reason: string; createdById?: string | null }): Promise<DormReverseReceiptResult | DormReject> {
  try {
    return await dormMoneyTx(async (tx) => {
      const r = await dormReverseDepositReceiptInTx(tx, input);
      if (!r.ok) throw new DormTxReject(r.code, r.reason);
      return r;
    });
  } catch (e) {
    return dormFromError(e, "กลับรายการรับเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}
// ◂ SVC D.4

// ═══════════════════ SVC D.3 ▸ ใบกำกับภาษีเต็มรูปของหอ (ม.86/4 · คำสั่ง ป.86/2542) — เพิ่มล้วน · ผู้เรียก = account/index.ts เท่านั้น ═══════════════════
// 🔴 ใบกำกับ = AccountDocument TAX_INVOICE (source DORM · refSystemId หน่วย · refType DormBillTax · sourceDocId = ใบแจ้งหนี้) — เฉพาะบรรทัด VAT ของใบแจ้งหนี้
// 🔴 ลำดับล็อก (วินัย D.2): ① แถว Tenant ② แถวลิงก์หน่วย → แถวใบแจ้งหนี้ → แถวใบกำกับ → ตัวนับเลข (finalizeDocNos คำสั่งสุดท้าย)
//    ⇒ ใบที่ยังมีผล 1 ใบต่อใบแจ้งหนี้เสมอ · เลขไม่ซ้ำ ไม่ข้าม (ล้ม = rollback ทั้งก้อน ไม่กินเลข) · ใน tx ใช้ `tx` อย่างเดียว
// 🔴 ยกเลิกใบกำกับหอ = ออกฉบับใหม่แทนเท่านั้น (ยอดเท่าเดิม) · JV กลับ + ลงใหม่ลงวันที่ฉบับใหม่ (ไม่ใช่วันที่เครื่องของ reverseFor)
import { allocateJournalNo as d3AllocJournalNo } from "./gl";

export const DORM_TAX_REF_TYPE = "DormBillTax";
const D3_DEAD: AccountDocStatus[] = ["VOIDED", "CANCELLED"];
export type DormTaxBuyerRow = { name: string; address: string; taxId: string | null; branchCode: string | null; legalType: "PERSON" | "COMPANY" };
export type DormTaxDocResult = {
  ok: true; docId: string; docNo: string | null; created: boolean; issueDate: Date; subTotal: number; vatAmount: number; grandTotal: number;
  replacedDocId?: string; replacedDocNo?: string | null;
};
const D3_TI_SELECT = { id: true, docNo: true, status: true, issueDate: true, subTotal: true, vatAmount: true, grandTotal: true, sourceDocId: true, replacedById: true } as const;
type D3Seller = { name: string; taxId: string | null; branchCode: string; address: string | null };
/** contactSnapshot ของใบกำกับหอ = ผู้ซื้อ (คีย์ระดับบนตามแบบเดิม — pp30/รายงานอ่าน) + ผู้ขาย ณ ตอนออก (T3 · ตรึงไว้ใต้ `seller`) */
const d3Snap = (b: DormTaxBuyerRow, seller: D3Seller) => ({ name: b.name, taxId: b.taxId, branchCode: b.branchCode, address: b.address, legalType: b.legalType, seller });
const d3SellerOf = (s: Awaited<ReturnType<typeof getSettings>>): D3Seller => ({
  name: orgDisplayName(s) || s.orgName || "", taxId: normalizeTaxId(s.taxId) || null, branchCode: (s.branchCode ?? "").trim() || "00000", address: s.address?.trim() || null,
});
const d3Res = (d: { id: string; docNo: string | null; issueDate: Date; subTotal: number; vatAmount: number; grandTotal: number }, created: boolean): DormTaxDocResult => ({
  ok: true, docId: d.id, docNo: d.docNo, created, issueDate: d.issueDate, subTotal: d.subTotal, vatAmount: d.vatAmount, grandTotal: d.grandTotal,
});
const D3_THAI_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** "26 ต.ค. 2569" (วันไทย) */
export function dormThaiDate(d: Date): string {
  const p = bkkParts(d);
  return `${Number(p.day)} ${D3_THAI_MONTH[Number(p.month) - 1]} ${Number(p.year) + 543}`;
}
export const dormBranchLabel = (code: string | null | undefined): string => {
  const c = (code ?? "").trim() || "00000";
  return c === "00000" ? "สำนักงานใหญ่" : `สาขาที่ ${c}`;
};

/** ผู้ขาย (ม.86/4(2)) จากตั้งค่าสมุด — อ่านอย่างเดียว */
export async function dormTaxSeller(tenantId: string, systemId: string): Promise<{
  vatRegistered: boolean; taxIdValid: boolean; name: string; taxId: string | null; branchCode: string; address: string | null;
}> {
  const s = await getSettings(tenantId, systemId);
  const tid = normalizeTaxId(s.taxId);
  return {
    vatRegistered: s.vatRegistered, taxIdValid: isValidThaiTaxId(s.taxId), name: orgDisplayName(s) || s.orgName || "",
    taxId: tid || null, branchCode: (s.branchCode ?? "").trim() || "00000", address: s.address?.trim() || null,
  };
}

/** ด่านวันที่ (ช่วงล็อกของสมุด · งวดปิด) ⇒ PERIOD_LOCKED — อ่านใน tx */
async function d3AssertOpen(tx: Prisma.TransactionClient, systemId: string, date: Date): Promise<void> {
  try {
    await assertNotLockedTx(tx, systemId, date);
  } catch (e) {
    throw new DormTxReject("PERIOD_LOCKED", safeReason(e, "วันที่นี้อยู่ในช่วงข้อมูลที่ถูกล็อกไว้ — ออกใบกำกับภาษีไม่ได้"));
  }
  const pk = `${bkkParts(date).year}-${bkkParts(date).month}`;
  const per = await tx.accountPeriod.findFirst({ where: { systemId, periodKey: pk }, select: { status: true } });
  if (per?.status === "CLOSED") throw new DormTxReject("PERIOD_LOCKED", `งวด ${pk} ปิดบัญชีแล้ว — ออกใบกำกับภาษีลงวันที่ในงวดนี้ไม่ได้`);
}

/** กลับรายการ JV ทุกใบของเอกสาร "ลงวันที่ที่กำหนด" (กลไกเดียวกับ gl.reverseFor แต่ไม่ใช้วันที่เครื่อง) — ผู้เรียกตรวจด่านวันที่แล้ว */
async function d3ReverseDocAt(tx: Prisma.TransactionClient, ctx: { tenantId: string; systemId: string }, docId: string, reason: string, date: Date): Promise<void> {
  const entries = await tx.accountJournalEntry.findMany({
    where: { systemId: ctx.systemId, refType: "AccountDocument", refId: docId, status: "POSTED", reversalOfId: null },
    include: { lines: true },
    orderBy: { createdAt: "asc" },
  });
  const periodKey = `${bkkParts(date).year}-${bkkParts(date).month}`;
  for (const e of entries) {
    const idempotencyKey = `AccountDocument#${docId}#REVERSAL:${e.id}`;
    if (await tx.accountJournalEntry.findFirst({ where: { systemId: ctx.systemId, idempotencyKey }, select: { id: true } })) continue;
    const docNo = await d3AllocJournalNo(ctx, e.book, date, tx);
    await tx.accountJournalEntry.create({
      data: {
        tenantId: ctx.tenantId, systemId: ctx.systemId, docNo, book: e.book, journal: "REVERSAL", date, periodKey,
        refType: "AccountDocument", refId: docId, memo: `กลับรายการ: ${reason}`, source: "AUTO", reversalOfId: e.id, idempotencyKey,
        lines: {
          create: e.lines.map((l) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, accountId: l.accountId, debit: l.credit, credit: l.debit, contactId: l.contactId, note: l.note })),
        },
      },
      select: { id: true },
    });
    await tx.accountJournalEntry.update({ where: { id: e.id }, data: { status: "REVERSED" } });
  }
}

/** ใบกำกับที่ยังมีผลของใบแจ้งหนี้ (ทุกทางที่ออก) */
/** (T6) "ใบกำกับที่มีผลของหอ" = source DORM · refType DormBillTax · ไม่ใช่ใบต่อการรับเงิน · พ้นร่าง · ยังไม่ถูกยกเลิก */
const D3_LIVE_NOT: AccountDocStatus[] = ["DRAFT", "VOIDED", "CANCELLED"];
const d3LiveWhere = (tenantId: string, systemId: string, sourceDocId: string) => ({
  tenantId, systemId, docType: "TAX_INVOICE" as const, sourceDocId, source: "DORM" as const, refType: DORM_TAX_REF_TYPE, sourcePaymentId: null, status: { notIn: D3_LIVE_NOT },
});
const d3LiveTi = (db: Prisma.TransactionClient, tenantId: string, systemId: string, sourceDocId: string) =>
  db.accountDocument.findFirst({ where: d3LiveWhere(tenantId, systemId, sourceDocId), select: D3_TI_SELECT, orderBy: { createdAt: "asc" } });
/** ใบกำกับที่มีผลของต้นทางนี้ที่ "ไม่ใช่ของหอ" (เช่น ออกจากทางแปลงทั่วไปก่อนมีด่าน) — มี ⇒ ปฏิเสธด้วยรหัสชัด */
const d3ForeignTi = (db: Prisma.TransactionClient, tenantId: string, systemId: string, sourceDocId: string) =>
  db.accountDocument.findFirst({
    where: { tenantId, systemId, docType: "TAX_INVOICE", sourceDocId, status: { notIn: D3_LIVE_NOT }, NOT: { AND: [{ source: "DORM" }, { refType: DORM_TAX_REF_TYPE }] } },
    select: { id: true, docNo: true },
  });

/**
 * ออกใบกำกับภาษีเต็มรูปของใบแจ้งหนี้หอ (เฉพาะบรรทัด VAT) — idempotent ต่อใบแจ้งหนี้: มีใบที่ยังมีผลแล้ว ⇒ ใบเดิม created:false
 *   ธุรกรรมเดียว: สร้าง (เลขรอท้าย) + TAX_FOR + JV Dr 2205/2210 → Cr 2200 + เลข + event "ออกเอกสารแล้ว"
 */
export async function dormIssueTaxInvoice(input: {
  tenantId: string; systemId: string; unitId: string; sourceDocId: string; buyer: DormTaxBuyerRow; createdById: string | null;
}): Promise<DormTaxDocResult | DormReject> {
  const { tenantId, systemId, unitId, sourceDocId } = input;
  const ctx = { tenantId, systemId };
  try {
    const [own] = await dormOwnedDocs(prismaAsTx(), tenantId, systemId, unitId, [sourceDocId], ["INVOICE"]);
    if (!own) return dormReject("NOT_FOUND", "ไม่พบใบแจ้งหนี้ต้นทางในบัญชีของหอนี้");
    const fast = await d3LiveTi(prismaAsTx(), tenantId, systemId, sourceDocId);
    if (fast) return d3Res(fast, false);
    const settings = await getSettings(tenantId, systemId);
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await dormLockScope(tx, tenantId, systemId, unitId);
      await lockDocumentRow(tx, tenantId, systemId, sourceDocId);
      const [src] = await dormOwnedDocs(tx, tenantId, systemId, unitId, [sourceDocId], ["INVOICE"]);
      if (!src) throw new DormTxReject("NOT_FOUND", "ไม่พบใบแจ้งหนี้ต้นทางในบัญชีของหอนี้");
      const again = await d3LiveTi(tx, tenantId, systemId, sourceDocId);
      if (again) return d3Res(again, false);
      // (T9 ก) ร่างใบกำกับจากทางบัญชีทั่วไป (แปลงเอกสาร/คำขอผ่านลิงก์) ของต้นทางนี้ ⇒ ยกเลิกร่าง (ไม่มีเลข · ไม่มี JV) + audit แล้วออกใบของหอ
      const drafts = await tx.accountDocument.findMany({
        where: { tenantId, systemId, docType: "TAX_INVOICE", sourceDocId, status: "DRAFT", NOT: { AND: [{ source: "DORM" }, { refType: DORM_TAX_REF_TYPE }] } },
        select: { id: true }, orderBy: { id: "asc" },
      });
      for (const d of drafts) {
        await lockDocumentRow(tx, tenantId, systemId, d.id);
        const c = await tx.accountDocument.updateMany({
          where: { id: d.id, tenantId, systemId, status: "DRAFT" },
          data: { status: "CANCELLED", voidedAt: new Date(), voidReason: "ยกเลิกร่างอัตโนมัติ: ใบแจ้งหนี้หอออกใบกำกับภาษีเฉพาะส่วน VAT ทางหอ" },
        });
        if (c.count === 1)
          await tx.auditLog.create({
            data: { tenantId, actorType: input.createdById ? "USER" : "SYSTEM", actorId: input.createdById, action: "dorm.taxinvoice.draft_cancelled", targetType: "AccountDocument", targetId: d.id, after: { draftId: d.id, sourceDocId } },
          });
      }
      const foreign = await d3ForeignTi(tx, tenantId, systemId, sourceDocId);
      if (foreign)
        throw new DormTxReject("TAX_INVOICE_EXISTS_OTHER", `ใบแจ้งหนี้นี้มีใบกำกับภาษีที่ออกนอกทางของหอแล้ว${foreign.docNo ? ` (${foreign.docNo})` : ""} — ยกเลิกใบนั้นในระบบบัญชีก่อน แล้วออกใบกำกับของหอใหม่ (เฉพาะส่วน VAT)`);
      if (!dormLive(src)) throw new DormTxReject("NOT_PAYABLE", "ใบแจ้งหนี้ต้นทางยังเป็นร่างหรือถูกยกเลิกแล้ว — ออกใบกำกับภาษีไม่ได้");
      if (!settings.vatRegistered) throw new DormTxReject("NOT_VAT_REGISTERED", "สมุดบัญชีของหอนี้ยังไม่จดทะเบียน VAT — ไม่มีใบกำกับภาษี");
      if (!isValidThaiTaxId(settings.taxId))
        throw new DormTxReject("SELLER_TAX_ID_MISSING", "ยังไม่ได้กรอกเลขประจำตัวผู้เสียภาษีของกิจการ (13 หลัก) ในตั้งค่าบัญชี — ออกใบกำกับภาษีไม่ได้ (ม.86/4)");
      const full = await tx.accountDocument.findFirst({
        where: { id: sourceDocId, tenantId, systemId },
        select: { issueDate: true, vatMode: true, vatRounding: true, contactId: true, lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
      });
      if (!full) throw new DormTxReject("NOT_FOUND", "ไม่พบใบแจ้งหนี้ต้นทางในบัญชีของหอนี้");
      const vl = full.lines.filter((l) => l.vatRateBp > 0);
      if (!vl.length || full.vatMode === "NONE") throw new DormTxReject("NO_VAT_LINES", "ใบแจ้งหนี้นี้ไม่มีรายการที่มี VAT — ไม่ต้องออกใบกำกับภาษี");
      await d3AssertOpen(tx, systemId, full.issueDate);
      const totals = computeTotals({
        lines: vl.map((l) => ({ description: l.description, qty: Number(l.qty), unitPrice: l.unitPrice, discount: l.discount, vatRateBp: l.vatRateBp, unitName: l.unitName })),
        vatMode: full.vatMode, vatRegistered: true, vatRateBp: settings.vatRateBp, vatRounding: full.vatRounding,
      });
      if (totals.vatAmount <= 0) throw new DormTxReject("NO_VAT_LINES", "ใบแจ้งหนี้นี้ไม่มียอด VAT — ไม่ต้องออกใบกำกับภาษี");
      const doc = await tx.accountDocument.create({
        data: {
          tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo: null,
          issueDate: full.issueDate, contactId: full.contactId, contactSnapshot: d3Snap(input.buyer, d3SellerOf(settings)) as Prisma.InputJsonValue,
          vatRounding: full.vatRounding, /* TAXOPT F2 */ vatMode: full.vatMode, vatTiming: "ON_ISSUE", taxPointBasis: "ON_ISSUE", discountAmount: 0, depositDeducted: 0,
          subTotal: totals.subTotal, vatAmount: totals.vatAmount, grandTotal: totals.grandTotal,
          sourceDocId, sourcePaymentId: null, createdById: input.createdById, source: "DORM", tags: [], refSystemId: unitId,
          refType: DORM_TAX_REF_TYPE, refId: sourceDocId,
          lines: {
            create: vl.map((l, i) => ({
              tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
              discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: null, accountId: null,
            })),
          },
        },
        select: { id: true },
      });
      deferDocNo(tx, { docId: doc.id, tenantId, systemId, date: full.issueDate, series: { kind: "configured", docType: "TAX_INVOICE", fallbackPrefix: docNoFallbackPrefix("TAX_INVOICE") } });
      await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: sourceDocId, toId: doc.id, type: "TAX_FOR", amount: totals.grandTotal } });
      await ensureAccounting(ctx, tx);
      await postTaxInvoice(ctx, doc.id, tx);
      const nos = await finalizeDocNos(tx); // คำสั่งสุดท้ายที่แตะตัวนับ — หลังจากนี้มีแค่ outbox
      const docNo = nos.get(doc.id) ?? null;
      await emitDocumentIssued(tx, ctx, { id: doc.id, docType: "TAX_INVOICE", docNo, status: "ISSUED", contactId: full.contactId, grandTotal: totals.grandTotal, issueDate: full.issueDate, source: "DORM" });
      return d3Res({ id: doc.id, docNo, issueDate: full.issueDate, subTotal: totals.subTotal, vatAmount: totals.vatAmount, grandTotal: totals.grandTotal }, true);
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ออกใบกำกับภาษีของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/**
 * ยกเลิกใบกำกับหอแล้วออกฉบับใหม่แทน (ธุรกรรมเดียว) — idempotent ต่อคีย์ (ref `<ใบแจ้งหนี้>#<คีย์>`) · ยอด/บรรทัดเท่าฉบับเดิมทุกสตางค์
 *   ใบเดิม VOIDED (เลขคงอยู่ · replacedById) · JV กลับรายการใบเดิม + JV ใบใหม่ ลงวันที่ฉบับใหม่ · ใบเป้าหมายถูกแทนแล้วด้วยคีย์อื่น ⇒ ALREADY_REPLACED
 */
export async function dormReplaceTaxInvoice(input: {
  tenantId: string; systemId: string; unitId: string; taxInvoiceDocId: string; reason: string; key: string;
  buyer: DormTaxBuyerRow | null; issueDate: Date | null; createdById: string | null;
}): Promise<DormTaxDocResult | DormReject> {
  const { tenantId, systemId, unitId, taxInvoiceDocId, key } = input;
  const ctx = { tenantId, systemId };
  const reason = input.reason.trim();
  try {
    const settings = await getSettings(tenantId, systemId);
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await dormLockScope(tx, tenantId, systemId, unitId);
      const owned = { tenantId, systemId, source: "DORM" as const, refType: DORM_TAX_REF_TYPE, refSystemId: unitId, docType: "TAX_INVOICE" as const };
      const target0 = await tx.accountDocument.findFirst({ where: { id: taxInvoiceDocId, ...owned }, select: D3_TI_SELECT });
      if (!target0 || !target0.sourceDocId) throw new DormTxReject("NOT_FOUND", "ไม่พบใบกำกับภาษีนี้ในบัญชีของหอนี้");
      const sourceDocId = target0.sourceDocId;
      const refId = `${sourceDocId}#${key}`;
      const prev = await tx.accountDocument.findFirst({ where: { tenantId, systemId, docType: "TAX_INVOICE", refType: DORM_TAX_REF_TYPE, refId }, select: D3_TI_SELECT });
      if (prev) {
        const replaced = await tx.accountDocument.findFirst({ where: { tenantId, systemId, replacedById: prev.id }, select: { id: true, docNo: true } });
        if (prev.id === target0.id || replaced?.id === target0.id)
          return { ...d3Res(prev, false), replacedDocId: replaced?.id ?? target0.id, replacedDocNo: replaced?.docNo ?? null };
        throw new DormTxReject("IDEMPOTENCY_CONFLICT", "คีย์กันซ้ำนี้ถูกใช้ออกใบแทนของใบกำกับภาษีใบอื่นแล้ว — ใช้คีย์ใหม่");
      }
      await lockDocumentRow(tx, tenantId, systemId, sourceDocId);
      await lockDocumentRow(tx, tenantId, systemId, taxInvoiceDocId);
      const old = await tx.accountDocument.findFirst({
        where: { id: taxInvoiceDocId, ...owned },
        select: { ...D3_TI_SELECT, vatMode: true, vatRounding: true, contactId: true, contactSnapshot: true, lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
      });
      if (!old) throw new DormTxReject("NOT_FOUND", "ไม่พบใบกำกับภาษีนี้ในบัญชีของหอนี้");
      if (D3_DEAD.includes(old.status) || old.replacedById)
        throw new DormTxReject("ALREADY_REPLACED", "ใบกำกับภาษีนี้ถูกยกเลิก/ออกฉบับใหม่แทนไปแล้ว — ออกแทนได้เฉพาะฉบับปัจจุบัน");
      const date = input.issueDate ?? old.issueDate;
      await d3AssertOpen(tx, systemId, date);
      // ผู้ซื้อ = ที่ส่งมา (หรือของใบเดิม) · ผู้ขาย = ตั้งค่าสมุด ณ วันออกฉบับใหม่ (ตรึงใหม่)
      const prevSnap = (old.contactSnapshot && typeof old.contactSnapshot === "object" && !Array.isArray(old.contactSnapshot) ? old.contactSnapshot : {}) as Record<string, unknown>;
      const snap = (input.buyer ? d3Snap(input.buyer, d3SellerOf(settings)) : { ...prevSnap, seller: d3SellerOf(settings) }) as Prisma.InputJsonValue;
      const note = `ยกเลิกและออกใบกำกับภาษีฉบับใหม่แทนฉบับเดิม เลขที่ ${old.docNo ?? "-"} ลงวันที่ ${dormThaiDate(old.issueDate)} — เหตุผล: ${reason}`;
      // ใบเดิมพ้นสถานะ "มีผล" ก่อนสร้างใบใหม่ — CAS ใต้ล็อกแถว (ถ้าฐานมี unique บางส่วน "ใบกำกับที่มีผล 1 ใบต่อต้นทาง"
      //   ลำดับนี้ไม่ชน · ⚠️ index นี้ไม่อยู่ใน migrations ของ repo — deploy checklist ตรวจ pg_indexes ของ prod)
      const moved = await tx.accountDocument.updateMany({
        where: { id: old.id, tenantId, systemId, status: { notIn: D3_DEAD }, replacedById: null },
        data: { status: "VOIDED", voidedAt: new Date(), voidReason: reason },
      });
      if (moved.count !== 1) throw new DormTxReject("ALREADY_REPLACED", "ใบกำกับภาษีนี้ถูกออกฉบับใหม่แทนไปแล้ว — ออกแทนได้เฉพาะฉบับปัจจุบัน");
      const doc = await tx.accountDocument.create({
        data: {
          tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo: null,
          issueDate: date, contactId: old.contactId, contactSnapshot: snap,
          vatRounding: old.vatRounding, /* TAXOPT F2 */ vatMode: old.vatMode, vatTiming: "ON_ISSUE", taxPointBasis: "ON_ISSUE", discountAmount: 0, depositDeducted: 0,
          subTotal: old.subTotal, vatAmount: old.vatAmount, grandTotal: old.grandTotal,
          sourceDocId, sourcePaymentId: null, createdById: input.createdById, source: "DORM", tags: [], refSystemId: unitId,
          refType: DORM_TAX_REF_TYPE, refId, note, adjustReason: reason,
          lines: {
            create: old.lines.map((l, i) => ({
              tenantId, systemId, sortOrder: i, description: l.description, qty: l.qty, unitName: l.unitName, unitPrice: l.unitPrice,
              discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: null, accountId: null,
            })),
          },
        },
        select: { id: true },
      });
      deferDocNo(tx, { docId: doc.id, tenantId, systemId, date, series: { kind: "configured", docType: "TAX_INVOICE", fallbackPrefix: docNoFallbackPrefix("TAX_INVOICE") } });
      await tx.accountDocument.updateMany({ where: { id: old.id, tenantId, systemId }, data: { replacedById: doc.id } });
      await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: sourceDocId, toId: doc.id, type: "TAX_FOR", amount: old.grandTotal } });
      await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: old.id, toId: doc.id, type: "REPLACE", amount: old.grandTotal } });
      await ensureAccounting(ctx, tx);
      await d3ReverseDocAt(tx, ctx, old.id, `ออกใบกำกับภาษีฉบับใหม่แทน — ${reason}`, date);
      await postTaxInvoice(ctx, doc.id, tx);
      const nos = await finalizeDocNos(tx); // คำสั่งสุดท้ายที่แตะตัวนับ — หลังจากนี้มีแค่ outbox
      const docNo = nos.get(doc.id) ?? null;
      await emitDocumentVoided(tx, ctx, { id: old.id, docType: "TAX_INVOICE", docNo: old.docNo, reason });
      await emitDocumentIssued(tx, ctx, { id: doc.id, docType: "TAX_INVOICE", docNo, status: "ISSUED", contactId: old.contactId, grandTotal: old.grandTotal, issueDate: date, source: "DORM" });
      return { ...d3Res({ id: doc.id, docNo, issueDate: date, subTotal: old.subTotal, vatAmount: old.vatAmount, grandTotal: old.grandTotal }, true), replacedDocId: old.id, replacedDocNo: old.docNo };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ออกใบกำกับภาษีฉบับใหม่แทนไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/** ใบกำกับทุกใบ (ทุกสถานะ) ของใบแจ้งหนี้หอของหน่วยนี้ — เรียงเก่า→ใหม่ · ไม่ใช่ของหน่วย/สมุด = [] */
export async function dormTaxInvoicesOf(tenantId: string, systemId: string, unitId: string, sourceDocId: string) {
  return prisma.accountDocument.findMany({
    where: { tenantId, systemId, docType: "TAX_INVOICE", source: "DORM", refType: DORM_TAX_REF_TYPE, refSystemId: unitId, sourceDocId },
    select: {
      id: true, docNo: true, status: true, issueDate: true, subTotal: true, vatAmount: true, grandTotal: true, contactSnapshot: true,
      replacedById: true, note: true, voidReason: true, adjustReason: true,
      lines: { select: { description: true, amount: true, vatRateBp: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

/** §2.6 ด่าน voidDocument ของเอกสารหอ: ใบกำกับหอยกเลิกตรงไม่ได้ · ใบแจ้งหนี้ที่มีใบกำกับที่ยังมีผลยกเลิกไม่ได้ */
async function dormVoidGuardInTx(tx: Prisma.TransactionClient, systemId: string, doc: { id: string; tenantId: string; docType: AccountDocType; status: AccountDocStatus }): Promise<void> {
  if (doc.status === "DRAFT") return;
  if (doc.docType === "TAX_INVOICE")
    throw new Error("ใบกำกับภาษีของหอพักยกเลิกตรง ๆ ไม่ได้ — ไปที่หน้ารอบบิลหอ เลือกห้อง แล้วกดปุ่ม \"ออกใบใหม่แทน\" ในตัวอย่างบิล (คำสั่ง ป.86/2542)");
  if (doc.docType === "INVOICE") {
    const n = await tx.accountDocument.count({ where: { ...d3LiveWhere(doc.tenantId, systemId, doc.id) } });
    if (n > 0) throw new Error("ใบแจ้งหนี้นี้ออกใบกำกับภาษีแล้ว — ยกเลิกการขายไม่ได้ แก้ยอดด้วยใบลดหนี้/ใบเพิ่มหนี้แทน");
  }
}

/** (T7) ทางทั่วไปออกใบกำกับจากใบแจ้งหนี้หอไม่ได้ เมื่อใบนั้นมาจากรอบบิล (DormBill) หรือมีรายการยกเว้น/ไม่มี VAT (ใบกำกับยอดเต็มจะรวมค่าห้อง) */
const DORM_TAX_SOURCE_MSG = "ใบแจ้งหนี้ของหอพักออกใบกำกับภาษีทางนี้ไม่ได้ (จะรวมค่าห้องที่ยกเว้น VAT) — ใบกำกับของหอออกให้อัตโนมัติตอนส่งบิล เฉพาะรายการที่มี VAT (ทางกู้/ออกใบแทน: หน้ารอบบิลหอ)";
/** (T7/T9) ต้นทางหอที่ "ทางใบกำกับทั่วไป" ใช้ไม่ได้: มาจากรอบบิล (DormBill) หรือมีบรรทัดยกเว้น/ไม่มี VAT — คืนข้อความ หรือ null */
function dormTaxSourceBlocked(src: { source: AccountDocSource | string; refType: string | null; lines: { vatRateBp: number }[] }): string | null {
  if (src.source !== "DORM") return null;
  return src.refType === "DormBill" || src.lines.some((l) => l.vatRateBp <= 0) ? DORM_TAX_SOURCE_MSG : null;
}
async function dormTaxSourceGuardInTx(tx: Prisma.TransactionClient, systemId: string, sourceDocId: string): Promise<void> {
  const src = await tx.accountDocument.findFirst({ where: { id: sourceDocId, systemId }, select: { source: true, refType: true, lines: { select: { vatRateBp: true } } } });
  const why = src ? dormTaxSourceBlocked(src) : null;
  if (why) throw new Error(why);
}
// ◂ SVC D.3

// ═══════════════════ SVC D.10 ▸ หอพัก — ใบเสร็จ RECEIPT ต่อการรับเงิน · ยกเลิกแบบกลับรายการ · อ่านยอดเอกสารของบิล (เพิ่มล้วน · ผู้เรียก = account/index.ts เท่านั้น) ═══════════════════
// 🔴 ใบเสร็จไม่ลง GL (เงินลงไปแล้วตอน recordExternalPayment) · sourceDocId = ใบแจ้งหนี้ของบิลเป้าหมาย ⇒ ไม่ถูกตีเป็น "ใบเสร็จขายสด" · ไม่ออกใบกำกับต่อการรับ (D.3 ON_ISSUE)
// 🔴 เลขจาก nextDocNo ของสมุดใต้ล็อกร้าน+หน่วย · ยกเลิกแล้วเลขเดิมติดใบเดิม ไม่มีวันใช้ซ้ำ
// 🔴 ยกเลิก = voidPaymentInTx + กลับ JV ส่วนเกิน 2110 ในธุรกรรมเดียว — ไม่ลบแถวบัญชี · ไม่เปิด connection ใหม่ในธุรกรรม

/** deadlock (40P01) · รอคิว/ธุรกรรมหมดเวลา — ชั่วคราว ผู้เรียกลองใหม่ด้วยคีย์เดิมได้ */
function dormIsBusyError(e: unknown): boolean {
  const code = e && typeof e === "object" ? (e as { code?: unknown }).code : undefined;
  if (code === "P2034" || code === "P2028" || code === "P2024" || code === "40P01") return true;
  const cause = e && typeof e === "object" ? (e as { cause?: unknown }).cause : undefined;
  return /40P01|deadlock detected/i.test(`${e instanceof Error ? e.message : ""} ${cause instanceof Error ? cause.message : ""}`);
}

export const DORM_RECEIPT_REF_TYPE = "DormReceipt";
const DORM_DEAD_STATUS: readonly AccountDocStatus[] = ["DRAFT", "VOIDED", "CANCELLED"];
export type DormBillDoc = { docId: string; docNo: string | null; openSatang: number; paidSatang: number };
export type DormBillDocs = { invoice: DormBillDoc; debitNotes: DormBillDoc[] };

/**
 * เอกสารที่จ่ายได้ของหลายบิล (ใบแจ้งหนี้ + ใบเพิ่มหนี้ที่มีผล · เรียงลำดับออก) — คิวรีชุดเดียว ไม่ N+1 · ผูก tenantId ⇒ ร้านอื่น = ไม่อยู่ในผล
 *   open = grandTotal − รับชำระที่ไม่ถูกยกเลิก (amount + WHT) − ใบลดหนี้ที่มีผลของครอบครัว · ไม่ติดลบ · เอกสารร่าง/ยกเลิก = 0
 */
export async function dormBillDocsMany(tenantId: string, invoiceIds: string[]): Promise<Map<string, DormBillDocs>> {
  const out = new Map<string, DormBillDocs>();
  const ids = [...new Set(invoiceIds.filter((x) => typeof x === "string" && x))];
  if (!tenantId || !ids.length) return out;
  const rows = await prisma.accountDocument.findMany({
    where: { tenantId, OR: [{ id: { in: ids } }, { sourceDocId: { in: ids }, docType: "DEBIT_NOTE" }] },
    select: { id: true, docNo: true, docType: true, status: true, grandTotal: true, systemId: true, sourceDocId: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const live = rows.filter((r) => !DORM_DEAD_STATUS.includes(r.status));
  const pays = await prisma.accountDocumentPayment.groupBy({
    by: ["documentId"],
    where: { tenantId, documentId: { in: rows.map((r) => r.id) }, voidedAt: null },
    _sum: { amount: true, whtAmountSatang: true },
  });
  const paid = new Map(pays.map((p) => [p.documentId, (p._sum.amount ?? 0) + (p._sum.whtAmountSatang ?? 0)]));
  const credit = new Map<string, number>();
  for (const systemId of new Set(live.map((r) => r.systemId))) {
    const m = await familyCreditByInvoice(prismaAsTx(), systemId, live.filter((r) => r.systemId === systemId).map((r) => r.id));
    for (const [k, v] of m) credit.set(k, v);
  }
  const docOf = (r: (typeof rows)[number]): DormBillDoc => ({
    docId: r.id,
    docNo: r.docNo,
    paidSatang: paid.get(r.id) ?? 0,
    openSatang: DORM_DEAD_STATUS.includes(r.status) ? 0 : Math.max(0, r.grandTotal - (paid.get(r.id) ?? 0) - (credit.get(r.id) ?? 0)),
  });
  for (const r of rows) if (ids.includes(r.id) && r.docType === "INVOICE") out.set(r.id, { invoice: docOf(r), debitNotes: [] });
  for (const r of live) if (r.docType === "DEBIT_NOTE" && r.sourceDocId) out.get(r.sourceDocId)?.debitNotes.push(docOf(r));
  return out;
}

export type DormReceiptRow = {
  id: string; docNo: string; status: "ISSUED" | "VOIDED"; systemId: string; unitId: string; refId: string; invoiceId: string;
  amountSatang: number; paidAt: Date; channel: DormMoneyChannel; carriedSatang: number; createdAt: Date;
  allocations: { docId: string; docType: string; sourceDocId: string | null; amountSatang: number; createdAt: Date }[];
};
const DORM_RECEIPT_NOTE_RE = /ช่องทาง=(CASH|TRANSFER|PROMPTPAY) ยกยอด=(\d+)/;
const DORM_RECEIPT_SELECT = {
  id: true, docNo: true, status: true, systemId: true, refSystemId: true, refId: true, sourceDocId: true, grandTotal: true, issueDate: true, internalNote: true, createdAt: true,
  relationsTo: { where: { type: "CONVERT" as const }, select: { fromId: true, amount: true, from: { select: { docType: true, sourceDocId: true, createdAt: true } } } },
} as const;

/** ใบเสร็จของหอ: ตาม id · ตามอ้างอิง (slip:… / manual:…) · หรือตามเอกสารที่ลงเงิน — ผูก tenantId ⇒ ร้านอื่น = ไม่อยู่ในผล */
export async function dormReceiptRows(tenantId: string, q: { ids?: string[]; refIds?: string[]; docIds?: string[] }): Promise<DormReceiptRow[]> {
  const or: Prisma.AccountDocumentWhereInput[] = [];
  if (q.ids?.length) or.push({ id: { in: q.ids } });
  if (q.refIds?.length) or.push({ refId: { in: q.refIds } });
  if (q.docIds?.length) or.push({ sourceDocId: { in: q.docIds } }, { relationsTo: { some: { type: "CONVERT", fromId: { in: q.docIds } } } });
  if (!tenantId || !or.length) return [];
  const rows = await prisma.accountDocument.findMany({
    where: { tenantId, docType: "RECEIPT", source: "DORM", refType: DORM_RECEIPT_REF_TYPE, OR: or },
    select: DORM_RECEIPT_SELECT,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => {
    const m = DORM_RECEIPT_NOTE_RE.exec(r.internalNote ?? "");
    return {
      id: r.id, docNo: r.docNo ?? "", status: r.status === "VOIDED" || r.status === "CANCELLED" ? ("VOIDED" as const) : ("ISSUED" as const),
      systemId: r.systemId, unitId: r.refSystemId ?? "", refId: r.refId ?? "", invoiceId: r.sourceDocId ?? "",
      amountSatang: r.grandTotal, paidAt: r.issueDate, channel: (m?.[1] ?? "TRANSFER") as DormMoneyChannel, carriedSatang: Number(m?.[2] ?? 0), createdAt: r.createdAt,
      allocations: r.relationsTo.map((x) => ({ docId: x.fromId, docType: x.from.docType, sourceDocId: x.from.sourceDocId, amountSatang: x.amount ?? 0, createdAt: x.from.createdAt })),
    };
  });
}

/**
 * ออกใบเสร็จ RECEIPT ของการรับเงิน 1 ครั้ง — idempotent ต่อ (สมุด · refId) · GL เป็นกลาง · เลขจากสมุดใต้ล็อกร้าน+หน่วย
 *   allocations = เอกสารที่ลงเงินจริง (ว่างได้ = เก็บเป็นเงินรับล่วงหน้าทั้งก้อน) · ผูกด้วย relation CONVERT (ต้นทาง→ใบเสร็จ · amount)
 */
export async function dormIssueReceipt(input: {
  tenantId: string; systemId: string; unitId: string; refId: string; invoiceDocId: string; amountSatang: number; paidAt: Date;
  channel: DormMoneyChannel; carriedSatang: number; allocations: { docId: string; amountSatang: number; labelTh: string }[];
  creditLabelTh: string; note: string | null; createdById: string | null;
}): Promise<{ ok: true; created: boolean; docId: string; docNo: string } | DormReject> {
  const { tenantId, systemId, unitId } = input;
  const where = { tenantId, systemId, docType: "RECEIPT" as const, refType: DORM_RECEIPT_REF_TYPE, refId: input.refId };
  try {
    return await prisma.$transaction(async (tx) => {
      await dormLockScope(tx, tenantId, systemId, unitId);
      const hit = await tx.accountDocument.findFirst({ where, select: { id: true, docNo: true } });
      if (hit) return { ok: true as const, created: false, docId: hit.id, docNo: hit.docNo ?? "" };
      const [inv] = await dormOwnedDocs(tx, tenantId, systemId, unitId, [input.invoiceDocId], ["INVOICE"]);
      if (!inv) throw new DormTxReject("NOT_FOUND", DORM_NOT_FOUND);
      const credit = input.amountSatang - input.allocations.reduce((a, x) => a + x.amountSatang, 0);
      const lines = [...input.allocations.map((x) => ({ description: x.labelTh, amount: x.amountSatang })), ...(credit > 0 ? [{ description: input.creditLabelTh, amount: credit }] : [])];
      const docNo = await nextDocNo(tx, tenantId, systemId, "RECEIPT", input.paidAt);
      const doc = await tx.accountDocument.create({
        data: {
          tenantId, systemId, docType: "RECEIPT", status: "PAID", direction: "OUT", docNo, issueDate: input.paidAt, contactId: inv.contactId,
          vatMode: "NONE", subTotal: input.amountSatang, vatAmount: 0, grandTotal: input.amountSatang, paidTotal: input.amountSatang,
          sourceDocId: inv.id, source: "DORM", tags: [], refSystemId: unitId, refType: DORM_RECEIPT_REF_TYPE, refId: input.refId,
          note: input.note, internalNote: `ใบเสร็จหอพัก ช่องทาง=${input.channel} ยกยอด=${input.carriedSatang}`, createdById: input.createdById,
          lines: { create: lines.map((l, i) => ({ tenantId, systemId, sortOrder: i, description: l.description, qty: 1, unitPrice: l.amount, vatRateBp: -1, amount: l.amount })) },
        },
        select: { id: true },
      });
      if (input.allocations.length)
        await tx.accountDocumentRelation.createMany({ data: input.allocations.map((x) => ({ tenantId, systemId, fromId: x.docId, toId: doc.id, type: "CONVERT" as const, amount: x.amountSatang })) });
      return { ok: true as const, created: true, docId: doc.id, docNo };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ออกใบเสร็จของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/**
 * ยกเลิกใบเสร็จ = กลับรายการเท่านั้น (ธุรกรรมเดียว): voidPaymentInTx ทุกแถวรับชำระของการรับนี้ + reverseEntry JV ส่วนเกิน 2110 + ใบเสร็จ VOIDED เลขเดิม — ไม่ลบแถว
 *   paymentKeys = คีย์ที่ผู้เรียกส่งให้ recordExternalPayment ต่อเอกสาร · ยกเลิกแล้ว ⇒ ALREADY_VOID
 */
export async function dormVoidReceipt(input: { tenantId: string; systemId: string; unitId: string; receiptId: string; paymentKeys: string[]; reason: string }): Promise<{ ok: true } | DormReject> {
  const { tenantId, systemId, unitId, receiptId } = input;
  const ctx = { tenantId, systemId };
  try {
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      await dormLockScope(tx, tenantId, systemId, unitId);
      await lockDocumentRow(tx, tenantId, systemId, receiptId);
      const doc = await tx.accountDocument.findFirst({ where: { id: receiptId, tenantId, systemId, docType: "RECEIPT", source: "DORM", refType: DORM_RECEIPT_REF_TYPE, refSystemId: unitId }, select: { id: true, status: true } });
      if (!doc) throw new DormTxReject("NOT_FOUND", DORM_NOT_FOUND);
      if (doc.status === "VOIDED" || doc.status === "CANCELLED") throw new DormTxReject("ALREADY_VOID", "ใบเสร็จนี้ถูกยกเลิกไปแล้ว");
      // Z1 ▸ ทุกรายการเงินของการรับนี้ = คีย์ "<refId ของใบเสร็จ>:<docId>" (ผู้เรียกตั้งตาม (การรับ, เอกสาร)) — อ่าน refId จากแถวใต้ล็อก ไม่เชื่อรายการคีย์ของผู้เรียกอย่างเดียว ◂
      const dormRecvRef = (await tx.accountDocument.findFirst({ where: { id: receiptId, tenantId, systemId }, select: { refId: true } }))?.refId ?? null;
      const dormOfRecv = (key: string | null | undefined, head: string): boolean => !!dormRecvRef && !!key && key.startsWith(`${head}${dormRecvRef}:`) && /^[A-Za-z0-9_-]+$/.test(key.slice(`${head}${dormRecvRef}:`.length));
      const pays = await tx.accountDocumentPayment.findMany({
        where: { tenantId, systemId, voidedAt: null, idempotencyKey: { in: input.paymentKeys.map((k) => dormPayKey(tenantId, k)) } },
        select: { id: true, documentId: true },
        orderBy: { id: "asc" },
      });
      for (const p of pays) {
        await voidPaymentInTx(tx, tenantId, systemId, p.documentId, p.id, input.reason);
        await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [p.documentId]);
      }
      // Z1 ▸ รับชำระของการรับนี้บนเอกสารที่ไม่อยู่ในรายการของผู้เรียก (เช่น ขั้นที่ลงได้ 0 แต่ส่วนเกินอยู่ที่เอกสารนั้น) — prefix ใต้ล็อก · ตรงตัวในโค้ด (คีย์มี ":" ได้) ◂
      if (dormRecvRef) {
        const dormMorePays = await tx.accountDocumentPayment.findMany({
          where: { tenantId, systemId, voidedAt: null, idempotencyKey: { startsWith: dormPayKey(tenantId, `${dormRecvRef}:`) } },
          select: { id: true, documentId: true, idempotencyKey: true },
          orderBy: { id: "asc" },
        });
        for (const p of dormMorePays.filter((x) => dormOfRecv(x.idempotencyKey, dormPayKey(tenantId, "")))) {
          await voidPaymentInTx(tx, tenantId, systemId, p.documentId, p.id, input.reason);
          await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [p.documentId]);
        }
      }
      const excess = await tx.accountJournalEntry.findMany({
        where: { tenantId, systemId, refType: DORM_EXCESS_REF_TYPE, refId: { in: input.paymentKeys }, reversalOfId: null, status: "POSTED" },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      for (const e of excess) await reverseEntry(ctx, e.id, input.reason, tx);
      // Z1 ▸ JV ส่วนเกิน 2110 ทุกตัวของการรับนี้ (refId = "<การรับ>:<docId>") — ตัวที่กลับแล้วสถานะไม่ใช่ POSTED จึงไม่กลับซ้ำ ◂
      if (dormRecvRef) {
        const dormMoreExcess = await tx.accountJournalEntry.findMany({
          where: { tenantId, systemId, refType: DORM_EXCESS_REF_TYPE, refId: { startsWith: `${dormRecvRef}:` }, reversalOfId: null, status: "POSTED" },
          select: { id: true, refId: true },
          orderBy: { id: "asc" },
        });
        for (const e of dormMoreExcess.filter((x) => dormOfRecv(x.refId, ""))) await reverseEntry(ctx, e.id, input.reason, tx);
      }
      await tx.accountDocument.update({ where: { id: receiptId }, data: { status: "VOIDED", voidedAt: new Date(), voidReason: input.reason } });
      await finalizeDocNos(tx);
      return { ok: true as const };
    }, DORM_TX_OPTS);
  } catch (e) {
    return dormFromError(e, "ยกเลิกใบเสร็จของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง");
  }
}

/**
 * Z15 ▸ คีย์รับเงินของหอ (คีย์ที่ผู้เรียกส่งให้ dormRecordPayment) ตัวไหน "ลงเงินไปแล้ว" — มีแถวรับชำระ (รวมที่ถูกยกเลิก) หรือ JV ส่วนเกิน 2110 ของคีย์นั้น
 *   อ่านอย่างเดียว · ผูก tenantId · ใช้ตัดสินว่าแผนลงเงินที่ค้างทิ้งได้ (ยังไม่ขยับเงิน) หรือต้องทำต่อ
 */
export async function dormPaymentKeysUsed(tenantId: string, keys: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const ks = [...new Set(keys.filter((k) => typeof k === "string" && k))];
  if (!tenantId || !ks.length) return out;
  const pays = await prisma.accountDocumentPayment.findMany({ where: { tenantId, idempotencyKey: { in: ks.map((k) => dormPayKey(tenantId, k)) } }, select: { idempotencyKey: true } });
  const byFull = new Map(ks.map((k) => [dormPayKey(tenantId, k), k]));
  for (const p of pays) { const k = p.idempotencyKey ? byFull.get(p.idempotencyKey) : undefined; if (k) out.add(k); }
  const ex = await prisma.accountJournalEntry.findMany({ where: { tenantId, refType: DORM_EXCESS_REF_TYPE, refId: { in: ks }, reversalOfId: null }, select: { refId: true } });
  for (const e of ex) if (e.refId) out.add(e.refId);
  return out;
}

/** SV-1 ▸ เอกสารของหอที่ "ตายแล้ว" (ร่าง/ยกเลิก) จากชุด id — อ่านอย่างเดียว · ผูก tenantId · ไม่พบ = ไม่อยู่ในผล */
export async function dormDocsDead(tenantId: string, ids: string[]): Promise<Set<string>> {
  const ds = [...new Set(ids.filter((x) => typeof x === "string" && x))];
  if (!tenantId || !ds.length) return new Set();
  const rows = await prisma.accountDocument.findMany({ where: { tenantId, id: { in: ds }, status: { in: [...DORM_DEAD_STATUS] } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}
// ◂ SVC D.10

// ─────────────────── ACC T2.2 ▸ ยกเลิกและออกใบกำกับภาษีแทน (ยกแบบ dormReplaceTaxInvoice) ───────────────────

export type ReplaceTaxInvoiceInput = {
  reason: string;
  /** ผู้ซื้อที่ถูกต้อง (ไม่ส่ง = ตามใบเดิม) */
  buyer?: { name?: string | null; taxId?: string | null; branchCode?: string | null; branchName?: string | null; address?: string | null } | null;
  /** คำอธิบาย/หน่วยของบรรทัดที่ถูกต้อง (เรียงตามบรรทัดเดิม · ไม่ส่ง = เดิม) — ยอดเงินแก้ไม่ได้ (ใช้ใบลดหนี้/เพิ่มหนี้) */
  lines?: { description?: string | null; unitName?: string | null }[] | null;
  /** คีย์กันซ้ำ (ฟอร์ม/REST) — ใบเดิมถูกแทนด้วยคีย์นี้แล้ว ⇒ คืนใบใหม่เดิม */
  key?: string | null;
  ack?: LegalAck | null;
  createdById?: string | null;
};
export type ReplaceTaxInvoiceResult =
  | { ok: true; newId: string; newDocNo: string | null; oldId: string; oldDocNo: string | null; date: Date; duplicate: boolean }
  | { ok: false; reason: string; legal?: LegalAckRequired };

export const TAX_INVOICE_REPLACE_EDIT_MSG = "ใบกำกับภาษีที่ออกแล้วแก้ไขตรง ๆ ไม่ได้ — ใช้ \"ยกเลิกและออกแทน\" (เลขใหม่ วันที่เดิม อ้างเลขฉบับเดิม) · ยอดผิดเพราะลด/เพิ่มราคา ใช้ใบลดหนี้/ใบเพิ่มหนี้";

const thDate = (d: Date) => new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric" }).format(d);

/**
 * ACC T2.2 ▸ ยกเลิกใบกำกับภาษีที่ผิดแล้วออกฉบับใหม่แทน — ธุรกรรมเดียว (ป.86/2542 ข้อ 25 · skill common-vat-invoice.md §14 [V])
 *   ใบเดิม VOIDED (เลขคงอยู่ · voidReason · replacedById) · ใบใหม่เลขใหม่ ลงวันที่ฉบับเดิม · หมายเหตุอ้างเลข/วันที่เดิม + เหตุผล ·
 *   ยกต้นทาง (sourceDocId · sourcePaymentId · จุดรับรู้) · ยอด/บรรทัดเท่าเดิม (แก้ได้: ผู้ซื้อ · คำอธิบาย/หน่วย)
 *   GL: กลับรายการ JV ใบเดิม + JV ใบใหม่ ลงวันที่ฉบับเดิม (สุทธิเดือนนั้นไม่เปลี่ยน · ด่านเดือนที่ยื่นแล้วทำงานที่ชั้นลงบัญชี)
 *   คำเตือน TAX_INVOICE_REPLACE (ack) — ยืนยันก่อน · บันทึกผู้ยืนยัน ◂
 */
export async function replaceTaxInvoice(ctx: { tenantId: string; systemId: string }, id: string, input: ReplaceTaxInvoiceInput): Promise<ReplaceTaxInvoiceResult> {
  const { tenantId, systemId } = ctx;
  const reason = (input.reason ?? "").trim().slice(0, 300);
  if (!reason) return { ok: false, reason: "ระบุเหตุผลที่ออกฉบับใหม่แทน (พิมพ์ในหมายเหตุของใบใหม่และรายงานภาษีขาย)" };
  const refKey = input.key ? `replace:${input.key}`.slice(0, 120) : null;
  try {
    return await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      if (refKey) {
        const prev = await tx.accountDocument.findFirst({ where: { tenantId, systemId, docType: "TAX_INVOICE", refType: "TaxInvoiceReplace", refId: refKey }, select: { id: true, docNo: true, issueDate: true } });
        if (prev) {
          const was = await tx.accountDocument.findFirst({ where: { tenantId, systemId, replacedById: prev.id }, select: { id: true, docNo: true } });
          if (was?.id === id || prev.id === id) return { ok: true as const, newId: prev.id, newDocNo: prev.docNo, oldId: was?.id ?? id, oldDocNo: was?.docNo ?? null, date: prev.issueDate, duplicate: true };
          throw new Error("คีย์กันซ้ำนี้ถูกใช้ออกใบแทนของใบกำกับภาษีใบอื่นแล้ว — ใช้คีย์ใหม่");
        }
      }
      await lockDocumentRow(tx, tenantId, systemId, id);
      const old = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId }, include: { lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } } });
      if (!old || old.docType !== "TAX_INVOICE") throw new Error("ไม่พบใบกำกับภาษีนี้");
      if (old.source === "DORM") throw new Error("ใบกำกับภาษีของหอพัก — ออกฉบับใหม่แทนที่หน้ารอบบิลหอ (ปุ่ม \"ออกใบใหม่แทน\")");
      if (old.status !== "ISSUED" || old.replacedById) throw new Error("ออกแทนได้เฉพาะใบกำกับภาษีฉบับปัจจุบันที่ออกแล้ว — ใบนี้เป็นร่าง ถูกยกเลิก หรือถูกออกฉบับใหม่แทนไปแล้ว");
      // ใบลดหนี้ที่ยังมีผลอ้างใบนี้ = ยกเลิกใบลดหนี้ก่อน (ใบลดหนี้อ้างเลขใบกำกับเดิม)
      const liveCn = await tx.accountDocument.count({ where: { systemId, docType: { in: ["CREDIT_NOTE", "DEBIT_NOTE"] }, sourceDocId: old.id, status: { notIn: [...LIVE_NOT] } } });
      if (liveCn > 0) throw new Error("ใบกำกับภาษีนี้มีใบลดหนี้/ใบเพิ่มหนี้ที่ยังมีผลอ้างอยู่ — ยกเลิกใบนั้นก่อน แล้วค่อยออกฉบับใหม่แทน");
      // ใบเดิมส่งทางระบบประทับเวลา (e-Tax by Time Stamp) แล้ว ⇒ ใบใหม่ลงวันที่ที่จัดทำ (ประกาศ Time Stamp ข้อ 6 · เจ้าของตัดสิน 20 พ.ย. 2569 — เดิมเตือนอย่างเดียว)
      //   JV กลับใบเดิม + ลงใบใหม่ ลงวันที่ใหม่ทั้งคู่ ⇒ เดือนเดิม (อาจยื่นแล้ว) ไม่ขยับ · เดือนใหม่สุทธิ 0 พร้อมแถวยกเลิก (ETAX_TS_CANCELLED) ◂
      const etaxSent = (await tx.accountEtaxSubmission.count({ where: { systemId, documentId: old.id, status: { in: ["SENT", "STAMPED"] } } })) > 0;
      const date = etaxSent ? new Date(Math.max(Date.now(), old.issueDate.getTime())) : old.issueDate; // เวลาจริงแบบ createDocument (ไม่ใช่นาฬิกาตรึงของ QC) · ไม่ก่อนใบเดิม
      assertNotLockedWith((await getSettings(tenantId, systemId)).policy.lockBeforeDate, date);
      const w = legalWarning("TAX_INVOICE_REPLACE", { oldNo: old.docNo ?? "-", oldDate: thDate(old.issueDate), newDate: thDate(date) });
      await legalGateInTx(tx, tenantId, [w], input.ack ?? legalAmbient()?.ack, { op: "account.taxinvoice.replace", targetType: "AccountDocument", targetId: old.id });
      // ผู้ซื้อ: ของใบเดิม + ที่แก้ (เฉพาะช่องที่ส่งมา)
      const prevSnap = (old.contactSnapshot && typeof old.contactSnapshot === "object" && !Array.isArray(old.contactSnapshot) ? old.contactSnapshot : {}) as Record<string, unknown>;
      const b = input.buyer ?? {};
      const pick = (k: keyof NonNullable<ReplaceTaxInvoiceInput["buyer"]>) => (b[k] !== undefined && b[k] !== null ? String(b[k]).trim().slice(0, 300) : undefined);
      const snap = { ...prevSnap, ...Object.fromEntries((["name", "taxId", "branchCode", "branchName", "address"] as const).map((k) => [k, pick(k)]).filter(([, v]) => v !== undefined)) };
      const note = `ออกแทนใบกำกับภาษีฉบับเดิมเลขที่ ${old.docNo ?? "-"} ลงวันที่ ${thDate(old.issueDate)} — เหตุผล: ${reason}`;
      // ใบเดิมพ้นสถานะ "มีผล" ก่อนสร้างใบใหม่ (ดัชนี 1 ใบกำกับต่อต้นทาง) — CAS ใต้ล็อกแถว
      const moved = await tx.accountDocument.updateMany({
        where: { id: old.id, tenantId, systemId, status: "ISSUED", replacedById: null },
        data: { status: "VOIDED", voidedAt: new Date(), voidReason: reason },
      });
      if (moved.count !== 1) throw new Error("ใบกำกับภาษีนี้ถูกออกฉบับใหม่แทนไปแล้ว — ออกแทนได้เฉพาะฉบับปัจจุบัน");
      const fix = input.lines ?? [];
      const doc = await tx.accountDocument.create({
        data: {
          tenantId, systemId, docType: "TAX_INVOICE", status: "ISSUED", direction: "OUT", docNo: null,
          issueDate: date, dueDate: old.dueDate, contactId: old.contactId, contactSnapshot: snap as Prisma.InputJsonValue,
          vatRounding: old.vatRounding, /* TAXOPT F2 */ vatMode: old.vatMode, vatTiming: old.vatTiming, taxPointBasis: old.taxPointBasis, priceMode: old.priceMode,
          discountAmount: old.discountAmount, depositDeducted: old.depositDeducted,
          subTotal: old.subTotal, vatAmount: old.vatAmount, grandTotal: old.grandTotal, paidTotal: old.paidTotal,
          sourceDocId: old.sourceDocId, sourcePaymentId: old.sourcePaymentId, createdById: input.createdById ?? null,
          refType: refKey ? "TaxInvoiceReplace" : null, refId: refKey, note, adjustReason: reason, reference: old.reference, tags: old.tags,
          lines: {
            create: old.lines.map((l, i) => ({
              tenantId, systemId, sortOrder: i,
              description: (fix[i]?.description ?? "").trim() ? fix[i]!.description!.trim().slice(0, 500) : l.description,
              qty: l.qty, unitName: fix[i]?.unitName !== undefined && fix[i]?.unitName !== null ? String(fix[i]!.unitName).slice(0, 40) : l.unitName,
              unitPrice: l.unitPrice, discount: l.discount, vatRateBp: l.vatRateBp, amount: l.amount, productId: l.productId, accountId: l.accountId, lineKind: l.lineKind,
            })),
          },
        },
        select: { id: true },
      });
      deferDocNo(tx, { docId: doc.id, tenantId, systemId, date, series: { kind: "configured", docType: "TAX_INVOICE", fallbackPrefix: docNoFallbackPrefix("TAX_INVOICE") } });
      await tx.accountDocument.updateMany({ where: { id: old.id, tenantId, systemId }, data: { replacedById: doc.id } });
      if (old.sourceDocId) await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: old.sourceDocId, toId: doc.id, type: "TAX_FOR", amount: old.grandTotal } });
      await tx.accountDocumentRelation.create({ data: { tenantId, systemId, fromId: old.id, toId: doc.id, type: "REPLACE", amount: old.grandTotal } });
      await ensureAccounting(ctx, tx);
      // JV: กลับใบเดิม + ลงใบใหม่ ลงวันที่ของใบใหม่ (ฉบับเดิม · หรือวันนี้เมื่อใบเดิมส่ง e-Tax แล้ว) — ใบใหม่ผ่าน commitEntry (ด่านเดือนที่ยื่นแล้ว · T1.7)
      await d3ReverseDocAt(tx, ctx, old.id, `ยกเลิกและออกใบกำกับภาษีฉบับใหม่แทน — ${reason}`, date);
      await postTaxInvoice(ctx, doc.id, tx);
      const nos = await finalizeDocNos(tx);
      const newDocNo = nos.get(doc.id) ?? null;
      await emitDocumentVoided(tx, ctx, { id: old.id, docType: "TAX_INVOICE", docNo: old.docNo, reason });
      await emitDocumentIssued(tx, ctx, { id: doc.id, docType: "TAX_INVOICE", docNo: newDocNo, status: "ISSUED", contactId: old.contactId, grandTotal: old.grandTotal, issueDate: date, source: old.source });
      return { ok: true as const, newId: doc.id, newDocNo, oldId: old.id, oldDocNo: old.docNo, date, duplicate: false };
    }, { maxWait: 20_000, timeout: 40_000 });
  } catch (e) {
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "ยกเลิกและออกใบกำกับภาษีแทนไม่สำเร็จ") };
  }
}

// ACC T2.11 ▸ ผู้ติดต่อของผู้ซื้อใบกำกับเต็มรูปจาก POS/โรงแรมที่ "ไม่มีเลขผู้เสียภาษี" (ผู้บริโภค)
//   กติกาจับคู่ (ค่าเริ่มต้นของระบบ — ไม่รวมคนละคนเข้าด้วยกัน): ใช้ผู้ติดต่อเดิมเฉพาะเมื่อ ชื่อ + ที่อยู่ ตรงตัว · อีเมลเท่ากัน (ว่างทั้งคู่ก็นับว่าเท่า)
//   และผู้ติดต่อเดิม "ไม่มีเลข" (กันผูกผู้ซื้อไม่มีเลขเข้ากับนิติบุคคล/คนที่มีเลขซึ่งชื่อซ้ำ) · ไม่ตรง = สร้างใหม่ไม่มีเลข
//   ไม่ใช้ findOrCreateCustomerContact เพราะข้อ (3) ชื่อ+อีเมล จะจับผู้ติดต่อที่มีเลขของคนชื่อซ้ำได้
export async function findOrCreateNoTaxIdBuyerContact(
  ctx: { tenantId: string; systemId: string },
  b: { name: string; address: string; email: string | null; legalType: AccountLegalType },
): Promise<{ id: string }> {
  const email = (b.email ?? "").trim();
  const hit = await prisma.accountContact.findFirst({
    where: {
      systemId: ctx.systemId,
      archivedAt: null,
      name: b.name,
      address: b.address,
      AND: [{ OR: [{ taxId: null }, { taxId: "" }] }, email ? { email } : { OR: [{ email: null }, { email: "" }] }],
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (hit) return hit;
  return createContact({ tenantId: ctx.tenantId, systemId: ctx.systemId, kind: "CUSTOMER", name: b.name, taxId: null, email: email || null, address: b.address, legalType: b.legalType } as Parameters<typeof createContact>[0]);
}
// ◂ ACC T2.11
