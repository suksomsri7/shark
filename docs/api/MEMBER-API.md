# Lekaa Member API

Machine readable contract: `/api/v1/member/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `https://shark.in.th/api/v1/member` - contract version 1.0.0 - 223 operations.
Generated from the operation registry by `scripts/gen-member-api-docs.mts`. Do not edit by hand: run the script.

## Who this is for

- **AI agents** working with a shop's members on behalf of its owner. Read the Conventions and the Error codes table first: every failure has a stable `code` to branch on, and `message_th` is already worded for a Thai shop owner, so it can be shown as is.
- **Developers** wiring another system into the membership (a website signup form, a POS of your own, a marketplace connector, a loyalty screen, a nightly report). Everything in this document is generated from the same registry the live API dispatches from, so nothing here can drift from the running code.

**Before anything else: this API carries personal data.** Names, phone numbers, birthdays, and whatever the shop decided to keep about its customers. Keys are per shop and per system, every read of a sensitive field is logged, and the shop can be asked by its customers to prove who saw what. Take only the fields you need, keep them no longer than you must, and never move them to a third party the shop did not name.

## Authentication and scopes

Send `Authorization: Bearer <api key>`. Keys are created by the shop owner in the member settings (Members > Settings > API); the raw key is shown once.

A key carries a list of scopes. Scopes are the same permission keys the human roles use, so a key can never do more than a person could. Bundles are ready made sets; the owner can still tick single scopes on top.

| Bundle | What it can do | Scopes |
| --- | --- | --- |
| `member-read` | Read the member system: members and their custom fields, tiers, points, loyalty cards, promotions, reviews and the acquisition report. Never sees sensitive member data, and writes nothing. | `member.customer.read` `member.tier.read` `member.point.read` `member.loyalty.read` `member.promo.read` `member.review.read` `member.report.view` |
| `member-operate` | Everything in member-read plus the counter work: register and edit members, import them, stamp loyalty cards, hand out rewards, issue promotions, adjust points and reply to reviews. Still never sees sensitive member data. | `member.customer.read` `member.tier.read` `member.point.read` `member.loyalty.read` `member.promo.read` `member.review.read` `member.report.view` `member.customer.create` `member.customer.update` `member.customer.import` `member.loyalty.stamp` `member.loyalty.fulfil` `member.promo.issue` `member.point.adjust` `member.review.reply` `member.giftcard.sell` |
| `member-admin` | Every member permission: settings and custom fields, privacy and PDPA, tiers and their rules, gift cards, erasing a member, and managing the member API keys. This is the only bundle that can see sensitive member data, and only as far as the shop's own policy allows. | `member.customer.read` `member.tier.read` `member.point.read` `member.loyalty.read` `member.promo.read` `member.review.read` `member.report.view` `member.customer.create` `member.customer.update` `member.customer.import` `member.loyalty.stamp` `member.loyalty.fulfil` `member.promo.issue` `member.point.adjust` `member.review.reply` `member.giftcard.sell` `member.customer.merge` `member.customer.export` `member.customer.delete` `member.sensitive.read` `member.tier.manage` `member.tier.setManual` `member.point.transfer` `member.loyalty.manage` `member.promo.manage` `member.giftcard.manage` `member.referral.manage` `member.settings.manage` `member.privacy.manage` `member.api.manage` `member.tier.update` `member.plan.create` `member.plan.update` `member.subscription.create` `member.subscription.cancel` |

### Sensitive data and the bundle

A shop can mark any section or field of the member profile as **sensitive**: health notes, an emergency contact, anything it decides. Who may open those is a policy the shop owns (by role, by HR position, by department, optionally only inside the viewer's own branch), and every view is written to an access log.

| Bundle | Sensitive fields |
| --- | --- |
| `member-read` | Never. The section comes back as `visible: false` with no values at all. |
| `member-operate` | Never, same as above. |
| `member-admin` | Only when the shop's own policy allows it. |

This is not a scope you can add: it is decided by the bundle, on purpose. An integration that needs a health note has to be run by a person the shop trusted with it, not by a key left in a config file.

A key also **sees every member of the system it is bound to**, across branches: the shop owner issued the key and chose its scopes. A member of another shop, or of another member system, answers 404 - never 403.

A key is normally bound to one member system. If it is not, every call must carry `X-Shark-System: <AppSystem id>`. Calls that need a scope the key lacks fail with 403 `scope_missing` and the missing scope in `hint`.

## Conventions

These are the rules of the module, copied verbatim from the contract description in `/api/v1/member/openapi.json`:

REST API for the Lekaa membership module. One API key works inside one member system (AppSystem of type MEMBER) and sees every member of that system.

Conventions that apply to every operation:
1. Authentication is `Authorization: Bearer <api key>`. The key carries its own scopes; an operation returns 403 `scope_missing` when the key lacks the scope listed as `x-shark-scope`.
2. A key belongs to one of three bundles. `member-read` may only read. `member-operate` may also register and edit members, stamp loyalty cards, issue promotions and adjust points. `member-admin` may do everything, including settings, privacy and tiers.
3. **Read and operate keys never see sensitive member data.** Sections and fields the shop marked as sensitive (health notes, emergency contacts, anything under a sensitive section) come back as `visible: false` with no values at all - not even for a shop owner's own key, unless that key holds the admin bundle. An admin key is then still filtered by the shop's own sensitive-access policy.
4. `X-Shark-System` selects the member system and is only needed when the key is not bound to one; if the key is bound and the header disagrees, the call fails with 403 `system_mismatch`.
5. Timestamps are ISO-8601 strings in UTC (`createdAt`, `lastActivityAt`, `linkedAt`). Money is in satang (`*Satang`, 100 satang = 1 baht) and points are whole numbers.
6. Phone numbers come back masked (`081-xxx-1234`) on list rows and on every card-sized shape, and identifiers of outside channels (`externalId` of a LINE or WhatsApp identity) are always masked. Send the full value when you write; you get the masked one back when you read.
7. Custom fields travel as `fields: { "<field key>": value }` in both directions. Field keys, types and choices come from `GET /fields/layout`; a value that does not fit its field fails with 422 `validation` and the field key in `details[]`.
8. Channels are a registry, not a fixed enum: read `GET /channels` for the keys accepted by consents, identities and attribution. A channel with `connected: false` still accepts an identity and a consent, but the shop cannot send messages through it yet.
9. Every write (POST, PATCH, PUT, DELETE) requires an `Idempotency-Key` header. Retrying with the same key and the same body replays the stored response with header `Idempotent-Replayed: true`; the same key with a different body fails with 409 `idempotency_conflict`.
10. Operations marked `x-shark-kind: danger` are hard to undo (merging two members, erasing a member under PDPA, forcing a tier by hand). They additionally require `confirm: true` (a real boolean) and a `reason` of at least 5 characters in the body; the reason is stored in the audit log. Some of them answer `{ applied: false, pending: true, approvalRequestId }` instead of doing the work, when the shop routes that action through its approval chain.
11. Success is `{ data, page?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - see the `Error` schema for every code. `requestId` is also returned in the `X-Request-Id` header; quote it when reporting a problem.
12. A member the key cannot see answers 404 `not_found`, never 403 - the API never confirms that somebody is a member of another shop or of a branch this key does not cover.
13. Rate limits are per key and per class: 600 reads and 600 writes per minute, 60 reports per minute. A 429 response carries `Retry-After`; successful responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`.
14. Operations under `/me` belong to the customer themself (the LIFF and in-app self-service lane). They need a customer session token, which starts with `cs_` and is sent the same way: `Authorization: Bearer cs_...`. A shop API key calling them gets 401 `customer_session_required` and no scope opens that lane; the mirror also holds, a customer session calling any other path gets 403 `customer_scope`.
15. Some list operations can also render CSV: send `Accept: text/csv` and, when the operation lists `text/csv` under its 200 response, you get `text/csv; charset=utf-8` with a UTF-8 BOM and `Content-Disposition: attachment` instead of the JSON envelope. Every cell is safe against spreadsheet formula injection.
16. Outgoing webhooks. The shop can subscribe an endpoint to any of these events: `member.created`, `member.updated`, `member.merged`, `member.identity.linked`, `member.tier.changed`, `member.tier.at_risk`, `member.consent.changed`, `point.earned`, `point.burned`, `point.expiring`, `point.expired`, `point.transferred`, `giftcard.sold`, `giftcard.used`, `stamp.added`, `stamp.completed`, `stamp.expired`, `reward.redeemed`, `reward.fulfilled`, `voucher.issued`, `voucher.used`, `voucher.expiring`, `voucher.expired`, `member.birthday.upcoming`, `member.inactive`, `member.tier.review_due`, `campaign.sent`, `review.requested`, `review.received`, `review.replied`, `referral.joined`, `referral.converted`, `member.erased`, `member.sensitive.viewed`. Each delivery is `POST` with `X-Shark-Event`, a body of `{ id, type, payload, sentAt }` and header `X-Shark-Signature` = HMAC-SHA256 of the raw body with the endpoint secret, lowercase hex. Delivery is at least once (5 retries), so handlers must be idempotent. `id` (also sent as header `X-Shark-Event-Id`) is the event id and stays the same on every retry of that event - use it to drop duplicates. Redirects (3xx) are not followed and count as a failed delivery: register the final URL. Full list with one example body per event: docs/api/MEMBER-API.md, section Webhooks.
17. Operations under `/join/{tenantSlug}` are the public signup lane used by the shop's signup page and app: no API key, no customer session, rate limited per network, `Idempotency-Key` optional. The flow is form -> start (one time code) -> verify -> complete; verify and complete hand back a customer session `cs_...` that works on `/me` right away. The phone or email of a new member always comes from the verified code, never from the body.
18. Every answer uses the same envelope, including creations: HTTP 200 and the created record in `data` (there is no 201).
19. Staff names are shown, but never carry contact details. Wherever an answer names a staff member (`owner.name`, `ownerName`, `actor.name`, `userName`, `repliedByName`, `staff.name`, `fulfilledBy.name`, `fulfilledByName`, `data.staffName` and the text of appointment entries in a timeline, lookup fields that point at staff), a person who has no name set, or whose name is an e-mail address or a phone number, comes back as `ผู้ใช้` (Thai for "user"). Tell people apart by their id, not by this text.

### Shapes of a reply

- **`GET /members` pages.** `data` is `{ items, total, page, take }`; ask for the next page with `page=2`. `take` is 1-100 (default 50). Other lists answer `{ items, total }` in `data` without paging.
- **Custom fields travel in `fields`.** Both directions, keyed by the field key from `GET /fields/layout`. A profile read groups them into `sections[]` instead, because a section can be hidden as a whole.
- **No `Date` objects and no shop ids leak out.** Timestamps are ISO-8601 UTC strings or `null`; `tenantId` and `systemId` are never echoed back - the key already knows where it is.
- **Personal identifiers come back reduced.** `phoneMasked` on every card sized shape, and the `externalId` of a linked channel account is masked. The full phone is on the profile itself, for the operations that legitimately need it.
- **CSV.** One operation renders CSV when asked with `Accept: text/csv`: `GET /members`. `GET /reports/{tab}/csv` is always a CSV file, no header needed (download links and spreadsheets cannot set one). The file is UTF-8 with a BOM and comes back as an attachment instead of the JSON envelope. `POST /members/export` is the other way out: it returns the CSV inline in `csv` and is audited.
- **Some writes answer "waiting".** When the shop routes an action through its approval chain, the reply is `{ applied: false, pending: true, approvalRequestId }` with HTTP 200. The work has **not** happened; somebody in the shop has to approve it. Poll the member, or subscribe to the matching webhook, instead of assuming success.

## Signup lane (no API key)

The shop's signup page (LINE LIFF, the website, the customer app) lets a person become a member on their own. These operations need **no API key and no customer session**; the shop is chosen by `tenantSlug` in the path, calls are rate limited per network, and `Idempotency-Key` is optional (every step already works once only).

| Step | Operation | What it does |
| --- | --- | --- |
| 1 | `GET /join/{tenantSlug}/form` | The shop's signup form: the fields a new member fills in (with `required`), the 4 consent channels (LINE, EMAIL, SMS, PUSH), the privacy policy version to accept (0 = none published), the welcome points and whether the referral programme is on. |
| 2 | `POST /join/{tenantSlug}/start` | Send a one time code to a phone number or email to start signing up. |
| 3 | `POST /join/{tenantSlug}/verify` | Check the one time code. |
| 4 | `POST /join/{tenantSlug}/complete` | Finish signing up with the `joinToken`: the form fields, consent per channel, the accepted policy version (must be the current one), an optional referral code and `src`. |

Rules worth knowing before you build a signup page on top of it:

- `start` answers the same way for a new person and for an existing member, so the page cannot be used to find out who is a member. At most 3 codes per phone or email and 10 per network every 10 minutes.
- `verify` either signs an existing member straight in (`existing: true` and a customer session `token`, `cs_...`) or hands out a `joinToken` (`jt_...`, 15 minutes, single use). Five wrong codes lock that code; ask for a new one.
- `complete` takes the phone or email from the verified code, never from the body. It checks the form against the shop's own fields (`required` ones must be filled), the policy version (must be the one currently in force; 0 when the shop has none) and the referral code. Anything wrong answers 400 and **leaves the joinToken usable**, so the person only fixes the field.
- The new member is recorded with source `LIFF`, consent per channel as sent, attribution to the acquisition link given in `src`, and the shop's welcome points. The returned `token` works on every `/me` operation right away.
- `lineUserId` in the body is only recorded for staff; linking a LINE account needs a server that verified the LIFF id token.

## Error codes

Branch on `error.code`, never on the message text. The list is shared by every SHARK REST module, so a few codes below can only come from another module; they are marked as such.

| Code | HTTP | Meaning | What to do |
| --- | --- | --- | --- |
| `unauthorized` | 401 | No `Authorization: Bearer` header, or the key is unknown or revoked. | Check the header spelling and that the key was not revoked in the member settings. |
| `key_expired` | 401 | The key was valid but its expiry date has passed. | Rotate the key in the member settings; the old key stops working immediately. |
| `system_required` | 400 | The key is not bound to one member system and no `X-Shark-System` header was sent. | Send `X-Shark-System: <AppSystem id>`, or use a key that is bound to a single system. |
| `system_mismatch` | 403 | `X-Shark-System` points at a different system than the key is bound to, or at a system that is not a member system of this shop. | Drop the header, or send the id the key is bound to. |
| `scope_missing` | 403 | The key does not hold the scope this operation needs. | Read `hint` for the exact scope name, then add it to the key (or pick a wider bundle) and retry. |
| `invalid_json` | 400 | The request body is not parseable JSON. | Send valid JSON and `Content-Type: application/json`. |
| `validation` | 422 | The payload did not match the schema. `details[]` lists every offending field, custom fields included. | Fix the fields in `details[]`. Unknown fields are rejected on purpose, so check spelling against `GET /fields/layout` too. |
| `idempotency_required` | 400 | A write was sent without the `Idempotency-Key` header. | Generate one key per logical attempt (a UUID is fine) and send it. |
| `idempotency_conflict` | 409 | The same `Idempotency-Key` was reused with a different body. | Use a fresh key for a different request; reuse the old key only to retry the identical one. |
| `idempotency_in_progress` | 409 | A request with this key is still running. | Wait a moment and retry with the same key; you will get the original response. |
| `confirm_required` | 409 | A danger operation was called without `confirm: true`. | Ask a human first, then resend with `confirm: true` and a `reason`. |
| `customer_session_required` | 401 | An operation under `/me` was called with a shop API key. That lane belongs to the customer and needs a customer session (LIFF or the mobile app). | Use the shop-facing operation instead: `/members/{id}` reads the same person on behalf of the shop. |
| `customer_scope` | 403 | A customer session (`Authorization: Bearer cs_...`) called an operation that belongs to the shop, for example another member's points or the member list. The customer lane is `/me` and nothing else. | Call `/me/...` instead, or use a shop API key for shop-facing work. Signing in again does not help. |
| `not_found` | 404 | No such operation, or the member, field, tier, policy or link does not exist inside this member system. A member of another shop, or one outside the branches this key covers, answers this too, never 403. | Check the path against this document, and that the id belongs to the same system the key is bound to. |
| `method_not_allowed` | 405 | The path exists but not with this HTTP method. The `Allow` header lists what works. | Use one of the methods in `Allow`. |
| `rate_limited` | 429 | Too many calls for this key: 600 reads or 600 writes per minute, 60 reports per minute. | Wait `Retry-After` seconds and retry; watch `X-RateLimit-Remaining` against `X-RateLimit-Limit` to slow down before you hit it. |
| `period_locked` | 409 | Accounting specific (a closed accounting period). The member module never returns this code. | Nothing to do here; it cannot happen on a member endpoint. |
| `state_conflict` | 409 | The record is not in a state that allows this: the member was already merged into somebody else, the tier is archived, or an erase request for that member is already waiting. | Read the current state first (`GET /members/{id}`). A member with `mergedIntoId` set has moved; work with the surviving record. |
| `duplicate` | 409 | A conflicting record already exists: the channel account you are linking belongs to another member, or a field marked unique already holds that value. | Read the conflict out of `message_th`, then either work with the existing member or merge the two. |
| `forbidden` | 403 | The operation is refused by a business rule, not by the scope check: merging and unlinking need a key of the admin bundle, and exporting needs `member.customer.export`. | Read `message_en`. A wider bundle (`member-admin`) usually fixes it. |
| `unprocessable` | 422 | The request was understood but cannot be completed as asked, for example importing more rows than the limit, or moving a member to a tier they already hold. | Read `message_en` and `message_th`; the Thai message is safe to show to the shop owner. |
| `upstream_unavailable` | 503 | An external service an operation depends on is not configured or not reachable right now. | Retry later; this is not caused by the request itself. |
| `idempotency_outcome_unknown` | 409 | A temporary database or network failure hit the request after it had started, so it is unknown whether it took effect. The key is kept in this state until it expires (24 h); retries with the same key return this answer and never run the request again. | Check whether the record exists (read or list it). If it does not, send the request again with a NEW `Idempotency-Key`; never reuse this key for a retry. |
| `legal_ack_required` | 409 | The action has legal warnings (Thai tax or consumer rules) that a person must read and accept first. Nothing was written. `error.warnings[]` lists each warning: `code`, `messageTh`, `citation`, `tag` (V, V2, S or U confidence) and `checkedAt`. Warnings are system defaults based on research, not legal advice. | Show the warnings to the user. If they accept, resend the same request with `acknowledge` listing the warning codes (the same `Idempotency-Key` is fine). Who accepted is recorded in the audit log. |
| `human_confirmation_required` | 403 | HR module only. This API never returns this code. | Nothing to do here. |
| `person_required` | 403 | HR module only. This API never returns this code. | Nothing to do here. |

## Operations

### Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written, nothing is audited. 101 of the 223 operations.

#### `apikeys.list`

**GET /api-keys** - Active API keys bound to this member system: name, first characters, bundle, scopes, expiry and last use. Raw keys are never returned. · scope: `member.api.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `campaigns.preview`

**POST /campaigns/{id}/preview** - What would happen if the campaign were sent now: audience, how many would actually receive it, holdout, split by channel, maximum cost in satang, expected use rate and today's remaining message quota. Changes nothing. · scope: `member.promo.read` · read · AI tool: `campaign_preview`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/campaigns/123/preview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `campaigns.stats`

**GET /campaigns/{id}/stats** - Results per variant and for the holdout group (sent, opened, used, sales, cost, ROI) plus the uplift over the holdout. Recomputed from the recipients on every call. · scope: `member.promo.read` · read · AI tool: `campaign_stats`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/campaigns/123/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `campaigns.get`

**GET /campaigns/{id}** - One campaign: status, target segment, channels, message content, variant B, holdout, attached voucher and schedule. `audience` is the frozen audience the send will really use: `kind` (`everyone`, `definition`, `segment`, `legacy`, or `unreadable` - it cannot be sent until a new audience is saved), its `definition` when there is one, and a Thai sentence in `summary_th`. While messages are going out `sending` is `true`; `status` changes to `SENT` (with `sentAt`) only when the last message is out. `note` and `note_th` appear when a scheduled campaign will not be sent, or went back to draft, because whoever scheduled it is unknown, left the shop or can no longer manage campaigns, or because the attached voucher template was changed after the campaign was scheduled. `voucherMark` is a fingerprint of the attached voucher template as it is now (`null` when there is none, or when you may not see templates); send it back as `expectedVoucherMark`. · scope: `member.promo.read` · read · AI tool: `campaign_get`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/campaigns/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `campaigns.list`

**GET /campaigns** - Campaigns of this member system with their results per row: audience, sent, opened, used, sales, cost and ROI. · scope: `member.promo.read` · read · AI tool: `campaign_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/campaigns" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `channels.list`

**GET /channels** - The shop's channel registry: every channel that can carry an identity, a consent or an attribution, with whether the shop has actually connected it. · scope: `member.customer.read` · read · AI tool: `member_channels`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/channels" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `coupons.validate`

**POST /coupons/validate** - Can this code be used on this amount by this member, and how much does it take off? Writes nothing and never reserves the code, so a busy counter may still lose the last use to somebody else. · scope: `member.promo.read` · read

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes | min length 1 · max length 40 |
| `amountSatang` | integer | yes | min 0 |
| `customerId` | string or null | no | Required when the coupon has a per member limit. · max length 40 |
| `unitId` | string or null | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/coupons/validate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"code":"example code","amountSatang":0}'
```

#### `coupons.list`

**GET /coupons** - The shop's discount codes with their limits, how many times they were used and when they run out. · scope: `member.promo.manage` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `activeOnly` | boolean | no | Only codes that are switched on. Default false. |
| `unitId` | string | no | Branch whose coupon system to read. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/coupons" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `fields.layout`

**GET /fields/layout** - Every section and field of the member profile, in display order: the exact shape to build a signup or edit form from, including types, choices, validation flags and which fields are sensitive. · scope: `member.customer.read` · read · AI tool: `member_field_layout`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `audience` | enum("staff", "customer") | no | `customer` returns only what the shop lets customers see and edit. Default `staff`. |
| `includeArchived` | boolean | no | Include fields that were archived (their stored values still exist). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/fields/layout" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `giftcards.balance`

**GET /giftcards/{number}/balance** - What is left on a card, when it expires, whether it is usable and whether it can be topped up. No PIN needed, and the answer never says whose card it is. A number that is not a card of this member system answers `null`. Lookups are capped (30 a minute and 500 a day per caller, 3000 a day per shop; 429 above that) because the answer reveals whether a number exists. · scope: `member.customer.read` · read · AI tool: `member_giftcard_balance`

Path parameters: `number` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/giftcards/123/balance" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `giftcards.postings.pending`

**GET /giftcards/postings/pending** - Gift card sales and top-ups whose money was taken but which are not in the accounting book yet, oldest first (up to 200; `total` counts them all). `reason` says why: `not_tried`, `temporary` and `waiting_sale` are retried by the daily job; `period_closed`, `legal_ack`, `book_unlinked` and `rejected` need a person to fix the cause (the job keeps retrying, at most 7 days apart); `needs_decision` is never posted on its own, because the shop may already have booked it by hand, there is no proof it was meant to be booked, or its point of sale was linked to another book after the money was taken (`message` says so); `sale_excluded` is a top-up of a card whose sale was marked as not to be posted. `needsAction: true` means a person has to act. Answer a row with `giftcards.postings.post` or `giftcards.postings.dismiss`. `status=dismissed` lists the rows marked as not to be posted, with the reason given in `message`. Cards sold while posting to the book was off, or before the point of sale was linked to a book, are not listed: they are never posted. · scope: `member.giftcard.manage` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("open", "dismissed") | no | Default `open`. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/giftcards/postings/pending" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `giftcards.settings.get`

**GET /giftcards/settings** - Gift card settings: whether they are sold at all, how long they last, the preset values, whether sales are posted to the accounting book, and the type of card sold for VAT (`vatTiming`). · scope: `member.giftcard.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/giftcards/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `giftcards.list`

