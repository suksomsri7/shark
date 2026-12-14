# HR VIS-5e — independent visual review r2 (3 Dec 2026)

Read-only review of `/root/qc/hr-vis5e-fix/` (1,709 cells, build 401c1d53d · FJcbMJ1E-dxgWXfofD702) against `/root/qc/hr-vis5e-merged/`. No code, server, DB or git writes. Scratch only under `/tmp/v5e-vr2/` (diff script `diff.py`, result `diff.json`, list of opened pictures `opened_u.txt`). Paths are relative to `/root/qc/hr-vis5e-fix/` unless they start with `/`.

## VERDICT: PASS WITH FOLLOW-UPS

- Every row of the r1 fix-now table is FIXED in the pictures, except the second half of row 2 (th year field), which is the known item (a).
- Privacy blockers: 0. No regression found.
- One new finding I would fix now if the round-2 builder is still open (N1, one en sentence); it does not block. Six cosmetic findings.

## Per-row result

| r1 row | result | picture(s) opened | what is seen |
|---|---|---|---|
| 1 native fields on settings | FIXED | `14-settings/owner-1440x900-th.png`, `-en.png`, `owner-390x844-th.png`, `-en.png`; `14v-settings-holidays/owner-1440x900-th.png` | Shift start/end and holiday date are the C0 fields («—» when empty); no «--:-- --», no «mm/dd/yyyy». Walker NATIVE-PICKER 186 → 0. Filled state not opened by me (press log: 13:05/21:35, «27 ธ.ค. 2569», "29 Dec 2026"). |
| 2 holiday dates/year by locale | PARTLY (= known a) | `14v-settings-holidays/owner-1440x900-en.png`, `owner-390x844-en.png`, `manager-branch-1024x768-en.png`, `14k-settings-keys-holidays/manager-payroll-1440x900-en.png`; th: `owner-1440x900-th.png`, `owner-390x844-th.png` | en: "Holidays 2026", "Add public holidays for 2026", "13 Apr 2026", "15 Jun 2026". th: «วันหยุด 2569», list «13 เม.ย. 69»; year FIELD still «2026» (unchanged, not worse). |
| 3 opening balance per-person buttons | FIXED | `press/B-fix-a/1-opening-save-owner-th-before.png`, `-after.png`, `1-opening-save-payroll-en-after.png`, `1-opening-zero-payroll-th-before.png`, `-after.png` | After the per-person «บันทึก»: «บันทึกยอดยกมาแล้ว» / "Opening figures saved", the row turns «กรอกแล้ว · ฉบับที่ 1» / "Entered · Version 1"; same for «ไม่มีรายได้ก่อนใช้ระบบ» (EMP-004) at 390 as payroll. No refusal text. |
| cancel-leave result | FIXED | `press/B-fix-b/2-cancel-ok-staff-th.png`, `2-cancel-refused-staff-th.png`, `2-cancel-ok-manager-en.png`, `2-cancel-refused-manager-en.png`, `2-cancel-notfound-en.png`, `-th.png` | Refusals in a red frame: «ใบลานี้ยกเลิกแล้ว» / "This leave request is already cancelled"; «ไม่พบใบลา หรืออยู่นอกร้านนี้» / "This leave request was not found in this shop". Success: row gets the «ยกเลิก» chip, no dialog left open (see N2). |
| R4 reverse-run flash | FIXED (see N1) | `press/B-fix-b/3-reverse-refused-payroll-en.png`, `3-reverse-ok-payroll-en.png`, `3-reverse-dialog-payroll-en.png`, `3-reverse-engine1-alert.png`, `3-reverse-engine1-status.png` | History view: red frame on refusal, black frame "Run reversed" on success, row chip "Reversed". Engine-1 run view: same two frames («กลับรายการแล้ว»). |
| 4 add-employee card | FIXED | `02-employees-add/owner-1440x900-th.png`, `-en.png`, `owner-1024x768-en.png`, `owner-390x844-th.png`, `-en.png`; `02-employees-add-nonowner/manager-390x844-en.png` | Card sits in the flow between the header and the tab strip; search, filters, switch and all rows are below it and fully visible at 1440, 1024, 390. |
| 5 roster dialogs cancel label | FIXED | `press/B-fix-a/5-hr-roster-generate-owner-en-1440.png`, `5-hr-roster-publish-confirm-owner-en-1440.png`, `…-manager-en-390.png` (both), `…-manager-branch-th-1440.png` (both) | en "Cancel / Create shifts", "Cancel / Publish" (1440 and 390); th «ยกเลิก / สร้างกะ», «ยกเลิก / เผยแพร่». |
| 6 hours view | FIXED as ruled | `11v-payroll-view-hours/owner-1440x900-th.png`, `-en.png`, `owner-390x844-en.png` | Block lists the selected period only (ก.ค. 2569 / Jul 2026) and carries the line «นับจากการกดเข้า–ออกงานและตารางเวลาประจำสัปดาห์ จึงอาจไม่เท่ากับตารางด้านบน» / "Counted from clock-in/out records and the weekly schedule, so these figures may differ from the table above". Figures still differ (184:00 vs «ทำงาน 0 ชม.») — now explained (see N5). |
| 7 payroll-branch on a view it may not use | FIXED | `11b-payroll-bank/payroll-branch-1440x900-en.png`, `payroll-branch-390x844-th.png` | Card "No access yet — contact the shop owner" / «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน»; sub-tab strip has no bank tab; no data. |
| 8 leave form | FIXED | `09-leave/owner-1440x900-th.png`, `-en.png`, `owner-1024x768-en.png`, `staff-1440x900-th.png`, `owner-390x844-th.png`, `-en.png`; `cov-09-leave/payrollSelf-1440x900-th.png` | Reason on its own full-width row, placeholder complete («เช่น พาลูกไปหาหมอ», "e.g. taking my child to the doctor"), button below. |
| 9 employee cards at 390 | FIXED | `02-employees/owner-390x844-th.png`, `02-employees-ended/owner-390x844-th.png`, `-en.png` | Second line wraps and shows the branch; «เปิดโปรไฟล์เต็ม» / "Open full profile" on its own line. Name link height not measurable by eye: walker TAP-44 on `hr-people-name-*` 348 → 0. |
| 10 en search placeholder | FIXED | `02-employees/owner-1024x768-en.png`, `02-employees-panel-widths/owner-1280x800-en.png`, `02-employees-add/owner-1440x900-en.png` | "Name · code · phone", whole at 1024, 1280 (panel open) and 1440. |
| 11 hub leave-row bar | FIXED | `01-hub/owner-1440x900-en.png`, `-th.png`, `owner-1024x768-en.png`, `manager-branch-1440x900-th.png`, `manager-1440x900-en.png` | ต้น: bar «กะบ่าย 12:00–20:00», leave type only in the status column. |
| 12 raw minutes | FIXED | `11a-payroll-open/manager-branch-1440x900-en.png`, `manager-branch-390x844-th.png`; `13c-report-time/owner-1440x900-th.png`, `-en.png`, `owner-390x844-th.png` | Run table "184 h 0 min" / «184 ชม. 0 นาที», header "Worked". Time report: every duration column one format («0 ชม. 18 นาที», "8 h 2 min"), headers without "(นาที)/(min)". |
| 13 leave + kiosk width | FIXED | `09-leave/owner-1440x900-th.png`; `08-kiosk/owner-1440x900-en.png`, `owner-390x844-en.png`, `kiosk-390x844-th.png`; `08-kiosk-pin/kiosk-1440x900-th.png`, `kiosk-390x844-th.png` | Tab strip on one row at 1440, content at full HR width. Kiosk header absent (debt O9, as ruled). |
| 14 «จัดการการเชื่อมระบบ →» | FIXED | `cov-01-hub/member-1440x900-th.png`, `cov-01-hub/kiosk-1440x900-th.png`, `01-hub/staff-1440x900-th.png`, `01-hub/staff-390x844-en.png` (before/after), `01-hub/payroll-branch-390x844-th.png`; still shown: owner, manager, manager-branch hub cells above | Hidden for member, kiosk, staff, payroll-branch; shown to owner and managers. |
| 15 «Onboarding checklist» on th | no change (ruling) | `02-employees-panel/manager-branch-1440x900-th.png` | As ruled. |
| 16 remove confirmation never pictured | FIXED | `02-employees-delete-confirm/owner-1440x900-th.png`, `owner-390x844-th.png`, `-en.png`, `manager-390x844-en.png` | The sheet is in the picture: «ลบ ปาล์ม ออกจากทะเบียน?» / "Remove ปาล์ม from the register?". «ยกเลิก» on en = known (d); 38 px = known (c). See N3. |
| plurals | FIXED where seen | `01-hub/owner-1440x900-en.png` ("1 day"), `03-employee-namfon-leave/manager-390x844-en.png` ("30 days / 0 days", was "30.0 days / 0.0 days") | — |

