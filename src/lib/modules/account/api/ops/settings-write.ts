// ops/settings-write.ts — WRITE ของข้อมูลกิจการ / เอกสารและเลขที่ / นโยบาย / สิทธิ์ผู้ใช้งาน /
//                         เชื่อมระบบใน SHARK / คีย์ API (list) (WO D4)
//
// ทุก op ที่นี่ scope `account.settings.manage` เดียวกันหมด (ตามตาราง §D4) · ห้ามแตะ prisma ตรง ๆ (fitness F5)
//
// 🔴 กับดักที่ถูกดักไว้ตรงนี้ (อ่านก่อนแก้):
//   1) `saveSettings()` เป็น "แทนที่ทั้งก้อน" ไม่ใช่ patch จริง (ฟอร์ม UI ส่งค่าทั้งหน้าเสมอ) ⇒ REST ที่
//      อยาก PATCH บางฟิลด์ **ต้องอ่านค่าเดิมมาก่อน** (`getSettings`) แล้วค่อยทับด้วยฟิลด์ที่ผู้เรียกส่งมา
//      ไม่งั้นฟิลด์ที่ไม่ได้ส่ง (เช่น taxId ที่ตั้งไว้ก่อนหน้า) จะถูกล้างเป็นค่าว่างเงียบ ๆ
//   2) `settings.update` **ห้าม** รับ stampUrl/signatureUrl/logoUrl — ไม่ประกาศไว้ใน schema + `.strict()`
//      (audit 1214 S2-A: รูปตราประทับ/ลายเซ็นตั้งผ่าน `print.images.update` เท่านั้น — รับไฟล์ที่ตรวจไบต์ PNG/JPEG จริง ไม่รับ URL ภายนอก)
//      ⇒ zod ปฏิเสธเป็น 422 เองโดยอัตโนมัติ (ไม่ต้องเขียนด่านเพิ่ม)
//   3) `formatDocNo()` (ตัวออกเลขจริง) จำเฉพาะ token ตัวพิมพ์ใหญ่/ไทย (`{YYYY}`/`{ปี}`/`{0000}`) —
//      ผู้เรียก REST ไม่รู้อนุสัญญานี้ ⇒ `normalizePattern()` แปลง token ตัวพิมพ์เล็กที่เข้าใจง่ายกว่า
//      (`{prefix}` `{yyyy}` `{mm}` `{dd}` `{seqN}` `{seq}`) เป็นรูปแบบภายในก่อนบันทึกเสมอ
//   4) `connect()` ของ `connections.ts` ไม่ตรวจว่า `linkedId` เป็นระบบจริงของร้าน (หน้าจอส่งมาจาก
//      dropdown ที่กรองไว้แล้ว) — ที่นี่ต้องเรียก `isValidLinkTarget()` ก่อนเสมอ กัน id ปลอม/ข้ามร้าน
//   5) `PATCH`/`DELETE /links/{kind}` ไม่มี linkedId ในเส้นทาง ⇒ คลี่จาก `linkedIdOfKind()` ก่อน
//   6) permissions-service (`saveRole`/`assignRole`/`setApprovalCap`/`revokeAccountAccess`) เขียนผ่าน
//      `staff/service.updateStaffAccess` ซึ่ง**ต้องมี `actorUserId` ที่เป็น Membership จริงของร้านนี้**
//      (เช็คการยกระดับสิทธิ์ `checkNoEscalation` + ลำดับชั้นบทบาท) — audit 1214 S2-H1: ใช้ "คนจริงเบื้องหลัง"
//      (`actorHumanId` = ผู้ออกคีย์ / ผู้ยืนยันข้อเสนอ) เสมอ ห้ามแทนด้วยเจ้าของร้าน (เดิมทำ ⇒ ยกสิทธิ์ตัวเองได้)
//      + คีย์ให้สิทธิ์เกิน scope ของตัวเองไม่ได้ · `addRole()` ไม่ต้องใช้ actorUserId (แค่เพิ่มนิยามบทบาท)

import { accountNow } from "@/lib/modules/account/clock";
import type { AccountDocType, AccountLinkedKind, AccountVatTiming } from "@prisma/client";
import { z } from "zod";
import { getDocSettings, saveDocSettings, setDocNextNo, createDocTag, docNumberingRows } from "../../doc-settings";
import { docTypeLabel } from "../../dashboard";
import { NUMBERED_DOC_TYPES, TAG_COLORS, toSeqReset, type DocSettingsPatch } from "../../settings-schema";
import { getPolicy, savePolicy, type PolicyPatch } from "../../policy";
import { getSettings, saveSettings, setVatRounding, type AccountSettingsView } from "../../service"; // TAXOPT2 ▸ setVatRounding ◂
import {
  accountKeysOf,
  addRole,
  assignRole,
  getPermissionSettings,
  listAccountUsers,
  revokeAccountAccess,
  saveRole,
  setApprovalCap,
  type Ctx as PermCtx,
} from "../../permissions-service";
import {
  buildConnectionCards,
  connect,
  disconnect,
  isValidLinkTarget,
  linkedIdOfKind,
  setLinkOptions,
  type LinkConfig,
  type ToggleKey,
} from "../../connections";
import { listApiKeys } from "@/lib/api-keys/service";
import { bundleLabelForScopes } from "@/lib/api-keys/scopes";
import { actorAuditId, actorAuditType, actorCan, actorHumanId, actorRefId, type ApiActor } from "../actor";
import { ackField } from "../ack-field"; // ACC T2c ◂
import { legalAckApiError } from "../respond"; // ACC T2c ◂
import { bookTaxView, ENTITY_KINDS, saveBookTax, type BookTaxPatch } from "../../legal-values";
import {
  FILING_CHANNELS,
  FILING_FORMS,
  WHT_CHANNELS,
  WHT_METHODS,
  WHT_PAYERS,
  WHT_GROSS_UP_FORMULAS,
  WHT_RECIPIENTS,
  BOOK_RULES,
} from "@/lib/core/settings/legal/th-tax-2569";
import { defineOp, type ApiOp } from "../op";
import { ApiError } from "../respond";
import { iso } from "../serialize";
import { docSettingRowView, linkCardView, settingsView } from "../serialize-gl";
import { policyViewWithRules } from "../policy-view"; // ACC T4.6 ◂

function ctxOf(actor: ApiActor) {
  return { tenantId: actor.tenantId, systemId: actor.systemId };
}

function invalid(message_th: string, message_en = "Request payload failed validation."): ApiError {
  return new ApiError(422, "validation", message_th, message_en);
}

function notFound(message_th: string, message_en = "The requested record was not found."): ApiError {
  return new ApiError(404, "not_found", message_th, message_en);
}

function stateConflict(message_th: string): ApiError {
  return new ApiError(409, "state_conflict", message_th, "The record is not in a state that allows this operation.");
}

/** `{ ok:false, reason }` ทั่วไป → ปล่อยให้ `mapError` จับคำไทยเอง (ไม่พบ → 404 · อื่น ๆ → 422) */
function failWith(reason: string): never {
  throw new Error(reason);
}

