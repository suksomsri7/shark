# SHARK HR API

Machine readable contract: `/api/v1/hr/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `https://shark.in.th/api/v1/hr` - contract version 1.1.0 - 52 operations.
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
3. Privacy. The API never returns national id or social security numbers, addresses, bank details, phone numbers or e-mail, PINs, photos, GPS positions, devices, notes, leave reasons or who filed a leave. Reasons and notes of corrections, overtime, swaps and money requests, and HR notes (even how many there are), are left out too; clock sites say only whether a position is set. Report columns with statutory ids are always left out; money columns appear only for keys with `hr.payroll.read`. Every payslip and payslip history read, and every report answer that carries money columns (pay reports, and the OT report read with a pay key), and every overtime, labour cost or approval inbox answer that carries money or a salary-certificate request, is written to the shop's audit log. Never put names or other personal data in a URL: paths and query strings carry ids, dates and filters only.
4. Not found and not allowed look the same: an id of another HR system or shop, an id the key may not see and an unknown id all answer 404 `not_found` with identical bodies. Ended (former) employees: `GET /employees` lists them only with `status=ENDED`, which needs the scope `hr.employee.write` on top of `hr.employee.read`; their profile, weekly schedule, clock rows, work entries, LINE status, attendance month, payslips and payslip history answer 404 like an unknown id; they are left out of the attendance day board, `GET /attendance/recompute-needed`, `GET /leaves` and `GET /leave-balances`; and no new leave can be filed for them (404). They still appear where history needs them: past published roster rows (`GET /roster`), the rows of every report, correction, overtime and swap lists, `GET /requests`, `GET /lifecycle/due` (open offboarding), `GET /leaves/{leaveId}/coverage` and `GET /employees/{employeeId}/lifecycle` (offboarding), with the same fields as other employees. Do not guess ids; read them from the list operations.
5. Dates are `YYYY-MM-DD` and months `YYYY-MM` in the Asia/Bangkok calendar; a date that does not exist (2026-02-31) answers 422 `validation`. Clock in/out times are ISO-8601 strings in UTC. Times of day in shifts and roster entries are minutes after midnight (`startMin`, `endMin`). Leave days and balances are decimal strings (`"1.0"`, `"0.5"`).
6. Money is an integer number of satang (1 baht = 100 satang) in every field ending in `Satang`. Report cells are display strings, the same as the report screen.
7. Paging: `GET /employees` pages with `page` and `pageSize` (10, 20 or 50; default 20) ordered by name then id, and answers `page` next to `data`. Lists that reach the limit of the screen they come from answer `truncated: true` at the top level (`GET /leaves` 100 requests, `GET /employees` 500, `GET /corrections` 200, `GET /ot-requests` and `GET /swaps` 500, `GET /lifecycle/due` 200, clock rows 5,000, `GET /attendance/recompute-needed` 20,000 stored days); `GET /requests` pages with `limit` and `cursor`; other lists return the whole set.
8. Filing a leave (`POST /leaves`) requires `Content-Type: application/json` (415 `invalid_json` otherwise) and an `Idempotency-Key` header. The answer carries the stored status of the new request. Retrying with the same key and body replays the stored answer with header `Idempotent-Replayed: true`; the same key with another body fails with 409 `idempotency_conflict`. The body is strict: unknown fields (including `reason`) fail with 422 `validation`. Overlapping leave answers 409 `duplicate`; other refusals of the HR rules answer 422 `unprocessable` with the app's Thai message in `message_th`. Leave of the shop owner cannot be filed through the API (403 `forbidden`).
9. Success is `{ data, page?, truncated?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - branch on `error.code`; `message_th` is already worded for a Thai shop owner.
10. Rate limits are per key: 300 reads, 60 writes and 30 report-class reads (reports, payslips, payslip history, labour, GET /requests, GET /attendance/recompute-needed) per minute (namespace hr, separate from other SHARK modules). A 429 response carries `Retry-After`.
11. Not available through the API on purpose: approving or rejecting anything, clocking in or out, editing employees, PINs and documents, payroll runs, bank transfer files, tax and social security filings, salary certificates, PDFs and XLSX exports (reports are available as CSV), and the statutory employee register. Those stay in the HR app.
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

Safe to call at any time. No `Idempotency-Key`, nothing is written. Payslip and pay report reads are audited. 34 of the 52 operations.

#### `units.list`

**GET /units** - Branches (business units) of the shop, oldest first. Use an id as unitId in the other operations. · scope: `hr.employee.read` · read · MCP tool: `hr_units_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/units" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `employees.list`