## New findings (by severity)

| # | class | picture | wrong | right |
|---|---|---|---|---|
| N1 | fix-now if the builder is still open, otherwise follow-up — not a blocker | `press/B-fix-b/3-reverse-refused-payroll-en.png` (press log steps 15, 14) | On the English page the new reverse-refusal flash is a full Thai sentence: «มีรอบจ่ายงวดหลังที่อนุมัติหรือจ่ายแล้ว — กลับรายการรอบงวดหลังสุดก่อน แล้วจึงกลับรายการรอบนี้». It comes from the constant `RUN2_TEXT.laterRun` (`src/lib/modules/hr/payroll.ts:2364` at 360810153); there is no en text for it in `src/messages/en`. Not in the builder's EN-THAI leftover list (walk cannot reach this state). | English sentence on en. |
| N2 | cosmetic | `press/B-fix-b/2-cancel-ok-staff-th.png`, `2-cancel-ok-manager-en.png` | A successful leave cancel shows no confirmation line; only the row chip changes to «ยกเลิก» (reverse run and opening balance do show one). | One success line, existing wording. |
| N3 | cosmetic | `02-employees-delete-confirm/owner-1440x900-th.png`; 390: `owner-390x844-th.png` | The «…» row menu stays open and un-dimmed above the dim layer beside the dialog (1440); at 390 the sheet lies over the still-open menu. | Menu closes, or sits under the dim layer. |
| N4 | cosmetic | `02-employees-add/owner-1440x900-th.png`, `-en.png` | Add card is right-aligned at ~560 px, the left half of the row is empty, and the card stands above the tab strip. | Ruling/taste; nothing is covered. |
| N5 | cosmetic | `11v-payroll-view-hours/owner-1440x900-th.png`, `-en.png` | Every person: table 184:00, block «ทำงาน 0 ชม.» / "worked 0 h" (explained by the new line, still odd to read); footnote says "OT shown is measured minutes" over an h:mm column. | Follow-up wording. |
| N6 | cosmetic | `01-hub/manager-1440x900-en.png` | "Requests awaiting approval 5 · 2 you can decide" pushes "View all" to its own row. | One row. |
| N7 | cosmetic (r1 list, same) | `press/B-fix-b/3-reverse-dialog-payroll-en.png` | Reverse dialog title and body right-aligned; «ยกเลิก» on en (known d). | — |

