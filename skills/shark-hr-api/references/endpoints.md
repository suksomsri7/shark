# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 85 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `apiKeys.list` | `GET /api-keys` | `hr.settings.read` | `hr_api_keys_list` | - |
| `payrollRuns.list` | `GET /payroll/runs` | `hr.payrun.read` | `hr_payroll_runs_list` | report rate, audited when it carries pay data |
| `payrollRuns.get` | `GET /payroll/runs/{runId}` | `hr.payrun.read` | `hr_payroll_runs_get` | report rate, audited when it carries pay data |
| `payrollRuns.employee` | `GET /payroll/runs/{runId}/employees/{employeeId}` | `hr.payrun.read` | `hr_payroll_runs_employee_get` | report rate, audited when it carries pay data |
| `payrollRuns.leftOut` | `GET /payroll/left-out` | `hr.payrun.read` | `hr_payroll_left_out_list` | report rate, audited when it carries pay data |
| `salaryProfiles.list` | `GET /payroll/salary-profiles` | `hr.payrun.read` | `hr_salary_profiles_list` | report rate, audited when it carries pay data |
| `payAdjustments.list` | `GET /payroll/adjustments` | `hr.payrun.read` | `hr_pay_adjustments_list` | report rate, audited when it carries pay data |
| `payrollSettings.get` | `GET /payroll/settings` | `hr.payrun.read` | `hr_payroll_settings_get` | - |
| `stockCharges.list` | `GET /payroll/stock-charges` | `hr.payrun.read` | `hr_stock_charges_list` | report rate, audited when it carries pay data |
| `workEntries.preview` | `GET /payroll/work-entries` | `hr.payrun.read` | `hr_payroll_work_entries_list` | report rate, audited when it carries pay data |
| `attendanceDeductions.list` | `GET /payroll/attendance-deductions` | `hr.payrun.read` | `hr_attendance_deductions_list` | report rate, audited when it carries pay data |
| `attendanceDeductions.get` | `GET /payroll/attendance-deductions/{adjustmentId}` | `hr.payrun.read` | `hr_attendance_deductions_get` | - |
| `bankFiles.list` | `GET /payroll/runs/{runId}/bank-files` | `hr.payrun.read` | `hr_bank_files_list` | report rate, audited when it carries pay data |
| `filings.list` | `GET /payroll/filings` | `hr.payrun.read` | `hr_filings_list` | report rate, audited when it carries pay data |
| `taxCerts.summary` | `GET /payroll/tax-certs/summary` | `hr.payrun.read` | `hr_tax_certs_summary` | report rate, audited when it carries pay data |
| `salaryCerts.list` | `GET /payroll/salary-certs` | `hr.payrun.read` | `hr_salary_certs_list` | report rate, audited when it carries pay data |
| `openingYtd.list` | `GET /payroll/opening-ytd` | `hr.payrun.read` | `hr_opening_ytd_list` | report rate, audited when it carries pay data |

## Write operations

`Idempotency-Key` is required and every success is written to the audit log with the key name.

