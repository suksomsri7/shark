// account-ops.ts — สะพานระหว่าง "ทะเบียน op ของ API บัญชี" กับ "ผู้ช่วย AI" (WO E1)
//
// 🔴 หลักการเดียวของไฟล์นี้: **ไม่มีตรรกะบัญชีของตัวเอง**
//    ทุกอย่างที่ทำได้ = op ที่ประกาศ `tool` ไว้ในทะเบียน (`ACCOUNT_OPS`) เท่านั้น
//    ⇒ เพิ่มความสามารถให้ผู้ช่วย = ใส่ `tool: { name, hint }` ให้ op นั้น ไม่ต้องแก้ไฟล์นี้
//    ⇒ สคีมา · การตรวจ input · สิทธิ์ · audit = ตัวเดียวกับ REST (ผ่าน `api/run.ts`) ห้ามลอกซ้ำ
//
// ทางเดินของงาน:
//   อ่าน (kind read)          → รันทันทีด้วย actor `assistant` (สิทธิ์อ่านอย่างเดียว) → แปลงผลเป็น JSON คีย์ไทย
//   เขียน/อันตราย (write/danger) → **ไม่ทำ** แต่คืน "ข้อเสนอ" ให้เจ้าของกดยืนยัน (proposals.ts)
//                                 ตอนยืนยันจึงรันด้วย actor `user` = สิทธิ์ของคนกดจริง (assertCan ที่ proposals.ts)
//
// ไฟล์นี้ห้าม import `./proposals` (proposals ต้อง import ที่นี่เพื่อ derive KIND_ACCESS — จะเป็นวงกลม)