## Known items (a)–(f)

(a) unchanged (`14v-settings-holidays/owner-1440x900-th.png`, `owner-390x844-th.png`). (b) unchanged (`cov-09-leave/payrollSelf-1440x900-th.png`). (c) unchanged, seen only in the remove sheet. (d) seen in the remove sheet and the reverse dialog, not worse. (e) nothing beyond the list except N1. (f) not opened. None got worse.

## Privacy by eye — no violation

- manager / manager-branch / leave-read profile and panel: national id, SSO, bank = «ซ่อน — เฉพาะผู้ดูเงินเดือน» / "Hidden — payroll viewers only"; no Pay tab; documents tab refused by text (`03-employee-namfon/manager-1440x900-th.png`, `manager-branch-1440x900-en.png`, `leave-read-1440x900-th.png`, `manager-390x844-th.png`, `03-employee-namfon-docs/manager-1440x900-th.png`, `02-employees-panel/manager-branch-1440x900-th.png`, `03-employee-namfon-edit/manager-1440x900-th.png`). Date of birth and contact address visible as accepted in r1.
- manager pay run: only «งวดนี้มีรอบจ่ายแล้ว (ร่าง) — รายละเอียดของรอบนี้ไม่เปิดให้บัญชีของคุณ»; adjust view without amounts; reports fall back to three time/leave/OT chips; settings pay tab read-only text (`11a-payroll-open/manager-1440x900-th.png`, `11v-payroll-view-adjust/manager-1440x900-th.png`, `13b-report-payroll/manager-1440x900-th.png`, `14v-settings-pay/manager-1440x900-th.png`, `manager-branch-1440x900-en.png`, `manager-390x844-en.png`). Manager hours view = minutes only (`11v-payroll-view-hours/manager-1024x768-en.png`). manager-branch run = names + hours, no money.
- staff: hub two link cards; profile URL → own «ข้อมูลของฉัน»; me pages own data only (`01-hub/staff-1440x900-th.png`, `03-employee-namfon/staff-1440x900-th.png`, me cells below).
- member: one text card on the hub; me pages = «ยังใช้หน้า "ของฉัน" ไม่ได้»; admin slip 404; approvals empty (`cov-01-hub/member-…`, `cov-19a-me-requests/member-…`, `cov-22-me-profile/member-…`, `cov-12-slip-admin/member-…`, `cov-16-approvals/member-…`, `x5-me-unlinked/member-390x844-th.png`).
- kiosk: one «เปิดจอลงเวลา» card; kiosk screen = first names + position as accepted in r1; admin slip 404; me-pay unlinked card; approvals empty (`cov-01-hub/kiosk-…`, `08-kiosk/kiosk-390x844-th.png`, `cov-12-slip-admin/kiosk-…`, `cov-20-me-pay/kiosk-…`, `cov-16-approvals/kiosk-…`).
- payroll-branch: «Not including 3 employees whose pay you cannot view»; no bank / filing / opening tabs; history without Reverse (`11a-payroll-open/payroll-branch-1440x900-en.png`, `11v-payroll-view-history/payroll-branch-1440x900-en.png`, `13a-report-register/payroll-branch-1440x900-th.png`, `12-slip-admin/payroll-branch-1440x900-th.png`).
- Refusals: 37 files md5-identical to each other and pixel-identical to r1 (machine only).

