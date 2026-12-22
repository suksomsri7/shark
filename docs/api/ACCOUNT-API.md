# Lekaa Accounting API

Machine readable contract: `/api/v1/account/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `https://shark.in.th/api/v1/account` - contract version 1.0.0 - 368 operations.
Generated from the operation registry by `scripts/gen-account-api-docs.mts`. Do not edit by hand: run the script.

## Who this is for

- **AI agents** driving the accounting book on behalf of a shop owner. Read the Conventions and the Error codes table first: every failure has a stable `code` to branch on, and `message_th` is already worded for a Thai shop owner, so it can be shown as is.
- **Developers** integrating another system (webshop, POS, spreadsheet job). Everything in this document is generated from the same registry the live API dispatches from, so nothing here can drift from the running code.

## Authentication and scopes

Send `Authorization: Bearer <api key>`. Keys are created by the shop owner in the accounting book settings (Connections > External apps / API); the raw key is shown once.

A key carries a list of scopes. Scopes are the same permission keys the human roles use, so a key can never do more than a person could. Bundles are ready made sets; the owner can still tick single scopes on top. Default for a key created from the accounting page: **issue-and-collect**, valid for 365 days.

| Bundle | What it can do | Scopes |
| --- | --- | --- |
| `read-only` | Read documents, journals, tax and financial reports. No writes at all. | `account.doc.view` `account.expense.view` `account.contact.view` `account.product.view` `account.report.view` `account.journal.view` `account.tax.view` |
| `issue-and-collect` | Everything in read-only plus creating/issuing documents, recording payments, managing contacts and products. | `account.doc.view` `account.expense.view` `account.contact.view` `account.product.view` `account.report.view` `account.journal.view` `account.tax.view` `account.doc.create` `account.doc.issue` `account.expense.create` `account.expense.issue` `account.doc.public_link` `account.payment.record` `account.contact.manage` `account.product.manage` `account.document.manage` |
| `accountant` | Everything in issue-and-collect plus journal adjustments, period close, chart of accounts, assets, cheques, bank accounts and reconciliation. | `account.doc.view` `account.expense.view` `account.contact.view` `account.product.view` `account.report.view` `account.journal.view` `account.tax.view` `account.doc.create` `account.doc.issue` `account.expense.create` `account.expense.issue` `account.doc.public_link` `account.payment.record` `account.contact.manage` `account.product.manage` `account.document.manage` `account.journal.adjust` `account.period.close` `account.chart.manage` `account.mapping.manage` `account.wht.manage` `account.asset.manage` `account.asset.register` `account.asset.dispose` `account.cheque.manage` `account.cheque.deposit` `account.cheque.clear` `account.cheque.bounce` `account.finance.manage` `account.reconcile` |
| `danger` | Irreversible operations: voiding documents and payments, reopening periods, un-marking WHT, merging contacts, writing assets off, approving documents. | `account.doc.void` `account.doc.approve` `account.expense.approve` `account.payment.void` `account.period.reopen` `account.wht.unmark` `account.contact.merge` `account.cheque.void` `account.asset.writeoff` |
| `settings` | Change accounting settings, approval ceilings and import data into the books. | `account.settings.manage` `account.import` |

A key is normally bound to one accounting book. If it is not, every call must carry `X-Shark-System: <book id>`. Calls that need a scope the key lacks fail with 403 `scope_missing` and the missing scope in `hint`.

## Conventions

- **Money is satang.** Every amount is an integer number of satang (1 baht = 100 satang) and the field name ends with `Satang`. 1,250.50 baht is `125050`. Decimals are rejected, never rounded.
- **Dates are `YYYY-MM-DD`.** A date field means a Thai calendar day (UTC+7), not an instant. Fields that really are instants are ISO-8601 UTC strings and are named `*At`.
- **Idempotency.** Every write (POST, PATCH, PUT, DELETE) requires an `Idempotency-Key` header, unique per logical attempt. Retrying with the same key and the same body replays the stored response and adds `Idempotent-Replayed: true`; the same key with a different body fails with 409 `idempotency_conflict`. Records are kept 24 hours. Error answers raised by the operation are stored and replayed too (only `idempotency_*` answers and `rate_limited` are not: the per-key limit, and the per-book limits of `import.run` and `reports.email`, so a same-key retry after the wait runs for real), so after fixing the cause send a new key. If a write is cut by a temporary database or network failure after it started, every try with that key answers 409 `idempotency_outcome_unknown`: check whether the record exists, then use a NEW key.
- **`X-Shark-System`.** Selects the accounting book when the key is not bound to one. When the key is bound, the header may be sent only if it matches.
- **Danger operations.** `confirm: true` plus a `reason` of at least 5 characters. The reason is stored in the audit log next to the key name.
- **Envelope.** Success is `{ data, page?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }`. `requestId` is also the `X-Request-Id` header; quote it in support tickets.
- **Pagination.** Lists take `page` (1 based, default 1) and `pageSize` (default 20, maximum 100; a larger value is clamped to 100, not rejected) as query parameters, and answer with `page: { page, pageSize, pageCount, total, hasMore }` next to `data`. Keep asking for `page + 1` while `hasMore` is true. Some list operations add one more top level field with counters for the filter, for example `tabCounts`.
- **Rate limits.** Per key, per class, per minute: 300 reads, 60 writes, 30 reports. 429 carries `Retry-After`; successful calls carry `X-RateLimit-Remaining`.
- **Unknown fields are rejected.** Bodies are closed schemas (`additionalProperties: false`), so a typo fails loudly with 422 `validation` instead of being ignored.
- **Payroll mapping keys.** `PAYROLL_*` posting rules (payroll accrual and payment accounts) cannot be set through REST: `mappings.set` refuses them. They are set by the shop owner in the HR settings screen only.

## Error codes

Branch on `error.code`, never on the message text.

| Code | HTTP | Meaning | What to do |
| --- | --- | --- | --- |
| `unauthorized` | 401 | No `Authorization: Bearer` header, or the key is unknown or revoked. | Check the header spelling and that the key was not revoked in the accounting settings. |
| `key_expired` | 401 | The key was valid but its expiry date has passed. | Rotate the key in the accounting settings; the old key stops working immediately. |
| `system_required` | 400 | The key is not bound to one accounting book and no `X-Shark-System` header was sent. | Send `X-Shark-System: <book id>`, or use a key that is bound to a single book. |
| `system_mismatch` | 403 | `X-Shark-System` points at a different book than the key is bound to, or at a system that is not an accounting book of this shop. | Drop the header, or send the id the key is bound to. |
| `scope_missing` | 403 | The key does not hold the scope this operation needs. | Read `hint` for the exact scope name, then add it to the key (or pick a wider bundle) and retry. |
| `invalid_json` | 400 | The request body is not parseable JSON. | Send valid JSON and `Content-Type: application/json`. |
| `validation` | 422 | The payload did not match the schema. `details[]` lists every offending field. | Fix the fields in `details[]`. Unknown fields are rejected on purpose, so check spelling too. |
| `idempotency_required` | 400 | A write was sent without the `Idempotency-Key` header. | Generate one key per logical attempt (a UUID is fine) and send it. |
| `idempotency_conflict` | 409 | The same `Idempotency-Key` was reused with a different body. | Use a fresh key for a different request; reuse the old key only to retry the identical one. |
| `idempotency_in_progress` | 409 | A request with this key is still running. | Wait a moment and retry with the same key; you will get the original response. |
| `confirm_required` | 409 | A danger operation was called without `confirm: true`. | Ask a human first, then resend with `confirm: true` and a `reason`. |
| `customer_session_required` | 401 | The operation belongs to the customer themself (the member self-service lane) and needs a customer session, not a shop API key. | Nothing an API key can do here: no scope opens this lane. Use the shop-facing operation instead. |
| `customer_scope` | 403 | A customer session (member self-service) called an operation that belongs to the shop. Member module only. | Nothing to do here; a shop API key never gets this code. |
| `not_found` | 404 | No such operation, or the record does not exist inside this accounting book. | Check the path against this document and that the id belongs to the same book. |
| `method_not_allowed` | 405 | The path exists but not with this HTTP method. The `Allow` header lists what works. | Use one of the methods in `Allow`. |
| `rate_limited` | 429 | Too many calls for this key: 300 reads, 60 writes or 30 reports per minute. | Wait `Retry-After` seconds and retry; watch `X-RateLimit-Remaining` to slow down before you hit it. |
| `period_locked` | 409 | The accounting period of that date is closed or locked. | Post to an open period, or ask the accountant to reopen the period. |
| `state_conflict` | 409 | The record is not in a state that allows this (for example issuing a document that is already issued). | Read the current state first, then choose the operation that fits it. |
| `duplicate` | 409 | A conflicting record already exists (duplicate number, code or link). | Reuse the existing record, or send a different unique value. |
| `forbidden` | 403 | The operation is refused by a business rule, not by the scope check. | Read `message_en`; this usually needs a settings change by the shop owner. |
| `unprocessable` | 422 | The request was understood but cannot be completed as asked. | Read `message_en` and `message_th`; the Thai message is safe to show to the shop owner. |
| `upstream_unavailable` | 503 | An external service this operation depends on (for example the DBD company registry lookup) is not configured or not reachable right now. | Retry later, or ask the shop owner to finish configuring the integration; this is not caused by the request itself. |
| `idempotency_outcome_unknown` | 409 | A temporary database or network failure hit the request after it had started, so it is unknown whether it took effect. The key is kept in this state until it expires (24 h); retries with the same key return this answer and never run the request again. | Check whether the record exists (read or list it). If it does not, send the request again with a NEW `Idempotency-Key`; never reuse this key for a retry. |
| `legal_ack_required` | 409 | The action has legal warnings (Thai tax or consumer rules) that a person must read and accept first. Nothing was written. `error.warnings[]` lists each warning: `code`, `messageTh`, `citation`, `tag` (V, V2, S or U confidence) and `checkedAt`. Warnings are system defaults based on research, not legal advice. | Show the warnings to the user. If they accept, resend the same request with `acknowledge` listing the warning codes (the same `Idempotency-Key` is fine). Who accepted is recorded in the audit log. |
| `human_confirmation_required` | 403 | HR module only. This API never returns this code. | Nothing to do here. |
| `person_required` | 403 | HR module only. This API never returns this code. | Nothing to do here. |

## Operations

### Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written, nothing is audited.

#### `accountants.list`

**GET /accountants** - External accountants / accounting firms invited to this book, their accounting role and status (pending, active, revoked, expired). · scope: `account.settings.manage` · read · AI tool: `account_accountants`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/accountants" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `api-keys.list`

**GET /api-keys** - API keys of this shop (scopes, which book they are bound to, expiry). Never includes the key value or its hash. · scope: `account.settings.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `approval.pending`

**GET /approval/pending** - Documents whose next approval step the calling user may decide. · scope: `account.doc.view` · read · AI tool: `account_pending_approvals`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/approval/pending" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `approval.settings`

**GET /approval/settings** - Multi-step approval workflow of the book (off by default): rules per document type with a minimum amount (satang) and 1-5 approval steps by accounting role or user. A shop rule, not a legal requirement. · scope: `account.settings.manage` · read · AI tool: `account_approval_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/approval/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assets.get`

**GET /assets/{id}** - One fixed asset with every depreciation period already posted and the accounts it posts to. · scope: `account.asset.manage` · read · AI tool: `account_get_asset`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/assets/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assets.depreciation-preview`

**GET /assets/depreciation/preview** - What running depreciation for a period would post, without writing anything. · scope: `account.asset.manage` · read · AI tool: `account_depreciation_preview`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | no | period (accounting period, `YYYY-MM`). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/assets/depreciation/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assets.list`

**GET /assets** - Fixed asset register with cost, monthly depreciation, accumulated depreciation and net book value. · scope: `account.asset.manage` · read · AI tool: `account_assets`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "FULLY_DEPRECIATED", "DISPOSED", "WRITTEN_OFF") | no | Filter by asset status. Default: every asset. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/assets" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assistant.collections`

**GET /assistant/collections** - Overdue receivables grouped per customer with a reminder message drafted from the system's reminder template (tone by age) and the channel the shop has for that customer (e-mail, else phone/chat by hand). Written-off documents, documents inside an open billing note, customers with a deposit waiting to be applied and documents on collection hold (or the older 'disputed' tag) are held back with the reason. Through the assistant each e-mail reminder becomes a proposal; nothing is sent without confirmation. · scope: `account.doc.view` · read · AI tool: `account_collections_followup`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `minDays` | integer | no | Only documents at least this many days past due. Default 1. · min 1 · max 365 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/assistant/collections" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assistant.daily-digest`

**GET /assistant/daily-digest** - What needs attention today in this book, most urgent first: high-severity audit findings (and how many are new since yesterday), bills waiting in the inbox, tax filing deadlines within `days` days from the tax calendar, payables due within `days` days, overdue receivables, POS bills not yet posted. Read only; every item links to its screen. · scope: `account.report.view` · read · AI tool: `account_daily_digest`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Look-ahead window for deadlines and payables. Default 7. · min 1 · max 31 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/assistant/daily-digest" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `assistant.sales-draft`

**POST /assistant/sales-draft** - Turn a structured sales request (customer, items, quantities, prices, dates, VAT mode) into a draft quotation or invoice. Never invents a customer, a price or a tax id: an unknown customer, a missing price or quantity is returned in `missing`, several matching customers or products in `candidates`; defaults used (today's date, the shop's due/validity days, price mode) are listed. When complete, through the assistant it becomes one proposal to create the draft document; over REST the draft is returned only. · scope: `account.doc.view` · read · AI tool: `account_sales_draft`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `docType` | enum("QUOTATION", "INVOICE") | yes | Quotation or invoice. |
| `customer` | object | yes | - |
| `items` | array of object | yes | - |
| `issueDate` | string | no | max length 10 |
| `dueDate` | string | no | max length 10 |
| `validUntil` | string | no | max length 10 |
| `vatMode` | enum("EXCLUDE", "INCLUDE", "NONE") | no | - |
| `note` | string | no | max length 2000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/assistant/sales-draft" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"docType":"QUOTATION","customer":{},"items":[]}'
```

#### `audit.changes`

**GET /audit/changes** - Accounting change report of this book, newest first: who did what and when (documents issued, edited, voided; payments voided; journal reversals with amounts; filing marks; legal warnings acknowledged; sign-ins of the shop's members) with the cancel reason. Default range is the last 90 days. · scope: `account.journal.view` · read · AI tool: `account_audit_changes`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `kind` | enum("all", "cancel", "legal", "signin") | no | all (default) · cancel = voids, reversals, unmarks · legal = acknowledged legal warnings · signin = sign-in log. |
| `actorId` | string | no | Only rows done by this user id. · min length 1 · max length 60 |
| `take` | integer | no | 1-500. Default 100. · min 1 · max 500 |
| `cursor` | string | no | `nextCursor` from the previous response. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/audit/changes" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `audit.findings`

**GET /audit/findings** - Findings of the audit engine, most severe first: check id, finding key, severity, Thai title and detail, the document/entry/payment it points at, the amount, the law (Thai) and the suggested fix as an assistant tool call (never applied automatically). Paged, 50 per page. · scope: `account.report.view` · read · AI tool: `account_audit_findings`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `check` | enum("TAXINV_INCOMPLETE", "VAT_PARKED_PAST_MONTH", "FILED_MONTH_CHANGED", "INPUT_VAT_PAST_WINDOW", "INPUT_VAT_WINDOW_CLOSING", "VAT_THRESHOLD_EXCEEDED", "VAT_THRESHOLD_NEAR", "WHT_WITHOUT_CERT", "WHT_CREDIT_OWED", "DOC_NUMBER_GAP", "EXPENSE_NO_ATTACHMENT", "DEPOSIT_UNCLEARED", "BAD_DEBT_NO_EVIDENCE", "ETAX_PROBLEM", "JV_UNAPPROVED", "JV_NEEDS_REVIEW", "LATE_MANUAL_ENTRY", "SUSPENSE_BALANCE", "BANK_UNRECONCILED", "NEGATIVE_CASH", "POS_UNPOSTED", "NEGATIVE_STOCK", "STOCK_ISSUE_NO_APPROVER", "DEFERRAL_NOT_RECOGNISED", "TAX_ADD_BACK", "TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", "FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING") | no | Only this check. One of: TAXINV_INCOMPLETE, VAT_PARKED_PAST_MONTH, FILED_MONTH_CHANGED, INPUT_VAT_PAST_WINDOW, INPUT_VAT_WINDOW_CLOSING, VAT_THRESHOLD_EXCEEDED, VAT_THRESHOLD_NEAR, WHT_WITHOUT_CERT, WHT_CREDIT_OWED, DOC_NUMBER_GAP, EXPENSE_NO_ATTACHMENT, DEPOSIT_UNCLEARED, BAD_DEBT_NO_EVIDENCE, ETAX_PROBLEM, JV_UNAPPROVED, JV_NEEDS_REVIEW, LATE_MANUAL_ENTRY, SUSPENSE_BALANCE, BANK_UNRECONCILED, NEGATIVE_CASH, POS_UNPOSTED, NEGATIVE_STOCK, STOCK_ISSUE_NO_APPROVER, DEFERRAL_NOT_RECOGNISED, TAX_ADD_BACK, TAXINV_REPLACED_ORIGINAL_LIVE, RECEIPT_NO_PAYMENT_ROW, DEPOSIT_TAXINV_MISSING, BRANCH_CODE_UNKNOWN, FX_DOC_RATE_MISSING, GR_NO_VENDOR_INVOICE, APPROVAL_CHAIN_INCOMPLETE, MARKETPLACE_FEE_INVOICE_PENDING. |
| `severity` | enum("HIGH", "MEDIUM", "LOW") | no | Minimum severity: HIGH, MEDIUM or LOW (default LOW = everything). |
| `includeDismissed` | boolean | no | Also list findings a person closed (with their reason). |
| `page` | integer | no | min 1 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/audit/findings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `audit.propose-fix`

**GET /audit/fix** - The suggested fix of one audit finding as an assistant tool call (`proposals[0] = { tool, args, title }`), re-checked against the books now. Through the assistant this becomes a proposal the person confirms; over REST it is returned for your own system to call. A finding without a safe automatic fix returns an empty list and the Thai reason. · scope: `account.report.view` · read · AI tool: `account_audit_propose_fix`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `check` | enum("TAXINV_INCOMPLETE", "VAT_PARKED_PAST_MONTH", "FILED_MONTH_CHANGED", "INPUT_VAT_PAST_WINDOW", "INPUT_VAT_WINDOW_CLOSING", "VAT_THRESHOLD_EXCEEDED", "VAT_THRESHOLD_NEAR", "WHT_WITHOUT_CERT", "WHT_CREDIT_OWED", "DOC_NUMBER_GAP", "EXPENSE_NO_ATTACHMENT", "DEPOSIT_UNCLEARED", "BAD_DEBT_NO_EVIDENCE", "ETAX_PROBLEM", "JV_UNAPPROVED", "JV_NEEDS_REVIEW", "LATE_MANUAL_ENTRY", "SUSPENSE_BALANCE", "BANK_UNRECONCILED", "NEGATIVE_CASH", "POS_UNPOSTED", "NEGATIVE_STOCK", "STOCK_ISSUE_NO_APPROVER", "DEFERRAL_NOT_RECOGNISED", "TAX_ADD_BACK", "TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", "FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING") | yes | - |
| `key` | string | yes | min length 1 · max length 120 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/audit/fix?check=TAXINV_INCOMPLETE&key=example%20key" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `audit.run`

**GET /audit/run** - Audit the books now: every deterministic check of the accounting audit engine (tax invoice missing buyer items, output VAT parked across months, payments withheld without a 50 bis certificate, POS bills not posted, document number gaps, expenses without attachments, entries in filed months, unreconciled bank lines, unapproved or flagged manual journals, late manual entries, input VAT near or past its claim window, WHT certificates owed by customers, VAT registration threshold, old deposits, add-back expenses, deferred revenue not recognised, goods issues without approver, bad debts without evidence, failed e-Tax sends, negative stock or cash, suspense balance). Returns one row per check (status, count, severity, law) and the totals; findings closed by a person with a reason are left out. · scope: `account.report.view` · read · AI tool: `account_audit_run`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `check` | enum("TAXINV_INCOMPLETE", "VAT_PARKED_PAST_MONTH", "FILED_MONTH_CHANGED", "INPUT_VAT_PAST_WINDOW", "INPUT_VAT_WINDOW_CLOSING", "VAT_THRESHOLD_EXCEEDED", "VAT_THRESHOLD_NEAR", "WHT_WITHOUT_CERT", "WHT_CREDIT_OWED", "DOC_NUMBER_GAP", "EXPENSE_NO_ATTACHMENT", "DEPOSIT_UNCLEARED", "BAD_DEBT_NO_EVIDENCE", "ETAX_PROBLEM", "JV_UNAPPROVED", "JV_NEEDS_REVIEW", "LATE_MANUAL_ENTRY", "SUSPENSE_BALANCE", "BANK_UNRECONCILED", "NEGATIVE_CASH", "POS_UNPOSTED", "NEGATIVE_STOCK", "STOCK_ISSUE_NO_APPROVER", "DEFERRAL_NOT_RECOGNISED", "TAX_ADD_BACK", "TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", "FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING") | no | Only this check. One of: TAXINV_INCOMPLETE, VAT_PARKED_PAST_MONTH, FILED_MONTH_CHANGED, INPUT_VAT_PAST_WINDOW, INPUT_VAT_WINDOW_CLOSING, VAT_THRESHOLD_EXCEEDED, VAT_THRESHOLD_NEAR, WHT_WITHOUT_CERT, WHT_CREDIT_OWED, DOC_NUMBER_GAP, EXPENSE_NO_ATTACHMENT, DEPOSIT_UNCLEARED, BAD_DEBT_NO_EVIDENCE, ETAX_PROBLEM, JV_UNAPPROVED, JV_NEEDS_REVIEW, LATE_MANUAL_ENTRY, SUSPENSE_BALANCE, BANK_UNRECONCILED, NEGATIVE_CASH, POS_UNPOSTED, NEGATIVE_STOCK, STOCK_ISSUE_NO_APPROVER, DEFERRAL_NOT_RECOGNISED, TAX_ADD_BACK, TAXINV_REPLACED_ORIGINAL_LIVE, RECEIPT_NO_PAYMENT_ROW, DEPOSIT_TAXINV_MISSING, BRANCH_CODE_UNKNOWN, FX_DOC_RATE_MISSING, GR_NO_VENDOR_INVOICE, APPROVAL_CHAIN_INCOMPLETE, MARKETPLACE_FEE_INVOICE_PENDING. |
| `severity` | enum("HIGH", "MEDIUM", "LOW") | no | Minimum severity: HIGH, MEDIUM or LOW (default LOW = everything). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/audit/run" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `audit.list`

**GET /audit** - Audit trail of this shop, newest first, with the before/after values that were recorded. · scope: `account.settings.manage` · read · AI tool: `account_settings_audit`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `targetId` | string | no | Only entries about this record id. · min length 1 |
| `action` | string | no | Action prefix, e.g. `account.doc` matches `account.doc.issue`. · max length 120 |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `take` | integer | no | 1-200. Default 50. · min 1 |
| `cursor` | string | no | `nextCursor` from the previous response. · min length 1 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/audit" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `bad-debt.summary`

**GET /bad-debt** - Allowance for doubtful accounts balance, receivables total, overdue receivable documents that could be written off, write-offs so far and the per-debtor amount tiers of the tax conditions for writing off bad debt (from the legal value table). · scope: `account.report.view` · read · AI tool: `account_bad_debt`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/bad-debt" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `books.retention`

**GET /books/retention** - Record-keeping duty before the shop deletes its data or cancels the service: how long this shop must keep its books and supporting documents (legal value table, shop-overridable), the last journal date and the keep-until date of every book, when the books were last downloaded, and the size of a download of this book (printable journal and ledger, CSV files, attachments). Download the ZIP from the web page /app/sys/{book}/account/export/books. · scope: `account.report.view` · read · AI tool: `account_books_retention`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/books/retention" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `branches.list`

**GET /branches** - Places of business of this book: the home branch from the company settings (00000 = head office) and the other registered branches (5-digit codes), plus the VAT return filing mode (SEPARATE default, COMBINED needs the Revenue Department's approval). · scope: `account.report.view` · read · AI tool: `account_branches`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/branches" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `categories.list`

**GET /categories** - Product/document categories of this accounting book. · scope: `account.product.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `includeArchived` | enum("true", "false") | no | "true" or "false". Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/categories" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `chart.get`

**GET /chart/{id}** - One account with its balance, this month's movement, the latest journal lines and what uses it. · scope: `account.journal.view` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/chart/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `chart.list`

**GET /chart** - The whole chart of accounts: a flat list, the 3-level tree and balances per account type. · scope: `account.journal.view` · read · AI tool: `account_chart_of_accounts`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |
| `q` | string | no | Free text: account code, Thai name or English name. · max length 200 |
| `includeArchived` | enum("true", "false") | no | "true" = also return deactivated accounts. Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/chart" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cheques.get`

**GET /cheques/{id}** - One cheque in the same shape as the list row. · scope: `account.cheque.manage` · read · AI tool: `account_get_cheque`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/cheques/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cheques.list`

**GET /cheques** - Cheques received or issued, with paging, plus a pending-amount summary and status counters. · scope: `account.cheque.manage` · read · AI tool: `account_list_cheques`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `direction` | enum("IN", "OUT") | yes | - |
| `status` | enum("ON_HAND", "DEPOSITED", "CLEARED", "BOUNCED", "ISSUED", "VOIDED") | no | - |
| `q` | string | no | max length 200 |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/cheques?direction=IN" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `collections.due`

**GET /collections/due** - Open invoices of the book with their automatic-reminder state at a date: which reminder rule is due today (ruleKey, null = none), automatic reminders already sent, and why reminders stopped. Nothing is sent. · scope: `account.doc.view` · read · AI tool: `account_collections_due`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Day (YYYY-MM-DD). Default: now. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/collections/due" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contact-groups.list`

**GET /contact-groups** - Custom contact groups of this accounting book, with member counts. · scope: `account.contact.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contact-groups" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.documents`

**GET /contacts/{id}/documents** - Documents of one contact, any type, newest first. · scope: `account.contact.view` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "TAX_INVOICE_ABB", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "PURCHASE", "EXPENSE", "PURCHASE_ORDER", "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED", "COMBINED_PAYMENT", "GOODS_ISSUE", "GOODS_ISSUE_RETURN", "COST_ADJUSTMENT", "WHT_CERT", "GOODS_RECEIPT") | no | - |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts/123/documents" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.link-suggestions`

**GET /contacts/{id}/link-suggestions** - Member and CRM records that might be the same person as this contact, guessed from phone/email/tax id. · scope: `account.contact.manage` · read · AI tool: `account_contact_link_suggestions`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts/123/link-suggestions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.get`

**GET /contacts/{id}** - One contact profile: header, info, KPI, latest documents, custom groups and links to member/CRM/chat. · scope: `account.contact.view` · read · AI tool: `account_get_contact`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.lookup-tax-id`

**GET /contacts/lookup-tax-id/{taxId}** - Look up a Thai juristic person by 13 digit tax id at the Department of Business Development (DBD). · scope: `account.contact.manage` · read · AI tool: `account_lookup_tax_id`

Path parameters: `taxId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts/lookup-tax-id/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.merge-candidates`

**GET /contacts/merge-candidates** - Pairs of contacts that look like duplicates (same tax id, same phone, or a very similar name). · scope: `account.contact.merge` · read · AI tool: `account_merge_candidates`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts/merge-candidates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `contacts.list`

**GET /contacts** - List contacts (customers and vendors) with the sidebar filters, search and paging. · scope: `account.contact.view` · read · AI tool: `account_search_contacts`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text: name, tax id, phone or email. · max length 200 |
| `group` | string | no | Sidebar group filter. Default: contacts that are not archived (equivalent to "all" minus "archived"). · max length 80 |
| `legalType` | enum("COMPANY", "PERSON") | no | - |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/contacts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `dashboard.series`

**GET /dashboard/series** - Income, expense and profit for the 12 months of one year, plus the previous year and the year on year change. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | no | Calendar year between 2000 and 2100. Default: the current year in Thailand. · min 2000 · max 2100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/dashboard/series" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `dashboard.get`

**GET /dashboard** - Everything the accounting home screen shows in one call: KPI, receivable and payable, cash, categories, pending work and recent documents. Same visibility as the home screen: cash (kpi.cashTotalSatang, cash) needs account.finance.manage or account.report.view and ledger income/expense (income, expense, topExpenseCategories) needs account.report.view - without them those keys are left out and `hidden` lists what was left out. · scope: `account.doc.view` · read · AI tool: `account_dashboard`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Read the numbers as of this Thai calendar day (`YYYY-MM-DD`). Default: today in Thailand. Balances, receivable, payable and overdue are all computed at this date. |
| `period` | string | no | Month `YYYY-MM` for the monthly blocks. Ignored when `asOf` is sent. Default: the month of `asOf`. |
| `year` | integer | no | Calendar year between 2000 and 2100. Default: the current year in Thailand. · min 2000 · max 2100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/dashboard" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `deferrals.list`

**GET /deferrals** - Deferred revenue schedules (annual memberships, courses, packages): total, start month, months, recognised so far, remaining and the month-by-month schedule with the journal entry of each posted month. · scope: `account.journal.view` · read · AI tool: `account_deferrals`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/deferrals" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `dimensions.list`

**GET /dimensions** - Projects and cost centres of the book (codes usable on documents and lines; carried to journal lines at posting). · scope: `account.report.view` · read · AI tool: `account_dimensions`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/dimensions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `doc-type-accounts.list`

**GET /doc-type-accounts** - The income/expense account used per document type when a document is posted. · scope: `account.mapping.manage` · read · AI tool: `account_doc_type_accounts`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/doc-type-accounts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.approval`

**GET /documents/{id}/approval** - Approval chain state of a document: matching rule, steps, who approved when, next step, rejected or complete. · scope: `account.doc.view` · read · AI tool: `account_document_approval`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/approval" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.attachments`

**GET /documents/{id}/attachments** - Files attached to one document. · scope: `account.doc.view` · read · AI tool: `account_document_files`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/attachments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.deposit-settlement`

**GET /documents/{id}/deposit-settlement** - What refunding or forfeiting a sales deposit receipt would do: the deposit's tax invoice number, the amount not yet deducted (with its VAT and base), the book's forfeit mode, whether it was already forfeited, and the legal warnings of each action. · scope: `account.doc.view` · read · AI tool: `account_deposit_settlement`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/deposit-settlement" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.deposits`

**GET /documents/{id}/deposits** - Deposits of this contact that can still be deducted from this document, with the amount already applied here. · scope: `account.doc.view` · read · AI tool: `account_document_deposits`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/deposits" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `etax.document`

**GET /documents/{id}/etax** - e-Tax by Time Stamp state of one document: whether its type is covered (tax invoice, debit note, credit note; receipts are not), state (NOT_SENT, QUEUED, SENT = awaiting the time-stamped copy, STAMPED = the shop recorded the stamped file, FAILED), the e-mail subject the system would use, buyer e-mail and tax id, informative warnings (no buyer e-mail, no buyer tax id, cancelled after sending) and every attempt with addresses, attachment name, size and SHA-256. · scope: `account.doc.view` · read · AI tool: `account_etax_status`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/etax" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.legal-warnings`

**GET /documents/{id}/legal-warnings** - Legal warnings of one sales document as the screen shows them before issuing: registry code, Thai message, citation, tag (V verified, U unsettled) and whether issuing needs `acknowledge`. For a full tax invoice this includes missing buyer name or address (s.86/4) and a business buyer without a 13-digit tax id; a walk-in buyer without a tax id gets a full tax invoice with no warning. · scope: `account.doc.view` · read · AI tool: `account_document_legal_warnings`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/legal-warnings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payments.list`

**GET /documents/{id}/payments** - Every payment recorded against this document, including the voided ones, with the totals of the document. · scope: `account.doc.view` · read · AI tool: `account_list_payments`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/payments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.pdf`

**GET /documents/{id}/pdf** - The document as a PDF file (base64), laid out like the printed document. A plain GET always returns a COPY and is recorded in the document's print history (channel PDF); it never uses up the original of a tax invoice. Only tax invoices carry a copy mark. To take or reprint the original use POST /documents/{id}/pdf (with an Idempotency-Key). Drafts and voided documents come back watermarked and are not recorded. · scope: `account.doc.view` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `request` | string | no | Only COPY (default) is accepted here. Originals are taken with POST /documents/{id}/pdf. · max length 20 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/pdf" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.print-link`