import { accountNow } from "@/lib/modules/account/clock";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { docTypeLabel } from "@/lib/modules/account/dashboard";
import { actorCanOp } from "@/lib/api/actor"; // audit 1214 S2-A ◂
import {
  ACCOUNT_DENY_TH,
  membershipCanAccount,
  membershipFromScopes,
  scopesCanAccount,
  type ApiActor,
} from "@/lib/modules/account/api/actor";
import { jsonSchemaOf } from "@/lib/modules/account/api/openapi";
import type { ApiOp } from "@/lib/modules/account/api/op";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { mapError } from "@/lib/modules/account/api/respond";
import { vatRateBpAt } from "@/lib/modules/account/legal-values";
import { publicCitationTh, publicNoteTh } from "@/lib/core/settings/legal/warnings"; // ACC T4 Job 0 ◂
import { proposalWithoutPayroll, withoutPayroll } from "@/lib/modules/account/payroll-tool-mask"; // HRAPI-INT-3 (X1) ◂
import { needsProposal } from "@/lib/api/risk";
import { withoutLinks } from "@/lib/core/mask-url";
import { isDocScopedOp } from "@/lib/modules/account/api/side-guard";
import { EXPENSE_VIEW, isExpenseSideDoc } from "@/lib/modules/account/doc-side";
import { detailsMessageTh, runOpAsActor, validateOpInput, validateWith } from "@/lib/modules/account/api/run";
import {
  FenceAckNeeded,
  IRREVERSIBLE_TEXT,
  POSTING_OPS,
  assistantLimitFor,
  bahtTh,
  docVatModeOf,
  fenceAmountOf,
  postingAmountOf,
  unreadableAmountMessage,
  fenceOf,
  fenceWarningsOf,
  filedMonthsAmong,
  irreversibleCategoryOf,
  knownWarningsOf,
  monthsTouched,
  overLimitMessage,
  type ProposalFence,
} from "./account-fence"; // ACC T7.6 รั้วของเลขาบัญชี ◂
import { isLegalWarningCode } from "@/lib/core/settings/legal/warnings";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ◂
import { neutralAiWords } from "./neutral-words"; // H2-R1 ◂
import { detailLines, idNamesWithin, missingIds, payloadFields, type IdNameMap } from "./payload-detail"; // H2-R1 ◂
import { cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { fcText } from "@/lib/modules/account/fx-shared"; // H2-R2 (S1) ◂
import { OP_KIND_MISMATCH_TH } from "@/lib/api/op-kind-match"; // H2-R2 (M5) ◂

// ─────────────────────────────────────────────────────────────────────────────
// 1. ผู้กระทำ (actor) ของฝั่ง AI
// ─────────────────────────────────────────────────────────────────────────────

/**
 * สิทธิ์ของ actor `assistant` — **อ่านอย่างเดียวเท่านั้น**
 * ครอบ scope ของ op read ทุกตัวที่เปิดเป็น tool (ยอดเงิน/สินทรัพย์อยู่ใต้ scope ชื่อ `.manage`
 * ตามทะเบียนสิทธิ์เดิม จึงต้องมีในรายการนี้ด้วย) · ด่านจริงที่กันการเขียนคือ
 * `runAccountTool` ที่ยอมรันทันทีเฉพาะ `op.kind === "read"` เท่านั้น
 */
const ASSISTANT_READ_SCOPES = [
  "account.doc.view",
  "account.expense.view", // audit 1214 รอบ 2 (A) ▸ เอกสารฝั่งรายจ่าย (ตัดด้วยสิทธิ์ของคนถามเหมือนตัวอื่น) ◂
  "account.report.view",
  "account.journal.view",
  "account.tax.view",
  "account.finance.manage",
  "account.asset.manage",
  // ACC T7.1 ▸ op อ่านที่เปิดใหม่อยู่ใต้ scope ชื่อ manage/ชื่อหน้าที่ (เช็ค · กระทบยอด · ผังบัญชีผูกอัตโนมัติ · เช็กลิสต์ปิดงวด ·
  //   ค่าตั้ง · คลังไฟล์ · ผู้ติดต่อซ้ำ/เชื่อมระบบ) — ยังอ่านอย่างเดียว (runAccountTool รันทันทีเฉพาะ op.kind read) และตัดด้วยสิทธิ์ของคนถามเสมอ ◂
  "account.cheque.manage",
  "account.reconcile",
  "account.mapping.manage",
  "account.period.close",
  "account.settings.manage",
  "account.document.manage",
  "account.contact.merge",
  "account.contact.manage",
  // audit 1214 A2 ▸ op อ่านผู้ติดต่อ/สินค้าย้ายจาก doc.view ไปคีย์ดูของตัวเอง — ยังอ่านอย่างเดียว + ตัดด้วยสิทธิ์ของผู้ถาม ◂
  "account.contact.view",
  "account.product.view",
  // audit 1214 S2-A (R2 กลาง 7) ▸ op อ่านไฟล์รายการโอนย้ายไปใต้ payment.record (เท่าหน้าจอ) — ยังอ่านอย่างเดียว + ตัดด้วยสิทธิ์ของผู้ถาม ◂
  "account.payment.record",
] as const;

// CRM C5.5-G1 ▸ `viewer` = Membership ของ "คนที่ถาม" (ส่งมา = ชุดอ่านของผู้ช่วย ∩ สิทธิ์บัญชีของคนนั้น · ตัดสินด้วย
//   `membershipCanAccount` ตัวเดียวกับหน้าจอ/REST) · ไม่ส่ง = คีย์ API ที่ผ่านด่าน scope มาแล้ว (ชุดอ่านของผู้ช่วยแบบเดิม) ◂
function assistantActor(tenantId: string, systemId: string, viewer?: MembershipCtx | null, asker?: ApiActor["asker"]): ApiActor {
  //   (actorCan ของบัญชีอ่าน `membership` ไม่ใช่ `can` ⇒ ตัดชุดสิทธิ์ตั้งแต่ membership · IMPLIES ของบัญชีมีแต่ "กว้าง ⇒ อ่าน" จึงตัดตรงตัวได้)
  const scopes = viewer ? ASSISTANT_READ_SCOPES.filter((s) => membershipCanAccount(viewer, s)) : [...ASSISTANT_READ_SCOPES];
  const membership = membershipFromScopes(scopes);
  return {
    kind: "assistant",
    module: "account",
    tenantId,
    systemId,
    keyName: "ผู้ช่วย AI",
    scopes,
    membership,
    can: (action) => membershipCanAccount(membership, action),
    denyMessageTh: ACCOUNT_DENY_TH,
    // CRM C5.5-fix14 r3 (RV14-2): ผู้ถามตัวจริง สำหรับการ์ด/ป้ายสมาชิก·CRM ที่ op บัญชีอ่านข้ามโมดูล (ไม่ส่ง = ปิด)
    asker: asker ?? null,
  };
}

/** actor ของ "คนที่กดยืนยันข้อเสนอ" — สิทธิ์คือ Membership จริงของคนคนนั้น (OWNER/MANAGER ผ่านหมด) · native B1: ประตูแอปใช้ตัวนี้ด้วย */
export function userActor(tenantId: string, systemId: string, m: MembershipCtx, userId?: string | null): ApiActor {
  return {
    kind: "user",
    module: "account",
    tenantId,
    systemId,
    userId: userId ?? null,
    keyName: "ผู้ช่วย AI (ผู้ใช้ยืนยัน)",
    scopes: [],
    membership: m,
    can: (action) => membershipCanAccount(m, action),
    denyMessageTh: ACCOUNT_DENY_TH,
  };
}

/**
 * สมุดบัญชีของร้าน
 * - `systemId` = เล่มที่ถูกล็อกมาจากชั้นบน (คีย์ API ที่ผูกเล่มไว้ / หัว `X-Shark-System`)
 *   🔴 ค้นผ่าน `tenantDb` เสมอ ⇒ id ของร้านอื่นหาไม่เจอ (คืน null) ไม่ใช่ "หาไม่เจอแล้วตกไปเล่มแรก"
 * - `systemName` ใช้เมื่อร้านมีหลายเล่มและผู้ช่วยระบุชื่อมา (จับคู่แบบไม่สนตัวพิมพ์/บางส่วนของชื่อ)
 */
async function findAccountSystem(
  tenantId: string,
  opts: { systemName?: string; systemId?: string } = {},
): Promise<{ id: string; name: string } | null> {
  if (opts.systemId) {
    return tenantDb({ tenantId }).appSystem.findFirst({
      where: { id: opts.systemId, type: "ACCOUNT" },
      select: { id: true, name: true },
    });
  }
  const systems = await tenantDb({ tenantId }).appSystem.findMany({
    where: { type: "ACCOUNT" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (systems.length === 0) return null;
  const want = opts.systemName?.trim().toLowerCase();
  if (want) {
    const hit = systems.find((s) => s.name.toLowerCase().includes(want));
    if (hit) return hit;
  }
  return systems[0] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. สคีมาที่ผู้ช่วยเห็น (parameters) — ปกติ = สคีมาของ op + path param
// ─────────────────────────────────────────────────────────────────────────────

type JsonSchema = Record<string, unknown>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_OR_DAY = /^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/;

const DOC_TYPES = [
  "QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "TAX_INVOICE_ABB", "DEPOSIT_RECEIPT",
  "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "PURCHASE", "EXPENSE", "PURCHASE_ORDER",
  "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT",
  "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED", "COMBINED_PAYMENT",
] as const;

const WHT_INCOME_TYPES = [
  "SALARY", "COMMISSION", "ROYALTY", "INTEREST", "DIVIDEND", "RENT", "PROFESSIONAL",
  "CONTRACTOR", "SERVICE", "M40_1", "M40_2", "M40_3", "M40_4", "M40_5", "M40_6", "M40_7", "M40_8",
] as const;

const REPORT_KINDS = [
  "trial-balance", "profit-loss", "balance-sheet", "cash-flow", "vat-pp30", "aging", "general-ledger",
  "journal-book", "subsidiary-ledger", // ACC T4.2 ▸ สมุดรายวันแบบเต็ม · บัญชีย่อยลูกหนี้/เจ้าหนี้รายตัว ◂
  "cash-book", // ACC T5.2 ▸ รายงานเงินสดรับ-จ่าย (เกณฑ์เงินสด) ◂
] as const;
type ReportKind = (typeof REPORT_KINDS)[number];

/** รายงาน 1 tool ครอบ 7 op — kind เลือกว่าจะเดินไป op ไหน (ทะเบียนเดียวกัน ไม่ได้เขียนตรรกะใหม่) */
const REPORT_OP_OF: Record<ReportKind, string> = {
  "trial-balance": "reports.trial-balance",
  "profit-loss": "reports.profit-loss",
  "balance-sheet": "reports.balance-sheet",
  "cash-flow": "reports.cash-flow",
  "vat-pp30": "reports.vat-pp30",
  aging: "reports.aging",
  "general-ledger": "reports.general-ledger",
  "journal-book": "reports.journal-book",
  "subsidiary-ledger": "reports.subsidiary-ledger",
  "cash-book": "reports.cash-book",
};

const reportArgs = z
  .object({
    kind: z.enum(REPORT_KINDS).describe("Which report to read."),
    from: z.string().regex(MONTH_OR_DAY).optional().describe("Start of the range, `YYYY-MM` or `YYYY-MM-DD`. Default: this month."),
    to: z.string().regex(MONTH_OR_DAY).optional().describe("End of the range. Default: this month."),
    asOf: z.string().regex(MONTH_OR_DAY).optional().describe("Balance sheet and aging read the numbers at this date. Default: today."),
    period: z.string().regex(MONTH).optional().describe("Month `YYYY-MM` of the VAT PP30 return. Default: this month."),
    direction: z.enum(["AR", "AP"]).optional().describe("Aging and subsidiary-ledger: AR = customers owe us, AP = we owe vendors. Default AR."),
    book: z.enum(["SALES", "PURCHASES", "RECEIPTS", "PAYMENTS", "GENERAL"]).optional().describe("Journal-book only: one journal book. Omit for every book."),
    page: z.number().int().min(1).optional().describe("Journal-book only: page of 200 entries. Default 1."),
    accountId: z.string().min(1).max(40).optional().describe("General ledger only: which ledger account to read (from account_chart_of_accounts)."),
    contactId: z.string().min(1).max(40).optional().describe("Aging and subsidiary-ledger: limit to one contact (subsidiary-ledger then also returns its lines)."),
  })
  .strict();

const listDocumentsArgs = z
  .object({
    type: z.enum(DOC_TYPES).optional().describe("Document type. Omit for every type."),
    tab: z.string().max(40).optional().describe("Status tab of that type, for example `draft`, `awaiting`, `partial`, `paid`, `overdue`, `cancelled`. Needs `type`."),
    status: z.string().max(200).optional().describe("Filter by status instead of a tab, or `OVERDUE` / `ALL`."),
    q: z.string().max(200).optional().describe("Free text: document number or contact name."),
    contactId: z.string().max(40).optional().describe("Only documents of this contact."),
    from: z.string().regex(DAY).optional().describe("Issued on or after this Thai calendar day."),
    to: z.string().regex(DAY).optional().describe("Issued on or before this Thai calendar day."),
    page: z.number().int().min(1).optional().describe("Page number, 1 based. Default 1."),
  })
  .strict();

const recordPaymentArgs = z
  .object({
    documentId: z.string().min(1).max(40).describe("Id of the invoice, deposit, purchase or expense being settled."),
    paidAt: z.string().regex(DAY).describe("Day the money moved (Thai calendar day, `YYYY-MM-DD`)."),
    amountSatang: z.number().int().positive().describe("Money actually received or paid in satang, excluding withholding tax. 1,070.00 baht is 107000."),
    financeAccountId: z.string().min(1).max(40).optional().describe("Cash box, bank account or wallet the money moves through (from account_finance_balances)."),
    whtAmountSatang: z.number().int().min(0).optional().describe("Withholding tax in satang, when the payer kept some back."),
    whtRateBp: z.number().int().min(0).max(10000).optional().describe("Withholding tax rate in basis points (1% = 100). Suggested rates per income type: account_tax_settings."),
    whtIncomeType: z.enum(WHT_INCOME_TYPES).optional().describe("Type of income for the withholding tax certificate, for example SERVICE for 40(8)."),
    feeSatang: z.number().int().min(0).optional().describe("Bank or gateway fee in satang, booked as an expense."),
    note: z.string().max(20).optional().describe("Short note on the payment row."),
    // ACC T6.5 (เลน 2) ▸ เอกสารสกุลต่างประเทศ ◂
    fx: z
      .object({ fcAmount: z.number().int().positive().describe("Amount in the document's currency x100 (USD 100.50 = 10050)."), rate: z.string().regex(/^\d{1,9}(\.\d{1,6})?$/).describe("Baht per 1 unit on the payment day."), rateDate: z.string().regex(DAY).optional() })
      .strict()
      .optional()
      .describe("Only for a document in a foreign currency: the system derives the baht amount settled and books the realised exchange gain/loss (amountSatang is ignored)."),
  })
  .strict();

/** ตัวปรับต่อ tool — มีเฉพาะตัวที่สคีมาของ REST ไม่เหมาะให้ผู้ช่วยกรอกตรง ๆ */
type ToolAdapter = {
  /** สคีมาที่ผู้ช่วยเห็นแทนสคีมาของ op (ไม่ระบุ = ใช้ของ op ตรง ๆ) */
  args?: z.ZodType;
  /** คำอธิบายแทน summary ของ op (ใช้เมื่อ tool ครอบหลาย op) */
  description?: string;
  /**
   * ช่องที่ "จำเป็นจริงในทางปฏิบัติ" แม้ zod ของ REST จะปล่อยว่างได้
   * (เช่นเอกสารต้องมีบรรทัด — REST ตรวจในชั้นบริการตามชนิดเอกสาร แต่ผู้ช่วยควรรู้ตั้งแต่ตอนเรียก)
   */
  extraRequired?: string[];
  /** SEC S3a.1-R2 ▸ R-Z45: ประโยคต่อท้ายคำอธิบายของ op (ไม่แทน summary) ◂ */
  extraHint?: string;
  /** args (ผ่าน zod แล้ว) → op ที่จะรันจริง + input/params ของมัน */
  toCall?: (args: Record<string, unknown>) => { opId?: string; input: unknown; params?: Record<string, string> };
};

const ADAPTERS: Record<string, ToolAdapter> = {
  // สร้างเอกสาร: schema ของ REST ปล่อย `lines` ว่างได้ (ใบรวม/ใบวางบิลใช้ `childIds` แทน)
  // แต่ผู้ช่วยสร้างเอกสารปกติเสมอ ⇒ บอกให้ชัดว่าต้องมีบรรทัด (ไม่งั้นเดาว่า "ไม่ต้องส่งก็ได้")
  "documents.create": {
    extraRequired: ["lines"],
    // SEC S3a.1-R2 ▸ R-Z45 (F6): ใบ→ลูกค้าในเทิร์นเดียว — ระบบเติมเลขที่/ลิงก์ให้ตอนส่ง (dispatchChatSend) ◂
    extraHint:
      "If the user also asks to send this document to the customer, call send_customer_message in the same turn with kind='quote' and no documentId; the system adds the document number and link when sending, after the document has been approved. " +
      // SEC S3a.1-R2 ▸ R-Z49: VAT มาจากค่าตั้งค่าของร้าน (ระบบเติมให้) — ห้ามถาม ◂
      "VAT: if the user does not mention VAT, leave vatRateBp and vatMode out; the system fills them from the shop's settings (registered: the standard rate from the book's legal value table added on top; not registered: no VAT). Do not ask about VAT; ask only for what the system cannot fill in (customer name, items, prices).",
  },
  // รายงาน: 7 op ใต้ชื่อเดียว — ผู้ช่วยเลือกด้วย `kind` (ถามว่า "กำไรเดือนนี้เท่าไร" ไม่ต้องรู้ชื่อ endpoint)
  "reports.profit-loss": {
    args: reportArgs,
    description:
      "Financial statements and tax reports of this accounting book: trial balance, profit and loss, balance sheet, cash flow, the monthly VAT PP30 return, receivable/payable aging, the general ledger of one account, the journal book in full form (every line with debit and credit) the subsidiary ledger of receivables or payables per contact, and the cash receipts and payments report on the cash basis (the daily income and expense report individual shops that are not VAT registered keep). Pick the report with `kind`; ranges default to the current Thai month. Financial statements from the system are drafts for the bookkeeper/auditor (field draftLabelTh); say so when quoting them.",
    toCall: (a) => {
      const kind = String(a.kind) as ReportKind;
      const month = thaiMonthKey();
      const from = typeof a.from === "string" ? a.from : month;
      const to = typeof a.to === "string" ? a.to : month;
      const opId = REPORT_OP_OF[kind];
      if (kind === "balance-sheet") return { opId, input: { asOf: typeof a.asOf === "string" ? a.asOf : month } };
      if (kind === "vat-pp30") return { opId, input: { period: typeof a.period === "string" ? a.period : month } };
      if (kind === "aging") {
        return {
          opId,
          input: {
            direction: typeof a.direction === "string" ? a.direction : "AR",
            ...(typeof a.asOf === "string" && DAY.test(a.asOf) ? { asOf: a.asOf } : {}),
            ...(typeof a.contactId === "string" ? { contactId: a.contactId } : {}),
          },
        };
      }
      if (kind === "journal-book") {
        return { opId, input: { from: monthEdge(from, "start"), to: monthEdge(to, "end"), ...(typeof a.book === "string" ? { book: a.book } : {}), ...(typeof a.page === "number" ? { page: a.page } : {}) } };
      }
      if (kind === "subsidiary-ledger") {
        return {
          opId,
          input: {
            side: typeof a.direction === "string" ? a.direction : "AR",
            from: monthEdge(from, "start"),
            to: monthEdge(to, "end"),
            ...(typeof a.contactId === "string" ? { contactId: a.contactId } : {}),
          },
        };
      }
      if (kind === "cash-book") return { opId, input: { from: monthEdge(from, "start"), to: monthEdge(to, "end") } };
      if (kind === "general-ledger") {
        return {
          opId,
          input: {
            accountId: typeof a.accountId === "string" ? a.accountId : "",
            from: monthEdge(from, "start"),
            to: monthEdge(to, "end"),
          },
        };
      }
      return { opId, input: { from, to } };
    },
  },
  // รายการเอกสาร: `type` ต้องเป็น enum จริง ไม่ใช่สตริงอิสระแบบ query string
  // (ผู้ช่วยพิมพ์ชนิดมั่วต้องเด้งเป็นข้อความไทย ไม่ใช่คืนรายการว่างให้เข้าใจผิด)
  "documents.list": {
    args: listDocumentsArgs,
    toCall: (a) => ({ input: { ...a, pageSize: 20 } }),
  },
  // รับ/จ่ายชำระ: REST รับเป็น `rows[]` (บันทึกหลายงวดในคำสั่งเดียว) — ผู้ช่วยทำทีละครั้งเสมอ
  "payments.record": {
    args: recordPaymentArgs,
    toCall: (a) => ({
      input: {
        documentId: a.documentId,
        rows: [
          {
            paidAt: a.paidAt,
            amountSatang: a.amountSatang,
            ...(a.financeAccountId === undefined ? {} : { financeAccountId: a.financeAccountId }),
            ...(a.whtAmountSatang === undefined ? {} : { whtAmountSatang: a.whtAmountSatang }),
            ...(a.whtRateBp === undefined ? {} : { whtRateBp: a.whtRateBp }),
            ...(a.whtIncomeType === undefined ? {} : { whtIncomeType: a.whtIncomeType }),
            ...(a.feeSatang === undefined ? {} : { feeSatang: a.feeSatang }),
            ...(a.note === undefined ? {} : { note: a.note }),
            ...(a.fx === undefined ? {} : { fx: a.fx }), // ACC T6.5 ◂
          },
        ],
      },
    }),
  },
};

/** ชื่ออาร์กิวเมนต์ของ path param — `{id}` ของ `/documents/{id}/issue` = `documentId` (ชื่อกลาง ๆ อ่านไม่รู้เรื่อง) */
function pathArgsOf(op: ApiOp): { arg: string; param: string }[] {
  const segments = op.path.split("/").filter(Boolean);
  const out: { arg: string; param: string }[] = [];
  segments.forEach((seg, i) => {
    if (!seg.startsWith("{") || !seg.endsWith("}")) return;
    const param = seg.slice(1, -1);
    if (param !== "id" && param !== "key") {
      out.push({ arg: param, param });
      return;
    }
    const owner = segments[i - 1] ?? "";
    const singular = owner.replace(/s$/, "");
    const camel = singular.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
    out.push({ arg: `${camel}${param === "id" ? "Id" : "Key"}`, param });
  });
  return out;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ─────────────────────────────────────────────────────────────────────────────
// ACC T7.9 ▸ สคีมาที่ยื่นโมเดล "ผอม" — ตัดเฉพาะของที่โมเดลไม่ได้ใช้/ซ้ำ ไม่ตัดความสามารถ (ledger/wo-notes/T7.9-token-cost.md)
//   ค่าที่ส่งมาตรวจด้วย zod ของ op ตัวเดิมเสมอ (runAccountTool → validateOpInput) ⇒ เพดานความยาว/รูปแบบยังบังคับที่เซิร์ฟเวอร์
//   ① `acknowledge` ไม่ยื่นโมเดล: รั้ว T7.6 ตัดค่าที่โมเดลส่งทิ้งเสมอ (คนเท่านั้นที่รับทราบบนการ์ดยืนยัน) — enum ~150 รหัส ≈ 1k token ต่อเครื่องมือ
//   ② `anyOf [X, null]` → `type: [X, "null"]` (ความหมายเดิม: ส่ง null = ล้างค่า)
//   ③ ตัวเลขเพดาน MAX_SAFE_INTEGER · maxLength ≥ 200 · maxItems ≥ 50 = เสียงรบกวน (zod ยังตรวจ)
//   ④ enum ยาว > 40 ค่า → string + คำอธิบายเดิม (zod ยังตรวจรหัส · ผิด = error ไทย)
//   ⑤ คำอธิบายวันที่ซ้ำชื่อช่อง → "Thai calendar day." (pattern บอกรูปแบบอยู่แล้ว)
// ─────────────────────────────────────────────────────────────────────────────

const BIG_ENUM = 40;
const DATE_DESC = /^\w+ \(Thai calendar day, YYYY-MM-DD\)\.$/;

/** ทำให้โหนดสคีมาผอมลง (บริสุทธิ์ · คืนโหนดใหม่) */
export function slimSchemaNode(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(slimSchemaNode);
  if (!isRecord(node)) return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "maximum" && v === Number.MAX_SAFE_INTEGER) continue;
    if (k === "minimum" && v === Number.MIN_SAFE_INTEGER) continue;
    if (k === "maxLength" && typeof v === "number" && v >= 200) continue;
    if (k === "maxItems" && typeof v === "number" && v >= 50) continue;
    out[k] = k === "properties" && isRecord(v) ? Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, slimSchemaNode(pv)])) : slimSchemaNode(v);
  }
  if (typeof out.description === "string" && DATE_DESC.test(out.description)) out.description = "Thai calendar day.";
  if (Array.isArray(out.enum) && out.enum.length > BIG_ENUM && out.type === "string") delete out.enum;
  // ② anyOf [X, {type:null}] → X ที่รับ null ได้ (X ต้องเป็นชนิดเดียว ไม่ซ้อน)
  const alt = out.anyOf;
  if (Array.isArray(alt) && alt.length === 2) {
    const nul = alt.findIndex((a) => isRecord(a) && a.type === "null" && Object.keys(a).length === 1);
    const other = alt[1 - nul];
    if (nul >= 0 && isRecord(other) && typeof other.type === "string" && !other.anyOf && !other.oneOf && !other.$ref) {
      const { anyOf: _drop, ...rest } = out;
      void _drop;
      const merged: Record<string, unknown> = { ...other, ...rest, type: [other.type, "null"] };
      if (Array.isArray(other.enum)) merged.enum = [...other.enum, null];
      return merged;
    }
  }
  return out;
}

/** สคีมา JSON ของ tool = path param + สคีมา input (หรือของ adapter) + `systemName` ตัวเลือก */
function parametersOf(op: ApiOp): JsonSchema {
  const adapter = ADAPTERS[op.id];
  const schemaOfTool = adapter?.args ?? op.input;
  const raw = schemaOfTool ? jsonSchemaOf(schemaOfTool, "input") : {};
  const base = slimSchemaNode(raw) as JsonSchema;
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  if (!adapter?.args) {
    for (const { arg } of pathArgsOf(op)) {
      properties[arg] = { type: "string", minLength: 1, description: "Record id (from the matching list tool)." };
      required.push(arg);
    }
  }
  const baseProps = isRecord(base.properties) ? base.properties : {};
  // ① รั้ว T7.6 ตัด `acknowledge` ของโมเดลทิ้งเสมอ ⇒ ไม่ยื่นช่องนี้ (คนติ๊กรับทราบบนการ์ดยืนยัน)
  for (const [k, v] of Object.entries(baseProps)) if (k !== "acknowledge") properties[k] = v;
  if (Array.isArray(base.required)) for (const r of base.required) if (String(r) !== "acknowledge") required.push(String(r));
  for (const r of adapter?.extraRequired ?? []) if (!required.includes(r) && properties[r] !== undefined) required.push(r);
  properties.systemName = {
    type: "string",
    description: "Book name; only when the business keeps several books.",
  };
  const schema: JsonSchema = { type: "object", properties, additionalProperties: false };
  if (required.length > 0) schema.required = required;
  // สคีมาย่อยที่ zod แยกไว้ (`$defs`) ต้องติดไปด้วย ไม่งั้น `$ref` ชี้ที่ว่าง
  if (base.$defs !== undefined) schema.$defs = base.$defs;
  return schema;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. ทะเบียน tool ของสกิล (สร้างจาก ACCOUNT_OPS ตัวเดียว)
// ─────────────────────────────────────────────────────────────────────────────

export type AccountToolInfo = {
  name: string;
  opId: string;
  /** read = ทำทันที · write/danger = ต้องมีคนยืนยัน */
  write: boolean;
  danger: boolean;
  /** ACC T7.6 ▸ op อ่านที่คืนชุดข้อเสนอ (`tool.batch`) ◂ */
  batch?: boolean;
  description: string;
  parameters: JsonSchema;
};

let toolCache: AccountToolInfo[] | null = null;

/** op ทุกตัวที่ประกาศ `tool` — แหล่งความจริงเดียวของทั้งสกิล */
export function accountToolOps(): ApiOp[] {
  return ACCOUNT_OPS.filter((o) => o.tool);
}

export function accountToolInfos(): AccountToolInfo[] {
  if (toolCache) return toolCache;
  toolCache = accountToolOps().map((op) => {
    const tool = op.tool!;
    const adapter = ADAPTERS[op.id];
    const description = [adapter?.description ?? op.summary, tool.hint ?? "", adapter?.extraHint ?? ""].filter(Boolean).join(" ");
    return {
      name: tool.name,
      opId: op.id,
      write: needsProposal("account", op),
      danger: op.kind === "danger",
      ...(tool.batch ? { batch: true } : {}),
      description,
      parameters: parametersOf(op),
    };
  });
  return toolCache;
}

export function accountToolNames(): string[] {
  return accountToolInfos().map((t) => t.name);
}

/** ACC T7.1 ▸ ชื่อ tool → สกิลที่ op ประกาศ (`tool.skill` · ไม่ระบุ = "account") — ด่าน assertSkillRegistryComplete ใช้ตรวจว่าลงทะเบียนถูกหมวด ◂ */
export function accountToolSkillMap(): Map<string, string> {
  return new Map(accountToolOps().map((o) => [o.tool!.name, o.tool!.skill ?? "account"]));
}

const KIND_PREFIX = "account.";

/** ประเภทข้อเสนอของ op บัญชี — `account.<op id>` เช่น `account.documents.create` */
export function accountKindOf(opId: string): string {
  return `${KIND_PREFIX}${opId}`;
}

export function isAccountKind(kind: string): boolean {
  return kind.startsWith(KIND_PREFIX) && accountToolOps().some((o) => accountKindOf(o.id) === kind);
}

/** สิทธิ์ต่อ kind — ดึงจาก `op.action` ตรง ๆ (ห้ามพิมพ์ซ้ำ: op เปลี่ยน action แล้วข้อเสนอต้องเปลี่ยนตาม) */
export function accountKindAccess(): Record<string, { module: string; action: string }> {
  const out: Record<string, { module: string; action: string }> = {};
  for (const op of accountToolOps()) {
    if (!needsProposal("account", op)) continue; // อ่านทันที = ไม่ใช่ข้อเสนอ
    out[accountKindOf(op.id)] = { module: "account", action: op.action };
  }
  return out;
}

/** kind ที่ต้องยืนยัน 2 ชั้น = op ชนิด `danger` ทุกตัวที่เปิดเป็น tool */
/** ชนิดงานบัญชี → หมวดงานที่กลับไม่ได้ของรั้ว (เฉพาะคำสั่งที่มีหมวดประจำตัว) — kind-tables ใช้เลือกข้อความยืนยัน */
export function accountFenceCategories(): Record<string, string> {
  return Object.fromEntries(accountToolOps().flatMap((o) => { const c = irreversibleCategoryOf(o); return c ? [[accountKindOf(o.id), c]] : []; }));
}

export function accountDestructiveKinds(): string[] {
  return accountToolOps().filter((o) => o.kind === "danger").map((o) => accountKindOf(o.id));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3.1 ขอบเขตสิทธิ์ของ "คีย์ API" ที่เรียกผ่าน /api/v1/ai/* (WO E2)
//
// 🔴 กติกา: AI ภายนอกที่ถือคีย์ทำได้ไม่เกิน scope ของคีย์ใบนั้น — เท่ากับ REST `/api/v1/account/*` เป๊ะ
//    (scope ที่ต้องใช้ = `op.action` ตรงจากทะเบียน ไม่มีตารางสิทธิ์ชุดที่สอง)
// คีย์ `scopes: []` (คีย์รุ่นเดิมก่อน A1) = **ไม่มีสิทธิ์บัญชี** (Fable E2 ตรวจรับ): สกิลบัญชีเป็นของใหม่
//    ผู้เชื่อมต่อเดิมไม่เคยได้ข้อมูลบัญชีผ่านทางนี้ จึงไม่มี "พฤติกรรมเดิม" ให้รักษา · และต้องเท่ากับ REST
//    (`membershipFromScopes([])` = ไม่มี permission → 403) ไม่งั้นคีย์เก่าทุกใบบน prod จะอ่านงบ/ลูกหนี้ได้ผ่าน AI route
//    tool นอกสกิลบัญชี (63 ตัวเดิม) ยังคงพฤติกรรมเดิมของ `/api/v1/ai/*` ไม่เกี่ยวกับด่านนี้
// ─────────────────────────────────────────────────────────────────────────────

/** scope ที่ต้องมีเพื่อเรียก tool นี้ (= `op.action`) · null = ไม่ใช่ tool ของสกิลบัญชี */
export function accountToolScope(toolName: string): string | null {
  return accountToolOps().find((o) => o.tool?.name === toolName)?.action ?? null;
}

/** คีย์ที่มี scope ชุดนี้ เรียก tool บัญชีตัวนี้ได้ไหม (tool นอกสกิลบัญชี = ไม่เกี่ยว คืน true) */
export function accountToolAllowedForScopes(toolName: string, scopes: string[]): boolean {
  const op = accountToolOps().find((o) => o.tool?.name === toolName);
  if (!op) return true;
  // audit 1214 S2-A ▸ คีย์ทางเลือกฝั่งรายจ่าย (altActions) เท่าด่าน REST ◂
  return scopesCanAccount(scopes, op.action) || (op.altActions ?? []).some((a) => scopesCanAccount(scopes, a));
}


// ─────────────────────────────────────────────────────────────────────────────
// 4. เตรียมคำสั่ง: args ของผู้ช่วย → { op, input, params }
// ─────────────────────────────────────────────────────────────────────────────

type Prepared = { op: ApiOp; input: unknown; params: Record<string, string>; args: Record<string, unknown> };
type PrepareResult = { ok: true; prepared: Prepared } | { ok: false; error: string };

function opOf(opId: string): ApiOp | undefined {
  return ACCOUNT_OPS.find((o) => o.id === opId);
}

/**
 * SEC S3a.1-R2 ▸ R-Z49 (รอบจริง #2): ค่าปริยาย VAT ของ `documents.create` จากค่าตั้งค่าเล่ม (`AccountSettings.vatRegistered`) —
 *   บรรทัดที่ไม่ระบุ `vatRateBp` ⇒ อัตรามาตรฐานจากตารางค่ากฎหมายของสมุด (ACC T0.2 · legal-values) เมื่อจด VAT · 0 เมื่อไม่จด · ไม่ระบุ `vatMode` ⇒ EXCLUDE เมื่อจด · NONE เมื่อไม่จด
 *   (ค่าที่ผู้ใช้/โมเดลระบุเองชนะเสมอ) · ใช้ทั้งตอนเสนอ (สรุปยอดรวม VAT ถูก) และก่อนลงมือ (ข้อเสนอรุ่นเก่าที่ยังไม่มีค่า)
 *   ไม่มีแถวตั้งค่า = ค่าปริยายของ schema (จด VAT) · op อื่น = คืน input เดิม
 */
/** audit 1214 RV3 (SF3) ▸ ข้อเสนออนุมัติ/ตีกลับของผู้ช่วย ผูกกับเนื้อหาเอกสาร "ตอนเสนอ" (contentHash) — แก้เอกสารระหว่างรอคนกดยืนยัน = ยืนยันแล้วถูกปฏิเสธ */
/** Leka MCP phase 2 (A7) ▸ ช่องร่องรอยของที่มาภายนอก (audit-trail อ่าน externalKey เป็นชื่อที่แสดง) */
function externalAudit(e: ProposalFence["external"] | undefined): Record<string, string> {
  if (!e) return {};
  return "keyId" in e ? { externalKey: e.keyName, externalKeyId: e.keyId } : { externalKey: e.clientName, externalGrantId: e.grantId };
}

export async function fillApprovalHash(opId: string, tenantId: string, systemId: string, input: unknown, params: Record<string, string | undefined> | undefined): Promise<unknown> {
  if (opId !== "documents.approval.decide" || !isRecord(input) || typeof input.contentHash === "string") return input;
  const docId = params?.id;
  if (!docId) return input;
  const { approvalContentHash } = await import("@/lib/modules/account/approval-chain");
  const h = await approvalContentHash(tenantDb({ tenantId, systemId }) as never, { tenantId, systemId }, docId);
  return h ? { ...input, contentHash: h } : input;
}

export async function fillDocVatDefaults(opId: string, tenantId: string, systemId: string, input: unknown): Promise<unknown> {
  if (opId !== "documents.create" || !isRecord(input)) return input;
  const lines = Array.isArray(input.lines) ? input.lines : null;
  const needLine = !!lines?.some((l) => isRecord(l) && l.vatRateBp === undefined);
  if (!needLine && input.vatMode !== undefined) return input;
  const st = await tenantDb({ tenantId, systemId }).accountSettings.findFirst({ where: { systemId }, select: { vatRegistered: true } });
  const registered = st?.vatRegistered ?? true;
  const stdBp = registered ? await vatRateBpAt({ tenantId, systemId }, accountNow()) : 0;
  return {
    ...input,
    ...(input.vatMode === undefined ? { vatMode: registered ? "EXCLUDE" : "NONE" } : {}),
    ...(lines ? { lines: lines.map((l) => (isRecord(l) && l.vatRateBp === undefined ? { ...l, vatRateBp: stdBp } : l)) } : {}),
  };
}

function prepareCall(op: ApiOp, rawArgs: unknown): PrepareResult {
  const args = isRecord(rawArgs) ? { ...rawArgs } : {};
  delete args.systemName;
  const adapter = ADAPTERS[op.id];

  if (adapter?.args && adapter.toCall) {
    const parsed = validateWith(adapter.args, args);
    if (!parsed.ok) return { ok: false, error: detailsMessageTh(parsed.details) };
    const call = adapter.toCall(isRecord(parsed.input) ? parsed.input : {});
    const target = call.opId ? opOf(call.opId) : op;
    if (!target) return { ok: false, error: "ไม่พบคำสั่งที่ต้องใช้ในทะเบียน API บัญชี" };
    const checked = validateOpInput(target, call.input);
    if (!checked.ok) return { ok: false, error: detailsMessageTh(checked.details) };
    return { ok: true, prepared: { op: target, input: checked.input, params: call.params ?? {}, args } };
  }

  const params: Record<string, string> = {};
  const rest: Record<string, unknown> = {};
  const pathArgs = pathArgsOf(op);
  for (const [k, v] of Object.entries(args)) {
    const hit = pathArgs.find((p) => p.arg === k);
    if (hit) {
      if (typeof v !== "string" || v.trim() === "") return { ok: false, error: `ค่า ${k} ต้องเป็นรหัส (id) ที่ไม่ว่าง` };
      params[hit.param] = v.trim();
      continue;
    }
    rest[k] = v;
  }
  const missing = pathArgs.filter((p) => params[p.param] === undefined).map((p) => p.arg);
  if (missing.length > 0) return { ok: false, error: `ต้องระบุ ${missing.join(", ")} ด้วย` };

  const parsed = validateOpInput(op, rest);
  if (!parsed.ok) return { ok: false, error: detailsMessageTh(parsed.details) };
  return { ok: true, prepared: { op, input: parsed.input, params, args } };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. แปลงผลลัพธ์เป็น JSON ที่คนไทยอ่านรู้เรื่อง (LLM เอาไปเรียบเรียงต่อ)
// ─────────────────────────────────────────────────────────────────────────────

const MAX_ROWS = 20;

const baht = (satang: number): number => Math.round(satang) / 100;
const bahtText = (satang: number): string =>
  baht(satang).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** คีย์เงิน (ลงท้าย Satang) → ชื่อไทยที่บอกหน่วยชัด ๆ ว่าเป็น "บาท" */
const MONEY_TH: Record<string, string> = {
  amountSatang: "ยอดบาท",
  totalSatang: "รวมบาท",
  grandTotalSatang: "ยอดรวมบาท",
  subTotalSatang: "ยอดก่อนภาษีบาท",
  vatSatang: "ภาษีมูลค่าเพิ่มบาท",
  whtSatang: "หักณที่จ่ายบาท",
  paidSatang: "ชำระแล้วบาท",
  remainSatang: "คงเหลือบาท",
  discountSatang: "ส่วนลดบาท",
  balanceSatang: "ยอดคงเหลือบาท",
  openingSatang: "ยอดยกมาบาท",
  costSatang: "ราคาทุนบาท",
  salePriceSatang: "ราคาขายบาท",
  buyPriceSatang: "ราคาซื้อบาท",
  monthlySatang: "ค่าเสื่อมต่อเดือนบาท",
  accumDepreciationSatang: "ค่าเสื่อมสะสมบาท",
  netBookValueSatang: "มูลค่าคงเหลือบาท",
  salvageValueSatang: "ราคาซากบาท",
  debitSatang: "เดบิตบาท",
  creditSatang: "เครดิตบาท",
  netProfitSatang: "กำไรสุทธิบาท",
  grossProfitSatang: "กำไรขั้นต้นบาท",
  baseSatang: "ฐานภาษีบาท",
  cashTotalSatang: "เงินสดรวมบาท",
  monthDeltaSatang: "เปลี่ยนแปลงเดือนนี้บาท",
  overdueAmountSatang: "เกินกำหนดบาท",
  disposalAmountSatang: "ราคาขายซากบาท",
};

/** คีย์ทั่วไป → ไทย (ที่ไม่มีในนี้คงชื่อเดิมไว้ — ดีกว่าเดาผิด) */
const KEY_TH: Record<string, string> = {
  data: "รายการ",
  rows: "รายการ",
  accounts: "บัญชี",
  page: "หน้า",
  total: "ทั้งหมด",
  pageCount: "จำนวนหน้า",
  pageSize: "ต่อหน้า",
  hasMore: "มีต่อ",
  count: "จำนวน",
  docs: "จำนวนใบ",
  overdueDocs: "ใบเกินกำหนด",
  overdueCount: "จำนวนเกินกำหนด",
  contactCount: "จำนวนผู้ติดต่อ",
  id: "id",
  code: "รหัส",
  docNo: "เลขที่",
  journalNo: "เลขที่ใบสำคัญ",
  type: "ประเภท",
  status: "สถานะ",
  name: "ชื่อ",
  nameEn: "ชื่ออังกฤษ",
  kind: "ชนิด",
  contact: "ผู้ติดต่อ",
  contacts: "ผู้ติดต่อ",
  issueDate: "วันที่",
  dueDate: "ครบกำหนด",
  paidAt: "วันที่ชำระ",
  date: "วันที่",
  asOf: "ณ วันที่",
  from: "ตั้งแต่",
  to: "ถึง",
  period: "งวด",
  periodKey: "งวด",
  memo: "คำอธิบาย",
  note: "หมายเหตุ",
  overdue: "เกินกำหนด",
  tags: "ป้าย",
  source: "ที่มา",
  taxId: "เลขผู้เสียภาษี",
  phone: "โทรศัพท์",
  email: "อีเมล",
  address: "ที่อยู่",
  archived: "เก็บเข้ากรุแล้ว",
  active: "ใช้งานอยู่",
  revenue: "รายได้",
  income: "รายได้",
  expense: "รายจ่าย",
  expenses: "รายจ่าย",
  cogs: "ต้นทุนขาย",
  cash: "เงินสด",
  buckets: "ช่วงอายุหนี้",
  direction: "ทิศทาง",
  book: "สมุด",
  bookLabel: "สมุด",
  unitName: "หน่วย",
  category: "หมวด",
  onHand: "คงเหลือ",
  bankName: "ธนาคาร",
  accountNo: "เลขที่บัญชี",
  accountCode: "รหัสบัญชี",
  incomeTypeLabel: "ประเภทเงินได้",
  rateBp: "อัตรา(หมื่นละ)",
  summary: "สรุป",
  tabCounts: "จำนวนตามแท็บ",
  label: "ป้าย",
};

const DROP_KEYS = new Set(["tenantId", "systemId", "createdById", "uploadedById", "partyId"]);

function thaiKey(key: string): string {
  if (key.endsWith("Satang")) return MONEY_TH[key] ?? `${key.slice(0, -6)}บาท`;
  return KEY_TH[key] ?? key;
}

/** แปลงผลของ handler → โครงไทย: เงินเป็นบาท · ตัดคีย์ภายใน · จำกัดแถวยาว */
function thaiify(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) {
    const rows = value.slice(0, MAX_ROWS).map((v) => thaiify(v, depth + 1));
    return value.length > MAX_ROWS ? [...rows, `…แสดง ${MAX_ROWS} จาก ${value.length} รายการ`] : rows;
  }
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  // ACC T4 Job 0 ▸ คำเตือนกฎหมาย (มี code + ข้อความ): เลขาเห็นเฉพาะกฎหมายภาษาไทย — ตัด citation ดิบ (path ภายใน) · ป้าย V/U/S · วันที่ตรวจ ◂
  const isWarning = typeof value.code === "string" && (typeof value.messageTh === "string" || typeof value.message_th === "string");
  if (isWarning) {
    const law = typeof value.lawTh === "string" ? value.lawTh : typeof value.law_th === "string" ? value.law_th : publicCitationTh(typeof value.citation === "string" ? value.citation : "");
    const tagged = value.tag === "S" || value.tag === "U";
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (["citation", "tag", "checkedAt", "lawTh", "law_th"].includes(k) || DROP_KEYS.has(k) || v === null || v === undefined) continue;
      o[thaiKey(k)] = typeof v === "object" ? thaiify(v, depth + 1) : v;
    }
    if (law) o["อ้างอิงกฎหมาย"] = law;
    if (tagged) o["หมายเหตุ"] = "ค่าเริ่มต้นของระบบ — โปรดตรวจกับนักบัญชีของร้าน";
    return o;
  }
  for (const [k, v] of Object.entries(value)) {
    if (DROP_KEYS.has(k)) continue;
    if (v === null || v === undefined) continue;
    // ACC T4 Job 0 ▸ ที่มาของแถวค่ากฎหมาย/ป้ายความมั่นใจ: เลขาเห็นเฉพาะกฎหมายภาษาไทย (ไม่มี path ภายใน · ไม่มีป้าย V/U/S) ◂
    if ((k === "source" || k === "citation") && typeof v === "string" && /references\/|\.md\b|§/.test(v)) {
      const law = publicCitationTh(v);
      if (law) out["อ้างอิงกฎหมาย"] = law;
      continue;
    }
    if (k === "note" && typeof v === "string" && /skill|§|references\//i.test(v)) {
      const n = publicNoteTh(v);
      if (n) out[thaiKey(k)] = n;
      continue;
    }
    if (k === "tag" && typeof v === "string" && ["V", "V2", "S", "U"].includes(v)) {
      if (v === "S" || v === "U") out["หมายเหตุ"] = "ค่าเริ่มต้นของระบบ — โปรดตรวจกับนักบัญชีของร้าน";
      continue;
    }
    if (k.endsWith("Satang") && typeof v === "number") {
      out[thaiKey(k)] = baht(v);
      continue;
    }
    out[thaiKey(k)] = thaiify(v, depth + 1);
  }
  return out;
}

const rec = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});
const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** แดชบอร์ด: ผลดิบใหญ่มาก (≈8 KB) — ย่อเหลือสิ่งที่ตอบคำถามเจ้าของร้านได้จริง */
/** exported for qc-account-api-read-docs B1-D1.8d (audit 1214 R2) */
export function renderDashboard(data: unknown): unknown {
  const d = rec(data);
  const kpi = rec(d.kpi);
  const receivable = rec(kpi.receivable);
  const payable = rec(kpi.payable);
  const overdue = rec(kpi.overdue);
  const income = rec(d.income);
  const expense = rec(d.expense);
  const cash = rec(d.cash);
  return {
    "ณ วันที่": d.asOf,
    งวด: d.periodKey,
    ยอดค้างรับบาท: baht(num(receivable.amountSatang)),
    จำนวนใบค้างรับ: num(receivable.count),
    ยอดค้างจ่ายบาท: baht(num(payable.amountSatang)),
    จำนวนใบค้างจ่าย: num(payable.count),
    เกินกำหนด: {
      ยอดบาท: baht(num(overdue.amountSatang)),
      จำนวนใบ: num(overdue.count),
      ฝั่งลูกหนี้บาท: baht(num(rec(overdue.receivable).amountSatang)),
      ฝั่งเจ้าหนี้บาท: baht(num(rec(overdue.payable).amountSatang)),
    },
    // audit 1214 R2 ▸ ก้อนที่ op ซ่อนตามสิทธิ์ (ไม่มีคีย์) = ไม่ใส่ (ไม่แปลงเป็น 0 บาท) + บอกผู้ช่วยว่าผู้ถามไม่มีสิทธิ์ดู ◂
    ...("cashTotalSatang" in kpi ? { เงินสดและเงินฝากรวมบาท: baht(num(kpi.cashTotalSatang)) } : {}),
    ...("income" in d ? { รายได้งวดนี้บาท: baht(num(income.totalSatang)) } : {}),
    ...("expense" in d ? { รายจ่ายงวดนี้บาท: baht(num(expense.totalSatang)) } : {}),
    ...("cash" in d
      ? {
          ช่องทางเงิน: arr(cash.accounts)
            .slice(0, 10)
            .map((a) => {
              const x = rec(a);
              return { ชื่อ: x.name, ประเภท: x.type, ยอดคงเหลือบาท: baht(num(x.balanceSatang)) };
            }),
        }
      : {}),
    ...(arr(d.hidden).length ? { ไม่มีสิทธิ์ดู: arr(d.hidden).map((h) => (h === "cash" ? "เงินคงเหลือ" : h === "income" ? "รายได้" : "ค่าใช้จ่าย")) } : {}),
  };
}

