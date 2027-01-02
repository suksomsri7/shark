# Lekaa Task Board API

Machine readable contract: `/api/v1/kanban/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `https://shark.in.th/api/v1/kanban` - contract version 1.0.0 - 139 operations.
Generated from the operation registry by `scripts/gen-kanban-api-docs.mts`. Do not edit by hand: run the script.

## Who this is for

- **AI agents** running a shop's task boards on behalf of its owner. Read the Conventions and the Error codes table first: every failure has a stable `code` to branch on, and `message_th` is already worded for a Thai shop owner, so it can be shown as is.
- **Developers** wiring another system into the boards (a helpdesk, a form, an n8n flow, a nightly report). Everything in this document is generated from the same registry the live API dispatches from, so nothing here can drift from the running code.

## Authentication and scopes

Send `Authorization: Bearer <api key>`. Keys are created by the shop owner in the task board settings (Task boards > Settings > API); the raw key is shown once.

A key carries a list of scopes. Scopes are the same permission keys the human roles use, so a key can never do more than a person could. Bundles are ready made sets; the owner can still tick single scopes on top.

| Bundle | What it can do | Scopes |
| --- | --- | --- |
| `kanban-read` | Read every board of the bound task board system: boards, columns, cards, comments and attachments. No writes at all. | `kanban.board.read` |
| `kanban-edit` | Everything in kanban-read plus creating and editing boards, columns, cards, labels, comments and attachments. Acts as EDITOR on every board. | `kanban.board.read` `kanban.board.create` `kanban.board.rename` `kanban.column.create` `kanban.card.create` `kanban.card.update` `kanban.card.move` `kanban.card.delete` `kanban.card.comment` `kanban.card.attach` `kanban.label.manage` |
| `kanban-admin` | Everything in kanban-edit plus board members, archiving boards and columns, templates and automation. Acts as ADMIN on every board. | `kanban.board.read` `kanban.board.create` `kanban.board.rename` `kanban.column.create` `kanban.card.create` `kanban.card.update` `kanban.card.move` `kanban.card.delete` `kanban.card.comment` `kanban.card.attach` `kanban.label.manage` `kanban.board.delete` `kanban.board.member.manage` `kanban.column.delete` `kanban.template.manage` `kanban.automation.manage` `kanban.report.view` |

### The key's board role

A key has no board membership: nobody invites it to a board. Its role on **every** board of the system it is bound to is derived from its scopes instead:

| Holds | Board role | Means |
| --- | --- | --- |
| `kanban.board.member.manage` | `ADMIN` | Everything, including members, WIP limits, the done column flag and `force` moves. |
| any write scope (cards, columns, labels, comments, attachments, board creation) | `EDITOR` | Create and change content on every board, but not membership. |
| read scopes only | `VIEWER` | Read only. |

`GET /ping` tells you which one you got, so an integration can check it once at startup instead of guessing from a 403.

A key also **sees every board of the system it is bound to, including private ones**: the shop owner issued the key and chose its scopes, exactly like an automation of their own. **Who belongs to a board is the exception**: the member operations, the access preview and changes to the visibility or branch of a board answer 404 unless the person who created the key can open that board themselves at that moment. Staff are identified by user id and display name only. A board of another shop, or of another task board system, answers 404 - never 403.

A key is normally bound to one task board system. If it is not, every call must carry `X-Shark-System: <AppSystem id>`. Calls that need a scope the key lacks fail with 403 `scope_missing` and the missing scope in `hint`.

## Conventions

These are the rules of the module, copied verbatim from the contract description in `/api/v1/kanban/openapi.json`:

REST API for the Lekaa task board module (Kanban). One API key works inside one task board system (AppSystem of type KANBAN) and sees every board of that system.

Conventions that apply to every operation:
1. Authentication is `Authorization: Bearer <api key>`. The key carries its own scopes; an operation returns 403 `scope_missing` when the key lacks the scope listed as `x-shark-scope`.
2. The board role of a key comes from its scopes, not from board membership: a key holding `kanban.board.member.manage` acts as ADMIN on every board, a key holding any write scope acts as EDITOR, a read-only key acts as VIEWER. Member data is the exception: who belongs to a board, and who can see it, can only be read or changed while the person who created the key can open that board themselves (a key with no recorded creator: boards open to the whole shop only). Staff are returned as a user id and a display name; there is no e-mail or phone field, and a name that contains an e-mail address or a phone number is replaced by a placeholder. Text people type themselves (card titles, descriptions, comments, files) is returned as typed.
3. `X-Shark-System` selects the task board system and is only needed when the key is not bound to one; if the key is bound and the header disagrees, the call fails with 403 `system_mismatch`.
4. Timestamps are ISO-8601 strings in UTC (`dueAt`, `createdAt`, `completedAt`). A due date with no time means the end of that Thai calendar day as stored by the app.
5. Card and column order is a fractional index string in `position`. Never compute it yourself: move a card or a column by naming its neighbours (`beforeCardId` / `afterCardId`), and the server returns the new `position`.
6. Every write (POST, PATCH, PUT, DELETE) requires an `Idempotency-Key` header. Retrying with the same key and the same body replays the stored response with header `Idempotent-Replayed: true`; the same key with a different body fails with 409 `idempotency_conflict`.
7. Operations marked `x-shark-kind: danger` are hard to undo (archiving a board, a column or a card, removing a member). They additionally require `confirm: true` (a real boolean) and a `reason` of at least 5 characters in the body; the reason is stored in the audit log.
8. Success is `{ data, page?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - see the `Error` schema for every code. `requestId` is also returned in the `X-Request-Id` header; quote it when reporting a problem.
9. A board the key cannot see answers 404 `not_found`, never 403 - the API never confirms that a private board exists.
10. Rate limits are per key and per class: 300 reads and 60 writes per minute. A 429 response carries `Retry-After`; successful responses carry `X-RateLimit-Remaining`.
11. Some list operations can also render CSV: send `Accept: text/csv` and, when the operation lists `text/csv` under its 200 response, you get `text/csv; charset=utf-8` with a UTF-8 BOM and `Content-Disposition: attachment` instead of the JSON envelope. Every cell is safe against spreadsheet formula injection.
12. Outgoing webhooks. The shop can subscribe an endpoint to any of these events: `kanban.card.created`, `kanban.card.moved`, `kanban.card.assigned`, `kanban.card.completed`, `kanban.card.due_soon`, `kanban.card.overdue`, `kanban.checklist.completed`, `kanban.comment.added`, `kanban.card.archived`. Each delivery is `POST` with `X-Shark-Event`, a body of `{ id, type, payload, sentAt }` and header `X-Shark-Signature` = HMAC-SHA256 of the raw body with the endpoint secret, lowercase hex. Delivery is at least once (5 retries), so handlers must be idempotent. `id` (also sent as header `X-Shark-Event-Id`) is the event id and stays the same on every retry of that event - use it to drop duplicates. Redirects (3xx) are not followed and count as a failed delivery: register the final URL. Full list with one example body per event: docs/api/KANBAN-API.md, section Webhooks.

### Shapes of a reply

- **Lists are plain arrays.** There is no `page` / `pageSize` pagination anywhere in this module: `GET /boards`, `GET /boards/{id}/cards`, `GET /boards/{id}/columns`, `GET /boards/{id}/labels`, `GET /cards/{id}/comments` and `GET /cards/{id}/attachments` return the whole set in `data`.
- **`GET /search` is cursor based.** `data` is the array of cards; the reply adds `total` and `nextCursor` next to `data` at the top level. Ask for the next page by sending `cursor=<nextCursor>`; `nextCursor: null` means you have everything. `take` (1-100, default 20) sets the page size.
- **Activity lists carry their own cursor.** `GET /boards/{id}/activity` and `GET /cards/{id}/activity` answer `{ items, nextCursor }` inside `data`.
- **No `Date` objects and no shop ids leak out.** Timestamps are ISO-8601 UTC strings or `null`; `tenantId` and `systemId` are never echoed back - the key already knows where it is.
- **CSV.** 3 operations render CSV when asked with `Accept: text/csv`: `GET /boards/{id}/export`, `GET /boards/{id}/cards`, `GET /reports/export`. The file is UTF-8 with a BOM and comes back as an attachment instead of the JSON envelope.

## Error codes

Branch on `error.code`, never on the message text. The list is shared by every SHARK REST module, so a few codes below can only come from another module; they are marked as such.

| Code | HTTP | Meaning | What to do |
| --- | --- | --- | --- |
| `unauthorized` | 401 | No `Authorization: Bearer` header, or the key is unknown or revoked. | Check the header spelling and that the key was not revoked in the task board settings. |
| `key_expired` | 401 | The key was valid but its expiry date has passed. | Rotate the key in the task board settings; the old key stops working immediately. |
| `system_required` | 400 | The key is not bound to one task board system and no `X-Shark-System` header was sent. | Send `X-Shark-System: <AppSystem id>`, or use a key that is bound to a single system. |
| `system_mismatch` | 403 | `X-Shark-System` points at a different system than the key is bound to, or at a system that is not a task board of this shop. | Drop the header, or send the id the key is bound to. |
| `scope_missing` | 403 | The key does not hold the scope this operation needs. | Read `hint` for the exact scope name, then add it to the key (or pick a wider bundle) and retry. |
| `invalid_json` | 400 | The request body is not parseable JSON. | Send valid JSON and `Content-Type: application/json`. |
| `validation` | 422 | The payload did not match the schema. `details[]` lists every offending field. | Fix the fields in `details[]`. Unknown fields are rejected on purpose, so check spelling too. |
| `idempotency_required` | 400 | A write was sent without the `Idempotency-Key` header. | Generate one key per logical attempt (a UUID is fine) and send it. |
| `idempotency_conflict` | 409 | The same `Idempotency-Key` was reused with a different body. | Use a fresh key for a different request; reuse the old key only to retry the identical one. |
| `idempotency_in_progress` | 409 | A request with this key is still running. | Wait a moment and retry with the same key; you will get the original response. |
| `confirm_required` | 409 | A danger operation was called without `confirm: true`. | Ask a human first, then resend with `confirm: true` and a `reason`. |
| `customer_session_required` | 401 | The operation belongs to the customer themself (the member self-service lane) and needs a customer session, not a shop API key. | Nothing an API key can do here: no scope opens this lane. Use the shop-facing operation instead. |
| `customer_scope` | 403 | A customer session (member self-service) called an operation that belongs to the shop. Member module only. | Nothing to do here; a shop API key never gets this code. |
| `not_found` | 404 | No such operation, or the board, column, card, label, checklist, comment or attachment does not exist inside this task board system. A board the key may not see answers this too, never 403. | Check the path against this document, and that the id belongs to the same system the key is bound to. |
| `method_not_allowed` | 405 | The path exists but not with this HTTP method. The `Allow` header lists what works. | Use one of the methods in `Allow`. |
| `rate_limited` | 429 | Too many calls for this key: 300 reads or 60 writes per minute. | Wait `Retry-After` seconds and retry; watch `X-RateLimit-Remaining` to slow down before you hit it. |
| `period_locked` | 409 | Accounting specific (a closed accounting period). The task board module never returns this code. | Nothing to do here; it cannot happen on a task board endpoint. |
| `state_conflict` | 409 | The record is not in a state that allows this: the card is archived, the target column is at its WIP limit, the two columns belong to different boards, or the board has no done column. | Read the current state first (`GET /cards/{id}`, `GET /boards/{id}/columns`). A WIP limit can be overridden with `force: true` by a key that acts as board ADMIN. |
| `duplicate` | 409 | A conflicting record already exists, for example a label name that is already used on that board. | Reuse the existing record, or send a different unique value. |
| `forbidden` | 403 | The operation is refused by a business rule, not by the scope check: the key's board role is too low, the key has no owning user (comments, `my-tasks`), or it asked for someone else's task inbox. | Read `message_en`. A wider bundle (`kanban-admin`) or a key created by the right user usually fixes it. |
| `unprocessable` | 422 | The request was understood but cannot be completed as asked, for example archiving a column that still holds cards. | Read `message_en` and `message_th`; the Thai message is safe to show to the shop owner. |
| `upstream_unavailable` | 503 | An external service an operation depends on is not configured or not reachable right now. | Retry later; this is not caused by the request itself. |
| `idempotency_outcome_unknown` | 409 | A temporary database or network failure hit the request after it had started, so it is unknown whether it took effect. The key is kept in this state until it expires (24 h); retries with the same key return this answer and never run the request again. | Check whether the record exists (read or list it). If it does not, send the request again with a NEW `Idempotency-Key`; never reuse this key for a retry. |
| `legal_ack_required` | 409 | The action has legal warnings (Thai tax or consumer rules) that a person must read and accept first. Nothing was written. `error.warnings[]` lists each warning: `code`, `messageTh`, `citation`, `tag` (V, V2, S or U confidence) and `checkedAt`. Warnings are system defaults based on research, not legal advice. | Show the warnings to the user. If they accept, resend the same request with `acknowledge` listing the warning codes (the same `Idempotency-Key` is fine). Who accepted is recorded in the audit log. |
| `human_confirmation_required` | 403 | Only a person in the shop may do this (listing, creating or revoking API keys). No scope opens it for an API key. | Ask a person to do it in the app or on the task board settings page. |
| `person_required` | 403 | The setting belongs to one person, not to the shop (their own notification e-mails). No scope opens it for an API key. | The person changes it from their own account in the app. |

## Operations

### Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written, nothing is audited. 47 of the 139 operations.

#### `boards.access.preview`

**GET /boards/{id}/access-preview** - What would happen if the visibility or the branch of this board changed: how many staff members would lose (`losing`) or gain (`gaining`) the board, how many of those who lose it are still responsible for open cards on it (`losingAssignees`; they stay on the cards), and how many of its cards are mirrored on other boards (`mirrorsElsewhere`; people there keep seeing them). Changes nothing; without a parameter it compares the board with itself, so nobody loses or gains it. Requires the ADMIN role on that board and the permission kanban.board.member.manage. An API key also needs the person who created it to be able to open the board; otherwise 404. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `visibility` | enum("PRIVATE", "TENANT") | no | The visibility to try. |
| `unitId` | string | no | The branch to try. `none` = whole company. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/access-preview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.activity`