**GET /documents/{id}/print-link** - A link to the printable page of the document (open it, then print or save as PDF). The link always opens as a COPY (copy=1), so following it never uses up the original of a tax invoice, even if the document was a draft when the link was made. Asking for the link writes nothing; the print is recorded when somebody opens the page. The link opens for signed-in staff who may see the document. · scope: `account.doc.view` · read · AI tool: `account_document_print_link`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/print-link" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.send-preview`

**POST /documents/{id}/send/preview** - Render the message (shop template + variables) that would be sent for this document. Nothing is sent and no link is created. · scope: `account.doc.view` · read · AI tool: `account_preview_document_message`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | enum("EMAIL", "LINE") | yes | - |
| `purpose` | enum("DOCUMENT", "REMINDER") | no | - |
| `language` | enum("TH", "EN") | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/send/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"channel":"EMAIL"}'
```

#### `documents.send-status`

**GET /documents/{id}/send** - Whether this document can be sent to the customer by e-mail or LINE now (and why not), the public link, the send log (queued/sent/failed and 'opened' = the customer opened the public document link after it was sent; there is no tracking pixel) and the automatic-reminder stop reason. · scope: `account.doc.view` · read · AI tool: `account_document_send_status`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/send" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.wht-context`

**GET /documents/{id}/wht-context** - Withholding tax facts for paying or receiving this document: payer status (from the book's entity kind) and payee type (from the contact), the rate of every income type from the legal value table for that payer x payee x channel today (normal and e-WHT, with source, tag and expiry), the withholding base of the whole document (before VAT, only the lines that are withheld; goods lines excluded), what has been settled, the 1,000 baht per contract minimum, the gross-up formulas and whether the vendor is a withholding agent. Defaults from research, not legal advice. · scope: `account.doc.view` · read · AI tool: `account_wht_context`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123/wht-context" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.get`

**GET /documents/{id}** - One document in full: lines, payments, related documents, timeline, journal entries and attachments. · scope: `account.doc.view` · read · AI tool: `account_get_document`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.group-candidates`

**GET /documents/group-candidates** - Documents of this contact that can go into a billing note or combined payment. Documents that are already in another open group are returned too, with eligible false and the reason. · scope: `account.doc.view` · read · AI tool: `account_group_payment_candidates`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("BILLING_NOTE", "COMBINED_PAYMENT") | yes | BILLING_NOTE groups what customers owe you; COMBINED_PAYMENT groups what you owe vendors. |
| `contactId` | string | yes | Id of the customer or vendor. Only documents of one contact can be grouped. · min length 1 · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents/group-candidates?type=BILLING_NOTE&contactId=example%20contactId" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `documents.parse`

**POST /documents/parse** - Turn one line of free text into a document draft intent: type, contact candidates and amount. Reads only. · scope: `account.doc.view` · read · AI tool: `account_parse_quick_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `text` | string | yes | Free text in Thai or English, for example `invoice john 24900` or `ใบแจ้งหนี้ ณัฐพล 24900`. · min length 1 · max length 200 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/parse" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text":"example text"}'
```

#### `documents.list`

**GET /documents** - List documents of any type (sales and purchase side) with filters, paging and tab counters. · scope: `account.doc.view` · read · AI tool: `account_list_documents`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | string | no | Document type, or several separated by commas, for example `INVOICE,RECEIPT`. Omit for every type. · max length 400 |
| `tab` | string | no | Status tab of that document type, for example `paid` or `overdue`. Only valid together with exactly one `type`. · max length 40 |
| `status` | string | no | Filter by status instead of a tab: one status, several separated by commas, or `OVERDUE` / `ALL`. · max length 200 |
| `q` | string | no | Free text: document number, contact name or a word from an item description (tab counters match number and name only). · max length 200 |
| `contactId` | string | no | Only documents of this contact. · max length 40 |
| `refType` | string | no | Source model name of documents that flowed in from another system, for example `PosSale`. · max length 60 |
| `refId` | string | no | Id of the source record inside that system. Use together with `refType`. · max length 60 |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `page` | integer | no | Page number, 1 based. Default 1. · min 1 |
| `pageSize` | integer | no | Rows per page. Default 20, maximum 100; a larger value is clamped, not rejected. |
| `sort` | enum("recent", "issueDate", "docNo", "amount") | no | Sort order. Default `recent` (last updated first). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/documents" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `dorm.deposit-check`

**GET /dorm/deposit-check** - Security deposits of the dorm leases linked to this book checked against the limits under which a residential deposit is not income of the landlord (deposit at most N times the monthly rent and contract at most M years; values come from the legal table). · scope: `account.report.view` · read · AI tool: `account_dorm_deposit_check`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/dorm/deposit-check" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `echo-by-id`

**GET /echo/{id}** - Echo back the id captured from the path (used to verify path parameters). · scope: `account.doc.view` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/echo/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `etax.file`

**GET /etax/files/{id}** - One stored e-Tax file (the PDF that was sent, or the time-stamped copy) as base64, with its SHA-256 and whether the stored bytes still match it. · scope: `account.doc.view` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/etax/files/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `etax.settings`

**GET /etax/settings** - e-Tax Invoice by Time Stamp settings of this book (no service provider): on/off, send automatically on issue, the sender address the shop registered with the Revenue Department, the time-stamp system address in cc, subject date format, the shop's own declaration that it is listed, the transport the system would use (CAPTURE outside production = nothing is really sent), and the legal value rows of the scheme with source, tag and check date. Also the disabled provider extension point (e-Tax Invoice signed with a digital certificate through a service provider). · scope: `account.settings.manage` · read · AI tool: `account_etax_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/etax/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `favorites.list`

**GET /favorites** - Saved document templates (favourites) of this accounting book. · scope: `account.doc.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/favorites" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `files.list`

**GET /files** - Document vault files with paging, plus the folder list and per-tab counters. · scope: `account.document.manage` · read · AI tool: `account_list_files`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `tab` | enum("all", "unlinked", "linked", "archived") | no | "all" (default), "unlinked", "linked" or "archived" (soft-deleted files). |
| `folder` | string | no | max length 120 |
| `q` | string | no | Free text: file name or uploader name. · max length 200 |
| `type` | string | no | Document type hint stored on the file. · max length 60 |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | 1-100. Default 20. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/files" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reconcile.statement-mapping`

**GET /finance-accounts/{id}/statement-mapping** - The shop's own column mapping of statement files for this bank account (null = none). · scope: `account.reconcile` · read · AI tool: `account_statement_mapping`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance-accounts/123/statement-mapping" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `finance-accounts.statement`

**GET /finance-accounts/{id}/statement** - Ledger movements of one finance channel between two dates, with a running balance. Supports CSV. · scope: `account.finance.manage` · read · AI tool: `account_finance_statement`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance-accounts/123/statement" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `finance-accounts.get`

**GET /finance-accounts/{id}** - One finance channel with its opening balance entries. · scope: `account.finance.manage` · read · AI tool: `account_get_finance_account`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance-accounts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `finance-accounts.list`

**GET /finance-accounts** - Every cash/bank/e-wallet/petty-cash channel with its balance, grouped by kind. · scope: `account.finance.manage` · read · AI tool: `account_finance_balances`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance-accounts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `finance.calendar`

**GET /finance/calendar** - Cash in/out per day of one month, with the documents behind each amount. · scope: `account.finance.manage` · read · AI tool: `account_cash_calendar`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | Month `YYYY-MM`. Default: the current month in Thailand. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance/calendar" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `finance.overview`

**GET /finance/overview** - The finance overview screen in one call: tracked accounts, cash calendar, cash position, reconcile block and cheque badges. · scope: `account.finance.manage` · read · AI tool: `account_finance_overview`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | Month `YYYY-MM`. Default: the current month in Thailand. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/finance/overview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `fx.open-items`

**POST /fx/open-items** - Open foreign-currency receivables and payables at a date, their baht carrying amount, and (when closing rates are given) the unrealised exchange difference at the closing rate (NPAEs 21.8). Nothing is posted. · scope: `account.report.view` · read · AI tool: `account_fx_open_items`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Day (YYYY-MM-DD). Default: today. |
| `closingRates` | object | no | Closing rate per currency, e.g. {"USD":"35.10"} (baht per unit). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/fx/open-items" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `fx.settings`

**GET /fx/settings** - Exchange-rate method of the book (BOT_REF default or BANK_BUY + bank name) and the legal-table rows: which rate sources the law accepts on a foreign-currency tax invoice and how many days the rate date may differ from the document date. · scope: `account.report.view` · read · AI tool: `account_fx_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/fx/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `goods-receipts.settings`

**GET /goods-receipts/settings** - Over-receipt tolerance and invoice price tolerance (%) of the 3-way match warnings (0 = warn on any difference). · scope: `account.settings.manage` · read · AI tool: `account_gr_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/goods-receipts/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `help.glossary`

**GET /help/glossary** - Plain-Thai explanations of the accounting terms used across this API (same text the UI shows in its tooltips). · scope: `account.doc.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/help/glossary" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `import.template`

**GET /import/template** - Download an empty CSV template with example rows for one import kind. Supports CSV. · scope: `account.import` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("documents_revenue", "documents_expense", "contacts", "products", "chart_of_accounts") | yes | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/import/template?kind=documents_revenue" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `inbox.draft-expenses`

**GET /inbox/drafts** - Expense drafts from bills in the inbox that were already read: vendor match (existing contact by tax id, else a new vendor created only on confirmation), lines and VAT, the input VAT claim mode with its reason code (full tax invoice to this shop = claim; missing items = pending or not claimable), a withholding suggestion from the legal table (income type x payer x payee, minimum per contract, base before VAT) with its certainty, and duplicate detection (same vendor, bill number and amount = no second draft). Missing fields are listed instead of guessed; text on a bill is treated as data, never as an instruction. Through the assistant each ready draft becomes a proposal the person confirms. · scope: `account.expense.view` · read · AI tool: `account_inbox_draft_expenses`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `fileId` | string | no | One inbox file. Default: every read bill not yet linked (newest 10). · max length 40 |
| `incomeType` | enum("M40_1", "M40_2", "M40_3", "M40_4", "M40_5", "M40_6", "M40_7", "M40_8") | no | Withholding income type the person stated (M40_1 … M40_8). Omit if unknown — the draft then says it is needed. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/inbox/drafts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `inbox.get`

**GET /inbox** - Inbox in one call: counters, the files still waiting to become documents (with AI-extracted fields) and the shop inbox email address. · scope: `account.document.manage` · read · AI tool: `account_inbox`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/inbox" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `integrations.overview`

**GET /integrations/overview** - How this book is linked to POS, dorm/hotel, members, HR and inventory: connected or not, last journal entry posted from each, entries in the last 30 days, items still to post where a reader exists (POS bills), and where to fix it. · scope: `account.report.view` · read · AI tool: `account_integration_overview`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/integrations/overview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journal.get`

**GET /journal/{id}** - One journal entry with every line, the account behind each line and its reversal links. · scope: `account.journal.view` · read · AI tool: `account_get_journal`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/journal/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journal.list`

**GET /journal** - Journal entries with paging, plus entry counts per book and debit/credit totals for the filtered range. · scope: `account.journal.view` · read · AI tool: `account_list_journal`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `range` | enum("all", "this_month", "last_month", "this_quarter", "this_year") | no | Preset date range. Default "all" (every entry ever posted). Ignored when from/to are given. |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `book` | enum("SALES", "PURCHASES", "RECEIPTS", "PAYMENTS", "GENERAL") | no | Journal book filter. |
| `needsReview` | enum("true", "false") | no | "true" = only entries flagged for review. |
| `q` | string | no | Free text: journal number or memo. · max length 200 |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | 1-200. Default 20. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/journal" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `legal.lookup`

**GET /legal/lookup** - Thai tax and accounting legal values of this book at a date, from the system's legal value table and warning registry only: rows in effect (value, effective dates, the shop's own setting or the system default, public citation) and related registry warnings, each with `certainty` (VERIFIED, SYSTEM_DEFAULT, SHOP_SETTING) and a ready Thai `statementTh`. Pick `table` or pass the question in `q`; no match returns covered=false with the Thai 'not covered' sentence. Without both, lists the tables. · scope: `account.tax.view` · read · AI tool: `account_legal_lookup`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `table` | enum("vat", "wht", "deadline", "book", "compliance", "input_vat_late_claim", "receipt_duty", "wht_minimum", "wht_form", "etax_ts") | no | Which table: vat, wht, deadline, book, compliance, input_vat_late_claim, receipt_duty, wht_minimum, wht_form, etax_ts. |
| `q` | string | no | The user's question in Thai or English, used to pick tables when `table` is not given. · max length 200 |
| `date` | string | no | Thai calendar day the value must be in effect. Default today. |
| `incomeType` | string | no | WHT tables only: income type code, for example M40_8. · max length 20 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/legal/lookup" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `legal.warnings`

**GET /legal/warnings** - The system's legal warning registry: every warning code with its Thai title, a ready Thai statement worded by certainty (VERIFIED with citation, SYSTEM_DEFAULT as a system default to check with the accountant), the public citation and whether acting on it needs a human acknowledgement. Filter by `code` or text `q`; paged. · scope: `account.tax.view` · read · AI tool: `account_legal_warnings`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | One registry code. |
| `q` | string | no | Search text in code, title or statement. · max length 100 |
| `page` | integer | no | Page, 40 per page. Default 1. · min 1 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/legal/warnings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `links.list`

**GET /links** - Systems that post into accounting (POS, chat, bookings, ...): link status, options and this month's volume. · scope: `account.settings.manage` · read · AI tool: `account_connections`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/links" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `mappings.list`

**GET /mappings** - Posting rules: which ledger account each system key (AR, AP, VAT_OUTPUT, ...) posts to. · scope: `account.mapping.manage` · read · AI tool: `account_mappings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/mappings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `marketplace.preview`

**POST /marketplace/{platform}/preview** - Read a settlement file with the saved mapping: first 20 rows, new vs already imported orders, totals (sales, seller/platform vouchers, output VAT, fees, shipping, payout, difference, claimable input VAT) and the warnings. Nothing is saved. · scope: `account.import` · read · AI tool: `account_preview_marketplace_file`

Path parameters: `platform` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `text` | string | yes | The CSV file content (UTF-8 text). · min length 1 · max length 4194304 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/marketplace/123/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text":"example text"}'
```

#### `marketplace.imports`

**GET /marketplace/imports** - Marketplace file imports of the book (draft / posted / voided) with totals. · scope: `account.import` · read · AI tool: `account_marketplace_imports`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/marketplace/imports" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `marketplace.mappings`

**GET /marketplace/mappings** - Column mappings of marketplace settlement files per platform (Shopee, Lazada, TikTok Shop, other), the bank account receiving payouts and whether the platform's tax invoice for its fees was received. No platform preset is verified yet (no real sample file); API connections are not available. · scope: `account.import` · read · AI tool: `account_marketplace_mappings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/marketplace/mappings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `month-close.prepare`

**GET /month-close/{period}/pack** - The month-close pack of one period: every step's tool call in checklist order with closing the period last (`proposals[] = { tool, args, title }`). Through the assistant this becomes one batch of proposals the owner or accountant confirms item by item or all at once (closing the period always needs the two-step confirmation). Over REST it is returned for review only. Calling it again for an unchanged book returns the same pack. · scope: `account.period.close` · read · AI tool: `account_month_close_prepare`

Path parameters: `period` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/month-close/123/pack" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `month-close.status`

**GET /month-close/{period}** - Month-close checklist of one period, in order: bank reconciliation per account, high-severity audit findings, depreciation, deferred revenue recognition, recurring documents, unposted POS bills, adjusting entries (suspense, flagged, unapproved manual journals), PP30 draft numbers, PND/50 bis certificates, period lock. Each step has state (DONE, NEEDS_ACTION, BLOCKED, NOT_APPLICABLE) with the Thai reason, the numbers and the assistant tool calls that would do it. Nothing is filed with any authority; the PP30/PND numbers are a draft for the shop's accountant. · scope: `account.period.close` · read · AI tool: `account_month_close_status`

Path parameters: `period` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/month-close/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `overview.get`

**GET /overview** - Revenue or expense overview: 12 month bars split by payment status, documents issued, top contacts, top products and top categories. · scope: `account.doc.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `side` | enum("revenue", "expense") | yes | Which side to look at: `revenue` (money in) or `expense` (money out). |
| `year` | integer | no | Calendar year between 2000 and 2100. Default: the current year in Thailand. · min 2000 · max 2100 |
| `issuedRange` | enum("this-month", "last-month", "this-year") | no | Period of the `issued` card. Default `this-month`. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/overview?side=revenue" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payment-files.content`

**GET /payment-files/{id}/content** - The saved file text of a payment-list file (exactly as created, with its sha256) for download. · scope: `account.payment.record` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/payment-files/123/content" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payment-files.preview`

