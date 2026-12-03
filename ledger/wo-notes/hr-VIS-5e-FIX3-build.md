# HR VIS-5e — fix round 3, step 2 (builder) · 3–4 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start e4b953cde (round-2 code + round-3 oracle) · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-f3/` (scripts, logs, `press/`).
No edit of `scripts/qc-*`, walker, matrix, seed, `prisma/`, `.env*` · no push.

Source head = build head: **175adf9d6** · BUILD_ID **`TxnraFPW93A4fGJj55mlX`** (one build, `--webpack`) · typecheck inner exit code **0** on 175adf9d6 (`scratchpad/v5e-f3/log/tc.rc`).

## Rows
| row | files:lines | verified by | result |
|---|---|---|---|
| G1 branch refusal returned | `src/lib/modules/hr/actions.ts:432–438` (`hrTarget` in try/catch; `HrBranchError` → `leaveRefusal("noPermission")`, anything else rethrown) | F2-L6 · press 2 | done |
| G2 code `paid` | `src/messages/{th,en}/common.json` `hr.leave.requestMsg.paid` (= th / en of `hr.leave.cancelMsg.paid`) | F2-M1 F2-L6 | done (not pressed) |
| G3 opening actions | `src/lib/modules/hr/payroll-opening-actions.ts:82, 86`: a bound id that is not a well-formed string → `await requireTenant()` then `redirect("/app")`; no URL is built from the posted `systemId`; a well-formed id goes to `one()` as before | D-F7 D-S4 · press 7 | done |
| G4 year bound | `src/app/app/sys/[id]/hr/settings/page.tsx:124–125` | F3-G4 A-N3 · press 3 | done |
| G5 result first | `src/lib/modules/hr/ui.tsx:306` (first child of the section, classes of `hr-leave-cancel-flash`); the old line inside the pending section removed | F3-G5 · press 1, 2 | done |
| G6 no-permission block | `src/lib/modules/hr/ui.tsx:417–421` own `Section` titled `hr.legacy.leave.fileTitle` («ยื่นใบลา» / "File leave", new key = the button wording without «+»); not drawn when the page already shows the no-permission result line | F3-G6 · press 6 | done |
| G7 decide controls | `src/lib/modules/hr/ui.tsx:275–278` (`canDecideAny`) · `:311–320` read-only list `data-testid="hr-leave-pending-readonly"` (same label and detail line as the rows of the bulk list) | F3-G7a F3-G7b · press 4, 5 | done — see "Needs a ruling" 1 |
| inventory | `scripts/hr-ui-inventory.json`: `hr-leave-pending-readonly` (`wo: "VIS-5e"`) | vis-5e inventory checks | done |

## Decisions of the builder
- **G3:** I kept a pre-check instead of dropping it (the simulation dropped it): a forged bound id then ends at `/app` for every caller with a session and at the login redirect without one, and never reaches `one()`. The type is narrowed by that check (a number such as 123 goes to `/app`; pressed).
- **G7 predicate:** written from the per-row answer of the inbox reader (`listInbox(ctx, viewer, { type: "LEAVE" })`), which already leaves out the viewer's own leaves and tests `hr.leave.decide` at the employee's branch on the leave's first day. Its `canDecide` also folds in the approval chain, so I do not use it as is: a listed row counts when `canDecide || blocker === "CHAIN"`. No inline `evaluate(` was added (priv-3 S1 not opened).
- **G6 with the code:** opened with `?lmsg=noPermission` the page shows the red result line and no block (sentence once).
- The inbox read is skipped when there is no pending row.