## Regression sweep

Machine: `/tmp/v5e-vr2/diff.py` (Pillow, threshold 24/255 per pixel) over 1,811 PNG outside `press/` (1,715 cell/click pictures + 96 sheets): 64 identical · 1,388 same size with differences · 353 different height · 6 new names (roster click cells, new seed id). Almost every cell differs because the walk date moved 26 Nov → 2–3 Dec (dates in every header, period Jun → Jul 2026, attendance month Nov → Dec), so the pixel result ranks cells, it does not clear them.

Height changes not caused by a fix row, opened and explained:
- `06-attendance-month/*` −342…−367: December grid, future days have no detail rows (`owner-1440x900-th.png`, `staff-390x844-th.png`).
- `17-me-today/*` −140: 3 Dec has no shift for the staff viewer (`staff-1440x900-th.png`, `staff-390x844-en.png`).
- `11v-payroll-view-hours/*` −120…−406: one period instead of two (row 6).
- `11y-payroll-run-fit`, `11a`, `11d-*`, `x1`, `x2`, `11v-history`, `11v-ytd` ±4…±180: other period/seed text lengths («ร่าง · เตือน 12», reason lines) — before/after pair `11y-payroll-run-fit/owner-1280x800-th.png` opened, layout identical.
- `01-hub` payroll viewers −68, `cov-01-hub` −68: connections link gone (row 14). `08-kiosk` 1440 −16…−56 and `09-leave`: one-row tab strip (row 13/8).
- `02-employees*` at 390 +336…+544 and `02-employees-add*` +382…+1,021: wrapped card rows (row 9) and in-flow card (row 4).
- `15-law*` th −16…−29: shorter date line. `10-requests` th +20, `04-roster` ±16: seed text.

