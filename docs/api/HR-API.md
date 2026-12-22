# SHARK HR API

Machine readable contract: `/api/v1/hr/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `https://shark.in.th/api/v1/hr` - contract version 1.1.0 - 26 operations.
Generated from the operation registry by `scripts/gen-hr-api-docs.mts`. Do not edit by hand: run the script.

## Who this is for

- **AI agents** answering a shop owner's questions about staff, rosters, attendance and leave, or filing a leave request for an employee. Read Privacy first.
- **Developers** wiring a roster screen, a time-and-attendance dashboard or an accounting tool (with a pay key) into SHARK HR.

## Authentication and scopes

Send `Authorization: Bearer <api key>`. Only the shop owner issues HR keys, in HR > Settings > API keys; the raw key is shown once. Every key is bound to one HR system, and the HR API accepts no other key. If the person who issued a key stops being the shop owner, the key stops working (403 `forbidden`).

| Bundle | What it can do | Scopes |
| --- | --- | --- |
| `hr-read` | Read the HR system without pay data: the staff list (no national id, bank, address, phone or PIN), shifts, the published roster, attendance and leave (no leave reasons). Writes nothing. | `hr.employee.read` `hr.roster.read` `hr.leave.read` |
| `hr-leave` | Everything in hr-read plus filing a leave request for an employee. A filed leave always waits for the shop's normal approval; nothing can be approved through the API. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` |
| `hr-payroll-read` | Everything in hr-read plus payslips, the yearly payslip history and the pay reports. Only the shop owner can issue it, after confirming that pay data will leave SHARK. Every pay read is audited. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.payroll.read` |
| `hr-operate` | Everything in hr-leave plus the day-to-day work: write the roster, file time corrections, overtime and shift swaps, and approve or reject leave, corrections, overtime and swaps. No pay data. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` `hr.requests.read` `hr.roster.write` `hr.time.write` `hr.time.decide` |
| `hr-admin` | Everything in hr-operate plus adding and editing employees and changing the HR settings. No pay data. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` `hr.requests.read` `hr.roster.write` `hr.time.write` `hr.time.decide` `hr.settings.read` `hr.employee.write` `hr.settings.write` |
| `hr-payroll-manage` | Everything in hr-payroll-read plus downloading pay files that already exist and proposing payroll work through the MCP / assistant tools. A payroll proposal does nothing until a person in the shop confirms it; a direct REST call is refused. Only the shop owner can issue it, after confirming that pay data will leave SHARK. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.payroll.read` `hr.payrun.read` `hr.files.read` `hr.payroll.write` `hr.payroll.pay` |

`hr.leave.decide` in `hr-leave` only mirrors the app's rule for filing leave on someone's behalf; it never allows approving leave - decisions need `hr.time.decide`. Keys with a payroll or files scope always expire (30, 90 or 365 days) and need the owner's explicit consent.

## Conventions

These are the rules of the module, copied verbatim from the contract description in `/api/v1/hr/openapi.json`:

REST API for the SHARK HR system (staff list, shifts, published roster, attendance, leave, and - with a pay key - payslips and pay reports). One API key works inside one HR system (AppSystem of type HR). This first version is read-mostly: the only write is filing a leave request, which always waits for the shop's normal approval.

