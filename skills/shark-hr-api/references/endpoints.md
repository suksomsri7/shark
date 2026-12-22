# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 52 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `schedule.get` | `GET /employees/{employeeId}/schedule` | `hr.employee.read` | `hr_schedule_get` | - |
| `lifecycle.get` | `GET /employees/{employeeId}/lifecycle` | `hr.employee.write` | `hr_lifecycle_get` | - |
| `lifecycle.due` | `GET /lifecycle/due` | `hr.employee.write` | `hr_lifecycle_due` | - |
| `lineLink.get` | `GET /employees/{employeeId}/line` | `hr.employee.write` | `hr_line_link_get` | - |
| `attendance.recomputeNeeded` | `GET /attendance/recompute-needed` | `hr.roster.read` | `hr_attendance_recompute_needed` | - |
| `corrections.list` | `GET /corrections` | `hr.requests.read` | `hr_corrections_list` | - |
| `punches.list` | `GET /employees/{employeeId}/punches` | `hr.roster.read` | `hr_punches_list` | - |
| `workEntries.days` | `GET /work-entries` | `hr.roster.read` | `hr_work_entries_days` | - |
| `labor.get` | `GET /labor` | `hr.payrun.read` | `hr_labor_get` | report rate, audited when it carries pay data |
| `swaps.list` | `GET /swaps` | `hr.requests.read` | `hr_swaps_list` | - |
| `leaves.coverage` | `GET /leaves/{leaveId}/coverage` | `hr.leave.read` | `hr_leaves_coverage` | - |
| `otRequests.list` | `GET /ot-requests` | `hr.requests.read` | `hr_ot_requests_list` | - |
| `requests.list` | `GET /requests` | `hr.requests.read` | `hr_requests_list` | - |
| `settings.get` | `GET /settings` | `hr.settings.read` | `hr_settings_get` | - |
| `holidays.list` | `GET /holidays` | `hr.employee.read` | `hr_holidays_list` | - |
| `law.get` | `GET /law` | `hr.settings.read` | `hr_law_get` | - |
| `leavePresets.list` | `GET /leave-policies/presets` | `hr.settings.read` | `hr_leave_presets_list` | - |
| `lifecycleBoards.list` | `GET /settings/lifecycle/boards` | `hr.settings.read` | `hr_lifecycle_boards_list` | - |

## Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name.

| Operation id | Method + path | Scope | MCP tool | Notes |
| --- | --- | --- | --- | --- |
| `leaves.create` | `POST /leaves` | `hr.leave.request` | `hr_leaves_create` | also needs hr.leave.decide |
| `shifts.create` | `POST /shifts` | `hr.settings.write` | `hr_shifts_create` | - |
| `shifts.update` | `PATCH /shifts/{shiftId}` | `hr.settings.write` | `hr_shifts_update` | - |
| `shifts.archive` | `POST /shifts/{shiftId}/archive` | `hr.settings.write` | `hr_shifts_archive` | - |
| `leavePolicies.addPreset` | `POST /leave-policies/presets` | `hr.settings.write` | `hr_leave_policies_add_preset` | - |
| `clockSites.put` | `PATCH /settings/clock-sites/{unitId}` | `hr.settings.write` | `hr_clock_sites_update` | - |
| `attendanceAlerts.put` | `PATCH /settings/attendance/alerts` | `hr.settings.write` | `hr_attendance_alerts_update` | - |
| `laborSettings.put` | `PUT /settings/labor` | `hr.settings.write` | `hr_labor_settings_update` | - |
| `lifecyclePolicy.put` | `PATCH /settings/lifecycle` | `hr.settings.write` | `hr_lifecycle_policy_update` | - |
| `linePolicy.put` | `PUT /settings/line` | `hr.settings.write` | `hr_line_policy_update` | - |
| `roster.generate` | `POST /roster/generate` | `hr.roster.write` | `hr_roster_generate` | - |
| `roster.copyWeek` | `POST /roster/copy-week` | `hr.roster.write` | `hr_roster_copy_week` | - |
| `rosterEntries.create` | `POST /roster/entries` | `hr.roster.write` | `hr_roster_entries_create` | - |
| `rosterEntries.update` | `PATCH /roster/entries/{entryId}` | `hr.roster.write` | `hr_roster_entries_update` | - |
| `rosterEntries.delete` | `DELETE /roster/entries/{entryId}` | `hr.roster.write` | `hr_roster_entries_delete` | - |
| `corrections.cancel` | `POST /corrections/{correctionId}/cancel` | `hr.time.write` | `hr_corrections_cancel` | - |
| `otRequests.create` | `POST /ot-requests` | `hr.time.write` | `hr_ot_requests_create` | - |
| `otRequests.cancel` | `POST /ot-requests/{otRequestId}/cancel` | `hr.time.write` | `hr_ot_requests_cancel` | - |
| `leaves.cancel` | `POST /leaves/{leaveId}/cancel` | `hr.time.write` | `hr_leaves_cancel` | - |
| `checklists.start` | `POST /employees/{employeeId}/checklists` | `hr.time.write` | `hr_checklists_start` | - |
| `checklistTasks.update` | `PATCH /checklist-tasks/{taskId}` | `hr.time.write` | `hr_checklist_tasks_update` | - |

## Tool-only operations (not callable over REST)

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
