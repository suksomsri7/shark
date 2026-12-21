import { isExpenseDocType } from "./doc-side"; // audit 1214 RV2 (MF1) ◂
import { prisma } from "@/lib/core/db";
import { adjustReasonOf } from "@/lib/core/settings/legal/th-tax-2569"; // ACC T2.3 ◂
import { safeReason } from "./errors";
import { accountNow } from "./clock";
import { issueLegalWarnings, legalAckResult, legalGateInTx } from "./legal-gate";
import { isLegalAckRequiredError, type LegalAck, type LegalAckRequired } from "@/lib/core/settings/legal/warnings";
import type {
  AccountDocType,
  AccountDocStatus,
  AccountVatMode,
  AccountVatTiming,
  AccountPayChannel,
  AccountWhtIncomeType,
  AccountLegalType,
  AccountDocSource,
  Prisma,
} from "@prisma/client";
// posting engine (owner = GL-P2P3, ไฟล์ gl.ts) — subagent P2 แค่ import + เรียกตามลายเซ็น
import { ensureAccounting, pendingInputVatOf, postDocument, postPayment, reverseFor, reverseAssetCreditNoteInTx } from "./gl";
import { depositSettledWhere } from "./deposit-outcome-db"; // ACC T3 merge ▸ แท็บ "หักมัดจำครบแล้ว" ◂
// reuse (read-only) helper จาก service P1 — ห้ามแก้ service.ts
import {
  computeTotals,
  lineAmount,
  getSettings,
  STATUS_LABEL,
  isOverdue,
  overdueWhere,
  parseDay,
  clampPageSize,
  clampPage,
  baht,
  type LineInput,
  type DocStatusFilter,
  type DocSort,
  docSortOrder,
  // CRM C5.4-C ▸ round 10 · มติ A/C: การถอยงวดตัวเดียวของทั้งระบบ + หัวกลุ่มตามใบลูก ◂
  assertDepositNotAppliedInTx,
  unwindPaymentInTx,
  syncGroupHeadsOfDocsInTx,
  lockDocumentRow,
  lockGroupHeadsOfDocsInTx,
  releaseDepositDeductionsInTx,
  whtInstalmentBaseInTx, // ACC T3.2 ◂
  whtPaymentColumns,
  type PaymentWhtExtra,
  WHT_CERT_VOID_REFUSAL, // audit 1214 S2-A (S2-H2) ◂
  assertDocRefs, // audit 1214 S2-A (R2 กลาง 2) ◂
  GROUP_HEAD_PAYMENT_REASON, // audit 1214 S3-H1 ◂
  draftVatRoundingFor,
} from "./service";
// WO 8.1 — เครื่องออกเลขที่เอกสารร่วม (ที่เดียวทั้งรายรับ/รายจ่าย) + ตารางคำนำหน้ากลาง
import { issueDocNo, peekDocNo, openDocNumbering, deferDocNo, finalizeDocNos } from "./doc-numbering";
// WO 8.2 (§9.3) — ล็อกข้อมูลก่อนวันที่ + ค่าเริ่มต้นหัก ณ ที่จ่าย/การแปลงเอกสาร
import { assertNotLockedTx, assertNotLockedWith } from "./policy";
// WO C4 — เหตุการณ์บัญชีที่ออกทาง webhook (ตัวประกอบ payload + คีย์กันซ้ำอยู่ที่ events.ts ที่เดียว)
import { emitDocumentApproved, emitDocumentIssued, emitDocumentVoided } from "./events";
import { EXPENSE_DOC_PREFIX, fallbackPrefixOf } from "./settings-schema";
import {
  checkLateClaim,
  defaultInputVatStatus,
  inputVatWarnings,
  isInputVatStatus,
  nonClaimReasonOf,
  statusFromPurchaseMode,
  statusFromTreatment,
  type InputVatSettings,
  type InputVatStatus,
} from "./input-vat-shared";
import { type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { INPUT_VAT_NONCLAIM_DEFAULT_REASON } from "@/lib/core/settings/legal/th-tax-2569";
import { clampSearch } from "./search-input";
// CRM C5.4-C ▸ (round 8b · R8-1 option a) เช็คจ่ายใบเดียวของใบรวมจ่ายผูกไว้ที่งวดแรก — งวดอื่นหาเช็คจากคีย์ชุด ◂
import { chequeIdsHoldingPayments } from "./group-batch";
import { ciContains } from "@/lib/core/ci-equals"; // CRM C5.5-fix8 ▸ คำค้นไม่มี wildcard รั่ว ◂

// ─────────────────────────────────────────────────────────────
// expense.ts — ฝั่งรายจ่าย (P2) direction=IN
// docType: PURCHASE EXPENSE PURCHASE_ORDER ASSET_PURCHASE_ORDER ASSET_PURCHASE
//          PURCHASE_TAX_INVOICE DEPOSIT_PAYMENT CREDIT_NOTE_RECEIVED
//          DEBIT_NOTE_RECEIVED COMBINED_PAYMENT (+ WHT_CERT auto)
// สร้างเอกสาร → โพสต์ผ่าน gl.postDocument/postPayment (§3.2, §7.10, F5)
// เอกสารเงิน immutable: DRAFT แก้ได้ · พ้น DRAFT → void/reissue
// ─────────────────────────────────────────────────────────────

export { STATUS_LABEL, isOverdue };

// ─────────────────── ทะเบียน docType ฝั่งจ่าย ───────────────────

// WO 8.1: ตารางจริงย้ายไป settings-schema.ts (หน้าตั้งค่า/เครื่องออกเลขต้องใช้ร่วมกับฝั่งรายรับ)
export const EXP_DOC_PREFIX = EXPENSE_DOC_PREFIX;

export const EXP_DOC_LABEL: Partial<Record<AccountDocType, string>> = {
  PURCHASE: "บันทึกซื้อสินค้า",
  EXPENSE: "บันทึกค่าใช้จ่าย",
  PURCHASE_ORDER: "ใบสั่งซื้อ (PO)",
  ASSET_PURCHASE_ORDER: "ใบสั่งซื้อสินทรัพย์",
  ASSET_PURCHASE: "ซื้อสินทรัพย์",
  PURCHASE_TAX_INVOICE: "ใบกำกับภาษีซื้อ",
  DEPOSIT_PAYMENT: "ใบจ่ายเงินมัดจำ",
  CREDIT_NOTE_RECEIVED: "รับใบลดหนี้",
  DEBIT_NOTE_RECEIVED: "รับใบเพิ่มหนี้",
  COMBINED_PAYMENT: "ใบรวมจ่าย",
  WHT_CERT: "หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)",
  GOODS_RECEIPT: "ใบรับสินค้า", // ACC T6.11 ◂
};

// ─────────────────── ทะเบียน route ฝั่งจ่าย (แหล่งเดียว · WO 1.2) ───────────────────
// docType ฝั่งจ่ายทุกชนิดที่ "มีหน้ารายการของตัวเอง" วันนี้ + route จริงใต้ /app/sys/<id>/account/
// ใช้ร่วมกันโดย: expense-page.tsx (SLUG_OF) · expense-actions.ts (ROUTE_FOR · redirect หลังบันทึก)
//   · expense-ui.tsx (ลิงก์เอกสารที่เกี่ยวข้อง) · ui.tsx (เอกสารล่าสุดหน้า hub) · guard.ts (ทะเบียนสิทธิ์)
//   · WO 1.1 (list-tabs.ts / DocListPage) วนลิสต์นี้ได้ตรง ๆ ไม่ต้องพิมพ์ docType ซ้ำ
// ⚠️ COMBINED_PAYMENT (ใบรวมจ่าย) ยังไม่มี route — เพิ่มเข้าลิสต์นี้ตอน WO 1.7 · WHT_CERT ใช้หน้า /wht (ไม่ใช่ list เอกสาร)
// UR8: ทะเบียนย้ายไป doc-routes.ts (ไม่มี prisma · ใช้ได้ทั้ง client/server — ตัวสร้างลิงก์เอกสารกลาง doc-links.ts อ่านที่นั่น)
export { EXPENSE_LIST_TYPES, EXP_ROUTE, type ExpenseListTypeDef } from "./doc-routes";

/** variant ของฟอร์ม/ตัวเลือกบัญชีต่อ docType (ใช้โดย route + expense-page) */
export type ExpVariant = "purchase" | "expense" | "po" | "asset";
export function variantFor(docType: AccountDocType): ExpVariant {
  if (docType === "EXPENSE") return "expense";
  if (docType === "PURCHASE_ORDER" || docType === "ASSET_PURCHASE_ORDER") return "po";
  if (docType === "ASSET_PURCHASE" || docType === "PURCHASE_TAX_INVOICE") return "asset";
  return "purchase"; // PURCHASE · DEPOSIT_PAYMENT · CNR · DNR (ลงบัญชีจาก mapping กลาง ไม่ใช่บัญชีราย line)
}

// ประเภทเงินได้ ม.40 (50 ทวิ) — label สำหรับ picker
export const WHT_INCOME_LABEL: Record<AccountWhtIncomeType, string> = {
  M40_1: "40(1) เงินเดือน/ค่าจ้าง",
  M40_2: "40(2) ค่านายหน้า/รับจ้างทำงาน",
  M40_3: "40(3) ค่าลิขสิทธิ์/goodwill",
  M40_4: "40(4) ดอกเบี้ย/เงินปันผล",
  M40_5: "40(5) ค่าเช่าทรัพย์สิน",
  M40_6: "40(6) วิชาชีพอิสระ",
  M40_7: "40(7) รับเหมา",
  M40_8: "40(8) บริการ/อื่นๆ",
};

// docType ฝั่งจ่ายที่โพสต์ตอน issue → AWAITING_PAYMENT (ตั้งเจ้าหนี้)
const PAYABLE_TYPES: readonly AccountDocType[] = [
  "PURCHASE",
  "EXPENSE",
  "ASSET_PURCHASE",
  "DEPOSIT_PAYMENT",
];
// docType ที่โพสต์ตอน issue แล้วจบเป็น ISSUED (adjust)
const ADJUST_TYPES: readonly AccountDocType[] = [
  "CREDIT_NOTE_RECEIVED",
  "DEBIT_NOTE_RECEIVED",
];

// สถานะเมื่อ "บันทึก/ออก" ต่อชนิด
function issueStatusFor(docType: AccountDocType): AccountDocStatus {
  if (ADJUST_TYPES.includes(docType)) return "ISSUED";
  return "AWAITING_PAYMENT";
}

// ─────────────────── VAT ซื้อ 3 โหมด (§3.2) ───────────────────
// CLAIM   = มีใบกำกับ เคลมได้ทันที → Dr 1150 (vatTiming ON_ISSUE)
// AWAITING= ยังไม่รับใบกำกับ → Dr 1155 รอ (vatTiming ON_PAYMENT) + สร้าง PTX รอรับ
// NO_CLAIM= เคลมไม่ได้ (ABB/ค่ารับรอง/รถนั่ง) → VAT รวมเป็นต้นทุน (vatMode NONE)
export type VatPurchaseMode = "CLAIM" | "AWAITING" | "NO_CLAIM";

function vatFieldsFor(
  mode: VatPurchaseMode,
  reqVatMode: AccountVatMode,
): { vatMode: AccountVatMode; vatTiming: AccountVatTiming } {
  if (mode === "NO_CLAIM") return { vatMode: "NONE", vatTiming: "ON_ISSUE" };
  if (mode === "AWAITING") return { vatMode: reqVatMode, vatTiming: "ON_PAYMENT" };
  return { vatMode: reqVatMode, vatTiming: "ON_ISSUE" };
}

// ─────────────────── ACC T1.4 สถานะภาษีซื้อ (เคลม / รอใบกำกับ / เคลมไม่ได้) ───────────────────
// ใบที่มีสถานะ (inputVatStatus ไม่ null) เก็บยอด VAT ไว้ทุกสถานะ (เคลมไม่ได้ ≠ ไม่มี VAT) — gl.ts แยกบัญชีตามสถานะ
// design note: ledger/wo-notes/T1.4.md §4

/** ชนิดที่ใช้สถานะภาษีซื้อ (PO/APO เก็บไว้ส่งต่อตอนแปลง) · CNR/DNR ตามใบเดิม · DP เคลมตอนจ่ายแบบเดิม */
const INPUT_VAT_TYPES: AccountDocType[] = ["PURCHASE", "EXPENSE", "ASSET_PURCHASE", "PURCHASE_ORDER", "ASSET_PURCHASE_ORDER"];

type Db = Prisma.TransactionClient | typeof prisma;

type ResolvedInputVat = {
  docStatus: InputVatStatus | null;
  lines: { inputVatStatus: InputVatStatus | null; inputVatReason: string | null }[];
};

/**
 * ค่าเริ่ม + ค่าที่ผู้ใช้เลือก → สถานะที่บันทึก
 *   ใบ: ผู้ใช้เลือก → คู่ค้าไม่มีเลขผู้เสียภาษี = ค่าตั้ง (ค่าเริ่ม รอใบกำกับ) → เคลม
 *   บรรทัด: ผู้ใช้เลือก → ธงของบัญชี (หมวดต้องห้าม/รอใบกำกับ) → ตามใบ (null)
 */
async function resolveInputVat(
  db: Db,
  input: {
    systemId: string;
    docType: AccountDocType;
    vatRegistered: boolean;
    contactId: string | null;
    explicitDoc: InputVatStatus | null;
    lines: { accountId?: string | null; inputVatStatus?: InputVatStatus | null; inputVatReason?: string | null }[];
    settings: InputVatSettings;
  },
): Promise<ResolvedInputVat> {
  if (!input.vatRegistered || !INPUT_VAT_TYPES.includes(input.docType))
    return { docStatus: null, lines: input.lines.map(() => ({ inputVatStatus: null, inputVatReason: null })) };
  const contact = input.contactId
    ? await db.accountContact.findFirst({ where: { id: input.contactId, systemId: input.systemId }, select: { taxId: true } })
    : null;
  const vendorDefault = defaultInputVatStatus({ vendorTaxId: contact?.taxId ?? null, settings: input.settings });
  const docStatus: InputVatStatus = input.explicitDoc ?? vendorDefault.status;
  const accIds = [...new Set(input.lines.map((l) => l.accountId).filter((x): x is string => !!x))];
  const ledgers = accIds.length
    ? await db.accountLedger.findMany({ where: { systemId: input.systemId, id: { in: accIds } }, select: { id: true, vatTreatment: true } })
    : [];
  const treat = new Map(ledgers.map((l) => [l.id, l.vatTreatment]));
  const docReason = docStatus === "NO_CLAIM" && !input.explicitDoc ? vendorDefault.reason : null;
  return {
    docStatus,
    lines: input.lines.map((l) => {
      const explicit = isInputVatStatus(l.inputVatStatus) ? l.inputVatStatus : null;
      const fromAcc = !explicit && l.accountId ? statusFromTreatment(treat.get(l.accountId)) : null;
      const st = explicit ?? fromAcc?.status ?? null;
      const eff = st ?? docStatus;
      const reasonIn = l.inputVatReason && nonClaimReasonOf(l.inputVatReason) ? l.inputVatReason : null;
      const reason = eff === "NO_CLAIM" ? (reasonIn ?? fromAcc?.reason ?? (l.accountId ? TREATMENT_NC_REASON(treat.get(l.accountId)) : null) ?? docReason) : null;
      return { inputVatStatus: st, inputVatReason: reason };
    }),
  };
}

export { inputVatWarnings };

/** เหตุจากธงบัญชีเมื่อผู้ใช้เลือกเคลมไม่ได้เอง (บัญชีหมวดต้องห้าม) */
function TREATMENT_NC_REASON(t: string | null | undefined): string | null {
  const r = statusFromTreatment(t);
  return r && r.status === "NO_CLAIM" && r.explicitReason ? r.reason : null;
}


// ─────────────────── เลขรันเอกสาร (จองใน tx) ───────────────────
//
// 🔴 WO 8.1: เดิมไฟล์นี้มีสูตรของตัวเอง ซึ่งพัง 2 อย่าง
//    (1) ไม่อ่านตั้งค่าเลย ⇒ คำนำหน้า/รูปแบบ/นโยบายรีเซ็ตที่เจ้าของตั้งไว้ ไม่มีผลกับเอกสารรายจ่ายเลย
//    (2) ใช้ `date.getFullYear()/getMonth()` = TZ ของเครื่อง ⇒ บนเซิร์ฟเวอร์ UTC เอกสารที่ออกช่วง
//        00:00–07:00 เวลาไทยของวันที่ 1 จะถูกนับเป็นเดือนก่อน (เลขรันข้ามงวด)
//    ⇒ เรียก doc-numbering.ts ตัวเดียวกับฝั่งรายรับ

async function nextDocNo(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  date: Date,
): Promise<string> {
  return issueDocNo(tx, {
    tenantId,
    systemId,
    docType,
    fallbackPrefix: fallbackPrefixOf(docType),
    date,
  });
}

/**
 * เลขที่ "ถัดไป" ฝั่งรายจ่าย แบบดูอย่างเดียว (WO 1.3 · §5.2 B)
 * 🔴 อ่านอย่างเดียว ห้าม upsert — ร่างต้องไม่กินเลข (เลขจริงจองใน issueExpenseDoc/tx เท่านั้น)
 */
export async function previewNextExpenseDocNo(
  systemId: string,
  docType: AccountDocType,
  date: Date,
): Promise<string> {
  return peekDocNo(prisma, {
    systemId,
    docType,
    fallbackPrefix: fallbackPrefixOf(docType),
    date,
  });
}

// ─────────────────── list + filter tabs (§3.0.3) ───────────────────

export type ExpTab =
  | "recent"
  | "awaiting"
  | "paid"
  | "overdue"
  | "deduct"
  | "received"
  | "approved"
  | "awaiting_approval"
  | "awaiting_receive"
  | "all";

// แท็บที่แต่ละ docType แสดง (ตาม §3.0.3)
export function tabsFor(docType: AccountDocType): { key: ExpTab; label: string }[] {
  const recent = { key: "recent" as ExpTab, label: "ล่าสุด" };
  const all = { key: "all" as ExpTab, label: "ทั้งหมด" };
  switch (docType) {
    case "PURCHASE":
    case "EXPENSE":
      return [
        recent,
        { key: "awaiting", label: "รอชำระ" },
        { key: "paid", label: "ชำระแล้ว" },
        { key: "overdue", label: "พ้นกำหนด" },
        all,
      ];
    case "ASSET_PURCHASE":
      return [
        recent,
        { key: "awaiting", label: "รอชำระ" },
        { key: "overdue", label: "พ้นกำหนด" },
        { key: "received", label: "รับใบเสร็จแล้ว" },
        all,
      ];
    case "DEPOSIT_PAYMENT":
      return [
        recent,
        { key: "awaiting", label: "รอชำระ" },
        { key: "overdue", label: "พ้นกำหนด" },
        { key: "deduct", label: "รอหักมัดจำ" },
        all,
      ];
    case "PURCHASE_ORDER":
    case "ASSET_PURCHASE_ORDER":
      return [
        recent,
        { key: "awaiting_approval", label: "รออนุมัติ" },
        { key: "approved", label: "อนุมัติแล้ว" },
        all,
      ];
    case "PURCHASE_TAX_INVOICE":
      return [
        recent,
        { key: "awaiting_receive", label: "รอรับ" },
        { key: "received", label: "รับแล้ว" },
        all,
      ];
    default: // CNR / DNR / COMBINED_PAYMENT
      return [recent, all];
  }
}

export async function listExpenseDocs(
  tenantId: string,
  systemId: string,
  docType: AccountDocType,
  opts?: { tab?: ExpTab; take?: number },
) {
  const tab = opts?.tab ?? "recent";
  const where: Prisma.AccountDocumentWhereInput = { tenantId, systemId, docType };
  switch (tab) {
    case "awaiting":
      where.status = { in: ["AWAITING_PAYMENT", "PARTIAL"] };
      break;
    case "paid":
      where.status = "PAID";
      break;
    case "deduct":
      where.status = "AWAITING_DEDUCT";
      break;
    case "received":
      where.status = "RECEIVED";
      break;
    case "approved":
      where.status = "APPROVED";
      break;
    case "awaiting_approval":
      where.status = "AWAITING_APPROVAL";
      break;
    case "awaiting_receive":
      where.status = "AWAITING_RECEIVE";
      break;
  }
  const rows = await prisma.accountDocument.findMany({
    where,
    orderBy: tab === "recent" ? { updatedAt: "desc" } : { issueDate: "desc" },
    take: opts?.take ?? 100,
    include: { contact: true },
  });
  if (tab === "overdue") return rows.filter((r) => isOverdue(r));
  return rows;
}

// ─── รายการเอกสารฝั่งจ่ายแบบกรอง/เรียง/แบ่งหน้า ฝั่ง server (WO 1.1 — analogous ของ service.ts:listDocumentsPaged) ───
// `listExpenseDocs` ด้านบนคงไว้เหมือนเดิม (ยังมี caller เก่าใช้) — ตัวนี้คือฟังก์ชันแยกสำหรับหน้ารายการ V2
// (DocListPage) ที่ต้องการ tabCounts + total + pageCount แบบเดียวกับฝั่งรายรับ ไม่ใช่ take-500-แล้ว-filter-ใน-JS

export type ListExpenseDocsInput = {
  docType: AccountDocType;
  status?: DocStatusFilter;
  q?: string;
  contactId?: string;
  from?: Date | string;
  to?: Date | string;
  page?: number;
  pageSize?: number;
  sort?: DocSort;
  sortDir?: "asc" | "desc";
  excludeOverdue?: boolean;
  /** ACC T3 merge ▸ ตัดใบมัดจำที่คืน/ริบ (แท็บ "หักมัดจำครบแล้ว") ◂ */
  excludeDepositSettled?: boolean;
  /** ACC T2 ▸ ข้ามการนับ tabCounts (ผู้เรียกนับแท็บเองด้วย computeListTabCounts) — ดู service.ts ListDocumentsInput ◂ */
  skipStatusCounts?: boolean;
};

export type ExpDocTabCounts = Partial<Record<AccountDocStatus, number>> & { ALL: number; OVERDUE: number };

export type ListExpenseDocsPage = {
  rows: Prisma.AccountDocumentGetPayload<{ include: { contact: { select: { id: true; name: true } } } }>[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  tabCounts: ExpDocTabCounts;
};


export async function listExpenseDocsPaged(
  tenantId: string,
  systemId: string,
  input: ListExpenseDocsInput,
): Promise<ListExpenseDocsPage> {
  const now = accountNow();
  const pageSize = clampPageSize(input.pageSize);
  const page = clampPage(input.page);
  const q = clampSearch(input.q);
  const from = parseDay(input.from, false);
  const to = parseDay(input.to, true);

  const base: Prisma.AccountDocumentWhereInput = {
    tenantId,
    systemId,
    docType: input.docType,
    ...(input.contactId ? { contactId: input.contactId } : {}),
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
    AND: [base, statusWhere, ...(input.excludeOverdue ? [{ NOT: overdueWhere(now) }] : []), ...(input.excludeDepositSettled ? [{ NOT: depositSettledWhere() }] : [])],
  };

  const [rows, total, grouped, overdueCount] = await Promise.all([
    prisma.accountDocument.findMany({
      where,
      include: { contact: { select: { id: true, name: true } } },
      orderBy: docSortOrder(input.sort, input.sortDir),
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.accountDocument.count({ where }),
    // ACC T2 (งบ query) ▸ หน้ารายการ V2 นับแท็บเองด้วย computeListTabCounts ⇒ ข้าม 2 SQL นี้ได้ (ดู service.ts skipStatusCounts) ◂
    input.skipStatusCounts ? Promise.resolve([] as { status: AccountDocStatus; _count: { _all: number } }[]) : prisma.accountDocument.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    input.skipStatusCounts ? Promise.resolve(0) : prisma.accountDocument.count({ where: { AND: [base, overdueWhere(now)] } }),
  ]);

  const tabCounts: ExpDocTabCounts = { ALL: 0, OVERDUE: overdueCount };
  for (const g of grouped) {
    tabCounts[g.status] = g._count._all;
    tabCounts.ALL += g._count._all;
  }

  return {
    rows,
    total,
    page,
    pageSize,
    pageCount: Math.max(Math.ceil(total / pageSize), 1),
    tabCounts,
  };
}

export function getExpenseDoc(tenantId: string, systemId: string, id: string) {
  return prisma.accountDocument.findFirst({
    where: { id, tenantId, systemId },
    include: {
      lines: { orderBy: { sortOrder: "asc" }, include: { account: true } },
      payments: { where: { voidedAt: null }, orderBy: { paidAt: "asc" } },
      contact: true,
      relationsFrom: { include: { to: true } },
      relationsTo: { include: { from: true } },
    },
  });
}

// บัญชีค่าใช้จ่าย/ต้นทุน สำหรับ picker บรรทัด EXPENSE
export function listExpenseAccounts(systemId: string) {
  return prisma.accountLedger.findMany({
    where: { systemId, archivedAt: null, type: { in: ["EXPENSE", "COGS"] } },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, vatTreatment: true },
  });
}

// บัญชีสินทรัพย์ถาวร (16xx) สำหรับ ASSET_PURCHASE
export function listAssetAccounts(systemId: string) {
  return prisma.accountLedger.findMany({
    where: { systemId, archivedAt: null, type: "ASSET", code: { startsWith: "16" } },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
}

// ─────────────────── สร้างเอกสาร (DRAFT) ───────────────────

export type ExpLineInput = LineInput & {
  accountId?: string | null; // EXPENSE: หมวดบัญชี · ASSET_PURCHASE: บัญชีสินทรัพย์
  productId?: string | null; // PURCHASE: อ้างสินค้า
  /** ACC T1.4 — สถานะภาษีซื้อของบรรทัด (ไม่ส่ง = ธงของบัญชี → ตามใบ) + รหัสเหตุเมื่อเคลมไม่ได้ */
  inputVatStatus?: InputVatStatus | null;
  inputVatReason?: string | null;
  /** ACC T1.2 — ฝั่งขายเท่านั้น: ชนิดบรรทัด สินค้า/บริการ (ไม่ส่ง = ตามชนิดสินค้า/ชนิดเริ่มของใบ) · ฝั่งซื้อไม่ใช้ */
  lineKind?: "GOODS" | "SERVICE" | null;
};

// ─────────────────── มัดจำจ่าย (DP) → หักในบันทึกซื้อ/ค่าใช้จ่าย (§5.2 D) ───────────────────
// mirror ของฝั่งขาย (service.listDeductibleDeposits + depositAvailable) แต่เป็น DEPOSIT_PAYMENT
// ยอดที่ยังหักได้ = grandTotal ของใบมัดจำ − Σ relation DEPOSIT_APPLY ที่ยังไม่ถูกยกเลิก

async function paidDepositAvailable(
  db: Prisma.TransactionClient | typeof prisma,
  systemId: string,
  depositId: string,
  excludeToId?: string,
): Promise<number> {
  const dep = await db.accountDocument.findFirst({
    where: { id: depositId, systemId, docType: "DEPOSIT_PAYMENT" },
    select: { grandTotal: true },
  });
  if (!dep) return 0;
  const applies = await db.accountDocumentRelation.findMany({
    where: { systemId, fromId: depositId, type: "DEPOSIT_APPLY", ...(excludeToId ? { toId: { not: excludeToId } } : {}) },
    include: { to: { select: { status: true } } },
  });
  let used = 0;
  for (const r of applies)
    if (r.to.status !== "VOIDED" && r.to.status !== "CANCELLED") used += r.amount ?? 0;
  return Math.max(0, dep.grandTotal - used);
}

// ยอดที่ยังลดหนี้ได้ของเอกสารเดิม (CNR cap, WO 1.6) = grandTotal ต้นทาง (PUR/EXP) − ที่จ่ายแล้ว
// − Σ ใบรับลดหนี้ที่ออกแล้วอ้างต้นทางนี้ — mirror ของ `creditAvailable` ฝั่งขาย (service.ts) แต่คิดจาก AP แทน AR
export async function creditAvailableExpense(
  db: Prisma.TransactionClient | typeof prisma,
  systemId: string,
  sourceDocId: string,
  excludeId?: string,
): Promise<number> {
  const src = await db.accountDocument.findFirst({
    where: { id: sourceDocId, systemId },
    select: { grandTotal: true, paidTotal: true },
  });
  if (!src) return 0;
  const priorCnrs = await db.accountDocument.findMany({
    where: {
      systemId,
      docType: "CREDIT_NOTE_RECEIVED",
      sourceDocId,
      status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { grandTotal: true },
  });
  const used = priorCnrs.reduce((s, c) => s + c.grandTotal, 0);
  return Math.max(0, src.grandTotal - src.paidTotal - used);
}

/** WO 1.6 — เวอร์ชันไม่ต้องมี tx ให้ DocEditorPage เรียกแสดง "cap-line" ได้โดยไม่ต้อง import prisma เอง (F5) */
export function creditAvailableExpenseNow(systemId: string, sourceDocId: string, excludeId?: string): Promise<number> {
  return creditAvailableExpense(prisma, systemId, sourceDocId, excludeId);
}

export type DeductibleDeposit = {
  id: string;
  docNo: string | null;
  contactId: string | null;
  issueDate: Date;
  available: number;
  /** ยอดที่เอกสารที่กำลังแก้อยู่หักไว้แล้ว (WO 1.4 — ใช้เติมค่าเริ่มต้นใน modal) */
  appliedHere: number;
};

/**
 * ใบจ่ายเงินมัดจำที่ยังหักได้ (picker "เลือกเงินมัดจำ" §5.2 D ในฟอร์มบันทึกซื้อ/ค่าใช้จ่าย)
 * contactId = undefined → คืนทุกผู้ขาย (ฟอร์มกรองเองตามผู้ขายที่เลือก — ผู้ขายยังเปลี่ยนได้ระหว่างกรอก)
 */
export async function listDeductiblePaidDeposits(
  tenantId: string,
  systemId: string,
  contactId?: string,
  /** WO 1.4: เอกสารที่กำลังแก้ — ยอดที่ใบนี้หักไว้ไม่นับว่า "ถูกใช้ไปแล้ว" */
  excludeDocId?: string,
): Promise<DeductibleDeposit[]> {
  const deposits = await prisma.accountDocument.findMany({
    where: {
      tenantId,
      systemId,
      docType: "DEPOSIT_PAYMENT",
      status: "AWAITING_DEDUCT",
      ...(contactId ? { contactId } : {}),
    },
    select: { id: true, docNo: true, contactId: true, issueDate: true },
    orderBy: { issueDate: "asc" },
  });
  const out: DeductibleDeposit[] = [];
  for (const d of deposits) {
    const available = await paidDepositAvailable(prisma, systemId, d.id, excludeDocId);
    let appliedHere = 0;
    if (excludeDocId) {
      const here = await prisma.accountDocumentRelation.findFirst({
        where: { systemId, fromId: d.id, toId: excludeDocId, type: "DEPOSIT_APPLY" },
        select: { amount: true },
      });
      appliedHere = here?.amount ?? 0;
    }
    if (available > 0)
      out.push({ id: d.id, docNo: d.docNo, contactId: d.contactId, issueDate: d.issueDate, available, appliedHere });
  }
  return out;
}

/** docType ที่หักเงินมัดจำจ่ายได้ (ตาม §5.2 D: PUR/EXP ฝั่งจ่าย) */
const DEPOSIT_DEDUCTIBLE_TYPES: readonly AccountDocType[] = ["PURCHASE", "EXPENSE"];

/**
 * WO 1.4 §5.2 D (ฝั่งจ่าย) — ตั้ง "หักเงินมัดจำจ่าย" ของร่างใหม่ทั้งชุด (หลายใบ · บางส่วนได้)
 * กระจกของ `service.setDocDeposits` — กติกาเดียวกันเป๊ะ ต่างแค่ DEPOSIT_PAYMENT/ผู้ขาย
 */
export async function setExpenseDocDeposits(
  tenantId: string,
  systemId: string,
  docId: string,
  picks: { depositId: string; amountSatang: number }[],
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
      if (!DEPOSIT_DEDUCTIBLE_TYPES.includes(doc.docType))
        throw new Error("เอกสารชนิดนี้หักเงินมัดจำไม่ได้");

      await tx.accountDocumentRelation.deleteMany({ where: { systemId, toId: docId, type: "DEPOSIT_APPLY" } });
      const vatRounding = await draftVatRoundingFor(tx, systemId, doc, settings.vatRounding); // TAXOPT F2 ◂

      const lineInputs = doc.lines.map((l) => ({
        description: l.description,
        qty: Number(l.qty),
        unitPrice: l.unitPrice,
        discount: l.discount,
        vatRateBp: l.vatRateBp,
      }));
      const gross = computeTotals({
        lines: lineInputs,
        discountAmount: doc.discountAmount,
        depositDeducted: 0,
        vatMode: doc.vatMode,
        vatRegistered: settings.vatRegistered,
        vatRateBp: settings.vatRateBp,
        vatRounding,
      }).grandTotal;

      let total = 0;
      const seen = new Set<string>();
      for (const p of picks) {
        const amount = Math.round(p.amountSatang);
        if (amount <= 0) continue;
        if (seen.has(p.depositId)) throw new Error("เลือกใบมัดจำใบเดียวกันซ้ำ");
        seen.add(p.depositId);
        const dep = await tx.accountDocument.findFirst({
          where: { id: p.depositId, tenantId, systemId, docType: "DEPOSIT_PAYMENT" },
          select: { id: true, docNo: true, status: true, contactId: true },
        });
        if (!dep) throw new Error("ไม่พบใบจ่ายเงินมัดจำที่เลือก");
        if (dep.status !== "AWAITING_DEDUCT") throw new Error("ใบมัดจำที่เลือกไม่พร้อมใช้ (ต้องอยู่สถานะรอหักมัดจำ)");
        if (dep.contactId !== doc.contactId) throw new Error("ใบมัดจำไม่ใช่ของผู้ขายรายเดียวกัน");
        const avail = await paidDepositAvailable(tx, systemId, dep.id, docId);
        if (amount > avail) throw new Error(`ยอดหักเกินยอดคงเหลือของใบมัดจำ ${dep.docNo ?? ""}`);
        total += amount;
        await tx.accountDocumentRelation.create({
          data: { tenantId, systemId, fromId: dep.id, toId: docId, type: "DEPOSIT_APPLY", amount },
        });
      }
      if (total > gross) throw new Error("ยอดหักมัดจำรวมเกินยอดเอกสาร");

      const totals = computeTotals({
        lines: lineInputs,
        discountAmount: doc.discountAmount,
        depositDeducted: total,
        vatMode: doc.vatMode,
        vatRegistered: settings.vatRegistered,
        vatRateBp: settings.vatRateBp,
        vatRounding,
      });
      await tx.accountDocument.update({
        where: { id: docId },
        data: {
          vatRounding,
          depositDeducted: total,
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
        },
      });
      return { depositDeducted: total, grandTotal: totals.grandTotal };
    });
    return { ok: true, ...res };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกการหักมัดจำไม่สำเร็จ") };
  }
}

export async function createExpenseDoc(input: {
  tenantId: string;
  systemId: string;
  docType: AccountDocType;
  contactId?: string | null;
  issueDate?: Date;
  dueDate?: Date | null;
  vatMode?: AccountVatMode;
  vatPurchaseMode?: VatPurchaseMode;
  /** ACC T1.4 — สถานะภาษีซื้อของทั้งใบ (ชนะ vatPurchaseMode) · ไม่ส่งทั้งคู่ = ค่าเริ่มตามคู่ค้า/ธงบัญชี */
  inputVatStatus?: InputVatStatus | null;
  discountAmount?: number;
  note?: string | null;
  adjustReason?: string | null;
  adjustReasonCode?: string | null; // ACC T2.3 ◂
  /** ACC T2.3 — ใบลด/เพิ่มหนี้ที่ได้รับ: วันที่เอกสารของผู้ขาย (เลขที่ = reference) */
  vendorInvoiceDate?: Date | null;
  sourceDocId?: string | null;
  /** ใบจ่ายเงินมัดจำ (DP) ที่จะหักในเอกสารนี้ — เฉพาะ PURCHASE/EXPENSE ของผู้ขายรายเดียวกัน */
  depositPaymentId?: string | null;
  lines: ExpLineInput[];
  createdById?: string | null;
  // ── WO 1.8 (นำเข้า CSV) · additive · optional — ไม่ส่ง = พฤติกรรมเดิมเป๊ะ (source MANUAL, tags []) ──
  source?: AccountDocSource;
  tags?: string[];
  refType?: string | null;
  refId?: string | null;
}) {
  await assertDocRefs(input.tenantId, input.systemId, input); // audit 1214 S2-A (R2 กลาง 2) ◂
  const settings = await getSettings(input.tenantId, input.systemId);
  const reqVatMode: AccountVatMode = !settings.vatRegistered
    ? "NONE"
    : input.vatMode ?? "EXCLUDE";
  // ACC T1.4: ไม่ส่งโหมด ⇒ ค่าเริ่มตามคู่ค้า/ธงบัญชี (เดิม "CLAIM" เงียบ ๆ — C1)
  const explicitDoc = input.inputVatStatus ?? statusFromPurchaseMode(input.vatPurchaseMode);
  const ivr = await resolveInputVat(prisma, {
    systemId: input.systemId,
    docType: input.docType,
    vatRegistered: settings.vatRegistered,
    contactId: input.contactId ?? null,
    explicitDoc,
    lines: input.lines,
    settings: settings.doc.inputVat,
  });
  const { vatMode, vatTiming } = ivr.docStatus
    ? { vatMode: reqVatMode, vatTiming: (ivr.docStatus === "PENDING" ? "ON_PAYMENT" : "ON_ISSUE") as AccountVatTiming }
    : vatFieldsFor(!settings.vatRegistered ? "NO_CLAIM" : (input.vatPurchaseMode ?? "CLAIM"), reqVatMode);
  const issueDate = input.issueDate ?? new Date();
  // §9.3 ล็อกข้อมูลก่อนวันที่ (ฝั่งรายจ่าย — กติกาเดียวกับฝั่งรายรับ)
  assertNotLockedWith(settings.policy.lockBeforeDate, issueDate);
  return prisma.$transaction(async (tx) => {
    // หักเงินมัดจำจ่าย — ใบมัดจำต้องเป็นของผู้ขายรายเดียวกัน + อยู่สถานะรอหักมัดจำ + ยังมียอดเหลือ
    let depositDeducted = 0;
    let depositDocId: string | null = null;
    if (input.depositPaymentId && DEPOSIT_DEDUCTIBLE_TYPES.includes(input.docType)) {
      const dep = await tx.accountDocument.findFirst({
        where: { id: input.depositPaymentId, systemId: input.systemId, docType: "DEPOSIT_PAYMENT" },
        select: { id: true, status: true, contactId: true },
      });
      if (dep && dep.status === "AWAITING_DEDUCT" && dep.contactId === (input.contactId ?? null)) {
        depositDeducted = await paidDepositAvailable(tx, input.systemId, dep.id);
        depositDocId = depositDeducted > 0 ? dep.id : null;
      }
    }
    const vatRounding = await draftVatRoundingFor(tx, input.systemId, { docType: input.docType, sourceDocId: input.sourceDocId }, settings.vatRounding); // TAXOPT F2 ◂
    const totals = computeTotals({
      lines: input.lines,
      discountAmount: input.discountAmount,
      depositDeducted,
      vatMode,
      vatRegistered: settings.vatRegistered,
      vatRateBp: settings.vatRateBp,
      vatRounding,
    });
    const doc = await tx.accountDocument.create({
      data: {
        tenantId: input.tenantId,
        systemId: input.systemId,
        docType: input.docType,
        status: "DRAFT",
        direction: "IN",
        issueDate,
        dueDate: input.dueDate ?? null,
        contactId: input.contactId ?? null,
        vatMode,
        vatRounding,
        vatTiming,
        taxPointBasis: vatTiming,
        discountAmount: input.discountAmount ?? 0,
        depositDeducted,
        subTotal: totals.subTotal,
        vatAmount: totals.vatAmount,
        grandTotal: totals.grandTotal,
        note: input.note ?? null,
        adjustReason: input.adjustReason ?? null,
        adjustReasonCode: adjustReasonOf(input.adjustReasonCode)?.code ?? null, // ACC T2.3 ◂
        ...(input.vendorInvoiceDate ? { vendorInvoiceDate: input.vendorInvoiceDate } : {}), // ACC T2.3 ◂
        sourceDocId: input.sourceDocId ?? null,
        createdById: input.createdById ?? null,
        source: input.source ?? "MANUAL",
        tags: input.tags ?? [],
        refType: input.refType ?? null,
        refId: input.refId ?? null,
        inputVatStatus: ivr.docStatus,
        lines: {
          create: input.lines.map((l, i) => ({
            inputVatStatus: ivr.lines[i]?.inputVatStatus ?? null,
            inputVatReason: ivr.lines[i]?.inputVatReason ?? null,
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
            accountId: l.accountId ?? null,
            productId: l.productId ?? null,
          })),
        },
      },
    });
    if (depositDocId && depositDeducted > 0) {
      await tx.accountDocumentRelation.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.systemId,
          fromId: depositDocId,
          toId: doc.id,
          type: "DEPOSIT_APPLY",
          amount: depositDeducted,
        },
      });
    }
    // WO 1.6 §5.2 J — เอกสารอ้างอิงจาก wizard ขั้น ① (CNR/DNR) — mirror ของ service.ts createDocument
    if (input.sourceDocId && (input.docType === "CREDIT_NOTE_RECEIVED" || input.docType === "DEBIT_NOTE_RECEIVED")) {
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

// แก้เอกสาร — DRAFT เท่านั้น
export async function updateExpenseDoc(
  tenantId: string,
  systemId: string,
  id: string,
  input: {
    contactId?: string | null;
    issueDate?: Date;
    dueDate?: Date | null;
    vatMode?: AccountVatMode;
    vatPurchaseMode?: VatPurchaseMode;
    /** ACC T1.4 — สถานะภาษีซื้อของทั้งใบ · ไม่ส่ง = คงค่าเดิม (ใบที่ยังไม่มีสถานะ = ค่าเริ่มตามคู่ค้า) */
    inputVatStatus?: InputVatStatus | null;
    discountAmount?: number;
    note?: string | null;
    adjustReason?: string | null;
    adjustReasonCode?: string | null; // ACC T2.3 ◂
    vendorInvoiceDate?: Date | null; // ACC T2.3 ◂
    lines?: ExpLineInput[];
  },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const settings = await getSettings(tenantId, systemId);
  try {
    await assertDocRefs(tenantId, systemId, { contactId: input.contactId, lines: input.lines }); // audit 1214 S2-A (R2 กลาง 2) ◂
    await prisma.$transaction(async (tx) => {
      // audit 1214 RV2 (MF1 · SF4) ▸ ล็อกแถวก่อนอ่าน (แก้ ∥ ออก ไม่เขียนทับใบที่เพิ่งออก) + ต้องเป็นเอกสารฝั่งจ่ายจริง
      //   (เดิมโหลดด้วย id อย่างเดียว ⇒ ผู้มีแต่สิทธิ์ฝั่งจ่ายเขียนทับร่างใบเสนอราคา/ใบแจ้งหนี้ได้) ◂
      await lockDocumentRow(tx, tenantId, systemId, id);
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (!isExpenseDocType(doc.docType)) throw new Error("ไม่ใช่เอกสารฝั่งจ่าย");
      if (doc.status !== "DRAFT") throw new Error("เอกสารที่ออกแล้วแก้ไขไม่ได้ — ใช้ยกเลิก/ออกใบใหม่");
      // §9.3: ล็อกทั้งวันที่เดิมและวันที่ใหม่ (กันย้ายเอกสารเข้า/ออกจากช่วงที่ล็อก)
      assertNotLockedWith(settings.policy.lockBeforeDate, doc.issueDate);
      if (input.issueDate) assertNotLockedWith(settings.policy.lockBeforeDate, input.issueDate);
      const reqVatMode: AccountVatMode = !settings.vatRegistered
        ? "NONE"
        : input.vatMode ?? doc.vatMode;
      // ACC T1.4: สถานะใบ = ที่ส่งมา → ค่าเดิมของร่าง → (ร่างก่อน T1.4) ค่าเริ่มตามคู่ค้า
      //   input.inputVatStatus: ค่า = เลือกเอง · null = "ตามค่าเริ่ม" (ฟอร์ม V2 — คิดใหม่จากคู่ค้าปัจจุบัน) · undefined = คงค่าเดิมของร่าง
      const explicitDoc =
        input.inputVatStatus !== undefined
          ? input.inputVatStatus
          : (statusFromPurchaseMode(input.vatPurchaseMode) ?? (isInputVatStatus(doc.inputVatStatus) ? doc.inputVatStatus : null));
      const curLines = input.lines
        ? null
        : await tx.accountDocumentLine.findMany({ where: { documentId: id }, orderBy: { sortOrder: "asc" }, select: { accountId: true, inputVatStatus: true, inputVatReason: true } });
      const ivr = await resolveInputVat(tx, {
        systemId,
        docType: doc.docType,
        vatRegistered: settings.vatRegistered,
        contactId: input.contactId === undefined ? doc.contactId : input.contactId,
        explicitDoc,
        lines: input.lines ?? (curLines ?? []).map((l) => ({ accountId: l.accountId, inputVatStatus: l.inputVatStatus, inputVatReason: l.inputVatReason })),
        settings: settings.doc.inputVat,
      });
      const legacyMode: VatPurchaseMode = !settings.vatRegistered
        ? "NO_CLAIM"
        : input.vatPurchaseMode ??
          (doc.vatMode === "NONE"
            ? "NO_CLAIM"
            : doc.vatTiming === "ON_PAYMENT"
              ? "AWAITING"
              : "CLAIM");
      const { vatMode, vatTiming } = ivr.docStatus
        ? { vatMode: reqVatMode, vatTiming: (ivr.docStatus === "PENDING" ? "ON_PAYMENT" : "ON_ISSUE") as AccountVatTiming }
        : vatFieldsFor(legacyMode, reqVatMode);
      if (curLines && ivr.docStatus) {
        // บรรทัดเดิม (ไม่ได้ส่งมาแก้): เติมเหตุ/สถานะตามสถานะใบใหม่
        const rows = await tx.accountDocumentLine.findMany({ where: { documentId: id }, orderBy: { sortOrder: "asc" }, select: { id: true } });
        for (let i = 0; i < rows.length; i++)
          await tx.accountDocumentLine.update({ where: { id: rows[i]!.id }, data: { inputVatStatus: ivr.lines[i]?.inputVatStatus ?? null, inputVatReason: ivr.lines[i]?.inputVatReason ?? null } });
      }
      const discountAmount = input.discountAmount ?? doc.discountAmount;
      await tx.accountDocument.update({
        where: { id },
        data: {
          contactId: input.contactId === undefined ? doc.contactId : input.contactId,
          issueDate: input.issueDate ?? doc.issueDate,
          dueDate: input.dueDate === undefined ? doc.dueDate : input.dueDate,
          vatMode,
          vatTiming,
          taxPointBasis: vatTiming,
          inputVatStatus: ivr.docStatus,
          discountAmount,
          note: input.note === undefined ? doc.note : input.note,
          adjustReason: input.adjustReason === undefined ? doc.adjustReason : input.adjustReason,
          adjustReasonCode: input.adjustReasonCode === undefined ? doc.adjustReasonCode : (adjustReasonOf(input.adjustReasonCode)?.code ?? null), // ACC T2.3 ◂
          ...(input.vendorInvoiceDate !== undefined ? { vendorInvoiceDate: input.vendorInvoiceDate } : {}), // ACC T2.3 ◂
        },
      });
      if (input.lines) {
        await tx.accountDocumentLine.deleteMany({ where: { documentId: id } });
        await tx.accountDocumentLine.createMany({
          data: input.lines.map((l, i) => ({
            tenantId,
            systemId,
            documentId: id,
            sortOrder: i,
            inputVatStatus: ivr.lines[i]?.inputVatStatus ?? null,
            inputVatReason: ivr.lines[i]?.inputVatReason ?? null,
            description: l.description,
            qty: l.qty,
            unitName: l.unitName ?? null,
            unitPrice: l.unitPrice,
            discount: l.discount ?? 0,
            vatRateBp: l.vatRateBp ?? settings.vatRateBp,
            amount: lineAmount(l),
            accountId: l.accountId ?? null,
            productId: l.productId ?? null,
          })),
        });
      }
      const lines = await tx.accountDocumentLine.findMany({ where: { documentId: id } });
      const lineInputs = lines.map((l) => ({
        description: l.description,
        qty: Number(l.qty),
        unitPrice: l.unitPrice,
        discount: l.discount,
        vatRateBp: l.vatRateBp,
      }));
      // WO 1.2: ยอดหักมัดจำที่เลือกไว้ตอนสร้างต้องอยู่ในสูตรด้วย ไม่งั้นแก้ร่างแล้ว grandTotal เด้งกลับเป็นยอดก่อนหัก
      // (แก้บรรทัดจนยอดเอกสารเล็กกว่ามัดจำ → clamp ทั้งเอกสารและ relation ให้เท่ากัน กัน GL ไม่ balance ตอนออก)
      let depositDeducted = doc.depositDeducted;
      const vatRounding = await draftVatRoundingFor(tx, systemId, doc, settings.vatRounding); // TAXOPT F2 ▸ ร่างคิดใหม่ตามค่าปัจจุบันของสมุด ◂
      if (depositDeducted > 0) {
        const gross = computeTotals({
          lines: lineInputs,
          discountAmount,
          vatMode,
          vatRegistered: settings.vatRegistered,
          vatRateBp: settings.vatRateBp,
          vatRounding,
        }).grandTotal;
        if (depositDeducted > gross) {
          depositDeducted = gross;
          await tx.accountDocumentRelation.updateMany({
            where: { systemId, toId: id, type: "DEPOSIT_APPLY" },
            data: { amount: depositDeducted },
          });
        }
      }
      const totals = computeTotals({
        lines: lineInputs,
        discountAmount,
        depositDeducted,
        vatMode,
        vatRegistered: settings.vatRegistered,
        vatRateBp: settings.vatRateBp,
        vatRounding,
      });
      await tx.accountDocument.update({
        where: { id },
        data: {
          vatRounding,
          depositDeducted,
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
        },
      });
    });
    // ACC T6.5 ▸ ร่างสกุลต่างประเทศ: คิดบาทใหม่จากราคาที่เพิ่งบันทึก (สกุลเอกสาร) ◂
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

// snapshot ผู้ติดต่อ (freeze พ้น DRAFT) — รวม legalType (M4: ภงด 3/53 ไม่ขยับย้อนหลัง)
function contactSnapshot(c: {
  name: string;
  taxId: string | null;
  legalType?: AccountLegalType;
  branchCode: string | null;
  branchName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxIdCountry?: string | null;
  country?: string | null;
  legalEntityType?: string | null;
} | null) {
  if (!c) return undefined;
  return {
    name: c.name,
    taxId: c.taxId,
    legalType: c.legalType,
    branchCode: c.branchCode,
    branchName: c.branchName,
    address: c.address,
    phone: c.phone,
    email: c.email,
    // ACC T3.4 ▸ ตรึงข้อมูลที่ตัวจับแบบ ภ.ง.ด. ใช้ (ต่างประเทศ · มูลนิธิ/สมาคม) — แบบของ 50 ทวิ ไม่ขยับย้อนหลัง ◂
    ...(c.taxIdCountry && c.taxIdCountry !== "TH" ? { taxIdCountry: c.taxIdCountry } : {}),
    ...(c.country && c.country !== "TH" ? { country: c.country } : {}),
    ...(c.legalEntityType && /มูลนิธิ|สมาคม/.test(c.legalEntityType) ? { legalEntityType: c.legalEntityType } : {}),
  };
}

// ─────────────────── ออกเอกสาร (บันทึกซื้อ/ค่าใช้จ่าย/สินทรัพย์/มัดจำ/CNR/DNR) ───────────────────
// DRAFT → มีผล: จองเลข + freeze snapshot + postDocument (§7.10 ฝั่งซื้อ)
// AWAITING โหมด VAT → สร้าง PURCHASE_TAX_INVOICE (รอรับใบกำกับ) โยง relation TAX_FOR
export async function issueExpenseDoc(
  tenantId: string,
  systemId: string,
  id: string,
  opts: {
    ack?: LegalAck | null;
    /**
     * audit 1214 RV2 (SF4 · MF2) — วงเงินรายคนของ "คนที่ออก" ตรวจซ้ำ **ใต้ล็อกแถว** (ยอดที่ออกจริง ไม่ใช่ยอดตอนตรวจนอกธุรกรรม)
     *   m = สิทธิ์ของคนนั้น (เพดาน `_maxApproveSatang`) · ไม่ส่ง = ไม่ตรวจ (ผู้เรียกภายในที่ตรวจเองแล้ว/ไม่มีเพดาน)
     *   m = null = ไม่รู้ตัวคน ⇒ ชนิดที่มีเพดานออกไม่ได้ (fail-closed)
     */
    personCap?: { m: import("@/lib/core/rbac").MembershipCtx | null };
  } = {},
): Promise<{ ok: true; docNo: string } | { ok: false; reason: string; legal?: LegalAckRequired }> {
  try {
    let docNo = "";
    await prisma.$transaction(async (tx) => {
      openDocNumbering(tx); // CRM C5.4-N ▸ ใบกำกับภาษีซื้อรอรับ จองเลขท้ายธุรกรรม (เลขของตัวเอกสารเอง = phase 2 · ยังจองที่เดิม) ◂
      await lockDocumentRow(tx, tenantId, systemId, id); // audit 1214 RV2 (SF4) ▸ ยอดที่ตรวจวงเงิน = ยอดที่ออก (แก้ร่างพร้อมกันรอจนออกเสร็จ) ◂
      const doc = await tx.accountDocument.findFirst({
        where: { id, tenantId, systemId },
        include: { lines: true, contact: true },
      });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.direction !== "IN") throw new Error("ไม่ใช่เอกสารฝั่งจ่าย");
      if (doc.status !== "DRAFT") throw new Error("เอกสารนี้ออกแล้ว");
      if (opts.personCap) {
        const { personCapRefusal } = await import("./approval-cap");
        const why = personCapRefusal(opts.personCap.m, doc.docType, doc.grandTotal);
        if (why) throw new Error(why);
      }
      if (doc.lines.length === 0) throw new Error("ต้องมีรายการอย่างน้อย 1 รายการ");
      // ACC merge ▸ ใบรับสินค้าออกผ่าน goods-receipt.issueGoodsReceipt เท่านั้น (รับเข้าคลัง · ไม่ตั้งเจ้าหนี้) ◂
      if ((doc.docType as string) === "GOODS_RECEIPT") throw new Error("ใบรับสินค้าออกได้จากปุ่ม \"ออกใบรับสินค้า (รับเข้าคลัง)\" เท่านั้น — ไม่ตั้งเจ้าหนี้");

      // ── CNR/DNR (WO 1.6, mirror F4 ฝั่งขาย): ไม่มีสาเหตุ = คำเตือน ADJUST_NOTE_REASON_MISSING (T0.4 · กดยืนยันผ่านได้) ·
      //    อ้างอิงเอกสารเดิมเป็นทางเลือก · CNR cap ≤ คงเหลือของเอกสารเดิม (PUR/EXP) **เฉพาะเมื่อมีการอ้างอิง**
      // ACC T1.4 — คำเตือนภาษีซื้อ (เคลมทั้งที่คู่ค้าไม่มีเลข / หมวดต้องห้าม = ต้องยืนยัน · อื่น ๆ แจ้งให้ทราบ)
      const accIds = [...new Set(doc.lines.map((l) => l.accountId).filter((x): x is string => !!x))];
      const treat = new Map(
        (accIds.length ? await tx.accountLedger.findMany({ where: { systemId, id: { in: accIds } }, select: { id: true, vatTreatment: true } }) : []).map((l) => [l.id, l.vatTreatment]),
      );
      const ivWarnings = inputVatWarnings(
        doc,
        doc.lines.map((l) => ({ ...l, accountTreatment: l.accountId ? treat.get(l.accountId) : null })),
        doc.contact ? { name: doc.contact.name, taxId: doc.contact.taxId } : null,
      );
      await (await import("./approval-chain")).assertApprovalCompleteInTx(tx, { tenantId, systemId }, doc); // ACC T6.7 ◂
      const threeWay = await (await import("./goods-receipt")).threeWayWarnings({ tenantId, systemId }, doc, tx); // ACC T6.11 ▸ จับคู่ PO–GR–ใบแจ้งหนี้ (คำเตือน) ◂
      await legalGateInTx(tx, tenantId, issueLegalWarnings(doc, null).concat(ivWarnings).concat(threeWay), opts.ack, { op: "account.doc.issue", targetType: "AccountDocument", targetId: id });
      if (doc.docType === "CREDIT_NOTE_RECEIVED" || doc.docType === "DEBIT_NOTE_RECEIVED") {
        if (doc.docType === "CREDIT_NOTE_RECEIVED" && doc.sourceDocId) {
          const cap = await creditAvailableExpense(tx, systemId, doc.sourceDocId, id);
          if (doc.grandTotal > cap + 1)
            throw new Error(`ยอดรับใบลดหนี้เกินยอดคงเหลือของเอกสารเดิม (คงเหลือ ฿${baht(cap)})`);
        }
      }

      // ── WO 1.2: ล็อกการหักเงินมัดจำจ่ายตอนออกเอกสาร (mirror F2 ฝั่งขาย) ──
      //    ตรวจว่าใบมัดจำยัง "รอหักมัดจำ" + ยอดไม่เกินคงเหลือ · หักครบแล้ว → ใบมัดจำเป็น DEDUCTED
      if (DEPOSIT_DEDUCTIBLE_TYPES.includes(doc.docType)) {
        const applies = await tx.accountDocumentRelation.findMany({
          where: { systemId, toId: id, type: "DEPOSIT_APPLY" },
        });
        for (const ap of applies) {
          const dep = await tx.accountDocument.findFirst({
            where: { id: ap.fromId, systemId, docType: "DEPOSIT_PAYMENT" },
            select: { id: true, status: true, grandTotal: true },
          });
          if (!dep || dep.status !== "AWAITING_DEDUCT")
            throw new Error("ใบจ่ายเงินมัดจำที่เลือกหักไม่พร้อมใช้ (ต้องอยู่สถานะรอหักมัดจำ)");
          const avail = await paidDepositAvailable(tx, systemId, dep.id, id);
          if ((ap.amount ?? 0) > avail + 1)
            throw new Error("ยอดหักมัดจำเกินยอดคงเหลือของใบจ่ายเงินมัดจำ");
          const usedAll = dep.grandTotal - (await paidDepositAvailable(tx, systemId, dep.id));
          if (usedAll >= dep.grandTotal)
            await tx.accountDocument.update({ where: { id: dep.id }, data: { status: "DEDUCTED" } });
        }
      }

      docNo = await nextDocNo(tx, tenantId, systemId, doc.docType, doc.issueDate);
      await tx.accountDocument.update({
        where: { id },
        data: {
          docNo,
          status: issueStatusFor(doc.docType),
          contactSnapshot: contactSnapshot(doc.contact) ?? undefined,
        },
      });
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);
      // โพสต์บัญชีฝั่งซื้อ (GL-P2P3 จัดการ mapping/1150-1155/16xx/เจ้าหนี้)
      // 🔴 ยกเว้นใบจ่ายเงินมัดจำ (DP): posting rule ของมันคือ Dr 1130 มัดจำจ่าย / Cr เงิน — เงินยังไม่ออกตอนออกเอกสาร
      //    ⇒ โพสต์ตอน "จ่ายครบ" ใน recordVendorPayment เหมือนใบรับมัดจำฝั่งขาย (service.ts DEPOSIT_RECEIPT)
      //    ถ้าโพสต์ที่นี่จะ Cr เงินซ้ำ 2 รอบ (ตอนออก + ตอนจ่าย) และ Dr 2100 ลอยโดยไม่เคยมี Cr 2100
      if (doc.docType !== "DEPOSIT_PAYMENT") await postDocument(ctx, id, tx);
      // VAT รอใบกำกับ → เปิดทะเบียนใบกำกับภาษีซื้อรอรับ
      //   ACC T1.4: ยอด = ภาษีซื้อที่พักจริงใน 1155 ของ JV ใบนี้ (บรรทัดที่ "รอใบกำกับ" เท่านั้น · หักส่วนมัดจำแล้ว) · ใบเก่า = เงื่อนไขเดิม
      if (doc.vatMode !== "NONE" && doc.vatAmount > 0 && (doc.docType === "PURCHASE" || doc.docType === "EXPENSE" || doc.docType === "ASSET_PURCHASE")) {
        const explicit = !!doc.inputVatStatus || doc.lines.some((l) => !!l.inputVatStatus);
        if (explicit) {
          const pend = (await pendingInputVatOf(ctx, [id], tx)).get(id) ?? 0;
          if (pend > 0) await createPendingTaxInvoice(tx, tenantId, systemId, { ...doc, vatAmount: pend }, docNo);
        } else if (doc.vatTiming === "ON_PAYMENT") {
          await createPendingTaxInvoice(tx, tenantId, systemId, doc, docNo);
        }
      }
      // WO C4: "ออกเอกสารแล้ว" ฝั่งซื้อ — คีย์เดียวกับฝั่งขาย (ผูก docId) ⇒ `createGroupDoc` ที่เรียกต่อไม่ยิงซ้ำ
      await emitDocumentIssued(tx, ctx, {
        id,
        docType: doc.docType,
        docNo,
        status: issueStatusFor(doc.docType),
        contactId: doc.contactId,
        grandTotal: doc.grandTotal,
        issueDate: doc.issueDate,
        source: doc.source,
      });
      await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย (LOCK ORDER ขั้น 7) ◂
    });
    return { ok: true, docNo };
  } catch (e) {
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "ออกเอกสารไม่สำเร็จ") };
  }
}

// สร้าง PURCHASE_TAX_INVOICE สถานะ AWAITING_RECEIVE (ยังไม่โพสต์ — โพสต์ตอน "รับแล้ว")
async function createPendingTaxInvoice(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  source: {
    id: string;
    contactId: string | null;
    contactSnapshot: unknown;
    vatMode: AccountVatMode;
    vatAmount: number;
  },
  sourceDocNo: string,
): Promise<void> {
  const issueDate = new Date();
  // CRM C5.4-N ▸ ยังไม่มีเลข — finalizeDocNos ของตัวห่อออกเลขท้ายธุรกรรม ◂
  const ptx = await tx.accountDocument.create({
    data: {
      tenantId,
      systemId,
      docType: "PURCHASE_TAX_INVOICE",
      status: "AWAITING_RECEIVE",
      direction: "IN",
      docNo: null,
      issueDate,
      contactId: source.contactId,
      contactSnapshot: (source.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatMode: source.vatMode,
      vatTiming: "ON_PAYMENT",
      taxPointBasis: "ON_PAYMENT",
      subTotal: 0,
      vatAmount: source.vatAmount,
      grandTotal: source.vatAmount,
      sourceDocId: source.id,
      note: `รอรับใบกำกับภาษีซื้อของ ${sourceDocNo}`,
      lines: {
        create: [
          {
            tenantId,
            systemId,
            sortOrder: 0,
            description: "ภาษีซื้อรอรับใบกำกับ (โอน 1155 → 1150 เมื่อรับใบจริง)",
            qty: 1,
            unitPrice: source.vatAmount,
            discount: 0,
            vatRateBp: 0,
            amount: source.vatAmount,
          },
        ],
      },
    },
  });
  deferDocNo(tx, {
    docId: ptx.id,
    tenantId,
    systemId,
    date: issueDate,
    series: { kind: "configured", docType: "PURCHASE_TAX_INVOICE", fallbackPrefix: fallbackPrefixOf("PURCHASE_TAX_INVOICE") },
  });
  await tx.accountDocumentRelation.create({
    data: { tenantId, systemId, fromId: source.id, toId: ptx.id, type: "TAX_FOR", amount: source.vatAmount },
  });
}

export type ReceivePurchaseTaxInvoiceInput = {
  /** วันที่ในใบกำกับของผู้ขาย · ไม่ส่ง = วันที่ลงภาษีซื้อ (ช่องทางเดิมที่ไม่ส่ง) */
  vendorInvoiceDate?: Date | null;
  /** เลขที่ใบกำกับของผู้ขาย → `reference` (≤35) */
  vendorInvoiceNo?: string | null;
  /** วันที่ลงภาษีซื้อ (เดือนภาษีที่เคลม) · ไม่ส่ง = วันนี้ (เดือนที่รับจริง) */
  claimDate?: Date | null;
  ack?: LegalAck | null;
};

/** เลขลำดับคีย์โพสต์ของ PTX (รับซ้ำหลังยกเลิกการรับ ⇒ คีย์ใหม่ — คีย์เดิมถูกกลับรายการแล้ว) */
async function nextPtxEvent(tx: Prisma.TransactionClient, systemId: string, id: string): Promise<string> {
  const n = await tx.accountJournalEntry.count({ where: { systemId, refType: "AccountDocument", refId: id, reversalOfId: null } });
  return n === 0 ? "ISSUE" : `RECEIVE${n + 1}`;
}

/** โหลด PTX ที่รอรับ + ล็อกแถว · ปรับยอดให้ตรงกับภาษีซื้อที่ยังพักจริงของสายเอกสาร (GL) */
async function loadPendingPtx(tx: Prisma.TransactionClient, tenantId: string, systemId: string, id: string) {
  const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
  if (!doc) throw new Error("ไม่พบเอกสาร");
  if (doc.docType !== "PURCHASE_TAX_INVOICE") throw new Error("ไม่ใช่ใบกำกับภาษีซื้อ");
  if (doc.status !== "AWAITING_RECEIVE") throw new Error("สถานะไม่ถูกต้อง (ต้องรอรับ)");
  let vat = doc.vatAmount;
  let base = doc.subTotal;
  if (doc.sourceDocId) {
    const pend = (await pendingInputVatOf({ tenantId, systemId }, [doc.sourceDocId], tx)).get(doc.sourceDocId) ?? 0;
    vat = Math.max(0, pend);
    // ฐานภาษีของใบกำกับซื้อ (รายงานภาษีซื้อ/ภ.พ.30 แสดงมูลค่า) = ฐานของใบต้นทางตามสัดส่วน VAT ที่ย้าย
    const src = await tx.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId }, select: { subTotal: true, discountAmount: true, vatAmount: true } });
    if (src && src.vatAmount > 0) base = Math.round(((src.subTotal - src.discountAmount) * vat) / src.vatAmount);
  }
  return { doc, vat, base };
}

