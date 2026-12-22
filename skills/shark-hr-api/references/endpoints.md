# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 26 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `roster.generate` | `POST /roster/generate` | `hr.roster.write` | `hr_roster_generate` | - |
| `roster.copyWeek` | `POST /roster/copy-week` | `hr.roster.write` | `hr_roster_copy_week` | - |
| `rosterEntries.create` | `POST /roster/entries` | `hr.roster.write` | `hr_roster_entries_create` | - |
| `rosterEntries.update` | `PATCH /roster/entries/{entryId}` | `hr.roster.write` | `hr_roster_entries_update` | - |
| `rosterEntries.delete` | `DELETE /roster/entries/{entryId}` | `hr.roster.write` | `hr_roster_entries_delete` | - |
| `corrections.create` | `POST /corrections` | `hr.time.write` | `hr_corrections_create` | also needs hr.time.decide |
| `corrections.cancel` | `POST /corrections/{correctionId}/cancel` | `hr.time.write` | `hr_corrections_cancel` | - |
| `otRequests.create` | `POST /ot-requests` | `hr.time.write` | `hr_ot_requests_create` | - |
| `otRequests.cancel` | `POST /ot-requests/{otRequestId}/cancel` | `hr.time.write` | `hr_ot_requests_cancel` | - |
| `leaves.cancel` | `POST /leaves/{leaveId}/cancel` | `hr.time.write` | `hr_leaves_cancel` | - |
| `checklists.start` | `POST /employees/{employeeId}/checklists` | `hr.time.write` | `hr_checklists_start` | - |
| `checklistTasks.update` | `PATCH /checklist-tasks/{taskId}` | `hr.time.write` | `hr_checklist_tasks_update` | - |