**GET /giftcards** - Gift cards of this shop with the money numbers that matter: sold this month, still outstanding (the shop's liability) and spent this month. An API key gets the full card number in `number` next to `numberMasked`; an AI caller gets both masked, and `q` then matches a card only when the number is complete and each search with a complete number counts as a card lookup (same caps as `giftcards.balance`, 429 above them) - work with the `id` instead. · scope: `member.giftcard.manage` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "DEPLETED", "EXPIRED", "SUSPENDED") | no | - |
| `q` | string | no | Match on card number. AI callers see masked numbers: only a complete number matches, refer to a card by its id. · max length 60 |
| `take` | integer | no | min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/giftcards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `join.form`

**GET /join/{tenantSlug}/form** - Public, no key. The shop's signup form: the fields a new member fills in (with `required`), the 4 consent channels (LINE, EMAIL, SMS, PUSH), the privacy policy version to accept (0 = none published), the welcome points and whether the referral programme is on. · scope: public (no key) · read

Path parameters: `tenantSlug` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/join/my-shop/form"
```

#### `journeys.runs`

**GET /journeys/{id}/runs** - The latest members who went through the journey in the window: when they entered, the step they are at, its status and whether they used what they got. · scope: `member.promo.read` · read · AI tool: `journey_runs`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days (default 30). · min 1 · max 365 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/journeys/123/runs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journeys.stats`

**GET /journeys/{id}/stats** - Results of a journey over a window: members who entered, count per step, holdout conversion, sent/used/sales/cost/ROI, uplift over the holdout, daily use and the latest entries. · scope: `member.promo.read` · read · AI tool: `journey_stats`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days (default 30). · min 1 · max 365 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/journeys/123/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journeys.get`

**GET /journeys/{id}** - One journey: trigger, conditions, steps, holdout, re-entry window and whether it is enabled. · scope: `member.promo.read` · read · AI tool: `journey_get`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/journeys/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journeys.presets`

**GET /journeys/presets** - The ready-made journeys (birthday, new member, inactive, at risk, no show, ask for a review): key, Thai name, what it does, trigger, steps and holdout. Create one with POST /journeys { presetKey }. · scope: `member.promo.read` · read · AI tool: `journey_presets`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/journeys/presets" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `journeys.list`

**GET /journeys** - Journeys of this member system with a Thai one-line summary and this month's results (entered, used, sales, cost, ROI). · scope: `member.promo.read` · read · AI tool: `journey_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/journeys" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `me.card`

**GET /me/card** - The signed-in customer's membership card: member code, tier and a short lived QR token staff can scan at the counter. Needs a customer session; a shop API key gets 401 customer_session_required. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/card" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.giftcards`

**GET /me/giftcards** - Gift cards the signed-in customer owns, with the number masked and no PIN. A customer who lost their PIN has to ask the shop for a new card; nothing can read the old one back. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/giftcards" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.history`

**GET /me/history** - The signed-in customer's own timeline, newest first: purchases, bookings, tier changes, points and rewards, reviews and referrals. Staff-only entries (chat, internal documents, tasks, profile notes) and the names of the staff who recorded an entry are left out; an appointment line may name the person who served the customer, as the public booking page does. Page with `cursor`. · scope: customer session (`cs_...`) · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("purchase", "booking", "chat", "document", "tier", "loyalty", "task", "review", "profile") | no | One of purchase, booking, tier, loyalty, review. |
| `take` | integer | no | Rows, 1-50 (default 20). · min 1 · max 50 |
| `cursor` | string | no | max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/history" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.referral`

**GET /me/referral** - The signed-in customer's own referral code, share link (/ref/<code>), ready-made share text, how many friends they referred and how many converted, and whether the shop's programme is on. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/referral" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.stamps`

**GET /me/stamps** - How far the signed-in customer is on every stamp card they can collect. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/stamps" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.vouchers`

**GET /me/vouchers** - The vouchers the signed-in customer is holding, newest first. · scope: customer session (`cs_...`) · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "USED", "EXPIRED", "CANCELLED") | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/vouchers" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.wallet`

**GET /me/wallet** - Everything the signed-in customer can spend: points and what expires soon, vouchers, coupons, gift cards (numbers masked, never a PIN), rewards waiting to be collected, stamp cards and their tier benefits. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me/wallet" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `me.get`

**GET /me** - The signed-in customer's own profile and the fields the shop lets them see. Needs a customer session (LIFF or the mobile app); a shop API key gets 401 customer_session_required. · scope: customer session (`cs_...`) · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/me" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

#### `members.activity`

**GET /members/{id}/activity** - Timeline of one member, newest first: purchases, appointments, tier changes, imports and anything else a module recorded. · scope: `member.customer.read` · read · AI tool: `member_activity`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `module` | string | no | Only events from one module, for example `pos` or `booking`. · max length 40 |
| `type` | string | no | Only one event type, for example `VISIT`. · max length 40 |
| `unit` | string | no | Only events recorded at one business unit. · max length 40 |
| `from` | string | no | ISO-8601 instant; events at or after it. · max length 40 |
| `to` | string | no | ISO-8601 instant; events at or before it. · max length 40 |
| `take` | integer | no | Rows per page, 1-100. Default 20. · min 1 · max 100 |
| `cursor` | string | no | Value of `nextCursor` from the previous page. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/activity" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `consents.get`

**GET /members/{id}/consents** - Marketing consent of one member, one row per channel the shop can ask consent for, with when it was given or withdrawn (`lastRefusedAt`: when a withdrawal was last confirmed again, null if never). · scope: `member.customer.read` · read · AI tool: `member_consents`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/consents" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.history`

**GET /members/{id}/history** - The member's 360 timeline, newest first: purchases, bookings, chats, documents, tier changes, points and rewards, tasks, reviews and profile changes, with counts per kind. Filter by `kind`, date range or branch; page with `cursor`. · scope: `member.customer.read` · read · AI tool: `member_history`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("all", "purchase", "booking", "chat", "document", "tier", "loyalty", "task", "review", "profile") | no | - |
| `from` | string | no | ISO date or time. · max length 40 |
| `to` | string | no | max length 40 |
| `unitId` | string | no | max length 40 |
| `take` | integer | no | Rows, 1-100 (default 30). · min 1 · max 100 |
| `cursor` | string | no | max length 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/history" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.identities.list`

**GET /members/{id}/identities** - Outside channels linked to this member (LINE, WhatsApp, a marketplace account). Identifiers come back masked. · scope: `member.customer.read` · read · AI tool: `member_identities`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/identities" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.ledger`

**GET /members/{id}/points/ledger** - Every point movement of one member, newest first: what was earned, spent, adjusted, transferred or expired, and why. · scope: `member.point.read` · read · AI tool: `member_points_ledger`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | How many rows. Default 200. · min 1 · max 1000 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/points/ledger" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.balance`

**GET /members/{id}/points** - A member's point balance, the lots the balance is made of (in the order they will be spent) and the lots expiring soon. · scope: `member.point.read` · read · AI tool: `member_points_balance`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Branch whose point system to read. Defaults to the first branch of the member system. · max length 40 |
| `expiringDays` | integer | no | Window for `expiringSoon`. Default 90 days. · min 1 · max 3650 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/points" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.recommendOffer`

**GET /members/{id}/recommend-offer** - What to offer this member right now, most urgent first, each with the reason taken from real data: rewards waiting, points or vouchers about to expire, birthday within 14 days, close to the next tier, a stamp card almost full, or not seen for 60 days. An empty list means nothing stands out. · scope: `member.customer.read` · read · AI tool: `member_recommend_offer`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/recommend-offer" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stamps.progress`

**GET /members/{id}/stamps** - How far this member is on every stamp card they can collect: stamps so far, slots to fill, which cycle and when the card expires. · scope: `member.loyalty.read` · read · AI tool: `member_stamp_progress`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/stamps" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.summary`

**GET /members/{id}/summary** - A compact picture of one member for an assistant or a counter screen: card (masked phone), member since, days since the last visit, 12 month spend and visits, tier with progress to the next one, what the wallet holds (points, expiring points, vouchers, stamp cards, rewards to collect, gift cards) and the last 5 timeline entries. No contact details, no sensitive fields. · scope: `member.customer.read` · read · AI tool: `member_summary`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/summary" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tiers.history`

**GET /members/{id}/tier/history** - Every tier change of one member, newest first, with why it happened and the numbers behind it. Rows marked `pending` are manual changes still waiting for approval and have no effect yet. · scope: `member.tier.read` · read · AI tool: `member_tier_history`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | Rows to return, 1-100. Default 20. · min 1 · max 100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/tier/history" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tiers.evaluate`

**GET /members/{id}/tier** - Where one member stands: current tier, the next one up, the numbers the rules judge on (12 month spend, visits, tier points) and how far they still are from moving up. · scope: `member.tier.read` · read · AI tool: `member_tier_status`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/tier" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `vouchers.forMember`

**GET /members/{id}/vouchers** - The vouchers one member is holding. An API key gets full codes; the AI tool gets voucher codes partly hidden. · scope: `member.promo.read` · read · AI tool: `member_vouchers_of_member`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "USED", "EXPIRED", "CANCELLED") | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/vouchers" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `wallet.quote`

**POST /members/{id}/wallet/quote** - Apply a chosen set of rights to a cart and see what is left to pay, line by line, in the fixed order tier, voucher, coupon, points, gift card. Writes nothing. Rights that cannot be used come back in `conflicts` with a Thai reason instead of failing the whole quote. · scope: `member.customer.read` · read · AI tool: `member_wallet_quote`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `cart` | object | yes | - |
| `choices` | object | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/wallet/quote" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"cart":{}}'
```

#### `wallet.get`

**GET /members/{id}/wallet** - Everything this member can spend: point balance and the lots expiring soon, vouchers, coupons, gift cards, rewards waiting to be collected, stamp cards and the benefits of their tier. An API key gets full codes; the AI tool gets voucher codes partly hidden and no pick-up codes - work with the ids instead. · scope: `member.customer.read` · read · AI tool: `member_wallet`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123/wallet" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.get`

**GET /members/{id}** - The full member profile: system fields, every custom field section, 12 month stats, tier with progress to the next one, linked channels, consents and attribution. Sensitive sections come back as `visible: false` with no values unless the key holds the admin bundle and the shop's policy allows it. · scope: `member.customer.read` · read · AI tool: `member_get`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.brief`

**GET /members/brief** - Name, tier, points and masked phone for up to 100 members at once. Use it to label ids you already hold. · scope: `member.customer.read` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `ids` | string | yes | Member ids separated by commas, at most 100. · min length 1 · max length 4000 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/brief?ids=cus_123%2Ccus_456" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.duplicates.compare`

**GET /members/duplicates/{pairId}** - One duplicate pair side by side, so a human (or an agent asking one) can decide which value to keep before merging. · scope: `member.customer.merge` · read · AI tool: `member_duplicate_compare`

Path parameters: `pairId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/duplicates/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.duplicates.list`

**GET /members/duplicates** - Pairs of members the system believes are the same person, newest first, with the reason and a confidence score. Reads what earlier scans, imports and staff already recorded and never scans by itself: call POST /members/duplicates/scan to look for new pairs. · scope: `member.customer.merge` · read · AI tool: `member_duplicates`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("OPEN", "MERGED", "DISMISSED") | no | Default OPEN (still waiting for a decision). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/duplicates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.import.status`

**GET /members/import/{jobId}** - Status of an import. Imports through this API finish inside the POST that started them, so this always answers DONE and the real counters are the ones POST /members/import already returned. · scope: `member.customer.import` · read · AI tool: `member_import_status`

Path parameters: `jobId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/import/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.search`

**GET /members/search** - Quick lookup by name, member code, phone or email. Use it to turn something a person typed into a member id. · scope: `member.customer.read` · read · AI tool: `member_search`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | yes | At least 2 characters: part of a name, a member code, a phone number or an email. · min length 2 · max length 120 |
| `take` | integer | no | How many matches to return, 1-20. Default 10. · min 1 · max 20 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members/search?q=somchai" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `members.list`

**GET /members** - Members of this system with the columns the shop chose for its list view: member code, display name, masked phone, tier, points, 12 month spend, visits, tags and the custom fields flagged 'show in list'. · scope: `member.customer.read` · read · AI tool: `member_list` · `Accept: text/csv` supported

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `q` | string | no | Free text over name, member code, phone and email. · max length 120 |
| `tier` | string | no | Tier key (for example `gold`) or tier id. · max length 40 |
| `unit` | string | no | Business unit id of the member's home branch. · max length 40 |
| `tag` | string | no | One tag the member must carry. · max length 40 |
| `source` | enum("WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER") | no | How the member first reached the shop. |
| `status` | enum("ACTIVE", "SUSPENDED", "CLOSED", "MERGED") | no | Default: everybody except merged records. |
| `viewId` | string | no | Apply a saved view's filters and sort; anything you send here wins over the view. · max length 40 |
| `sort` | enum("-lastActivityAt", "name", "-spent12m", "-points", "memberCode", "-createdAt") | no | Default `-lastActivityAt` (most recently active first). |
| `page` | integer | no | 1 based page number. Default 1. · min 1 |
| `take` | integer | no | Rows per page, 1-100. Default 50. · min 1 · max 100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/members" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `notifications.stats`

**GET /notifications/stats** - Notifications of a Thai calendar month: sent, failed, skipped (no consent, switched off, no channel) and still queued, with sent counts per channel and per notification. · scope: `member.report.view` · read · AI tool: `notification_stats`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | `YYYY-MM` (default: this Thai month). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/notifications/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `notifications.templates.list`

**GET /notifications/templates** - The 8 member notifications (welcome, points earned, points expiring, tier up, tier at risk, new voucher, stamp card complete, review request) with their per-channel text, timing and switch, the variables each may use, plus quiet hours, the consent switches and whether SMS is available. · scope: `member.customer.read` · read · AI tool: `notification_templates`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/notifications/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `ping`

**GET /ping** - Check that the API key works, and see which member system and permission bundle it is bound to. · scope: `member.customer.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/ping" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.expiring`

**GET /points/expiring** - Every lot in this member system that expires within the window, soonest first. Use it to drive a reminder campaign. · scope: `member.point.read` · read · AI tool: `member_points_expiring`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days. Default 30. · min 1 · max 3650 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/points/expiring" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.quoteBurn`

**POST /points/quote-burn** - What a number of points is worth against this bill, after the shop's rules (point value, minimum, percentage cap and the member's own balance). Writes nothing. · scope: `member.point.read` · read · AI tool: `member_points_quote_burn`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | string | yes | min length 1 · max length 40 |
| `points` | integer | yes | Points the member wants to spend. · min 1 |
| `netSatang` | integer | yes | Bill total before the points are applied, in satang. · min 0 |
| `unitId` | string or null | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/points/quote-burn" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"customerId":"example customerId","points":1,"netSatang":0}'
```

#### `points.quoteEarn`

**POST /points/quote-earn** - How many points this cart would earn this member, with the rule by rule breakdown, the base rate (`satangPerPoint`, null when the shop has turned points off) and today's daily cap (`daily.cap`, `daily.earned`, `daily.remaining`; null when there is none). Writes nothing, so call it as often as the cart changes. · scope: `member.point.read` · read · AI tool: `member_points_quote_earn`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | string | yes | min length 1 · max length 40 |
| `cart` | object | no | The sale to price. Leave out when asking about an event bonus instead. |
| `event` | enum("SIGNUP", "BIRTHDAY", "REVIEW", "REFERRAL", "PROFILE_COMPLETE", "CHECKIN") | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/points/quote-earn" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"customerId":"example customerId"}'
```

#### `points.rules.list`

**GET /points/rules** - The earn rules of the point system, in the order they are applied: base rate first, then multipliers and bonuses. · scope: `member.settings.manage` · read · AI tool: `member_point_rules`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/points/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `points.settings.get`

**GET /points/settings** - The shop's point settings: earn rate and base, expiry mode, what a point is worth when spent, transfer rules and the manual adjustment ceiling. · scope: `member.settings.manage` · read · AI tool: `member_point_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/points/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `privacy.accessLog`

**GET /privacy/access-log** - Who opened sensitive member data, when, and in which position they held at that moment. · scope: `member.privacy.manage` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | string | no | max length 40 |
| `userId` | string | no | max length 40 |
| `from` | string | no | Only views at or after this instant as an ISO-8601 instant. · max length 40 |
| `to` | string | no | Only views at or before this instant as an ISO-8601 instant. · max length 40 |
| `take` | integer | no | Rows to return, 1-200. Default 20. · min 1 · max 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/privacy/access-log" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `privacy.hrPositions`

**GET /privacy/hr-positions** - The positions and departments that exist in the shop's HR records, plus the staff who have no user account yet - a policy by position cannot reach those people. · scope: `member.privacy.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/privacy/hr-positions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `privacy.policies.list`

**GET /privacy/policies** - Every version of the shop's privacy policy, newest first, with which one is in force today. · scope: `member.privacy.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/privacy/policies" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `privacy.requests.list`

**GET /privacy/requests** - PDPA requests of this member system: copies of data that were taken out, and deletions waiting for approval or already done. · scope: `member.privacy.manage` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | Rows to return, 1-200. Default 20. · min 1 · max 200 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/privacy/requests" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `privacy.sensitive.list`

**GET /privacy/sensitive** - Who may open each sensitive section or field: by shop role, by HR position, by HR department, optionally only inside their own branch, and whether every view is logged. · scope: `member.privacy.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/privacy/sensitive" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `referrals.leaderboard`

**GET /referrals/leaderboard** - Top referrers over a window: friends referred, friends converted, points and vouchers they earned from it. · scope: `member.promo.read` · read · AI tool: `referral_leaderboard`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | min 1 · max 3650 |
| `take` | integer | no | min 1 · max 100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/referrals/leaderboard" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `referrals.program.get`

**GET /referrals/program** - The referral programme: on or off, what the referrer and the new friend get, whether it converts on signup or on the first purchase (with its minimum), the monthly cap, the fraud check and the share text. `saved: false` means the defaults are showing. · scope: `member.promo.read` · read · AI tool: `referral_program`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/referrals/program" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `referrals.stats`

**GET /referrals/stats** - Programme results: members who joined through a referral, conversion share, reward cost per new member in satang, and their first 90 day spend compared with the average member. · scope: `member.promo.read` · read · AI tool: `referral_stats`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days. Omit for all time. · min 1 · max 3650 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/referrals/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `referrals.list`

**GET /referrals** - Referrals newest first: referrer, friend, status (PENDING, CONVERTED, REWARDED, REJECTED), first purchase and the rewards paid. Page with `cursor`. · scope: `member.promo.read` · read · AI tool: `referral_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "CONVERTED", "REWARDED", "REJECTED") | no | - |
| `referrerCustomerId` | string | no | max length 40 |
| `take` | integer | no | min 1 · max 100 |
| `cursor` | string | no | max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/referrals" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.export`

**GET /reports/{tab}/csv** - One report as a CSV file (UTF-8 with a BOM). `tab` is one of: overview, rfm, tiers, points, promotions, sources, cohort. The reply is always the file; no Accept header is needed. · scope: `member.report.view` · read · `Accept: text/csv` supported

Path parameters: `tab` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/rfm/csv" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.cohort`

**GET /reports/cohort** - Monthly signup cohorts and how many of each came back in the following months. · scope: `member.report.view` · read · AI tool: `report_cohort`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `months` | integer | no | How many Thai calendar months back (default 12). · min 1 · max 36 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/cohort" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.overview`

**GET /reports/overview** - Membership at a glance: members (total, new this month, active in 90 days), member sales and their share of all sales, retention, points outstanding and their liability in satang, promotion cost this month, and new members per month. · scope: `member.report.view` · read · AI tool: `report_overview`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `months` | integer | no | How many Thai calendar months back (default 12). · min 1 · max 36 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/overview" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.points`

**GET /reports/points** - Points earned, burned and expired per Thai month, with the balance outstanding and its liability. · scope: `member.report.view` · read · AI tool: `report_points`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `months` | integer | no | How many Thai calendar months back (default 12). · min 1 · max 36 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/points" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.promotions`

**GET /reports/promotions** - Every journey and campaign over a window: entered or sent, used, sales, cost and ROI, with the holdout uplift. · scope: `member.report.view` · read · AI tool: `report_promotions`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days. · min 1 · max 730 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/promotions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.rfm`

**GET /reports/rfm** - RFM segmentation (recency, frequency, monetary quintiles) into 9 named groups with counts and a Thai description of each. Per-member scores only with `includeScores=true` (at most 500 rows). · scope: `member.report.view` · read · AI tool: `report_rfm`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Look-back window in days (default 365). · min 30 · max 730 |
| `includeScores` | enum("true", "false") | no | - |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/rfm" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.sources`

**GET /reports/sources** - Where members came from over a window: signups per acquisition source and their share. · scope: `member.report.view` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days. · min 1 · max 730 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/sources" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.tiers`

**GET /reports/tiers** - Members per tier with their share, spend and movement. · scope: `member.report.view` · read · AI tool: `report_tiers`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reports/tiers" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reviews.get`

**GET /reviews/{id}** - One review with everything the inbox shows. A review the key cannot see, or one the customer has not sent yet, answers 404. · scope: `member.review.read` · read · AI tool: `review_get`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reviews/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reviews.settings.get`

**GET /reviews/settings** - Review settings: hours after the service to ask, channel, points given for a review, the rating at or below which a task card is opened, its board and assignee, and the reply template. · scope: `member.review.read` · read · AI tool: `review_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reviews/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reviews.stats`

**GET /reviews/stats** - Review numbers over a window: average, count, replied share, low ratings and how many got a task card, distribution per star, this week's new reviews, unreplied count and the weekly trend. · scope: `member.review.read` · read · AI tool: `review_stats`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `days` | integer | no | Window in days (default 30). · min 1 · max 365 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reviews/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reviews.summary`

