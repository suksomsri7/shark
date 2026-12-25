// app-access.ts — op ของบัญชีที่เรียกผ่านประตูแอป `/api/mobile/v1/account/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// สิทธิ์แยกฝั่งรายรับ/รายจ่ายของเอกสารใบเดียว = `side-guard.ts` (ห่อ op ไว้แล้วในทะเบียน) · ที่นี่จำกัดต่อให้เหลือชนิดเอกสารที่มีหน้าฟอร์ม V2 บนเว็บ
//   (ชนิดอื่น เช่น ใบเบิกสินค้า · ใบปรับต้นทุน · 50 ทวิ ใช้สิทธิ์ของหน้าตัวเอง ไม่ใช่ account.doc.view · เอกสารกลุ่มมีปุ่มของตัวเอง)
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session บัญชี) — ประตูตอบ 404

import { ApiError } from "@/lib/api/respond";
import type { AppAccessTable, AppGuard } from "@/lib/api/app-access";
import { editorDefOf } from "../doc-editor-config";
import { isGroupDocType } from "../group";
import { checkContactDuplicates, contactDuplicateBlocks, getContact, getDocRef } from "../service";

const SMOKE_TEST = "op ทดสอบการเชื่อมต่อของคีย์ API — ไม่มีปุ่มเว็บ";

const hasForm = (docType: string) => !!editorDefOf(docType);

function badType(): ApiError {
  return new ApiError(422, "validation", "ระบุชนิดเอกสารที่เปิดจากแอปได้", "Send a document type that has a form in the app.", undefined, [{ path: "type", message: "ต้องเป็นชนิดเอกสารที่มีหน้าฟอร์ม" }]);
}

/** เว็บแยกหน้ารายการต่อชนิด ⇒ ต้องบอกชนิด */
const listedType: AppGuard = ({ input }) => {
  const types = String(input.type ?? "").split(",").map((t) => t.trim()).filter(Boolean);
  if (types.length === 0 || !types.every(hasForm)) throw badType();
};

const formType: AppGuard = ({ input }) => {
  const type = String(input.type ?? "");
  if (!hasForm(type) || isGroupDocType(type)) throw badType();
};

const notFound = () => new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");

const formDocument: AppGuard = async ({ actor, params }) => {
  const doc = await getDocRef(actor.tenantId, actor.systemId, params.id ?? "");
  if (!doc || !hasForm(doc.docType)) throw notFound();
};

/** ใบวางบิล/ใบรวมจ่าย = เอกสารกลุ่ม (ยกเลิกแล้วกระทบใบลูก) — ยังไม่ได้เทียบกับปุ่มเว็บ */
const singleDocument: AppGuard = async ({ actor, params }) => {
  const doc = await getDocRef(actor.tenantId, actor.systemId, params.id ?? "");
  if (!doc || !hasForm(doc.docType) || isGroupDocType(doc.docType)) throw notFound();
};

const DUP_WHY = { taxId: "เลขประจำตัวผู้เสียภาษีและสาขา", phone: "เบอร์โทร", name: "ชื่อ" } as const;

/**
 * นโยบายผู้ติดต่อซ้ำของสมุด (§9.3) เหมือน `saveContactAction`: ซ้ำแล้วห้าม = 409 · ตอนแก้ ตรวจค่าหลังแก้ทั้งใบ (เว็บส่งทั้งฟอร์ม)
 * นโยบาย "เตือน": เว็บถามยืนยัน แต่ op ไม่มีช่องยืนยัน ⇒ ผ่าน (`contacts.create` แนบ `warnings`)
 */
const contactDuplicatePolicy: AppGuard = async ({ actor, params, input }) => {
  const current = params.id ? await getContact(actor.tenantId, actor.systemId, params.id) : null;
  if (params.id && !current) return; // op ตอบ 404 เอง
  const pick = (k: "taxId" | "branchCode" | "phone" | "name") => (input[k] !== undefined ? (input[k] as string | null) : current?.[k]);
  const hit = contactDuplicateBlocks(
    await checkContactDuplicates(actor.tenantId, actor.systemId, { taxId: pick("taxId"), branchCode: pick("branchCode"), phone: pick("phone"), name: pick("name"), excludeId: current?.id ?? null }),
  );
  if (hit) {
    throw new ApiError(409, "duplicate", `${DUP_WHY[hit.reason]}นี้ซ้ำกับผู้ติดต่อ ${hit.name}${hit.code ? ` (${hit.code})` : ""} — เปิดรายเดิมแทนการบันทึกซ้ำ`, "This contact duplicates an existing one and the book does not allow it.", hit.id);
  }
};

