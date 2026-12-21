// gen-account-api-docs.mts — สร้าง `docs/api/ACCOUNT-API.md` จากทะเบียน op + OpenAPI (WO A4)
//
// รัน:  pnpm exec tsx scripts/gen-account-api-docs.mts          → เขียนไฟล์
//       pnpm exec tsx scripts/gen-account-api-docs.mts --check  → exit 0 ถ้าไฟล์ตรง · 1 ถ้าเก่า
//
// 🔴 คู่มือเล่มนี้ "ห้ามเขียนมือ": ทุกบรรทัดของ endpoint มาจากทะเบียนเดียวกับที่ REST ใช้จริง
//    ⇒ เอกสารโกหกไม่ได้ (fitness F13.2 เฝ้าอยู่: ไฟล์ต่างจาก generator เมื่อไร = แดง)
// ไม่แตะ DB · ไม่ต่อเน็ต · ผลลัพธ์เท่ากันทุกครั้ง (ฟังก์ชัน renderDocs บริสุทธิ์ · fitness import ไปใช้ตรง ๆ)
//
// ภาษา: อังกฤษเป็นหลัก (เจ้าของเคาะ — ผู้เชื่อมต่อ/agent ส่วนใหญ่อ่านอังกฤษ)
//       ท้ายเล่มมี glossary ไทย↔อังกฤษ ไว้ให้คนไทยเทียบศัพท์บัญชีกับชื่อ field

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { API_V1_RATE_LIMIT } from "@/lib/api-keys/route-auth";
import { API_SCOPE_BUNDLES, DEFAULT_BUNDLE_ID, DEFAULT_KEY_TTL_DAYS } from "@/lib/api-keys/scopes";
import { buildOpenApi, type JsonSchema, type OpenApiOperation } from "@/lib/modules/account/api/openapi";
import type { ApiOp, ApiOpKind } from "@/lib/modules/account/api/op";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { API_ERROR_CODES, type ApiErrorCode } from "@/lib/modules/account/api/respond";
import { WEBHOOK_EVENTS } from "@/lib/webhooks/labels";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const DOC_PATH = resolve(ROOT, "docs/api/ACCOUNT-API.md");
/** Reference table for the Claude skill (WO F2) — same registry, short form, no prose. */
const SKILL_ENDPOINTS_PATH = resolve(ROOT, ".claude/skills/shark-account-api/references/endpoints.md");
const BASE_URL = "https://shark.in.th/api/v1/account";
/** ทางเดินของ AI ภายนอก (สกิล + tool) — คนละ prefix กับ REST บัญชี */
const AI_BASE_URL = "https://shark.in.th/api/v1/ai";

// ── ตารางรหัสข้อผิดพลาด ───────────────────────────────────────────────────
// `Record<ApiErrorCode, ...>` โดยตั้งใจ: เพิ่มรหัสใน respond.ts แล้วลืมอธิบายที่นี่ = typecheck แดง
type CodeDoc = { status: number; meaning: string; action: string };
const ERROR_CODE_DOCS: Record<ApiErrorCode, CodeDoc> = {
  unauthorized: {
    status: 401,
    meaning: "No `Authorization: Bearer` header, or the key is unknown or revoked.",
    action: "Check the header spelling and that the key was not revoked in the accounting settings.",
  },
  key_expired: {
    status: 401,
    meaning: "The key was valid but its expiry date has passed.",
    action: "Rotate the key in the accounting settings; the old key stops working immediately.",
  },
  system_required: {
    status: 400,
    meaning: "The key is not bound to one accounting book and no `X-Shark-System` header was sent.",
    action: "Send `X-Shark-System: <book id>`, or use a key that is bound to a single book.",
  },
  system_mismatch: {
    status: 403,
    meaning: "`X-Shark-System` points at a different book than the key is bound to, or at a system that is not an accounting book of this shop.",
    action: "Drop the header, or send the id the key is bound to.",
  },
  scope_missing: {
    status: 403,
    meaning: "The key does not hold the scope this operation needs.",
    action: "Read `hint` for the exact scope name, then add it to the key (or pick a wider bundle) and retry.",
  },
  invalid_json: {
    status: 400,
    meaning: "The request body is not parseable JSON.",
    action: "Send valid JSON and `Content-Type: application/json`.",
  },
  validation: {
    status: 422,
    meaning: "The payload did not match the schema. `details[]` lists every offending field.",
    action: "Fix the fields in `details[]`. Unknown fields are rejected on purpose, so check spelling too.",
  },
  idempotency_required: {
    status: 400,
    meaning: "A write was sent without the `Idempotency-Key` header.",
    action: "Generate one key per logical attempt (a UUID is fine) and send it.",
  },
  idempotency_conflict: {
    status: 409,
    meaning: "The same `Idempotency-Key` was reused with a different body.",
    action: "Use a fresh key for a different request; reuse the old key only to retry the identical one.",
  },
  idempotency_in_progress: {
    status: 409,
    meaning: "A request with this key is still running.",
    action: "Wait a moment and retry with the same key; you will get the original response.",
  },
  idempotency_outcome_unknown: {
    status: 409,
    meaning: "A temporary database or network failure hit the request after it had started, so it is unknown whether it took effect. The key is kept in this state until it expires (24 h); retries with the same key return this answer and never run the request again.",
    action: "Check whether the record exists (read or list it). If it does not, send the request again with a NEW `Idempotency-Key`; never reuse this key for a retry.",
  },
  human_confirmation_required: { status: 403, meaning: "HR module only. This API never returns this code.", action: "Nothing to do here." },
  person_required: { status: 403, meaning: "HR module only. This API never returns this code.", action: "Nothing to do here." },
  legal_ack_required: {
    status: 409,
    meaning: "The action has legal warnings (Thai tax or consumer rules) that a person must read and accept first. Nothing was written. `error.warnings[]` lists each warning: `code`, `messageTh`, `citation`, `tag` (V, V2, S or U confidence) and `checkedAt`. Warnings are system defaults based on research, not legal advice.",
    action: "Show the warnings to the user. If they accept, resend the same request with `acknowledge` listing the warning codes (the same `Idempotency-Key` is fine). Who accepted is recorded in the audit log.",
  },
  confirm_required: {
    status: 409,
    meaning: "A danger operation was called without `confirm: true`.",
    action: "Ask a human first, then resend with `confirm: true` and a `reason`.",
  },
  customer_session_required: {
    status: 401,
    meaning: "The operation belongs to the customer themself (the member self-service lane) and needs a customer session, not a shop API key.",
    action: "Nothing an API key can do here: no scope opens this lane. Use the shop-facing operation instead.",
  },
  customer_scope: {
    status: 403,
    meaning: "A customer session (member self-service) called an operation that belongs to the shop. Member module only.",
    action: "Nothing to do here; a shop API key never gets this code.",
  },
  not_found: {
    status: 404,
    meaning: "No such operation, or the record does not exist inside this accounting book.",
    action: "Check the path against this document and that the id belongs to the same book.",
  },
  method_not_allowed: {
    status: 405,
    meaning: "The path exists but not with this HTTP method. The `Allow` header lists what works.",
    action: "Use one of the methods in `Allow`.",
  },
  rate_limited: {
    status: 429,
    meaning: "Too many calls for this key: 300 reads, 60 writes or 30 reports per minute.",
    action: "Wait `Retry-After` seconds and retry; watch `X-RateLimit-Remaining` to slow down before you hit it.",
  },
  period_locked: {
    status: 409,
    meaning: "The accounting period of that date is closed or locked.",
    action: "Post to an open period, or ask the accountant to reopen the period.",
  },
  state_conflict: {
    status: 409,
    meaning: "The record is not in a state that allows this (for example issuing a document that is already issued).",
    action: "Read the current state first, then choose the operation that fits it.",
  },
  duplicate: {
    status: 409,
    meaning: "A conflicting record already exists (duplicate number, code or link).",
    action: "Reuse the existing record, or send a different unique value.",
  },
  forbidden: {
    status: 403,
    meaning: "The operation is refused by a business rule, not by the scope check.",
    action: "Read `message_en`; this usually needs a settings change by the shop owner.",
  },
  unprocessable: {
    status: 422,
    meaning: "The request was understood but cannot be completed as asked.",
    action: "Read `message_en` and `message_th`; the Thai message is safe to show to the shop owner.",
  },
  upstream_unavailable: {
    status: 503,
    meaning: "An external service this operation depends on (for example the DBD company registry lookup) is not configured or not reachable right now.",
    action: "Retry later, or ask the shop owner to finish configuring the integration; this is not caused by the request itself.",
  },
};