// ใบกำกับภาษีซื้อ "รับแล้ว" → RECEIVED + postDocument (โอน 1155 → 1150 เคลม VAT)
//   ACC T1.5: เก็บวันที่ในใบ + วันที่ลงภาษีซื้อ (ค่าเริ่ม = วันนี้ = เดือนที่รับจริง) · JV ลงวันที่ลงภาษีซื้อ
//   เคลมข้ามเดือน: ข้อความ "ถือเป็นภาษีซื้อในเดือนภาษี…" · เกินเพดานตารางค่ากฎหมาย / ก่อนเดือนใบ = คำเตือนที่ต้องยืนยัน (ไม่บล็อก)
export async function receivePurchaseTaxInvoice(
  tenantId: string,
  systemId: string,
  id: string,
  input: ReceivePurchaseTaxInvoiceInput = {},
): Promise<{ ok: true; lateNote: string | null; warnings: LegalWarning[] } | { ok: false; reason: string; legal?: LegalAckRequired }> {
  try {
    const res = await prisma.$transaction(async (tx) => {
      const { vat, base } = await loadPendingPtx(tx, tenantId, systemId, id);
      const claimDate = input.claimDate ?? accountNow();
      // audit 1214 R3 ต่ำ ▸ ไม่กรอกวันที่ใบกำกับผู้ขาย = วันที่ของรายการรอรับ (วันซื้อ · ใบกำกับออกไม่ก่อนการซื้อ) — เดิม = วันที่เคลม
      //   ⇒ ตัวเตือนเคลมเกิน 6 เดือน (CVI §17) ไม่ทำงาน · ใช้วันที่เก่าสุดที่เป็นไปได้ = ไม่ทำให้ภาษีซื้อเกิน ◂
      const ptxDate = input.vendorInvoiceDate ? null : (await tx.accountDocument.findFirst({ where: { id, tenantId, systemId }, select: { issueDate: true } }))?.issueDate ?? null;
      const vendorInvoiceDate = input.vendorInvoiceDate ?? (ptxDate && ptxDate < claimDate ? ptxDate : claimDate);
      await assertNotLockedTx(tx, systemId, claimDate);
      const chk = checkLateClaim(vendorInvoiceDate, claimDate);
      await legalGateInTx(tx, tenantId, chk.warnings, input.ack, { op: "account.ptx.receive", targetType: "AccountDocument", targetId: id });
      await tx.accountDocument.update({
        where: { id },
        data: {
          status: "RECEIVED",
          vatAmount: vat,
          grandTotal: vat,
          subTotal: base,
          vendorInvoiceDate,
          inputVatClaimDate: claimDate,
          inputVatLateNote: chk.note,
          inputVatStatus: "CLAIM",
          ...(input.vendorInvoiceNo !== undefined ? { reference: input.vendorInvoiceNo ? input.vendorInvoiceNo.trim().slice(0, 35) : null } : {}),
        },
      });
      await tx.accountDocumentLine.updateMany({ where: { documentId: id }, data: { unitPrice: vat, amount: vat } });
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);
      await postDocument(ctx, id, tx, { event: await nextPtxEvent(tx, systemId, id) }); // Dr 1150 / Cr 1155 ณ วันที่ลงภาษีซื้อ
      return { lateNote: chk.note, warnings: chk.warnings };
    });
    return { ok: true, ...res };
  } catch (e) {
    if (isLegalAckRequiredError(e)) return legalAckResult(e);
    return { ok: false, reason: safeReason(e, "รับใบกำกับไม่สำเร็จ") };
  }
}

