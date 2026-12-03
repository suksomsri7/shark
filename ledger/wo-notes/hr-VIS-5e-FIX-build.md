# HR VIS-5e — fix round, step 2 (builder) · 2 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start dd1e74526 · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-fb/`.
No oracle, `scripts/`, `prisma/` or `.env*` edit · no push.

| sha | what |
|---|---|
| b8095087b | all rows |
| 401c1d53d | people header keeps its one-line summary at 1024 en · ended chip spacing at 390 · comment placement (vis-5b S10) |

Head of the source and of the final build: **401c1d53d**, BUILD_ID **`FJcbMJ1E-dxgWXfofD702`** (a first build `Y12YUAjZHN3WeA45Dk-0V` = b8095087b was used to look at the pictures and try the presses; everything below ran on the final one).

## Rows
Pictures relative to `/root/qc/hr-vis5e-fix/`; presses in `press/B-fix-a`, `press/B-fix-b` (press.jsonl + png).
| row | files | verified by | result |
|---|---|---|---|
| 1 | hr/settings/page.tsx | A-S16 · 14-settings owner 1440/390 th · NATIVE-PICKER 186 → 0 · presses: 13:05/21:35 stored 785/1295 (owner th, owner en with the forced fallback, manager en 390) | done |
| 2 | hr/settings/page.tsx | A-S17 · 14v-settings-holidays manager-branch 1024 en (owner 1440 + 390 th/en read on the first build, page unchanged since) · presses: holiday stored on the picked day ×3 | done except the th year FIELD («2026» beside «วันหยุด 2569»): see "Needs a ruling" |
| 3 | payroll-opening-actions.ts · payroll-opening-ui.tsx | D-S4 D-F7…F11 · presses: save + zero, owner th/en, payroll en/th (390): one row each, right values | done |
| cancel leave (B2) | hr/actions.ts · approvals/page.tsx · messages | D-S3 D-M1 D-F1…F3 · presses staff th, manager en: success, refusal from a stale second tab, refusal with the row still listed (pressed twice, th + en) | done |
| reverse run (B11, R4) | payroll-actions.ts · payroll/page.tsx · payroll-ui.tsx | D-S5 D-F5/F6 F-R4 · presses ?view=history owner th + payroll en (refusal, run untouched), payroll en (success); engine-1 run view owner th (refusal + success, the shop setting was flipped for the press and put back) | done |
| R3, R5 | messages | D-M1 (en ≤ 100 characters · failed = th of `hr.run2.failed`) | done |
| 4 | ui.tsx | 02-employees-add owner 1440 th/en, 390 th/en · presses owner/manager 1440 + 390: tab strip below the card, button does not move, employee stored | done |
| 5 | ConfirmDialog.tsx · roster-ui.tsx · messages | F-R5 F-C5 · presses owner en 1440, manager en 390, manager-branch th: label, closes, confirm works | done |
| 6 | payroll-ui.tsx · messages | 11v-payroll-view-hours owner 1440 th/en, 390 en: one period + one line naming the source | done (new th sentence, below) |
| 7 | payroll/page.tsx | F-R7 F-C7 · 11b-payroll-bank payroll-branch 390 th · presses th/en | done |
| 8 | ui.tsx | 09-leave owner 1440 th, 390 th/en · staff 1440 th | done |
| 9 | ui.tsx | 02-employees owner 390 th · 02-employees-ended owner 390 th/en · TAP-44 warnings for `hr-people-name-*` at 390 gone | done |
| 10 | messages/en | 02-employees owner 1024 en · 02-employees-panel-widths 1280 en | done |
| 11 | hub-ui.tsx | F-R11 · 01-hub owner 1440 th/en | done |
| 12 | payroll-run-ui.tsx · reports-ui.tsx · messages | F-R12a F-R12b F-C12 · 11a manager-branch 1440 en, 390 th · 13c owner 1440 th/en | done |
| 13 | leave/page.tsx · kiosk/page.tsx | 09-leave 1440 th · 08-kiosk 1440 en (first build), 390 en · 08-kiosk-pin 1440/390 th | done |
| 14 | sys/[id]/page.tsx | F-R14 · cov-01-hub member, kiosk · presses: shown to owner, manager; hidden from member, kiosk, payroll, staff (th + en) | done |
| 15 | — | — | no change (ruling) |
| 16 | tool | 02-employees-delete-confirm owner 1440 th, 390 en: the sheet is in the picture | done (two findings about the sheet, below) |
| plurals | messages/en | F-P1 · 57 places, th byte-identical | done |