**GET /reviews/summary** - Monthly summary of reviews in Thai: strengths, what customers mention most, and the trend (the trend is computed from real averages, never written by the model). Cached per Thai day. · scope: `member.review.read` · read · AI tool: `review_summary`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `month` | string | no | Thai calendar month `YYYY-MM` (default: this month). |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reviews/summary" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reviews.list`

**GET /reviews** - Reviews customers sent, newest first, with rating, text, photos, service, staff, branch, reply and escalation card. Filter by rating, unreplied, service, staff or branch; page with `cursor`. · scope: `member.review.read` · read · AI tool: `review_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `rating` | integer | no | min 1 · max 5 |
| `unreplied` | enum("true", "false") | no | true = only reviews without a reply. |
| `serviceId` | string | no | max length 40 |
| `staffEmployeeId` | string | no | max length 40 |
| `unitId` | string | no | max length 40 |
| `includeHidden` | enum("true", "false") | no | - |
| `take` | integer | no | min 1 · max 100 |
| `cursor` | string | no | max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/reviews" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `rewards.redemptions.lookup`

**GET /rewards/redemptions/lookup** - Find one redemption by the code on the member's phone (QR content or the short code). Unknown or another shop's code answers `null` - it never hints that a code exists. · scope: `member.loyalty.fulfil` · read · AI tool: `member_reward_lookup`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes | min length 1 · max length 60 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/rewards/redemptions/lookup?code=example%20code" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `rewards.redemptions.list`

**GET /rewards/redemptions** - Redemptions across the shop, newest first: who redeemed what, whether it was collected and when it expires. · scope: `member.loyalty.read` · read

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "FULFILLED", "CANCELLED") | no | - |
| `unitId` | string | no | max length 40 |
| `take` | integer | no | min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/rewards/redemptions" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `rewards.list`

**GET /rewards** - The reward catalogue with what each one costs in points or stamps, what is left in stock and how many are waiting to be collected. · scope: `member.loyalty.read` · read · AI tool: `member_rewards_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/rewards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `segments.members`

**GET /segments/{id}/members** - Members of a saved segment, most recently active first, as card-sized rows. Page with `cursor` (the `nextCursor` of the previous reply). · scope: `member.promo.read` · read · AI tool: `segment_members`

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | Rows per page, 1-50 (default 20). · min 1 · max 50 |
| `cursor` | string | no | max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/segments/123/members" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `segments.get`

**GET /segments/{id}** - One saved segment with its definition and summary. A private segment of another person answers 404. · scope: `member.promo.read` · read · AI tool: `segment_get`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/segments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `segments.count`

**POST /segments/count** - How many members match a definition right now, their average 12 month spend in satang and up to 5 sample members (masked phone). Nothing is saved; POST only because a definition can be long. · scope: `member.promo.read` · read · AI tool: `segment_count`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `definition` | one of several shapes | yes | Either `{ groups: [{ conditions: [...] }] }` (groups are OR-ed, conditions inside a group are AND-ed) or a plain list of conditions (one group). `{ groups: [] }` means every member. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/segments/count" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"definition":"example definition"}'
```

#### `segments.fields`

**GET /segments/fields** - Everything a segment condition can test: system fields (tier, points, days since last visit, spend, visits, vouchers, consent, source, branch, tags) and the shop's filterable custom fields, each with its allowed operators and choices. · scope: `member.promo.read` · read · AI tool: `segment_fields`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/segments/fields" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `segments.list`

**GET /segments** - Saved customer segments this key can see (team segments, newest first), each with its definition, a Thai one-line summary and the member count from its last save. · scope: `member.promo.read` · read · AI tool: `segment_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/segments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.visibility.get`

**GET /settings/visibility** - Whether staff who are limited to a branch can see every member of this member system (`allBranches`). Off by default: they see members of their own branches and members who have visited them. · scope: `member.customer.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/settings/visibility" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.get`

**GET /settings** - Settings of this member system in one call: reviews, the referral programme, member notifications (templates, quiet hours, consent switches), gift cards and the scheduled report email. · scope: `member.settings.manage` · read · AI tool: `member_settings`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `sources.links.list`

**GET /sources/links** - The shop's acquisition links and QR codes, newest first, with how many times each was opened and how many members it brought in. · scope: `member.settings.manage` · read · AI tool: `member_source_links`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/sources/links" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `sources.report`

**GET /sources/report** - Where members come from: signups, first and last touch, how many of them bought, how many bought again, average spend and cost per signup - per channel and per link. · scope: `member.report.view` · read · AI tool: `member_source_report`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | no | Start of the window, ISO-8601. Default 90 days ago. · max length 40 |
| `to` | string | no | End of the window, ISO-8601. Default now. · max length 40 |
| `unit` | string | no | Only members whose first touch happened at this business unit. · max length 40 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/sources/report" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stamps.stats`

**GET /stamps/cards/{id}/stats** - Counts for one stamp card: members collecting right now, cards completed and rewards handed out. · scope: `member.loyalty.read` · read · AI tool: `member_stamp_stats`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/stamps/cards/123/stats" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stamps.cards.list`

**GET /stamps/cards** - Every stamp card of this member system with how it is earned, what a full card pays and how many members are collecting it. · scope: `member.loyalty.read` · read · AI tool: `member_stamp_cards`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/stamps/cards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tiers.rules.get`

**GET /tiers/{id}/rules** - The upgrade rule and the keep rule of one tier, plus when the review runs, the grace period and the warning lead time. · scope: `member.tier.manage` · read · AI tool: `member_tier_rules`

Path parameters: `id` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/tiers/123/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `tiers.rules.dryRun`

**POST /tiers/rules/dry-run** - Answer 'what would happen if we ran the tier review right now': who would move up, who would fall, who is at risk. Writes nothing. · scope: `member.tier.manage` · read · AI tool: `member_tier_simulate`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerIds` | array of string | no | Limit the simulation to these members. Omit for the whole shop. · max 500 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/tiers/rules/dry-run" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `tiers.list`

**GET /tiers** - The shop's membership tiers in ladder order, with how many members sit in each and the benefits attached to them. · scope: `member.tier.read` · read · AI tool: `member_tier_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `includeArchived` | boolean | no | Include retired tiers. Default false. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/tiers" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `units.mine`

**GET /units/mine** - Branches of this member system the caller can record work at (id and name). Use the ids as `unitId` or `homeUnitId`. `scoped: true` means the caller is limited to these branches, so one of them has to be sent when there is more than one. · scope: `member.customer.read` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/units/mine" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `vouchers.templates.list`

**GET /vouchers/templates** - The voucher templates the shop has set up, with how many were issued from each. · scope: `member.promo.manage` · read · AI tool: `member_voucher_templates`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/vouchers/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `vouchers.validate`

**POST /vouchers/validate** - Can this voucher be used on this cart, and how much does it take off? Writes nothing. A voucher that cannot be used comes back with `ok: false` and a Thai reason staff can read out. · scope: `member.promo.read` · read

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | string | yes | min length 1 · max length 40 |
| `voucherId` | string or null | no | max length 40 |
| `code` | string or null | no | Send this or `voucherId`. · max length 40 |
| `cart` | object | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/validate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"customerId":"example customerId","cart":{}}'
```

#### `vouchers.list`

**GET /vouchers** - Issued vouchers across the shop with the headline numbers: how many are live, what they are worth and how many were used this month. An API key gets full codes; the AI tool gets voucher codes partly hidden, and `q` then matches a code only when it is complete. · scope: `member.promo.read` · read · AI tool: `member_vouchers_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "USED", "EXPIRED", "CANCELLED") | no | - |
| `origin` | enum("TIER", "BIRTHDAY", "JOURNEY", "CAMPAIGN", "REDEEM", "COMPENSATION", "REFERRAL", "STAMP", "MANUAL", "API") | no | - |
| `customerId` | string | no | max length 40 |
| `q` | string | no | Match on voucher code or member name. AI callers see masked codes: only a complete code matches, refer to a voucher by its id. · max length 60 |
| `take` | integer | no | min 1 · max 500 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/vouchers" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `webhooks.deliveries`

**GET /webhooks/{id}/deliveries** - Latest deliveries to one endpoint: event, status (OK or FAILED), attempts, last error and time. Failed deliveries are retried up to 5 times. · scope: `member.api.manage` · read

Path parameters: `id` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `take` | integer | no | Rows, 1-100 (default 20). · min 1 · max 100 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/webhooks/123/deliveries" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `webhooks.list`

**GET /webhooks** - Webhook endpoints of the member system (those subscribed only to member events): URL, events, whether active, and the last delivery. The signing secret is never returned here. · scope: `member.api.manage` · read

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/member/webhooks" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

Change data. `Idempotency-Key` is required and every success is written to the audit log with the key name. 112 of the 223 operations.

#### `apikeys.create`

**POST /api-keys** - Issue a new API key bound to this member system with one of the member bundles. The raw key is in `secret` and is shown only in this reply; a replay of the same request answers `secret: null`. · scope: `member.api.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | What the key is for, for example 'Website signup form'. · min length 1 · max length 80 |
| `bundle` | enum("member-read", "member-operate", "member-admin") | yes | member-read (read only) · member-operate (counter work) · member-admin (everything, including settings and keys). |
| `ttlDays` | integer | no | Days until the key expires (default 365). 0 = never. · min 0 · max 3650 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","bundle":"member-read"}'
```

#### `campaigns.cancel`

**POST /campaigns/{id}/cancel** - Stop a campaign: queued messages that were not sent yet are dropped. Messages already delivered cannot be recalled: `alreadySent` counts them, `stopped` counts the members dropped from the queue and `inFlight` the messages going out at that very moment. Works while the campaign is being sent, also when sending starts at the same moment. 409 = it finished or was changed at the same moment - call again. · scope: `member.promo.manage` · write · AI tool: `campaign_cancel`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/campaigns/123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `campaigns.testSend`

**POST /campaigns/{id}/test** - Render the campaign message with sample values and email it to the person behind the API key (never to a member). Answers the rendered preview even when no email could be sent; `note` and `note_th` (both Thai) then say why. · scope: `member.promo.manage` · write · AI tool: `campaign_test_send`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | enum("LINE", "EMAIL", "SMS", "PUSH") | no | Which channel's text to render. Default: email if the campaign has one, else its first channel. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/campaigns/123/test" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `campaigns.update`

**PATCH /campaigns/{id}** - Change a draft or scheduled campaign. Fields you leave out keep their value, including the audience frozen into the campaign. If the stored send time has already passed and no new `scheduledAt` in the future is sent, the campaign goes back to draft; the answer says so in `note` (English) and `note_th` (Thai). The same two fields say when a saved older campaign will not be sent on its own, or cannot be sent at all (create a new one). A sent or cancelled campaign cannot change. If the campaign is being sent the answer is 409 (it can still be cancelled); if it was sent, cancelled or edited by somebody else while you were editing the answer is 409 too and nothing is saved - read it again. Send `expectedUpdatedAt` (the `updatedAt` you read) to be refused when it changed since then, and `expectedVoucherMark` (the `voucherMark` you read) to be refused when the attached voucher template was edited since then. A stored audience that cannot be read must be replaced in the same call (422). A scheduled campaign is sent with the permissions of the last person or API key that sent what goes out - time, audience, voucher, channels or message: sending any field other than `name` makes that you, for the whole campaign as saved. Changing only `name` leaves it with whoever scheduled it before. `note` and `note_th` say whose permissions count and which voucher is attached. · scope: `member.promo.manage` · write · AI tool: `campaign_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | Campaign name as the owner will read it in the report. · min length 1 · max length 120 |
| `segmentId` | string or null | no | Switch to a saved segment; its current conditions are frozen into the campaign. Leave out `segmentId` and `definition` to keep the current audience. `null` without `definition` targets every member of the system. · max length 40 |
| `definition` | any | no | Switch to an ad-hoc segment definition (same shape as POST /segments/count); the campaign is no longer tied to a saved segment. Not together with `segmentId` (422). |
| `channels` | array of enum("LINE", "EMAIL", "SMS", "PUSH") | no | Channels in order of preference; each member gets the first channel they can receive and consented to. · max 4 items |
| `content` | object | no | Message per channel. Every channel listed in `channels` needs its text here. |
| `variantB` | object or null | no | Optional A/B variant. Members are split deterministically. |
| `holdoutPct` | integer | no | Share of the audience kept as a control group that receives nothing (0-50, default 0). · min 0 · max 50 |
| `attachVoucherTemplateId` | string or null | no | Voucher template issued to each recipient (GET /vouchers/templates). · max length 40 |
| `couponCode` | string or null | no | Existing coupon code of the shop; it replaces {voucher} when no voucher template is attached. An unknown code, or a personal code issued to one member, is refused (422). · max length 40 |
| `scheduledAt` | string or null | no | New ISO time to send automatically. Leave out to keep the stored time; `null` returns the campaign to draft. · format date-time |
| `expectedUpdatedAt` | string | no | `updatedAt` of the campaign you read before this call. If the campaign changed since then the answer is 409 and nothing is saved or sent. · format date-time |
| `expectedVoucherMark` | string or null | no | `voucherMark` of the campaign you read before this call (`null` = no voucher). If the voucher template this campaign would hand out is not that one any more (value, kind, conditions or validity edited, or another template) the answer is 409 and nothing is saved or sent. Leave it out when you attach another template in the same call. · max length 100 |

**When an edited campaign will not be sent on its own.** If the stored `scheduledAt` is in the past and the call does not set a new time in the future, the campaign goes back to `DRAFT` with no `scheduledAt`. A campaign with no member system recorded on it (created before campaigns were separated by member system) is different: the hourly job never sends it. Editing it saves the status and time as usual, but no edit changes that, not even a new future time - create a new campaign to send it. In both cases the answer also carries `note` (English) and `note_th` (Thai) next to `id`.

**Whose permissions a scheduled campaign is sent with.** The last person or API key that sent what goes out: the time, the audience, the voucher, the channels or the message - any field except `name` - or that called `send` before the time. Their permissions then count for the whole campaign as saved, including a voucher somebody else attached, so read `note` in the answer: it names the voucher and says whose permissions count. Changing only `name` leaves the campaign with whoever scheduled it before. Their permissions are read again at the send time, so the result is the same as if they pressed send at that moment: a voucher they may not issue, or may not issue to a customer of another branch, fails for that recipient only, and the shop is notified how many failed. Nothing is sent, the campaign goes back to `DRAFT` and the shop is notified once when that person has left the shop, that key was revoked or expired, either can no longer manage campaigns, or the attached voucher template (kind, value, conditions or validity) was changed after they scheduled it. Until then `GET /campaigns/{id}` carries `note` and `note_th` with the reason. To send it again create a new campaign, or set `scheduledAt` again in this API.

**Two people editing at the same time.** Nothing is overwritten: if the campaign changed while your call was running the answer is 409. Send the `updatedAt` you read as `expectedUpdatedAt` to be refused as well when it changed before your call.

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/campaigns/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `campaigns.create`

**POST /campaigns** - Create a campaign as a draft (or scheduled, with `scheduledAt`). Nobody receives anything until POST /campaigns/{id}/send or the scheduled time. A scheduled campaign is sent with the permissions the person or API key that scheduled it has at that time, not the shop owner's; the answer says so in `note` (English) and `note_th` (Thai), with the voucher it hands out. Monthly campaign limits of the shop's plan apply. · scope: `member.promo.manage` · write · AI tool: `campaign_draft_message`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Campaign name as the owner will read it in the report. · min length 1 · max length 120 |
| `segmentId` | string or null | no | A saved segment (GET /segments). The audience is frozen into the campaign when it is created. A segment whose conditions cannot be evaluated is refused (422). · max length 40 |
| `definition` | any | no | An ad-hoc segment definition instead of `segmentId` (same shape as POST /segments/count). Send one or the other, not both (422). Unknown fields or operators are refused (422). Omit both to target every member of the system. |
| `channels` | array of enum("LINE", "EMAIL", "SMS", "PUSH") | yes | Channels in order of preference; each member gets the first channel they can receive and consented to. · max 4 items |
| `content` | object | yes | Message per channel. Every channel listed in `channels` needs its text here. |
| `variantB` | object or null | no | Optional A/B variant. Members are split deterministically. |
| `holdoutPct` | integer | no | Share of the audience kept as a control group that receives nothing (0-50, default 0). · min 0 · max 50 |
| `attachVoucherTemplateId` | string or null | no | Voucher template issued to each recipient (GET /vouchers/templates). · max length 40 |
| `couponCode` | string or null | no | Existing coupon code of the shop; it replaces {voucher} when no voucher template is attached. An unknown code, or a personal code issued to one member, is refused (422). · max length 40 |
| `scheduledAt` | string or null | no | ISO time to send automatically. Leave out to keep it as a draft until POST /campaigns/{id}/send. · format date-time |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/campaigns" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","channels":[],"content":{}}'
```

#### `coupons.issuePerMember`

**POST /coupons/{id}/per-member** - Turn one coupon into personal single use codes, one per member. The answer says which code belongs to whom; send them out yourself, because a personal code is not shown in anybody's wallet. · scope: `member.promo.issue` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerIds` | array of string | yes | max 500 items |
| `usageLimit` | integer | no | Uses per personal code. Default 1. · min 1 · max 99 |
| `startAt` | any or null | no | - |
| `endAt` | any or null | no | - |
| `unitId` | string | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/coupons/123/per-member" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"customerIds":[]}'
```

#### `coupons.toggle`

**POST /coupons/{id}/toggle** - Switch a coupon on or off. Off means nobody can use the code any more, including people who already have it. · scope: `member.promo.manage` · write · AI tool: `member_coupon_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |
| `unitId` | string | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/coupons/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `coupons.update`

**PATCH /coupons/{id}** - Change a coupon's limits, window or wording. The code and the discount type never change, because customers already hold them. · scope: `member.promo.manage` · write · AI tool: `member_coupon_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 80 |
| `percent` | integer or null | no | PERCENT only. · min 1 · max 100 |
| `valueSatang` | integer or null | no | FIXED only, in satang. · min 1 |
| `minSpendSatang` | integer or null | no | min 0 |
| `maxDiscountSatang` | integer or null | no | Ceiling for a PERCENT coupon. · min 0 |
| `usageLimit` | integer or null | no | Total uses across everybody. Null means unlimited. · min 1 |
| `perMemberLimit` | integer or null | no | Uses per member. Setting it means the caller must identify the member. · min 1 |
| `applicableUnitIds` | array of string | no | max 50 items |
| `startAt` | any or null | no | - |
| `endAt` | any or null | no | - |
| `saveToWallet` | boolean | no | Show this code in members' wallets. |
| `stackWithVoucher` | boolean | no | Allow it on the same bill as a voucher. |
| `unitId` | string | no | max length 40 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/coupons/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `coupons.create`

**POST /coupons** - Create a discount code. The code must be unique inside the shop's coupon system and may only use A-Z, digits, hyphen and underscore. · scope: `member.promo.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes | min length 3 · max length 40 |
| `type` | enum("PERCENT", "FIXED") | yes | - |
| `unitId` | string | no | max length 40 |
| `name` | string | yes | min length 1 · max length 80 |
| `percent` | integer or null | no | PERCENT only. · min 1 · max 100 |
| `valueSatang` | integer or null | no | FIXED only, in satang. · min 1 |
| `minSpendSatang` | integer or null | no | min 0 |
| `maxDiscountSatang` | integer or null | no | Ceiling for a PERCENT coupon. · min 0 |
| `usageLimit` | integer or null | no | Total uses across everybody. Null means unlimited. · min 1 |
| `perMemberLimit` | integer or null | no | Uses per member. Setting it means the caller must identify the member. · min 1 |
| `applicableUnitIds` | array of string | no | max 50 items |
| `startAt` | any or null | no | - |
| `endAt` | any or null | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/coupons" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"code":"example code","type":"PERCENT","name":"สมชาย ใจดี"}'
```

#### `fields.archive`

**POST /fields/{id}/archive** - Hide a field from every form and list. Values already stored are kept, so archiving can be undone without losing data. · scope: `member.settings.manage` · write · AI tool: `member_field_archive`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/fields/123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `fields.choices.replace`

**POST /fields/{id}/choices/replace** - Move every member sitting on one choice of a select field to another choice. Run it after you removed or renamed a choice, so no member is left pointing at a value that no longer exists. · scope: `member.settings.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | The choice value being retired. · min length 1 · max length 120 |
| `to` | string | yes | The choice value to move those members to. Must already exist on the field. · min length 1 · max length 120 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/fields/123/choices/replace" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"from":"OPEN_WATER","to":"OWD"}'
```

#### `fields.update`

**PATCH /fields/{id}** - Change a field. A system field (the ones backed by a real column such as phone or first name) only accepts label, description, order and the display or privacy switches. · scope: `member.settings.manage` · write · AI tool: `member_field_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `sectionId` | string | no | min length 1 · max length 40 |
| `key` | string | no | min length 1 · max length 40 |
| `label` | string | no | min length 1 · max length 60 |
| `type` | enum("TEXT", "LONG_TEXT", "NUMBER", "MONEY", "DATE", "DATETIME", "SELECT", "MULTI_SELECT", "BOOLEAN", "FILE", "LOOKUP") | no | - |
| `sortOrder` | integer | no | min 0 · max 9999 |
| `description` | string or null | no | max length 300 |
| `options` | object | no | Type specific settings: { choices: [{ value, label, color? }] } for SELECT, { min, max, unit } for NUMBER, { target } for LOOKUP. |
| `required` | boolean | no | - |
| `defaultValue` | one of several shapes | no | - |
| `unique` | boolean | no | No two members may hold the same value. |
| `filterable` | boolean | no | Can be used as a filter in GET /members (`f.<key>=`). |
| `showInList` | boolean | no | Appears as a column on the member list. |
| `showOnCard` | boolean | no | Appears on the small member card used by other modules. |
| `customerEditable` | boolean | no | The customer may edit it themself in the self service pages. |
| `sensitive` | boolean | no | Sensitive: hidden from read and operate keys, and from staff outside the shop's policy. |
| `trackHistory` | boolean | no | Keep a history of every change of this field. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/fields/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `fields.reorder`

**PUT /fields/order** - Set the display order of the fields inside one section. · scope: `member.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `sectionId` | string | yes | min length 1 · max length 40 |
| `ids` | array of string | yes | max 100 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/fields/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"sectionId":"sec_123","ids":"cus_123,cus_456"}'
```

#### `fields.sections.delete`

**DELETE /fields/sections/{id}** - Delete an empty section. A section that still holds fields cannot be deleted: archive or move the fields first. · scope: `member.settings.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/fields/sections/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `fields.sections.update`

**PATCH /fields/sections/{id}** - Rename a section, change its layout, or turn its sensitivity on or off. · scope: `member.settings.manage` · write · AI tool: `member_field_section_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `label` | string | no | min length 1 · max length 60 |
| `description` | string or null | no | max length 300 |
| `columns` | integer | no | min 1 · max 4 |
| `sensitive` | boolean | no | - |
| `collapsed` | boolean | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/fields/sections/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `fields.sections.reorder`