/** อายุหนี้: เติม "ยอดรวม" ที่ REST ไม่ได้คืน (ผู้ช่วยต้องตอบยอดรวมได้โดยไม่ต้องบวกเอง) */
function renderAging(data: unknown): unknown {
  const d = rec(data);
  const rows = arr(d.rows);
  const totalSatang = rows.reduce<number>((sum, r) => sum + num(rec(r).totalSatang), 0);
  const overdueSatang = rows.reduce<number>((sum, r) => {
    const b = rec(rec(r).buckets);
    return sum + num(b.d1_30) + num(b.d31_60) + num(b.d61_90) + num(b.d90plus);
  }, 0);
  return {
    "ณ วันที่": d.asOf,
    ทิศทาง: d.direction === "AP" ? "เจ้าหนี้ (AP)" : "ลูกหนี้ (AR)",
    ยอดรวมบาท: baht(totalSatang),
    เกินกำหนดรวมบาท: baht(overdueSatang),
    จำนวนผู้ติดต่อ: rows.length,
    รายการ: thaiify(rows),
  };
}

const RENDERERS: Record<string, (data: unknown) => unknown> = {
  "dashboard.get": renderDashboard,
  "reports.aging": renderAging,
};

/** B2-R1 (R1-6) ▸ ผลที่มีลิงก์สาธารณะของเอกสารลูกค้า (เปิดได้โดยไม่ล็อกอิน) — ผู้ช่วยเห็นข้อความแต่ไม่เห็นลิงก์ ◂ */
const PUBLIC_LINK_OPS: ReadonlySet<string> = new Set(["documents.send-status", "documents.send-preview"]);