// ── glossary ไทย ↔ อังกฤษ ─────────────────────────────────────────────────
const GLOSSARY: [string, string, string][] = [
  ["สมุดบัญชี", "accounting book (AppSystem of type ACCOUNT)", "`X-Shark-System` / `systemId`"],
  ["ใบเสนอราคา", "quotation", "`QUOTATION`"],
  ["ใบแจ้งหนี้", "invoice", "`INVOICE`"],
  ["ใบเสร็จรับเงิน", "receipt", "`RECEIPT`"],
  ["ใบกำกับภาษี", "tax invoice", "`TAX_INVOICE`"],
  ["ใบลดหนี้ / ใบเพิ่มหนี้", "credit note / debit note", "`CREDIT_NOTE` / `DEBIT_NOTE`"],
  ["ใบสั่งซื้อ", "purchase order", "`PURCHASE_ORDER`"],
  ["มัดจำ", "deposit", "`depositSatang`"],
  ["ยกเลิกเอกสาร", "void a document", "danger operation"],
  ["ผู้ติดต่อ (ลูกค้า/ผู้ขาย)", "contact (customer / supplier)", "`contactId`"],
  ["ผังบัญชี", "chart of accounts", "`chart`"],
  ["สมุดรายวัน", "journal", "`journal`"],
  ["บัญชีแยกประเภท", "general ledger", "`general-ledger`"],
  ["งวดบัญชี / ปิดงวด", "accounting period / period close", "`period_locked`"],
  ["ภาษีมูลค่าเพิ่ม", "VAT", "`vatSatang`"],
  ["ภาษีหัก ณ ที่จ่าย", "withholding tax (WHT)", "`whtSatang`"],
  ["กระทบยอด", "reconciliation", "`reconcile`"],
  ["เช็ค", "cheque", "`cheque`"],
  ["สินทรัพย์ถาวร / ค่าเสื่อม", "fixed asset / depreciation", "`asset`"],
  ["สตางค์", "satang (1/100 of a baht)", "every `*Satang` field"],
];

