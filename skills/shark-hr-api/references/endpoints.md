# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 15 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

## Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written. Payslip and pay report reads are audited.

| Operation id | Method + path | Scope | MCP tool | Notes |
| --- | --- | --- | --- | --- |
| `units.list` | `GET /units` | `hr.employee.read` | `hr_units_list` | - |
| `employees.list` | `GET /employees` | `hr.employee.read` | `hr_employees_list` | paged |
| `employees.get` | `GET /employees/{employeeId}` | `hr.employee.read` | `hr_employees_get` | - |
| `shifts.list` | `GET /shifts` | `hr.roster.read` | `hr_shifts_list` | - |
| `roster.list` | `GET /roster` | `hr.roster.read` | `hr_roster_list` | - |
| `attendance.day` | `GET /attendance/day` | `hr.roster.read` | `hr_attendance_day` | - |
| `attendance.month` | `GET /attendance/month` | `hr.roster.read` | `hr_attendance_month` | - |
| `leavePolicies.list` | `GET /leave-policies` | `hr.leave.read` | `hr_leave_policies_list` | - |
| `leaves.list` | `GET /leaves` | `hr.leave.read` | `hr_leaves_list` | - |
| `leaveBalances.list` | `GET /leave-balances` | `hr.leave.read` | `hr_leave_balances_list` | - |
| `reports.get` | `GET /reports/{report}` | `hr.employee.read` | `hr_reports_get` | report rate, audited when it carries pay data · second scope per report |
| `payslips.history` | `GET /employees/{employeeId}/payslips` | `hr.payroll.read` | `hr_payslips_history` | report rate, audited when it carries pay data |
| `payslips.get` | `GET /payslips/{runId}/{employeeId}` | `hr.payroll.read` | `hr_payslips_get` | report rate, audited when it carries pay data |

## Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name.

| Operation id | Method + path | Scope | MCP tool | Notes |
| --- | --- | --- | --- | --- |
| `leaves.create` | `POST /leaves` | `hr.leave.request` | `hr_leaves_create` | also needs hr.leave.decide |
| `roster.publish` | `POST /roster/publish` | `hr.roster.write` | `hr_roster_publish` | - |

## Tool-only operations (not callable over REST)

These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).

| Tool | Operation id | Scope | Confirmation | What it does |
| --- | --- | --- | --- | --- |
| `hr_leaves_decide` | `leaves.decide` | `hr.time.decide` | one step | Approve or reject one PENDING leave request (same rules as the app: branch of the employee on the first leave day, leave balance, approved payroll months). It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). Approving a leave whose days have all become holidays cancels it (code=ZERO_DAYS_CANCELLED). |
| `hr_leaves_decide_batch` | `leaves.decideBatch` | `hr.time.decide` | one step | Approve or reject up to 20 PENDING leave requests with one decision. Not atomic: each leave is decided on its own and results lists every item (ok, status, code, message). partial=true when only some succeeded; when none succeeded the call is an error. It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_leaves_revoke` | `leaves.revoke` | `hr.time.decide` | two steps | Withdraw the approval of an APPROVED leave: it becomes REJECTED and the leave days go back to the balance. Refused when the month's payroll is already approved (code=PAYROLL_APPROVED) or when the leave was approved by an approval chain (code=DECIDED_BY_CHAIN). It can change pay, so a person must always confirm it in the app and that person is the decider: nobody decides their own leave. |
| `hr_corrections_decide` | `corrections.decide` | `hr.time.decide` | one step | Approve or reject one PENDING time correction. Approving writes the corrected punch and recomputes the affected attendance days; if it can no longer be applied (payroll month approved, punches changed) the request is cancelled and the answer is an error whose code ends in _CANCELLED. It can change pay, so a person must always confirm it in the app and that person is the decider: a correction of their own time, or one they filed, is refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_swaps_decide` | `swaps.decide` | `hr.time.decide` | one step | Approve or reject one shift swap that the co-worker has already accepted (status PENDING). Approving moves the shifts in the roster and returns roster rule warnings (rest time, weekly hours). If the roster changed meanwhile the request is cancelled and the answer is an error whose code ends in _CANCELLED. It can change pay, so a person must always confirm it in the app and that person is the decider: a swap in which they take part is refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_ot_requests_decide` | `otRequests.decide` | `hr.time.decide` | one step | Approve or reject one PENDING overtime request. Approved overtime turns into pay, so a person must always confirm it. The person who confirms is the decider: nobody decides their own overtime, and a non-owner cannot approve overtime they filed for someone else. settled=false means the pay is computed later, when that day's attendance is closed. |
| `hr_ot_requests_revoke` | `otRequests.revoke` | `hr.time.decide` | two steps | Cancel overtime that was already APPROVED. Unpaid overtime pay is withdrawn; when it is already in a payroll run, the difference is deducted in the next open month. A person must confirm in two steps; the reason is kept. Nobody can cancel their own overtime this way. |
| `hr_requests_decide_batch` | `requests.decideBatch` | `hr.time.decide` | one step | The manager's request inbox: decide up to 20 waiting requests of mixed types (LEAVE, CORRECTION, SWAP) with one decision. Rejecting needs a reason (3 to 200 characters; kept in the audit log, never returned). Not atomic: results lists every item. Overtime, pay adjustments and salary certificates are not accepted here. It can change pay, so a person must always confirm it in the app and that person is the decider: their own requests, and time corrections they filed, are refused. A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide). |
| `hr_attendance_clock_for` | `attendance.clockFor` | `hr.time.write` | one step | A manager records an employee's clock-in or clock-out. The time is always the server time at the moment it is carried out; it cannot be sent (to fix a past time, file a time correction). A repeat within 60 seconds returns the first punch with deduped=true. The punch is marked as made by a manager, with a note naming the acting person (whoever confirms it in the app). It can change pay, so a person must always confirm. No location, device or photo is accepted. |
| `hr_attendance_recompute` | `attendance.recompute` | `hr.time.decide` | one step | Recompute one stored attendance day from the punches, shifts and leave that exist now. Running it again without new data changes nothing (changed=false). Late, worked and overtime minutes can change, and approved overtime of that day is then re-priced; a day whose shift no longer exists is moved or removed. Refused when that month's payroll is already approved or paid (code=PAYROLL_APPROVED). It can change pay, so a person must always confirm. Needs a reason of 3 to 200 characters, stored and never returned. |