const reasonField = (what: string) =>
  z.string().min(5).max(500).describe(`${what} At least 5 characters. Kept in the audit log.`);

// ═══════════════════════════ S1 ข้อมูลกิจการ ═══════════════════════════

const settingsUpdateInput = z
  .object({
    orgName: z.string().min(1).max(200).optional().describe("Legal/trade name printed on documents."),
    taxId: z
      .string()
      .regex(/^\d{13}$/, "เลขผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก")
      .nullish()
      .describe("13-digit Thai tax id, digits only."),
    branchCode: z.string().max(10).optional().describe('5-digit branch code, "00000" for head office.'),
    branchName: z.string().max(120).nullish(),
    address: z.string().max(500).nullish(),
    phone: z.string().max(40).nullish(),
    email: z.string().email().max(160).nullish(),
    website: z.string().max(200).nullish(),
    vatRegistered: z.boolean().optional(),
    vatRateBp: z
      .number()
      .int()
      .min(0)
      .max(10000)
      .optional()
      .describe("Basis points (1% = 100). Read-only mirror of the legal value table: only the current standard rate is accepted; change rates with PATCH /settings/tax."),
    taxPointBasis: z.enum(["ON_ISSUE", "ON_PAYMENT"]).optional(),
  })
  .strict();

const settingsUpdate = defineOp({
  id: "settings.update",
  tool: { name: "account_update_business_settings", skill: "account_settings", hint: "Use to change the business name, address, tax id or VAT registration of the books. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "PATCH",
  path: "/settings",
  kind: "write",
  action: "account.settings.manage",
  summary:
    "Update the company details printed on documents. Only sent fields change. The company stamp, signature and logo images are managed from the app only, never through this API.",
  label: "แก้ข้อมูลกิจการ",
  input: settingsUpdateInput,
  test: "D4-S1.1",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const current = await getSettings(ctx.tenantId, ctx.systemId);
    const merged: Partial<AccountSettingsView> = {
      ...current,
      ...(input.orgName !== undefined ? { orgName: input.orgName } : {}),
      ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
      ...(input.branchCode !== undefined ? { branchCode: input.branchCode } : {}),
      ...(input.branchName !== undefined ? { branchName: input.branchName } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.vatRegistered !== undefined ? { vatRegistered: input.vatRegistered } : {}),
      ...(input.vatRateBp !== undefined ? { vatRateBp: input.vatRateBp } : {}),
      ...(input.taxPointBasis !== undefined ? { taxPointBasis: input.taxPointBasis as AccountVatTiming } : {}),
    };
    await saveSettings(ctx.tenantId, ctx.systemId, merged);
    const fresh = await getSettings(ctx.tenantId, ctx.systemId);
    return settingsView(fresh);
  },
});

// ═══════════════════════════ S2 เอกสารและเลขที่ ═══════════════════════════

/** token ที่ผู้เรียก REST พิมพ์ง่ายกว่า (ตัวพิมพ์เล็ก) → token ภายในที่ `formatDocNo()` (doc-numbering.ts) รู้จัก
 *  (ตัวพิมพ์ใหญ่/ไทย/`{0000}`) — token ที่รู้จักอยู่แล้วหรือไม่รู้จักเลยถูกปล่อยผ่านเดิม */
function normalizePattern(pattern: string): string {
  return pattern.replace(/\{([^{}]*)\}/g, (whole, token: string) => {
    const t = token.trim();
    if (/^0+$/.test(t)) return whole; // ตัวนับตัวพิมพ์ศูนย์อยู่แล้ว
    const lower = t.toLowerCase();
    if (lower === "seq") return "{SEQ}";
    const seqN = /^seq(\d{1,6})$/.exec(lower);
    if (seqN) return `{${"0".repeat(Number(seqN[1]))}}`;
    const map: Record<string, string> = { yyyy: "YYYY", yy: "YY", mm: "MM", dd: "DD", prefix: "PREFIX", br: "BR", branch: "BR" };
    if (map[lower]) return `{${map[lower]}}`;
    return whole;
  });
}

function isNumberedDocType(v: string): v is AccountDocType {
  return (NUMBERED_DOC_TYPES as readonly string[]).includes(v);
}

function docTypeParam(params: Record<string, string>): AccountDocType {
  const dt = params.docType ?? "";
  if (!isNumberedDocType(dt)) {
    throw notFound(`ไม่มีเลขที่เอกสารให้ตั้งค่าสำหรับชนิด "${dt}"`, `No document numbering for type "${dt}".`);
  }
  return dt;
}

const docSettingsUpdateInput = z
  .object({
    prefix: z.string().max(12).optional().describe('Code shown before the running number, such as "INV".'),
    pattern: z
      .string()
      .max(60)
      .optional()
      .describe(
        "Number pattern. Tokens: {prefix} {yyyy} {yy} {mm} {dd} {br} and a sequence token such as {seq4} (4-digit running number) or {seq}.",
      ),
    reset: z.enum(["NONE", "YEARLY", "MONTHLY"]).optional().describe("When the running number resets to 1."),
    dueDays: z.number().int().min(0).max(3650).optional().describe("Payment due days (purchase orders: lead time to receive goods)."),
    validDays: z.number().int().min(0).max(3650).optional().describe("Quotation validity in days."),
    notes: z.string().max(1000).optional().describe("Footer note printed at the bottom of this document type."),
    terms: z.string().max(500).optional().describe("Payment terms line printed on this document type."),
    publicLink: z
      .object({ enabled: z.boolean().optional(), expiryDays: z.number().int().min(0).max(3650).optional() })
      .strict()
      .optional(),
    autoTaxInvoice: z
      .enum(["MANUAL", "ON_PAYMENT", "ON_INVOICE"])
      .optional()
      .describe("Service lines: when the tax invoice is issued automatically (ON_PAYMENT = per payment · ON_INVOICE = with the invoice · MANUAL)."),
    goodsTaxInvoiceOnIssue: z
      .boolean()
      .optional()
      .describe("Goods lines: issue the tax invoice together with the invoice (default true). Off = goods output VAT stays parked and a warning shows after the month."),
    inputVat: z
      .object({
        nonClaimPosting: z
          .enum(["SEPARATE_ACCOUNT", "INTO_COST"])
          .optional()
          .describe("Book-wide. Non-claimable input VAT: `SEPARATE_ACCOUNT` (default: the two non-claimable input VAT accounts, deductible vs disallowed expense) or `INTO_COST` (added to the expense/cost account of the line)."),
        vendorNoTaxIdDefault: z
          .enum(["PENDING", "NO_CLAIM"])
          .optional()
          .describe("Book-wide. Default input VAT status when the vendor has no 13-digit tax id: `PENDING` (default: waiting for the vendor's tax invoice) or `NO_CLAIM`."),
      })
      .strict()
      .optional()
      .describe("Purchase input VAT settings of the whole book (same card as the tax invoice settings on screen)."),
    printTemplate: z.enum(["STANDARD", "COMPACT", "WITH_IMAGES"]).optional(),
    channels: z.array(z.string().min(1).max(60)).max(50).optional().describe("Money channel ids, in the order printed on documents."),
    depositTaxInvoiceOnReceipt: z
      .boolean()
      .optional()
      .describe("Book-wide. Issue the tax invoice of a deposit receipt automatically when the deposit is fully received, dated the payment date (default true)."),
    autoReceiptOnPayment: z
      .boolean()
      .optional()
      .describe("Book-wide. Issue a receipt automatically for every payment received against an invoice, including payments through a billing note (default true). Turning it off returns 409 legal_ack_required with RECEIPT_AUTO_OFF (receipt duty thresholds); send again with acknowledge."),
    depositForfeit: z
      .enum(["KEEP_VAT", "CREDIT_NOTE"])
      .optional()
      .describe("Book-wide. When a deposit that already has a tax invoice is forfeited: `KEEP_VAT` (default: no credit note, output VAT stays) or `CREDIT_NOTE` (credit note, the kept money is booked as damages without VAT). Unsettled rule - check with the shop's accountant."),
    acknowledge: ackField,
  })
  .strict();