**GET /employees** - Employees still working (former employees only with status=ENDED, which also needs the key scope hr.employee.write), ordered by name then id, paged with page and pageSize. Sensitive fields (national id, bank, address, phone, e-mail, PIN, photos) are never returned. truncated: true means the shop has more than 500 such employees and only 500 (the first registered; for ENDED the latest changed) were ordered. · scope: `hr.employee.read` · read · paged · MCP tool: `hr_employees_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Only employees whose home branch is this unit. |
| `status` | enum("PROBATION", "ACTIVE", "ENDED") | no | Only employees in this employment status. ENDED lists former employees instead of the working ones and needs the key scope hr.employee.write. |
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

**GET /reports/{report}** - One HR report as JSON: time, ot, leave, payroll-month, payroll-year, wages, tax-month or tax-year. period is YYYY-MM for monthly reports and YYYY for yearly ones (leave, payroll-year, tax-year). time and ot also need hr.roster.read, leave needs hr.leave.read, the pay reports need hr.payroll.read. Money columns appear only for keys with hr.payroll.read; statutory id columns never. Every answer that carries money columns is audited. CSV with Accept: text/csv (same columns and rows). · scope: `hr.employee.read` · read · report rate (30/min) · MCP tool: `hr_reports_get`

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

#### `schedule.get`

**GET /employees/{employeeId}/schedule** - Fixed weekly work schedule of one working employee: 7 days, weekday 0 = Sunday. set: false means no schedule was entered for that day. Times are minutes after midnight. The dated roster is GET /roster. · scope: `hr.employee.read` · read · MCP tool: `hr_schedule_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123/schedule" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycle.get`

**GET /employees/{employeeId}/lifecycle** - Employment lifecycle of one employee, former employees included: status, start, probation and contract dates, end of employment, onboarding and offboarding checklists. HR notes, warnings and scores, how many there are, and the reason for leaving are never returned to API keys. Checklists are null for the key issuer's own record. · scope: `hr.employee.write` · read · MCP tool: `hr_lifecycle_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123/lifecycle" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycle.due`

**GET /lifecycle/due** - The staff to-do panel: probation (PROBATION_END) and contract (CONTRACT_END) dates that are close or past, and open onboarding (ONBOARDING_OPEN) or offboarding (OFFBOARDING_OPEN) checklists with the number of open tasks. The viewer's own record is left out. truncated: true means not every row was returned (200 rows, or more than 2,000 open tasks in the shop). · scope: `hr.employee.write` · read · MCP tool: `hr_lifecycle_due`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/lifecycle/due" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lineLink.get`

**GET /employees/{employeeId}/line** - Whether a working employee linked a LINE account for staff messages: ACTIVE (with linkedAt), PENDING or NONE (also when the link no longer works). Reading changes nothing. The LINE account itself is never returned. · scope: `hr.employee.write` · read · MCP tool: `hr_line_link_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123/line" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.recomputeNeeded`

**GET /attendance/recompute-needed** - Attendance days of the last 35 days whose stored result no longer matches the roster (the shift was moved, removed or unpublished after the day was closed) and must be recomputed: count and the days with their employees, oldest first. Former employees are left out for API keys. truncated: true means the shop has too many attendance rows and the latest days may be missing. · scope: `hr.roster.read` · read · report rate (30/min) · MCP tool: `hr_attendance_recompute_needed`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/attendance/recompute-needed" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `corrections.list`

**GET /corrections** - Time correction requests, newest first (at most 200, then truncated: true): which clock row to ADD, CHANGE or VOID, old and proposed time (ISO UTC), status, POS shifts of that day as evidence and how often the employee asked this month. Reasons are never returned to API keys. · scope: `hr.requests.read` · read · MCP tool: `hr_corrections_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "APPROVED", "REJECTED", "CANCELLED") | no | Only this status. Default all. |
| `employeeId` | string | no | Only this employee. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/corrections" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `punches.list`

**GET /employees/{employeeId}/punches** - Clock rows of one working employee that still count (voided rows left out), between from and to (Thai dates, inclusive, at most 62 days), oldest first: id, IN / OUT / BREAK_START / BREAK_END and time in ISO UTC. No position, photo, device or note. A person limited to branches gets only the days the employee worked at those branches (a loan counts on its days), and 404 when that is not so on the last day. · scope: `hr.roster.read` · read · MCP tool: `hr_punches_list`

Path parameters: `employeeId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First day, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | yes | Last day, YYYY-MM-DD, at most 62 days after from. · pattern `^\d{4}-\d{2}-\d{2}$` |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/employees/employee_123/punches?from=2026-12-01&to=2026-12-07" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `workEntries.days`

**GET /work-entries** - Work entries of one working employee for one month, as payroll will read them: per day the class, status, minutes by kind (work, overtime, holiday, leave, absent, late), leave days and review flags, plus totals of the whole month and its state (MISSING, OUTDATED, REVIEW, CURRENT, FROZEN = payroll of the month is approved). A kind of minutes that is not in minutes is 0. Empty until the shop pulls the entries. Minutes only, no money. · scope: `hr.payrun.read` · read · MCP tool: `hr_work_entries_days`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). |
| `month` | string | yes | YYYY-MM (Asia/Bangkok). · pattern `^\d{4}-\d{2}$` |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/work-entries?employeeId=emp_123&month=2026-12" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `labor.headcount`

**GET /labor/headcount** - How many people the roster (drafts included) has against how many are needed, for one day (hour by hour, hours with nobody and no need left out) or one week (at the busiest hour of each day), like the staffing line of the roster screen. No sales, no labour cost, no names. needed is null, and hours is null, when the shop has no sales target per staff-hour or no sales history. Send day or week. · scope: `hr.roster.read` · read · report rate (30/min) · MCP tool: `hr_labor_headcount`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | One day, YYYY-MM-DD. Send this or week. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `week` | string | no | Any day of the week (Monday to Sunday) wanted, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. Needed when the shop has more than 20 branches. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/labor/headcount" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `labor.get`