**PUT /fields/sections/order** - Set the display order of the sections. Send every section id, in the order you want. · scope: `member.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `ids` | array of string | yes | max 50 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/fields/sections/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"ids":"cus_123,cus_456"}'
```

#### `fields.sections.create`

**POST /fields/sections** - Add a section to the member profile. A sensitive section hides every field inside it from read and operate keys. · scope: `member.settings.manage` · write · AI tool: `member_field_section_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `key` | string | yes | Stable reference, lowercase letters, digits and underscore. · min length 1 · max length 40 |
| `label` | string | yes | What staff see on screen. · min length 1 · max length 60 |
| `description` | string or null | no | max length 300 |
| `columns` | integer | no | How many columns the section is laid out in. Default 2. · min 1 · max 4 |
| `sensitive` | boolean | no | - |
| `collapsed` | boolean | no | Start folded on the profile page. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/fields/sections" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"key":"health","label":"ข้อมูลสุขภาพ"}'
```

#### `fields.templates.apply`

**POST /fields/templates/{key}/apply** - Apply an industry template to the member profile: it adds the sections and fields that are missing and never overwrites what the shop already changed, so running it twice does nothing the second time. · scope: `member.settings.manage` · write · AI tool: `member_field_template_apply`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `onlyFieldKeys` | array of string | no | Add only these field keys from the template. · max 100 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/fields/templates/WELCOME/apply" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `fields.create`

**POST /fields** - Add a custom field to a section. The type decides which `options` apply and what a value may look like. · scope: `member.settings.manage` · write · AI tool: `member_field_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `sectionId` | string | yes | min length 1 · max length 40 |
| `key` | string | yes | Stable reference used in `fields: { ... }` everywhere else. · min length 1 · max length 40 |
| `label` | string | yes | min length 1 · max length 60 |
| `type` | enum("TEXT", "LONG_TEXT", "NUMBER", "MONEY", "DATE", "DATETIME", "SELECT", "MULTI_SELECT", "BOOLEAN", "FILE", "LOOKUP") | yes | One of the member field types. |
| `description` | string or null | no | max length 300 |
| `options` | object | no | Type specific settings: { choices: [{ value, label, color? }] } for SELECT, { min, max, unit } for NUMBER, { target } for LOOKUP. |
| `required` | boolean | no | - |
| `defaultValue` | one of several shapes | no | - |
| `unique` | boolean | no | No two members may hold the same value. |
| `filterable` | boolean | no | Can be used as a filter in GET /members (`f.<key>=`). |
| `showInList` | boolean | no | Appears as a column on the member list. |
| `showOnCard` | boolean | no | Appears on the small member card used by other modules. |
| `customerEditable` | boolean | no | The customer may edit it themself in the self service pages. |
| `sensitive` | boolean | no | Sensitive: hidden from read and operate keys, and from staff outside the shop's policy. |
| `trackHistory` | boolean | no | Keep a history of every change of this field. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/fields" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"sectionId":"sec_123","key":"cert_level","label":"ระดับน้ำลึก","type":"TEXT"}'
```

#### `giftcards.reload`

**POST /giftcards/{number}/reload** - Top a card up with more money, taken through POS like a sale. Only works when the shop allows reloading, and only for money-value cards: a specified-service card (`vatTiming` SPECIFIED_SERVICE) cannot be topped up - sell a new card instead. The branch must be one the caller works in. Each call counts as a card lookup (same caps as `giftcards.balance`, 429 above them) and a number that is not a card of this member system answers 404. · scope: `member.giftcard.sell` · write

Path parameters: `number` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `satang` | integer | yes | min 1 |
| `payMethods` | array of object | yes | How the buyer paid. The total must match the value of the card. · max 5 items |
| `unitId` | string | yes | min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/123/reload" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"satang":1,"payMethods":[],"unitId":"example unitId"}'
```

#### `giftcards.suspend`

**POST /giftcards/{number}/suspend** - Freeze a card that was lost or looks stolen, or unfreeze one with `suspended: false`. The money stays on the card either way. · scope: `member.giftcard.manage` · write

Path parameters: `number` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `suspended` | boolean | no | False lifts the freeze. Default true. |
| `reason` | string or null | no | max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/123/suspend" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `giftcards.transfer`

**POST /giftcards/{number}/transfer** - Move a card to another member. The PIN proves the caller is holding the card, so only somebody who really has it can give it away. · scope: `member.giftcard.sell` · write

Path parameters: `number` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `pin` | string | yes | min length 1 · max length 10 |
| `toCustomerId` | string | yes | min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/123/transfer" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"pin":"example pin","toCustomerId":"example toCustomerId"}'
```

#### `giftcards.use`

**POST /giftcards/{number}/use** - Charge a sale to a gift card. The PIN is required and too many wrong tries lock the card for a while. What is booked depends on the card's type, fixed when it was sold (`vatTiming`): a money-value card (MONEY_VALUE) is booked with output VAT at use when the shop's book is VAT registered, but no tax invoice is issued by this call - the calling system must issue the tax invoice for the sale itself; a specified-service card (SPECIFIED_SERVICE) already carried output VAT and its tax invoice when it was sold, so the use books no VAT and needs no second tax invoice. A specified-service card sold while the book was not VAT registered and used after it registered is refused (409) until the owner chooses, per card, whether its use carries VAT (`giftcards.preRegVat`): CHARGE books it like a money-value card, NO_VAT books the full amount as revenue without output VAT. For a sale made in SHARK POS, pay with the gift card as a tender at the register instead. Each call counts as a card lookup (same caps as `giftcards.balance`, 429 above them) and a number that is not a card of this member system answers 404. · scope: `member.giftcard.sell` · write

Path parameters: `number` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `pin` | string | yes | min length 1 · max length 10 |
| `satang` | integer | yes | min 1 |
| `saleId` | string | yes | The POS sale being paid. · min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/123/use" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"pin":"example pin","satang":1,"saleId":"example saleId"}'
```

#### `giftcards.postings.dismiss`

**POST /giftcards/postings/{id}/dismiss** - Mark one row of `giftcards.postings.pending` as already booked by hand, or not to be booked: the daily job and every other path then skip it. A reason is required and kept in the audit log (for example the voucher number). When the row is the sale of a card, the system also stops posting that card's top-ups, its expiry and use through `giftcards.use` or `wallet.apply`: the accountant books those by hand. It does NOT stop a SHARK POS bill paid with the card: that bill is still booked as usual and takes the amount off prepaid gift cards (Dr 2110), so nothing is booked by hand for it, and the liability of the sale (Cr 2110) must really be in the book or 2110 goes negative. Undo with `giftcards.postings.restore`. Refused (409) when the row is already in the book, or when it is the sale of a specified-service card that carried VAT: without that sale in the book, VAT would be charged again when the card is used. The shop owner gets an in-app notice. · scope: `member.giftcard.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the system must not post it. Kept in the audit log. · min length 5 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/postings/123/dismiss" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `giftcards.postings.post`

**POST /giftcards/postings/{id}/post** - Post one row of `giftcards.postings.pending` to the accounting book now, dated the day the money was taken. Check first that the shop has not booked it by hand. It goes to the book the point of sale is linked to now. Answers `posted: true` when it is in the book (also when it already was - it is never posted twice), or `posted: false` with `reason` and `message` when the book refuses it for now; the daily job then keeps trying, so do not send it again. A top-up can only be posted after the sale of its card (409 until then), and a row marked as not to be posted must be restored first (409). · scope: `member.giftcard.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/postings/123/post" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `giftcards.postings.restore`

**POST /giftcards/postings/{id}/restore** - Undo `giftcards.postings.dismiss`: the row goes back to what it was before - retried by the daily job, or waiting for a decision when it is an older row. · scope: `member.giftcard.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/postings/123/restore" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `giftcards.preRegVat`

**POST /giftcards/pre-registration-vat** - Choose, for a specified-service card sold while the shop's book was not VAT registered, whether its use now carries VAT: CHARGE (VAT at use, like a money-value card) or NO_VAT (the service was fully paid before registration; the full amount is revenue without output VAT and the card's share is left out of the bill's tax invoice). Until chosen, such a card cannot be used at a VAT-registered point of sale. Send `number` for one card or `allUndecided: true` for every card still waiting. A reason of at least 5 characters is required and kept in the audit log under the person behind the key or the person who confirmed. A choice can be changed only while the card has not been used at a VAT-registered point of sale under it. NO_VAT is accepted only for a card whose sale was posted, at the time of sale, to a linked book that was not VAT registered (otherwise only CHARGE; with `allUndecided` such cards are skipped), and a NO_VAT card can then only be used at points of sale of the book that sold it. The answer gives `total` (cards matched on the server), `decided` and `skipped`. Not confirmed by a Revenue Department ruling - check with the shop's accountant. · scope: `member.giftcard.manage` · write · AI tool: `member_giftcards_prereg_vat`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `number` | string | no | Card number (GC-… or the digits). Leave out with allUndecided. · min length 1 · max length 40 |
| `allUndecided` | boolean | no | True = every such card of this shop that has no choice yet. |
| `decision` | enum("CHARGE", "NO_VAT") | yes | - |
| `reason` | string | yes | Why. At least 5 characters. Kept in the audit log. · min length 5 · max length 500 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/pre-registration-vat" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"decision":"CHARGE","reason":"reason for the audit log"}'
```

#### `giftcards.settings.set`

**PUT /giftcards/settings** - Change gift card settings. Send only what you want to move. Cards already sold keep the expiry they were sold with. · scope: `member.giftcard.manage` · write · AI tool: `member_giftcards_settings_set`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `accountingLink` | boolean | no | Post sales as deferred revenue and recognise it when the card is spent. |
| `expiryMonths` | integer | no | min 1 · max 120 |
| `denominations` | array of integer | no | Preset values in satang. · max 20 items |
| `transferable` | boolean | no | - |
| `reloadable` | boolean | no | - |
| `vatTiming` | enum("MONEY_VALUE", "SPECIFIED_SERVICE") | no | Type of card the shop sells, for VAT. MONEY_VALUE (default): a stored-money card, VAT when it is spent. SPECIFIED_SERVICE: a voucher for a stated service of this shop, VAT and tax invoice when it is sold, none when it is used. Applies to cards sold afterwards; cards already sold keep their type. SPECIFIED_SERVICE requires accountingLink to be on (the VAT is booked when the card is sold), so choosing it with the link off, or turning the link off while it is chosen, is refused. |
| `acknowledge` | array of enum("SHOP_DIFFERS_FROM_DEFAULT", "UNVERIFIED_DEFAULT", "NO_ROW_FOR_DATE", "NO_ROW", "EWHT_NOT_IN_EFFECT", "ENTITY_KIND_UNSET", "RECIPIENT_ASSUMED", "TAX_INVOICE_NOT_VAT_REGISTERED", "TAX_INVOICE_SELLER_TAX_ID_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING", "GIFTCARD_EXPIRY_BELOW_DEFAULT", "TAX_REPORT_ORG_NAME_MISSING", "TAX_REPORT_TAX_ID_MISSING", "PP30_EXCESS_REFUND", "PP30_CREDIT_CARRY_OVERRIDDEN", "PP30_FILED_DIFFERS", "PP30_ADDITIONAL_SURCHARGE", "PP30_DECLARED_DIFFERS", "PP30_LEGACY_FILING", "OUTPUT_VAT_PARKED_PAST_MONTH", "TAX_INVOICE_LATE_DATE_CHOICE", "GOODS_TAX_INVOICE_DEFERRED", "FILED_PERIOD_VAT_CHANGE", "FILED_PERIOD_PND_CHANGE", "SALE_WITHOUT_VAT_REGISTERED", "MANUAL_JV_VAT_ACCOUNT", "INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "INPUT_VAT_CLAIM_PROHIBITED_CATEGORY", "INPUT_VAT_NONCLAIM_REASON_DEFAULTED", "EXPENSE_PAYEE_MISSING", "INPUT_VAT_LATE_CLAIM", "INPUT_VAT_LATE_CLAIM_OUT_OF_WINDOW", "INPUT_VAT_CLAIM_BEFORE_INVOICE_MONTH", "INPUT_VAT_PENDING_PAST_WINDOW", "VAT_COLLECTED_ON_BEHALF", "TAX_INVOICE_ORIGINAL_REPRINT", "ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_GROUP_MISMATCH", "TAX_INVOICE_SECTION_TEXT_FORCED", "PAYMENT_TAX_INVOICE_EARLIER_MONTH", "RECEIPT_SELLER_TAX_ID_MISSING", "TAX_INVOICE_REPLACE", "TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "RECEIPT_AUTO_OFF", "DEPOSIT_REFUND_CREDIT_NOTE", "DEPOSIT_FORFEIT_VAT", "WHT_RATE_DIFFERS_FROM_TABLE", "WHT_TABLE_NO_DUTY", "WHT_PROGRESSIVE_MANUAL", "WHT_FOREIGN_NO_WITHHOLD", "WHT_AGENT_VENDOR", "WHT_BELOW_MINIMUM", "WHT_MINIMUM_CUMULATIVE", "WHT_AMOUNT_DIFFERS", "WHT_GROSS_UP", "WHT_EWHT_CHANNEL", "WHT_ON_FEE", "WHT_FILING_DUE", "WHT_FORM_UNVERIFIED", "WHT_PAID_WITHOUT_CERT", "WHT_CERT_REPLACE", "WHT_ADDITIONAL_FILING", "WHT_CREDIT_CERT_OWED", "SHOP_RECORDS_RETENTION_DUTY", "SHOP_DELETE_WITHIN_RETENTION", "PAPER_ORIGINALS_KEEP", "POS_TIP_REVENUE_VAT", "POS_TIP_LIABILITY_REVIEW", "POS_TIP_STAFF_DIRECT", "POS_SHIFT_CASH_VARIANCE", "POS_CASH_REGISTER_APPROVAL", "POS_BILLS_NOT_POSTED", "STOCK_ISSUE_GIVEAWAY", "STOCK_ISSUE_SAMPLE", "STOCK_ISSUE_STAFF_MEAL", "STOCK_ISSUE_PERSONAL_USE", "STOCK_ISSUE_WASTE", "STOCK_ISSUE_SHORTAGE", "STOCK_ISSUE_APPROVER_SAME", "DORM_DEPOSIT_OVER_MULTIPLE", "DORM_DEPOSIT_LONG_CONTRACT", "DORM_DEPOSIT_UNVERIFIED_CASE", "LOYALTY_POINTS_OUTSTANDING", "GOODS_REPORT_FORMAT", "GOODS_REPORT_UNTRACKED", "STOCK_WASTE_EVIDENCE_MISSING", "STOCK_DEEMED_SALE_VAT", "STOCK_DEEMED_SALE_OFF", "DEFERRED_REVENUE_TAX_POINT", "DEPOSIT_SERVICE_VAT_EXPECTED", "DEPOSIT_REAL_ESTATE_EXEMPT", "DEPOSIT_HOTEL_DAMAGE_REVIEW", "PLATFORM_DISCOUNT_FUNDER", "BRANCH_COMBINED_FILING", "BRANCH_REPORT_PER_PLACE", "BRANCH_UNKNOWN_CODE", "JV_DESCRIPTION_MISSING", "JV_LATE_ENTRY", "JV_LATE_ENTRY_ASSUMED", "JV_UNAPPROVED", "JV_NO_SUPPORTING_DOC", "BOOK_REPORT_ORG_NAME_MISSING", "ASSET_LAND_NOT_DEPRECIATED", "ASSET_TAX_RATE_ABOVE_CEILING", "ASSET_PASSENGER_CAR_COST_CAP", "STATEMENT_DRAFT_FOR_ACCOUNTANT", "FISCAL_YEAR_CHANGE", "FIRST_PERIOD_SHORT", "TAX_CALENDAR_DUE", "CASH_BOOK_DUTY", "CASH_BOOK_FORMAT_UNVERIFIED", "VAT_REG_THRESHOLD_NEAR", "VAT_REG_THRESHOLD_EXCEEDED", "VAT_REG_MEASURE_DEFAULT", "TAX_ADD_BACK_FLAGGED", "ENTERTAINMENT_CAP_EXCEEDED", "ENTERTAINMENT_GIFT_CHECK", "INPUT_VAT_APPORTIONMENT", "PP36_FOREIGN_SERVICE", "STAMP_DUTY_INSTRUMENT", "BAD_DEBT_TAX_CONDITIONS", "BAD_DEBT_ALLOWANCE_ADD_BACK", "BAD_DEBT_RECOVERY_INCOME", "BAD_DEBT_RECOVERY_VAT", "DONATION_CAP_ESTIMATE", "CAR_RENT_CAP_EXCEEDED", "ETAX_TS_NOT_DECLARED", "ETAX_TS_NOT_VAT_REGISTERED", "ETAX_TS_NO_BUYER_EMAIL", "ETAX_TS_FILE_TOO_LARGE", "ETAX_TS_PDFA_NOT_VALIDATED", "ETAX_TS_REPLACE_DATE", "ETAX_TS_CANCELLED", "FX_RATE_SOURCE_INCONSISTENT", "FX_RATE_SOURCE_NOT_ACCEPTED", "FX_RATE_DATE_MISMATCH", "FX_TAX_BASE_MONTH_END", "FX_UNREALISED_NOT_POSTED", "GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH", "PRINT_EN_NOT_FROZEN", "MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED", "DBD_EXPORT_NOT_FILING", "DBD_EXPORT_ENTITY_UNCONFIRMED", "PAYFILE_CUSTOM_FORMAT", "PAYFILE_DUPLICATE", "PAYFILE_PAYEE_INCOMPLETE") | no | Legal warning codes the user has read and accepted (from a 409 legal_ack_required). An expiry shorter than the system default of 12 months needs GIFTCARD_EXPIRY_BELOW_DEFAULT. · max 20 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/giftcards/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `giftcards.sell`

**POST /giftcards** - Sell a gift card. Money is taken through POS, so the branch and the payment methods are required. The PIN is returned once and only once - store it or hand it to the buyer immediately. · scope: `member.giftcard.sell` · write · AI tool: `member_giftcards_sell`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `satang` | integer | yes | Value of the card in satang. · min 1 |
| `buyerCustomerId` | string or null | no | The member who paid, when they are one. · max length 40 |
| `recipient` | one of several shapes | yes | Who gets the card: an existing member, a name and phone, or a printed card handed over at the counter. |
| `message` | string or null | no | max length 300 |
| `expiresAt` | any or null | no | Leave out to use the shop's gift card settings. |
| `payMethods` | array of object | yes | How the buyer paid. The total must match the value of the card. · max 5 items |
| `unitId` | string | yes | min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"satang":1,"recipient":"example recipient","payMethods":[],"unitId":"example unitId"}'
```

#### `join.complete`

**POST /join/{tenantSlug}/complete** - Public, no key. Finish signing up with the `joinToken`: the form fields, consent per channel, the accepted policy version (must be the current one), an optional referral code and `src`. The phone or email comes from the verified code, not from the body. Answers the new member and a customer session `token` (`cs_...`) usable on /me right away. Wrong data answers 400 and leaves the joinToken usable. · scope: public (no key) · write

Path parameters: `tenantSlug` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `joinToken` | string | yes | min length 10 · max length 120 |
| `fields` | object | no | Values keyed by the field keys of GET /join/{tenantSlug}/form. |
| `consents` | array of object | no | max 4 items |
| `policyVersion` | integer | yes | `policyVersion` of the form the person accepted. · min 0 |
| `referralCode` | string or null | no | max length 20 |
| `src` | string or null | no | max length 40 |
| `lineUserId` | string or null | no | Recorded for staff to link; not trusted to link LINE by itself. · max length 80 |
| `device` | object or null | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/join/my-shop/complete" \
  -H "Content-Type: application/json" \
  -d '{"joinToken":"example joinToken","policyVersion":0}'
```

#### `join.start`

**POST /join/{tenantSlug}/start** - Public, no key. Send a one time code to a phone number or email to start signing up. The answer never tells whether the person is already a member. At most 3 codes per number and 10 per network per 10 minutes. `src` counts a visit of the shop's acquisition link. · scope: public (no key) · write

Path parameters: `tenantSlug` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `phone` | string or null | no | max length 20 |
| `email` | string or null | no | max length 200 · format email |
| `src` | string or null | no | Acquisition link code from `?src=`. · max length 40 |
| `referralCode` | string or null | no | Friend's referral code from `?ref=` (checked when completing). · max length 20 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/join/my-shop/start" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `join.verify`

**POST /join/{tenantSlug}/verify** - Public, no key. Check the one time code. A person who is already a member gets `{ existing: true, token }` (a customer session, `cs_...`) and nothing is created; a new person gets `{ existing: false, joinToken }` (`jt_...`, valid 15 minutes) for the complete step. Five wrong codes lock that code. · scope: public (no key) · write

Path parameters: `tenantSlug` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `otpId` | string | yes | min length 1 · max length 80 |
| `code` | string | yes | min length 4 · max length 10 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/join/my-shop/verify" \
  -H "Content-Type: application/json" \
  -d '{"otpId":"example otpId","code":"example code"}'
```

#### `journeys.toggle`

**POST /journeys/{id}/toggle** - Switch a journey on or off. Off cancels every step that is still waiting (`cancelled` says how many). · scope: `member.promo.manage` · write · AI tool: `journey_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/journeys/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"enabled":true}'
```

#### `journeys.update`

**PATCH /journeys/{id}** - Change a journey. Fields you leave out keep their value. Disabling it cancels every step that is still waiting. · scope: `member.promo.manage` · write · AI tool: `journey_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 120 |
| `trigger` | object | no | - |
| `conditions` | any | no | - |
| `actions` | array of object | no | max 20 items |
| `holdoutPct` | integer | no | min 0 · max 50 |
| `reentryDays` | integer or null | no | min 1 · max 3650 |
| `enabled` | boolean | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/journeys/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `journeys.create`

**POST /journeys** - Create a journey, either from a ready-made one (`presetKey`, optionally with `templateId` for its voucher step) or from `trigger` + `conditions` + `actions`. The journey limit of the shop's plan applies. · scope: `member.promo.manage` · write · AI tool: `journey_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `presetKey` | string | no | Key from GET /journeys/presets. When sent, trigger/conditions/actions are taken from the preset. · max length 40 |
| `templateId` | string or null | no | Voucher template for the preset's voucher step. Default: the shop's first active template. · max length 40 |
| `name` | string | no | min length 1 · max length 120 |
| `trigger` | object | no | - |
| `conditions` | any | no | Segment definition (same shape as POST /segments/count). Omit for every member. |
| `actions` | array of object | no | max 20 items |
| `holdoutPct` | integer | no | min 0 · max 50 |
| `reentryDays` | integer or null | no | A member may enter again after this many days. Null means once in a lifetime. · min 1 · max 3650 |
| `enabled` | boolean | no | Default true. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/journeys" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `me.transfer`

