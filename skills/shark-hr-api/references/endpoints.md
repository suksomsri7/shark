# SHARK HR API - endpoint reference

Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.

Base URL: `https://shark.in.th/api/v1/hr`. 56 operations. Full prose, field tables and curl examples: `docs/api/HR-API.md` (also served at `https://shark.in.th/developers/hr.md`). Machine readable contract: `/api/v1/hr/openapi.json`.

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
| `bankSettings.get` | `GET /payroll/bank-settings` | `hr.payrun.read` | `hr_bank_settings_get` | - |
| `taxCerts.list` | `GET /payroll/tax-certs` | `hr.payrun.read` | `hr_tax_certs_list` | report rate, audited when it carries pay data |
| `bankFiles.download` | `GET /payroll/bank-files/{fileId}/content` | `hr.files.read` | - | report rate, audited when it carries pay data |
| `filings.download` | `GET /payroll/filings/{fileId}/content` | `hr.files.read` | - | report rate, audited when it carries pay data |
| `taxCerts.download` | `GET /payroll/tax-certs/{certId}/pdf` | `hr.files.read` | - | report rate, audited when it carries pay data |
| `salaryCerts.download` | `GET /payroll/salary-certs/{certId}/pdf` | `hr.files.read` | - | report rate, audited when it carries pay data |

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
