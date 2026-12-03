# HR VIS-5e — fix round 3 — independent review (code + pictures)

Reviewer: independent, read-only. Tree `/root/projects/shark-hr`, branch `wip/hr-vis-5e-merge`.
Diff reviewed: `git diff 510772677 175adf9d6 -- src` (6 files, +34 −6). Head of the tree at review time `1d1295510` (the two commits after `175adf9d6` are notes only, no `src` change).
Nothing was run (no tsx / tsc / build / server / DB). Every code statement below is **verified by reading** unless marked *inferred*.

## Verdict: FIX REQUIRED (one small change, G7 only)

G1–G6 are accepted as built. G7 hides the decide controls from a legitimate approver in one reachable case, which the ruling excludes ("viewers who can decide at least one listed row keep the controls"; "if `inbox.ts` `canDecide` also folds in [something else], do not use it as is").

---

## Findings

### F1 — BLOCKER (narrow trigger) — G7: a branch-limited approver loses the controls for home staff who are on loan elsewhere on the leave's first day
- Where: `src/lib/modules/hr/ui.tsx:277-278` (predicate) → `src/lib/modules/hr/inbox.ts:181,206` → `src/lib/modules/hr/roster.ts:181-186` (`unitOfDay`), against `src/lib/modules/hr/actions.ts:69-75` + `src/lib/modules/hr/scope.ts:141-153` (`unitTargetOf`).
- The two sides resolve "the employee's branch" differently:
  - the decide actions (`decideLeaveAction` actions.ts:520, `bulkDecideLeaveAction` actions.ts:548) use `unitTargetOf`: **home branch first** (`scope.ts:146`), a loan into the viewer's branches second;
  - the inbox reader uses `unitOfDay`: **the loan covering that day wins over the home branch** (`roster.ts:185`), then `canAt("hr.leave.decide", unit)` (`inbox.ts:96,206`) → `canAccessUnit` false → blocker `NO_RIGHT` → `canDecide:false`.
- Trigger: viewer is MANAGER with an explicit `unitAccess` list `[A]` (or STAFF holding `hr.leave.decide` with unit list `[A]`); employee has home branch A and a loan to branch B that covers the leave's `fromDate`. The row is listed for the viewer (`scope.ts:94`, home branch in scope) and the action accepts the decision (home branch A → `assertHrCan` passes), but the inbox answers `NO_RIGHT`. If every non-own listed row is like that (the usual case: one pending row), `canDecideAny` is false → read-only list, no checkboxes, no buttons. Before this round the viewer had the controls and the action worked.
- Same family, rarer: an employee loaned INTO the viewer's branch who also has a newer overlapping loan to a third branch (`unitOfDay` picks the newest loan).
- Not affected: owner, all-branch manager, any viewer with unit list `[]` / `"*"` (`inbox.ts:96` sends no unit).
- Status: verified by reading both paths; not reproduced live.
- Smallest fix (also removes F2 and F3): do not go through the inbox. Build the predicate from the three ruled conditions with the action's own resolver:
  `evaluate(viewer, { module:"hr", action:"hr.leave.decide" })` · row is not the viewer's own (`leaveDetail` already gives `employeeId` per row at ui.tsx:263; compare with `employeeOfUser`) · `leaveBranchRefusal(ctx, viewer, it.id) === null` (`service.ts:949`, the same `unitTargetOf(…, fromDate)` the actions use). `canDecideAny = key && pending.some(notOwn && inBranch)`. No chain term is needed, which is exactly "chain shops stay as today for viewers who pass the three conditions".

### F2 — NOTE — G7: the inbox page is capped at 50 rows, sorted by creation time
- `listInbox(ctx, viewer, { type: "LEAVE" })` returns at most `INBOX_PAGE_MAX = 50` rows oldest-created first (`inbox.ts:345-348`, `inbox-shared.ts:27`); the page lists the 100 earliest-`fromDate` rows (`privacy.ts:199`). With ≥ 150 pending rows in scope the two sets can be disjoint → controls hidden for an owner/manager. Remote, but it is a silent loss. Gone with the F1 fix.

### F3 — NOTE — G7: the extra read is the whole inbox, not only leave
- `readAll` (`inbox.ts:102-115`) reads OT, swaps, corrections, pay adjustments and certificate requests, plus leave details, duty hints, team balances and the roster overlay, before the `type` filter is applied (`inbox.ts:344`). All of that runs on every render of `/hr/leave` with ≥ 1 pending row, to produce one boolean. Scope is correct (see "Checked and found correct"). Gone with the F1 fix.