Conventions that apply to every operation:
1. Authentication is `Authorization: Bearer <api key>`. Only the shop owner can issue HR keys, from HR > Settings > API keys, and every key is bound to that one HR system. A key not bound to this HR system is refused on every operation, even if it carries hr.* scopes: a shop-wide (unbound) key answers 400 `system_required` without `X-Shark-System` and 403 `scope_missing` with it; a key bound to another system answers 403 `system_mismatch`. If the person who issued the key is no longer the shop owner, every operation answers 403 `forbidden`; ask the owner for a new key.
2. Bundles: `hr-read` (default: staff list, shifts, roster, attendance, leave - no pay data), `hr-leave` (adds filing a leave request), `hr-operate` (adds day-to-day writes and decisions), `hr-admin` (adds employees and settings), `hr-payroll-read` (adds payslips and pay reports), `hr-payroll-manage` (adds existing pay files and payroll proposals). The two payroll bundles need the owner's explicit consent that pay data will leave SHARK, and always expire. `hr-operate`, `hr-admin` and `hr-payroll-manage` are not offered on the issuing screen yet. A bundle may carry scopes that no operation uses yet; the operations listed here are the whole API. An operation returns 403 `scope_missing` when the key lacks the scope listed as `x-shark-scope` (the missing scope is in `hint`). Reports and filing a leave re-check a second scope inside the operation and answer the same way.
3. Privacy. The API never returns national id or social security numbers, addresses, bank details, phone numbers or e-mail, PINs, photos, GPS positions, devices, notes, leave reasons or who filed a leave. Report columns with statutory ids are always left out; money columns appear only for keys with `hr.payroll.read`. Every payslip and payslip history read, and every report answer that carries money columns (pay reports, and the OT report read with a pay key), is written to the shop's audit log. Never put names or other personal data in a URL: paths and query strings carry ids, dates and filters only.
4. Not found and not allowed look the same: an id of another HR system or shop, an id the key may not see and an unknown id all answer 404 `not_found` with identical bodies. Ended (former) employees: `GET /employees` does not list them; their profile, attendance month, payslips and payslip history answer 404 like an unknown id; they are left out of the attendance day board, `GET /leaves` and `GET /leave-balances`; and no new leave can be filed for them (404). They still appear where history needs them: past published roster rows (`GET /roster`) and the rows of every report, with the same fields as other employees. Do not guess ids; read them from the list operations.
5. Dates are `YYYY-MM-DD` and months `YYYY-MM` in the Asia/Bangkok calendar; a date that does not exist (2026-02-31) answers 422 `validation`. Clock in/out times are ISO-8601 strings in UTC. Times of day in shifts and roster entries are minutes after midnight (`startMin`, `endMin`). Leave days and balances are decimal strings (`"1.0"`, `"0.5"`).
6. Money is an integer number of satang (1 baht = 100 satang) in every field ending in `Satang`. Report cells are display strings, the same as the report screen.
7. Paging: `GET /employees` pages with `page` and `pageSize` (10, 20 or 50; default 20) ordered by name then id, and answers `page` next to `data`. Lists that reach the limit of the screen they come from answer `truncated: true` at the top level (`GET /leaves` 100 requests, `GET /employees` 500 working employees); other lists return the whole set.
8. Filing a leave (`POST /leaves`) requires `Content-Type: application/json` (415 `invalid_json` otherwise) and an `Idempotency-Key` header. The answer carries the stored status of the new request. Retrying with the same key and body replays the stored answer with header `Idempotent-Replayed: true`; the same key with another body fails with 409 `idempotency_conflict`. The body is strict: unknown fields (including `reason`) fail with 422 `validation`. Overlapping leave answers 409 `duplicate`; other refusals of the HR rules answer 422 `unprocessable` with the app's Thai message in `message_th`. Leave of the shop owner cannot be filed through the API (403 `forbidden`).
9. Success is `{ data, page?, truncated?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - branch on `error.code`; `message_th` is already worded for a Thai shop owner.
10. Rate limits are per key: 300 reads, 60 writes and 30 report-class reads (reports, payslips, payslip history) per minute (namespace hr, separate from other SHARK modules). A 429 response carries `Retry-After`.
11. Not available through the API on purpose: approving or rejecting anything, clocking in or out, editing employees, PINs and documents, payroll runs, bank transfer files, tax and social security filings, salary certificates, PDFs and CSV/XLSX exports, and the statutory employee register. Those stay in the HR app.
12. Channels. The same operations are tools for AI assistants over MCP (endpoint `/api/v1/mcp`, same key, after the owner switches MCP on for it): `x-shark-tool` names the tool. A read tool answers at once; every tool that writes only creates a proposal, and nothing changes until a person in the shop confirms it in the app (24 hours). Operations that move money, are statutory or cannot be undone have no REST endpoint: they are listed under `x-shark-tool-only-operations`, and calling their path directly answers 403 `human_confirmation_required` with the tool name in `hint`. Operations that belong to an individual employee answer 403 `person_required` to every key.

## Error codes

Branch on `error.code`, never on the message text. The list is shared by every SHARK REST module; codes the HR API never returns are marked.

| Code | HTTP | Meaning | What to do |
| --- | --- | --- | --- |
| `unauthorized` | 401 | No `Authorization: Bearer` header, or the key is unknown or revoked. | Check the header; ask the shop owner whether the key was revoked. |
| `key_expired` | 401 | The key was valid but its expiry date has passed. | Ask the shop owner for a new key. |
| `system_required` | 400 | The key is a shop-wide key (not bound to any system) and no `X-Shark-System` header was sent. Shop-wide keys cannot use the HR API at all. | Use a key issued from the HR settings page; those are always bound. |
| `system_mismatch` | 403 | `X-Shark-System` points at another system than the key is bound to, or at a system that is not an HR system of this shop. | Drop the header. |
| `scope_missing` | 403 | The key does not hold the scope this operation (or this report, or filing a leave) needs - or a shop-wide key sent `X-Shark-System` (keys not bound to this HR system can do nothing). | Read `hint` for the scope, then ask the owner for a key with the right bundle (`hr-leave`, `hr-payroll-read`). |
| `invalid_json` | 400 | The request body is not parseable JSON. | Send valid JSON and `Content-Type: application/json`. |
| `validation` | 422 | The query or body did not match the schema (unknown fields such as `reason` are rejected on purpose, `pageSize` other than 10/20/50, bad dates). `details[]` lists the fields. | Fix the fields in `details[]`. |
| `idempotency_required` | 400 | `POST /leaves` was sent without the `Idempotency-Key` header. | Generate one key per logical attempt (a UUID) and send it. |
| `idempotency_conflict` | 409 | The same `Idempotency-Key` was reused with a different body. | Use a fresh key for a different request; reuse a key only to retry the identical one. |
| `idempotency_in_progress` | 409 | A request with this key is still running. | Wait a moment and retry with the same key; you will get the original answer. |
| `confirm_required` | 409 | Another SHARK module only. The HR API never returns this code. | Nothing to do here. |
| `customer_session_required` | 401 | Another SHARK module only. The HR API never returns this code. | Nothing to do here. |
| `customer_scope` | 403 | Another SHARK module only. The HR API never returns this code. | Nothing to do here. |
| `not_found` | 404 | No such operation, or the record does not exist in this HR system or is not available to this key. An id of another HR system or shop answers exactly the same. | Read ids from the list operations; never guess ids. |
| `method_not_allowed` | 405 | The path exists but not with this HTTP method. The `Allow` header lists what works. | Use one of the methods in `Allow`. |
| `rate_limited` | 429 | Too many calls for this key: 300 reads, 60 writes or 30 report-class reads per minute. | Wait `Retry-After` seconds and retry. |
| `period_locked` | 409 | Another SHARK module only. The HR API never returns this code. | Nothing to do here. |
| `state_conflict` | 409 | The payslip's pay run is a draft, not finished or reversed, so there is no issued payslip to read. | Read it after the shop issues the pay run. |
| `duplicate` | 409 | A pending or approved leave already covers some of these days. | Do not file again; read `GET /leaves` to find the existing one. |
| `forbidden` | 403 | An HR rule refused it: the key's issuer is no longer the shop owner, or the leave is for the shop owner or the key's issuer. | Stop and tell the user; do not retry. A new key from the owner fixes the first case. |
| `unprocessable` | 422 | The HR rules refused the request (leave type closed, half day or hours not allowed, outside employment, balance too low, range too long, report too big). | Show `message_th` to the shop owner as is; it is the app's own wording. |
| `upstream_unavailable` | 503 | Temporarily unavailable. | Retry shortly (with the same `Idempotency-Key` for a write). |
| `idempotency_outcome_unknown` | 409 | A temporary failure hit the request after it had started, so it is unknown whether the leave was filed. | Read `GET /leaves?status=PENDING`. If the leave is not there, send again with a NEW key. |
| `legal_ack_required` | 409 | Another SHARK module only. The HR API never returns this code. | Nothing to do here. |
| `human_confirmation_required` | 403 | The operation moves money, is statutory or cannot be undone, so a person in the shop must confirm it. A direct REST call never runs it. | Call the MCP tool named in `hint`; it creates a proposal that a person confirms in the app. |
| `person_required` | 403 | The operation belongs to an individual employee. No key can do it, whatever its scopes. | Tell the employee to do it in the app. |

## Operations

### Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written. Payslip and pay report reads are audited. 13 of the 26 operations.

#### `units.list`

**GET /units** - Branches (business units) of the shop, oldest first. Use an id as unitId in the other operations. · scope: `hr.employee.read` · read · MCP tool: `hr_units_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/units" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `employees.list`