// ── Webhooks (WO C4) ──────────────────────────────────────────────────────
// รายชื่อ event มาจาก `src/lib/webhooks/labels.ts` ตัวเดียวกับที่หน้าตั้งค่าใช้ ⇒ คู่มือโกหกไม่ได้
// ตัวอย่าง body ต้องตรงกับ payload ที่ `src/lib/modules/account/events.ts` ประกอบจริง
const WEBHOOK_EVENT_DOCS: Record<string, { when: string; payload: Record<string, unknown> }> = {
  "account.document.issued": {
    when: "A document left draft and got its real document number (sales, purchase, purchase order sent for approval, approved stock issue).",
    payload: {
      documentId: "cmf1doc0001",
      type: "INVOICE",
      docNo: "IV-202609-0007",
      status: "AWAITING_PAYMENT",
      contactId: "cmf1con0001",
      grandTotalSatang: 107000,
      issueDate: "2026-09-05",
      source: "API",
    },
  },
  "account.document.approved": {
    when: "A purchase order was approved.",
    payload: { documentId: "cmf1doc0002", docType: "PURCHASE_ORDER", approvedById: "cmf1usr0001" },
  },
  "account.document.voided": {
    when: "A document was cancelled (draft) or voided (already posted, journal reversed).",
    payload: { documentId: "cmf1doc0001", type: "INVOICE", docNo: "IV-202609-0007", reason: "customer cancelled the order" },
  },
  "account.quotation.responded": {
    when: "A quotation was accepted or rejected. The idempotency key carries the answer, so a later change of mind is delivered too.",
    payload: { documentId: "cmf1doc0003", docNo: "QT-202609-0004", accepted: true },
  },
  "account.payment.recorded": {
    when: "A receipt or a vendor payment was recorded against a document.",
    payload: { documentId: "cmf1doc0001", paymentId: "cmf1pay0001", amountSatang: 107000, docType: "INVOICE" },
  },
  "account.payment.voided": {
    when: "A recorded payment was voided (journal reversed, document goes back to unpaid or partial).",
    payload: {
      paymentId: "cmf1pay0001",
      documentId: "cmf1doc0001",
      docNo: "IV-202609-0007",
      amountSatang: 107000,
      reason: "wrong bank account",
    },
  },
  "account.invoice.paid": {
    when: "An invoice reached fully paid: payments (incl. withholding tax) plus live credit notes cover the grand total and some money was received. `paidTotalSatang` and `creditNoteSatang` show the split.",
    payload: { documentId: "cmf1doc0001", docNo: "IV-202609-0007", grandTotalSatang: 107000, paidTotalSatang: 96300, creditNoteSatang: 10700 },
  },
  "account.payment_request.paid": {
    when: "A PromptPay payment link was paid - either confirmed by the provider webhook or by a staff member for a static QR.",
    payload: {
      requestId: "cmf1req0001",
      documentId: "cmf1doc0001",
      docNo: "IV-202609-0007",
      amountSatang: 53500,
      provider: "PROMPTPAY_STATIC",
      paymentId: "cmf1pay0002",
    },
  },
  "account.payment_request.expired": {
    when: "A payment link passed its expiry date and was closed by the hourly job.",
    payload: { requestId: "cmf1req0002", documentId: "cmf1doc0004", docNo: "IV-202609-0008", amountSatang: 53500 },
  },
  "account.period.closed": {
    when: "An accounting period was closed.",
    payload: { periodKey: "2026-08", closedById: "cmf1usr0001" },
  },
  "account.contact.created": {
    when: "A contact (customer or supplier) was created.",
    payload: {
      contactId: "cmf1con0001",
      code: "C00007",
      name: "Siam Dive Center Co., Ltd.",
      kind: "CUSTOMER",
      taxId: "0105561000007",
      phone: "0811111111",
      email: "billing@example.com",
    },
  },
  "account.contact.updated": {
    when: "A contact was edited. The idempotency key includes the row `updatedAt` in milliseconds, so every edit is its own delivery.",
    payload: {
      contactId: "cmf1con0001",
      code: "C00007",
      name: "Siam Dive Center Co., Ltd.",
      kind: "CUSTOMER",
      taxId: "0105561000007",
      phone: "0811111111",
      email: "accounts@example.com",
    },
  },
  "account.contact.merged": {
    when: "Two duplicate contacts were merged. Stop using `mergedId`: every document now points at `keepId`.",
    payload: {
      keepId: "cmf1con0001",
      mergedId: "cmf1con0002",
      moved: { documents: 3, journalLines: 6, groups: 1, recurringRules: 0 },
    },
  },
  "account.product.created": {
    when: "A product or service was created.",
    payload: { productId: "cmf1prd0001", code: "P00024", sku: "DIVE-FIN-L", name: "Fins (L)", type: "GOODS", salePriceSatang: 250000 },
  },
  "account.product.updated": {
    when: "A product or service was edited. Same `updatedAt` rule as `account.contact.updated`.",
    payload: { productId: "cmf1prd0001", code: "P00024", sku: "DIVE-FIN-L", name: "Fins (L)", type: "GOODS", salePriceSatang: 270000 },
  },
  "account.cheque.changed": {
    when: "A cheque's status changed: deposited, cleared, bounced or voided. Fires once per transition (the idempotency key ends in the status), so the same cheque can appear several times as it moves through its life.",
    payload: { chequeId: "cmf1chq0001", direction: "IN", chequeNo: "1234567", status: "CLEARED", amountSatang: 500000 },
  },
  "account.reconcile.confirmed": {
    when: "A month of bank reconciliation for one channel was confirmed.",
    payload: { financeId: "cmf1fin0001", periodKey: "2026-08", matched: 42, statementBalanceSatang: 1250000 },
  },
  "account.period.reopened": {
    when: "A closed accounting period was reopened.",
    payload: { periodKey: "2026-08", reason: "correcting a posting error found by the auditor", reopenedById: "cmf1usr0001" },
  },
  "account.asset.depreciated": {
    when: "Monthly depreciation was posted for one fixed asset.",
    payload: { assetId: "cmf1ast0001", code: "FA-0007", periodKey: "2026-08", amountSatang: 41700 },
  },
  "account.asset.disposed": {
    when: "A fixed asset was sold or written off.",
    payload: { assetId: "cmf1ast0001", code: "FA-0007", mode: "SELL", proceedsSatang: 300000, gainLossSatang: -50000, disposedAt: "2026-09-05" },
  },
  "account.recurring.ran": {
    when: "A recurring document rule produced its document for the period (draft or auto-issued - check the document itself, or `account.document.issued`, for the outcome).",
    payload: { ruleId: "cmf1rec0001", documentId: "cmf1doc0005", docType: "INVOICE", runDate: "2026-09-01", issued: true },
  },
};

const VERIFY_SAMPLE = [
  "import { createHmac, timingSafeEqual } from \"node:crypto\";",
  "",
  "// Express style handler. Read the RAW body: any reformatting breaks the signature.",
  "export function handleSharkWebhook(rawBody: Buffer, headers: Record<string, string>) {",
  "  const expected = createHmac(\"sha256\", process.env.SHARK_WEBHOOK_SECRET!).update(rawBody).digest(\"hex\");",
  "  const got = headers[\"x-shark-signature\"] ?? \"\";",
  "  if (got.length !== expected.length || !timingSafeEqual(Buffer.from(got), Buffer.from(expected))) {",
  "    return { status: 401 };",
  "  }",
  "  const event = JSON.parse(rawBody.toString(\"utf8\")) as { id: string; type: string; payload: unknown; sentAt: string };",
  "  // Answer 2xx fast, then do the work. Anything else is retried up to 5 times.",
  "  void enqueue(event);",
  "  return { status: 200 };",
  "}",
];