**GET /labor** - Staffing and labour cost of the roster, drafts included, for one day (hour by hour) or one week (per day): people scheduled against people needed from the sales forecast, estimated labour cost, sales and percent of sales (tenths of a percent, target too). Send day or week. No pay per person. Every answer is audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_labor_get`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | One day, YYYY-MM-DD. Send this or week. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `week` | string | no | Any day of the week (Monday to Sunday) wanted, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. Needed when the shop has more than 20 branches. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/labor" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `swaps.list`

**GET /swaps** - Shift swap requests, open ones first, then newest (at most 500, then truncated: true): who asks whom, the shifts on both sides and the status (AWAITING_PEER, PENDING, APPROVED, REJECTED, CANCELLED). Reasons are never returned to API keys. · scope: `hr.requests.read` · read · MCP tool: `hr_swaps_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("AWAITING_PEER", "PENDING", "APPROVED", "REJECTED", "CANCELLED") | no | Only this status. Default all. |
| `unitId` | string | no | Only swaps of a shift of this branch. |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/swaps" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaves.coverage`

**GET /leaves/{leaveId}/coverage** - Effect of one leave request on the published roster: each shift the employee would miss, how many others work it, how many colleagues of the branch are free (candidateCount) and the first 5 of them, fewest minutes that week first. Never the leave type or reason. Works for a former employee's leave too. Needs hr.roster.read as well. incomplete: true means the list may miss something. The viewer's own leave answers 404. · scope: `hr.leave.read` · read · MCP tool: `hr_leaves_coverage`

Path parameters: `leaveId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/leaves/leave_123/coverage" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `otRequests.list`

**GET /ot-requests** - Overtime requests by work date, newest first (at most 500, then truncated: true): time, minutes asked and paid, multiplier (basis points), day class, weekly-limit warning and status. Default dates: 35 days back to 31 days ahead. Money (satang) only with hr.payroll.read, and such answers are audited. Reasons are never returned to API keys. · scope: `hr.requests.read` · read · MCP tool: `hr_ot_requests_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "APPROVED", "REJECTED", "CANCELLED") | no | Only this status. Default all. |
| `from` | string | no | First work date, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | no | Last work date, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/ot-requests" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `requests.list`

**GET /requests** - The approval inbox: every request waiting for a decision, oldest first, with counts per type, its details and its effect. Keys see OT, SWAP and CORRECTION, LEAVE with hr.leave.read, and ADJUSTMENT (money) and CERT with hr.payrun.read (such answers are audited). blocker says why the viewer cannot decide it (CHAIN, FILED_BY_YOU, NO_RIGHT). The viewer's own requests are left out. Reasons and notes are never returned to API keys. Page with cursor = nextCursor; partialTypes lists types with over 500 waiting. · scope: `hr.requests.read` · read · report rate (30/min) · MCP tool: `hr_requests_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("LEAVE", "OT", "SWAP", "CORRECTION", "ADJUSTMENT", "CERT") | no | Only this type. For an API key counts still cover every type of its scopes; for a person asking for a type without money the money types are left out of counts. |
| `unitId` | string | no | Only this branch. |
| `minAgeDays` | integer | no | Only requests waiting at least this many days. · min 0 · max 365 |
| `limit` | integer | no | Requests per page, 1 to 50. Default 50 (10 for tools). · min 1 · max 50 |
| `cursor` | string | no | nextCursor of the previous page. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/requests" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.get`

**GET /settings** - HR settings of the shop: normal minutes per day, clock-in window and clock sites (whether a position is set, never the coordinates), attendance and overtime rules, late and absence deduction rule, labour cost target, LINE messages to staff (lineNotify) and the employee lifecycle rules. A part the viewer cannot see on the settings screen is null. Shifts, leave types and holidays have their own operations; payroll, bank and filing settings are not included. · scope: `hr.settings.read` · read · MCP tool: `hr_settings_get`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `holidays.list`

**GET /holidays** - Holidays of one calendar year (Gregorian, default this year) by date: name, kind, whether the shop stays open, and the branch (unitId null = whole shop). · scope: `hr.employee.read` · read · MCP tool: `hr_holidays_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | no | Calendar year, e.g. 2026. Default this year. · min 2000 · max 2600 |

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/holidays" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `law.get`

**GET /law** - The statutory tables payroll uses, kept by SHARK for every shop: social security, income tax brackets, tax deductions, overtime and minimum wage, with effective date, status and which row is in force today. Rates are basis points, amounts satang. pendingSignOff: true means a needed table has no approved row yet. · scope: `hr.settings.read` · read · MCP tool: `hr_law_get`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/law" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leavePresets.list`

**GET /leave-policies/presets** - Leave types set by Thai labour law that the shop can add: suggested name and values, the section of the Act, and existingPolicyId when the shop already has one. supported=false cannot be added yet. · scope: `hr.settings.read` · read · MCP tool: `hr_leave_presets_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/leave-policies/presets" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycleBoards.list`