**GET /boards/{id}/activity** - History of everything that happened on a board, newest first. For an API key whose creator cannot open the board, the entries about board members (`MEMBER_ADDED`, `MEMBER_ROLE_CHANGED`, `MEMBER_REMOVED`) are left out. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | How many entries to return. Default 20. · min 1 · max 100 |
| `cursor` | string | no | `nextCursor` of the previous page. · max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/activity" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.archived`

**GET /boards/{id}/archive** - What is in the archive of this board: archived cards and archived columns. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Filter by card or column name. · max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.assignees.list`

**GET /boards/{id}/assignees** - List the people a card on this board can be assigned to: every staff member who has joined the shop, invited to the board or not. Returns the user id and display name only, never an e-mail or phone number. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Part of the person's name. Leave out to get everyone. · max length 120 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/assignees" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `automation.rules.dryRun`

**POST /boards/{id}/automation/rules/dry-run** - Preview which existing cards a not-yet-saved rule would match, and what it would do to them. Nothing is written. 409 when its board is archived. · scope: `kanban.automation.manage` · read

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Rule name. · min length 1 · max length 120 |
| `kind` | enum("RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE") | yes | RULE (fires on an event) · CARD_BUTTON · BOARD_BUTTON · SCHEDULED (Thai-time cron subset) · DUE_DATE (N days before/after a card's due date). |
| `event` | string | no | Required when kind is RULE — one of the task board events (GET /boards/{id} does not list them; see the app's rule builder or the docs). · max length 80 |
| `scheduleCron` | string | no | Required when kind is SCHEDULED — subset of cron: 'minute hour * * weekdays', for example '0 8 * * 3' (every Wednesday 08:00 Thai time). · max length 80 |
| `dueOffsetDays` | integer | no | Required when kind is DUE_DATE — negative = before the due date, positive = after. · min -30 · max 30 |
| `conditions` | array of object | no | Extra AND conditions on top of the trigger, for example { field: 'label', op: 'has', value: '<labelId>' }. · max 20 items |
| `actions` | array of object | yes | What the rule does, for example [{ type: 'move_column', params: { columnId: '<columnId>' } }]. At least one action. |
| `days` | integer | no | How many days back (RULE) or forward (DUE_DATE) to look for matching cards. Default 30. · min 1 · max 365 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/automation/rules/dry-run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear","kind":"RULE","actions":[]}'
```

#### `automation.rules.list`

**GET /boards/{id}/automation/rules** - List the automation rules of a board with their plain-language sentence, whether they are enabled, and how many times each ran this month. Webhook addresses are cut down to their domain unless the caller has the ADMIN role on the board and the automation.manage permission (a key needs both kanban.board.member.manage and kanban.automation.manage); assistant tools always get the domain only. · scope: `kanban.board.read` · read · AI tool: `kanban_list_rules`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/automation/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `automation.runs.list`

**GET /boards/{id}/automation/runs** - Run log of a board's automation rules, newest first, with this month's usage against the quota. A rule that cannot create its new card because the target board or column is archived is always `FAILED`, and none of its steps is done: the targets are checked before the first step. `skippedSteps` is true when some step (a notification nobody could receive) was passed over: on an `OK` run `detail` says which and why, on a `FAILED` run `detail` gives the failure first and only the numbers of the skipped steps after it (in Thai). `morningNotice` is set when a rule ran in the nightly round before the shop's morning: because a repeating task created its card, because a card was overdue or reached a due date rule's day, or because another rule of that same night created, moved or completed the card. Its notify steps wait for the shop's morning while every other step runs at once. `waiting` = not sent yet, `sent` = sent in the morning to at least one person (`detail` says so when the rest did not get it), `notSent` = not sent (`detail` says why, for example the card was finished or its due date was moved first). Notices still waiting at the shop's evening (when its quiet hours for messages start, 21:00 by default) are given up: `status` becomes `FAILED` and `detail` says so. Otherwise null. For an API key whose creator cannot open the board `skippedSteps` and `morningNotice` are always null and `detail` leaves out which notifications were sent, put off or passed over. Requires the ADMIN role on the board. · scope: `kanban.automation.manage` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | How many runs to return. Default 50. · min 1 · max 200 |
| `cursor` | string | no | `nextCursor` of the previous page. · max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/automation/runs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.calendar`

**GET /boards/{id}/calendar** - Cards of a board grouped by due day inside a window, plus the tray of cards with no due date — the same data as the Calendar view of the app. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text on the card title. · max length 200 |
| `assignee` | string | no | User id, `me` (the key's owning user) or `none` (unassigned cards). · max length 40 |
| `label` | string | no | Label name, or `none` for cards without a label. · max length 60 |
| `due` | enum("overdue", "today", "week", "none") | no | Due bucket. |
| `status` | enum("open", "done") | no | open = not completed, done = completed. |
| `column` | string | no | Column id — only cards currently in that column. · max length 40 |
| `from` | string | yes | Start of the window (inclusive). · format date-time |
| `to` | string | yes | End of the window (exclusive). · format date-time |
| `includeExternal` | enum("true", "false") | no | Mix in read-only events from the shop's other calendars, limited to what the caller may see: bookings and hotel stays (with the customer's name) need calendar.event.read, leave needs hr.leave.read; the rest is left out without an error. The window may then be at most 62 days and `to` must not be before `from` (422 otherwise). Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/calendar?from=example%20from&to=example%20to" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `templates.cards.list`

**GET /boards/{id}/card-templates** - List the card templates saved on a board (name, label count, checklist item count), in display order. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/card-templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cards.list`

**GET /boards/{id}/cards** - List the cards of one board, with column, assignee, status and text filters. Read through an assistant tool, cards opened from HR records come last, and only while the list has 20 rows or fewer. 409 when its board is archived. · scope: `kanban.board.read` · read · AI tool: `kanban_list_cards` · `Accept: text/csv` supported

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `columnId` | string | no | Only cards in this column. · max length 40 |
| `assignee` | string | no | Only cards assigned to this user id. · max length 40 |
| `status` | enum("open", "done", "all") | no | open (not completed, default), done, or all. |
| `q` | string | no | Free text on the card title. · max length 200 |
| `includeArchived` | enum("true", "false") | no | Include archived cards. Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/cards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `columns.list`

**GET /boards/{id}/columns** - List the active columns of a board with how many cards are in each. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/columns" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.email.get`

**GET /boards/{id}/email** - The secret e-mail address of a board: mail sent to it becomes a card. enabled is false and address is null while nobody has turned it on. Treat the address as a password. Requires the ADMIN role on the board. · scope: `kanban.board.member.manage` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/email" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.export.csv`

