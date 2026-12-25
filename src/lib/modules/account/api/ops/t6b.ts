// t6b.ts — op ของใบงาน T6.1 T6.3 T6.4 T6.8 T6.9 (เลน 2 · T6b): ส่งเอกสาร/เตือนชำระ · จับคู่ statement · พื้นที่นักบัญชี · ภาพรวมการเชื่อม · ตลาดออนไลน์
//   `tool` = เครื่องมือของเลขา (บ้านหลัง merge 19 พ.ย.: account_sending / account_accountant / account_marketplace / account_reconcile / account_settings — T7.9-token-cost.md §7) · รั้ว T7.6 จัดหมวดใน src/lib/ai/account-fence.ts
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError, legalAckApiError } from "../respond";
import { actorCan, actorHumanId, actorRefId } from "../actor";
import { actorCanSeePayroll } from "../../payroll-mask";
import { setSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";
import { collectionCandidates, listDocSends, loadReminderSettings, loadTemplates, previewDocSend, sendContext, sendDocToCustomer, setContactReminderOptOut } from "../../doc-send";
import { acceptProposal, learnAlias, listAliases, removeAlias, smartMatch, BANK_FEED_PROVIDERS } from "../../bank-match";
import { saveMapping as saveBankMapping, savedMappingOf } from "../../reconcile";
import { BANK_PRESET_INFO, BANK_SOURCES, BANK_SOURCE_LABEL, MAPPING_FIELDS } from "../../bank-statement-csv";
import { addReviewItem, buildClosingPack, inviteAccountant, isTenantOwner, listAccountants, periodSignoffs, resolveReviewItem, reviewQueue, revokeAccountant, revokeSignoff, signoffPeriod } from "../../accountant";
import { integrationOverview } from "../../integration-overview";
import { importSettlement, listImports, loadMapping, MARKETPLACE_API_PROVIDERS, MKT_FIELDS, PLATFORMS, PLATFORM_LABEL, postImport, previewSettlement, saveMapping as saveMktMapping, setImportFeeInvoice, VERIFIED_PRESETS, voidImport, type Platform } from "../../marketplace";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const failed = (reason: string) => new ApiError(422, "validation", reason, reason);
const notFound = (what: string) => new ApiError(404, "not_found", `ไม่พบ${what}`, `No such ${what}.`);
const ctxOf = (a: { tenantId: string; systemId: string }) => ({ tenantId: a.tenantId, systemId: a.systemId });
const ackIn = z.array(z.enum(LEGAL_WARNING_CODES)).max(20).optional().describe("Warning codes the user has read and accepted (after a 409 legal_ack_required).");
async function origin(): Promise<string> {
  try {
    const { env } = await import("@/lib/env");
    return (env.APP_URL || "https://shark.in.th").replace(/\/$/, "");
  } catch {
    return "https://shark.in.th";
  }
}
const platformIn = z.enum(PLATFORMS);
const csvText = z.string().min(1).max(4 * 1024 * 1024).describe("The CSV file content (UTF-8 text).");

// ═══════════════ T6.1 ส่งเอกสารถึงลูกค้า ═══════════════

const docSendGet = defineOp({
  id: "documents.send-status",
  method: "GET",
  path: "/documents/{id}/send",
  kind: "read",
  action: "account.doc.view",
  summary: "Whether this document can be sent to the customer by e-mail or LINE now (and why not), the public link, the send log (queued/sent/failed and 'opened' = the customer opened the public document link after it was sent; there is no tracking pixel) and the automatic-reminder stop reason.",
  label: "สถานะการส่งเอกสาร",
  tool: { name: "account_document_send_status", skill: "account_sending", hint: "Use for 'did we send this invoice / did the customer open it'." },
  input: z.object({}).strict(),
  test: "T61-R1",
  async handler({ actor, params }) {
    const sc = await sendContext(ctxOf(actor), params.id ?? "", await origin());
    if (!sc) throw notFound("เอกสาร");
    return { ...sc, sends: await listDocSends(ctxOf(actor), params.id ?? "") };
  },
});

const docSendPreview = defineOp({
  id: "documents.send-preview",
  method: "POST",
  path: "/documents/{id}/send/preview",
  kind: "read",
  action: "account.doc.view",
  summary: "Render the message (shop template + variables) that would be sent for this document. Nothing is sent and no link is created.",
  label: "ดูข้อความที่จะส่ง",
  tool: { name: "account_preview_document_message", skill: "account_sending", hint: "Use before sending, to show the user the exact message." },
  input: z.object({ channel: z.enum(["EMAIL", "LINE"]), purpose: z.enum(["DOCUMENT", "REMINDER"]).default("DOCUMENT"), language: z.enum(["TH", "EN"]).default("TH") }).strict(),
  test: "T61-R2",
  async handler({ actor, input, params }) {
    const p = await previewDocSend(ctxOf(actor), params.id ?? "", input, await origin());
    if (!p) throw notFound("เอกสาร");
    return p;
  },
});

const docSend = defineOp({
  id: "documents.send",
  method: "POST",
  path: "/documents/{id}/send",
  kind: "write",
  action: "account.doc.create",
  summary: "Send an issued document (or a payment reminder) to the customer by e-mail or LINE (the shop's LINE OA in the chat system; the customer must have linked LINE). The message is the shop template unless subject/body are given. Every attempt is logged (QUEUED -> SENT / FAILED with the reason). When the platform has no e-mail channel configured the attempt fails with that reason - nothing is pretended.",
  label: "ส่งเอกสารถึงลูกค้า",
  tool: { name: "account_send_document", skill: "account_sending", hint: "Use when the user asks to e-mail/LINE a document or a payment reminder to the customer. Proposed for confirmation; a sent message cannot be recalled." },
  input: z.object({
    channel: z.enum(["EMAIL", "LINE"]),
    purpose: z.enum(["DOCUMENT", "REMINDER"]).default("DOCUMENT"),
    language: z.enum(["TH", "EN"]).default("TH"),
    to: z.string().email().max(200).optional().describe("Another e-mail address (default: the contact's e-mail). An address that is not the contact's stored e-mail needs confirmNewRecipient true."),
    // audit 1214 รอบ 2 (C9 · S-L3) ◂
    confirmNewRecipient: z.boolean().optional().describe("Set true only after the user confirmed sending to an address that is not the contact's stored e-mail."),
    subject: z.string().max(300).optional(),
    body: z.string().max(4000).optional(),
  }).strict(),
  test: "T61-W1",
  async handler({ actor, input, params }) {
    const r = await sendDocToCustomer(ctxOf(actor), params.id ?? "", { ...input, actorId: actorRefId(actor), actorType: actor.kind === "apikey" ? "API_KEY" : "USER" }, await origin());
    if (!r.ok) throw failed(r.reason);
    return r.send;
  },
});

// ACC merge T6×T7.9 ▸ documents.dispute (PUT /documents/{id}/dispute · account_set_document_dispute) ถูกถอด — ใช้ documents.collection-hold ของ T7.9 (ธงเดียว · เหตุผล · ผู้ตั้ง · audit) ◂
const contactOptOut = defineOp({
  id: "contacts.reminder-opt-out",
  method: "PUT",
  path: "/contacts/{id}/reminder-opt-out",
  kind: "write",
  action: "account.contact.manage",
  summary: "The customer does (optOut true) or does again (false) want automatic payment reminders.",
  label: "ตั้งการรับเตือนชำระของผู้ติดต่อ",
  tool: { name: "account_set_contact_reminder_opt_out", skill: "account_sending", hint: "Use when a customer asks not to receive reminders. Proposed for confirmation." },
  input: z.object({ optOut: z.boolean() }).strict(),
  test: "T61-W3",
  async handler({ actor, input, params }) {
    const r = await setContactReminderOptOut(ctxOf(actor), params.id ?? "", input.optOut, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true, optOut: input.optOut };
  },
});

const remindersGet = defineOp({
  id: "reminders.settings",
  method: "GET",
  path: "/reminders/settings",
  kind: "read",
  action: "account.settings.manage", // audit 1214 S2-A (ความเท่ากัน) ▸ ค่าตั้งของร้าน = ช่อง "ตั้งค่า" ของตารางสิทธิ์ (เท่าหน้าตั้งค่า) ◂
  summary: "Automatic payment reminder rules of the book (off by default): days relative to the due date, maximum automatic reminders per document, quiet hours (Thai time), channel, and the four message templates (TH/EN x document/reminder).",
  label: "ค่าตั้งเตือนชำระอัตโนมัติ",
  tool: { name: "account_reminder_settings", skill: "account_sending", hint: "Use for 'do we remind customers automatically'." },
  input: z.object({}).strict(),
  test: "T61-R3",
  async handler({ actor }) {
    return { ...(await loadReminderSettings(ctxOf(actor))), templates: await loadTemplates(ctxOf(actor)) };
  },
});

const remindersPut = defineOp({
  id: "reminders.settings.update",
  method: "PUT",
  path: "/reminders/settings",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change the automatic payment reminder rules and/or templates. Templates equal to the system ones are not stored. Reminders stop by themselves when paid, written off, on collection hold or the customer opted out.",
  label: "ตั้งเตือนชำระอัตโนมัติ",
  tool: { name: "account_update_reminder_settings", skill: "account_sending", hint: "Use when the owner wants automatic reminders on/off or other days. Proposed for confirmation." },
  input: z.object({
    enabled: z.boolean().optional(),
    offsets: z.array(z.number().int().min(-60).max(180)).min(1).max(10).optional().describe("Days relative to the due date, e.g. [-3, 1, 7] (negative = before)."),
    maxCount: z.number().int().min(1).max(10).optional(),
    quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    channel: z.enum(["EMAIL", "LINE", "EMAIL_LINE"]).optional(),
    templates: z.array(z.object({ purpose: z.enum(["DOCUMENT", "REMINDER"]), language: z.enum(["TH", "EN"]), subject: z.string().max(200), body: z.string().max(2000) }).strict()).max(4).optional(),
  }).strict(),
  test: "T61-W4",
  async handler({ actor, input }) {
    const K = ACCOUNT_SETTING_KEYS;
    const at = (key: string, value: unknown) => ({ key, scope: "ACCOUNT_BOOK", scopeId: actor.systemId, value });
    const changes = [
      ...(input.enabled !== undefined ? [at(K.remindersEnabled, input.enabled)] : []),
      ...(input.offsets ? [at(K.remindersOffsets, [...new Set(input.offsets)].sort((a, b) => a - b))] : []),
      ...(input.maxCount !== undefined ? [at(K.remindersMaxCount, input.maxCount)] : []),
      ...(input.quietStart ? [at(K.remindersQuietStart, input.quietStart)] : []),
      ...(input.quietEnd ? [at(K.remindersQuietEnd, input.quietEnd)] : []),
      ...(input.channel ? [at(K.remindersChannel, input.channel)] : []),
      ...(input.templates ? [at(K.sendTemplates, input.templates)] : []),
    ];
    if (changes.length) {
      const r = await setSettings({ ...actor.membership, userId: actorRefId(actor) }, { tenantId: actor.tenantId }, changes);
      if (!r.ok) throw failed("บันทึกไม่สำเร็จ");
    }
    return { ...(await loadReminderSettings(ctxOf(actor))), templates: await loadTemplates(ctxOf(actor)) };
  },
});

const collectionsDue = defineOp({
  id: "collections.due",
  method: "GET",
  path: "/collections/due",
  kind: "read",
  action: "account.doc.view",
  summary: "Open invoices of the book with their automatic-reminder state at a date: which reminder rule is due today (ruleKey, null = none), automatic reminders already sent, and why reminders stopped. Nothing is sent.",
  label: "ใบที่ถึงรอบเตือนชำระ",
  tool: { name: "account_collections_due", skill: "account_sending", hint: "Use for 'who should we chase today' before drafting follow-ups." },
  input: z.object({ asOf: z.string().regex(YMD).optional().describe("Day (YYYY-MM-DD). Default: now.") }).strict(),
  test: "T61-R4",
  async handler({ actor, input }) {
    const now = input.asOf ? new Date(`${input.asOf}T10:00:00+07:00`) : new Date();
    const rows = await collectionCandidates(ctxOf(actor), now);
    return { asOf: input.asOf ?? null, due: rows.filter((r) => r.ruleKey), stopped: rows.filter((r) => r.stopReason), total: rows.length };
  },
});

// ═══════════════ T6.3 statement + จับคู่ ═══════════════

const bankFormats = defineOp({
  id: "reconcile.bank-formats",
  method: "GET",
  path: "/reconcile/bank-formats",
  kind: "read",
  action: "account.reconcile",
  summary: "Bank statement CSV formats the importer knows (verified = tested against a real sample file kept in the code base; unverified = written from common layouts) plus the generic column mapper fields. Direct bank feeds (API) are not available yet.",
  label: "รูปแบบไฟล์ธนาคาร",
  tool: { name: "account_bank_formats", skill: "account_reconcile", hint: "Use before importing a statement from a bank the shop has not used yet." },
  input: z.object({}).strict(),
  test: "T63-R1",
  async handler() {
    return { formats: BANK_SOURCES.map((s) => ({ code: s, label: BANK_SOURCE_LABEL[s], verified: BANK_PRESET_INFO[s].verified })), mappingFields: MAPPING_FIELDS, bankFeeds: { available: BANK_FEED_PROVIDERS.length > 0, providers: BANK_FEED_PROVIDERS.map((p) => p.id) } };
  },
});

const bankMappingGet = defineOp({
  id: "reconcile.statement-mapping",
  method: "GET",
  path: "/finance-accounts/{id}/statement-mapping",
  kind: "read",
  action: "account.reconcile",
  summary: "The shop's own column mapping of statement files for this bank account (null = none).",
  label: "การจับคอลัมน์ไฟล์ธนาคาร",
  tool: { name: "account_statement_mapping", skill: "account_reconcile", hint: "Use when an import of the generic format fails to find columns." },
  input: z.object({}).strict(),
  test: "T63-R2",
  async handler({ actor, params }) {
    return { mapping: await savedMappingOf(ctxOf(actor), params.id ?? "") };
  },
});

const bankMappingPut = defineOp({
  id: "reconcile.statement-mapping.update",
  method: "PUT",
  path: "/finance-accounts/{id}/statement-mapping",
  kind: "write",
  action: "account.reconcile",
  summary: "Save which column of the statement file is the date, description, reference, money out, money in, single signed amount and balance (exact header text). Used when importing with useMapping.",
  label: "บันทึกการจับคอลัมน์ไฟล์ธนาคาร",
  tool: { name: "account_update_statement_mapping", skill: "account_reconcile", hint: "Use after reading the header row of the user's file. Proposed for confirmation." },
  input: z.object({ date: z.string().min(1).max(80), description: z.string().max(80).optional(), ref: z.string().max(80).optional(), debit: z.string().max(80).optional(), credit: z.string().max(80).optional(), amount: z.string().max(80).optional(), balance: z.string().max(80).optional() }).strict(),
  test: "T63-W1",
  async handler({ actor, input, params }) {
    const r = await saveBankMapping(ctxOf(actor), params.id ?? "", input, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true, mapping: await savedMappingOf(ctxOf(actor), params.id ?? "") };
  },
});

const smartMatchOp = defineOp({
  id: "reconcile.smart-match",
  method: "POST",
  path: "/reconcile/statements/{id}/smart-match",
  kind: "write",
  action: "account.reconcile",
  summary: "Run automatic matching on an imported statement (same-day unique amount = matched; otherwise proposals) and score every proposal 0-100 (amount, date distance, document number in the description, payer names the shop confirmed before). Lines without a match get proposals: open document with the same outstanding amount (DOCUMENT), bank fee (FEE), interest (INTEREST) or transfer between the shop's own accounts (TRANSFER).",
  label: "จับคู่อัตโนมัติพร้อมความมั่นใจ",
  tool: { name: "account_smart_match_statement", skill: "account_reconcile", hint: "Use after importing a statement. Proposed for confirmation." },
  input: z.object({}).strict(),
  test: "T63-W2",
  async handler({ actor, params }) {
    const r = await smartMatch(ctxOf(actor), params.id ?? "", actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const acceptOp = defineOp({
  id: "reconcile.accept-proposal",
  method: "POST",
  path: "/reconcile/lines/{id}/accept",
  kind: "write",
  action: "account.reconcile",
  summary: "Accept the proposal of one statement line in one step: match it, or record the payment of the proposed document, the bank fee / interest entry or the transfer between own accounts, then match. The payer name is learned for the document's contact. Undo a match with the unmatch operation.",
  label: "รับข้อเสนอจับคู่",
  tool: { name: "account_accept_match_proposal", skill: "account_reconcile", hint: "Use when the user agrees with a proposed match. Proposed for confirmation." },
  input: z.object({}).strict(),
  test: "T63-W3",
  async handler({ actor, params }) {
    const r = await acceptProposal(ctxOf(actor), params.id ?? "", actorRefId(actor), (a) => actorCan(actor, a)); // audit 1214 S2-A (R3 กลาง 8) ◂
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const aliasesGet = defineOp({
  id: "reconcile.aliases",
  method: "GET",
  path: "/reconcile/aliases",
  kind: "read",
  action: "account.reconcile",
  summary: "Payer names on bank statements that the shop confirmed as a contact (learned from accepted matches or added by hand).",
  label: "ชื่อผู้โอนที่ระบบจำได้",
  tool: { name: "account_bank_aliases", skill: "account_reconcile", hint: "Use for 'why did it match this customer'." },
  input: z.object({ contactId: z.string().max(40).optional() }).strict(),
  test: "T63-R3",
  async handler({ actor, input }) {
    return { aliases: await listAliases(ctxOf(actor), input.contactId ?? null) };
  },
});

const aliasAdd = defineOp({
  id: "reconcile.aliases.add",
  method: "POST",
  path: "/reconcile/aliases",
  kind: "write",
  action: "account.reconcile",
  summary: "Teach the matcher that a payer name on statements is this contact.",
  label: "เพิ่มชื่อผู้โอนของผู้ติดต่อ",
  tool: { name: "account_add_bank_alias", skill: "account_reconcile", hint: "Use when the user says 'transfers from X are customer Y'. Proposed for confirmation." },
  input: z.object({ contactId: z.string().min(1).max(40), alias: z.string().min(3).max(80) }).strict(),
  test: "T63-W4",
  async handler({ actor, input }) {
    const { tenantDb } = await import("@/lib/core/db");
    const c = await tenantDb(ctxOf(actor)).accountContact.findFirst({ where: { id: input.contactId, systemId: actor.systemId }, select: { id: true } });
    if (!c) throw notFound("ผู้ติดต่อ");
    const a = await learnAlias(ctxOf(actor), c.id, input.alias, "MANUAL");
    if (!a) throw failed("ชื่อสั้นเกินไป");
    return { ok: true, alias: a };
  },
});

const aliasRemove = defineOp({
  id: "reconcile.aliases.remove",
  method: "DELETE",
  path: "/reconcile/aliases/{id}",
  kind: "write",
  action: "account.reconcile",
  summary: "Forget a learned payer name.",
  label: "ลบชื่อผู้โอนที่จำไว้",
  tool: { name: "account_remove_bank_alias", skill: "account_reconcile", hint: "Use when a learned payer name is wrong. Proposed for confirmation." },
  input: z.object({}).strict(),
  test: "T63-W5",
  async handler({ actor, params }) {
    if (!(await removeAlias(ctxOf(actor), params.id ?? "", actorRefId(actor)))) throw notFound("ชื่อผู้โอน");
    return { ok: true };
  },
});

// ═══════════════ T6.4 พื้นที่นักบัญชี ═══════════════

const accountantsGet = defineOp({
  id: "accountants.list",
  method: "GET",
  path: "/accountants",
  kind: "read",
  action: "account.settings.manage",
  summary: "External accountants / accounting firms invited to this book, their accounting role and status (pending, active, revoked, expired).",
  label: "นักบัญชีของสมุด",
  tool: { name: "account_accountants", skill: "account_accountant", hint: "Use for 'who is our accountant / who can see the books'." },
  input: z.object({}).strict(),
  test: "T64-R1",
  async handler({ actor }) {
    return { accountants: await listAccountants(ctxOf(actor)) };
  },
});

const accountantInvite = defineOp({
  id: "accountants.invite",
  method: "POST",
  path: "/accountants",
  kind: "write",
  action: "account.settings.manage",
  summary: "Invite an external accountant (by Thai mobile number) to this book with an accounting role - default 'external accountant' (view everything, post/approve journal entries, close periods; no receiving/paying money, no voiding documents). No SMS or e-mail is sent: the response has the invitation link the shop sends itself. Revocable.",
  label: "เชิญนักบัญชี",
  input: z.object({ name: z.string().min(1).max(60), phone: z.string().min(9).max(20), firmName: z.string().max(120).optional(), roleKey: z.string().max(40).optional() }).strict(),
  test: "T64-W1",
  replaySecrets: ["link"], // ลิงก์เชิญเห็นครั้งเดียว — ไม่เก็บลงแถวกันซ้ำ
  async handler({ actor, input }) {
    const uid = actor.userId;
    if (!uid) throw new ApiError(403, "forbidden", "เชิญนักบัญชีได้เฉพาะเจ้าของร้าน/ผู้จัดการบนหน้าจอหรือผ่านเลขา", "Inviting needs a signed-in owner or manager.");
    const r = await inviteAccountant(ctxOf(actor), { userId: uid, membership: actor.membership }, input);
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const accountantRevoke = defineOp({
  id: "accountants.revoke",
  method: "DELETE",
  path: "/accountants/{id}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Revoke an accountant: a pending invitation is cancelled; an accepted one loses all accounting permissions (the person stays in the shop). Logged.",
  label: "ถอนสิทธิ์นักบัญชี",
  input: z.object({}).strict(),
  test: "T64-W2",
  async handler({ actor, params }) {
    const uid = actor.userId;
    if (!uid) throw new ApiError(403, "forbidden", "ถอนสิทธิ์ได้เฉพาะเจ้าของร้าน/ผู้จัดการ", "Needs a signed-in owner or manager.");
    const r = await revokeAccountant(ctxOf(actor), { userId: uid, membership: actor.membership }, params.id ?? "");
    if (!r.ok) throw failed(r.reason);
    return { ok: true };
  },
});

const reviewQueueOp = defineOp({
  id: "review.queue",
  method: "GET",
  path: "/review-queue",
  kind: "read",
  action: "account.journal.view",
  summary: "The accountant's 'to review' queue: flagged journal entries, manual journal entries not approved yet, open review notes on documents/entries/periods, and medium/high findings of the book audit. Counts are totals; at most 50 items per source are listed.",
  label: "รายการรอตรวจ",
  tool: { name: "account_review_queue", skill: "account_accountant", hint: "Use for 'what should the accountant look at'." },
  input: z.object({ withAudit: z.union([z.boolean(), z.enum(["true", "false"])]).optional().describe("Include book-audit findings (slower). Default true.") }).strict(),
  test: "T64-R2",
  async handler({ actor, input }) {
    return reviewQueue(ctxOf(actor), `/app/sys/${actor.systemId}/account`, { withAudit: input.withAudit !== false && input.withAudit !== "false" });
  },
});

const reviewAdd = defineOp({
  id: "review.add",
  method: "POST",
  path: "/review-items",
  kind: "write",
  action: "account.journal.view",
  summary: "Mark a document, journal entry or period (YYYY-MM) for review with a comment. It stays in the review queue until resolved.",
  label: "ทำเครื่องหมายรอตรวจ",
  tool: { name: "account_add_review_note", skill: "account_accountant", hint: "Use when the user or accountant wants something checked. Proposed for confirmation." },
  input: z.object({ targetType: z.enum(["DOCUMENT", "JOURNAL", "PERIOD"]), targetId: z.string().min(1).max(40), body: z.string().min(1).max(2000) }).strict(),
  test: "T64-W3",
  async handler({ actor, input }) {
    const r = await addReviewItem(ctxOf(actor), input, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const reviewResolve = defineOp({
  id: "review.resolve",
  method: "POST",
  path: "/review-items/{id}/resolve",
  kind: "write",
  action: "account.journal.view",
  summary: "Close a review note (it stays in the history with who closed it and why).",
  label: "ปิดรายการรอตรวจ",
  tool: { name: "account_resolve_review_note", skill: "account_accountant", hint: "Use when a review note was handled. Proposed for confirmation." },
  input: z.object({ note: z.string().max(500).optional() }).strict(),
  test: "T64-W4",
  async handler({ actor, input, params }) {
    const r = await resolveReviewItem(ctxOf(actor), params.id ?? "", input.note ?? null, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true };
  },
});

const signoffsGet = defineOp({
  id: "periods.signoffs",
  method: "GET",
  path: "/periods/{key}/signoffs",
  kind: "read",
  action: "account.journal.view",
  summary: "Joint period close of a month: the accountant's approval and the owner's acknowledgement (with history), next to the month-close checklist status.",
  label: "การลงนามปิดงวด",
  tool: { name: "account_period_signoffs", skill: "account_accountant", hint: "Use for 'has the accountant approved September'." },
  input: z.object({}).strict(),
  test: "T64-R3",
  async handler({ actor, params }) {
    if (!KEY.test(params.key ?? "")) throw failed("รูปแบบงวดไม่ถูกต้อง");
    return periodSignoffs(ctxOf(actor), params.key!);
  },
});

const signoffPost = defineOp({
  id: "periods.signoff",
  method: "POST",
  path: "/periods/{key}/signoff",
  kind: "write",
  action: "account.period.close",
  summary: "Sign off a month: role ACCOUNTANT = the accountant approves the month's books; role OWNER = the owner acknowledges after the accountant (owner only). This does not close the period and files nothing.",
  label: "ลงนามปิดงวด",
  tool: { name: "account_signoff_period", skill: "account_accountant", hint: "Use when the accountant approves or the owner acknowledges a month. Proposed for confirmation." },
  input: z.object({ role: z.enum(["ACCOUNTANT", "OWNER"]), note: z.string().max(500).optional() }).strict(),
  test: "T64-W5",
  async handler({ actor, input, params }) {
    // audit 1214 A2 (ข้อ 4) ▸ ผู้ลงนาม = คนจริงเบื้องหลัง (คีย์ = ผู้ออกคีย์ · ยืนยันข้อเสนอ AI = คนกด) ไม่ใช่ id ของคีย์ ·
    //   บทบาท OWNER ผ่านคีย์ได้เฉพาะเมื่อคนนั้นเป็นเจ้าของร้านตอนนี้ (membership ของคีย์เป็น STAFF เสมอ) · คีย์รุ่นเดิมไม่รู้ผู้ออก = ลงนามไม่ได้ ◂
    // audit 1214 RV3 (S6) ▸ การรับทราบของเจ้าของ (OWNER) = คนที่ลงชื่อเข้าใช้หน้าจอ หรือคนกดยืนยันข้อเสนอผู้ช่วย AI เท่านั้น — คีย์ API ถือได้หลายคน
    //   (ผู้ถือคีย์ ≠ ผู้ออกคีย์) ⇒ ไม่รับบทบาท OWNER จากคีย์ · การอนุมัติของนักบัญชี (ACCOUNTANT) ผ่านคีย์ได้ตามเดิม ◂
    if (input.role === "OWNER" && actor.kind === "apikey") throw failed("การรับทราบการปิดงวดของเจ้าของร้านต้องทำจากหน้าจอ (ลงชื่อเข้าใช้) หรือยืนยันข้อเสนอของผู้ช่วย — คีย์ API ใช้ได้เฉพาะการอนุมัติของนักบัญชี");
    const uid = actorHumanId(actor);
    if (!uid) throw failed("ต้องมีผู้ใช้ที่ลงนาม — คีย์นี้ไม่ระบุผู้ออกคีย์ ให้เจ้าของร้านออกคีย์ใหม่ หรือลงนามจากหน้าจอ");
    const isOwner = await isTenantOwner(actor.tenantId, uid);
    const r = await signoffPeriod(ctxOf(actor), params.key ?? "", input.role, { userId: uid, isOwner }, input.note ?? null);
    if (!r.ok) throw failed(r.reason);
    return periodSignoffs(ctxOf(actor), params.key!);
  },
});

const signoffRevoke = defineOp({
  id: "periods.signoff-revoke",
  method: "POST",
  path: "/periods/{key}/signoff/revoke",
  kind: "write",
  action: "account.period.close",
  summary: "Withdraw a sign-off with a reason (withdrawing the accountant's approval also withdraws the owner's acknowledgement). History is kept.",
  label: "ถอนการลงนามปิดงวด",
  tool: { name: "account_revoke_period_signoff", skill: "account_accountant", hint: "Use when a signed-off month must be corrected. Proposed for confirmation." },
  input: z.object({ role: z.enum(["ACCOUNTANT", "OWNER"]), reason: z.string().min(1).max(300) }).strict(),
  test: "T64-W6",
  async handler({ actor, input, params }) {
    const r = await revokeSignoff(ctxOf(actor), params.key ?? "", input.role, actorHumanId(actor) ?? actorRefId(actor), input.reason); // audit 1214 A2 ▸ ผู้ถอน = คนจริง (คีย์รุ่นเดิมไม่รู้ผู้ออก = id คีย์ตามเดิม) ◂
    if (!r.ok) throw failed(r.reason);
    return periodSignoffs(ctxOf(actor), params.key!);
  },
});

const closingPack = defineOp({
  id: "periods.closing-pack",
  method: "GET",
  path: "/periods/{key}/closing-pack",
  kind: "read",
  action: "account.report.view",
  summary: "Closing pack of a month as a ZIP (base64): trial balance, general ledger, journal book, receivable/payable subsidiary ledgers, PP30 draft, purchase tax report and the attachments list - every statement labelled as a draft.",
  label: "ชุดปิดบัญชี",
  input: z.object({}).strict(),
  test: "T64-R4",
  async handler({ actor, params }) {
    if (!KEY.test(params.key ?? "")) throw failed("รูปแบบงวดไม่ถูกต้อง");
    // audit 1214 S2-A (R2 กลาง 20) ▸ ชุดปิดบัญชีมีร่าง ภ.พ.30 + รายงานภาษีซื้อ ⇒ ต้องดูภาษีได้ด้วย (เท่าหน้าจอ) ◂
    if (!actorCan(actor, "account.tax.view")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "The closing pack contains the VAT return draft: the caller also needs account.tax.view.", "ต้องการสิทธิ์ account.tax.view");
    const p = await buildClosingPack(ctxOf(actor), params.key!, { showPayroll: actorCanSeePayroll(actor) }); // audit 1214 A2 (มติข้อ 12) ◂
    return { filename: p.filename, files: p.files, bytes: p.zip.length, zipBase64: p.zip.toString("base64") };
  },
});

// ═══════════════ T6.8 ภาพรวมการเชื่อม ═══════════════

const integrationsOp = defineOp({
  id: "integrations.overview",
  method: "GET",
  path: "/integrations/overview",
  kind: "read",
  action: "account.report.view",
  summary: "How this book is linked to POS, dorm/hotel, members, HR and inventory: connected or not, last journal entry posted from each, entries in the last 30 days, items still to post where a reader exists (POS bills), and where to fix it.",
  label: "ภาพรวมการเชื่อมระบบ",
  tool: { name: "account_integration_overview", skill: "account_settings", hint: "Use for 'is POS posting to the books' or 'what is linked'." },
  input: z.object({}).strict(),
  test: "T68-R1",
  async handler({ actor }) {
    return { systems: await integrationOverview(ctxOf(actor), `/app/sys/${actor.systemId}/account`) };
  },
});

// ═══════════════ T6.9 ตลาดออนไลน์ ═══════════════

const mktMappings = defineOp({
  id: "marketplace.mappings",
  method: "GET",
  path: "/marketplace/mappings",
  kind: "read",
  action: "account.import",
  summary: "Column mappings of marketplace settlement files per platform (Shopee, Lazada, TikTok Shop, other), the bank account receiving payouts and whether the platform's tax invoice for its fees was received. No platform preset is verified yet (no real sample file); API connections are not available.",
  label: "การจับคอลัมน์ไฟล์แพลตฟอร์ม",
  tool: { name: "account_marketplace_mappings", skill: "account_marketplace", hint: "Use before importing a Shopee/Lazada/TikTok report." },
  input: z.object({}).strict(),
  test: "T69-R1",
  async handler({ actor }) {
    const out = [];
    for (const p of PLATFORMS) out.push({ platform: p, label: PLATFORM_LABEL[p], mapping: await loadMapping(ctxOf(actor), p), presetVerified: !!VERIFIED_PRESETS[p] });
    return { platforms: out, fields: MKT_FIELDS, api: { available: MARKETPLACE_API_PROVIDERS.length > 0 } };
  },
});

const mktMappingPut = defineOp({
  id: "marketplace.mapping.update",
  method: "PUT",
  path: "/marketplace/mappings/{platform}",
  kind: "write",
  action: "account.import",
  summary: "Save the column mapping of a platform's settlement file (exact header text per field: orderId and sale required), the bank account that receives payouts, and the fee tax-invoice status (RECEIVED = input VAT on fees is posted).",
  label: "บันทึกการจับคอลัมน์ไฟล์แพลตฟอร์ม",
  tool: { name: "account_update_marketplace_mapping", skill: "account_marketplace", hint: "Use after reading the header row of the user's settlement file. Proposed for confirmation." },
  input: z.object({ columns: z.partialRecord(z.enum(MKT_FIELDS), z.string().max(80)), bankFinanceId: z.string().max(40).nullable().optional(), feeTaxInvoice: z.enum(["RECEIVED", "PENDING", "NONE"]).optional() }).strict(),
  test: "T69-W1",
  async handler({ actor, input, params }) {
    const p = platformIn.safeParse(params.platform);
    if (!p.success) throw failed("แพลตฟอร์มไม่ถูกต้อง");
    const r = await saveMktMapping(ctxOf(actor), p.data, input, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true, mapping: await loadMapping(ctxOf(actor), p.data) };
  },
});

const mktPreview = defineOp({
  id: "marketplace.preview",
  method: "POST",
  path: "/marketplace/{platform}/preview",
  kind: "read",
  action: "account.import",
  summary: "Read a settlement file with the saved mapping: first 20 rows, new vs already imported orders, totals (sales, seller/platform vouchers, output VAT, fees, shipping, payout, difference, claimable input VAT) and the warnings. Nothing is saved.",
  label: "ตรวจไฟล์ยอดขายแพลตฟอร์ม",
  tool: { name: "account_preview_marketplace_file", skill: "account_marketplace", hint: "Use first when the user sends a marketplace report file." },
  input: z.object({ text: csvText }).strict(),
  test: "T69-R2",
  async handler({ actor, input, params }) {
    const p = platformIn.safeParse(params.platform);
    if (!p.success) throw failed("แพลตฟอร์มไม่ถูกต้อง");
    const r = await previewSettlement(ctxOf(actor), p.data, input.text);
    if ("ok" in r) throw failed(r.reason);
    return r;
  },
});

const mktImport = defineOp({
  id: "marketplace.import",
  method: "POST",
  path: "/marketplace/{platform}/imports",
  kind: "write",
  action: "account.import",
  summary: "Import a settlement file as a DRAFT (no posting yet). Orders already imported for the platform are skipped; the same file twice is refused.",
  label: "นำเข้าไฟล์ยอดขายแพลตฟอร์ม",
  tool: { name: "account_import_marketplace_file", skill: "account_marketplace", hint: "Use after the preview looked right. Proposed for confirmation." },
  input: z.object({ fileName: z.string().min(1).max(200), text: csvText }).strict(),
  test: "T69-W2",
  async handler({ actor, input, params }) {
    const p = platformIn.safeParse(params.platform);
    if (!p.success) throw failed("แพลตฟอร์มไม่ถูกต้อง");
    const r = await importSettlement(ctxOf(actor), p.data as Platform, input, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return r;
  },
});

const mktImports = defineOp({
  id: "marketplace.imports",
  method: "GET",
  path: "/marketplace/imports",
  kind: "read",
  action: "account.import",
  summary: "Marketplace file imports of the book (draft / posted / voided) with totals.",
  label: "รายการนำเข้าแพลตฟอร์ม",
  tool: { name: "account_marketplace_imports", skill: "account_marketplace", hint: "Use for 'which Shopee reports are posted'." },
  input: z.object({}).strict(),
  test: "T69-R3",
  async handler({ actor }) {
    return { imports: await listImports(ctxOf(actor)) };
  },
});

const mktFeeInvoice = defineOp({
  id: "marketplace.fee-invoice",
  method: "PUT",
  path: "/marketplace/imports/{id}/fee-invoice",
  kind: "write",
  action: "account.import",
  summary: "Set whether the platform's tax invoice for the fees of this draft import was received (RECEIVED = input VAT is posted; otherwise the fees are expensed in full).",
  label: "สถานะใบกำกับค่าธรรมเนียมแพลตฟอร์ม",
  tool: { name: "account_set_marketplace_fee_invoice", skill: "account_marketplace", hint: "Use when the platform's fee tax invoice arrived. Proposed for confirmation." },
  input: z.object({ status: z.enum(["RECEIVED", "PENDING", "NONE"]) }).strict(),
  test: "T69-W3",
  async handler({ actor, input, params }) {
    const r = await setImportFeeInvoice(ctxOf(actor), params.id ?? "", input.status, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true };
  },
});

const mktPost = defineOp({
  id: "marketplace.post",
  method: "POST",
  path: "/marketplace/imports/{id}/post",
  kind: "write",
  action: "account.import",
  summary: "Post a draft import as ONE journal entry: Dr platform clearing (full sales less seller vouchers) / Cr sales revenue + output VAT; Dr platform fees and shipping (+ input VAT only when the fee tax invoice was received) / Cr clearing; Dr bank / Cr clearing for the payout (when a payout bank account is set). A payout difference stays in clearing and must be acknowledged (MKT_PAYOUT_DIFFERENCE).",
  label: "ลงบัญชีการนำเข้าแพลตฟอร์ม",
  tool: { name: "account_post_marketplace_import", skill: "account_marketplace", hint: "Use after the user checked the draft totals. Proposed for confirmation." },
  input: z.object({ date: z.string().regex(YMD).optional().describe("Posting date. Default: the latest order date in the file."), acknowledge: ackIn }).strict(),
  test: "T69-W4",
  async handler({ actor, input, params }) {
    if (!actorCan(actor, "account.reconcile")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Posting a marketplace import writes the journal: the key also needs account.reconcile.", "ต้องการสิทธิ์ account.reconcile"); // audit 1214 รอบ 2 (S-L7) ◂
    const r = await postImport(ctxOf(actor), params.id ?? "", { date: input.date ? new Date(`${input.date}T12:00:00+07:00`) : null, acknowledge: input.acknowledge }, actorRefId(actor));
    if (!r.ok) {
      if (r.warnings?.length) throw legalAckApiError(r.warnings);
      throw failed(r.reason);
    }
    return r;
  },
});

const mktVoid = defineOp({
  id: "marketplace.void",
  method: "POST",
  path: "/marketplace/imports/{id}/void",
  kind: "write",
  action: "account.import",
  summary: "Void an import: a draft is discarded; a posted one is reversed (nothing deleted from the journal) and its orders can be imported again.",
  label: "ยกเลิกการนำเข้าแพลตฟอร์ม",
  tool: { name: "account_void_marketplace_import", skill: "account_marketplace", hint: "Use only when the wrong file was imported. Destructive.", risk: "DESTRUCTIVE" },
  input: z.object({ reason: z.string().min(1).max(300) }).strict(),
  test: "T69-W5",
  async handler({ actor, input, params }) {
    if (!actorCan(actor, "account.reconcile")) throw new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Voiding a posted marketplace import reverses journal entries: the key also needs account.reconcile.", "ต้องการสิทธิ์ account.reconcile"); // audit 1214 รอบ 2 (S-L7) ◂
    const r = await voidImport(ctxOf(actor), params.id ?? "", input.reason, actorRefId(actor));
    if (!r.ok) throw failed(r.reason);
    return { ok: true };
  },
});

export const T6B_OPS: ApiOp[] = [
  docSendGet, docSendPreview, docSend, contactOptOut, remindersGet, remindersPut, collectionsDue,
  bankFormats, bankMappingGet, bankMappingPut, smartMatchOp, acceptOp, aliasesGet, aliasAdd, aliasRemove,
  accountantsGet, accountantInvite, accountantRevoke, reviewQueueOp, reviewAdd, reviewResolve, signoffsGet, signoffPost, signoffRevoke, closingPack,
  integrationsOp,
  mktMappings, mktMappingPut, mktPreview, mktImport, mktImports, mktFeeInvoice, mktPost, mktVoid,
];