**GET /settings/lifecycle/boards** - Active task boards of the shop that the lifecycle rules can create cards on (id and name). Use id as kanban.boardId. · scope: `hr.settings.read` · read · MCP tool: `hr_lifecycle_boards_list`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/settings/lifecycle/boards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payAdjustments.giveBackPeriod`

**GET /payroll/adjustments/{adjustmentId}/give-back-period** - The first period in which a deduction already taken in a run can be given back (first period after the employee's latest run that has no run yet). period null = it cannot be given back through payroll (not in a run, or the employee has left). Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_pay_adjustments_give_back_period`

Path parameters: `adjustmentId` (required).

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/payroll/adjustments/adjustment_123/give-back-period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stockCharges.mine`

**GET /payroll/stock-charges/mine** - Stock charges the asking person filed that still wait for approval (they can take these back). No amounts. It is about a person, so API keys get 403 person_required; keys use the stock charge list. Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_stock_charges_mine`

No query parameters.

```bash
curl -sS -X GET "https://shark.in.th/api/v1/hr/payroll/stock-charges/mine" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name. 18 of the 52 operations.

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

#### `shifts.create`

**POST /shifts** - Add a shift (name, times, break, late grace). A name already used by an active shift of the same branch answers 409 duplicate. · scope: `hr.settings.write` · write · MCP tool: `hr_shifts_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | - |
| `startMin` | integer | yes | Start, minutes after midnight (480 = 08:00). · min 0 · max 1439 |
| `endMin` | integer | yes | End, minutes after midnight. Smaller than startMin = ends the next day. · min 0 · max 1440 |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |
| `code` | string or null | no | Short code shown on the roster, at most 20 characters. |
| `breakMin` | integer | no | Break in minutes. · min 0 · max 720 |
| `graceMin` | integer | no | Minutes after the start that do not count as late. Default 15 on a new shift. · min 0 · max 240 |
| `crossesMidnight` | boolean | no | Leave out to derive it from the times (end before start). |
| `colour` | string or null | no | Theme colour key shift-1 to shift-12. |
| `sortOrder` | integer | no | Position in lists, lowest first. · min -9999 · max 9999 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/shifts" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning","startMin":480,"endMin":1020}'
```

#### `shifts.update`

**PATCH /shifts/{shiftId}** - Change a shift. Only the fields sent change. Roster entries already planned keep the times they were planned with; the late grace is read live, so it also affects days that are not closed yet. · scope: `hr.settings.write` · write · MCP tool: `hr_shifts_update`

Path parameters: `shiftId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | - |
| `startMin` | integer | no | Start, minutes after midnight (480 = 08:00). · min 0 · max 1439 |
| `endMin` | integer | no | End, minutes after midnight. Smaller than startMin = ends the next day. · min 0 · max 1440 |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |
| `code` | string or null | no | Short code shown on the roster, at most 20 characters. |
| `breakMin` | integer | no | Break in minutes. · min 0 · max 720 |
| `graceMin` | integer | no | Minutes after the start that do not count as late. Default 15 on a new shift. · min 0 · max 240 |
| `crossesMidnight` | boolean | no | Leave out to derive it from the times (end before start). |
| `colour` | string or null | no | Theme colour key shift-1 to shift-12. |
| `sortOrder` | integer | no | Position in lists, lowest first. · min -9999 · max 9999 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/shifts/shift_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning"}'
```

#### `shifts.archive`

**POST /shifts/{shiftId}/archive** - Stop using a shift. Roster entries that use it stay. There is no way to switch it back on; add a new shift instead. Archiving twice changes nothing. · scope: `hr.settings.write` · write · MCP tool: `hr_shifts_archive`

Path parameters: `shiftId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/shifts/shift_123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `leavePolicies.create`

**POST /leave-policies** - Add a leave type. paid defaults to true and quotaDays to no limit. The answer carries legalWarnings when it is below the Thai labour law minimum (it is saved anyway, like on the screen). · scope: `hr.settings.write` · write · MCP tool: `hr_leave_policies_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | - |
| `category` | enum("SICK", "PERSONAL", "VACATION", "OTHER") | yes | - |
| `paid` | boolean | no | true = paid leave. |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |
| `quotaDays` | number or null | no | Days per leave year in half days, null = no limit. |
| `minServiceDays` | integer | no | Days employed before the leave can be used. · min 0 · max 3650 |
| `firstYearProrata` | boolean | no | First year quota in proportion to the days employed. |
| `carryMaxDays` | number | no | Days that may be carried over, not more than quotaDays. · min 0 · max 365 |
| `carryExpiresMonthDay` | string or null | no | MM-DD on which carried days expire, null = never. |
| `allowHalfDay` | boolean | no | - |
| `attachmentAfterDays` | integer or null | no | A document is required from this many days, null = never. |
| `yearStartMonth` | integer | no | First month of the leave year. · min 1 · max 12 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/leave-policies" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning","category":"SICK"}'
```

#### `leavePolicies.update`

**PATCH /leave-policies/{policyId}** - Change a leave type. Only the fields sent change. Whether it is paid is a separate operation (it changes pay). Refused with 409 state_conflict when the new quota would leave someone below zero or the leave year start is already in use. · scope: `hr.settings.write` · write · MCP tool: `hr_leave_policies_update`