## Decisions of the builder
- After a refusal Next keeps the client state of the page, so an open ConfirmDialog would stay over the message. The redirect carries `at=<ms>` and the dialog's `key` uses it (approvals page, reverse dialog). The shared dialog itself is not changed beyond `cancelLabel`.
- The reverse result returns to the view where it was pressed (engine-1 shop: run view · otherwise `?view=history`).
- Row 6: the two blocks have different sources (table = roster, stored results, leave, holidays; block = raw clock records + weekly schedule). The nearest existing sentence «นับจากผลลงเวลาที่ระบบบันทึกแล้ว» would be wrong for the block, so one new sentence: th «นับจากการกดเข้า–ออกงานและตารางเวลาประจำสัปดาห์ จึงอาจไม่เท่ากับตารางด้านบน» · en "Counted from clock-in/out records and the weekly schedule, so these figures may differ from the table above".
- No new access for anybody; every guard and its order is as before. `hr.payroll.reverse` refusals still throw (D-F6).

## Suites (lane DB, forced)
- **qc-hr-vis-5e 123/123** ×2 forced + unforced on 401c1d53d (start of the round 102/123, from the oracle notes; not re-run by me).
- On 401c1d53d, all green: vis-5a 42 · 5b 34 · 5c 43 · 5d 28 · priv-2 47 · priv-3b 20 · leave-3 53 · preprod-1 57 · h1.2 73 · h1.3 63 · h3.3 51 · h3.4 85 · h3.4-ytd 44 · h3.6 62 · h3.7 68 · h3.8 78 · h3.9 60 · h4.1 47 · h4.3 45 · h4.4 86 · h4.5 90 · h4.6 69 · h4.8 48 · hf-sso 41 · hf-hr-privacy 194 · attendance · hr · bulk-ops · leave-booking · payroll · payadjust 27 · payroll-reverse · roster · booking-hours-hr · calendar · approval · approval-wiring · approval-edit · crm-c3.3 · crm-c0.3 · ai-proposals · ai-tools · chat-staff-perms · account-cpa.
- Only on b8095087b (the later commit changes classes in `ui.tsx` and one comment), green: preprod-1b 25 · money-2 57 · h0.1 67 · h0.2 58 · h0.3 37 · h0.6 55 · h0.7 74 · h1.1 81 · h2.1 90 · h2.2 60 · h2.3 79 · h2.4 68 · h2.5 79 · h2.6 56 · h2.7 94 · h2.9 58 · h2.10 57 · h2.11 70 · h3.1 58 · h3.2 64 · h3.5 53.
- Known reds, same as before the round: priv-3 27/28 (S4) · h0.5 67/71 (S6.2 S6.4 S6.5 S6.7, QC4 child) · h4.2 56/57 (S1.7) · qc-nav-functions (S5 HOTEL/BOOKING).
- Reds of mine, fixed: vis-5b S10 (a comment line on the system page). Red only while the walk seed was up, green on the clean base: h1.3 S7.x, h3.3 S8.5, h3.4 S4/S6.
- fitness + fitness-hr with and without DB env rc 0 before each source commit · typecheck rc 0 on both heads (exit code file `scratchpad/v5e-fb/log/tc.rc`).