/** ลิงก์ที่มีไว้ส่งให้ลูกค้าจ่ายเงิน ไม่ใช่ตัวไฟล์ */
const SHAREABLE_URL_OPS: ReadonlySet<string> = new Set(["payment-requests.list"]);

/** B2-R2 (F4) ▸ ตัดที่อยู่ไฟล์ (url · fileUrl · thumbUrl · imageUrl …) ออกจากผลฝั่งผู้ช่วย — เปิดได้โดยไม่ล็อกอิน · ชื่อ ชนิด ขนาด รหัสไฟล์ยังอยู่ ◂ */
function withoutFileUrls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutFileUrls);
  if (!isRecord(v) || v instanceof Date) return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !/^(url|\w+Url)$/.test(k)).map(([k, x]) => [k, withoutFileUrls(x)]));
}

/** ผลที่ผู้ช่วยเห็น (exported for qc-b2-r1 · qc-b2-r2) */
export function renderToolResult(op: ApiOp, env: { data: unknown; page?: unknown; extra?: Record<string, unknown> }): unknown {
  if (PUBLIC_LINK_OPS.has(op.id)) return withoutLinks(renderResult(op, env));
  if (SHAREABLE_URL_OPS.has(op.id)) return renderResult(op, env);
  return renderResult(op, { ...env, data: withoutFileUrls(env.data), ...(env.extra ? { extra: withoutFileUrls(env.extra) as Record<string, unknown> } : {}) });
}