**GET /employees** - Employees still working (no ended staff), ordered by name then id, paged with page and pageSize. Sensitive fields (national id, bank, address, phone, e-mail, PIN, photos) are never returned. truncated: true means the shop has more than 500 working employees and only the first 500 (by registration) were ordered. · scope: `hr.employee.read` · read · paged · MCP tool: `hr_employees_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Only employees whose home branch is this unit. |
| `status` | enum("PROBATION", "ACTIVE") | no | Only employees in this employment status. |
| `page` | integer | no | Page number, from 1. Default 1. · min 1 · max 100000 |
| `pageSize` | integer | no | Employees per page: 10, 20, 50. Default 20. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `employees.get`

**GET /employees/{employeeId}** - One working employee (same fields as the list). An ended employee, an employee of another HR system or shop, and an unknown id answer the same 404 not_found. · scope: `hr.employee.read` · read · MCP tool: `hr_employees_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `shifts.list`

**GET /shifts** - Active shifts of the HR system. With unitId: the shifts of that branch plus the shop-wide ones. Times are minutes after midnight. · scope: `hr.roster.read` · read · MCP tool: `hr_shifts_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Branch id: its shifts plus the shop-wide ones. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/shifts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `roster.list`

**GET /roster** - Published roster entries between from and to (Thai dates, inclusive, at most 31 days), ordered by date and employee. Draft (unpublished) entries are never returned. · scope: `hr.roster.read` · read · MCP tool: `hr_roster_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First day, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | yes | Last day, YYYY-MM-DD, at most 31 days after from. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only entries of this branch. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/roster?from=2026-12-01&to=2026-12-07" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.day`