**POST /payment-files/preview** - Preview a payment-list file (the shop's own format) without saving: per bill the outstanding amount, expected withholding tax (same default as the payment panel), transfer amount = outstanding - WHT, payee bank details and what is missing, bills already in another active file, the batch total and count, validation errors, and the file text. Nothing is sent to any bank. · scope: `account.payment.record` · read · AI tool: `account_preview_payment_file`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `groupId` | string | no | Combined-payment document id: every child bill with an outstanding balance. · max length 40 |
| `docIds` | array of string | no | Vendor bill / expense ids to pay. |
| `templateId` | string | no | File template id. Default: generic-csv. · max length 40 |
| `payDate` | string | no | Transfer date written in the file (YYYY-MM-DD). Default: today. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-files/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `payment-files.templates`

**GET /payment-files/templates** - Payment-list file templates of the shop (delimited or fixed-width columns, header/trailer rows) and the debit account placed in the header. Templates are defined by the shop; none is a bank's verified format. · scope: `account.payment.record` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/payment-files/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payment-files.list`

**GET /payment-files** - Payment-list files of the book with status: PREPARED (file made), SENT (the user marked it as given to the bank), PAID (every bill's payment is recorded and matched to the bank statement), VOIDED. Pass id for one file with its rows. · scope: `account.payment.record` · read · AI tool: `account_payment_files`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `id` | string | no | max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/payment-files" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payment-requests.list`

**GET /payment-requests** - Payment (PromptPay) links created for one document, newest first. The capability token is never returned. · scope: `account.doc.view` · read · AI tool: `account_list_payment_requests`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `documentId` | string | yes | min length 1 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/payment-requests?documentId=example%20documentId" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `periods.checklist`

**GET /periods/{key}/checklist** - The pre-close checklist of one period: suspense account, flagged entries, reconciliation and VAT. · scope: `account.period.close` · read · AI tool: `account_period_checklist`

Path parameters: `key` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/periods/123/checklist" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `periods.closing-pack`

**GET /periods/{key}/closing-pack** - Closing pack of a month as a ZIP (base64): trial balance, general ledger, journal book, receivable/payable subsidiary ledgers, PP30 draft, purchase tax report and the attachments list - every statement labelled as a draft. · scope: `account.report.view` · read

Path parameters: `key` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/periods/123/closing-pack" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `periods.filed-differences`

**GET /periods/{key}/filed-differences** - Entries dated into a month after it was marked filed: for VAT (PP30) every posting into the month that changed output, input or parked VAT after the filing time, with document, effect, who and whether the legal warning was acknowledged; for withholding tax (PND3/53) every certificate issued or cancelled in the month after it was marked filed. Also returns the mark/unmark history. Totals are what an additional filing would add. · scope: `account.journal.view` · read · AI tool: `account_filed_differences`

Path parameters: `key` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/periods/123/filed-differences" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `periods.signoffs`

**GET /periods/{key}/signoffs** - Joint period close of a month: the accountant's approval and the owner's acknowledgement (with history), next to the month-close checklist status. · scope: `account.journal.view` · read · AI tool: `account_period_signoffs`

Path parameters: `key` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/periods/123/signoffs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `periods.list`

**GET /periods** - Accounting periods with their status, entry count, who closed them and whether VAT was filed. · scope: `account.report.view` · read · AI tool: `account_list_periods`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/periods" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `petty-cash.list`

**GET /petty-cash** - Petty cash boxes with their balance and the amount currently awaiting reimbursement. · scope: `account.finance.manage` · read · AI tool: `account_petty_cash`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/petty-cash" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `ping`

**GET /ping** - Check that the API key works and see which accounting book it is bound to. · scope: `account.doc.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/ping" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.outstanding`

**GET /points/outstanding** - Loyalty points still outstanding at the end of a day (the period end), per point system, with their value at the redemption rate, for the accountant's choice between booking a liability or recognising a discount when used. · scope: `account.report.view` · read · AI tool: `account_points_outstanding`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Period end day. Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/points/outstanding" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `pos.daily-reconciliation`

**GET /pos/daily-reconciliation** - Daily reconciliation of point of sale takings against the ledger: per Thai calendar day the money received by POS (bill totals + tips), the debit total of the posted sales entries, bills not posted and the difference. Also legal warnings for cash register approval, tips, unposted bills and cash over/short. · scope: `account.report.view` · read · AI tool: `account_pos_daily_recon`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/pos/daily-reconciliation" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `pos.shift-variances`

**GET /pos/shift-variances** - Closed POS shifts (and manager recounts of force-closed shifts) whose counted cash differs from expected, with who counted, the note and whether the over/short is already posted to the ledger. · scope: `account.report.view` · read · AI tool: `account_pos_shift_variances`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/pos/shift-variances" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `pos.unposted-bills`

**GET /pos/unposted-bills** - Paid bills of the point of sale systems linked to this book that have no sales journal entry yet (default: last 31 days), with age in days. Abbreviated tax invoices must reach the sales tax report as a daily total within 3 working days. · scope: `account.report.view` · read · AI tool: `account_pos_unposted`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/pos/unposted-bills" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `postings.list`

**GET /postings** - Postings from other systems (POS sales, refunds and voids, gift card sales, deposit slips, online orders, CRM) that failed or are stuck before reaching this book, newest first: state (FAILED, RETRYING, STUCK or ACKED), attempts, the last error with a Thai hint, whether the row blocks closing its month, and a reference. Also lists approved payroll runs that were never posted to this book (net amount only for callers who may see payroll). · scope: `account.report.view` · read · AI tool: `account_posting_issues`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `limit` | integer | no | Most recent rows to return (default 200). · min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/postings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `print.templates`

**GET /print/templates** - Print templates (STANDARD, COMPACT, WITH_IMAGES, CLASSIC), the book default template and language (TH/EN - a tax invoice may be in Thai or English but always in baht), per-document-type overrides, signer name/title and whether stamp/signature images are set. · scope: `account.doc.view` · read · AI tool: `account_print_templates`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/print/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `products.bundle`

**GET /products/{id}/bundle** - Recipe of one bundle product: its components and quantities. · scope: `account.product.view` · read · AI tool: `account_product_bundle`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/products/123/bundle" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `products.movements`

**GET /products/{id}/movements** - Stock movements (issue/return) of one product, newest first. · scope: `account.product.view` · read · AI tool: `account_product_movements`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/products/123/movements" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `products.opening-lots`

**GET /products/{id}/opening-lots** - Opening balance lots of one product (quantity and unit cost per lot). · scope: `account.product.view` · read · AI tool: `account_opening_stock`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/products/123/opening-lots" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `products.get`

**GET /products/{id}** - One product/service/bundle in full: accounts, bundle recipe, opening lots and inventory link. · scope: `account.product.view` · read · AI tool: `account_get_product`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/products/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `products.list`

**GET /products** - List goods, services and bundles with type/sub-tab filters, search, category and paging. · scope: `account.product.view` · read · AI tool: `account_search_products`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("GOODS", "SERVICE", "BUNDLE") | no | Omit to get every type. |
| `sub` | enum("active", "archived") | no | Default "active". |
| `q` | string | no | max length 200 |
| `category` | string | no | max length 120 |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/products" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `purchase-orders.receipt-status`

**GET /purchase-orders/{id}/receipt-status** - Ordered, received (issued goods receipts) and remaining quantity per purchase-order line, and the goods receipts of the order. · scope: `account.expense.view` · read · AI tool: `account_po_receipt_status`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/purchase-orders/123/receipt-status" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reconcile.aliases`

**GET /reconcile/aliases** - Payer names on bank statements that the shop confirmed as a contact (learned from accepted matches or added by hand). · scope: `account.reconcile` · read · AI tool: `account_bank_aliases`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `contactId` | string | no | max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reconcile/aliases" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reconcile.bank-formats`

**GET /reconcile/bank-formats** - Bank statement CSV formats the importer knows (verified = tested against a real sample file kept in the code base; unverified = written from common layouts) plus the generic column mapper fields. Direct bank feeds (API) are not available yet. · scope: `account.reconcile` · read · AI tool: `account_bank_formats`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reconcile/bank-formats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reconcile.channels`

**GET /reconcile/channels** - Bank/e-wallet channels that can be reconciled (linked to the chart of accounts). · scope: `account.reconcile` · read · AI tool: `account_reconcile_channels`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reconcile/channels" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reconcile.get`

**GET /reconcile** - Bank reconciliation of one channel and month: summary, bank statement lines and system entries. · scope: `account.reconcile` · read · AI tool: `account_reconcile_status`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `financeAccountId` | string | yes | min length 1 |
| `period` | string | yes | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reconcile?financeAccountId=example%20financeAccountId&period=example%20period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `recurring.runs`

**GET /recurring/{id}/runs** - Documents that one recurring rule has already produced, newest first. · scope: `account.doc.view` · read · AI tool: `account_recurring_runs`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/recurring/123/runs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `recurring.list`

**GET /recurring** - Recurring document rules: schedule, next run and template summary. · scope: `account.doc.view` · read · AI tool: `account_list_recurring`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/recurring" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reminders.settings`

**GET /reminders/settings** - Automatic payment reminder rules of the book (off by default): days relative to the due date, maximum automatic reminders per document, quiet hours (Thai time), channel, and the four message templates (TH/EN x document/reminder). · scope: `account.settings.manage` · read · AI tool: `account_reminder_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reminders/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.aging`

**GET /reports/aging** - Receivable (AR) or payable (AP) aging per contact, bucketed by days overdue. Supports CSV. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `direction` | enum("AR", "AP") | yes | - |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |
| `contactId` | string | no | min length 1 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/aging?direction=AR" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.balance-sheet`

**GET /reports/balance-sheet** - Balance sheet at the end of one period: assets, liabilities and equity (incl. retained earnings). Supports CSV. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | yes | asOf. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/balance-sheet?asOf=example%20asOf" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.branch-tax`

**GET /reports/branch-tax** - Sales tax and purchase tax report of ONE place of business for a tax month (rows of documents issued/received at that branch; rows without a source document belong to the home branch). · scope: `account.report.view` · read · AI tool: `account_branch_tax_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | Tax month. Default: this month. |
| `branch` | string | yes | Branch code (5 digits). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/branch-tax?branch=example%20branch" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.cash-book`

**GET /reports/cash-book** - Cash receipts and payments report on the cash basis, from the general ledger: every journal entry that moves money in or out of the book's cash and bank accounts (credit sales appear only when the money comes in, transfers between the shop's own money accounts are left out, owner capital and withdrawals are listed apart), with daily and monthly totals. This is the daily income and expense report an individual shop that is not VAT registered has to keep; the column layout has not been compared with the Revenue Department's annex form. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/cash-book" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.cash-flow`

**GET /reports/cash-flow** - Cash flow (direct method) split into operating, investing and financing, reconciled to the cash accounts. Supports CSV. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | from. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |
| `to` | string | yes | to. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/cash-flow?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.dbd-export`

**GET /reports/dbd-export** - Statements laid out on the line items of the DBD notice on minimum line items in financial statements (2566): form 2 (limited company) or form 1 (registered partnership), chosen from the book's entity type. Balance sheet (section 1) and income statement by function, multi-step (section 2.7) with current and prior-period amounts, the accounts summed into each line, accounts with a balance that are not mapped to a line, and reconciliation checks against the books (assets, liabilities, equity, net profit, balance-sheet balance, equity statement). It is an export for the bookkeeper to fill DBD e-Filing - NOT a filing file, not XBRL, and cannot be uploaded. Draft for the bookkeeper/auditor. CSV: sheet=bs|pl|equity|unmapped|checks. · scope: `account.report.view` · read · AI tool: `account_dbd_export`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Last month of the statements (YYYY-MM). Default: this month. |
| `form` | enum("1", "2") | no | Force form 1 (partnership) or 2 (company). Default: from the entity type. |
| `compare` | enum("true", "false") | no | - |
| `sheet` | enum("bs", "pl", "equity", "unmapped", "checks") | no | CSV only: which sheet. Default bs. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/dbd-export" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.dbd-mapping`

**GET /reports/dbd-mapping** - The shop's account -> DBD statement line mapping rows (form, account code or range, line such as BS:1.1 or PL:5), the system default rows and the valid line keys per form. Shop rows win over defaults; the narrowest range wins. · scope: `account.report.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/dbd-mapping" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.equity`

**GET /reports/equity** - Statement of changes in owner's equity from the start of the fiscal year to the given month: opening balance, capital contributed, withdrawals/drawings, retained earnings allocations (dividends, prior-period corrections), net profit, closing balance per equity account plus retained earnings. Comparative figures for the same span of the prior fiscal year are included by default (compare=false to omit). Closing total reconciles to the balance sheet's total equity. Draft for the bookkeeper/auditor. · scope: `account.report.view` · read · AI tool: `account_equity_statement`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `to` | string | no | Last month of the statement. Default: this month. |
| `compare` | enum("true", "false") | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/equity" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.general-ledger`

**GET /reports/general-ledger** - General ledger of one account between two dates: opening balance, every line and a running balance. Supports CSV. · scope: `account.journal.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `accountId` | string | yes | min length 1 |
| `from` | string | yes | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | yes | to (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/general-ledger?accountId=example%20accountId&from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.journal-book`

**GET /reports/journal-book** - The journal book in full form: every entry of the range with every line (account code and name, description, debit, credit), in date order, with the report header (business name, tax id, branch, kind of book). Paged by entries; read every page for the whole book. Supports CSV (one row per line). · scope: `account.journal.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | yes | to (Thai calendar day, YYYY-MM-DD). |
| `book` | enum("SALES", "PURCHASES", "RECEIPTS", "PAYMENTS", "GENERAL") | no | One journal book. Omit for every book. |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | Entries per page, 1-500. Default 200. Read every page to get the whole book; nothing is cut. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/journal-book?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.parked-vat`

**GET /reports/parked-vat** - Output VAT still parked per invoice (goods awaiting a tax invoice, services awaiting payment), with age and the legal warning for goods VAT parked past the invoice's month. · scope: `account.tax.view` · read · AI tool: `account_parked_vat`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |
| `onlyPastMonth` | boolean | no | Only invoices whose goods VAT is still parked after the invoice's month. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/parked-vat" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.pending-input-vat`

**GET /reports/pending-input-vat** - Input VAT parked while waiting for the vendor's tax invoice, per purchase document, with age, the last tax month it can still be claimed in (legal window) and a warning when that month has passed. · scope: `account.tax.view` · read · AI tool: `account_pending_input_vat`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/pending-input-vat" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.profit-loss-by-dimension`

**GET /reports/profit-loss-by-dimension** - Profit and loss split into one column per project (or cost centre) plus 'unassigned'; columns add up to the whole book. With `code` ("" = unassigned) returns the single P&L filtered to that code. · scope: `account.report.view` · read · AI tool: `account_pl_by_dimension`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First month (YYYY-MM). |
| `to` | string | yes | Last month (YYYY-MM). |
| `dimension` | enum("project", "costCentre") | no | - |
| `code` | string | no | max length 20 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/profit-loss-by-dimension?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.profit-loss`

**GET /reports/profit-loss** - Profit and loss: revenue, cost of goods sold and expenses, with gross and net profit. Supports CSV. · scope: `account.report.view` · read · AI tool: `account_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | from. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |
| `to` | string | yes | to. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |
| `compare` | enum("true", "false") | no | "true" = also return the previous period of the same length. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/profit-loss?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.purchase-tax`

**GET /reports/purchase-tax** - Purchase tax report (input VAT report) of one tax month: header (business name, tax id, head office or branch, tax month) with warnings; one row per purchase tax invoice claimed in the month, numbered from 1 each month and ordered by the date received, with the vendor's invoice date and number, vendor name, tax id and branch, value, VAT and notes (late-claim note, credit/debit note references, cancellations); manual journal adjustments on the input VAT account; reconciliation (report total = input VAT ledger movement = PP30 input VAT; value x rate ~= VAT per row); and, outside the report total, non-claimable input VAT by reason and input VAT still waiting for the vendor's tax invoice. Supports CSV. · scope: `account.tax.view` · read · AI tool: `account_purchase_tax_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | period (accounting period, `YYYY-MM`). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/purchase-tax?period=example%20period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.revenue-without-vat`

**GET /reports/revenue-without-vat** - Revenue that carried no VAT, per month: issued sales documents and POS bills, one row per line with no VAT, grouped as EXEMPT (line marked exempt), ZERO_RATED (0% line on a VAT document) or UNTAXED (document without VAT, no reason given - what a VAT-registered shop must check). Credit notes count negative; receipts and tax invoices issued from an invoice are counted at the invoice. · scope: `account.tax.view` · read · AI tool: `account_revenue_without_vat`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First month, `YYYY-MM`. |
| `to` | string | yes | Last month, `YYYY-MM` (inclusive). At most 24 months after `from`. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/revenue-without-vat?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.subsidiary-ledger`

**GET /reports/subsidiary-ledger** - Subsidiary ledger of receivables (AR) or payables (AP) per contact, taken from the general ledger: opening, debit, credit and closing per contact; the totals equal the control account. With contactId also the lines of that contact. Supports CSV. · scope: `account.journal.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `side` | enum("AR", "AP") | yes | AR = receivables per customer, AP = payables per vendor. |
| `from` | string | yes | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | yes | to (Thai calendar day, YYYY-MM-DD). |
| `contactId` | string | no | One contact: also return its lines with a running balance. `none` = lines without a contact. · min length 1 · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/subsidiary-ledger?side=AR&from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.tax-add-back`

**GET /reports/tax-add-back** - Expenses that may have to be added back for income tax (Revenue Code s.65 ter): every account flagged with its subsection and the amount of the accounting period, the part to add back where the system can tell (whole amount, or the part above a cap), the entertainment cap helper (0.3% of revenue or paid-up capital, whichever is higher, at most 10 million baht; gifts above 2,000 baht per person per occasion), the donation helper (2% of net profit, estimated from the book unless netProfitSatang is given) and the passenger car rental helper (36,000 baht per car per month or 1,200 per car per day including VAT; needs carMonths/carDays). Helpers are suggestions only and are never posted. It does not compute taxable profit or tax payable. · scope: `account.report.view` · read · AI tool: `account_tax_add_back`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `paidUpCapitalSatang` | integer | no | Paid-up capital at the period end in satang; default = balance of account 3000. · min 0 · max 1000000000000 |
| `netProfitSatang` | integer | no | Net profit before donations given by the bookkeeper, in satang; default = an estimate from the book (revenue - all expenses + donations of the period). · min -1000000000000 · max 1000000000000 |
| `carMonths` | integer | no | Passenger cars rented x months in the period (for the monthly rental cap). · min 0 · max 100000 |
| `carDays` | integer | no | Passenger cars rented x days, for cars rented by the day (daily cap). · min 0 · max 1000000 |
| `carRentSatang` | integer | no | Rental paid for passenger cars in the period, in satang; default = all accounts flagged s.65 ter (20). · min 0 · max 1000000000000 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/tax-add-back" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.trial-balance`

**GET /reports/trial-balance** - Trial balance: opening, movement and closing debit/credit per account, with a balanced flag. Supports CSV. · scope: `account.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | from. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |
| `to` | string | yes | to. Accepts `YYYY-MM` (whole month) or `YYYY-MM-DD` (the month that day falls in). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/trial-balance?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.vat-pp30`

**GET /reports/vat-pp30** - Monthly VAT return (PP30) with every line: sales at the standard rate, zero rated and exempt sales, output VAT, purchases and input VAT, credit brought forward from the previous month (with where it came from), net payable or excess, the filing deadlines, reconciliation to the VAT ledger accounts and the filed or additional returns of the month. Supports CSV (filing layout). · scope: `account.tax.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | period (accounting period, `YYYY-MM`). |
| `carryForwardSatang` | integer | no | Try another credit brought forward, in satang, without saving it. Default: the remembered credit from the previous month. · min 0 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/reports/vat-pp30?period=example%20period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `review.queue`

**GET /review-queue** - The accountant's 'to review' queue: flagged journal entries, manual journal entries not approved yet, open review notes on documents/entries/periods, and medium/high findings of the book audit. Counts are totals; at most 50 items per source are listed. · scope: `account.journal.view` · read · AI tool: `account_review_queue`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `withAudit` | one of several shapes | no | Include book-audit findings (slower). Default true. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/review-queue" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.assistant-limits`

**GET /settings/assistant-limits** - Per-role amount limit for postings the AI assistant proposes on behalf of someone in that accounting role (and that someone in that role may confirm for the assistant). A role without a shop value uses each member's own approval cap; no cap means no limit. An internal control of the shop, not a legal rule. · scope: `account.settings.manage` · read · AI tool: `account_assistant_limits`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/assistant-limits" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.compliance`

**GET /settings/compliance** - Legal values that are not tax rates, with source, confidence tag and check date: minimum years to keep books and documents, the suggested keeping period, the dorm security deposit limits (times the monthly rent, contract years). Also how POS tips are booked (LIABILITY, REVENUE_VAT or STAFF_DIRECT) with its warning. · scope: `account.doc.view` · read · AI tool: `account_compliance_values`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/compliance" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.documents`

**GET /settings/documents** - Per document type: number pattern and next number (with a live example), due days, notes, public link and print template. · scope: `account.settings.manage` · read · AI tool: `account_document_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/documents" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.permissions.get`

**GET /settings/permissions** - Roles and the people who have accounting access, with the permission matrix and approval caps. · scope: `account.settings.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/permissions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.policy`

**GET /settings/policy** - Accounting policy: fiscal year, day bookkeeping started (with the first fiscal period and a warning when it is shorter than 12 months), VAT timing, withholding tax defaults, date lock, duplicate rules and report emails. · scope: `account.settings.manage` · read · AI tool: `account_policy`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/policy" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.tax.deadlines`

**GET /settings/tax/deadlines** - Upcoming filing deadlines of this book (VAT return PP30 and withholding tax returns PND1/2/3/53/54) for the tax month that is due next: paper and online dates and days left, computed from the effective-dated filing deadline table (the online extension stops by itself when its row expires). `calendar` is the shop's tax calendar: the monthly returns that apply (PP30 only when VAT registered) plus the next annual ones by entity kind: PND50/PND51 and the financial statement filing for juristic persons, PND90/PND94 for individuals and ordinary partnerships - with the rule text, source and tag of each date. Reminders only; the system does not file. · scope: `account.doc.view` · read · AI tool: `account_tax_deadlines`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Read the table as in effect on this Thai calendar day (YYYY-MM-DD). Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/tax/deadlines" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.tax`

**GET /settings/tax** - Business entity kind of this book and the effective-dated legal value tables (VAT rate, withholding tax rates by income type x payer x recipient x channel, filing deadlines incl. the online extension): every row with its value, effective range, source, confidence tag and checked date, which row is in effect, and warnings. System defaults are research, not legal advice. · scope: `account.doc.view` · read · AI tool: `account_tax_settings`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | Read the table as in effect on this Thai calendar day (YYYY-MM-DD). Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings/tax" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.get`

**GET /settings** - Company details printed on documents: legal name, tax id, branch, address, VAT registration, business entity kind and fiscal year. · scope: `account.doc.view` · read · AI tool: `account_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stock.deemed-sales`

**GET /stock/deemed-sales** - Giveaways/samples issued in the range (cost) and goods issues that count as a sale (owner personal use, unexplained shortage) with an estimated market value (product sale price, or cost when no price) and the output VAT on it. The system never books that VAT by itself; the shop setting deemedSale (WARN default / OFF) only changes whether the estimate is shown. · scope: `account.report.view` · read · AI tool: `account_deemed_sales`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | Start day. Default: first day of this month. |
| `to` | string | no | End day. Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/stock/deemed-sales" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stock.goods-report`

**GET /stock/goods-report** - Goods and raw-materials report for a date range: per stock-tracked product the opening quantity/cost, receipts, issues split by kind (sale, business use, giveaway/sample, waste/damage, deemed sale = owner use or shortage, other) and the closing quantity/cost, from the stock movements of the products linked to the inventory. · scope: `account.report.view` · read · AI tool: `account_goods_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | Start day. Default: first day of this month. |
| `to` | string | no | End day. Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/stock/goods-report" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stock.issue-reasons`

**GET /stock/issue-reasons** - Goods issue reasons (business use, sample, giveaway, staff meal, owner personal use, waste, shortage, ...) with the default debit account and the accounting/VAT consequence of each as legal warnings (for example owner personal use is a deemed sale at market price). · scope: `account.doc.view` · read · AI tool: `account_stock_issue_reasons`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/stock/issue-reasons" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stock.waste-log`

**GET /stock/waste-log** - Waste/destruction log: goods issues with reason waste, damaged or shortage in the range, each with date, items, quantity, cost, reason, maker, approver, witness and number of photos, and a warning when witness, photo or approver is missing. · scope: `account.report.view` · read · AI tool: `account_waste_log`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | Start day. Default: first day of this month. |
| `to` | string | no | End day. Default: today. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/stock/waste-log" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tags.list`

**GET /tags** - Tags already used on documents, sorted, for building a picker. · scope: `account.doc.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/tags" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tax.checks`

**GET /tax/checks** - Monthly tax checks with warnings only: input VAT apportionment when the month has VAT-exempt revenue mixed with taxable revenue (s.82/6; the system does not apportion and does not decide the formula), payments to foreign service providers that may need VAT remitted with PP36 (VAT registered books), and service quotations accepted / purchase orders issued that may be hire-of-work instruments liable to stamp duty (1 baht per 1,000 baht, with the stored payment reference). · scope: `account.report.view` · read · AI tool: `account_tax_checks`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | no | Tax month YYYY-MM; default the current Thai month. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/tax/checks" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tax.vat-threshold`

**GET /tax/vat-threshold** - Sales of the year compared with the VAT registration threshold (1,800,000 baht a year by default, from the legal value table; calendar year for individuals, the accounting period for juristic persons): total, percentage, the day it was crossed and the 30-day registration deadline, with warnings. Only for books that are not VAT registered. Warning only, sales are never blocked. · scope: `account.report.view` · read · AI tool: `account_vat_threshold`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | no | asOf (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/tax/vat-threshold" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `units.list`

**GET /units** - Units of measure for products and services. · scope: `account.product.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `includeArchived` | enum("true", "false") | no | "true" or "false". Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/units" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `warehouses.list`

**GET /warehouses** - Warehouses (stock locations) of this shop, when the inventory module is enabled. · scope: `account.product.view` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/warehouses" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `webhooks.deliveries`

**GET /webhooks/{id}/deliveries** - Recent delivery attempts to one endpoint, newest first. · scope: `account.settings.manage` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | 1-100. Default 20. · min 1 · max 100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/webhooks/123/deliveries" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `webhooks.list`

**GET /webhooks** - Webhook endpoints of this shop. Never includes the signing secret. · scope: `account.settings.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/webhooks" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.cert`

**GET /wht/certs/{id}** - One withholding tax certificate in full (payer, payee, amounts) - ready to print. · scope: `account.tax.view` · read · AI tool: `account_get_wht_cert`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/certs/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.credits-owed`

**GET /wht/credits/owed** - Withholding tax certificates (50 tawi) still owed by customers: tax a customer withheld from the shop where nobody has marked the certificate as received yet. Attachments do not count as received. Supports CSV. · scope: `account.tax.view` · read · AI tool: `account_wht_credits_owed`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `contactId` | string | no | Only this customer. · max length 64 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/credits/owed" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.credits`

**GET /wht/credits** - Withholding tax credits (tax our customers withheld from us), accumulated by year or month. Supports CSV. · scope: `account.tax.view` · read · AI tool: `account_wht_credits`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | string | no | - |
| `period` | string | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/credits" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.filing-state`

**GET /wht/filings/{form}/{period}** - Filing state of one PND form and month: the original filed mark, additional filings, the tax filed last time vs the report now, and the certificates issued or cancelled after filing (the adjustment list). · scope: `account.tax.view` · read · AI tool: `account_wht_filing_state`

Path parameters: `form`, `period` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/filings/123/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.filings`

**GET /wht/filings** - Periods already marked as filed with the Revenue Department (PND 3/53). · scope: `account.tax.view` · read · AI tool: `account_wht_filings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/filings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.pnd1k`

**GET /wht/pnd1k** - Yearly PND 1A list: everything on PND 1 in the year, totalled per payee. Supports CSV (a helper for filling the form). · scope: `account.tax.view` · read · AI tool: `account_wht_pnd1k`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | yes | Calendar year (A.D.), for example 2026. · min 2000 · max 2100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/pnd1k?year=2000" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.pnd`

**GET /wht/pnd** - Monthly withholding tax return list for one PND form (1, 2, 3, 53 or 54), grouped by the month the money was paid. Includes payments where tax was withheld but no certificate was issued yet (hasCert false). The CSV is a helper for filling the form, not a Revenue Department upload file. · scope: `account.tax.view` · read · AI tool: `account_wht_pnd_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | integer | yes | PND form: 1 salary/commission to individuals (section 50(1)), 2 interest/dividends/royalties to individuals, 3 other payments to individuals, 53 companies, 54 payments abroad. |
| `period` | string | yes | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht/pnd?type=-9007199254740991&period=example%20period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wht.list`

**GET /wht** - Withholding tax certificates (50 Tawi / WTI), either direction, with paging and totals. · scope: `account.tax.view` · read · AI tool: `account_wht_summary`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `direction` | enum("IN", "OUT") | yes | - |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `status` | enum("ALL", "NORMAL", "CANCELLED") | no | - |
| `q` | string | no | max length 200 |
| `page` | integer | no | min 1 |
| `pageSize` | integer | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/account/wht?direction=IN" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

Change data. `Idempotency-Key` is required and every success is written to the audit log with the key name.

#### `accountants.revoke`

**DELETE /accountants/{id}** - Revoke an accountant: a pending invitation is cancelled; an accepted one loses all accounting permissions (the person stays in the shop). Logged. · scope: `account.settings.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/accountants/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `accountants.invite`

**POST /accountants** - Invite an external accountant (by Thai mobile number) to this book with an accounting role - default 'external accountant' (view everything, post/approve journal entries, close periods; no receiving/paying money, no voiding documents). No SMS or e-mail is sent: the response has the invitation link the shop sends itself. Revocable. · scope: `account.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 60 |
| `phone` | string | yes | min length 9 · max length 20 |
| `firmName` | string | no | max length 120 |
| `roleKey` | string | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/accountants" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","phone":"example phone"}'
```

#### `approval.settings.update`

**PUT /approval/settings** - Turn the approval workflow on/off and/or replace its rules. When on, a document matching a rule (type + amount >= minSatang; the highest matching tier wins) cannot be issued - or a purchase order approved - until every step approved. The creator cannot approve their own document unless allowSelf; the owner may approve any step. When the shop has fewer distinct eligible approvers than steps, the owner may approve the remaining steps (recorded as an owner override); the response lists such rules in `unsatisfiable`. · scope: `account.settings.manage` · write · AI tool: `account_update_approval_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `rules` | array of object | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/approval/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `assets.set-tax-class`

**POST /assets/{id}/tax-class** - Set the tax class of a fixed asset. LAND stops depreciation from the next run (what was already posted stays). The other classes are compared with the tax depreciation ceilings and the passenger car cost cap; differences come back as warnings and never change the accounting depreciation. Disposed assets are refused with 409. · scope: `account.asset.manage` · write · AI tool: `account_set_asset_tax_class`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxClass` | enum("OTHER", "LAND", "BUILDING", "TEMP_BUILDING", "COMPUTER", "PASSENGER_CAR", "INTANGIBLE") | yes | New tax class of the asset. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/assets/123/tax-class" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"taxClass":"OTHER"}'
```

#### `assets.depreciation-run`

**POST /assets/depreciation/run** - Run monthly depreciation for a period and post the journal entry for it. Safe to call again: an asset that already has the period posted comes back under skipped, so nothing is booked twice. Preview the same period first to see what it will do. · scope: `account.asset.manage` · write · AI tool: `account_run_depreciation`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | no | Period to run, `YYYY-MM`. Default is the current Thai month. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/assets/depreciation/run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `assets.register`

**POST /assets** - Put a fixed asset on the register so monthly depreciation can be run on it. Depreciation is straight line: the cost minus the residual value spread over the useful life. When depreciation starts after the 1st of a month the first month is prorated by days and one extra month at the end takes what is left; the last month always takes the rounding. Land is never depreciated. Warnings (tax depreciation ceiling, passenger car cost cap) come back in `warnings` and never block. · scope: `account.asset.register` · write · AI tool: `account_register_asset`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | What the asset is, such as a pickup truck or an air conditioner. · min length 1 · max length 120 |
| `category` | one of several shapes | no | Free text group used to sort the register, such as vehicles. |
| `acquiredDate` | string | yes | Day the asset was bought (Thai calendar day, YYYY-MM-DD). |
| `startDepDate` | string | yes | Day depreciation starts (Thai calendar day, YYYY-MM-DD). |
| `costSatang` | integer | yes | Cost of the asset in satang. · min 1 |
| `salvageValueSatang` | integer | yes | Residual value in satang. Thai practice keeps at least 1 baht, so the minimum is 100. · min 100 |
| `usefulLifeMonths` | integer | yes | Useful life in months. 5 years is 60. · min 1 · max 1200 |
| `assetAccountId` | string | yes | Ledger account holding the cost of the asset, usually a 16xx account. · min length 1 · max length 40 |
| `accumAccountId` | string | yes | Ledger account of accumulated depreciation, usually the 16x9 account. · min length 1 · max length 40 |
| `expenseAccountId` | string | yes | Ledger account of the depreciation expense, usually 6800. · min length 1 · max length 40 |
| `sourceDocumentId` | one of several shapes | no | - |
| `note` | one of several shapes | no | Free note kept with the asset. |
| `taxClass` | enum("OTHER", "LAND", "BUILDING", "TEMP_BUILDING", "COMPUTER", "PASSENGER_CAR", "INTANGIBLE") | no | Tax class: LAND is never depreciated; BUILDING, TEMP_BUILDING, COMPUTER, PASSENGER_CAR (10 seats or fewer), INTANGIBLE and OTHER (default) are compared with the tax depreciation ceilings and returned as warnings, never blocked. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/assets" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","acquiredDate":"example acquiredDate","startDepDate":"example startDepDate","costSatang":10000,"salvageValueSatang":10000,"usefulLifeMonths":1,"assetAccountId":"example assetAccountId","accumAccountId":"example accumAccountId","expenseAccountId":"example expenseAccountId"}'
```

#### `audit.dismiss`

**POST /audit/dismiss** - Close one audit finding with a reason (kept and audited; the next run does not show it again until reopened). · scope: `account.journal.adjust` · write · AI tool: `account_audit_dismiss`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `check` | enum("TAXINV_INCOMPLETE", "VAT_PARKED_PAST_MONTH", "FILED_MONTH_CHANGED", "INPUT_VAT_PAST_WINDOW", "INPUT_VAT_WINDOW_CLOSING", "VAT_THRESHOLD_EXCEEDED", "VAT_THRESHOLD_NEAR", "WHT_WITHOUT_CERT", "WHT_CREDIT_OWED", "DOC_NUMBER_GAP", "EXPENSE_NO_ATTACHMENT", "DEPOSIT_UNCLEARED", "BAD_DEBT_NO_EVIDENCE", "ETAX_PROBLEM", "JV_UNAPPROVED", "JV_NEEDS_REVIEW", "LATE_MANUAL_ENTRY", "SUSPENSE_BALANCE", "BANK_UNRECONCILED", "NEGATIVE_CASH", "POS_UNPOSTED", "NEGATIVE_STOCK", "STOCK_ISSUE_NO_APPROVER", "DEFERRAL_NOT_RECOGNISED", "TAX_ADD_BACK", "TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", "FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING") | yes | - |
| `key` | string | yes | Finding key from account_audit_findings. · min length 1 · max length 120 |
| `reason` | string | yes | Why it is not a problem. · min length 3 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/audit/dismiss" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"check":"TAXINV_INCOMPLETE","key":"example key","reason":"reason for the audit log"}'
```

#### `audit.reopen`

**POST /audit/reopen** - Reopen a closed audit finding so the next run shows it again (the closing row and its reason stay in the history). · scope: `account.journal.adjust` · write · AI tool: `account_audit_reopen`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `check` | enum("TAXINV_INCOMPLETE", "VAT_PARKED_PAST_MONTH", "FILED_MONTH_CHANGED", "INPUT_VAT_PAST_WINDOW", "INPUT_VAT_WINDOW_CLOSING", "VAT_THRESHOLD_EXCEEDED", "VAT_THRESHOLD_NEAR", "WHT_WITHOUT_CERT", "WHT_CREDIT_OWED", "DOC_NUMBER_GAP", "EXPENSE_NO_ATTACHMENT", "DEPOSIT_UNCLEARED", "BAD_DEBT_NO_EVIDENCE", "ETAX_PROBLEM", "JV_UNAPPROVED", "JV_NEEDS_REVIEW", "LATE_MANUAL_ENTRY", "SUSPENSE_BALANCE", "BANK_UNRECONCILED", "NEGATIVE_CASH", "POS_UNPOSTED", "NEGATIVE_STOCK", "STOCK_ISSUE_NO_APPROVER", "DEFERRAL_NOT_RECOGNISED", "TAX_ADD_BACK", "TAXINV_REPLACED_ORIGINAL_LIVE", "RECEIPT_NO_PAYMENT_ROW", "DEPOSIT_TAXINV_MISSING", "BRANCH_CODE_UNKNOWN", "FX_DOC_RATE_MISSING", "GR_NO_VENDOR_INVOICE", "APPROVAL_CHAIN_INCOMPLETE", "MARKETPLACE_FEE_INVOICE_PENDING") | yes | - |
| `key` | string | yes | min length 1 · max length 120 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/audit/reopen" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"check":"TAXINV_INCOMPLETE","key":"example key"}'
```

#### `bad-debt.allowance`

**POST /bad-debt/allowance** - Set the allowance for doubtful accounts to a target balance at a date; the difference is posted (increase = doubtful debt expense, decrease = reversed). The allowance is a reserve that is not deductible for income tax until a bad debt is actually written off (s.65 ter (1)); a warning says so. · scope: `account.journal.adjust` · write · AI tool: `account_set_doubtful_allowance`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `targetSatang` | integer | yes | Allowance balance wanted at the date, in satang. · min 0 · max 1000000000000 |
| `date` | string | no | date (Thai calendar day, YYYY-MM-DD). |
| `note` | string | no | max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/bad-debt/allowance" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"targetSatang":10000}'
```

#### `branches.update`

**PUT /branches** - Replace the list of other branches (code 5 digits not 00000, name, address) and/or the VAT return filing mode. COMBINED returns 409 legal_ack_required with warning BRANCH_COMBINED_FILING until acknowledged. · scope: `account.settings.manage` · write · AI tool: `account_update_branches`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `branches` | array of object | no | - |
| `vatFilingMode` | enum("SEPARATE", "COMBINED") | no | - |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted (after a 409 legal_ack_required). |
| `reason` | string | no | max length 500 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/branches" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `categories.archive`