### F4 — NOTE — G7: `blocker === "CHAIN"` is wider than "the three conditions"
- `block()` gives CHAIN precedence over the right check (`inbox.ts:139`), so a chained row counts for a viewer who has neither the key nor the branch (e.g. STAFF with only `hr.leave.read`). That equals today's behaviour (everyone had the controls), so nobody loses anything and nothing new is exposed; it is just not the ruled predicate. Chain shops remain the unverified follow-up area the ruling names.

### F5 — NOTE — G7 read-only list drops the shift-impact line of pending rows
- `ui.tsx:312-319` renders label + meta but not `extra` (`pendingImpact`), and `otherImpact` (`ui.tsx:298`) excludes pending rows, so a hint viewer who cannot decide any row (e.g. an owner whose only pending row is their own) no longer sees the impact line for it. Smallest fix: `{pendingImpact.has(it.id) && impactOf(pendingImpact.get(it.id)!)}` inside the `<li>`.
- Same block: the meta `<span>` lacks `whitespace-normal break-words` that the bulk list has (`BulkLeaveApprovals.tsx:63`). No overflow visible in the pictures (short rows only).

### F6 — NOTE — G6: with `?lmsg=noPermission` the red sentence stands without its subject
- When the block is suppressed, the page shows only «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» in red, with no "ยื่นใบลา / File leave" heading near it (`press/f3/6-g6-payrollSelf-*-code.png`). Matches the ruling ("shown once"); wording follow-up already accepted in the rulings.

### F7 — NOTE — markers
- `actions.ts:436-438` (`if (branchText(e)) return …; throw e; }`) carry no `HR VIS-5e` marker while the surrounding lines do. Cosmetic.

No scope creep, no dead code, no marker-only lines found in the diff. Nothing from the "Not this round" list was touched.

---

## Checked and found correct (verified by reading)

**G1 `requestLeaveAction` (actions.ts:417-471)**
- Only the `hrTarget` call is wrapped; `branchText` is `instanceof HrBranchError` (actions.ts:77-79; no subclasses in `src`); everything else is re-thrown.
- Result is `leaveRefusal("noPermission")` — the same call as the two key refusals (actions.ts:420, 440): identical object, no unit id.
- Guard order unchanged: session → shop-level key → on-behalf flag → form completeness → target lookup → key at the target's branch → own-row resolve → service. Nothing is written before the return; `revalidate` is not reached.
- Both reasons of `unitTargetOf` (other branch / unassigned branch) map to the same result — within the ruling ("an `HrBranchError` from the target lookup").
- Only caller: `requestLeaveFromPage` (`leave/page.tsx:16-21`) → `?lmsg=<code>`.

**G3 per-person opening actions (payroll-opening-actions.ts:81-88)**
- Malformed id (non-string, or failing `ID_RE`): `await requireTenant()` first, then `redirect("/app")` — a constant; nothing from the request is in the target. The non-string case is narrowed before `ID_RE.test` (ruling).
- Well-formed id: straight into `one()` — session → `ID_RE(systemId)` + `hrTargetOwned` → key gate → id format → service, unchanged.
- Pictures/log: forged `["../../x y"]` and `[123]` both end at `/app`, row count 5 → 5.

**G4 holidays year (settings/page.tsx:123-125)**
- `^\d{4}$` then 2000–2999, else the current Thai-calendar year. Empty, non-numeric, negative, float, longer than 4 digits, repeated `year` params → current year. `1483` (Thai user typing «2026») → current year.
- `year` is the single value used by `listHolidays` (line 127; the service has the same bounds, settings.ts:637), the title, the year field default, the preset's hidden field (line 495), and every redirect of the tab's actions (lines 171, 175, 181).
- Known limit, within the ruling: a Thai user typing «2027» also lands on the current year, not 2027.

**G5 / G6 (leave/page.tsx:15-27, ui.tsx:306, 417-421)**
- The allowlist mechanism is unchanged (`Object.keys(thMessages.hr.leave.requestMsg)`, string-typed param only); it gains `paid` through G2. The page renders `tl("requestMsg.<code>")`; no raw text from the URL.
- The flash is the first child of the section, same classes as the cancel-leave refusal (`approvals/page.tsx:130`).
- The no-permission block is suppressed only for `flash === "noPermission"`, whose sentence is the same key the block prints.

