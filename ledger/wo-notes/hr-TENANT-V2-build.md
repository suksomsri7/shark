# TENANT-V2 — build (3 Dec 2026)

Tree `/root/projects/shark-hr-b` · branch `wip/hr-tenant-v2` · start 5727c9189 (= V2 code 360810153 + oracle) · lane DB ep-orange-dust.
Builder only: no `scripts/`, `prisma/`, `.env*` edit · `hr-target.ts` not edited · no push · no build / server.
Source commits: 8259d04b5 (guards) + the follow-up commit of this note (LEAVE_TEXT import moved to its own added line — `actions.ts` is now add-only).
Diff vs 360810153 in `src/`: 6 files, +27 −1 (the −1/+1 is the `export` word in `service.ts`).

## Rows (line numbers at the final head)
| row | action | file:line of the guard | ids | refusal (unchanged bytes) | checks | result |
|---|---|---|---|---|---|---|
| T1 | cancelLeaveAction | actions.ts:493 | system | `{ ok:false, code: cancelCodeOf(CANCEL_NOT_FOUND), reason: CANCEL_NOT_FOUND }` | S1 L1 K1 C1 | green |
| T1 (R4) | – | service.ts:450 `export const CANCEL_NOT_FOUND` · actions.ts:29 import | | | S1 L1 | green |
| T2 | requestOtAction | ot-actions.ts:40 | system + `employeeId` when given | R1: on behalf `OT_TEXT.noPermRequest` · self `OT_TEXT.noEmp` | S2 L2 C2 | green |
| T2 | decideOtAction · revokeOtAction · cancelOtAction | ot-actions.ts:52 · :65 · :76 | system | `OT_TEXT.notFound` | S2 L2 C2 | green |
| T2 | saveOtPolicyAction | not touched | | | S7 | green |
| T3 | offboardEmployeeAction · addReviewNoteAction · startChecklistAction · confirmProbationAction | lifecycle-actions.ts:49 · :66 · :95 · :116 | system + employee | `back(profilePath(systemId, employeeId), { ok:false, reason: LIFE_TEXT.noAccess })` → `?life=l.noAccess#hr-life` | S3 L3 K1 C3 | green |
| T3 | setTaskDoneAction | lifecycle-actions.ts:105 | system | same, employee = the form's `employeeId` | S3 L3 C3 | green |
| T4 | adminUnlinkLineAction | line-actions.ts:35 (+ :34 `const employeeId`) | system + employee | `LINE_LINK_TEXT.notFound` | S4 L4 C4 | green |
| T5 | requestSwapAction | swap-actions.ts:40 | system | `SWAP_REFUSAL.shiftNotFound` | S5 L5 C5 | green |
| T5 | respondSwapAction · cancelSwapAction | swap-actions.ts:56 · :66 | system | throws `HrSwapActionError(SWAP_REFUSAL.stale)` | S5 L5 K1 C5 | green |
| T5 | decideSwapAction | swap-actions.ts:83 (after the key gate) | system | `SWAP_REFUSAL.stale` | S5 L5 K1 C5 | green |
| T6 | attachLeaveFileAction | actions.ts:470 (+ :469 empty-id line) | system | `LEAVE_TEXT.attachOff` | S6 L6 C6 | green |
| T6 | leaveAttachmentLinkAction | actions.ts:480 | system | `LEAVE_TEXT.linkNo` | S6 L6 C6 | green |
Imports: `hrTargetOwned` ot-actions.ts:10 · lifecycle-actions.ts:8 (+ `LIFE_TEXT` :13) · line-actions.ts:8 · swap-actions.ts:10 · `LEAVE_TEXT` actions.ts:39.
Every guard is the first await after `requireTenant()` (lifecycle: after `requireMembership`, R3), after the action's own empty-id / key check; no lock, no service call, no other await before it. Marker on every added line: `HR TENANT-V2 … ◂`.
Not applied (by order): main-merge patch, `typeof` lines of the five direct-argument actions. `git apply --check hr-MAIN-MERGE-hf-resolution.patch` on this head: clean.