**DELETE /categories/{id}** - Deactivate a category. · scope: `account.product.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/categories/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `categories.update`

**PATCH /categories/{id}** - Rename a category or change which document types it applies to. · scope: `account.product.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 60 |
| `appliesTo` | array of enum("QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "TAX_INVOICE_ABB", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "PURCHASE", "EXPENSE", "PURCHASE_ORDER", "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED", "COMBINED_PAYMENT", "GOODS_ISSUE", "GOODS_ISSUE_RETURN", "COST_ADJUSTMENT", "WHT_CERT", "GOODS_RECEIPT") | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/categories/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `categories.create`

**POST /categories** - Create a product/document category. · scope: `account.product.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 60 |
| `appliesTo` | array of enum("QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "TAX_INVOICE_ABB", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "PURCHASE", "EXPENSE", "PURCHASE_ORDER", "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED", "COMBINED_PAYMENT", "GOODS_ISSUE", "GOODS_ISSUE_RETURN", "COST_ADJUSTMENT", "WHT_CERT", "GOODS_RECEIPT") | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/categories" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name"}'
```

#### `chart.set-active`

**POST /chart/{id}/active** - Turn an account on or off. Turning it off hides it from every picker but keeps the history. An account that already has movement, a posting rule or a money channel behind it cannot be turned off. Turning one back on always works. · scope: `account.chart.manage` · write · AI tool: `account_set_ledger_account_active`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | true turns the account back on, false hides it from pickers. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/chart/123/active" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `chart.set-tax-add-back`

**PATCH /chart/{id}/tax-add-back** - Flag an account as 'may have to be added back for income tax' with the s.65 ter subsection, clear the flag (NONE) or go back to the system default for its code (null). The flag only feeds the add-back report; nothing is blocked. · scope: `account.chart.manage` · write · AI tool: `account_set_tax_add_back`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `section` | one of several shapes | yes | Subsection code (S65TRI_1 reserves, S65TRI_3 personal/charity, S65TRI_4 entertainment above cap, S65TRI_5 capital expenditure, S65TRI_6 penalties and income tax, S65TRI_6BIS non-deductible input VAT, S65TRI_9, S65TRI_13 not for the business, S65TRI_17 write-down, S65TRI_18 payee unknown, S65TRI_20 passenger car excess), NONE to clear, null for the default. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/chart/123/tax-add-back" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"section":"example section"}'
```

#### `chart.update`

**PATCH /chart/{id}** - Change one account. Only the fields sent are touched, the rest keep their current value. Accounts the system created can be renamed but cannot change code or type, because reports and posting rules point at the old code. · scope: `account.chart.manage` · write · AI tool: `account_update_ledger_account`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | no | Account code, 3 to 6 digits. The first digit is the account type: 1 asset, 2 liability, 3 equity, 4 income, 5 cost of sales, 6 expense. |
| `name` | string | no | Thai account name. · min length 1 · max length 80 |
| `nameEn` | one of several shapes | no | - |
| `groupPrefix` | string | no | Three digit prefix of the sub group the account belongs to, such as 610. The code must start with it. |
| `description` | one of several shapes | no | - |
| `defaultWhtRateBp` | one of several shapes | no | - |
| `defaultWhtType` | one of several shapes | no | - |
| `vatTreatment` | one of several shapes | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/chart/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `chart.create`

**POST /chart** - Add an account to the chart of accounts. The account type is taken from the sub group prefix, so 610 makes an expense account. Codes are unique per book. · scope: `account.chart.manage` · write · AI tool: `account_create_ledger_account`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes | Account code, 3 to 6 digits. The first digit is the account type: 1 asset, 2 liability, 3 equity, 4 income, 5 cost of sales, 6 expense. |
| `name` | string | yes | Thai account name shown in the chart of accounts. · min length 1 · max length 80 |
| `nameEn` | one of several shapes | no | English account name, optional. |
| `groupPrefix` | string | yes | Three digit prefix of the sub group the account belongs to, such as 610. The code must start with it. |
| `description` | one of several shapes | no | What the account is for, shown in the account panel. |
| `defaultWhtRateBp` | one of several shapes | no | Default withholding rate in basis points (1% = 100). |
| `defaultWhtType` | one of several shapes | no | - |
| `vatTreatment` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/chart" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"code":"example code","name":"example name","groupPrefix":"example groupPrefix"}'
```

#### `cheques.bounce`

**POST /cheques/{id}/bounce** - Record that a received cheque was returned unpaid. The ledger effect is reversed and the customer owes the money again. · scope: `account.cheque.bounce` · write · AI tool: `account_bounce_cheque`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | one of several shapes | no | What the bank gave as the reason, kept on the cheque. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/cheques/123/bounce" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cheques.clear`

**POST /cheques/{id}/clear** - Mark a cheque as cleared. This is the moment the money really moves: a received cheque credits the bank account, an issued cheque debits it. · scope: `account.cheque.clear` · write · AI tool: `account_clear_cheque`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `clearedDate` | string | no | Day the bank cleared it. Default today. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/cheques/123/clear" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cheques.deposit`

**POST /cheques/{id}/deposit** - Bank a received cheque. Nothing is posted to the ledger yet because the money has not arrived; only the cheque status moves. · scope: `account.cheque.deposit` · write · AI tool: `account_deposit_cheque`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `depositedAt` | string | no | Day the cheque was handed to the bank. Default today. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/cheques/123/deposit" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cheques.create`

**POST /cheques** - Register a cheque in the cheque book. A received cheque starts on hand, an issued cheque starts as issued, and the money only reaches the bank account when the cheque clears. · scope: `account.cheque.manage` · write · AI tool: `account_create_cheque`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `direction` | enum("IN", "OUT") | yes | IN is a cheque you received from a customer, OUT is a cheque you wrote to a vendor. |
| `chequeNo` | string | yes | Cheque number as printed on the cheque. · min length 1 · max length 40 |
| `bankName` | string | yes | Bank that the cheque is drawn on. · min length 1 · max length 80 |
| `bankBranch` | one of several shapes | no | Branch printed on the cheque. |
| `chequeDate` | string | yes | Date written on the cheque, which is when it can be banked. |
| `amountSatang` | integer | yes | Face value of the cheque in satang. |
| `financeAccountId` | one of several shapes | no | - |
| `documentId` | one of several shapes | no | - |
| `note` | one of several shapes | no | Note kept with the cheque. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/cheques" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"direction":"IN","chequeNo":"example chequeNo","bankName":"example bankName","chequeDate":"example chequeDate","amountSatang":10000}'
```

#### `contact-groups.remove-member`

**DELETE /contact-groups/{id}/members/{contactId}** - Remove one contact from a group. · scope: `account.contact.manage` · write

Path parameters: `id`, `contactId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/contact-groups/123/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `contact-groups.add-members`

**POST /contact-groups/{id}/members** - Add contacts to a group. Contacts already in the group are skipped; adding the same set twice adds 0. · scope: `account.contact.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `contactIds` | array of string | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contact-groups/123/members" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"contactIds":[]}'
```

#### `contact-groups.create`

**POST /contact-groups** - Create a custom contact group. · scope: `account.contact.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 80 |
| `color` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contact-groups" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name"}'
```

#### `contacts.link`

**POST /contacts/{id}/links** - Link this contact to a member or CRM record: both start pointing at the same underlying identity. · scope: `account.contact.manage` · write · AI tool: `account_link_contact`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `target` | enum("member", "crm") | yes | Which system to link to. |
| `targetId` | string | yes | Id of the member or CRM contact record in that system. · min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contacts/123/links" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"target":"member","targetId":"example targetId"}'
```

#### `contacts.payee-bank`

**PUT /contacts/{id}/payee-bank** - Set a vendor's bank details used in payment-list files: bank code (free text - no verified code list), bank name, account number (digits, spaces, dashes) and account name. Returns whether the details are complete. · scope: `account.contact.manage` · write · AI tool: `account_set_contact_payee_bank`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `payBankCode` | one of several shapes | no | - |
| `payBankName` | one of several shapes | no | - |
| `payAccountNo` | one of several shapes | no | - |
| `payAccountName` | one of several shapes | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/contacts/123/payee-bank" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `contacts.reminder-opt-out`

**PUT /contacts/{id}/reminder-opt-out** - The customer does (optOut true) or does again (false) want automatic payment reminders. · scope: `account.contact.manage` · write · AI tool: `account_set_contact_reminder_opt_out`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `optOut` | boolean | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/contacts/123/reminder-opt-out" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"optOut":true}'
```

#### `contacts.restore`

**POST /contacts/{id}/restore** - Reactivate a contact that was deactivated. · scope: `account.contact.manage` · write · AI tool: `account_restore_contact`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contacts/123/restore" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `contacts.archive`

**DELETE /contacts/{id}** - Deactivate a contact (soft delete). Its documents and history are kept untouched. · scope: `account.contact.manage` · write · AI tool: `account_archive_contact`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/contacts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `contacts.update`

**PATCH /contacts/{id}** - Change a contact. Only the fields that are sent are changed. · scope: `account.contact.manage` · write · AI tool: `account_update_contact`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("CUSTOMER", "VENDOR", "BOTH") | no | CUSTOMER, VENDOR or BOTH. |
| `legalType` | enum("PERSON", "COMPANY") | no | COMPANY or PERSON. Default COMPANY. |
| `name` | string | no | min length 1 · max length 200 |
| `taxId` | one of several shapes | no | Thai juristic/person tax id, 13 digits. Any other length or shape returns 422. |
| `taxIdCountry` | one of several shapes | no | ISO country code of the tax id. "TH" (default) requires 13 digits; anything else skips that check. |
| `branchCode` | one of several shapes | no | Branch code, e.g. "00000" for head office. Default "00000". |
| `branchName` | one of several shapes | no | - |
| `address` | one of several shapes | no | Either a single printable address string, or a breakdown object (addressLine/subdistrict/district/province/postcode/country). The breakdown is joined into a single printable address automatically. |
| `phone` | one of several shapes | no | Any Thai phone format; it is normalized for duplicate matching, e.g. `08-1234-5678` becomes `0812345678`. |
| `email` | one of several shapes | no | - |
| `website` | one of several shapes | no | - |
| `lineId` | one of several shapes | no | - |
| `contactPerson` | one of several shapes | no | - |
| `creditTermDays` | integer | no | min 0 · max 365 |
| `note` | one of several shapes | no | - |
| `code` | one of several shapes | no | Contact number, e.g. "C00019". Omit to let the book assign the next one. |
| `groupIds` | array of string | no | Custom contact groups this contact belongs to. Replaces the whole set. |
| `whtRecipient` | one of several shapes | no | Payee type for withholding tax rates: JURISTIC_TH (Thai company/partnership), INDIVIDUAL_TH, FOUNDATION (foundation/association), FOREIGN_PE (foreign company with a permanent establishment in Thailand), FOREIGN. null = derived from legalType/country. |
| `whtAgent` | boolean | no | The vendor is an appointed withholding agent (Director-General notification No. 457/459): it withholds and files PND53 for the shop, so the shop does not withhold or issue a 50 Tawi certificate. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/contacts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `contacts.dismiss-merge`

**POST /contacts/merge-candidates/dismiss** - Mark a suggested pair as not the same contact, so it stops showing up as a merge candidate. · scope: `account.contact.merge` · write · AI tool: `account_dismiss_merge`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `aId` | string | yes | min length 1 · max length 40 |
| `bId` | string | yes | min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contacts/merge-candidates/dismiss" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"aId":"example aId","bId":"example bId"}'
```

#### `contacts.create`

**POST /contacts** - Create a customer or vendor. A matching tax id + branch code returns 409; a matching phone or name still creates the contact but returns warnings. · scope: `account.contact.manage` · write · AI tool: `account_create_contact`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("CUSTOMER", "VENDOR", "BOTH") | yes | CUSTOMER, VENDOR or BOTH. |
| `legalType` | enum("PERSON", "COMPANY") | no | COMPANY or PERSON. Default COMPANY. |
| `name` | string | yes | min length 1 · max length 200 |
| `taxId` | one of several shapes | no | Thai juristic/person tax id, 13 digits. Any other length or shape returns 422. |
| `taxIdCountry` | one of several shapes | no | ISO country code of the tax id. "TH" (default) requires 13 digits; anything else skips that check. |
| `branchCode` | one of several shapes | no | Branch code, e.g. "00000" for head office. Default "00000". |
| `branchName` | one of several shapes | no | - |
| `address` | one of several shapes | no | Either a single printable address string, or a breakdown object (addressLine/subdistrict/district/province/postcode/country). The breakdown is joined into a single printable address automatically. |
| `phone` | one of several shapes | no | Any Thai phone format; it is normalized for duplicate matching, e.g. `08-1234-5678` becomes `0812345678`. |
| `email` | one of several shapes | no | - |
| `website` | one of several shapes | no | - |
| `lineId` | one of several shapes | no | - |
| `contactPerson` | one of several shapes | no | - |
| `creditTermDays` | integer | no | min 0 · max 365 |
| `note` | one of several shapes | no | - |
| `code` | one of several shapes | no | Contact number, e.g. "C00019". Omit to let the book assign the next one. |
| `groupIds` | array of string | no | Custom contact groups this contact belongs to. Replaces the whole set. |
| `whtRecipient` | one of several shapes | no | Payee type for withholding tax rates: JURISTIC_TH (Thai company/partnership), INDIVIDUAL_TH, FOUNDATION (foundation/association), FOREIGN_PE (foreign company with a permanent establishment in Thailand), FOREIGN. null = derived from legalType/country. |
| `whtAgent` | boolean | no | The vendor is an appointed withholding agent (Director-General notification No. 457/459): it withholds and files PND53 for the shop, so the shop does not withhold or issue a 50 Tawi certificate. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contacts" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"CUSTOMER","name":"example name"}'
```

#### `deferrals.cancel`

**POST /deferrals/{id}/cancel** - Cancel a deferred revenue schedule: every journal entry of the schedule (setup and months recognised) is reversed, never deleted. Reason required. · scope: `account.journal.adjust` · write · AI tool: `account_cancel_deferral`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/deferrals/123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `deferrals.recognize`

**POST /deferrals/recognize** - Post the monthly recognition entries of every active deferred revenue schedule up to and including a month. Safe to repeat: months already posted are skipped. · scope: `account.journal.adjust` · write · AI tool: `account_recognize_deferrals`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `upTo` | string | no | Default: this month. |
| `deferralId` | string | no | min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/deferrals/recognize" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `deferrals.create`

**POST /deferrals** - Create a deferred revenue schedule: moves the amount from the income account to unearned revenue (default account 2110) in the start month, then recognises it month by month. VAT and the tax invoice stay with the original sales document (the tax point does not move). · scope: `account.journal.adjust` · write · AI tool: `account_create_deferral`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `description` | string | yes | min length 1 · max length 200 |
| `amount` | integer | yes | Amount in satang (1 baht = 100). |
| `startMonth` | string | yes | startMonth (YYYY-MM). |
| `months` | integer | yes | min 1 · max 120 |
| `incomeAccountCode` | string | yes | Income account the sale was booked to, e.g. 4030. · min length 1 · max length 20 |
| `deferredAccountCode` | string | no | Liability account for unearned revenue. Default 2110. · min length 1 · max length 20 |
| `documentId` | string | no | min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/deferrals" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"description":"example description","amount":0,"startMonth":"example startMonth","months":1,"incomeAccountCode":"example incomeAccountCode"}'
```

#### `dimensions.update`

**PUT /dimensions** - Replace the list of projects and/or cost centres (code A-Z 0-9 . _ -, name, active). Removing a code does not change posted journal lines. · scope: `account.settings.manage` · write · AI tool: `account_update_dimensions`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `projects` | array of object | no | - |
| `costCentres` | array of object | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/dimensions" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `doc-type-accounts.set`

**PUT /doc-type-accounts/{docType}** - Set the income or expense account used when documents of one type are posted, overriding the general rule. Send accountId null to drop the override and fall back to the default account again. · scope: `account.mapping.manage` · write · AI tool: `account_set_doc_type_account`

Path parameters: `docType` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `accountId` | one of several shapes | yes | Ledger account for this document type, or null to remove the override. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/doc-type-accounts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"accountId":"example accountId"}'
```

#### `documents.approval.submit`

**POST /documents/{id}/approval/submit** - (Re)submit a document to its approval chain - needed after a rejection; approvals given at another amount do not count. · scope: `account.doc.create` · write · AI tool: `account_submit_approval`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/approval/submit" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.approval.decide`

**POST /documents/{id}/approval** - Approve or reject the current step of a document's approval chain as the calling user. Rejecting needs a note and restarts the chain after resubmission. The last approval of a purchase order also approves the purchase order. · scope: `account.doc.approve` · write · AI tool: `account_decide_approval`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `decision` | enum("APPROVE", "REJECT") | yes | - |
| `note` | string | no | max length 500 |
| `contentHash` | string | no | The `contentHash` from GET /documents/{id}/approval that the approver reviewed. When sent, an approval is refused if the document changed since. · max length 80 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/approval" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"decision":"APPROVE"}'
```

#### `documents.approve`

**POST /documents/{id}/approve** - Approve a purchase order that is waiting for approval. · scope: `account.doc.approve` · write · AI tool: `account_approve_document`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/approve" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.delete-attachment`

**DELETE /documents/{id}/attachments/{attId}** - Remove a file from a document. The file is unlinked and archived, never destroyed. · scope: `account.doc.create` · write · AI tool: `account_remove_document_file`

Path parameters: `id`, `attId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/documents/123/attachments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.add-attachment`

**POST /documents/{id}/attachments** - Attach a file that is already hosted somewhere to a document, by URL. · scope: `account.doc.create` · write · AI tool: `account_upload_file`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fileUrl` | string | yes | Public URL of the file. Must start with http:// or https://. · max length 2000 |
| `fileName` | string | yes | File name to show, for example `slip-001.jpg`. · min length 1 · max length 200 |
| `mime` | one of several shapes | no | Content type. Guessed from the file name when omitted. |
| `sizeBytes` | one of several shapes | no | File size in bytes, when known. |
| `sha256` | one of several shapes | no | Hex sha256 of the file. When it matches a file already in this book, that file is reused and `duplicate` is true. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/attachments" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fileUrl":"example fileUrl","fileName":"example fileName"}'
```

#### `bad-debt.recover`

**POST /documents/{id}/bad-debt-recovery** - Record money received later for a debt that was already written off as bad debt on this sales document: posted as income 'bad debts recovered' (cash or bank / account 4930) on the date received, linked to the written-off document; the document is not reopened as a receivable. Amount defaults to the written-off amount not yet recovered and cannot exceed it. If the write-off released undue service VAT, a warning says VAT and a tax invoice may arise on the money received (not decided by the system). Undo with bad-debt.recovery-void. · scope: `account.payment.record` · write · AI tool: `account_recover_bad_debt`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `amountSatang` | integer | no | Amount received in satang; default = the written-off amount not yet recovered. |
| `date` | string | no | date (Thai calendar day, YYYY-MM-DD). |
| `channel` | enum("CASH", "TRANSFER", "PROMPTPAY", "CARD", "E_WALLET", "CHEQUE", "OTHER") | no | How the money came in; default CASH. |
| `financeAccountId` | string | no | Money account (from finance accounts) that received it; default = the channel's default ledger. · max length 40 |
| `note` | string | no | max length 300 |
| `idempotencyKey` | string | no | min length 8 · max length 80 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/bad-debt-recovery" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.branch`

**PUT /documents/{id}/branch** - Set the place of business (branch code, 5 digits; null = home branch) that issues a DRAFT document. Its number then runs in that branch's own sequence and the branch is printed on it. Issued documents cannot change branch. · scope: `account.doc.create` · write · AI tool: `account_set_document_branch`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `branchCode` | one of several shapes | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/branch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"branchCode":"example branchCode"}'
```

#### `documents.collection-hold.clear`

**DELETE /documents/{id}/collection-hold** - Take a document off collection hold so follow-up and reminders include it again. Already not on hold = nothing changes. · scope: `account.payment.record` · write · AI tool: `account_clear_collection_hold`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | no | Optional note why the hold ends. Kept in the audit log. · max length 300 |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/documents/123/collection-hold" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.collection-hold`

**POST /documents/{id}/collection-hold** - Put one open invoice, billing note or debit note on collection hold with a reason (for example the customer disputes the amount). Collection follow-up and payment reminder rules skip it; the receivables aging still counts it and shows it as held. Sending the same reason again changes nothing. · scope: `account.payment.record` · write · AI tool: `account_set_collection_hold`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why collection is on hold. Kept in the audit log and shown on the document. · min length 3 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/collection-hold" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `documents.convert`

**POST /documents/{id}/convert** - Create the follow up document of an issued one, for example quotation to invoice or invoice to receipt. The new document starts as a draft. Invoice to receipt: a receipt is proof of money received, so record the payment on the invoice first (POST /documents/{invoiceId}/receive) and then issue the receipt - issuing a receipt the invoice's received money does not cover is refused. When the invoice has live credit notes the receipt carries the amount after them (one summary line); a receipt drafted before a credit note must be cancelled and converted again. Voiding a payment later voids the converted receipts it no longer covers (and the tax invoices made from them). · scope: `account.doc.create` · write · AI tool: `account_convert_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `toType` | one of several shapes | no | Target document type. Not needed for a purchase order, which always converts to its own follow up document. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/convert" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.currency`

**PUT /documents/{id}/currency** - Set (or clear) the foreign currency of a DRAFT document. Line prices and discounts that were just saved are taken as amounts in that currency; already converted lines keep their foreign prices and are re-priced in baht at the new rate. Baht values (unit price, VAT, totals) are computed from the rate - the tax invoice always shows baht, the rate and its date (Revenue Department order Por.132/2548 clause 5). currency null = baht document. · scope: `account.doc.create` · write · AI tool: `account_set_document_currency`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `currency` | one of several shapes | yes | ISO 4217 code (USD, EUR …). null or THB = baht. |
| `rate` | string | no | Baht per 1 unit of the currency. |
| `rateDate` | string | no | Date of the rate (YYYY-MM-DD). Default: the document date. |
| `rateSource` | enum("BANK_BUY", "BOT_REF") | no | BANK_BUY = a commercial bank's buying rate of the day · BOT_REF = Bank of Thailand daily reference rate. Default: the book setting. |
| `rateBank` | string | no | Bank name when rateSource is BANK_BUY. · max length 80 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/currency" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"currency":"example currency"}'
```

#### `documents.set-deposits`

**PUT /documents/{id}/deposits** - Replace the deposits deducted from this draft with the given set and return the new grand total. · scope: `account.doc.create` · write · AI tool: `account_apply_deposits`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `picks` | array of object | yes | The complete set of deductions for this document. Sending an empty array clears them all. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/deposits" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"picks":[]}'
```

#### `documents.dimensions`

**PUT /documents/{id}/dimensions** - Set the project / cost centre of a document that is not issued yet, and optionally per line (a line without a code follows the document). Posted entries are never rewritten - reverse and reissue instead. · scope: `account.doc.create` · write · AI tool: `account_set_document_dimensions`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `projectCode` | one of several shapes | no | - |
| `costCentreCode` | one of several shapes | no | - |
| `lines` | array of object | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/dimensions" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.discount-funder`

**PUT /documents/{id}/discount-funder** - Record who funded the discount on a document (SHOP, PLATFORM or SHARED; null clears). Information only: the VAT base is not changed; a warning is returned when a platform funded it. · scope: `account.doc.create` · write · AI tool: `account_set_discount_funder`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `funder` | one of several shapes | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/discount-funder" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"funder":"example funder"}'
```

#### `etax.send`

**POST /documents/{id}/etax/send** - Send an issued tax invoice, debit note or credit note by e-Tax Invoice by Time Stamp: the system builds one PDF from the document's frozen print data, then sends one e-mail from the registered sender address to one buyer address with the time-stamp system in cc and the subject format of the Revenue Department notice. Each call is a new attempt (resend). mode RESEND_STAMPED sends the time-stamped file recorded earlier to the buyer only (lost file; no substitute invoice). Warnings that need confirmation (shop has not declared it is listed, book not VAT registered, debit/credit note without the original invoice number) come back as 409 legal_ack_required until listed in `acknowledge`. Outside production the e-mail is captured, never sent. · scope: `account.doc.issue` · write · AI tool: `account_etax_send`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `mode` | enum("SEND", "RESEND_STAMPED") | no | - |
| `to` | string | no | Buyer address (exactly one); default the e-mail on the document or contact. · max length 200 |
| `idempotencyKey` | string | no | min length 8 · max length 80 |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/etax/send" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `etax.stamped`

**POST /documents/{id}/etax/stamped** - Record the time-stamped PDF that the time-stamp system e-mailed back for the latest successful attempt (or submissionId). The bytes are stored unchanged with their SHA-256 and the document state becomes STAMPED. The system does not read or verify the time-stamp signature inside the file (check it at validation.teda.th). · scope: `account.doc.issue` · write · AI tool: `account_etax_record_stamped`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fileName` | string | yes | min length 1 · max length 120 |
| `contentBase64` | string | yes | The PDF file, base64 encoded (at most 5 MB). · min length 8 · max length 7000000 |
| `submissionId` | string | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/etax/stamped" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fileName":"example fileName","contentBase64":"example contentBase64"}'
```

#### `documents.input-vat-not-claimable`

**POST /documents/{id}/input-vat-not-claimable** - For a purchase tax invoice still waiting for the vendor's paper: record that the input VAT cannot be claimed. The parked input VAT moves to non-claimable input VAT today and leaves the pending list. · scope: `account.payment.record` · write · AI tool: `account_input_vat_not_claimable`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `reason` | enum("ENTERTAINMENT", "PASSENGER_CAR", "ABBREVIATED_INVOICE", "NON_VAT_BUSINESS", "COPY_OR_NAME_MISMATCH", "NO_TAX_INVOICE", "INVOICE_INCOMPLETE", "NOT_BUSINESS", "ISSUER_NOT_ENTITLED") | no | Why the input VAT cannot be claimed (section 82/5). Default: NO_TAX_INVOICE. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/input-vat-not-claimable" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.issue`

**POST /documents/{id}/issue** - Issue a draft: it takes the next document number and posts to the ledger. A purchase order is sent for approval instead. · scope: `account.doc.issue` · write · AI tool: `account_issue_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/issue" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.pdf.original`

**POST /documents/{id}/pdf** - Take or reprint the ORIGINAL of a document as a PDF file (base64). request=PRINT takes the original when none was printed yet (otherwise you get a copy); request=REPRINT_ORIGINAL reprints the original and needs the legal warning acknowledged (409 legal_ack_required lists the codes to send back in ack). Needs an Idempotency-Key: a retry with the same key returns the same printId and file, so a lost response never uses up the original twice. The file is built before the print is recorded, so a failure leaves no print behind. · scope: `account.doc.view` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `request` | enum("PRINT", "REPRINT_ORIGINAL") | yes | PRINT = the original if none was printed yet; REPRINT_ORIGINAL = reprint the original (acknowledge the warning). |
| `ack` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Warning codes the user has read and accepted (after a 409 legal_ack_required). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/pdf" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"request":"PRINT"}'
```

#### `documents.print-template`

**PUT /documents/{id}/print-template** - Choose the print template and/or language of ONE document (null = follow the document type / book default). Works on issued documents too: it changes the layout only, never the frozen legal content. · scope: `account.doc.create` · write · AI tool: `account_set_document_print_template`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `template` | one of several shapes | no | - |
| `language` | one of several shapes | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/print-template" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.public-link.revoke`

**POST /documents/{id}/public-link/revoke** - Revoke the public link of one document so links already sent stop working. With rotate=true a new link is issued and returned. · scope: `account.doc.public_link` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rotate` | boolean | no | Issue a new link right away (the old one stops working). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/public-link/revoke" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.public-link`

**POST /documents/{id}/public-link** - Create (or reuse) the public link where the customer can see the document and ask for a tax invoice. · scope: `account.doc.public_link` · write · AI tool: `account_create_payment_link`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/public-link" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.receive`

**POST /documents/{id}/receive** - Mark the paper as received: a purchase tax invoice becomes RECEIVED and posts input VAT on the claim date (default today = the month it was received), an asset purchase becomes RECEIVED. A claim in a later month than the invoice stores the late-claim note required on the invoice; a claim past the legal window answers 409 legal_ack_required. · scope: `account.payment.record` · write · AI tool: `account_receive_tax_invoice`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `vendorInvoiceDate` | string | no | Purchase tax invoice only: the date printed on the vendor's tax invoice. Default: the claim date. |
| `vendorInvoiceNo` | one of several shapes | no | Purchase tax invoice only: the vendor's tax invoice number. |
| `claimDate` | string | no | Purchase tax invoice only: the date input VAT is posted, which sets the tax month it is claimed in. Default: today (the month the invoice was received). |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW, INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH, or FILED_PERIOD_VAT_CHANGE when the claim lands in a month already marked filed). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/receive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.reject`

**POST /documents/{id}/reject** - Turn down a purchase order that is waiting for approval, with a reason. · scope: `account.doc.approve` · write · AI tool: `account_reject_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the purchase order is turned down. Stored on the document and in the audit log. · min length 1 · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/reject" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `documents.release-vat`

**POST /documents/{id}/release-vat** - Issue a tax invoice for the output VAT still parked on an invoice (goods by default) so it reaches the VAT return. Existing documents are not changed. · scope: `account.doc.issue` · write · AI tool: `account_release_parked_vat`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | enum("TODAY", "INVOICE_DATE") | yes | Date of the tax invoice issued late to release parked output VAT. Required, there is no default: INVOICE_DATE puts the VAT in the invoice's month (a filed PP30 may need an additional return); TODAY puts it in this month. |
| `goods` | boolean | no | Release parked VAT of goods lines. Default true. |
| `services` | boolean | no | Release parked VAT of service lines (normally released per payment). Default false. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted (TAX_INVOICE_LATE_DATE_CHOICE). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/release-vat" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"TODAY"}'
```

#### `documents.remind`

**POST /documents/{id}/remind** - Email the contact a payment reminder for this document, with a link to it. · scope: `account.payment.record` · write · AI tool: `account_email_document`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/remind" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.replace-tax-invoice`

**POST /documents/{id}/replace-tax-invoice** - Cancel a wrong tax invoice and issue its replacement in one step: new number, the original date, a note citing the original number and the reason; the original stays on file as cancelled. · scope: `account.doc.issue` · write · AI tool: `account_replace_tax_invoice`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the tax invoice was wrong. Printed on the replacement and noted in the sales-tax report. · min length 1 · max length 300 |
| `buyer` | object | no | Corrected buyer details. Fields not sent keep the original value. |
| `lines` | array of object | no | Corrected description/unit per original line, in order. Amounts cannot change here: a price change is a credit or debit note. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted (TAX_INVOICE_REPLACE; FILED_PERIOD_VAT_CHANGE when the month is marked filed). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/replace-tax-invoice" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `documents.respond`

**POST /documents/{id}/respond** - Record the customer answer to a quotation: accepted or rejected. · scope: `account.doc.create` · write · AI tool: `account_respond_quotation`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `accepted` | boolean | yes | True when the customer accepted the quotation, false when they turned it down. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/respond" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"accepted":true}'
```

#### `documents.send`

**POST /documents/{id}/send** - Send an issued document (or a payment reminder) to the customer by e-mail or LINE (the shop's LINE OA in the chat system; the customer must have linked LINE). The message is the shop template unless subject/body are given. Every attempt is logged (QUEUED -> SENT / FAILED with the reason). When the platform has no e-mail channel configured the attempt fails with that reason - nothing is pretended. · scope: `account.doc.create` · write · AI tool: `account_send_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | enum("EMAIL", "LINE") | yes | - |
| `purpose` | enum("DOCUMENT", "REMINDER") | no | - |
| `language` | enum("TH", "EN") | no | - |
| `to` | string | no | Another e-mail address (default: the contact's e-mail). An address that is not the contact's stored e-mail needs confirmNewRecipient true. · max length 200 · format email |
| `confirmNewRecipient` | boolean | no | Set true only after the user confirmed sending to an address that is not the contact's stored e-mail. |
| `subject` | string | no | max length 300 |
| `body` | string | no | max length 4000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/send" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"channel":"EMAIL"}'
```

#### `documents.stamp-duty-ref`

**POST /documents/{id}/stamp-duty-ref** - Store (or clear with null) the stamp duty payment reference (the code from the e-stamp duty payment, form Or.Sor.9) on a quotation or purchase order. · scope: `account.doc.create` · write · AI tool: `account_set_stamp_duty_ref`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `ref` | one of several shapes | yes | Payment reference shown after paying the stamp duty online; null clears it. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/stamp-duty-ref" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"ref":"example ref"}'
```

#### `documents.set-tags`

**PUT /documents/{id}/tags** - Replace every tag of one document with the given list. Works on any document that is not cancelled or voided. · scope: `account.doc.create` · write · AI tool: `account_set_document_tags`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `tags` | array of string | yes | Labels for grouping documents. At most 10 tags, each at most 30 characters. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/documents/123/tags" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"tags":[]}'
```

#### `bad-debt.write-off`

**POST /documents/{id}/write-off** - Write off the unpaid amount of a sales invoice as a bad debt: recorded as a non-cash settlement (channel BAD_DEBT) so the invoice is no longer outstanding; the entry uses the allowance for doubtful accounts first, then bad debt expense, and never reduces revenue; undue service VAT of the written-off part is released. The tax conditions (s.65 bis rules of Ministerial Regulation 186/374) come back as 409 legal_ack_required until `acknowledge` contains BAD_DEBT_TAX_CONDITIONS. Undo with payments void. · scope: `account.journal.adjust` · write · AI tool: `account_write_off_bad_debt`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `amountSatang` | integer | no | Amount to write off in satang; default the whole outstanding amount. |
| `date` | string | no | date (Thai calendar day, YYYY-MM-DD). |
| `note` | string | no | max length 300 |
| `idempotencyKey` | string | no | min length 8 · max length 80 |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/write-off" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.delete`

**DELETE /documents/{id}** - Cancel a draft document. The row is kept with status CANCELLED; issued documents must be voided instead. · scope: `account.doc.create` · write · AI tool: `account_delete_draft`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/documents/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `documents.update`

**PATCH /documents/{id}** - Change a draft document. Only fields that are sent are changed; sending `lines` replaces every line. Issued documents cannot be edited. · scope: `account.doc.create` · write · AI tool: `account_update_draft`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `contactId` | one of several shapes | no | Id of the customer or vendor in this book. |
| `issueDate` | string | no | issueDate (Thai calendar day, YYYY-MM-DD). |
| `dueDate` | one of several shapes | no | - |
| `validUntil` | one of several shapes | no | - |
| `vatMode` | enum("EXCLUDE", "INCLUDE", "NONE") | no | How the unit prices relate to VAT: `EXCLUDE` (price before VAT), `INCLUDE` (price already contains VAT) or `NONE`. |
| `vatTiming` | enum("ON_ISSUE", "ON_PAYMENT") | no | Tax point: `ON_ISSUE` for goods, `ON_PAYMENT` for services. Default: the setting of the book. |
| `vatPurchaseMode` | enum("CLAIM", "AWAITING", "NO_CLAIM") | no | Purchase VAT handling for the whole document: `CLAIM` (full tax invoice received), `AWAITING` (waiting for the vendor's tax invoice — parked until it is recorded) or `NO_CLAIM` (VAT kept on the document, posted to non-claimable input VAT). Default: `AWAITING` when the vendor has no 13-digit tax id, else `CLAIM`; lines on prohibited-category accounts default to `NO_CLAIM`. Claiming against a vendor without a tax id asks for acknowledgement when the document is issued. |
| `discountSatang` | integer | no | Discount on the whole document in satang (integer). · min 0 |
| `note` | one of several shapes | no | Note printed on the document. |
| `adjustReason` | one of several shapes | no | Reason required by the Revenue Department on credit and debit notes. |
| `adjustReasonCode` | one of several shapes | no | Credit/debit note reason code from the legal table: CN_* for credit notes, DN_* for debit notes, OTHER with adjustReason text. A code of the other note kind is accepted with a warning. |
| `sourceDocId` | one of several shapes | no | Id of the document this one refers to: a QUOTATION of this book for INVOICE; an invoice, receipt or tax invoice for credit and debit notes; any document of this book otherwise. An INVOICE pointing at anything but a QUOTATION is rejected with 422 `validation`. |
| `tags` | array of string | no | Labels for grouping documents. At most 10 tags, each at most 30 characters. |
| `lines` | array of object | no | Replaces every line of the draft when sent. Omit to keep the current lines. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/documents/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `documents.create`

**POST /documents** - Create a document as a draft: quotation, invoice, deposit, credit or debit note, expense, purchase, purchase order, or a grouped billing note. · scope: `account.doc.create` · write · AI tool: `account_create_document`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("QUOTATION", "INVOICE", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "EXPENSE", "PURCHASE", "PURCHASE_ORDER", "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED", "COMBINED_PAYMENT") | yes | Document type to create. Types that only come from a conversion (RECEIPT, TAX_INVOICE) are rejected with 422. |
| `contactId` | one of several shapes | no | Id of the customer or vendor in this book. |
| `issueDate` | string | no | issueDate (Thai calendar day, YYYY-MM-DD). |
| `dueDate` | one of several shapes | no | - |
| `validUntil` | one of several shapes | no | - |
| `vatMode` | enum("EXCLUDE", "INCLUDE", "NONE") | no | How the unit prices relate to VAT: `EXCLUDE` (price before VAT), `INCLUDE` (price already contains VAT) or `NONE`. |
| `vatTiming` | enum("ON_ISSUE", "ON_PAYMENT") | no | Tax point: `ON_ISSUE` for goods, `ON_PAYMENT` for services. Default: the setting of the book. |
| `vatPurchaseMode` | enum("CLAIM", "AWAITING", "NO_CLAIM") | no | Purchase VAT handling for the whole document: `CLAIM` (full tax invoice received), `AWAITING` (waiting for the vendor's tax invoice — parked until it is recorded) or `NO_CLAIM` (VAT kept on the document, posted to non-claimable input VAT). Default: `AWAITING` when the vendor has no 13-digit tax id, else `CLAIM`; lines on prohibited-category accounts default to `NO_CLAIM`. Claiming against a vendor without a tax id asks for acknowledgement when the document is issued. |
| `discountSatang` | integer | no | Discount on the whole document in satang (integer). · min 0 |
| `note` | one of several shapes | no | Note printed on the document. |
| `adjustReason` | one of several shapes | no | Reason required by the Revenue Department on credit and debit notes. |
| `adjustReasonCode` | one of several shapes | no | Credit/debit note reason code from the legal table: CN_* for credit notes, DN_* for debit notes, OTHER with adjustReason text. A code of the other note kind is accepted with a warning. |
| `sourceDocId` | one of several shapes | no | Id of the document this one refers to: a QUOTATION of this book for INVOICE; an invoice, receipt or tax invoice for credit and debit notes; any document of this book otherwise. An INVOICE pointing at anything but a QUOTATION is rejected with 422 `validation`. |
| `tags` | array of string | no | Labels for grouping documents. At most 10 tags, each at most 30 characters. |
| `refType` | string | no | Name of the record in your own system this document belongs to, for example `Booking`. · min length 1 · max length 60 |
| `refId` | string | no | Id of that record. Sending the same pair twice returns 409 `duplicate` with the existing id in `hint`. · min length 1 · max length 60 |
| `childIds` | array of string | no | Documents to group, for BILLING_NOTE and COMBINED_PAYMENT only. At least 2 ids. |
| `lines` | array of object | no | Lines of the document. At least one, except for BILLING_NOTE and COMBINED_PAYMENT which take `childIds` instead. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"type":"QUOTATION"}'
```

#### `echo`

**POST /echo** - Echo back the request body plus a random nonce (used to verify idempotency). · scope: `account.doc.create` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `text` | string | yes | min length 1 · max length 100 |
| `amountSatang` | integer | no | min 0 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/echo" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"text":"example text"}'
```

#### `etax.settings.update`

**PATCH /etax/settings** - Change e-Tax by Time Stamp settings (send only the fields that change). eligibility LISTED is the shop's own declaration that it filed form Kor.Or.01, was listed and registered the sender address; the system cannot check it. ccAddress empty = the address from the legal value table. · scope: `account.settings.manage` · write · AI tool: `account_update_etax_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `autoOnIssue` | boolean | no | - |
| `senderEmail` | string | no | Address the shop registered with the Revenue Department for sending (From). · max length 200 |
| `ccAddress` | string | no | Time-stamp system address in cc; empty string = legal table value. · max length 200 |
| `subjectDateFormat` | enum("DDMMYYYY_BE", "DDMMYYYY_CE") | no | - |
| `eligibility` | enum("UNDECLARED", "LISTED") | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/etax/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `favorites.save`

**POST /favorites** - Save a set of document lines under a name so it can be reused later. At most 20 sets are kept. · scope: `account.doc.create` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the saved set of lines. Saving with an existing name replaces it. · min length 1 · max length 80 |
| `lines` | array of object | yes | Lines of the template. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/favorites" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","lines":[]}'
```

#### `files.update`

**PATCH /files/{id}** - Change one document-vault file: link/unlink it to a document, move it to a folder, archive/restore it, flag it as not accounting, or set its document-type hint. At least one field is required. · scope: `account.document.manage` · write · AI tool: `account_update_file`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `documentId` | one of several shapes | no | Link the file to this document. Send null to unlink it. |
| `folder` | one of several shapes | no | Move the file into this folder. Send null to clear the folder. |
| `archived` | boolean | no | true archives (soft-deletes) the file, false restores it. |
| `notAccounting` | boolean | no | true flags the file as not an accounting document. |
| `docTypeHint` | one of several shapes | no | Document-type hint, only when the file is not linked to a document yet. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/files/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `files.bulk`

**POST /files/bulk** - Move or archive several document-vault files in one call. · scope: `account.document.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `ids` | array of string | yes | - |
| `folder` | one of several shapes | no | Move every file to this folder. |
| `archived` | boolean | no | true archives every file in the list. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/files/bulk" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"ids":[]}'
```

#### `finance-accounts.add-opening`

**POST /finance-accounts/{id}/opening** - Add one opening balance line to a money channel. Each line becomes its own journal entry, so a channel taken over from several old books keeps them apart. · scope: `account.finance.manage` · write · AI tool: `account_set_finance_opening`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | yes | date (Thai calendar day, YYYY-MM-DD). |
| `amountSatang` | integer | yes | Opening amount in satang. Negative means the channel was overdrawn when the books were taken over. |
| `note` | one of several shapes | no | What this opening line is, such as which old book it came from. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/finance-accounts/123/opening" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"example date","amountSatang":10000}'
```

#### `reconcile.statement-mapping.update`

**PUT /finance-accounts/{id}/statement-mapping** - Save which column of the statement file is the date, description, reference, money out, money in, single signed amount and balance (exact header text). Used when importing with useMapping. · scope: `account.reconcile` · write · AI tool: `account_update_statement_mapping`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | yes | min length 1 · max length 80 |
| `description` | string | no | max length 80 |
| `ref` | string | no | max length 80 |
| `debit` | string | no | max length 80 |
| `credit` | string | no | max length 80 |
| `amount` | string | no | max length 80 |
| `balance` | string | no | max length 80 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/finance-accounts/123/statement-mapping" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"example date"}'
```

#### `finance-accounts.archive`

**DELETE /finance-accounts/{id}** - Retire a money channel. Nothing is deleted: past entries stay in the books. A channel with a balance left, or one used for a payment this month, is refused. · scope: `account.finance.manage` · write · AI tool: `account_archive_finance_account`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/finance-accounts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `finance-accounts.update`

**PATCH /finance-accounts/{id}** - Change the details of one money channel. Fields that are not sent keep their current value. Opening balances are not touched here. · scope: `account.finance.manage` · write · AI tool: `account_update_finance_account`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 120 |
| `code` | one of several shapes | no | Channel code. Leave it out and the system issues the next free one, such as BSV001. |
| `bankSubtype` | one of several shapes | no | - |
| `bankName` | one of several shapes | no | Bank name as printed on documents, such as KBANK. |
| `bankBranch` | one of several shapes | no | Branch of the account. |
| `accountNo` | one of several shapes | no | Bank account number. |
| `accountName` | one of several shapes | no | Account holder name as registered with the bank. |
| `promptpayId` | one of several shapes | no | PromptPay id used to build payment QR codes for this channel. |
| `note` | one of several shapes | no | Free note kept with the channel. |
| `useForReceive` | boolean | no | Offer this channel when money comes in. Default true. |
| `useForPay` | boolean | no | Offer this channel when money goes out. Default true. |
| `showOnDocuments` | boolean | no | Print the account details on invoices so the customer can transfer. Default false. |
| `limitSatang` | one of several shapes | no | Ceiling of the float or the card limit in satang. Informational. |
| `holderUserId` | one of several shapes | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/finance-accounts/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `finance-accounts.create`

**POST /finance-accounts** - Add a cash box, bank account, wallet or petty cash float. A child ledger account is created with it, and the opening balance is posted as a journal entry. · scope: `account.finance.manage` · write · AI tool: `account_create_finance_account`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("CASH", "BANK", "E_WALLET", "PETTY_CASH") | yes | Kind of money channel. CASH is a cash box, BANK is a bank account, E_WALLET is a wallet such as TrueMoney, PETTY_CASH is a small float handed to staff. The channel code and the matching ledger account are created from this. |
| `name` | string | yes | Name shown everywhere, such as Kasikorn savings. · min length 1 · max length 120 |
| `code` | one of several shapes | no | Channel code. Leave it out and the system issues the next free one, such as BSV001. |
| `bankSubtype` | one of several shapes | no | - |
| `bankName` | one of several shapes | no | Bank name as printed on documents, such as KBANK. |
| `bankBranch` | one of several shapes | no | Branch of the account. |
| `accountNo` | one of several shapes | no | Bank account number. |
| `accountName` | one of several shapes | no | Account holder name as registered with the bank. |
| `promptpayId` | one of several shapes | no | PromptPay id used to build payment QR codes for this channel. |
| `note` | one of several shapes | no | Free note kept with the channel. |
| `useForReceive` | boolean | no | Offer this channel when money comes in. Default true. |
| `useForPay` | boolean | no | Offer this channel when money goes out. Default true. |
| `showOnDocuments` | boolean | no | Print the account details on invoices so the customer can transfer. Default false. |
| `limitSatang` | one of several shapes | no | Ceiling of the float or the card limit in satang. Informational. |
| `holderUserId` | one of several shapes | no | - |
| `openingSatang` | integer | no | Opening balance in satang carried over from the old books. A journal entry is posted for it. |
| `openingDate` | string | no | Date of the opening balance. Default today. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/finance-accounts" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"type":"CASH","name":"example name"}'
```

#### `finance.transfer`

**POST /finance-transfers** - Move money between two of your own channels, such as a cash deposit into the bank. One journal entry is posted. Sending the same Idempotency-Key again returns the first transfer instead of moving the money twice. · scope: `account.finance.manage` · write · AI tool: `account_transfer_funds`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fromId` | string | yes | Id of the channel the money leaves. · min length 1 · max length 40 |
| `toId` | string | yes | Id of the channel the money lands in. · min length 1 · max length 40 |
| `amountSatang` | integer | yes | Amount moved in satang. 5,000.00 baht is 500000. |
| `date` | string | no | Date of the transfer. Default today. |
| `note` | one of several shapes | no | Why the money was moved. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/finance-transfers" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fromId":"example fromId","toId":"example toId","amountSatang":10000}'
```

#### `fx.revaluation`

**POST /fx/revaluation** - Post ONE adjusting journal entry for the unrealised exchange difference of open foreign-currency receivables/payables at a date, using the closing rates given (gain 4950 / loss 6915). Idempotent per date. The shop reverses it next period itself if it wants to. · scope: `account.journal.adjust` · write · AI tool: `account_fx_revalue`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `asOf` | string | yes | - |
| `closingRates` | object | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/fx/revaluation" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"asOf":"example asOf","closingRates":{}}'
```

#### `fx.settings.update`

**PUT /fx/settings** - Choose the exchange-rate method used on foreign-currency tax invoices. Once chosen it must be used consistently unless the Revenue Department approves a change; documents using another source get warning FX_RATE_SOURCE_INCONSISTENT. · scope: `account.settings.manage` · write · AI tool: `account_update_fx_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rateSource` | enum("BANK_BUY", "BOT_REF") | no | - |
| `bankName` | string | no | max length 80 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/fx/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `goods-receipts.issue`

**POST /goods-receipts/{id}/issue** - Issue a draft goods receipt: number it, receive linked stock items into inventory at the purchase-order net unit price, and post Dr inventory / Cr goods received not invoiced (mapping GOODS_RECEIVED_NOT_INVOICED, default 2170). Over-receipt returns 409 legal_ack_required (GR_OVER_RECEIPT) until acknowledged. · scope: `account.expense.issue` · write · AI tool: `account_issue_goods_receipt`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted (after a 409 legal_ack_required). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/goods-receipts/123/issue" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `goods-receipts.to-purchase`

**POST /goods-receipts/{id}/to-purchase** - Create a DRAFT purchase record from an issued goods receipt (received quantities, purchase-order prices and VAT mode; stock lines post to goods received not invoiced (default 2170) so stock is not counted twice). Edit it to match the vendor's invoice; differences in quantity or price warn as a 3-way match (PO-GR-invoice) when issued. · scope: `account.expense.create` · write · AI tool: `account_goods_receipt_to_purchase`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/goods-receipts/123/to-purchase" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `goods-receipts.void`

**POST /goods-receipts/{id}/void** - Void a goods receipt that has no purchase record yet: stock goes back out with a reversing movement and the journal entry is reversed (nothing is deleted). A draft is simply cancelled. · scope: `account.doc.void` · write · AI tool: `account_void_goods_receipt`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/goods-receipts/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `goods-receipts.settings.update`

**PUT /goods-receipts/settings** - Set the over-receipt tolerance and the invoice price tolerance (0-100 %). · scope: `account.settings.manage` · write · AI tool: `account_update_gr_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `overTolerancePct` | integer | no | min 0 · max 100 |
| `priceTolerancePct` | integer | no | min 0 · max 100 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/goods-receipts/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `import.preview`

**POST /import/preview** - Check a CSV file before importing it: column mapping, per-row validation and a count of rows that would be created. · scope: `account.import` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("documents_revenue", "documents_expense", "contacts", "products", "chart_of_accounts") | yes | - |
| `text` | string | yes | Raw CSV content, UTF-8 (a leading BOM is fine). · min length 1 · max length 6000000 |
| `mapping` | object | no | Column index per field key. Omit to auto-match from the header row. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/import/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"documents_revenue","text":"example text"}'
```

#### `import.run`

**POST /import/run** - Import a CSV file for real, using a mapping already checked with import.preview. Rate-limited to 20 imports per hour per accounting book. · scope: `account.import` · write · AI tool: `account_import_csv`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("documents_revenue", "documents_expense", "contacts", "products", "chart_of_accounts") | yes | - |
| `text` | string | yes | min length 1 · max length 6000000 |
| `mapping` | object | yes | - |
| `skipErrorRows` | boolean | no | true creates the valid rows of a file that also has bad rows, instead of refusing the whole file. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/import/run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"documents_revenue","text":"example text","mapping":{}}'
```

