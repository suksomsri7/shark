# TENANT-V2 — system guard on the V2 HR actions the hotfix did not cover (controller, 3 Dec 2026)

Tree `/root/projects/shark-hr-b` · branch `wip/hr-tenant-v2` (cut from `wip/hr-vis-5e-merge` 360810153) · lane DB ep-orange-dust · port 3272 (no server needed for this ticket).
Read: `hr-brief-COMMON.md` → `hr-brief-HF-TENANT.md` → the hotfix notes on main (`git show origin/main:ledger/wo-notes/hr-HF-TENANT-{oracle,build,review}.md`) and its oracle (`git show origin/main:scripts/qc-hr-hf-tenant.mts`) → this file (wins).
Wrappers, typecheck rule, commit rule: `hr-brief-VIS-5e-LANES.md`. No push, no production, no `.env*`, no build.

## What the survey found (3 Dec, read-only, head 360810153)
No cross-shop read, write or existence oracle: every V2 HR query is scoped to the caller's tenant. What is missing is the explicit system guard `hrTargetOwned` (tenant + type HR [+ employee in that system]) on the actions below; without it a caller can act on rows of their OWN shop that carry another shop's system id (possible only as residue of the pre-hotfix bug) and `revalidatePath` another shop's URL.

## Pattern (same as the hotfix — do not invent another)
`hrTargetOwned` from `src/lib/modules/hr/hr-target.ts`, file NOT edited (blob pinned to main's copy). The guard is placed after the action's own input validation and synchronous permission check, as the first `await` after `requireTenant()`. Refusal = the answer the action already gives today for an unknown system, byte for byte; foreign, unknown and non-HR systems are indistinguishable. No new access, no changed message for any legitimate caller.

## In scope
| # | file · action | guard | refusal to keep |
|---|---|---|---|
| T1 | `actions.ts` `cancelLeaveAction` | system only | lane D's not-found result (`CANCEL_NOT_FOUND` text and its code); no advisory lock taken before the guard |
| T2 | `ot-actions.ts` `requestOtAction` `decideOtAction` `revokeOtAction` `cancelOtAction` | system (+ `employeeId` on the on-behalf request) | `OT_TEXT.notFound` · `saveOtPolicyAction` keeps its current path and bytes (ruling) |
| T3 | `lifecycle-actions.ts` `offboardEmployeeAction` `addReviewNoteAction` `startChecklistAction` `confirmProbationAction` (system + employee) · `setTaskDoneAction` (system) | as stated | the `?life=` code the service returns today for no access |
| T4 | `line-actions.ts` `adminUnlinkLineAction` | system + employee | what `adminRefusal()` answers today |
| T5 | `swap-actions.ts` `requestSwapAction` `respondSwapAction` `cancelSwapAction` `decideSwapAction` | system | each action's current refusal |
| T6 | `actions.ts` `attachLeaveFileAction` `leaveAttachmentLinkAction` (stubs today) | system; attach also refuses empty `systemId`/`leaveId` | today's exact answers |

## Out of scope
- The five direct-argument actions without `typeof` (`saveEmployeeProfileAction`, `setPinAction`, `kioskClockAction`, `bulkDecideLeaveAction`, `requestAdjustmentAction`) and the ten guards of the hotfix: they arrive with the main merge (`hr-MAIN-MERGE-hf-resolution.patch`, applies cleanly on 360810153). The oracle carries ONE reminder check for them, registered as "red until main merge", so the gate cannot pass without the patch.
- `self-actions.ts` (already typed and self-derived), `requestLeaveAction` (fix round 2 + patch), `instanceof FormData` hardening, any wording change.

## Oracle (first; only `scripts/`, `ledger/wo-notes/`)
`scripts/qc-hr-tenant-v2.mts`, same house style as `qc-hr-hf-tenant`: static placement check per action (guard present, first await after `requireTenant`, `hr-target.ts` byte-identical to main's blob); live matrix per action with two shops on the lane DB — own HR system (unchanged result, same stored rows as before), other shop's HR system, unknown id, own non-HR system (all three: the same refusal bytes, zero rows written, zero rows changed in either shop, no lock held); a residue fixture (own-shop employee/leave/OT row tagged with the other shop's system id) proves the action no longer writes; legitimate-caller regression for every action in scope. Red first for the right reason, residue 0. Notes `hr-TENANT-V2-oracle.md` + `-red.txt`.
Then ONE builder, reviewer + hunter (privacy/tenant ticket), merge after VIS-5e and the main merge.

## Rulings after the oracle (controller, 3 Dec 2026 · oracle head d153dbc58 · base 10/23, intended reds S1–S6 L1–L5 K1 M1 · simulation 22/23, with the main-merge patch 23/23)
- **R1** `requestOtAction`: today's answers win (`OT_TEXT.noEmp` on the self path, `OT_TEXT.noPermRequest` on behalf; `notFound` only for an empty system). The table row T2 above is corrected by this line. ORACLE-EDIT of the two pinned lines.
- **R2** `revalidatePath` on the refused lifecycle path: not required to change; stays an INFO line.
- **R3** `requireMembership` directly after `requireTenant()` counts as the session; no reorder.
- **R4** `CANCEL_NOT_FOUND`: export it from `service.ts` (that one word is the only hunk allowed in the file); do not repeat the text.
- **R5** accepted: on a system that is not the caller's, the guard's refusal comes before the service's own validation message.
- **R6** builder's target = 22/23 with M1 the only red; 23/23 is required at the gate after the main merge.
- Builder also runs the older suites that read these files (picker list) — the oracle writer did not.

## Rulings after the builder (controller, 3 Dec 2026 · builder head e03592077 · tenant-v2 22/23, M1 only · typecheck 0 · 6 src files +27 −1)
- The 21 new reds in 11 older suites are file/hunk freezes that know no ticket after VIS-5e. They are not accepted as "lane state": several pin a ticket base and would stay red after the merge. **ORACLE-EDIT granted, narrowly:** one shared predicate "TENANT-V2 change set" = the two oracle files · add-only hunks in `actions.ts`, `ot-actions.ts`, `lifecycle-actions.ts`, `line-actions.ts`, `swap-actions.ts` whose every added line carries `HR TENANT-V2` and `◂` · in `service.ts` exactly the hunk `const CANCEL_NOT_FOUND` → `export const CANCEL_NOT_FOUND` with the string unchanged. Each judge (vis-5e C0-S1 D-S1 D-S2 · vis-5a S1 S2 S4 · vis-5d S1 S3 I4 · priv-2 S4 S5 · leave-3 ST2 ST3 · preprod-1 PP1-ST2 · h3.2 S1.8 · h3.4 S1.6 · h3.6 S1.6 · h3.9 S1.5 · h4.3 S1.6) accepts that set and nothing wider, with a negative control (an unmarked line, a changed string, a deletion). Body-hash pins of the guarded actions are re-pinned only after showing the body differs from the old one by the marked lines alone.
- R4 stands over vis-5d I4 and the h3.x freezes (same one-word hunk).
- h3.6 S1.6 "bank changed: bank-files/ui.tsx": find out whether that is a second cause or the same one; do not cover it with the predicate.
- Then independent reviewer + hunter on e03592077.
