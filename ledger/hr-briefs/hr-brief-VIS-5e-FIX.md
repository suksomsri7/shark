# VIS-5e — fix round (controller, 2 Dec 2026) · one tree, one branch, oracle edits first, then ONE builder

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` (head e6e03919b) · lane DB ep-nameless-sea · port 3271.
Read: `hr-brief-COMMON.md` → `hr-brief-VIS-5e-LANES.md` (wrappers, typecheck/build rules, marker rules, "Step 2") → `wo-notes/hr-VIS-5e-visual-r1.md` (fix-now table; on session/hr, i.e. `/root/projects/shark-hr-merge/ledger/…`) → `wo-notes/hr-VIS-5e-D-oracle.md` (lane D contract; on the branch) → this file (wins over all of them).
No push, no production, no `.env*` reading/editing, no edits in any other tree, kill by PID only. TRIPS shares the machine: one heavy job at a time, always through `iso.sh` + the gate lock; typecheck needs MemAvailable ≥ 15 GB, build ≥ 17 GB.

## Rulings (final — do not reopen)
| # (visual r1) | lane | what to do |
|---|---|---|
| 1, 2 | A | settings page: C0 fields for shift start/end + holiday date; holiday dates and year by locale (A-S16/A-S17) |
| 3 | D | opening balance per-person buttons, bound ids (contract D2) |
| — | D | `cancelLeaveAction`, `reverseRunAction` return codes (contract D1/B11). Scope stays at these two. The other throwing spots in `actions.ts` (72, 84, 193, 200, 226, 436) are debt |
| R3 | D | `hr.leave.cancelMsg` en = short English |
| R4 | B | result of reverseRun shown through the payroll page's existing flash (`RUN2_MSG` / `hr.run2.*`), hunk tagged B |
| R5 | D | `failed` uses a Thai sentence that already exists in the product; none suitable → stop and ask |
| 4 | A | add-employee card in the page flow (pushes the list down); never covers search, filters or rows |
| 5 | C | roster publish AND generate dialogs: cancel label by locale ("Cancel" / «ยกเลิก») |
| 6 | B | hours view: the attendance block shows the selected period only; if its figures come from another source than the table, one line says so (existing wording preferred; a new th sentence is allowed here, short) — the two may not contradict silently |
| 7 | B | payroll-branch opening a view it may not use: a no-access line (existing wording), not an empty page. No new access |
| 8 | A | leave form: reason on its own full-width row |
| 9 | A | employee cards at 390: second line wraps, name link ≥ 44 px, "Open full profile" on its own line |
| 10 | A | shorter en search placeholder |
| 11 | A | hub bar text on a leave row = shift + time only |
| 12 | B | no raw minutes: run table and time report use one hours/minutes format per column. CSV/XLSX values do NOT change |
| 13 | A | leave and kiosk pages: tab strip and content at the normal HR content width. Kiosk header (O9) = debt |
| 14 | A | «จัดการการเชื่อมระบบ →» hidden exactly when the destination would refuse the viewer (use the destination's own rule, do not invent one) |
| 15 | — | no change (mockup wording) |
| 16 | tool | walker state `02-employees-delete-confirm` (placeholder `{emp.fill1}` not resolved) |
| R1 | tool | payrollSelf = payroll officer → inventory `hr-run2*` (16 rows) lose `payrollSelf` from `hiddenFor`, same method and controls as the attendance rows |
| plurals | A/B/C | remaining en plurals ("1 times/days/shifts/changes") → ICU plural, en only, th byte-identical |

Everything in the reviewer's COSMETIC list stays out of this round.

## Step 1 — oracle writer (only `scripts/`, `ledger/wo-notes/`)
1. Re-run `qc-hr-vis-5e` on the head (the suite was not re-run after the last one-line cast). Expected 96/109, the 13 listed reds.
2. R1 inventory; #16 walker; plural exception widened to every key of the three lanes' blocks, en only, th byte-identical, with a negative control.
3. Check that the file/hunk judges ALLOW the builder to do every row above and nothing wider: in particular `hr/leave/page.tsx`, `hr/kiosk/page.tsx`, the HR branch of `sys/[id]/page.tsx`, the flash hunk in `hr/payroll/page.tsx` + `payroll-ui.tsx`, the new message keys. Open only what is missing, narrowly.
4. Add checks, red first, for the rows that can be judged by rendering or pure functions: 5, 7, 11, 12 (incl. CSV unchanged), 14 (viewer matrix), B11 display. Rows 4, 6, 8, 9, 10, 13 are judged by the walk and the visual reviewer; put them on the walker list, do not fake a static check.
5. Older suites must stay as before; every red has the right reason. Notes `ledger/wo-notes/hr-VIS-5e-FIX-oracle.md` + red output. Commit.

## Step 2 — builder (never `scripts/`)
All rows, then LANES "Step 2" in full: suites, typecheck 0, ONE build, full matrix walk into `/root/qc/hr-vis5e-fix/`, real presses on the final build: per-person opening buttons as owner and as payroll; cancel leave (success + a refusal); reverse run (success + refusal); shift and holiday fields; both roster dialogs; add employee at 1440 and 390. Open the picture of every row yourself. `seed-hr-walk --down`, server stopped. Notes `hr-VIS-5e-FIX-build.md`.

## Step 3 — independent
Visual reviewer r2, code reviewer + hunter for lane D (results of actions changed) → controller merges into `session/hr`.

## Rulings after step 1 (controller, 2 Dec 2026 · oracle head 50e35aa8b)
- **Row 14 confirmed:** hide the link when both the link and the unlink action would refuse the viewer (F-R14 as written). The destination page itself is not changed.
- **R1:** the 7 further `hr-run2*` rows get the same correction, after checking each one is visible to `payroll` by design.
- **Row 12:** the SCREEN header must not say "(นาที)" / "(min)" over hour values. Change it at render time in the lane B page; the frozen column file and CSV/XLSX headers and values stay byte-identical.
- **vis-5b M1, F5:** find the cause and prove it on another date; a date-dependent fixture is made deterministic without loosening the rule.
- **Follow-up after production, not this round:** en plurals outside the A/B/C blocks; «ยกเลิก» on en in the other HR dialogs (copy week etc.).
- **R4, builder:** the page draws the flash itself on engine-1 shops and on `?view=history`.
- **OT report header «นาทีที่อนุมัติ»:** stays this round (follow-up after production, needs wording).
- Oracle head for the builder: **dd1e74526** (base 102/123, simulation 123/123). `hr-run2-excluded` keeps its inventory row.

## Fix round 2 (controller, 3 Dec 2026 · owner: "ตามที่แนะนำ") · base = builder head 360810153 · same tree, branch, DB, port
Order: oracle writer (only `scripts/`, `ledger/wo-notes/`) → ONE builder → code reviewer + hunter (lane D + this round) → merge. The visual reviewer r2 reads `/root/qc/hr-vis5e-fix/` in parallel; the two screens below are re-pictured by the builder and checked as a delta.
| # | lane | ruling |
|---|---|---|
| F2-1 | A | Holiday year field on the settings page uses `HrYearField` (th shows 2569, en shows 2026, the submitted value stays C.E. under the same `name="year"`, test id `hr-settings-holiday-year` kept). ORACLE-EDIT: `aSettingsPageOk` (A-S16, and vis-5d through `vis5eOk`) opens for exactly this one hunk, nothing wider; red-first check for shown value by locale + submitted value. |
| F2-2 | — | Shared ConfirmDialog buttons 38 px at 390: NOT this round. Follow-up after production (every module uses the file). |
| F2-3 | D | `requestLeaveAction` must never end in a 500 for an ordinary user. (a) A linked employee without `hr.leave.request` does not see the request form (rule: a control whose action would refuse the viewer is not shown); in its place the existing no-permission wording, no new access for anybody. (b) The action returns a code instead of throwing for: no permission · overlapping leave dates. The page shows it through the mechanism lane D already uses for `cancelLeaveAction` (allowlisted `?msg=` code, Thai sentence that already exists in the product; if none fits → stop and ask, do not invent wording). Guards, their order, the one-transaction rule for leave + approval request, and refusal bytes for non-viewers stay as they are. Scope = this one action and the leave form; the other throwing spots in `actions.ts` stay debt. ORACLE-EDIT for the byte freeze of `actions.ts` (vis-5a S4 / lane D contract) limited to `requestLeaveAction`. Checks red first: both refusals return the code (no throw), success path unchanged, form hidden for the viewer without the key and shown for every viewer who had it. |
Builder after the suites: typecheck 0, ONE build, re-picture `14-settings`/`14v-settings-holidays` and `09-leave` (owner, staff, payrollSelf · th + en · 1440 + 390) into `/root/qc/hr-vis5e-fix2/`, real presses: holiday year (th + en, stored year correct), leave request success, overlap refusal, viewer without the key. `seed-hr-walk --down`, server stopped. Notes `hr-VIS-5e-FIX2-{oracle,build}.md`.
Also for the oracle writer: the controller has not re-run the builder's figures; re-run `qc-hr-vis-5e` on 360810153 first (expected 123/123) and report it.

## Rulings after the round-2 oracle (controller, 3 Dec 2026 · oracle head 477133e30 · vis-5e on 360810153 re-run = 123/123 · base 128/136, 8 intended reds · simulation 136/136)
1. A viewer with only `hr.employee.create` (no `hr.leave.request`) does not get the form either — the rule is "the action would refuse the viewer". F2-L1 stays as written.
2. The form rule is one `evaluate(… "hr.leave.request")` line in `ui.tsx` (priv-3 S1 opened for exactly that line). `privacy.ts` stays frozen.
3. Every business refusal of `requestLeaveAction` that is an `HrLeaveRequestError` today (overlap, all days are days off, balance, half-day/hours rules, employment dates, not linked to an employee) is RETURNED as `{ ok:false, code, reason }` with today's Thai sentence, never thrown; the page shows it through the same allowlisted-code flash. No new Thai wording (the sentences are the existing `LEAVE_TEXT` ones; en may fall back to the Thai sentence this round — owner ruling 20 Nov: action result messages stay Thai). ORACLE-EDIT: F2-L6 pins "returned, same text, nothing written", red first.
4. The second key test (branch of the on-behalf target) returns the same no-permission result as the first; no unit id reaches the user. ORACLE-EDIT: pinned in F2-L2 with a branch-limited viewer.
- Thai sentences: no permission = th of `hr.hub.noAccess`; overlap = `LEAVE_TEXT.overlap`. Anything that is not an `HrLeaveRequestError` or `ForbiddenError` (a real fault) may still throw.

## Fix round 3 — pick-up round after the independent step (controller, 3 Dec 2026) · base 510772677 · same tree, branch, DB, port · oracle edits first, then ONE builder, ONE build
Sources: code review `wo-notes/hr-VIS-5e-FIX-review.md` (ACCEPT WITH FOLLOW-UPS), hunt `hr-VIS-5e-FIX-hunt.md` (no blocker), visual delta `hr-VIS-5e-visual-r2-delta.md` (FIX REQUIRED, small) — all on session/hr.
| # | from | ruling |
|---|---|---|
| G1 | review S1 · hunt F1 | `requestLeaveAction`: an `HrBranchError` from the target lookup (branch manager, employee on loan today, leave day outside the loan) is returned as the no-permission result, same bytes as the key refusals, no unit id. ORACLE-EDIT of the F2-L6 control; red first with the hunter's case (`scratchpad/hunt-v5e/h4-loan.mts`). |
| G2 | review S2 | message `hr.leave.requestMsg.paid` (th = th of `hr.leave.cancelMsg.paid`, en likewise) so the paid-period refusal shows its own sentence, not `failed`. |
| G3 | review S3 · hunt N2 | `saveOpeningYtdOneAction` / `zeroOpeningYtdOneAction`: no redirect built from an unvalidated `systemId` and none before the session check; a bad bound id ends at `/app` (or the pre-check goes and `one()` decides after the guards). Red first with the hunter's O3 input. |
| G4 | review N1 | holidays tab: a `year` outside 2000–2999 is treated as the current year (a Thai user typing «2026» must not land on year 1483). |
| G5 | visual D1 | the leave-request result message is the first thing in the page content, red-framed like the cancel-leave refusal of this ticket, at every width. |
| G6 | visual D2 | viewer without `hr.leave.request`: the no-permission sentence sits in its own block headed «ยื่นใบลา» / "File leave" (the existing button wording without "+"), not under the pending-leave empty text; shown once. |
| G7 | visual D6 | pending-leave list: checkboxes and «อนุมัติที่เลือก» / «ไม่อนุมัติที่เลือก» are not offered to a viewer for whom the decide action refuses every listed row (staff looking at their own requests). First prove by a live check what `bulkDecideLeaveAction` / `decideLeaveAction` answer for that viewer; if either does NOT refuse, STOP and report — that is a blocker, not a UI fix. Viewers who can decide at least one listed row keep the controls. |
Not this round (follow-up list): leave dated in a far or B.E. year accepted by the service (hunt F2 — needs a product rule), form comes back empty after a refusal, no confirmation line on success, legacy reverse button shown without `hr.payroll.reverse` (review N2), NUL bytes / non-FormData arguments / unbounded text (hunt N3–N5), dead exports (review N5), byte-compare of sentences (review N4).
Builder: suites, typecheck 0, ONE build; pictures into `/root/qc/hr-vis5e-fix3/` before presses: `09-leave` for owner, staff (with a pending request of their own), payrollSelf, manager, manager-branch · th + en · 1440 + 390; presses with pictures at 1440 AND 390: one refusal with ≥ 8 pending rows listed (message visible without scrolling), the loan case of G1 through the page, year «2026» typed on the Thai holidays tab, staff with own pending request (no decide controls), a manager deciding one row (controls still work). Notes `hr-VIS-5e-FIX3-{oracle,build}.md`.

## Rulings after the round-3 oracle (controller, 3 Dec 2026 · oracle head e4b953cde · base 135/142, 7 intended reds · simulation 142/142)
- **G7 live proof:** both decide actions refuse staff (own and colleague's rows) and a branch manager's own / other-branch rows; nothing written. G7 is a UI fix.
- **G7 predicate = exactly three conditions:** the viewer holds `hr.leave.decide` · the row's employee is in the viewer's branches · the leave is not the viewer's own. The approval-chain state of a row is NOT part of it this round: in a shop with an approval chain the controls stay as they are today for viewers who pass the three conditions (unverified area → follow-up). If `inbox.ts` `canDecide` also folds in the chain, do not use it as is.
- **G3:** narrow the bound id's type before `one()` (a number passes `ID_RE.test`).
- **G1 wording** («ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» for the loan-date case): accepted this round; follow-up.

## Fix round 3b — G7 only (controller, 4 Dec 2026 · after the delta review `wo-notes/hr-VIS-5e-FIX3-review.md`: G1–G6 accepted, G7 FIX REQUIRED) · base 1d1295510
- **G7 is rebuilt without the inbox reader.** `canDecideAny` = the viewer holds `hr.leave.decide` AND at least one listed row is not the viewer's own AND for that row `leaveBranchRefusal(ctx, viewer, leaveId) === null` (`service.ts`, the resolver the decide actions themselves use). Stop at the first row that qualifies. No `listInbox` call on the leave page. The approval-chain state is not consulted (a chain shop behaves as any other under these three conditions).
- Reason: the inbox resolves an employee's branch differently from the actions (loan of the day wins over home branch), so a branch-limited approver whose employee is on loan elsewhere on the leave's first day lost the controls although the action accepts the decision; plus the 50-row cap and the heavy read.
- ORACLE-EDIT, red first: F3-G7b gains the case "approver limited to branch A · employee's home is A · loan to B covers the leave's first day · that is the only listed row not their own" → controls offered, and the live control F3-G7a shows the action accepts that decision. Also a static check that the leave page section makes no `listInbox` call. Open priv-3 S1 for one more `evaluate(… "hr.leave.decide")` line in `ui.tsx` if the builder needs it, nothing wider.
- Also: the read-only pending list keeps the shift-impact line and the wrapping classes of the normal row (review F5); the three unmarked lines in the G1 catch get their marker (F7).
- Builder: suites, typecheck 0, ONE build, presses with pictures at 1440 + 390 into `/root/qc/hr-vis5e-fix3b/`: the loan case above as the branch approver (controls shown, approve works), staff with own pending row (no controls), manager bulk approve + reject, owner page; time from press to result on the leave page with ≥ 11 pending rows (round 3 measured 2.1–2.5 s). Notes `hr-VIS-5e-FIX3b-{oracle,build}.md`.
