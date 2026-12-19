// t6c.ts — op ของงานปิดท้าย RUN ภาษี: T6.13 ส่งออกงบตามผังสำหรับกรอก DBD e-Filing · T6.10 ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง)
//   `tool` = เครื่องมือของเลขา (account_close · account_settings · account_payments — src/lib/ai/skills.ts) · ไม่มีอะไรส่งออกไป DBD/ธนาคาร
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError, legalAckApiError } from "../respond";
import { actorCan, actorRefId } from "../actor";
import { accountNow } from "../../clock";
import { csvRow } from "@/lib/core/csv";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";
import { dbdExport, dbdExportSheets, loadDbdMapping, saveDbdMapping } from "../../dbd-export";
import { DBD_FORMS, itemLineKeys } from "../../dbd-export-shared";
import { getPayfile, listPayfiles, loadPayfileSettings, markPayfileSent, payfileContent, preparePayfile, previewPayfile, savePayfileTemplates, setContactPayeeBank, voidPayfile } from "../../payment-file";
import { PAYFILE_TEMPLATE_SCHEMA } from "@/lib/core/settings/defs/account";

const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const failed = (reason: string) => new ApiError(422, "validation", reason, reason);
const notFound = (what: string) => new ApiError(404, "not_found", `ไม่พบ${what}`, `No such ${what}.`);
const ctxOf = (a: { tenantId: string; systemId: string }) => ({ tenantId: a.tenantId, systemId: a.systemId });
const curKey = () => new Date(accountNow().getTime() + 7 * 3600_000).toISOString().slice(0, 7);
const ackIn = z.array(z.enum(LEGAL_WARNING_CODES)).max(20).optional().describe("Warning codes the user has read and accepted (after a 409 legal_ack_required).");

// ═══════════════ T6.13 ส่งออกงบตามผังสำหรับกรอก DBD e-Filing ═══════════════

const dbdExportOp = defineOp({
  id: "reports.dbd-export",
  method: "GET",
  path: "/reports/dbd-export",
  kind: "read",
  action: "account.report.view",
  rate: "report",
  summary:
    "Statements laid out on the line items of the DBD notice on minimum line items in financial statements (2566): form 2 (limited company) or form 1 (registered partnership), chosen from the book's entity type. Balance sheet (section 1) and income statement by function, multi-step (section 2.7) with current and prior-period amounts, the accounts summed into each line, accounts with a balance that are not mapped to a line, and reconciliation checks against the books (assets, liabilities, equity, net profit, balance-sheet balance, equity statement). It is an export for the bookkeeper to fill DBD e-Filing - NOT a filing file, not XBRL, and cannot be uploaded. Draft for the bookkeeper/auditor. CSV: sheet=bs|pl|equity|unmapped|checks.",
  label: "ส่งออกงบตามผังสำหรับกรอก DBD e-Filing",
  tool: { name: "account_dbd_export", skill: "account_close", hint: "Use when asked to prepare the year-end statements for DBD e-Filing or which accounts are not mapped. Say it is an export for the bookkeeper, not a filing file." },
  input: z
    .object({
      asOf: z.string().regex(KEY).optional().describe("Last month of the statements (YYYY-MM). Default: this month."),
      form: z.enum(DBD_FORMS).optional().describe("Force form 1 (partnership) or 2 (company). Default: from the entity type."),
      compare: z.enum(["true", "false"]).optional(),
      sheet: z.enum(["bs", "pl", "equity", "unmapped", "checks"]).optional().describe("CSV only: which sheet. Default bs."),
    })
    .strict(),
  test: "T613-R1",
  async handler({ actor, input }) {
    return dbdExport(ctxOf(actor), input.asOf ?? curKey(), { form: input.form ?? null, compare: input.compare !== "false" });
  },
  csv(ctx, data) {
    const r = data as Awaited<ReturnType<typeof dbdExport>>;
    const want = (ctx.input as { sheet?: string }).sheet ?? "bs";
    const sh = dbdExportSheets(r).find((s) => s.id === want) ?? dbdExportSheets(r)[0]!;
    return [...sh.preamble.map((p) => csvRow([p])), csvRow(sh.headers), ...sh.rows.map((x) => csvRow(x))].join("\r\n");
  },
});