/**
 * ACC T1.4 §7 — ใบกำกับไม่มาแล้ว: PTX ที่รอรับ → "เคลมไม่ได้" (RECEIVED + inputVatStatus NO_CLAIM)
 *   JV: Dr ภาษีซื้อไม่ขอคืนตามกลุ่มของเหตุ (หรือค่าใช้จ่ายของใบต้นทางตามค่าตั้ง) / Cr 1155 ลงวันที่ `date` (ค่าเริ่มวันนี้)
 */
export async function markPurchaseTaxInvoiceNotClaimable(
  tenantId: string,
  systemId: string,
  id: string,
  input: { reason?: string | null; date?: Date | null } = {},
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await prisma.$transaction(async (tx) => {
      const { vat } = await loadPendingPtx(tx, tenantId, systemId, id);
      const date = input.date ?? accountNow();
      await assertNotLockedTx(tx, systemId, date);
      const reason = input.reason && nonClaimReasonOf(input.reason) ? input.reason : INPUT_VAT_NONCLAIM_DEFAULT_REASON;
      await tx.accountDocument.update({
        where: { id },
        data: { status: "RECEIVED", vatAmount: vat, grandTotal: vat, inputVatStatus: "NO_CLAIM", inputVatClaimDate: date, inputVatLateNote: null },
      });
      await tx.accountDocumentLine.updateMany({ where: { documentId: id }, data: { unitPrice: vat, amount: vat, inputVatStatus: "NO_CLAIM", inputVatReason: reason } });
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);
      await postDocument(ctx, id, tx, { event: await nextPtxEvent(tx, systemId, id) });
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกเคลมไม่ได้ไม่สำเร็จ") };
  }
}

