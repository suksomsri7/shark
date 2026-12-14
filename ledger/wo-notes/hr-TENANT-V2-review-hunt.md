# TENANT-V2 — independent review + hunt (3 Dec 2026)

Tree `/root/projects/shark-hr-b` · branch `wip/hr-tenant-v2` · builder head `e03592077` · product diff `git diff 360810153 e03592077 -- src` (6 files, +27 −1).
Reviewer did not edit product code, oracles or seed. Scripts: `scratchpad/hunt-tv2/hunt.mts` (+ `base/` = the five action files of 360810153 extracted with `git show`, imports rewritten to `@/lib/modules/hr/…`, so HEAD and BASE actions run side by side on the same services). Full output: `scratchpad/hunt-tv2/run1.txt` (one run, exit 0, lane DB ep-orange-dust through `iso.sh` + `qc-hr.sh` + `with-gate-lock.sh`).

## Verdict: ACCEPT WITH FOLLOW-UPS

No cross-shop read, write or existence oracle found; no legitimate caller broken; the diff is what the brief asked for. Two follow-ups, neither a regression of this ticket: F1 (cross-shop advisory-lock wait in the "T9" shape, pre-existing, not closed by a system-only guard) and F2 (new same-shop existence signal from the guard-before-validation order).

## Findings

