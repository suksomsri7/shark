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
| `hr_me_payslips_list` | `me.payslips.list` | `hr.self.use` | employee's own account | The employee's own issued payslips of one tax year (default the latest year with a payslip) with the yearly totals in satang, and the totals of the other years. unpaid true = approved but not paid yet: payDate is then only the planned date, and the slip is not in the totals; netSatang null = the payslip data has a problem. opening = figures from before the shop used the system. Private chat only. Audited. |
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