**GET /boards/{id}/export** - Every card of a board that matches the filters as a CSV file (Thai headers, UTF-8 with BOM), identical to the Export CSV button of the Table view. Send Accept: text/csv to get the file itself; otherwise the answer is { filename, csv }. There is no row limit, so use the filters on very large boards. Contains the names of the people responsible. 409 when its board is archived. · scope: `kanban.board.read` · read · `Accept: text/csv` supported

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text on the card title. · max length 200 |
| `assignee` | string | no | User id, `me` (the key's owning user) or `none` (unassigned cards). · max length 40 |
| `label` | string | no | Label name, or `none` for cards without a label. · max length 60 |
| `due` | enum("overdue", "today", "week", "none") | no | Due bucket. |
| `status` | enum("open", "done") | no | open = not completed, done = completed. |
| `column` | string | no | Column id — only cards currently in that column. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/export" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `fields.list`

**GET /boards/{id}/fields** - List the custom fields defined on a board, in display order. Each field has a `contentVersion` (name, options, show on card) to send back as `ifContentVersion` when changing it. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/fields" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `labels.list`

**GET /boards/{id}/labels** - List the labels of a board with how many cards carry each one. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/labels" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.members.list`

**GET /boards/{id}/members** - List the people explicitly invited to this board and their board role. People need the ADMIN role on the board; an API key may read it with any scope, but only on a board that the person who created the key can open right now. Any other board is a 404, exactly as if it did not exist. Returns the user id, display name and roles only, never an e-mail or phone number. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/members" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.summary`

**GET /boards/{id}/summary** - Counts for one board. `cardCount`, `doneCount`, `unassignedCount` and `columns[].cardCount` count every active card, mirrors and completed ones included. `openCount`, `overdueCount`, `unassignedOpenCount` and `columns[].openCount` count cards that are not completed, without mirrors (they are counted on their source board), so they match GET /boards and GET /overview. `throughput` = cards created and completed per week (Monday to Sunday, Thai time; oldest first, this week last), archived cards included, mirrors not. Read through an assistant tool, cards opened from HR records are not counted. 409 when its board is archived. · scope: `kanban.board.read` · read · AI tool: `kanban_board_summary`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/summary" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.table`

**GET /boards/{id}/table** - Spreadsheet-shaped view of a board's cards: one row per card, with filters, grouping, sorting and paging — the same data as the Table view of the app. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text on the card title. · max length 200 |
| `assignee` | string | no | User id, `me` (the key's owning user) or `none` (unassigned cards). · max length 40 |
| `label` | string | no | Label name, or `none` for cards without a label. · max length 60 |
| `due` | enum("overdue", "today", "week", "none") | no | Due bucket. |
| `status` | enum("open", "done") | no | open = not completed, done = completed. |
| `column` | string | no | Column id — only cards currently in that column. · max length 40 |
| `group` | enum("column", "assignee", "label") | no | Group rows by column, assignee or label. |
| `sort` | enum("position", "due", "created", "updated") | no | Sort order. Default position (the board's own order). |
| `page` | integer | no | Page number. Default 1. · min 1 |
| `pageSize` | integer | no | Rows per page. Default the shop's table page size. · min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/table" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.timeline`

**GET /boards/{id}/timeline** - Cards of a board as bars from start date to due date, grouped into rows, plus how many cards have no due date - the same data as the Timeline view of the app. The window starts on the Monday (Thai time) of the given day and covers 14, 42 or 91 days. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text on the card title. · max length 200 |
| `assignee` | string | no | User id, `me` (the key's owning user) or `none` (unassigned cards). · max length 40 |
| `label` | string | no | Label name, or `none` for cards without a label. · max length 60 |
| `due` | enum("overdue", "today", "week", "none") | no | Due bucket. |
| `status` | enum("open", "done") | no | open = not completed, done = completed. |
| `column` | string | no | Column id — only cards currently in that column. · max length 40 |
| `zoom` | enum("week", "month", "quarter") | no | week = 14 days, month = 42 days (default), quarter = 91 days. |
| `group` | enum("column", "assignee", "label") | no | What each row stands for. Default column. |
| `from` | string | no | Day the window starts, YYYY-MM-DD in Thai time, moved back to the Monday of that week. Default today. · format date |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/timeline" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `views.list`

**GET /boards/{id}/views** - Saved views of a board: the whole team's first, then this key's own private ones. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123/views" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.get`

**GET /boards/{id}** - Open one board with its active columns and the cards inside each column, plus the role of the caller on it, whether the caller starred it (`starred`) and gets notified of comments, moves and archiving on it (`watching`), and `viewerCan`: what the caller can actually do here, permission and role together - cards (`moveCard`, `createCard`, `restoreCard` from the archive, `bulkUpdate` and `bulkArchive` for many cards at once; moving in bulk with a key also needs `moveCard`), columns (`createColumn`, `renameColumn`, `moveColumn`, `archiveColumn`, `restoreColumn`, and `configureColumn` for the work-in-progress limit and the done column), labels (`createLabel`) and the board itself (`rename`, `archive`, plus `archiveBoard` / `restoreBoard`: only the one that would change something now). `editLabel`, `deleteLabel`, `setVisibility`, `setUnit` and `manageMembers` are only present once this shop system offers the board settings screens; a missing field says nothing about the permission. While the board is archived (`status`) its cards cannot be read or changed until it is restored: the columns come without cards (`cardCount` still counts them) and the card and column buttons are false. `unitName` is the name of the branch. `watching` and `viewerCan` are null when the caller is not known. Read through an assistant tool, cards opened from HR records are not in `cardCount` and come last in their column, only while the column has 20 cards or fewer. Each card also has `isRecurring` (it creates a new card on a schedule) and `fieldsOnCard`: the filled custom fields that the board shows on the card, in display order, as text. Both are empty on a mirrored card. `fieldsOnCard` is not sent when the board is read through an assistant tool. · scope: `kanban.board.read` · read · AI tool: `kanban_get_board`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.archivedList`

**GET /boards/archived** - Archived boards the caller may restore with POST /boards/{id}/restore, last archived first: name, when and by whom it was archived (`archivedByName`; null when not recorded) and how many active cards it holds. Boards the caller can see but is not an ADMIN of are left out. Needs the permission kanban.board.delete. For the archived cards and columns of one board use GET /boards/{id}/archive. Read through an assistant tool, cards opened from HR records are not counted. · scope: `kanban.board.read` · read · AI tool: `kanban_list_archived_boards`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards/archived" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `boards.list`

**GET /boards** - List every board of this task board system with its card count, branch name, how many cards are open (`openCount`) and overdue (`overdueCount`; mirrored cards are counted on their source board only), and what the caller can do with it (`viewerCan`: `createCard`, `archiveBoard`, `restoreBoard`; null when the caller is not known). Next to `data`, the answer has `viewerCan.createBoard`: whether the caller may create boards here (not sent through assistant tools). Read through an assistant tool, cards opened from HR records are not counted. · scope: `kanban.board.read` · read · AI tool: `kanban_list_boards`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `includeArchived` | enum("true", "false") | no | Include boards that were archived. Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/boards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `calendar`

**GET /calendar** - Cards with a due date on every board the caller can see, grouped by Thai calendar day. Send month (the window is that month plus 6 days on each side, as in the app) or from and to (both inclusive, at most 366 days). Default: the current month. · scope: `kanban.board.read` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | YYYY-MM in Thai time. |
| `from` | string | no | Start of the window (inclusive). Needs `to`. · format date-time |
| `to` | string | no | End of the window (inclusive). Needs `from`. · format date-time |
| `board` | string | no | Comma-separated board ids. Omit for every board the caller can see. Ids the caller cannot see are ignored. · max length 4000 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/calendar" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cards.activity`

**GET /cards/{id}/activity** - History of one card, newest first. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | How many entries to return. Default 20. · min 1 · max 100 |
| `cursor` | string | no | `nextCursor` of the previous page. · max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123/activity" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attachments.list`

**GET /cards/{id}/attachments** - List the files attached to a card, oldest first, with a public URL for each one. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123/attachments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `comments.list`

**GET /cards/{id}/comments** - Read every comment on a card, oldest first. Deleted comments are not returned. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123/comments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cards.detail`

**GET /cards/{id}/detail** - Read one card in full: description as plain text, board and column, assignees, due date, labels, checklists with their items, the 20 latest comments, attachments, the columns of the board and the Lekha records the card is linked to. Checklists, items, comments and attachments carry the ids other calls need. `role` is the caller's role on the board and `viewerCan` says what the caller can actually do with this card (permission and role together); both are null when the caller is not known. On a mirrored card (`isMirror`) the content, people and labels are those of the source card, while board, column and completion are of the card you opened; `sourceArchived` means the content cannot be changed. `viewerCan.saveAsTemplate` is false for a card that comes from HR records. Attachments have no `url` when read through an assistant tool. `viewerCan.complete` does not look at the board: completing still answers 409 when the board has no done column. `reminderSentAt` = when people were reminded that the current due date is near (null = not yet); moving the due date clears it. For an API key it is also null when the person who created the key cannot open the board of the card, a board it is mirrored on or a board it was moved from. 409 when its board is archived. · scope: `kanban.board.read` · read · AI tool: `kanban_card_detail`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123/detail" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cards.links.list`

**GET /cards/{id}/links** - List everything this card is linked to (contact, chat, accounting document, approval request, external URL and so on). Rows the caller may not open are still returned, but without any detail: canView is false, title says the Thai equivalent of 'no access', and href is null. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123/links" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `cards.get`

**GET /cards/{id}** - Read one card with its description, checklists, comments and attachments. `role`, `viewerCan` and `reminderSentAt` have the same meaning as in GET /cards/{id}/detail. Each entry of `customFields` has a `contentVersion` to send back as `ifContentVersion` when setting its value. 409 when its board is archived. · scope: `kanban.board.read` · read

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/cards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `inbox.list`

**GET /inbox** - Open items of the task inbox belonging to the user this key was created by, newest first. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/inbox" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `my-tasks`

**GET /my-tasks** - The task inbox of one user: open cards grouped by due date, checklist items assigned to them, cards they watch and the weekly counters. At most 300 open cards, the soonest due first; `truncated` is true when there are more. Every card row has its `id` and `viewerCan` (whether the caller can complete it and edit it; null when the caller is not known). · scope: `kanban.board.read` · read · AI tool: `kanban_my_tasks`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `userId` | string | no | Whose tasks to read. Only a key with `kanban.board.member.manage` may ask about someone else; other keys read the tasks of the user who created the key. An assistant acting for a person may ask about a colleague and gets only the cards on boards that person can see, without the colleague's watch list. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/my-tasks" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `overview`

**GET /overview** - Open cards of every board the caller can see in one table, with filters, grouping, sorting and paging, plus four totals (open, overdue, due today, due this week). `totals` always cover every visible board and ignore the filters; `filteredTotals` are the same four numbers for the cards that match the filters, across all pages. Completed cards and mirrors are not included. Called as a tool, cards the system opened from HR (leave, employment, HR approvals) are left out of the rows and of every number (`hrCardsExcluded: true`). · scope: `kanban.board.read` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `board` | string | no | Comma-separated board ids. Omit for every board the caller can see. Ids the caller cannot see are ignored. · max length 4000 |
| `assignee` | string | no | User id, `me` or `none` (unassigned cards). · max length 80 |
| `label` | string | no | Label name (matched across boards), or `none`. · max length 80 |
| `due` | enum("overdue", "today", "week", "none") | no | Due bucket. |
| `status` | enum("open", "done") | no | The overview only holds open cards, so done returns no rows. |
| `q` | string | no | Free text on the card title. · max length 200 |
| `column` | string | no | Column id. · max length 40 |
| `group` | enum("board", "assignee", "due") | no | Adds `groups` with the card ids of each group, across all pages. |
| `sort` | enum("due", "created", "updated", "position") | no | Default position (board order, then column, then card). created currently sorts by last update, as in the app. |
| `page` | integer | no | Page number. Default 1. · min 1 |
| `pageSize` | integer | no | Rows per page. Default 50. · min 1 · max 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/overview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `ping`

**GET /ping** - Check that the API key works, and see which task board system and board role it is bound to. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/ping" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.aging`

**GET /reports/aging** - How long open cards have been sitting, bucketed (0-7 / 8-14 / 15-30 / 31+ days), plus average and max age per column, across every board this key can see (or one board). · scope: `kanban.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | no | Limit to one board. Omit for every board this key can see. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/reports/aging" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.export.csv`

**GET /reports/export** - One report as a CSV file (Thai headers, UTF-8 with BOM), identical to the Export CSV button of the Reports page. Send Accept: text/csv to get the file itself; otherwise the answer is { filename, csv }. kind=overdue holds at most 500 cards, oldest overdue first. Contains staff names. · scope: `kanban.report.view` · read · `Accept: text/csv` supported

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | no | Limit to one board. Omit for every board this key can see. · max length 40 |
| `kind` | enum("overdue", "workload", "throughput", "aging") | yes | Which report. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/reports/export?kind=overdue" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.overdue`

**GET /reports/overdue** - Cards that are past their due date and not yet completed, across every board this key can see (or one board), oldest overdue first. Read through an assistant tool, `total` leaves out cards opened from HR records and those rows, if the caller may see them, come last. · scope: `kanban.report.view` · read · AI tool: `kanban_overdue_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | no | Limit to one board. Omit for every board this key can see. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/reports/overdue" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.throughput`

**GET /reports/throughput** - Cards created vs. completed per week (Thai calendar Monday-Sunday), across every board this key can see (or one board). · scope: `kanban.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | no | Limit to one board. Omit for every board this key can see. · max length 40 |
| `weeks` | integer | no | How many Monday-to-Sunday (Thai time) weeks to return, most recent last. Default 12. · min 1 · max 52 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/reports/throughput" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.workload`

**GET /reports/workload** - Per-person load across every board this key can see (or one board): open cards, overdue, due this week, and completed in the last 30 days. Read through an assistant tool, cards opened from HR records are not counted. · scope: `kanban.report.view` · read · AI tool: `kanban_workload_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | no | Limit to one board. Omit for every board this key can see. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/reports/workload" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `search`

**GET /search** - Search cards across every board this key can see, with the same filters as the app. `total` counts every match; `truncated` is true when more cards match than this page holds (continue with `nextCursor`, keeping the same filters and sort). Read through an assistant tool, matching cards opened from HR records (leave, employment, HR approvals) are not in `data` or any number; the first page lists up to 20 of them in `hrCards` when the caller may see them. · scope: `kanban.board.read` · read · AI tool: `kanban_search_cards`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text on the card title. · max length 200 |
| `assignee` | string | no | User id, or the literal `me` for the user who created this key. · max length 40 |
| `label` | string | no | Label name. · max length 60 |
| `due` | enum("overdue", "today", "week", "this_week", "none") | no | Due bucket. today and week do not overlap: week is the rest of the week after today. this_week is today plus the rest of the week up to Sunday, without overdue cards. |
| `status` | enum("open", "done") | no | open = not completed, done = completed. |
| `board` | string | no | Only boards whose name contains this text. · max length 120 |
| `boardId` | string | no | Only this board. A board the caller cannot see gives an empty list. · max length 40 |
| `sort` | enum("created", "due") | no | created (default) = oldest card first. due = what needs attention first: overdue, then the soonest due date, then cards without a due date, then completed cards. |
| `take` | integer | no | How many cards to return. Default 20. · min 1 · max 100 |
| `cursor` | string | no | `nextCursor` of the previous page. · max length 400 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/search" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.apiKeys.list`

**GET /settings/api-keys** - Active API keys of this task board system: name, first characters, permission set, expiry and last use. Never returns a key itself. Only for people; API keys get 403 human_confirmation_required. · scope: `kanban.board.member.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/settings/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.integrations.get`

**GET /settings/integrations** - The switches that let other parts of the shop create or close cards (chat, forms, approvals, accounting documents, leave, voided sales, e-mail), with their target board and column, plus the boards the caller may choose as a target. A target board the caller cannot see is returned as null and its switch is named in hiddenTargets. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/settings/integrations" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.notify.get`

**GET /settings/notifications** - The caller's own task board e-mail settings. Belongs to a person and applies in every shop they work in, so API keys get 403 person_required. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/settings/notifications" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `templates.list`

**GET /templates** - Board templates available to this shop (platform templates first, then the shop's own). · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `units.list`

**GET /units** - Branches (business units) a new board can belong to: the active ones of this shop, id and name only. Use an id as `unitId` in POST /boards. Managers of that branch can then edit the board. · scope: `kanban.board.create` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/units" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `views.system.list`

**GET /views** - Saved views of the cross-board overview: the whole team's first, then the caller's own private ones. Rename or delete one with PATCH or DELETE /views/{id}. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/views" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `watching.list`

**GET /watching** - Open cards the calling user watches (directly, or through a column or a board) without being assigned to them, by due date. At most 100. Cards on boards the user can no longer see are left out. · scope: `kanban.board.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/kanban/watching" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

Change data. `Idempotency-Key` is required and every success is written to the audit log with the key name. 84 of the 139 operations.

#### `attachments.delete`

**DELETE /attachments/{id}** - Remove one attachment from a card. If it was the card cover, the cover is cleared too. 409 when its board is archived. · scope: `kanban.card.attach` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/attachments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `automation.buttons.run`

**POST /automation/buttons/{id}/run** - Press an automation button (a rule of kind CARD_BUTTON or BOARD_BUTTON). The caller is recorded as the person who did it. Requires the EDITOR role on the board. If one step fails, the steps before it stay done and the answer names the step; the full reason is in the run log. When the board or column of a card to create is archived or gone, the button answers 422 before the first step and does nothing: this card is not moved, finished or archived. A notification nobody can receive because they cannot open this board is passed over and listed in `skipped` (`step` counts from 1, with the reason in Thai); the other steps still run. For an API key whose creator cannot open the board `skipped` is always null. A mirrored card is refused (409, nothing changed) when the button changes assignees or labels: run it on the source card. A key also needs the scope of every action in the rule (for example kanban.card.delete when the button archives), and kanban.automation.manage when the rule notifies people, opens an approval request or calls a webhook; otherwise 403 and nothing runs. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `cardId` | string | no | Card to act on. Required for CARD_BUTTON, ignored for BOARD_BUTTON. · min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/automation/buttons/123/run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `automation.rules.toggle`

**PUT /automation/rules/{id}/toggle** - Turn an automation rule on or off. · scope: `kanban.automation.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | yes | true = turn the rule on, false = turn it off without deleting it. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/automation/rules/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"enabled":true}'
```

#### `automation.rules.update`

**PATCH /automation/rules/{id}** - Change an automation rule. Fields that are not sent keep their value, and the whole rule is validated again. Requires the ADMIN role on the board and the automation.manage permission. · scope: `kanban.automation.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | Rule name. · min length 1 · max length 120 |
| `kind` | enum("RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE") | no | RULE (fires on an event) · CARD_BUTTON · BOARD_BUTTON · SCHEDULED (Thai-time cron subset) · DUE_DATE (N days before/after a card's due date). |
| `event` | string | no | Required when kind is RULE — one of the task board events (GET /boards/{id} does not list them; see the app's rule builder or the docs). · max length 80 |
| `scheduleCron` | string | no | Required when kind is SCHEDULED — subset of cron: 'minute hour * * weekdays', for example '0 8 * * 3' (every Wednesday 08:00 Thai time). · max length 80 |
| `dueOffsetDays` | integer | no | Required when kind is DUE_DATE — negative = before the due date, positive = after. · min -30 · max 30 |
| `conditions` | array of object | no | Extra AND conditions on top of the trigger, for example { field: 'label', op: 'has', value: '<labelId>' }. · max 20 items |
| `actions` | array of object | no | What the rule does, for example [{ type: 'move_column', params: { columnId: '<columnId>' } }]. At least one action. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/automation/rules/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `automation.rules.create`

**POST /boards/{id}/automation/rules** - Create an automation rule on a board. Requires the ADMIN role on that board and the automation.manage permission. · scope: `kanban.automation.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Rule name. · min length 1 · max length 120 |
| `kind` | enum("RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE") | yes | RULE (fires on an event) · CARD_BUTTON · BOARD_BUTTON · SCHEDULED (Thai-time cron subset) · DUE_DATE (N days before/after a card's due date). |
| `event` | string | no | Required when kind is RULE — one of the task board events (GET /boards/{id} does not list them; see the app's rule builder or the docs). · max length 80 |
| `scheduleCron` | string | no | Required when kind is SCHEDULED — subset of cron: 'minute hour * * weekdays', for example '0 8 * * 3' (every Wednesday 08:00 Thai time). · max length 80 |
| `dueOffsetDays` | integer | no | Required when kind is DUE_DATE — negative = before the due date, positive = after. · min -30 · max 30 |
| `conditions` | array of object | no | Extra AND conditions on top of the trigger, for example { field: 'label', op: 'has', value: '<labelId>' }. · max 20 items |
| `actions` | array of object | yes | What the rule does, for example [{ type: 'move_column', params: { columnId: '<columnId>' } }]. At least one action. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/automation/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear","kind":"RULE","actions":[]}'
```

#### `templates.cards.reorder`

**PUT /boards/{id}/card-templates/order** - Set the display order of a board's card templates. Send every template id of the board exactly once; anything else is rejected and nothing changes. Requires the ADMIN role; a key also needs the scope kanban.template.manage. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `templateIds` | array of string | yes | All card template ids of the board, in the new order. · max 100 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/boards/123/card-templates/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"templateIds":[]}'
```

#### `cards.bulk`

**POST /boards/{id}/cards/bulk** - Change many cards of one board at once: move, assign, label or set the due date. Everything is checked before anything is written: if one card cannot take the change (target column without room under its WIP limit, start date after the new due date, archived card in a move, people or labels of a mirror card), the whole call is rejected, nothing changes and `details` lists the cards. `skipped` is only for cards that someone else changed while the call was running; read such a card again before retrying, because part of the change may already be on it (`partial: true`). Set `skipProblems` to change the cards that can take it and list the others in `skipped`. `undoToken` for POST /undo (5 minutes, single use; null when nothing changed or the key has no owning user) takes the whole call back in one request: column, place, people, labels, due date with its reminder and the old completion time. Cards that were changed again since are left alone. Automation rules and notifications run per card, exactly as if each card had been changed by hand. The server works for about 45 seconds: cards it did not reach are listed in `remaining`, untouched; send them again in a new call with a new Idempotency-Key (each call has its own `undoToken`, so keep them all). If a call is cut off without an answer, repeat it with the same key first: idempotency_in_progress means it is still running, idempotency_outcome_unknown means part of the cards may be done - read the board, then send only the cards that still need the change with a new key. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `cardIds` | array of string | yes | Cards to change, all on this board. Up to 200. One id that is not on the board rejects the whole call, unless skipProblems is true. · max 200 items |
| `toColumnId` | string | no | Move every card to this column of the same board. A key also needs the scope kanban.card.move. · min length 1 · max length 40 |
| `addAssigneeUserIds` | array of string | no | People to add to every card. · max 20 items |
| `removeAssigneeUserIds` | array of string | no | People to take off every card. · max 20 items |
| `addLabelIds` | array of string | no | Labels of this board to add to every card. · max 20 items |
| `removeLabelIds` | array of string | no | Labels to take off every card. · max 20 items |
| `dueAt` | string or null | no | Due date and time for every card. null clears it. · format date-time |
| `skipProblems` | boolean | no | false (default): one card that cannot take the change rejects the whole call. true: such cards are left alone and listed in `skipped` with the reason, the rest are changed. A card that is not on this board, whatever the cause, is reported the same way. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/cards/bulk" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"cardIds":[]}'
```

#### `cards.create`

**POST /boards/{id}/cards** - Create a card in a column of this board. 409 when the board is archived. · scope: `kanban.card.create` · write · AI tool: `kanban_create_card`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `columnId` | string | yes | Column the card starts in (must belong to this board). · min length 1 · max length 40 |
| `title` | string | yes | What has to be done. · min length 1 · max length 300 |
| `description` | string or null | no | Longer description: plain text (- lists, **bold**, *italic*, links) or HTML. Stored as sanitised HTML. · max length 20000 |
| `assigneeUserId` | string or null | no | User id responsible for the card. Must be a member of this shop, otherwise 422 and no card is created. · max length 40 |
| `dueAt` | string or null | no | Due date and time. · format date-time |
| `startAt` | string or null | no | Start date and time. · format date-time |
| `labels` | array of string | no | Label names, cut to 40 characters. Labels that do not exist yet are created on the board, which needs the permission kanban.label.manage; without it 403 and no card is created. · max 10 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/cards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"columnId":"col_123","title":"Service the rental regulators"}'
```

#### `columns.create`

**POST /boards/{id}/columns** - Add a column to the end of a board. 409 when its board is archived. · scope: `kanban.column.create` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Column name, for example 'In progress'. · min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/columns" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"In progress"}'
```

#### `boards.email.enable`

**POST /boards/{id}/email** - Give a board its secret e-mail address, or return the one it already has. Mail only becomes cards while the cardFromEmail switch in PATCH /settings/integrations is on. Requires the ADMIN role on the board. · scope: `kanban.board.member.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/email" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `fields.reorder`

**PUT /boards/{id}/fields/order** - Set the display order of a board's custom fields. Send every field id of the board exactly once; anything else is rejected and nothing changes. Requires the ADMIN role. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fieldIds` | array of string | yes | All field ids of the board, in the new order. · max 50 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/boards/123/fields/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fieldIds":[]}'
```

#### `fields.create`

**POST /boards/{id}/fields** - Create a custom field on a board (up to 20 per board). Requires the ADMIN role on that board. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Field name. Must be unique inside the board. · min length 1 · max length 60 |
| `type` | enum("TEXT", "NUMBER", "DATE", "CHECKBOX", "SELECT") | yes | TEXT, NUMBER, DATE, CHECKBOX or SELECT. Cannot be changed after creation. |
| `options` | object | no | - |
| `showOnCard` | boolean | no | Show this field as a chip on the card face and as a table column. Default false. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/fields" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear","type":"TEXT"}'
```

#### `labels.create`

**POST /boards/{id}/labels** - Create a label on a board. Labels belong to one board, not to the whole shop. `undoToken` for POST /undo (5 minutes, single use; null when the key has no owning user) removes the label again while no card carries it and nobody changed it; it only needs the EDITOR role. · scope: `kanban.label.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Label name. Must be unique inside the board. · min length 1 · max length 40 |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | yes | One of the six label colours. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/labels" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Urgent","color":"SLATE"}'
```

#### `boards.members.update`

**PATCH /boards/{id}/members/{userId}** - Change the board role of one member. The last declared ADMIN of a board cannot be demoted. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist. · scope: `kanban.board.member.manage` · write

Path parameters: `id`, `userId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `role` | enum("VIEWER", "EDITOR", "ADMIN") | yes | New board role. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/boards/123/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"role":"VIEWER"}'
```

#### `boards.members.add`

**POST /boards/{id}/members** - Invite a staff member who has joined the shop to a board. Inviting someone who is already on it changes their role; the last declared ADMIN cannot be demoted this way. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist. · scope: `kanban.board.member.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `userId` | string | yes | User id of a staff member of this shop. · min length 1 · max length 40 |
| `role` | enum("VIEWER", "EDITOR", "ADMIN") | no | Board role. Default EDITOR. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/members" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"userId":"usr_123"}'
```

#### `boards.restore`

**POST /boards/{id}/restore** - Bring an archived board back into the app, with its columns, cards and members. Who may restore it = who may archive it: the ADMIN role on that board (the shop owner always has it). A board that is not archived is left as it is (`changed` = false). · scope: `kanban.board.delete` · write · AI tool: `kanban_restore_board`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/restore" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `boards.saveAsTemplate`

**POST /boards/{id}/save-as-template** - Save a board as a new board template of the shop: columns, labels and active cards with their checklists. Assignees, due dates and archived cards are left out. Cards that come from HR records (leave, employees, HR approvals), copies and mirrors included, are left out too, because everyone who can read task boards can read the template. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the new template. · min length 1 · max length 120 |
| `description` | string | no | What the template is for. · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/save-as-template" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear"}'
```

#### `boards.star`

**PUT /boards/{id}/star** - Star or unstar a board. The star belongs to the user who created this API key. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `starred` | boolean | yes | true = star the board, false = remove the star. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/boards/123/star" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"starred":true}'
```

#### `views.reorder`

**PUT /boards/{id}/views/order** - Set the display order of saved views of a board. Including a team view needs the ADMIN role. An id the caller cannot see on this board rejects the whole call. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `viewIds` | array of string | yes | View ids in the new order (from GET /boards/{id}/views). · max 200 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/boards/123/views/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"viewIds":[]}'
```

#### `views.create`

**POST /boards/{id}/views** - Save the current filters/sort/grouping of a board as a named view. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the saved view. · min length 1 · max length 60 |
| `scope` | enum("PRIVATE", "BOARD") | no | PRIVATE (default, only this key's owning user) or BOARD (the whole team — requires the ADMIN role). |
| `config` | object | yes | View configuration: { view: 'board'|'table'|'calendar'|'summary'|'timeline', filters?, sort?, group?, zoom? } — same shape the app writes into the URL. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/views" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear","config":{}}'
```

#### `boards.unwatch`

**DELETE /boards/{id}/watch** - Stop watching a board. Unwatching a board that was not watched is a no-op. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/boards/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `boards.watch`

**PUT /boards/{id}/watch** - Start watching a board: get notified of new comments, moves and archiving of every card in it. Due date reminders are not included, and these cards are not in the work summary e-mail either: both go to the people responsible for a card and to those who watch that card itself. Watching again is a no-op. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/boards/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `boards.update`

**PATCH /boards/{id}** - Change the name, description, colour, branch or visibility of a board. Requires the ADMIN role on that board; `visibility` and `unitId` change who can see it and also need the permission kanban.board.member.manage. With an API key they also need the person who created the key to be able to open the board; otherwise the answer is a 404, as if the board did not exist, and nothing is changed. GET /boards/{id}/access-preview tells beforehand how many people would lose or gain the board. · scope: `kanban.board.rename` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 120 |
| `description` | string or null | no | max length 2000 |
| `unitId` | string or null | no | max length 40 |
| `visibility` | enum("PRIVATE", "TENANT") | no | - |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/boards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `boards.create`

**POST /boards** - Create a board, optionally from a template. The caller becomes an ADMIN of it (for a key: the user who created the key). Without a template it gets three columns and none of them is the done column: set `isDoneColumn` with PATCH /columns/{id} before completing cards. · scope: `kanban.board.create` · write · AI tool: `kanban_create_board`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Board name. · min length 1 · max length 120 |
| `description` | string or null | no | max length 2000 |
| `unitId` | string or null | no | Business unit (branch) the board belongs to. Null = whole company. · max length 40 |
| `visibility` | enum("PRIVATE", "TENANT") | no | PRIVATE (default) or TENANT (everyone in the shop can read it). |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | no | - |
| `template` | string | no | Key or id of a board template (from GET /templates). When given, the board is created with the template columns, labels and cards. · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear"}'
```

#### `cards.createFromTemplate`

**POST /card-templates/{id}/cards** - Create a card from a card template: description, labels, checklists (nothing ticked) and custom field values come from the template. Requires the EDITOR role on the board. Unlike POST /boards/{id}/cards, this does not send the kanban.card.created event, so automation rules and webhooks do not run. 409 when the board is archived. · scope: `kanban.card.create` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `columnId` | string | yes | Column the card starts in. Must be on the same board as the template. · min length 1 · max length 40 |
| `title` | string | no | Card title. Default: the title stored in the template. · min length 1 · max length 300 |
| `dueAt` | string or null | no | Due date and time, ISO-8601. Templates never carry a due date. · format date-time |
| `assigneeUserIds` | array of string | no | People responsible for the card. · max 20 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/card-templates/123/cards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"columnId":"col_123"}'
```

#### `templates.cards.delete`

**DELETE /card-templates/{id}** - Delete a card template for good. Cards already made from it are not touched. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/card-templates/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `templates.cards.update`

**PATCH /card-templates/{id}** - Change the name, card title or description of a card template. Cards already made from it do not change. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | Name of the template. · min length 1 · max length 60 |
| `title` | string | no | Title that cards made from it start with. · min length 1 · max length 300 |
| `description` | string or null | no | Description that cards made from it start with. null clears it. · max length 20000 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/card-templates/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cards.assignees.remove`

**DELETE /cards/{id}/assignees/{userId}** - Take one person off a card; everyone else stays. Removing someone who is not on the card changes nothing (`changed: false`). On a mirrored card the change is made on the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id`, `userId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/cards/123/assignees/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.assignees.change`

**PATCH /cards/{id}/assignees** - Add and take off people responsible for a card in one step, leaving everyone else as they are now, even if somebody else changed the list since you read it. All or nothing. Answers the full list, the main person first, plus `added` and `removed` (who really changed) and `changed`. To take the step back, swap those two; the main person may differ afterwards. Newly added people are notified. On a mirrored card the change is made on the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `add` | array of string | no | User ids to put on the card (from GET /boards/{id}/assignees). Already there = no change. · max 20 items |
| `remove` | array of string | no | User ids to take off the card. Not there = no change. · max 20 items |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/cards/123/assignees" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cards.assignees.add`

**POST /cards/{id}/assignees** - Add one person to the people responsible for a card; everyone already there stays. The person is notified. Adding someone who is already there changes nothing (`changed: false`). On a mirrored card the change is made on the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `userId` | string | yes | User id of a staff member of this shop (from GET /boards/{id}/assignees). · min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/assignees" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"userId":"usr_123"}'
```

#### `cards.assignees.set`

**PUT /cards/{id}/assignees** - Replace the list of people responsible for a card. Everyone newly added is notified. 409 when its board is archived. · scope: `kanban.card.update` · write · AI tool: `kanban_assign_card`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `userIds` | array of string | yes | Complete list of user ids responsible for this card (from GET /boards/{id}/assignees). The first one owns the legacy single-assignee field. · max 20 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/assignees" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"userIds":["usr_123"]}'
```

#### `attachments.create`

**POST /cards/{id}/attachments** - Attach one file to a card by sending its content base64 encoded. The file type must be an allowed one and its real bytes must match the declared contentType. 409 when its board is archived. · scope: `kanban.card.attach` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `filename` | string | yes | File name shown on the card, for example receipt.pdf. · min length 1 · max length 200 |
| `contentType` | string | yes | MIME type of the file, for example image/png. The real bytes must match it; a renamed file is rejected. · min length 1 · max length 120 |
| `dataBase64` | string | yes | File content, base64 encoded, without any data: prefix. Max 10MB once decoded. · min length 1 · max length 13981024 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/attachments" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"filename":"receipt.pdf","contentType":"application/pdf","dataBase64":"SGVsbG8gU0hBUksK"}'
```

#### `templates.cards.create`

**POST /cards/{id}/card-templates** - Save the given card as a new template of its board: title, description, labels, checklists (text only) and custom field values. Due date, assignees, attachments and ticked state are never copied. Requires the ADMIN role on the board. 409 when the card comes from HR records (leave, employees, HR approvals), copies and mirrors included; `viewerCan.saveAsTemplate` of GET /cards/{id} says so beforehand. 409 when its board is archived. · scope: `kanban.template.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the new template. · min length 1 · max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/card-templates" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear"}'
```

#### `checklists.create`

**POST /cards/{id}/checklists** - Add a checklist to a card. A card can hold several checklists, each with its own items. 409 when its board is archived. · scope: `kanban.card.update` · write · AI tool: `kanban_add_checklist`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | yes | Name of the checklist, for example 'Steps' or 'Before delivery'. · min length 1 · max length 120 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/checklists" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"title":"Before the boat leaves"}'
```

#### `comments.create`

**POST /cards/{id}/comments** - Write a comment on a card. The author is the user who created this API key, so a key with no owning user cannot comment. 409 when its board is archived. · scope: `kanban.card.comment` · write · AI tool: `kanban_add_comment`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `body` | string | yes | Comment text. Mention a person with the markup @[Name](userId); that person gets notified. · min length 1 · max length 5000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/comments" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"body":"Called the supplier, they answer tomorrow."}'
```

#### `cards.complete`

**POST /cards/{id}/complete** - Mark a card done by moving it into the board's done column. 409 when its board is archived. · scope: `kanban.card.move` · write · AI tool: `kanban_complete_card`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/complete" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.cover`

**PUT /cards/{id}/cover** - Set or clear the cover image of a card. Only an image attachment already on that card can be the cover. 409 when its board is archived. · scope: `kanban.card.attach` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `attachmentId` | string or null | yes | Id of an image attachment of this card to use as its cover. Send null to remove the cover. · max length 40 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/cover" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"attachmentId":"att_123"}'
```

#### `cards.setDue`

**POST /cards/{id}/due** - Set or clear the due date of a card, with an optional start date and reminder. 409 when its board is archived. · scope: `kanban.card.update` · write · AI tool: `kanban_set_due`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `dueAt` | string or null | yes | Due date and time. null clears the due date. · format date-time |
| `startAt` | string or null | no | Start date and time. · format date-time |
| `reminderMinutesBefore` | integer or null | no | Remind the people responsible this many minutes before the due time. · min 0 · max 43200 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/due" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"dueAt":"example dueAt"}'
```

#### `cards.duplicate`

**POST /cards/{id}/duplicate** - Copy a card (description, dates, labels, assignees and checklists) into the same column. 409 when its board is archived. · scope: `kanban.card.create` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/duplicate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.fields.set`

**PUT /cards/{id}/fields/{fieldId}** - Set (or clear with null) the value of one custom field on a card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id`, `fieldId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `value` | one of several shapes or null | yes | Value matching the field's type (text/number/checkbox/select option/ISO date string). null clears the value. |
| `ifContentVersion` | string | no | `contentVersion` of this field in `customFields` of GET /cards/{id}, or of the answer to your previous change. If the value was changed since, nothing is written and the answer is 409 `state_conflict`. Other fields of the card do not count. Leave out to write anyway. · min length 1 · max length 40 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/fields/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"value":"example value"}'
```

#### `cards.labels.remove`

**DELETE /cards/{id}/labels/{labelId}** - Take one label off a card; the other labels stay. Removing a label that is not on the card changes nothing (`changed: false`). On a mirrored card the change is made on the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id`, `labelId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/cards/123/labels/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.labels.change`

**PATCH /cards/{id}/labels** - Put on and take off labels of a card in one step, leaving the other labels as they are now, even if somebody else changed them since you read the card. All or nothing. Answers the full list of label ids, plus `added` and `removed` (what really changed) and `changed`. On a mirrored card the labels must belong to the board of the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `add` | array of string | no | Label ids to put on the card (from GET /boards/{id}/labels). Already there = no change. · max 20 items |
| `remove` | array of string | no | Label ids to take off the card. Not there = no change. · max 20 items |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/cards/123/labels" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `cards.labels.add`

**POST /cards/{id}/labels** - Put one label on a card; the labels already there stay. Adding a label that is already there changes nothing (`changed: false`). On a mirrored card the label must belong to the board of the source card. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `labelId` | string | yes | Label id of this board (from GET /boards/{id}/labels). · min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/labels" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"labelId":"example labelId"}'
```

#### `cards.labels.set`

**PUT /cards/{id}/labels** - Replace the labels on a card. 409 when its board is archived. · scope: `kanban.card.update` · write · AI tool: `kanban_set_labels`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `labelIds` | array of string | yes | Complete list of label ids of this board (from GET /boards/{id}/labels). · max 20 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/labels" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"labelIds":["lbl_123"]}'
```

#### `cards.links.remove`

**DELETE /cards/{id}/links** - Unlink one object from this card. The link is kept in the card history and linking the same object again revives the same row. Removing a link twice is a no-op. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `linkRowId` | string | yes | Id of the link row itself, as returned by the list endpoint. · min length 1 · max length 40 |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/cards/123/links" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"linkRowId":"example linkRowId"}'
```

#### `cards.links.add`

**POST /cards/{id}/links** - Link this card to an object elsewhere in Lekaa, or to an external URL. Linking the same object twice returns the existing link instead of creating a second one. The target must exist in this shop. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `linkType` | enum("PARTY", "CRM_CONTACT", "CHAT_CONVERSATION", "ACCOUNT_DOC", "APPROVAL_REQUEST", "HR_LEAVE", "HR_EMPLOYEE", "APPOINTMENT", "HOTEL_RESERVATION", "RENTAL_BOOKING", "SCHOOL_CLASS", "INV_ITEM", "QUEUE_TICKET", "TICKET_EVENT", "FORM_SUBMISSION", "KB_ARTICLE", "POS_SALE", "SHOP_ORDER", "RESTAURANT_ORDER", "URL", "DEAL", "COMPANY", "CUSTOM_RECORD") | yes | What kind of Lekaa object the card points at. Use URL for a plain web link. |
| `linkId` | string | yes | Id of the target object in this shop. For linkType URL this is the URL itself and must start with http:// or https://. · min length 1 · max length 2000 |
| `role` | enum("SOURCE", "RELATED", "RESULT") | no | SOURCE = the card was created out of this, RELATED = it refers to it, RESULT = it is the outcome of the work. |
| `label` | string | no | Short caption typed by a person. Mostly used with URL links. · max length 120 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/links" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"linkType":"PARTY","linkId":"example linkId"}'
```

#### `cards.mirror`

**POST /cards/{id}/mirror** - Reflect a card onto another board — one shared task, editable from either board. Not for cards that are already a mirror. 409 when its board is archived. · scope: `kanban.card.create` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `toBoardId` | string | yes | Board to reflect this card onto (must not be the card's own board). · min length 1 · max length 40 |
| `toColumnId` | string | no | Column on the target board. Defaults to the board's first column. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/mirror" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"toBoardId":"example toBoardId"}'
```

#### `cards.moveToBoard`

**POST /cards/{id}/move-to-board** - Move a card to another board of the same task board system. Needs the EDITOR role on both boards and the permissions kanban.card.create and kanban.card.delete as well (the card leaves its old board as if archived). People, dates, checklists, comments, attachments and links go with the card; it gets a new card number (`from` holds the old place). Labels are matched by name: a missing label is created on the target board when the caller may manage labels (`createdLabels`), otherwise it comes off the card (`droppedLabels`). Custom field values follow when the target board has a field with the same name and type; the others are kept but not shown until the card goes back (`hiddenFields`). Members of the target board can see everything on the card afterwards, and people who cannot see that board lose it: `unseenAssignees` lists the people responsible who stay on the card but cannot open it any more (null for an API key whose creator cannot open the target board). `activeMirrors` counts mirrors on other boards, whose members keep seeing the card. 409 when either board or the card is archived, the target column is at its WIP limit, the card is a mirrored card, or the target board already holds a mirror of it. `undoToken` for POST /undo takes the move back (5 minutes, single use; null when the key has no owning user) as long as nobody moved or archived the card since; labels created on the target board stay there. · scope: `kanban.card.move` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | yes | Board the card moves to (GET /boards: `viewerCan.createCard` says where this is possible). · min length 1 · max length 40 |
| `columnId` | string | no | Column of that board. Default: its first column. · min length 1 · max length 40 |
| `beforeCardId` | string or null | no | Put the card immediately before this card of the target column. Default: at the end. · max length 40 |
| `afterCardId` | string or null | no | Put the card immediately after this card. Ignored when beforeCardId is given. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/move-to-board" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"boardId":"example boardId"}'
```

#### `cards.move`

**POST /cards/{id}/move** - Move a card to another column and/or another position, by naming its new neighbours. `undoToken` for POST /undo (5 minutes, single use) puts it back in its old column and place with its old completion time; null when the card stayed in its column or the key has no owning user. 409 when its board is archived. · scope: `kanban.card.move` · write · AI tool: `kanban_move_card`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `toColumnId` | string | yes | Column the card ends up in (same board; for another board use POST /cards/{id}/move-to-board). · min length 1 · max length 40 |
| `beforeCardId` | string or null | no | Put the card immediately before this card. · max length 40 |
| `afterCardId` | string or null | no | Put the card immediately after this card. Ignored when beforeCardId is given. · max length 40 |
| `force` | boolean | no | Ignore the WIP limit of the target column. Requires the ADMIN role on the board. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/move" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"toColumnId":"col_456"}'
```

#### `cards.recurrence.set`

**PUT /cards/{id}/recurrence** - Set (or clear with null) the recurrence rule of a card. The card must already have a due date. 409 on a mirrored card (use the source card) and when setting a rule on a card that a repeating card created (use that card): it would never repeat. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rule` | string or null | yes | RRULE subset: FREQ=DAILY[;INTERVAL=n] | FREQ=WEEKLY;BYDAY=MO,TH[;INTERVAL=n] | FREQ=MONTHLY;BYMONTHDAY=d[;INTERVAL=n]. null clears the recurrence. · max length 120 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/recurrence" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"rule":"example rule"}'
```

#### `cards.reopen`

**POST /cards/{id}/reopen** - Take back 'done' on a card, however long ago it was completed. The card goes back to the last column it was in before the done column, or to the first column that is not a done column when that one is gone; the completion time is cleared. A card that is not done is left as it is (`changed: false`). 409 when that column is at its WIP limit or the card is archived: use POST /cards/{id}/move or /restore. 409 when its board is archived. · scope: `kanban.card.move` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/reopen" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.restore`

**POST /cards/{id}/restore** - Bring an archived card back onto the board, at the end of its column. A card that is not archived is left exactly as it is. 409 when its board is archived. · scope: `kanban.card.delete` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/cards/123/restore" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.unwatch`

**DELETE /cards/{id}/watch** - Stop watching a card. Unwatching a card that was not watched is a no-op. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/cards/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.watch`

**PUT /cards/{id}/watch** - Start watching a card: get notified of new comments, moves and archiving, and get its due date reminders, even when not assigned to it. On a mirrored card that means moves and archiving of the mirror and the due date reminders of the task, not new comments. Watching again is a no-op. 409 when its board is archived. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/cards/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `cards.update`

**PATCH /cards/{id}** - Change the title, description, dates or reminder of a card. `reminderSentAt` in the answer says when people were already reminded of the current due date: then changing only `reminderMinutesBefore` does not remind them again, moving `dueAt` does. Null for an API key in the cases listed in GET /cards/{id}/detail. 409 when its board is archived. · scope: `kanban.card.update` · write · AI tool: `kanban_update_card`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | no | min length 1 · max length 300 |
| `description` | string or null | no | Same format as in POST /boards/{id}/cards. null clears it. Sending back the value you read leaves it unchanged. · max length 20000 |
| `descriptionFormat` | enum("auto", "text") | no | How to read `description`. auto (default): HTML when it contains HTML tags, otherwise plain text. text: always plain text as a person typed it, so <b> stays on the card as those characters; - lists, **bold**, *italic* and links still work. |
| `dueAt` | string or null | no | ISO-8601 timestamp in UTC, for example 2026-10-05T10:00:00.000Z · format date-time |
| `startAt` | string or null | no | ISO-8601 timestamp in UTC, for example 2026-10-05T10:00:00.000Z · format date-time |
| `reminderMinutesBefore` | integer or null | no | Remind this many minutes before the due time. · min 0 · max 43200 |
| `ifContentVersion` | string | no | `contentVersion` from the read your change is based on. If the title, description, dates or reminder were changed since, nothing is written and the answer is 409 `state_conflict`: read the card again (`details`, when present, holds the current values). Moving the card or changing people or labels does not count. Leave out to write anyway. · min length 1 · max length 40 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/cards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `checklist-items.move`

**POST /checklist-items/{id}/move** - Reorder one item inside its checklist by naming its new neighbour. Returns the new position key. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `beforeItemId` | string or null | no | Put the item immediately before this item of the same checklist. · max length 40 |
| `afterItemId` | string or null | no | Put the item immediately after this item. Ignored when beforeItemId is given. Sending neither moves the item to the end. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/checklist-items/123/move" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `checklist-items.delete`

**DELETE /checklist-items/{id}** - Delete one checklist item. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/checklist-items/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `checklist-items.update`

**PATCH /checklist-items/{id}** - Change the text, assignee or due date of one checklist item, and/or tick it off. Sending only done just ticks it. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `text` | string | no | New text of the item. · min length 1 · max length 500 |
| `assigneeUserId` | string or null | no | New assignee. Send null to clear it. · max length 40 |
| `dueAt` | string or null | no | New due date. Send null to clear it. · format date-time |
| `done` | boolean | no | true ticks the item off, false un-ticks it. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/checklist-items/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `checklist-items.create`

**POST /checklists/{id}/items** - Add one item to the end of a checklist, optionally assigned to a person and with its own due date. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `text` | string | yes | What has to be done in this step. · min length 1 · max length 500 |
| `assigneeUserId` | string or null | no | Staff member responsible for this step. Must be a member of this shop. · max length 40 |
| `dueAt` | string or null | no | Due date and time of this step. · format date-time |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/checklists/123/items" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"text":"Call the supplier"}'
```

#### `checklists.delete`

**DELETE /checklists/{id}** - Delete a whole checklist and every item inside it. Items are removed for good, not archived. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/checklists/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `checklists.update`

**PATCH /checklists/{id}** - Rename one checklist. 409 when its board is archived. · scope: `kanban.card.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | yes | New name of the checklist. · min length 1 · max length 120 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/checklists/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"title":"Before the boat leaves"}'
```

#### `columns.move-all`

**POST /columns/{id}/move-all** - Move every active card of one column to the end of another column on the same board, keeping their order. 409 when its board is archived. · scope: `kanban.card.move` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `toColumnId` | string | yes | Column on the same board that all the cards move to. · min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/columns/123/move-all" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"toColumnId":"col_456"}'
```

#### `columns.move`

**POST /columns/{id}/move** - Move a column left or right. Without an anchor the column goes to the end of the board. 409 when its board is archived. · scope: `kanban.card.move` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `beforeColumnId` | string or null | no | Put this column immediately to the left of that column. · max length 40 |
| `afterColumnId` | string or null | no | Put this column immediately to the right of that column. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/columns/123/move" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `columns.restore`

**POST /columns/{id}/restore** - Bring an archived column back. It returns to the end of the board with the cards still attached to it. 409 when its board is archived. · scope: `kanban.column.create` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/columns/123/restore" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `columns.unwatch`

**DELETE /columns/{id}/watch** - Stop watching a column. Unwatching a column that was not watched is a no-op. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/columns/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `columns.watch`

**PUT /columns/{id}/watch** - Start watching a column: get notified of new comments, moves and archiving of every card in it. Due date reminders are not included, and these cards are not in the work summary e-mail either: both go to the people responsible for a card and to those who watch that card itself. Watching again is a no-op. 409 when its board is archived. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/kanban/columns/123/watch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `columns.update`

**PATCH /columns/{id}** - Rename a column, set its work-in-progress limit, or turn it into the done column. 409 when its board is archived. · scope: `kanban.column.create` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | New column name. · min length 1 · max length 60 |
| `wipLimit` | integer or null | no | How many cards may sit in this column at once. 0 or null = no limit. Requires the ADMIN role on that board. · min 0 · max 999 |
| `isDoneColumn` | boolean | no | Mark this column as the 'done' column: cards moved here are counted as completed. Requires the ADMIN role. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/columns/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `comments.delete`

**DELETE /comments/{id}** - Delete a comment. Allowed for the author of the comment, or for a key that holds the board member management scope (board ADMIN). 409 when its board is archived. · scope: `kanban.card.comment` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/comments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `comments.update`

**PATCH /comments/{id}** - Edit a comment. Only the author can edit their own words, so this works only on comments written by the user who created this API key. 409 when its board is archived. · scope: `kanban.card.comment` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `body` | string | yes | Comment text. Mention a person with the markup @[Name](userId); that person gets notified. · min length 1 · max length 5000 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/comments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"body":"Called the supplier, they answer tomorrow."}'
```

#### `fields.delete`

**DELETE /fields/{id}** - Delete a custom field. The value stored on every card is removed too; no card is deleted. Requires the ADMIN role. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/fields/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `fields.update`

**PATCH /fields/{id}** - Rename a field, change its SELECT choices / NUMBER unit, or toggle whether it shows on the card face. The field type itself cannot change. Requires the ADMIN role. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | New field name. Must stay unique inside the board. · min length 1 · max length 60 |
| `options` | object | no | SELECT choices / NUMBER unit and decimals. Replaces the previous options object. |
| `showOnCard` | boolean | no | - |
| `ifContentVersion` | string | no | `contentVersion` of the field you read. If its name, options or show-on-card setting changed since, nothing is written and the answer is 409 `state_conflict`: read GET /boards/{id}/fields again. Leave out to write anyway. · min length 1 · max length 40 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/fields/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `inbox.dismiss`

**POST /inbox/{id}/dismiss** - Close an inbox item without making a card. Only the owner of the inbox can do this, and only while the item is open; anything else is 404. A key also needs the scope kanban.card.create, and POST /inbox/{id}/reopen brings the item back. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/inbox/123/dismiss" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `inbox.move`

**POST /inbox/{id}/move** - Turn an inbox item into a real card on a board and close the inbox item. 409 when the board is archived; the item stays in the inbox. · scope: `kanban.card.create` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `boardId` | string | yes | Board the inbox item becomes a card on. · min length 1 · max length 40 |
| `columnId` | string | yes | Column of that board the card starts in. · min length 1 · max length 40 |
| `dueAt` | string or null | no | Due date and time, ISO-8601 UTC. · format date-time |
| `assigneeUserIds` | array of string | no | Extra people to assign, on top of the user this key was created by (who owns the inbox item). Everyone must be a member of this shop, otherwise 422 and the item stays in the inbox. · max 20 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/inbox/123/move" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"boardId":"example boardId","columnId":"col_123"}'
```

#### `inbox.reopen`

**POST /inbox/{id}/reopen** - Bring a dismissed inbox item back. Only the owner of the inbox can do this; anything else is 404. An item that is already open is returned as it is; one that became a card is 409. A key also needs the scope kanban.card.create. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/inbox/123/reopen" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `inbox.quickAdd`

**POST /inbox** - Jot a task into the personal inbox of the user this key was created by, to be sorted onto a board later. · scope: `kanban.card.create` · write · AI tool: `kanban_inbox_add`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | yes | What has to be done. Jotted down for later, not yet placed on any board. · min length 1 · max length 300 |
| `note` | string | no | Details, plain text. Becomes the description of the card when the item is moved to a board. · max length 5000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/inbox" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"title":"Service the rental regulators"}'
```

#### `labels.delete`

**DELETE /labels/{id}** - Delete a label for good. It is removed from every card that carried it (`cardsTouched`); no card is deleted. It cannot be restored. Requires the ADMIN role on the board; a key has it only with the scope kanban.board.member.manage. · scope: `kanban.label.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/labels/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `labels.update`

**PATCH /labels/{id}** - Rename a label or change its colour. Renaming updates every card that carries it. · scope: `kanban.label.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | New label name. Must stay unique inside the board. · min length 1 · max length 40 |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | no | New colour. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/labels/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.apiKeys.create`

**POST /settings/api-keys** - Create an API key bound to this task board system. rawKey is shown once and cannot be read again. Needs kanban.board.member.manage and api.key.create. Only for people; API keys get 403 human_confirmation_required. · scope: `kanban.board.member.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name to recognise the key by. · min length 1 · max length 120 |
| `bundle` | enum("kanban-read", "kanban-edit", "kanban-admin") | no | Permission set. Default kanban-read. |
| `ttlDays` | integer | no | Days until the key expires. Default 365, 0 = never. · min 0 · max 3650 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/settings/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear"}'
```

#### `settings.integrations.set`

**PATCH /settings/integrations** - Change the integration switches. Only the fields that are sent change. Everything is checked first: if any target board or column is refused, nothing is saved. Requires the shop owner or the kanban.automation.manage permission, and the ADMIN role on the target board of every switch that is turned on or edited, including a target that was set earlier. Turning a switch off does not need that role. Sending back what GET returned changes nothing: targets the caller cannot see are kept. · scope: `kanban.automation.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `openTaskFromChat` | object | no | - |
| `cardFromForm` | object | no | - |
| `cardFromApproval` | object | no | - |
| `closeCardOnDocApproved` | object | no | - |
| `cardOnLeave` | object | no | - |
| `cardOnVoidedSale` | object | no | - |
| `cardFromEmail` | object | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/settings/integrations" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `settings.notify.set`

**PATCH /settings/notifications** - Change the caller's own task board e-mail settings. Fields that are not sent keep their value. API keys get 403 person_required. · scope: `kanban.board.read` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `emailMode` | enum("OFF", "HOURLY", "INSTANT") | no | Notification e-mails: OFF, HOURLY (one bundle per hour) or INSTANT. |
| `digest` | enum("OFF", "DAILY", "WEEKLY") | no | Work summary e-mail: overdue, due today, due this week and newly assigned cards. Covers cards assigned to the caller and cards they watch directly, not every card of a watched board or column. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/settings/notifications" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `undo`

**POST /undo** - Undo completing, archiving or moving a card, moving it to another board, creating a label nobody used yet, or a whole bulk change (`restored` counts the cards taken back; `skipped` lists cards somebody changed since, which are left alone), with the `undoToken` that call returned. Works once, within 5 minutes, and only for the user it was issued to; otherwise 409 `state_conflict`. A key also needs the scope of the command being undone: kanban.card.move for complete, kanban.card.delete for archive, kanban.card.move, kanban.card.create and kanban.card.delete for a move to another board (people need these too), kanban.label.manage for a label. 409 when the board of the card is archived; the token stays valid. · scope: `kanban.board.read` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `token` | string | yes | `undoToken` from POST /cards/{id}/complete, POST /cards/{id}/move, POST /cards/{id}/move-to-board, DELETE /cards/{id}, POST /boards/{id}/labels or the two bulk calls. · min length 1 · max length 100 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/undo" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"token":"example token"}'
```

#### `views.delete`

**DELETE /views/{id}** - Delete a saved view. A private view may only be deleted by the key it belongs to; a team view needs the ADMIN role on that board. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/views/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `views.update`

**PATCH /views/{id}** - Rename a saved view or replace its configuration. A private view may only be changed by its owner (404 for everyone else); a team view needs the ADMIN role on that board. · scope: `kanban.board.read` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | New name. · min length 1 · max length 60 |
| `config` | object | no | Replaces the whole view configuration (same shape as in POST /boards/{id}/views). |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/kanban/views/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `views.system.create`

**POST /views** - Save filters, sorting and grouping of the cross-board overview as a named view. scope BOARD (the whole team) is only for the shop owner in person; API keys can save private views of the user who created the key. Known limit: at most 20 team views and 20 private views per person. This count is not yet kept per shop, so the limit can be reported even when this shop has fewer views. · scope: `kanban.board.read` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Name of the saved view. · min length 1 · max length 60 |
| `scope` | enum("PRIVATE", "BOARD") | no | PRIVATE (default, only the caller) or BOARD (the whole team - shop owner only). |
| `config` | object | yes | { view: 'table', filters?: { assignee, label, due, status, q, column, board }, sort?: 'due'|'created'|'updated'|'position', group?: 'board'|'assignee'|'due' }. filters.board is a comma-separated list of board ids. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/views" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rental gear","config":{}}'
```

### Danger operations

Hard to undo. On top of the write rules they need `confirm: true` and a `reason` of at least 5 characters. An AI agent must ask a human before calling these. 8 of the 139 operations.

#### `automation.rules.delete`

**DELETE /automation/rules/{id}** - Delete an automation rule for good. Its past runs stay in the run log. To stop a rule without losing it, turn it off instead. · scope: `kanban.automation.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the rule is being deleted. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/automation/rules/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `cards.bulkArchive`

**POST /boards/{id}/cards/bulk-archive** - Archive many cards of one board at once. Each can be brought back with POST /cards/{id}/restore. Cards that are already archived are left as they are and listed in `skipped`. `undoToken` for POST /undo (5 minutes, single use; null when nothing changed or the key has no owning user) takes the whole call back in one request: the cards return to their old place. The server works for about 45 seconds: cards it did not reach are listed in `remaining`, untouched; send them again in a new call with a new Idempotency-Key (each call has its own `undoToken`, so keep them all). If a call is cut off without an answer, repeat it with the same key first: idempotency_in_progress means it is still running, idempotency_outcome_unknown means part of the cards may be done - read the board, then send only the cards that still need the change with a new key. A key also needs the scope kanban.card.delete. 409 when its board is archived. · scope: `kanban.card.update` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `cardIds` | array of string | yes | Cards to change, all on this board. Up to 200. One id that is not on the board rejects the whole call, unless skipProblems is true. · max 200 items |
| `skipProblems` | boolean | no | false (default): one card that cannot take the change rejects the whole call. true: such cards are left alone and listed in `skipped` with the reason, the rest are changed. A card that is not on this board, whatever the cause, is reported the same way. |
| `reason` | string | yes | Why the cards are being archived. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/cards/bulk-archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"cardIds":[],"reason":"reason for the audit log","confirm":true}'
```

#### `boards.email.rotate`

**POST /boards/{id}/email/rotate** - Replace the secret e-mail address of a board. The old address stops working at once and cannot be brought back. Requires the ADMIN role on the board. · scope: `kanban.board.member.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the address is being replaced. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/kanban/boards/123/email/rotate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `boards.members.remove`

**DELETE /boards/{id}/members/{userId}** - Remove a member from a board. On a private board that person immediately stops seeing it. The last declared ADMIN of a board cannot be removed. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist. · scope: `kanban.board.member.manage` · danger

Path parameters: `id`, `userId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this person is being removed from the board. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/boards/123/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `boards.archive`

**DELETE /boards/{id}** - Archive a whole board. The board and everything on it disappears from the app until it is restored. Requires the ADMIN role on that board (the shop owner always has it). `changed` is false when it was already archived. · scope: `kanban.board.delete` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being archived. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/boards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `cards.archive`

**DELETE /cards/{id}** - Archive a card. It leaves the board and lives in the board archive until restored. The answer carries `undoToken` for POST /undo (5 minutes, single use; null when the key has no owning user). 409 when its board is archived. · scope: `kanban.card.delete` · danger · AI tool: `kanban_archive_card`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the card is being archived. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/cards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `columns.archive`

**DELETE /columns/{id}** - Archive a column. The column must be empty first: move its cards away with POST /columns/{id}/move-all. 409 when its board is archived. · scope: `kanban.column.delete` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being archived. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/columns/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `settings.apiKeys.revoke`

**DELETE /settings/api-keys/{id}** - Revoke an API key of this task board system. It stops working at once and cannot be restored. Keys that belong to the whole shop or to another system are 404 here. Needs kanban.board.member.manage and api.key.revoke. Only for people; API keys get 403 human_confirmation_required. · scope: `kanban.board.member.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the key is being revoked. Stored in the audit log. · min length 5 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/kanban/settings/api-keys/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

## AI tools

24 of these operations are also exposed to the SHARK assistant as tools of the `tasks` skill.
Read tools run straight away. Write and danger tools never run by themselves: they create a proposal that the shop owner confirms in the app, and only then the very same operation below is executed, with the confirming person's permissions and their name in the audit log. Danger tools need a second confirmation.

Tools carrying the destructive flag: `kanban_archive_card`.

| Tool | Operation | Class | Scope |
| --- | --- | --- | --- |
| `kanban_add_checklist` | `checklists.create` | write | `kanban.card.update` |
| `kanban_add_comment` | `comments.create` | write | `kanban.card.comment` |
| `kanban_archive_card` | `cards.archive` | danger | `kanban.card.delete` |
| `kanban_assign_card` | `cards.assignees.set` | write | `kanban.card.update` |
| `kanban_board_summary` | `boards.summary` | read | `kanban.board.read` |
| `kanban_card_detail` | `cards.detail` | read | `kanban.board.read` |
| `kanban_complete_card` | `cards.complete` | write | `kanban.card.move` |
| `kanban_create_board` | `boards.create` | write | `kanban.board.create` |
| `kanban_create_card` | `cards.create` | write | `kanban.card.create` |
| `kanban_get_board` | `boards.get` | read | `kanban.board.read` |
| `kanban_inbox_add` | `inbox.quickAdd` | write | `kanban.card.create` |
| `kanban_list_archived_boards` | `boards.archivedList` | read | `kanban.board.read` |
| `kanban_list_boards` | `boards.list` | read | `kanban.board.read` |
| `kanban_list_cards` | `cards.list` | read | `kanban.board.read` |
| `kanban_list_rules` | `automation.rules.list` | read | `kanban.board.read` |
| `kanban_move_card` | `cards.move` | write | `kanban.card.move` |
| `kanban_my_tasks` | `my-tasks` | read | `kanban.board.read` |
| `kanban_overdue_report` | `reports.overdue` | read | `kanban.report.view` |
| `kanban_restore_board` | `boards.restore` | write | `kanban.board.delete` |
| `kanban_search_cards` | `search` | read | `kanban.board.read` |
| `kanban_set_due` | `cards.setDue` | write | `kanban.card.update` |
| `kanban_set_labels` | `cards.labels.set` | write | `kanban.card.update` |
| `kanban_update_card` | `cards.update` | write | `kanban.card.update` |
| `kanban_workload_report` | `reports.workload` | read | `kanban.report.view` |

## AI agents

Bring your own model. The same tools the SHARK assistant uses are published as a skill manifest, so an outside agent (Claude, GPT, Gemini, an open model, an n8n flow) can drive the task boards with the shop owner's API key. Nothing here is a second API: every tool call lands on the operation of the same name listed above.

### Manifest

```bash
curl -sS "https://shark.in.th/api/v1/ai/skills" -H "Authorization: Bearer $SHARK_API_KEY"
curl -sS "https://shark.in.th/api/v1/ai/skills/tasks" -H "Authorization: Bearer $SHARK_API_KEY"
```

`GET https://shark.in.th/api/v1/ai/skills` lists the skills this shop can use. The task board skill is listed only when the shop has an active task board system and the key is allowed to call at least one of its tools. A shop without task boards, or a key whose scopes reach none of the tools, gets 404 from `https://shark.in.th/api/v1/ai/skills/tasks` - the same answer as a skill that does not exist, so nothing leaks about what is behind the wall.

`GET https://shark.in.th/api/v1/ai/skills/tasks` returns the 24 tools (11 read, 13 write or danger) in OpenAI function-calling shape, so they can be handed to the model without conversion:

```text
{ "id": "tasks", "label": "งานและบอร์ด", "summary": "...", "tools": [
  { "type": "function",
    "function": { "name": "kanban_my_tasks", "description": "...", "parameters": { ...JSON Schema... } },
    "write": false },
  ...
] }
```

`parameters` is the JSON Schema of that operation's input - the very schema the REST endpoint validates against - plus any path id (`boardId`, `cardId`, ...) as a required property and an optional `systemName` string for shops that run more than one task board system. Anthropic's shape is one field rename (`function.name` -> `name`, `function.parameters` -> `input_schema`). `write: true` marks a tool that changes data.

### Calling a tool

`POST https://shark.in.th/api/v1/ai/tools/<tool name>` with `{ "args": { ... } }`. Authentication is the same Bearer key as the REST API. Send `X-Shark-System: <system id>` when the key is not bound to one task board system. A key may only call the tools its scopes allow; anything else answers 403 with the missing scope in `hint`. An unknown tool name answers 404. Bad arguments never crash the call: the answer is still 200 and `result` carries a Thai `error` string the agent can read back to the user.

Rate limit on this lane: 60 calls per minute per key (429 with `retry-after`), independent of the REST limits above.

### Read tools run straight away

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/kanban_my_tasks" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{}}'
```

```json
{
  "tool": "kanban_my_tasks",
  "skill": "tasks",
  "write": false,
  "result": "{\"งานเลยกำหนด\":2,\"งานวันนี้\":5,\"งานสัปดาห์นี้\":11}"
}
```

`result` is a JSON string the model reads back to the user (the object above is shortened; the real answer carries the card rows as well).

### Write tools return a proposal, not a card

An outside agent can never change a board on its own, even with a valid key. A write or danger tool creates a **proposal** (`summary` is Thai, written for the owner) that the shop owner confirms in the SHARK app or website. Only then does the operation run, with the confirming person's permissions and their name in the audit log; danger tools ask a second time.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/kanban_create_card" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{"boardId":"brd_123","columnId":"col_123","title":"Service the rental regulators"}}'
```

```json
{
  "tool": "kanban_create_card",
  "skill": "tasks",
  "write": true,
  "pendingConfirmation": true,
  "conversationId": "cnv_8f2a",
  "result": "{\"proposalId\":\"prp_41c9\",\"summary\":\"สร้างการ์ดงาน · Service the rental regulators\",\"waiting\":\"user_confirm\"}"
}
```

Nothing exists on the board yet. The owner opens the conversation, reads the Thai summary and taps confirm; the card is then created. Tell the user the request is waiting for their confirmation - never report the card as created until a later read tool shows it.

If a card must be created without a human in the loop, use the REST operations above instead: they execute immediately, and the key's scopes are the only gate.

## Webhooks

Everything above is you calling SHARK. Webhooks are SHARK calling you: the shop owner adds an endpoint URL in the shop settings (Connections > External apps / API), ticks the events it wants, and gets a signing secret shown once.

Delivery is at least once and ordered by the moment the change was committed. Events are written inside the same database transaction as the change itself, so an event exists only if the change really happened, and a change never happens without its event. A delivery that does not answer 2xx within 5 seconds is retried up to 5 times with a growing delay, so **make your handler idempotent**: key on the ids in the payload.

Every event below fires wherever the change came from - a person dragging a card in the app, this REST API, or an automation rule. There is no separate "API only" event.

### Request format

`POST <your url>` with `Content-Type: application/json` and these headers:

| Header | Value |
| --- | --- |
| `X-Shark-Event` | The event type, for example `kanban.card.moved`. |
| `X-Shark-Signature` | `HMAC-SHA256(secret, raw request body)` as lowercase hex. |
| `X-Shark-Event-Id` | The event id (same as `id` in the body). It stays the same on every retry of that event - store it and drop duplicates. |

The body is always the same four fields (`id` = the event id, see `X-Shark-Event-Id`):

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.moved",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

`payload` never contains your shop id or task board system id: the endpoint already belongs to one shop. It also never carries card descriptions, comment text or customer names - only ids plus the short labels needed to route the event. Read the rest with the REST operations above. Instants are ISO-8601 UTC strings ending in `At`, the same convention as the REST API.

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
| `kanban.card.created` | A card was created, whichever way it was created (a person on the board, this REST API, an automation rule). |
| `kanban.card.moved` | A card moved to another column. Reordering inside the same column does not fire, on purpose: it would flood the queue. |
| `kanban.card.assigned` | Somebody became responsible for a card. One delivery per person added, so a card given to two people fires twice. |
| `kanban.card.completed` | A card entered the column flagged as the done column and got its `completedAt`. Fires next to `kanban.card.moved`, not instead of it. |
| `kanban.card.due_soon` | A card is approaching its due date. Declared so integrators can build their side now; the job that scans due dates ships with the reminders work, so nothing is delivered yet. |
| `kanban.card.overdue` | A card passed its due date. Same as above: declared now, delivered once the reminder job ships. |
| `kanban.checklist.completed` | The last open item of one checklist was ticked off. Fires on the transition only; ticking an already complete checklist again does nothing. |
| `kanban.comment.added` | A new comment was written on a card. `mentions` holds the user ids mentioned with the @[Name](userId) markup. |
| `kanban.card.archived` | A card was archived. Archiving, restoring and archiving again produces one delivery each time. |

#### `kanban.card.created`

A card was created, whichever way it was created (a person on the board, this REST API, an automation rule).

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.created",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "columnId": "cmf1col0001",
    "cardNo": 42,
    "title": "Service the rental regulators",
    "sourceType": "AUTOMATION"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.moved`

A card moved to another column. Reordering inside the same column does not fire, on purpose: it would flood the queue.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.moved",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "fromColumnId": "cmf1col0001",
    "toColumnId": "cmf1col0002",
    "cardNo": 42,
    "title": "Service the rental regulators"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.assigned`

Somebody became responsible for a card. One delivery per person added, so a card given to two people fires twice.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.assigned",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "assigneeUserId": "cmf1usr0001"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.completed`

A card entered the column flagged as the done column and got its `completedAt`. Fires next to `kanban.card.moved`, not instead of it.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.completed",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "columnId": "cmf1col0003",
    "cardNo": 42,
    "completedAt": "2026-09-06T09:15:00.000Z"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.due_soon`

> **Not delivered yet.** The event type is registered so you can subscribe and build your handler, but no code path emits it in this release.

A card is approaching its due date. Declared so integrators can build their side now; the job that scans due dates ships with the reminders work, so nothing is delivered yet.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.due_soon",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "dueAt": "2026-09-07T10:00:00.000Z",
    "assigneeUserIds": [
      "cmf1usr0001"
    ]
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.overdue`

> **Not delivered yet.** The event type is registered so you can subscribe and build your handler, but no code path emits it in this release.

A card passed its due date. Same as above: declared now, delivered once the reminder job ships.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.overdue",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "dueAt": "2026-09-05T10:00:00.000Z",
    "overdueDays": 1
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.checklist.completed`

The last open item of one checklist was ticked off. Fires on the transition only; ticking an already complete checklist again does nothing.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.checklist.completed",
  "payload": {
    "checklistId": "cmf1chk0001",
    "cardId": "cmf1crd0001"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.comment.added`

A new comment was written on a card. `mentions` holds the user ids mentioned with the @[Name](userId) markup.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.comment.added",
  "payload": {
    "commentId": "cmf1cmt0001",
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "authorUserId": "cmf1usr0001",
    "mentions": [
      "cmf1usr0002"
    ]
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

#### `kanban.card.archived`

A card was archived. Archiving, restoring and archiving again produces one delivery each time.

```json
{
  "id": "cmf1evt0001",
  "type": "kanban.card.archived",
  "payload": {
    "cardId": "cmf1crd0001",
    "boardId": "cmf1brd0001",
    "cardNo": 42,
    "title": "Service the rental regulators"
  },
  "sentAt": "2026-09-06T09:15:00.000Z"
}
```

## Changes

What changed in this contract, newest first. Dates are Thai time.

### 2027-01-02 - notices of automation rules wait for the morning

- **`morningNotice`** in `GET /boards/{id}/automation/runs` is now also set for overdue rules and due date rules, on every card, and for rules woken by what they did. Before, only cards created by a repeating task had it. The values are the same.
- **Given up in the evening:** a notice still waiting when the shop's evening comes is not sent at all. The run then has `status: "FAILED"`, a reason in `detail`, and `morningNotice: "notSent"`, or `"sent"` when some people had already received it. Before, it could still go out for 24 hours.
- **Cards these rules create for somebody:** the card, its assignee and its webhook events appear at once as before; only the assignment notice to the person waits for the morning. Like the assignment notice of a repeating task's card, it is given up when it is still waiting at the shop's evening. That is not visible through this API.
- **`data` in `GET /boards/{id}/activity` and `GET /cards/{id}/activity`:** what a rule of the nightly round did to an ordinary card (created, moved, completed, moved the due date and so on) can carry `atBirth: true` and `noticesWaitUntil` (ISO-8601), and a card it created for somebody `assignNotice: "morning"`. Before, only cards of a repeating task had them. Ignore them if you do not need them.
- **Notices about HR cards** (leave and similar) never carry the card's title any more, whoever or whatever caused them (rules, assignments, followers, mentions). The title in API answers is unchanged.

### 2027-01-01 - board members and staff contact details

- **Removed:** `email` in `GET /boards/{id}/members`. It used to be sent to keys holding `kanban.board.member.manage`. Match people by `userId`.
- **404 instead of 200** when the person who created the key cannot open the board themselves: `GET` and `POST /boards/{id}/members`, `PATCH` and `DELETE /boards/{id}/members/{userId}`, `GET /boards/{id}/access-preview`, and `PATCH /boards/{id}` when it sends `visibility` or `unitId`. The answer is the same as for a board that does not exist. A key with no recorded creator only reaches member data of boards open to the whole shop: create a new key to fix that.
- **Left out or null for the same keys:** membership entries in `GET /boards/{id}/activity`; `unseenAssignees` in `POST /cards/{id}/move-to-board`; `skipped` in `POST /automation/buttons/{id}/run`; `skippedSteps` and `morningNotice` in `GET /boards/{id}/automation/runs`; `reminderSentAt` in `GET /cards/{id}`, `GET /cards/{id}/detail`, `PATCH /cards/{id}` and `POST /cards/{id}/due`, also when the card is mirrored on, or was moved from, a board that person cannot open. Null therefore no longer always means "not reminded yet".
- **`updatedAt` of a card** no longer moves when a due date reminder is sent. A reminder is not a change to the card.
- **Names:** a display name that contains a phone number (nine digits or more in a row, separators ignored; any such number counts, so a long staff code or two dates in a name do too) is replaced by a placeholder ending in the last four characters of the user id, like names that are an e-mail address already were. The same goes for names inside `@[name](userId)` in comments and in the texts of automation rules.

## Glossary (Thai <-> English task board terms)

Field names and codes in this API are English. This table maps them to the Thai words a shop owner or a staff member uses.

| ไทย | English | In the API |
| --- | --- | --- |
| ระบบบอร์ดงาน | task board system (AppSystem of type KANBAN) | `X-Shark-System` |
| บอร์ด | board | `/boards` |
| คอลัมน์ / รายการ | column (list) | `/columns` |
| การ์ดงาน | card | `/cards` |
| เลขการ์ด | card number inside the board | `cardNo` |
| ตำแหน่งในคอลัมน์ | fractional index position | `position` |
| คอลัมน์ 'เสร็จ' | done column | `isDoneColumn` |
| เพดานงานค้าง | work in progress limit | `wipLimit` |
| ผู้รับผิดชอบ | assignee | `assigneeUserId` / `userIds` |
| ป้ายกำกับ | label | `/labels` |
| เช็คลิสต์ / รายการย่อย | checklist / checklist item | `/checklists` / `/checklist-items` |
| ความเห็น | comment | `/cards/{id}/comments` |
| ไฟล์แนบ | attachment | `/cards/{id}/attachments` |
| ภาพหน้าปกการ์ด | card cover | `PUT /cards/{id}/cover` |
| กำหนดส่ง | due date | `dueAt` |
| เก็บเข้าคลัง | archive | `status: ARCHIVED` · danger operations |
| กู้คืน | restore | `/restore` |
| บอร์ดส่วนตัว / ทั้งร้าน | private / tenant wide board | `visibility` |
| สาขา | business unit (branch) | `unitId` |
| เทมเพลตบอร์ด | board template | `GET /templates` · `template` |
| งานของฉัน | task inbox of one person | `GET /my-tasks` |
