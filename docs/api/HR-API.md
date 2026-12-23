# Lekha HR API

Machine readable contract: `/api/v1/hr/openapi.json` (OpenAPI 3.1.0, no API key needed).
Base URL: `$LEKHA_URL/api/v1/hr` - contract version 1.3.0 - 83 operations.
`LEKHA_URL` is the web address of the Lekha site you sign in to (scheme and host, no trailing slash). The `servers` entry of the contract above shows it in full.
Generated from the operation registry by `scripts/gen-hr-api-docs.mts`. Do not edit by hand: run the script.

## Who this is for

- **AI agents** answering a shop owner's questions about staff, rosters, attendance and leave, keeping the draft roster, filing requests for employees, and proposing decisions a person confirms. Read Privacy and Channels first.
- **Developers** wiring a roster screen, a time-and-attendance dashboard, a hiring tool or an accounting tool (with a pay key) into Lekha HR.

## Authentication and scopes

Send `Authorization: Bearer <api key>`. Only the shop owner issues HR keys, in HR > Settings > API keys; the raw key is shown once. Every key is bound to one HR system, and the HR API accepts no other key. If the person who issued a key stops being the shop owner, the key stops working (403 `forbidden`).

| Bundle | What it can do | Scopes |
| --- | --- | --- |
| `hr-read` | Read the HR system without pay data: the staff list (no national id, bank, address, phone or PIN), shifts, the published roster, attendance and leave (no leave reasons). Writes nothing. | `hr.employee.read` `hr.roster.read` `hr.leave.read` |
| `hr-leave` | Everything in hr-read plus filing a leave request for an employee. A filed leave always waits for the shop's normal approval; nothing can be approved through the API. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` |
| `hr-payroll-read` | Everything in hr-read plus payslips, the yearly payslip history and the pay reports. Only the shop owner can issue it, after confirming that pay data will leave SHARK. Every pay read is audited. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.payroll.read` |
| `hr-operate` | Everything in hr-leave plus the day-to-day work: write the draft roster and file overtime for staff directly; time corrections, publishing and deciding leave, corrections, overtime and swaps are proposed and a person confirms. No pay data. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` `hr.requests.read` `hr.roster.write` `hr.time.write` `hr.time.decide` |
| `hr-admin` | Everything in hr-operate plus adding and editing employees and changing the HR settings; settings that decide pay and ending employment are proposed and a person confirms. No pay data. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` `hr.requests.read` `hr.roster.write` `hr.time.write` `hr.time.decide` `hr.settings.read` `hr.employee.write` `hr.settings.write` |
| `hr-payroll-manage` | Everything in hr-payroll-read plus reading payroll runs, adjustments and statutory lists, downloading the bank files, filings and certificates that were already made, and proposing payroll work through the MCP / assistant tools. A payroll proposal does nothing until a person in the shop confirms it; a direct REST call is refused. Only the shop owner can issue it, after confirming that pay data will leave Lekha. | `hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.payroll.read` `hr.payrun.read` `hr.files.read` `hr.payroll.write` `hr.payroll.pay` |

`hr.leave.decide` in `hr-leave` only mirrors the app's rule for filing leave on someone's behalf; it never allows approving leave - decisions need `hr.time.decide`. Keys with a payroll or files scope always expire (30, 90 or 365 days) and need the owner's explicit consent.

## Conventions

These are the rules of the module, copied verbatim from the contract description in `/api/v1/hr/openapi.json`:

REST API for the Lekha HR system (staff list, shifts, published roster, attendance, leave, requests, settings and - with a pay key - payslips, pay reports and payroll). One API key works inside one HR system (AppSystem of type HR). Everyday changes that do not touch pay can be written directly; everything that decides pay, ends or restores employment, or cannot be undone is only proposed, and a person in the shop confirms it in the app (see 12).

Conventions that apply to every operation:
1. Authentication is `Authorization: Bearer <api key>`. Only the shop owner can issue HR keys, from HR > Settings > API keys, and every key is bound to that one HR system. A key not bound to this HR system is refused on every operation, even if it carries hr.* scopes: a shop-wide (unbound) key answers 400 `system_required` without `X-Shark-System` and 403 `scope_missing` with it; a key bound to another system answers 403 `system_mismatch`. If the person who issued the key is no longer the shop owner, every operation answers 403 `forbidden`; ask the owner for a new key.
2. Bundles: `hr-read` (default: staff list, shifts, roster, attendance, leave - no pay data), `hr-leave` (adds filing a leave request), `hr-operate` (adds the draft roster, requests on behalf of staff, and proposing decisions), `hr-admin` (adds employees and settings), `hr-payroll-read` (adds payslips and pay reports), `hr-payroll-manage` (adds payroll runs, adjustments and statutory lists to read, payroll proposals, and downloading files that were already made). The two payroll bundles need the owner's explicit consent that pay data will leave Lekha, and always expire. `hr-operate`, `hr-admin` and `hr-payroll-manage` are not offered on the issuing screen yet. A bundle may carry scopes that no operation uses yet; the operations listed here are the whole API. Some operations need a second scope. An operation returns 403 `scope_missing` when the key lacks the scope listed as `x-shark-scope` (the missing scope is in `hint`).
3. Privacy. The API never returns national id or social security numbers, addresses, bank details, phone numbers or e-mail, PINs, photos, GPS positions, devices, notes, leave reasons or who filed a leave - with one exception: the four file downloads of 12 (c) hold what the bank or the authority needs (names with bank accounts, national ids, pay) inside `contentBase64`. Reasons and notes of corrections, overtime, swaps and money requests, and HR notes (even how many there are), are left out too; clock sites say only whether a position is set. Report columns with statutory ids are always left out; money columns appear only for keys with `hr.payroll.read`. Payroll lists never carry tax ids, bank account numbers, file names or typed remarks. Every payslip, payslip history and payroll read, and every report answer that carries money columns (pay reports, and the OT report read with a pay key), and every overtime, labour cost or approval inbox answer that carries money or a salary-certificate request, is written to the shop's audit log. Never put names or other personal data in a URL: paths and query strings carry ids, dates and filters only.
4. Not found and not allowed look the same: an id of another HR system or shop, an id the key may not see and an unknown id all answer 404 `not_found` with identical bodies. Ended (former) employees: `GET /employees` lists them only with `status=ENDED`, which needs the scope `hr.employee.write` on top of `hr.employee.read`; their profile, weekly schedule, clock rows, work entries, LINE status, attendance month, payslips and payslip history answer 404 like an unknown id; they are left out of the attendance day board, `GET /attendance/recompute-needed`, `GET /leaves` and `GET /leave-balances`; and no new leave can be filed for them (404). They still appear where history needs them: past published roster rows (`GET /roster`), the rows of every report, correction, overtime and swap lists, `GET /requests`, `GET /lifecycle/due` (open offboarding), `GET /leaves/{leaveId}/coverage` and `GET /employees/{employeeId}/lifecycle` (offboarding), with the same fields as other employees. Do not guess ids; read them from the list operations.
5. Dates are `YYYY-MM-DD` and months `YYYY-MM` in the Asia/Bangkok calendar; a date that does not exist (2026-02-31) answers 422 `validation`. Clock in/out times are ISO-8601 strings in UTC. Times of day in shifts and roster entries are minutes after midnight (`startMin`, `endMin`). Leave days and balances are decimal strings (`"1.0"`, `"0.5"`).
6. Money is an integer number of satang (1 baht = 100 satang) in every field ending in `Satang`. Report cells are display strings, the same as the report screen.
7. Paging: `GET /employees` pages with `page` and `pageSize` (10, 20 or 50; default 20) ordered by name then id, and answers `page` next to `data`. Lists that reach the limit of the screen they come from answer `truncated: true` at the top level (`GET /leaves` 100 requests, `GET /employees` 500, `GET /corrections` 200, `GET /ot-requests` and `GET /swaps` 500, `GET /lifecycle/due` 200, clock rows 5,000, `GET /attendance/recompute-needed` 20,000 stored days); `GET /requests` and every list under `/payroll` page with `limit` and `cursor` (`truncated`, `nextCursor`; `capped: true` = older rows exist that the list cannot reach); other lists return the whole set.
8. Every write requires `Content-Type: application/json` (415 `invalid_json` otherwise; send `{}` when there is nothing to say) and an `Idempotency-Key` header. Retrying with the same key and body replays the stored answer with header `Idempotent-Replayed: true`; the same key with another body fails with 409 `idempotency_conflict`. Bodies are strict: unknown fields fail with 422 `validation`, and `POST /leaves` has no reason field on purpose. A key acts as the shop owner who issued it. A refusal of the HR rules answers 409 `duplicate` or `state_conflict`, or 422 `unprocessable`, with the app's Thai message in `message_th` and often a stable `code=...` in `hint`. A filed leave or overtime request is PENDING and goes through the shop's normal approval. Leave of the shop owner cannot be filed through the API (403 `forbidden`).
9. Success is `{ data, page?, truncated?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - branch on `error.code`; `message_th` is already worded for a Thai shop owner.
10. Rate limits are per key: 300 reads, 60 writes and 30 report-class reads (reports, payslips, payslip history, labour, payroll lists, GET /requests, GET /attendance/recompute-needed) per minute (namespace hr, separate from other Lekha modules). A 429 response carries `Retry-After`.
11. Not in the API at all: clocking in or out as an employee (kiosk, PIN, phone, GPS), setting or reading a PIN, creating API keys, LINE link codes, leave attachments, employee documents and the statutory register with national ids. Those stay in the HR app. Reports are available as CSV; bank, filing and certificate files that were already made can be downloaded, see 12 (c).
12. Channels. Every operation belongs to one of three. (a) Direct: an operation listed under `paths` is called over REST with the key; the same operation is also an MCP tool (`x-shark-tool`). (b) Tool with human confirmation: operations that decide pay, end or restore employment, or cannot be undone have no REST endpoint. They are listed under `x-shark-tool-only-operations`; calling their path answers 403 `human_confirmation_required` with the tool name in `hint`. The tool creates a proposal, and nothing changes until a person who holds that right confirms it in the app within 24 hours (`twoStepConfirm`: they are asked twice). A key can propose, never confirm, and the tool's answer names only the kind of work and the proposal id; names, amounts and texts are on the card the person reads. (c) REST only (scope `hr.files.read`): bank transfer files, statutory filing files, 50 Tawi and salary certificate PDFs that were already made, as `contentBase64`. No tool returns them, making one is a proposal of (b), and every download is audited.
13. The same 403 `human_confirmation_required` can come from a direct operation when this row or field decides pay: changing or deleting a roster entry that was already published, cancelling a leave that is approved or has started, `startDate`, `unitId`, `name` or a return to probation of an employee, HR warnings, reviews and notes the employee can see, paid days of a leave preset, loosening a clock-in point, and switching off the automatic access removal. Nothing is written; propose it with the tool in `hint`.
14. MCP (endpoint `/api/v1/mcp`, same key, after the owner switches MCP on for it): a read tool answers at once, and every tool that writes only creates a proposal, also for operations that REST runs directly. Operations that belong to an individual employee (`/me/...`, tools `hr_me_...`, `personOnly`) answer 403 `person_required` to every key; only the employee can use them, signed in with their own account in the app, or through an outside app they connected themselves (OAuth) with the HR self-service topic ticked.
15. Private conversations. When a person uses the assistant inside the app, pay figures and private matters (kinds and reasons of leave, notes, warnings, reviews, reasons for ending employment, the shop's position) are answered and proposed only in that person's own chat with the assistant, never in a room other people can read; a list that is still useful without them comes back without those fields and says so in `withheld`. A key has no room: it never receives these texts at all. An outside app a person connected (OAuth) reads what that person may read, only in the HR topics the person ticked on the consent page; connections made before that page asked about HR have no HR tools until they are made again. Money reaches such an app only with the payroll topic: without it, tools of the other topics leave amounts out and say so in `payWithheld`, and pay reports are refused. Connecting the same app again (the same client id, or the same app name calling back to the same host) with fewer HR topics, or read-only, cuts that person's earlier connections of this app in this shop that still hold more. An app that comes back under another name or host counts as another app: cut the old connection on the connected apps page.

Changes of this contract:
- 1.3.0 (breaking for readers of `payDate`): payslips (the yearly list and the single payslip) - `payDate` is now null until the run is recorded as paid; the date the shop plans is in the new field `plannedPayDate`, and the new field `unpaid` says which case it is. Before 1.3.0 `payDate` held the planned date of an unpaid run. The yearly answer also has `opening` (figures from before the shop used the system). `GET /requests` answers `only` when the caller may press just one of the two buttons.

## Error codes

Branch on `error.code`, never on the message text. The list is shared by every Lekha REST module; codes the HR API never returns are marked.

| Code | HTTP | Meaning | What to do |
| --- | --- | --- | --- |
| `unauthorized` | 401 | No `Authorization: Bearer` header, or the key is unknown or revoked. | Check the header; ask the shop owner whether the key was revoked. |
| `key_expired` | 401 | The key was valid but its expiry date has passed. | Ask the shop owner for a new key. |
| `system_required` | 400 | The key is a shop-wide key (not bound to any system) and no `X-Shark-System` header was sent. Shop-wide keys cannot use the HR API at all. | Use a key issued from the HR settings page; those are always bound. |
| `system_mismatch` | 403 | `X-Shark-System` points at another system than the key is bound to, or at a system that is not an HR system of this shop. | Drop the header. |
| `scope_missing` | 403 | The key does not hold the scope this operation needs (some need two) - or a shop-wide key sent `X-Shark-System` (keys not bound to this HR system can do nothing). | Read `hint` for the scope, then ask the owner for a key with a bundle that carries it. |
| `invalid_json` | 400 | The request body is not parseable JSON. | Send valid JSON and `Content-Type: application/json`. |
| `validation` | 422 | The query or body did not match the schema (unknown fields are rejected on purpose, `pageSize` other than 10/20/50, bad dates, an id with spaces). `details[]` lists the fields. | Fix the fields in `details[]`. |
| `idempotency_required` | 400 | A write was sent without the `Idempotency-Key` header. | Generate one key per logical attempt (a UUID) and send it. |
| `idempotency_conflict` | 409 | The same `Idempotency-Key` was reused with a different body. | Use a fresh key for a different request; reuse a key only to retry the identical one. |
| `idempotency_in_progress` | 409 | A request with this key is still running. | Wait a moment and retry with the same key; you will get the original answer. |
| `confirm_required` | 409 | Another Lekha module only. The HR API never returns this code. | Nothing to do here. |
| `customer_session_required` | 401 | Another Lekha module only. The HR API never returns this code. | Nothing to do here. |
| `customer_scope` | 403 | Another Lekha module only. The HR API never returns this code. | Nothing to do here. |
| `not_found` | 404 | No such operation, or the record does not exist in this HR system or is not available to this key. An id of another HR system or shop answers exactly the same. | Read ids from the list operations; never guess ids. |
| `method_not_allowed` | 405 | The path exists but not with this HTTP method. The `Allow` header lists what works. | Use one of the methods in `Allow`. |
| `rate_limited` | 429 | Too many calls for this key: 300 reads, 60 writes or 30 report-class reads per minute. | Wait `Retry-After` seconds and retry. |
| `period_locked` | 409 | Another Lekha module only. The HR API never returns this code. | Nothing to do here. |
| `state_conflict` | 409 | The record is not in a state that allows this: already decided or cancelled, changed meanwhile, the month's payroll is approved, or the payslip's pay run is not issued. | Read the record again, show `message_th`, and use `code=` in `hint` when it is there. Do not repeat the same call. |
| `duplicate` | 409 | The same thing already exists: a pending or approved leave on these days, a shift, leave type or holiday with the same name or date. | Do not send it again; read the matching list to find the existing one. |
| `forbidden` | 403 | An HR rule refused it: the key's issuer is no longer the shop owner, the record belongs to the shop owner or the key's issuer, or the app does not let that person do it. | Stop and tell the user; do not retry. A new key from the owner fixes the first case. |
| `unprocessable` | 422 | The HR rules refused the request (for example a closed leave type, a day outside employment or in the past, balance too low, range too long, report too big). | Show `message_th` to the shop owner as is; it is the app's own wording. |
| `upstream_unavailable` | 503 | Temporarily unavailable. | Retry shortly (with the same `Idempotency-Key` for a write). |
| `idempotency_outcome_unknown` | 409 | A temporary failure hit the request after it had started, so it is unknown whether it was written. | Read the record or list the write belongs to. If the change is not there, send again with a NEW key. |
| `legal_ack_required` | 409 | Another Lekha module only. The HR API never returns this code. | Nothing to do here. |
| `human_confirmation_required` | 403 | The operation, or this row or field of it, decides pay, is statutory, needs an author or cannot be undone, so a person in the shop must confirm it. Nothing was written. | Call the MCP tool named in `hint`; it creates a proposal that a person confirms in the app within 24 hours. Tell the user it is waiting, not done. |
| `person_required` | 403 | The operation belongs to an individual employee. No key can do it, whatever its scopes. | Tell the employee to do it in the app. |

## Which channel an operation is in

186 operations: 53 reads and 26 writes a key calls directly over REST (all of them are MCP tools too), 74 that a key can only propose with an MCP tool and a person confirms, 29 that only an employee can do, 4 REST-only files.

| Area | Read (REST and tool) | Write directly (REST; as a tool = proposal) | Propose only (a person confirms) |
| --- | --- | --- | --- |
| People, checklists, reports | `units.list`, `employees.list`, `employees.get`, `reports.get`, `lifecycle.get`, `lifecycle.due`, `lineLink.get` | `checklists.start`, `checklistTasks.update`, `employees.create`, `employees.update`, `lineLink.delete`, `employees.confirmProbation`, `notes.create` | `employees.restore`, `pin.clear`, `employees.offboard` |
| Roster, attendance, requests, leave | `shifts.list`, `roster.list`, `attendance.day`, `attendance.month`, `leavePolicies.list`, `leaves.list`, `leaveBalances.list`, `schedule.get`, `attendance.recomputeNeeded`, `corrections.list`, `punches.list`, `workEntries.days`, `labor.headcount`, `swaps.list`, `leaves.coverage`, `otRequests.list`, `requests.list` | `leaves.create`, `roster.generate`, `roster.copyWeek`, `rosterEntries.create`, `rosterEntries.update`, `rosterEntries.delete`, `corrections.cancel`, `otRequests.create`, `otRequests.cancel`, `leaves.cancel` | `corrections.create`, `schedule.put`, `leaves.decide`, `leaves.decideBatch`, `leaves.revoke`, `corrections.decide`, `swaps.decide`, `otRequests.decide`, `otRequests.revoke`, `requests.decideBatch`, `roster.publish`, `attendance.clockFor`, `attendance.recompute` |
| Pay and payroll | `payslips.history`, `payslips.get`, `labor.get`, `payrollRuns.list`, `payrollRuns.get`, `payrollRuns.employee`, `payrollRuns.leftOut`, `salaryProfiles.list`, `payAdjustments.list`, `payrollSettings.get`, `stockCharges.list`, `workEntries.preview`, `attendanceDeductions.list`, `attendanceDeductions.get`, `bankFiles.list`, `filings.list`, `taxCerts.summary`, `salaryCerts.list`, `openingYtd.list`, `payAdjustments.giveBackPeriod`, `stockCharges.mine`, `bankSettings.get`, `taxCerts.list` | none | `workEntries.build`, `payrollRuns.confirmBranch`, `salaryProfiles.put`, `payrollRuns.create`, `payrollRuns.recompute`, `payrollRuns.delete`, `payrollRuns.approve`, `payrollRuns.pay`, `payrollRuns.payAsCalculated`, `payrollRuns.recalculatePayYear`, `payrollRuns.reverse`, `attendanceDeductions.sync`, `workEntries.finalize`, `payrollSettings.engine`, `payrollSettings.book`, `payrollSettings.payAccount`, `payrollSettings.posting`, `payrollSettings.attendancePay`, `payAdjustments.create`, `payAdjustments.approve`, `payAdjustments.reject`, `payAdjustments.delete`, `payAdjustments.move`, `payAdjustments.giveBack`, `stockCharges.create`, `stockCharges.withdraw`, `stockCharges.withdrawMine`, `stockCharges.repaid`, `openingYtd.put`, `openingYtd.none`, `openingYtd.putBulk`, `bankFiles.create`, `bankProfile.update`, `bankPresets.create`, `bankPresets.delete`, `filings.create`, `filingProfile.update`, `filingPerson.update`, `taxCerts.create`, `taxCerts.createBulk`, `taxCerts.void`, `salaryCerts.create`, `salaryCerts.reject`, `salaryCerts.void` |
| Settings and API keys | `settings.get`, `holidays.list`, `law.get`, `leavePresets.list`, `lifecycleBoards.list`, `apiKeys.list` | `shifts.create`, `shifts.update`, `shifts.archive`, `leavePolicies.addPreset`, `clockSites.put`, `attendanceAlerts.put`, `laborSettings.put`, `lifecyclePolicy.put`, `linePolicy.put` | `shifts.setTimes`, `leavePolicies.create`, `leavePolicies.update`, `leavePolicies.setPaid`, `leavePolicies.archive`, `holidays.create`, `holidays.update`, `holidays.delete`, `holidays.applyPreset`, `clockPolicy.put`, `attendancePolicy.put`, `otPolicy.put`, `normalMinutes.put`, `apiKeys.revoke` |
| The employee's own matters | none | none | `me.get`, `me.today`, `me.week`, `me.shifts.list`, `me.punches.list`, `me.leaveBalances.list`, `me.leaves.preview`, `me.requests.list`, `me.swaps.targets`, `me.stockCharges.list`, `me.notes.list`, `me.payslips.list`, `me.payslips.get`, `me.certs.list`, `me.advances.create`, `me.advances.cancel`, `me.salaryCerts.request`, `me.salaryCerts.cancel`, `me.leaves.create`, `me.leaves.cancel`, `me.ot.create`, `me.ot.cancel`, `me.swaps.create`, `me.swaps.respond`, `me.swaps.cancel`, `me.corrections.create`, `me.corrections.cancel`, `me.notes.ack`, `me.line.delete` |

## Operations

### Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written. Every read that carries pay is audited. 57 of the 83 operations.

#### `units.list`

**GET /units** - Branches (business units) of the shop, oldest first. Use an id as unitId in the other operations. · scope: `hr.employee.read` · read · MCP tool: `hr_units_list`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/units" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `employees.list`

**GET /employees** - Employees still working (former employees only with status=ENDED, which also needs the key scope hr.employee.write), ordered by name then id, paged with page and pageSize. Sensitive fields (national id, bank, address, phone, e-mail, PIN, photos) are never returned. truncated: true means the shop has more than 500 such employees and only 500 (the first registered; for ENDED the latest changed) were ordered. · scope: `hr.employee.read` · read · paged · MCP tool: `hr_employees_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Only employees whose home branch is this unit. · pattern `^[\w.-]{1,64}$` |
| `status` | enum("PROBATION", "ACTIVE", "ENDED") | no | Only employees in this employment status. ENDED lists former employees instead of the working ones and needs the key scope hr.employee.write. |
| `page` | integer | no | Page number, from 1. Default 1. · min 1 · max 100000 |
| `pageSize` | integer | no | Employees per page: 10, 20, 50. Default 20. |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `employees.get`

**GET /employees/{employeeId}** - One working employee (same fields as the list). An ended employee, an employee of another HR system or shop, and an unknown id answer the same 404 not_found. · scope: `hr.employee.read` · read · MCP tool: `hr_employees_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `shifts.list`

**GET /shifts** - Active shifts of the HR system. With unitId: the shifts of that branch plus the shop-wide ones. Times are minutes after midnight. · scope: `hr.roster.read` · read · MCP tool: `hr_shifts_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `unitId` | string | no | Branch id: its shifts plus the shop-wide ones. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/shifts" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `roster.list`

**GET /roster** - Published roster entries between from and to (Thai dates, inclusive, at most 31 days), ordered by date and employee. Draft (unpublished) entries are never returned. · scope: `hr.roster.read` · read · MCP tool: `hr_roster_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First day, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | yes | Last day, YYYY-MM-DD, at most 31 days after from. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only entries of this branch. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/roster?from=2026-12-01&to=2026-12-07" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.day`

**GET /attendance/day** - Attendance board of one day: per employee the shift slots with clock in/out times (ISO UTC), status and minutes, plus totals. No GPS, photos, devices or notes. · scope: `hr.roster.read` · read · MCP tool: `hr_attendance_day`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | YYYY-MM-DD (Asia/Bangkok). Default today. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/attendance/day" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.month`

**GET /attendance/month** - Attendance calendar of one employee for one month (YYYY-MM) with the monthly summary. An ended employee or an employee of another HR system or shop answers 404 not_found like an unknown id. · scope: `hr.roster.read` · read · MCP tool: `hr_attendance_month`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). · pattern `^[\w.-]{1,64}$` |
| `month` | string | yes | YYYY-MM (Asia/Bangkok). · pattern `^\d{4}-\d{2}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/attendance/month?employeeId=emp_123&month=2026-12" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leavePolicies.list`

**GET /leave-policies** - Active leave types of the HR system (category, quota, half-day and hour rules). Use id as policyId when filing a leave. · scope: `hr.leave.read` · read · MCP tool: `hr_leave_policies_list`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/leave-policies" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaves.list`

**GET /leaves** - Leave requests. status=PENDING (default): the requests waiting for a decision. status=HISTORY: the 100 most recently filed requests of any status. Ordered by fromDate (newest first) then id. Leave of ended employees, reasons, who filed and attachments are never returned. truncated: true when the list hit its limit of 100. · scope: `hr.leave.read` · read · MCP tool: `hr_leaves_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "HISTORY") | no | PENDING (default) or HISTORY. |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/leaves" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaveBalances.list`

**GET /leave-balances** - Leave balances of every working employee for one leave year, per leave type: granted, carried, used, adjusted, expired, balance, pending and available days (decimal strings). · scope: `hr.leave.read` · read · MCP tool: `hr_leave_balances_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | no | Leave year, e.g. 2026. Default this year. · min 2000 · max 2600 |
| `unitId` | string | no | Only employees whose home branch is this unit. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/leave-balances" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `reports.get`

**GET /reports/{report}** - One HR report as JSON: time, ot, leave, payroll-month, payroll-year, wages, tax-month or tax-year. period is YYYY-MM for monthly reports and YYYY for yearly ones (leave, payroll-year, tax-year). time and ot also need hr.roster.read, leave needs hr.leave.read, the pay reports need hr.payroll.read. Money columns appear only for keys with hr.payroll.read; statutory id columns never. Every answer that carries money columns is audited. CSV with Accept: text/csv (same columns and rows). · scope: `hr.employee.read` · read · report rate (30/min) · MCP tool: `hr_reports_get`

Path parameters: `report` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | YYYY-MM (monthly reports) or YYYY (leave, payroll-year, tax-year). · pattern `^\d{4}(-\d{2}(-\d{2})?)?$` |
| `unitId` | string | no | Only this branch. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/reports/time?period=2026-11" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payslips.history`

**GET /employees/{employeeId}/payslips** - Issued payslips of one employee in one tax year with the yearly totals (satang). unpaid true = approved but not paid yet: payDate is null, plannedPayDate is only the date the shop plans, and the slip is not in the totals; netSatang null = the payslip data has a problem. opening = figures from before the shop used the system, already included in the yearly income, tax and social security; null = none. Audited. No bank details and no links. An ended employee answers 404 not_found like an unknown id. · scope: `hr.payroll.read` · read · report rate (30/min) · MCP tool: `hr_payslips_history`

Path parameters: `employeeId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxYear` | integer | yes | Tax year (Gregorian), e.g. 2026. · min 2000 · max 2400 |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123/payslips?taxYear=2026" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payslips.get`

**GET /payslips/{runId}/{employeeId}** - One issued payslip (earnings, deductions, net, SSO, satang). unpaid true = approved but the money has not been paid yet: payDate is null and plannedPayDate is only the date the shop plans; never say it was paid. A run that is still a draft, not finished or reversed answers 409 state_conflict. Audited. No bank details. An ended employee answers 404 not_found like an unknown id. · scope: `hr.payroll.read` · read · report rate (30/min) · MCP tool: `hr_payslips_get`

Path parameters: `runId`, `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payslips/run_123/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `schedule.get`

**GET /employees/{employeeId}/schedule** - Fixed weekly work schedule of one working employee: 7 days, weekday 0 = Sunday. set: false means no schedule was entered for that day. Times are minutes after midnight. The dated roster is GET /roster. · scope: `hr.employee.read` · read · MCP tool: `hr_schedule_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123/schedule" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycle.get`

**GET /employees/{employeeId}/lifecycle** - Employment lifecycle of one employee, former employees included: status, start, probation and contract dates, end of employment, onboarding and offboarding checklists. HR notes, warnings and scores, how many there are, and the reason for leaving are never returned to API keys. Checklists are null for the key issuer's own record. · scope: `hr.employee.write` · read · MCP tool: `hr_lifecycle_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123/lifecycle" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycle.due`

**GET /lifecycle/due** - The staff to-do panel: probation (PROBATION_END) and contract (CONTRACT_END) dates that are close or past, and open onboarding (ONBOARDING_OPEN) or offboarding (OFFBOARDING_OPEN) checklists with the number of open tasks. The viewer's own record is left out. truncated: true means not every row was returned (200 rows, or more than 2,000 open tasks in the shop). · scope: `hr.employee.write` · read · MCP tool: `hr_lifecycle_due`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/lifecycle/due" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lineLink.get`

**GET /employees/{employeeId}/line** - Whether a working employee linked a LINE account for staff messages: ACTIVE (with linkedAt), PENDING or NONE (also when the link no longer works). Reading changes nothing. The LINE account itself is never returned. · scope: `hr.employee.write` · read · MCP tool: `hr_line_link_get`

Path parameters: `employeeId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123/line" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendance.recomputeNeeded`

**GET /attendance/recompute-needed** - Attendance days of the last 35 days whose stored result no longer matches the roster (the shift was moved, removed or unpublished after the day was closed) and must be recomputed: count and the days with their employees, oldest first; dayIds are the stored results to propose with the tool hr_attendance_recompute (dayId = the first one). Former employees are left out for API keys. truncated: true means the shop has too many attendance rows and the latest days may be missing. · scope: `hr.roster.read` · read · report rate (30/min) · MCP tool: `hr_attendance_recompute_needed`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/attendance/recompute-needed" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `corrections.list`

**GET /corrections** - Time correction requests, newest first (at most 200, then truncated: true): which clock row to ADD, CHANGE or VOID, old and proposed time (ISO UTC), status, POS shifts of that day as evidence and how often the employee asked this month. Reasons are never returned to API keys. · scope: `hr.requests.read` · read · MCP tool: `hr_corrections_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("PENDING", "APPROVED", "REJECTED", "CANCELLED") | no | Only this status. Default all. |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/corrections" \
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
curl -sS -X GET "$LEKHA_URL/api/v1/hr/employees/employee_123/punches?from=2026-12-01&to=2026-12-07" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `workEntries.days`

**GET /work-entries** - Work entries of one working employee for one month, as payroll will read them: per day the class, status, minutes by kind (work, overtime, holiday, leave, absent, late), leave days and review flags, plus totals of the whole month and its state (MISSING, OUTDATED, REVIEW, CURRENT, FROZEN = payroll of the month is approved). A kind of minutes that is not in minutes is 0. Empty until the shop pulls the entries. Minutes only, no money. · scope: `hr.payrun.read` · read · MCP tool: `hr_work_entries_days`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). · pattern `^[\w.-]{1,64}$` |
| `month` | string | yes | YYYY-MM (Asia/Bangkok). · pattern `^\d{4}-\d{2}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/work-entries?employeeId=emp_123&month=2026-12" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `labor.headcount`

**GET /labor/headcount** - How many people the roster (drafts included) has against how many are needed, for one day (hour by hour, hours with nobody and no need left out) or one week (at the busiest hour of each day), like the staffing line of the roster screen. No sales, no labour cost, no names. needed is null, and hours is null, when the shop has no sales target per staff-hour or no sales history. Send day or week. An API key gets the published roster only (publishedOnly: true) and never the need: needed is always null, and peakHour is the hour with most people. · scope: `hr.roster.read` · read · report rate (30/min) · MCP tool: `hr_labor_headcount`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | One day, YYYY-MM-DD. Send this or week. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `week` | string | no | Any day of the week (Monday to Sunday) wanted, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. Needed when the shop has more than 20 branches. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/labor/headcount" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `labor.get`

**GET /labor** - Staffing and labour cost of the roster, drafts included, for one day (hour by hour) or one week (per day): people scheduled against people needed from the sales forecast, estimated labour cost, sales and percent of sales (tenths of a percent, target too). Send day or week. No pay per person. Every answer is audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_labor_get`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `day` | string | no | One day, YYYY-MM-DD. Send this or week. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `week` | string | no | Any day of the week (Monday to Sunday) wanted, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch. Needed when the shop has more than 20 branches. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/labor" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `swaps.list`

**GET /swaps** - Shift swap requests, open ones first, then newest (at most 500, then truncated: true): who asks whom, the shifts on both sides and the status (AWAITING_PEER, PENDING, APPROVED, REJECTED, CANCELLED). Reasons are never returned to API keys. · scope: `hr.requests.read` · read · MCP tool: `hr_swaps_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("AWAITING_PEER", "PENDING", "APPROVED", "REJECTED", "CANCELLED") | no | Only this status. Default all. |
| `unitId` | string | no | Only swaps of a shift of this branch. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/swaps" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leaves.coverage`

**GET /leaves/{leaveId}/coverage** - Effect of one leave request on the published roster: each shift the employee would miss, how many others work it, how many colleagues of the branch are free (candidateCount) and the first 5 of them, fewest minutes that week first. Never the leave type or reason. Works for a former employee's leave too. Needs hr.roster.read as well. incomplete: true means the list may miss something. The viewer's own leave answers 404. · scope: `hr.leave.read` · read · MCP tool: `hr_leaves_coverage`

Path parameters: `leaveId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/leaves/leave_123/coverage" \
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
curl -sS -X GET "$LEKHA_URL/api/v1/hr/ot-requests" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `requests.list`

**GET /requests** - The approval inbox: every request waiting for a decision, oldest first, with counts per type, its details and its effect. Keys see OT, SWAP and CORRECTION, LEAVE with hr.leave.read, and ADJUSTMENT (money) and CERT with hr.payrun.read (such answers are audited). blocker says why the viewer cannot decide it (CHAIN, FILED_BY_YOU, NO_RIGHT); only = APPROVED or REJECTED when the viewer may give just that answer, null = both (or none when blocker is set). The viewer's own requests are left out. Reasons and notes are never returned to API keys. Page with cursor = nextCursor; partialTypes lists types with over 500 waiting. · scope: `hr.requests.read` · read · report rate (30/min) · MCP tool: `hr_requests_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `type` | enum("LEAVE", "OT", "SWAP", "CORRECTION", "ADJUSTMENT", "CERT") | no | Only this type. For an API key counts still cover every type of its scopes; for a person asking for a type without money the money types are left out of counts. |
| `unitId` | string | no | Only this branch. · pattern `^[\w.-]{1,64}$` |
| `minAgeDays` | integer | no | Only requests waiting at least this many days. · min 0 · max 365 |
| `limit` | integer | no | Requests per page, 1 to 50. Default 50 (10 for tools). · min 1 · max 50 |
| `cursor` | string | no | nextCursor of the previous page. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/requests" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `settings.get`

**GET /settings** - HR settings of the shop: normal minutes per day, clock-in window and clock sites (whether a position is set, never the coordinates), attendance and overtime rules, late and absence deduction rule, labour cost target, LINE messages to staff (lineNotify) and the employee lifecycle rules. A part the viewer cannot see on the settings screen is null. Shifts, leave types and holidays have their own operations; payroll, bank and filing settings are not included. · scope: `hr.settings.read` · read · MCP tool: `hr_settings_get`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `holidays.list`

**GET /holidays** - Holidays of one calendar year (Gregorian, default this year) by date: name, kind, whether the shop stays open, and the branch (unitId null = whole shop). · scope: `hr.employee.read` · read · MCP tool: `hr_holidays_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `year` | integer | no | Calendar year, e.g. 2026. Default this year. · min 2000 · max 2600 |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/holidays" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `law.get`

**GET /law** - The statutory tables payroll uses, kept by Lekha for every shop: social security, income tax brackets, tax deductions, overtime and minimum wage, with effective date, status and which row is in force today. Rates are basis points, amounts satang. pendingSignOff: true means a needed table has no approved row yet. · scope: `hr.settings.read` · read · MCP tool: `hr_law_get`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/law" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `leavePresets.list`

**GET /leave-policies/presets** - Leave types set by Thai labour law that the shop can add: suggested name and values, the section of the Act, and existingPolicyId when the shop already has one. supported=false cannot be added yet. · scope: `hr.settings.read` · read · MCP tool: `hr_leave_presets_list`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/leave-policies/presets" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `lifecycleBoards.list`

**GET /settings/lifecycle/boards** - Active task boards that the lifecycle rules can create cards on (id and name): boards of every task-board system of the shop, like the settings screen, not only of one system. Use id as kanban.boardId. · scope: `hr.settings.read` · read · MCP tool: `hr_lifecycle_boards_list`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/settings/lifecycle/boards" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `apiKeys.list`

**GET /api-keys** - API keys of this HR system, newest first: name, permission bundle (custom = not one of the bundles), whether it can reach pay data, dates, last use and status (ACTIVE, EXPIRED, REVOKED). The key itself or any part of it is never returned. Keys are created on screen by the shop owner only. truncated: true at 200 keys. · scope: `hr.settings.read` · read · MCP tool: `hr_api_keys_list`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/api-keys" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payrollRuns.list`

**GET /payroll/runs** - Payroll runs, newest period first: period, pay date, status (DRAFT, APPROVED, PAID, REVERSED), people in the run (payroll reads keep people who left since: it is the pay record) and totals in satang. A viewer limited to branches gets the sums of their own home-branch employees and excludedHeadcount. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_payroll_runs_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | no | Payroll period, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `status` | enum("DRAFT", "APPROVED", "PAID", "REVERSED") | no | Only this status. Default all. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/runs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payrollRuns.get`

**GET /payroll/runs/{runId}** - One payroll run as the run screen shows it: totals (satang), how many people are ready or need review and why (reviewCodes), which branches confirmed their hours (branches, first page only; confirmedAt stays when hours are pulled again and is cleared when the run is recalculated), and one summary row per employee ordered by employeeId, including people who left since. totals, otSatang, ready and reviewCounts always cover the whole run; with needsReview or unitId, matchedTotals holds the sums of the matching employees. A viewer limited to branches sees home-branch employees only, with their sums and excludedHeadcount. payAccounts (approved runs, all-branch viewers) are the accounts the run can be paid from. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_payroll_runs_get`

Path parameters: `runId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `needsReview` | enum("true", "false") | no | true = only people who need review, false = only the others. |
| `unitId` | string | no | Only employees whose home branch is this unit. · pattern `^[\w.-]{1,64}$` |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/runs/run_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payrollRuns.employee`

**GET /payroll/runs/{runId}/employees/{employeeId}** - How one employee's pay in one run was built, drafts included: every earning and deduction with its day, minutes and amount (satang), social security, tax, net, warnings and what needs review. requestedSatang is what was asked for when a legal cap cut a deduction. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_payroll_runs_employee_get`

Path parameters: `runId`, `employeeId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/runs/run_123/employees/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payrollRuns.leftOut`

**GET /payroll/left-out** - Employees who have a salary set but do not belong in the run of a period, and why: ENDED_BEFORE, STARTS_AFTER or REMOVED_NO_END_DATE. Computed now, also before the run exists. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_payroll_left_out_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | Payroll period, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/left-out?period=2026-11" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `salaryProfiles.list`

**GET /payroll/salary-profiles** - Salary set for each working employee, ordered by employeeId: pay type, base salary or daily / hourly rate, own overtime rate (satang), social security on or off, spouse and children allowances, and whether a tax id is on file (never the number). withoutProfile counts working employees with no salary set; send missing=true to list them. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_salary_profiles_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |
| `missing` | enum("true", "false") | no | true = list the working employees without a salary set instead. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/salary-profiles" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payAdjustments.list`

**GET /payroll/adjustments** - Additions and deductions of pay (overtime, commission, bonus, allowance, deduction, advance, refund), newest first: period, amount in satang (always positive; the kind gives the sign), status, the run it is in and where it came from, plus totals per kind and status over the whole filter. stranded=true lists instead approved or waiting items whose period already has a run, so they will not be paid unless moved to a later period. Notes are never returned (noteOnFile tells that one exists). truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_pay_adjustments_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | no | Payroll period, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |
| `status` | enum("PENDING", "APPROVED", "REJECTED") | no | Only this status. Default all. |
| `kind` | enum("OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE", "REFUND") | no | Only this kind. Default all. |
| `stranded` | enum("true", "false") | no | true = only items left behind by a run that already exists. Send it alone or with employeeId. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/adjustments" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payrollSettings.get`

**GET /payroll/settings** - Payroll settings: calculation engine (1 or 2), legal caps of deductions in basis points (1000 = 10%), the accounting link (NONE, ONE, MANY, INACTIVE, MISSING, OFF) with linkedBookName and, only for the shop owner or someone who sees the pay of every branch, the books that can be linked and the shop accounts salaries can be paid from (id, name with any number of 4 digits or more hidden, type). Late and absence deduction rules are in settings.get. Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_payroll_settings_get`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stockCharges.list`

**GET /payroll/stock-charges** - Charges to employees for stock taken or damaged, newest first: item, quantity, amount (satang), period, status (PENDING, APPROVED, PAID, REJECTED, WITHDRAWN, CANCELLING, CANCELLED, REFUND_OWED, REPAID, REMOVED), refund owed, and warnings: overCap = more than 10% of the monthly salary, overPeriodCap = all deductions of the period above 20%. attention=true lists instead what needs a person: STUCK, ENDED_PENDING, ENDED_UNBOUNDABLE. Typed descriptions and the consent document reference are never returned. capped: true means older charges exist that this list cannot reach; send employeeId. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_stock_charges_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |
| `period` | string | no | Payroll period, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `attention` | enum("true", "false") | no | true = only charges that need a person to look at them. Send it alone. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/stock-charges" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `workEntries.preview`

**GET /payroll/work-entries** - Work hours of a payroll period as payroll will read them, one row per employee: state MISSING (never pulled), OUTDATED (attendance changed since), REVIEW, CURRENT or FROZEN (payroll approved), days to review, days by kind and minutes by kind. A kind that is not listed is 0. state and stateCounts cover every employee of the viewer's branches. Minutes only, no money. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_payroll_work_entries_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | Payroll period, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `unitId` | string | no | Only employees whose home branch is this unit. · pattern `^[\w.-]{1,64}$` |
| `state` | enum("MISSING", "OUTDATED", "REVIEW", "CURRENT", "FROZEN") | no | Only employees in this state. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/work-entries?period=2026-11" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendanceDeductions.list`

**GET /payroll/attendance-deductions** - Late and absence deductions of a month by the shop's rule, one row per employee: minutes late and absent that count, days, amount due now (satang) next to what is already waiting or approved as pay adjustments (adjustmentIds). problem tells why a person cannot be computed or must be computed again (for example MISSING, OUTDATED, REVIEW, NO_BASE, RUN_STALE). recalculateIds are approved adjustments that no longer match. enabled: false means the rule is off. A person without pay access sees minutes only. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_attendance_deductions_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `period` | string | yes | Month worked, YYYY-MM. · pattern `^\d{4}-\d{2}$` |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/attendance-deductions?period=2026-11" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `attendanceDeductions.get`

**GET /payroll/attendance-deductions/{adjustmentId}** - Day by day detail of one late or absence deduction: rule (LATE_RULE or ABSENT_RULE), month worked, amount due by the rule and the amount of the adjustment (satang), and minutes and amount per day. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_attendance_deductions_get`

Path parameters: `adjustmentId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/attendance-deductions/adjustment_123" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `bankFiles.list`

**GET /payroll/runs/{runId}/bank-files** - Bank transfer files already generated for one payroll run, newest first: bank format, when made, number of payments, total (satang), people left out, downloads, and status AVAILABLE or EXPIRED. No account numbers and no file content. An empty list means none was made. capped: true means the run has 50 or more and older ones are not shown. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_bank_files_list`

Path parameters: `runId` (required).

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/runs/run_123/bank-files" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `filings.list`

**GET /payroll/filings** - Statutory filing files already generated, newest first: kind PND1 (monthly withholding tax), PND1A (yearly) or SSO110 (social security), period, number of people, totals (satang), people left out, and status AVAILABLE or EXPIRED. A generated file does not mean it was submitted to the authority. No row for a kind and period means no file was made. No names or ids of people. capped: true means older files are not shown; send kind or period. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_filings_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("PND1", "PND1A", "SSO110") | no | Only this form. Default all. |
| `period` | string | no | YYYY-MM for PND1 and SSO110, YYYY for PND1A. · pattern `^\d{4}(-(0[1-9]/1[0-2]))?$` |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/filings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `taxCerts.summary`

**GET /payroll/tax-certs/summary** - Withholding tax certificates (50 Tawi) of a tax year in numbers: valid, voided and outdated (the pay changed after issue), and employees with income, certified, not certified, leavers not certified yet and with a run that is not paid yet. No names or document numbers. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_tax_certs_summary`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxYear` | integer | yes | Tax year (Gregorian), e.g. 2026. · min 2000 · max 2400 |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/tax-certs/summary?taxYear=2026" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `salaryCerts.list`

**GET /payroll/salary-certs** - Salary certificates and requests for them, newest first: employee, purpose (GENERAL, BANK, VISA, RENTAL, OTHER), status (REQUESTED, ISSUED, REJECTED, CANCELLED, FULFILLED), document number, dates, voided, and sourceRunWithdrawn = the payroll run it was based on was reversed later. No salary amount. Requests the employee cancelled show only with status=CANCELLED. capped: true means older ones are not shown; send status. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_salary_certs_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `status` | enum("REQUESTED", "ISSUED", "REJECTED", "CANCELLED", "FULFILLED") | no | Only this status. |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/salary-certs" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `openingYtd.list`

**GET /payroll/opening-ytd** - Income, tax and social security an employee already had in a tax year before the shop started payroll in Lekha, one row per employee: state SET, MISSING (must be entered, or tax is computed wrong) or NOT_NEEDED, figures (satang), last pay day covered and months, revision, and locked = a tax certificate of that year exists. counts covers all employees of the year unless capped: true, which means the shop has more than 500 employees in that year: the list, counts and state filter then cover only the first 500 (by employee code), and employeeId of anybody else answers 422. truncated: true means more rows follow: call again with cursor = nextCursor. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_opening_ytd_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxYear` | integer | yes | Tax year (Gregorian), e.g. 2026. · min 2000 · max 2400 |
| `state` | enum("SET", "MISSING", "NOT_NEEDED") | no | Only this state. Default all. |
| `employeeId` | string | no | Only this employee. · pattern `^[\w.-]{1,64}$` |
| `limit` | integer | no | Rows per page, 1 to 200. Default 50. Tools may return fewer to fit the answer size. · min 1 · max 200 |
| `cursor` | string | no | nextCursor of the previous page, with the same filters. · pattern `^[\w-]+$` |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/opening-ytd?taxYear=2026" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `payAdjustments.giveBackPeriod`

**GET /payroll/adjustments/{adjustmentId}/give-back-period** - The first period in which a deduction already taken in a run can be given back (first period after the employee's latest run that has no run yet). period null = it cannot be given back through payroll (not in a run, or the employee has left). Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_pay_adjustments_give_back_period`

Path parameters: `adjustmentId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/adjustments/adjustment_123/give-back-period" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `stockCharges.mine`

**GET /payroll/stock-charges/mine** - Stock charges the asking person filed that still wait for approval (they can take these back). No amounts. It is about a person, so API keys get 403 person_required; keys use the stock charge list. Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_stock_charges_mine`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/stock-charges/mine" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `bankSettings.get`

**GET /payroll/bank-settings** - Settings of the salary transfer file: whether the shop's payer account is set (no account number), which bank formats are enabled, and the column presets with their ids. Audited. · scope: `hr.payrun.read` · read · MCP tool: `hr_bank_settings_get`

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/bank-settings" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `taxCerts.list`

**GET /payroll/tax-certs** - 50 Tawi certificates of one tax year, one row each: certId, employeeId, kind (ANNUAL, LEAVER), status (VALID, VOIDED), outdated = the pay figures changed after it was issued, issued and voided dates. No amounts, names or id numbers. truncated: true means there are more rows than returned; send employeeId or status. Audited. · scope: `hr.payrun.read` · read · report rate (30/min) · MCP tool: `hr_tax_certs_list`

| Query | Type | Required | Rules |
| --- | --- | --- | --- |
| `taxYear` | integer | yes | Tax year (Gregorian), e.g. 2026. · min 2000 · max 2400 |
| `employeeId` | string | no | Only this employee. · pattern `^[A-Za-z0-9_-]{1,64}$` |
| `status` | enum("VALID", "VOIDED") | no | Only this status. Default all. |
| `limit` | integer | no | Default 100, max 500. · min 1 · max 500 |

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/tax-certs?taxYear=2026" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `bankFiles.download`

**GET /payroll/bank-files/{fileId}/content** - Download a bank transfer file already made (fileId from bankFiles.list). 409 with hint code=EXPIRED after 7 days, code=CHANGED when the run or a bank account changed since, code=STATUS when the run was reversed, code=FORMAT_OFF when the owner turned the format off: make a new file. This does not mark the run paid as { filename, contentType, contentBase64, sha256, bytes, latest (false = a newer file of the same payroll run exists: do not send both to the bank) }. sha256 checks this transfer only (a PDF is drawn again each time, so its sha256 differs between downloads). The content is personal data (names with bank accounts, national ids or pay): store it safely. Files over 3 MB answer 422. Every download is audited and counted like the button on the screen. · scope: `hr.files.read` · read · report rate (30/min)

Path parameters: `fileId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/bank-files/file_123/content" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `filings.download`

**GET /payroll/filings/{fileId}/content** - Download a statutory filing file already made: PND1, PND1A or SSO110 (fileId from filings.list). 409 with hint code=EXPIRED after 7 days, code=CHANGED when the figures or details changed since: make a new file as { filename, contentType, contentBase64, sha256, bytes, latest (false = a newer file of the same form and period exists) }. sha256 checks this transfer only (a PDF is drawn again each time, so its sha256 differs between downloads). The content is personal data (names with bank accounts, national ids or pay): store it safely. Files over 3 MB answer 422. Every download is audited and counted like the button on the screen. · scope: `hr.files.read` · read · report rate (30/min)

Path parameters: `fileId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/filings/file_123/content" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `taxCerts.download`

**GET /payroll/tax-certs/{certId}/pdf** - Download the PDF of an issued 50 Tawi certificate (certId from taxCerts.list). A voided certificate answers 409 with hint code=VOIDED as { filename, contentType, contentBase64, sha256, bytes, outdated (true = the pay figures of that year changed after it was issued: void it and issue a new one) }. sha256 checks this transfer only (a PDF is drawn again each time, so its sha256 differs between downloads). The content is personal data (names with bank accounts, national ids or pay): store it safely. Files over 3 MB answer 422. Every download is audited and counted like the button on the screen. · scope: `hr.files.read` · read · report rate (30/min)

Path parameters: `certId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/tax-certs/cert_123/pdf" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

#### `salaryCerts.download`

**GET /payroll/salary-certs/{certId}/pdf** - Download the PDF of an issued salary certificate (certId from salaryCerts.list). A voided certificate answers 409 with hint code=VOIDED as { filename, contentType, contentBase64, sha256, bytes, latest (false = a newer certificate for the same purpose exists), outdated (true = the payroll run it was based on was reversed) }. sha256 checks this transfer only (a PDF is drawn again each time, so its sha256 differs between downloads). The content is personal data (names with bank accounts, national ids or pay): store it safely. Files over 3 MB answer 422. Every download is audited and counted like the button on the screen. · scope: `hr.files.read` · read · report rate (30/min)

Path parameters: `certId` (required).

No query parameters.

```bash
curl -sS -X GET "$LEKHA_URL/api/v1/hr/payroll/salary-certs/cert_123/pdf" \
  -H "Authorization: Bearer $SHARK_API_KEY"
```

### Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name. Some rows and fields still need a person: 403 `human_confirmation_required`. 26 of the 83 operations.

#### `leaves.create`

**POST /leaves** - File a leave request for an employee. It is created PENDING (the answer carries the stored status) and goes through the shop's normal approval; nothing is approved here. Needs hr.leave.request and hr.leave.decide (the app's rule for filing on someone's behalf). No reason field: medical details stay out of the API. Requires Idempotency-Key and Content-Type: application/json (415 otherwise). · scope: `hr.leave.request` · write · MCP tool: `hr_leaves_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id (from GET /employees). · pattern `^[\w.-]{1,64}$` |
| `policyId` | string | no | Leave type id (from GET /leave-policies). Send policyId or type. · pattern `^[\w.-]{1,64}$` |
| `type` | enum("SICK", "PERSONAL", "VACATION", "OTHER") | no | Leave category when no policyId is sent: SICK, PERSONAL, VACATION or OTHER. |
| `fromDate` | string | yes | First day of leave, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `toDate` | string | yes | Last day of leave, YYYY-MM-DD. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `halfDay` | enum("AM", "PM") | no | Half day (one day only, when the leave type allows it). |
| `hours` | integer | no | Hours (1 to 7, one day only, when the leave type allows it). · min 1 · max 7 |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/leaves" \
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
| `breakMin` | integer | no | Break in minutes. · min 0 · max 720 |
| `graceMin` | integer | no | Minutes after the start that do not count as late. Default 15 on a new shift. · min 0 · max 240 |
| `crossesMidnight` | boolean | no | Leave out to derive it from the times (end before start). |
| `code` | string or null | no | Short code shown on the roster, at most 20 characters. |
| `colour` | string or null | no | Theme colour key shift-1 to shift-12. |
| `sortOrder` | integer | no | Position in lists, lowest first. · min -9999 · max 9999 |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/shifts" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning","startMin":480,"endMin":1020}'
```

#### `shifts.update`

**PATCH /shifts/{shiftId}** - Change how a shift is shown: name, short code, colour, position. Only the fields sent change. Times, break and late grace change pay, so they are a separate operation that a person must confirm. A shift cannot be moved to another branch. · scope: `hr.settings.write` · write · MCP tool: `hr_shifts_update`

Path parameters: `shiftId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | - |
| `code` | string or null | no | Short code shown on the roster, at most 20 characters. |
| `colour` | string or null | no | Theme colour key shift-1 to shift-12. |
| `sortOrder` | integer | no | Position in lists, lowest first. · min -9999 · max 9999 |

```bash
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/shifts/shift_123" \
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
curl -sS -X POST "$LEKHA_URL/api/v1/hr/shifts/shift_123/archive" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `leavePolicies.addPreset`

**POST /leave-policies/presets** - Add one leave type set by Thai labour law to the whole shop (key from GET /leave-policies/presets). Values left out use the preset. Sending quotaDays, paid or minServiceDays with an API key answers 403 human_confirmation_required (they decide which leave days are paid). Already present answers 409 duplicate. · scope: `hr.settings.write` · write · MCP tool: `hr_leave_policies_add_preset`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `key` | enum("sick", "personal", "annual", "maternityPaid", "maternityUnpaid", "paternity", "military", "unpaid", "childcare") | yes | Preset key. |
| `name` | string | no | Default: the suggested Thai name. Keep its key word, the app recognises the type by it. |
| `quotaDays` | number or null | no | Days per leave year in half days, null = no limit. |
| `paid` | boolean | no | true = paid leave. |
| `minServiceDays` | integer | no | Days employed before the leave can be used. · min 0 · max 3650 |
| `attachmentAfterDays` | integer or null | no | A document is required from this many days, null = never. |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/leave-policies/presets" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"key":"sick"}'
```

#### `clockSites.put`

**PATCH /settings/clock-sites/{unitId}** - Set the mobile clock-in point of one branch, or of the whole shop (unitId = all). Only the fields sent change. Switching mobile clock-in on for the first time answers 403 human_confirmation_required: a person must tick the staff privacy notice in the app. The same answer is given to an API key that stops requiring the location, widens the radius, accepts a weaker accuracy or changes a location already set; propose those with the MCP tool. Stored coordinates are never returned, only locationSet. · scope: `hr.settings.write` · write · MCP tool: `hr_clock_sites_update`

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
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/settings/clock-sites/unit_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"mobileEnabled":true}'
```

#### `attendanceAlerts.put`

**PATCH /settings/attendance/alerts** - Set the shop-wide not-clocked-in alerts: after how many minutes, and whether the managers and the employee are alerted. Only the fields sent change. Does not change how a day is judged or paid. · scope: `hr.settings.write` · write · MCP tool: `hr_attendance_alerts_update`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `notInAlertMin` | integer | no | min 0 · max 240 |
| `alertsOn` | boolean | no | Alert the managers. |
| `alertEmployee` | boolean | no | Alert the employee too. |

```bash
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/settings/attendance/alerts" \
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
curl -sS -X PUT "$LEKHA_URL/api/v1/hr/settings/labor" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"targetTenths":280,"splhSatang":65000,"minStaff":1}'
```

#### `lifecyclePolicy.put`

**PATCH /settings/lifecycle** - Set the shop-wide employee lifecycle rules: reminder days, task-board cards, what happens to the PIN and the Lekha account when employment ends, and the joining and leaving checklists. Only the fields sent change; a checklist sent replaces the whole checklist. Only the shop owner can switch the two automatic revocations off, and an API key cannot do it directly (403 human_confirmation_required; propose it with the MCP tool). · scope: `hr.settings.write` · write · MCP tool: `hr_lifecycle_policy_update`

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
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/settings/lifecycle" \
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
curl -sS -X PUT "$LEKHA_URL/api/v1/hr/settings/line" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"enabled":true,"events":{"ROSTER":true,"LEAVE":true,"OT":true,"SWAP":true,"SLIP":true},"mode":"IMMEDIATE","digestAt":"17:30","monthlyCap":200,"unitId":"unit_123"}'
```