// ─────────────────── รับใบเสร็จซื้อสินทรัพย์ (ASSET_PURCHASE → RECEIVED) ───────────────────
export async function markAssetReceived(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (doc.docType !== "ASSET_PURCHASE") return { ok: false, reason: "ไม่ใช่เอกสารซื้อสินทรัพย์" };
  if (!["AWAITING_PAYMENT", "PARTIAL", "PAID"].includes(doc.status))
    return { ok: false, reason: "สถานะไม่ถูกต้อง" };
  await prisma.accountDocument.update({ where: { id }, data: { status: "RECEIVED" } });
  return { ok: true };
}

// ─────────────────── บันทึกจ่ายชำระ (+ WHT + 50 ทวิ) ───────────────────
export type RecordVendorPaymentInput = {
  /** ACC T6.5 ▸ รับ/จ่ายสกุลต่างประเทศ (คิดโดย fx.fxPaymentPlan · `amount` = ยอดหนี้ที่ตัดเป็นบาท) ◂ */
  fx?: { fcAmount: number; fxRate: string; fxRateDate: Date; gainLoss: number } | null;
  paidAt?: Date;
  channel?: AccountPayChannel;
  financeAccountId?: string | null;
  amount: number; // เงินออกจริง (ไม่รวม WHT)
  whtAmountSatang?: number; // WHT ที่เราหัก vendor (ตัดเจ้าหนี้ด้วย)
  whtRateBp?: number | null;
  whtIncomeType?: AccountWhtIncomeType | null; // ออก 50 ทวิ ถ้ามี
  feeAmount?: number;
  note?: string | null;
  createdById?: string | null;
  /** WO 1.4: กันบันทึกซ้ำจากการกดปุ่ม/รีทรายซ้ำ — คีย์เดิม = ไม่สร้าง payment/JV ใหม่ */
  idempotencyKey?: string | null;
  /** ACC T3 ▸ รหัสขยาย · ฐานงวด · ช่องทาง (e-WHT/ตัวแทน) · เงื่อนไข (ออกภาษีให้) — ไม่ส่ง = ฐานคิดจากบรรทัด · หัก ณ ที่จ่ายปกติ ◂ */
  wht?: PaymentWhtExtra | null;
};