const settingsDocumentsUpdate = defineOp({
  id: "settings.documents.update",
  tool: { name: "account_update_document_settings", skill: "account_settings", hint: "Use to change numbering, due days or notes of one document type. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "PATCH",
  path: "/settings/documents/{docType}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change the numbering pattern, due days, footer note, terms or print settings of one document type, or the book-wide tax invoice and purchase input VAT settings.",
  label: "แก้ตั้งค่าเอกสารและเลขที่",
  input: docSettingsUpdateInput,
  test: "D4-S2.1",
  async handler({ actor, params, input }) {
    const docType = docTypeParam(params);
    const ctx = ctxOf(actor);
    const cur = await getDocSettings(ctx);
    const patch: DocSettingsPatch = {};
    if (input.prefix !== undefined || input.pattern !== undefined || input.reset !== undefined) {
      patch.sequences = {
        [docType]: {
          ...(input.prefix !== undefined ? { prefix: input.prefix } : {}),
          ...(input.pattern !== undefined ? { pattern: normalizePattern(input.pattern) } : {}),
          ...(input.reset !== undefined ? { reset: toSeqReset(input.reset) } : {}),
        },
      };
    }
    if (input.notes !== undefined || input.terms !== undefined) {
      patch.notes = {
        [docType]: {
          ...(input.notes !== undefined ? { footer: input.notes } : {}),
          ...(input.terms !== undefined ? { terms: input.terms } : {}),
        },
      };
    }
    if (input.dueDays !== undefined || input.validDays !== undefined) {
      patch.due = {
        quotationValidDays: input.validDays ?? cur.due.quotationValidDays,
        invoiceCreditDays: docType === "PURCHASE_ORDER" ? cur.due.invoiceCreditDays : (input.dueDays ?? cur.due.invoiceCreditDays),
        purchaseOrderDueDays: docType === "PURCHASE_ORDER" ? (input.dueDays ?? cur.due.purchaseOrderDueDays) : cur.due.purchaseOrderDueDays,
        basis: cur.due.basis,
      };
    }
    if (input.publicLink !== undefined) {
      patch.publicView = {
        ...cur.publicView,
        ...(input.publicLink.enabled !== undefined ? { enabled: input.publicLink.enabled } : {}),
        ...(input.publicLink.expiryDays !== undefined ? { expiryDays: input.publicLink.expiryDays } : {}),
      };
    }
    if (input.autoTaxInvoice !== undefined || input.goodsTaxInvoiceOnIssue !== undefined)
      patch.autoTaxInvoice = {
        ...cur.autoTaxInvoice,
        ...(input.autoTaxInvoice !== undefined ? { mode: input.autoTaxInvoice } : {}),
        ...(input.goodsTaxInvoiceOnIssue !== undefined ? { goodsOnIssue: input.goodsTaxInvoiceOnIssue } : {}),
      };
    if (input.inputVat !== undefined) patch.inputVat = { ...cur.inputVat, ...input.inputVat };
    if (input.printTemplate !== undefined) patch.print = { ...cur.print, template: input.printTemplate };
    if (input.channels !== undefined) patch.channels = { order: input.channels };
    // ACC T2c A6 · T2.4 · T2.6 ▸ ใบกำกับมัดจำ · ใบเสร็จอัตโนมัติ · ริบมัดจำ ◂
    if (input.depositTaxInvoiceOnReceipt !== undefined) patch.autoTaxInvoice = { ...(patch.autoTaxInvoice ?? cur.autoTaxInvoice), depositOnReceipt: input.depositTaxInvoiceOnReceipt };
    if (input.autoReceiptOnPayment !== undefined) patch.receipt = { autoOnPayment: input.autoReceiptOnPayment };
    if (input.depositForfeit !== undefined) patch.deposit = { forfeit: input.depositForfeit };

    const res = await saveDocSettings(ctx, patch, { ack: { codes: input.acknowledge ?? [], actorId: actorAuditId(actor), actorType: actorAuditType(actor), via: actor.kind === "apikey" ? "rest" : "ai-proposal" } });
    if (!res.ok && "legal" in res && res.legal) throw legalAckApiError(res.legal.warnings);
    if (!res.ok) throw invalid(res.reason);

    const now = new Date();
    const [rows, settings] = await Promise.all([docNumberingRows(ctx, docTypeLabel, now), getDocSettings(ctx)]);
    const row = rows.find((r) => r.docType === docType);
    if (!row) throw notFound(`ไม่พบตั้งค่าเอกสารของชนิด "${docType}"`);
    return docSettingRowView(row, settings);
  },
});

const nextNoInput = z.object({ nextNo: z.number().int().min(1).max(999_999) }).strict();

const settingsDocumentsNextNo = defineOp({
  id: "settings.documents.next-no",
  tool: { name: "account_set_next_doc_no", skill: "account_settings", hint: "Use to set the next running number of one document type. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "POST",
  path: "/settings/documents/{docType}/next-no",
  kind: "write",
  action: "account.settings.manage",
  summary: "Set the next running number of one document type. Cannot go lower than a number already used this period.",
  label: "ตั้งเลขที่ถัดไป",
  input: nextNoInput,
  test: "D4-S2.2",
  async handler({ actor, params, input }) {
    const docType = docTypeParam(params);
    const ctx = ctxOf(actor);
    const res = await setDocNextNo(ctx, docType, input.nextNo, new Date());
    if (!res.ok) {
      if (res.reason.includes("แล้ว")) throw stateConflict(res.reason);
      throw invalid(res.reason);
    }
    const rows = await docNumberingRows(ctx, docTypeLabel, new Date());
    const row = rows.find((r) => r.docType === docType);
    return { docType, nextNo: res.nextNo, example: row?.example ?? "" };
  },
});

const tagsCreateInput = z
  .object({
    name: z.string().min(1).max(40),
    color: z.enum(TAG_COLORS).describe(`Tag swatch. One of ${TAG_COLORS.join(", ")} (the 6 design tokens the app renders; hex colors are not accepted).`),
    docTypes: z.array(z.string()).max(30).describe("Document types this tag applies to. Empty means every type."),
  })
  .strict();

const settingsTagsCreate = defineOp({
  id: "settings.tags.create",
  tool: { name: "account_create_tag", skill: "account_settings", hint: "Use to add a tag that documents can be labelled with. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "POST",
  path: "/settings/tags",
  kind: "write",
  action: "account.settings.manage",
  summary: "Add a document tag (color label used to filter and mark documents).",
  label: "เพิ่มแท็กเอกสาร",
  input: tagsCreateInput,
  test: "D4-S2.5",
  async handler({ actor, input }) {
    const res = await createDocTag(ctxOf(actor), { name: input.name, color: input.color, docTypes: input.docTypes });
    if (!res.ok) throw invalid(res.reason);
    return { id: res.id, name: input.name.trim(), color: input.color, docTypes: input.docTypes };
  },
});

// ═══════════════════════════ S3 นโยบาย ═══════════════════════════

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const ymdOf = (v: string): Date => new Date(`${v}T12:00:00+07:00`);

const INCOME_TYPES = ["M40_1", "M40_2", "M40_3", "M40_4", "M40_5", "M40_6", "M40_7", "M40_8"] as const;
const whtDefaultField = z
  .object({
    incomeType: z.enum(INCOME_TYPES),
    rateBp: z.number().int().min(0).max(10000),
    expenseAccountCodes: z.array(z.string()).max(30).default([]),
  })
  .strict();
const regularCustomerField = z
  .object({
    minPaidDocs: z.number().int().min(1),
    minPaidTotalSatang: z.number().int().min(0),
    periodMonths: z.number().int().min(1).max(120),
  })
  .strict();

const policyUpdateInput = z
  .object({
    fiscalYearStartMonth: z
      .number()
      .int()
      .min(1)
      .max(12)
      .optional()
      .describe("First month of the fiscal year. Changing it on a book that already has entries returns 409 legal_ack_required (FISCAL_YEAR_CHANGE): a change of accounting period needs permission; resend with that code in acknowledge once the owner confirms."),
    booksStartDate: z.string().regex(YMD, "booksStartDate ต้องเป็นวันที่รูปแบบ YYYY-MM-DD").nullish().describe("Day bookkeeping started (Thai calendar day). Used to warn about a short first fiscal period. null clears it."),
    acknowledge: ackField,
    periodCloseDay: z.number().int().min(1).max(28).nullish(),
    vatRegistered: z.boolean().optional(),
    vatRateBp: z.number().int().min(0).max(10000).optional(),
    vatTiming: z.enum(["ON_ISSUE", "ON_PAYMENT"]).optional(),
    defaultPriceMode: z.enum(["EXCL_VAT", "INCL_VAT", "NO_VAT"]).nullish(),
    lockBeforeDate: z.string().regex(YMD, "lockBeforeDate ต้องเป็นวันที่รูปแบบ YYYY-MM-DD").nullish(),
    dupContactPolicy: z.enum(["WARN", "BLOCK"]).optional(),
    dupProductPolicy: z.enum(["WARN", "BLOCK"]).optional(),
    defaultSalesAccountCode: z.string().max(20).nullish(),
    defaultPurchaseAccountCode: z.string().max(20).nullish(),
    defaultExpenseAccountCode: z.string().max(20).nullish(),
    convertQtTo: z.enum(["INVOICE", "DEPOSIT_RECEIPT"]).optional(),
    convertPoTo: z.enum(["PURCHASE", "EXPENSE"]).optional(),
    copyNotesOnConvert: z.boolean().optional(),
    copyTagsOnConvert: z.boolean().optional(),
    autoClosePeriods: z.boolean().optional(),
    autoCloseNotify: z.boolean().optional(),
    emailReportDaily: z.boolean().optional(),
    emailReportWeekly: z.boolean().optional(),
    emailReportRecipients: z.array(z.string().email()).max(20).optional(),
    whtDefaults: z.array(whtDefaultField).optional(),
    regularCustomer: regularCustomerField.optional(),
  })
  .strict();

const settingsPolicyUpdate = defineOp({
  id: "settings.policy.update",
  tool: { name: "account_update_policy", skill: "account_settings", hint: "Use to change the accounting policy (lock date, approvals, auto close). Proposed for confirmation." }, // ACC T7.1 ◂
  method: "PATCH",
  path: "/settings/policy",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change accounting policy: fiscal year, VAT timing, date lock, duplicate rules, conversion defaults and report emails.",
  label: "แก้นโยบายบัญชี",
  input: policyUpdateInput,
  test: "D4-S3.1",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const patch: PolicyPatch = {
      ...(input.fiscalYearStartMonth !== undefined ? { fiscalYearStartMonth: input.fiscalYearStartMonth } : {}),
      ...(input.booksStartDate !== undefined ? { booksStartDate: input.booksStartDate === null ? null : new Date(`${input.booksStartDate}T12:00:00+07:00`) } : {}),
      ...(input.periodCloseDay !== undefined ? { periodCloseDay: input.periodCloseDay } : {}),
      ...(input.vatRegistered !== undefined ? { vatRegistered: input.vatRegistered } : {}),
      ...(input.vatRateBp !== undefined ? { vatRateBp: input.vatRateBp } : {}),
      ...(input.vatTiming !== undefined ? { vatTiming: input.vatTiming } : {}),
      ...(input.defaultPriceMode !== undefined ? { defaultPriceMode: input.defaultPriceMode } : {}),
      ...(input.lockBeforeDate !== undefined ? { lockBeforeDate: input.lockBeforeDate === null ? null : ymdOf(input.lockBeforeDate) } : {}),
      ...(input.dupContactPolicy !== undefined ? { dupContactPolicy: input.dupContactPolicy } : {}),
      ...(input.dupProductPolicy !== undefined ? { dupProductPolicy: input.dupProductPolicy } : {}),
      ...(input.defaultSalesAccountCode !== undefined ? { defaultSalesAccountCode: input.defaultSalesAccountCode } : {}),
      ...(input.defaultPurchaseAccountCode !== undefined ? { defaultPurchaseAccountCode: input.defaultPurchaseAccountCode } : {}),
      ...(input.defaultExpenseAccountCode !== undefined ? { defaultExpenseAccountCode: input.defaultExpenseAccountCode } : {}),
      ...(input.convertQtTo !== undefined ? { convertQtTo: input.convertQtTo } : {}),
      ...(input.convertPoTo !== undefined ? { convertPoTo: input.convertPoTo } : {}),
      ...(input.copyNotesOnConvert !== undefined ? { copyNotesOnConvert: input.copyNotesOnConvert } : {}),
      ...(input.copyTagsOnConvert !== undefined ? { copyTagsOnConvert: input.copyTagsOnConvert } : {}),
      ...(input.autoClosePeriods !== undefined ? { autoClosePeriods: input.autoClosePeriods } : {}),
      ...(input.autoCloseNotify !== undefined ? { autoCloseNotify: input.autoCloseNotify } : {}),
      ...(input.emailReportDaily !== undefined ? { emailReportDaily: input.emailReportDaily } : {}),
      ...(input.emailReportWeekly !== undefined ? { emailReportWeekly: input.emailReportWeekly } : {}),
      ...(input.emailReportRecipients !== undefined ? { emailReportRecipients: input.emailReportRecipients } : {}),
      ...(input.whtDefaults !== undefined ? { whtDefaults: input.whtDefaults } : {}),
      ...(input.regularCustomer !== undefined ? { regularCustomer: input.regularCustomer } : {}),
    };
    // audit 1214 S2-A (R4 ต่ำ 9) ▸ เลื่อนวันล็อกถอยหลัง/ล้าง = เปิดข้อมูลที่ล็อก ⇒ ต้องมี period.reopen (เท่าหน้าจอ) ◂
    if (patch.lockBeforeDate !== undefined) {
      const cur = (await getPolicy(ctx)).lockBeforeDate;
      if (cur && (!patch.lockBeforeDate || patch.lockBeforeDate.getTime() < cur.getTime() - 12 * 3_600_000) && !actorCan(actor, "account.period.reopen")) {
        throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Moving the lock date back or clearing it reopens locked data: the caller also needs account.period.reopen.", "ต้องการสิทธิ์ account.period.reopen");
      }
    }
    const res = await savePolicy(ctx, patch);
    if (!res.ok) throw invalid(res.reason);
    const fresh = await getPolicy(ctx);
    return { ...(await policyViewWithRules(ctx, fresh)), ...(res.warnings?.length ? { acknowledgedWarnings: res.warnings } : {}) };
  },
});

// ═══════════════════════════ S4 สิทธิ์ผู้ใช้งาน ═══════════════════════════

/**
 * audit 1214 S2-A (S2-H1) — ผู้สั่งแก้สิทธิ์ = "คนจริงเบื้องหลัง" ของคำขอ ไม่ใช่เจ้าของร้าน
 *   คีย์ API = ผู้ออกคีย์ (`ApiKey.createdById`) · ผู้ยืนยันข้อเสนอ AI = คนกด · ไม่รู้ตัวคน (คีย์รุ่นเดิม) = ปฏิเสธ
 *   ⇒ `updateStaffAccess` ตรวจกติกา "ห้ามแก้สิทธิ์ตัวเอง" + ด่านยกระดับสิทธิ์ (`checkNoEscalation`) กับคนคนนั้นจริง
 *   (เดิม: OWNER คนแรกของร้าน ⇒ พนักงานที่ถือ account.settings.manage ยกสิทธิ์ตัวเองผ่านคีย์ได้)
 */
function forbiddenPerm(message_th: string): ApiError {
  return new ApiError(403, "forbidden", message_th, "This caller cannot change staff permissions this way.");
}

function permissionActorId(actor: ApiActor): string {
  const uid = actorHumanId(actor);
  if (!uid) {
    throw forbiddenPerm("คีย์นี้ไม่มีผู้ออกคีย์ที่ระบุตัวได้ จึงแก้สิทธิ์ผู้ใช้งานผ่าน API ไม่ได้ — ให้เจ้าของร้านแก้ที่หน้าตั้งค่า › สิทธิ์ผู้ใช้งาน หรือออกคีย์ใหม่จากบัญชีของผู้มีสิทธิ์");
  }
  return uid;
}

/** คีย์ API ให้สิทธิ์ที่ตัวคีย์เองไม่มีไม่ได้ (นอกจากผู้ออกคีย์ต้องมีเองแล้ว) — ชั้นที่สองของ S2-H1 */
function assertKeyHoldsGrants(actor: ApiActor, keys: readonly string[]): void {
  if (actor.kind !== "apikey") return;
  const missing = keys.filter((k) => !actorCan(actor, k));
  if (missing.length > 0) {
    throw forbiddenPerm(`คีย์นี้ให้สิทธิ์ที่ตัวคีย์เองไม่มีไม่ได้ (${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` และอีก ${missing.length - 3} รายการ` : ""})`);
  }
}

const settingsPermissionsGet = defineOp({
  id: "settings.permissions.get",
  method: "GET",
  path: "/settings/permissions",
  kind: "read",
  action: "account.settings.manage",
  summary: "Roles and the people who have accounting access, with the permission matrix and approval caps.",
  label: "สิทธิ์ผู้ใช้งาน",
  test: "D4-S4.1",
  async handler({ actor }) {
    const ctx = ctxOf(actor);
    const settings = await getPermissionSettings(ctx);
    const users = await listAccountUsers(ctx, settings, { includeAll: true });
    return {
      roles: settings.roles.map((r) => ({ key: r.key, name: r.name, system: r.system === true, cells: r.cells, capSatang: r.capSatang })),
      users: users.map((u) => ({
        membershipId: u.membershipId,
        userId: u.userId,
        name: u.name,
        email: u.email,
        role: u.role,
        accountRole: u.accountRoleKey,
        capSatang: u.capSatang,
      })),
    };
  },
});

const cellsField = z.record(z.string(), z.record(z.string(), z.boolean()));

const addRoleInput = z
  .object({ name: z.string().min(1).max(60), cells: cellsField, capSatang: z.number().int().min(0).nullish() })
  .strict();

const settingsPermissionsAddRole = defineOp({
  id: "settings.permissions.add-role",
  method: "POST",
  path: "/settings/permissions/roles",
  kind: "write",
  action: "account.settings.manage",
  summary: "Create a custom accounting role with a permission matrix and an optional approval cap.",
  label: "เพิ่มบทบาทสิทธิ์",
  input: addRoleInput,
  test: "D4-S4.2",
  async handler({ actor, input }) {
    const res = await addRole(ctxOf(actor), input.name, input.cells, input.capSatang ?? null);
    if (!res.ok) throw invalid(res.reason);
    return { key: res.key, name: input.name.trim(), cells: input.cells, capSatang: input.capSatang ?? null };
  },
});

const saveRoleInput = z
  .object({ name: z.string().min(1).max(60), cells: cellsField, capSatang: z.number().int().min(0).nullish() })
  .strict();

const settingsPermissionsSaveRole = defineOp({
  id: "settings.permissions.save-role",
  method: "PUT",
  path: "/settings/permissions/roles/{key}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Update a custom role's permissions and cap. Everyone currently in the role is re-written immediately. System roles (owner/manager) cannot be changed.",
  label: "แก้บทบาทสิทธิ์",
  input: saveRoleInput,
  test: "D4-S4.4",
  async handler({ actor, params, input }) {
    const ctx = ctxOf(actor);
    const actorUserId = permissionActorId(actor);
    assertKeyHoldsGrants(actor, accountKeysOf(input.cells as never));
    const res = await saveRole(ctx, actorUserId, { key: params.key ?? "", name: input.name, cells: input.cells, capSatang: input.capSatang ?? null });
    if (!res.ok) throw invalid(res.reason);
    return { key: params.key ?? "", name: input.name.trim(), cells: input.cells, capSatang: input.capSatang ?? null };
  },
});

const assignRoleInput = z.object({ membershipId: z.string().min(1), roleKey: z.string().min(1) }).strict();

const settingsPermissionsAssign = defineOp({
  id: "settings.permissions.assign",
  method: "POST",
  path: "/settings/permissions/assign",
  kind: "write",
  action: "account.settings.manage",
  summary: "Assign an accounting role to one staff member. Writes the permissions immediately.",
  label: "กำหนดบทบาทให้ผู้ใช้งาน",
  input: assignRoleInput,
  test: "D4-S4.3",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const actorUserId = permissionActorId(actor);
    const role = (await getPermissionSettings(ctx)).roles.find((r) => r.key === input.roleKey && !r.system);
    if (role) assertKeyHoldsGrants(actor, accountKeysOf(role.cells));
    const res = await assignRole(ctx, actorUserId, input.membershipId, input.roleKey);
    if (!res.ok) throw invalid(res.reason);
    return { ok: true };
  },
});

const setCapInput = z.object({ capSatang: z.number().int().min(0).nullable() }).strict();

const settingsPermissionsSetCap = defineOp({
  id: "settings.permissions.set-cap",
  method: "PUT",
  path: "/settings/permissions/caps/{membershipId}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Set the approval ceiling of one staff member in satang. null removes the ceiling.",
  label: "ตั้งเพดานอนุมัติ",
  input: setCapInput,
  test: "D4-S4.6",
  async handler({ actor, params, input }) {
    const ctx = ctxOf(actor);
    const actorUserId = permissionActorId(actor);
    const res = await setApprovalCap(ctx, actorUserId, params.membershipId ?? "", input.capSatang);
    if (!res.ok) throw invalid(res.reason);
    return { ok: true };
  },
});

const revokeInput = z.object({ reason: reasonField("Why access is being revoked.") }).strict();

const settingsPermissionsRevoke = defineOp({
  id: "settings.permissions.revoke",
  method: "DELETE",
  path: "/settings/permissions/members/{membershipId}",
  kind: "danger",
  action: "account.settings.manage",
  summary: "Remove all accounting permissions from one staff member. The person stays in the shop and keeps access to other systems.",
  label: "ถอดสิทธิ์บัญชี",
  input: revokeInput,
  test: "D4-S4.7",
  async handler({ actor, params }) {
    const ctx = ctxOf(actor);
    const actorUserId = permissionActorId(actor);
    const res = await revokeAccountAccess(ctx, actorUserId, params.membershipId ?? "");
    if (!res.ok) throw invalid(res.reason);
    return { ok: true };
  },
});

// ═══════════════════════════ S5 เชื่อมระบบใน SHARK ═══════════════════════════

const LINK_KINDS = ["POS", "BUSINESS", "CRM", "MEMBER", "INVENTORY", "CHAT", "HR"] as const;
const linkKindField = z.enum(LINK_KINDS);

function linkKindParam(params: Record<string, string>): AccountLinkedKind {
  const raw = params.kind ?? "";
  if (!(LINK_KINDS as readonly string[]).includes(raw)) {
    throw notFound(`ไม่มีการ์ดเชื่อมต่อชนิด "${raw}"`, `No such connection card "${raw}".`);
  }
  return raw as AccountLinkedKind;
}

async function linkResponse(actor: ApiActor, kind: AccountLinkedKind) {
  const cards = await buildConnectionCards(ctxOf(actor), new Date());
  const card = cards.find((c) => c.kind === kind);
  if (!card) throw notFound("ไม่พบการ์ดเชื่อมต่อนี้");
  return linkCardView(card);
}

const linksConnectInput = z.object({ kind: linkKindField, linkedId: z.string().min(1).max(60) }).strict();

const linksConnect = defineOp({
  id: "links.connect",
  tool: { name: "account_connect_system", skill: "account_settings", hint: "Use to connect another system of the business so it posts into these books. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "POST",
  path: "/links",
  kind: "write",
  action: "account.settings.manage",
  summary: "Link another system in this shop (POS, member system, inventory, ...) to this accounting book.",
  label: "เชื่อมระบบ",
  input: linksConnectInput,
  test: "D4-S5.2",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    if (!(await isValidLinkTarget(ctx, input.kind, input.linkedId))) {
      throw notFound("ไม่พบระบบนี้ในร้าน — เลือกจากระบบที่เปิดใช้งานอยู่จริง", "No such system to link in this shop.");
    }
    const res = await connect(ctx, input.kind, input.linkedId, null);
    if (!res.ok) throw invalid(res.reason);
    return linkResponse(actor, input.kind);
  },
});

const toggleKeys: readonly ToggleKey[] = ["autoCreateContact", "syncProductPrices", "autoPost", "inboxFromChat"];
const optionsField = z
  .object(Object.fromEntries(toggleKeys.map((k) => [k, z.boolean().optional()])) as Record<ToggleKey, z.ZodOptional<z.ZodBoolean>>)
  .strict();

const linksUpdateInput = z.object({ options: optionsField }).strict();

const linksUpdate = defineOp({
  id: "links.update",
  tool: { name: "account_update_connection", skill: "account_settings", hint: "Use to change how a connected system posts into these books. Proposed for confirmation." }, // ACC T7.1 ◂
  method: "PATCH",
  path: "/links/{kind}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change the automation options of a linked system (auto-create contact, sync prices, auto-post, inbox from chat).",
  label: "แก้ตัวเลือกการเชื่อมต่อ",
  input: linksUpdateInput,
  test: "D4-S5.3",
  async handler({ actor, params, input }) {
    const ctx = ctxOf(actor);
    const kind = linkKindParam(params);
    const linkedId = await linkedIdOfKind(ctx, kind);
    if (!linkedId) throw notFound("ยังไม่ได้เชื่อมระบบนี้", "This system is not linked yet.");
    const res = await setLinkOptions(ctx, kind, linkedId, input.options as LinkConfig, null);
    if (!res.ok) throw invalid(res.reason);
    return linkResponse(actor, kind);
  },
});

const linksDisconnectInput = z.object({ reason: reasonField("Why this system is being unlinked.") }).strict();

const linksDisconnect = defineOp({
  id: "links.disconnect",
  tool: { name: "account_disconnect_system", skill: "account_settings", hint: "Use to stop a connected system from posting into these books. Proposed for a two-step confirmation." }, // ACC T7.1 ◂
  method: "DELETE",
  path: "/links/{kind}",
  kind: "danger",
  action: "account.settings.manage",
  summary: "Unlink a system. Nothing already posted is undone, but new activity from it stops posting to this book.",
  label: "ตัดการเชื่อมต่อ",
  input: linksDisconnectInput,
  test: "D4-S5.4",
  async handler({ actor, params }) {
    const ctx = ctxOf(actor);
    const kind = linkKindParam(params);
    const linkedId = await linkedIdOfKind(ctx, kind);
    if (!linkedId) throw notFound("ยังไม่ได้เชื่อมระบบนี้", "This system is not linked yet.");
    const res = await disconnect(ctx, kind, linkedId, null);
    if (!res.ok) throw invalid(res.reason);
    return linkResponse(actor, kind);
  },
});

// ═══════════════════════════ ACC T0.1/T0.2 ประเภทผู้ประกอบการ + ตารางค่ากฎหมาย ═══════════════════════════
//
// เขียนผ่านเครื่องยนต์ค่าตั้ง (setSettings — ชั้น ACCOUNT_BOOK) ⇒ ตรวจสิทธิ์ `account.settings.manage` · zod ของแถว ·
// ประวัติ SettingChange + AuditLog เหมือนหน้าจอ · แถวที่ส่งมา = "แถวของร้าน" ทั้งชุดของตารางนั้น (แถวระบบแก้ไม่ได้ ทับได้)
// ค่าที่ต่างจากค่าเริ่มต้นของระบบ = คำเตือนในคำตอบ ไม่ปฏิเสธ (หลัก SHARK)

const YMD_FIELD = z.string().regex(YMD, "วันที่ต้องเป็นรูปแบบ YYYY-MM-DD");
const rowCommon = {
  id: z.string().max(64).optional().describe("Row id. Omit for a new row; send the existing id to replace that row."),
  from: YMD_FIELD.nullable().describe("First Thai calendar day the row applies (null = open)."),
  to: YMD_FIELD.nullable().describe("Last Thai calendar day the row applies (null = open)."),
  source: z.string().max(500).optional().describe("Where the value comes from (notice number, accountant's advice). Default: set by the shop."),
  note: z.string().max(500).optional(),
};
const RATE_FIELD = z.number().int().min(0).max(10000);
const taxVatRow = z.object({ ...rowCommon, value: RATE_FIELD.describe("Standard VAT rate in basis points (1% = 100).") }).strict();
const taxWhtRow = z
  .object({
    ...rowCommon,
    incomeType: z.string().regex(/^[A-Z][A-Z0-9_:]{1,39}$/).describe("Income type code, e.g. M40_2 … M40_8, ADVERTISING, TRANSPORT."),
    payer: z.enum(WHT_PAYERS),
    recipient: z.enum(WHT_RECIPIENTS),
    channel: z.enum(WHT_CHANNELS).describe("NORMAL or EWHT (rate only when remitted through e-Withholding Tax)."),
    method: z.enum(WHT_METHODS).describe("RATE = fixed rate in `value` · NONE = not withheld · PROGRESSIVE = s.50(1) progressive, entered by hand."),
    value: RATE_FIELD.nullable().describe("Rate in basis points when method is RATE, otherwise null."),
  })
  .strict();
const taxDeadlineRow = z
  .object({
    ...rowCommon,
    form: z.enum(FILING_FORMS),
    channel: z.enum(FILING_CHANNELS),
    value: z.number().int().min(0).max(400).describe("Monthly forms (PP30, PND1/2/3/53/54): file by this day of the month after the tax month. Annual forms: PAPER = days (PND50, from the fiscal year end) or months (PND51 from the half-year end, PND90/PND94 from Dec 31/Jun 30, FS_PARTNERSHIP from the fiscal year end, FS_COMPANY from the shareholders' meeting); ONLINE = extra days after the paper date."),
  })
  .strict();

// ACC T4 ▸ แถวตาราง "สมุดบัญชี · ค่าเสื่อม · รอบบัญชี" (ค่าตามหน่วยของกฎ) ◂
const taxBookRow = z
  .object({
    ...rowCommon,
    rule: z.enum(BOOK_RULES).describe("Which bookkeeping/depreciation rule: JOURNAL_ENTRY_DAYS, LEDGER_POST_DAYS_AFTER_MONTH, CASH_REPORT_WORKING_DAYS, FIRST_PERIOD_MAX_MONTHS (counts), DEP_MAX_RATE_* (basis points per year), DEP_COMPUTER_MIN_PERIODS (accounting periods), DEP_PASSENGER_CAR_COST_CAP (satang)."),
    value: z.number().int().min(0).describe("Value in the unit of the rule."),
  })
  .strict();

const settingsTaxUpdateInput = z
  .object({
    entityKind: z.enum(ENTITY_KINDS).optional().describe("Business entity kind of this book (separate from VAT registration). UNSET = not chosen yet."),
    vatRows: z.array(taxVatRow).max(200).optional().describe("Replaces ALL shop rows of the VAT table. [] = use the system defaults only."),
    whtRows: z.array(taxWhtRow).max(200).optional().describe("Replaces ALL shop rows of the withholding tax table."),
    deadlineRows: z.array(taxDeadlineRow).max(200).optional().describe("Replaces ALL shop rows of the filing deadline table."),
    bookRows: z.array(taxBookRow).max(200).optional().describe("Replaces ALL shop rows of the bookkeeping table (entry deadlines, tax depreciation ceilings, first fiscal period). Used for warnings only."),
    // ACC T3.6/T3.7 ▸ ค่าตั้งหัก ณ ที่จ่าย ◂
    ewhtEnabled: z.boolean().optional().describe("The shop remits withholding tax through a bank's e-Withholding Tax service. On: payments may use the reduced e-WHT rate from the table (it expires by itself) and no 50 Tawi certificate is issued for them. Default off."),
    grossUpAlways: z.enum(WHT_GROSS_UP_FORMULAS).optional().describe("Formula when the shop bears the tax for the payee every time (condition PAY_ALWAYS). GROSS_UP_CONVERGED = net x r / (100 - r) (default) · GROSS_UP_ONE_STEP = (net + net x r) x r · NET_TIMES_RATE = net x r. No official formula exists; check with the shop's accountant."),
    grossUpOnce: z.enum(WHT_GROSS_UP_FORMULAS).optional().describe("Formula when the shop bears the tax once (condition PAY_ONCE). Default GROSS_UP_ONE_STEP."),
    reason: z.string().max(500).optional().describe("Why the change was made. Kept in the settings history."),
  })
  .strict();

const settingsTaxUpdate = defineOp({
  id: "settings.tax.update",
  method: "PATCH",
  path: "/settings/tax",
  kind: "write",
  action: "account.settings.manage",
  summary:
    "Set the business entity kind of this book, the withholding tax settings (e-WHT on/off, gross-up formulas) and/or replace the shop's own rows of the legal value tables (VAT rate, withholding tax rates, filing deadlines). System rows cannot be edited, only overridden by a shop row with the same dimensions and dates. A shop value that differs from a system default is accepted and returned with a warning.",
  label: "แก้ประเภทผู้ประกอบการ/ตารางค่ากฎหมาย",
  input: settingsTaxUpdateInput,
  tool: {
    name: "account_update_tax_settings", skill: "account_tax",
    hint: "Use when the owner asks to set the business entity kind or to change a VAT/withholding tax rate or filing deadline for this book. Read account_tax_settings first and send the full list of shop rows for the table you change. Proposed for confirmation.",
  },
  test: "T02-API.2",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const patch: BookTaxPatch = {
      ...(input.entityKind !== undefined ? { entityKind: input.entityKind } : {}),
      ...(input.vatRows !== undefined ? { vatRows: input.vatRows.map((r) => ({ ...r, id: r.id ?? "", source: r.source ?? "", checkedAt: null })) } : {}),
      ...(input.whtRows !== undefined ? { whtRows: input.whtRows.map((r) => ({ ...r, id: r.id ?? "", source: r.source ?? "", checkedAt: null })) } : {}),
      ...(input.deadlineRows !== undefined ? { deadlineRows: input.deadlineRows.map((r) => ({ ...r, id: r.id ?? "", source: r.source ?? "", checkedAt: null })) } : {}),
      ...(input.bookRows !== undefined ? { bookRows: input.bookRows.map((r) => ({ ...r, id: r.id ?? "", source: r.source ?? "", checkedAt: null })) } : {}),
      ...(input.ewhtEnabled !== undefined ? { ewhtEnabled: input.ewhtEnabled } : {}),
      ...(input.grossUpAlways !== undefined ? { grossUpAlways: input.grossUpAlways } : {}),
      ...(input.grossUpOnce !== undefined ? { grossUpOnce: input.grossUpOnce } : {}),
    };
    const res = await saveBookTax({ ...actor.membership, userId: actorRefId(actor) }, ctx, patch, input.reason);
    if (!res.ok) {
      const msg = res.issues.map((i) => i.messageTh).join(" · ") || "บันทึกไม่สำเร็จ";
      if (res.code === "PERMISSION") throw new ApiError(403, "forbidden", msg, "Not allowed to change these settings.");
      throw invalid(msg);
    }
    return { saved: res.saved, warnings: res.warnings, settings: await bookTaxView(ctx, accountNow()) };
  },
});