## Suites (lane DB, forced unless said) — all on 175adf9d6
Picker: `# LEAN · changed: src/app/app/sys/[id]/hr/settings/page.tsx src/lib/modules/hr/actions.ts src/lib/modules/hr/payroll-opening-actions.ts src/lib/modules/hr/ui.tsx src/messages/en/common.json src/messages/th/common.json · oracles picked: qc-hr-h0.3 qc-hr-h0.5 qc-hr-h0.7 qc-hr-h1.1 qc-hr-h2.2 qc-hr-h2.3 qc-hr-h2.4 qc-hr-h2.5 qc-hr-h2.6 qc-hr-h2.7 qc-hr-h2.9 qc-hr-h2.10 qc-hr-h2.11 qc-hr-h3.1 qc-hr-h3.2 qc-hr-h3.3 qc-hr-h3.4 qc-hr-h3.4-ytd-lib qc-hr-h3.5 qc-hr-h3.6 qc-hr-h3.7 qc-hr-h3.8 qc-hr-h3.9 qc-hr-h4.1 qc-hr-h4.2-lib qc-hr-h4.3-lib qc-hr-h4.4 qc-hr-h4.5-lib qc-hr-h4.6 qc-hr-h4.8 qc-hr-hf-sso` (the `-lib` names run as their suites).
- **qc-hr-vis-5e 142/142** forced ×2 + unforced (the first forced run on the same files just before the commit).
- Green: vis-5a 42 · vis-5b 34 · vis-5c 43 · vis-5d 28 · priv-2 47 · priv-3b 20 · leave-3 53 · preprod-1 57 · hf-hr-privacy 194 · h4.3 45 · leave-booking 14 · approval 16 · h1.2 73 · h0.3 37 · h0.7 74 · h1.1 81 · h2.2 60 · h2.3 79 · h2.4 68 · h2.5 79 · h2.6 56 · h2.7 94 · h2.9 58 · h2.10 57 · h2.11 70 · h3.1 58 · h3.2 64 · h3.3 51 · h3.4 85 · h3.4-ytd 44 · h3.5 53 · h3.6 62 · h3.7 68 · h3.8 78 · h3.9 60 · h4.1 47 · h4.4 86 · h4.5 90 · h4.6 69 · h4.8 48 · hf-sso 41 · attendance 31 · hr 9 · bulk-ops 13 · payroll 19 · payadjust 27 · payroll-reverse 14 · roster 24 · booking-hours-hr 13 · calendar 9 · approval-wiring 7 · approval-edit 12 · crm-c3.3 90 · crm-c0.3 88 · ai-proposals 16 · ai-tools 18 · chat-staff-perms 49 · account-cpa 107.
- Known reds, unchanged: priv-3 27/28 (S4) · qc-nav-functions 10/11 (S5) · h4.2 56/57 (S1.7) · h0.5 67/71 (S6.2 S6.4 S6.5 S6.7).
- fitness 54/54 + fitness-hr 9/9, with and without DB env: rc 0 ×4 before the commit.
- Logs: `scratchpad/v5e-f3/log/SUITES.txt` + one log per suite.

## Pictures before any press — `/root/qc/hr-vis5e-fix3/press/pics/` (22 files + press.jsonl)
`09-leave--<owner|staff|payrollSelf|manager|manager-branch>--<th|en>--<1440|390>.png` (20) · `14v-settings-holidays--owner--th--<1440|390>.png` (2). Fixture made through the service before the pictures: one pending leave of the staff viewer's own (6 Jan 2027).
Read from the pages: staff = 1 read-only row, 0 checkboxes, form shown · payrollSelf = heading «ยื่นใบลา» / "File leave" with the sentence under it, no form · owner, manager, manager-branch = 3 rows with checkboxes and both buttons.
Walker on `09-leave,14v-settings-holidays` (selftest rc 0): 60 cells, 0 failed cells, in `/root/qc/hr-vis5e-fix3/09-leave/`, `14v-settings-holidays/`, `sheets/` (machine-checked; its cells were not opened by me).