function renderResult(op: ApiOp, env: { data: unknown; page?: unknown; extra?: Record<string, unknown> }): unknown {
  const custom = RENDERERS[op.id];
  if (custom) return custom(env.data);
  const body = Array.isArray(env.data) ? { รายการ: thaiify(env.data) } : thaiify(env.data);
  const out: Record<string, unknown> = isRecord(body) ? { ...body } : { ผล: body };
  for (const [k, v] of Object.entries(env.extra ?? {})) out[thaiKey(k)] = thaiify(v);
  if (env.page) out[thaiKey("page")] = thaiify(env.page);
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. สรุปภาษาไทยของข้อเสนอ (การ์ดยืนยัน — ต้องไม่คลุมเครือ: ใคร/ใบไหน/กี่บาท)
// ─────────────────────────────────────────────────────────────────────────────

async function contactNameOf(tenantId: string, systemId: string, id: unknown): Promise<string | null> {
  if (typeof id !== "string" || !id) return null;
  const row = await tenantDb({ tenantId, systemId }).accountContact.findFirst({
    where: { id },
    select: { name: true },
  });
  return row?.name ?? null;
}

async function documentLabelOf(
  tenantId: string,
  systemId: string,
  id: unknown,
  can: (action: string) => boolean,
): Promise<{ text: string; amountSatang: number; contact: string | null } | null> {
  if (typeof id !== "string" || !id) return null;
  const row = await tenantDb({ tenantId, systemId }).accountDocument.findFirst({
    where: { id },
    select: { docNo: true, docType: true, direction: true, grandTotal: true, contact: { select: { name: true } } },
  });
  if (!row || !can(isExpenseSideDoc(row.docType, row.direction) ? EXPENSE_VIEW : "account.doc.view")) return null; // B2-R1 (R1-5): ดูฝั่งนั้นไม่ได้ = ไม่มีจริง
  return {
    text: `${docTypeLabel(row.docType)}${row.docNo ? ` ${row.docNo}` : " (ร่าง)"}`,
    amountSatang: row.grandTotal,
    contact: row.contact?.name ?? null,
  };
}

/**
 * H2-R3 (ก1) ▸ รหัสใน path → ชื่อช่องที่บอกชนิดแถว (`/reconcile/aliases/{id}` = aliasId) — ตัวค้นชื่อรู้ว่าต้องค้นตารางไหน ·
 *   ช่องที่ไม่มีตารางให้ค้น = "ระบบอ่านชื่อไม่ได้" (ไม่ใช่ "ไม่พบในร้าน") ◂
 */
const PARAM_AS: Record<string, string> = { aliaseId: "aliasId", recoverieId: "recoveryId", lineId: "statementLineId" };
function namedParams(op: ApiOp, params: Record<string, string>, taken: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { arg, param } of pathArgsOf(op)) {
    if (params[param] === undefined) continue;
    const name = param === "id" ? (PARAM_AS[arg] ?? arg) : param;
    out[name in taken ? param : name] = params[param]!;
  }
  return out;
}

type Can = (action: string) => boolean;
const seesAs = (viewer?: MembershipCtx | null): Can => (action) => !viewer || membershipCanAccount(viewer, action);

/** B2-R1 (R1-5) ▸ สรุปบอกเลข/ชื่อ/ยอดเฉพาะที่ผู้ถามเปิดดูเองได้ · คำสั่งที่ทำกับเอกสารหรือผู้ติดต่อใบเดียวซึ่งเขาดูไม่ได้ = ปฏิเสธเหมือนไม่มีจริง ◂ */
async function unseenTarget(p: Prepared, tenantId: string, systemId: string, can: Can): Promise<string | null> {
  // B2-R2 (F1): เอกสารที่อ้างใน body ด้วย (รับชำระ · ขอชำระ)
  const bodyDoc = rec(p.input).documentId;
  const docIds = [...(isDocScopedOp(p.op) ? [p.params.id] : []), ...(typeof bodyDoc === "string" && bodyDoc ? [bodyDoc] : [])];
  for (const id of docIds) if (!(await documentLabelOf(tenantId, systemId, id, can))) return "ไม่พบเอกสารนี้";
  if (/^\/contacts\/\{id\}(\/|$)/.test(p.op.path) && !(can("account.contact.view") && (await contactNameOf(tenantId, systemId, p.params.id)))) return "ไม่พบผู้ติดต่อนี้";
  return null;
}

/**
 * ชื่อของรหัสที่อ้าง เฉพาะที่คนอ่านการ์ดเปิดดูเองได้: ผู้ติดต่อ (`account.contact.view`) · เอกสาร/รายการชำระ/คำขอชำระ ตามฝั่งรายรับ-รายจ่ายของเอกสาร
 *   (มองไม่เห็น = เหมือนไม่พบ · รูปเดียวกับ CRM/สมาชิก) — ทางเดียวที่คำสรุปบัญชีค้นชื่อของรหัสในช่อง ◂
 */
async function visibleNames(tenantId: string, systemId: string, can: Can, fields: unknown): Promise<IdNameMap> {
  const names = await idNamesWithin(tenantId, ["account", "org"], { account: systemId }, fields);
  const of = (kind: string) => [...names.guards].filter(([, g]) => g.kind === kind);
  if (!can("account.contact.view")) names.hide(of("ACC_CONTACT").map(([id]) => id));
  const docs = of("ACC_DOC");
  if (docs.length > 0 && !(can("account.doc.view") && can(EXPENSE_VIEW))) {
    const rows = await tenantDb({ tenantId, systemId }).accountDocument.findMany({ where: { id: { in: docs.map(([, g]) => g.id) } }, select: { id: true, docType: true, direction: true } });
    const seen = new Set(rows.filter((r) => can(isExpenseSideDoc(r.docType, r.direction) ? EXPENSE_VIEW : "account.doc.view")).map((r) => r.id));
    names.hide(docs.filter(([, g]) => !seen.has(g.id)).map(([id]) => id));
  }
  return names;
}
/** หน่วยนับของสินค้า ไม่ใช่สาขา */
function unitAsProductUnit(op: ApiOp, fields: Record<string, unknown>): Record<string, unknown> {
  if (!op.path.startsWith("/products") || !("unitId" in fields)) return fields;
  const { unitId, ...rest } = fields;
  return { ...rest, productUnitId: unitId };
}
/** Q2 (รวม B2) ▸ รหัสที่คนแก้ใบใส่มาใหม่ แต่คนนั้นเปิดดูไม่ได้หรือไม่มีจริง (ตอบเหมือนกัน — ไม่ยืนยันว่ามีอยู่) ◂ */
export async function unseenAccountIds(opId: string, viewer: MembershipCtx, added: Record<string, unknown>, tenantId: string, systemId: string): Promise<string[]> {
  const op = opOf(opId);
  if (!op) return [];
  const fields = unitAsProductUnit(op, added);
  return missingIds(await visibleNames(tenantId, systemId, seesAs(viewer), fields), fields);
}

/**
 * คำสรุปบนการ์ด (H2-R2 จัดลำดับใหม่ · M1): บรรทัดหัว = ชื่องาน · เอกสาร · **ยอด** · ผู้ติดต่อ · "ชื่อ" →
 *   บรรทัดของเซิร์ฟเวอร์ (สมุด · ขยายความยอด · จาก→ไป · เดบิต/เครดิต) → ช่องที่จะบันทึก → ค่าอิสระ (เหตุผล ชื่อ หมายเหตุ) ท้ายสุด ·
 *   ทุกค่าที่ไม่ใช่ข้อความของเราผ่าน `cardText` (ปลอมบรรทัด/ซ่อนอักขระไม่ได้)
 *   H2-R3 (ต3) ▸ ชื่อค้นเฉพาะสมุดที่จะลงมือ · H2-R3b ▸ คืนสองหัว: `text` (การ์ด + บันทึกภายใน — หัวมีเลขเอกสาร/ชื่อ) และ
 *   `publicHead` (คืนให้ AI ภายนอก — ไม่มีชื่อ/เลขที่ที่ได้จากการค้นรหัส) ◂
 *   ตอนรวม B2 ▸ `can` = คนที่จะอ่านการ์ดเปิดดูอะไรได้ (บังคับส่ง — มองไม่เห็น = เหมือนไม่พบ) · `callerCan` = ผู้เรียกเครื่องมือ ถ้าเป็นคนละคนกับคนอ่านการ์ด (คีย์ API) ◂
 */