**G2 / messages**
- `hr.leave.requestMsg.paid` equals `hr.leave.cancelMsg.paid` byte for byte in th and en; the th text equals `CORRECTION_TEXT.paid` (`correction-rules.ts:23`) that the service throws, so `leaveRefusalOf` maps it to code `paid`.
- `requestMsg` key sets are identical in th and en (23 keys); `hr.legacy.leave.fileTitle` exists once in each (ยื่นใบลา / File leave).
- The three test ids are in `scripts/hr-ui-inventory.json`.

**G7 — the parts that are right**
- Owner, all-branch manager, staff holding `hr.leave.decide` (in `INBOX_READER_KEYS`, leave.ts:1092; `visibleTypes` via `leaveRowScopeOf`), and a branch manager with loaned-in staff (single loan) keep the controls.
- Own leave: excluded by the inbox (`inbox.ts:161`) and refused by the service for everyone including the owner (`service.ts:693`) — consistent.
- Scope: same `ctx` (tenant from the session, system id validated by the page before the section renders) and same `viewer` as the rest of the section. Not called when `pending.length === 0`.
- Rows shown: `pending.map` in both branches — same set, same order. Fields: name · type · dates · `pendingMeta` · `reason` — the same strings the bulk list showed; `reason` is still only present for `hr.leave.read` viewers (`privacy.ts:216`). No new field, no new name.

---

## Pictures

Opened: **64 of 64** — 22 under `press/pics/`, 30 under `press/f3/`, 4 under `press/f3b/`, 8 under `press/f3d/`. `press/superseded/` ignored. Plus 4 from `/root/qc/hr-vis5e-fix2/press/pics/` as comparison (payrollSelf th 390, staff th 1440, owner th 1440, holidays owner th 1440) — a sample, not all 48.
Full-page pictures taller than ~2000 px were viewed downscaled; small grey text in those was read from the matching viewport picture where one exists.

| Check | Result |
|---|---|
| Refusal visible in the first screen, 1440 and 390, many pending rows (`f3d/*--viewport.png`, 11 rows) | Yes, directly under the tabs, red frame, red medium text — same look as the cancel-leave refusal |
| G1 loan case through the page (`f3b/*`, branch manager, 7 rows) | Red «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» / "No access yet — contact the shop owner" first; no unit id |
| payrollSelf block (`pics/09-leave--payrollSelf--*`, `f3/6-g6-*`) | Own block headed «ยื่นใบลา» / "File leave" with the sentence under it, separate from the empty pending text; reads clearly. With the code: red line only, block gone (see F6) |
| Staff with own pending request (`pics/09-leave--staff--*`, `f3/4-g7-staff-*`) | One bordered row, no checkbox, no "select all", no bulk buttons; form follows directly; looks intentional |
| Managers / owner lists and bulk buttons (`pics/09-leave--{owner,manager,manager-branch}--*`, `f3/5-g7-bulk-*`) | Unchanged against fix2; approve and reject each work with the confirm dialog, count drops by one, history shows the new status |
| Thai holidays tab after typing «2026» (`f3/3-g4-*`) | Lands on «วันหยุด 2569» with the two rows of the current year |
| G3 (`f3/7-g3-*`) | Forged id → `/app` home; per-person save and zero still record a row |
| Regression vs fix2 | None seen in the 4 compared pairs. The tab strip clipped at 390 is the same in fix2 |
| Privacy by eye | staff: only their own row (pending and history); payrollSelf: no leave rows at all. The OT request of another employee on payrollSelf's page is the OT section, same in fix2 |

Picture oddities, not findings: `f3/7-g3-opening-*` show the sticky header stitched into the middle of the full-page capture (capture artefact after the anchor scroll); `7-g3-forged-en-390.png` shows `/app` in Thai.

## Not reviewed
- No live reproduction of F1; no suites, typecheck or build run.
- Oracle and script changes in the same commits (`scripts/qc-hr-vis-5e-*`), the red/sim notes and the builder's notes.
- Shops with an approval chain end to end (named as unverified in the rulings).
- `node_modules/next/dist/docs/` was not consulted: no finding depends on framework behaviour beyond `redirect()` not returning, which the unchanged neighbouring code already relies on.
- 44 of the 48 fix2 comparison pictures.