export const ACCOUNT_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/account/access.ts:40 accountCan" },
    "documents.list": { input: "contactId from page pageSize q refId refType sort status tab to type", web: "app/app/sys/[id]/account/docs/[docType]/page.tsx:230 account.doc.view", guard: listedType },
    "documents.get": { input: "", web: "components/account-v2/DocDetailPage.tsx:1215 getDocDetailData", guard: formDocument },
    "documents.create": { input: "adjustReason adjustReasonCode childIds contactId discountSatang dueDate issueDate lines note refId refType sourceDocId tags type validUntil vatMode vatPurchaseMode vatTiming", web: "lib/modules/account/editor-actions.ts:146 saveDraftAction", fields: { sourceDocId: [], refType: [], refId: [], childIds: [] }, guard: formType },
    "documents.void": { input: "acknowledge reason", web: "lib/modules/account/actions.ts:342 voidDocumentAction", guard: singleDocument },
    "contacts.list": { input: "group legalType page pageSize q", web: "app/app/sys/[id]/account/contacts/page.tsx:24 loadAccountSystem", can: ["account.contact.view"] },
    "contacts.get": { input: "", web: "app/app/sys/[id]/account/contacts/[contactId]/page.tsx:12 loadAccountSystem" },
    "contacts.create": { input: "address branchCode branchName code contactPerson creditTermDays email groupIds kind legalType lineId name note phone taxId taxIdCountry website whtAgent whtRecipient", web: "lib/modules/account/actions.ts:469 saveContactAction", precondition: contactDuplicatePolicy },
    "contacts.update": { input: "address branchCode branchName code contactPerson creditTermDays email groupIds kind legalType lineId name note phone taxId taxIdCountry website whtAgent whtRecipient", web: "lib/modules/account/actions.ts:469 saveContactAction", precondition: contactDuplicatePolicy },
    "contacts.archive": { input: "", web: "lib/modules/account/actions.ts:687 archiveContactAction" },
  },
  closed: {
    "echo-by-id": SMOKE_TEST,
    "echo": SMOKE_TEST,
    "danger-echo": SMOKE_TEST,
    "goods-receipts.issue": "M2: op ตรวจ account.expense.issue แต่เว็บบังคับ account.expense.approve",
  },
  undecided: [
    "documents.legal-warnings", "documents.wht-context", "documents.deposit-settlement", "documents.attachments", "documents.parse",
    "tags.list", "favorites.list", "recurring.list", "recurring.runs", "dashboard.get", "dashboard.series", "overview.get", "documents.update",
    "documents.delete", "documents.issue", "documents.convert", "documents.respond", "documents.approve", "documents.reject", "documents.release-vat",
    "documents.replace-tax-invoice", "documents.receive", "documents.input-vat-not-claimable", "documents.deposits", "documents.set-deposits",
    "documents.public-link", "documents.public-link.revoke", "documents.set-tags", "documents.add-attachment", "documents.delete-attachment",
    "documents.remind", "favorites.save", "recurring.create", "recurring.update", "recurring.set-active", "recurring.delete", "recurring.run",
    "payments.record", "payments.list", "payments.void", "documents.refund-deposit", "documents.forfeit-deposit", "payment-requests.create",
    "payment-requests.confirm", "payment-requests.cancel", "documents.group-candidates", "payments.record-group", "payments.void-group",
    "contacts.documents", "contact-groups.list", "contacts.merge-candidates", "contacts.link-suggestions", "contacts.lookup-tax-id",
    "contacts.restore", "contacts.merge", "contacts.dismiss-merge", "contacts.link", "contact-groups.create", "contact-groups.add-members",
    "contact-groups.remove-member", "products.list", "products.get", "products.movements", "products.bundle", "products.opening-lots",
    "units.list", "categories.list", "warehouses.list", "products.create", "products.update", "products.archive", "products.set-bundle",
    "products.add-opening-lot", "products.link-inventory", "products.unlink-inventory", "units.create", "units.update", "units.archive",
    "categories.create", "categories.update", "categories.archive", "stock-documents.create", "stock-documents.approve", "finance-accounts.list",
    "finance-accounts.get", "finance-accounts.statement", "finance.overview", "finance.calendar", "petty-cash.list", "payment-requests.list",
    "reconcile.channels", "reconcile.get", "cheques.list", "cheques.get", "wht.list", "wht.cert", "wht.pnd", "wht.credits", "wht.filings",
    "wht.pnd1k", "wht.filing-state", "wht.credits-owed", "finance-accounts.create", "finance-accounts.update", "finance-accounts.archive",
    "finance-accounts.add-opening", "finance.transfer", "petty-cash.top-up", "petty-cash.reimburse", "cheques.create", "cheques.deposit",
    "cheques.clear", "cheques.bounce", "cheques.void", "wht.issue-cert", "wht.mark-filed", "wht.unmark-filed", "wht.replace-cert", "wht.additional-filing",
    "wht.mark-received", "wht.unmark-received", "chart.list", "chart.get", "mappings.list", "doc-type-accounts.list", "journal.list",
    "journal.get", "reports.general-ledger", "reports.journal-book", "reports.subsidiary-ledger", "reports.trial-balance", "reports.profit-loss",
    "reports.balance-sheet", "reports.cash-flow", "reports.vat-pp30", "reports.aging", "reports.parked-vat", "reports.pending-input-vat",
    "reports.purchase-tax", "periods.list", "periods.checklist", "periods.filed-differences", "reports.revenue-without-vat", "assets.list",
    "assets.get", "assets.depreciation-preview", "journal.create", "journal.approve", "journal.reverse", "journal.flag", "chart.create",
    "chart.update", "chart.set-active", "mappings.set", "doc-type-accounts.set", "periods.close", "periods.reopen", "periods.vat-filed",
    "periods.vat-additional", "periods.vat-credit-carry", "periods.vat-unfiled", "assets.register", "assets.set-tax-class", "assets.depreciation-run",
    "assets.dispose", "audit.list", "settings.tax.deadlines", "settings.get", "settings.policy", "settings.documents", "settings.tax",
    "links.list", "files.list", "inbox.get", "help.glossary", "reconcile.preview-statement", "reconcile.import-statement", "reconcile.auto-match",
    "reconcile.match", "reconcile.unmatch", "reconcile.skip", "reconcile.create-entry", "reconcile.confirm", "reconcile.reopen", "files.update",
    "files.bulk", "inbox.ingest", "inbox.read", "inbox.create-expense", "import.preview", "import.run", "import.template", "reports.email",
    "settings.update", "settings.documents.update", "settings.documents.next-no", "settings.tags.create", "settings.policy.update",
    "settings.tax.update", "settings.vat-rounding.update", "settings.permissions.get", "settings.permissions.add-role", "settings.permissions.save-role",
    "settings.permissions.assign", "settings.permissions.set-cap", "settings.permissions.revoke", "links.connect", "links.update", "links.disconnect",
    "api-keys.list", "webhooks.list", "webhooks.create", "webhooks.update", "webhooks.delete", "webhooks.test", "webhooks.deliveries",
    "audit.changes", "books.retention", "settings.compliance", "settings.compliance.update", "pos.unposted-bills", "pos.daily-reconciliation",
    "pos.shift-variances", "pos.shift-variances.post", "stock.issue-reasons", "dorm.deposit-check", "points.outstanding", "reports.equity",
    "stock.goods-report", "stock.waste-log", "stock.waste-evidence", "stock.deemed-sales", "deferrals.list", "deferrals.create", "deferrals.recognize",
    "deferrals.cancel", "products.deposit-kind", "documents.discount-funder", "branches.list", "branches.update", "documents.branch",
    "reports.branch-tax", "reports.cash-book", "tax.vat-threshold", "reports.tax-add-back", "chart.set-tax-add-back", "tax.checks",
    "documents.stamp-duty-ref", "bad-debt.summary", "bad-debt.write-off", "bad-debt.allowance", "bad-debt.recover", "bad-debt.recovery-void",
    "settings.statement-meeting", "etax.settings", "etax.settings.update", "etax.document", "etax.send", "etax.stamped", "etax.file",
    "documents.currency", "fx.settings", "fx.settings.update", "fx.open-items", "fx.revaluation", "print.templates", "print.templates.update",
    "documents.print-template", "print.images.update", "approval.settings", "approval.settings.update", "documents.approval", "documents.approval.decide",
    "documents.approval.submit", "approval.pending", "dimensions.list", "dimensions.update", "documents.dimensions", "reports.profit-loss-by-dimension",
    "purchase-orders.receipt-status", "goods-receipts.create", "goods-receipts.void", "goods-receipts.to-purchase", "goods-receipts.settings",
    "goods-receipts.settings.update", "settings.assistant-limits", "settings.assistant-limits.update", "legal.lookup", "legal.warnings",
    "audit.run", "audit.findings", "audit.dismiss", "audit.reopen", "audit.propose-fix", "month-close.status", "month-close.prepare",
    "assistant.daily-digest", "inbox.draft-expenses", "assistant.sales-draft", "assistant.collections", "documents.collection-hold",
    "documents.collection-hold.clear", "documents.send-status", "documents.send-preview", "documents.send", "contacts.reminder-opt-out",
    "reminders.settings", "reminders.settings.update", "collections.due", "reconcile.bank-formats", "reconcile.statement-mapping", "reconcile.statement-mapping.update",
    "reconcile.smart-match", "reconcile.accept-proposal", "reconcile.aliases", "reconcile.aliases.add", "reconcile.aliases.remove",
    "accountants.list", "accountants.invite", "accountants.revoke", "review.queue", "review.add", "review.resolve", "periods.signoffs",
    "periods.signoff", "periods.signoff-revoke", "periods.closing-pack", "integrations.overview", "marketplace.mappings", "marketplace.mapping.update",
    "marketplace.preview", "marketplace.import", "marketplace.imports", "marketplace.fee-invoice", "marketplace.post", "marketplace.void",
    "reports.dbd-export", "reports.dbd-mapping", "reports.dbd-mapping.update", "payment-files.templates", "payment-files.templates.update",
    "contacts.payee-bank", "payment-files.preview", "payment-files.prepare", "payment-files.list", "payment-files.content", "payment-files.mark-sent",
    "payment-files.void", "postings.list", "postings.retry", "postings.acknowledge", "documents.pdf", "documents.pdf.original", "documents.print-link",
  ],
};