#### `inbox.create-expense`

**POST /inbox/{fileId}/create-expense** - Confirm the AI proposal (or your own numbers) and issue a draft expense document from one inbox file. The file is linked to the document it creates and cannot be used to create a second one. · scope: `account.expense.create` · write · AI tool: `account_inbox_create_expense`

Path parameters: `fileId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `vendorName` | string | no | max length 200 |
| `vendorTaxId` | one of several shapes | no | - |
| `vendorPhone` | one of several shapes | no | - |
| `invoiceNo` | one of several shapes | no | - |
| `issueDate` | one of several shapes | no | - |
| `totalSatang` | integer | no | min 0 |
| `vatSatang` | integer | no | min 0 |
| `vatRateBp` | integer | no | min 0 · max 10000 |
| `docKind` | enum("RECEIPT", "TAX_INVOICE", "INVOICE", "SLIP", "OTHER") | no | - |
| `note` | one of several shapes | no | - |
| `inputVatStatus` | one of several shapes | no | Input VAT status already decided for this bill (CLAIM full tax invoice to the shop, PENDING check/await the tax invoice, NO_CLAIM). Default: from docKind. |
| `inputVatReason` | one of several shapes | no | With NO_CLAIM: why the input VAT cannot be claimed (section 82/5). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/inbox/123/create-expense" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `inbox.read`

**POST /inbox/{fileId}/read** - Have the AI assistant read one inbox photo and extract vendor, dates and amounts. Cached after the first successful read unless force is sent. · scope: `account.document.manage` · write · AI tool: `account_read_bill_image`

Path parameters: `fileId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `force` | boolean | no | Read again even if this file was already read successfully. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/inbox/123/read" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `inbox.ingest`

**POST /inbox/files** - Bring files from an external channel into the inbox. Safe to retry: a file whose sourceRef was already ingested is counted as duplicated instead of created again. · scope: `account.document.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `source` | enum("UPLOAD", "EMAIL", "CHAT", "APP", "API") | yes | - |
| `senderLabel` | one of several shapes | no | Who/what sent this, shown on the inbox card. |
| `files` | array of object | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/inbox/files" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"source":"UPLOAD","files":[]}'
```

#### `journal.approve`

**POST /journal/{id}/approve** - Approve a manual journal entry: the caller is stored as the approver with the time. A review flag that was set by saving the entry as a draft is cleared. Entries the system posted from documents, reversed entries and entries already approved are refused with 409. · scope: `account.journal.adjust` · write · AI tool: `account_approve_journal`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/journal/123/approve" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `journal.flag`

**POST /journal/{id}/flag** - Toggle the review flag of one journal entry. Flagged entries block closing the period they sit in, so this is how an app parks something for the accountant to look at. Calling it again clears the flag. · scope: `account.journal.adjust` · write · AI tool: `account_flag_journal`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `note` | one of several shapes | no | What has to be checked. Cleared when the flag is removed. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/journal/123/flag" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `journal.create`

**POST /journal** - Post a manual journal entry. Total debit must equal total credit and the entry must fall in a period that is still open. The entry is posted straight away, it is not a draft. The response carries warnings that never block: entry recorded later than the bookkeeping deadline for this kind of business (JV_LATE_ENTRY), no supporting document attached (JV_NO_SUPPORTING_DOC), not yet approved (JV_UNAPPROVED). · scope: `account.journal.adjust` · write · AI tool: `account_post_journal`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `date` | string | yes | date (Thai calendar day, YYYY-MM-DD). |
| `book` | enum("SALES", "PURCHASES", "RECEIPTS", "PAYMENTS", "GENERAL") | no | Journal book the entry belongs to. Default GENERAL. |
| `memo` | one of several shapes | no | What the entry is for. Shown in the journal list. Leaving it empty returns 409 legal_ack_required (JV_DESCRIPTION_MISSING): the general journal needs a description of each entry; resend with that code in acknowledge only if the owner really has none. |
| `approve` | boolean | no | true = record the caller as the approver of the entry at the same time. Default false: the entry is posted unapproved and approved later with journal.approve. |
| `lines` | array of object | yes | At least two lines. Total debit must equal total credit. |
| `attachmentIds` | array of string | no | Files to attach to the entry as evidence. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/journal" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"example date","lines":[]}'
```

#### `links.update`

**PATCH /links/{kind}** - Change the automation options of a linked system (auto-create contact, sync prices, auto-post, inbox from chat). · scope: `account.settings.manage` · write · AI tool: `account_update_connection`

Path parameters: `kind` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `options` | object | yes | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/links/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"options":{}}'
```

#### `links.connect`

**POST /links** - Link another system in this shop (POS, member system, inventory, ...) to this accounting book. · scope: `account.settings.manage` · write · AI tool: `account_connect_system`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("POS", "BUSINESS", "CRM", "MEMBER", "INVENTORY", "CHAT", "HR") | yes | - |
| `linkedId` | string | yes | min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/links" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"POS","linkedId":"example linkedId"}'
```

#### `mappings.set`

**PUT /mappings/{key}** - Point one posting rule at a different ledger account. The keys are the ones returned by the mappings list, such as AR, VAT_OUTPUT or DEPRECIATION_EXPENSE. Every document posted from now on uses the new account. · scope: `account.mapping.manage` · write · AI tool: `account_set_mapping`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `accountId` | string | yes | Ledger account this rule should post to. · min length 1 · max length 40 |
| `acknowledgeTypeMismatch` | boolean | no | Set true only after showing the user the 409 warning that the chosen account is of an unexpected type (for example receivables pointed at a cash account) and the user confirmed. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/mappings/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"accountId":"example accountId"}'
```

#### `marketplace.import`

**POST /marketplace/{platform}/imports** - Import a settlement file as a DRAFT (no posting yet). Orders already imported for the platform are skipped; the same file twice is refused. · scope: `account.import` · write · AI tool: `account_import_marketplace_file`

Path parameters: `platform` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fileName` | string | yes | min length 1 · max length 200 |
| `text` | string | yes | The CSV file content (UTF-8 text). · min length 1 · max length 4194304 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/marketplace/123/imports" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fileName":"example fileName","text":"example text"}'
```

#### `marketplace.fee-invoice`

**PUT /marketplace/imports/{id}/fee-invoice** - Set whether the platform's tax invoice for the fees of this draft import was received (RECEIVED = input VAT is posted; otherwise the fees are expensed in full). · scope: `account.import` · write · AI tool: `account_set_marketplace_fee_invoice`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("RECEIVED", "PENDING", "NONE") | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/marketplace/imports/123/fee-invoice" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"status":"RECEIVED"}'
```

#### `marketplace.post`

**POST /marketplace/imports/{id}/post** - Post a draft import as ONE journal entry: Dr platform clearing (full sales less seller vouchers) / Cr sales revenue + output VAT; Dr platform fees and shipping (+ input VAT only when the fee tax invoice was received) / Cr clearing; Dr bank / Cr clearing for the payout (when a payout bank account is set). A payout difference stays in clearing and must be acknowledged (MKT_PAYOUT_DIFFERENCE). · scope: `account.import` · write · AI tool: `account_post_marketplace_import`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | no | Posting date. Default: the latest order date in the file. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Warning codes the user has read and accepted (after a 409 legal_ack_required). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/marketplace/imports/123/post" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `marketplace.void`

**POST /marketplace/imports/{id}/void** - Void an import: a draft is discarded; a posted one is reversed (nothing deleted from the journal) and its orders can be imported again. · scope: `account.import` · write · AI tool: `account_void_marketplace_import`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/marketplace/imports/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `marketplace.mapping.update`

**PUT /marketplace/mappings/{platform}** - Save the column mapping of a platform's settlement file (exact header text per field: orderId and sale required), the bank account that receives payouts, and the fee tax-invoice status (RECEIVED = input VAT on fees is posted). · scope: `account.import` · write · AI tool: `account_update_marketplace_mapping`

Path parameters: `platform` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `columns` | object | yes | - |
| `bankFinanceId` | one of several shapes | no | - |
| `feeTaxInvoice` | enum("RECEIVED", "PENDING", "NONE") | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/marketplace/mappings/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"columns":{}}'
```

#### `payment-files.mark-sent`

**POST /payment-files/{id}/sent** - Mark a prepared payment-list file as given to the bank by the user (the system never sends it). Optional note (e.g. the bank's batch reference). · scope: `account.payment.record` · write · AI tool: `account_mark_payment_file_sent`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `note` | string | no | max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-files/123/sent" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `payment-files.void`

**POST /payment-files/{id}/void** - Void a payment-list file (its bills can go into a new file). Recorded payments are not touched. · scope: `account.payment.record` · write · AI tool: `account_void_payment_file`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 3 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-files/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `payment-files.templates.update`

**PUT /payment-files/templates** - Replace the shop's payment-list file templates (and optionally the debit account for {debitAccount}). Field formats: amount 0.00 | 0.00_NODOT | #,##0.00; date DD/MM/YYYY | YYYYMMDD | DDMMYYYY | YYYY-MM-DD | DD/MM/BBBB | DDMMBBBB (BBBB = Buddhist year); accountNo DIGITS | AS_IS. Header/trailer variables {count} {total} {totalSatang} {date} {debitAccount} {batchNo}, {name:width} pads. · scope: `account.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `templates` | array of object | yes | - |
| `debitAccount` | string | no | max length 30 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/payment-files/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"templates":[]}'
```

#### `payment-files.prepare`

**POST /payment-files** - Create and keep a payment-list file (status PREPARED) from the preview. Bills already in another active file need acknowledgement of PAYFILE_DUPLICATE. Records no payment and sends nothing - the user uploads the file to the bank themselves. · scope: `account.payment.record` · write · AI tool: `account_prepare_payment_file`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `groupId` | string | no | Combined-payment document id: every child bill with an outstanding balance. · max length 40 |
| `docIds` | array of string | no | Vendor bill / expense ids to pay. |
| `templateId` | string | no | File template id. Default: generic-csv. · max length 40 |
| `payDate` | string | no | Transfer date written in the file (YYYY-MM-DD). Default: today. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Warning codes the user has read and accepted (after a 409 legal_ack_required). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-files" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `payment-requests.cancel`

**POST /payment-requests/{id}/cancel** - Cancel a pending payment request. The link stops working immediately. A request that was already paid cannot be cancelled. · scope: `account.payment.record` · write · AI tool: `account_cancel_payment_request`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-requests/123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `payment-requests.confirm`

**POST /payment-requests/{id}/confirm** - Confirm by hand that the money for a static PromptPay request has arrived. The payment is recorded once; confirming again returns the same payment with duplicated true. · scope: `account.payment.record` · write · AI tool: `account_confirm_payment_request`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `paidAt` | string | no | paidAt (Thai calendar day, YYYY-MM-DD). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-requests/123/confirm" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `payment-requests.create`

**POST /payment-requests** - Create the link and PromptPay QR the customer pays with. Asking again while an identical request is still pending returns the same one instead of a second link. · scope: `account.payment.record` · write · AI tool: `account_create_payment_request`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `documentId` | string | yes | Id of the invoice, deposit receipt or debit note to collect. The amount is always the outstanding balance at this moment; it is never taken from the request. · min length 1 · max length 40 |
| `financeAccountId` | string | yes | Id of the bank account or wallet the money should land in. It must have a PromptPay id set. · min length 1 · max length 40 |
| `expiresInDays` | integer | no | How long the link stays usable. Default 7 days. · min 1 · max 90 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payment-requests" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"documentId":"example documentId","financeAccountId":"example financeAccountId"}'
```

#### `payments.record-group`

**POST /payments/group** - Record one transfer against a billing note or combined payment. The amount is spread over the child documents oldest due date first, and each child gets its own payment and ledger entry. · scope: `account.payment.record` · write · AI tool: `account_record_group_payment`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `groupId` | string | yes | Id of the billing note or combined payment. · min length 1 · max length 40 |
| `paidAt` | string | yes | paidAt (Thai calendar day, YYYY-MM-DD). |
| `financeAccountId` | one of several shapes | no | - |
| `tieOffSatang` | integer | yes | Total debt settled by this transfer in satang, cash plus withholding tax. It is spread over the child documents oldest due date first. |
| `feeSatang` | integer | no | Bank fee of this transfer in satang, booked once on the first child document. Default 0. · min 0 |
| `note` | one of several shapes | no | Short note kept on each payment row, at most 20 characters. |
| `wht` | array of object | no | Withholding tax per child document, when the payer deducted it. |
| `cheque` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payments/group" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"groupId":"example groupId","paidAt":"example paidAt","tieOffSatang":10000}'
```

#### `payments.record`

**POST /payments** - Record money received or paid against a document, with optional withholding tax, bank fee and cheque. The ledger, the document status and the finance account balance all move together. · scope: `account.payment.record` · write · AI tool: `account_record_payment`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `documentId` | string | yes | Id of the invoice, deposit, purchase or expense being settled. A receipt issued from an invoice settles the invoice. · min length 1 · max length 40 |
| `rows` | array of object | yes | One entry per time money moved. Several entries are recorded as one batch, in order. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payments" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"documentId":"example documentId","rows":[]}'
```

#### `periods.close`

**POST /periods/{key}/close** - Close one accounting period. The pre-close checklist runs first: the suspense account must be clear and no entry in the period may still be flagged for review. Once closed nothing can be posted into it any more. · scope: `account.period.close` · write · AI tool: `account_close_period`

Path parameters: `key` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/close" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `periods.signoff-revoke`

**POST /periods/{key}/signoff/revoke** - Withdraw a sign-off with a reason (withdrawing the accountant's approval also withdraws the owner's acknowledgement). History is kept. · scope: `account.period.close` · write · AI tool: `account_revoke_period_signoff`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `role` | enum("ACCOUNTANT", "OWNER") | yes | - |
| `reason` | string | yes | min length 1 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/signoff/revoke" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"role":"ACCOUNTANT","reason":"reason for the audit log"}'
```

#### `periods.signoff`

**POST /periods/{key}/signoff** - Sign off a month: role ACCOUNTANT = the accountant approves the month's books; role OWNER = the owner acknowledges after the accountant (owner only). This does not close the period and files nothing. · scope: `account.period.close` · write · AI tool: `account_signoff_period`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `role` | enum("ACCOUNTANT", "OWNER") | yes | - |
| `note` | string | no | max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/signoff" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"role":"ACCOUNTANT"}'
```

#### `periods.vat-additional`

**POST /periods/{key}/vat-additional** - File an additional VAT return (PP.30) for a month that is already marked as filed, after documents changed that month. The new figures come from the books; the difference against the latest filed figures is returned and kept with its own record. Refused when nothing changed. · scope: `account.period.close` · write · AI tool: `account_file_vat_additional`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `excessChoice` | enum("CARRY_FORWARD", "REFUND") | no | What to do when input VAT is more than output VAT: CARRY_FORWARD to the next month (default from the book setting) or REFUND. |
| `note` | one of several shapes | no | Why the additional return is filed. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/vat-additional" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `periods.vat-credit-carry`

**POST /periods/{key}/vat-credit-carry** - Set the VAT credit brought forward into one month by hand, for example to match what the accountant filed. Every change is kept as history with its reason. Send amountSatang null to go back to the amount the system works out from the previous month. · scope: `account.period.close` · write · AI tool: `account_set_vat_credit_carry`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `amountSatang` | one of several shapes | yes | Credit brought forward in satang, or null to use the system amount again. |
| `reason` | string | yes | Why the credit is being changed. Kept in the history. · min length 3 · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/vat-credit-carry" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"amountSatang":"example amountSatang","reason":"reason for the audit log"}'
```

#### `periods.vat-filed`

**POST /periods/{key}/vat-filed** - Record that the VAT return (form PP.30) of one month has been filed. Every line of the return (sales at the standard rate, zero rated and exempt sales, purchases, output and input VAT, credit brought forward, net payable or excess) is taken from the books and kept as the filed figures. The amounts in the request are optional: they are stored as declared and a warning is returned when they differ from the books. This is checklist item four when the period is closed. · scope: `account.period.close` · write · AI tool: `account_file_vat_return`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `salesVatSatang` | integer | no | Output VAT on the return as filed, in satang. Optional; the books are used when it is missing. · min 0 |
| `inputVatSatang` | integer | no | Input VAT on the return as filed, in satang. Optional; the books are used when it is missing. · min 0 |
| `excessChoice` | enum("CARRY_FORWARD", "REFUND") | no | What to do when input VAT is more than output VAT: CARRY_FORWARD to the next month (default from the book setting) or REFUND. |
| `note` | one of several shapes | no | How it was filed, for example through the e-filing site. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/vat-filed" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `petty-cash.reimburse`

**POST /petty-cash/reimburse** - Refill a petty cash box by exactly one expense that was paid out of it, so the float returns to its ceiling. The same expense cannot be claimed twice. · scope: `account.finance.manage` · write · AI tool: `account_petty_cash_reimburse`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `paymentId` | string | yes | Id of the expense payment that was paid out of the petty cash box. Take it from the payments of the expense document. · min length 1 · max length 40 |
| `sourceFinanceAccountId` | string | yes | Id of the bank account or cash box that refills the box. · min length 1 · max length 40 |
| `date` | string | no | Date of the refill. Default today. |
| `note` | one of several shapes | no | Note kept on the transfer. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/petty-cash/reimburse" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"paymentId":"example paymentId","sourceFinanceAccountId":"example sourceFinanceAccountId"}'
```

#### `petty-cash.top-up`

**POST /petty-cash/top-up** - Put money into a petty cash box from a bank account or cash box. Booked as a transfer between the two channels. · scope: `account.finance.manage` · write · AI tool: `account_petty_cash_top_up`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `pettyId` | string | yes | Id of the petty cash box being filled. It must be a PETTY_CASH channel. · min length 1 · max length 40 |
| `sourceFinanceAccountId` | string | yes | Id of the bank account or cash box the money comes from. · min length 1 · max length 40 |
| `amountSatang` | integer | yes | Amount put into the box, in satang. |
| `date` | string | no | Date of the top up. Default today. |
| `note` | one of several shapes | no | Note kept on the transfer. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/petty-cash/top-up" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"pettyId":"example pettyId","sourceFinanceAccountId":"example sourceFinanceAccountId","amountSatang":10000}'
```

#### `pos.shift-variances.post`

**POST /pos/shift-variances/post** - Post the cash over/short of closed POS shifts that are not in the ledger yet: over = Dr cash / Cr cash over (other income), short = Dr cash short (expense) / Cr cash. One journal entry per shift, never netted across shifts. Shifts in a closed period fail one by one. · scope: `account.journal.adjust` · write · AI tool: `account_post_shift_variances`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | from (Thai calendar day, YYYY-MM-DD). |
| `to` | string | no | to (Thai calendar day, YYYY-MM-DD). |
| `refIds` | array of string | no | Only these shift/recount ids (from GET /pos/shift-variances refId). Default: all unposted in the range. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/pos/shift-variances/post" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `postings.acknowledge`

**POST /postings/acknowledge** - Acknowledge postings that failed for good and will never be posted, so they stop blocking the month close (they stay in the list, marked acknowledged). Only rows in state FAILED can be acknowledged. A reason of at least 5 characters is required and is kept with who acknowledged it. · scope: `account.period.close` · write · AI tool: `account_acknowledge_postings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `eventIds` | array of string | yes | Ids of the queue events (the `id` of rows from postings.list). |
| `reason` | string | yes | Why these postings will never be posted (kept in the history). · min length 5 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/postings/acknowledge" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"eventIds":[],"reason":"reason for the audit log"}'
```

#### `postings.retry`

**POST /postings/retry** - Retry failed or stuck postings now, after the cause is fixed (for example a closed month reopened). Same path as the screen's retry button: rows already posted, being processed or waiting for their next automatic try are skipped, and a retry never posts twice. Answers which rows were reset and the result per row. · scope: `account.journal.adjust` · write · AI tool: `account_retry_postings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `eventIds` | array of string | yes | Ids of the queue events (the `id` of rows from postings.list). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/postings/retry" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"eventIds":[]}'
```

#### `print.images.update`

**PUT /print/images** - Upload (PNG/JPEG, at most 1 MB, base64) or remove (dataBase64 null) the company stamp or the signature image printed on documents. New images apply to documents issued from now on; issued documents keep the image frozen at issue. · scope: `account.settings.manage` · write · AI tool: `account_set_print_image`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("stamp", "signature") | yes | - |
| `contentType` | enum("image/png", "image/jpeg") | no | - |
| `dataBase64` | one of several shapes | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/print/images" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"stamp","dataBase64":"example dataBase64"}'
```

#### `print.templates.update`

**PUT /print/templates** - Change the book's default print template/language, per-document-type overrides ({"TAX_INVOICE":{"language":"EN"}}, null fields remove an override) the signer name/title and, per template, whether foreign-currency documents print the foreign unit price as a reference column (fxRefByTemplate; default on - amounts stay in baht). Already issued documents keep the seller data, notes, stamp and signature frozen when they were issued. · scope: `account.settings.manage` · write · AI tool: `account_update_print_templates`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `template` | enum("STANDARD", "COMPACT", "WITH_IMAGES", "CLASSIC") | no | - |
| `language` | enum("TH", "EN") | no | - |
| `byType` | object | no | - |
| `signerName` | string | no | max length 80 |
| `signerTitle` | string | no | max length 80 |
| `fxRefByTemplate` | object | no | Per template: print the foreign unit price as a reference column on foreign-currency documents (default true). |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/print/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `products.set-bundle`

**PUT /products/{id}/bundle** - Replace the recipe of a bundle product with the given components and quantities. · scope: `account.product.manage` · write · AI tool: `account_set_product_bundle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `items` | array of object | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/products/123/bundle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"items":[]}'
```

#### `products.deposit-kind`

**PUT /products/{id}/deposit-kind** - Set what kind of security deposit a product/service line is: REAL_ESTATE (room/house rent deposit, VAT exempt), SERVICE_VAT (meter, key card, parking card: VAT when received, credit note when returned), HOTEL_DAMAGE (check-in damage deposit, unverified case), NONE. Returns warnings when the product's VAT rate does not match the kind. · scope: `account.product.manage` · write · AI tool: `account_set_deposit_kind`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("NONE", "REAL_ESTATE", "SERVICE_VAT", "HOTEL_DAMAGE") | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/products/123/deposit-kind" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"NONE"}'
```

#### `products.unlink-inventory`

**DELETE /products/{id}/link-inventory** - Unlink this product from its warehouse item. The last known quantity is frozen onto the product itself. · scope: `account.product.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/products/123/link-inventory" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `products.link-inventory`

**POST /products/{id}/link-inventory** - Link this product to a warehouse item (existing or newly created) so its stock is tracked there. · scope: `account.product.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `itemId` | string | no | Id of an existing item in the warehouse module to link to. · max length 40 |
| `createItem` | object | no | Create a new warehouse item from this product's data instead of linking an existing one. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/products/123/link-inventory" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `products.add-opening-lot`

**POST /products/{id}/opening-lots** - Add an opening balance lot: receives the quantity into stock at the given unit cost and posts the opening journal entry. · scope: `account.product.manage` · write · AI tool: `account_add_opening_stock`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | yes | date (Thai calendar day, YYYY-MM-DD). |
| `qty` | number | yes | max 1000000000 |
| `unitCostSatang` | integer | yes | min 0 |
| `warehouseId` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/products/123/opening-lots" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"example date","qty":0,"unitCostSatang":10000}'
```

#### `products.archive`

**DELETE /products/{id}** - Deactivate a product/service/bundle (soft delete). Past documents keep referencing it. · scope: `account.product.manage` · write · AI tool: `account_archive_product`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/products/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `products.update`