// ═══════════════════════════ TAXOPT2 งาน 4 ▸ วิธีปัด VAT ของสมุด (LINE | DOCUMENT) ═══════════════════════════
// ตัวเดียวกับหน้าจอ (`saveVatRoundingAction` → `setVatRounding`): สิทธิ์ `account.settings.manage` · AuditLog `account.settings.vatRounding`
// ผู้กด = คนจริงเบื้องหลัง (ผู้ออกคีย์ / ผู้ยืนยันข้อเสนอ — actorHumanId) · ส่งค่าเดิม = ไม่เปลี่ยน ไม่มี AuditLog (idempotent)
export const VAT_ROUNDING_EFFECT_TH =
  "มีผลกับเอกสารฝั่งขายที่สร้างหลังจากนี้ และร่างฝั่งขายเมื่อบันทึกครั้งถัดไป · เอกสารที่ออกแล้วไม่เปลี่ยน · ฝั่งซื้อ/ค่าใช้จ่าย หอพัก และบิล POS ใช้วิธีของตัวเองเสมอ · ไม่พบกฎว่าต้องปัดแบบใด — ถามนักบัญชีของร้านก่อนเปลี่ยน";
export const VAT_ROUNDING_LABEL_TH: Record<"LINE" | "DOCUMENT", string> = { LINE: "ปัดต่อบรรทัด", DOCUMENT: "ปัดต่อเอกสาร" };