function webhookSection(): string[] {
  const accountEvents = WEBHOOK_EVENTS.filter((e) => e.value.startsWith("account."));
  const out: string[] = [
    "## Webhooks",
    "",
    "Everything above is you calling SHARK. Webhooks are SHARK calling you: the shop owner adds an endpoint URL in the accounting book settings (Connections > External apps / API), ticks the events it wants, and gets a signing secret shown once.",
    "",
    "Delivery is at least once and ordered by the moment the change was committed. Events are written inside the same database transaction as the change itself, so an event exists only if the change really happened, and a change never happens without its event. A delivery that does not answer 2xx within 5 seconds is retried up to 5 times with a growing delay, so **make your handler idempotent**: key on the ids in the payload.",
    "",
    "### Request format",
    "",
    "`POST <your url>` with `Content-Type: application/json` and these headers:",
    "",
    "| Header | Value |",
    "| --- | --- |",
    "| `X-Shark-Event` | The event type, for example `account.document.issued`. |",
    "| `X-Shark-Signature` | `HMAC-SHA256(secret, raw request body)` as lowercase hex. |",
    "| `X-Shark-Event-Id` | The event id (same as `id` in the body). It stays the same on every retry of that event - store it and drop duplicates. |",
    "",
    "The body is always the same four fields (`id` = the event id, see `X-Shark-Event-Id`):",
    "",
    "```json",
    JSON.stringify({ id: "cmf1evt0001", type: "account.document.issued", payload: { documentId: "cmf1doc0001" }, sentAt: "2026-09-05T09:15:00.000Z" }, null, 2),
    "```",
    "",
    "`payload` never contains your shop id or accounting book id: the endpoint already belongs to one shop. Money fields are integers of satang and end in `Satang`, calendar dates are `YYYY-MM-DD` (UTC+7) and instants are ISO-8601 UTC ending in `At` - the same conventions as the REST API.",
    "",
    "### Verifying `X-Shark-Signature`",
    "",
    "1. Read the **raw** request body as bytes, before any JSON parsing or pretty printing.",
    "2. Compute `HMAC-SHA256` over those bytes with the endpoint secret; render it as lowercase hex.",
    "3. Compare with the `X-Shark-Signature` header using a constant time comparison. Reject with 401 when it differs.",
    "4. Only then parse the JSON, answer 2xx immediately and process asynchronously.",
    "",
    "```ts",
    ...VERIFY_SAMPLE,
    "```",
    "",
    "### Events",
    "",
    "| Event | Fires when |",
    "| --- | --- |",
  ];
  for (const e of accountEvents) {
    out.push(`| \`${e.value}\` | ${WEBHOOK_EVENT_DOCS[e.value]?.when ?? "-"} |`);
  }
  out.push("");
  for (const e of accountEvents) {
    const doc = WEBHOOK_EVENT_DOCS[e.value];
    if (!doc) continue;
    out.push(`#### \`${e.value}\``, "", doc.when, "", "```json", JSON.stringify({ id: "cmf1evt0001", type: e.value, payload: doc.payload, sentAt: "2026-09-05T09:15:00.000Z" }, null, 2), "```", "");
  }
  return out;
}

// ── helper ────────────────────────────────────────────────────────────────
/**
 * ผิวหน้าสำหรับผู้ช่วย AI — op ที่ประกาศ `tool` ในทะเบียนจะกลายเป็นเครื่องมือของสกิล `account`
 * (ตารางนี้ generate จากทะเบียนตัวเดียวกับ REST ⇒ เพิ่ม/ถอด tool แล้วคู่มือเปลี่ยนตามเสมอ)
 */
/** ACC T7.1 ▸ สกิลย่อยของบัญชีที่ op ประกาศ (`tool.skill`) — เรียงตามชื่อ */
function areaSkillsOf(withTool: ApiOp[]): string[] {
  return [...new Set(withTool.map((o) => o.tool!.skill).filter((x): x is string => !!x && x !== "account"))].sort();
}

function aiToolSection(ops: ApiOp[]): string[] {
  const withTool = ops.filter((o) => o.tool);
  if (withTool.length === 0) return [];
  const out: string[] = [
    "## AI tools",
    "",
    `${withTool.length} of these operations are also exposed to the Lekaa assistant as tools. The core bookkeeping tools form the \`account\` skill; the others are split by area into ${areaSkillsOf(withTool).map((k) => `\`${k}\``).join(", ")} so the assistant loads only the tools a request needs. Operations without a tool are listed with the reason in the coverage table kept with the source (T7.1).`,
    "Read tools run straight away. Write and danger tools never run by themselves: they create a proposal that the shop owner confirms in the app, and only then the very same operation below is executed, with the confirming person's permissions and their name in the audit log. Danger tools need a second confirmation.",
    "",
    "`account_report` covers all seven reporting operations through its `kind` argument (`trial-balance`, `profit-loss`, `balance-sheet`, `cash-flow`, `vat-pp30`, `aging`, `general-ledger`).",
    "",
    "| Tool | Skill | Operation | Class | Scope |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const op of [...withTool].sort((a, b) => a.tool!.name.localeCompare(b.tool!.name))) {
    out.push(`| \`${op.tool!.name}\` | \`${op.tool!.skill ?? "account"}\` | \`${op.id}\` | ${op.kind} | \`${op.action}\` |`);
  }
  out.push("");
  return out;
}

/**
 * ทางเดินสำหรับ "ลูกค้าเอา AI ของตัวเองมาเสียบ" (WO E2)
 * ทุกตัวเลข/ชื่อในหัวข้อนี้ derive จากทะเบียนเดียวกับ REST ⇒ คู่มือโกหกไม่ได้แม้ tool จะเปลี่ยน
 */