Path parameters: `policyId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | - |
| `category` | enum("SICK", "PERSONAL", "VACATION", "OTHER") | no | - |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |
| `quotaDays` | number or null | no | Days per leave year in half days, null = no limit. |
| `minServiceDays` | integer | no | Days employed before the leave can be used. · min 0 · max 3650 |
| `firstYearProrata` | boolean | no | First year quota in proportion to the days employed. |
| `carryMaxDays` | number | no | Days that may be carried over, not more than quotaDays. · min 0 · max 365 |
| `carryExpiresMonthDay` | string or null | no | MM-DD on which carried days expire, null = never. |
| `allowHalfDay` | boolean | no | - |
| `attachmentAfterDays` | integer or null | no | A document is required from this many days, null = never. |
| `yearStartMonth` | integer | no | First month of the leave year. · min 1 · max 12 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/leave-policies/policy_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning"}'
```

#### `leavePolicies.archive`

**POST /leave-policies/{policyId}/archive** - Stop using a leave type. Existing leave and balances stay. There is no way to switch it back on. Archiving twice changes nothing. · scope: `hr.settings.write` · write · MCP tool: `hr_leave_policies_archive`

Path parameters: `policyId` (required).

No body fields.

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/leave-policies/policy_123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `leavePolicies.addPreset`

**POST /leave-policies/presets** - Add one leave type set by Thai labour law to the whole shop (key from GET /leave-policies/presets). Values left out use the preset; the shop may override them. Already present answers 409 duplicate. · scope: `hr.settings.write` · write · MCP tool: `hr_leave_policies_add_preset`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `key` | enum("sick", "personal", "annual", "maternityPaid", "maternityUnpaid", "paternity", "military", "unpaid", "childcare") | yes | Preset key. |
| `name` | string | no | Default: the suggested Thai name. Keep its key word, the app recognises the type by it. |
| `quotaDays` | number or null | no | Days per leave year in half days, null = no limit. |
| `paid` | boolean | no | true = paid leave. |
| `minServiceDays` | integer | no | Days employed before the leave can be used. · min 0 · max 3650 |
| `attachmentAfterDays` | integer or null | no | A document is required from this many days, null = never. |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/leave-policies/presets" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"key":"sick"}'
```

#### `holidays.create`

**POST /holidays** - Add a holiday for the whole shop or one branch. One holiday per day and branch: a second one answers 409 duplicate. · scope: `hr.settings.write` · write · MCP tool: `hr_holidays_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | yes | YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `name` | string | yes | - |
| `kind` | enum("PUBLIC", "SHOP") | no | PUBLIC = public holiday, SHOP = the shop's own (default). |
| `shopOpen` | boolean | no | true = the shop opens although it is a holiday. |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/holidays" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"2026-12-31","name":"Morning"}'
```

#### `holidays.update`

**PATCH /holidays/{holidayId}** - Change a holiday. Only the fields sent change. · scope: `hr.settings.write` · write · MCP tool: `hr_holidays_update`

Path parameters: `holidayId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `date` | string | no | YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `name` | string | no | - |
| `kind` | enum("PUBLIC", "SHOP") | no | PUBLIC = public holiday, SHOP = the shop's own (default). |
| `shopOpen` | boolean | no | true = the shop opens although it is a holiday. |
| `unitId` | string or null | no | Branch id, or null for the whole shop (people limited to branches must send their own branch). |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/holidays/holiday_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"date":"2026-12-31"}'
```

#### `holidays.delete`

**DELETE /holidays/{holidayId}** - Delete a holiday. The day becomes a normal working day. Can be added again. · scope: `hr.settings.write` · write · MCP tool: `hr_holidays_delete`

Path parameters: `holidayId` (required).

No body fields.

```bash
curl -sS -X DELETE "https://shark.in.th/api/v1/hr/holidays/holiday_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `holidays.applyPreset`

**POST /holidays/preset** - Add the fixed-date Thai public holidays of one year to the whole shop. Days that already have a shop-wide holiday are skipped. Lunar, substitution and special holidays are not included; add them one by one. Years available: 2026, 2027. · scope: `hr.settings.write` · write · MCP tool: `hr_holidays_apply_preset`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | yes | Year, e.g. 2026 (or 2569). · min 2000 · max 2999 |

```bash
curl -sS -X POST "https://shark.in.th/api/v1/hr/holidays/preset" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"year":2026}'
```

#### `clockSites.put`

**PATCH /settings/mobile-clock-sites/{unitId}** - Set the mobile clock-in point of one branch, or of the whole shop (unitId = all). Only the fields sent change. Switching mobile clock-in on for the first time answers 403 human_confirmation_required: a person must tick the staff privacy notice in the app. Stored coordinates are never returned, only locationSet. · scope: `hr.settings.write` · write · MCP tool: `hr_clock_sites_update`

Path parameters: `unitId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `mobileEnabled` | boolean | no | - |
| `gpsRequired` | boolean | no | true = staff must be inside the radius. Needs the shop location. |
| `centerLat` | number or null | no | Shop latitude. Send together with centerLng, null clears both. |
| `centerLng` | number or null | no | Shop longitude. |
| `radiusM` | integer | no | min 30 · max 2000 |
| `minAccuracyM` | integer | no | Worst phone accuracy accepted, metres. · min 10 · max 500 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/settings/mobile-clock-sites/unit_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"mobileEnabled":true}'
```

