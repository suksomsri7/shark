# Lekha Coupon API

Generated from the operation registry by `scripts/gen-coupon-api-docs.mts`. Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/coupon` · contract: `/openapi.json` (no key needed)

REST API for one coupon system of a shop. It works for shops that use coupons without a membership system; shops that have one can keep using `/api/v1/member/coupons`, which works on the same codes.

1. Authentication is `Authorization: Bearer <api key>`. The key must be bound to a system of type COUPON, or send its id in `X-Shark-System`. An id of another shop answers the same 403 `system_mismatch` as an id that does not exist.
2. Creating and editing need `coupon.coupon.create`, switching on and off needs `coupon.coupon.toggle`. Any `coupon.*` scope, or `member.promo.read` on its own, is enough to read and to check a discount.
3. Personal codes issued to one member are hidden unless the key also holds `member.promo.manage`.
4. Money is in satang (100 satang = 1 baht). Timestamps are ISO-8601; send an offset when you write.
5. Every write needs an `Idempotency-Key` header. The same key with the same body replays the first answer; with a different body it fails with 409 `idempotency_conflict`.
6. Limits per key and minute: 300 reads, 60 writes, 30 discount checks (POST /coupons/validate).
7. Success is `{ data, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }`.

## Operations

| Operation | Method and path | Kind | Scope |
| --- | --- | --- | --- |
| `list` | GET `/coupons` | read | `member.promo.read` |
| `get` | GET `/coupons/{id}` | read | `member.promo.read` |
| `create` | POST `/coupons` | write | `coupon.coupon.create` |
| `update` | PATCH `/coupons/{id}` | write | `coupon.coupon.create` |
| `toggle` | POST `/coupons/{id}/toggle` | write | `coupon.coupon.toggle` |
| `validate` | POST `/coupons/validate` | read | `member.promo.read` |

### GET /coupons

Discount codes of this coupon system, switched-on codes first, then newest first, with their limits and how often they were used. Personal codes issued to one member are left out and only counted in `hiddenPersonal`, unless the caller holds `member.promo.manage`.

Scope `member.promo.read`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `activeOnly` | `true` or `false` | no | `true` = only codes that are switched on. Default false. |
| `q` | string | no | Part of the code or the name. |
| `page` | integer | no | 1 based page number. Default 1. |
| `take` | integer | no | Rows per page, 1-200. Default 50. |

### GET /coupons/{id}

One coupon in full. A personal code answers 404 to callers without `member.promo.manage`.

Scope `member.promo.read`

### POST /coupons

Create a discount code. It works straight away, or from `startAt`. The code is stored in capitals, must be unique in this coupon system and may only use A-Z, digits, hyphen and underscore. Send `percent` for PERCENT and `valueSatang` for FIXED. A refused or failed answer is remembered with its Idempotency-Key for 24 hours: after fixing the cause (for example choosing a free code), send the request again with a new Idempotency-Key.

Scope `coupon.coupon.create` · needs `Idempotency-Key`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes |  |
| `name` | string | no | What customers see. Default: the code. |
| `type` | `PERCENT` or `FIXED` | yes |  |
| `percent` | integer | no | PERCENT coupons only. |
| `valueSatang` | integer | no | FIXED coupons only: amount off in satang. |
| `minSpendSatang` | integer or null | no | Smallest bill it works on, in satang. Null = no minimum. |
| `maxDiscountSatang` | integer or null | no | PERCENT coupons only: most it can take off, in satang. |
| `usageLimit` | integer or null | no | Total uses across everybody. Null = unlimited. |
| `perMemberLimit` | integer or null | no | Uses per member. When set, the member must be known at checkout. |
| `applicableUnitIds` | list of string | no | Branches it works in. Empty = every branch. |
| `startAt` | string or null | no | First moment it works, ISO-8601 with offset. |
| `endAt` | string or null | no | Last moment it works, ISO-8601 with offset. |

### PATCH /coupons/{id}

Change a coupon's amount, limits, window or name. Send only what changes; null clears a limit. The code and the discount type never change, because customers already hold them. A refused or failed answer is remembered with its Idempotency-Key for 24 hours: after fixing the cause, send the request again with a new Idempotency-Key.

Scope `coupon.coupon.create` · needs `Idempotency-Key`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no |  |
| `percent` | integer | no | PERCENT coupons only. |
| `valueSatang` | integer | no | FIXED coupons only: amount off in satang. |
| `minSpendSatang` | integer or null | no | Smallest bill it works on, in satang. Null = no minimum. |
| `maxDiscountSatang` | integer or null | no | PERCENT coupons only: most it can take off, in satang. |
| `usageLimit` | integer or null | no | Total uses across everybody. Null = unlimited. |
| `perMemberLimit` | integer or null | no | Uses per member. When set, the member must be known at checkout. |
| `applicableUnitIds` | list of string | no | Branches it works in. Empty = every branch. |
| `startAt` | string or null | no | First moment it works, ISO-8601 with offset. |
| `endAt` | string or null | no | Last moment it works, ISO-8601 with offset. |
| `saveToWallet` | boolean | no | Show this code in members' wallets. |
| `stackWithVoucher` | boolean | no | Allow it on the same bill as a voucher. |

### POST /coupons/{id}/toggle

Switch a coupon on or off. Off means nobody can use the code any more until it is switched on again. Sending the state it already has changes nothing.

Scope `coupon.coupon.toggle` · needs `Idempotency-Key`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `active` | boolean | yes |  |

### POST /coupons/validate

Can this code be used on this amount, and how much does it take off? Answers `ok: true` with `discountSatang`, or `ok: false` with `reason` and a Thai `message_th`. Writes nothing and never reserves the code.

Scope `member.promo.read`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `code` | string | yes |  |
| `amountSatang` | integer | yes | Bill amount before the coupon, in satang. |
| `customerId` | string or null | no | Needed when the coupon has a per member limit. |
| `unitId` | string or null | no | Branch where it would be used. Without it the branch rule is not checked. |