const vatRoundingUpdate = defineOp({
  id: "settings.vat-rounding.update",
  method: "PATCH",
  path: "/settings/vat-rounding",
  kind: "write",
  action: "account.settings.manage",
  summary:
    "Choose how output VAT is rounded on the sales documents of this book: LINE (default; VAT per line) or DOCUMENT (VAT per document and rate group, spread back to the lines). It applies to sales documents created afterwards and to sales drafts when they are next saved; issued documents never change; purchase/expense documents, dormitory bills and POS bills keep their own rounding. Sending the current value changes nothing. No rule was found either way - check with the shop's accountant. Recorded in the audit log under the person behind the key or the person who confirmed.",
  label: "ตั้งวิธีปัด VAT ของเอกสารขาย",
  input: z.object({ vatRounding: z.enum(["LINE", "DOCUMENT"]).describe("LINE = round VAT per line (default) · DOCUMENT = round per document and rate group.") }).strict(),
  tool: {
    name: "account_set_vat_rounding",
    skill: "account_tax",
    hint: "Use when the owner asks to round VAT per line or per document on sales documents. Read account_settings first (vatRounding) and say what changes. Proposed for confirmation.",
  },
  test: "TAXOPT2-A1",
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    // TAXOPT2 REVIEW-FIX N2 ▸ การตั้งค่าภาษีต้องมีผู้รับผิดชอบที่เป็นคน (กติกาเดียวกับการเลือกการคิด VAT ของบัตรกำนัล) — คีย์ที่ไม่รู้ผู้ออกคีย์ = ปฏิเสธ (เดิมเขียน AuditLog ผู้กด null) ◂
    const humanId = actorHumanId(actor);
    if (!humanId) throw new ApiError(403, "forbidden", "คีย์นี้ไม่มีผู้ออกคีย์ที่ระบุตัวได้ จึงเปลี่ยนวิธีปัด VAT ผ่าน API ไม่ได้ — การตั้งค่านี้ต้องมีผู้รับผิดชอบที่เป็นคน · ใช้คีย์ที่มีผู้ออกคีย์ หรือให้เจ้าของร้านตั้งที่หน้า ตั้งค่า › อัตราภาษีและกำหนดยื่น", "This key has no identifiable issuer, so it cannot change the VAT rounding setting. Use a key with a known issuer or change it on the settings page.");
    const res = await setVatRounding(ctx, input.vatRounding, humanId);
    if (!res.ok) throw invalid(res.reason);
    return { vatRounding: input.vatRounding, changed: res.changed, effect_th: VAT_ROUNDING_EFFECT_TH };
  },
});

