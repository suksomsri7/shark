# Leka MCP — connect your own AI assistant (phase 1: API keys · phase 2: OAuth sign-in)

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
- **Every tool that would change something only creates a proposal.** Nothing changes until a person in the shop confirms it. Proposals are stored in a conversation owned by the key (title **ผู้ช่วยภายนอก (MCP) · <key name>**, one per key, shared with the accounting endpoint; conversation id `k~<keyId>~…`). That conversation is not listed as a room anywhere today — owners reach the proposals in the Leka mobile app, described next.
- **Where to confirm:** in the **Leka mobile app** (แอปเลขา), in **Approvals** (Thai: **รออนุมัติ** — กล่องรออนุมัติ). Each item is labelled *"จากผู้ช่วยภายนอก · <key name>"* (English app: *"From an external assistant · <key name>"*); long text must be opened and read in full before it can be approved; approving goes through `executeProposal` with all its gates. Do not send users to a web page to confirm: in production an ordinary browser cannot open `/app/*`. (Where `/app` is available — the app's own WebView, or outside production — the assistant panel shows the same cards.) Who sees them = the mobile inbox rule (`canConfirmerSeeConversation`): rooms of API keys are visible to the shop's **owners** (role OWNER) only.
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
- **No `Authorization` header**: the 401 carries `WWW-Authenticate: Bearer realm="leka", resource_metadata="<origin>/.well-known/oauth-protected-resource/api/v1/mcp", scope="leka:read leka:propose"` — OAuth-capable clients (claude.ai, Claude Code) start the sign-in of §9 from there. A client that meant to use an API key but forgot the header will therefore offer to sign in instead of saying "missing key".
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

## 9. OAuth sign-in (phase 2) — a person connects Claude without a key

A **person** of the shop (not the shop's key) can connect claude.ai (web, desktop, mobile), Claude Code, ChatGPT or any MCP client that does OAuth: they paste the endpoint URL, sign in to Leka, pick a shop and press **อนุญาต**. The assistant then acts **as that person, with that person's permissions in that shop — never more**. Code: `src/lib/oauth/*` (config, clients, authorize, token-endpoint, tokens, grants, metadata, redirect, return-to), consent page `src/app/oauth/authorize/*`, MCP side `src/lib/mcp/server.ts` (`handleOAuthRpc`) + `src/lib/mcp/tools.ts` (`personSurfaceVerdict`). Test: `scripts/qc-mcp-oauth.mts`.

Specs followed: MCP Authorization 2025-11-25 (and the 2025-06-18 rules it keeps), OAuth 2.1 (draft-ietf-oauth-v2-1-13), RFC 8414, RFC 9728, RFC 8707, RFC 7591, RFC 7636 (S256 only), RFC 7009, RFC 9207 (`iss` in the redirect), RFC 8252 (loopback redirects), draft-ietf-oauth-client-id-metadata-document (CIMD), and Claude's connector auth notes (claude.com/docs/connectors/building/authentication).

### How a person connects

- **claude.ai / Claude Desktop / Claude mobile**: Settings › Connectors › Add › **Add custom connector**, paste `<origin>/api/v1/mcp` (shown in the MCP card on `/app/settings/api`), leave the OAuth fields empty, press **Connect**, sign in, choose the shop, **อนุญาต**.
- **Claude Code**: `claude mcp add --transport http leka <origin>/api/v1/mcp`, then `/mcp` to sign in. Claude Code identifies itself with its CIMD `https://claude.ai/oauth/claude-code-client-metadata` and a loopback redirect on a random port.
- **ChatGPT and others**: register through DCR (or CIMD) with their own https redirect.
- On the consent page the person also chooses **which systems** the app may use (see *The consent page*); changing the choice later = disconnect and connect again.

Who may connect: any **accepted member** of the shop who may use the in-app assistant (`ai.chat.send` — owners and managers always; staff when granted), in a shop that is not suspended. Checked when they press อนุญาต, at every token exchange/refresh, and on **every** MCP request. There is no separate shop-level on/off switch yet (follow-up); an owner controls it through the `ai.chat.send` permission and can disconnect anyone's connection.

### Endpoints (all on the canonical origin)

| | |
|---|---|
| `GET /.well-known/oauth-protected-resource/api/v1/mcp` (and `/.well-known/oauth-protected-resource`) | RFC 9728 metadata: `resource = <origin>/api/v1/mcp`, `authorization_servers = [<origin>]`, `scopes_supported`, `bearer_methods_supported: ["header"]` |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 metadata: issuer, endpoints below, `code_challenge_methods_supported: ["S256"]`, `token_endpoint_auth_methods_supported: ["none"]`, `client_id_metadata_document_supported: true`, `authorization_response_iss_parameter_supported: true`, grant types `authorization_code` + `refresh_token` |
| `GET /oauth/authorize` | consent page (a page, not an API) |
| `POST /api/oauth/token` | `application/x-www-form-urlencoded` (JSON also accepted); `authorization_code` and `refresh_token` only |
| `POST /api/oauth/register` | RFC 7591 DCR, `application/json` |
| `POST /api/oauth/revoke` | RFC 7009 |

`/.well-known/openid-configuration` is **not** served: Leka is not an OpenID Provider (no id_token, userinfo or JWKS); MCP clients try RFC 8414 first and Claude only needs it. Metadata, token, register and revoke answer CORS `Access-Control-Allow-Origin: *` without credentials (they never read cookies — the secret material is in the request body — so browser-based MCP clients such as the MCP Inspector, which registers and exchanges codes from the browser, work and no CSRF surface is added; registration abuse from many browsers is contained by the adaptive per-IP limits below rather than by dropping CORS); token/register/revoke responses are `Cache-Control: no-store`. The MCP endpoint itself keeps phase 1's behaviour (no CORS).

### Scopes, lifetimes, tokens

- Scopes: `leka:read` (read tools only) and `leka:propose` (also tools that create proposals; implies read). Unknown scopes (e.g. `openid`, `offline_access`) are ignored; asking for none = both, and the person can still tick **อ่านอย่างเดียว** (read only) on the consent page. The granted scope is returned in the token response. A refresh may narrow the scope but not widen it (`invalid_scope`).
- Authorization code: `leka_ac_…`, 256 random bits, valid **3 minutes**, **single use** (atomic claim), bound to client, exact `redirect_uri`, PKCE challenge, resource, user, shop and scope. Exchanging a used code is treated as a leak: the connection created from it is revoked.
- Access token `leka_at_…` (256 bits), **1 hour**. Refresh token `leka_rt_…` (256 bits), **60 days**, rotated on every use (new expiry each time), but never beyond the connection's **absolute maximum age of 365 days** from the moment the person pressed อนุญาต — after that every token is refused, the connection is revoked (`max_age`) and the person must approve again.
- Rotated refresh token presented again: by the **same client within 30 seconds** of its rotation → `invalid_grant` only (no tokens issued, connection kept: this is the client's own parallel request, which already received the new pair); later, or by **another client** → treated as a leak, the **whole connection** (all its tokens) is revoked.
- Code exchange is one database transaction (claim the code, create the connection, link it to the code, issue tokens): a replay always finds the connection and revokes it; a failure leaves nothing behind. A wrong `code_verifier`/`redirect_uri`/`resource` burns the code.
- At most **20 active connections per person per shop**: a new one beyond that revokes the person's least recently used connection in that shop (`revokeReason: cap`, audited) instead of refusing (the person has just approved). Tokens expired for more than 7 days are deleted opportunistically at code exchange.
- Only SHA-256 hashes of codes and tokens are stored; lookups are by hash and re-compared in constant time; PKCE is compared in constant time. No token, code, verifier or secret is ever written to `McpCallLog`, `AuditLog`, case bodies or server logs.
- Token audience: tokens are issued for exactly `<origin>/api/v1/mcp` (RFC 8707). The MCP endpoint rejects a token whose resource is not the current canonical resource. `resource` may be omitted in the authorization request — it then defaults to the canonical resource (this server has exactly one audience); a foreign value is `invalid_target`. In the token request it is optional but must match if sent. A pasted URL with `?skills=`/`?mode=` or upper-case host or a trailing `/` is accepted as a resource and normalised to the canonical one (the filters still apply per request).

### Clients: DCR and CIMD

- All clients are **public** (`token_endpoint_auth_method: none`); PKCE S256 is mandatory for everyone. A DCR request asking for `client_secret_*` gets `none` back (RFC 7591 lets the server change requested values); `grant_types` other than `authorization_code`/`refresh_token` and `response_types` other than `code` are refused.
- DCR: `client_id = lkc_…`. Limits: 20 per minute and 500 per day per IP (Postgres buckets, fail-open like the rest of `checkRateLimitDb`). The per-IP numbers are deliberately not tiny: hosted assistants (ChatGPT) register from their providers' shared egress IPs on behalf of every user. There is **no hard platform-wide cap** (a third party could exhaust it for everybody): when more than 2,000 registrations happened today, every IP is additionally limited to **2 per minute and 20 per day** and an ops warning is logged — a fresh IP can always still register. DCR clients never used for 7 days are deleted (opportunistically when someone registers).
- Other limits: token endpoint 300/minute per IP (checked first); per client 60/minute (DCR) or 1,200/minute (CIMD — one CIMD such as Claude Code's is shared by all its users), **counted only for plausible attempts** — the client exists and the presented code/refresh token exists for that client — so junk naming the shared Claude Code client id cannot rate-limit its real users, and no bucket row is ever keyed by an unvalidated string; revoke 120/minute per IP; the consent page 60/minute per IP; CIMD document fetches 30/minute and 300/day per IP; unknown `leka_at_` tokens at the MCP endpoint 120/minute per IP (then `429`; real tokens from the same IP are not affected). Over a limit: `429` with `Retry-After` (`slow_down` on the token endpoint).
- CIMD: `client_id` is an https URL with a path (no fragment, userinfo, dot segments or non-443 port). The document is fetched through the platform's SSRF-safe outbound fetcher (`src/lib/webhooks/service.ts`: DNS resolved and every address checked against private/loopback/link-local/ULA ranges, connection pinned to the checked IP, **no redirects followed**, 5 s timeout, 16 KB cap). It must be JSON with `client_id` **exactly equal** to its URL, valid `redirect_uris`, no `client_secret`, and `token_endpoint_auth_method` absent or `none`. Cached per `Cache-Control: max-age`, clamped to 5 minutes – 24 hours. The row is stored when fetched (the consent submit re-validates against the cached copy without fetching again) and swept once its cache has expired if it never issued a code.

### Redirect URIs

- Registration: `https://…` or `http://` on a loopback host (`127.x.x.x`, `[::1]`, `localhost`) only; no fragment, no userinfo. Custom schemes are refused (MCP: "localhost or https").
- Matching: exact string match, except loopback `http` redirects where the **port is ignored** (RFC 8252 §7.3); scheme, host name (`127.0.0.1` ≠ `localhost`), path and query must still match. Hosted Claude uses `https://claude.ai/api/mcp/auth_callback` (`https://claude.com/api/mcp/auth_callback` works the same way when registered).
- An unknown client or a `redirect_uri` that does not match is shown as an error **on the page**; Leka never redirects to it.
- Other errors (`response_type` ≠ `code` → `unsupported_response_type`; missing PKCE or method ≠ `S256` → `invalid_request`; foreign `resource` → `invalid_target`; `prompt=none` → `consent_required`) go back to the validated redirect with `error`, `error_description`, `state` and `iss` **automatically only for a known client** (below). For any other client — anyone can register a DCR client whose redirect is their own site — the error is shown on the page with the redirect host as plain text and a **กลับไปที่แอป** button the person must click (same error redirect). Without this the authorize URL would be an unauthenticated open redirector. **ไม่อนุญาต** pressed by the person → `access_denied` always goes back.
- **Known clients** are decided by the exact callback (scheme + host + path; no query, fragment, port or userinfo; the raw string must equal its parsed form, so `\`, trailing dots, IDN look-alikes, upper case or `%`-tricks never match), taken from the vendors' documentation: Claude `https://claude.ai/api/mcp/auth_callback` and `https://claude.com/api/mcp/auth_callback` (Anthropic help centre, custom connectors); ChatGPT `https://chatgpt.com/connector_platform_oauth_redirect` and `https://chatgpt.com/connector/oauth/{callback_id}` (OpenAI Apps SDK auth docs, checked 20 Dec 2026). A client with several redirect URIs is known only if **all** of them are known callbacks. Loopback: only Claude Code's own CIMD `https://claude.ai/oauth/claude-code-client-metadata`. `chat.openai.com` and other hosts are no longer trusted by host.

### The consent page

- Requires a signed-in Leka user. If not signed in, `/api/oauth/login` stores the **whole** authorize URL (path must be `/oauth/authorize?…`, re-checked when used — no open redirect) in a 15-minute httpOnly cookie and sends the person to `/login`; after OTP, magic link (same browser) or Google/LINE/Facebook sign-in they return to the same request.
- Shows the app name, **the redirect host in bold**, for a known client *"แอปนี้คือ Claude ของ Anthropic (ระบบยืนยันจากที่อยู่เรียกกลับ)"*, for any other client a red box ("the name is self-chosen, results go to <host>"), an extra warning when the name looks like a known app but the client is not known, and a note for loopback redirects ("a program on this computer"). Then the shop picker (default = active shop; shops where the person may not use the assistant are listed disabled with the reason), **ให้แอปนี้เข้าถึงระบบไหนบ้าง** (below), what the app can do in plain Thai (including: reports to the Leka team work even read-only; a connection lasts at most one year), the **อ่านอย่างเดียว** checkbox, then — for **every** client, known or not — a boxed sentence right above the buttons: *only allow if you yourself just pressed connect in that app; if someone sent you this link, press ไม่อนุญาต*, and **อนุญาต / ไม่อนุญาต**.
- **Systems per connection** (`src/lib/oauth/skill-choice.ts`): one checkbox per skill group the person can actually use in the selected shop (systems the shop runs, with at least one tool this person passes through `personSurfaceVerdict`), each with a one-line Thai description and its number of tools; accounting is one expandable group with a parent checkbox and one checkbox per accounting area. The page shows the running total of tools and estimated tokens (from the server's own numbers, which equal the real `tools/list`), and a soft warning above 150 tools. Default: every system except accounting and HR; if that is still above ~120 tools, the largest systems are left unticked one by one until it fits. Changing the shop reloads the list from the server. The choice is stored on the connection (`McpOAuthGrant.skills`) after the server intersects it with what the person can use **at the time of the click** (tampered values add nothing; `alsoLoads` is expanded, e.g. an accounting area brings the accounting base); it is enforced in `personSurfaceVerdict` for both `tools/list` and `tools/call` (`not_in_connection`). Core tools and `leka_*` are always available; `?skills=` can only narrow further. Connections made before this change have `skills = null` (no extra limit).
- **HR topics are opt-in** (`src/lib/modules/hr/api/consent.ts`): the HR skills (`hr`, `hr_time`, `hr_payroll`, `hr_settings`, `hr_self`) are shown in their own box, never ticked in advance (also not when the form sends no choice), each with a Thai and an English line that says what the app will be able to read, under a notice that the data leaves Lekha and goes to that app. Ticking one stores the skill id **and** the marker `hr:consent-1` in `McpOAuthGrant.skills`. A connection without the marker — made before the choice existed (`skills = null`) or before this page (where `hr` was ticked by default) — gets **no HR tool at all** until the person connects again. No skill is pulled in by another one (`hr_self` does not bring `hr`).
- **Session swap**: the form carries the id of the account shown on the page; if the signed-in account differs when the button is pressed, no code is issued and the person is asked to reload the page.
- Every new connection needs the click: the page (GET) never issues a code; the decision is a server action (Next's Origin check = CSRF protection) that re-validates the whole request from scratch. The page cannot be framed (`Content-Security-Policy: frame-ancestors 'none'` + `X-Frame-Options: DENY`) and is `Cache-Control: no-store`.

### What the connected assistant can do

- **Actor**: on every request the token is resolved to its connection, then the person's **current** membership is loaded (`resolveAccessToken` in `src/lib/oauth/grants.ts`) and turned into the same `member` actor the in-app assistant uses (`aiMemberActor`). Removed from the shop → 401 `invalid_token`; lost `ai.chat.send` → 403; shop suspended → 403; connection revoked or token expired → 401 with `WWW-Authenticate: Bearer error="invalid_token", resource_metadata=…`. The shop comes only from the connection row — a token for shop A can never act in shop B, even for a person who belongs to both.
- **Tools** = what the in-app assistant panel would offer **this person in this shop** (secretary-room surface): core tools + tools of the skills of the systems the shop runs, filtered by the same `toolVerdict(actor, name, { access })` as `service.sendMessage`/`toolsOfferedTo` (membership permissions, branch scope, the shop's per-system assistant levels) and re-checked inside `runTool` and the tools themselves. So person-only tools (internal team chat `meeting_*`, the personal calendar `calendar_list`/`calendar_agenda`) and module tools (accounting, members, CRM, task boards, POS) appear exactly when the person may use them in the app. Then MCP removes: `MCP_EXCLUDED_TOOLS` (in-app chat helpers); **every tool that writes immediately** (`HAND_TOOL_ACCESS[*].writesNow`: `remember_fact`, `forget_fact`, `kb_auto_save`, `support_open_case`, `calendar_add`, `calendar_update`, `calendar_cancel` → `not_for_mcp`); with `leka:read`, every write/proposal tool (`insufficient_scope`, returned as a tool error rather than an HTTP 403 step-up challenge, because the person chose read-only deliberately); and the URL filters `?skills=`/`?mode=read`. The three `leka_*` feedback tools are always there and remain the only immediate writers.
- **Proposals** are created in a conversation **owned by the person** (`u~<userId>~…`, title *"ผู้ช่วยภายนอก · <app name>"*, one per connection, remembered on the connection). Because it is the person's own room, `listPendingProposals`, `executeProposal`, `confirmProposalAction` and the mobile inbox apply their existing gates unchanged: **only that person** sees and confirms them (the shop owner does not see another member's room — the same as the in-app assistant). The person confirms them in the Leka mobile app, in **Approvals** (Thai: **รออนุมัติ**), where they are labelled *"จากผู้ช่วยภายนอก · <app name>"* (`origin` in the API). The conversation itself is view-only: chat sends into it are refused (409 `system_room`). Confirmation is always a human action inside Leka.
- **HR tools** (`src/lib/modules/hr/api/caller.ts`, one function for every kind of caller): the viewer is the connected person's own membership, never the owner. Pay and private staff matters may be **read** by a connection that holds the matching HR skill (it is that person's own channel to their own app; each pay read is audited with `viaGrantId`), never when the call is placed in a room other people can read. A **write** returns only the head of the card (what · whom) to the app; the person reads the whole card in the Lekha app. The proposal payload records `requestedByUserId` and `viaGrantId`. The skill and the read-only flag are checked at the MCP door and again inside the HR code from the connection row.
- Accounting proposals carry `_fence.external = { channel: "mcp", grantId, clientName }` (not a fake key), so the accounting audit trail reads *"ผ่านผู้ช่วยภายนอก <app name>"*; the accounting connections page lists only proposals from **API-key rooms** (`k~…`), never another member's private room.
- `X-Leka-System` is ignored for OAuth calls (the in-app panel does not lock a system either). Rate limit: 60 requests per minute per connection (in-process, exactly like keys — `authenticateApiRequest` also uses the in-process limiter; both should move to the Postgres limiter together). Feedback tools are available to read-only connections too (disclosed on the consent page). Feedback caps: 3/minute and 20/day **per connection**, **10/day per person** (all their connections in the shop), 40/day per shop (all keys and connections together); `leka_case_status` finds only cases opened through the same connection; the team's reply goes to the person's room. Automatic internal-error cases opened from an OAuth call do not include the caller's `intent` (the shop owner can read those cases); it stays in `McpCallLog`.
- If the connection's room was deleted, the next write creates a new room for the person and the connection remembers it.

### Connections and revocation

- **`/oauth/connections`** (outside `/app`, so it opens in an ordinary browser in production, where `/app/*` is reserved for the SHARK HUB app WebView): every shop of the signed-in account, with the same list and the same disconnect action. Linked from the consent page. Not signed in → login → back to this page. Cannot be framed, `no-store`.
- `/app/settings/api` › **แอปที่เชื่อมไว้** (inside the app WebView, or any browser outside production): everyone sees their own connections in the current shop (app, redirect host, read-only or not, **which systems**, connected at, last used) and can **ตัดการเชื่อม** each; **owners** see all connections of the shop (with the person's name) and can disconnect any. Disconnecting revokes the connection and all its tokens at once (next request 401). The same card has the "เชื่อมกับ Claude" how-to with the URL to paste.
- Membership removal (`revokeStaffAccess`, HR offboarding that revokes app access), losing `ai.chat.send` through `updateStaffAccess`, and account deletion revoke the person's connections (in that shop / everywhere) with an audit row — a re-invited member must approve again. (There is no "sign out of all devices" feature to hook yet.)
- A client can revoke with RFC 7009: revoking a refresh token ends the connection; revoking an access token kills that token only.
- `AuditLog`: `mcp.oauth.connect` (connection created at code exchange) and `mcp.oauth.revoke` (disconnected from the settings page). Revocations by the system are on the connection row (`revokeReason`: `refresh_reuse`, `code_reuse`, `client_revoke`, `user`, `owner`, `max_age`, `cap`, `membership_removed`, `ai_permission_removed`, `account_deleted`; the last four are also audited as `mcp.oauth.revoke` with `after.reason`).

### What is logged

`McpCallLog` rows of OAuth calls have `apiKeyId = null`, `oauthGrantId`, `oauthClientId`, `userId`, and `keyName` = the app name; everything else (masking, which calls are logged, 401 not logged) is as in §8. HR tools that touch pay or private staff matters (and every `hr_me_*` tool) store neither arguments nor `intent`, for keys and connections alike. A 401/403 from token resolution is not logged (the connection is not trusted yet).

### Canonical origin and moving the domain

Issuer, resource identifier and every metadata URL come from **one configured origin**, never from the request's `Host`/`X-Forwarded-Host` (`publicOrigin()` trusts forwarded headers, so it is not used here): env `LEKA_OAUTH_ORIGIN` if set, else `APP_URL`. It must be `https`, or `http` on a loopback host for local development/QC; on `APP_ENV=production` it must be public https. If it is not valid, OAuth is switched off: metadata answer 503, the 401 of the MCP endpoint has no `resource_metadata`, the consent page says so, and the card hides the how-to. **Before enabling in production, check that `APP_URL` on Vercel is `https://shark.in.th`** (an older note in `src/lib/core/origin.ts` says it once pointed at a dead domain) or set `LEKA_OAUTH_ORIGIN=https://shark.in.th`.

Moving the domain (planned `leka.plus`) changes the issuer and the resource. Tokens are bound to the old resource and will be refused (401), and clients have cached the old metadata, so **every person must reconnect** unless a transition is prepared. To make a transition: (1) keep serving the old domain (the same deployment answering on both hosts); (2) keep `LEKA_OAUTH_ORIGIN` = the old origin until people have moved, so existing tokens keep working while new connections made with the new URL fail the audience check — therefore (3) a code change is needed to accept a **list** of resources (old and new) and to publish metadata per host (issuer must equal the host the client used for discovery); then (4) switch `LEKA_OAUTH_ORIGIN` to the new origin, and after the refresh-token lifetime (60 days) drop the old one. Without that change, switching the variable is a clean cut: everybody reconnects once.

## 10. Not yet

- Resources, prompts, sampling, server-to-client notifications, sessions.
- Shop-level switch "allow people in this shop to connect external assistants" (today: the `ai.chat.send` permission).
- Showing the `origin` label of OAuth proposals in the mobile app's inbox (the API sends `origin: { kind: "external_app", label, name }`, the same shape as key rooms' `external_key` on the mobile branch).
- Editing the systems of an existing connection (today: disconnect and connect again).
- MCP protocol `2026-07-28` (stateless, `server/discover`); supported: `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`.
- Call-log retention job and an owner-facing view of the log.
