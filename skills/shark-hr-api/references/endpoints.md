# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 23 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `leaves.decide` | `POST /leaves/{leaveId}/decision` | `hr.time.decide` | `hr_leaves_decide` | - |
| `leaves.decideBatch` | `POST /leaves/decisions` | `hr.time.decide` | `hr_leaves_decide_batch` | - |
| `leaves.revoke` | `POST /leaves/{leaveId}/revoke` | `hr.time.decide` | `hr_leaves_revoke` | - |
| `corrections.decide` | `POST /corrections/{correctionId}/decision` | `hr.time.decide` | `hr_corrections_decide` | - |
| `swaps.decide` | `POST /swaps/{swapId}/decision` | `hr.time.decide` | `hr_swaps_decide` | - |
| `requests.decideBatch` | `POST /requests/decisions` | `hr.time.decide` | `hr_requests_decide_batch` | - |
| `roster.publish` | `POST /roster/publish` | `hr.roster.write` | `hr_roster_publish` | - |
| `attendance.clockFor` | `POST /attendance/punches` | `hr.time.write` | `hr_attendance_clock_for` | - |
| `attendance.recompute` | `POST /attendance/days/{dayId}/recompute` | `hr.time.decide` | `hr_attendance_recompute` | - |

## Tool-only operations (not callable over REST)

These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).

| Tool | Operation id | Scope | Confirmation | What it does |
| --- | --- | --- | --- | --- |
| `hr_ot_requests_decide` | `otRequests.decide` | `hr.time.decide` | one step | Approve or reject one PENDING overtime request. Approved overtime turns into pay, so a person must always confirm it. The person who confirms is the decider: nobody decides their own overtime, and a non-owner cannot approve overtime they filed for someone else. settled=false means the pay is computed later, when that day's attendance is closed. |
| `hr_ot_requests_revoke` | `otRequests.revoke` | `hr.time.decide` | two steps | Cancel overtime that was already APPROVED. Unpaid overtime pay is withdrawn; when it is already in a payroll run, the difference is deducted in the next open month. A person must confirm in two steps; the reason is kept. Nobody can cancel their own overtime this way. |