## Walk
1,709 cells, all on the final build, before any press on it: HTTP 200 ×1,662, 404 ×47 (refusals / coverage, as before). Failed cells 549 → 389.
| rule | before | now | what is left |
|---|---|---|---|
| NATIVE-PICKER | 186 | 0 | |
| INV-LEAK | 29 | 0 | |
| STATE-CLICK · HSCROLL-EL | 18 · 1 | 0 · 0 | |
| EN-THAI | 405 | 384 | 299 single-letter avatars · 39 seed notes, checklist titles, test address (18 «ค่าเสียหาย:» · 9 bow · 9 jay · 3 address) · 9 shift names (roster) · 9 register headers (OQ8) · 9 leave-preset law sections · 9 `/app/approvals` body · 9 «ยกเลิก» in the remove dialog on en (follow-up ruling; visible now that #16 works) · 1 checklist titles (14k life) |
| TAP-44 | 82 | 6 | the confirm button of the shared ConfirmDialog is 38 px high at 390 (remove sheet, first time pictured) |
| PAGE-CRASH · CLICK-ERROR | 1 · 1 | 1 · 1 | «กลับหน้าแรก» of an unlinked member → `/app` 500 (`calendar.event.read`), outside HR, known |
| EXPECT-TEXT | 0 | 1 | cov-02-employees ran at 02:29 Thai time on 3 Dec, the seeded leave was 2 Dec; re-walked after a new seed: green (the folder holds the green cell) |
`--selftest` 34 checks, failed [].

## Presses on the final build
- This round: `press/F/fix.mts`, 42 + 24 steps, 0 failed; no 5xx, page error or «Functions cannot be passed».
- The lane scripts again: A 75 rows without error · B 51/54 + 1/3 · C 15/26 + 57/64. Not green: A6b (known script order) · B «A1 create draft» and its three followers: creating November was refused on the page with «ชั่วโมงทำงานของงวดนี้ยังไม่พร้อม»; in the November round the same step created October. I read it as the new month's seed (unresolved hours), the create path is untouched; not traced further · C the documented set (business refusals with correct field values, `selfclock-*` obsolete, `line-manager-th`) (`p3-self-leave-staff-th`: the script picks a weekend, refused as «เป็นวันหยุดทั้งหมด», red in the November round too).
- Server log: 7 errors, all `calendar.event.read` on `/app`.

## Needs a ruling
1. **Holiday year field on th** (second half of visual r1 row 2, "field shows 2569, submits C.E."): `HrYearField` would do it, but the judge `aSettingsPageOk` (A-S16, also vis-5d through vis5eOk) allows on this page only the three listed inputs and the `formatThaiDate(h.date)` / `year + 543` lines. Hunk refused: `<input name="year" type="number" min={2000} max={2999} defaultValue={year} … data-testid="hr-settings-holiday-year" />` → `<HrYearField name="year" defaultValue={String(year)} testId="hr-settings-holiday-year" …/>`. Not done.
2. **ConfirmDialog buttons 38 px** at 390: `cDialogOk` allows only `cancelLabel`. The dialog is shared by every module.
3. Leave form shown to a linked employee without `hr.leave.request` (payrollSelf): pressing it is a 500 page (`requestLeaveAction` throws ForbiddenError). Same family as the `actions.ts` debt list; not touched. Overlapping leave dates give the same 500.

## Not verified
- Creating a November pay run (B «A1», above): cause assumed, not traced.
- Real Firefox/WebKit date fields (the fallback was forced in Chromium).
- About 60 pictures opened by me; the rest only machine-checked.

## Clean-up
`seed-hr-walk --down` after the presses reports 3 changed base rows; `seed-hr-qc` 34/34, then `--down` residue 0. The approval policy made for the cancel presses and its requests were deleted. Server stopped (port 3271 closed), no unit left.
Seeding on a new day: renew the base first (`scratchpad/v5e-fb/reseed.sh`); with an older base the walk seed fails at the October pay run.