#### `roster.generate`

**POST /roster/generate** - Fill the roster from each employee's weekly schedule for a date range (at most 31 days). Days that already have an entry, closed holidays, past days and days with no matching shift are skipped and counted in skippedBy. New entries are unpublished: staff see them only after the roster is published. entryIds lists the entries created (at most 2,000, else entryIdsTruncated: true), so they can be moved or deleted again. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_generate`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `from` | string | yes | First day, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `to` | string | yes | Last day, at most 31 days from the first. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch (id from units.list). Default: every branch the actor manages. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/roster/generate" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"from":"2026-12-01","to":"2026-12-07"}'
```

#### `roster.copyWeek`

**POST /roster/copy-week** - Copy one week of the roster (Monday to Sunday) into another week. Days that already have an entry, past days, closed holidays, ended employees and archived shifts are skipped and counted in skippedBy. The copies are unpublished. warnings lists copies on a holiday or an approved leave (leaveChecked: false = this key cannot read leave, so leave is not mentioned). entryIds lists the entries created (at most 2,000). · scope: `hr.roster.write` · write · MCP tool: `hr_roster_copy_week`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `fromWeek` | string | yes | Any day of the week to copy from (Monday to Sunday weeks). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `toWeek` | string | yes | Any day of the week to copy into. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `unitId` | string | no | Only this branch (id from units.list). Default: every branch the actor manages. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/roster/copy-week" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"fromWeek":"example-fromWeek","toWeek":"example-toWeek"}'
```

