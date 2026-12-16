// t6a.ts — op ของใบงาน T6.5 T6.6 T6.7 T6.11 (เลน 2): สกุลเงินต่างประเทศ · แม่แบบใบพิมพ์ · สายอนุมัติ/โครงการ/ศูนย์ต้นทุน · ใบรับสินค้า
//   รูปแบบเดียวกับไฟล์ op อื่น · `tool` = เครื่องมือของเลขา (บ้านหลัง merge 19 พ.ย.: account_advanced / account_approvals — ลงทะเบียนชื่อใน src/lib/ai/skills.ts · T7.9-token-cost.md §7)
import { docSideAction } from "../../doc-side"; // audit 1214 รอบ 2 (A) ◂
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError, legalAckApiError } from "../respond";
import { actorAuditId, actorAuditType, actorCan, actorHumanId, actorRefId } from "../actor";
import { accountNow } from "../../clock";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";
import { resolveBookSettings, setSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, FX_RATE_SOURCES } from "@/lib/core/settings/defs/account";
import { applyDocFx, fxOpenItems, loadFxSettings, postFxRevaluation } from "../../fx";
import { loadBookLegal, legalValueFrom } from "../../legal-values";
import { getDocSettings } from "../../doc-settings";
import { savePrintTemplates, saveSignatureImage, setDocumentPrintTemplate } from "../../print-assets";
import { PRINT_TEMPLATES, PRINT_TEMPLATE_LABEL } from "../../settings-schema";
import { chainState, decideApproval, loadApprovalConfig, pendingForUser, saveApprovalConfig, submitApproval } from "../../approval-chain";
import { loadDimensions, saveDimensions, setDocumentDimensions } from "../../dimensions";
import { profitLoss, profitLossByDimension } from "../../reports";
import { convertGoodsReceipt, createGoodsReceiptFromPo, grSettings, issueGoodsReceipt, poReceiptStatus, voidGoodsReceipt } from "../../goods-receipt";
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const today = () => new Date(accountNow().getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const failed = (reason: string) => new ApiError(422, "validation", reason, reason);
const ackIn = z.array(z.enum(LEGAL_WARNING_CODES)).max(20).optional().describe("Legal warning codes the user has read and accepted (after a 409 legal_ack_required).");
const ctxOf = (a: { tenantId: string; systemId: string }) => ({ tenantId: a.tenantId, systemId: a.systemId });
const rateStr = z.string().regex(/^\d{1,9}(\.\d{1,6})?$/, "อัตราต้องเป็นตัวเลข ทศนิยมไม่เกิน 6 ตำแหน่ง");
const docTypeStr = z.string().regex(/^[A-Z_]{2,40}$/);

async function docExists(actor: { tenantId: string; systemId: string }, id: string) {
  const d = await dbOf(ctxOf(actor)).accountDocument.findFirst({ where: { id, tenantId: actor.tenantId, systemId: actor.systemId }, select: { id: true, docType: true, grandTotal: true } });
  if (!d) throw new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
  return d;
}

// ═══════════════ T6.5 สกุลเงินต่างประเทศ ═══════════════
const docCurrency = defineOp({
  id: "documents.currency",
  method: "PUT",
  path: "/documents/{id}/currency",
  kind: "write",
  action: "account.doc.create",
  summary: "Set (or clear) the foreign currency of a DRAFT document. Line prices and discounts that were just saved are taken as amounts in that currency; already converted lines keep their foreign prices and are re-priced in baht at the new rate. Baht values (unit price, VAT, totals) are computed from the rate - the tax invoice always shows baht, the rate and its date (Revenue Department order Por.132/2548 clause 5). currency null = baht document.",
  label: "ตั้งสกุลเงินของเอกสาร",
  tool: { name: "account_set_document_currency", skill: "account_advanced", hint: "Use when a draft quotation/invoice/purchase is priced in USD, EUR, JPY etc. Ask the rate and its date first. Proposed for confirmation." },
  input: z.object({
    currency: z.string().regex(/^[A-Za-z]{3}$/).nullable().describe("ISO 4217 code (USD, EUR …). null or THB = baht."),
    rate: rateStr.optional().describe("Baht per 1 unit of the currency."),
    rateDate: z.string().regex(YMD).optional().describe("Date of the rate (YYYY-MM-DD). Default: the document date."),
    rateSource: z.enum(FX_RATE_SOURCES).optional().describe("BANK_BUY = a commercial bank's buying rate of the day · BOT_REF = Bank of Thailand daily reference rate. Default: the book setting."),
    rateBank: z.string().max(80).optional().describe("Bank name when rateSource is BANK_BUY."),
  }).strict(),
  test: "T65-W1",
  async handler({ actor, input, params }) {
    const r = await applyDocFx(ctxOf(actor), params.id ?? "", input.currency ? { currency: input.currency, rate: input.rate ?? null, rateDate: input.rateDate ?? null, rateSource: input.rateSource ?? null, rateBank: input.rateBank ?? null } : null);
    if (!r.ok) throw failed(r.reason);
    const d = await dbOf(ctxOf(actor)).accountDocument.findFirst({ where: { id: params.id }, select: { currency: true, fxRate: true, fxRateDate: true, fxRateSource: true, fcGrandTotal: true, subTotal: true, vatAmount: true, grandTotal: true } });
    return { ...r, document: d ? { ...d, fxRate: d.fxRate?.toString() ?? null } : null };
  },
});

const fxSettingsGet = defineOp({
  id: "fx.settings",
  method: "GET",
  path: "/fx/settings",
  kind: "read",
  action: "account.report.view",
  summary: "Exchange-rate method of the book (BOT_REF default or BANK_BUY + bank name) and the legal-table rows: which rate sources the law accepts on a foreign-currency tax invoice and how many days the rate date may differ from the document date.",
  label: "ค่าตั้งอัตราแลกเปลี่ยน",
  tool: { name: "account_fx_settings", skill: "account_advanced", hint: "Use before pricing a document in a foreign currency." },
  input: z.object({}).strict(),
  test: "T65-R1",
  async handler({ actor }) {
    const [s, legal] = await Promise.all([loadFxSettings(ctxOf(actor)), loadBookLegal(ctxOf(actor))]);
    const at = accountNow();
    const row = (rule: "FX_RATE_SOURCE_BANK_BUY" | "FX_RATE_SOURCE_BOT_REF" | "FX_RATE_DATE_TOLERANCE_DAYS") => {
      const v = legalValueFrom(legal, "book.rule", at, { rule });
      return { rule, value: v.value, source: v.row?.source ?? null, tag: v.row?.tag ?? null, origin: v.origin };
    };
    return { ...s, legal: [row("FX_RATE_SOURCE_BANK_BUY"), row("FX_RATE_SOURCE_BOT_REF"), row("FX_RATE_DATE_TOLERANCE_DAYS")], provider: null };
  },
});

const fxSettingsPut = defineOp({
  id: "fx.settings.update",
  method: "PUT",
  path: "/fx/settings",
  kind: "write",
  action: "account.settings.manage",
  summary: "Choose the exchange-rate method used on foreign-currency tax invoices. Once chosen it must be used consistently unless the Revenue Department approves a change; documents using another source get warning FX_RATE_SOURCE_INCONSISTENT.",
  label: "ตั้งแหล่งอัตราแลกเปลี่ยน",
  tool: { name: "account_update_fx_settings", skill: "account_advanced", hint: "Use when the owner says which exchange rate the shop uses. Proposed for confirmation." },
  input: z.object({ rateSource: z.enum(FX_RATE_SOURCES).optional(), bankName: z.string().max(80).optional() }).strict(),
  test: "T65-W2",
  async handler({ actor, input }) {
    const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
    if (input.rateSource) changes.push({ key: ACCOUNT_SETTING_KEYS.fxRateSource, scope: "ACCOUNT_BOOK", scopeId: actor.systemId, value: input.rateSource });
    if (input.bankName !== undefined) changes.push({ key: ACCOUNT_SETTING_KEYS.fxBankName, scope: "ACCOUNT_BOOK", scopeId: actor.systemId, value: input.bankName.trim() });
    if (changes.length) {
      const r = await setSettings({ ...actor.membership, userId: actorRefId(actor) }, { tenantId: actor.tenantId }, changes);
      if (!r.ok) throw failed("บันทึกไม่สำเร็จ");
    }
    return loadFxSettings(ctxOf(actor));
  },
});

const ratesIn = z.record(z.string().regex(/^[A-Z]{3}$/), rateStr).optional().describe("Closing rate per currency, e.g. {\"USD\":\"35.10\"} (baht per unit).");
const fxOpen = defineOp({
  id: "fx.open-items",
  method: "POST",
  path: "/fx/open-items",
  kind: "read",
  action: "account.report.view",
  summary: "Open foreign-currency receivables and payables at a date, their baht carrying amount, and (when closing rates are given) the unrealised exchange difference at the closing rate (NPAEs 21.8). Nothing is posted.",
  label: "ยอดค้างสกุลต่างประเทศ ณ วันสิ้นงวด",
  tool: { name: "account_fx_open_items", skill: "account_advanced", hint: "Use at month/year end to see foreign-currency balances and the revaluation difference." },
  input: z.object({ asOf: z.string().regex(YMD).optional().describe("Day (YYYY-MM-DD). Default: today."), closingRates: ratesIn }).strict(),
  test: "T65-R2",
  async handler({ actor, input }) {
    return fxOpenItems(ctxOf(actor), input.asOf ?? today(), input.closingRates ?? {});
  },
});

const fxRevalue = defineOp({
  id: "fx.revaluation",
  method: "POST",
  path: "/fx/revaluation",
  kind: "write",
  action: "account.journal.adjust",
  summary: "Post ONE adjusting journal entry for the unrealised exchange difference of open foreign-currency receivables/payables at a date, using the closing rates given (gain 4950 / loss 6915). Idempotent per date. The shop reverses it next period itself if it wants to.",
  label: "บันทึกปรับมูลค่าสกุลต่างประเทศ",
  tool: { name: "account_fx_revalue", skill: "account_advanced", hint: "Use only after the owner/accountant confirmed the closing rates. Proposed for confirmation." },
  input: z.object({ asOf: z.string().regex(YMD), closingRates: z.record(z.string().regex(/^[A-Z]{3}$/), rateStr) }).strict(),
  test: "T65-W3",
  async handler({ actor, input }) {
    const r = await postFxRevaluation(ctxOf(actor), input.asOf, input.closingRates, actor.userId ?? undefined);
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

// ═══════════════ T6.6 แม่แบบใบพิมพ์ ═══════════════
const printTemplatesGet = defineOp({
  id: "print.templates",
  method: "GET",
  path: "/print/templates",
  kind: "read",
  action: "account.doc.view",
  summary: "Print templates (STANDARD, COMPACT, WITH_IMAGES, CLASSIC), the book default template and language (TH/EN - a tax invoice may be in Thai or English but always in baht), per-document-type overrides, signer name/title and whether stamp/signature images are set.",
  label: "แม่แบบใบพิมพ์",
  tool: { name: "account_print_templates", skill: "account_advanced", hint: "Use for 'how do our documents print', before changing a template or printing in English." },
  input: z.object({}).strict(),
  test: "T66-R1",
  async handler({ actor }) {
    const ds = await getDocSettings(ctxOf(actor));
    const st = await dbOf(ctxOf(actor)).accountSettings.findFirst({ where: { systemId: actor.systemId }, select: { docConfig: true } });
    const cfg = (st?.docConfig ?? {}) as Record<string, unknown>;
    return { templates: PRINT_TEMPLATES.map((t) => ({ code: t, label: PRINT_TEMPLATE_LABEL[t] })), template: ds.print.template, language: ds.print.language, byType: ds.print.byType, signerName: ds.print.signerName, signerTitle: ds.print.signerTitle, fxRefByTemplate: Object.fromEntries(PRINT_TEMPLATES.map((t) => [t, ds.print.fxRefByTemplate[t] !== false])), stampSet: !!cfg.stampUrl, signatureSet: !!cfg.signatureUrl };
  },
});

const tplIn = z.enum(["STANDARD", "COMPACT", "WITH_IMAGES", "CLASSIC"]);
const printTemplatesPut = defineOp({
  id: "print.templates.update",
  method: "PUT",
  path: "/print/templates",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change the book's default print template/language, per-document-type overrides ({\"TAX_INVOICE\":{\"language\":\"EN\"}}, null fields remove an override) the signer name/title and, per template, whether foreign-currency documents print the foreign unit price as a reference column (fxRefByTemplate; default on - amounts stay in baht). Already issued documents keep the seller data, notes, stamp and signature frozen when they were issued.",
  label: "ตั้งแม่แบบใบพิมพ์",
  tool: { name: "account_update_print_templates", skill: "account_advanced", hint: "Use when the owner wants another layout or English documents. Proposed for confirmation." },
  input: z.object({
    template: tplIn.optional(),
    language: z.enum(["TH", "EN"]).optional(),
    byType: z.record(docTypeStr, z.object({ template: tplIn.nullable().optional(), language: z.enum(["TH", "EN"]).nullable().optional() }).strict()).optional(),
    signerName: z.string().max(80).optional(),
    signerTitle: z.string().max(80).optional(),
    fxRefByTemplate: z.partialRecord(tplIn, z.boolean()).optional().describe("Per template: print the foreign unit price as a reference column on foreign-currency documents (default true)."),
  }).strict(),
  test: "T66-W1",
  async handler({ actor, input }) {
    const r = await savePrintTemplates(ctxOf(actor), input);
    if (!r.ok) throw failed(r.reason);
    return { ok: true };
  },
});

const docPrintTpl = defineOp({
  id: "documents.print-template",
  method: "PUT",
  path: "/documents/{id}/print-template",
  kind: "write",
  action: "account.doc.create",
  summary: "Choose the print template and/or language of ONE document (null = follow the document type / book default). Works on issued documents too: it changes the layout only, never the frozen legal content.",
  label: "ตั้งแม่แบบพิมพ์ของเอกสาร",
  tool: { name: "account_set_document_print_template", skill: "account_advanced", hint: "Use for 'print this one in English' or another layout. Proposed for confirmation." },
  input: z.object({ template: tplIn.nullable().optional(), language: z.enum(["TH", "EN"]).nullable().optional() }).strict(),
  test: "T66-W2",
  async handler({ actor, input, params }) {
    const r = await setDocumentPrintTemplate(ctxOf(actor), params.id ?? "", input, actor.userId ?? null);
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const printImages = defineOp({
  id: "print.images.update",
  method: "PUT",
  path: "/print/images",
  kind: "write",
  action: "account.settings.manage",
  summary: "Upload (PNG/JPEG, at most 1 MB, base64) or remove (dataBase64 null) the company stamp or the signature image printed on documents. New images apply to documents issued from now on; issued documents keep the image frozen at issue.",
  label: "ตั้งรูปตราประทับ/ลายเซ็น",
  tool: { name: "account_set_print_image", skill: "account_advanced", hint: "Use when the owner sends a stamp or signature image for documents. Proposed for confirmation." },
  input: z.object({ kind: z.enum(["stamp", "signature"]), contentType: z.enum(["image/png", "image/jpeg"]).optional(), dataBase64: z.string().max(1_400_000).nullable() }).strict(),
  test: "T66-W3",
  async handler({ actor, input }) {
    const file = input.dataBase64 ? { data: new Uint8Array(Buffer.from(input.dataBase64, "base64")), contentType: input.contentType ?? "image/png", filename: `${input.kind}.${input.contentType === "image/jpeg" ? "jpg" : "png"}` } : null;
    // audit 1214 S2-A (R2 ต่ำ) ▸ ทางเดียวของ API ที่ตั้งรูปตราประทับ/ลายเซ็น (settings.update ปิดช่อง URL ไว้ — รับเฉพาะไฟล์ที่ตรวจไบต์จริง ไม่รับ URL ภายนอก) ·
    //   ผู้ตั้ง = คนจริงเบื้องหลัง (ผู้ออกคีย์/ผู้ยืนยัน) ไม่ใช่ null ◂
    const r = await saveSignatureImage(ctxOf(actor), input.kind, file, actorHumanId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true, set: !!r.url };
  },
});

// ═══════════════ T6.7 สายอนุมัติ + โครงการ/ศูนย์ต้นทุน ═══════════════
const ruleIn = z.object({
  id: z.string().min(1).max(40),
  docTypes: z.array(docTypeStr).min(1).max(30),
  minSatang: z.number().int().min(0),
  steps: z.array(z.object({ roleKey: z.string().max(40).optional(), userId: z.string().max(40).optional() }).strict()).min(1).max(5),
  allowSelf: z.boolean().optional(),
}).strict();

const approvalGet = defineOp({
  id: "approval.settings",
  method: "GET",
  path: "/approval/settings",
  kind: "read",
  action: "account.settings.manage", // audit 1214 S2-A (ความเท่ากัน) ▸ ค่าตั้งของร้าน = ช่อง "ตั้งค่า" ของตารางสิทธิ์ (เท่าหน้าตั้งค่า) ◂
  summary: "Multi-step approval workflow of the book (off by default): rules per document type with a minimum amount (satang) and 1-5 approval steps by accounting role or user. A shop rule, not a legal requirement.",
  label: "สายอนุมัติหลายขั้น",
  tool: { name: "account_approval_settings", skill: "account_advanced", hint: "Use for 'who must approve purchase orders over X'." },
  input: z.object({}).strict(),
  test: "T67-R1",
  async handler({ actor }) {
    return loadApprovalConfig(ctxOf(actor));
  },
});

const approvalPut = defineOp({
  id: "approval.settings.update",
  method: "PUT",
  path: "/approval/settings",
  kind: "write",
  action: "account.settings.manage",
  summary: "Turn the approval workflow on/off and/or replace its rules. When on, a document matching a rule (type + amount >= minSatang; the highest matching tier wins) cannot be issued - or a purchase order approved - until every step approved. The creator cannot approve their own document unless allowSelf; the owner may approve any step. When the shop has fewer distinct eligible approvers than steps, the owner may approve the remaining steps (recorded as an owner override); the response lists such rules in `unsatisfiable`.",
  label: "ตั้งสายอนุมัติ",
  tool: { name: "account_update_approval_settings", skill: "account_advanced", hint: "Use when the owner sets approval limits. Proposed for confirmation." },
  input: z.object({ enabled: z.boolean().optional(), rules: z.array(ruleIn).max(40).optional() }).strict(),
  test: "T67-W1",
  async handler({ actor, input }) {
    const r = await saveApprovalConfig({ ...actor.membership, userId: actorRefId(actor) }, ctxOf(actor), input);
    if (!r.ok) throw failed(r.reason);
    return { ...r.config, unsatisfiable: r.unsatisfiable };
  },
});

const docApprovalGet = defineOp({
  id: "documents.approval",
  method: "GET",
  path: "/documents/{id}/approval",
  kind: "read",
  action: "account.doc.view",
  summary: "Approval chain state of a document: matching rule, steps, who approved when, next step, rejected or complete.",
  label: "สถานะสายอนุมัติของเอกสาร",
  tool: { name: "account_document_approval", skill: "account_approvals", hint: "Use for 'who still has to approve this'." },
  input: z.object({}).strict(),
  test: "T67-R2",
  async handler({ actor, params }) {
    const d = await docExists(actor, params.id ?? "");
    return chainState(ctxOf(actor), d);
  },
});

const docApprovalDecide = defineOp({
  id: "documents.approval.decide",
  method: "POST",
  path: "/documents/{id}/approval",
  kind: "write",
  action: "account.doc.approve",
  summary: "Approve or reject the current step of a document's approval chain as the calling user. Rejecting needs a note and restarts the chain after resubmission. The last approval of a purchase order also approves the purchase order.",
  label: "อนุมัติ/ตีกลับขั้นอนุมัติ",
  tool: { name: "account_decide_approval", skill: "account_approvals", hint: "Use when the user approves or rejects a document waiting for them. Proposed for confirmation." },
  input: z
    .object({
      decision: z.enum(["APPROVE", "REJECT"]),
      note: z.string().max(500).optional(),
      contentHash: z.string().max(80).optional().describe("The `contentHash` from GET /documents/{id}/approval that the approver reviewed. When sent, an approval is refused if the document changed since."),
    })
    .strict(),
  test: "T67-W2",
  async handler({ actor, input, params }) {
    if (!actor.userId) throw new ApiError(403, "forbidden", "การอนุมัติต้องทำโดยผู้ใช้ในร้าน (คีย์ API อนุมัติแทนคนไม่ได้)", "Approvals must be made by a signed-in user.");
    // audit 1214 RV2 (SF3) ▸ hash ที่ผู้อนุมัติเห็น (ส่งมา = เทียบใต้ล็อกแถว) ◂
    const r = await decideApproval(ctxOf(actor), params.id ?? "", { userId: actor.userId, actorType: "USER" }, input.decision, input.note ?? null, input.contentHash !== undefined ? { expectedHash: input.contentHash } : {});
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const docApprovalSubmit = defineOp({
  id: "documents.approval.submit",
  method: "POST",
  path: "/documents/{id}/approval/submit",
  kind: "write",
  action: "account.doc.create",
  summary: "(Re)submit a document to its approval chain - needed after a rejection; approvals given at another amount do not count.",
  label: "ส่งอนุมัติ",
  tool: { name: "account_submit_approval", skill: "account_approvals", hint: "Use after fixing a rejected document. Proposed for confirmation." },
  input: z.object({}).strict(),
  test: "T67-W3",
  async handler({ actor, params }) {
    const r = await submitApproval(ctxOf(actor), params.id ?? "", { userId: actorRefId(actor), actorType: actor.kind === "apikey" ? "API_KEY" : "USER" });
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const approvalPending = defineOp({
  id: "approval.pending",
  method: "GET",
  path: "/approval/pending",
  kind: "read",
  action: "account.doc.view",
  summary: "Documents whose next approval step the calling user may decide.",
  label: "เอกสารรออนุมัติของฉัน",
  tool: { name: "account_pending_approvals", skill: "account_approvals", hint: "Use for 'what is waiting for my approval'." },
  input: z.object({}).strict(),
  test: "T67-R3",
  async handler({ actor }) {
    // audit 1214 รอบ 2 (A) ▸ เอกสารรออนุมัติ: เฉพาะฝั่งที่ผู้เรียกดูได้ ◂
    const items = actor.userId ? await pendingForUser(ctxOf(actor), actor.userId) : [];
    return { items: items.filter((d) => actorCan(actor, docSideAction("account.doc.view", d.docType))) };
  },
});

const dimRow = z.object({ code: z.string().min(1).max(20), name: z.string().min(1).max(120), active: z.boolean().optional() }).strict();
const dimensionsGet = defineOp({
  id: "dimensions.list",
  method: "GET",
  path: "/dimensions",
  kind: "read",
  action: "account.report.view",
  summary: "Projects and cost centres of the book (codes usable on documents and lines; carried to journal lines at posting).",
  label: "โครงการ/ศูนย์ต้นทุน",
  tool: { name: "account_dimensions", skill: "account_advanced", hint: "Use before tagging a document with a project or cost centre." },
  input: z.object({}).strict(),
  test: "T67-R4",
  async handler({ actor }) {
    return loadDimensions(ctxOf(actor));
  },
});

const dimensionsPut = defineOp({
  id: "dimensions.update",
  method: "PUT",
  path: "/dimensions",
  kind: "write",
  action: "account.settings.manage",
  summary: "Replace the list of projects and/or cost centres (code A-Z 0-9 . _ -, name, active). Removing a code does not change posted journal lines.",
  label: "ตั้งโครงการ/ศูนย์ต้นทุน",
  tool: { name: "account_update_dimensions", skill: "account_advanced", hint: "Use when the owner adds a project or department. Proposed for confirmation." },
  input: z.object({ projects: z.array(dimRow).max(200).optional(), costCentres: z.array(dimRow).max(200).optional() }).strict(),
  test: "T67-W4",
  async handler({ actor, input }) {
    const r = await saveDimensions({ ...actor.membership, userId: actorRefId(actor) }, ctxOf(actor), input);
    if (!r.ok) throw failed(r.reason);
    return r.dimensions;
  },
});

const docDims = defineOp({
  id: "documents.dimensions",
  method: "PUT",
  path: "/documents/{id}/dimensions",
  kind: "write",
  action: "account.doc.create",
  summary: "Set the project / cost centre of a document that is not issued yet, and optionally per line (a line without a code follows the document). Posted entries are never rewritten - reverse and reissue instead.",
  label: "ตั้งโครงการ/ศูนย์ต้นทุนของเอกสาร",
  tool: { name: "account_set_document_dimensions", skill: "account_approvals", hint: "Use for 'this bill belongs to project X'. Proposed for confirmation." },
  input: z.object({
    projectCode: z.string().max(20).nullable().optional(),
    costCentreCode: z.string().max(20).nullable().optional(),
    lines: z.array(z.object({ lineId: z.string().max(40), projectCode: z.string().max(20).nullable().optional(), costCentreCode: z.string().max(20).nullable().optional() }).strict()).max(200).optional(),
  }).strict(),
  test: "T67-W5",
  async handler({ actor, input, params }) {
    const r = await setDocumentDimensions(ctxOf(actor), params.id ?? "", input, actor.userId ?? null);
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const plByDim = defineOp({
  id: "reports.profit-loss-by-dimension",
  method: "GET",
  path: "/reports/profit-loss-by-dimension",
  kind: "read",
  action: "account.report.view",
  summary: "Profit and loss split into one column per project (or cost centre) plus 'unassigned'; columns add up to the whole book. With `code` (\"\" = unassigned) returns the single P&L filtered to that code.",
  label: "กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน",
  tool: { name: "account_pl_by_dimension", skill: "account_approvals", hint: "Use for 'how much did project X make'." },
  input: z.object({ from: z.string().regex(KEY).describe("First month (YYYY-MM)."), to: z.string().regex(KEY).describe("Last month (YYYY-MM)."), dimension: z.enum(["project", "costCentre"]).default("project"), code: z.string().max(20).optional() }).strict(),
  test: "T67-R5",
  async handler({ actor, input }) {
    if (input.from > input.to) throw failed("from ต้องไม่เกิน to");
    if (input.code !== undefined) return profitLoss(ctxOf(actor), input.from, input.to, { dim: input.dimension === "project" ? { projectCode: input.code } : { costCentreCode: input.code } });
    return profitLossByDimension(ctxOf(actor), input.from, input.to, input.dimension);
  },
});

// ═══════════════ T6.11 ใบรับสินค้า ═══════════════
const poStatus = defineOp({
  id: "purchase-orders.receipt-status",
  method: "GET",
  path: "/purchase-orders/{id}/receipt-status",
  kind: "read",
  action: "account.expense.view",
  summary: "Ordered, received (issued goods receipts) and remaining quantity per purchase-order line, and the goods receipts of the order.",
  label: "สถานะรับสินค้าของใบสั่งซื้อ",
  tool: { name: "account_po_receipt_status", skill: "account_approvals", hint: "Use for 'what is still to be delivered on this PO'." },
  input: z.object({}).strict(),
  test: "T611-R1",
  async handler({ actor, params }) {
    const st = await poReceiptStatus(ctxOf(actor), params.id ?? "");
    if (!st) throw new ApiError(404, "not_found", "ไม่พบใบสั่งซื้อ", "Purchase order not found.");
    return st;
  },
});

const grCreate = defineOp({
  id: "goods-receipts.create",
  method: "POST",
  path: "/purchase-orders/{id}/goods-receipts",
  kind: "write",
  action: "account.expense.create",
  summary: "Create a DRAFT goods receipt from an approved purchase order. Lines omitted = receive everything still outstanding; partial receipts allowed. Receiving more than ordered (beyond the shop's tolerance) returns warning GR_OVER_RECEIPT (acknowledged when issuing). A goods receipt is not a tax document: input VAT still comes from the vendor's tax invoice.",
  label: "สร้างใบรับสินค้า",
  tool: { name: "account_create_goods_receipt", skill: "account_approvals", hint: "Use when goods of a purchase order arrive. Proposed for confirmation." },
  input: z.object({ lines: z.array(z.object({ poLineId: z.string().max(40), qty: z.number().positive() }).strict()).max(200).optional(), issueDate: z.string().regex(YMD).optional(), note: z.string().max(500).optional() }).strict(),
  test: "T611-W1",
  async handler({ actor, input, params }) {
    const r = await createGoodsReceiptFromPo(ctxOf(actor), params.id ?? "", { lines: input.lines, issueDate: input.issueDate ? new Date(`${input.issueDate}T12:00:00+07:00`) : undefined, note: input.note ?? null, createdById: actorHumanId(actor) }); // audit 1214 RV2 (MF3) ▸ คนจริงเบื้องหลังคีย์ ◂
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const grIssue = defineOp({
  id: "goods-receipts.issue",
  method: "POST",
  path: "/goods-receipts/{id}/issue",
  kind: "write",
  action: "account.expense.issue",
  summary: "Issue a draft goods receipt: number it, receive linked stock items into inventory at the purchase-order net unit price, and post Dr inventory / Cr goods received not invoiced (mapping GOODS_RECEIVED_NOT_INVOICED, default 2170). Over-receipt returns 409 legal_ack_required (GR_OVER_RECEIPT) until acknowledged.",
  label: "ออกใบรับสินค้า (รับเข้าคลัง)",
  tool: { name: "account_issue_goods_receipt", skill: "account_approvals", hint: "Use after the goods were counted. Proposed for confirmation." },
  input: z.object({ acknowledge: ackIn }).strict(),
  test: "T611-W2",
  async handler({ actor, input, params }) {
    const r = await issueGoodsReceipt(ctxOf(actor), params.id ?? "", { ack: { codes: input.acknowledge ?? [], actorId: actorAuditId(actor), actorType: actorAuditType(actor), via: actor.kind === "apikey" ? "rest" : "ai-proposal" }, actorId: actor.userId ?? null });
    if (!r.ok) {
      if (r.reason === "LEGAL_ACK_REQUIRED" && r.warnings) throw legalAckApiError(r.warnings);
      throw failed(r.reason);
    }
    return r;
  },
});

const grVoid = defineOp({
  id: "goods-receipts.void",
  method: "POST",
  path: "/goods-receipts/{id}/void",
  kind: "write",
  action: "account.doc.void",
  summary: "Void a goods receipt that has no purchase record yet: stock goes back out with a reversing movement and the journal entry is reversed (nothing is deleted). A draft is simply cancelled.",
  label: "ยกเลิกใบรับสินค้า",
  tool: { name: "account_void_goods_receipt", skill: "account_approvals", hint: "Use only when the receipt was wrong. Destructive.", risk: "DESTRUCTIVE" },
  input: z.object({ reason: z.string().min(1).max(500) }).strict(),
  test: "T611-W3",
  async handler({ actor, input, params }) {
    const r = await voidGoodsReceipt(ctxOf(actor), params.id ?? "", input.reason, actor.userId ?? null);
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const grToPurchase = defineOp({
  id: "goods-receipts.to-purchase",
  method: "POST",
  path: "/goods-receipts/{id}/to-purchase",
  kind: "write",
  action: "account.expense.create",
  summary: "Create a DRAFT purchase record from an issued goods receipt (received quantities, purchase-order prices and VAT mode; stock lines post to goods received not invoiced (default 2170) so stock is not counted twice). Edit it to match the vendor's invoice; differences in quantity or price warn as a 3-way match (PO-GR-invoice) when issued.",
  label: "ทำใบซื้อจากใบรับสินค้า",
  tool: { name: "account_goods_receipt_to_purchase", skill: "account_approvals", hint: "Use when the vendor's invoice for received goods arrives. Proposed for confirmation." },
  input: z.object({}).strict(),
  test: "T611-W4",
  async handler({ actor, params }) {
    const r = await convertGoodsReceipt(ctxOf(actor), params.id ?? "", actorHumanId(actor)); // audit 1214 RV2 (MF3) ◂
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const grSettingsGet = defineOp({
  id: "goods-receipts.settings",
  method: "GET",
  path: "/goods-receipts/settings",
  kind: "read",
  action: "account.settings.manage", // audit 1214 S2-A (ความเท่ากัน) ▸ ค่าตั้งของร้าน = ช่อง "ตั้งค่า" ของตารางสิทธิ์ (เท่าหน้าตั้งค่า) ◂
  summary: "Over-receipt tolerance and invoice price tolerance (%) of the 3-way match warnings (0 = warn on any difference).",
  label: "ค่าตั้งการรับสินค้า",
  tool: { name: "account_gr_settings", skill: "account_advanced", hint: "Use before explaining a 3-way match warning." },
  input: z.object({}).strict(),
  test: "T611-R2",
  async handler({ actor }) {
    return grSettings(ctxOf(actor));
  },
});

const grSettingsPut = defineOp({
  id: "goods-receipts.settings.update",
  method: "PUT",
  path: "/goods-receipts/settings",
  kind: "write",
  action: "account.settings.manage",
  summary: "Set the over-receipt tolerance and the invoice price tolerance (0-100 %).",
  label: "ตั้งค่าการรับสินค้า",
  tool: { name: "account_update_gr_settings", skill: "account_advanced", hint: "Use when the owner accepts small delivery/price differences. Proposed for confirmation." },
  input: z.object({ overTolerancePct: z.number().int().min(0).max(100).optional(), priceTolerancePct: z.number().int().min(0).max(100).optional() }).strict(),
  test: "T611-W5",
  async handler({ actor, input }) {
    const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
    if (input.overTolerancePct !== undefined) changes.push({ key: ACCOUNT_SETTING_KEYS.grOverTolerancePct, scope: "ACCOUNT_BOOK", scopeId: actor.systemId, value: input.overTolerancePct });
    if (input.priceTolerancePct !== undefined) changes.push({ key: ACCOUNT_SETTING_KEYS.grPriceTolerancePct, scope: "ACCOUNT_BOOK", scopeId: actor.systemId, value: input.priceTolerancePct });
    if (changes.length) {
      const r = await setSettings({ ...actor.membership, userId: actorRefId(actor) }, { tenantId: actor.tenantId }, changes);
      if (!r.ok) throw failed("บันทึกไม่สำเร็จ");
    }
    void resolveBookSettings;
    return grSettings(ctxOf(actor));
  },
});

export const T6A_OPS: ApiOp[] = [
  docCurrency, fxSettingsGet, fxSettingsPut, fxOpen, fxRevalue,
  printTemplatesGet, printTemplatesPut, docPrintTpl, printImages,
  approvalGet, approvalPut, docApprovalGet, docApprovalDecide, docApprovalSubmit, approvalPending, dimensionsGet, dimensionsPut, docDims, plByDim,
  poStatus, grCreate, grIssue, grVoid, grToPurchase, grSettingsGet, grSettingsPut,
];