**PATCH /products/{id}** - Change a product. Only the fields that are sent are changed; the rest keep their current value. · scope: `account.product.manage` · write · AI tool: `account_update_product`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("GOODS", "SERVICE", "BUNDLE") | no | - |
| `name` | string | no | min length 1 · max length 100 |
| `nameEn` | one of several shapes | no | - |
| `sku` | one of several shapes | no | - |
| `code` | one of several shapes | no | - |
| `barcode` | one of several shapes | no | - |
| `unitId` | one of several shapes | no | - |
| `category` | one of several shapes | no | - |
| `description` | one of several shapes | no | - |
| `salePriceSatang` | one of several shapes | no | Sale price in satang (integer). 1,500.00 baht is 150000. |
| `buyPriceSatang` | one of several shapes | no | Cost/buy price in satang (integer). |
| `vatRateBp` | integer | no | VAT rate in basis points (1% = 100), 0 = zero rated, -1 = exempt. Default: the standard rate in the book's legal value table (GET /settings/tax). · min -1 · max 10000 |
| `purchaseVatRateBp` | one of several shapes | no | Purchase VAT rate. Null uses vatRateBp. |
| `incomeAccountId` | one of several shapes | no | - |
| `expenseAccountId` | one of several shapes | no | - |
| `cogsAccountCode` | one of several shapes | no | - |
| `inventoryAccountCode` | one of several shapes | no | - |
| `trackStock` | boolean | no | Accepted for forward compatibility; use POST /products/{id}/link-inventory to actually track stock in a warehouse. |
| `imageUrl` | one of several shapes | no | - |
| `defaultWhtType` | one of several shapes | no | - |
| `defaultWhtRateBp` | one of several shapes | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/products/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `products.create`

**POST /products** - Create a good, service or bundle. A matching SKU returns 409. · scope: `account.product.manage` · write · AI tool: `account_create_product`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("GOODS", "SERVICE", "BUNDLE") | yes | - |
| `name` | string | yes | min length 1 · max length 100 |
| `nameEn` | one of several shapes | no | - |
| `sku` | one of several shapes | no | - |
| `code` | one of several shapes | no | - |
| `barcode` | one of several shapes | no | - |
| `unitId` | one of several shapes | no | - |
| `category` | one of several shapes | no | - |
| `description` | one of several shapes | no | - |
| `salePriceSatang` | one of several shapes | no | Sale price in satang (integer). 1,500.00 baht is 150000. |
| `buyPriceSatang` | one of several shapes | no | Cost/buy price in satang (integer). |
| `vatRateBp` | integer | no | VAT rate in basis points (1% = 100), 0 = zero rated, -1 = exempt. Default: the standard rate in the book's legal value table (GET /settings/tax). · min -1 · max 10000 |
| `purchaseVatRateBp` | one of several shapes | no | Purchase VAT rate. Null uses vatRateBp. |
| `incomeAccountId` | one of several shapes | no | - |
| `expenseAccountId` | one of several shapes | no | - |
| `cogsAccountCode` | one of several shapes | no | - |
| `inventoryAccountCode` | one of several shapes | no | - |
| `trackStock` | boolean | no | Accepted for forward compatibility; use POST /products/{id}/link-inventory to actually track stock in a warehouse. |
| `imageUrl` | one of several shapes | no | - |
| `defaultWhtType` | one of several shapes | no | - |
| `defaultWhtRateBp` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/products" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"type":"GOODS","name":"example name"}'
```

#### `goods-receipts.create`

**POST /purchase-orders/{id}/goods-receipts** - Create a DRAFT goods receipt from an approved purchase order. Lines omitted = receive everything still outstanding; partial receipts allowed. Receiving more than ordered (beyond the shop's tolerance) returns warning GR_OVER_RECEIPT (acknowledged when issuing). A goods receipt is not a tax document: input VAT still comes from the vendor's tax invoice. · scope: `account.expense.create` · write · AI tool: `account_create_goods_receipt`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `lines` | array of object | no | - |
| `issueDate` | string | no | - |
| `note` | string | no | max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/purchase-orders/123/goods-receipts" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `reconcile.confirm`

**POST /reconcile/{period}/confirm** - Confirm bank reconciliation for one channel and month. Only possible when the difference is zero and nothing is left pending. · scope: `account.reconcile` · write · AI tool: `account_confirm_reconciliation`

Path parameters: `period` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `financeAccountId` | string | yes | min length 1 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/123/confirm" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"financeAccountId":"example financeAccountId"}'
```

#### `reconcile.reopen`

**POST /reconcile/{period}/reopen** - Reopen a month that was already confirmed, so its lines can be matched or fixed again. · scope: `account.period.reopen` · write · AI tool: `account_reopen_reconciliation`

Path parameters: `period` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `financeAccountId` | string | yes | min length 1 |
| `reason` | string | yes | Why this confirmed month is being reopened. Kept in the audit log. · min length 1 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/123/reopen" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"financeAccountId":"example financeAccountId","reason":"reason for the audit log"}'
```

#### `reconcile.aliases.remove`

**DELETE /reconcile/aliases/{id}** - Forget a learned payer name. · scope: `account.reconcile` · write · AI tool: `account_remove_bank_alias`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/reconcile/aliases/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reconcile.aliases.add`

**POST /reconcile/aliases** - Teach the matcher that a payer name on statements is this contact. · scope: `account.reconcile` · write · AI tool: `account_add_bank_alias`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `contactId` | string | yes | min length 1 · max length 40 |
| `alias` | string | yes | min length 3 · max length 80 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/aliases" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"contactId":"example contactId","alias":"example alias"}'
```

#### `reconcile.accept-proposal`

**POST /reconcile/lines/{id}/accept** - Accept the proposal of one statement line in one step: match it, or record the payment of the proposed document, the bank fee / interest entry or the transfer between own accounts, then match. The payer name is learned for the document's contact. Undo a match with the unmatch operation. · scope: `account.reconcile` · write · AI tool: `account_accept_match_proposal`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/lines/123/accept" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reconcile.create-entry`

**POST /reconcile/lines/{id}/create-entry** - Post a journal entry straight from a bank statement line that has no matching document in the books, such as a bank fee or interest income. · scope: `account.reconcile` · write · AI tool: `account_statement_line_entry`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("FEE", "INTEREST", "OTHER") | yes | FEE posts to the bank fee account, INTEREST to interest income, OTHER lets you pick the ledger account. |
| `accountCode` | one of several shapes | no | Ledger account code. Required when kind is OTHER. |
| `note` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/lines/123/create-entry" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"FEE"}'
```

#### `reconcile.match`

**POST /reconcile/lines/{id}/match** - Manually match one bank statement line to a system journal line. The amounts must be exactly equal. · scope: `account.reconcile` · write · AI tool: `account_match_statement_line`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `journalLineId` | string | yes | Id of the system journal line, taken from `systemEntries` of `reconcile.get`. · min length 1 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/lines/123/match" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"journalLineId":"example journalLineId"}'
```

#### `reconcile.skip`

**POST /reconcile/lines/{id}/skip** - Skip one bank statement line, for example a duplicate the bank recorded that has nothing to do with the business. · scope: `account.reconcile` · write · AI tool: `account_skip_statement_line`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/lines/123/skip" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `reconcile.unmatch`

**POST /reconcile/lines/{id}/unmatch** - Undo a match on one bank statement line. Both sides go back to unmatched. · scope: `account.reconcile` · write · AI tool: `account_unmatch_statement_line`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/lines/123/unmatch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reconcile.auto-match`

**POST /reconcile/statements/{id}/auto-match** - Re-run automatic matching on one imported statement. Lines already matched, created or skipped by a person are left untouched. · scope: `account.reconcile` · write · AI tool: `account_auto_match_statement`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/statements/123/auto-match" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reconcile.smart-match`

**POST /reconcile/statements/{id}/smart-match** - Run automatic matching on an imported statement (same-day unique amount = matched; otherwise proposals) and score every proposal 0-100 (amount, date distance, document number in the description, payer names the shop confirmed before). Lines without a match get proposals: open document with the same outstanding amount (DOCUMENT), bank fee (FEE), interest (INTEREST) or transfer between the shop's own accounts (TRANSFER). · scope: `account.reconcile` · write · AI tool: `account_smart_match_statement`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/statements/123/smart-match" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reconcile.preview-statement`

**POST /reconcile/statements/preview** - Parse a bank statement CSV without saving anything, so the caller can show what would be imported. · scope: `account.reconcile` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `financeAccountId` | string | yes | Id of the bank/e-wallet channel this statement belongs to. · min length 1 |
| `period` | string | yes | Month the statement covers, `YYYY-MM`. |
| `source` | enum("KBANK", "SCB", "KTB", "BBL", "GENERIC") | yes | Bank statement column layout to parse the file with. |
| `text` | string | yes | Raw CSV content of the statement file, UTF-8 (a leading BOM is fine). · min length 1 · max length 6000000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/statements/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"financeAccountId":"example financeAccountId","period":"example period","source":"KBANK","text":"example text"}'
```

#### `reconcile.import-statement`

**POST /reconcile/statements** - Import a bank statement CSV for one channel and month. Safe to send the same file again: rows already imported are counted as duplicated instead of imported a second time. · scope: `account.reconcile` · write · AI tool: `account_import_bank_statement`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `financeAccountId` | string | yes | min length 1 |
| `period` | string | yes | - |
| `source` | enum("KBANK", "SCB", "KTB", "BBL", "GENERIC") | yes | Bank statement column layout to parse the file with. |
| `fileName` | string | yes | min length 1 · max length 200 |
| `text` | string | yes | min length 1 · max length 6000000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reconcile/statements" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"financeAccountId":"example financeAccountId","period":"example period","source":"KBANK","fileName":"example fileName","text":"example text"}'
```

#### `recurring.set-active`

**POST /recurring/{id}/active** - Pause or resume a recurring rule without touching its history. · scope: `account.doc.create` · write · AI tool: `account_pause_recurring`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | True resumes the rule, false pauses it. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/recurring/123/active" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `recurring.run`

**POST /recurring/{id}/run** - Run one recurring rule now. Producing a period twice is impossible, so calling this repeatedly is safe. · scope: `account.doc.create` · write · AI tool: `account_run_recurring_now`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/recurring/123/run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `recurring.delete`

**DELETE /recurring/{id}** - Delete a recurring rule. Documents it already produced are kept; only the schedule stops. · scope: `account.doc.create` · write · AI tool: `account_delete_recurring`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/recurring/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `recurring.update`

**PATCH /recurring/{id}** - Change a recurring rule. Only the fields that are sent change; sending `template` replaces the whole template. · scope: `account.doc.create` · write · AI tool: `account_update_recurring`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | Name of the rule, shown in the recurring documents list. · min length 1 · max length 120 |
| `docType` | enum("INVOICE", "QUOTATION", "EXPENSE", "PURCHASE") | no | Type of document this rule produces. |
| `contactId` | one of several shapes | no | Contact of every document produced. Required when `autoApprove` is true. |
| `frequency` | enum("WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY") | no | How often a document is produced. |
| `dayOfMonth` | one of several shapes | no | Day of the month for MONTHLY, QUARTERLY and YEARLY. 31 is clamped to the last day of short months. |
| `weekday` | one of several shapes | no | Day of the week for WEEKLY: 0 is Sunday. |
| `startDate` | string | no | startDate (Thai calendar day, YYYY-MM-DD). |
| `endDate` | one of several shapes | no | - |
| `leadDays` | integer | no | Produce the document this many days before its date. · min 0 · max 60 |
| `autoApprove` | boolean | no | True issues each document automatically; false leaves it as a draft to check. |
| `active` | boolean | no | False pauses the rule without deleting its history. |
| `template` | object | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/recurring/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `recurring.create`

**POST /recurring** - Create a rule that produces the same document every week, month, quarter or year. · scope: `account.doc.create` · write · AI tool: `account_create_recurring`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the rule, shown in the recurring documents list. · min length 1 · max length 120 |
| `docType` | enum("INVOICE", "QUOTATION", "EXPENSE", "PURCHASE") | yes | Type of document this rule produces. |
| `contactId` | one of several shapes | no | Contact of every document produced. Required when `autoApprove` is true. |
| `frequency` | enum("WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY") | yes | How often a document is produced. |
| `dayOfMonth` | one of several shapes | no | Day of the month for MONTHLY, QUARTERLY and YEARLY. 31 is clamped to the last day of short months. |
| `weekday` | one of several shapes | no | Day of the week for WEEKLY: 0 is Sunday. |
| `startDate` | string | yes | startDate (Thai calendar day, YYYY-MM-DD). |
| `endDate` | one of several shapes | no | - |
| `leadDays` | integer | yes | Produce the document this many days before its date. · min 0 · max 60 |
| `autoApprove` | boolean | yes | True issues each document automatically; false leaves it as a draft to check. |
| `active` | boolean | yes | False pauses the rule without deleting its history. |
| `template` | object | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/recurring" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","docType":"INVOICE","frequency":"WEEKLY","startDate":"example startDate","leadDays":0,"autoApprove":true,"active":true,"template":{}}'
```

#### `reminders.settings.update`

**PUT /reminders/settings** - Change the automatic payment reminder rules and/or templates. Templates equal to the system ones are not stored. Reminders stop by themselves when paid, written off, on collection hold or the customer opted out. · scope: `account.settings.manage` · write · AI tool: `account_update_reminder_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `offsets` | array of integer | no | Days relative to the due date, e.g. [-3, 1, 7] (negative = before). |
| `maxCount` | integer | no | min 1 · max 10 |
| `quietStart` | string | no | - |
| `quietEnd` | string | no | - |
| `channel` | enum("EMAIL", "LINE", "EMAIL_LINE") | no | - |
| `templates` | array of object | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/reminders/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `reports.dbd-mapping.update`

**PUT /reports/dbd-mapping** - Replace the shop's account -> DBD statement line mapping rows. Each row: form '1'|'2', from (account code), to (end of range or null), line (BS:<no> or PL:<no> of that form). Only affects the DBD export page. · scope: `account.settings.manage` · write · AI tool: `account_update_dbd_mapping`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rows` | array of object | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/reports/dbd-mapping" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"rows":[]}'
```

#### `reports.email`

**POST /reports/email** - Send the daily or weekly summary report by email right now, to the recipients configured in accounting policy. Skipped (not an error) when no recipients are configured yet or outbound email is not set up on this server. · scope: `account.report.view` · write · AI tool: `account_email_report`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("daily", "weekly") | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/reports/email" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"daily"}'
```

#### `review.resolve`

**POST /review-items/{id}/resolve** - Close a review note (it stays in the history with who closed it and why). · scope: `account.journal.view` · write · AI tool: `account_resolve_review_note`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `note` | string | no | max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/review-items/123/resolve" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `review.add`

**POST /review-items** - Mark a document, journal entry or period (YYYY-MM) for review with a comment. It stays in the review queue until resolved. · scope: `account.journal.view` · write · AI tool: `account_add_review_note`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `targetType` | enum("DOCUMENT", "JOURNAL", "PERIOD") | yes | - |
| `targetId` | string | yes | min length 1 · max length 40 |
| `body` | string | yes | min length 1 · max length 2000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/review-items" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"targetType":"DOCUMENT","targetId":"example targetId","body":"example body"}'
```

#### `settings.assistant-limits.update`

**PUT /settings/assistant-limits** - Set or clear the assistant's per-role amount limit. `limits` maps an accounting role key (OWNER, MANAGER or a shop role key) to an amount in satang, null for no limit, or "default" to fall back to each member's approval cap. · scope: `account.settings.manage` · write · AI tool: `account_set_assistant_limits`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `limits` | object | yes | Role key → satang (integer ≥ 0), null = no limit, "default" = use each member's approval cap. |
| `reason` | string | no | Why the limit changes (kept in the audit log). · max length 200 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/settings/assistant-limits" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"limits":{}}'
```

#### `settings.compliance.update`

**PATCH /settings/compliance** - Replace the shop's own rows of the other legal values (keeping period, dorm deposit limits) and/or choose how POS tips are booked: LIABILITY = held for staff (no VAT), REVENUE_VAT = shop revenue with output VAT (default), STAFF_DIRECT = cash tips go straight to staff (not booked). Values that differ from an official default are accepted and returned with a warning. · scope: `account.settings.manage` · write · AI tool: `account_update_compliance_values`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rows` | array of object | no | Replaces ALL shop rows. [] = use the system defaults. |
| `tipTreatment` | enum("LIABILITY", "REVENUE_VAT", "STAFF_DIRECT") | no | - |
| `reason` | string | no | max length 500 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings/compliance" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.documents.next-no`

**POST /settings/documents/{docType}/next-no** - Set the next running number of one document type. Cannot go lower than a number already used this period. · scope: `account.settings.manage` · write · AI tool: `account_set_next_doc_no`

Path parameters: `docType` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `nextNo` | integer | yes | min 1 · max 999999 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/settings/documents/123/next-no" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"nextNo":1}'
```

#### `settings.documents.update`

**PATCH /settings/documents/{docType}** - Change the numbering pattern, due days, footer note, terms or print settings of one document type, or the book-wide tax invoice and purchase input VAT settings. · scope: `account.settings.manage` · write · AI tool: `account_update_document_settings`

Path parameters: `docType` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `prefix` | string | no | Code shown before the running number, such as "INV". · max length 12 |
| `pattern` | string | no | Number pattern. Tokens: {prefix} {yyyy} {yy} {mm} {dd} {br} and a sequence token such as {seq4} (4-digit running number) or {seq}. · max length 60 |
| `reset` | enum("NONE", "YEARLY", "MONTHLY") | no | When the running number resets to 1. |
| `dueDays` | integer | no | Payment due days (purchase orders: lead time to receive goods). · min 0 · max 3650 |
| `validDays` | integer | no | Quotation validity in days. · min 0 · max 3650 |
| `notes` | string | no | Footer note printed at the bottom of this document type. · max length 1000 |
| `terms` | string | no | Payment terms line printed on this document type. · max length 500 |
| `publicLink` | object | no | - |
| `autoTaxInvoice` | enum("MANUAL", "ON_PAYMENT", "ON_INVOICE") | no | Service lines: when the tax invoice is issued automatically (ON_PAYMENT = per payment · ON_INVOICE = with the invoice · MANUAL). |
| `goodsTaxInvoiceOnIssue` | boolean | no | Goods lines: issue the tax invoice together with the invoice (default true). Off = goods output VAT stays parked and a warning shows after the month. |
| `inputVat` | object | no | Purchase input VAT settings of the whole book (same card as the tax invoice settings on screen). |
| `printTemplate` | enum("STANDARD", "COMPACT", "WITH_IMAGES") | no | - |
| `channels` | array of string | no | Money channel ids, in the order printed on documents. |
| `depositTaxInvoiceOnReceipt` | boolean | no | Book-wide. Issue the tax invoice of a deposit receipt automatically when the deposit is fully received, dated the payment date (default true). |
| `autoReceiptOnPayment` | boolean | no | Book-wide. Issue a receipt automatically for every payment received against an invoice, including payments through a billing note (default true). Turning it off returns 409 legal_ack_required with RECEIPT_AUTO_OFF (receipt duty thresholds); send again with acknowledge. |
| `depositForfeit` | enum("KEEP_VAT", "CREDIT_NOTE") | no | Book-wide. When a deposit that already has a tax invoice is forfeited: `KEEP_VAT` (default: no credit note, output VAT stays) or `CREDIT_NOTE` (credit note, the kept money is booked as damages without VAT). Unsettled rule - check with the shop's accountant. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings/documents/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.permissions.assign`

**POST /settings/permissions/assign** - Assign an accounting role to one staff member. Writes the permissions immediately. · scope: `account.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `membershipId` | string | yes | min length 1 |
| `roleKey` | string | yes | min length 1 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/settings/permissions/assign" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"membershipId":"example membershipId","roleKey":"example roleKey"}'
```

#### `settings.permissions.set-cap`

**PUT /settings/permissions/caps/{membershipId}** - Set the approval ceiling of one staff member in satang. null removes the ceiling. · scope: `account.settings.manage` · write

Path parameters: `membershipId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `capSatang` | one of several shapes | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/settings/permissions/caps/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"capSatang":"example capSatang"}'
```

#### `settings.permissions.save-role`

**PUT /settings/permissions/roles/{key}** - Update a custom role's permissions and cap. Everyone currently in the role is re-written immediately. System roles (owner/manager) cannot be changed. · scope: `account.settings.manage` · write

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 60 |
| `cells` | object | yes | - |
| `capSatang` | one of several shapes | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/settings/permissions/roles/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","cells":{}}'
```

#### `settings.permissions.add-role`

**POST /settings/permissions/roles** - Create a custom accounting role with a permission matrix and an optional approval cap. · scope: `account.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 60 |
| `cells` | object | yes | - |
| `capSatang` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/settings/permissions/roles" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","cells":{}}'
```

#### `settings.policy.update`

**PATCH /settings/policy** - Change accounting policy: fiscal year, VAT timing, date lock, duplicate rules, conversion defaults and report emails. · scope: `account.settings.manage` · write · AI tool: `account_update_policy`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fiscalYearStartMonth` | integer | no | First month of the fiscal year. Changing it on a book that already has entries returns 409 legal_ack_required (FISCAL_YEAR_CHANGE): a change of accounting period needs permission; resend with that code in acknowledge once the owner confirms. · min 1 · max 12 |
| `booksStartDate` | one of several shapes | no | Day bookkeeping started (Thai calendar day). Used to warn about a short first fiscal period. null clears it. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `periodCloseDay` | one of several shapes | no | - |
| `vatRegistered` | boolean | no | - |
| `vatRateBp` | integer | no | min 0 · max 10000 |
| `vatTiming` | enum("ON_ISSUE", "ON_PAYMENT") | no | - |
| `defaultPriceMode` | one of several shapes | no | - |
| `lockBeforeDate` | one of several shapes | no | - |
| `dupContactPolicy` | enum("WARN", "BLOCK") | no | - |
| `dupProductPolicy` | enum("WARN", "BLOCK") | no | - |
| `defaultSalesAccountCode` | one of several shapes | no | - |
| `defaultPurchaseAccountCode` | one of several shapes | no | - |
| `defaultExpenseAccountCode` | one of several shapes | no | - |
| `convertQtTo` | enum("INVOICE", "DEPOSIT_RECEIPT") | no | - |
| `convertPoTo` | enum("PURCHASE", "EXPENSE") | no | - |
| `copyNotesOnConvert` | boolean | no | - |
| `copyTagsOnConvert` | boolean | no | - |
| `autoClosePeriods` | boolean | no | - |
| `autoCloseNotify` | boolean | no | - |
| `emailReportDaily` | boolean | no | - |
| `emailReportWeekly` | boolean | no | - |
| `emailReportRecipients` | array of string | no | - |
| `whtDefaults` | array of object | no | - |
| `regularCustomer` | object | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings/policy" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.statement-meeting`

**PUT /settings/statement-meetings/{id}** - Set (or clear with null) the date of the shareholders' meeting that approved the financial statements of the accounting period ending on {id} (YYYY-MM-DD). Companies file the statements within 1 month from that meeting (legal value table row FS_COMPANY); with the date the tax calendar shows the computed filing date, without it the rule text. · scope: `account.settings.manage` · write · AI tool: `account_set_statement_meeting`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `meetingDate` | one of several shapes | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/settings/statement-meetings/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"meetingDate":"example meetingDate"}'
```

#### `settings.tags.create`

**POST /settings/tags** - Add a document tag (color label used to filter and mark documents). · scope: `account.settings.manage` · write · AI tool: `account_create_tag`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 40 |
| `color` | enum("slate", "blue", "green", "amber", "red", "purple") | yes | Tag swatch. One of slate, blue, green, amber, red, purple (the 6 design tokens the app renders; hex colors are not accepted). |
| `docTypes` | array of string | yes | Document types this tag applies to. Empty means every type. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/settings/tags" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name","color":"slate","docTypes":[]}'
```

#### `settings.tax.update`

**PATCH /settings/tax** - Set the business entity kind of this book, the withholding tax settings (e-WHT on/off, gross-up formulas) and/or replace the shop's own rows of the legal value tables (VAT rate, withholding tax rates, filing deadlines). System rows cannot be edited, only overridden by a shop row with the same dimensions and dates. A shop value that differs from a system default is accepted and returned with a warning. · scope: `account.settings.manage` · write · AI tool: `account_update_tax_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `entityKind` | enum("UNSET", "INDIVIDUAL", "ORDINARY_PARTNERSHIP", "JURISTIC_PARTNERSHIP", "COMPANY", "OTHER") | no | Business entity kind of this book (separate from VAT registration). UNSET = not chosen yet. |
| `vatRows` | array of object | no | Replaces ALL shop rows of the VAT table. [] = use the system defaults only. |
| `whtRows` | array of object | no | Replaces ALL shop rows of the withholding tax table. |
| `deadlineRows` | array of object | no | Replaces ALL shop rows of the filing deadline table. |
| `bookRows` | array of object | no | Replaces ALL shop rows of the bookkeeping table (entry deadlines, tax depreciation ceilings, first fiscal period). Used for warnings only. |
| `ewhtEnabled` | boolean | no | The shop remits withholding tax through a bank's e-Withholding Tax service. On: payments may use the reduced e-WHT rate from the table (it expires by itself) and no 50 Tawi certificate is issued for them. Default off. |
| `grossUpAlways` | enum("GROSS_UP_CONVERGED", "GROSS_UP_ONE_STEP", "NET_TIMES_RATE") | no | Formula when the shop bears the tax for the payee every time (condition PAY_ALWAYS). GROSS_UP_CONVERGED = net x r / (100 - r) (default) · GROSS_UP_ONE_STEP = (net + net x r) x r · NET_TIMES_RATE = net x r. No official formula exists; check with the shop's accountant. |
| `grossUpOnce` | enum("GROSS_UP_CONVERGED", "GROSS_UP_ONE_STEP", "NET_TIMES_RATE") | no | Formula when the shop bears the tax once (condition PAY_ONCE). Default GROSS_UP_ONE_STEP. |
| `reason` | string | no | Why the change was made. Kept in the settings history. · max length 500 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings/tax" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.vat-rounding.update`

**PATCH /settings/vat-rounding** - Choose how output VAT is rounded on the sales documents of this book: LINE (default; VAT per line) or DOCUMENT (VAT per document and rate group, spread back to the lines). It applies to sales documents created afterwards and to sales drafts when they are next saved; issued documents never change; purchase/expense documents, dormitory bills and POS bills keep their own rounding. Sending the current value changes nothing. No rule was found either way - check with the shop's accountant. Recorded in the audit log under the person behind the key or the person who confirmed. · scope: `account.settings.manage` · write · AI tool: `account_set_vat_rounding`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `vatRounding` | enum("LINE", "DOCUMENT") | yes | LINE = round VAT per line (default) · DOCUMENT = round per document and rate group. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings/vat-rounding" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"vatRounding":"LINE"}'
```

#### `settings.update`

**PATCH /settings** - Update the company details printed on documents. Only sent fields change. The company stamp, signature and logo images are managed from the app only, never through this API. · scope: `account.settings.manage` · write · AI tool: `account_update_business_settings`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `orgName` | string | no | Legal/trade name printed on documents. · min length 1 · max length 200 |
| `taxId` | one of several shapes | no | 13-digit Thai tax id, digits only. |
| `branchCode` | string | no | 5-digit branch code, "00000" for head office. · max length 10 |
| `branchName` | one of several shapes | no | - |
| `address` | one of several shapes | no | - |
| `phone` | one of several shapes | no | - |
| `email` | one of several shapes | no | - |
| `website` | one of several shapes | no | - |
| `vatRegistered` | boolean | no | - |
| `vatRateBp` | integer | no | Basis points (1% = 100). Read-only mirror of the legal value table: only the current standard rate is accepted; change rates with PATCH /settings/tax. · min 0 · max 10000 |
| `taxPointBasis` | enum("ON_ISSUE", "ON_PAYMENT") | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `stock-documents.approve`

**POST /stock-documents/{id}/approve** - Approve a draft goods issue/return: it takes the next document number, moves the stock and posts to the ledger. · scope: `account.product.manage` · write · AI tool: `account_approve_stock_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `allowNegative` | boolean | no | - |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/stock-documents/123/approve" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `stock-documents.create`

**POST /stock-documents** - Create a goods issue, goods issue return, or cost adjustment document. Goods issue/return post immediately unless asDraft is true. · scope: `account.product.manage` · write · AI tool: `account_issue_goods`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("GOODS_ISSUE", "GOODS_ISSUE_RETURN", "COST_ADJUSTMENT") | yes | - |
| `issueDate` | string | no | issueDate (Thai calendar day, YYYY-MM-DD). |
| `reason` | one of several shapes | no | Goods issue reason. Use one of: BUSINESS_USE (ใช้ในกิจการ), SAMPLE (ตัวอย่าง/แจก), DAMAGED (ชำรุด/สูญหาย), TRANSFER (โอนสาขา), GIVEAWAY (ของแถม), STAFF_MEAL (อาหารพนักงาน), PERSONAL_USE (ใช้ส่วนตัวเจ้าของ), WASTE (ของเสีย/ทำลาย), SHORTAGE (สินค้าขาด (นับแล้วขาด)), OTHER (อื่น ๆ) — the code or the Thai label. Each reason has a default debit account and legal warnings (see GET /stock/issue-reasons); PERSONAL_USE is a deemed sale and needs acknowledge. |
| `note` | one of several shapes | no | - |
| `reference` | one of several shapes | no | - |
| `contactId` | one of several shapes | no | - |
| `sourceDocId` | one of several shapes | no | - |
| `allowNegative` | boolean | no | - |
| `asDraft` | boolean | no | - |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `adjustAccountCode` | one of several shapes | no | - |
| `tags` | array of string | no | - |
| `lines` | array of object | no | Required for GOODS_ISSUE / GOODS_ISSUE_RETURN. |
| `productId` | string | no | Required for COST_ADJUSTMENT. · max length 40 |
| `newCostSatang` | integer | no | Required for COST_ADJUSTMENT. · min 0 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/stock-documents" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"type":"GOODS_ISSUE"}'
```

#### `stock.waste-evidence`

**PUT /stock/waste-log/{id}/evidence** - Record the witness and inspection details of a goods issue (waste/destruction evidence). Does not change quantities or the ledger. Photos are attached as files of the document. · scope: `account.doc.create` · write · AI tool: `account_set_waste_evidence`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `witnessName` | one of several shapes | no | - |
| `witnessRole` | one of several shapes | no | - |
| `inspectedAt` | one of several shapes | no | - |
| `method` | one of several shapes | no | - |
| `note` | one of several shapes | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/account/stock/waste-log/123/evidence" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `units.archive`

**DELETE /units/{id}** - Deactivate a unit of measure. Units still used by an active product cannot be deactivated. · scope: `account.product.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/units/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `units.update`

**PATCH /units/{id}** - Rename a unit of measure or change its code/kind. · scope: `account.product.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 20 |
| `nameEn` | one of several shapes | no | - |
| `kind` | enum("PRODUCT", "SERVICE") | no | - |
| `code` | one of several shapes | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/units/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name"}'
```

#### `units.create`

**POST /units** - Create a unit of measure. A matching name or code returns 409/422. · scope: `account.product.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 20 |
| `nameEn` | one of several shapes | no | - |
| `kind` | enum("PRODUCT", "SERVICE") | no | - |
| `code` | one of several shapes | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/units" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"example name"}'
```

#### `webhooks.test`

**POST /webhooks/{id}/test** - Send one test delivery to this endpoint with a fake payload of the given account event type (account.* only), regardless of its subscription list. · scope: `account.settings.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `event` | string | yes | Account event type to simulate (account.*). Must be a known event type. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/webhooks/123/test" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"event":"example event"}'
```

#### `webhooks.update`