#### `rosterEntries.create`

**POST /roster/entries** - Add one shift for one employee on one day. The entry is unpublished until the roster is published. Working-hour rules only warn (warnings), they do not block. The same shift twice on one day is refused. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id. · pattern `^[\w.-]{1,64}$` |
| `date` | string | yes | Work day, YYYY-MM-DD (Asia/Bangkok), today or later. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `shiftId` | string | yes | Shift id (from shifts.list): a shop-wide shift or one of the employee's branch on that day. · pattern `^[\w.-]{1,64}$` |
| `startMin` | integer | no | Own start time in minutes after midnight. Send with endMin; default: the shift's times. · min 0 · max 1440 |
| `endMin` | integer | no | Own end time in minutes after midnight. Smaller than startMin means the next day. · min 0 · max 1440 |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/roster/entries" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","date":"2026-12-31","shiftId":"example-shiftId"}'
```

#### `rosterEntries.update`

**PATCH /roster/entries/{entryId}** - Move a roster entry to another day or employee, or change its shift. Send at least one field. Open swap requests on it are cancelled and clock rows bound to it are released. Past entries cannot be moved. An entry that was never published stays a draft. An entry that was already published (liveNow: true in the answer) changes for the employee and for attendance judgement at once, without a notification, so an API key gets 403 human_confirmation_required and must propose it with the tool. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_update`