Unchanged-role sample by page group (new folder; all read as before, nothing cut, covered or untranslated beyond the known lists): hub (owner th/en 1440, en 1024, manager en, manager-branch th, staff th + 390 en, payroll-branch 390 th) · employees (list owner en 1024/1280, leave-read th, panel manager-branch th, profile manager / manager-branch / leave-read / staff, tabs docs / leave / pay / history, edit manager, 390 manager) · attendance (day owner th + manager-branch 390 en, month owner th + staff 390, corrections manager en) · roster (owner en, manager-branch th, owner 390 th) · kiosk (owner, kiosk, 1440 + 390) · leave (owner, staff, payrollSelf) · requests (owner en, manager th, owner 390 th) · payroll (run owner th, payroll-branch en, manager th, manager-branch en/390, owner 390 en; drawer; bank owner th; history payroll-branch en; ytd owner en; pay setup payroll th; adjust manager th; hours owner/manager; slip payroll-branch th; x1 approved) · reports (time owner th/en/390, register owner en + payroll-branch th, payroll owner th + payroll 390 en + manager th) · settings (shifts, holidays, leave types en, rules manager-branch th, pay manager th/en/390, lifecycle th, connections en, law 390 th) · me (today, week, requests, leave form, advance form, pay, slip, profile — staff 390 th/en; member / kiosk / owner unlinked) · approvals (owner en, staff 390 th, member, kiosk).

Result: no regression found.

## Counts

- Opened and read by me: **154 distinct pictures** — 128 walk cells of the new folder (by width: 1440 ×75, 390 ×44, 1024 ×7, 1280 ×2; th ×75, en ×53; viewers: owner 59, manager 18, staff 15, manager-branch 10, payroll-branch 7, kiosk 6, member 6, payroll 2, leave-read 2, payrollSelf 1, manager-payroll 1 — figures ±1 per viewer), 22 press pictures, 4 previous-round pictures for before/after. Tall pictures were read as native-size tiles; in the role sweep only the first 1,000 px of each 1440 picture was read.
- Compared by machine only: the remaining ≈1,580 of the 1,709 cells (and the 96 sheets, 37 refusals).

## Not judged

- `/root/qc/hr-vis5e-fix2/` (round 2 delta) — not part of this read.
- Mockups (`design-hr/NN-*.body.html`) were not re-opened this round; judgement is against r1's accepted states.
- Filled shift/holiday fields and the forced fallback (`press/B-fix-b/4-*.png`) — press log only. Real Firefox/WebKit fields.
- Tap sizes (name link ≥ 44 px, 38 px dialog button) — walker numbers, not measured by me. Sticky bars — full-page shots.
- Viewers key-all / key-branch, widths 1366 and 1536, 1024-th on most families: machine only.
- Hub tile «ยังไม่มา 7» beside rows marked «ขาด» (`01-hub/manager-branch-1440x900-th.png`, shot near 23:00 walk time): cannot tell rule from time-of-walk; r1 pictures were taken at another hour.
- Whether the reverse refusal has other Thai-only reasons besides `laterRun` (only this one was pressed).