export async function recordVendorPayment(
  tenantId: string,
  systemId: string,
  id: string,
  input: RecordVendorPaymentInput,
): Promise<{ ok: true; status: AccountDocStatus; paymentId?: string } | { ok: false; reason: string }> {
  if (!input.amount || input.amount <= 0) return { ok: false, reason: "ยอดชำระต้องมากกว่า 0" };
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
    const r = await prisma.$transaction(async (tx) => {
      openDocNumbering(tx); // CRM C5.4-N ▸ เลข 50 ทวิ จองท้ายธุรกรรม ◂
      const r = await recordVendorPaymentInTx(tx, tenantId, systemId, id, input);
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [id]); // CRM C5.4-C ▸ round 10 · มติ C ◂
      await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย (LOCK ORDER ขั้น 7) ◂
      return r;
    });
    return { ok: true, status: r.status, paymentId: r.paymentId };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกจ่ายไม่สำเร็จ") };
  }
}

/**
 * CRM C5.4-C ▸ (round 10 · มติ B) บันทึกจ่าย 1 งวด **ในธุรกรรมของผู้เรียก** (แยกจาก recordVendorPayment แบบกลไก + ล็อกแถวเอกสาร)
 *   คีย์กันซ้ำที่มีอยู่แล้ว = คืนงวดเดิม `duplicate: true` ไม่เขียนอะไร · ล้ม = throw ข้อความไทย ◂
 */