async function summarize(prepared: Prepared, tenantId: string, systemId: string, can: Can, callerCan: Can = can): Promise<{ text: string; publicHead: string }> {
  const { op, input, params, args } = prepared;
  const body = rec(input);
  const parts: string[] = [ownAiEnabled() ? op.label : neutralAiWords(op.label)];
  const looked = new Set<number>(); // ตำแหน่งใน parts ที่มาจากการค้นรหัส (ตัดออกจาก publicHead)
  const pushLooked = (t: string) => void (looked.add(parts.length), parts.push(t));
  const shown = new Set<string>(); // ช่องที่บอกไปแล้ว — ที่เหลือทุกช่องต้องอยู่ในบรรทัดรายละเอียด

  const docType = typeof body.type === "string" ? body.type : typeof body.docType === "string" ? body.docType : null;
  if (docType && DOC_TYPES.includes(docType as (typeof DOC_TYPES)[number])) {
    parts.push(docTypeLabel(docType as Parameters<typeof docTypeLabel>[0]));
    shown.add(typeof body.type === "string" ? "type" : "docType");
  } else if (typeof body.toType === "string") {
    parts.push(`เป็น ${docTypeLabel(body.toType as Parameters<typeof docTypeLabel>[0])}`);
    shown.add("toType");
  }

  const own = namedParams(op, params, body);
  const fields = unitAsProductUnit(op, { ...own, ...body });
  const names = await visibleNames(tenantId, systemId, can, fields);
  const nameOf = (id: unknown, key = "accountId") => (typeof id === "string" ? (names.get(id) ?? (names.searched.has(key) ? "ไม่พบในสมุด" : "ระบบอ่านชื่อไม่ได้")) : "—");

  const docId = params.id ?? body.documentId ?? args.documentId;
  const doc = await documentLabelOf(tenantId, systemId, docId, can);
  if (doc) {
    pushLooked(cardText(doc.text));
    for (const [k, v] of Object.entries(fields)) if (v === docId) shown.add(k);
  }
  if (params.paymentId && names.has(params.paymentId)) pushLooked(`รายการชำระ ${names.get(params.paymentId)}`), shown.add("paymentId");
  if (params.key) parts.push(`งวด ${cardText(params.key)}`), shown.add("key");
  if (typeof body.period === "string") parts.push(`งวด ${cardText(body.period)}`), shown.add("period");

  // ยอดบนหัว = ยอดเดียวกับที่รั้วนับ · งานลงเงินที่อ่านยอดไม่ได้ = บอกตรง ๆ (ไม่ใส่ยอดที่ผู้เรียกส่งมาแทน) ◂
  const posting = POSTING_OPS.has(op.id);
  const post = posting ? await postingAmountOf(op.id, input, params, tenantId, systemId) : null;
  const rows = arr(body.rows).map(rec);
  const hasFx = op.id === "payments.record" && rows.some((r) => r.fx);
  const money = rows.reduce((t, r) => t + num(r.amountSatang), 0);
  const wht = rows.reduce((t, r) => t + num(r.whtAmountSatang), 0);
  const asked = posting ? (post?.satang ?? 0) : await fenceAmountOf(op.id, input, params, tenantId, systemId);
  const amount = asked || (posting || op.id === "documents.get" ? 0 : (doc?.amountSatang ?? 0));
  if (posting && !post) parts.push("ยอด: ระบบอ่านยอดไม่ได้");
  else if (amount > 0) {
    const fee = amount - money - wht; // ฝั่งจ่าย: ค่าธรรมเนียมรวมอยู่ในยอด (H2-R3 ก3)
    const split = !hasFx && money > 0 && (wht > 0 || fee > 0) && (fee === 0 || fee === post?.feeSatang);
    // ยอดที่อ่านจากเอกสารซึ่งผู้เรียกเองเปิดดูไม่ได้ = อยู่บนการ์ดเท่านั้น ไม่กลับไปหาผู้เรียก
    const ownAmount = asked > 0 || callerCan === can || !!(await documentLabelOf(tenantId, systemId, docId, callerCan));
    (ownAmount ? (t: string) => void parts.push(t) : pushLooked)(`ยอด ${bahtText(amount)} บาท${split ? ` (เงิน ${bahtText(money)}${wht > 0 ? ` + หัก ณ ที่จ่าย ${bahtText(wht)}` : ""}${fee > 0 ? ` + ค่าธรรมเนียม ${bahtText(fee)}` : ""})` : ""}`);
    for (const k of ["amountSatang", "amount", "tieOffSatang", "costSatang", "totalSatang"]) if (body[k] === amount) shown.add(k);
  }

  const contactId = body.contactId ?? body.keepId ?? args.contactId ?? params.id;
  const seeContacts = can("account.contact.view");
  const ownContact = seeContacts ? await contactNameOf(tenantId, systemId, contactId) : null;
  const contactName = ownContact ?? doc?.contact ?? null;
  if (contactName) pushLooked(`ผู้ติดต่อ ${cardText(contactName)}`);
  if (ownContact) for (const [k, v] of Object.entries(fields)) if (v === contactId) shown.add(k);
  if (typeof body.mergeId === "string" && seeContacts) {
    const other = await contactNameOf(tenantId, systemId, body.mergeId);
    if (other) pushLooked(`รวมกับ "${cardText(other)}"`), shown.add("mergeId");
  }
  if (typeof body.name === "string") {
    parts.push(`"${cardText(body.name)}"`);
    if (op.id !== "contacts.update") shown.add("name");
  }

  const lines: string[] = [];
  // H2-R2 (M2) ▸ ร้านมีหลายสมุด: บอกเล่มที่จะลงมือจริง (จาก systemId ไม่ใช่ชื่อที่ผู้เรียกส่ง) ◂
  const books = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "ACCOUNT" }, select: { id: true, name: true } });
  if (books.length > 1) lines.push(`สมุด: ${cardText(books.find((b) => b.id === systemId)?.name) || "ไม่พบสมุดนี้ในร้าน"}`);
  lines.push(...(post?.lines ?? []).map((l) => cardText(l)));

  // TAXOPT2 ▸ วิธีปัด VAT: การ์ดยืนยันแสดง ก่อน → หลัง + ผลที่ตามมาเป็นภาษาไทย ◂
  if (op.id === "settings.vat-rounding.update" && (body.vatRounding === "LINE" || body.vatRounding === "DOCUMENT")) {
    const { getSettings } = await import("@/lib/modules/account/service");
    const { VAT_ROUNDING_EFFECT_TH, VAT_ROUNDING_LABEL_TH } = await import("@/lib/modules/account/api/ops/settings-write");
    const cur = (await getSettings(tenantId, systemId)).vatRounding;
    parts.push(`${VAT_ROUNDING_LABEL_TH[cur]} → ${VAT_ROUNDING_LABEL_TH[body.vatRounding]}${cur === body.vatRounding ? " (เท่าเดิม — ไม่มีอะไรเปลี่ยน)" : ""}`);
    parts.push(VAT_ROUNDING_EFFECT_TH);
    shown.add("vatRounding");
  }
  if (op.id === "journal.create") {
    for (const raw of arr(body.lines)) {
      const l = rec(raw);
      const [side, v] = num(l.debitSatang) > 0 ? ["เดบิต", num(l.debitSatang)] : ["เครดิต", num(l.creditSatang)];
      lines.push(`${side} ${nameOf(l.accountId)} ${bahtText(v as number)} บาท${l.contactId ? ` · ผู้ติดต่อ ${nameOf(l.contactId, "contactId")}` : ""}${typeof l.memo === "string" && l.memo ? ` · ${cardText(l.memo)}` : ""}`);
    }
    shown.add("lines");
  } else if (op.id === "finance.transfer") {
    lines.push(`จาก ${nameOf(body.fromId, "fromId")} → ไป ${nameOf(body.toId, "toId")}`);
    shown.add("fromId").add("toId");
  } else if (op.id === "settings.assistant-limits.update") {
    const { assistantLimitsView } = await import("@/lib/modules/account/assistant-limits");
    const cur = new Map((await assistantLimitsView({ tenantId, systemId })).rows.map((r) => [r.roleKey, r]));
    const text = (v: unknown) => (v === undefined || v === "default" ? "ตามเพดานอนุมัติของแต่ละคน" : v === null ? "ไม่จำกัด" : `${bahtText(num(v))} บาท`);
    for (const [role, v] of Object.entries(rec(body.limits))) lines.push(`${cardText(cur.get(role)?.roleName ?? role)}: ${text(cur.get(role)?.limitSatang)} → ${text(v)}`);
    shown.add("limits");
  }
  // H2-R1 ข้อ 2 ▸ ทุกช่องที่จะบันทึกต้องอยู่บนการ์ด (รหัสแถว = ชื่อจริงในร้าน) · H2-R2 (S1) ▸ สกุลต่างประเทศ: ตัดยอดบาทที่ตัวลงมือไม่ใช้ และหน่วยย่อยดิบ ◂
  const view = payloadFields(fields);
  if (hasFx) {
    if (!post) for (const r of rows) if (r.fx) lines.push(`ที่ส่งมา: ${fcText(num(rec(r.fx).fcAmount), "(สกุลต่างประเทศ)")} อัตรา ${cardText(rec(r.fx).rate)}`);
    view.rows = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !(r.fx && (k === "amountSatang" || k === "fx")))));
  }
  // H2-R3 ▸ เอกสารที่ตัวลงมือไม่คิด VAT: บอก "ไม่มี VAT" และไม่แสดงอัตราต่อบรรทัด (ค่าที่ส่งมา/ที่ระบบเติมถูกละเลยจริง) ◂
  if ((Array.isArray(view.lines) || "vatMode" in view) && (await docVatModeOf(op.id, input, params, tenantId, systemId)) === "NONE") {
    view.vatMode = "NONE";
    if (Array.isArray(view.lines)) view.lines = noRates(view.lines);
  }
  if (isRecord(view.template) && (await docVatModeOf(op.id, input, params, tenantId, systemId)) === "NONE") view.template = { ...view.template, priceMode: "NO_VAT", lines: noRates(arr(view.template.lines)) }; // เอกสารประจำ (H2-R3b) ◂
  lines.push(...detailLines(view, names, shown).map((d) => `${d.label}: ${d.value}`));
  return { text: [parts.join(" · "), ...lines].join("\n"), publicHead: parts.filter((_p, i) => !looked.has(i)).join(" · ") };
}
const noRates = (lines: unknown[]): unknown[] => lines.map((l) => (isRecord(l) ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== "vatRateBp")) : l));

/**
 * คำสรุปบนการ์ดของ op หนึ่งจาก input/params ตรง ๆ (แก้ก่อนอนุมัติ · ข้อสอบ)
 *   🔴 `viewers` = คนที่จะอ่านการ์ดนี้ทุกคน (บังคับส่ง): ชื่อ/เลข/ยอดที่คนใดคนหนึ่งเปิดดูไม่ได้ ไม่ขึ้น · `[]` = ไม่มีคน (ข้อสอบเท่านั้น) — ทางใช้งานจริงต้องส่งคนจริง ◂
 */