function aiAgentSection(ops: ApiOp[]): string[] {
  const withTool = ops.filter((o) => o.tool);
  if (withTool.length === 0) return [];
  const readTools = withTool.filter((o) => o.kind === "read");
  const writeTools = withTool.filter((o) => o.kind !== "read");
  const sample = withTool.find((o) => o.id === "documents.create") ?? writeTools[0]!;
  const sampleRead = withTool.find((o) => o.id === "dashboard.get") ?? readTools[0]!;
  return [
    "## AI agents",
    "",
    "Bring your own model. The same tools the Lekaa assistant uses are published as a skill manifest, so an outside agent (Claude, GPT, Gemini, an open model, an n8n flow) can drive the accounting book with the shop owner's API key. Nothing here is a second API: every tool call lands on the operation of the same name listed above.",
    "",
    "### Manifest",
    "",
    "```bash",
    `curl -sS "${AI_BASE_URL}/skills" -H "Authorization: Bearer $SHARK_API_KEY"`,
    `curl -sS "${AI_BASE_URL}/skills/account" -H "Authorization: Bearer $SHARK_API_KEY"`,
    "```",
    "",
    `\`GET ${AI_BASE_URL}/skills\` lists the skills this shop can use. The accounting skill is listed only when the shop has an active accounting book and the key is allowed to call at least one of its tools: a key created with an explicit scope list needs at least one \`account.*\` scope, a key created without any scope list (the older, unrestricted kind) sees them all. A shop without accounting, or a key without the scopes, gets 404 from \`${AI_BASE_URL}/skills/account\` - the same answer as a skill that does not exist.`,
    "",
    `\`GET ${AI_BASE_URL}/skills/account\` returns the ${withTool.filter((o) => (o.tool!.skill ?? "account") === "account").length} core tools in OpenAI function-calling shape, so they can be handed to the model without conversion; the area skills (${areaSkillsOf(withTool).map((k) => `\`${k}\``).join(", ")}) are served the same way at \`${AI_BASE_URL}/skills/<id>\`. Across all of them there are ${withTool.length} tools (${readTools.length} read, ${writeTools.length} write or danger):`,
    "",
    "```text",
    "{ \"id\": \"account\", \"label\": \"บัญชี\", \"summary\": \"...\", \"tools\": [",
    "  { \"type\": \"function\",",
    `    "function": { "name": "${sampleRead.tool!.name}", "description": "...", "parameters": { ...JSON Schema... } },`,
    "    \"write\": false },",
    "  ...",
    "] }",
    "```",
    "",
    "`parameters` is the JSON Schema of that operation's input - the very schema the REST endpoint validates against - plus any path id (`documentId`, `contactId`, ...) as a required property and an optional `systemName` string for shops that keep more than one book. Anthropic's shape is one field rename (`function.name` -> `name`, `function.parameters` -> `input_schema`). `write: true` marks a tool that changes data.",
    "",
    "### Calling a tool",
    "",
    `\`POST ${AI_BASE_URL}/tools/<tool name>\` with \`{ "args": { ... } }\`. Authentication is the same Bearer key as the REST API. Send \`X-Shark-System: <book id>\` when the key is not bound to one accounting book. A key may only call the tools its scopes allow; anything else answers 403 with the missing scope in \`hint\`. An unknown tool name answers 404. Bad arguments never crash the call: the answer is still 200 and \`result\` carries a Thai \`error\` string the agent can read back to the user.`,
    "",
    `Rate limit on this lane: ${API_V1_RATE_LIMIT} calls per minute per key (429 with \`retry-after\`), independent of the REST limits above.`,
    "",
    "### Read tools run straight away",
    "",
    "```bash",
    `curl -sS -X POST "${AI_BASE_URL}/tools/${sampleRead.tool!.name}" \\`,
    '  -H "Authorization: Bearer $SHARK_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"args":{}}\'',
    "```",
    "",
    "```json",
    JSON.stringify(
      { tool: sampleRead.tool!.name, skill: sampleRead.tool!.skill ?? "account", write: false, result: '{"ยอดค้างรับบาท":494300,"จำนวนใบค้างรับ":12}' },
      null,
      2,
    ),
    "```",
    "",
    "`result` is a JSON string with Thai keys and money already converted to baht, ready to be quoted to a Thai shop owner (the object above is shortened; the real dashboard answer has more keys).",
    "",
    "### Write tools return a proposal, not a document",
    "",
    "An outside agent can never change the book on its own, even with a valid key. A write or danger tool creates a **proposal** (`summary` is Thai, written for the owner) that the shop owner confirms in the Lekaa app or website. Only then does the operation run, with the confirming person's permissions and their name in the audit log; danger tools ask a second time.",
    "",
    "```bash",
    `curl -sS -X POST "${AI_BASE_URL}/tools/${sample.tool!.name}" \\`,
    '  -H "Authorization: Bearer $SHARK_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"args":{"type":"INVOICE","contactId":"c_123","lines":[{"description":"Dive trip","qty":1,"unitPriceSatang":1000000,"vatRateBp":700}]}}\'',
    "```",
    "",
    "```json",
    JSON.stringify(
      {
        tool: sample.tool!.name,
        skill: sample.tool!.skill ?? "account", // ACC T7.9 ▸ สกิลจริงของเครื่องมือตัวอย่าง (account_create_document อยู่หมวด account_documents) ◂
        write: true,
        pendingConfirmation: true,
        conversationId: "cnv_8f2a",
        result: `{"proposalId":"prp_41c9","summary":"${sample.label} · ใบแจ้งหนี้ · ผู้ติดต่อ ลูกค้าทดสอบ · ยอด 10,700.00 บาท","waiting":"user_confirm"}`,
      },
      null,
      2,
    ),
    "```",
    "",
    "Nothing exists in the book yet. The owner opens the conversation named \"คำขอจากผู้ช่วยภายนอก\" (or the one whose `conversationId` you passed in the request body), reads the Thai summary and taps confirm; the document is then created with source `AI`. Tell the user the request is waiting for their confirmation - never report the document as issued until a later read tool shows it.",
    "",
    "If a document must be created without a human in the loop, use the REST operations above instead: they execute immediately, and the key's scopes are the only gate.",
    "",
  ];
}

/** ACC T6.12 ▸ ตัวต่อ MCP (test id "T6.12-MCP" · ข้อสอบ qc-account-api-mcp) ◂ */
function mcpSection(ops: ApiOp[]): string[] {
  const withTool = ops.filter((o) => o.tool);
  return [
    "## MCP connector",
    "",
    `Model Context Protocol server over the same registry: \`POST ${BASE_URL}/mcp\`. Revision followed: **2025-06-18** (the protocol version of the MCP SDK bundled with the app), streamable HTTP transport without sessions: every request is one JSON-RPC 2.0 message answered with \`application/json\` (no SSE stream, no \`Mcp-Session-Id\`); notifications and responses from the client get \`202 Accepted\`; \`GET\` and \`DELETE\` answer 405; JSON-RPC batches are rejected (removed in 2025-06-18); an unsupported \`MCP-Protocol-Version\` header answers 400. \`initialize\` negotiates the version (2025-06-18, 2025-03-26 or 2024-11-05; anything else gets 2025-06-18).`,
    "",
    "Authentication, book selection, scopes and rate limits are the REST ones: `Authorization: Bearer <API key>`, `X-Shark-System` for keys not bound to a book, one call of `tools/call` counts once in the read/write/report bucket of its operation. In addition the shop owner must switch the key on for MCP (Settings > Connections > External apps/API); a key that is not switched on answers 403 `mcp_not_enabled`.",
    "",
    `Methods: \`initialize\`, \`ping\`, \`tools/list\`, \`tools/call\`. \`tools/list\` returns the tools of this registry that the key's scopes allow (up to ${withTool.length} tools) with \`inputSchema\` = the operation's input schema and \`annotations.readOnlyHint\`. Read tools run at once. **Write and danger tools only create a proposal** that a person in the shop confirms inside SHARK, with the same assistant safety fence (asker's permission, per-role amount limit, two-step confirmation for irreversible work, legal warnings acknowledged only by the person). An \`acknowledge\` field sent by the client is dropped. The audit log and the change report show "via external assistant <key name>". Not implemented: resources, prompts, sampling, elicitation, server-initiated messages, sessions, OAuth (API keys only).`,
    "",
    "```json",
    JSON.stringify({ mcpServers: { "shark-account": { type: "http", url: `${BASE_URL}/mcp`, headers: { Authorization: "Bearer <API key>", "X-Shark-System": "<book id>" } } } }, null, 2),
    "```",
    "",
  ];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function schemaTypeLabel(schema: JsonSchema): string {
  if (Array.isArray(schema.enum)) return `enum(${schema.enum.map((v) => JSON.stringify(v)).join(", ")})`;
  const t = schema.type;
  if (typeof t === "string") {
    if (t === "array" && isRecord(schema.items)) return `array of ${schemaTypeLabel(schema.items)}`;
    return t;
  }
  if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) return "one of several shapes";
  return "any";
}

