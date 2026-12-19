# Leka MCP — connect your own AI assistant (phase 1)

Leka exposes one [Model Context Protocol](https://modelcontextprotocol.io) endpoint for the whole platform, so a shop owner can plug the AI they already use (Claude Code, Claude Desktop, ChatGPT, any MCP client that speaks remote HTTP) into their shop.

- Endpoint: `POST <your Leka address>/api/v1/mcp` — the address is the one you use to open Leka in the browser; the settings page shows the exact URL to copy.
- Transport: Streamable HTTP, **stateless** (one JSON-RPC message per POST, `application/json` reply, no SSE stream, no session). `GET`/`DELETE` answer 405.
- Protocol revisions: `2025-06-18` (latest), `2025-03-26`, `2024-11-05`.
- Code: `src/lib/mcp/server.ts` (endpoint) · `src/lib/mcp/tools.ts` (which tools a key sees) · `src/lib/mcp/protocol.ts` (shared with the accounting endpoint) · `src/lib/mcp/feedback.ts` · `src/lib/mcp/call-log.ts` · `src/lib/mcp/mask.ts`. Test: `scripts/qc-mcp-platform.mts`.

The older accounting-only endpoint `/api/v1/account/mcp` (see `docs/api/ACCOUNT-API.md`) keeps working unchanged.

## 1. Get a key and switch MCP on

1. Leka web › menu **ตั้งค่า › API สำหรับนักพัฒนา** (`/app/settings/api`) › **สร้างคีย์ใหม่**. A key made there is a *general shop key* (no scope, not bound to one system).
2. In the card **ผู้ช่วย AI ภายนอก (MCP)** press **เปิด MCP** for that key. Needs the permission `api.key.create` (owners and managers have it; staff only if granted). A user without it sees the card read-only (no toggle, no create/revoke buttons); a direct call of the action returns `{ ok:false, message }` instead of an error page. Switching MCP off or revoking the key cuts the assistant off at once.
3. Copy the endpoint URL (or the ready-made `claude mcp add …` command) from the same card.

**A general key does not see every system.** It sees the general tools of the systems the shop runs (appointments, chat, coupons, stock, knowledge base, …) but **not** the tools of the five systems that have their own scoped keys — accounting, members, CRM, task boards and POS. For those, create a key on that system's own API/connections settings page, then switch MCP on for it in the same card on `/app/settings/api`; such a key only sees its own system's tools. A general key that calls one of those tools gets `scope_missing` (or `pos_scope_required`) with *"เครื่องมือนี้ต้องใช้คีย์ของระบบ <name> — สร้างที่หน้า API ของระบบนั้น"*.

**One switch for both MCP endpoints.** The switch is the key's `ApiKey.mcpEnabledAt`; it is the same flag the accounting endpoint `/api/v1/account/mcp` reads. Switching it on or off on either page (this card, or accounting › ตั้งค่า › การเชื่อมต่อ › MCP) changes it for both endpoints.

## 2. Connect

Claude Code:

```bash
claude mcp add --transport http leka https://<your Leka address>/api/v1/mcp \
  --header "Authorization: Bearer <your API key>"
```

Any client that takes a JSON config (Claude Desktop via a remote-MCP bridge, Cursor, …):

```json
{ "mcpServers": { "leka": { "type": "http", "url": "https://<your Leka address>/api/v1/mcp",
  "headers": { "Authorization": "Bearer <your API key>" } } } }
```

Optional headers:

| Header | Meaning |
|---|---|
| `X-Leka-System` (alias `X-Shark-System`) | Which system (`AppSystem.id`) a tool should work on when the shop has several of one kind. A key bound to a system must not name another one (403 `system_mismatch`). Sending both headers with different values is also 403 `system_mismatch`. |
| `Mcp-Client: <name>/<version>` | Lets the call log record which assistant called (the server is stateless, so `clientInfo` from `initialize` is not available on later calls; without the header only `User-Agent` is kept). |

## 3. What a key can do

A key gets **exactly** what the REST gateway `POST /api/v1/ai/tools/<name>` lets the same key call — never more. The endpoint calls the gateway's own gate functions in the gateway's order (`posToolNeedsPosKey` → `generalToolGate` → `toolAllowedForApiKey` → `toolVerdict` with the shop's per-system assistant levels), then narrows further:

- tools of systems the shop has not switched on are not listed and cannot be called (`system_not_enabled`);
- per-system assistant levels apply: **OFF** hides the system, **READ** hides its proposal tools;
- internal team chat (`meeting_*`) and personal-calendar tools act as a person and are refused for every key (message: *"เครื่องมือนี้ใช้ได้เฉพาะคนในแอป เลขา ไม่เปิดให้ผู้ช่วยภายนอก"*);
- tools that write at once inside the app (memory, KB auto-save, `support_open_case`) are refused for every key;
- in-app chat helpers that mean nothing outside the app — `ask_clarify`, `propose_plan`, `open_system`, `list_memories` — are never listed and a call is refused with `not_for_mcp` (explicit denylist `MCP_EXCLUDED_TOOLS` in `src/lib/mcp/tools.ts`; the REST gateway is unchanged). `list_systems` stays (a useful read). `load_skill` is not in the registry (it is a pseudo-tool of the in-app chat), so it never appears.

`scripts/qc-mcp-platform.mts` proves this by comparing, for a general key, one key per module and a system-bound key, the MCP list against the REST gateway (minus the denylist above) for every tool in the registry. Refusal *messages* are MCP's own (the codes and allow/deny are the gateway's; REST bodies are not changed).

### Read tools and proposals

- **Read tools** answer at once.
- **Every tool that would change something only creates a proposal.** Nothing changes until a person in the shop confirms it. Proposals are stored in a conversation owned by the key (title **ผู้ช่วยภายนอก (MCP) · <key name>**, one per key, shared with the accounting endpoint; conversation id `k~<keyId>~…`). That conversation is not listed as a room anywhere today — owners reach the proposals through the web assistant panel and the mobile app's inbox (กล่องงานเข้า), described next. In the mobile app the inbox row does not yet say which key/assistant a proposal came from.
- **Where to confirm:** on the web, the **ผู้ช่วย AI** panel (the Leka button, top right) shows every pending proposal from API-key rooms as the usual confirm card labelled *"จากผู้ช่วยภายนอก · <key name>"* (same confirm / cancel / two-step buttons; confirming goes through `executeProposal` with all its gates); the Leka button's badge counts them, and the MCP card on `/app/settings/api` shows *"รอยืนยัน N รายการ"* with a button that opens the panel. In the mobile app: **กล่องงานเข้า**. Who sees them = the mobile inbox rule (`canConfirmerSeeConversation`): rooms of API keys are visible to the shop's **owners** (role OWNER) only.
- **Proposals expire after 24 hours** (`AiProposal.expiresAt`). The tool result says so, with `pendingConfirmation: true`, `confirmWhere` and `expiresAt` (Thailand time, `YYYY-MM-DDTHH:MM`).
- Retrying a write call creates another proposal (same behaviour as the accounting endpoint — there is no JSON-RPC-id idempotency); the person simply rejects the duplicate.

### Tool shape

Each tool has `name` (≤ 64 chars, `[A-Za-z0-9_-]`), `title`, `description`, `inputSchema` and `annotations`, all derived from the registry:

| annotation | rule |
|---|---|
| `readOnlyHint` | true for read tools |
| `destructiveHint` | true only for proposals of irreversible kinds (registry ops of kind `danger`; hand-written tools whose kind is in `DESTRUCTIVE_KINDS` — these need a two-step confirm in the app) |
| `idempotentHint` | true for read tools |
| `openWorldHint` | false (everything stays inside the shop) |

Every `inputSchema` has an extra optional `intent` string: *what the user asked for, in one short sentence, in the user's language, no personal data*. It is stripped before the tool runs and only stored (masked) in the call log — and, for `leka_report_problem` / `leka_request_feature` and automatic cases, in the case body — so the Leka team can see what people try to do.

## 4. Smaller tool surfaces: `?skills=` and `?mode=read`

A general key of a shop with many systems sees a long list (see sizes below). The owner can hand an assistant a smaller surface by adding a query to the URL:

- `?skills=booking,chat` — only tools of those skills (`core` = the always-on core tools; skill ids as in `GET /api/v1/ai/skills`, e.g. `booking`, `chat`, `members`, `coupons`, `inventory`, `knowledge`, `account`, `tasks`, `crm`).
- `?mode=read` — read tools only (the only valid `mode` value).
- Both combine: `?skills=booking&mode=read`.

Malformed filters are rejected on every method (from `initialize` on) with HTTP 400 and a JSON-RPC error `data.code = "bad_filter"` whose message lists the valid values: an unknown `mode` value, a repeated `mode` or `skills` parameter, a wrong-case parameter name (`Mode`, `Skills`), an empty `skills=`, or any unknown skill id. Nothing is silently widened or narrowed. Other query parameters are ignored.

The filter is enforced on `tools/call` too (`filtered_out`), not only on `tools/list`. The three `leka_*` feedback tools are always present.

**The filters are a convenience for narrowing what an AI sees, not a security boundary**: whoever holds the key can call the URL without them. To really limit a key, use the key's scopes and the shop's per-system assistant levels.

Measured list sizes (QC fixture shop with the 13 systems the owner runs live — appointments/queue, members, points, rewards, coupons, customer chat, team chat, accounting, task boards, CRM, knowledge base, stock; token estimate = ASCII/4 + other/1.5 over the JSON):

| key | tools listed | ≈ tokens of `tools/list` |
|---|---|---|
| general shop key, 13 live systems (incl. the 3 `leka_*` tools) | 68 | 17.3k |
| general key `?skills=booking,chat` | 38 | 9.2k |
| general key `?mode=read` | 37 | 7.7k |
| accounting key, all accounting scopes | 302 | 102k |
| member key, all member scopes | 58 | 18.3k |
| task-board key, all scopes | 26 | 7.3k |
| CRM key, all scopes | 19 | 7.4k |
| POS key, all scopes | 15 | 4.3k |

The general key stays under ~80 tools, so no "load skill" indirection is used. A full accounting key is very large: give such an assistant a narrower URL, e.g. `?skills=account_documents,account_payments` (each accounting skill also brings the core `account` skill).

## 5. Telling the Leka team: feedback tools (MCP only)

| tool | does |
|---|---|
| `leka_report_problem` `{ summary, details?, tool?, intent? }` | opens a support case for the Leka team at once and returns its number |
| `leka_request_feature` `{ summary, details?, intent? }` | same, category "feature" |
| `leka_case_status` `{ caseNumber }` | stage and latest team reply of a case **this key** sent through MCP (other keys' and other shops' numbers: `case_not_found`) |

Case numbers are shown in one format everywhere the AI sees them — the same as backoffice and the shop's help screen: `SHARK-000012` (`caseNoText`). `leka_case_status` accepts `SHARK-000012`, `#SHARK-000012`, `12` or `#12` (`caseNumber` is a plain string in the schema). Its times (`openedAt`, `updatedAt`, `teamReply.at`) are Thailand time `YYYY-MM-DDTHH:MM`.

The intent the assistant passes (`intent`) is masked and written into the case body as *"ผู้ใช้ต้องการ: …"*.

These are the only tools that write immediately. Guard rails: per key 3 per minute and 20 per day, plus per shop (all keys together) 40 per day — buckets in `ChatRateBucket` via `checkRateLimitDb`, which is **fail-open** (if the limiter's own query fails, the call is allowed — same as the other users of that limiter); summary ≤ 200 and details ≤ 2000 characters; phone numbers, e-mails and long digit runs are masked before storing; the same summary from the same key within 24 h returns the existing case number; the text is stored as data and marked as written by an external assistant. Cases are opened through the existing AI-opened-case path (`openCaseFromAi`, opener `ai-assistant`) with `source = "MCP"`; the Leka team sees them in backoffice › Cases (channel label "ผู้ช่วย AI ภายนอก (MCP)", with its own source filter chip); the team's reply goes back to the key's chat room and is pushed to the shop owners.

**Automatic problem capture.** When a tool throws an internal error, the endpoint opens **one** case per (tool, error signature, day) for the whole platform and returns `internal_error` with *"ระบบขัดข้อง บันทึกเป็นเรื่อง SHARK-000012 แล้ว … (รหัสอ้างอิง ERR-xxxxxxxx)"*. "Internal" = the thrown error's message has no Thai letters (our own refusals, validation and business-rule errors are always Thai messages — `isSafeUserMessage`); so a thrown English business error (e.g. `Error("Coupon not found")`) is classified as internal by design and captured. The case id is a hash of tool + signature + day, so the second failure (any shop) finds the same case. The case belongs to the first shop that hit the error (support cases are always owned by a shop and readable by its owner), so other shops get only the reference `ERR-xxxxxxxx` — no case number, nothing of theirs is put into that case. How often and in how many shops it happened is counted from the call log (`McpCallLog.signature`).

- The shop-visible case body holds only the error **class** (e.g. `Error`, `PrismaClientKnownRequestError`), the `ERR-…` reference, tool name, signature hash, day, the masked user intent and the key name — **no exception text** (it can name tables/columns). `SupportCase` has no team-only note field, so the masked message is written to the server log only (`console.error("[leka-mcp] ERR-… <tool> …")`); search the log for the reference.
- At most **10 new automatic cases per shop per day** (bucket `mcp:auto:day:<tenantId>`, fail-open). Over the cap the caller gets the same generic text with the `ERR-…` reference and no case is opened.

## 6. Errors

- Transport/auth: JSON-RPC `error` with HTTP status and `error.data.code` — 401 (missing/invalid/revoked/expired key, `WWW-Authenticate: Bearer`), 403 (`mcp_not_enabled`, `system_mismatch`), 429 (`rate_limited`, with `Retry-After` and the wait in seconds in the message and `data.retryAfterSec`), 400 (`bad_filter`; unsupported `MCP-Protocol-Version`), -32601 unknown method, -32602 unknown tool. If the MCP layer itself fails outside a tool (key lookup, listing), the answer is still a JSON-RPC error: HTTP 500, code -32603, `data.code = "internal_error"` — never a bare framework 500.
- **Forgetting the `Authorization` header**: the 401 carries `WWW-Authenticate: Bearer`, and some clients (e.g. Claude Code) then try OAuth discovery (`/.well-known/oauth-…`), which Leka does not offer yet (phase 2), and show a confusing OAuth error instead of "missing key". Check the header first.
- Tool results: `isError: true`, a Thai message plus `(code: …)` in the text and `structuredContent.error.code`: `not_allowed`, `scope_missing`, `key_not_general`, `pos_scope_required`, `system_not_enabled`, `filtered_out`, `not_for_mcp`, `invalid_arguments`, `tool_error`, `internal_error`, `feedback_rate_limited`, `feedback_daily_cap`, `case_not_found`.
  - `invalid_arguments` comes from the MCP layer only: `arguments` is not a JSON object, or a `leka_*` tool's own checks (missing/too long `summary`, unreadable `caseNumber`).
  - `tool_error` is every refusal the tool itself returns (`{ error: "…" }`) — including bad or missing arguments that the tool validates (e.g. a required id missing), records not found and business rules. Arguments are not validated against `inputSchema` by the MCP layer; tools that ignore a wrongly-typed optional argument just run without it.

## 7. Limits

60 requests per minute per key — the same per-key bucket as the rest of `/api/v1/*` and `/api/v1/ai/*` (every MCP request counts, including `tools/list`; in-process bucket). Feedback tools and automatic capture have their own caps (above).

## 8. What is logged (privacy)

Rows in `McpCallLog` (only `/api/v1/mcp` writes it; the accounting endpoint `/api/v1/account/mcp` is not logged yet):

- **every `tools/call`**, including refused and failed ones;
- **gate refusals once the key is known**: 403 `mcp_not_enabled`, 403 `system_mismatch`, 400 `bad_filter`, and 429 `rate_limited` (at most one 429 row per key per minute per server instance, so a flood does not become a flood of writes). For these rows `tool` is the tool name for `tools/call`, otherwise `(<method>)`, e.g. `(initialize)`; no arguments are stored;
- **not logged**: 401 (no key → no shop to file it under), notifications, `initialize`/`ping`/`tools/list` that succeed.

Each row: shop, key id and key name, endpoint, tool, read/write, ok, error code, latency, proposal id, case id, error/summary signature, `User-Agent`, optional `Mcp-Client` name/version, `intent` (masked: e-mails, phone numbers and digit runs of 9+ masked; ≤ 300 chars — kept as text because it is the learning signal) and the arguments **after masking** (`src/lib/mcp/mask.ts`, capped at ~2 KB):

- e-mails, phone numbers and digit runs of 9+ (ID, bank numbers) inside any string are masked;
- values of **person-like fields** are replaced by `[ปิดบัง]`. Matching is case-insensitive on the *end* of the field name: `…name` (`name`, `customerName`, `studentName`, `guestName`, `buyerName`, `staffName`, `displayName`, `nickname`, `accountName` …), `…address`/`…addr`/`…addressLine` (`shippingAddress`), `…note`/`…notes`; names starting `birth…`/`dob`; the exact names `customer`, `buyer`, `payer`, `recipient`, `contactPerson`, `guest`, `student`, `allergies`; plus every key the shared PII key list catches (phone, email, tax id, LINE id, bank account …). Field names ending in `name` that are not people are kept: `unitName`, `serviceName`, `productName`, `itemName`, `boardName`, `columnName`, `channelName`, `categoryName`, `skillName`, `fileName`, `assetName`, `bankName`, `payBankName`, `branchName`, `className`, `courseName`, `eventName`, `orgName`, `rewardName`, `roomTypeName`, `systemName`, `tableName`, `typeName`;
- **free-text fields** keep only their length: `q`, `query`, `search`, `keyword(s)`, `body`, `bodyHtml`, `content`, `contentContains`, `message`, `text`, `details`, `detail`, `summary`, `title`, `subject`, `description`, `memo`, `comment`, `question`, `instruction` → `"[ข้อความ 42 ตัว]"`.

Logging never fails or slows the call (errors are swallowed). Retention: no clean-up job yet — to be decided before general release.

## 9. Not yet (phase 2)

- **OAuth sign-in.** claude.ai / Claude Desktop "custom connectors", ChatGPT connectors and directory listings need OAuth 2.1 authorization instead of a pasted API key. Until then use clients that accept a header (see the note on a missing `Authorization` header in §6).
- Resources, prompts, sampling, server-to-client notifications, sessions.
- Call-log retention job and an owner-facing view of the log.