export async function recordVendorPaymentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  id: string,
  input: RecordVendorPaymentInput,
): Promise<{ status: AccountDocStatus; paymentId: string; duplicate: boolean }> {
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
      // CRM C5.4-C ▸ round 10: ล็อกแถวเอกสารก่อนอ่านยอด (เหมือน recordPayment · ลำดับล็อกเดียวกับยกเลิกการจ่าย/ยกเลิกเช็ค) ◂
      await lockDocumentRow(tx, tenantId, systemId, id);
      await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, [id]); // round 11 · LOCK ORDER ขั้น 4 (service.ts หัวไฟล์)
      const doc = await tx.accountDocument.findFirst({
        where: { id, tenantId, systemId },
        include: { contact: true },
      });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.direction !== "IN") throw new Error("ไม่ใช่เอกสารฝั่งจ่าย");
      // audit 1214 S3-H1 ▸ หัวกลุ่มไม่มี GL ของตัวเอง — จ่ายผ่านปุ่มของกลุ่มเท่านั้น (ด่านเดียวกับ recordPaymentInTx) ◂
      if (doc.docType === "BILLING_NOTE" || doc.docType === "COMBINED_PAYMENT") throw new Error(GROUP_HEAD_PAYMENT_REASON[doc.docType]);
      if (!["AWAITING_PAYMENT", "PARTIAL"].includes(doc.status))
        throw new Error("เอกสารนี้จ่ายชำระไม่ได้ในสถานะปัจจุบัน");
      // §9.3 ล็อกข้อมูลก่อนวันที่ — ตรวจที่ "วันที่จ่าย"
      await assertNotLockedTx(tx, systemId, input.paidAt ?? new Date());
      const tieOff = input.amount + wht; // ยอดที่ตัดเจ้าหนี้
      const remain = Math.max(0, doc.grandTotal - doc.paidTotal);
      if (tieOff > remain + 1) throw new Error("ยอดจ่ายเกินยอดคงเหลือ");
      // ACC T3 ▸ ออกภาษีให้ (PAY_ALWAYS/PAY_ONCE): ภาษีไม่ตัดหนี้ (wht = 0) — เก็บเป็น whtBorneSatang · ฐาน = เงินได้รวมภาษีที่ออกแทน (ผู้เรียกส่งมา) ◂
      const borne = input.wht?.condition === "PAY_ALWAYS" || input.wht?.condition === "PAY_ONCE" ? Math.max(0, Math.round(input.wht.borneSatang ?? 0)) : 0;
      const whtBase = wht > 0 || borne > 0 ? (typeof input.wht?.baseSatang === "number" ? Math.max(0, Math.round(input.wht.baseSatang)) : await whtInstalmentBaseInTx(tx, systemId, doc, tieOff)) : null;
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
          ...(whtBase !== null ? whtPaymentColumns(input.whtIncomeType ?? null, { ...input.wht, borneSatang: borne }, whtBase) : {}),
          feeAmount: Math.max(0, input.feeAmount ?? 0),
          ...(input.fx ? { fcAmount: input.fx.fcAmount, fxRate: input.fx.fxRate, fxRateDate: input.fx.fxRateDate, fxGainLoss: input.fx.gainLoss } : {}), // ACC T6.5 ◂
          note: input.note ?? null,
          createdById: input.createdById ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
        },
      });
      paymentId = payment.id;
      const newPaid = doc.paidTotal + tieOff;
      const fullyPaid = newPaid >= doc.grandTotal;
      // มัดจำจ่าย: จ่ายครบ → รอหักมัดจำ (mirror ฝั่งรับ)
      status = fullyPaid
        ? doc.docType === "DEPOSIT_PAYMENT"
          ? "AWAITING_DEDUCT"
          : "PAID"
        : "PARTIAL";
      await tx.accountDocument.update({ where: { id }, data: { paidTotal: newPaid, status } });
      const ctx = { tenantId, systemId };
      await ensureAccounting(ctx, tx);
      if (doc.docType === "DEPOSIT_PAYMENT") {
        // มัดจำจ่าย: ไม่มีเจ้าหนี้ให้ตัด — โพสต์เอกสารเต็มก้อนเมื่อจ่ายครบ (Dr 1130 + Dr 1150 / Cr เงิน)
        // postDocument อ่านช่องทาง/บัญชีเงินจาก payment แรกของเอกสาร (gl.ts case DEPOSIT_PAYMENT)
        // WO 1.4: จ่ายใหม่หลังยกเลิก → ต้องใช้ event ใหม่ ไม่งั้น alreadyPosted ข้ามการโพสต์เงียบ ๆ
        if (fullyPaid) await postDocument(ctx, id, tx, { event: await depositRepostEvent(tx, systemId, id) });
      } else {
        // GL-P2P3: Dr 2100 เจ้าหนี้ / Cr เงิน + Cr 2130 WHT ค้างนำส่ง (direction IN)
        await postPayment(ctx, payment.id, tx);
      }
      // ออกหนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) อัตโนมัติ
      //   ACC T3.2 ▸ ฐาน = ก่อน VAT เฉพาะรายการที่หัก ตามสัดส่วนสะสม (เดิม subTotal ทั้งใบ × สัดส่วน — รวมสินค้า/ส่วนลดท้ายบิล · ปัดต่องวด) ◂
      //   ACC T3.6/T3.7 ▸ e-WHT (หลักฐานธนาคารแทน 50 ทวิ) · ผู้ขายเป็นตัวแทนหักภาษี = ไม่ออก 50 ทวิ · ออกภาษีให้ = 50 ทวิ ภาษีที่ออกแทน + เงื่อนไข ◂
      const certTax = wht > 0 ? wht : borne;
      const channel = input.wht?.channel === "EWHT" || input.wht?.channel === "AGENT" ? input.wht.channel : "NORMAL";
      if (certTax > 0 && input.whtIncomeType && channel === "NORMAL") {
        // C3: 50 ทวิ ใช้ paidAt (WHT ตกงวด ภงด. ถูกเดือน)
        await issueWhtCert(tx, tenantId, systemId, doc, payment.id, certTax, input.whtRateBp ?? null, input.whtIncomeType, whtBase ?? tieOff, payment.paidAt, {
          code: input.wht?.code ?? null,
          condition: borne > 0 ? (input.wht?.condition ?? null) : null,
        });
      }
  return { status, paymentId, duplicate: false };
}