**POST /me/points/transfer** - The signed-in customer sends some of their points to another member of the same shop. It needs the one time code they asked for on the membership card page; staff can never do this on a customer's behalf. · scope: customer session (`cs_...`) · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `toCustomerId` | string | yes | min length 1 · max length 40 |
| `points` | integer | yes | min 1 |
| `otp` | string | yes | min length 4 · max length 10 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/me/points/transfer" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"toCustomerId":"example toCustomerId","points":1,"otp":"example otp"}'
```

#### `me.pushDevices.remove`

**DELETE /me/push-devices/{id}** - Stop notifications on one of the signed-in customer's phones (for example on sign out). A device of somebody else answers 404. · scope: customer session (`cs_...`) · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/me/push-devices/123" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `me.pushDevices.register`

**POST /me/push-devices** - Register this phone for in-app notifications of the signed-in customer (Expo push token). Calling again with the same token refreshes it; a phone that changes hands moves to the new customer. · scope: customer session (`cs_...`) · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `expoToken` | string | yes | ExponentPushToken[...] from the Expo notifications API. · min length 10 · max length 250 |
| `platform` | enum("ios", "android", "web") | no | ios (default), android or web. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/me/push-devices" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"expoToken":"example expoToken"}'
```

#### `me.reviews.submit`

**POST /me/reviews** - The signed-in customer sends the review the shop asked for, using the token from their review link (1-5 stars, optional text and photos). A link belongs to one member and works once; a link of somebody else answers 404. Points for reviewing are added when the shop set them. · scope: customer session (`cs_...`) · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `token` | string | yes | Token from the review link the shop sent (/m/<shop>/review/<token>). · min length 10 · max length 200 |
| `rating` | integer | yes | min 1 · max 5 |
| `body` | string or null | no | max length 2000 |
| `photoFileIds` | array of string | no | max 5 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/me/reviews" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"token":"example token","rating":1}'
```

#### `me.redeem`

**POST /me/rewards/redeem** - The signed-in customer spends their own points or stamps on a reward. The answer carries the QR code they show at the counter when they come to collect. · scope: customer session (`cs_...`) · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rewardId` | string | yes | min length 1 · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/me/rewards/redeem" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"rewardId":"example rewardId"}'
```

#### `consents.set`

**PUT /members/{id}/consents** - Record that a member agreed to, or withdrew consent for, one channel. An answer sent with an API key or by an AI is always recorded as coming from an outside system (`API`). Withdrawing again never overwrites the first withdrawal: `revokedAt` and `source` stay those of the first one, `lastRefusedAt` is the latest time the refusal was confirmed, and the repeat is written to the member's history. For a member that was already merged into another one, a withdrawal is applied to the member that was kept and to every merged record of that chain that still consents, and giving consent answers 409 `conflict`. · scope: `member.customer.update` · write · AI tool: `member_consent_set`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | string | yes | Channel key from GET /channels that can carry consent. · min length 1 · max length 30 |
| `granted` | boolean | yes | - |
| `source` | enum("SIGNUP_FORM", "LIFF", "STAFF", "IMPORT", "API", "CUSTOMER_SELF") | no | Leave it out. Called with an API key or by an AI, the answer is always recorded as API, whichever listed value is sent here. |
| `policyVersion` | integer or null | no | Privacy policy version the customer agreed to, when there is one. · min 1 |

**Where consent came from.** Called with an API key or over MCP, the answer is always recorded with source `API` (shown to the shop as "ผ่านระบบภายนอก"). `source` can be left out; another listed value is accepted but not used, and a value outside the list answers 422 with nothing written.

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/members/123/consents" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"channel":"LINE","granted":true}'
```

#### `coupons.saveToWallet`

**POST /members/{id}/coupons** - Give one member their own single use code for a coupon, the way a 'save this offer' button would. Same thing as coupons.issuePerMember for one person. · scope: `member.promo.issue` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `couponId` | string | yes | The coupon to make a personal code from. · min length 1 · max length 40 |
| `usageLimit` | integer | no | min 1 · max 99 |
| `unitId` | string | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/coupons" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"couponId":"example couponId"}'
```

#### `members.identities.unlink`

**DELETE /members/{id}/identities/{identityId}** - Detach a channel account from a member. Needs a key of the admin bundle: unlinking the wrong one hands a customer's chat history to somebody else. · scope: `member.customer.update` · write · AI tool: `member_unlink_identity`

Path parameters: `id`, `identityId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/members/123/identities/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `members.identities.link`

**POST /members/{id}/identities** - Attach an outside channel account (a LINE user id, a WhatsApp number, a marketplace buyer id) to this member. If that identifier already belongs to somebody else, the call fails with 409 instead of guessing. A member whose personal data was erased cannot be linked either (409 `state_conflict`): register the returning customer as a new member. · scope: `member.customer.update` · write · AI tool: `member_link_identity`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | string | yes | Channel key from GET /channels. · min length 1 · max length 30 |
| `externalId` | string | yes | The id that channel knows this person by. · min length 1 · max length 200 |
| `displayName` | string or null | no | max length 120 |
| `verified` | boolean | no | True when the shop confirmed the person really owns this account. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/identities" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"channel":"LINE","externalId":"Uxxxxxxxxxxxxxxxx"}'
```

#### `members.setOwner`

**PUT /members/{id}/owner** - Set or clear the staff member who looks after this customer. Send `ownerUserId: null` to clear it. · scope: `member.customer.update` · write · AI tool: `member_set_owner`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `ownerUserId` | string or null | yes | max length 40 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/members/123/owner" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"ownerUserId":"example ownerUserId"}'
```

#### `points.credit`

**POST /members/{id}/points/credit** - Give a member points by hand, for a goodwill gesture or to fix a missed earn. Over the shop's approval ceiling the answer is `{ pending: true, approvalRequestId }` and nothing moves until a manager approves. · scope: `member.point.adjust` · write · AI tool: `member_points_credit`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `points` | integer | yes | Points to add. Always positive; use points.adjust to take points away. · min 1 · max 1000000 |
| `reason` | string | yes | Why. Stored on the ledger row and in the audit log. · min length 1 · max length 300 |
| `expiresAt` | any or null | no | Expiry of the new lot. Leave out to use the shop's point settings. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/points/credit" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"points":1,"reason":"reason for the audit log"}'
```

#### `points.earnPurchase`

**POST /members/{id}/points/earn-purchase** - Give a member the points a purchase earns. Send the amount spent, never a number of points: the shop's own earning rules, tier multiplier, daily cap and expiry apply exactly as they do at the register. Not tied to a bill, so do not use it for a sale the register already rewarded. An amount that earns nothing answers 409 with the reason in `hint` (`below_minimum`, `daily_cap` or `points_off`). Above the shop's manual adjustment ceiling the answer is `{ pending: true, approvalRequestId, points }` and nothing moves until it is approved; a staff member of a shop without an approval chain gets 409 `over_limit`. · scope: `member.point.adjust` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `amountSatang` | integer | yes | Amount spent, in satang. · min 1 · max 100000000 |
| `unitId` | string or null | no | Branch of the purchase. Decides which point system applies. · max length 40 |
| `note` | string or null | no | Shown on the member's point history, for example a paper receipt number. · max length 200 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/points/earn-purchase" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"amountSatang":1}'
```

#### `points.transfer`

**POST /members/{id}/points/transfer** - Move points from this member to another one. Only the member themself may do this, from a customer session and with a one time code they just received; a shop key is refused on purpose. · scope: `member.point.transfer` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `toCustomerId` | string | yes | min length 1 · max length 40 |
| `points` | integer | yes | min 1 |
| `otp` | string | yes | The one time code the member asked for on their membership card page. · min length 4 · max length 10 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/points/transfer" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"toCustomerId":"example toCustomerId","points":1,"otp":"example otp"}'
```

#### `privacy.export`

**POST /members/{id}/privacy/export** - Everything the shop holds about one member, as one bundle, and a PDPA request row recording that it was taken out. Hand the bundle to the customer, not to a third party. · scope: `member.privacy.manage` · write

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/privacy/export" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reviews.request`

**POST /members/{id}/reviews/request** - Ask a member to review a bill or an appointment. Sends the review link over LINE when the member has LINE and consented; otherwise returns the link so staff can share it. Asking twice for the same bill returns the first request. · scope: `member.review.reply` · write · AI tool: `review_request`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `refType` | enum("PosSale", "Appointment") | yes | What is being reviewed. |
| `refId` | string | yes | Id of the bill or the appointment. · min length 1 · max length 40 |
| `unitId` | string or null | no | max length 40 |
| `serviceId` | string or null | no | max length 40 |
| `staffEmployeeId` | string or null | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/reviews/request" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"refType":"PosSale","refId":"example refId"}'
```

#### `rewards.redeem`

**POST /members/{id}/rewards/redeem** - Redeem a reward for a member. Needs the permission to hand rewards over; the member and the branch must be ones the caller works with (404 otherwise). The points or stamps are taken now and the answer carries the QR code the member shows when they come to collect. · scope: `member.loyalty.fulfil` · write · AI tool: `member_rewards_redeem`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rewardId` | string | yes | min length 1 · max length 40 |
| `unitId` | string or null | no | Branch handling the redemption. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/rewards/redeem" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"rewardId":"example rewardId"}'
```

#### `stamps.add`

**POST /members/{id}/stamps** - Stamp a member's card. Completing a card pays the reward straight away, so the answer tells you whether it completed and which voucher came out. · scope: `member.loyalty.stamp` · write · AI tool: `member_stamps_add`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `cardId` | string | yes | min length 1 · max length 40 |
| `count` | integer | no | How many stamps. Default 1. · min 1 · max 20 |
| `unitId` | string or null | no | max length 40 |
| `byPin` | string or null | no | The card's staff PIN, when the customer is claiming the stamp themself. · max length 12 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/stamps" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"cardId":"example cardId"}'
```

#### `members.setStatus`

**PUT /members/{id}/status** - Suspend, close or reopen a membership. The reason is written to the member's timeline. A member that was merged into another one cannot be reopened (409 `conflict`). · scope: `member.customer.update` · write · AI tool: `member_set_status`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("ACTIVE", "SUSPENDED", "CLOSED") | yes | - |
| `reason` | string | no | Shown on the member's timeline next to the change. · max length 200 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/members/123/status" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"status":"ACTIVE"}'
```

#### `members.setTags`

**PUT /members/{id}/tags** - Add and remove tags on one member in a single call. Existing tags keep their order. · scope: `member.customer.update` · write · AI tool: `member_set_tags`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `add` | array of string | no | max 30 items |
| `remove` | array of string | no | max 30 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/members/123/tags" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `sources.touch`

**POST /members/{id}/touch** - Record that the shop reached this member through a channel again (a campaign click, a QR scan). The very first touch of a member is written once and never overwritten; the last touch is replaced every time. · scope: `member.customer.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `source` | enum("WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER") | yes | - |
| `sourceChannel` | string or null | no | Channel key from GET /channels, when the source is a channel. · max length 30 |
| `linkId` | string or null | no | max length 40 |
| `campaignId` | string or null | no | max length 40 |
| `staffUserId` | string or null | no | max length 40 |
| `referrerCustomerId` | string or null | no | Member who introduced this person, for a referral. · max length 40 |
| `unitId` | string or null | no | max length 40 |
| `occurredAt` | string or null | no | When it happened, ISO-8601. Default now. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/touch" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"source":"WALK_IN"}'
```

#### `wallet.apply`

**POST /members/{id}/wallet/apply** - Actually spend the chosen rights on an open sale: vouchers are marked used, points are burned, the gift card is charged. Everything happens inside the sale's transaction, so if one right cannot be used nothing at all is spent. A gift card in `choices` counts as a card lookup (same caps as `giftcards.balance`, 429 above them). · scope: `member.customer.update` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `saleId` | string | yes | The POS sale the rights are spent on. It must already exist. · min length 1 · max length 40 |
| `unitId` | string or null | no | max length 40 |
| `cart` | object | yes | - |
| `choices` | object | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/wallet/apply" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"saleId":"example saleId","cart":{},"choices":{}}'
```

#### `members.update`

**PATCH /members/{id}** - Change a member: system fields and custom fields in `fields`, plus tags, owner and home branch. Only what you send is touched. · scope: `member.customer.update` · write · AI tool: `member_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fields` | object | no | System fields (firstName, phone, ...) and custom fields, all keyed by field key. |
| `tags` | array of string | no | Replaces the whole tag list. Use PUT /tags to add or remove single tags. · max 30 items |
| `status` | enum("ACTIVE", "SUSPENDED", "CLOSED", "MERGED") | no | - |
| `ownerUserId` | string or null | no | max length 40 |
| `homeUnitId` | string or null | no | max length 40 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/members/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `members.duplicates.dismiss`

**POST /members/duplicates/{pairId}/dismiss** - Mark a duplicate pair as two different people, so it stops coming back in the duplicates list. · scope: `member.customer.merge` · write · AI tool: `member_duplicate_dismiss`

Path parameters: `pairId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/duplicates/123/dismiss" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `members.duplicates.scan`

**POST /members/duplicates/scan** - Scan the shop's contacts for people who look like the same person (same tax id, same phone, or a very similar name) and record the new pairs, so GET /members/duplicates can list them. Pairs already merged or dismissed are left alone and no member is changed. Returns `newPairs` and `openPairs`, counting only pairs the caller can see (up to the 200 newest). Limited to 2 scans per shop every 5 minutes (429 `rate_limited`). · scope: `member.customer.merge` · write

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/duplicates/scan" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `members.export`

**POST /members/export** - Export the members matching a filter as CSV. The file comes back inline in `csv` (UTF-8, no BOM) together with the row count; exporting is audited because it takes personal data out of the shop. · scope: `member.customer.export` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `filters` | object | no | - |
| `columns` | array of string | yes | Column keys, for example memberCode, name, phone, tier, points or any custom field key. · max 60 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/export" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"columns":["memberCode","name"]}'
```

#### `members.import.start`

**POST /members/import** - Import members from rows you already parsed. `dryRun: true` only checks the rows and reports what would happen; without it the rows are imported and the counters come back in the same reply. · scope: `member.customer.import` · write · AI tool: `member_import_preview`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `rows` | array of object | yes | Rows of the file, each a flat object of column name to cell text. · max 5000 items |
| `mapping` | object | yes | Column name to field key, as listed by GET /fields/layout. Unknown field keys are rejected. |
| `dryRun` | boolean | no | Check only, write nothing. Default false. |
| `options` | object | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/import" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"rows":[{"เบอร์โทร":"0812345678","ชื่อ":"สมชาย"}],"mapping":{"เบอร์โทร":"phone","ชื่อ":"firstName"}}'
```

#### `members.resolve`

**POST /members/resolve** - Answer 'who is this person' for an outside system: give a channel account plus whatever contact details you have, get back the member it belongs to (and link the account to them). No match returns `customerId: null` with candidates by name, and never creates anybody. · scope: `member.customer.update` · write · AI tool: `member_resolve`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | string | yes | Channel key from GET /channels. · min length 1 · max length 30 |
| `externalId` | string | yes | The id that channel knows this person by. · min length 1 · max length 200 |
| `phone` | string or null | no | Matched first, before email and before the channel id. · max length 30 |
| `email` | string or null | no | max length 160 |
| `displayName` | string or null | no | Used to suggest candidates when nothing matched. · max length 120 |
| `contactId` | string or null | no | Chat contact id, when the caller is a chat integration. · max length 40 |
| `verified` | boolean | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/resolve" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"channel":"LINE","externalId":"Uxxxxxxxxxxxxxxxx"}'
```

#### `members.create`

**POST /members** - Register a member. A phone or email that already belongs to somebody in this system returns that person instead of creating a second record (`created: false` plus their card). · scope: `member.customer.create` · write · AI tool: `member_register`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `phone` | string or null | no | Thai mobile number. At least one of phone, email or an identity is needed. · max length 30 |
| `email` | string or null | no | max length 160 |
| `firstName` | string or null | no | max length 80 |
| `lastName` | string or null | no | max length 80 |
| `name` | string or null | no | Full display name, when first and last are not known separately. · max length 160 |
| `nickname` | string or null | no | max length 80 |
| `birthDate` | string or null | no | Date of birth as YYYY-MM-DD. · max length 30 |
| `gender` | string or null | no | max length 20 |
| `fields` | object | no | Custom field values keyed by field key, as listed by GET /fields/layout. |
| `consents` | array of object | no | Marketing consent per channel, using the keys from GET /channels. · max 20 items |
| `marketingConsent` | boolean | no | One switch for the whole shop: true records consent for every channel the shop can actually send on today. A channel listed in `consents` keeps the value given there. |
| `source` | enum("WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER") | yes | How this person reached the shop. An API key that does not know should send API. |
| `sourceDetail` | object | no | Free form detail of the source, for example { linkCode: 'fb-sep' }. |
| `sourceChannel` | string or null | no | Channel key from GET /channels, when the source is a channel. · max length 30 |
| `referralCode` | string or null | no | Referral code of the member who introduced this person. · max length 40 |
| `homeUnitId` | string or null | no | Business unit id of the branch this member belongs to. · max length 40 |
| `tags` | array of string | no | max 30 items |

**Where consent came from.** Called with an API key or over MCP, every consent - in `consents[]`, or filled in by `marketingConsent: true` - is recorded with source `API` (shown to the shop as "ผ่านระบบภายนอก"). You can leave `source` out of `consents[]`; a value from the list (`SIGNUP_FORM`, `LIFF`, `STAFF`, `IMPORT`, `API`, `CUSTOMER_SELF`) is accepted but not used, and any other value answers 422 with nothing written. A shop website or signup kiosk connected with an API key therefore always records `API` too.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"source":"WALK_IN"}'
```

#### `me.update`

**PATCH /me** - The signed-in customer edits their own details. Only fields the shop marked as customer editable may be sent. Needs a customer session; a shop API key gets 401 customer_session_required. · scope: customer session (`cs_...`) · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fields` | object | no | Only field keys whose `customerEditable` is true in GET /fields/layout?audience=customer. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/me" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `notifications.settings.set`

**PUT /notifications/settings** - Change the notification switches: quiet hours (messages inside the window wait until it ends), respect consent per channel, and let transactional notifications through without marketing consent. · scope: `member.settings.manage` · write · AI tool: `notification_settings_set`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `quietHours` | object | no | - |
| `respectConsent` | boolean | no | - |
| `transactionalOverride` | boolean | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/notifications/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `notifications.testSend`

**POST /notifications/templates/{key}/test** - Render one notification with sample values and send it to the person behind the key on the chosen channel (never to a member). Answers the rendered preview and whether it could be delivered; nothing is logged as a member notification. · scope: `member.settings.manage` · write · AI tool: `notification_test_send`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `channel` | enum("LINE", "EMAIL", "SMS", "PUSH") | yes | Which channel's text to render and send. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/notifications/templates/WELCOME/test" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"channel":"LINE"}'
```

#### `notifications.templates.set`

**PUT /notifications/templates/{key}** - Change one notification: its switch, timing (IMMEDIATE or DAILY_DIGEST at `digestHour`), lead days (POINTS_EXPIRING) and the text per channel. Only the variables listed for that notification are accepted; anything else answers 400 with the allowed list. · scope: `member.settings.manage` · write · AI tool: `notification_template_set`

Path parameters: `key` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `timing` | enum("IMMEDIATE", "DAILY_DIGEST") | no | - |
| `digestHour` | integer | no | min 0 · max 23 |
| `leadDays` | array of integer | no | max 5 items |
| `channels` | object | no | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/notifications/templates/WELCOME" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `points.reverse`

**POST /points/reverse** - Undo every point movement caused by one document, putting points back into the lots they came from. Use this when a sale or booking is cancelled outside Lekaa. · scope: `member.point.adjust` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `refType` | string | yes | Document type the points came from, for example `PosSale`. · min length 1 · max length 40 |
| `refId` | string | yes | min length 1 · max length 40 |
| `reason` | string | no | max length 300 |
| `unitId` | string or null | no | max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/points/reverse" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"refType":"example refType","refId":"example refId"}'
```

#### `points.rules.toggle`

**POST /points/rules/{id}/toggle** - Turn an earn rule on or off. Points already given stay; only future sales change. · scope: `member.settings.manage` · write · AI tool: `member_point_rule_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/points/rules/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `points.rules.upsert`

**POST /points/rules** - Add an earn rule, or replace one by sending its `id`. The config shape depends on `kind`; a wrong shape fails with 422 and the offending key. · scope: `member.settings.manage` · write · AI tool: `member_point_rule_save`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `id` | string | no | Leave out to create. · max length 40 |
| `kind` | enum("BASE", "TIER_MULTIPLIER", "ITEM_BONUS", "CATEGORY_BONUS", "TIME_MULTIPLIER", "EVENT_BONUS") | yes | - |
| `config` | object | yes | Rule settings. BASE takes `satangPerPoint` and `base`; the others take their own keys. |
| `priority` | integer | no | min 0 · max 999 |
| `active` | boolean | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/points/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"BASE","config":{}}'
```

#### `points.settings.set`

**PUT /points/settings** - Change point settings. Send only the keys you want to move; the rest are left alone. Changes apply to future earns, never retroactively. · scope: `member.settings.manage` · write · AI tool: `member_point_settings_set`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `satangPerPoint` | integer | no | min 1 |
| `active` | boolean | no | - |
| `expiryMode` | enum("MONTHS", "END_OF_YEAR", "NEVER") | no | - |
| `expiryMonths` | integer | no | min 1 · max 120 |
| `remindDays` | array of integer | no | max 5 items |
| `burnRateSatang` | integer | no | min 1 |
| `burnMinPoints` | integer | no | min 0 |
| `burnMaxPct` | integer | no | min 0 · max 100 |
| `transferEnabled` | boolean | no | - |
| `transferMonthlyCap` | integer or null | no | min 0 |
| `adjustApprovalOver` | integer or null | no | min 0 |
| `earnBase` | enum("NET", "GROSS") | no | - |
| `excludeGiftCard` | boolean | no | - |
| `excludeVoucher` | boolean | no | - |
| `dailyCap` | integer or null | no | min 0 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/points/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `privacy.policies.publish`

**POST /privacy/policies/{version}/publish** - Put one version of the policy into force. From then on new consents are recorded against that version number. · scope: `member.privacy.manage` · write

Path parameters: `version` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `effectiveAt` | string | no | When it starts to apply as an ISO-8601 instant. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/privacy/policies/123/publish" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `privacy.policies.create`

**POST /privacy/policies** - Write a new version of the privacy policy. It stays a draft until it is published, so customers keep agreeing to the old one meanwhile. · scope: `member.privacy.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `bodyHtml` | string | yes | The policy text as HTML. Scripts and event handlers are stripped. · min length 1 · max length 200000 |
| `effectiveAt` | string | no | When it starts to apply as an ISO-8601 instant. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/privacy/policies" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"bodyHtml":"<p>นโยบายความเป็นส่วนตัวของร้าน</p>"}'
```