const dbdMappingGet = defineOp({
  id: "reports.dbd-mapping",
  method: "GET",
  path: "/reports/dbd-mapping",
  kind: "read",
  action: "account.report.view",
  summary: "The shop's account -> DBD statement line mapping rows (form, account code or range, line such as BS:1.1 or PL:5), the system default rows and the valid line keys per form. Shop rows win over defaults; the narrowest range wins.",
  label: "การจับคู่บัญชีกับบรรทัดผังงบ DBD",
  input: z.object({}).strict(),
  test: "T613-R2",
  async handler({ actor }) {
    const { defaultDbdMapping } = await import("../../dbd-export-shared");
    return { shopRows: await loadDbdMapping(ctxOf(actor)), defaults: { "1": defaultDbdMapping("1"), "2": defaultDbdMapping("2") }, lines: { "1": itemLineKeys("1"), "2": itemLineKeys("2") } };
  },
});

const dbdMappingPut = defineOp({
  id: "reports.dbd-mapping.update",
  method: "PUT",
  path: "/reports/dbd-mapping",
  kind: "write",
  action: "account.settings.manage",
  summary: "Replace the shop's account -> DBD statement line mapping rows. Each row: form '1'|'2', from (account code), to (end of range or null), line (BS:<no> or PL:<no> of that form). Only affects the DBD export page.",
  label: "บันทึกการจับคู่บัญชีกับบรรทัดผังงบ DBD",
  tool: { name: "account_update_dbd_mapping", skill: "account_settings", hint: "Use after account_dbd_export listed unmapped accounts and the user said which line they belong to. Send the full list (existing rows + new). Proposed for confirmation." },
  input: z.object({ rows: z.array(z.object({ form: z.enum(DBD_FORMS), from: z.string().max(20), to: z.string().max(20).nullable(), line: z.string().max(20), note: z.string().max(200).optional() }).strict()).max(300) }).strict(),
  test: "T613-W1",
  async handler({ actor, input }) {
    const r = await saveDbdMapping({ ...actor.membership, userId: actorRefId(actor) }, ctxOf(actor), input.rows);
    if (!r.ok) throw failed(r.reason);
    return { ok: true, rows: r.rows };
  },
});

// ═══════════════ T6.10 ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) ═══════════════

const payfileSource = {
  groupId: z.string().max(40).optional().describe("Combined-payment document id: every child bill with an outstanding balance."),
  docIds: z.array(z.string().max(40)).max(500).optional().describe("Vendor bill / expense ids to pay."),
  templateId: z.string().max(40).optional().describe("File template id. Default: generic-csv."),
  payDate: z.string().regex(YMD).optional().describe("Transfer date written in the file (YYYY-MM-DD). Default: today."),
};