**GET /attendance/day** - Attendance board of one day: per employee the shift slots with clock in/out times (ISO UTC), status and minutes, plus totals. No GPS, photos, devices or notes. · scope: `hr.roster.read` · read · MCP tool: `hr_attendance_day`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | YYYY-MM-DD (Asia/Bangkok). Default today. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/attendance/day" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.month`

**GET /attendance/month** - Attendance calendar of one employee for one month (YYYY-MM) with the monthly summary. An ended employee or an employee of another HR system or shop answers 404 not_found like an unknown id. · scope: `hr.roster.read` · read · MCP tool: `hr_attendance_month`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). |
| `month` | string | yes | YYYY-MM (Asia/Bangkok). · pattern `^\d{4}-\d{2}$` |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/attendance/month?employeeId=emp_123&month=2026-12" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leavePolicies.list`

**GET /leave-policies** - Active leave types of the HR system (category, quota, half-day and hour rules). Use id as policyId when filing a leave. · scope: `hr.leave.read` · read · MCP tool: `hr_leave_policies_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/leave-policies" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaves.list`

**GET /leaves** - Leave requests. status=PENDING (default): the requests waiting for a decision. status=HISTORY: the 100 most recently filed requests of any status. Ordered by fromDate (newest first) then id. Leave of ended employees, reasons, who filed and attachments are never returned. truncated: true when the list hit its limit of 100. · scope: `hr.leave.read` · read · MCP tool: `hr_leaves_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "HISTORY") | no | PENDING (default) or HISTORY. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/leaves" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaveBalances.list`