#### `privacy.sensitive.set`

**PUT /privacy/sensitive** - Set who may open one sensitive section or field. Read and operate API keys are never allowed in, whatever this policy says; it only widens or narrows what people (and admin keys) can see. · scope: `member.privacy.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `targetType` | enum("SECTION", "FIELD") | yes | - |
| `targetId` | string | yes | Id of the section or the field. · min length 1 · max length 40 |
| `roles` | array of enum("OWNER", "MANAGER", "STAFF") | yes | Shop roles allowed in. An empty list means role alone never opens it. · max 3 items |
| `hrPositions` | array of string | no | HR positions allowed in, for example 'พยาบาล'. · max 50 items |
| `hrDepartments` | array of string | no | HR department ids allowed in. · max 50 items |
| `sameUnitOnly` | boolean | no | Only for members whose home branch the viewer covers. |
| `logAccess` | boolean | no | Record every view in the access log. Default true. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/privacy/sensitive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"targetType":"SECTION","targetId":"sec_123","roles":["OWNER","MANAGER"]}'
```

#### `referrals.reject`

**POST /referrals/{id}/reject** - Reject a referral that is still pending (for example a self referral the fraud check missed). No rewards will be paid for it. · scope: `member.referral.manage` · write · AI tool: `referral_reject`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string or null | no | max length 200 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/referrals/123/reject" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `referrals.program.set`

**PUT /referrals/program** - Change the referral programme. Send only what you want to move. Referrals already made keep the rules they were made under. · scope: `member.referral.manage` · write · AI tool: `referral_program_set`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | no | - |
| `referrerRewardKind` | enum("POINTS", "VOUCHER") | no | - |
| `referrerRewardValue` | one of several shapes | no | POINTS reward: { points } · VOUCHER reward: { kind, value, validDays }. |
| `refereeRewardKind` | enum("POINTS", "VOUCHER") | no | - |
| `refereeRewardValue` | one of several shapes | no | POINTS reward: { points } · VOUCHER reward: { kind, value, validDays }. |
| `convertOn` | enum("SIGNUP", "FIRST_PURCHASE") | no | - |
| `minFirstPurchaseSatang` | integer or null | no | min 0 |
| `monthlyCap` | integer or null | no | Most rewarded referrals per referrer per Thai month. Null = no cap. · min 1 · max 10000 |
| `fraudPhoneDevice` | boolean | no | - |
| `shareText` | string | no | Variables: {ร้าน} {รางวัลเพื่อน} {link}. · max length 500 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/referrals/program" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `reviews.escalate`

**POST /reviews/{id}/escalate** - Hand a review to a manager now: opens (or returns) a task card on the configured board, assigns it and notifies. Calling again returns the same card. · scope: `member.review.reply` · write · AI tool: `review_escalate`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/reviews/123/escalate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `reviews.hide`

**POST /reviews/{id}/hide** - Hide a review (spam, abuse). It is never deleted, just left out of the averages and the inbox; the reason is kept. · scope: `member.review.reply` · write · AI tool: `review_hide`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 200 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/reviews/123/hide" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `reviews.reply`

**POST /reviews/{id}/reply** - Reply to a review. The reply is sent to the customer over LINE when possible; sending the same text again changes nothing, a new text edits the reply. · scope: `member.review.reply` · write · AI tool: `review_reply`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `body` | string | yes | min length 1 · max length 2000 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/reviews/123/reply" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"body":"example body"}'
```

#### `reviews.settings.set`

**PUT /reviews/settings** - Change review settings. Send only what you want to move. · scope: `member.settings.manage` · write · AI tool: `review_settings_set`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `askAfterHours` | integer | no | min 0 · max 720 |
| `rewardPoints` | integer | no | Points given when a customer sends a review (0 = none). · min 0 · max 100000 |
| `escalateBelow` | integer | no | Ratings at or below this open a task card. · min 1 · max 5 |
| `escalateBoardId` | string or null | no | max length 40 |
| `escalateAssigneeRole` | enum("OWNER", "MANAGER", "STAFF") | no | - |
| `replyTemplate` | string | no | max length 2000 |
| `googleReviewUrl` | string or null | no | max length 500 · format uri |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/reviews/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `rewards.toggle`

**POST /rewards/{id}/toggle** - Show or hide a reward. Hiding it stops new redemptions; ones already waiting can still be collected. · scope: `member.loyalty.manage` · write · AI tool: `member_reward_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/rewards/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `rewards.update`

**PATCH /rewards/{id}** - Change a reward. Redemptions already made keep the cost they were made at. · scope: `member.loyalty.manage` · write · AI tool: `member_reward_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 80 |
| `description` | string or null | no | max length 500 |
| `kind` | enum("ITEM", "SERVICE", "VOUCHER", "DISCOUNT") | no | - |
| `pointsCost` | integer | no | Points the member pays. 0 with `stampsCost` means it is paid in stamps only. · min 0 |
| `stampCardId` | string or null | no | max length 40 |
| `stampsCost` | integer or null | no | min 0 |
| `stock` | integer or null | no | Null means unlimited. · min 0 |
| `tierDefIds` | array of string | no | max 20 items |
| `perMemberMonthly` | integer or null | no | min 1 · max 99 |
| `startAt` | any or null | no | - |
| `endAt` | any or null | no | - |
| `unitIds` | array of string | no | max 50 items |
| `pickupDays` | integer | no | How long the member has to collect before the redemption expires. · min 1 · max 365 |
| `showToCustomer` | boolean | no | - |
| `imageFileId` | string or null | no | max length 60 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/rewards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `rewards.cancel`

**POST /rewards/redemptions/{id}/cancel** - Cancel a redemption and give the points, stamps and stock back to the member. Cancelling again refunds nothing more and says `already: true`. · scope: `member.loyalty.fulfil` · write · AI tool: `member_reward_cancel`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/rewards/redemptions/123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `rewards.fulfil`

**POST /rewards/redemptions/{id}/fulfil** - Mark a redemption as collected. Calling it twice is safe: the second call changes nothing and says `already: true` with who handed it over and when. · scope: `member.loyalty.fulfil` · write · AI tool: `member_reward_fulfil`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Branch that handed the item over. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/rewards/redemptions/123/fulfil" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `rewards.create`

**POST /rewards** - Add a reward to the catalogue. · scope: `member.loyalty.manage` · write · AI tool: `member_reward_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 80 |
| `description` | string or null | no | max length 500 |
| `kind` | enum("ITEM", "SERVICE", "VOUCHER", "DISCOUNT") | yes | - |
| `pointsCost` | integer | yes | Points the member pays. 0 with `stampsCost` means it is paid in stamps only. · min 0 |
| `stampCardId` | string or null | no | max length 40 |
| `stampsCost` | integer or null | no | min 0 |
| `stock` | integer or null | no | Null means unlimited. · min 0 |
| `tierDefIds` | array of string | no | max 20 items |
| `perMemberMonthly` | integer or null | no | min 1 · max 99 |
| `startAt` | any or null | no | - |
| `endAt` | any or null | no | - |
| `unitIds` | array of string | no | max 50 items |
| `pickupDays` | integer | no | How long the member has to collect before the redemption expires. · min 1 · max 365 |
| `showToCustomer` | boolean | no | - |
| `imageFileId` | string or null | no | max length 60 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/rewards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","kind":"ITEM","pointsCost":0}'
```

#### `segments.update`

**PATCH /segments/{id}** - Rename a segment, change its conditions or its visibility. Fields you leave out keep their value; the member count is refreshed. · scope: `member.promo.manage` · write · AI tool: `segment_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 120 |
| `definition` | one of several shapes | no | Either `{ groups: [{ conditions: [...] }] }` (groups are OR-ed, conditions inside a group are AND-ed) or a plain list of conditions (one group). `{ groups: [] }` means every member. |
| `scope` | enum("TEAM", "PRIVATE") | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/segments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `segments.create`

**POST /segments** - Save a customer segment. The member count is taken at save time and shown in lists; campaigns re-evaluate the definition when they are built. · scope: `member.promo.manage` · write · AI tool: `segment_save`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | What the group is for, as the team will read it. · min length 1 · max length 120 |
| `definition` | one of several shapes | yes | Either `{ groups: [{ conditions: [...] }] }` (groups are OR-ed, conditions inside a group are AND-ed) or a plain list of conditions (one group). `{ groups: [] }` means every member. |
| `scope` | enum("TEAM", "PRIVATE") | no | TEAM (default) is visible to everyone who may read promotions; PRIVATE only to its owner. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/segments" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","definition":"example definition"}'
```

#### `settings.set`

**PUT /settings** - Change settings of several areas at once. Send only the areas and fields you want to move; each area goes through its own rules (referral needs member.referral.manage, gift cards member.giftcard.manage). Answers the full settings after the change. · scope: `member.settings.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `review` | object | no | Same fields as PUT /reviews/settings. |
| `referral` | object | no | Same fields as PUT /referrals/program. |
| `notifications` | object | no | System switches. Templates change one at a time with PUT /notifications/templates/{key}. |
| `giftCard` | object | no | Same fields as PUT /giftcards/settings (including `acknowledge` for legal warnings). |
| `reports` | object | no | Scheduled report email. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `sources.links.toggle`

**PUT /sources/links/{id}/active** - Turn a link on or off. A link that is off stops accepting signups but keeps its history in the report. · scope: `member.settings.manage` · write · AI tool: `member_source_link_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/sources/links/123/active" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `sources.links.update`

**PATCH /sources/links/{id}** - Change a link's name, channel, target, campaign or cost. The code in the URL never changes, so printed QR codes keep working. · scope: `member.settings.manage` · write · AI tool: `member_source_link_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string or null | no | min length 1 · max length 120 |
| `source` | enum("WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER") or null | no | - |
| `target` | enum("LIFF_JOIN", "WEB_FORM", "CHAT") or null | no | - |
| `campaignId` | string or null | no | max length 40 |
| `unitId` | string or null | no | max length 40 |
| `utm` | object or null | no | - |
| `costSatang` | integer or null | no | min 0 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/sources/links/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `sources.links.create`

**POST /sources/links** - Create a trackable link with its QR code: a poster at the shop, a Facebook ad, a partner page. Everybody who signs up through it is attributed to it, so the report can tell you what each channel really costs per member. · scope: `member.settings.manage` · write · AI tool: `member_source_link_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | What this link is, as it will read in the report. · min length 1 · max length 120 |
| `source` | enum("WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER") | yes | Which channel family it belongs to. |
| `target` | enum("LIFF_JOIN", "WEB_FORM", "CHAT") | yes | Where a person who opens it lands. |
| `code` | string or null | no | Short code in the URL. Omitted means the system picks one. · max length 32 |
| `campaignId` | string or null | no | max length 40 |
| `unitId` | string or null | no | Business unit this link belongs to. · max length 40 |
| `utm` | object or null | no | UTM parameters to carry through, for example { utm_source: 'facebook' }. |
| `costSatang` | integer or null | no | What this channel costs, in satang, so the report can show cost per signup. · min 0 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/sources/links" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"QR หน้าร้านป่าตอง","source":"WALK_IN","target":"LIFF_JOIN"}'
```

#### `stamps.cards.toggle`

**POST /stamps/cards/{id}/toggle** - Turn a stamp card on or off. Turning it off stops new stamps but never removes stamps members already earned. · scope: `member.loyalty.manage` · write · AI tool: `member_stamp_card_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/stamps/cards/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `stamps.cards.update`

**PATCH /stamps/cards/{id}** - Change a stamp card. Cards members already hold keep the stamps they have; the new rules apply from now on. · scope: `member.loyalty.manage` · write · AI tool: `member_stamp_card_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 80 |
| `description` | string or null | no | max length 300 |
| `slots` | integer | no | min 3 · max 30 |
| `ruleKind` | enum("PER_SALE_MIN", "PER_ITEM", "PER_VISIT", "PER_DAY", "MANUAL") | no | - |
| `ruleConfig` | object or null | no | - |
| `rewardKind` | enum("VOUCHER", "REWARD", "POINTS", "DISCOUNT_NEXT") | no | - |
| `rewardConfig` | object or null | no | What a full card pays out. Depends on `rewardKind`, for example `{ points: 50 }`. |
| `autoRestart` | boolean | no | Start a fresh card the moment one is completed. Default true. |
| `validMonths` | integer or null | no | min 1 · max 120 |
| `tierDefIds` | array of string | no | Empty means every tier can collect. · max 20 items |
| `unitIds` | array of string | no | Empty means every branch. · max 50 items |
| `sortOrder` | integer | no | min 0 · max 999 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/stamps/cards/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `stamps.cards.create`

**POST /stamps/cards** - Create a stamp card. It starts active, so members can collect on it from the next qualifying sale. · scope: `member.loyalty.manage` · write · AI tool: `member_stamp_card_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 80 |
| `description` | string or null | no | max length 300 |
| `slots` | integer | yes | min 3 · max 30 |
| `ruleKind` | enum("PER_SALE_MIN", "PER_ITEM", "PER_VISIT", "PER_DAY", "MANUAL") | yes | - |
| `ruleConfig` | object or null | no | - |
| `rewardKind` | enum("VOUCHER", "REWARD", "POINTS", "DISCOUNT_NEXT") | yes | - |
| `rewardConfig` | object or null | no | What a full card pays out. Depends on `rewardKind`, for example `{ points: 50 }`. |
| `autoRestart` | boolean | no | Start a fresh card the moment one is completed. Default true. |
| `validMonths` | integer or null | no | min 1 · max 120 |
| `tierDefIds` | array of string | no | Empty means every tier can collect. · max 20 items |
| `unitIds` | array of string | no | Empty means every branch. · max 50 items |
| `sortOrder` | integer | no | min 0 · max 999 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/stamps/cards" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","slots":3,"ruleKind":"PER_SALE_MIN","rewardKind":"VOUCHER"}'
```

#### `stamps.void`

**POST /stamps/events/{id}/void** - Cancel one stamping. The stamps go back off the card; a reward already paid out for that cycle is not clawed back automatically. · scope: `member.loyalty.manage` · write · AI tool: `member_stamp_void`

Path parameters: `id` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/stamps/events/123/void" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)"
```

#### `tiers.archive`

**POST /tiers/{id}/archive** - Retire a tier. Members sitting in it have to go somewhere, so name the tier they move to. · scope: `member.tier.manage` · write · AI tool: `member_tier_archive`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `moveToTierId` | string or null | no | Tier the current members are moved to. Required when the tier is not empty. · max length 40 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/tiers/123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `tiers.benefits.set`

**PUT /tiers/{id}/benefits** - Replace the whole benefit list of a tier. Whatever you send is what the tier grants from then on, so read the tier first if you only mean to add one. · scope: `member.tier.manage` · write · AI tool: `member_tier_benefits_set`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `benefits` | array of object | yes | max 20 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/tiers/123/benefits" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"benefits":[{"type":"DISCOUNT_PCT","config":{"pct":10}}]}'
```

#### `tiers.rules.set`

**PUT /tiers/{id}/rules** - Set how members reach this tier and how they keep it. Send `null` for a rule to remove it. Nothing moves until the next review, so run the dry run first. · scope: `member.tier.manage` · write · AI tool: `member_tier_rules_set`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `upgrade` | object or null | no | What a member must reach to move up into this tier. |
| `keep` | object or null | no | What a member must keep doing to stay in it. |
| `reviewCron` | string or null | no | max length 60 |
| `graceDays` | integer | no | min 0 · max 365 |
| `notifyBeforeDays` | integer | no | min 0 · max 365 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/tiers/123/rules" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `tiers.update`

**PATCH /tiers/{id}** - Rename a tier, change its colour or icon, or move the default to it. · scope: `member.tier.manage` · write · AI tool: `member_tier_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 60 |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | no | - |
| `icon` | string or null | no | max length 40 |
| `description` | string or null | no | max length 300 |
| `isDefault` | boolean | no | - |
| `paidPlanId` | string or null | no | max length 40 |
| `reviewCron` | string or null | no | When the periodic tier review runs for this tier. · max length 60 |
| `graceDays` | integer | no | Days a member keeps the tier after falling below the keep rule. · min 0 · max 365 |
| `notifyBeforeDays` | integer | no | Warn the member this many days before they lose the tier. · min 0 · max 365 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/tiers/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `tiers.reorder`

**PUT /tiers/order** - Set the ladder order, lowest tier first. Send every tier id. · scope: `member.tier.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `ids` | array of string | yes | max 30 items |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/tiers/order" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"ids":"cus_123,cus_456"}'
```

#### `tiers.reviewNow`

**POST /tiers/review** - Run the tier review for the whole shop right now instead of waiting for the schedule. Members move up, fall or get their warning, exactly as the nightly job would do it. · scope: `member.tier.manage` · write · AI tool: `member_tier_review_now`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerIds` | array of string | no | Review only these members. Omit for the whole shop. · max 500 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/tiers/review" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `tiers.create`

**POST /tiers** - Add a tier to the ladder. It starts with no rules, so nobody moves into it until you set them. · scope: `member.tier.manage` · write · AI tool: `member_tier_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `key` | string | yes | Stable reference, lowercase letters, digits and underscore, for example `gold`. · min length 1 · max length 40 |
| `name` | string | yes | What members and staff see. · min length 1 · max length 60 |
| `color` | enum("SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE") | yes | - |
| `icon` | string or null | no | max length 40 |
| `description` | string or null | no | max length 300 |
| `isDefault` | boolean | no | Where new members start. Only one tier may be the default. |
| `paidPlanId` | string or null | no | Subscription plan that grants this tier, for a paid membership. · max length 40 |
| `legacyTier` | enum("MEMBER", "SILVER", "GOLD", "PLATINUM") or null | no | Old fixed tier this one replaces, so existing integrations keep working. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/tiers" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"key":"gold","name":"ทอง","color":"SLATE"}'
```

#### `vouchers.cancel`

**POST /vouchers/{id}/cancel** - Void a voucher that should never have been issued. The member loses it, so say why. · scope: `member.promo.manage` · write · AI tool: `member_voucher_cancel`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | min length 1 · max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log"}'
```

#### `vouchers.redeem`

**POST /vouchers/{id}/redeem** - Mark a voucher as used on a sale or an appointment. A voucher can only be used once, so a second call fails. · scope: `member.promo.issue` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | string | yes | min length 1 · max length 40 |
| `saleId` | string or null | no | max length 40 |
| `appointmentId` | string or null | no | max length 40 |
| `discountSatang` | integer or null | no | What it actually took off. Recorded for the campaign report. · min 0 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/123/redeem" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"customerId":"example customerId"}'
```

#### `vouchers.release`

**POST /vouchers/{id}/release** - Give a used voucher back to the member because the sale was cancelled. A voucher that expired while it was tied up gets extra days so the member is not punished for the shop's mistake. · scope: `member.promo.issue` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string or null | no | max length 300 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/123/release" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `vouchers.templates.toggle`

**POST /vouchers/templates/{id}/toggle** - Turn a template on or off. Vouchers already in members' hands are untouched. · scope: `member.promo.manage` · write · AI tool: `member_voucher_template_toggle`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/templates/123/toggle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"active":true}'
```

#### `vouchers.templates.update`

**PATCH /vouchers/templates/{id}** - Change a voucher template. Vouchers already issued keep the rules they were issued with. · scope: `member.promo.manage` · write · AI tool: `member_voucher_template_update`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | min length 1 · max length 80 |
| `kind` | enum("FIXED", "PERCENT", "FREE_ITEM", "FREE_SERVICE") | no | - |
| `value` | integer | no | FIXED: satang off. PERCENT: whole percent. FREE_*: how many units. · min 1 |
| `config` | object | no | - |
| `validDays` | integer | no | How long an issued voucher lives. · min 1 · max 3650 |
| `origin` | enum("TIER", "BIRTHDAY", "JOURNEY", "CAMPAIGN", "REDEEM", "COMPENSATION", "REFERRAL", "STAMP", "MANUAL", "API") | no | - |
| `active` | boolean | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/vouchers/templates/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `vouchers.templates.create`

**POST /vouchers/templates** - Create a voucher template so the same offer can be issued again and again without retyping the rules. · scope: `member.promo.manage` · write · AI tool: `member_voucher_template_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | min length 1 · max length 80 |
| `kind` | enum("FIXED", "PERCENT", "FREE_ITEM", "FREE_SERVICE") | yes | - |
| `value` | integer | yes | FIXED: satang off. PERCENT: whole percent. FREE_*: how many units. · min 1 |
| `config` | object | no | - |
| `validDays` | integer | yes | How long an issued voucher lives. · min 1 · max 3650 |
| `origin` | enum("TIER", "BIRTHDAY", "JOURNEY", "CAMPAIGN", "REDEEM", "COMPENSATION", "REFERRAL", "STAMP", "MANUAL", "API") | yes | - |
| `active` | boolean | no | - |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers/templates" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"สมชาย ใจดี","kind":"FIXED","value":1,"validDays":1,"origin":"TIER"}'
```

#### `vouchers.issue`

**POST /vouchers** - Issue vouchers to one or more members, either from a template or with the rules written inline. When the batch is worth more than the shop's ceiling the answer is `{ pending: true, approvalRequestId, batchId }` and nothing is issued until it is approved. · scope: `member.promo.issue` · write · AI tool: `member_vouchers_issue`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `customerIds` | array of string | yes | max 500 items |
| `templateId` | string or null | no | Use a template. Send `adhoc` instead to write the rules inline. · max length 40 |
| `adhoc` | object or null | no | - |
| `origin` | enum("TIER", "BIRTHDAY", "JOURNEY", "CAMPAIGN", "REDEEM", "COMPENSATION", "REFERRAL", "STAMP", "MANUAL", "API") | yes | Why it is being issued. Shows up in reports and on the member's timeline. |
| `originRef` | object or null | no | - |
| `reason` | string or null | no | max length 300 |
| `notify` | boolean | no | Tell the member through their chat channel when it is issued. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/vouchers" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"customerIds":[],"origin":"TIER"}'
```

#### `webhooks.test`

**POST /webhooks/{id}/test** - Send one signed test delivery to the endpoint right now (payload `{ test: true }`), whatever events it subscribes to, and log it like a real delivery. · scope: `member.api.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `event` | string | no | Event type to put in the test (default member.updated). · max length 80 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/webhooks/123/test" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `webhooks.update`

**PATCH /webhooks/{id}** - Change the events an endpoint receives or pause it (`active: false`). The secret does not change, so the receiving system keeps verifying signatures. · scope: `member.api.manage` · write

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `events` | array of string | no | max 60 items |
| `active` | boolean | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/member/webhooks/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `webhooks.create`

**POST /webhooks** - Add an https endpoint that receives the chosen member events. The signing secret is in `secret` and is shown only in this reply; verify every delivery with HMAC-SHA256 of the raw body. · scope: `member.api.manage` · write

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `url` | string | yes | https URL that accepts POST. · min length 1 · max length 500 |
| `events` | array of string | yes | Member events to receive (see the Webhooks section). · max 60 items |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/webhooks" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"url":"example url","events":[]}'
```