Path parameters: `entryId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | no | Give the shift to this employee. · pattern `^[\w.-]{1,64}$` |
| `date` | string | no | Move to this day, YYYY-MM-DD, today or later. · pattern `^\d{4}-\d{2}-\d{2}$` |
| `shiftId` | string | no | Change to another shift: its times replace the entry's times. The shift the entry already has changes nothing (own times stay). · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/roster/entries/entry_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123"}'
```

#### `rosterEntries.delete`

**DELETE /roster/entries/{entryId}** - Remove one roster entry (today or later). A published entry disappears from the employee's roster at once, without a notification. Open swap requests on it are cancelled. Removing a published entry changes attendance judgement at once, so an API key can remove only an entry that was never published; otherwise 403 human_confirmation_required (propose it with the tool). Send Content-Type: application/json with an empty body {}. · scope: `hr.roster.write` · write · MCP tool: `hr_roster_entries_delete`

Path parameters: `entryId` (required).

No body fields.

```bash
curl -sS -X DELETE "$LEKHA_URL/api/v1/hr/roster/entries/entry_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `corrections.cancel`

**POST /corrections/{correctionId}/cancel** - Cancel a time correction that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. An API key acts as the shop owner who issued it, and corrections the owner confirms are applied at once, so for a key this only covers a correction someone else filed for the owner. · scope: `hr.time.write` · write · MCP tool: `hr_corrections_cancel`

Path parameters: `correctionId` (required).

No body fields.

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/corrections/correction_123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `otRequests.create`

**POST /ot-requests** - File an overtime request for an employee. It is always created PENDING and pays nothing until someone approves it. end not later than start means the next day. The shop's own limits apply (how late after the work, how far ahead, 15 minutes to 16 hours). warnWeek true = more than 36 hours of overtime that week. A key files as the shop owner who issued it. · scope: `hr.time.write` · write · MCP tool: `hr_ot_requests_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `employeeId` | string | yes | Employee id. · pattern `^[\w.-]{1,64}$` |
| `date` | string | yes | Day the overtime starts, YYYY-MM-DD (Asia/Bangkok). · pattern `^\d{4}-\d{2}-\d{2}$` |
| `start` | string | yes | Start time HH:mm (Asia/Bangkok). · pattern `^([01]\d/2[0-3]):[0-5]\d$` |
| `end` | string | yes | End time HH:mm. Not later than start = the next day. · pattern `^([01]\d/2[0-3]):[0-5]\d$` |
| `requestNote` | string | no | Why (optional, at most 200 characters). Stored for the approver; never returned by the API. |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/ot-requests" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"employeeId":"emp_123","date":"2026-12-31","start":"example-start","end":"example-end"}'
```

#### `otRequests.cancel`

**POST /ot-requests/{otRequestId}/cancel** - Cancel an overtime request that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. A key acts as the shop owner who issued it, so it can cancel what it filed itself. · scope: `hr.time.write` · write · MCP tool: `hr_ot_requests_cancel`

Path parameters: `otRequestId` (required).

No body fields.

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/ot-requests/otRequest_123/cancel" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `leaves.cancel`

**POST /leaves/{leaveId}/cancel** - Cancel a leave request that is still PENDING, together with its approval request. Only a party to the leave can: the employee it belongs to, or the person who filed it for them; anything else answers 404. When the employee has an own Lekha account and the leave waits in an approval chain, only that employee can cancel it (403 for the filer). A decided leave cannot be cancelled here (409). A key acts as the shop owner who issued it; the owner's own approved leave can be cancelled until the day it starts. A key can do this directly only for a PENDING leave that starts after today; for an approved leave, or one that has started, the days become working days again (absence, pay), so it answers 403 human_confirmation_required: propose it with the tool. · scope: `hr.time.write` · write · MCP tool: `hr_leaves_cancel`

Path parameters: `leaveId` (required).

No body fields.

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/leaves/leave_123/cancel" \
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
curl -sS -X POST "$LEKHA_URL/api/v1/hr/employees/employee_123/checklists" \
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
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/checklist-tasks/task_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"done":true}'
```