## Ticket oracle
`qc-hr-tenant-v2`: forced ×2 on 8259d04b5 **22/23**, forced ×2 + unforced on the final source **22/23** — failed = M1 only (by design, R6) · `RESIDUE none` every run · exit code 1 (because of M1). Output: `hr-TENANT-V2-green.txt`.
Start of the ticket (oracle notes): 10/23.

## Other suites (lane DB, forced) — base = figures of 360810153 in `hr-VIS-5e-FIX-build.md`
| suite | base | after | |
|---|---|---|---|
| qc-hr-vis-5e | 123/123 | 120/123 | C0-S1 · D-S1 · D-S2 — change-set judges, see ORACLE-EDIT 1 |
| qc-hr-vis-5a | 42/42 | 39/42 | S1 · S2 · S4 — ORACLE-EDIT 2 |
| qc-hr-vis-5d | 28/28 | 25/28 | S1 · S3 · I4 — ORACLE-EDIT 3 |
| qc-hr-priv-2 | 47/47 | 45/47 | S4 · S5 — ORACLE-EDIT 4 |
| qc-hr-leave-3 | 53/53 | 51/53 | ST2 · ST3 — ORACLE-EDIT 5 |
| qc-hr-preprod-1 | 57/57 | 56/57 | PP1-ST2 — ORACLE-EDIT 6 |
| qc-hr-h3.2 | 64/64 | 63/64 | S1.8 frozen `service.ts` — ORACLE-EDIT 7 |
| qc-hr-h3.4 | 85/85 | 84/85 | S1.6 frozen `service.ts` — ORACLE-EDIT 7 |
| qc-hr-h3.6 | 62/62 | 61/62 | S1.6 frozen `service.ts` — ORACLE-EDIT 7 |
| qc-hr-h3.9 | 60/60 | 59/60 | S1.5 frozen `service.ts` — ORACLE-EDIT 7 |
| qc-hr-h4.3 | 45/45 | 44/45 | S1.6 "other oracles" = the two `qc-hr-tenant-v2*.mts` files (oracle writer's files, no builder hunk) — ORACLE-EDIT 8 |
| qc-hr-priv-3 | 27/28 (S4) | 27/28 (S4) | same known red |
| qc-hr-h0.5 | 67/71 | 67/71 | same four (S6.2 S6.4 S6.5 S6.7) |
| qc-hr-h4.2 | 56/57 (S1.7) | 56/57 (S1.7) | same |
| qc-nav-functions | red S5 | red S5 | same (HOTEL/BOOKING) |
| qc-hr-priv-3b | 20 | 20/20 | |
| qc-hf-hr-privacy | 194 | 194/194 | |
| h0.3 · h0.7 · h1.1 | 37 · 74 · 81 | 37/37 · 74/74 · 81/81 | |
| h2.1 · h2.2 · h2.3 · h2.4 · h2.5 · h2.6 · h2.7 · h2.9 · h2.10 · h2.11 | 90 · 60 · 79 · 68 · 79 · 56 · 94 · 58 · 57 · 70 | all the same, green | |
| h3.1 · h3.3 · h3.4-ytd · h3.5 · h3.7 · h3.8 | 58 · 51 · 44 · 53 · 68 · 78 | all the same, green | |
| h4.1 · h4.4 · h4.5 · h4.6 · h4.8 · hf-sso | 47 · 86 · 90 · 69 · 48 · 41 | all the same, green | |
| attendance · hr · bulk-ops · leave-booking · payroll · payadjust · payroll-reverse · roster · booking-hours-hr · calendar · approval · approval-wiring · approval-edit · crm-c3.3 · crm-c0.3 · ai-proposals · ai-tools · chat-staff-perms · account-cpa | green | 31 · 9 · 13 · 14 · 19 · 27 · 14 · 24 · 13 · 9 · 16 · 7 · 12 · 90 · 88 · 16 · 18 · 49 · 107, all green | |
| seed-hr-qc (first) | 34/34 | 34/34 | |
| fitness · fitness-hr, with and without DB env | rc 0 | 54/54 · 9/9, rc 0 ×4 (before each source commit) | |
| typecheck (iso.sh, ISO_MEM=14000M, heap 12288, gate lock; final source) | rc 0 | rc 0 (`scratchpad/tv2/log/tc.rc`) | |

Picker line: `# LEAN · changed: src/lib/modules/hr/actions.ts src/lib/modules/hr/lifecycle-actions.ts src/lib/modules/hr/line-actions.ts src/lib/modules/hr/ot-actions.ts src/lib/modules/hr/service.ts src/lib/modules/hr/swap-actions.ts · oracles picked: qc-hr-h0.3 qc-hr-h0.5 qc-hr-h0.7 qc-hr-h1.1 qc-hr-h2.1 qc-hr-h2.2 qc-hr-h2.3 qc-hr-h2.4 qc-hr-h2.5 qc-hr-h2.6 qc-hr-h2.7 qc-hr-h2.9 qc-hr-h2.10 qc-hr-h2.11 qc-hr-h3.1 qc-hr-h3.2 qc-hr-h3.3 qc-hr-h3.4 qc-hr-h3.4-ytd-lib qc-hr-h3.5 qc-hr-h3.6 qc-hr-h3.7 qc-hr-h3.8 qc-hr-h3.9 qc-hr-h4.1 qc-hr-h4.2-lib qc-hr-h4.3-lib qc-hr-h4.4 qc-hr-h4.5-lib qc-hr-h4.6 qc-hr-h4.8 qc-hr-hf-sso · skipped: qc-hr-h0.1 qc-hr-h0.2 qc-hr-h0.6 qc-hr-h1.2 qc-hr-h1.3 qc-hr-h3.4-lib qc-hr-h3.4-ytd qc-hr-h3.6-lib qc-hr-h3.7-lib qc-hr-h3.8-lib qc-hr-h4.2 qc-hr-h4.3 qc-hr-h4.5 qc-hr-h4.5-fix-lib qc-hr-h4.8-lib`
The picker names four `-lib` files (not runnable); their suites were run instead: h3.4-ytd, h4.2, h4.3, h4.5.
Which source each figure is from: everything from h0.5 on in the picker list, and the re-run of the judge suites + h0.3 + h0.5 + the ticket oracle, ran on the final source; the first pass of the judge suites and h0.3 ran on 8259d04b5 (same figures both times).

## ORACLE-EDIT requests
All eleven new reds are file / hunk judges that compare the tree with merge-base(HEAD, `session/hr`) = e2831c861 and know no ticket after VIS-5e; none is a behaviour check. No code was bent for them (no VIS-5e / LEAVE-3 marker added to TENANT-V2 lines). Requested: accept the TENANT-V2 change set in each — the two oracle files `scripts/qc-hr-tenant-v2.mts` + `-lib.mts`, and in `src/` exactly: `actions.ts` · `ot-actions.ts` · `lifecycle-actions.ts` · `line-actions.ts` · `swap-actions.ts` with add-only hunks whose every added line carries `HR TENANT-V2` and `◂`, and `service.ts` with the single hunk `-const CANCEL_NOT_FOUND = …` / `+export const CANCEL_NOT_FOUND = …` (same string; no marker possible, R4 allows one word only).
| # | suite · check | what it refuses |
|---|---|---|
| 1 | vis-5e · C0-S1 | outside = the two oracle files + the action files |
| 1 | vis-5e · D-S1, D-S2 | `actions.ts` hunks @29 (import `CANCEL_NOT_FOUND`), @39 (import `LEAVE_TEXT`), @469–470, @480, @493: no "HR VIS-5e · D … ◂"; D-S2 also "only the named functions differ" — `attachLeaveFileAction` and `leaveAttachmentLinkAction` are not named functions of lane D |
| 2 | vis-5a · S1 | untouched list: `actions.ts` (+ the other action files; the printed list is cut) |
| 2 | vis-5a · S2 | outside = the two oracle files + the six `src` files |
| 2 | vis-5a · S4 | body hash of the 17 guarded actions (printed: attachLeaveFile, leaveAttachmentLink, cancelLeave, `actions.ts:file`, four lifecycle actions; list cut) |
| 3 | vis-5d · S1 | outside = same eight files |
| 3 | vis-5d · S3 | untouched: `lifecycle-actions.ts`, `line-actions.ts` |
| 3 | vis-5d · I4 | `noThaiLiteral:service.ts:1` — the re-added `export const CANCEL_NOT_FOUND = "ไม่พบใบลา หรืออยู่นอกร้านนี้";` line (text unchanged, R4) |
| 4 | priv-2 · S4 | frozen: `lifecycle-actions.ts`, `line-actions.ts`, … (cut) · oracles: the two tenant-v2 files |
| 4 | priv-2 · S5 | outside: lifecycle/line/ot/swap action files · `hr/actions.ts:unmarked` · `hr/service.ts:unmarked` |
| 5 | leave-3 · ST2 | outside: two oracle files + actions/lifecycle/line/ot action files · frozen: `swap-actions.ts` |
| 5 | leave-3 · ST3 | `actions.ts#1…#8` not marked HR LEAVE-3 (5 are this ticket's; the rest are the VIS-5e hunks, which fall to this judge once the file is no longer accepted as a VIS-5e file) |
| 6 | preprod-1 · PP1-ST2 | frozen: `ot-actions.ts` |
| 7 | h3.2 S1.8 · h3.4 S1.6 · h3.6 S1.6 · h3.9 S1.5 | frozen: `service.ts` (the `export` word) |
| 8 | h4.3 · S1.6 | "other oracles": the two tenant-v2 oracle files (already so at the oracle head; nothing of the builder) |
Deduced, not run: at the oracle head 5727c9189 (no source change) vis-5e C0-S1, vis-5a S2, vis-5d S1, priv-2 S4, leave-3 ST2 and h4.3 S1.6 are already red because of the two oracle files; and all of these turn green by themselves once the branch is in `session/hr` (the merge-base moves).

## Who gains / loses
- Gains: nobody. No new path, no weaker check; every service call is unchanged and still does its own checks.
- Loses: only a caller acting on residue rows (rows of the caller's own shop that carry another shop's system id) — now refused with the answer of an unknown system, nothing written, no lock taken (L1–L5, K1).
- Message order for an invalid form (R5, accepted): on a system that is not the caller's HR system, or a lifecycle / LINE employee id that is not in it, the guard's refusal comes before the service's validation text (e.g. offboard without a reason + unknown employee: `l.noAccess` instead of `l.reason`). Callers with a valid target see the same bytes as before (C1–C6).
- `revalidatePath` on a refused lifecycle call is still made for the path of the submitted ids (R2, INFO line of the oracle).

## §F self-check
1. no new page/route/`?msg=` code — n/a · 2. no transaction body touched; the guard runs before any tx — ok · 3. branch scope untouched (services unchanged; the guard has no permission rule) — ok · 4. refusals = existing Thai constants, imported, no new text — ok · 5. no tx option — n/a · 6. no migration — n/a · 7. no privileged path changed; no second connection under a lock (guard is before every lock, K1) — ok · 8. no rate limit — n/a · 9. no event — n/a · 10. changed files = five action files of the brief + `service.ts` (R4, one word) + this note and the green output; no §D hot file — ok.

## Not verified
- Browser / real server-action transport; UI callers of the 17 actions were not read or pressed (no server in this ticket).
- 23/23 with the main-merge patch on top of these hunks (only `git apply --check`: clean).
- That the judge reds above disappear after the merge into `session/hr`, and their state at the oracle head — deduced from the printed lists, not run.
- h3.6 S1.6 also prints "bank changed: bank-files/ui.tsx" (a VIS-5e file, present on the base where the check was green); not separated from the `service.ts` cause.
- Viewer roles beyond the oracle's fixture (branch-limited managers, non-owner deciders) and B on its own system with A's row ids — as listed under "Not covered" in the oracle notes.
- Next.js: only `redirect` was looked up (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/redirect.md`: throws, type `never`, must be outside try/catch) — the guard calls the existing `back()` outside any try.

## Left behind
No fixture rows (RESIDUE none). `seed-hr-qc` was run once before the suites (34/34, the controller's routine); not taken down. Scratch: `scratchpad/tv2/` (runner + logs, untracked).