#### `clockPolicy.put`

**PATCH /settings/time-clock** - Set the shop-wide clock-in window: how early staff may clock in before a shift and how long after it an open round closes by itself. Only the fields sent change. · scope: `hr.settings.write` · write · MCP tool: `hr_clock_policy_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `earlyInMin` | integer | no | min 0 · max 240 |
| `closeGraceMin` | integer | no | min 30 · max 720 |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/settings/time-clock" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"earlyInMin":1}'
```

#### `attendancePolicy.put`

**PATCH /settings/attendance** - Set the shop-wide rules that judge a day (absent after, early leave, overtime step) and the not-clocked-in alerts. Only the fields sent change. Applies to days not judged yet; late and absence figures feed the deduction rules of open pay periods. · scope: `hr.settings.write` · write · MCP tool: `hr_attendance_policy_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `notInAlertMin` | integer | no | min 0 · max 240 |
| `absentAfterMin` | integer or null | no | null = only at the end of the shift. |
| `earlyOutGraceMin` | integer | no | min 0 · max 60 |
| `flagEarlyOut` | boolean | no | - |
| `otStepMin` | one of several shapes | no | - |
| `alertsOn` | boolean | no | Alert the managers. |
| `alertEmployee` | boolean | no | Alert the employee too. |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/settings/attendance" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"notInAlertMin":1}'
```

#### `laborSettings.put`

**PUT /settings/labor** - Set the labour-cost targets of the dashboards and the roster: target labour cost of sales in tenths of a percent (280 = 28%), sales per staff-hour in satang (whole baht, null = not used) and minimum staff per hour. Send all three. Does not change anyone's pay. · scope: `hr.settings.write` · write · MCP tool: `hr_labor_settings_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `targetTenths` | integer | yes | min 50 · max 600 |
| `splhSatang` | integer or null | yes | - |
| `minStaff` | integer | yes | min 0 · max 20 |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/hr/settings/labor" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"targetTenths":280,"splhSatang":65000,"minStaff":1}'
```

#### `lifecyclePolicy.put`

**PATCH /settings/lifecycle** - Set the shop-wide employee lifecycle rules: reminder days, task-board cards, what happens to the PIN and the SHARK account when employment ends, and the joining and leaving checklists. Only the fields sent change; a checklist sent replaces the whole checklist. Only the shop owner can switch the two automatic revocations off. · scope: `hr.settings.write` · write · MCP tool: `hr_lifecycle_policy_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `probationLeadDays` | integer | no | min 0 · max 90 |
| `contractLeadDays` | integer | no | min 0 · max 180 |
| `assignTo` | enum("UNIT_MANAGER", "OWNER") | no | Who gets the reminder cards. |
| `kanban` | object | no | boardId from GET /settings/lifecycle/boards; required when enabled. |
| `autoRevokePin` | boolean | no | - |
| `revokeAppAccess` | boolean | no | - |
| `onboardingTemplate` | array of object | no | - |
| `offboardingTemplate` | array of object | no | - |

```bash
curl -sS -X PATCH "https://shark.in.th/api/v1/hr/settings/lifecycle" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"probationLeadDays":1}'
```

#### `linePolicy.put`