**GET /leave-balances** - Leave balances of every working employee for one leave year, per leave type: granted, carried, used, adjusted, expired, balance, pending and available days (decimal strings). · scope: `hr.leave.read` · read · MCP tool: `hr_leave_balances_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | no | Leave year, e.g. 2026. Default this year. · min 2000 · max 2600 |
| `unitId` | string | no | Only employees whose home branch is this unit. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/leave-balances" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.get`

**GET /reports/{report}** - One HR report as JSON: time, ot, leave, payroll-month, payroll-year, wages, tax-month or tax-year. period is YYYY-MM for monthly reports and YYYY for yearly ones (leave, payroll-year, tax-year). time and ot also need hr.roster.read, leave needs hr.leave.read, the pay reports need hr.payroll.read. Money columns appear only for keys with hr.payroll.read; statutory id columns never. Every answer that carries money columns is audited. · scope: `hr.employee.read` · read · report rate (30/min) · MCP tool: `hr_reports_get`

Path parameters: `report` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | YYYY-MM (monthly reports) or YYYY (leave, payroll-year, tax-year). · pattern `^\d{4}(-\d{2}(-\d{2})?)?$` |
| `unitId` | string | no | Only this branch. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/reports/time?period=2026-11" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payslips.history`

**GET /employees/{employeeId}/payslips** - Issued payslips of one employee in one tax year with the yearly totals (satang). Audited. No bank details and no links. An ended employee answers 404 not_found like an unknown id. · scope: `hr.payroll.read` · read · report rate (30/min) · MCP tool: `hr_payslips_history`

Path parameters: `employeeId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxYear` | integer | yes | Tax year (Gregorian), e.g. 2026. · min 2000 · max 2400 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123/payslips?taxYear=2026" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payslips.get`

**GET /payslips/{runId}/{employeeId}** - One issued payslip (earnings, deductions, net, SSO, satang). A run that is still a draft, not finished or reversed answers 409 state_conflict. Audited. No bank details. An ended employee answers 404 not_found like an unknown id. · scope: `hr.payroll.read` · read · report rate (30/min) · MCP tool: `hr_payslips_get`

Path parameters: `runId`, `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/payslips/run_123/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name. 13 of the 26 operations.

#### `leaves.create`

**POST /leaves** - File a leave request for an employee. It is created PENDING (the answer carries the stored status) and goes through the shop's normal approval; nothing is approved here. Needs hr.leave.request and hr.leave.decide (the app's rule for filing on someone's behalf). No reason field: medical details stay out of the API. Requires Idempotency-Key and Content-Type: application/json (415 otherwise). · scope: `hr.leave.request` · write · MCP tool: `hr_leaves_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). |
| `policyId` | string | no | Leave type id (from GET /leave-policies). Send policyId or type. |
| `type` | enum("SICK", "PERSONAL", "VACATION", "OTHER") | no | Leave category when no policyId is sent: SICK, PERSONAL, VACATION or OTHER. |
| `fromDate` | string | yes | First day of leave, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `toDate` | string | yes | Last day of leave, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `halfDay` | enum("AM", "PM") | no | Half day (one day only, when the leave type allows it). |
| `hours` | integer | no | Hours (1 to 7, one day only, when the leave type allows it). · min 1 · max 7 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/leaves" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","policyId":"pol_123","fromDate":"2026-12-01","toDate":"2026-12-01"}'
```

#### `roster.generate`

**POST /roster/generate** - Fill the roster from each employee's weekly schedule for a date range (at most 31 days). Days that already have an entry, closed holidays, past days and days with no matching shift are skipped and counted in skippedBy. New entries are unpublished: staff see them only after the roster is published. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_generate`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First day, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | yes | Last day, at most 31 days from the first. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch (id from units.list). Default: every branch the actor manages. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/roster/generate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"from":"2026-12-01","to":"2026-12-07"}'
```

#### `roster.copyWeek`

**POST /roster/copy-week** - Copy one week of the roster (Monday to Sunday) into another week. Days that already have an entry, past days, closed holidays, ended employees and archived shifts are skipped and counted in skippedBy. The copies are unpublished. warnings lists copies on a holiday or an approved leave. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_copy_week`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fromWeek` | string | yes | Any day of the week to copy from (Monday to Sunday weeks). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `toWeek` | string | yes | Any day of the week to copy into. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch (id from units.list). Default: every branch the actor manages. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/roster/copy-week" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fromWeek":"example-fromWeek","toWeek":"example-toWeek"}'
```

