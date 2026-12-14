# HR HOME-V2 — builder notes (items 1 + 4 · 8 Dec 2026)

Tree `/root/projects/shark-hr` · branch `wip/hr-home-v2` = ff to oracle e5132ddc9 + this commit · lane DB ep-nameless-sea via `scripts/qc-hr.sh` · port 3271 · logs `/tmp/hv2b/` (outside the tree).

## Changes
- **Item 1** `src/lib/modules/approval/service.ts` `countPending` (+16, marked `HR HOME-V2 ▸ ข้อ 1`): after the groupBy count, for a non-OWNER viewer with n > 0, one selected query `approvalDecision.findMany({ where: { decidedById, request: { status: "PENDING" } }, select: { requestId, stepOrder, request: { select: { policyId, currentStepOrder, unitId } } } })`; a request is subtracted once (Set) when `stepOrder < currentStepOrder` and `canDecideStep` passes on its current step (i.e. it was in n) — the W6 term of `listPending`. No `listPending` call, no unselected `approvalRequest.findMany` (A9).
- **Item 4** `src/lib/dashboard/widgets.ts` `pendingLeaves` (+7/−1, marked `HR HOME-V2 ▸ ข้อ 4`): `scopedLeaveWhere({tenantId, systemId: hr.id}, hrScopeOf(viewer.membership))` imported from `@/lib/modules/hr/scope`; null ⇒ 0; else `hrLeave.count({ status: "PENDING", ...w })`. No viewer (internal call) = shop-wide as before.
- **ORACLE-EDIT** `scripts/qc-home-sales.mts` (1 line, controller ruling 8 Dec): fixture employee gets `unitId: unitA.id` so LEAVE+ manager@A keeps 1579.

## Results (all `QC_FORCE=1` except run 1)
- qc-hr-home-v2: 20/20 unforced (8 RED→pass) · 20/20 forced · residue none both
- qc-home-sales 205/205 · qc-home-no-calendar 13/13 (next dev :3271, Z1 green, port closed after)
- qc-approval 16/16 · qc-approval-wiring 7/7 · qc-approval-edit 12/12 · qc-dashboard 7/7 · qc-dashboard-builder 6/6
- qc-hr-leave-3 53/53 · qc-hr-leave-3b 11/11 · qc-hr-vis-5e 143/143 · qc-hr-tenant-v2 24/24
- typecheck: exit 0, 0 errors (first try hit the torn gitignored `.next/dev/types/validator.ts` from the :3271 dev run — removed that file only, re-ran)

## Follow-ups
- countPending's extra query reads every decision of the viewer on PENDING requests (no take); size = viewer's own decisions on open requests — small in practice, not measured.

## Fix round (controller ruling after code review · ACCEPT WITH FOLLOW-UPS · 8 Dec)
- `approval/service.ts` countPending: `n = Math.max(0, n - hidden.size)` inside the HOME-V2 ข้อ 1 hunk (a step advance between the two queries cannot make it negative).
- `qc-home-sales.mts` (ORACLE-EDIT review F2): owner's `cardWord` positive control is now scored check **CW0** (was an info line) ⇒ suite total 206.
- `qc-hr-home-v2.mts` (ORACLE-EDIT review F1): A10–A12, fixture created after the A0–A8 snapshot (those numbers unchanged):
  - A10 named STAFF Y decided step 1 of 3 requests whose step 2 is a MANAGER rule ⇒ not subtracted · Y = 2
  - A11 MANAGER [A] decided step 1 of 4 branch-B requests ⇒ not subtracted · 26
  - A12 one request at step 3 with Z's decisions at steps 1 and 2 ⇒ subtracted once · Z = 2
- **Teeth proof** (uncommitted mutations, file restored from a byte copy, `cmp` clean):
  - drop the `canDecideStep` test ⇒ A10 ❌ (countPending 0 vs 2) · A11 ❌ (22 vs 26) · 21/23
  - Set → array (no de-duplication) ⇒ A12 ❌ (countPending 1 vs 2) · 22/23
- Results: qc-hr-home-v2 23/23 forced + 23/23 unforced (residue none) · qc-home-sales 206/206 (CW0 ✅) · qc-home-no-calendar 13/13 · server PID gone, 3271 closed · qc-approval 16/16 · qc-approval-wiring 7/7 · qc-approval-edit 12/12.
- Typecheck: exit 2 — all 270 errors in the gitignored generated `.next/dev/types/routes.d.ts`, torn by the :3271 dev run (validator.ts removed before the run per brief); routes.d.ts NOT removed (not authorized) — awaiting controller.
- Follow-ups (not in this round): index on ApprovalDecision(tenantId, decidedById) · HR hub list cap 100 vs uncapped card · unused `dashboardSummary`.