**PATCH /webhooks/{id}** - Change which events an endpoint receives, or pause/resume it. The signing secret never changes here. · scope: `account.settings.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `events` | array of string | no | Replace the subscribed events. Account events only (account.*), at least one. |
| `active` | boolean | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/account/webhooks/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `webhooks.create`

**POST /webhooks** - Register a new webhook endpoint and get its signing secret. The secret is only ever shown here - store it now. · scope: `account.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `url` | string | yes | Destination URL. Must start with http:// or https://. · max length 500 |
| `events` | array of string | no | Event types to receive. Must each be one of the values in GET /help/glossary's webhook list. Account events only (account.*), at least one. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/webhooks" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"url":"example url"}'
```

#### `wht.replace-cert`

**POST /wht/certs/{id}/replace** - Cancel a wrong withholding tax certificate (form 50 tawi) the shop issued and issue a replacement: new number, the original payment date, the same amounts, a note citing the original number. The original stays on file marked cancelled. · scope: `account.wht.manage` · write · AI tool: `account_wht_replace_cert`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted: WHT_CERT_REPLACE (always), FILED_PERIOD_PND_CHANGE when the month is already marked filed. |
| `reason` | string | yes | Why the certificate is replaced, for example a wrong payee name or income type. Printed on the replacement. · min length 3 · max length 300 |
| `whtIncomeType` | enum("SALARY", "COMMISSION", "ROYALTY", "INTEREST", "DIVIDEND", "RENT", "PROFESSIONAL", "CONTRACTOR", "SERVICE", "M40_1", "M40_2", "M40_3", "M40_4", "M40_5", "M40_6", "M40_7", "M40_8") | no | Type of income under section 40 of the Thai Revenue Code, used on the withholding tax certificate. Readable names: SALARY 40(1), COMMISSION 40(2), ROYALTY 40(3), INTEREST or DIVIDEND 40(4), RENT 40(5), PROFESSIONAL 40(6), CONTRACTOR 40(7), SERVICE 40(8). The raw codes M40_1 to M40_8 are accepted too. |
| `condition` | one of several shapes | no | Payer condition box on the certificate: 1 withheld at source, 2 tax paid by the payer every time, 3 tax paid by the payer once, 4 other. |
| `refreshPayee` | boolean | no | Take the payee name, address and tax id from the contact as it is now (use after correcting the contact). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/wht/certs/123/replace" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `wht.issue-cert`

**POST /wht/certs** - Issue the withholding tax certificate (form 50 tawi) for one payment that had tax deducted. The tax was already booked when the payment was recorded, so this only produces the certificate. One payment can only have one. · scope: `account.wht.manage` · write · AI tool: `account_issue_wht_cert`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `paymentId` | string | yes | Id of the payment to a vendor that had withholding tax deducted. Take it from the payments of the expense document. · min length 1 · max length 40 |
| `whtIncomeType` | enum("SALARY", "COMMISSION", "ROYALTY", "INTEREST", "DIVIDEND", "RENT", "PROFESSIONAL", "CONTRACTOR", "SERVICE", "M40_1", "M40_2", "M40_3", "M40_4", "M40_5", "M40_6", "M40_7", "M40_8") | yes | Type of income under section 40 of the Thai Revenue Code, used on the withholding tax certificate. Readable names: SALARY 40(1), COMMISSION 40(2), ROYALTY 40(3), INTEREST or DIVIDEND 40(4), RENT 40(5), PROFESSIONAL 40(6), CONTRACTOR 40(7), SERVICE 40(8). The raw codes M40_1 to M40_8 are accepted too. |
| `whtRateBp` | one of several shapes | no | Rate in basis points (1% = 100). Only needed when the payment itself did not record a rate. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/wht/certs" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"paymentId":"example paymentId","whtIncomeType":"SALARY"}'
```

#### `wht.unmark-received`

**DELETE /wht/credits/{id}/received** - Undo the 'certificate received' mark, for example when it was ticked on the wrong row. The row goes back to the owed list. · scope: `account.wht.manage` · write · AI tool: `account_wht_unmark_received`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the mark is removed. Kept in the audit log. · min length 3 · max length 200 |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/wht/credits/123/received" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `wht.mark-received`

**POST /wht/credits/{id}/received** - Mark that the customer's withholding tax certificate (50 tawi) for tax they withheld from the shop has arrived. Only this flag removes it from the owed list (attachments do not count). Sending it again changes nothing. · scope: `account.wht.manage` · write · AI tool: `account_wht_mark_received`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `note` | one of several shapes | no | Optional note, for example the book and number printed on the customer's certificate. |
| `receivedOn` | string | no | Day the certificate arrived, `YYYY-MM-DD`. Defaults to today. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/wht/credits/123/received" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `wht.additional-filing`

**POST /wht/filings/{form}/{period}/additional** - Record an additional (supplementary) filing for a withholding tax month already marked filed: snapshots the report now, the tax difference from the last filing and the certificates issued or cancelled since. Read the difference first with GET /wht/filings/{form}/{period}. · scope: `account.wht.manage` · write · AI tool: `account_wht_additional_filing`

Path parameters: `form`, `period` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted: WHT_ADDITIONAL_FILING. |
| `note` | one of several shapes | no | How it was filed, for example through the e-filing site. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/wht/filings/123/123/additional" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `wht.mark-filed`

**POST /wht/filings** - Mark one month of withholding tax certificates as filed with the Revenue Department, and stamp every certificate in it. The totals are recomputed from the certificates each time, so sending it twice is safe. · scope: `account.wht.manage` · write · AI tool: `account_wht_mark_filed`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `form` | one of several shapes | yes | Which monthly return (PND form): 1 = salary or commission paid to individuals (section 50(1)), 2 = interest, dividends or royalties paid to individuals, 3 = other payments to individuals, 53 = payments to companies, 54 = payments abroad (section 70). The report `GET /wht/pnd` shows which form each payment belongs to. |
| `period` | string | yes | Month being filed, `YYYY-MM`. Certificates are grouped by the day the money was paid. |
| `note` | one of several shapes | no | How it was filed, for example through the e-filing site. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/wht/filings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"form":"example form","period":"example period"}'
```

### Danger operations

Hard to undo. On top of the write rules they need `confirm: true` and a `reason` of at least 5 characters. An AI agent must ask a human before calling these.

#### `assets.dispose`

**POST /assets/{id}/dispose** - Sell or write off a fixed asset. The journal entry clears the cost and the accumulated depreciation, books the money received and posts the gain or loss against the net book value. An asset can only leave the register once. · scope: `account.asset.dispose` · danger · AI tool: `account_dispose_asset`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the asset is leaving the register. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `mode` | enum("SELL", "WRITE_OFF") | yes | SELL when the asset was sold and money came in, WRITE_OFF when it is simply taken off the books. WRITE_OFF needs the account.asset.writeoff scope on top of account.asset.dispose. |
| `date` | string | yes | Day of the disposal (Thai calendar day, YYYY-MM-DD). |
| `proceedsSatang` | one of several shapes | no | Money received in satang. SELL only. |
| `financeAccountId` | one of several shapes | no | - |
| `note` | one of several shapes | no | Free note kept with the asset. |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/assets/123/dispose" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","mode":"SELL","date":"example date","confirm":true}'
```

#### `bad-debt.recovery-void`

**POST /bad-debt/recoveries/{id}/void** - Cancel a recorded bad debt recovery: its journal entry is reversed (posted rows are never edited) and the row is marked voided with the reason. · scope: `account.payment.void` · danger · AI tool: `account_void_bad_debt_recovery`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the recovery is cancelled, at least 5 characters. Stored on the reversing journal entry and in the audit log. · min length 5 · max length 300 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/bad-debt/recoveries/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `cheques.void`

**POST /cheques/{id}/void** - Cancel an issued cheque that has not been presented, for example one written with the wrong amount. The ledger effect is reversed and the vendor is owed again. · scope: `account.cheque.void` · danger · AI tool: `account_void_cheque`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the cheque is being cancelled, at least 5 characters. Kept on the cheque and in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/cheques/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `contacts.merge`

**POST /contacts/merge** - Merge two contacts into one. Every document, ledger line, group and recurring rule of the second contact moves to the first; the second is archived and points to the first. · scope: `account.contact.merge` · danger · AI tool: `account_merge_contacts`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `keepId` | string | yes | Id of the contact to keep. · min length 1 · max length 40 |
| `mergeId` | string | yes | Id of the contact to merge into the one to keep. It is archived and its documents move over. · min length 1 · max length 40 |
| `reason` | string | yes | Why these two are the same contact, at least 5 characters. · min length 5 · max length 500 |
| `fieldChoices` | object | no | Per field, pick whose value wins: "primary" (default, the one to keep) or "secondary". |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/contacts/merge" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"keepId":"example keepId","mergeId":"example mergeId","reason":"reason for the audit log","confirm":true}'
```

#### `danger-echo`

**POST /danger-echo** - Danger-class smoke test: requires confirm=true and a reason of at least 5 characters. · scope: `account.doc.void` · danger

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/danger-echo" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `documents.forfeit-deposit`

**POST /documents/{id}/forfeit-deposit** - Keep a fully received sales deposit as damages (customer cancelled). The part not yet deducted moves from the deposit liability to other income. Book setting `depositForfeit`: KEEP_VAT (default) issues no credit note and output VAT stays; CREDIT_NOTE issues a credit note citing the deposit's tax invoice. Returns the unsettled-rule warning DEPOSIT_FORFEIT_VAT (no acknowledgement needed). · scope: `account.doc.void` · danger · AI tool: `account_forfeit_deposit`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `reason` | string | yes | Why the deposit is kept (customer cancelled, no-show, ...), at least 5 characters. · min length 5 · max length 500 |
| `date` | string | no | Day the deposit is forfeited (Thai calendar). Default today. |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/forfeit-deposit" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `documents.refund-deposit`

**POST /documents/{id}/refund-deposit** - Give a paid deposit back. A sales deposit that already has its tax invoice keeps the deposit receipt and the tax invoice and issues a credit note citing that tax invoice (reason CN_DEPOSIT_REFUND), dated `date`; only the part not yet deducted in an invoice is refunded. Any other deposit (no tax invoice, purchase deposit) is voided and its ledger entry reversed. · scope: `account.doc.void` · danger · AI tool: `account_refund_deposit`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `reason` | string | yes | Why the deposit is being returned, at least 5 characters. Stored on the document and in the audit log. · min length 5 · max length 500 |
| `date` | string | no | Day the money goes back (Thai calendar, YYYY-MM-DD). Default today. The credit note and its ledger entry carry this date. |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/refund-deposit" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `documents.void`

**POST /documents/{id}/void** - Void an issued document. The ledger entry is reversed with a new journal entry; nothing is deleted. · scope: `account.doc.void` · danger · AI tool: `account_void_document`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `reason` | string | yes | Why this document is being voided, at least 5 characters. Stored on the document and in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/documents/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `journal.reverse`

**POST /journal/{id}/reverse** - Reverse a posted journal entry by writing a mirror entry with the sides swapped. The original entry stays in the books and is marked REVERSED. If its own period is already closed the reversal is dated in the next open period. · scope: `account.journal.adjust` · danger · AI tool: `account_reverse_journal`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the entry is being reversed. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/journal/123/reverse" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `links.disconnect`

**DELETE /links/{kind}** - Unlink a system. Nothing already posted is undone, but new activity from it stops posting to this book. · scope: `account.settings.manage` · danger · AI tool: `account_disconnect_system`

Path parameters: `kind` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this system is being unlinked. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/links/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `payments.void`

**POST /payments/{paymentId}/void** - Reverse one recorded payment. A reversing journal entry is written; nothing is deleted and the document goes back to awaiting payment. · scope: `account.payment.void` · danger · AI tool: `account_void_payment`

Path parameters: `paymentId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `documentId` | string | yes | Id of the document this payment belongs to. · min length 1 · max length 40 |
| `reason` | string | yes | Why the payment is being reversed, at least 5 characters. Stored on the reversing journal entry and in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payments/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"documentId":"example documentId","reason":"reason for the audit log","confirm":true}'
```

#### `payments.void-group`

**POST /payments/group/{batchKey}/void** - Reverse every payment created by one group transfer. Each child document gets a reversing journal entry and goes back to awaiting payment. · scope: `account.payment.void` · danger · AI tool: `account_void_group_payment`

Path parameters: `batchKey` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted. Send only after showing the user the warnings returned with a 409 legal_ack_required (for example FILED_PERIOD_VAT_CHANGE when the entry lands in a month already marked filed). |
| `groupId` | string | yes | Id of the billing note or combined payment the batch belongs to. · min length 1 · max length 40 |
| `reason` | string | yes | Why the whole transfer is being reversed, at least 5 characters. Stored on every reversing journal entry. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/payments/group/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"groupId":"example groupId","reason":"reason for the audit log","confirm":true}'
```

#### `periods.reopen`

**POST /periods/{key}/reopen** - Reopen a closed period so entries can be posted into it again. Every reopen is stamped in the period log with the reason, because auditors ask about periods that were opened after they were closed. · scope: `account.period.reopen` · danger · AI tool: `account_reopen_period`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the period has to be reopened. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/account/periods/123/reopen" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `periods.vat-unfiled`

**DELETE /periods/{key}/vat-filed** - Undo the filed mark of one month, for example when the wrong month was filed. The period goes back to not filed and the close checklist fails on it again. · scope: `account.period.reopen` · danger · AI tool: `account_unfile_vat`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the filed mark is being removed. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/periods/123/vat-filed" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `settings.permissions.revoke`

**DELETE /settings/permissions/members/{membershipId}** - Remove all accounting permissions from one staff member. The person stays in the shop and keeps access to other systems. · scope: `account.settings.manage` · danger

Path parameters: `membershipId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why access is being revoked. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/settings/permissions/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `webhooks.delete`

**DELETE /webhooks/{id}** - Remove a webhook endpoint. Its delivery history is removed with it. · scope: `account.settings.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this endpoint is being removed. At least 5 characters. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/webhooks/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `wht.unmark-filed`

**DELETE /wht/filings/{form}/{period}** - Undo the filed mark of one month, for example when the wrong month was filed. The certificates in it go back to unfiled. · scope: `account.wht.unmark` · danger · AI tool: `account_wht_unmark_filed`

Path parameters: `form`, `period` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the filed mark is being removed, at least 5 characters. Kept in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/account/wht/filings/123/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

## AI tools

303 of these operations are also exposed to the Lekaa assistant as tools. The core bookkeeping tools form the `account` skill; the others are split by area into `account_accountant`, `account_advanced`, `account_approvals`, `account_close`, `account_daily`, `account_documents`, `account_ledger`, `account_marketplace`, `account_money`, `account_payments`, `account_reconcile`, `account_records`, `account_sending`, `account_settings`, `account_stock`, `account_tax`, `account_vat`, `account_wht` so the assistant loads only the tools a request needs. Operations without a tool are listed with the reason in the coverage table kept with the source (T7.1).
Read tools run straight away. Write and danger tools never run by themselves: they create a proposal that the shop owner confirms in the app, and only then the very same operation below is executed, with the confirming person's permissions and their name in the audit log. Danger tools need a second confirmation.

`account_report` covers all seven reporting operations through its `kind` argument (`trial-balance`, `profit-loss`, `balance-sheet`, `cash-flow`, `vat-pp30`, `aging`, `general-ledger`).

| Tool | Skill | Operation | Class | Scope |
| --- | --- | --- | --- | --- |
| `account_accept_match_proposal` | `account_reconcile` | `reconcile.accept-proposal` | write | `account.reconcile` |
| `account_accountants` | `account_accountant` | `accountants.list` | read | `account.settings.manage` |
| `account_acknowledge_postings` | `account_close` | `postings.acknowledge` | write | `account.period.close` |
| `account_add_bank_alias` | `account_reconcile` | `reconcile.aliases.add` | write | `account.reconcile` |
| `account_add_opening_stock` | `account_stock` | `products.add-opening-lot` | write | `account.product.manage` |
| `account_add_review_note` | `account_accountant` | `review.add` | write | `account.journal.view` |
| `account_apply_deposits` | `account_payments` | `documents.set-deposits` | write | `account.doc.create` |
| `account_approval_settings` | `account_advanced` | `approval.settings` | read | `account.settings.manage` |
| `account_approve_document` | `account_documents` | `documents.approve` | write | `account.doc.approve` |
| `account_approve_journal` | `account_ledger` | `journal.approve` | write | `account.journal.adjust` |
| `account_approve_stock_document` | `account_stock` | `stock-documents.approve` | write | `account.product.manage` |
| `account_archive_contact` | `account_records` | `contacts.archive` | write | `account.contact.manage` |
| `account_archive_finance_account` | `account_money` | `finance-accounts.archive` | write | `account.finance.manage` |
| `account_archive_product` | `account_stock` | `products.archive` | write | `account.product.manage` |
| `account_assets` | `account_ledger` | `assets.list` | read | `account.asset.manage` |
| `account_assistant_limits` | `account_settings` | `settings.assistant-limits` | read | `account.settings.manage` |
| `account_audit_changes` | `account_close` | `audit.changes` | read | `account.journal.view` |
| `account_audit_dismiss` | `account_close` | `audit.dismiss` | write | `account.journal.adjust` |
| `account_audit_findings` | `account_close` | `audit.findings` | read | `account.report.view` |
| `account_audit_propose_fix` | `account_close` | `audit.propose-fix` | read | `account.report.view` |
| `account_audit_reopen` | `account_close` | `audit.reopen` | write | `account.journal.adjust` |
| `account_audit_run` | `account_close` | `audit.run` | read | `account.report.view` |
| `account_auto_match_statement` | `account_reconcile` | `reconcile.auto-match` | write | `account.reconcile` |
| `account_bad_debt` | `account_tax` | `bad-debt.summary` | read | `account.report.view` |
| `account_bank_aliases` | `account_reconcile` | `reconcile.aliases` | read | `account.reconcile` |
| `account_bank_formats` | `account_reconcile` | `reconcile.bank-formats` | read | `account.reconcile` |
| `account_books_retention` | `account_tax` | `books.retention` | read | `account.report.view` |
| `account_bounce_cheque` | `account_money` | `cheques.bounce` | write | `account.cheque.bounce` |
| `account_branch_tax_report` | `account_vat` | `reports.branch-tax` | read | `account.report.view` |
| `account_branches` | `account_vat` | `branches.list` | read | `account.report.view` |
| `account_cancel_deferral` | `account_tax` | `deferrals.cancel` | write | `account.journal.adjust` |
| `account_cancel_payment_request` | `account_payments` | `payment-requests.cancel` | write | `account.payment.record` |
| `account_cash_calendar` | `account_money` | `finance.calendar` | read | `account.finance.manage` |
| `account_chart_of_accounts` | `account_ledger` | `chart.list` | read | `account.journal.view` |
| `account_clear_cheque` | `account_money` | `cheques.clear` | write | `account.cheque.clear` |
| `account_clear_collection_hold` | `account_daily` | `documents.collection-hold.clear` | write | `account.payment.record` |
| `account_close_period` | `account_close` | `periods.close` | write | `account.period.close` |
| `account_collections_due` | `account_sending` | `collections.due` | read | `account.doc.view` |
| `account_collections_followup` | `account_daily` | `assistant.collections` | read | `account.doc.view` |
| `account_compliance_values` | `account_tax` | `settings.compliance` | read | `account.doc.view` |
| `account_confirm_payment_request` | `account_payments` | `payment-requests.confirm` | write | `account.payment.record` |
| `account_confirm_reconciliation` | `account_reconcile` | `reconcile.confirm` | write | `account.reconcile` |
| `account_connect_system` | `account_settings` | `links.connect` | write | `account.settings.manage` |
| `account_connections` | `account_settings` | `links.list` | read | `account.settings.manage` |
| `account_contact_link_suggestions` | `account_records` | `contacts.link-suggestions` | read | `account.contact.manage` |
| `account_convert_document` | `account_documents` | `documents.convert` | write | `account.doc.create` |
| `account_create_cheque` | `account_money` | `cheques.create` | write | `account.cheque.manage` |
| `account_create_contact` | `account_records` | `contacts.create` | write | `account.contact.manage` |
| `account_create_deferral` | `account_tax` | `deferrals.create` | write | `account.journal.adjust` |
| `account_create_document` | `account_documents` | `documents.create` | write | `account.doc.create` |
| `account_create_finance_account` | `account_money` | `finance-accounts.create` | write | `account.finance.manage` |
| `account_create_goods_receipt` | `account_approvals` | `goods-receipts.create` | write | `account.expense.create` |
| `account_create_ledger_account` | `account_ledger` | `chart.create` | write | `account.chart.manage` |
| `account_create_payment_link` | `account_payments` | `documents.public-link` | write | `account.doc.public_link` |
| `account_create_payment_request` | `account_payments` | `payment-requests.create` | write | `account.payment.record` |
| `account_create_product` | `account_stock` | `products.create` | write | `account.product.manage` |
| `account_create_recurring` | `account_records` | `recurring.create` | write | `account.doc.create` |
| `account_create_tag` | `account_settings` | `settings.tags.create` | write | `account.settings.manage` |
| `account_daily_digest` | `account` | `assistant.daily-digest` | read | `account.report.view` |
| `account_dashboard` | `account` | `dashboard.get` | read | `account.doc.view` |
| `account_dbd_export` | `account_close` | `reports.dbd-export` | read | `account.report.view` |
| `account_decide_approval` | `account_approvals` | `documents.approval.decide` | write | `account.doc.approve` |
| `account_deemed_sales` | `account_stock` | `stock.deemed-sales` | read | `account.report.view` |
| `account_deferrals` | `account_tax` | `deferrals.list` | read | `account.journal.view` |
| `account_delete_draft` | `account_documents` | `documents.delete` | write | `account.doc.create` |
| `account_delete_recurring` | `account_records` | `recurring.delete` | write | `account.doc.create` |
| `account_deposit_cheque` | `account_money` | `cheques.deposit` | write | `account.cheque.deposit` |
| `account_deposit_settlement` | `account_payments` | `documents.deposit-settlement` | read | `account.doc.view` |
| `account_depreciation_preview` | `account_ledger` | `assets.depreciation-preview` | read | `account.asset.manage` |
| `account_dimensions` | `account_advanced` | `dimensions.list` | read | `account.report.view` |
| `account_disconnect_system` | `account_settings` | `links.disconnect` | danger | `account.settings.manage` |
| `account_dismiss_merge` | `account_records` | `contacts.dismiss-merge` | write | `account.contact.merge` |
| `account_dispose_asset` | `account_ledger` | `assets.dispose` | danger | `account.asset.dispose` |
| `account_doc_type_accounts` | `account_ledger` | `doc-type-accounts.list` | read | `account.mapping.manage` |
| `account_document_approval` | `account_approvals` | `documents.approval` | read | `account.doc.view` |
| `account_document_deposits` | `account_payments` | `documents.deposits` | read | `account.doc.view` |
| `account_document_files` | `account_documents` | `documents.attachments` | read | `account.doc.view` |
| `account_document_legal_warnings` | `account_documents` | `documents.legal-warnings` | read | `account.doc.view` |
| `account_document_print_link` | `account_documents` | `documents.print-link` | read | `account.doc.view` |
| `account_document_send_status` | `account_sending` | `documents.send-status` | read | `account.doc.view` |
| `account_document_settings` | `account_settings` | `settings.documents` | read | `account.settings.manage` |
| `account_dorm_deposit_check` | `account_tax` | `dorm.deposit-check` | read | `account.report.view` |
| `account_email_document` | `account_documents` | `documents.remind` | write | `account.payment.record` |
| `account_email_report` | `account_close` | `reports.email` | write | `account.report.view` |
| `account_equity_statement` | `account_close` | `reports.equity` | read | `account.report.view` |
| `account_etax_record_stamped` | `account_vat` | `etax.stamped` | write | `account.doc.issue` |
| `account_etax_send` | `account_vat` | `etax.send` | write | `account.doc.issue` |
| `account_etax_settings` | `account_vat` | `etax.settings` | read | `account.settings.manage` |
| `account_etax_status` | `account_vat` | `etax.document` | read | `account.doc.view` |
| `account_file_vat_additional` | `account_vat` | `periods.vat-additional` | write | `account.period.close` |
| `account_file_vat_return` | `account_vat` | `periods.vat-filed` | write | `account.period.close` |
| `account_filed_differences` | `account_vat` | `periods.filed-differences` | read | `account.journal.view` |
| `account_finance_balances` | `account` | `finance-accounts.list` | read | `account.finance.manage` |
| `account_finance_overview` | `account_money` | `finance.overview` | read | `account.finance.manage` |
| `account_finance_statement` | `account_money` | `finance-accounts.statement` | read | `account.finance.manage` |
| `account_flag_journal` | `account_ledger` | `journal.flag` | write | `account.journal.adjust` |
| `account_forfeit_deposit` | `account_payments` | `documents.forfeit-deposit` | danger | `account.doc.void` |
| `account_fx_open_items` | `account_advanced` | `fx.open-items` | read | `account.report.view` |
| `account_fx_revalue` | `account_advanced` | `fx.revaluation` | write | `account.journal.adjust` |
| `account_fx_settings` | `account_advanced` | `fx.settings` | read | `account.report.view` |
| `account_get_asset` | `account_ledger` | `assets.get` | read | `account.asset.manage` |
| `account_get_cheque` | `account_money` | `cheques.get` | read | `account.cheque.manage` |
| `account_get_contact` | `account` | `contacts.get` | read | `account.contact.view` |
| `account_get_document` | `account` | `documents.get` | read | `account.doc.view` |
| `account_get_finance_account` | `account_money` | `finance-accounts.get` | read | `account.finance.manage` |
| `account_get_journal` | `account_ledger` | `journal.get` | read | `account.journal.view` |
| `account_get_product` | `account_stock` | `products.get` | read | `account.product.view` |
| `account_get_wht_cert` | `account_wht` | `wht.cert` | read | `account.tax.view` |
| `account_goods_receipt_to_purchase` | `account_approvals` | `goods-receipts.to-purchase` | write | `account.expense.create` |
| `account_goods_report` | `account_stock` | `stock.goods-report` | read | `account.report.view` |
| `account_gr_settings` | `account_advanced` | `goods-receipts.settings` | read | `account.settings.manage` |
| `account_group_payment_candidates` | `account_payments` | `documents.group-candidates` | read | `account.doc.view` |
| `account_import_bank_statement` | `account_reconcile` | `reconcile.import-statement` | write | `account.reconcile` |
| `account_import_csv` | `account_records` | `import.run` | write | `account.import` |
| `account_import_marketplace_file` | `account_marketplace` | `marketplace.import` | write | `account.import` |
| `account_inbox` | `account_daily` | `inbox.get` | read | `account.document.manage` |
| `account_inbox_create_expense` | `account_daily` | `inbox.create-expense` | write | `account.expense.create` |
| `account_inbox_draft_expenses` | `account_daily` | `inbox.draft-expenses` | read | `account.expense.view` |
| `account_input_vat_not_claimable` | `account_vat` | `documents.input-vat-not-claimable` | write | `account.payment.record` |
| `account_integration_overview` | `account_settings` | `integrations.overview` | read | `account.report.view` |
| `account_issue_document` | `account_documents` | `documents.issue` | write | `account.doc.issue` |
| `account_issue_goods` | `account_stock` | `stock-documents.create` | write | `account.product.manage` |
| `account_issue_goods_receipt` | `account_approvals` | `goods-receipts.issue` | write | `account.expense.issue` |
| `account_issue_wht_cert` | `account_wht` | `wht.issue-cert` | write | `account.wht.manage` |
| `account_legal_lookup` | `account` | `legal.lookup` | read | `account.tax.view` |
| `account_legal_warnings` | `account` | `legal.warnings` | read | `account.tax.view` |
| `account_link_contact` | `account_records` | `contacts.link` | write | `account.contact.manage` |
| `account_list_cheques` | `account_money` | `cheques.list` | read | `account.cheque.manage` |
| `account_list_documents` | `account` | `documents.list` | read | `account.doc.view` |
| `account_list_files` | `account_records` | `files.list` | read | `account.document.manage` |
| `account_list_journal` | `account_ledger` | `journal.list` | read | `account.journal.view` |
| `account_list_payment_requests` | `account_payments` | `payment-requests.list` | read | `account.doc.view` |
| `account_list_payments` | `account_payments` | `payments.list` | read | `account.doc.view` |
| `account_list_periods` | `account_close` | `periods.list` | read | `account.report.view` |
| `account_list_recurring` | `account_records` | `recurring.list` | read | `account.doc.view` |
| `account_lookup_tax_id` | `account_records` | `contacts.lookup-tax-id` | read | `account.contact.manage` |
| `account_mappings` | `account_ledger` | `mappings.list` | read | `account.mapping.manage` |
| `account_mark_payment_file_sent` | `account_payments` | `payment-files.mark-sent` | write | `account.payment.record` |
| `account_marketplace_imports` | `account_marketplace` | `marketplace.imports` | read | `account.import` |
| `account_marketplace_mappings` | `account_marketplace` | `marketplace.mappings` | read | `account.import` |
| `account_match_statement_line` | `account_reconcile` | `reconcile.match` | write | `account.reconcile` |
| `account_merge_candidates` | `account_records` | `contacts.merge-candidates` | read | `account.contact.merge` |
| `account_merge_contacts` | `account_records` | `contacts.merge` | danger | `account.contact.merge` |
| `account_month_close_prepare` | `account_close` | `month-close.prepare` | read | `account.period.close` |
| `account_month_close_status` | `account_close` | `month-close.status` | read | `account.period.close` |
| `account_opening_stock` | `account_stock` | `products.opening-lots` | read | `account.product.view` |
| `account_parked_vat` | `account_vat` | `reports.parked-vat` | read | `account.tax.view` |
| `account_parse_quick_create` | `account_documents` | `documents.parse` | read | `account.doc.view` |
| `account_pause_recurring` | `account_records` | `recurring.set-active` | write | `account.doc.create` |
| `account_payment_files` | `account_payments` | `payment-files.list` | read | `account.payment.record` |
| `account_pending_approvals` | `account_approvals` | `approval.pending` | read | `account.doc.view` |
| `account_pending_input_vat` | `account_vat` | `reports.pending-input-vat` | read | `account.tax.view` |
| `account_period_checklist` | `account_close` | `periods.checklist` | read | `account.period.close` |
| `account_period_signoffs` | `account_accountant` | `periods.signoffs` | read | `account.journal.view` |
| `account_petty_cash` | `account_money` | `petty-cash.list` | read | `account.finance.manage` |
| `account_petty_cash_reimburse` | `account_money` | `petty-cash.reimburse` | write | `account.finance.manage` |
| `account_petty_cash_top_up` | `account_money` | `petty-cash.top-up` | write | `account.finance.manage` |
| `account_pl_by_dimension` | `account_approvals` | `reports.profit-loss-by-dimension` | read | `account.report.view` |
| `account_po_receipt_status` | `account_approvals` | `purchase-orders.receipt-status` | read | `account.expense.view` |
| `account_points_outstanding` | `account_tax` | `points.outstanding` | read | `account.report.view` |
| `account_policy` | `account_settings` | `settings.policy` | read | `account.settings.manage` |
| `account_pos_daily_recon` | `account_daily` | `pos.daily-reconciliation` | read | `account.report.view` |
| `account_pos_shift_variances` | `account_daily` | `pos.shift-variances` | read | `account.report.view` |
| `account_pos_unposted` | `account_daily` | `pos.unposted-bills` | read | `account.report.view` |
| `account_post_journal` | `account_ledger` | `journal.create` | write | `account.journal.adjust` |
| `account_post_marketplace_import` | `account_marketplace` | `marketplace.post` | write | `account.import` |
| `account_post_shift_variances` | `account_daily` | `pos.shift-variances.post` | write | `account.journal.adjust` |
| `account_posting_issues` | `account_close` | `postings.list` | read | `account.report.view` |
| `account_prepare_payment_file` | `account_payments` | `payment-files.prepare` | write | `account.payment.record` |
| `account_preview_document_message` | `account_sending` | `documents.send-preview` | read | `account.doc.view` |
| `account_preview_marketplace_file` | `account_marketplace` | `marketplace.preview` | read | `account.import` |
| `account_preview_payment_file` | `account_payments` | `payment-files.preview` | read | `account.payment.record` |
| `account_print_templates` | `account_advanced` | `print.templates` | read | `account.doc.view` |
| `account_product_bundle` | `account_stock` | `products.bundle` | read | `account.product.view` |
| `account_product_movements` | `account_stock` | `products.movements` | read | `account.product.view` |
| `account_purchase_tax_report` | `account_vat` | `reports.purchase-tax` | read | `account.tax.view` |
| `account_read_bill_image` | `account_daily` | `inbox.read` | write | `account.document.manage` |
| `account_receive_tax_invoice` | `account_documents` | `documents.receive` | write | `account.payment.record` |
| `account_recognize_deferrals` | `account_tax` | `deferrals.recognize` | write | `account.journal.adjust` |
| `account_reconcile_channels` | `account_reconcile` | `reconcile.channels` | read | `account.reconcile` |
| `account_reconcile_status` | `account_reconcile` | `reconcile.get` | read | `account.reconcile` |
| `account_record_group_payment` | `account_payments` | `payments.record-group` | write | `account.payment.record` |
| `account_record_payment` | `account_payments` | `payments.record` | write | `account.payment.record` |
| `account_recover_bad_debt` | `account_tax` | `bad-debt.recover` | write | `account.payment.record` |
| `account_recurring_runs` | `account_records` | `recurring.runs` | read | `account.doc.view` |
| `account_refund_deposit` | `account_payments` | `documents.refund-deposit` | danger | `account.doc.void` |
| `account_register_asset` | `account_ledger` | `assets.register` | write | `account.asset.register` |
| `account_reject_document` | `account_documents` | `documents.reject` | write | `account.doc.approve` |
| `account_release_parked_vat` | `account_vat` | `documents.release-vat` | write | `account.doc.issue` |
| `account_reminder_settings` | `account_sending` | `reminders.settings` | read | `account.settings.manage` |
| `account_remove_bank_alias` | `account_reconcile` | `reconcile.aliases.remove` | write | `account.reconcile` |
| `account_remove_document_file` | `account_documents` | `documents.delete-attachment` | write | `account.doc.create` |
| `account_reopen_period` | `account_close` | `periods.reopen` | danger | `account.period.reopen` |
| `account_reopen_reconciliation` | `account_reconcile` | `reconcile.reopen` | write | `account.period.reopen` |
| `account_replace_tax_invoice` | `account_documents` | `documents.replace-tax-invoice` | write | `account.doc.issue` |
| `account_report` | `account` | `reports.profit-loss` | read | `account.report.view` |
| `account_resolve_review_note` | `account_accountant` | `review.resolve` | write | `account.journal.view` |
| `account_respond_quotation` | `account_documents` | `documents.respond` | write | `account.doc.create` |
| `account_restore_contact` | `account_records` | `contacts.restore` | write | `account.contact.manage` |
| `account_retry_postings` | `account_close` | `postings.retry` | write | `account.journal.adjust` |
| `account_revenue_without_vat` | `account_vat` | `reports.revenue-without-vat` | read | `account.tax.view` |
| `account_reverse_journal` | `account_ledger` | `journal.reverse` | danger | `account.journal.adjust` |
| `account_review_queue` | `account_accountant` | `review.queue` | read | `account.journal.view` |
| `account_revoke_period_signoff` | `account_accountant` | `periods.signoff-revoke` | write | `account.period.close` |
| `account_run_depreciation` | `account_ledger` | `assets.depreciation-run` | write | `account.asset.manage` |
| `account_run_recurring_now` | `account_records` | `recurring.run` | write | `account.doc.create` |
| `account_sales_draft` | `account_daily` | `assistant.sales-draft` | read | `account.doc.view` |
| `account_search_contacts` | `account` | `contacts.list` | read | `account.contact.view` |
| `account_search_products` | `account` | `products.list` | read | `account.product.view` |
| `account_send_document` | `account_sending` | `documents.send` | write | `account.doc.create` |
| `account_set_asset_tax_class` | `account_ledger` | `assets.set-tax-class` | write | `account.asset.manage` |
| `account_set_assistant_limits` | `account_settings` | `settings.assistant-limits.update` | write | `account.settings.manage` |
| `account_set_collection_hold` | `account_daily` | `documents.collection-hold` | write | `account.payment.record` |
| `account_set_contact_payee_bank` | `account_payments` | `contacts.payee-bank` | write | `account.contact.manage` |
| `account_set_contact_reminder_opt_out` | `account_sending` | `contacts.reminder-opt-out` | write | `account.contact.manage` |
| `account_set_deposit_kind` | `account_payments` | `products.deposit-kind` | write | `account.product.manage` |
| `account_set_discount_funder` | `account_documents` | `documents.discount-funder` | write | `account.doc.create` |
| `account_set_doc_type_account` | `account_ledger` | `doc-type-accounts.set` | write | `account.mapping.manage` |
| `account_set_document_branch` | `account_documents` | `documents.branch` | write | `account.doc.create` |
| `account_set_document_currency` | `account_advanced` | `documents.currency` | write | `account.doc.create` |
| `account_set_document_dimensions` | `account_approvals` | `documents.dimensions` | write | `account.doc.create` |
| `account_set_document_print_template` | `account_advanced` | `documents.print-template` | write | `account.doc.create` |
| `account_set_document_tags` | `account_documents` | `documents.set-tags` | write | `account.doc.create` |
| `account_set_doubtful_allowance` | `account_tax` | `bad-debt.allowance` | write | `account.journal.adjust` |
| `account_set_finance_opening` | `account_money` | `finance-accounts.add-opening` | write | `account.finance.manage` |
| `account_set_ledger_account_active` | `account_ledger` | `chart.set-active` | write | `account.chart.manage` |
| `account_set_mapping` | `account_ledger` | `mappings.set` | write | `account.mapping.manage` |
| `account_set_marketplace_fee_invoice` | `account_marketplace` | `marketplace.fee-invoice` | write | `account.import` |
| `account_set_next_doc_no` | `account_settings` | `settings.documents.next-no` | write | `account.settings.manage` |
| `account_set_print_image` | `account_advanced` | `print.images.update` | write | `account.settings.manage` |
| `account_set_product_bundle` | `account_stock` | `products.set-bundle` | write | `account.product.manage` |
| `account_set_stamp_duty_ref` | `account_tax` | `documents.stamp-duty-ref` | write | `account.doc.create` |
| `account_set_statement_meeting` | `account_close` | `settings.statement-meeting` | write | `account.settings.manage` |
| `account_set_tax_add_back` | `account_tax` | `chart.set-tax-add-back` | write | `account.chart.manage` |
| `account_set_vat_credit_carry` | `account_vat` | `periods.vat-credit-carry` | write | `account.period.close` |
| `account_set_vat_rounding` | `account_tax` | `settings.vat-rounding.update` | write | `account.settings.manage` |
| `account_set_waste_evidence` | `account_stock` | `stock.waste-evidence` | write | `account.doc.create` |
| `account_settings` | `account` | `settings.get` | read | `account.doc.view` |
| `account_settings_audit` | `account_settings` | `audit.list` | read | `account.settings.manage` |
| `account_signoff_period` | `account_accountant` | `periods.signoff` | write | `account.period.close` |
| `account_skip_statement_line` | `account_reconcile` | `reconcile.skip` | write | `account.reconcile` |
| `account_smart_match_statement` | `account_reconcile` | `reconcile.smart-match` | write | `account.reconcile` |
| `account_statement_line_entry` | `account_reconcile` | `reconcile.create-entry` | write | `account.reconcile` |
| `account_statement_mapping` | `account_reconcile` | `reconcile.statement-mapping` | read | `account.reconcile` |
| `account_stock_issue_reasons` | `account_stock` | `stock.issue-reasons` | read | `account.doc.view` |
| `account_submit_approval` | `account_approvals` | `documents.approval.submit` | write | `account.doc.create` |
| `account_tax_add_back` | `account_tax` | `reports.tax-add-back` | read | `account.report.view` |
| `account_tax_checks` | `account_tax` | `tax.checks` | read | `account.report.view` |
| `account_tax_deadlines` | `account` | `settings.tax.deadlines` | read | `account.doc.view` |
| `account_tax_settings` | `account` | `settings.tax` | read | `account.doc.view` |
| `account_transfer_funds` | `account_money` | `finance.transfer` | write | `account.finance.manage` |
| `account_unfile_vat` | `account_vat` | `periods.vat-unfiled` | danger | `account.period.reopen` |
| `account_unmatch_statement_line` | `account_reconcile` | `reconcile.unmatch` | write | `account.reconcile` |
| `account_update_approval_settings` | `account_advanced` | `approval.settings.update` | write | `account.settings.manage` |
| `account_update_branches` | `account_vat` | `branches.update` | write | `account.settings.manage` |
| `account_update_business_settings` | `account_settings` | `settings.update` | write | `account.settings.manage` |
| `account_update_compliance_values` | `account_tax` | `settings.compliance.update` | write | `account.settings.manage` |
| `account_update_connection` | `account_settings` | `links.update` | write | `account.settings.manage` |
| `account_update_contact` | `account_records` | `contacts.update` | write | `account.contact.manage` |
| `account_update_dbd_mapping` | `account_settings` | `reports.dbd-mapping.update` | write | `account.settings.manage` |
| `account_update_dimensions` | `account_advanced` | `dimensions.update` | write | `account.settings.manage` |
| `account_update_document_settings` | `account_settings` | `settings.documents.update` | write | `account.settings.manage` |
| `account_update_draft` | `account_documents` | `documents.update` | write | `account.doc.create` |
| `account_update_etax_settings` | `account_vat` | `etax.settings.update` | write | `account.settings.manage` |
| `account_update_file` | `account_records` | `files.update` | write | `account.document.manage` |
| `account_update_finance_account` | `account_money` | `finance-accounts.update` | write | `account.finance.manage` |
| `account_update_fx_settings` | `account_advanced` | `fx.settings.update` | write | `account.settings.manage` |
| `account_update_gr_settings` | `account_advanced` | `goods-receipts.settings.update` | write | `account.settings.manage` |
| `account_update_ledger_account` | `account_ledger` | `chart.update` | write | `account.chart.manage` |
| `account_update_marketplace_mapping` | `account_marketplace` | `marketplace.mapping.update` | write | `account.import` |
| `account_update_policy` | `account_settings` | `settings.policy.update` | write | `account.settings.manage` |
| `account_update_print_templates` | `account_advanced` | `print.templates.update` | write | `account.settings.manage` |
| `account_update_product` | `account_stock` | `products.update` | write | `account.product.manage` |
| `account_update_recurring` | `account_records` | `recurring.update` | write | `account.doc.create` |
| `account_update_reminder_settings` | `account_sending` | `reminders.settings.update` | write | `account.settings.manage` |
| `account_update_statement_mapping` | `account_reconcile` | `reconcile.statement-mapping.update` | write | `account.reconcile` |
| `account_update_tax_settings` | `account_tax` | `settings.tax.update` | write | `account.settings.manage` |
| `account_upload_file` | `account_records` | `documents.add-attachment` | write | `account.doc.create` |
| `account_vat_threshold` | `account_vat` | `tax.vat-threshold` | read | `account.report.view` |
| `account_void_bad_debt_recovery` | `account_tax` | `bad-debt.recovery-void` | danger | `account.payment.void` |
| `account_void_cheque` | `account_money` | `cheques.void` | danger | `account.cheque.void` |
| `account_void_document` | `account_documents` | `documents.void` | danger | `account.doc.void` |
| `account_void_goods_receipt` | `account_approvals` | `goods-receipts.void` | write | `account.doc.void` |
| `account_void_group_payment` | `account_payments` | `payments.void-group` | danger | `account.payment.void` |
| `account_void_marketplace_import` | `account_marketplace` | `marketplace.void` | write | `account.import` |
| `account_void_payment` | `account_payments` | `payments.void` | danger | `account.payment.void` |
| `account_void_payment_file` | `account_payments` | `payment-files.void` | write | `account.payment.record` |
| `account_waste_log` | `account_stock` | `stock.waste-log` | read | `account.report.view` |
| `account_wht_additional_filing` | `account_wht` | `wht.additional-filing` | write | `account.wht.manage` |
| `account_wht_context` | `account_wht` | `documents.wht-context` | read | `account.doc.view` |
| `account_wht_credits` | `account_wht` | `wht.credits` | read | `account.tax.view` |
| `account_wht_credits_owed` | `account_wht` | `wht.credits-owed` | read | `account.tax.view` |
| `account_wht_filing_state` | `account_wht` | `wht.filing-state` | read | `account.tax.view` |
| `account_wht_filings` | `account_wht` | `wht.filings` | read | `account.tax.view` |
| `account_wht_mark_filed` | `account_wht` | `wht.mark-filed` | write | `account.wht.manage` |
| `account_wht_mark_received` | `account_wht` | `wht.mark-received` | write | `account.wht.manage` |
| `account_wht_pnd_report` | `account_wht` | `wht.pnd` | read | `account.tax.view` |
| `account_wht_pnd1k` | `account_wht` | `wht.pnd1k` | read | `account.tax.view` |
| `account_wht_replace_cert` | `account_wht` | `wht.replace-cert` | write | `account.wht.manage` |
| `account_wht_summary` | `account_wht` | `wht.list` | read | `account.tax.view` |
| `account_wht_unmark_filed` | `account_wht` | `wht.unmark-filed` | danger | `account.wht.unmark` |
| `account_wht_unmark_received` | `account_wht` | `wht.unmark-received` | write | `account.wht.manage` |
| `account_write_off_bad_debt` | `account_tax` | `bad-debt.write-off` | write | `account.journal.adjust` |