#### `rosterEntries.create`

**POST /roster/entries** - Add one shift for one employee on one day. The entry is unpublished until the roster is published. Working-hour rules only warn (warnings), they do not block. The same shift twice on one day is refused. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id. |
| `date` | string | yes | Work day, YYYY-MM-DD (Asia/Bangkok), today or later. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `shiftId` | string | yes | Shift id (from shifts.list): a shop-wide shift or one of the employee's branch on that day. |
| `startMin` | integer | no | Own start time in minutes after midnight. Send with endMin; default: the shift's times. · min 0 · max 1440 |
| `endMin` | integer | no | Own end time in minutes after midnight. Smaller than startMin means the next day. · min 0 · max 1440 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/roster/entries" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","date":"example-date","shiftId":"example-shiftId"}'
```

#### `rosterEntries.update`

**PATCH /roster/entries/{entryId}** - Move a roster entry to another day or employee, or change its shift. Send at least one field. The entry becomes unpublished until the roster is published again, and open swap requests on it are cancelled. Past entries cannot be moved. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_update`

Path parameters: `entryId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | no | Give the shift to this employee. |
| `date` | string | no | Move to this day, YYYY-MM-DD, today or later. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `shiftId` | string | no | Change to this shift (its times replace the entry's times). |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/roster/entries/entry_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `rosterEntries.delete`

**DELETE /roster/entries/{entryId}** - Remove one roster entry (today or later). A published entry disappears from the employee's roster at once, without a notification. Open swap requests on it are cancelled. Send Content-Type: application/json with an empty body {}. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_delete`

Path parameters: `entryId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/hr/roster/entries/entry_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `corrections.create`

**POST /corrections** - File a time correction for an employee: ADD, CHANGE or VOID one punch. When the acting person is the shop owner the correction takes effect at once (status APPROVED), exactly as in the app; an API key acts as the owner who issued it, so a key always corrects the time directly and therefore also needs hr.time.decide. Filed by a manager it stays PENDING for approval. Months with an approved payroll are refused. · scope: `hr.time.write` · write · MCP tool: `hr_corrections_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id. |
| `action` | enum("ADD", "CHANGE", "VOID") | yes | ADD a missing punch, CHANGE the time of a punch, or VOID a punch. |
| `kind` | enum("IN", "OUT", "BREAK_START", "BREAK_END") | no | ADD only: IN, OUT, BREAK_START or BREAK_END. |
| `attendanceId` | string | no | CHANGE and VOID only: id of the punch. |
| `at` | string | no | ADD and CHANGE only: the right time, YYYY-MM-DDTHH:mm in Asia/Bangkok, not in the future, at most 35 days back. · pattern `^\d{4}-\d{2}-\d{2}T([01]\d/2[0-3]):[0-5]\d$` |
| `requestNote` | string | yes | Why the time is wrong (3 to 200 characters). Stored for the approver; never returned by the API. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/corrections" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","action":"ADD","requestNote":"example-requestNote"}'
```

#### `corrections.cancel`

**POST /corrections/{correctionId}/cancel** - Cancel a time correction that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. An API key acts as the shop owner who issued it, and the owner's own corrections are applied at once, so for a key this only covers a correction someone else filed for the owner. · scope: `hr.time.write` · write · MCP tool: `hr_corrections_cancel`

Path parameters: `correctionId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/corrections/correction_123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `otRequests.create`