| # | Severity | What | Evidence |
|---|---|---|---|
| F1 | SHOULD-FIX (pre-existing, same on BASE; outside the brief's guard pattern) | Shop B, on its OWN HR system, with a leave / swap id of shop A, waits on A's advisory lock. `cancelLeave` (`service.ts:807`, key `hr-leave:<id>`) and `respondSwap` / `cancelSwap` / `decideSwap` (`swap.ts:389`, `:447`, `:481` via `lockSwapInTx`, key `hr-swap:<id>`) take a lock keyed only by the caller-supplied id BEFORE the tenant-scoped read. The system-only guard passes (the system is B's), so the lock is still reached. | Run: key of A's row held in another connection → B's call on SB with A's id showed `wait_event = advisory`; with the key held 3000 ms the calls hung 3040 / 3031 / 3032 / 3053 / 3033 / 3060 ms (cancelLeave · respond reject · respond accept · cancelSwap · decideSwap reject · approve), then answered the normal not-found bytes, Δ none. BASE: same wait. Nothing of A is read or written; B's own transaction also holds A's key for the few ms it runs. Effect: A's in-flight transaction on that row delays B (and B's call can delay A by a query's duration); a weak "this id is busy right now" timing signal for someone who already knows A's cuid. |
| F2 | NOTE (same shop only; new with this ticket) | Guard-before-validation creates an id-existence signal inside one shop for the two lifecycle actions that validate the form before looking the employee up: a branch-limited manager sending an INVALID form gets the validation code for an employee that exists in the system but outside their branch, and `l.noAccess` for an id that does not exist. On BASE both answered the validation code. | Run (manager of branch U1b + key `hr.employee.create`, system SB, employee of branch U1): `offboardEmployeeAction` reason="" → HEAD real `life=l.reason` vs ghost `life=l.noAccess`; BASE `l.reason` both. `addReviewNoteAction` kind="??" → HEAD real `l.kind` vs ghost `l.noAccess`; BASE `l.kind` both. Not cross-shop (A's employee and a ghost both give `l.noAccess` on HEAD), not cross-system (employee of SB2 through SB = `l.noAccess`, same as ghost). Needs a known cuid. Consistent with ruling R5's spirit but R5 names only "a system that is not the caller's" — needs a controller line. |
| F3 | NOTE (ruling R2, confirmed) | The five lifecycle actions still call `revalidatePath("/app/sys/<foreign or unknown system>/hr/employees/<id>")` on the refused path (`back()` in `lifecycle-actions.ts`). | 30 refused drives listed in the run under INFO; same on BASE. No data effect observed (fingerprints unchanged). |
| F4 | NOTE (out of scope, closed by the main-merge patch) | `saveEmployeeProfileAction` / `setPinAction` still write B's own residue rows through A's system id, and accept object-typed `systemId` / `employeeId` (`{not:'zz'}`, `{in:[SA]}`, `{contains:''}`). | 60 drives as owner of B: 11 wrote, all inside shop B (`HrEmployee:B`, `Party:B`, `AuditLog:B`); shop A fingerprint unchanged in all 60; A after the phase: 5 employees, 0 renamed, 0 with PIN. `kioskClock`, `bulkDecideLeave`, `requestAdjustment`: no write in any form. No cross-tenant effect could be produced. |

## Part 1 — review by reading

- Diff is add-only in the five action files; every added line carries `HR TENANT-V2 … ◂`; `service.ts` = the word `export` on `CANCEL_NOT_FOUND`, string unchanged. `hr-target.ts` untouched.
- All 17 actions: the guard is the first `await` after `requireTenant()` (lifecycle: after `requireMembership`, R3), after the action's own empty-id / key checks (`ctxOf` null, `can(...)`, `assertCan` in `decideSwapAction`), before any service call. No path reaches the service around it; `ctxOf` is synchronous and touches no DB. In `adminUnlinkLineAction` `actorOf()` (requireMembership) now runs after the guard — session read only.
- Ids: employee passed where the action takes one (offboard, addReviewNote, startChecklist, confirmProbation, adminUnlinkLine, requestOt on behalf); system only elsewhere as the brief's table says. `HrEmployee` and every HR table are system-axis in `core/scope.ts`, so `tenantDb(ctx)` filters tenant + system in the guard.
- Refusals: each is the constant the action/service already returned (`CANCEL_NOT_FOUND` + code, `OT_TEXT.notFound`, `noPermRequest` / `noEmp` per R1, `LIFE_TEXT.noAccess` through `back()`, `LINE_LINK_TEXT.notFound` = `adminRefusal()`, `SWAP_REFUSAL.shiftNotFound` / `stale`, `LEAVE_TEXT.attachOff` / `linkNo`).
- Services read for lock order: OT (`ot.ts` gate / cancel / settleTx) and LINE lock only after a tenant+system-scoped row is found; `offboardEmployee` / `startChecklist` lock `hr:emp:<id>` before the read but the employee guard now stops a foreign id first; `cancelLeave` and the three swap paths lock by raw id first → F1.
- Behaviour change for own-system callers, by reading: only the validation-order effect of F2 (employee id not in the system) and R5.

## Part 2 — attacks that held (run, counts)

Fingerprint = md5 of every row of 430 tenant tables for shops A, B, C after every drive.

| Attack | Drives | Result |
|---|---|---|
| H1 T9: B on its own system SB with A's ids (all 20 id-bearing forms, incl. approve / accept variants) | 20 | answer byte-equal to a ghost id on SB, Δ none; BASE same |
| H1 T9 mixed (own entry → A's employee · own entry+target → A's roster entry · A's task · A's linked employee · invalid forms · staff without key) | 9 | real = ghost, Δ none |
| Cross-reference after H1/H2: rows of B pointing at A's employees, 29 tables with `employeeId` | — | 0 |
| H2: B on SA with B's own ids · with A's ids · on unknown id U · on own non-HR SN (own ids, A's ids) | 5 × 21 | kept refusal bytes every time (foreign = unknown = non-HR), Δ none |
| H4 residue (B's rows tagged SA, B users linked to them) | 21 | HEAD refused all, Δ none. BASE wrote in 14 of them (cancelLeave, requestOt on behalf, decide/revoke/cancel OT, note, checklist, task, probation, offboard, LINE unlink, swap request/respond/cancel/decide) — the hole the ticket closes |
| H4b other actions on residue / foreign system: `acknowledgeReviewNoteAction`, `unlinkMyLineAction`, `saveOtPolicyAction` (SA, U, SN), `saveLifecyclePolicyAction` (SA, SN), `saveLinePolicyAction` (SA, SN) | 9 | refused, Δ none |
| H5 locks: A's keys held, B calls with A's ids on SA / U / SN | 3 × 20 | no wait, Δ none |
| H5 locks, T9 shape (SB + A's ids) | 20 | 14 no wait · 6 wait → F1 |
| H3 same shop, two HR systems + branches (manager of U1 via SB→SB2 rows, via SB2→SB2 rows, via SB2→SB rows · owner via SB→SB2 rows, via SB2→SB rows · other-branch manager via SB) | 6 × 20 | HEAD = BASE byte for byte, no write: nothing newly reachable, nothing newly refused |
| H3 existence probes, 8 shapes × (real, ghost) × (HEAD, BASE) | 32 | 6 shapes real = ghost; 2 → F2 |
| H7 open items as owner of B | 60 | no change in A or C (F4) |
| H6 legitimate callers: HEAD on shop A (after all attacks) vs BASE on identical twin shop C | 24 pairs | 24/24 same answer and same tables written; 19 succeeded; end state of A = C (row counts of every tenant table, status groups of leave / OT / swap / employee / LINE / audit actions / outbox types / memberships, 16 pinned rows) |

H6 callers that succeeded on HEAD: employee — cancelLeave, requestOt self, requestSwap, cancelSwap, respondSwap accept; branch manager — requestOt on behalf, OT approve, setTaskDone, offboard; manager — OT reject, LINE unlink; owner — OT approve (yesterday's request), revokeOt, cancelOt, addReviewNote, startChecklist, confirmProbation, offboard of an employee with a linked account + revoke access (Membership row removed, open swap cancelled), task undo.

## Residue proof

Before cleanup: 17 tenant tables non-empty in my 3 shops (e.g. AuditLog 60, HrEmployee 25, HrOtRequest 30), 5 rate buckets keyed with my tenant ids. After: `residueOf=[]`, tenant-table rows `[]` (430 tables × 3 shops), users with my slug 0, tenants `qc-hunt-tv2-*` 0, sessions 0, rate buckets with my tenant ids 0. Tree: nothing tracked changed; only `scratchpad/hunt-tv2/` (untracked). Nothing committed.

## Verified by running / by reading / inferred

- Running: everything in the tables above.
- Reading only: guard placement per action; lock order in services; `requestSwap` roster keys are system-scoped and taken only after the entry is found in scope; kiosk limiter keys carry the tenant id (`pin.ts`), so no cross-shop bucket burn.
- Inferred: a second HR system of the same shop passes the guard for its own rightful callers (guard is `id + type HR` in the tenant; the run showed SB passing in a two-system shop, but the full success matrix was driven in single-system shops only).

## Not tried

- `decideSwapAction` success: my manager / branch manager lacked the scheduling key (refused identically on HEAD and BASE); the accepted swap therefore stayed PENDING and was cancelled by the offboard. The oracle's C5 covers owner reject only; approve-and-apply by a legitimate decider was not driven by me.
- OT approval that actually settles money: approve ran through `settleTx` (same tables on both sides) but no `HrPayAdjustment` was produced (no attendance for that day).
- Self LINE unlink success (`unlinkMyLineAction` was driven only on residue and after offboard).
- What pages / reads still show residue rows: only actions were driven; page loaders under `/app/sys/<id>/hr` not opened (no server allowed).
- A user who is a member of both shops; non-FormData arguments to the 17 form actions; concurrency of two legitimate calls; the older suites; typecheck.
