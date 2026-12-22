# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 75 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

## Which channel an operation is in

107 operations: 49 reads and 26 writes a key calls directly over REST (all of them are MCP tools too), 32 that a key can only propose with an MCP tool and a person confirms, 0 that only an employee can do, 0 REST-only files.

| Area | Read (REST and tool) | Write directly (REST; as a tool = proposal) | Propose only (a person confirms) |
| --- | --- | --- | --- |
| People, checklists, reports | `units.list`, `employees.list`, `employees.get`, `reports.get`, `lifecycle.get`, `lifecycle.due`, `lineLink.get` | `checklists.start`, `checklistTasks.update`, `employees.create`, `employees.update`, `lineLink.delete`, `employees.confirmProbation`, `notes.create` | `employees.restore`, `pin.clear`, `employees.offboard` |
| Roster, attendance, requests, leave | `shifts.list`, `roster.list`, `attendance.day`, `attendance.month`, `leavePolicies.list`, `leaves.list`, `leaveBalances.list`, `schedule.get`, `attendance.recomputeNeeded`, `corrections.list`, `punches.list`, `workEntries.days`, `labor.headcount`, `labor.get`, `swaps.list`, `leaves.coverage`, `otRequests.list`, `requests.list` | `leaves.create`, `roster.generate`, `roster.copyWeek`, `rosterEntries.create`, `rosterEntries.update`, `rosterEntries.delete`, `corrections.cancel`, `otRequests.create`, `otRequests.cancel`, `leaves.cancel` | `corrections.create`, `schedule.put`, `leaves.decide`, `leaves.decideBatch`, `leaves.revoke`, `corrections.decide`, `swaps.decide`, `otRequests.decide`, `otRequests.revoke`, `requests.decideBatch`, `roster.publish`, `attendance.clockFor`, `attendance.recompute` |
| Pay and payroll | `payslips.history`, `payslips.get`, `payrollRuns.list`, `payrollRuns.get`, `payrollRuns.employee`, `payrollRuns.leftOut`, `salaryProfiles.list`, `payAdjustments.list`, `payrollSettings.get`, `stockCharges.list`, `workEntries.preview`, `attendanceDeductions.list`, `attendanceDeductions.get`, `bankFiles.list`, `filings.list`, `taxCerts.summary`, `salaryCerts.list`, `openingYtd.list` | none | `workEntries.build`, `payrollRuns.confirmBranch` |
| Settings and API keys | `settings.get`, `holidays.list`, `law.get`, `leavePresets.list`, `lifecycleBoards.list`, `apiKeys.list` | `shifts.create`, `shifts.update`, `shifts.archive`, `leavePolicies.addPreset`, `clockSites.put`, `attendanceAlerts.put`, `laborSettings.put`, `lifecyclePolicy.put`, `linePolicy.put` | `shifts.setTimes`, `leavePolicies.create`, `leavePolicies.update`, `leavePolicies.setPaid`, `leavePolicies.archive`, `holidays.create`, `holidays.update`, `holidays.delete`, `holidays.applyPreset`, `clockPolicy.put`, `attendancePolicy.put`, `otPolicy.put`, `normalMinutes.put`, `apiKeys.revoke` |

## Read operations

Safe to call at any time. No `Idempotency-Key`, nothing is written. Every read that carries pay is audited.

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

`Idempotency-Key` is required and every success is written to the audit log with the key name. Some rows and fields still need a person: 403 `human_confirmation_required`.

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
| `leaves.cancel` | `POST /leaves/{leaveId}/cancel` | `hr.time.write` | `hr_leaves_cancel` | also needs hr.leave.request, hr.leave.decide |
| `checklists.start` | `POST /employees/{employeeId}/checklists` | `hr.time.write` | `hr_checklists_start` | - |
| `checklistTasks.update` | `PATCH /checklist-tasks/{taskId}` | `hr.time.write` | `hr_checklist_tasks_update` | - |
| `employees.create` | `POST /employees` | `hr.employee.write` | `hr_employees_create` | - |
| `employees.update` | `PATCH /employees/{employeeId}` | `hr.employee.write` | `hr_employees_update` | - |
| `lineLink.delete` | `DELETE /employees/{employeeId}/line` | `hr.employee.write` | `hr_line_link_delete` | - |
| `employees.confirmProbation` | `POST /employees/{employeeId}/probation/confirm` | `hr.employee.write` | `hr_employees_confirm_probation` | - |
| `notes.create` | `POST /employees/{employeeId}/notes` | `hr.employee.write` | `hr_notes_create` | - |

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