**POST /ot-requests** - File an overtime request for an employee. It is always created PENDING and pays nothing until someone approves it. end not later than start means the next day. The shop's own limits apply (how late after the work, how far ahead, 15 minutes to 16 hours). warnWeek true = more than 36 hours of overtime that week. A key files as the shop owner who issued it. · scope: `hr.time.write` · write · MCP tool: `hr_ot_requests_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id. |
| `date` | string | yes | Day the overtime starts, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `start` | string | yes | Start time HH:mm (Asia/Bangkok). · pattern `^([01]\d/2[0-3]):[0-5]\d$` |
| `end` | string | yes | End time HH:mm. Not later than start = the next day. · pattern `^([01]\d/2[0-3]):[0-5]\d$` |
| `requestNote` | string | no | Why (optional, at most 200 characters). Stored for the approver; never returned by the API. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/ot-requests" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","date":"example-date","start":"example-start","end":"example-end"}'
```

#### `otRequests.cancel`

**POST /ot-requests/{otRequestId}/cancel** - Cancel an overtime request that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. A key acts as the shop owner who issued it, so it can cancel what it filed itself. · scope: `hr.time.write` · write · MCP tool: `hr_ot_requests_cancel`

Path parameters: `otRequestId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/ot-requests/otRequest_123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `leaves.cancel`

**POST /leaves/{leaveId}/cancel** - Cancel a leave request that is still PENDING, together with its approval request. Only a party to the leave can: the employee it belongs to, or the person who filed it for them; anything else answers 404. When the employee has an own SHARK account and the leave waits in an approval chain, only that employee can cancel it (403 for the filer). A decided leave cannot be cancelled here (409). A key acts as the shop owner who issued it; the owner's own approved leave can be cancelled until the day it starts. · scope: `hr.time.write` · write · MCP tool: `hr_leaves_cancel`

Path parameters: `leaveId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/leaves/leave_123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `checklists.start`

**POST /employees/{employeeId}/checklists** - Start the onboarding or offboarding checklist of an employee from the shop's template. Tasks that already exist are left alone (created 0 = it was started before). OFFBOARDING only after the employment has ended. Nobody can start their own. When the shop linked a task board in its HR settings, cards for the tasks are created there. · scope: `hr.time.write` · write · MCP tool: `hr_checklists_start`

Path parameters: `employeeId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("ONBOARDING", "OFFBOARDING") | yes | Which checklist. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/employees/employee_123/checklists" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"ONBOARDING"}'
```

#### `checklistTasks.update`

**PATCH /checklist-tasks/{taskId}** - Tick or untick one onboarding or offboarding checklist task of an employee. Nobody can tick their own checklist. A linked task-board card is not moved. · scope: `hr.time.write` · write · MCP tool: `hr_checklist_tasks_update`

Path parameters: `taskId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `done` | boolean | yes | true = done, false = not done. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/checklist-tasks/task_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"done":true}'
```

## Glossary (Thai <-> English HR terms)

| ไทย | English | In the API |
| --- | --- | --- |
| ระบบงานบุคคล | HR system (AppSystem of type HR) | `X-Shark-System` |
| สาขา | branch (business unit) | `unitId` · `GET /units` |
| พนักงาน | employee | `employeeId` · `GET /employees` |
| ทดลองงาน / ทำงานอยู่ | on probation / active | `employmentStatus` PROBATION / ACTIVE |
| กะ | shift | `GET /shifts` · `startMin` / `endMin` |
| ตารางกะ (ประกาศแล้ว) | published roster | `GET /roster` |
| ลงเวลาเข้า-ออก | clock in / out | `inAt` · `outAt` |
| สาย / ออกก่อน | late / early out | `lateMin` · `earlyOutMin` |
| ประเภทการลา | leave type (policy) | `policyId` · `GET /leave-policies` |
| ใบลา | leave request | `GET /leaves` · `POST /leaves` |
| รออนุมัติ | pending | `status: PENDING` |
| ลาครึ่งวัน (เช้า/บ่าย) | half day (morning / afternoon) | `halfDay` AM / PM |
| วันลาคงเหลือ | leave balance | `GET /leave-balances` |
| สลิปเงินเดือน | payslip | `GET /payslips/{runId}/{employeeId}` |
| รอบจ่ายเงินเดือน | pay run | `runId` |
| สตางค์ | satang (1/100 baht) | `*Satang` fields |
| ประกันสังคม | social security (SSO) | `ssoBaseSatang` · `employerSsoSatang` |
| ภาษีหัก ณ ที่จ่าย | withholding tax | `taxSatang` (payslip history) |
