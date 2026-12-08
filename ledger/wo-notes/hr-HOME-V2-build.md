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