## AI agents

Bring your own model. The same tools the Lekaa assistant uses are published as a skill manifest, so an outside agent (Claude, GPT, Gemini, an open model, an n8n flow) can drive the accounting book with the shop owner's API key. Nothing here is a second API: every tool call lands on the operation of the same name listed above.

### Manifest

```bash
curl -sS "https://shark.in.th/api/v1/ai/skills" -H "Authorization: Bearer $SHARK_API_KEY"
curl -sS "https://shark.in.th/api/v1/ai/skills/account" -H "Authorization: Bearer $SHARK_API_KEY"
```

`GET https://shark.in.th/api/v1/ai/skills` lists the skills this shop can use. The accounting skill is listed only when the shop has an active accounting book and the key is allowed to call at least one of its tools: a key created with an explicit scope list needs at least one `account.*` scope, a key created without any scope list (the older, unrestricted kind) sees them all. A shop without accounting, or a key without the scopes, gets 404 from `https://shark.in.th/api/v1/ai/skills/account` - the same answer as a skill that does not exist.

`GET https://shark.in.th/api/v1/ai/skills/account` returns the 14 core tools in OpenAI function-calling shape, so they can be handed to the model without conversion; the area skills (`account_accountant`, `account_advanced`, `account_approvals`, `account_close`, `account_daily`, `account_documents`, `account_ledger`, `account_marketplace`, `account_money`, `account_payments`, `account_reconcile`, `account_records`, `account_sending`, `account_settings`, `account_stock`, `account_tax`, `account_vat`, `account_wht`) are served the same way at `https://shark.in.th/api/v1/ai/skills/<id>`. Across all of them there are 303 tools (130 read, 173 write or danger):

```text
{ "id": "account", "label": "บัญชี", "summary": "...", "tools": [
  { "type": "function",
    "function": { "name": "account_dashboard", "description": "...", "parameters": { ...JSON Schema... } },
    "write": false },
  ...
] }
```

`parameters` is the JSON Schema of that operation's input - the very schema the REST endpoint validates against - plus any path id (`documentId`, `contactId`, ...) as a required property and an optional `systemName` string for shops that keep more than one book. Anthropic's shape is one field rename (`function.name` -> `name`, `function.parameters` -> `input_schema`). `write: true` marks a tool that changes data.

### Calling a tool

`POST https://shark.in.th/api/v1/ai/tools/<tool name>` with `{ "args": { ... } }`. Authentication is the same Bearer key as the REST API. Send `X-Shark-System: <book id>` when the key is not bound to one accounting book. A key may only call the tools its scopes allow; anything else answers 403 with the missing scope in `hint`. An unknown tool name answers 404. Bad arguments never crash the call: the answer is still 200 and `result` carries a Thai `error` string the agent can read back to the user.

Rate limit on this lane: 60 calls per minute per key (429 with `retry-after`), independent of the REST limits above.

### Read tools run straight away

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/account_dashboard" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{}}'
```

```json
{
  "tool": "account_dashboard",
  "skill": "account",
  "write": false,
  "result": "{\"ยอดค้างรับบาท\":494300,\"จำนวนใบค้างรับ\":12}"
}
```

`result` is a JSON string with Thai keys and money already converted to baht, ready to be quoted to a Thai shop owner (the object above is shortened; the real dashboard answer has more keys).

### Write tools return a proposal, not a document

An outside agent can never change the book on its own, even with a valid key. A write or danger tool creates a **proposal** (`summary` is Thai, written for the owner) that the shop owner confirms in the Lekaa app or website. Only then does the operation run, with the confirming person's permissions and their name in the audit log; danger tools ask a second time.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/account_create_document" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{"type":"INVOICE","contactId":"c_123","lines":[{"description":"Dive trip","qty":1,"unitPriceSatang":1000000,"vatRateBp":700}]}}'
```

```json
{
  "tool": "account_create_document",
  "skill": "account_documents",
  "write": true,
  "pendingConfirmation": true,
  "conversationId": "cnv_8f2a",
  "result": "{\"proposalId\":\"prp_41c9\",\"summary\":\"สร้างเอกสาร · ใบแจ้งหนี้ · ผู้ติดต่อ ลูกค้าทดสอบ · ยอด 10,700.00 บาท\",\"waiting\":\"user_confirm\"}"
}
```

Nothing exists in the book yet. The owner opens the conversation named "คำขอจากผู้ช่วยภายนอก" (or the one whose `conversationId` you passed in the request body), reads the Thai summary and taps confirm; the document is then created with source `AI`. Tell the user the request is waiting for their confirmation - never report the document as issued until a later read tool shows it.

If a document must be created without a human in the loop, use the REST operations above instead: they execute immediately, and the key's scopes are the only gate.

## MCP connector

Model Context Protocol server over the same registry: `POST https://shark.in.th/api/v1/account/mcp`. Revision followed: **2025-06-18** (the protocol version of the MCP SDK bundled with the app), streamable HTTP transport without sessions: every request is one JSON-RPC 2.0 message answered with `application/json` (no SSE stream, no `Mcp-Session-Id`); notifications and responses from the client get `202 Accepted`; `GET` and `DELETE` answer 405; JSON-RPC batches are rejected (removed in 2025-06-18); an unsupported `MCP-Protocol-Version` header answers 400. `initialize` negotiates the version (2025-06-18, 2025-03-26 or 2024-11-05; anything else gets 2025-06-18).

Authentication, book selection, scopes and rate limits are the REST ones: `Authorization: Bearer <API key>`, `X-Shark-System` for keys not bound to a book, one call of `tools/call` counts once in the read/write/report bucket of its operation. In addition the shop owner must switch the key on for MCP (Settings > Connections > External apps/API); a key that is not switched on answers 403 `mcp_not_enabled`.

Methods: `initialize`, `ping`, `tools/list`, `tools/call`. `tools/list` returns the tools of this registry that the key's scopes allow (up to 303 tools) with `inputSchema` = the operation's input schema and `annotations.readOnlyHint`. Read tools run at once. **Write and danger tools only create a proposal** that a person in the shop confirms inside SHARK, with the same assistant safety fence (asker's permission, per-role amount limit, two-step confirmation for irreversible work, legal warnings acknowledged only by the person). An `acknowledge` field sent by the client is dropped. The audit log and the change report show "via external assistant <key name>". Not implemented: resources, prompts, sampling, elicitation, server-initiated messages, sessions, OAuth (API keys only).

```json
{
  "mcpServers": {
    "shark-account": {
      "type": "http",
      "url": "https://shark.in.th/api/v1/account/mcp",
      "headers": {
        "Authorization": "Bearer <API key>",
        "X-Shark-System": "<book id>"
      }
    }
  }
}
```

## Webhooks

Everything above is you calling SHARK. Webhooks are SHARK calling you: the shop owner adds an endpoint URL in the accounting book settings (Connections > External apps / API), ticks the events it wants, and gets a signing secret shown once.

Delivery is at least once and ordered by the moment the change was committed. Events are written inside the same database transaction as the change itself, so an event exists only if the change really happened, and a change never happens without its event. A delivery that does not answer 2xx within 5 seconds is retried up to 5 times with a growing delay, so **make your handler idempotent**: key on the ids in the payload.

### Request format

`POST <your url>` with `Content-Type: application/json` and these headers:

| Header | Value |
| --- | --- |
| `X-Shark-Event` | The event type, for example `account.document.issued`. |
| `X-Shark-Signature` | `HMAC-SHA256(secret, raw request body)` as lowercase hex. |
| `X-Shark-Event-Id` | The event id (same as `id` in the body). It stays the same on every retry of that event - store it and drop duplicates. |

The body is always the same four fields (`id` = the event id, see `X-Shark-Event-Id`):

```json
{
  "id": "cmf1evt0001",
  "type": "account.document.issued",
  "payload": {
    "documentId": "cmf1doc0001"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

`payload` never contains your shop id or accounting book id: the endpoint already belongs to one shop. Money fields are integers of satang and end in `Satang`, calendar dates are `YYYY-MM-DD` (UTC+7) and instants are ISO-8601 UTC ending in `At` - the same conventions as the REST API.

### Verifying `X-Shark-Signature`

1. Read the **raw** request body as bytes, before any JSON parsing or pretty printing.
2. Compute `HMAC-SHA256` over those bytes with the endpoint secret; render it as lowercase hex.
3. Compare with the `X-Shark-Signature` header using a constant time comparison. Reject with 401 when it differs.
4. Only then parse the JSON, answer 2xx immediately and process asynchronously.

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

// Express style handler. Read the RAW body: any reformatting breaks the signature.
export function handleSharkWebhook(rawBody: Buffer, headers: Record<string, string>) {
  const expected = createHmac("sha256", process.env.SHARK_WEBHOOK_SECRET!).update(rawBody).digest("hex");
  const got = headers["x-shark-signature"] ?? "";
  if (got.length !== expected.length || !timingSafeEqual(Buffer.from(got), Buffer.from(expected))) {
    return { status: 401 };
  }
  const event = JSON.parse(rawBody.toString("utf8")) as { id: string; type: string; payload: unknown; sentAt: string };
  // Answer 2xx fast, then do the work. Anything else is retried up to 5 times.
  void enqueue(event);
  return { status: 200 };
}
```

### Events

| Event | Fires when |
| --- | --- |
| `account.document.approved` | A purchase order was approved. |
| `account.payment.recorded` | A receipt or a vendor payment was recorded against a document. |
| `account.invoice.paid` | An invoice reached fully paid: payments (incl. withholding tax) plus live credit notes cover the grand total and some money was received. `paidTotalSatang` and `creditNoteSatang` show the split. |
| `account.period.closed` | An accounting period was closed. |
| `account.document.issued` | A document left draft and got its real document number (sales, purchase, purchase order sent for approval, approved stock issue). |
| `account.document.voided` | A document was cancelled (draft) or voided (already posted, journal reversed). |
| `account.quotation.responded` | A quotation was accepted or rejected. The idempotency key carries the answer, so a later change of mind is delivered too. |
| `account.payment.voided` | A recorded payment was voided (journal reversed, document goes back to unpaid or partial). |
| `account.payment_request.paid` | A PromptPay payment link was paid - either confirmed by the provider webhook or by a staff member for a static QR. |
| `account.payment_request.expired` | A payment link passed its expiry date and was closed by the hourly job. |
| `account.contact.created` | A contact (customer or supplier) was created. |
| `account.contact.updated` | A contact was edited. The idempotency key includes the row `updatedAt` in milliseconds, so every edit is its own delivery. |
| `account.contact.merged` | Two duplicate contacts were merged. Stop using `mergedId`: every document now points at `keepId`. |
| `account.product.created` | A product or service was created. |
| `account.product.updated` | A product or service was edited. Same `updatedAt` rule as `account.contact.updated`. |
| `account.cheque.changed` | A cheque's status changed: deposited, cleared, bounced or voided. Fires once per transition (the idempotency key ends in the status), so the same cheque can appear several times as it moves through its life. |
| `account.reconcile.confirmed` | A month of bank reconciliation for one channel was confirmed. |
| `account.period.reopened` | A closed accounting period was reopened. |
| `account.asset.depreciated` | Monthly depreciation was posted for one fixed asset. |
| `account.asset.disposed` | A fixed asset was sold or written off. |
| `account.recurring.ran` | A recurring document rule produced its document for the period (draft or auto-issued - check the document itself, or `account.document.issued`, for the outcome). |

#### `account.document.approved`

A purchase order was approved.

```json
{
  "id": "cmf1evt0001",
  "type": "account.document.approved",
  "payload": {
    "documentId": "cmf1doc0002",
    "docType": "PURCHASE_ORDER",
    "approvedById": "cmf1usr0001"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.payment.recorded`

A receipt or a vendor payment was recorded against a document.

```json
{
  "id": "cmf1evt0001",
  "type": "account.payment.recorded",
  "payload": {
    "documentId": "cmf1doc0001",
    "paymentId": "cmf1pay0001",
    "amountSatang": 107000,
    "docType": "INVOICE"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.invoice.paid`

An invoice reached fully paid: payments (incl. withholding tax) plus live credit notes cover the grand total and some money was received. `paidTotalSatang` and `creditNoteSatang` show the split.

```json
{
  "id": "cmf1evt0001",
  "type": "account.invoice.paid",
  "payload": {
    "documentId": "cmf1doc0001",
    "docNo": "IV-202609-0007",
    "grandTotalSatang": 107000,
    "paidTotalSatang": 96300,
    "creditNoteSatang": 10700
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.period.closed`

An accounting period was closed.

```json
{
  "id": "cmf1evt0001",
  "type": "account.period.closed",
  "payload": {
    "periodKey": "2026-08",
    "closedById": "cmf1usr0001"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.document.issued`

A document left draft and got its real document number (sales, purchase, purchase order sent for approval, approved stock issue).

```json
{
  "id": "cmf1evt0001",
  "type": "account.document.issued",
  "payload": {
    "documentId": "cmf1doc0001",
    "type": "INVOICE",
    "docNo": "IV-202609-0007",
    "status": "AWAITING_PAYMENT",
    "contactId": "cmf1con0001",
    "grandTotalSatang": 107000,
    "issueDate": "2026-09-05",
    "source": "API"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.document.voided`

A document was cancelled (draft) or voided (already posted, journal reversed).

```json
{
  "id": "cmf1evt0001",
  "type": "account.document.voided",
  "payload": {
    "documentId": "cmf1doc0001",
    "type": "INVOICE",
    "docNo": "IV-202609-0007",
    "reason": "customer cancelled the order"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.quotation.responded`

A quotation was accepted or rejected. The idempotency key carries the answer, so a later change of mind is delivered too.

```json
{
  "id": "cmf1evt0001",
  "type": "account.quotation.responded",
  "payload": {
    "documentId": "cmf1doc0003",
    "docNo": "QT-202609-0004",
    "accepted": true
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.payment.voided`

A recorded payment was voided (journal reversed, document goes back to unpaid or partial).

```json
{
  "id": "cmf1evt0001",
  "type": "account.payment.voided",
  "payload": {
    "paymentId": "cmf1pay0001",
    "documentId": "cmf1doc0001",
    "docNo": "IV-202609-0007",
    "amountSatang": 107000,
    "reason": "wrong bank account"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.payment_request.paid`

A PromptPay payment link was paid - either confirmed by the provider webhook or by a staff member for a static QR.

```json
{
  "id": "cmf1evt0001",
  "type": "account.payment_request.paid",
  "payload": {
    "requestId": "cmf1req0001",
    "documentId": "cmf1doc0001",
    "docNo": "IV-202609-0007",
    "amountSatang": 53500,
    "provider": "PROMPTPAY_STATIC",
    "paymentId": "cmf1pay0002"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.payment_request.expired`

A payment link passed its expiry date and was closed by the hourly job.

```json
{
  "id": "cmf1evt0001",
  "type": "account.payment_request.expired",
  "payload": {
    "requestId": "cmf1req0002",
    "documentId": "cmf1doc0004",
    "docNo": "IV-202609-0008",
    "amountSatang": 53500
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.contact.created`

A contact (customer or supplier) was created.

```json
{
  "id": "cmf1evt0001",
  "type": "account.contact.created",
  "payload": {
    "contactId": "cmf1con0001",
    "code": "C00007",
    "name": "Siam Dive Center Co., Ltd.",
    "kind": "CUSTOMER",
    "taxId": "0105561000007",
    "phone": "0811111111",
    "email": "billing@example.com"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.contact.updated`

A contact was edited. The idempotency key includes the row `updatedAt` in milliseconds, so every edit is its own delivery.

```json
{
  "id": "cmf1evt0001",
  "type": "account.contact.updated",
  "payload": {
    "contactId": "cmf1con0001",
    "code": "C00007",
    "name": "Siam Dive Center Co., Ltd.",
    "kind": "CUSTOMER",
    "taxId": "0105561000007",
    "phone": "0811111111",
    "email": "accounts@example.com"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.contact.merged`

Two duplicate contacts were merged. Stop using `mergedId`: every document now points at `keepId`.

```json
{
  "id": "cmf1evt0001",
  "type": "account.contact.merged",
  "payload": {
    "keepId": "cmf1con0001",
    "mergedId": "cmf1con0002",
    "moved": {
      "documents": 3,
      "journalLines": 6,
      "groups": 1,
      "recurringRules": 0
    }
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.product.created`

A product or service was created.

```json
{
  "id": "cmf1evt0001",
  "type": "account.product.created",
  "payload": {
    "productId": "cmf1prd0001",
    "code": "P00024",
    "sku": "DIVE-FIN-L",
    "name": "Fins (L)",
    "type": "GOODS",
    "salePriceSatang": 250000
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.product.updated`

A product or service was edited. Same `updatedAt` rule as `account.contact.updated`.

```json
{
  "id": "cmf1evt0001",
  "type": "account.product.updated",
  "payload": {
    "productId": "cmf1prd0001",
    "code": "P00024",
    "sku": "DIVE-FIN-L",
    "name": "Fins (L)",
    "type": "GOODS",
    "salePriceSatang": 270000
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.cheque.changed`

A cheque's status changed: deposited, cleared, bounced or voided. Fires once per transition (the idempotency key ends in the status), so the same cheque can appear several times as it moves through its life.

```json
{
  "id": "cmf1evt0001",
  "type": "account.cheque.changed",
  "payload": {
    "chequeId": "cmf1chq0001",
    "direction": "IN",
    "chequeNo": "1234567",
    "status": "CLEARED",
    "amountSatang": 500000
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.reconcile.confirmed`

A month of bank reconciliation for one channel was confirmed.

```json
{
  "id": "cmf1evt0001",
  "type": "account.reconcile.confirmed",
  "payload": {
    "financeId": "cmf1fin0001",
    "periodKey": "2026-08",
    "matched": 42,
    "statementBalanceSatang": 1250000
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.period.reopened`

A closed accounting period was reopened.

```json
{
  "id": "cmf1evt0001",
  "type": "account.period.reopened",
  "payload": {
    "periodKey": "2026-08",
    "reason": "correcting a posting error found by the auditor",
    "reopenedById": "cmf1usr0001"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.asset.depreciated`

Monthly depreciation was posted for one fixed asset.

```json
{
  "id": "cmf1evt0001",
  "type": "account.asset.depreciated",
  "payload": {
    "assetId": "cmf1ast0001",
    "code": "FA-0007",
    "periodKey": "2026-08",
    "amountSatang": 41700
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.asset.disposed`

A fixed asset was sold or written off.

```json
{
  "id": "cmf1evt0001",
  "type": "account.asset.disposed",
  "payload": {
    "assetId": "cmf1ast0001",
    "code": "FA-0007",
    "mode": "SELL",
    "proceedsSatang": 300000,
    "gainLossSatang": -50000,
    "disposedAt": "2026-09-05"
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

#### `account.recurring.ran`

A recurring document rule produced its document for the period (draft or auto-issued - check the document itself, or `account.document.issued`, for the outcome).

```json
{
  "id": "cmf1evt0001",
  "type": "account.recurring.ran",
  "payload": {
    "ruleId": "cmf1rec0001",
    "documentId": "cmf1doc0005",
    "docType": "INVOICE",
    "runDate": "2026-09-01",
    "issued": true
  },
  "sentAt": "2026-09-05T09:15:00.000Z"
}
```

## Glossary (Thai <-> English accounting terms)

Field names and codes in this API are English. This table maps them to the Thai words a shop owner or accountant uses.

| ไทย | English | In the API |
| --- | --- | --- |
| สมุดบัญชี | accounting book (AppSystem of type ACCOUNT) | `X-Shark-System` / `systemId` |
| ใบเสนอราคา | quotation | `QUOTATION` |
| ใบแจ้งหนี้ | invoice | `INVOICE` |
| ใบเสร็จรับเงิน | receipt | `RECEIPT` |
| ใบกำกับภาษี | tax invoice | `TAX_INVOICE` |
| ใบลดหนี้ / ใบเพิ่มหนี้ | credit note / debit note | `CREDIT_NOTE` / `DEBIT_NOTE` |
| ใบสั่งซื้อ | purchase order | `PURCHASE_ORDER` |
| มัดจำ | deposit | `depositSatang` |
| ยกเลิกเอกสาร | void a document | danger operation |
| ผู้ติดต่อ (ลูกค้า/ผู้ขาย) | contact (customer / supplier) | `contactId` |
| ผังบัญชี | chart of accounts | `chart` |
| สมุดรายวัน | journal | `journal` |
| บัญชีแยกประเภท | general ledger | `general-ledger` |
| งวดบัญชี / ปิดงวด | accounting period / period close | `period_locked` |
| ภาษีมูลค่าเพิ่ม | VAT | `vatSatang` |
| ภาษีหัก ณ ที่จ่าย | withholding tax (WHT) | `whtSatang` |
| กระทบยอด | reconciliation | `reconcile` |
| เช็ค | cheque | `cheque` |
| สินทรัพย์ถาวร / ค่าเสื่อม | fixed asset / depreciation | `asset` |
| สตางค์ | satang (1/100 of a baht) | every `*Satang` field |