export async function summarizeAccountOp(opId: string, input: Record<string, unknown>, params: Record<string, string>, tenantId: string, systemId: string, viewers: readonly MembershipCtx[]): Promise<string> {
  const op = ACCOUNT_OPS.find((o) => o.id === opId);
  if (!op) throw new Error(`ไม่รู้จักคำสั่งบัญชี ${opId}`);
  return (await summarize({ op, input, params, args: {} } as Prepared, tenantId, systemId, (a) => viewers.every((v) => membershipCanAccount(v, a)))).text;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. ทางเข้าหลัก: ผู้ช่วยเรียก tool
// ─────────────────────────────────────────────────────────────────────────────

export type AccountToolOutcome =
  | { mode: "error"; error: string }
  | { mode: "read"; result: unknown; data?: unknown }
  | { mode: "propose"; kind: string; summary: string; publicHead: string; payload: Record<string, unknown>; risk?: "DESTRUCTIVE" };

const NO_SYSTEM = "ยังไม่ได้เปิดระบบบัญชี — เปิดระบบบัญชีให้ร้านนี้ก่อนแล้วค่อยสั่งอีกครั้ง";

const NO_BOUND_SYSTEM = "สมุดบัญชีที่ระบุใช้กับคีย์นี้ไม่ได้ — ตรวจหัว X-Shark-System หรือเล่มที่ผูกกับคีย์";

/**
 * เรียก tool ของสกิลบัญชี 1 ตัว
 * - read  → รันจริงทันที (actor assistant) แล้วคืนผลไทย
 * - write/danger → **ไม่รัน** คืนข้อมูลสำหรับสร้างข้อเสนอให้เจ้าของกดยืนยัน
 * `systemId` = เล่มที่ชั้นบนล็อกไว้ (คีย์ API ที่ผูกเล่ม / หัว `X-Shark-System`) — ไม่ส่ง = เล่มแรกของร้าน
 * ไม่โยน error ออกไป (ผู้เรียกเป็น tool ของ LLM) — ทุกทางผิดคืน `{ mode: "error" }` ภาษาไทย
 */
export async function runAccountTool(
  tenantId: string,
  name: string,
  rawArgs: unknown,
  opts: { systemId?: string; viewer?: MembershipCtx | null; asker?: ApiActor["asker"]; askerUserId?: string | null; external?: ProposalFence["external"]; hidePayInProposals?: boolean; /** ใบนี้มีแต่เจ้าของร้านที่อ่าน (เสนอด้วยคีย์ API) */ ownerReads?: boolean } = {},
): Promise<AccountToolOutcome> {
  const op = accountToolOps().find((o) => o.tool?.name === name);
  if (!op) return { mode: "error", error: `ไม่รู้จักเครื่องมือ "${name}"` };

  const systemName = isRecord(rawArgs) && typeof rawArgs.systemName === "string" ? rawArgs.systemName : undefined;
  const system = await findAccountSystem(tenantId, { systemName, systemId: opts.systemId });
  if (!system) return { mode: "error", error: opts.systemId ? NO_BOUND_SYSTEM : NO_SYSTEM };

  const prep = prepareCall(op, rawArgs);
  if (!prep.ok) return { mode: "error", error: prep.error };
  const prepared = prep.prepared;
  prepared.input = await fillDocVatDefaults(prepared.op.id, tenantId, system.id, prepared.input); // R-Z49 ◂
  prepared.input = await fillApprovalHash(prepared.op.id, tenantId, system.id, prepared.input, prepared.params); // audit 1214 RV3 (SF3) ◂

  if (needsProposal("account", prepared.op)) {
    // 🔴 ผู้ช่วยไม่เคยเขียนเอง — สร้างข้อเสนอให้คนกดยืนยัน (สิทธิ์ของคนกดตรวจซ้ำตอนกด)
    // ACC T7.6 ▸ รั้ว: ผู้ถามต้องทำ op นี้ได้เอง · วงเงินของบทบาท · งานกลับไม่ได้ = สองชั้น · `acknowledge` ของโมเดลถูกตัด ◂
    const fenced = await fenceProposal(prepared, tenantId, system.id, opts);
    //   คำสรุปบนการ์ดกรองตามคนที่จะอ่านการ์ด (Q1): คน = ตัวเขาเอง · คีย์ API = ใบของคีย์มีแต่เจ้าของร้านที่เห็น ⇒ ชื่อครบ ส่วนคำตอบถึงคีย์เป็น `publicHead` ◂
    const callerCan = seesAs(opts.viewer);
    const can: Can = opts.ownerReads ? () => true : callerCan;
    if ("error" in fenced) {
      // H2-R3c ▸ ข้อความเกินวงเงินบอกยอดของใบ — ใบเงินเดือนสำหรับแอป/คีย์ที่ไม่ได้รับอนุญาตเรื่องเงินเดือน (H2-R3d): ป้ายจำกัดสิทธิ์แทนยอด ◂
      if (fenced.amountText && opts.hidePayInProposals) {
        const amount = fenced.amountText;
        const { text } = await summarize(prepared, tenantId, system.id, can, callerCan);
        const seen = await proposalWithoutPayroll({ tenantId, systemId: system.id }, [prepared.input, prepared.params, text.split("\n")], { amount });
        return { mode: "error", error: fenced.error.replace(amount, () => seen.amount) };
      }
      return { mode: "error", error: fenced.error };
    }
    const { text: summary, publicHead } = await summarize(prepared, tenantId, system.id, can, callerCan);
    return {
      mode: "propose",
      kind: accountKindOf(prepared.op.id),
      summary,
      publicHead,
      // systemId ติดไปกับข้อเสนอ: ร้านที่มีหลายเล่มต้องลงมือกับ "เล่มที่เสนอ" ไม่ใช่เล่มแรกเสมอ
      payload: { opId: prepared.op.id, input: prepared.input, params: prepared.params, systemId: system.id, _fence: fenced.fence },
      ...(fenced.twoStep ? { risk: "DESTRUCTIVE" as const } : {}),
    };
  }

  const actor = assistantActor(tenantId, system.id, opts.viewer, opts.asker);
  if (!actorCanOp(actor, prepared.op)) { // audit 1214 S2-A ▸ คีย์ทางเลือกฝั่งรายจ่าย (altActions) เท่า REST ◂
    return { mode: "error", error: "ผู้ช่วยไม่มีสิทธิ์อ่านข้อมูลส่วนนี้" };
  }
  try {
    const full = await runOpAsActor(prepared.op, actor, {
      input: prepared.input,
      params: prepared.params,
      requestId: `ai-${Date.now().toString(36)}`,
    });
    // HRAPI-INT-3 (X1) ▸ แอปที่เชื่อมโดยไม่ได้ติ๊กเงินเดือน: แถวของใบสำคัญเงินเดือนไม่บอกคำอธิบาย ยอด และรหัสรอบ — ทุกตัวอ่านของสมุด ◂
    const env = opts.asker?.payHidden ? await withoutPayroll({ tenantId, systemId: system.id }, full) : full;
    // ข้อมูลดิบของ op (ชุดข้อเสนอ T7.6 · ข้อสอบ) — ไม่ enumerable: ไม่หลุดไปกับ JSON ของผลเครื่องมือ (มี citation/path ภายในได้) ◂
    const out: AccountToolOutcome = { mode: "read", result: renderToolResult(prepared.op, env) };
    Object.defineProperty(out, "data", { value: env.data, enumerable: false });
    return out;
  } catch (e) {
    return { mode: "error", error: aiErrorTh(e) };
  }
}

/**
 * ACC T7.6 ▸ รั้วตอนเสนอ (ledger/wo-notes/T7.6.md) — คืนข้อมูลที่ติดไปกับข้อเสนอ หรือ error ไทย (ไม่มีข้อเสนอเกิด)
 *   ① ผู้ถาม (คนในร้าน) ต้องมีสิทธิ์ op นี้เอง — เลขาทำเกินคนสั่งไม่ได้ (คีย์ API ผ่านด่าน scope มาแล้ว)
 *   ② `acknowledge` ที่โมเดลใส่มา = ตัดทิ้งเสมอ (คนเท่านั้นที่รับทราบ ตอนกดยืนยัน)
 *   ③ op ลงเงิน: ยอด > วงเงินของบทบาทผู้ถาม = ไม่เสนอ
 *   ④ งานกลับไม่ได้ / ลงในเดือนที่ยื่นแล้ว = ยืนยันสองชั้น + สรุปไทย
 */
async function fenceProposal(
  prepared: Prepared,
  tenantId: string,
  systemId: string,
  opts: { viewer?: MembershipCtx | null; askerUserId?: string | null; external?: ProposalFence["external"] },
): Promise<{ error: string; amountText?: string } | { fence: ProposalFence; twoStep: boolean }> {
  const op = prepared.op;
  if (opts.viewer && !membershipCanAccount(opts.viewer, op.action) && !(op.altActions ?? []).some((a) => membershipCanAccount(opts.viewer!, a))) {
    return { error: `คุณไม่มีสิทธิ์ "${ownAiEnabled() ? op.label : neutralAiWords(op.label)}" ในระบบบัญชีเอง — ${ownAiEnabled() ? "เลขา" : "AI ภายนอก"}จึงเสนอรายการนี้แทนคุณไม่ได้ (ต้องมีสิทธิ์ ${op.action}) ขอให้เจ้าของร้านเปิดสิทธิ์ หรือให้ผู้มีสิทธิ์เป็นผู้สั่ง` };
  }
  // B2-R2 (F1): มองเห็นเอกสาร/ผู้ติดต่อก่อน แล้วค่อยคิดวงเงิน — ข้อความเกินวงเงินบอกยอดของเอกสาร
  const unseen = await unseenTarget(prepared, tenantId, systemId, seesAs(opts.viewer));
  if (unseen) return { error: unseen };
  const modelAckIgnored: string[] = [];
  if (isRecord(prepared.input) && "acknowledge" in prepared.input) {
    const a = prepared.input.acknowledge;
    if (Array.isArray(a)) for (const c of a) if (typeof c === "string") modelAckIgnored.push(c);
    const { acknowledge: _drop, ...rest } = prepared.input;
    void _drop;
    prepared.input = rest;
  }
  const facts = await accountFenceFacts(op.id, prepared.input, prepared.params, tenantId, systemId);
  let limit: ProposalFence["limit"] = null;
  if (opts.viewer && POSTING_OPS.has(op.id) && (facts.fence.amountSatang > 0 || facts.fence.amountUnknown)) {
    const lim = await assistantLimitFor(tenantId, systemId, opts.viewer, opts.askerUserId ?? null);
    limit = { roleName: lim.roleName, limitSatang: lim.limitSatang };
    if (lim.limitSatang !== null && facts.fence.amountUnknown) return { error: unreadableAmountMessage("asker", lim) }; // H2-R2 (S2) ◂
    if (lim.limitSatang !== null && facts.fence.amountSatang > lim.limitSatang) return { error: overLimitMessage("asker", facts.fence.amountSatang, lim), amountText: `ยอด ${bahtTh(facts.fence.amountSatang)}` };
  }
  const fence: ProposalFence = {
    askedBy: opts.viewer ? { userId: opts.askerUserId ?? null, role: opts.viewer.role ?? null } : null,
    ...facts.fence,
    limit,
    modelAckIgnored,
    ...(opts.external ? { external: opts.external } : {}),
  };
  return { fence, twoStep: facts.twoStep };
}

/**
 * H2-R2 (S4 · M3) ▸ ส่วนของรั้วที่คิดจาก "สิ่งที่จะลงมือ" ล้วน ๆ (ยอด · กลับไม่ได้ · เดือนที่ยื่นแล้ว · คำเตือน) — ตัวเดียวทั้งตอนเสนอและตอนแก้ก่อนอนุมัติ
 *   (ผู้ถาม · วงเงินของผู้ถาม · ที่มา · ชุด ไม่ขึ้นกับค่าที่แก้ — ผู้เรียกคงของเดิม) ◂
 */
export async function accountFenceFacts(
  opId: string,
  input: unknown,
  params: Record<string, string>,
  tenantId: string,
  systemId: string,
): Promise<{ fence: Pick<ProposalFence, "irreversible" | "filedMonths" | "amountSatang" | "amountUnknown" | "warnings">; twoStep: boolean }> {
  const op = opOf(opId);
  if (!op) throw new Error("ไม่รู้จักคำสั่งบัญชีของข้อเสนอนี้");
  const posting = POSTING_OPS.has(op.id);
  const post = posting ? await postingAmountOf(op.id, input, params, tenantId, systemId) : null;
  const amountSatang = posting ? (post?.satang ?? 0) : await fenceAmountOf(op.id, input, params, tenantId, systemId);
  // เดือนที่ยื่นแล้ว: เฉพาะงานที่ "ลงบัญชี" (ร่างเอกสารลงวันที่ย้อนเดือนยังไม่แตะตัวเลขที่ยื่น — ตอนออกเอกสารจึงตรวจ) ◂
  const baseCat = irreversibleCategoryOf(op);
  const months = posting || baseCat ? await monthsTouched(op.id, input, params, tenantId, systemId) : [];
  const filedMonths = await filedMonthsAmong(tenantId, systemId, months);
  const cat = baseCat ?? (filedMonths.length > 0 ? "FILED_MONTH" : null);
  const irreversible = cat
    ? {
        category: cat,
        titleTh: IRREVERSIBLE_TEXT[cat].titleTh,
        whatTh: `${ownAiEnabled() ? op.label : neutralAiWords(op.label)}${filedMonths.length ? ` · ลงในเดือน ${filedMonths.join(", ")} ที่ทำเครื่องหมายยื่นแบบแล้ว` : ""}`,
        cannotUndoTh: filedMonths.length && cat !== "FILED_MONTH" ? `${IRREVERSIBLE_TEXT[cat].cannotUndoTh} · ${IRREVERSIBLE_TEXT.FILED_MONTH.cannotUndoTh}` : IRREVERSIBLE_TEXT[cat].cannotUndoTh,
      }
    : null;
  const warnings = await knownWarningsOf(op.id, params, tenantId, systemId);
  return { fence: { irreversible, filedMonths, amountSatang, ...(posting && !post ? { amountUnknown: true as const } : {}), warnings }, twoStep: irreversible !== null };
}

/**
 * ACC T7.6 ▸ ด่านก่อนจอง (claim) ของข้อเสนอบัญชี — เรียกจาก proposals.executeProposal
 *   คืนข้อความไทย = คงใบ PENDING ไม่ลงมือ (คนที่มีวงเงิน/ติ๊กครบมากดทีหลังได้) · null = ผ่าน
 */
export async function accountPreConfirm(
  m: MembershipCtx,
  tenantId: string,
  rawPayload: unknown,
  userId: string | null,
  ackCodes: readonly string[] | undefined,
): Promise<{ note: string; needsAck?: boolean; warnings?: ProposalFence["warnings"] } | null> {
  const payload = rec(rawPayload);
  const fence = fenceOf(payload);
  const opId = typeof payload.opId === "string" ? payload.opId : "";
  const op = accountToolOps().find((o) => o.id === opId);
  if (!op) return null;
  const systemId = typeof payload.systemId === "string" ? payload.systemId : undefined;
  const need = (fence?.warnings ?? []).filter((w) => w.needsAck);
  const given = new Set(ackCodes ?? []);
  if (need.some((w) => !given.has(w.code))) {
    return { note: "รายการนี้มีคำเตือนที่ต้องกดรับทราบก่อน — อ่านคำเตือนบนการ์ด ติ๊กรับทราบ แล้วกดยืนยันอีกครั้ง", needsAck: true, warnings: fence?.warnings ?? [] };
  }
  if (systemId && POSTING_OPS.has(op.id)) {
    // audit 1214 S2-A (R2 ต่ำ) ▸ ยอด ณ ตอนยืนยัน (เอกสารอาจถูกแก้หลังเสนอ) — ใช้ค่าที่สูงกว่าระหว่างยอดตอนเสนอกับยอดตอนนี้ ◂
    //   H2-R2 (S2) ▸ อ่านยอด ณ ตอนนี้ไม่ได้ (แถวหาย/ค่าไม่ครบ) = คนที่มีวงเงินยืนยันไม่ได้ แม้ตอนเสนอเคยอ่านได้ ◂
    const now = await postingAmountOf(op.id, payload.input, rec(payload.params) as Record<string, string>, tenantId, systemId);
    const amount = Math.max(fence?.amountSatang ?? 0, now?.satang ?? 0);
    if (amount > 0 || !now) {
      const lim = await assistantLimitFor(tenantId, systemId, m, userId);
      if (lim.limitSatang !== null && !now) return { note: unreadableAmountMessage("confirmer", lim) };
      if (lim.limitSatang !== null && amount > lim.limitSatang) return { note: overLimitMessage("confirmer", amount, lim) };
    }
  }
  return null;
}

/**
 * ข้อความไทยของ error ถึงเลขา — T0.4: 409 legal_ack_required ต่อท้ายทางทำต่อ (รหัสที่ต้องยืนยัน) ให้เลขาแสดงคำเตือนแล้วเสนอใหม่พร้อม `acknowledge`
 *   ข้อความคำเตือน/มาตรามาจากทะเบียนกลางชุดเดียวกับจอและ REST
 */
function aiErrorTh(e: unknown): string {
  const m = mapError(e);
  return m.code === "legal_ack_required" && m.hint ? `${m.message_th} — ${m.hint}` : m.message_th;
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. ลงมือจริงหลังเจ้าของกดยืนยัน (เรียกจาก proposals.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * รัน op ของข้อเสนอ `account.*` ด้วยสิทธิ์ของ "คนกดยืนยัน"
 * - อ่าน payload จากแถวข้อเสนอเท่านั้น และ **ตรวจ schema ซ้ำ** (payload เก่าอาจมาจากสัญญาคนละรุ่น)
 * - audit เขียนใน runOpAsActor: actorType USER + after { proposalId, opId }
 * - โยน Error ภาษาไทยเมื่อทำไม่สำเร็จ (proposals.ts แปลงเป็น FAILED + note)
 */
export async function dispatchAccountKind(
  m: MembershipCtx,
  tenantId: string,
  proposalId: string,
  kind: string,
  rawPayload: unknown,
  userId?: string | null,
  /** SEC S3a.1-R2 ▸ R-Z45: รับ id ของเอกสารที่สร้าง (บันทึกการกระทำ + ส่งใบถึงลูกค้าหาใบล่าสุดของห้อง) ◂ */
  out?: { entity?: { type: string; id: string } | null },
  /** ACC T7.6 ▸ รหัสคำเตือนที่ "คนกด" ติ๊กรับทราบตอนยืนยัน (ไม่มี = ไม่รับทราบอะไร) ◂ */
  extra?: { ackCodes?: readonly string[] },
): Promise<string> {
  const payload = rec(rawPayload);
  const opId = typeof payload.opId === "string" ? payload.opId : kind.slice(KIND_PREFIX.length);
  const op = accountToolOps().find((o) => o.id === opId);
  if (!op || !needsProposal("account", op)) throw new Error("ไม่รู้จักคำสั่งบัญชีของข้อเสนอนี้");
  if (accountKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH); // H2-R2 (M5) ◂

  const boundSystemId = typeof payload.systemId === "string" ? payload.systemId : undefined;
  const system = await findAccountSystem(tenantId, { systemId: boundSystemId });
  if (!system) throw new Error(boundSystemId ? NO_BOUND_SYSTEM : NO_SYSTEM);

  // ACC T7.6 ▸ `acknowledge` มาจาก "คนกดยืนยัน" เท่านั้น: ตัดของเดิมใน payload ทิ้งเสมอ (ข้อเสนอรุ่นก่อนรั้ว/โมเดลใส่มา) แล้วใส่รหัสที่คนติ๊ก ◂
  const humanAck = (extra?.ackCodes ?? []).filter((c) => isLegalWarningCode(c));
  const baseInput = isRecord(payload.input) ? (({ acknowledge: _a, ...r }) => (void _a, r))(payload.input) : payload.input;
  const ackedInput = isRecord(baseInput) && humanAck.length > 0 && opAcceptsAck(op) ? { ...baseInput, acknowledge: humanAck } : baseInput;
  const parsed = validateOpInput(op, await fillDocVatDefaults(op.id, tenantId, system.id, ackedInput)); // R-Z49: ข้อเสนอรุ่นเก่า ◂
  if (!parsed.ok) throw new Error(detailsMessageTh(parsed.details));
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec(payload.params))) if (typeof v === "string") params[k] = v;

  const actor = userActor(tenantId, system.id, m, userId);
  const body = rec(parsed.input);
  const reason = typeof body.reason === "string" ? body.reason : undefined;
  try {
    const env = await runOpAsActor(op, actor, {
      input: parsed.input,
      params,
      requestId: `ai-proposal-${proposalId}`,
      idempotencyKey: `ai-${proposalId}`,
      reason,
      audit: {
        proposalId,
        actor: "ai-assistant",
        via: fenceOf(payload)?.external ? "external-assistant" : "assistant",
        ...externalAudit(fenceOf(payload)?.external), // Leka MCP phase 2 (A7) ▸ คีย์ = externalKey/externalKeyId เดิม · OAuth = externalKey (ชื่อแอป) + externalGrantId ◂
        askedBy: fenceOf(payload)?.askedBy?.userId ?? null,
        confirmedBy: userId ?? null,
        systemId: system.id,
        ...(humanAck.length ? { ackBy: userId ?? null, ackCodes: humanAck } : {}),
      },
    });
    const created = rec(env.data);
    if (out && op.id === "documents.create" && typeof created.id === "string" && created.id) out.entity = { type: "account.document", id: created.id }; // R-Z45 ◂
    return noteOf(op, op.kind === "read" ? null : env.data);
  } catch (e) {
    const m2 = mapError(e);
    if (m2.code === "legal_ack_required" && Array.isArray(m2.warnings)) {
      throw new FenceAckNeeded(fenceWarningsOf(m2.warnings as { code: string; messageTh: string; lawTh?: string; ack?: boolean }[]), aiErrorTh(e));
    }
    throw new Error(aiErrorTh(e));
  }
}

/** op นี้รับฟิลด์ `acknowledge` ไหม (ดูจากสคีมา JSON ของ op) */
function opAcceptsAck(op: ApiOp): boolean {
  if (!op.input) return false;
  const js = jsonSchemaOf(op.input, "input");
  return isRecord(js.properties) && "acknowledge" in js.properties;
}

// ── SEC S3a.5 ▸ ออกเอกสารตอนส่งใบเสนอราคาถึงลูกค้า (chat.send kind=quote ที่อ้างใบ DRAFT) ──
//   ทางเดียวกับปุ่ม "ออกเอกสาร" ของบัญชี = op `documents.issue` (ด่าน `account.doc.issue` + audit ใน runOpAsActor) ภายใต้ Membership ของผู้กด ◂

/** ผู้กดออกเอกสารบัญชีในเล่มนี้ได้ไหม (ตัวตัดสินเดียวกับ op `documents.issue`) — ใช้ก่อน claim ข้อเสนอ (ไม่ได้ = คง PENDING) */
export function approverCanIssueDocument(m: MembershipCtx, tenantId: string, systemId: string, userId?: string | null): boolean {
  const op = ACCOUNT_OPS.find((o) => o.id === "documents.issue");
  return !!op && actorCanOp(userActor(tenantId, systemId, m, userId), op);
}

/** ออกเอกสาร DRAFT ด้วยสิทธิ์ผู้กด (op `documents.issue`) · คีย์กันซ้ำผูกข้อเสนอ · ล้ม = throw ข้อความไทย */
export async function issueDocumentAsApprover(m: MembershipCtx, tenantId: string, systemId: string, docId: string, proposalId: string, userId?: string | null): Promise<void> {
  const op = ACCOUNT_OPS.find((o) => o.id === "documents.issue");
  if (!op) throw new Error("ระบบบัญชีไม่มีคำสั่งออกเอกสาร");
  try {
    await runOpAsActor(op, userActor(tenantId, systemId, m, userId), {
      input: {},
      params: { id: docId },
      requestId: `ai-proposal-${proposalId}-issue`,
      idempotencyKey: `ai-${proposalId}-issue`,
      audit: { proposalId, actor: "ai-assistant" },
    });
  } catch (e) {
    throw new Error(aiErrorTh(e));
  }
}

/** ข้อความผลลัพธ์ภาษาไทยที่แสดงใต้การ์ดยืนยัน — บอกให้ชัดว่าเกิดอะไรขึ้นจริง */
function noteOf(op: ApiOp, data: unknown): string {
  const d = rec(data);
  const bits: string[] = [];
  if (typeof d.docNo === "string" && d.docNo) bits.push(String(d.docNo));
  else if (typeof d.code === "string" && d.code) bits.push(String(d.code));
  if (typeof d.name === "string" && d.name) bits.push(String(d.name));
  if (typeof d.status === "string" && d.status) bits.push(`สถานะ ${d.status}`);
  if (typeof d.grandTotalSatang === "number") bits.push(`ยอด ${bahtText(d.grandTotalSatang)} บาท`);
  else if (typeof d.amountSatang === "number") bits.push(`ยอด ${bahtText(d.amountSatang)} บาท`);
  if (typeof d.url === "string" && d.url) bits.push(String(d.url));
  return bits.length > 0 ? `${op.label}เรียบร้อยแล้ว — ${bits.join(" · ")}` : `${op.label}เรียบร้อยแล้ว`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. วันที่แบบไทย (ค่าปริยายของรายงาน)
// ─────────────────────────────────────────────────────────────────────────────

function thaiToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

function thaiMonthKey(): string {
  return thaiToday().slice(0, 7);
}

/** `YYYY-MM` → วันแรก/วันสุดท้ายของเดือน · `YYYY-MM-DD` → ตัวเดิม (บัญชีแยกประเภทรับเฉพาะวันเต็ม) */
function monthEdge(value: string, edge: "start" | "end"): string {
  if (DAY.test(value)) return value;
  const [y, mo] = value.split("-").map((n) => Number(n));
  if (!y || !mo) return thaiToday();
  if (edge === "start") return `${value}-01`;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${value}-${String(last).padStart(2, "0")}`;
}
