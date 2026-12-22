# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 50 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `attendance.recomputeNeeded` | `GET /attendance/recompute-needed` | `hr.roster.read` | `hr_attendance_recompute_needed` | report rate, audited when it carries pay data |
| `corrections.list` | `GET /corrections` | `hr.requests.read` | `hr_corrections_list` | - |
| `punches.list` | `GET /employees/{employeeId}/punches` | `hr.roster.read` | `hr_punches_list` | - |
| `workEntries.days` | `GET /work-entries` | `hr.payrun.read` | `hr_work_entries_days` | - |
| `labor.headcount` | `GET /labor/headcount` | `hr.roster.read` | `hr_labor_headcount` | report rate, audited when it carries pay data |
| `labor.get` | `GET /labor` | `hr.payrun.read` | `hr_labor_get` | report rate, audited when it carries pay data |
| `swaps.list` | `GET /swaps` | `hr.requests.read` | `hr_swaps_list` | - |
| `leaves.coverage` | `GET /leaves/{leaveId}/coverage` | `hr.leave.read` | `hr_leaves_coverage` | also needs hr.roster.read |
| `otRequests.list` | `GET /ot-requests` | `hr.requests.read` | `hr_ot_requests_list` | - |
| `requests.list` | `GET /requests` | `hr.requests.read` | `hr_requests_list` | report rate, audited when it carries pay data |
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

## Tool-only operations (not callable over REST)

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
| `hr_payroll_runs_pay` | `payrollRuns.pay` | `hr.payroll.pay` | two steps | Record that an approved payroll run was paid. Does not transfer money. A run posted to accounting (engine 2) also gets the payment entry from the chosen money account. If the real pay date is in another tax year than planned this is refused; use hr_payroll_runs_recalculate_pay_year or hr_payroll_runs_pay_as_calculated. |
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