/** ข้อจำกัดที่ผู้เรียกต้องรู้ ไม่ใช่ทั้ง schema (คู่มืออ่านง่ายกว่าเมื่อเห็นเฉพาะกฎ) */
function schemaRules(schema: JsonSchema): string {
  const rules: string[] = [];
  if (typeof schema.description === "string") rules.push(schema.description);
  if (typeof schema.minLength === "number") rules.push(`min length ${schema.minLength}`);
  if (typeof schema.maxLength === "number") rules.push(`max length ${schema.maxLength}`);
  if (typeof schema.minimum === "number" && schema.minimum > Number.MIN_SAFE_INTEGER) rules.push(`min ${schema.minimum}`);
  if (typeof schema.maximum === "number" && schema.maximum < Number.MAX_SAFE_INTEGER) rules.push(`max ${schema.maximum}`);
  if (typeof schema.format === "string") rules.push(`format ${schema.format}`);
  return rules.join(" · ") || "-";
}

/** ค่าตัวอย่างที่ "ผ่าน schema จริง" — เอาไปวางใน curl แล้วยิงได้เลย */
function sampleValue(name: string, schema: JsonSchema): unknown {
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  const t = typeof schema.type === "string" ? schema.type : "string";
  if (t === "integer" || t === "number") {
    const min = typeof schema.minimum === "number" ? schema.minimum : 0;
    return /satang$/i.test(name) ? Math.max(min, 10000) : min;
  }
  if (t === "boolean") return true;
  if (t === "array") return [];
  if (t === "object") return {};
  const min = typeof schema.minLength === "number" ? schema.minLength : 0;
  const base = name === "reason" ? "reason for the audit log" : `example ${name}`;
  return base.length >= min ? base : base.padEnd(min, "x");
}

function bodySchemaOf(operation: OpenApiOperation): JsonSchema | null {
  const schema = operation.requestBody?.content["application/json"]?.schema;
  return schema && isRecord(schema) ? schema : null;
}

function fieldTable(schema: JsonSchema): string[] {
  if (!isRecord(schema.properties) || Object.keys(schema.properties).length === 0) return [];
  const required = new Set(
    Array.isArray(schema.required) ? schema.required.filter((r): r is string => typeof r === "string") : [],
  );
  const lines = ["| Field | Type | Required | Rules |", "| --- | --- | --- | --- |"];
  for (const [name, raw] of Object.entries(schema.properties)) {
    const prop = isRecord(raw) ? raw : {};
    lines.push(`| \`${name}\` | ${schemaTypeLabel(prop)} | ${required.has(name) ? "yes" : "no"} | ${schemaRules(prop)} |`);
  }
  return lines;
}

function queryTable(operation: OpenApiOperation): string[] {
  const query = operation.parameters.filter((p) => p.in === "query");
  if (query.length === 0) return [];
  const lines = ["| Query | Type | Required | Rules |", "| --- | --- | --- | --- |"];
  for (const p of query) {
    lines.push(`| \`${p.name}\` | ${schemaTypeLabel(p.schema)} | ${p.required ? "yes" : "no"} | ${schemaRules(p.schema)} |`);
  }
  return lines;
}

/** path template → path จริงที่ยิงได้ (ตัวอย่างใช้ `123` แทน id เพื่อไม่ให้ดูเหมือน id ของร้านจริง) */
function samplePath(op: ApiOp): string {
  return op.path.replace(/\{[A-Za-z0-9_]+\}/g, "123");
}

function curlExample(op: ApiOp, operation: OpenApiOperation): string[] {
  const lines = [`curl -sS -X ${op.method} "${BASE_URL}${samplePath(op)}${queryString(operation)}" \\`];
  lines.push(`  -H "Authorization: Bearer $SHARK_API_KEY" \\`);
  if (op.kind !== "read") lines.push(`  -H "Idempotency-Key: $(uuidgen)" \\`);
  const body = op.method === "GET" ? null : bodySchemaOf(operation);
  if (body && isRecord(body.properties) && Object.keys(body.properties).length > 0) {
    lines.push(`  -H "Content-Type: application/json" \\`);
    const required = new Set(
      Array.isArray(body.required) ? body.required.filter((r): r is string => typeof r === "string") : [],
    );
    const sample: Record<string, unknown> = {};
    for (const [name, raw] of Object.entries(body.properties)) {
      if (!required.has(name)) continue;
      sample[name] = sampleValue(name, isRecord(raw) ? raw : {});
    }
    lines.push(`  -d '${JSON.stringify(sample)}'`);
  } else {
    lines[lines.length - 1] = lines[lines.length - 1]!.replace(/ \\$/, "");
  }
  return lines;
}

function queryString(operation: OpenApiOperation): string {
  const required = operation.parameters.filter((p) => p.in === "query" && p.required);
  if (required.length === 0) return "";
  return "?" + required.map((p) => `${p.name}=${encodeURIComponent(String(sampleValue(p.name, p.schema)))}`).join("&");
}