| Operation id | Method + path | Scope | MCP tool | Notes |
| --- | --- | --- | --- | --- |
| `leaves.create` | `POST /leaves` | `hr.leave.request` | `hr_leaves_create` | also needs hr.leave.decide |
| `shifts.create` | `POST /shifts` | `hr.settings.write` | `hr_shifts_create` | - |
| `shifts.update` | `PATCH /shifts/{shiftId}` | `hr.settings.write` | `hr_shifts_update` | - |
| `shifts.archive` | `POST /shifts/{shiftId}/archive` | `hr.settings.write` | `hr_shifts_archive` | - |
| `leavePolicies.create` | `POST /leave-policies` | `hr.settings.write` | `hr_leave_policies_create` | - |
| `leavePolicies.update` | `PATCH /leave-policies/{policyId}` | `hr.settings.write` | `hr_leave_policies_update` | - |
| `leavePolicies.archive` | `POST /leave-policies/{policyId}/archive` | `hr.settings.write` | `hr_leave_policies_archive` | - |
| `leavePolicies.addPreset` | `POST /leave-policies/presets` | `hr.settings.write` | `hr_leave_policies_add_preset` | - |
| `holidays.create` | `POST /holidays` | `hr.settings.write` | `hr_holidays_create` | - |
| `holidays.update` | `PATCH /holidays/{holidayId}` | `hr.settings.write` | `hr_holidays_update` | - |
| `holidays.delete` | `DELETE /holidays/{holidayId}` | `hr.settings.write` | `hr_holidays_delete` | - |
| `holidays.applyPreset` | `POST /holidays/preset` | `hr.settings.write` | `hr_holidays_apply_preset` | - |
| `clockSites.put` | `PATCH /settings/mobile-clock-sites/{unitId}` | `hr.settings.write` | `hr_clock_sites_update` | - |
| `clockPolicy.put` | `PATCH /settings/time-clock` | `hr.settings.write` | `hr_clock_policy_update` | - |
| `attendancePolicy.put` | `PATCH /settings/attendance` | `hr.settings.write` | `hr_attendance_policy_update` | - |
| `laborSettings.put` | `PUT /settings/labor` | `hr.settings.write` | `hr_labor_settings_update` | - |
| `lifecyclePolicy.put` | `PATCH /settings/lifecycle` | `hr.settings.write` | `hr_lifecycle_policy_update` | - |
| `linePolicy.put` | `PUT /settings/line` | `hr.settings.write` | `hr_line_policy_update` | - |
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
| `employees.create` | `POST /employees` | `hr.employee.write` | `hr_employees_create` | - |
| `employees.update` | `PATCH /employees/{employeeId}` | `hr.employee.write` | `hr_employees_update` | - |
| `employees.restore` | `POST /employees/{employeeId}/restore` | `hr.employee.write` | `hr_employees_restore` | - |
| `schedule.put` | `PUT /employees/{employeeId}/schedule` | `hr.employee.write` | `hr_schedule_set` | - |
| `lineLink.delete` | `DELETE /employees/{employeeId}/line` | `hr.employee.write` | `hr_line_link_delete` | - |
| `employees.confirmProbation` | `POST /employees/{employeeId}/probation/confirm` | `hr.employee.write` | `hr_employees_confirm_probation` | - |
| `notes.create` | `POST /employees/{employeeId}/notes` | `hr.employee.write` | `hr_notes_create` | - |

## Tool-only operations (not callable over REST)

These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).

| Tool | Operation id | Scope | Confirmation | What it does |
| --- | --- | --- | --- | --- |
| `hr_leave_policies_set_paid` | `leavePolicies.setPaid` | `hr.settings.write` | two steps | Switch a leave type between paid and unpaid. Changes pay for leave in every month whose payroll is not approved yet. Refused when approved leave of this type falls in a month whose payroll is approved. |
| `hr_ot_policy_update` | `otPolicy.put` | `hr.settings.write` | two steps | Set the shop-wide overtime request rules: how late and how far ahead a request may be filed, and the step paid overtime minutes are rounded down to (changes overtime pay not settled yet). Only the fields sent change. |
| `hr_normal_minutes_update` | `normalMinutes.put` | `hr.settings.write` | two steps | Set the normal working minutes per day (60 to 720). It is the divisor of hourly pay: overtime, late and absence deductions of periods not approved yet change. Only the shop owner can confirm it. Work hours of open periods must be pulled again afterwards. |
| `hr_pin_clear` | `pin.clear` | `hr.employee.write` | two steps | Clear the clock-in code of a working employee. They cannot clock in or confirm themselves with it until a manager sets a new one on screen; it can never be read or set through the API. |
| `hr_employees_offboard` | `employees.offboard` | `hr.employee.write` | two steps | End the employment of a working employee (also the way to remove somebody from the staff list: reasonCode OTHER). Clears the clock-in code and the app access as the shop is set, cancels leave, shift swaps and shifts after the last day and starts the offboarding checklist. Pay is worked out up to the last day. |
| `hr_api_keys_revoke` | `apiKeys.revoke` | `hr.settings.write` | two steps | Revoke an API key of this HR system. It stops working at once and cannot be turned on again. A key cannot propose its own revocation. |
| `hr_payroll_work_entries_build` | `workEntries.build` | `hr.payroll.write` | one step | Pull the work hours of a payroll period again from the roster, clock-ins, leaves and holidays, for the whole shop or one branch. The stored hours of those employees are replaced; days that did not change stay as they are. Payroll of a period reads these hours, so a draft run must be recalculated afterwards. Refused once payroll of the period is approved. An API key can only propose it; a person who can see pay must confirm. |
| `hr_payroll_runs_confirm_branch` | `payrollRuns.confirmBranch` | `hr.payroll.write` | one step | Record that the work hours of one branch in a draft payroll run (engine 2) were checked. It does not change hours or pay and does not block approval; recalculating the run clears it. Only the owner or the manager of that branch can confirm. An API key can only propose it. |