#### `employees.create`

**POST /employees** - Register a new employee (name, position, home branch). The employee starts as ACTIVE without a PIN, app account, schedule or salary. Use PATCH /employees/{employeeId} for the other fields. Contact, identity and bank details are not accepted through the API. · scope: `hr.employee.write` · write · MCP tool: `hr_employees_create`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | Full name. |
| `position` | string | no | Job title. |
| `unitId` | string | no | Home branch (from GET /units). Leave it out only when the branch is not decided yet. · pattern `^[\w.-]{1,64}$` |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/employees" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning"}'
```

#### `employees.update`

**PATCH /employees/{employeeId}** - Change the basic record of an employee: only the fields sent are changed, null clears a field. employmentStatus sets PROBATION or ACTIVE; passing probation has its own operation and ending employment is proposed with the tool hr_employees_offboard. A former employee needs employmentStatus here before the tool hr_employees_restore. Contact, identity, address and bank details are not accepted (422). startDate, unitId and name can change pay of an open period or the payee of the bank file, and PROBATION for a working employee changes their status: an API key gets 403 human_confirmation_required for these (nothing is written) and must propose them with the tool; the other fields are direct. · scope: `hr.employee.write` · write · MCP tool: `hr_employees_update`

Path parameters: `employeeId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | no | Full name. |
| `nickname` | string or null | no | Nickname. |
| `code` | string or null | no | Employee code of the shop. |
| `position` | string or null | no | Job title. |
| `department` | string or null | no | Department. |
| `employmentType` | enum("FULL_TIME", "PART_TIME", "CONTRACT", "DAILY", "PROBATION") or null | no | Kind of employment. |
| `startDate` | string or null | no | First working day, YYYY-MM-DD. Needs a person to confirm. |
| `probationEndAt` | string or null | no | Day the probation is due, YYYY-MM-DD. |
| `contractEndAt` | string or null | no | Last day of a fixed-term contract, YYYY-MM-DD. Shifts and leave after it are refused. |
| `unitId` | string or null | no | Home branch (from GET /units). null = not decided. Needs a person to confirm. |
| `employmentStatus` | enum("PROBATION", "ACTIVE") | no | PROBATION or ACTIVE. |