// ═══════════════════════════ S6 คีย์ API (list เท่านั้น) ═══════════════════════════
//
// 🔴 ห้ามเพิ่ม POST /api-keys ที่นี่หรือที่ไหนก็ตาม — คีย์ที่ใช้สร้างคีย์อื่นได้ = ยกระดับสิทธิ์ตัวเอง
//    ไม่มีการตรวจใดกันได้ (คีย์เดิมถือ scope ชุดหนึ่งไปตลอดอายุ) ⇒ การสร้าง/หมุนคีย์ทำได้ทางหน้าเว็บเท่านั้น
//    (ไม่ลงทะเบียน op ก็พอ — `matchOp` หา path `/api-keys` เจอแค่ GET ⇒ POST ได้ 405 อัตโนมัติจาก registry)

const apiKeysList = defineOp({
  id: "api-keys.list",
  method: "GET",
  path: "/api-keys",
  kind: "read",
  action: "account.settings.manage",
  summary: "API keys of this shop (scopes, which book they are bound to, expiry). Never includes the key value or its hash.",
  label: "รายการคีย์ API",
  test: "D4-S6.9",
  async handler({ actor }) {
    const rows = await listApiKeys({ tenantId: actor.tenantId });
    return rows.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      bundleLabel: bundleLabelForScopes(k.scopes),
      systemId: k.systemId,
      expiresAt: iso(k.expiresAt),
      lastUsedAt: iso(k.lastUsedAt),
      revoked: k.revokedAt != null,
    }));
  },
});

export const SETTINGS_WRITE_OPS: ApiOp[] = [
  settingsUpdate,
  settingsDocumentsUpdate,
  settingsDocumentsNextNo,
  settingsTagsCreate,
  settingsPolicyUpdate,
  settingsTaxUpdate,
  vatRoundingUpdate, // TAXOPT2 ◂
  settingsPermissionsGet,
  settingsPermissionsAddRole,
  settingsPermissionsSaveRole,
  settingsPermissionsAssign,
  settingsPermissionsSetCap,
  settingsPermissionsRevoke,
  linksConnect,
  linksUpdate,
  linksDisconnect,
  apiKeysList,
];