/** WO 1.4 — คู่แฝดของ `depositRepostEvent` ฝั่งขาย (service.ts) · ดูคำอธิบายเหตุผลที่นั่น */
async function depositRepostEvent(tx: Prisma.TransactionClient, systemId: string, docId: string): Promise<string> {
  const n = await tx.accountJournalEntry.count({
    where: { systemId, refType: "AccountDocument", refId: docId, journal: "REVERSAL" },
  });
  return n === 0 ? "ISSUE" : `ISSUE:R${n}`;
}

// สร้าง WHT_CERT (50 ทวิ) ผูก payment — ไม่โพสต์ GL (WHT โพสต์กับ payment แล้ว, NO_GL)
async function issueWhtCert(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  source: { id: string; contactId: string | null; contactSnapshot: unknown; contact: unknown },
  paymentId: string,
  whtAmount: number,
  whtRateBp: number | null,
  incomeType: AccountWhtIncomeType,
  base: number, // M5: ฐานเงินได้จริง (คำนวณจากยอดจ่ายจริง ไม่ย้อนจาก wht/rate)
  issueDate: Date, // C3: = paidAt (WHT ตกงวด ภงด. ถูกเดือน)
  /** ACC T3 ▸ รหัสขยาย + เงื่อนไขออกภาษีให้ (พิมพ์บน 50 ทวิ — งานพิมพ์ของเลน 2 อ่าน) ◂ */
  extra: { code?: string | null; condition?: string | null } = {},
): Promise<void> {
  // CRM C5.4-N ▸ ยังไม่มีเลข — finalizeDocNos ของตัวห่อออกเลข 50 ทวิ ท้ายธุรกรรม ◂
  const cert = await tx.accountDocument.create({
    data: {
      tenantId,
      systemId,
      docType: "WHT_CERT",
      status: "ISSUED",
      direction: "IN",
      docNo: null,
      issueDate,
      contactId: source.contactId,
      contactSnapshot: (source.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatMode: "NONE",
      subTotal: base,
      vatAmount: 0,
      whtAmount,
      grandTotal: base,
      whtIncomeType: incomeType,
      whtRateBp: whtRateBp,
      whtIncomeCode: extra.code ?? null,
      whtCondition: extra.condition ?? null,
      sourceDocId: source.id,
      sourcePaymentId: paymentId,
      note: "หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)",
    },
  });
  deferDocNo(tx, {
    docId: cert.id,
    tenantId,
    systemId,
    date: issueDate,
    series: { kind: "configured", docType: "WHT_CERT", fallbackPrefix: fallbackPrefixOf("WHT_CERT") },
  });
  await tx.accountDocumentPayment.update({
    where: { id: paymentId },
    data: { whtCertDocId: cert.id },
  });
  await tx.accountDocumentRelation.create({
    data: { tenantId, systemId, fromId: source.id, toId: cert.id, type: "TAX_FOR", amount: whtAmount },
  });
}

// ยกเลิกการจ่าย → reversal + ถอยสถานะ
export async function voidVendorPayment(
  tenantId: string,
  systemId: string,
  documentId: string,
  paymentId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await prisma.$transaction(async (tx) => {
      await voidVendorPaymentInTx(tx, tenantId, systemId, documentId, paymentId, reason);
      await syncGroupHeadsOfDocsInTx(tx, tenantId, systemId, [documentId]); // round 10 · มติ C
    }, { maxWait: 20_000, timeout: 40_000 });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกการจ่ายไม่สำเร็จ") };
  }
}