```bash
curl -sS -X PATCH "$LEKHA_URL/api/v1/hr/employees/employee_123" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"name":"Morning"}'
```

#### `lineLink.delete`

**DELETE /employees/{employeeId}/line** - End the LINE link of an employee: staff messages stop reaching that LINE account. Only the employee can link again, from their own app. unlinked: false means there was no active link. · scope: `hr.employee.write` · write · MCP tool: `hr_line_link_delete`

Path parameters: `employeeId` (required).

No body fields.

```bash
curl -sS -X DELETE "$LEKHA_URL/api/v1/hr/employees/employee_123/line" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `employees.confirmProbation`

**POST /employees/{employeeId}/probation/confirm** - Pass the probation of an employee: PROBATION becomes ACTIVE. Refused when the employee is not on probation and for the acting person's own record (the shop owner may pass their own). Failing probation is ending the employment (tool hr_employees_offboard, reasonCode PROBATION_FAILED). · scope: `hr.employee.write` · write · MCP tool: `hr_employees_confirm_probation`

Path parameters: `employeeId` (required).

No body fields.

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/employees/employee_123/probation/confirm" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{}'
```

#### `notes.create`

**POST /employees/{employeeId}/notes** - Add an HR note, warning or performance review to an employee's file. Entries can never be changed or deleted. A WRITTEN_WARNING is always visible to the employee; warnings and reviews are visible unless visibleToEmployee is false; a NOTE is private unless it is true. The text is never returned. Refused for the acting person's own record. An API key can write directly only a NOTE the employee does not see; every warning, review or visible note answers 403 human_confirmation_required and must be proposed with the tool: the person who reads the full text on the card and confirms is its author. Through the tool the text may have at most 1,000 characters. · scope: `hr.employee.write` · write · MCP tool: `hr_notes_create`

Path parameters: `employeeId` (required).

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `kind` | enum("NOTE", "VERBAL_WARNING", "WRITTEN_WARNING", "REVIEW") | yes | Kind of entry. |
| `title` | string | yes | Heading, up to 120 characters. |
| `body` | string | yes | Text, up to 4,000 characters. |
| `periodLabel` | string | no | Quarter such as 2026-Q4. Required for REVIEW, not allowed otherwise. · pattern `^\d{4}-Q[1-4]$` |
| `score` | integer | no | 1 to 5, REVIEW only. · min 1 · max 5 |
| `visibleToEmployee` | boolean | no | Whether the employee sees it. false is refused for WRITTEN_WARNING. |

```bash
curl -sS -X POST "$LEKHA_URL/api/v1/hr/employees/employee_123/notes" \
  -H "Authorization: Bearer $SHARK_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  -d '{"kind":"NOTE","title":"example-title","body":"example-body"}'
```

### Tool-only operations (not callable over REST)

These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).

