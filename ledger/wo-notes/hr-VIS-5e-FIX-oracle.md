# HR VIS-5e — fix round, step 1 (oracle writer) · 2 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · base head e6e03919b · lane DB ep-nameless-sea. **Follow-up after the rulings: §8 (counts there win over §7).** Only `scripts/` and these notes changed; every hunk is marked `ORACLE-EDIT (HR VIS-5e · controller) 2 Dec … ◂`. Red output: `hr-VIS-5e-FIX-red.txt`. New checks: `scripts/qc-hr-vis-5e-fix-lib.mts` (ids `F-*`, run at the end of `qc-hr-vis-5e`).

## 1. Row → check
| row | check | base | what decides |
|---|---|---|---|
| 1, 2 | A-S16 · A-S17 (exist) | RED | — |
| 3 | D-S4 · D-F7…F10 (exist) | RED | — |
| cancelLeave / reverseRun results | D-S3 · D-S5 · D-F1 · F3 · F5 (exist) | RED | — |
| R3, R5 | D-M1 (extended) | RED | en of the 10 codes: no Thai, ≤ 100 characters · `hr.leave.cancelMsg.failed`: th = an existing th message value (candidate: `hr.run2.failed` «ทำรายการไม่สำเร็จ — กรุณาลองอีกครั้ง»), en short |
| R4 (B11 on screen) | **F-R4** | RED | presses the real v1 reverse dialog of the rendered payroll page (engine-1 shop, engine-2 shop `?view=history`), follows its redirect, reads the page that opens |
| 5 | **F-R5** · control F-C5 | RED · GREEN | RosterBoard with the dialogs open, th + en; shared dialog without the prop stays «ยกเลิก» |
| 7 | **F-R7** · control F-C7 | RED · GREEN | 8 viewers × 7 views × engine 1/2; sub-nav lists pinned (no new access) |
| 11 | **F-R11** | RED | rendered bar text of a leave row, th + en; leave type still in the status column |
| 12 | **F-R12a** (time + OT report) · **F-R12b** (branch manager's run table) · control **F-C12** (files) | RED · RED · GREEN | one format per column, right values · screen header without «(นาที)» / "(min)", file header unchanged (§8) |
| 14 | **F-R14** | RED | 14 viewers × th/en against the destination's own actions |
| plurals | **F-P1** · judge controls X-N11 | RED · GREEN | 57 counted places, n = 0/1/2/7 rendered by next-intl |
| 16 | walker `--selftest` (+2), matrix EXPECT-TEXT | — | §3 |
| R1 | inventory + control script · **F-C1** (rendered, follow-up) | GREEN | §3 · §8 |
| 4, 6, 8, 9, 10, 13 | walker / visual reviewer | — | §4 |
| judges opened | F-N1 · A-N1 · X-N11 (controls) | GREEN | §2 |
| residue | F-Z1 | GREEN | — |

## 2. What was opened, and how far
Files already writable and unchanged in rule: `hr/leave/page.tsx`, `hr/kiosk/page.tsx`, `ui.tsx`, `hub-ui.tsx` (A) · `hr/payroll/page.tsx`, `payroll-ui.tsx`, `payroll-run-ui.tsx`, `reports-ui.tsx`, `attendance-pay-ui.tsx` (B) · `roster-ui.tsx` (C) · new keys under the lane blocks.
1. **`src/components/ui/ConfirmDialog.tsx`** (row 5; the cancel label is hard-coded there, the file had no lane) → lane C through `cDialogOk`: every hunk `HR VIS-5e · C … ◂`; exactly one optional prop `cancelLabel?: string;`, default «ยกเลิก» (`cancelLabel = "ยกเลิก"` + `{cancelLabel}`, or `cancelLabel` + `{cancelLabel ?? "ยกเลิก"}`); undoing it must give the base file. Every other change is refused (pending text, classes, close behaviour, another prop). vis-5d I4 skips the file only when this judge accepts it.
2. **`sys/[id]/page.tsx`** (row 14): `aSysLineOk` accepts one more replaced line, `{!isChat && unitCount > 1 && (` → the same + ` && (sys.type !== "HR" || <identifier | evaluate(…)>) && (`. Other modules keep their link. The added `const` line must name `"HR"` (existing rule).
3. **en values of existing keys**: `vis5eEnPluralOk` now covers every key of the A/B/C blocks (was 12 keys): `{n} days` → `{n, plural, one {# day} other {# days}}`. Reversible, so nothing else on the line can move; verb agreement inside the branch is allowed (`# day needs` / `# days need`). th never. `hr.leave`, `hr.slip`, `hr.law`, `hr.settings`, `hr.apiKeys` stay closed.
4. **`hr.people.search` en** (row 10), this key only: shorter than today, ≤ 22 characters, plain Latin text. th never.
5. C-S2 and B-L5 read through (3) (`hr.run2.excluded` may carry the plural and still counts as the constant's key).

## 3. Tools
- **#16**: `fill()` only knew letters, so `{emp.fill1}` was left in the selector without an error. `fillTpl` (walk-hr-lib) takes digits and throws when any `{…}` is left. `02-employees-delete-confirm` now also requires the sheet `hr-people-remove-{emp.fill1}-sheet` with the name «ปาล์ม». `--selftest` 34/34 (17 + 17), `--dry` 0 errors, 1,709 shots.
- **R1**: the 16 `hr-run2*` rows seen in the walk lose `payrollSelf` (wo → VIS-5e, note with the citation). Control `scratchpad/v5e-fix/inv-ps-ctl.mjs`: payrollSelf 16 leaks → 0; member 16, staff 16, manager 11 unchanged; `hr-run2-minutes` still hidden from payrollSelf.
  Follow-up: 6 of the 7 further rows corrected too, `hr-run2-excluded` left as it was (§8). `hr-we-*`, `hr-markpaid-*`, `hr-pay-giveback-*` still list `payrollSelf`; they will be INV-LEAK if a payrollSelf cell ever shows them.

## 4. For the walk and the visual reviewer (no static check)
4 add card pushes the list down, 1440 + 390, owner and manager · 6 hours view: one period, figures agree or one line names the source · 8 reason on its own row, th 1440 and 390 · 9 cards at 390: second line wraps, name ≥ 44 px, "Open full profile" on its own line · 10 placeholder not cut at 1024 and at 1280 with the panel open · 13 leave and kiosk at the normal HR width, tab strip on one row at 1440 · 5 also by a press on en · 16 the sheet picture.

## 5. Notes for the builder
- **B11**: `PayrollRunSection` (which draws the existing flash) returns null for an engine-1 shop and is not on `?view=history`. Redirecting with `r2=` alone shows nothing there; the page must draw the same `r2Flash` in those views, once only (F-R4 counts the lines). No function captured by an inline `"use server"` closure (vis-5a A1/A2).
- Row 7: the line must be the wording of `hr.hub.noAccess` or `hr.ytd.err_NO`. `hr.payadj.noAccess` does not count: it tells a payroll viewer that they may not see salaries.
- Row 12: 0 must use the same format as the other cells of its column.
- Plurals: the value passed must be a number or a numeric string; "—" would print NaN. `#` groups thousands (1,000).
- `hr.leave.cancelMsg.*` en must not be placeholders; D-M1 cannot read meaning.

## 6. Rulings
All three questions of step 1 are answered (brief, "Rulings after step 1"): row 14 confirmed as F-R14 has it · R1 the 7 further rows after a check (§8) · row 12 the screen header changes at render time (§8).

Not covered by the rulings, so closed: en plurals outside the A/B/C blocks ("1 days left" on the leave page = `hr.leave`, `hr.slip`, `hr.salaryCert`, `hr.law`, `hr.settings`, `hr.apiKeys`) · the third roster dialog (copy last week) and every other ConfirmDialog in HR still say «ยกเลิก» on en (`cancelLabel` can be passed there, nothing requires it) · the pending text «กำลังทำรายการ…».

## 7. Runs
| | base (e6e03919b src + this oracle) | simulated builder |
|---|---|---|
| qc-hr-vis-5e | before my edits 96/109; now **101/122** forced ×2 and unforced, same list | **122/122** |
| vis-5a · 5c · 5d | 42/42 · 43/43 · 28/28 | same |
| vis-5b | 32/34 (M1, F5) | same |
| priv-2 · priv-3 · priv-3b | 47/47 · 27/28 (S4, known on the branch) · 20/20 | same |
| h0.1 · h0.2 · h2.5 · h3.6 · h3.9 · h4.3 | 67 · 58 · 79 · 62 · 60 · 45, all green | same |
| h3.1 · h3.4 | 58/58 · 85/85 (after the ORACLE-EDITs below) | same |
| leave-3 · preprod-1 · hf-hr-privacy | 53 · 57 · 194, all green | same |
| h4.2 | 56/57 (S1.7) | same |
| h0.5 | 67/71 (S6.2 S6.4 S6.5 S6.7) | 66/71 (+ S6.6: the throwaway tree has no `.env.qc4`) |
| qc-nav-functions | 10/11 (S5, known) | same |
| only on the simulation | — | green: preprod-1b, h0.3, h0.6, h0.7, h1.1, h2.1–h2.4, h2.6, h2.7, h2.9–h2.11, h3.2, h3.3, h3.4-ytd, h3.5, h3.7, h3.8, h4.1, h4.4, h4.5, h4.6, h4.8, hr-roster, payroll-reverse, hr-payadjust, approval, approval-wiring |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | rc 0 | — |

Red on base: A-S16 A-S17 D-S3 D-M1 D-S4 D-S5 D-F1 D-F3 D-F5 D-F7 D-F8 D-F9 D-F10 (the 13 from before) + F-P1 F-R11 F-R12a F-R5 F-R12b F-R7 F-R14 F-R4. Residue none.

Reds in older suites, checked against the untouched head (throwaway worktree at e6e03919b):
- **vis-5b M1, F5**: same on the untouched head. The fixture shop has no employee that meets the "talk" pattern this month (report: 0, page: 0), so the non-empty premise fails. Cause proven and fixed in §8.
- **h4.2 S1.7**: same on the untouched head. It wants its own marker on hunks other tickets wrote (overview-ui, roster-ui, pages). Older than this round; not touched.
- **h3.1 S1.7**: red on the untouched head, caused by the 27 Nov inventory edit (`hr-we-summary`, `hr-we-day-*` got wo VIS-5e). Fixed here together with h3.4 S1.9, which this round's R1 edit would have broken: both read `vis5eWasWo` (the note's «(was wo X)»), nothing else.
- **h0.5 S6.x**: its backfill child goes through `qc4.sh` to QC4 while the fixtures are on the lane DB, so it finds nothing (changed 0). Lane artefact; run it on QC4.

Simulated builder: every row implemented in a throwaway worktree (removed), `hr-VIS-5e-FIX-sim.diff.txt`. It shows that the judges let each row through; it is not a prescription and its en texts are placeholders. Rows 4, 6, 8, 9, 10, 13 were never looked at on a screen.
Mutants on the simulation, each caught: link rule with only the create key (F-R14) · no flash on engine-1 shops (F-R4) · no-access line by the wrong gate (F-R7) · raw «0» kept (F-R12a) · bar with clock-in text (F-R11) · publish dialog not translated (F-R5) · long en placeholder (C0-S5, C-S2).

Not run: build, server, the walk (so the #16 picture does not exist yet), the remaining suites of the picker list (attendance, booking, calendar, payroll, AI, CRM, chat, account).

## 8. Follow-up (2 Dec, after the rulings)
**R1.** Each of the 7 rows checked in `payroll-run-ui.tsx` and by rendering (F-C1: payroll-key viewer, the same keys linked to an employee, and a branch-limited payroll viewer; draft + drawer + flash, empty period, approved).
- Corrected: `hr-run2-flash`, `-create`, `-drawer`, `-doclink-*`, `-pay`, `-reverse`. Payroll and payrollSelf see identical ids.
- **Left out: `hr-run2-excluded`.** It needs `excludedHeadcount > 0` = rows outside the viewer's branches; `payroll` and `payrollSelf` have every branch, so the number is always 0 for them (payroll.ts:3276). Only the branch-limited payroll viewer sees it (control in F-C1). `hiddenFor: payrollSelf` is right there. Its `roles` still lists `payroll`; not changed.
- `hr-run2-minutes` stays hidden (managers only).
- Control script: payrollSelf 22 leaks → 0 · member 22, staff 22, manager 16 unchanged · excluded and minutes still reported.

**Row 12 header.** F-R12a also wants, for every minute column of the time and OT report (th, en), the catalog label without its trailing «(นาที)» / "(min)", and every other header unchanged («สาย (ครั้ง)» keeps its bracket). F-C12 also pins the header row of reportTable and of the CSV text to the catalog labels; `reports.ts` and `reports-rules.ts` stay byte-identical. No judge had to be opened: `reports-ui.tsx` is lane B. For the builder: a Thai literal or regex there is refused by B-L1; strip a trailing bracket for keys ending in `Min` instead (simulation). The OT report's th header «นาทีที่อนุมัติ» has no bracket, so the ruling does not reach it; it still says "minutes" over an hour value (en "Approved (min)" → "Approved").

**vis-5b M1, F5: the fixture depends on the day of the month; the product is right.** The month card lists a person from 3 late or 2 absent days in the current month (`HR_PATTERN_THRESHOLD`). The fixture makes a3 late on the three days before today and drops those outside this month, so on the 1st–3rd nobody reaches 3. Card and report agreed at 0; only the premise "at least one row" failed.
Same code, same database, only the clock moved (`QC_VIS5B_NOW`; log `scratchpad/v5e-fix/log/clock-proof.txt`):
| clock | result |
|---|---|
| real, 2 Dec | 32/34 · M1 F5 |
| 1 Dec · 3 Dec | 32/34 · M1 F5 |
| 4 Dec | 34/34 |
| 30 Nov | 34/34 |
| new default, 15 Dec 14:00 | 34/34 |

Fix: the suite runs on the 15th of the current Bangkok month, 14:00. Only `Date` in the process moves; fixture, premises and rules are unchanged; slug and tag keep the real clock. `QC_VIS5B_NOW=real` or an ISO instant replays any day.

**Runs.**
| | base | simulated builder |
|---|---|---|
| qc-hr-vis-5e | **102/123** forced ×2 and unforced (the same 21 reds as §7) | **123/123** |
| vis-5b | 34/34 | 34/34 |
| vis-5a · h3.1 · h3.4 · h3.9 | 42 · 58 · 85 · 60, all green | same |
| h3.7 (rows on the same page) | 68/68 | — |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | rc 0 | — |

Mutant on the simulation: bracket stripped by column name instead of `…Min` (takes «(ครั้ง)» away, leaves OT headers) → F-R12a red. `hr-VIS-5e-FIX-sim.diff.txt` now includes the header change.