/** CRM C5.4-C ▸ (round 8 · R8-1) ยกเลิกการจ่าย 1 งวดในธุรกรรมของผู้เรียก (voidGroupPayment ทำทุกใบลูกในธุรกรรมเดียว) ◂ */
export async function voidVendorPaymentInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  systemId: string,
  documentId: string,
  paymentId: string,
  reason: string,
): Promise<void> {
    // CRM C5.4-C ▸ (round 7 · N1) ลำดับล็อกเดียวกับทะเบียนเช็ค: เช็คที่ผูก → เอกสาร → แถวรับ/จ่าย (CAS) — ยกเลิกการจ่าย ∥ ยกเลิกเช็คจ่าย ไม่ถอยยอดซ้ำ ◂
    //   round 8b · R8-1: งวดของใบรวมจ่ายที่จ่ายเช็คใบเดียว — เช็คผูกไว้ที่งวดแรกของชุด ⇒ งวดอื่นหาเช็คจากคีย์ชุด (กติกาเดียวกัน)
    const own = await tx.accountDocumentPayment.findFirst({ where: { id: paymentId, documentId, tenantId, systemId }, select: { id: true } });
    for (const chq of own ? await chequeIdsHoldingPayments(tx, tenantId, systemId, [own.id]) : []) {
      await tx.$queryRaw`SELECT "id" FROM "AccountCheque" WHERE "id" = ${chq} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
      // มติผู้คุมงาน (round 7 · B2c): เช็คจ่ายที่ยังมีผล ⇒ ยกเลิกที่ทะเบียนเช็คเท่านั้น (บัญชีของการจ่ายอยู่ที่ทะเบียนเช็ค)
      const cs = (await tx.accountCheque.findFirst({ where: { id: chq, tenantId, systemId }, select: { status: true } }))?.status;
      if (cs && cs !== "BOUNCED" && cs !== "VOIDED") throw new Error("รายการนี้จ่ายเป็นเช็ค — ให้ยกเลิกเช็คที่ทะเบียนเช็คแทน ยอดในบัญชีจะถูกกลับรายการให้ถูกต้อง");
    }
    await tx.$queryRaw`SELECT "id" FROM "AccountDocument" WHERE "id" = ${documentId} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
    await lockGroupHeadsOfDocsInTx(tx, tenantId, systemId, [documentId]); // round 11 · LOCK ORDER ขั้น 4
    const pay = await tx.accountDocumentPayment.findFirst({
      where: { id: paymentId, documentId, tenantId, systemId },
    });
    if (!pay) throw new Error("ไม่พบรายการจ่าย");
    if (pay.voidedAt) throw new Error("รายการจ่ายนี้ถูกยกเลิกแล้ว");
    // §9.3 (reversal เลื่อนวันได้ ⇒ ด่านใน gl.commitEntry จับวันเดิมไม่ถึง)
    await assertNotLockedTx(tx, systemId, pay.paidAt);
    const doc = await tx.accountDocument.findFirst({ where: { id: documentId, tenantId, systemId } });
    if (!doc) throw new Error("ไม่พบเอกสาร");
    // WO 1.4: ใบมัดจำจ่ายที่ถูกหักในบันทึกซื้อแล้ว ยกเลิกการจ่ายไม่ได้ (ต้องแก้ที่ปลายทางก่อน)
    await assertDepositNotAppliedInTx(tx, systemId, doc);
    // round 10 · มติ A: ถอยยอด (เงิน + WHT) · กลับ JV งวด · กลับ JV ใบจ่ายมัดจำ · 50 ทวิ VOIDED · payment.voided — ตัวเดียวกับเช็คเด้ง/ยกเลิกเช็ค
    const done = await unwindPaymentInTx(tx, { tenantId, systemId }, paymentId, reason, "VOID");
    if (!done) throw new Error("รายการจ่ายนี้ถูกยกเลิกแล้ว");
}

// ยกเลิกเอกสาร: DRAFT → CANCELLED · มีผลแล้ว → VOIDED + reversal
export async function voidExpenseDoc(
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await prisma.$transaction(async (tx) => {
      await lockDocumentRow(tx, tenantId, systemId, id); // audit 1214 R3 กลาง 7 ▸ ลำดับเดียวกับขึ้นทะเบียนสินทรัพย์ (ล็อกเอกสารก่อนอ่าน) ◂
      const doc = await tx.accountDocument.findFirst({ where: { id, tenantId, systemId } });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.status === "VOIDED" || doc.status === "CANCELLED")
        throw new Error("เอกสารถูกยกเลิกแล้ว");
      if (doc.docType === "WHT_CERT") throw new Error(WHT_CERT_VOID_REFUSAL); // audit 1214 S2-A (S2-H2) ◂
      if (!isExpenseDocType(doc.docType)) throw new Error("ไม่ใช่เอกสารฝั่งจ่าย"); // audit 1214 RV2 (MF1) ▸ ยกเลิกเอกสารฝั่งรายรับผ่านทางฝั่งจ่ายไม่ได้ ◂
      // audit 1214 R3 กลาง 7 ▸ เอกสารซื้อสินทรัพย์ที่ขึ้นทะเบียนแล้ว — ยกเลิกเอกสารแล้วทะเบียนยังมีสินทรัพย์ + ค่าเสื่อม (ต้นทุนในสมุดถูกกลับ) ⇒ ปฏิเสธ ◂
      if (doc.docType === "ASSET_PURCHASE") {
        const reg = await tx.accountFixedAsset.findFirst({ where: { systemId, sourceDocumentId: id }, select: { code: true } });
        if (reg) throw new Error(`เอกสารนี้ขึ้นทะเบียนสินทรัพย์ ${reg.code} แล้ว — ตัดจำหน่าย/จัดการทะเบียนสินทรัพย์นั้นก่อน แล้วจึงยกเลิกเอกสาร`);
      }
      // §9.3 ล็อกข้อมูลก่อนวันที่
      await assertNotLockedTx(tx, systemId, doc.issueDate);
      // ACC T1.4 §7 — ยกเลิกใบกำกับภาษีซื้อที่ "รับแล้ว" ของใบซื้อ = ยกเลิกการรับ: กลับรายการ + กลับเป็นรอรับ (VAT กลับไปพัก 1155)
      if (doc.docType === "PURCHASE_TAX_INVOICE" && doc.status === "RECEIVED" && doc.sourceDocId) {
        await reverseFor({ tenantId, systemId }, "AccountDocument", id, reason, tx);
        await tx.accountDocument.update({
          where: { id },
          data: { status: "AWAITING_RECEIVE", inputVatStatus: null, inputVatClaimDate: null, inputVatLateNote: null, vendorInvoiceDate: null, voidReason: reason || null },
        });
        await tx.accountDocumentLine.updateMany({ where: { documentId: id }, data: { inputVatStatus: null, inputVatReason: null } });
        return;
      }
      if (doc.status !== "DRAFT") {
        const activePay = await tx.accountDocumentPayment.count({
          where: { documentId: id, voidedAt: null },
        });
        if (activePay > 0) throw new Error("มีการจ่ายค้างอยู่ — ยกเลิกการจ่ายก่อน");
      }
      // เอกสารที่มี posting: PAYABLE + ADJUST + PTX(RECEIVED) = เคยโพสต์ → reversal
      const posted =
        doc.status !== "DRAFT" &&
        doc.status !== "AWAITING_APPROVAL" &&
        doc.status !== "AWAITING_RECEIVE" &&
        doc.status !== "APPROVED";
      await tx.accountDocument.update({
        where: { id },
        data: {
          status: doc.status === "DRAFT" ? "CANCELLED" : "VOIDED",
          voidedAt: new Date(),
          voidReason: reason || null,
        },
      });
      if (posted) {
        // audit 1214 FIN (B2 5c) ▸ ใบลดหนี้ที่ปรับทะเบียนสินทรัพย์ ⇒ ถอยทะเบียนในธุรกรรมเดียวกับการกลับรายการ (ปฏิเสธเมื่อสินทรัพย์ถูกจำหน่าย/คืนไปแล้ว) ◂
        if (doc.docType === "CREDIT_NOTE_RECEIVED") await reverseAssetCreditNoteInTx({ tenantId, systemId }, tx, id);
        await reverseFor({ tenantId, systemId }, "AccountDocument", id, reason, tx);
      }
      // ACC T1.4 §7 — ใบซื้อที่มีใบกำกับภาษีซื้อ: ยกเลิก/กลับรายการ PTX ด้วย (เดิม 1155 ติดลบเมื่อ PTX รับแล้ว · PTX รอรับค้างในทะเบียน)
      if (doc.docType === "PURCHASE" || doc.docType === "EXPENSE" || doc.docType === "ASSET_PURCHASE") {
        const ptxs = await tx.accountDocument.findMany({
          where: { systemId, docType: "PURCHASE_TAX_INVOICE", sourceDocId: id, status: { in: ["AWAITING_RECEIVE", "RECEIVED"] } },
          select: { id: true, status: true },
        });
        for (const p of ptxs) {
          if (p.status === "RECEIVED") await reverseFor({ tenantId, systemId }, "AccountDocument", p.id, reason, tx);
          await tx.accountDocument.update({ where: { id: p.id }, data: { status: "VOIDED", voidedAt: new Date(), voidReason: reason || null } });
        }
      }
      // CRM C5.4-C ▸ round 11 · R10-7 (a) ฝั่งซื้อ: เอกสารที่หักเงินมัดจำจ่ายถูกยกเลิก ⇒ ใบจ่ายมัดจำกลับเป็นรอหัก (ในธุรกรรมเดียวกัน) ◂
      if (DEPOSIT_DEDUCTIBLE_TYPES.includes(doc.docType)) await releaseDepositDeductionsInTx(tx, tenantId, systemId, id);
      // WO C4: "ยกเลิกเอกสาร" ฝั่งซื้อ — event/คีย์ชุดเดียวกับฝั่งขาย (ปลายทางไม่ต้องแยก 2 ชนิด)
      await emitDocumentVoided(tx, { tenantId, systemId }, {
        id,
        docType: doc.docType,
        docNo: doc.docNo,
        reason,
      });
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกเอกสารไม่สำเร็จ") };
  }
}

// ─────────────────── PO / ใบสั่งซื้อสินทรัพย์ (workflow อนุมัติ) ───────────────────

export async function createPurchaseOrder(input: {
  tenantId: string;
  systemId: string;
  docType: "PURCHASE_ORDER" | "ASSET_PURCHASE_ORDER";
  contactId?: string | null;
  issueDate?: Date;
  dueDate?: Date | null;
  vatMode?: AccountVatMode;
  discountAmount?: number;
  note?: string | null;
  lines: ExpLineInput[];
  createdById?: string | null;
  // ── WO C1 (REST) · additive · optional — ไม่ส่ง = พฤติกรรมเดิมเป๊ะ (source MANUAL, tags []) ──
  // ส่งต่อให้ `createExpenseDoc` ตรง ๆ ผ่าน spread ด้านล่าง (ที่นี่ทำแค่บังคับ vatPurchaseMode)
  source?: AccountDocSource;
  tags?: string[];
  refType?: string | null;
  refId?: string | null;
}) {
  // PO/APO ไม่โพสต์บัญชี — ACC T1.4: สถานะภาษีซื้อตามค่าเริ่ม (คู่ค้า/ธงบัญชี) แล้วส่งต่อตอนแปลงเป็นบันทึกซื้อ (เดิมบังคับ CLAIM)
  return createExpenseDoc({ ...input });
}

// ส่งอนุมัติ: DRAFT → AWAITING_APPROVAL
export async function submitForApproval(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ ok: true; docNo: string } | { ok: false; reason: string }> {
  try {
    let docNo = "";
    await prisma.$transaction(async (tx) => {
      const doc = await tx.accountDocument.findFirst({
        where: { id, tenantId, systemId },
        include: { lines: true, contact: true },
      });
      if (!doc) throw new Error("ไม่พบเอกสาร");
      if (doc.docType !== "PURCHASE_ORDER" && doc.docType !== "ASSET_PURCHASE_ORDER")
        throw new Error("ไม่ใช่ใบสั่งซื้อ");
      if (doc.status !== "DRAFT") throw new Error("ส่งอนุมัติได้เฉพาะร่าง");
      if (doc.lines.length === 0) throw new Error("ต้องมีรายการอย่างน้อย 1 รายการ");
      docNo = await nextDocNo(tx, tenantId, systemId, doc.docType, doc.issueDate);
      await tx.accountDocument.update({
        where: { id },
        data: {
          docNo,
          status: "AWAITING_APPROVAL",
          contactSnapshot: contactSnapshot(doc.contact) ?? undefined,
        },
      });
      // WO C4: ใบสั่งซื้อ "ได้เลขที่จริง" ตอนส่งอนุมัติ (ไม่มีขั้น issue แยก) ⇒ นับเป็น document.issued
      await emitDocumentIssued(tx, { tenantId, systemId }, {
        id,
        docType: doc.docType,
        docNo,
        status: "AWAITING_APPROVAL",
        contactId: doc.contactId,
        grandTotal: doc.grandTotal,
        issueDate: doc.issueDate,
        source: doc.source,
      });
    });
    return { ok: true, docNo };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ส่งอนุมัติไม่สำเร็จ") };
  }
}

/**
 * ข้อมูลย่อของเอกสารสำหรับ "ด่านเพดานอนุมัติ" (WO 8.3 §9.4) — ยอด + ผู้สร้าง
 * แยกเป็นฟังก์ชันเพื่อให้ชั้น action ตัดสินเพดาน/ยื่นสายอนุมัติได้ก่อนแตะสถานะเอกสาร
 */
export async function docForApproval(
  tenantId: string,
  systemId: string,
  id: string,
): Promise<{ docType: AccountDocType; grandTotal: number; createdById: string | null; status: AccountDocStatus } | null> {
  return prisma.accountDocument.findFirst({
    where: { id, tenantId, systemId },
    select: { docType: true, grandTotal: true, createdById: true, status: true },
  });
}

// อนุมัติ: AWAITING_APPROVAL → APPROVED (คุมวงเงิน maxSatang ที่ชั้น action)
export async function approvePurchaseOrder(
  tenantId: string,
  systemId: string,
  id: string,
  approvedById: string,
  opts?: { maxSatang?: number },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (doc.docType !== "PURCHASE_ORDER" && doc.docType !== "ASSET_PURCHASE_ORDER")
    return { ok: false, reason: "ไม่ใช่ใบสั่งซื้อ" };
  if (doc.status !== "AWAITING_APPROVAL") return { ok: false, reason: "สถานะไม่ถูกต้อง (ต้องรออนุมัติ)" };
  if (opts?.maxSatang !== undefined && doc.grandTotal > opts.maxSatang)
    return { ok: false, reason: `เกินวงเงินอนุมัติ (จำกัด ฿${(opts.maxSatang / 100).toLocaleString("th-TH")})` };
  // ACC T6.7 ▸ สายอนุมัติหลายขั้นของร้าน (เปิดอยู่ + มีกฎตรง) — ต้องครบทุกขั้นก่อน (ขั้นสุดท้ายของสายเรียกฟังก์ชันนี้เอง) ◂
  {
    const { chainState, chainPendingText } = await import("./approval-chain");
    const st = await chainState({ tenantId, systemId }, doc);
    if (st.required && !st.complete) return { ok: false, reason: chainPendingText(st) };
  }
  // 🔴 WO 9.2 ข้อ 14 — เปลี่ยนสถานะแบบมีเงื่อนไขในคำสั่งเดียว (ไม่ใช่ read-then-write)
  //    กดอนุมัติรัว/2 คนกดพร้อมกัน: ของเดิมผ่านด่าน `status !== AWAITING_APPROVAL` ทั้งคู่
  //    → เขียน approvedById ทับกัน + ยิง audit/webhook ซ้ำ · แบบนี้มีผู้ชนะคนเดียวเสมอ
  //    WO C4: ยิง `account.document.approved` **ที่ service** (ไม่ใช่แค่ที่ server action) ⇒ REST/สกิล AI
  //    ที่เรียกตรงก็ได้ฮุคเหมือนกัน · action เดิมยังยิงซ้ำได้ไม่เป็นไร (คีย์เดียวกัน = ข้ามเงียบ ๆ)
  const res = await prisma.$transaction(async (tx) => {
    const r = await tx.accountDocument.updateMany({
      where: { id, tenantId, systemId, status: "AWAITING_APPROVAL" },
      data: { status: "APPROVED", approvedById },
    });
    if (r.count > 0) await emitDocumentApproved(tx, { tenantId, systemId }, { id, docType: doc.docType, approvedById });
    return r;
  });
  if (res.count === 0) return { ok: false, reason: "สถานะไม่ถูกต้อง (ต้องรออนุมัติ)" };
  return { ok: true };
}

export async function rejectPurchaseOrder(
  tenantId: string,
  systemId: string,
  id: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const doc = await prisma.accountDocument.findFirst({ where: { id, tenantId, systemId } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  // audit 1214 RV2 (MF1) ▸ ตีกลับได้เฉพาะใบสั่งซื้อ (เดิมไม่ตรวจชนิด — ผู้อนุมัติฝั่งจ่ายตีกลับเอกสารรายรับที่รออนุมัติได้) ◂
  if (doc.docType !== "PURCHASE_ORDER" && doc.docType !== "ASSET_PURCHASE_ORDER") return { ok: false, reason: "ไม่ใช่ใบสั่งซื้อ" };
  if (doc.status !== "AWAITING_APPROVAL") return { ok: false, reason: "สถานะไม่ถูกต้อง" };
  // WO 9.2 ข้อ 14 — เหตุผลเดียวกับ approvePurchaseOrder (ผู้ชนะคนเดียวในคำสั่งเดียว)
  const res = await prisma.accountDocument.updateMany({
    where: { id, tenantId, systemId, status: "AWAITING_APPROVAL", docType: doc.docType },
    data: { status: "REJECTED", voidReason: reason || null },
  });
  if (res.count === 0) return { ok: false, reason: "สถานะไม่ถูกต้อง" };
  return { ok: true };
}

// แปลง PO → PURCHASE · APO → ASSET_PURCHASE (สร้าง DRAFT ปลายทาง + relation CONVERT)
export async function convertPurchaseOrder(
  tenantId: string,
  systemId: string,
  id: string,
  createdById?: string | null,
): Promise<{ ok: true; newId: string; toDocType: AccountDocType } | { ok: false; reason: string }> {
  try {
    const source = await prisma.accountDocument.findFirst({
      where: { id, tenantId, systemId },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
    });
    if (!source) return { ok: false, reason: "ไม่พบเอกสารต้นทาง" };
    if (source.docType !== "PURCHASE_ORDER" && source.docType !== "ASSET_PURCHASE_ORDER")
      return { ok: false, reason: "แปลงได้เฉพาะใบสั่งซื้อ" };
    if (source.status !== "APPROVED") return { ok: false, reason: "ต้องอนุมัติก่อนจึงแปลงได้" };
    const settings = await getSettings(tenantId, systemId);
    // §9.3 ล็อกข้อมูลก่อนวันที่ (เอกสารปลายทางลงวันที่วันนี้)
    assertNotLockedWith(settings.policy.lockBeforeDate, new Date());
    // §9.3 "การออกเอกสารต่อ": ใบสั่งซื้อทั่วไปไปได้ทั้ง "บันทึกซื้อ" และ "บันทึกค่าใช้จ่าย" ตามที่ตั้งไว้
    // ใบสั่งซื้อ**สินทรัพย์**ยังบังคับไป ASSET_PURCHASE เสมอ (ทะเบียนสินทรัพย์ต้องเกิดจากเอกสารชนิดนี้เท่านั้น)
    const toDocType: AccountDocType =
      source.docType === "ASSET_PURCHASE_ORDER"
        ? "ASSET_PURCHASE"
        : settings.policy.convertPoTo === "EXPENSE"
          ? "EXPENSE"
          : "PURCHASE";

    const created = await prisma.$transaction(async (tx) => {
      const newDoc = await tx.accountDocument.create({
        data: {
          tenantId,
          systemId,
          docType: toDocType,
          status: "DRAFT",
          direction: "IN",
          vatRounding: source.vatRounding, // TAXOPT F2 ▸ ยอดคัดลอกจากใบสั่งซื้อ = วิธีปัดเดียวกัน ◂
          issueDate: new Date(),
          contactId: source.contactId,
          vatMode: source.vatMode,
          vatTiming: source.vatTiming,
          inputVatStatus: source.inputVatStatus, // ACC T1.4 — สถานะภาษีซื้อตาม PO
          taxPointBasis: source.taxPointBasis,
          discountAmount: source.discountAmount,
          subTotal: source.subTotal,
          vatAmount: source.vatAmount,
          grandTotal: source.grandTotal,
          note: settings.policy.copyNotesOnConvert ? source.note : null,
          tags: settings.policy.copyTagsOnConvert ? source.tags : [],
          sourceDocId: source.id,
          createdById: createdById ?? null,
          lines: {
            create: source.lines.map((l, i) => ({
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
              accountId: l.accountId,
              inputVatStatus: l.inputVatStatus,
              inputVatReason: l.inputVatReason,
              productId: l.productId,
            })),
          },
        },
      });
      await tx.accountDocumentRelation.create({
        data: { tenantId, systemId, fromId: source.id, toId: newDoc.id, type: "CONVERT", amount: source.grandTotal },
      });
      await (await import("./doc-carry")).carryDocExtrasInTx(tx, source.id, newDoc.id); // ACC T6.5–T6.7 ◂
      return newDoc;
    });
    return { ok: true, newId: created.id, toDocType };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "แปลงเอกสารไม่สำเร็จ") };
  }
}

// ─────────────────── สรุปฝั่งจ่าย (หน้าแรกรายจ่าย) ───────────────────
export async function payableStats(tenantId: string, systemId: string) {
  const open = await prisma.accountDocument.findMany({
    where: {
      tenantId,
      systemId,
      direction: "IN",
      status: { in: ["AWAITING_PAYMENT", "PARTIAL"] },
    },
    select: { grandTotal: true, paidTotal: true, dueDate: true, status: true, validUntil: true },
  });
  let payable = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  for (const d of open) {
    const remain = Math.max(0, d.grandTotal - d.paidTotal);
    payable += remain;
    if (isOverdue({ status: d.status, dueDate: d.dueDate, validUntil: d.validUntil })) {
      overdueCount += 1;
      overdueAmount += remain;
    }
  }
  const [pendingApproval, awaitingTaxInvoice] = await Promise.all([
    prisma.accountDocument.count({
      where: { tenantId, systemId, direction: "IN", status: "AWAITING_APPROVAL" },
    }),
    prisma.accountDocument.count({
      where: { tenantId, systemId, docType: "PURCHASE_TAX_INVOICE", status: "AWAITING_RECEIVE" },
    }),
  ]);
  // openCount = จำนวนใบที่ยังค้างจ่าย (KPI "ค้างจ่าย (เจ้าหนี้)" หน้าหลัก · WO 1.2)
  //   นับทุกเอกสาร direction=IN ที่ยัง AWAITING_PAYMENT/PARTIAL รวม DEPOSIT_PAYMENT ที่ยังไม่จ่าย
  //   (เป็นภาระเงินออกจริงของกิจการ แม้ GL 2100 จะยังไม่ตั้งเจ้าหนี้ให้ใบมัดจำ)
  return { payable, openCount: open.length, overdueCount, overdueAmount, pendingApproval, awaitingTaxInvoice };
}