const KIND_SECTIONS: { kind: ApiOpKind; title: string; blurb: string }[] = [
  { kind: "read", title: "Read operations", blurb: "Safe to call at any time. No `Idempotency-Key`, nothing is written, nothing is audited." },
  { kind: "write", title: "Write operations", blurb: "Change data. `Idempotency-Key` is required and every success is written to the audit log with the key name." },
  { kind: "danger", title: "Danger operations", blurb: "Hard to undo. On top of the write rules they need `confirm: true` and a `reason` of at least 5 characters. An AI agent must ask a human before calling these." },
];

// ── ตัวเรนเดอร์ endpoints.md ของสกิล Claude (WO F2) ─────────────────────────
// ตารางล้วน ไม่มีร้อยแก้ว: ให้ agent ที่อ่าน SKILL.md ไล่หา "METHOD path + scope" ของงานหนึ่ง ๆ ได้เร็ว
// สร้างจากทะเบียนเดียวกับ renderDocs() ⇒ เพิ่ม/ลบ op แล้วไฟล์นี้ตามเอง (F2.8 ยึดไว้)
export function renderEndpointsReference(ops: ApiOp[] = ACCOUNT_OPS): string {
  const out: string[] = [];
  out.push(
    "# Lekaa Accounting API — endpoint reference",
    "",
    "Generated from the operation registry by `scripts/gen-account-api-docs.mts` (`--check` covers this file too). Do not edit by hand.",
    "",
    `Base URL: \`${BASE_URL}\`. ${ops.length} operations. Full prose, field tables and curl examples: \`docs/api/ACCOUNT-API.md\` (also served at \`https://shark.in.th/developers/account.md\`). Machine readable contract: \`/api/v1/account/openapi.json\`.`,
    "",
  );
  for (const section of KIND_SECTIONS) {
    const group = ops.filter((o) => o.kind === section.kind).sort((a, b) => (a.path + a.method).localeCompare(b.path + b.method));
    if (group.length === 0) continue;
    out.push(`## ${section.title}`, "", section.blurb, "", "| Operation id | Method + path | Scope | AI tool |", "| --- | --- | --- | --- |");
    for (const op of group) {
      out.push(`| \`${op.id}\` | \`${op.method} ${op.path}\` | \`${op.action}\` | ${op.tool ? `\`${op.tool.name}\`` : "-"} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

// ── ตัวเรนเดอร์ (บริสุทธิ์) ─────────────────────────────────────────────────
export function renderDocs(ops: ApiOp[] = ACCOUNT_OPS): string {
  const spec = buildOpenApi(ops);
  const out: string[] = [];
  const push = (...lines: string[]) => out.push(...lines);

  // 5 บรรทัดแรกต้องเป็นอังกฤษล้วน (ข้อสอบ OA-4.3) — ผู้อ่านคนแรกคือ agent/นักพัฒนา
  push(
    `# ${spec.info.title}`,
    "",
    `Machine readable contract: \`/api/v1/account/openapi.json\` (OpenAPI ${spec.openapi}, no API key needed).`,
    `Base URL: \`${BASE_URL}\` - contract version ${spec.info.version} - ${ops.length} operations.`,
    "Generated from the operation registry by `scripts/gen-account-api-docs.mts`. Do not edit by hand: run the script.",
    "",
  );

  // ── Who this is for ─────────────────────────────────────────────────
  push(
    "## Who this is for",
    "",
    "- **AI agents** driving the accounting book on behalf of a shop owner. Read the Conventions and the Error codes table first: every failure has a stable `code` to branch on, and `message_th` is already worded for a Thai shop owner, so it can be shown as is.",
    "- **Developers** integrating another system (webshop, POS, spreadsheet job). Everything in this document is generated from the same registry the live API dispatches from, so nothing here can drift from the running code.",
    "",
  );

  // ── Auth & scopes ───────────────────────────────────────────────────
  push(
    "## Authentication and scopes",
    "",
    "Send `Authorization: Bearer <api key>`. Keys are created by the shop owner in the accounting book settings (Connections > External apps / API); the raw key is shown once.",
    "",
    `A key carries a list of scopes. Scopes are the same permission keys the human roles use, so a key can never do more than a person could. Bundles are ready made sets; the owner can still tick single scopes on top. Default for a key created from the accounting page: **${DEFAULT_BUNDLE_ID}**, valid for ${DEFAULT_KEY_TTL_DAYS} days.`,
    "",
    "| Bundle | What it can do | Scopes |",
    "| --- | --- | --- |",
  );
  // 🔴 K1.15: ทะเบียน bundle เป็นของกลางทั้งแพลตฟอร์มแล้ว (มีชุดของบอร์ดงานด้วย) —
  //    คู่มือบัญชีต้องโชว์เฉพาะชุดที่เป็นสิทธิ์ของบัญชี ไม่งั้นเอกสารจะพูดถึงสิ่งที่ API นี้ทำไม่ได้
  for (const b of API_SCOPE_BUNDLES.filter((x) => x.scopes.some((s) => s.startsWith("account.")))) {
    push(`| \`${b.id}\` | ${b.summary} | ${b.scopes.map((s) => `\`${s}\``).join(" ")} |`);
  }
  push(
    "",
    "A key is normally bound to one accounting book. If it is not, every call must carry `X-Shark-System: <book id>`. Calls that need a scope the key lacks fail with 403 `scope_missing` and the missing scope in `hint`.",
    "",
  );

  // ── Conventions ─────────────────────────────────────────────────────
  push(
    "## Conventions",
    "",
    "- **Money is satang.** Every amount is an integer number of satang (1 baht = 100 satang) and the field name ends with `Satang`. 1,250.50 baht is `125050`. Decimals are rejected, never rounded.",
    "- **Dates are `YYYY-MM-DD`.** A date field means a Thai calendar day (UTC+7), not an instant. Fields that really are instants are ISO-8601 UTC strings and are named `*At`.",
    "- **Idempotency.** Every write (POST, PATCH, PUT, DELETE) requires an `Idempotency-Key` header, unique per logical attempt. Retrying with the same key and the same body replays the stored response and adds `Idempotent-Replayed: true`; the same key with a different body fails with 409 `idempotency_conflict`. Records are kept 24 hours. Error answers raised by the operation are stored and replayed too (only `idempotency_*` answers and `rate_limited` are not: the per-key limit, and the per-book limits of `import.run` and `reports.email`, so a same-key retry after the wait runs for real), so after fixing the cause send a new key. If a write is cut by a temporary database or network failure after it started, every try with that key answers 409 `idempotency_outcome_unknown`: check whether the record exists, then use a NEW key.",
    "- **`X-Shark-System`.** Selects the accounting book when the key is not bound to one. When the key is bound, the header may be sent only if it matches.",
    "- **Danger operations.** `confirm: true` plus a `reason` of at least 5 characters. The reason is stored in the audit log next to the key name.",
    "- **Envelope.** Success is `{ data, page?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }`. `requestId` is also the `X-Request-Id` header; quote it in support tickets.",
    "- **Pagination.** Lists take `page` (1 based, default 1) and `pageSize` (default 20, maximum 100; a larger value is clamped to 100, not rejected) as query parameters, and answer with `page: { page, pageSize, pageCount, total, hasMore }` next to `data`. Keep asking for `page + 1` while `hasMore` is true. Some list operations add one more top level field with counters for the filter, for example `tabCounts`.",
    "- **Rate limits.** Per key, per class, per minute: 300 reads, 60 writes, 30 reports. 429 carries `Retry-After`; successful calls carry `X-RateLimit-Remaining`.",
    "- **Unknown fields are rejected.** Bodies are closed schemas (`additionalProperties: false`), so a typo fails loudly with 422 `validation` instead of being ignored.",
    "- **Payroll mapping keys.** `PAYROLL_*` posting rules (payroll accrual and payment accounts) cannot be set through REST: `mappings.set` refuses them. They are set by the shop owner in the HR settings screen only.", // HR H3.7 ▸ fix r2 (d) ◂
    "",
  );

  // ── Error codes ─────────────────────────────────────────────────────
  push(
    "## Error codes",
    "",
    "Branch on `error.code`, never on the message text.",
    "",
    "| Code | HTTP | Meaning | What to do |",
    "| --- | --- | --- | --- |",
  );
  for (const code of API_ERROR_CODES) {
    const d = ERROR_CODE_DOCS[code];
    push(`| \`${code}\` | ${d.status} | ${d.meaning} | ${d.action} |`);
  }
  push("");

  // ── Operations ──────────────────────────────────────────────────────
  push("## Operations", "");
  for (const section of KIND_SECTIONS) {
    const group = ops.filter((o) => o.kind === section.kind).sort((a, b) => (a.path + a.method).localeCompare(b.path + b.method));
    if (group.length === 0) continue;
    push(`### ${section.title}`, "", section.blurb, "");
    for (const op of group) {
      const operation = spec.paths[op.path]?.[op.method.toLowerCase()];
      if (!operation) continue;
      push(`#### \`${op.id}\``, "");
      const toolNote = op.tool ? ` · AI tool: \`${op.tool.name}\`` : "";
      push(`**${op.method} ${op.path}** - ${op.summary} · scope: \`${op.action}\` · ${op.kind}${toolNote}`, "");
      const pathParams = operation.parameters.filter((p) => p.in === "path");
      if (pathParams.length > 0) {
        push(`Path parameters: ${pathParams.map((p) => `\`${p.name}\``).join(", ")} (required).`, "");
      }
      const table = op.method === "GET" ? queryTable(operation) : fieldTable(bodySchemaOf(operation) ?? {});
      if (table.length > 0) push(...table, "");
      else push(op.method === "GET" ? "No query parameters." : "No body fields.", "");
      push("```bash", ...curlExample(op, operation), "```", "");
    }
  }

  // ── AI tools ────────────────────────────────────────────────────────
  push(...aiToolSection(ops));

  // ── AI agents (ทางเดิน /api/v1/ai/*) ────────────────────────────────
  push(...aiAgentSection(ops));
  push(...mcpSection(ops)); // ACC T6.12 ◂

  // ── Webhooks ────────────────────────────────────────────────────────
  push(...webhookSection());

  // ── Glossary ────────────────────────────────────────────────────────
  push(
    "## Glossary (Thai <-> English accounting terms)",
    "",
    "Field names and codes in this API are English. This table maps them to the Thai words a shop owner or accountant uses.",
    "",
    "| ไทย | English | In the API |",
    "| --- | --- | --- |",
  );
  for (const [th, en, field] of GLOSSARY) push(`| ${th} | ${en} | ${field} |`);
  push("");

  return out.join("\n");
}

// ── CLI ───────────────────────────────────────────────────────────────────
const invokedDirectly =
  typeof process.argv[1] === "string" && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  const markdown = renderDocs();
  const endpointsRef = renderEndpointsReference();
  if (process.argv.includes("--check")) {
    const current = existsSync(DOC_PATH) ? readFileSync(DOC_PATH, "utf8") : "";
    const currentRef = existsSync(SKILL_ENDPOINTS_PATH) ? readFileSync(SKILL_ENDPOINTS_PATH, "utf8") : "";
    const docOk = current === markdown;
    const refOk = currentRef === endpointsRef;
    if (docOk && refOk) {
      console.log(`✅ docs/api/ACCOUNT-API.md + skill endpoints.md ตรงกับทะเบียน (${ACCOUNT_OPS.length} op)`);
      process.exit(0);
    }
    if (!docOk) {
      console.error(
        `❌ docs/api/ACCOUNT-API.md ไม่ตรงกับทะเบียน (${current.length} ไบต์บนดิสก์ vs ${markdown.length} ไบต์ที่ควรเป็น)\n` +
          "   แก้ด้วย: pnpm exec tsx scripts/gen-account-api-docs.mts",
      );
    }
    if (!refOk) {
      console.error(
        `❌ .claude/skills/shark-account-api/references/endpoints.md ไม่ตรงกับทะเบียน (${currentRef.length} ไบต์บนดิสก์ vs ${endpointsRef.length} ไบต์ที่ควรเป็น)\n` +
          "   แก้ด้วย: pnpm exec tsx scripts/gen-account-api-docs.mts",
      );
    }
    process.exit(1);
  }
  mkdirSync(dirname(DOC_PATH), { recursive: true });
  writeFileSync(DOC_PATH, markdown, "utf8");
  mkdirSync(dirname(SKILL_ENDPOINTS_PATH), { recursive: true });
  writeFileSync(SKILL_ENDPOINTS_PATH, endpointsRef, "utf8");
  console.log(`✅ เขียน docs/api/ACCOUNT-API.md + skill endpoints.md (${ACCOUNT_OPS.length} op · ${markdown.length} ไบต์ / ${endpointsRef.length} ไบต์)`);
}