const payfileTemplatesGet = defineOp({
  id: "payment-files.templates",
  method: "GET",
  path: "/payment-files/templates",
  kind: "read",
  action: "account.payment.record", // audit 1214 S2-A (R2 กลาง 7) ▸ เลขบัญชีธนาคารผู้ขาย = เท่าหน้าไฟล์รายการโอน (payment.record + expense.view) ◂
  summary: "Payment-list file templates of the shop (delimited or fixed-width columns, header/trailer rows) and the debit account placed in the header. Templates are defined by the shop; none is a bank's verified format.",
  label: "แม่แบบไฟล์รายการโอน",
  input: z.object({}).strict(),
  test: "T610-R1",
  async handler({ actor }) {
    if (!actorCan(actor, "account.expense.view")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Payment files list vendor payments: the caller also needs account.expense.view.", "ต้องการสิทธิ์ account.expense.view"); // audit 1214 S2-A (R2 กลาง 7) ◂
    return { ...(await loadPayfileSettings(ctxOf(actor))), bankFormatVerified: false };
  },
});

const payfileTemplatesPut = defineOp({
  id: "payment-files.templates.update",
  method: "PUT",
  path: "/payment-files/templates",
  kind: "write",
  action: "account.settings.manage",
  summary: "Replace the shop's payment-list file templates (and optionally the debit account for {debitAccount}). Field formats: amount 0.00 | 0.00_NODOT | #,##0.00; date DD/MM/YYYY | YYYYMMDD | DDMMYYYY | YYYY-MM-DD | DD/MM/BBBB | DDMMBBBB (BBBB = Buddhist year); accountNo DIGITS | AS_IS. Header/trailer variables {count} {total} {totalSatang} {date} {debitAccount} {batchNo}, {name:width} pads.",
  label: "บันทึกแม่แบบไฟล์รายการโอน",
  input: z.object({ templates: z.array(PAYFILE_TEMPLATE_SCHEMA).max(20), debitAccount: z.string().max(30).optional() }).strict(),
  test: "T610-W1",
  async handler({ actor, input }) {
    const r = await savePayfileTemplates({ ...actor.membership, userId: actorRefId(actor) }, ctxOf(actor), input.templates, input.debitAccount);
    if (!r.ok) throw failed(r.reason);
    return { ok: true, templates: r.templates };
  },
});

const payeeBankPut = defineOp({
  id: "contacts.payee-bank",
  method: "PUT",
  path: "/contacts/{id}/payee-bank",
  kind: "write",
  action: "account.contact.manage",
  summary: "Set a vendor's bank details used in payment-list files: bank code (free text - no verified code list), bank name, account number (digits, spaces, dashes) and account name. Returns whether the details are complete.",
  label: "บัญชีรับเงินของผู้ติดต่อ",
  tool: { name: "account_set_contact_payee_bank", skill: "account_payments", hint: "Use when the user gives a vendor's bank account for transfers. Proposed for confirmation." },
  input: z.object({ payBankCode: z.string().max(10).nullable().optional(), payBankName: z.string().max(80).nullable().optional(), payAccountNo: z.string().max(30).nullable().optional(), payAccountName: z.string().max(120).nullable().optional() }).strict(),
  test: "T610-W2",
  async handler({ actor, input, params }) {
    const r = await setContactPayeeBank(ctxOf(actor), params.id ?? "", input, actorRefId(actor));
    if (!r.ok) throw r.reason === "ไม่พบผู้ติดต่อ" ? notFound("ผู้ติดต่อ") : failed(r.reason);
    return r.payee;
  },
});

const payfilePreview = defineOp({
  id: "payment-files.preview",
  method: "POST",
  path: "/payment-files/preview",
  kind: "read",
  action: "account.payment.record", // audit 1214 S2-A (R2 กลาง 7) ▸ เลขบัญชีธนาคารผู้ขาย = เท่าหน้าไฟล์รายการโอน (payment.record + expense.view) ◂
  summary: "Preview a payment-list file (the shop's own format) without saving: per bill the outstanding amount, expected withholding tax (same default as the payment panel), transfer amount = outstanding - WHT, payee bank details and what is missing, bills already in another active file, the batch total and count, validation errors, and the file text. Nothing is sent to any bank.",
  label: "ตัวอย่างไฟล์รายการโอน",
  tool: { name: "account_preview_payment_file", skill: "account_payments", hint: "Use first when the user wants a bulk transfer file for vendor bills or a combined payment. Say the format is the shop's own and must be checked with the bank." },
  input: z.object(payfileSource).strict(),
  test: "T610-R2",
  async handler({ actor, input }) {
    if (!actorCan(actor, "account.expense.view")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Payment files list vendor payments: the caller also needs account.expense.view.", "ต้องการสิทธิ์ account.expense.view"); // audit 1214 S2-A (R2 กลาง 7) ◂
    const r = await previewPayfile(ctxOf(actor), input);
    if (!r.ok) throw failed(r.reason);
    return r.preview;
  },
});

const payfilePrepare = defineOp({
  id: "payment-files.prepare",
  method: "POST",
  path: "/payment-files",
  kind: "write",
  action: "account.payment.record",
  summary: "Create and keep a payment-list file (status PREPARED) from the preview. Bills already in another active file need acknowledgement of PAYFILE_DUPLICATE. Records no payment and sends nothing - the user uploads the file to the bank themselves.",
  label: "สร้างไฟล์รายการโอน",
  tool: { name: "account_prepare_payment_file", skill: "account_payments", hint: "Use after the preview looked right. Proposed for confirmation." },
  input: z.object({ ...payfileSource, acknowledge: ackIn }).strict(),
  test: "T610-W3",
  async handler({ actor, input }) {
    const r = await preparePayfile(ctxOf(actor), input, actorRefId(actor));
    if (!r.ok) {
      if (r.warnings?.length) throw legalAckApiError(r.warnings);
      throw failed(r.reason);
    }
    return r.file;
  },
});

const payfileList = defineOp({
  id: "payment-files.list",
  method: "GET",
  path: "/payment-files",
  kind: "read",
  action: "account.payment.record", // audit 1214 S2-A (R2 กลาง 7) ▸ เลขบัญชีธนาคารผู้ขาย = เท่าหน้าไฟล์รายการโอน (payment.record + expense.view) ◂
  summary: "Payment-list files of the book with status: PREPARED (file made), SENT (the user marked it as given to the bank), PAID (every bill's payment is recorded and matched to the bank statement), VOIDED. Pass id for one file with its rows.",
  label: "ไฟล์รายการโอน",
  tool: { name: "account_payment_files", skill: "account_payments", hint: "Use for 'which transfer files are not paid yet'." },
  input: z.object({ id: z.string().max(40).optional() }).strict(),
  test: "T610-R3",
  async handler({ actor, input }) {
    if (!actorCan(actor, "account.expense.view")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Payment files list vendor payments: the caller also needs account.expense.view.", "ต้องการสิทธิ์ account.expense.view"); // audit 1214 S2-A (R2 กลาง 7) ◂
    if (input.id) {
      const f = await getPayfile(ctxOf(actor), input.id);
      if (!f) throw notFound("ไฟล์รายการโอน");
      return { files: [f] };
    }
    return { files: await listPayfiles(ctxOf(actor)) };
  },
});

const payfileDownload = defineOp({
  id: "payment-files.content",
  method: "GET",
  path: "/payment-files/{id}/content",
  kind: "read",
  action: "account.payment.record", // audit 1214 S2-A (R2 กลาง 7) ▸ เลขบัญชีธนาคารผู้ขาย = เท่าหน้าไฟล์รายการโอน (payment.record + expense.view) ◂
  summary: "The saved file text of a payment-list file (exactly as created, with its sha256) for download.",
  label: "ดาวน์โหลดไฟล์รายการโอน",
  input: z.object({}).strict(),
  test: "T610-R4",
  async handler({ actor, params }) {
    if (!actorCan(actor, "account.expense.view")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Payment files list vendor payments: the caller also needs account.expense.view.", "ต้องการสิทธิ์ account.expense.view"); // audit 1214 S2-A (R2 กลาง 7) ◂
    const f = await payfileContent(ctxOf(actor), params.id ?? "");
    if (!f) throw notFound("ไฟล์รายการโอน");
    return f;
  },
});

const payfileSent = defineOp({
  id: "payment-files.mark-sent",
  method: "POST",
  path: "/payment-files/{id}/sent",
  kind: "write",
  action: "account.payment.record",
  summary: "Mark a prepared payment-list file as given to the bank by the user (the system never sends it). Optional note (e.g. the bank's batch reference).",
  label: "ทำเครื่องหมายว่าส่งไฟล์ให้ธนาคารแล้ว",
  tool: { name: "account_mark_payment_file_sent", skill: "account_payments", hint: "Use only when the user says they uploaded the file at the bank. Proposed for confirmation." },
  input: z.object({ note: z.string().max(300).optional() }).strict(),
  test: "T610-W4",
  async handler({ actor, input, params }) {
    const r = await markPayfileSent(ctxOf(actor), params.id ?? "", input.note ?? null, actorRefId(actor));
    if (!r.ok) throw r.reason === "ไม่พบไฟล์รายการโอน" ? notFound("ไฟล์รายการโอน") : failed(r.reason);
    return r.file;
  },
});

const payfileVoid = defineOp({
  id: "payment-files.void",
  method: "POST",
  path: "/payment-files/{id}/void",
  kind: "write",
  action: "account.payment.record",
  summary: "Void a payment-list file (its bills can go into a new file). Recorded payments are not touched.",
  label: "ยกเลิกไฟล์รายการโอน",
  tool: { name: "account_void_payment_file", skill: "account_payments", hint: "Use only when the file is wrong or was not used. Destructive.", risk: "DESTRUCTIVE" },
  input: z.object({ reason: z.string().min(3).max(300) }).strict(),
  test: "T610-W5",
  async handler({ actor, input, params }) {
    const r = await voidPayfile(ctxOf(actor), params.id ?? "", input.reason, actorRefId(actor));
    if (!r.ok) throw r.reason === "ไม่พบไฟล์รายการโอน" ? notFound("ไฟล์รายการโอน") : failed(r.reason);
    return { ok: true };
  },
});

export const T6C_OPS: ApiOp[] = [dbdExportOp, dbdMappingGet, dbdMappingPut, payfileTemplatesGet, payfileTemplatesPut, payeeBankPut, payfilePreview, payfilePrepare, payfileList, payfileDownload, payfileSent, payfileVoid];