## Presses on the build — `/root/qc/hr-vis5e-fix3/press/` · script `scratchpad/v5e-f3/press/f3.mts`
Valid results: `f3` (parts 3–7), `f3b` (part 2), `f3d` (part 1): **32 steps, 0 failed** (24 + 4 + 4). Server log: 0 error lines; no 5xx, page error or error page in any step.
| press | who · lang · width | result | pictures |
|---|---|---|---|
| G5 refusal with 11 pending rows listed | manager th 1440 · manager en 390 · owner en 1440 · owner th 390 | `?lmsg=overlap`, one alert, first in the content; **y = 208–254 px at 1440×900, 208–274 px at 390×844, scrollY 0** (fully inside the first screen); border and text `rgb(185, 28, 28)`; nothing written | `f3d/1-g5-refusal-<who>-<lang>-<w>.png` + `…--viewport.png` |
| G1 loan case | manager-branch th 1440 · en 390 | person of the other branch (ออม) on loan to the manager's branch 29 Nov – 9 Dec (fixture row, removed), listed in the picker, leave day 29 Dec → `?lmsg=noPermission`, the no-permission sentence, no id in it, nothing written | `f3b/2-g1-loan-<lang>-<w>.png` + `…--viewport.png` |
| G4 «2026» typed on the Thai holidays tab | owner th 1440 · 390 | URL `year=1483`; page: «วันหยุด 2569», field «2569», preset year 2026, the same 2 rows as before | `f3/3-g4-typed-<w>.png`, `f3/3-g4-after-<w>.png` |
| G7 staff with an own pending request | staff th + en · 1440 + 390 | row listed read-only, 0 checkboxes, no bulk buttons | `f3/4-g7-staff-<lang>-<w>.png` |
| G7 manager decides through the bulk buttons | manager th 1440 · manager en 390 | one row APPROVED and one REJECTED at each width (`decidedById` = the manager), rows leave the list, «สำเร็จ 1 ใบ» / "1 done" | `f3/5-g7-bulk-<APPROVED|REJECTED>-<lang>-<w>-<confirm|after>.png` |
| G6 payrollSelf page | th + en · 1440 + 390 | heading «ยื่นใบลา» / "File leave" directly above the sentence, sentence once, no form | `f3/6-g6-payrollSelf-<lang>-<w>.png` |
| G6 with `?lmsg=noPermission` | same | one red alert with the sentence, sentence once, no block | `f3/6-g6-payrollSelf-<lang>-<w>-code.png` |
| G3 per-person save and zero | owner th 1440 (save, zero) · owner en 390 (save, zero) | one new row each with the right values, `ymsg=saved` | `f3/7-g3-opening-<save|zero>-<lang>-<w>.png` |
| G3 forged bound id | owner th 1440 `["../../x y"]` · owner en 390 `[123]` (the bound value of a real button's action fields replaced, posted from the owner's session) | HTTP 200 after the redirect to `/app`, row count unchanged (5 → 5) | `f3/7-g3-forged-<lang>-<w>.png` |
Faults of my script, not the product (pictures of those runs are in `press/superseded/`): (1) in runs `f3` and `f3c` the G5/G1 steps read the page before the redirect had arrived (red with no flash); fixed by waiting for `lmsg=` in the URL; (2) the second G5 run (`f3b`) had only 7 rows listed because step 5 had decided four — four more fixture rows were added.
Measured on the way: with 11 pending rows the press-to-result time was 2.1–2.5 s.

**Pictures opened by me: 64** = all 22 of `press/pics/` + all 42 of the valid press pictures (`f3` 30 · `f3b` 4 · `f3d` 8). Not opened: the walker's cell pictures and the superseded ones (one of those was opened while finding fault 1).

## Needs a ruling
1. **G7 in a shop with an approval chain** (unverified area per the ruling). The rule as built: a row in a chain counts as decidable whenever the inbox reader lists it for the viewer, because the reader answers `CHAIN` before it tests the key. Viewers who pass the three conditions keep the controls (as ruled). A viewer who sees other people's pending rows without `hr.leave.decide` (e.g. `hr.leave.read` only) is exact in a shop without a chain (no controls) but keeps the controls in a shop with one (as today). An exact rule there needs either one more inline `evaluate(` line in `ui.tsx` (priv-3 S1) or a helper outside the open files.
2. **G6 with the code:** the block is not drawn when the red result line already carries the same sentence. If the block must always be there, the sentence would be on the page twice (F3-G6 pins "once").

## ORACLE-EDIT requests
None.

## Who gains / loses access
Nobody gains. Screen only: viewers for whom the decide action refuses every listed row lose the checkboxes and the two bulk buttons (the action already refused them). A branch manager filing for a person outside the branch on the leave day now gets the no-permission result instead of an error page.

## §F self-check
1. No new page/route; `?lmsg=` allowlist unchanged (keys of the block, `paid` added through the block) — ok.
2. No transaction touched — ok.
3. Scope rules unchanged; the G7 rule reads the inbox with its own scope — ok.
4. No dev text: the branch refusal returns the same bytes as the key refusals, no unit id (F2-L6, press 2) — ok.
5–9. n/a.
10. Changed files: `hr/settings/page.tsx`, `hr/actions.ts`, `hr/payroll-opening-actions.ts`, `hr/ui.tsx`, `messages/{th,en}/common.json`, `scripts/hr-ui-inventory.json` (1 row), these notes — ok.

## Not done / not verified
- Not done: nothing of the work order.
- Not verified: the `paid` refusal in a browser (F2-L6 only) · G7 in a shop with an approval chain · a branch manager whose only listed leave is their own, in a browser (F3-G7b only) · the CR-LF / long `systemId` inputs over HTTP (D-F7 only) · real Firefox/WebKit · the full matrix walk was not repeated (two states).

## Clean-up
`seed-hr-walk --down` after the presses: residue 0 → `seed-hr-qc` 34/34 → `--down` residue 0. Fixture loan row removed by the script; press sessions removed. Server stopped, port 3271 closed, no `v5ef3*` unit left.
