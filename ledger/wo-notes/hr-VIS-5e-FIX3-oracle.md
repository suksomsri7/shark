# HR VIS-5e — fix round 3, step 1 (oracle writer) · 3 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · base = 510772677 (builder's round-2 code 07cc57736 + notes) · lane DB ep-nameless-sea. Only `scripts/` and these notes changed; every hunk in an existing file is marked `ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G<n> … ◂`. Red output `hr-VIS-5e-FIX3-red.txt` · simulated builder `hr-VIS-5e-FIX3-sim.diff.txt`. New file `scripts/qc-hr-vis-5e-fix3-lib.mts` (ids `F3-*`, run through the F2 section; the main suite file is untouched).

## 0. G7 live proof (done first, on 510772677, before any UI check)
Real actions, request scope, rows created directly as PENDING, shop without an approval chain. Check **F3-G7a** (kept in the suite as a control).
| viewer · row | `decideLeaveAction` | `bulkDecideLeaveAction` |
|---|---|---|
| staff (`hr.leave.request` only) · own pending leave | THROW `ForbiddenError` «ไม่มีสิทธิ์: hr.leave.decide» | THROW `ForbiddenError` (own + colleague's posted together) |
| staff · a colleague's pending leave | THROW `ForbiddenError` | (same call) |
| branch manager · own pending leave | THROW `HrLeaveDecisionError` «ใบลานี้เป็นของบัญชีผู้ตัดสินเอง — …» | RET `{ status: "done", done: 0, failed: [1] }` |
| branch manager · leave of another branch | THROW `HrBranchError` «พนักงานคนนี้อยู่สาขาอื่น — …» | RET `{ status: "done", done: 0, failed: [1] }` |
After all seven calls: every leave row (status, decidedById), the audit count and the event count are unchanged. Positive control: the branch manager rejects a colleague's leave of the own branch → row REJECTED.
**Both actions refuse; nothing is written. No blocker — G7 is a UI fix.** (The staff refusals are thrown errors, i.e. the error page if the buttons are pressed; hiding the controls removes the only way to reach it from the page.)

## 1. Ruling → check
| ruling | check | base | what decides |
|---|---|---|---|
| G1 | **F2-L6** (control → requirement) | RED | branch manager [U1]: employee of U2 on loan to U1 1–31 May 2031, leave on 10 Jun and on 22 Apr 2031; and a plain other-branch employee → the answer must be byte-identical to the no-permission answer of a viewer without the key, no unit id; nothing written. Control: the same manager files on 12 May (inside the loan) and gets a leave. Dates are fixed, the hunter's script used today ± n |
| G2 | **F2-M1** · **F2-L6** | RED · RED | key `hr.leave.requestMsg.paid`, th and en = those of `hr.leave.cancelMsg.paid` · driven through the action: owner's own leave of an unpaid leave type in a month whose pay run is APPROVED → `{ ok: false, code: "paid", reason: that sentence }` (premise checked against the service first). `failed` no longer passes for any of the ten cases |
| G3 | **D-F7** (rewritten) | RED | §2.3 |
| G4 | **F3-G4** · A-N3 (extended) | RED · GREEN | holidays tab as owner: `year` = 1483 · 1999 · 3000 · 99999 · abc · empty → field and submitted year = the current Bangkok year (th shows B.E.); 2000 · 2031 · 2999 honoured |
| G5 | **F3-G5** | RED | page opened with `?lmsg=overlap` by a viewer with a pending row, th + en: exactly one `role=alert` with the sentence; after the page header; before the first content heading, the pending rows and the form; its class carries the two danger tokens of `hr-leave-cancel-flash` (border + text) |
| G6 | **F3-G6** | RED | linked employee without the key, th + en: a heading whose text is the form button's wording without «+» («ยื่นใบลา» / "File leave"); the no-permission sentence is the first text under it; the sentence is on the page exactly once, also with `?lmsg=noPermission` |
| G7 | **F3-G7a** (control) · **F3-G7b** | GREEN · RED | §0 · pending list of six viewers, th + en (§3) |
| residue | F3-Z1 | GREEN | — |

## 2. What was opened, and how far
1. **Settings page (`aSettingsPageOk`)** — one more ruled change: the statement `const year = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : thisYear;` may be replaced by at most two code lines ending in `const year = …;` that mention 2000, 2999 and `thisYear` and use no identifier outside `sp · Number · test · parseInt · isInteger · thisYear · year · y · yr · n`; once. A-N3: accepted on the real page and in two spellings; refused: unmarked · another range · a literal fallback · a call added · another variable added · three lines · twice · the `thisYear` line itself.
   F2-S2 ("the page differs from 360810153 by the year field only") now also lets that one line differ.
2. **`requestLeaveAction`** — no judge change (the function is already the named one). F2-S1 still wants the `await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId,` call inside it; wrapping it in try/catch passes.
3. **Opening actions (G3)** — `D-F7` used to REQUIRE the pre-session redirect ("bad bound id outside any request scope → today's ymsg=NO URL"). Now, for ten bad bound ids × save/zero:
   - owner, real system: redirect = `/app` or today's `ymsg=NO` URL of that system (i.e. `one()` after its guards);
   - owner, posted system id = `x/../../../../evil` (for the ids 123 and «a b» also `//evil.example`, `x?y=1#z`, a CR-LF value, 300 characters — the hunter's O3 inputs): exactly `/app`, the posted text in no URL;
   - no session (request scope with an empty cookie): the same answer a well-formed bound id gets (`/login`), i.e. the session check comes first;
   - outside any request scope: no redirect to a `/sys/` URL (a throw is fine);
   - no row.
   D-S4 accepts `one(fd, false|true, typeof employeeId === "string" ? employeeId : "")` next to the plain `employeeId`.
   Note for the builder: if the pre-check is simply dropped, a NUMBER id reaches `ID_RE.test(123)`, which is true for «123»; narrow the type before `one()` (simulation) or keep a check after `requireTenant`.
4. Already open, no change (shown by the simulation): `ui.tsx`, `BulkLeaveApprovals.tsx`, `hr/leave/page.tsx` (lane A), new keys under `hr.leave.*` and `hr.legacy.*`, inventory rows `wo: "VIS-5e"`, `payroll-opening-actions.ts` (lane D, the two listed exports).
   priv-3 S1 was NOT opened further: the G7 rule can be written without an inline `evaluate(` (§3).

## 3. G7 — the predicate for "can decide"
A viewer can decide a listed row when the decide action would not refuse it:
1. the viewer holds `hr.leave.decide` (`evaluate`, `src/lib/core/rbac.ts`; first guard of `decideLeaveAction` / `bulkDecideLeaveAction`, `src/lib/modules/hr/actions.ts`);
2. the row's employee is in the viewer's branches on the leave's first day (`hrTarget` → `unitTargetOf`, `src/lib/modules/hr/scope.ts`) and the key holds for that branch;
3. the leave is not the viewer's own (`decideLeave`, `src/lib/modules/hr/service.ts`: «ใบลานี้เป็นของบัญชีผู้ตัดสินเอง»).
The oracle does not compute this itself: F3-G7a asks the real actions for each kind of cell, F3-G7b's expectations are those answers. The same three conditions already exist as a read-only per-row answer in `src/lib/modules/hr/inbox.ts` (`listInbox(ctx, viewer, { type: "LEAVE" })` → `items[].canDecide`: own leaves are left out, branch + key through `canAt("hr.leave.decide", unit)`, plus "owned by an approval chain"); the simulation uses `items.some((i) => i.canDecide && <listed>)`. It is not prescribed.
F3-G7b cells (rows: staff's own · a colleague's in U1 · the U2 manager's own):
| viewer | lists | controls |
|---|---|---|
| owner · manager · staff with `hr.leave.decide` | all | offered (checkboxes + both buttons) |
| branch manager U1 | the two U1 rows | offered |
| staff with `hr.leave.request`, linked | own row | NOT offered, row still listed |
| branch manager U2, linked, only own leave in the branch | own row | NOT offered, row still listed |
"Controls" = any `type="checkbox"` or the text of `hr.legacy.bulk.approve` / `.reject` in the page before the OT block.
Not pinned: a shop WITH an approval chain (the direct decide refuses chain-owned rows, so by the same rule the controls would go for everybody there; `canDecide` of the inbox already says so) — see §6.

## 4. For the walker / presses (no static check)
- G5: the message is visible without scrolling at 1440 and 390 with ≥ 8 pending rows; the red frame as a picture.
- G6: the block's place and look at 1440 and 390, th and en.
- G7: staff with an own pending request and the U2-style manager see rows without boxes at 390; a manager's approve/reject still works after the change (press).
- G4: «2026» typed on the Thai holidays tab lands on the current year (the typed value passes through the browser field; the check feeds the page the resulting `year=1483`).
- G1: the loan case through the page (picker lists the person today, date after the loan).
- G3: nothing visible; the CR-LF redirect over HTTP stays untested here.


## 6. Needs a controller ruling
1. **G7 in a shop with an approval chain.** By the comments in `service.ts` (`decideLeave`, round 5b) and the inbox's `block(chain, …)`, the direct decide refuses a pending leave that has a request in an approval chain, for every viewer (read, not run here), so "controls only if the action would decide a listed row" removes the checkboxes on the leave page for owner and managers too (they decide on the approvals page). The inbox's `canDecide` already works that way. Not pinned by F3-G7b (fixtures have no chain). If the controls must stay there, say so before the builder picks the predicate.
2. **G1 wording.** The branch refusal now shows «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» to a branch manager who picked a person their own form listed (on loan today, leave after the loan). The ruling fixes these bytes; the sentence does not tell them the date is the problem. Follow-up candidate, nothing to decide for this round.

## 7. Final runs (forced, lane wrapper)
| | base = 510772677 src + this oracle | simulated builder (throwaway worktree, removed) |
|---|---|---|
| qc-hr-vis-5e | **135/142** forced + unforced, same list, residue none (before this round's edits: 136/136, controller's figure, not re-run by me) | **142/142** |
| vis-5a · vis-5d · priv-3 · priv-3b · h0.7 · h1.1 · h3.4-ytd | 42 · 28 · 27/28 (S4, known) · 20 · 74 · 81 · 44 | same |
| h2.7 · vis-5b · vis-5c · priv-2 · leave-3 · preprod-1 · hf-hr-privacy · h4.3 · h4.1 · h0.1 · h0.2 · h2.10 · h1.2 · h2.11 · h3.6 · h3.9 | not re-run on the base (no src change; they do not read the edited libs' new parts) | 94 · 34 · 43 · 47 · 53 · 57 · green · 45 · 47 · 67 · 58 · 57 · 73 · 70 · 62 · 60, all green |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | inner exit code 0 | — |
Red on base (7, all intended): **D-F7** (92 cells: redirect built from the posted system id / before the session check) · **F2-M1** (no code «paid») · **F2-L6** (three branch cases `THROW HrBranchError` + paid period answered with `failed`) · **F3-G4** (1483 / 1999 / 3000 honoured) · **F3-G5** (alert after the pending rows, under the pending heading, no danger border) · **F3-G6** (no heading; sentence twice with the code) · **F3-G7b** (staff and the U2 manager are offered 2 checkboxes + both buttons).
Simulation: G1 try/catch around the target lookup · G2 key · G3 pre-checks dropped, id type-narrowed · G4 two-line bound · G5 alert moved to the top of the section with the approvals classes · G6 own Section with a new title key · G7 `listInbox(… LEAVE).items.some(canDecide)` and a plain list without controls. It shows the judges let the round through; it is not a prescription and nothing was looked at on a screen. No mutants were run this round; the evidence that each check decides is base red vs simulation green.

## 8. Not verified
- No build, server, browser or press.
- G3 over HTTP; G5/G6/G7 at any width; G4 through the real field.
- F3-G7b with an approval chain; a manager (all branches) who is linked and has ONLY an own pending leave listed.
- Picker-list suites not named in §7.