| Tool | Operation id | Scope | Confirmation | What it does |
| --- | --- | --- | --- | --- |
| `hr_shifts_set_times` | `shifts.setTimes` | `hr.settings.write` | two steps | Change the times, break or late grace of a shift. Only the fields sent change. Roster entries already planned keep the times and break they were planned with; new and copied entries use the new ones. The late grace is read live: days already closed under this shift, in months whose payroll is not approved, no longer match and must be recomputed one by one, and the work hours pulled again, before that payroll can be approved. |
| `hr_leave_policies_create` | `leavePolicies.create` | `hr.settings.write` | two steps | Add a leave type. A person must confirm it: it decides which leave days are paid, and a type of one branch is used there before the shop-wide type of the same category. paid defaults to true and quotaDays to no limit. The answer carries legalWarnings when it is below the Thai labour law minimum (it is saved anyway, like on the screen). |
| `hr_leave_policies_update` | `leavePolicies.update` | `hr.settings.write` | two steps | Change a leave type. A person must confirm it: category, quota and eligibility decide which leave days are paid. Only the fields sent change. Whether it is paid is a separate operation, and a leave type cannot be moved to another branch. Refused with 409 state_conflict when the new quota would leave someone below zero or the leave year start is already in use. |
| `hr_leave_policies_set_paid` | `leavePolicies.setPaid` | `hr.settings.write` | two steps | Switch a leave type between paid and unpaid. Changes pay for leave in every month whose payroll is not approved yet. Refused when approved leave of this type falls in a month whose payroll is approved. |
| `hr_leave_policies_archive` | `leavePolicies.archive` | `hr.settings.write` | two steps | Stop using a leave type. A person must confirm it: later leave of that category falls to another type, or to none, and may be paid differently. Existing leave and balances stay. There is no way to switch it back on. Archiving twice changes nothing. |
| `hr_holidays_create` | `holidays.create` | `hr.settings.write` | two steps | Add a holiday for the whole shop or one branch. A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet. One holiday per day and branch: a second one answers 409 duplicate. |
| `hr_holidays_update` | `holidays.update` | `hr.settings.write` | two steps | Change a holiday (date, name, kind, open or closed, branch). A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet. Only the fields sent change. |
| `hr_holidays_delete` | `holidays.delete` | `hr.settings.write` | two steps | Delete a holiday. A person must confirm it: the day becomes a normal working day, also in the pay periods not approved yet, and its holiday pay is gone. Can be added again. |
| `hr_holidays_apply_preset` | `holidays.applyPreset` | `hr.settings.write` | two steps | Add the fixed-date Thai public holidays of one year to the whole shop, as closed days. A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet, past days of the year included. Days that already have a shop-wide holiday are skipped. Lunar, substitution and special holidays are not included; add them one by one. Years available: 2026, 2027. |
| `hr_clock_policy_update` | `clockPolicy.put` | `hr.settings.write` | two steps | Set the shop-wide clock-in window. A person must confirm it: it decides which shift a clock-in belongs to, so days already closed may have to be recomputed and the work hours of open pay periods change: how early staff may clock in before a shift and how long after it an open round closes by itself. Only the fields sent change. |
| `hr_attendance_policy_update` | `attendancePolicy.put` | `hr.settings.write` | two steps | Set the shop-wide rules that judge a day: absent after, early leave, overtime step. A person must confirm it: these figures feed the deductions of pay periods not approved yet, and days already closed whose result changes must be recomputed. Only the fields sent change. The alerts are a separate operation. |
| `hr_ot_policy_update` | `otPolicy.put` | `hr.settings.write` | two steps | Set the shop-wide overtime request rules: how late and how far ahead a request may be filed, and the step paid overtime minutes are rounded down to (changes overtime pay not settled yet). Only the fields sent change. |
| `hr_normal_minutes_update` | `normalMinutes.put` | `hr.settings.write` | two steps | Set the normal working minutes per day (60 to 720). It is the divisor of hourly pay: overtime, late and absence deductions of periods not approved yet change. Only the shop owner can confirm it. Work hours of open periods must be pulled again afterwards. |
| `hr_corrections_create` | `corrections.create` | `hr.time.write` | one step | File a time correction for an employee: ADD, CHANGE or VOID one punch. A person must confirm it, because worked time decides pay: an API key can only propose it with the MCP tool. When the shop owner confirms, the correction takes effect at once (status APPROVED), exactly as in the app; confirmed by a manager it stays PENDING for approval. Months with an approved payroll are refused. |
| `hr_employees_restore` | `employees.restore` | `hr.employee.write` | one step | Bring a former employee back to work. Set employmentStatus with PATCH /employees/{employeeId} first (409 while it is still ENDED). The status becomes ACTIVE; app access, leave and shifts removed when the employment ended do not come back. A person must always confirm, because it decides pay: with clearEndDate true (or no old end date) the employee is back in open pay runs; with clearEndDate false the old end date stays (endDateStillSet: true) and the employee can clock in but is left out of pay runs, attendance judgement, shifts and leave until it is cleared on screen. clockCodeCleared: true means the old clock-in code is used by somebody else now and must be set again on screen. |
| `hr_schedule_set` | `schedule.put` | `hr.employee.write` | two steps | Replace the fixed weekly schedule of a working employee. Send all 7 weekdays (0 = Sunday), so no day is dropped by accident: set: false leaves a day without a schedule, dayOff: true is a weekly day off, otherwise startMin and endMin are minutes after midnight. graceMin applies to the whole week. It works backwards: every day since the schedule was first set that has no published roster week is judged again with the new times (late, absent, day off, holiday work), closed days can turn STALE and block payroll approval until recomputed. So a person must always confirm; an API key can only propose it. The dated roster itself is not changed. |
| `hr_pin_clear` | `pin.clear` | `hr.employee.write` | two steps | Clear the clock-in code of a working employee. They cannot clock in or confirm themselves with it until a manager sets a new one on screen; it can never be read or set through the API. |
| `hr_employees_offboard` | `employees.offboard` | `hr.employee.write` | two steps | End the employment of a working employee (also the way to remove somebody from the staff list: reasonCode OTHER). Clears the clock-in code and the app access as the shop is set, cancels leave, shift swaps and shifts after the last day, ends the LINE link and starts the offboarding checklist. Pending overtime, time corrections, pay adjustments and stock charges are left as they are. How the last month is paid depends on the shop's payroll engine; the card says it. |
| `hr_api_keys_revoke` | `apiKeys.revoke` | `hr.settings.write` | two steps | Revoke an API key of this HR system. It stops working at once and cannot be turned on again. A key cannot propose its own revocation. |
| `hr_leaves_decide` | `leaves.decide` | `hr.time.decide` | one step | Approve or reject one PENDING leave request (same rules as the app: branch of the employee on the first leave day, leave balance, approved payroll months). It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). Approving a leave whose days have all become holidays cancels it (code=ZERO_DAYS_CANCELLED). |
| `hr_leaves_decide_batch` | `leaves.decideBatch` | `hr.time.decide` | two steps | Approve or reject up to 20 PENDING leave requests with one decision. Not atomic: each leave is decided on its own and results lists every item (ok, status, code, message). partial=true when only some succeeded; when none succeeded the call is an error. It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_leaves_revoke` | `leaves.revoke` | `hr.time.decide` | two steps | Withdraw the approval of an APPROVED leave: it becomes REJECTED and the leave days go back to the balance. Refused when the month's payroll is already approved (code=PAYROLL_APPROVED) or when the leave was approved by an approval chain (code=DECIDED_BY_CHAIN). It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. |
| `hr_corrections_decide` | `corrections.decide` | `hr.time.decide` | one step | Approve or reject one PENDING time correction. Approving writes the corrected punch and recomputes the affected attendance days; if it can no longer be applied (payroll month approved, punches changed) the request is cancelled and the answer is an error whose code ends in _CANCELLED. It can change pay, so a person must always confirm it in the app and that person is the decider: a correction of their own time, or one they filed, is refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_swaps_decide` | `swaps.decide` | `hr.time.decide` | one step | Approve or reject one shift swap that the co-worker has already accepted (status PENDING). Approving moves the shifts in the roster and returns roster rule warnings (rest time, weekly hours). If the roster changed meanwhile the request is cancelled and the answer is an error whose code ends in _CANCELLED. It can change pay, so a person must always confirm it in the app and that person is the decider: a swap in which they take part is refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_ot_requests_decide` | `otRequests.decide` | `hr.time.decide` | one step | Approve or reject one PENDING overtime request. Approved overtime turns into pay, so a person must always confirm it. The person who confirms is the decider: nobody decides their own overtime, and a non-owner cannot approve overtime they filed for someone else. settled=false means the pay is computed later, when that day's attendance is closed. |
| `hr_ot_requests_revoke` | `otRequests.revoke` | `hr.time.decide` | two steps | Cancel overtime that was already APPROVED. Unpaid overtime pay is withdrawn; when it is already in a payroll run, the difference is deducted in the next open month. A person must confirm in two steps; the reason is kept. Nobody can cancel their own overtime this way. |
| `hr_requests_decide_batch` | `requests.decideBatch` | `hr.time.decide` | two steps | The manager's request inbox: decide up to 20 waiting requests of mixed types (LEAVE, CORRECTION, SWAP) with one decision. Rejecting needs a reason (3 to 200 characters; kept in the audit log, never returned). Not atomic: results lists every item. Overtime, pay adjustments and salary certificates are not accepted here. It can change pay, so a person must always confirm it in the app and that person is the decider: their own requests, and time corrections they filed, are refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_roster_publish` | `roster.publish` | `hr.roster.write` | one step | Publish the draft shifts of a date range (at most 31 days; the app publishes one week, Monday to Sunday) for one branch or, without unitId, for every branch of the acting person. Everything unpublished in that range is published together or not at all. The affected employees are notified (app and LINE) exactly as when the button in the app is pressed. published=0 when there was nothing new. Published shifts decide late, absent and day-off results and how many days a waiting leave counts, so a person must always confirm. |
| `hr_attendance_clock_for` | `attendance.clockFor` | `hr.time.write` | one step | A manager records an employee's clock-in or clock-out. The time is the server time at the moment of the proposal, shown on the card; it cannot be sent (to fix a past time, file a time correction). The person has 15 minutes to confirm, then nothing is recorded. A person cannot confirm their own clocking unless they are the shop owner. A repeat within 60 seconds returns the first punch with deduped=true. The punch is marked as made by a manager, with a note naming the acting person (whoever confirms it in the app). It can change pay, so a person must always confirm. No location, device or photo is accepted. |
| `hr_attendance_recompute` | `attendance.recompute` | `hr.time.decide` | one step | Recompute one stored attendance day from the punches, shifts and leave that exist now. Running it again without new data changes nothing (changed=false). Late, worked and overtime minutes can change, and approved overtime of that day is then re-priced; a day whose shift no longer exists is moved or removed. Refused when that month's payroll is already approved or paid (code=PAYROLL_APPROVED). It can change pay, so a person must always confirm. Needs a reason of 3 to 200 characters, stored and never returned. |
| `hr_payroll_work_entries_build` | `workEntries.build` | `hr.payroll.write` | one step | Pull the work hours of a payroll period again from the roster, clock-ins, leaves and holidays, for the whole shop or one branch. The stored hours of those employees are replaced; days that did not change stay as they are. Payroll of a period reads these hours, so a draft run must be recalculated afterwards. Refused once payroll of the period is approved. It saves employees in groups: complete false means some were not reached (stopped tells why when it was refused half way), run it again. An API key can only propose it; a person who can see pay must confirm. |
| `hr_payroll_runs_confirm_branch` | `payrollRuns.confirmBranch` | `hr.payroll.write` | one step | Record that the work hours of one branch in a draft payroll run (engine 2) were checked. It does not change hours or pay and does not block approval; recalculating the run clears it. Only the owner or the manager of that branch can confirm. An API key can only propose it. |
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
| `hr_pay_adjustments_give_back` | `payAdjustments.giveBack` | `hr.payroll.write` | one step | Give money back for a DEDUCTION already taken in an approved or paid run: files a REFUND in a later period, up to the amount not given back yet. Stock charges are refused (withdraw them instead) unless part of the same charge was already given back this way: then the rest is given back here too. It waits for an approver. Payroll engine 2 only. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_create` | `stockCharges.create` | `hr.payroll.write` | two steps | Ask to take the cost of goods issued to an employee (ISSUE) or damaged by them (DAMAGE) from their pay. Send itemId with inventorySystemId and qty, or a description with amountSatang. takeStock true also takes the goods out of stock at once and is not undone later. The deduction waits for a pay approver. Refused unless the employee has already signed a consent letter: give its number and signing date. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_withdraw` | `stockCharges.withdraw` | `hr.payroll.write` | two steps | Take back a stock charge as a pay approver, at any stage: waiting or approved = nothing is deducted; in a draft run = removed and the run recomputed; in an approved or paid run = payroll stays and the shop owes the amount to the employee (REFUND_OWED), to be paid outside payroll. Stock already taken is not returned. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_withdraw_mine` | `stockCharges.withdrawMine` | `hr.payroll.write` | one step | Take back a stock charge the confirming person filed themselves while it still waits for approval. Nothing is deducted. Works without the right to see pay, so no amount is shown. Stock already taken is not returned. Proposal only: a person confirms it in the app. |
| `hr_stock_charges_mark_repaid` | `stockCharges.repaid` | `hr.payroll.write` | two steps | Record that the shop has paid back, outside payroll, the amount it owes an employee for a withdrawn stock charge (status REFUND_OWED). Moves no money by itself. Needs a proof number. Cannot be undone. Proposal only: a person confirms it in the app. |
| `hr_opening_ytd_update` | `openingYtd.put` | `hr.payroll.write` | two steps | Set the opening year-to-date figures of one employee: what this employer already paid and withheld in the tax year before payroll moved to this system. Used for withholding tax of the rest of the year, PND1Kor and the 50 Tawi certificate. Replaces the earlier figures (kept in history). Refused when a certificate of that year was issued or a run was already paid inside the period covered. Proposal only: a person confirms it twice in the app. |
| `hr_opening_ytd_none` | `openingYtd.none` | `hr.payroll.write` | two steps | State that one employee had no income from this employer in the tax year before payroll moved to this system: records zero opening figures. Replaces the earlier figures (kept in history). Proposal only: a person confirms it twice in the app. |
| `hr_opening_ytd_bulk_update` | `openingYtd.putBulk` | `hr.payroll.write` | two steps | Set the opening year-to-date figures of several employees at once, all or nothing, at most 20 per proposal (fewer when the confirmation card cannot show every row; then split). Rows equal to what is stored are left alone. Every wrong row is reported. Proposal only: a person confirms it twice in the app. |
| `hr_bank_files_create` | `bankFiles.create` | `hr.payroll.pay` | two steps | Make a bank transfer file for one approved or paid payroll run. The file lists employees' bank accounts and net pay; employees without usable bank details are left out. It does not move money and does not mark the run paid. Formats: CSV or XLSX (any bank; optional presetId GENERIC, KTB_BUSINESS or a shop preset), KBANK_PCT, KTB_IPAY (only when the owner enabled them; not tested with a real bank, so acknowledgeUntested true is required). Making a file twice makes two files. The file expires after 7 days. |
| `hr_bank_profile_update` | `bankProfile.update` | `hr.payroll.pay` | two steps | Change the shop's own payer bank account and the bank file formats that are enabled (owner only). Only the fields sent change. The confirmation card shows the account number to the owner; it is never returned to an API key. |
| `hr_bank_presets_create` | `bankPresets.create` | `hr.payroll.pay` | two steps | Save a column preset for CSV or XLSX salary transfer files, to match the template of the shop's bank. The name must be new in this HR system. There is no edit: delete it and create it again. |
| `hr_bank_presets_delete` | `bankPresets.delete` | `hr.payroll.pay` | one step | Delete a column preset of the shop. Files already made with it are not affected. The built-in presets GENERIC and KTB_BUSINESS cannot be deleted. |
| `hr_filings_create` | `filings.create` | `hr.payroll.write` | two steps | Make a statutory filing file from stored payroll figures: PND1 (withholding tax of one month, paid runs by actual pay date; period YYYY-MM), PND1A (withholding tax of a year; period YYYY) or SSO110 (social security of one approved or paid run; runId). It does not submit anything to the authority. Employees with missing data are left out and listed on the card. The file has national ids and expires after 7 days. |
| `hr_filing_profile_update` | `filingProfile.update` | `hr.payroll.write` | two steps | Change the shop's payer details used in statutory filings, 50 Tawi certificates and salary certificates (owner only): tax id, branch, name, address, signer, social security account and file options. Only the fields sent change. Certificates already issued keep their old content; filing files already made can no longer be downloaded if a value inside them changed. |
| `hr_filing_person_update` | `filingPerson.update` | `hr.payroll.write` | one step | Change the split name of one employee used in statutory filings and 50 Tawi certificates: title, first name, last name and the social security title code. Only the fields sent change. The national id and the address cannot be changed here: use the payroll screen. Certificates already issued keep the old name; filing files already made with the old name can no longer be downloaded. |
| `hr_tax_certs_create` | `taxCerts.create` | `hr.payroll.write` | two steps | Issue one withholding tax certificate (50 Tawi) for an employee and tax year from paid runs. kind ANNUAL works after the tax year has ended; LEAVER works for an employee whose employment ended in that year. One valid certificate per employee and year: void the old one first. It uses a document number that is never reused. |
| `hr_tax_certs_create_bulk` | `taxCerts.createBulk` | `hr.payroll.write` | two steps | Issue the year-end 50 Tawi certificate for every employee with income in a finished tax year. People who already have a valid certificate, lack data or have only unpaid runs are skipped. Certificates are issued one person at a time, not all or nothing: if it stops midway the ones already issued stay, and proposing it again continues with the rest. At most 200 certificates per confirmation; propose again for the rest. |
| `hr_tax_certs_void` | `taxCerts.void` | `hr.payroll.write` | two steps | Void one 50 Tawi certificate (owner only). It cannot be undone, the number is not reused, and the PDF can no longer be downloaded. A new certificate can be issued afterwards. |
| `hr_salary_certs_create` | `salaryCerts.create` | `hr.payroll.write` | two steps | Issue a salary certificate that states an employee's monthly salary, from the latest issued payslip. Send requestId to approve the employee's request, or employeeId with purpose to issue one directly (a waiting request with the same purpose is closed by it). If a valid certificate for the same purpose and payroll run exists, that one is returned and no new number is used. |
| `hr_salary_certs_reject` | `salaryCerts.reject` | `hr.payroll.write` | one step | Reject an employee's waiting request for a salary certificate. The screen records no reason, so none is accepted here. The employee can ask again. |
| `hr_salary_certs_void` | `salaryCerts.void` | `hr.payroll.write` | two steps | Void an issued salary certificate (owner only). It cannot be undone, the number is not reused, and neither the shop nor the employee can download it any more. |
| `hr_me_get` | `me.get` | `hr.self.use` | employee's own account | The signed-in employee's own HR card: name, position, branch, whether still employed, and the LINE notification link (state ACTIVE, PENDING, NONE or NOT_AVAILABLE; linkedAt; shopEnabled). No national id, bank account, phone, address or LINE name. |
| `hr_me_today` | `me.today` | `hr.self.use` | employee's own account | The employee's own day (Asia/Bangkok): the first published shift that starts today, overnightShift (yesterday's shift that is still running, else null), clock state (OPEN, ON_BREAK, CLOSED) and the next clock action, and colleagues whose shift overlaps at the same branch (left out in a shared chat room). Clocking in or out is not possible here. No positions or site details. |
| `hr_me_week` | `me.week` | `hr.self.use` | employee's own account | One week (Monday to Sunday) of the employee's own published shifts, own leave and holidays. leaves lists every leave of the day with its status: PENDING = only asked for, the person must still come to work; APPROVED = granted. half (AM or PM) or hours = only part of the day. From 4 weeks back to 8 weeks ahead; other weeks answer 422. |
| `hr_me_shifts_list` | `me.shifts.list` | `hr.self.use` | employee's own account | The employee's own published shifts from today to 28 days ahead, with the entryId needed to ask for a shift swap. |
| `hr_me_punches_list` | `me.punches.list` | `hr.self.use` | employee's own account | The employee's own clock events that still count (kind IN, OUT, BREAK_START, BREAK_END; day and time in Asia/Bangkok), oldest first. Default the last 35 days; at most 62 days per call. No position or device. Private chat only. |
| `hr_me_leave_balances_list` | `me.leaveBalances.list` | `hr.self.use` | employee's own account | The employee's own leave balances per leave type for a leave year (days with one decimal): granted, carried, used, adjusted, expired, balance, pending requests and available, plus policyId and whether the type allows half days or hours. available is null when unlimited. |
| `hr_me_leaves_preview` | `me.leaves.preview` | `hr.self.use` | employee's own account | Before the employee files leave: number of days it would count, own published shifts it touches, and the balance left afterwards (availableAfter; null when unlimited is true). A leave type that cannot be used, or half days or hours the type does not allow, answer 422 with the reason. Nothing is written; the final count and the check against other leave are made when the request is filed. |
| `hr_me_requests_list` | `me.requests.list` | `hr.self.use` | employee's own account | The employee's own requests with their status, newest first: leaves, overtime (ot), shift swaps they asked for or were asked to take (role REQUESTER or TARGET, canRespond), time corrections and salary advances (amounts in satang). counts says how many of each were found; each list carries one page. Reasons typed in a request are not returned. Audited when amounts are returned. |
| `hr_me_swaps_targets` | `me.swaps.targets` | `hr.self.use` | employee's own account | Colleagues who can take one of the employee's own future shifts, and the shift of theirs that day that could be exchanged (entryId null = the shift can only be given away). Colleagues who cannot are left out without a reason. Private chat only. |
| `hr_me_stock_charges_list` | `me.stockCharges.list` | `hr.self.use` | employee's own account | Stock issued to or damage charged to the employee: item, quantity, amount in satang, the pay month it is taken from and its status, newest first. Private chat only. Audited. |
| `hr_me_notes_list` | `me.notes.list` | `hr.self.use` | employee's own account | Notes, reviews and warnings the shop has chosen to show to this employee: kind (NOTE, VERBAL_WARNING, WRITTEN_WARNING, REVIEW), title, text, score, and when the employee acknowledged it. The text is given in full; only a very long one is shortened, and then bodyCut is true, bodyChars is the real length and the rest must be read on the My page. Private chat only. |
| `hr_me_payslips_list` | `me.payslips.list` | `hr.self.use` | employee's own account | The employee's own issued payslips of one tax year (default the latest year with a payslip) with the yearly totals in satang, and the totals of the other years. unpaid true = approved but not paid yet: payDate is null, plannedPayDate is only the date the shop plans, and the slip is not in the totals; netSatang null = the payslip data has a problem. opening = figures from before the shop used the system. Private chat only. Audited. |
| `hr_me_payslips_get` | `me.payslips.get` | `hr.self.use` | employee's own account | One issued payslip of the employee: earnings, deductions, net and social security, in satang. unpaid true = approved but the money has not been paid yet: payDate is null and plannedPayDate is only the date the shop plans; never say it was paid. A payslip that is not issued yet, was withdrawn, or belongs to someone else answers 404. No bank account. Private chat only. Audited. |
| `hr_me_certs_list` | `me.certs.list` | `hr.self.use` | employee's own account | The employee's own salary certificates and requests (status REQUESTED, ISSUED, REJECTED or FULFILLED, purpose, document number) and withholding tax certificates (tax year, document number). No figures and no files: the PDF is downloaded on the My page. Private chat only. Audited. |
| `hr_me_advances_create` | `me.advances.create` | `hr.self.use` | employee's own account | Ask for a salary advance (whole baht, 1 to 50,000; one open request at a time). It waits for the shop's payroll approver; nothing is paid here. Once approved the amount is taken from this month's pay, or next month's when this month already has a payroll run. |
| `hr_me_advances_cancel` | `me.advances.cancel` | `hr.self.use` | employee's own account | Withdraw the employee's own salary advance request that is still waiting for approval. The request row is removed. |
| `hr_me_salary_certs_request` | `me.salaryCerts.request` | `hr.self.use` | employee's own account | Ask the shop for a salary certificate for one of the fixed purposes (one open request at a time). A payroll administrator issues it; nothing is issued here. |
| `hr_me_salary_certs_cancel` | `me.salaryCerts.cancel` | `hr.self.use` | employee's own account | Withdraw the employee's own salary certificate request that has not been handled yet. |
| `hr_me_leaves_create` | `me.leaves.create` | `hr.self.use` | employee's own account | File the employee's own leave request. It goes to the shop's approver; leave of the shop owner is approved at once, with nobody checking it, and the card says so. The reason is the person's own words and is only shown on their own card and to the approver. No attachments. |
| `hr_me_leaves_cancel` | `me.leaves.cancel` | `hr.self.use` | employee's own account | Withdraw the employee's own leave request while it is waiting. The shop owner can also cancel own leave that was approved at once, until the first day: the days go back to the balance and the days become working days again. |
| `hr_me_ot_create` | `me.ot.create` | `hr.self.use` | employee's own account | Ask for the employee's own overtime on a day, from start to end (Asia/Bangkok; an end at or before the start means the next day). An approver decides; it is never approved here, also not for the shop owner. |
| `hr_me_ot_cancel` | `me.ot.cancel` | `hr.self.use` | employee's own account | Withdraw the employee's own overtime request that is still waiting for a decision. |
| `hr_me_swaps_create` | `me.swaps.create` | `hr.self.use` | employee's own account | Ask a colleague to take one of the employee's own future shifts, or to exchange it for their shift of that day (toEntryId). The colleague answers first, then the roster manager approves; the shift does not move yet. |
| `hr_me_swaps_respond` | `me.swaps.respond` | `hr.self.use` | employee's own account | Answer a shift swap a colleague asked this employee to take. Accepting sends it to the roster manager, or moves the shifts at once when either side is the shop owner (the card says which). Refusing closes the request. An answer cannot be changed. |
| `hr_me_swaps_cancel` | `me.swaps.cancel` | `hr.self.use` | employee's own account | Withdraw a shift swap the employee asked for, while the colleague or the manager has not finished it. |
| `hr_me_corrections_create` | `me.corrections.create` | `hr.self.use` | employee's own account | Ask to correct the employee's own clock record: ADD a missing event (kind, date, time), CHANGE the time of an event (attendanceId, date, time) or VOID one (attendanceId). Times are Asia/Bangkok, at most 35 days back. An approver decides; for the shop owner the change is applied at once and marked as self-made, and the card says so. |
| `hr_me_corrections_cancel` | `me.corrections.cancel` | `hr.self.use` | employee's own account | Withdraw the employee's own time correction request that is still waiting for a decision. |
| `hr_me_notes_ack` | `me.notes.ack` | `hr.self.use` | employee's own account | Record that the employee has read a note, review or warning addressed to them. The date is stored for good and serves as evidence that they were informed; it cannot be taken back. The whole text must fit on the confirmation card; a longer note is refused here and has to be read and acknowledged on the My page. |
| `hr_me_line_delete` | `me.line.delete` | `hr.self.use` | employee's own account | Unlink the employee's own LINE from the shop's HR notifications. Messages stop at once. Linking again is done by the person on the My page. |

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