### Danger operations

Hard or impossible to undo. On top of the write rules they need `confirm: true` and a `reason` of at least 5 characters. An AI agent must ask a human before calling these. 10 of the 223 operations.

#### `apikeys.revoke`

**DELETE /api-keys/{id}** - Revoke a key of this member system. It stops working immediately (the next call with it answers 401). A key of another system or module answers 404. · scope: `member.api.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/api-keys/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `campaigns.send`

**POST /campaigns/{id}/send** - Send the campaign now (or hand it to the scheduler when `scheduledAt` is in the future). Hard to undo: messages already delivered cannot be recalled, so this needs `confirm: true` and a `reason`. Consent is checked per member and channel at the moment of sending; members already handled are never sent twice. Refused when the campaign is being sent right now (409), when its audience cannot be read, and for a campaign made on the first-generation marketing page, edited or not (create a new campaign to send it). An older campaign with no member system recorded on it is never sent by the scheduler: with a `scheduledAt` in the future nobody receives it and the answer carries `note` (English) and `note_th` (Thai). A campaign handed to the scheduler is sent with the permissions you have at the send time (`note` and `note_th` say so). `voucher` in the answer is the voucher template handed out with this send - `name` and `worth` (English) / `worth_th` (Thai) per recipient - or `null` when none is attached. Send `expectedUpdatedAt` and `expectedVoucherMark` (the `updatedAt` and `voucherMark` you read) to be refused (409, nothing is sent) when the campaign or its voucher template changed since then. `status` in the answer is the campaign's real status when this call ended. · scope: `member.promo.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 |
| `expectedUpdatedAt` | string | no | `updatedAt` of the campaign you read before this call. If the campaign changed since then the answer is 409 and nothing is saved or sent. · format date-time |
| `expectedVoucherMark` | string or null | no | `voucherMark` of the campaign you read before this call (`null` = no voucher). If the voucher template this campaign would hand out is not that one any more (value, kind, conditions or validity edited, or another template) the answer is 409 and nothing is saved or sent. Leave it out when you attach another template in the same call. · max length 100 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/campaigns/123/send" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `giftcards.pin.reissue`

**POST /giftcards/{number}/pin/reissue** - Issue a new PIN for an existing gift card, for when the buyer never received it or lost it. `{number}` is the card number or its `giftCardId`. The old PIN stops working immediately, a lock caused by wrong PINs is lifted, and the balance does not change. The new PIN and the full card number (`cardNumber`) are returned once: a replay with the same Idempotency-Key answers `null` for both, so send a new request to issue another PIN. Refused for a frozen or expired card. Send `confirm: true` and a `reason`; who asked and why is kept in the audit log. Only a person signed in to the app can do this: an API key gets 403 `human_confirmation_required`. · scope: `member.giftcard.manage` · danger

Path parameters: `number` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why a new PIN is needed. Kept in the audit log. · min length 5 · max length 300 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/giftcards/123/pin/reissue" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `members.merge`

**POST /members/{id}/merge** - Merge a duplicate into this member: points, history, identities and consents move over and the other record becomes MERGED. Per channel, a real withdrawal on either record wins; otherwise consent on either record wins. A box simply left unticked in the signup form or at the till is not a withdrawal; a refusal recorded through the API, held by the CRM for the same person (even when that member has no consent row) or carried over from old data counts as one. A record that was merged before cannot be merged again, on either side, and a member whose personal data was erased cannot be the one that is kept (409 `conflict`). Cannot be undone. The shop's approval chain can hold it, in which case the reply is `{ pending: true, approvalRequestId }`. · scope: `member.customer.merge` · danger · AI tool: `member_merge`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `mergeId` | string | yes | Id of the member that gets absorbed and closed. · min length 1 · max length 40 |
| `fieldChoices` | object | no | Which record wins per field: A is the one in the path, B is mergeId. Default A. |
| `reason` | string | yes | Why these are the same person. Stored in the audit log. · min length 5 · max length 200 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/merge" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"mergeId":"cus_456","reason":"reason for the audit log","confirm":true}'
```

#### `points.adjust`

**POST /members/{id}/points/adjust** - Move a member's balance by hand in either direction. Taking points away cannot be undone from the outside, so this needs `confirm: true` and a reason. Over the shop's ceiling it answers `{ pending: true, approvalRequestId }`. · scope: `member.point.adjust` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `delta` | integer | yes | Positive adds, negative takes away. |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 · max length 300 |
| `expiresAt` | any or null | no | - |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/points/adjust" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"delta":-9007199254740991,"reason":"reason for the audit log","confirm":true}'
```

#### `privacy.erase`

**POST /members/{id}/privacy/erase** - Ask for a member's personal data to be erased. It goes through the shop's approval chain first; once approved the record is anonymised, keeping the accounting trail but removing everything that names the person. This cannot be undone. · scope: `member.customer.delete` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why the data is being erased. Stored in the audit log. · min length 5 · max length 200 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/privacy/erase" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `tiers.setManual`

**POST /members/{id}/tier** - Put a member into a tier by hand, overriding the rules. Use `until` for a temporary courtesy upgrade; without it the member stays there until somebody changes it again. May come back as pending when the shop routes this through its approval chain. · scope: `member.tier.setManual` · danger · AI tool: `member_tier_set_manual`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `tierDefId` | string | yes | Id of the tier to put them in (from GET /tiers). · min length 1 · max length 40 |
| `reason` | string | yes | Why. Stored in the member's tier history and in the audit log. · min length 5 · max length 200 |
| `until` | string or null | no | ISO-8601 instant the manual tier expires at. Omit to make it permanent. · max length 40 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/member/members/123/tier" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"tierDefId":"tier_123","reason":"reason for the audit log","confirm":true}'
```

#### `segments.delete`

**DELETE /segments/{id}** - Delete a saved segment. Campaigns already built from it keep their frozen audience; journeys never referenced it by id. · scope: `member.promo.manage` · danger · AI tool: `segment_delete`

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/segments/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

#### `settings.visibility.set`

**PUT /settings/visibility** - Let staff of every branch see all members of this member system, or limit them to their own branches again. This widens who can see personal data, and opens counter work only: staff can find and open every member, see balances, give points for a purchase, stamp cards, and redeem rewards for them at the staff member's own branch. Back-office work stays limited to the staff member's own branches whether this is on or off: adjusting points, cancelling stamps, handing over or cancelling redemptions made elsewhere, vouchers and personal coupons, tiers, editing, tagging, suspending, merging, linking and erasing members. Sensitive fields of members of other branches stay hidden. · scope: `member.privacy.manage` · danger

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `allBranches` | boolean | yes | - |
| `reason` | string | yes | Why the setting is changing. Stored in the audit log. · min length 5 · max length 200 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/member/settings/visibility" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"allBranches":true,"reason":"reason for the audit log","confirm":true}'
```

#### `webhooks.delete`

**DELETE /webhooks/{id}** - Delete an endpoint and its delivery log. Deliveries still queued for it are dropped. · scope: `member.api.manage` · danger

Path parameters: `id` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `reason` | string | yes | Why this is being done, at least 5 characters. Stored in the audit log. · min length 5 · max length 500 |
| `confirm` | enum(true) | yes | Must be exactly true. Proves the caller meant to run an operation that is hard to undo. |

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/member/webhooks/123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"reason":"reason for the audit log","confirm":true}'
```

## AI tools

144 of these operations are also exposed to the SHARK assistant as tools of the `members` skill.
Read tools run straight away. Write and danger tools never run by themselves: they create a proposal that the shop owner confirms in the app, and only then the very same operation below is executed, with the confirming person's permissions and their name in the audit log. Danger tools need a second confirmation.

The assistant reads member data as a plain staff member with no HR position, so it **never sees sensitive fields**, whatever the key that started the conversation holds.

Tools carrying the destructive flag: `member_merge`, `member_tier_set_manual`, `segment_delete`, `journey_toggle`, `review_request`.

| Tool | Operation | Class | Scope |
| --- | --- | --- | --- |
| `campaign_cancel` | `campaigns.cancel` | write | `member.promo.manage` |
| `campaign_draft_message` | `campaigns.create` | write | `member.promo.manage` |
| `campaign_get` | `campaigns.get` | read | `member.promo.read` |
| `campaign_list` | `campaigns.list` | read | `member.promo.read` |
| `campaign_preview` | `campaigns.preview` | read | `member.promo.read` |
| `campaign_stats` | `campaigns.stats` | read | `member.promo.read` |
| `campaign_test_send` | `campaigns.testSend` | write | `member.promo.manage` |
| `campaign_update` | `campaigns.update` | write | `member.promo.manage` |
| `journey_create` | `journeys.create` | write | `member.promo.manage` |
| `journey_get` | `journeys.get` | read | `member.promo.read` |
| `journey_list` | `journeys.list` | read | `member.promo.read` |
| `journey_presets` | `journeys.presets` | read | `member.promo.read` |
| `journey_runs` | `journeys.runs` | read | `member.promo.read` |
| `journey_stats` | `journeys.stats` | read | `member.promo.read` |
| `journey_toggle` | `journeys.toggle` | write | `member.promo.manage` |
| `journey_update` | `journeys.update` | write | `member.promo.manage` |
| `member_activity` | `members.activity` | read | `member.customer.read` |
| `member_channels` | `channels.list` | read | `member.customer.read` |
| `member_consent_set` | `consents.set` | write | `member.customer.update` |
| `member_consents` | `consents.get` | read | `member.customer.read` |
| `member_coupon_toggle` | `coupons.toggle` | write | `member.promo.manage` |
| `member_coupon_update` | `coupons.update` | write | `member.promo.manage` |
| `member_duplicate_compare` | `members.duplicates.compare` | read | `member.customer.merge` |
| `member_duplicate_dismiss` | `members.duplicates.dismiss` | write | `member.customer.merge` |
| `member_duplicates` | `members.duplicates.list` | read | `member.customer.merge` |
| `member_field_archive` | `fields.archive` | write | `member.settings.manage` |
| `member_field_create` | `fields.create` | write | `member.settings.manage` |
| `member_field_layout` | `fields.layout` | read | `member.customer.read` |
| `member_field_section_create` | `fields.sections.create` | write | `member.settings.manage` |
| `member_field_section_update` | `fields.sections.update` | write | `member.settings.manage` |
| `member_field_template_apply` | `fields.templates.apply` | write | `member.settings.manage` |
| `member_field_update` | `fields.update` | write | `member.settings.manage` |
| `member_get` | `members.get` | read | `member.customer.read` |
| `member_giftcard_balance` | `giftcards.balance` | read | `member.customer.read` |
| `member_giftcards_prereg_vat` | `giftcards.preRegVat` | write | `member.giftcard.manage` |
| `member_giftcards_sell` | `giftcards.sell` | write | `member.giftcard.sell` |
| `member_giftcards_settings_set` | `giftcards.settings.set` | write | `member.giftcard.manage` |
| `member_history` | `members.history` | read | `member.customer.read` |
| `member_identities` | `members.identities.list` | read | `member.customer.read` |
| `member_import_preview` | `members.import.start` | write | `member.customer.import` |
| `member_import_status` | `members.import.status` | read | `member.customer.import` |
| `member_link_identity` | `members.identities.link` | write | `member.customer.update` |
| `member_list` | `members.list` | read | `member.customer.read` |
| `member_merge` | `members.merge` | danger | `member.customer.merge` |
| `member_point_rule_save` | `points.rules.upsert` | write | `member.settings.manage` |
| `member_point_rule_toggle` | `points.rules.toggle` | write | `member.settings.manage` |
| `member_point_rules` | `points.rules.list` | read | `member.settings.manage` |
| `member_point_settings` | `points.settings.get` | read | `member.settings.manage` |
| `member_point_settings_set` | `points.settings.set` | write | `member.settings.manage` |
| `member_points_balance` | `points.balance` | read | `member.point.read` |
| `member_points_credit` | `points.credit` | write | `member.point.adjust` |
| `member_points_expiring` | `points.expiring` | read | `member.point.read` |
| `member_points_ledger` | `points.ledger` | read | `member.point.read` |
| `member_points_quote_burn` | `points.quoteBurn` | read | `member.point.read` |
| `member_points_quote_earn` | `points.quoteEarn` | read | `member.point.read` |
| `member_recommend_offer` | `members.recommendOffer` | read | `member.customer.read` |
| `member_register` | `members.create` | write | `member.customer.create` |
| `member_resolve` | `members.resolve` | write | `member.customer.update` |
| `member_reward_cancel` | `rewards.cancel` | write | `member.loyalty.fulfil` |
| `member_reward_create` | `rewards.create` | write | `member.loyalty.manage` |
| `member_reward_fulfil` | `rewards.fulfil` | write | `member.loyalty.fulfil` |
| `member_reward_lookup` | `rewards.redemptions.lookup` | read | `member.loyalty.fulfil` |
| `member_reward_toggle` | `rewards.toggle` | write | `member.loyalty.manage` |
| `member_reward_update` | `rewards.update` | write | `member.loyalty.manage` |
| `member_rewards_list` | `rewards.list` | read | `member.loyalty.read` |
| `member_rewards_redeem` | `rewards.redeem` | write | `member.loyalty.fulfil` |
| `member_search` | `members.search` | read | `member.customer.read` |
| `member_set_owner` | `members.setOwner` | write | `member.customer.update` |
| `member_set_status` | `members.setStatus` | write | `member.customer.update` |
| `member_set_tags` | `members.setTags` | write | `member.customer.update` |
| `member_settings` | `settings.get` | read | `member.settings.manage` |
| `member_source_link_create` | `sources.links.create` | write | `member.settings.manage` |
| `member_source_link_toggle` | `sources.links.toggle` | write | `member.settings.manage` |
| `member_source_link_update` | `sources.links.update` | write | `member.settings.manage` |
| `member_source_links` | `sources.links.list` | read | `member.settings.manage` |
| `member_source_report` | `sources.report` | read | `member.report.view` |
| `member_stamp_card_create` | `stamps.cards.create` | write | `member.loyalty.manage` |
| `member_stamp_card_toggle` | `stamps.cards.toggle` | write | `member.loyalty.manage` |
| `member_stamp_card_update` | `stamps.cards.update` | write | `member.loyalty.manage` |
| `member_stamp_cards` | `stamps.cards.list` | read | `member.loyalty.read` |
| `member_stamp_progress` | `stamps.progress` | read | `member.loyalty.read` |
| `member_stamp_stats` | `stamps.stats` | read | `member.loyalty.read` |
| `member_stamp_void` | `stamps.void` | write | `member.loyalty.manage` |
| `member_stamps_add` | `stamps.add` | write | `member.loyalty.stamp` |
| `member_summary` | `members.summary` | read | `member.customer.read` |
| `member_tier_archive` | `tiers.archive` | write | `member.tier.manage` |
| `member_tier_benefits_set` | `tiers.benefits.set` | write | `member.tier.manage` |
| `member_tier_create` | `tiers.create` | write | `member.tier.manage` |
| `member_tier_history` | `tiers.history` | read | `member.tier.read` |
| `member_tier_list` | `tiers.list` | read | `member.tier.read` |
| `member_tier_review_now` | `tiers.reviewNow` | write | `member.tier.manage` |
| `member_tier_rules` | `tiers.rules.get` | read | `member.tier.manage` |
| `member_tier_rules_set` | `tiers.rules.set` | write | `member.tier.manage` |
| `member_tier_set_manual` | `tiers.setManual` | danger | `member.tier.setManual` |
| `member_tier_simulate` | `tiers.rules.dryRun` | read | `member.tier.manage` |
| `member_tier_status` | `tiers.evaluate` | read | `member.tier.read` |
| `member_tier_update` | `tiers.update` | write | `member.tier.manage` |
| `member_unlink_identity` | `members.identities.unlink` | write | `member.customer.update` |
| `member_update` | `members.update` | write | `member.customer.update` |
| `member_voucher_cancel` | `vouchers.cancel` | write | `member.promo.manage` |
| `member_voucher_template_create` | `vouchers.templates.create` | write | `member.promo.manage` |
| `member_voucher_template_toggle` | `vouchers.templates.toggle` | write | `member.promo.manage` |
| `member_voucher_template_update` | `vouchers.templates.update` | write | `member.promo.manage` |
| `member_voucher_templates` | `vouchers.templates.list` | read | `member.promo.manage` |
| `member_vouchers_issue` | `vouchers.issue` | write | `member.promo.issue` |
| `member_vouchers_list` | `vouchers.list` | read | `member.promo.read` |
| `member_vouchers_of_member` | `vouchers.forMember` | read | `member.promo.read` |
| `member_wallet` | `wallet.get` | read | `member.customer.read` |
| `member_wallet_quote` | `wallet.quote` | read | `member.customer.read` |
| `notification_settings_set` | `notifications.settings.set` | write | `member.settings.manage` |
| `notification_stats` | `notifications.stats` | read | `member.report.view` |
| `notification_template_set` | `notifications.templates.set` | write | `member.settings.manage` |
| `notification_templates` | `notifications.templates.list` | read | `member.customer.read` |
| `notification_test_send` | `notifications.testSend` | write | `member.settings.manage` |
| `referral_leaderboard` | `referrals.leaderboard` | read | `member.promo.read` |
| `referral_list` | `referrals.list` | read | `member.promo.read` |
| `referral_program` | `referrals.program.get` | read | `member.promo.read` |
| `referral_program_set` | `referrals.program.set` | write | `member.referral.manage` |
| `referral_reject` | `referrals.reject` | write | `member.referral.manage` |
| `referral_stats` | `referrals.stats` | read | `member.promo.read` |
| `report_cohort` | `reports.cohort` | read | `member.report.view` |
| `report_overview` | `reports.overview` | read | `member.report.view` |
| `report_points` | `reports.points` | read | `member.report.view` |
| `report_promotions` | `reports.promotions` | read | `member.report.view` |
| `report_rfm` | `reports.rfm` | read | `member.report.view` |
| `report_tiers` | `reports.tiers` | read | `member.report.view` |
| `review_escalate` | `reviews.escalate` | write | `member.review.reply` |
| `review_get` | `reviews.get` | read | `member.review.read` |
| `review_hide` | `reviews.hide` | write | `member.review.reply` |
| `review_list` | `reviews.list` | read | `member.review.read` |
| `review_reply` | `reviews.reply` | write | `member.review.reply` |
| `review_request` | `reviews.request` | write | `member.review.reply` |
| `review_settings` | `reviews.settings.get` | read | `member.review.read` |
| `review_settings_set` | `reviews.settings.set` | write | `member.settings.manage` |
| `review_stats` | `reviews.stats` | read | `member.review.read` |
| `review_summary` | `reviews.summary` | read | `member.review.read` |
| `segment_count` | `segments.count` | read | `member.promo.read` |
| `segment_delete` | `segments.delete` | danger | `member.promo.manage` |
| `segment_fields` | `segments.fields` | read | `member.promo.read` |
| `segment_get` | `segments.get` | read | `member.promo.read` |
| `segment_list` | `segments.list` | read | `member.promo.read` |
| `segment_members` | `segments.members` | read | `member.promo.read` |
| `segment_save` | `segments.create` | write | `member.promo.manage` |
| `segment_update` | `segments.update` | write | `member.promo.manage` |

## AI agents

Bring your own model. The same tools the SHARK assistant uses are published as a skill manifest, so an outside agent (Claude, GPT, Gemini, an open model, an n8n flow) can work with the shop's members using the shop owner's API key. Nothing here is a second API: every tool call lands on the operation of the same name listed above.

### Manifest

```bash
curl -sS "https://shark.in.th/api/v1/ai/skills" -H "Authorization: Bearer $SHARK_API_KEY"
curl -sS "https://shark.in.th/api/v1/ai/skills/members" -H "Authorization: Bearer $SHARK_API_KEY"
```

`GET https://shark.in.th/api/v1/ai/skills` lists the skills this shop can use. The member skill is listed only when the shop has an active member system and the key is allowed to call at least one of its tools. A shop without a member system, or a key whose scopes reach none of the tools, gets 404 from `https://shark.in.th/api/v1/ai/skills/members` - the same answer as a skill that does not exist, so nothing leaks about what is behind the wall.

`GET https://shark.in.th/api/v1/ai/skills/members` returns the tools in OpenAI function-calling shape, so they can be handed to the model without conversion. 144 of them come from the operations in this document (71 read, 73 write or danger), and for a key that holds member scopes that is the whole list. The in-app assistant also keeps a few older loyalty tools that predate this API; they have no scope of their own, so a member-scoped key neither sees nor calls them (each has a scoped equivalent here).

```text
{ "id": "members", "label": "สมาชิก แต้ม และรางวัล", "summary": "...", "tools": [
  { "type": "function",
    "function": { "name": "member_search", "description": "...", "parameters": { ...JSON Schema... } },
    "write": false },
  ...
] }
```

`parameters` is the JSON Schema of that operation's input - the very schema the REST endpoint validates against - plus any path id (`customerId`, `tierId`, ...) as a required property and an optional `systemName` string for shops that run more than one member system. Anthropic's shape is one field rename (`function.name` -> `name`, `function.parameters` -> `input_schema`). `write: true` marks a tool that changes data.

### Calling a tool

`POST https://shark.in.th/api/v1/ai/tools/<tool name>` with `{ "args": { ... } }`. Authentication is the same Bearer key as the REST API. Send `X-Shark-System: <system id>` when the key is not bound to one member system. A key may only call the tools its scopes allow; anything else answers 403 with the missing scope in `hint`. An unknown tool name answers 404. Bad arguments never crash the call: the answer is still 200 and `result` carries a Thai `error` string the agent can read back to the user.

Rate limit on this lane: 60 calls per minute per key (429 with `retry-after`), independent of the REST limits above.

### Read tools run straight away

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/member_search" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{"q":"สมชาย"}}'
```

```json
{
  "tool": "member_search",
  "skill": "members",
  "write": false,
  "result": "{\"items\":[{\"memberCode\":\"NUTD5E\",\"name\":\"สมชาย ใจดี\",\"phoneMasked\":\"081-xxx-0001\",\"tier\":{\"key\":\"gold\"}}],\"total\":1}"
}
```

`result` is a JSON string the model reads back to the user. Note the masked phone: the assistant lane never returns a full phone number or a sensitive field.

### Write tools return a proposal, not a change

An outside agent can never change a member on its own, even with a valid key. A write or danger tool creates a **proposal** (`summary` is Thai, written for the owner) that the shop owner confirms in the SHARK app or website. Only then does the operation run, with the confirming person's permissions and their name in the audit log; danger tools ask a second time.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/ai/tools/member_set_tags" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"args":{"customerId":"cus_123","add":["vip"]}}'
```

