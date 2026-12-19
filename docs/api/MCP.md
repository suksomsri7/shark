# Leka MCP — connect your own AI assistant (phase 1)

Leka exposes one [Model Context Protocol](https://modelcontextprotocol.io) endpoint for the whole platform, so a shop owner can plug the AI they already use (Claude Code, Claude Desktop, ChatGPT, any MCP client that speaks remote HTTP) into their shop.

- Endpoint: `POST <your Leka address>/api/v1/mcp` — the address is the one you use to open Leka in the browser; the settings page shows the exact URL to copy.
- Transport: Streamable HTTP, **stateless** (one JSON-RPC message per POST, `application/json` reply, no SSE stream, no session). `GET`/`DELETE` answer 405.
- Protocol revisions: `2025-06-18` (latest), `2025-03-26`, `2024-11-05`.
- Code: `src/lib/mcp/server.ts` (endpoint) · `src/lib/mcp/tools.ts` (which tools a key sees) · `src/lib/mcp/protocol.ts` (shared with the accounting endpoint) · `src/lib/mcp/feedback.ts` · `src/lib/mcp/call-log.ts` · `src/lib/mcp/mask.ts`. Test: `scripts/qc-mcp-platform.mts`.

The older accounting-only endpoint `/api/v1/account/mcp` (see `docs/api/ACCOUNT-API.md`) keeps working unchanged.

## 1. Get a key and switch MCP on

1. Leka web › Settings › **API for developers** (`/app/settings/api`) › create a key. A key made there is a *general shop key* (no scope, not bound to one system).
2. In the card **ผู้ช่วย AI ภายนอก (MCP)** press **เปิด MCP** for that key. Needs the permission `api.key.create` (owners have it). Switching MCP off or revoking the key cuts the assistant off at once.
3. Copy the endpoint URL from the same card.

Keys of a single system (accounting, task boards, members, CRM, POS — made on that system's settings page) can be switched on too; they only see their own system's tools.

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
| `X-Leka-System` (alias `X-Shark-System`) | Which system (`AppSystem.id`) a tool should work on when the shop has several of one kind. A key bound to a system must not name another one (403 `system_mismatch`). |
| `Mcp-Client: <name>/<version>` | Lets the call log record which assistant called (the server is stateless, so `clientInfo` from `initialize` is not available on later calls; without the header only `User-Agent` is kept). |

## 3. What a key can do

A key gets **exactly** what the REST gateway `POST /api/v1/ai/tools/<name>` lets the same key call — never more. The endpoint calls the gateway's own gate functions in the gateway's order (`posToolNeedsPosKey` → `generalToolGate` → `toolAllowedForApiKey` → `toolVerdict` with the shop's per-system assistant levels), then narrows further:

- tools of systems the shop has not switched on are not listed and cannot be called (`system_not_enabled`);
- per-system assistant levels apply: **OFF** hides the system, **READ** hides its proposal tools;
- internal team chat (`meeting_*`) and personal-calendar tools act as a person and are refused for every key;
- tools that write at once inside the app (memory, KB auto-save, `support_open_case`) are refused for every key.

`scripts/qc-mcp-platform.mts` proves this by comparing, for a general key, one key per module and a system-bound key, the MCP list against the REST gateway for every tool in the registry.

### Read tools and proposals

- **Read tools** answer at once.
- **Every tool that would change something only creates a proposal.** Nothing changes until a person in the shop confirms it in the Leka app. Proposals land in the chat room **ผู้ช่วยภายนอก (MCP) · <key name>** (one room per key, shared with the accounting endpoint). The tool result says `pendingConfirmation: true`.
- Retrying a write call creates another proposal (same behaviour as the accounting endpoint — there is no JSON-RPC-id idempotency); the person simply rejects the duplicate.

### Tool shape

Each tool has `name` (≤ 64 chars, `[A-Za-z0-9_-]`), `title`, `description`, `inputSchema` and `annotations`, all derived from the registry:

| annotation | rule |
|---|---|
| `readOnlyHint` | true for read tools |
| `destructiveHint` | true only for proposals of irreversible kinds (registry ops of kind `danger`; hand-written tools whose kind is in `DESTRUCTIVE_KINDS` — these need a two-step confirm in the app) |
| `idempotentHint` | true for read tools |
| `openWorldHint` | false (everything stays inside the shop) |

Every `inputSchema` has an extra optional `intent` string: *what the user asked for, in one short sentence, in the user's language, no personal data*. It is stripped before the tool runs and only stored (masked) in the call log, so the Leka team can see what people try to do.

## 4. Smaller tool surfaces: `?skills=` and `?mode=read`

A general key of a shop with many systems sees a long list (see sizes below). The owner can hand an assistant a smaller surface by adding a query to the URL:

- `?skills=booking,chat` — only tools of those skills (`core` = the always-on core tools; skill ids as in `GET /api/v1/ai/skills`, e.g. `booking`, `chat`, `members`, `coupons`, `inventory`, `knowledge`, `account`, `tasks`, `crm`). Unknown ids are ignored.
- `?mode=read` — read tools only.
- Both combine: `?skills=booking&mode=read`.

The filter is enforced on `tools/call` too (`filtered_out`), not only on `tools/list`. The three `leka_*` feedback tools are always present.

Measured list sizes (QC fixture shop with the 13 systems the owner runs live — appointments/queue, members, points, rewards, coupons, customer chat, team chat, accounting, task boards, CRM, knowledge base, stock; token estimate = ASCII/4 + other/1.5 over the JSON):

| key | tools listed | ≈ tokens of `tools/list` |
|---|---|---|
| general shop key, 13 live systems (incl. the 3 `leka_*` tools) | 72 | 18.5k |
| general key `?skills=booking,chat` | 38 | 9.2k |
| general key `?mode=read` | 39 | 8.3k |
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
| `leka_case_status` `{ caseNumber }` | stage and latest team reply of a case this shop sent through MCP (other shops' numbers: not found) |

These are the only tools that write immediately. Guard rails: per key 3 per minute and 20 per day; summary ≤ 200 and details ≤ 2000 characters; phone numbers, e-mails and long digit runs are masked before storing; the same summary from the same key within 24 h returns the existing case number; the text is stored as data and marked as written by an external assistant. Cases are opened through the existing AI-opened-case path (`openCaseFromAi`, opener `ai-assistant`) with `source = "MCP"`; the Leka team sees them in backoffice › Cases (channel label "ผู้ช่วย AI ภายนอก (MCP)"); the team's reply goes back to the key's chat room and is pushed to the shop owners.

**Automatic problem capture.** When a tool throws an internal error (a raw database/network/code error — not a permission refusal, validation error or business rule, which are Thai messages written by us), the endpoint opens **one** case per (tool, error signature, day) for the whole platform and returns `internal_error` with *"ระบบขัดข้อง บันทึกเป็นเรื่อง #N แล้ว"*. The case id is a hash of tool + signature + day, so the second failure (any shop) finds the same case. The case belongs to the first shop that hit the error (support cases are always owned by a shop and readable by its owner), so other shops get a reference code `ERR-xxxxxxxx` instead of a case number and none of their data is put into another shop's case. How often and in how many shops it happened is counted from the call log (`McpCallLog.signature`).

## 6. Errors

- Transport/auth: JSON-RPC `error` with HTTP status — 401 (missing/invalid/revoked/expired key, `WWW-Authenticate: Bearer`), 403 (`mcp_not_enabled`, `system_mismatch`), 429 (`rate_limited`, with `Retry-After`), 400 (unsupported `MCP-Protocol-Version`), -32601 unknown method, -32602 unknown tool.
- Tool results: `isError: true`, a Thai message plus `(code: …)` in the text and `structuredContent.error.code`: `not_allowed`, `scope_missing`, `key_not_general`, `pos_scope_required`, `system_not_enabled`, `filtered_out`, `invalid_arguments`, `tool_error` (the tool's own refusal), `internal_error`, `feedback_rate_limited`, `feedback_daily_cap`, `case_not_found`.

## 7. Limits

60 requests per minute per key — the same per-key bucket as the rest of `/api/v1/*` and `/api/v1/ai/*` (every MCP request counts, including `tools/list`). Feedback tools have their own caps (above).

## 8. What is logged (privacy)

Every `tools/call`, including refused ones, writes one row to `McpCallLog`: shop, key id and key name, endpoint, tool, read/write, ok, error code, latency, proposal id, case id, error/summary signature, `User-Agent`, optional `Mcp-Client` name/version, `intent` (masked, ≤ 300 chars) and the arguments **after masking** (e-mails, phone numbers, digit runs of 9+ such as ID or bank numbers are masked; values of fields whose name looks personal — phone, email, tax id, name, address, birthday, note … — are replaced by `[ปิดบัง]`; capped at ~2 KB). Logging never fails or slows the call (errors are swallowed). Only `/api/v1/mcp` writes this log; the accounting endpoint `/api/v1/account/mcp` is not logged yet. Retention: no clean-up job yet — to be decided before general release.

## 9. Not yet (phase 2)

- **OAuth sign-in.** claude.ai / Claude Desktop "custom connectors", ChatGPT connectors and directory listings need OAuth 2.1 authorization instead of a pasted API key. Until then use clients that accept a header.
- Resources, prompts, sampling, server-to-client notifications, sessions.
- Call-log retention job and an owner-facing view of the log.