**PUT /settings/line** - Set LINE notifications to staff for the whole shop. Send every field. Switching off (or switching one kind off) drops the messages of that kind that are still waiting. Messages use the LINE quota of the shop. · scope: `hr.settings.write` · write · MCP tool: `hr_line_policy_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `enabled` | boolean | yes | - |
| `events` | object | yes | What to send: roster, leave result, overtime result, shift swap, payslip. |
| `mode` | enum("IMMEDIATE", "DIGEST") | yes | - |
| `digestAt` | string | yes | HH:MM of the daily summary (used in DIGEST mode). · pattern `^([01]\d/2[0-3]):[0-5]\d$` |
| `monthlyCap` | integer | yes | Messages per month; sending stops at the cap. · min 0 · max 5000 |
| `unitId` | string or null | yes | Branch whose LINE account is used when an employee's branch has none, null = none. |

```bash
curl -sS -X PUT "https://shark.in.th/api/v1/hr/settings/line" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"enabled":true,"events":{"ROSTER":true,"LEAVE":true,"OT":true,"SWAP":true,"SLIP":true},"mode":"IMMEDIATE","digestAt":"17:30","monthlyCap":200,"unitId":"unit_123"}'
```

### Tool-only operations (not callable over REST)

These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).

| Tool | Operation id | Scope | Confirmation | What it does |
| --- | --- | --- | --- | --- |
| `hr_leave_policies_set_paid` | `leavePolicies.setPaid` | `hr.settings.write` | two steps | Switch a leave type between paid and unpaid. Changes pay for leave in every month whose payroll is not approved yet. Refused when approved leave of this type falls in a month whose payroll is approved. |
| `hr_ot_policy_update` | `otPolicy.put` | `hr.settings.write` | two steps | Set the shop-wide overtime request rules: how late and how far ahead a request may be filed, and the step paid overtime minutes are rounded down to (changes overtime pay not settled yet). Only the fields sent change. |
| `hr_normal_minutes_update` | `normalMinutes.put` | `hr.settings.write` | two steps | Set the normal working minutes per day (60 to 720). It is the divisor of hourly pay: overtime, late and absence deductions of periods not approved yet change. Only the shop owner can confirm it. Work hours of open periods must be pulled again afterwards. |
| `hr_salary_profiles_update` | `salaryProfiles.put` | `hr.payroll.write` | two steps | Set the monthly salary of one employee, social security deduction, tax allowances (spouse, number of children) and an own overtime rate. Money is in satang (1 baht = 100 satang). Fields not sent stay as they are. A new profile needs baseSalarySatang. Tax id, social security number and bank account are not accepted here. |
| `hr_payroll_runs_create` | `payrollRuns.create` | `hr.payroll.write` | one step | Create the draft payroll run of a period (one live run per period). Computes every employee with a salary profile, binds the approved additions and deductions of the period. Nothing is approved, paid or posted to accounting. The totals are known only after the draft exists and are reported then. |
| `hr_payroll_runs_recompute` | `payrollRuns.recompute` | `hr.payroll.write` | one step | Compute a draft payroll run again from the current salary profiles, approved additions and deductions and (engine 2) work hours. Same period and planned pay date. Old rows are replaced. Only a draft can be recomputed. |
| `hr_payroll_runs_delete` | `payrollRuns.delete` | `hr.payroll.write` | two steps | Delete a draft payroll run. Its additions and deductions go back to waiting for a run (still approved), so the period can be created again. Only a draft can be deleted; an approved or paid run is reversed instead. |
| `hr_payroll_runs_approve` | `payrollRuns.approve` | `hr.payroll.write` | two steps | Approve a draft payroll run with exactly the figures shown on the card. Payslips are fixed and, when a book is linked, the run is posted to accounting. If the figures changed or posting fails, nothing is approved. Engine 2: the person who made the run cannot approve it, and a run with one's own pay needs the shop owner. |
| `hr_payroll_runs_pay` | `payrollRuns.pay` | `hr.payroll.pay` | two steps | Record that an approved payroll run was paid. Does not transfer money. A run posted to accounting (engine 2) also gets the payment entry from the chosen money account. If the real pay date is in another tax year than planned this is refused; use hr_payroll_runs_recalculate_pay_year or hr_payroll_runs_pay_as_calculated. Engine 1 has no such choice: a run paid in another tax year needs acknowledgeOtherTaxYear. |
| `hr_payroll_runs_pay_as_calculated` | `payrollRuns.payAsCalculated` | `hr.payroll.pay` | two steps | Pay an approved engine 2 run in another tax year than planned and keep the withholding tax as calculated. The income counts in the year it is really paid (PND 1, 1 Kor, withholding certificate, payslip year). Needs a reason, which is stored in the audit log. |
| `hr_payroll_runs_recalculate_pay_year` | `payrollRuns.recalculatePayYear` | `hr.payroll.pay` | two steps | An approved engine 2 run will really be paid in another tax year: reverse it and create a new draft of the same period with the real pay date, so tax is computed for that year. Nothing is paid; the new draft must be reviewed, approved and then paid. |
| `hr_payroll_runs_reverse` | `payrollRuns.reverse` | `hr.payroll.pay` | two steps | Reverse an approved or paid payroll run: its accounting entries are reversed, its additions and deductions go back to waiting for a run, payslips are withdrawn, and the period can be created again. Money already transferred does not come back by itself. Later approved runs must be reversed first. |
| `hr_attendance_deductions_sync` | `attendanceDeductions.sync` | `hr.payroll.write` | two steps | Compute the late and absence deductions of a month by the shop's rule from the pulled work hours: creates pending deductions, withdraws ones that no longer match and gives back what was deducted too much. Every new deduction still needs an approval of its own. Processes the branches of the person who confirms. When next is not null, propose again with after = next. |
| `hr_payroll_work_entries_finalize` | `workEntries.finalize` | `hr.payroll.write` | two steps | Close the attendance result of past days of a payroll period that were never closed (older than the automatic 7 day window), so the work hours can be pulled again. Processes the branches of the person who confirms. Refused once the payroll of the period is approved. |
| `hr_payroll_settings_engine_update` | `payrollSettings.engine` | `hr.payroll.write` | two steps | Set the payroll engine of the shop (1 = monthly salary only, 2 = from work hours and the law tables) and the caps on damage deductions in basis points (1000 = 10%). Applies to runs created afterwards; existing runs keep their engine. Shop owner only. Going back to engine 1 is refused while an engine 2 draft exists. |
| `hr_payroll_settings_book_update` | `payrollSettings.book` | `hr.payroll.write` | two steps | Choose the accounting book payroll is posted to, or null to stop posting. Turns posting on for that book and prepares its payroll accounts. Runs approved earlier are not posted afterwards and keep their own book. Changing the book clears the default pay account. Shop owner only. |
| `hr_payroll_settings_pay_account_update` | `payrollSettings.payAccount` | `hr.payroll.write` | two steps | Choose the default money account salaries are paid from (an account of the linked book that is allowed for payments), or null to clear it. Used when a payment does not name an account. Shop owner only. |
| `hr_payroll_settings_posting_update` | `payrollSettings.posting` | `hr.payroll.write` | two steps | Switch posting of payroll to the linked accounting book on or off without removing the link. While off, approved runs are not posted, and they are not posted later when it is switched on. Shop owner only. |
| `hr_payroll_settings_attendance_pay_update` | `payrollSettings.attendancePay` | `hr.payroll.write` | two steps | Change the shop's rule that turns late, early leave and absence minutes into pay deductions (pro rata only, no fines). Fields not sent stay as they are. Switching it off withdraws every deduction of the rule that still waits for approval. Shop owner only. |
| `hr_pay_adjustments_create` | `payAdjustments.create` | `hr.payroll.write` | one step | File one pay addition or deduction for one employee in one payroll period: OT, COMMISSION, BONUS, ALLOWANCE (added) or DEDUCTION, ADVANCE (taken off). One-off, not recurring. Send amountSatang (1 baht = 100 satang), or hours for OT priced from the employee's own rate. It waits for an approver; nothing is paid before that. A period that already has a payroll run is refused. A DEDUCTION needs the employee's signed consent on paper. Proposal only: a person confirms it in the app. |
| `hr_pay_adjustments_approve` | `payAdjustments.approve` | `hr.payroll.write` | two steps | Approve one waiting pay addition or deduction. It enters the payroll run of its period; when that period already has a run it moves to the next period without one (movedTo). A person cannot approve what they filed themselves or their own pay (the shop owner can). Proposal only: a person confirms it in the app. |
| `hr_pay_adjustments_reject` | `payAdjustments.reject` | `hr.payroll.write` | one step | Turn down one waiting pay addition or deduction. It never enters payroll. A person cannot turn down what they filed themselves, or a deduction from their own pay (the shop owner can). Final: a new request is needed afterwards. Proposal only: a person confirms it in the app. |
| `hr_pay_adjustments_delete` | `payAdjustments.delete` | `hr.payroll.write` | two steps | Delete one pay addition or deduction that is not in an approved or paid run. In a draft run the run is recomputed at once. Items made by CRM commissions, overtime requests, the late and absence rules, or a stock charge with a refund recorded are refused (change them at their source). Proposal only: a person confirms it in the app. |
| `hr_pay_adjustments_move` | `payAdjustments.move` | `hr.payroll.write` | two steps | Move a left-behind pay addition or deduction (its period already has a run without it) to the next period without a run, so it gets paid or deducted there. Items that are not left behind are refused. Proposal only: a person confirms it in the app. |
| `hr_pay_adjustments_give_back` | `payAdjustments.giveBack` | `hr.payroll.write` | one step | Give money back for a DEDUCTION already taken in an approved or paid run: files a REFUND in a later period, up to the amount not given back yet. Stock charges are refused (withdraw them instead). It waits for an approver. Payroll engine 2 only. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_create` | `stockCharges.create` | `hr.payroll.write` | two steps | Ask to take the cost of goods issued to an employee (ISSUE) or damaged by them (DAMAGE) from their pay. Send itemId with inventorySystemId and qty, or a description with amountSatang. takeStock true also takes the goods out of stock at once and is not undone later. The deduction waits for a pay approver. Refused unless the employee has already signed a consent letter: give its number and signing date. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_withdraw` | `stockCharges.withdraw` | `hr.payroll.write` | two steps | Take back a stock charge as a pay approver, at any stage: waiting or approved = nothing is deducted; in a draft run = removed and the run recomputed; in an approved or paid run = payroll stays and the shop owes the amount to the employee (REFUND_OWED), to be paid outside payroll. Stock already taken is not returned. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_withdraw_mine` | `stockCharges.withdrawMine` | `hr.payroll.write` | one step | Take back a stock charge the confirming person filed themselves while it still waits for approval. Nothing is deducted. Works without the right to see pay, so no amount is shown. Stock already taken is not returned. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_mark_repaid` | `stockCharges.repaid` | `hr.payroll.write` | two steps | Record that the shop has paid back, outside payroll, the amount it owes an employee for a withdrawn stock charge (status REFUND_OWED). Moves no money by itself. Needs a proof number. Cannot be undone. Proposal only: a person confirms it in the app. |
| `hr_opening_ytd_update` | `openingYtd.put` | `hr.payroll.write` | two steps | Set the opening year-to-date figures of one employee: what this employer already paid and withheld in the tax year before payroll moved to this system. Used for withholding tax of the rest of the year, PND1Kor and the 50 Tawi certificate. Replaces the earlier figures (kept in history). Refused when a certificate of that year was issued or a run was already paid inside the period covered. Proposal only: a person confirms it twice in the app. |
| `hr_opening_ytd_none` | `openingYtd.none` | `hr.payroll.write` | two steps | State that one employee had no income from this employer in the tax year before payroll moved to this system: records zero opening figures. Replaces the earlier figures (kept in history). Proposal only: a person confirms it twice in the app. |
| `hr_opening_ytd_bulk_update` | `openingYtd.putBulk` | `hr.payroll.write` | two steps | Set the opening year-to-date figures of several employees at once, all or nothing, at most 20 per proposal (fewer when the confirmation card cannot show every row; then split). Rows equal to what is stored are left alone. Every wrong row is reported. Proposal only: a person confirms it twice in the app. |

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