```json
{
  "tool": "member_set_tags",
  "skill": "members",
  "write": true,
  "pendingConfirmation": true,
  "conversationId": "cnv_8f2a",
  "result": "{\"proposalId\":\"prp_41c9\",\"summary\":\"ตั้งแท็กสมาชิก · สมาชิก \\\"สมชาย ใจดี\\\" · เพิ่มแท็ก vip\",\"waiting\":\"user_confirm\"}"
}
```

Nothing changed yet. The owner opens the conversation, reads the Thai summary and taps confirm; only then is the tag written. Tell the user the request is waiting for their confirmation - never report the change as done until a later read tool shows it.

If a member must be changed without a human in the loop, use the REST operations above instead: they execute immediately, and the key's scopes are the only gate.

## Webhooks

Everything above is you calling SHARK. Webhooks are SHARK calling you: the shop owner adds an endpoint URL in the shop settings (Connections > External apps / API), ticks the events it wants, and gets a signing secret shown once.

Delivery is at least once and ordered by the moment the change was committed. Events are written inside the same database transaction as the change itself, so an event exists only if the change really happened, and a change never happens without its event. A delivery that does not answer 2xx within 5 seconds is retried up to 5 times with a growing delay, so **make your handler idempotent**: key on the ids in the payload.

Every event below fires wherever the change came from - a person at the counter, this REST API, an import, or an automation rule. There is no separate "API only" event.

### Request format

`POST <your url>` with `Content-Type: application/json` and these headers:

| Header | Value |
| --- | --- |
| `X-Shark-Event` | The event type, for example `member.tier.changed`. |
| `X-Shark-Signature` | `HMAC-SHA256(secret, raw request body)` as lowercase hex. |
| `X-Shark-Event-Id` | The event id (same as `id` in the body). It stays the same on every retry of that event - store it and drop duplicates. |

The body is always the same four fields (`id` = the event id, see `X-Shark-Event-Id`):

```json
{
  "id": "cmf1evt0001",
  "type": "member.tier.changed",
  "payload": {
    "customerId": "cmf1cus0001",
    "from": "silver",
    "to": "gold",
    "reason": "RULE_UPGRADE"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

`payload` never contains your shop id or member system id: the endpoint already belongs to one shop. **It also never carries personal data** - no names, no phone numbers, no field values, no health notes; only ids plus the short labels needed to route the event. Read the rest with the REST operations above, which apply the shop's own privacy rules. Instants are ISO-8601 UTC strings ending in `At`, the same convention as the REST API.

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
| `member.created` | A member was registered, whichever way it happened (a form at the counter, this REST API, an import, a signup link, the chat). |
| `member.updated` | A member's details changed. `changedKeys` names the fields that moved, so a handler can ignore changes it does not care about. Erasing a member under PDPA also fires this, with `changedKeys: ["erased"]`. |
| `member.merged` | Two records turned out to be the same person and were merged. Everything now hangs off `keepId`; `mergedId` still exists but is closed and points at the survivor. |
| `member.identity.linked` | An outside channel account (a LINE user, a WhatsApp number, a marketplace buyer) was attached to a member. `method` says what matched: PHONE, EMAIL or CHANNEL_ID. |
| `member.tier.changed` | A member moved to another tier: the review promoted or demoted them, somebody set it by hand, or a merge carried a tier over. `reason` says which. |
| `member.tier.at_risk` | A member has not met the keep rule of their tier and will lose it at the next review unless they buy again. Fires once per review cycle, not every night. |
| `member.consent.changed` | A member agreed to, or withdrew consent for, being contacted through one channel. Stop sending on a `granted: false` for that channel. |
| `point.earned` | A member earned points, from a sale, an event bonus or a hand written credit. `lotId` is the batch the points sit in, which is what decides when they expire. |
| `point.burned` | Points were spent: taken off a bill, exchanged for a reward, or transferred away. Oldest lots go first. |
| `point.expiring` | A lot is about to expire. Fires once per lot per reminder day the shop configured (for example 30 and 7 days out), so a handler can nudge the member. |
| `point.expired` | A lot expired and the points are gone. Sent by the nightly job, once per lot. |
| `point.transferred` | A member sent points to another member of the same shop, confirmed with a one time code. |
| `giftcard.sold` | A gift card was sold. From this moment the amount is money the shop owes, not revenue; it becomes revenue as the card is spent. |
| `giftcard.used` | A gift card paid for part or all of a bill. |
| `stamp.added` | A member collected one or more stamps on a card. |
| `stamp.completed` | A card filled up and its reward was paid out. `rewardKind` says what the member got. |
| `stamp.expired` | - |
| `reward.redeemed` | A member exchanged points or stamps for a reward. Nothing has been handed over yet; they hold a QR code to collect it. |
| `reward.fulfilled` | The reward was actually handed to the member at the counter. |
| `voucher.issued` | A voucher was issued to a member. `origin` says why, which is what the campaign report groups on. |
| `voucher.used` | A voucher was spent on a bill or an appointment. `discountSatang` is what it actually took off. |
| `voucher.expiring` | A voucher is close to its expiry date (7 days out, then 1 day out, by Thai calendar days). |
| `voucher.expired` | A voucher expired unused. |
| `member.birthday.upcoming` | Daily, for each member whose birthday is exactly `daysBefore` Thai calendar days away. Only fired for `daysBefore` values that an enabled journey of the shop listens to, and not for members who already went through that journey within its re-entry window. |
| `member.inactive` | Daily, for each member with no purchase or booking for at least `days` days (members who never had any activity count from their signup date). Same filtering as `member.birthday.upcoming`; a member skipped by the journey's conditions is re-checked weekly, not daily. |
| `member.tier.review_due` | Daily, for each member whose tier review date is exactly `daysBefore` Thai calendar days away. Same filtering as `member.birthday.upcoming`. |
| `campaign.sent` | A campaign finished a sending round. `sent` counts messages delivered in that round; `variants` counts recipients per variant. |
| `review.requested` | A member was asked to review a bill or an appointment. `sent` is false when the link could not go out over LINE (staff can share it). |
| `review.received` | A member sent a review. `escalated` is true when the rating was at or below the shop's threshold and a task card was opened. |
| `review.replied` | The shop replied to a review, or edited its reply (`edited: true`). |
| `referral.joined` | A friend signed up with a member's referral code. `customerId` is the referrer. |
| `referral.converted` | A referral met the programme's condition (signup or first purchase) and both sides were rewarded. `rewards` says what each side got. |
| `member.erased` | A member's personal data was erased under PDPA (their own request, an approved erase request or the shop's retention rule). Delete every copy you keep of this person; only the ids remain. The CRM erases contacts linked to this member on the same event. |
| `member.sensitive.viewed` | Somebody opened sensitive member data (a health note, an emergency contact). The position they held at that moment is recorded, not the one they hold today. |

#### `member.created`

A member was registered, whichever way it happened (a form at the counter, this REST API, an import, a signup link, the chat).

```json
{
  "id": "cmf1evt0001",
  "type": "member.created",
  "payload": {
    "customerId": "cmf1cus0001",
    "partyId": "cmf1pty0001",
    "source": "API",
    "referrerId": null
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.updated`

A member's details changed. `changedKeys` names the fields that moved, so a handler can ignore changes it does not care about. Erasing a member under PDPA also fires this, with `changedKeys: ["erased"]`.

```json
{
  "id": "cmf1evt0001",
  "type": "member.updated",
  "payload": {
    "customerId": "cmf1cus0001",
    "changedKeys": [
      "phone",
      "nickname"
    ]
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.merged`

Two records turned out to be the same person and were merged. Everything now hangs off `keepId`; `mergedId` still exists but is closed and points at the survivor.

```json
{
  "id": "cmf1evt0001",
  "type": "member.merged",
  "payload": {
    "keepId": "cmf1cus0001",
    "mergedId": "cmf1cus0002"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.identity.linked`

An outside channel account (a LINE user, a WhatsApp number, a marketplace buyer) was attached to a member. `method` says what matched: PHONE, EMAIL or CHANNEL_ID.

```json
{
  "id": "cmf1evt0001",
  "type": "member.identity.linked",
  "payload": {
    "customerId": "cmf1cus0001",
    "channel": "LINE",
    "externalId": "Uxxxxxxxx",
    "method": "PHONE",
    "identityId": "cmf1idn0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.tier.changed`

A member moved to another tier: the review promoted or demoted them, somebody set it by hand, or a merge carried a tier over. `reason` says which.

```json
{
  "id": "cmf1evt0001",
  "type": "member.tier.changed",
  "payload": {
    "customerId": "cmf1cus0001",
    "from": "silver",
    "to": "gold",
    "reason": "RULE_UPGRADE"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.tier.at_risk`

A member has not met the keep rule of their tier and will lose it at the next review unless they buy again. Fires once per review cycle, not every night.

```json
{
  "id": "cmf1evt0001",
  "type": "member.tier.at_risk",
  "payload": {
    "customerId": "cmf1cus0001",
    "tier": "gold",
    "shortfall": 250000,
    "reviewAt": "2026-10-01T00:00:00.000Z"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.consent.changed`

A member agreed to, or withdrew consent for, being contacted through one channel. Stop sending on a `granted: false` for that channel.

```json
{
  "id": "cmf1evt0001",
  "type": "member.consent.changed",
  "payload": {
    "customerId": "cmf1cus0001",
    "channel": "LINE",
    "granted": true,
    "source": "LIFF",
    "policyVersion": 3
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `point.earned`

A member earned points, from a sale, an event bonus or a hand written credit. `lotId` is the batch the points sit in, which is what decides when they expire.

```json
{
  "id": "cmf1evt0001",
  "type": "point.earned",
  "payload": {
    "customerId": "cmf1cus0001",
    "points": 250,
    "lotId": "cmf1lot0001",
    "ledgerId": "cmf1pld0001",
    "refType": "PosSale",
    "refId": "cmf1sal0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `point.burned`

Points were spent: taken off a bill, exchanged for a reward, or transferred away. Oldest lots go first.

```json
{
  "id": "cmf1evt0001",
  "type": "point.burned",
  "payload": {
    "customerId": "cmf1cus0001",
    "points": 50,
    "ledgerId": "cmf1pld0002",
    "refType": "RewardRedemption",
    "refId": "cmf1rdm0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `point.expiring`

A lot is about to expire. Fires once per lot per reminder day the shop configured (for example 30 and 7 days out), so a handler can nudge the member.

```json
{
  "id": "cmf1evt0001",
  "type": "point.expiring",
  "payload": {
    "customerId": "cmf1cus0001",
    "points": 120,
    "lotId": "cmf1lot0001",
    "daysLeft": 30,
    "expiresAt": "2026-10-11T00:00:00.000Z"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `point.expired`

A lot expired and the points are gone. Sent by the nightly job, once per lot.

```json
{
  "id": "cmf1evt0001",
  "type": "point.expired",
  "payload": {
    "customerId": "cmf1cus0001",
    "points": 120,
    "lotId": "cmf1lot0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `point.transferred`

A member sent points to another member of the same shop, confirmed with a one time code.

```json
{
  "id": "cmf1evt0001",
  "type": "point.transferred",
  "payload": {
    "fromCustomerId": "cmf1cus0001",
    "toCustomerId": "cmf1cus0002",
    "points": 100,
    "feePoints": 0,
    "transferId": "cmf1ptr0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `giftcard.sold`

A gift card was sold. From this moment the amount is money the shop owes, not revenue; it becomes revenue as the card is spent.

```json
{
  "id": "cmf1evt0001",
  "type": "giftcard.sold",
  "payload": {
    "giftCardId": "cmf1gcd0001",
    "number": "GC-10004521",
    "satang": 50000,
    "buyerCustomerId": "cmf1cus0001",
    "ownerCustomerId": "cmf1cus0001",
    "saleId": "cmf1sal0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `giftcard.used`

A gift card paid for part or all of a bill.

```json
{
  "id": "cmf1evt0001",
  "type": "giftcard.used",
  "payload": {
    "giftCardId": "cmf1gcd0001",
    "number": "GC-10004521",
    "satang": 12000,
    "saleId": "cmf1sal0002",
    "balanceAfter": 38000
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `stamp.added`

A member collected one or more stamps on a card.

```json
{
  "id": "cmf1evt0001",
  "type": "stamp.added",
  "payload": {
    "customerId": "cmf1cus0001",
    "cardId": "cmf1stc0001",
    "progressId": "cmf1stp0001",
    "stamps": 3,
    "cycle": 1,
    "count": 1,
    "eventId": "cmf1ste0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `stamp.completed`

A card filled up and its reward was paid out. `rewardKind` says what the member got.

```json
{
  "id": "cmf1evt0001",
  "type": "stamp.completed",
  "payload": {
    "customerId": "cmf1cus0001",
    "cardId": "cmf1stc0001",
    "progressId": "cmf1stp0001",
    "stamps": 10,
    "cycle": 1,
    "rewardKind": "VOUCHER",
    "rewardConfig": {
      "templateId": "cmf1vtp0001"
    }
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `reward.redeemed`

A member exchanged points or stamps for a reward. Nothing has been handed over yet; they hold a QR code to collect it.

```json
{
  "id": "cmf1evt0001",
  "type": "reward.redeemed",
  "payload": {
    "customerId": "cmf1cus0001",
    "rewardId": "cmf1rwd0001",
    "redemptionId": "cmf1rdm0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `reward.fulfilled`

The reward was actually handed to the member at the counter.

```json
{
  "id": "cmf1evt0001",
  "type": "reward.fulfilled",
  "payload": {
    "customerId": "cmf1cus0001",
    "rewardId": "cmf1rwd0001",
    "redemptionId": "cmf1rdm0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `voucher.issued`

A voucher was issued to a member. `origin` says why, which is what the campaign report groups on.

```json
{
  "id": "cmf1evt0001",
  "type": "voucher.issued",
  "payload": {
    "customerId": "cmf1cus0001",
    "voucherId": "cmf1vch0001",
    "code": "V-8KQ2M4",
    "origin": "CAMPAIGN",
    "templateId": "cmf1vtp0001",
    "expiresAt": "2026-10-11T16:59:59.000Z",
    "notify": true
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `voucher.used`

A voucher was spent on a bill or an appointment. `discountSatang` is what it actually took off.

```json
{
  "id": "cmf1evt0001",
  "type": "voucher.used",
  "payload": {
    "customerId": "cmf1cus0001",
    "voucherId": "cmf1vch0001",
    "code": "V-8KQ2M4",
    "origin": "CAMPAIGN",
    "saleId": "cmf1sal0001",
    "discountSatang": 5000
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `voucher.expiring`

A voucher is close to its expiry date (7 days out, then 1 day out, by Thai calendar days).

```json
{
  "id": "cmf1evt0001",
  "type": "voucher.expiring",
  "payload": {
    "customerId": "cmf1cus0001",
    "voucherId": "cmf1vch0001",
    "code": "V-8KQ2M4",
    "origin": "CAMPAIGN",
    "daysLeft": 7,
    "expiresAt": "2026-10-11T16:59:59.000Z"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `voucher.expired`

A voucher expired unused.

```json
{
  "id": "cmf1evt0001",
  "type": "voucher.expired",
  "payload": {
    "customerId": "cmf1cus0001",
    "voucherId": "cmf1vch0001",
    "code": "V-8KQ2M4",
    "origin": "CAMPAIGN"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.birthday.upcoming`

Daily, for each member whose birthday is exactly `daysBefore` Thai calendar days away. Only fired for `daysBefore` values that an enabled journey of the shop listens to, and not for members who already went through that journey within its re-entry window.

```json
{
  "id": "cmf1evt0001",
  "type": "member.birthday.upcoming",
  "payload": {
    "customerId": "cmf1cus0001",
    "daysBefore": 7,
    "day": "2026-09-11"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.inactive`

Daily, for each member with no purchase or booking for at least `days` days (members who never had any activity count from their signup date). Same filtering as `member.birthday.upcoming`; a member skipped by the journey's conditions is re-checked weekly, not daily.

```json
{
  "id": "cmf1evt0001",
  "type": "member.inactive",
  "payload": {
    "customerId": "cmf1cus0001",
    "days": 60,
    "day": "2026-09-11"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.tier.review_due`

Daily, for each member whose tier review date is exactly `daysBefore` Thai calendar days away. Same filtering as `member.birthday.upcoming`.

```json
{
  "id": "cmf1evt0001",
  "type": "member.tier.review_due",
  "payload": {
    "customerId": "cmf1cus0001",
    "daysBefore": 30,
    "day": "2026-09-11"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `campaign.sent`

A campaign finished a sending round. `sent` counts messages delivered in that round; `variants` counts recipients per variant.

```json
{
  "id": "cmf1evt0001",
  "type": "campaign.sent",
  "payload": {
    "campaignId": "cmf1cmp0001",
    "name": "Birthday September",
    "sent": 118,
    "holdout": 12,
    "variants": {
      "A": 65,
      "B": 65
    }
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `review.requested`

A member was asked to review a bill or an appointment. `sent` is false when the link could not go out over LINE (staff can share it).

```json
{
  "id": "cmf1evt0001",
  "type": "review.requested",
  "payload": {
    "customerId": "cmf1cus0001",
    "reviewId": "cmf1rev0001",
    "refType": "PosSale",
    "refId": "cmf1sal0001",
    "sent": true
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `review.received`

A member sent a review. `escalated` is true when the rating was at or below the shop's threshold and a task card was opened.

```json
{
  "id": "cmf1evt0001",
  "type": "review.received",
  "payload": {
    "customerId": "cmf1cus0001",
    "reviewId": "cmf1rev0001",
    "rating": 5,
    "refType": "PosSale",
    "refId": "cmf1sal0001",
    "escalated": false
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `review.replied`

The shop replied to a review, or edited its reply (`edited: true`).

```json
{
  "id": "cmf1evt0001",
  "type": "review.replied",
  "payload": {
    "customerId": "cmf1cus0001",
    "reviewId": "cmf1rev0001",
    "rating": 2,
    "edited": false
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `referral.joined`

A friend signed up with a member's referral code. `customerId` is the referrer.

```json
{
  "id": "cmf1evt0001",
  "type": "referral.joined",
  "payload": {
    "referrerId": "cmf1cus0001",
    "refereeId": "cmf1cus0002",
    "referralId": "cmf1ref0001",
    "customerId": "cmf1cus0001",
    "code": "K7Q2M4XP"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `referral.converted`

A referral met the programme's condition (signup or first purchase) and both sides were rewarded. `rewards` says what each side got.

```json
{
  "id": "cmf1evt0001",
  "type": "referral.converted",
  "payload": {
    "referrerId": "cmf1cus0001",
    "refereeId": "cmf1cus0002",
    "referralId": "cmf1ref0001",
    "customerId": "cmf1cus0001",
    "rewards": {
      "referrer": {
        "kind": "POINTS",
        "points": 300
      },
      "referee": {
        "kind": "VOUCHER",
        "voucherId": "cmf1vch0002",
        "valueSatang": 10000
      }
    }
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.erased`

A member's personal data was erased under PDPA (their own request, an approved erase request or the shop's retention rule). Delete every copy you keep of this person; only the ids remain. The CRM erases contacts linked to this member on the same event.

```json
{
  "id": "cmf1evt0001",
  "type": "member.erased",
  "payload": {
    "customerId": "cmf1cus0001",
    "partyId": "cmf1pty0001"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

#### `member.sensitive.viewed`

Somebody opened sensitive member data (a health note, an emergency contact). The position they held at that moment is recorded, not the one they hold today.

```json
{
  "id": "cmf1evt0001",
  "type": "member.sensitive.viewed",
  "payload": {
    "customerId": "cmf1cus0001",
    "userId": "cmf1usr0001",
    "targetType": "SECTION",
    "targetId": "cmf1sec0001",
    "hrPosition": "พยาบาล"
  },
  "sentAt": "2026-09-10T09:15:00.000Z"
}
```

## Glossary (Thai <-> English membership terms)

Field names and codes in this API are English. This table maps them to the Thai words a shop owner or a staff member uses.

| ไทย | English | In the API |
| --- | --- | --- |
| ระบบสมาชิก | member system (AppSystem of type MEMBER) | `X-Shark-System` |
| สมาชิก / ลูกค้า | member | `/members` |
| รหัสสมาชิก | member code shown on the card | `memberCode` |
| เบอร์แบบปิดบัง | masked phone number | `phoneMasked` |
| ฟิลด์กำหนดเอง | custom field | `fields: { "<key>": value }` |
| ส่วนของฟิลด์ | section of the profile form | `/fields/sections` |
| ข้อมูลอ่อนไหว | sensitive data | `sensitive` · `visible: false` |
| ความยินยอม | marketing consent per channel | `/members/{id}/consents` |
| ช่องทาง | channel registry | `GET /channels` |
| ช่องทางที่ผูก | linked outside identity | `/members/{id}/identities` |
| ที่มา | acquisition source | `source` · `/sources/report` |
| ลิงก์/QR ที่มา | trackable acquisition link | `/sources/links` |
| ระดับสมาชิก | membership tier | `/tiers` |
| สิทธิประโยชน์ | tier benefit | `/tiers/{id}/benefits` |
| กฎเลื่อนระดับ / กฎคงระดับ | upgrade rule / keep rule | `/tiers/{id}/rules` |
| ทดลองรัน | dry run of the tier review | `POST /tiers/rules/dry-run` |
| คนซ้ำ / รวมคน | duplicate pair / merge | `/members/duplicates` · `POST /members/{id}/merge` |
| ขอสำเนาข้อมูล | PDPA data export | `POST /members/{id}/privacy/export` |
| ขอลบข้อมูล | PDPA erasure | `POST /members/{id}/privacy/erase` |
| รออนุมัติ | waiting for the shop's approval chain | `{ pending: true, approvalRequestId }` |
| สาขา | business unit (branch) | `homeUnitId` · `unitId` |
| สตางค์ | satang (1/100 baht) | `*Satang` |
| กลุ่มลูกค้า | customer segment | `/segments` · `POST /segments/count` |
| แคมเปญ (ร่าง) | campaign (draft until sent) | `/campaigns` · `POST /campaigns/{id}/send` |
| กลุ่มเทียบ | holdout group | `holdoutPct` |
| journey อัตโนมัติ | automated journey | `/journeys` · `/journeys/presets` |
| รีวิวลูกค้า | customer review | `/reviews` |
| แนะนำเพื่อน | referral programme | `/referrals/program` · `/ref/<code>` |
| แจ้งเตือนสมาชิก | member notification template | `/notifications/templates` |
| รายงานสมาชิก | membership report | `/reports/{tab}` |
| สมัครสมาชิกเอง | public signup lane | `/join/{tenantSlug}/*` |
| ตั๋วสมัคร | signup ticket after the one time code | `joinToken` (`jt_...`) |
| เซสชันลูกค้า | customer session | `token` (`cs_...`) · `/me` |
