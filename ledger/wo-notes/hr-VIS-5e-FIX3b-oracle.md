# HR VIS-5e — fix round 3b (G7 only), oracle writer · 4 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · base = 1d1295510 (builder's round-3 code 175adf9d6 + notes) · lane DB ep-nameless-sea. Only `scripts/` and these notes changed; hunks in existing files are marked `ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b … ◂`. Red output `hr-VIS-5e-FIX3b-red.txt` · simulated builder `hr-VIS-5e-FIX3b-sim.diff.txt`.

## 1. Live result (asked first) — the actions ACCEPT, the reviewer's reading (F1) is right
Fixture: manager limited to branch A (U3) · employee whose home branch is A, on loan to another branch for all of September 2031 · pending leaves on 9 and 10 September (first day inside the loan) · no approval chain. Real actions, request scope (F3-G7a, kept as a control):
| call | answer | stored row |
|---|---|---|
| `decideLeaveAction` (REJECTED) | returns (no throw) | REJECTED |
| `bulkDecideLeaveAction` (REJECTED, one id) | `{ status: "done", done: 1, failed: [] }` | REJECTED |
The actions resolve the branch with `unitTargetOf` (home branch first, `scope.ts`); the head's page asks the inbox, which resolves with the loan of the day, so the same manager gets no controls for the third leave of that employee (8 September): **F3-G7b red on the head** — `mgrU3/th=0☐ 0btn`, the row itself is listed.
The seven refusal cases of round 3 are unchanged (staff: `ForbiddenError` ×3 · branch manager on own leave / on another branch's leave: refused, rows untouched).

## 2. Checks
| what | check | on 1d1295510 |
|---|---|---|
| (1) live case accepted | F3-G7a (extended; control) | GREEN |
| (2) controls offered when that leave is the only listed row not the viewer's own | F3-G7b (new cell `mgrU3`, th + en) | RED |
| (3) no `listInbox` in the leave section / page | **F3-G7c** (new, static) | RED — `HrLeaveSection calls listInbox(` |
| (4) read-only list = normal row | F3-G7c | RED — no shift-impact line (`pendingImpact` / `impactOf` inside `hr-leave-pending-readonly`), no `whitespace-normal` + `break-words` on its meta line (the classes are read from `BulkLeaveApprovals.tsx`; if the normal row drops them the demand goes too) |
| (6) markers of the G1 catch | F3-G7c | RED — 3 of the 4 lines of the catch around the target lookup carry no «HR VIS-5e · D … ◂» |
(3) reads the text of the function `HrLeaveSection` and of `hr/leave/page.tsx` with comments removed; the `listInbox` import of `ui.tsx` stays (the approvals count uses it elsewhere).
(4) is static only: an impact line needs published roster entries on the leave day; that fixture was not built (see §6).

## 3. (5) Judges
- **priv-3 S1** tolerates one lane-A `evaluate(<viewer>, { module: "hr", action: "hr.leave.decide" })` line in `ui.tsx`, next to the one for `hr.leave.request` opened in round 2: at most one line per key, marked `HR VIS-5e · A … ◂`, one `evaluate(` call on it. Everything else as before.
- `leaveBranchRefusal` (and a `tenantDb(ctx)` read for "not the viewer's own") called from `ui.tsx`: **nothing had to be opened** — `ui.tsx` is a lane-A file, the lane rule is the per-hunk marker, and no older suite restricts its imports from `./service` (simulation: vis-5a/5b/5c/5d, priv-2, priv-3, priv-3b, h4.1, h2.11, fitness green).

## 4. (6) Why the marker judge did not demand the three lines
The rule (`vis5eJudge`, and `dFnsOk` for lane-D files) is per HUNK: "every `git diff -U0` hunk adds at least one line carrying the marker". The G1 change is one hunk; its first and last added lines are marked, so the hunk passes with the three lines between them bare. The judge never looked at single lines and was not changed now (a per-line rule would turn every older multi-line hunk of the ticket red). F3-G7c pins only this catch block, line by line.

## 5. Predicate (ruling, for reference)
`canDecideAny` = viewer holds `hr.leave.decide` AND some listed row is not the viewer's own AND `leaveBranchRefusal(ctx, viewer, leaveId) === null` for it (`service.ts`; it calls `unitTargetOf`, the resolver of the actions). No chain state.
F3-G7b cells now: owner · manager · staff with the key · branch manager U1 (colleague's row) · **branch manager U3 (home employee on loan elsewhere)** → offered; staff with own row · branch manager U2 with only an own row → not offered, row listed.
Note for the builder: "not the viewer's own" must not be written as a Prisma `NOT: { employee: { linkedUserId: … } }` filter — rows of employees without a linked account drop out (NULL), and every unlinked employee's leave would count as "own". The simulation's first version did exactly that: F3-G7b stayed red for U3 and priv-3 P6 went red (O, M, MB, SD lost the controls). Compare in code instead.

## 6. Runs (forced, lane wrapper)
| | base = 1d1295510 src + this oracle | simulated builder (throwaway worktree, removed) |
|---|---|---|
| qc-hr-vis-5e | **141/143** forced + unforced, residue none (before the edits: 142/142) | **143/143** |
| priv-3 | 27/28 (S4, known) | 27/28 (S4) |
| priv-3b · vis-5c · h4.1 | — | 20 · 43 · 47, green |
| vis-5a · vis-5d · vis-5b · priv-2 · h2.11 · h0.7 · h1.1 · h4.3 · hf-hr-privacy · preprod-1 · leave-3 · h2.7 | — | 42 · 28 · 34 · 47 · 70 · 74 · 81 · 45 · green · 57 · 53 · 94, green — run on the simulation's FIRST version (the one with the NULL-filter mistake of §5); not repeated after the one-line correction |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | inner exit code 0 | — |
Red on base (2, both intended): **F3-G7b** (`mgrU3`: controls missing, th + en) · **F3-G7c** (listInbox call · read-only list without the impact line and the wrapping classes · 3 unmarked catch lines).

## 7. Not verified
- (4) by rendering: no fixture with a shift-impact line; the check is static.
- A shop with an approval chain (the ruling says the chain state is not consulted; no cell for it).
- The 50-row / 100-row limits of review F2 (gone with the inbox call; not exercised).
- No build, browser, press or timing; the "≥ 11 pending rows" timing is the builder's.
- The older suites listed above were not re-run on the corrected simulation; on the base only vis-5e and priv-3 were re-run (no src change).
