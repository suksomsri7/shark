# TENANT-V2 — oracle (3 Dec 2026)

Brief `ledger/hr-briefs/hr-brief-TENANT-V2.md` (tree shark-hr-merge). Oracle writer only — no `src/` file edited.
Tree `/root/projects/shark-hr-b` · branch `wip/hr-tenant-v2` · base **360810153** · lane DB ep-orange-dust (`prisma migrate status`: 227 migrations, "Database schema is up to date").

Files: `scripts/qc-hr-tenant-v2.mts` (22 KB) · `scripts/qc-hr-tenant-v2-lib.mts` (17 KB, helpers) · `ledger/wo-notes/hr-TENANT-V2-red.txt`.

## Run
```
bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-tenant-v2.mts   # ~70 s
bash scripts/iso.sh pnpm exec tsx scripts/qc-hr-tenant-v2.mts --static | --list                                                      # no DB
```
`QC_TV2_DUMP=1` prints every drive (answer · changed tables · revalidated paths). Without `QC_FORCE=1` the suite is SKIPPED (exit 0) while `ot-actions.ts` has no `hrTargetOwned`.
The static part reads the tree the oracle file itself lives in (not the working directory), i.e. the same sources the live part imports.

## Fixture
Shop A (owner `ao`, staff `as1` `as2`, HR system **SA**) · shop B (owner `xo`, staff `xs1` `xs2`, HR system SB, POS system **SN**) · **U** = well-formed id that does not exist.
`buildWorld()` seeds the same 21 rows twice on **SA**: tenant A = rightful rows · tenant B = **residue** (rows of B's own shop carrying A's system id — what the pre-hotfix bug could leave):
5 employees (e1 linked to staff 1, e2 linked to staff 2, e3 plain, e4 PROBATION, e5 to offboard) · 2 salary profiles · 1 PENDING leave · 3 OT requests (PENDING / APPROVED / PENDING filed by the owner) · 1 onboarding task · 1 ACTIVE LINE link · 1 shift + 4 published roster entries · 3 swap requests (AWAITING_PEER ×2, PENDING).
Dates = today (Bangkok) + n, because the services use the real clock (OT window, swap "not in the past"); no fixed calendar date.
Every drive is fingerprinted: md5 of all rows of 430 tenant tables for both shops, before/after.

## Checks (23) — base 360810153: **10/23**, as registered 23/23, twice, `RESIDUE none` both times
| id | brief row | base | what / red reason on the base |
|---|---|---|---|
| S0 | pattern | GREEN | `hr-target.ts` = main's blob `d033fd775909d57ccf5e4874ae3069833b73ac21`, no `"use server"` |
| S1–S6 | T1–T6 | **RED** | static: guard absent in all 17 actions; no `hr-target` import in ot/lifecycle/line/swap action files |
| S7 | T2 ruling | GREEN | `saveOtPolicyAction` body sha (comment-stripped) = base `bea22d825fc07087…` |
| L1 | T1 | **RED** | B's staff cancels B's residue leave on SA → `{"ok":true}`, `HrLeave:B` + `AuditLog:B` written |
| L2 | T2 | **RED** | residue on SA: on-behalf request creates `HrOtRequest:B`; decide / revoke / cancel change the residue request (+ audit, + outbox for decide/revoke). After ruling R1 the request answers on U / SN / SA-with-A-ids already match (4 failing drives, all residue) |
| L3 | T3 | **RED** | residue on SA: note, checklist (7 tasks + outbox), task tick, probation pass, offboard all write in tenant B and redirect `?life=ok` |
| L4 | T4 | **RED** | residue LINE link ended (`HrLineLink:B`, `AuditLog:B`, `AppNotification:B`) |
| L5 | T5 | **RED** | residue on SA: request creates a swap (+ outbox), respond / cancel / decide change the residue swaps |
| L6 | T6 | GREEN | stubs: identical bytes on own / SA / U / SN and for empty ids, nothing written (the guard changes no byte) |
| K1 | T1 (+T3, T5) | **RED** | with the advisory key of one of A's rows held by another session, B's call on SA **waits for it** in all six: `hr-leave:<leave>` (cancel) · `hr:emp:<emp>` (offboard, start checklist) · `hr-swap:<swap>` (respond, cancel, decide) |
| C1–C6 | T1–T6 | GREEN | rightful caller of A on SA, after B's attempts: pinned answer + pinned set of written tables + stored state, for all 18 action forms |
| M1 | out of scope | **RED until the main merge** | the five direct-argument actions have no `typeof` first line |
| Z1 | – | GREEN | residue none (qc-hr-lib `residueOf` + all-table sweep count) |

Intended reds on the base (13): S1 S2 S3 S4 S5 S6 · L1 L2 L3 L4 L5 · K1 · M1.
Rule of every L drive (4 targets per action form: U, SN, SA with A's ids, SA with residue ids): answer == the kept refusal **and** no table of either shop changes. So foreign = unknown = non-HR by construction.
On the base the three no-residue targets already refuse with no write for every action (the survey's "no cross-shop read/write" holds); only residue ids write.

## Simulation (throwaway worktree `/tmp/tv2-sim`, removed with `git worktree remove`; lane tree untouched)
26 added lines in the 5 action files exactly in the form the static check expects:
- sim guards only → **22/23, only M1 red**, RESIDUE none (`--static` in the worktree: only M1 red).
- sim guards + `ledger/wo-notes/hr-MAIN-MERGE-hf-resolution.patch` (`git apply` clean on top of the guards) → **23/23**, exit 0, RESIDUE none.
- negative control (static): guard of `decideOtAction` moved above its `can()` line → S2 red "guard must come after …"; `{ employeeId }` dropped from `offboardEmployeeAction` → S3 red.
How it was run: the worktree has no env file, so the live run was started from the lane tree with the normal wrappers and executed the worktree's copy
(`… pnpm exec tsx --tsconfig /tmp/tv2-sim/tsconfig.json /tmp/tv2-sim/scripts/qc-hr-tenant-v2.mts`; `node_modules` symlinked). L/K going green proves the worktree's sources ran.

## Kept refusals — exact bytes today (read in the code, confirmed live on U)
| action | answer the oracle pins | source |
|---|---|---|
| `cancelLeaveAction` | `{ ok: false, code: "notFound", reason: "ไม่พบใบลา หรืออยู่นอกร้านนี้" }` | `service.ts:450` `CANCEL_NOT_FOUND` (**not exported**) · code = key of `hr.leave.cancelMsg` in `messages/th/common.json` via `cancelCodeOf` |
| `decideOtAction` `revokeOtAction` `cancelOtAction` | `{ ok: false, reason: "ไม่พบคำขอ OT นี้ หรือคุณไม่มีสิทธิ์ดำเนินการ" }` | `ot-rules.ts:49` `OT_TEXT.notFound` |
| `requestOtAction` (ruling R1) | on behalf: `{ ok: false, reason: "คุณไม่มีสิทธิ์ยื่นคำขอ OT แทนพนักงานคนนี้" }` · self: `{ ok: false, reason: "บัญชีของคุณยังไม่ได้ผูกกับพนักงาน — ติดต่อผู้จัดการ" }` | `ot-rules.ts:39` `OT_TEXT.noPermRequest` · `:38` `OT_TEXT.noEmp` |
| `offboardEmployeeAction` `addReviewNoteAction` `startChecklistAction` `confirmProbationAction` | redirect `/app/sys/<systemId>/hr/employees/<employeeId>?life=l.noAccess#hr-life` | `lifecycle.ts:35` `LIFE_TEXT.noAccess` = "คุณไม่มีสิทธิ์ดูหรือจัดการข้อมูลส่วนนี้ของพนักงานคนนี้" · code `l.noAccess` (`LIFE_MSG`) |
| `setTaskDoneAction` | same redirect, `<employeeId>` = the form's `employeeId` | same |
| `adminUnlinkLineAction` | `{ ok: false, reason: "ไม่พบพนักงานนี้ หรือคุณไม่มีสิทธิ์จัดการการผูก LINE ของพนักงานคนนี้" }` | `line-link.ts:33` `LINE_LINK_TEXT.notFound` |
| `requestSwapAction` | `{ ok: false, reason: "ไม่พบกะนี้ — กรุณารีเฟรช" }` | `swap-rules.ts:37` `SWAP_REFUSAL.shiftNotFound` |
| `respondSwapAction` `cancelSwapAction` | throws `HrSwapActionError("สถานะคำขอเปลี่ยนไปแล้ว กรุณาเปิดดูใหม่")` | `swap-rules.ts:52` `SWAP_REFUSAL.stale` |
| `decideSwapAction` | `{ ok: false, reason: "สถานะคำขอเปลี่ยนไปแล้ว กรุณาเปิดดูใหม่" }` | same |
| `attachLeaveFileAction` | `{ ok: false, reason: "ระบบยังไม่รับไฟล์แนบใบลา — ส่งเอกสาร (เช่น ใบรับรองแพทย์) ให้หัวหน้าโดยตรง" }` (also for empty ids) | `leave-rules.ts:37` `LEAVE_TEXT.attachOff` |
| `leaveAttachmentLinkAction` | `{ ok: false, reason: "ไม่พบไฟล์แนบ หรือคุณไม่มีสิทธิ์เปิด" }` · empty ids: `"ข้อมูลใบลาไม่ครบ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง"` | `leave-rules.ts:39` `LEAVE_TEXT.linkNo` · `actions.ts:482` `CANCEL_FORM_INVALID` |

Where the brief's wording does not match the code:
- **`T.noAccess` vs `LIFE_TEXT.noAccess`**: the same object (`lifecycle.ts:58` `const T = LIFE_TEXT`); only `LIFE_TEXT` is exported, so the guard must name `LIFE_TEXT.noAccess` (one more import in `lifecycle-actions.ts`).
- **`adminRefusal()`** (`line-link.ts:147`) is module-private and returns `{ ok: false, reason: LINE_LINK_TEXT.notFound }`; the action already maps a refusal to that same shape, so the guard's refusal is the literal already written at `line-actions.ts:32`.
- **`requestOtAction`** does not answer `OT_TEXT.notFound` for an unknown system today — see R1.
- **`CANCEL_NOT_FOUND`** cannot be imported — see R4.
- `requestOtAction` self path: `employeeOfUser` only searches HR systems of the caller's own tenant, so a residue employee linked to the caller is never resolved — on the base that drive writes nothing on SA (answer `noEmp`).

## Guard text the static check expects (comment-stripped, whitespace-collapsed; a trailing `// HR … ◂` comment is fine)
`if (!(await hrTargetOwned(<first><ids>))) <refusal>` — exactly once per action, the first `await` other than `requireTenant` / `requireMembership`, placed after the listed line.
| file | action | `<first><ids>` | refusal | must stand after |
|---|---|---|---|---|
| actions.ts | cancelLeaveAction | `{ tenantId: auth.active.tenantId, systemId }` | `return { ok: false, code: cancelCodeOf(X), reason: X };` (X = one identifier) | `if (!systemId \|\| !leaveId) return` |
| ot-actions.ts | requestOtAction | `ctx, employeeId ? { employeeId } : {}` | `return { ok: false, reason: employeeId ? OT_TEXT.noPermRequest : OT_TEXT.noEmp };` (R1) | `const employeeId = field(fd, "employeeId");` |
| | decideOtAction · revokeOtAction | `ctx` | `return { ok: false, reason: OT_TEXT.notFound };` | the `can(auth, "hr.payadjust.approve")` line |
| | cancelOtAction | `ctx` | same | `if (!ctx) return …` |
| lifecycle-actions.ts | offboard · addReviewNote · startChecklist · confirmProbation | `{ tenantId: auth.active.tenantId, systemId }, { employeeId }` | `[return ]back(profilePath(systemId, employeeId), { ok: false, reason: LIFE_TEXT.noAccess });` | – |
| | setTaskDoneAction | `{ tenantId: auth.active.tenantId, systemId }` | `[return ]back(profilePath(systemId, field(formData, "employeeId")), { ok: false, reason: LIFE_TEXT.noAccess });` | – |
| line-actions.ts | adminUnlinkLineAction | `{ tenantId: auth.active.tenantId, systemId }, { employeeId }` | `return { ok: false, reason: LINE_LINK_TEXT.notFound };` | `if (!systemId) return …` |
| swap-actions.ts | requestSwapAction | `ctx` | `return { ok: false, reason: SWAP_REFUSAL.shiftNotFound };` | `if (!ctx) return …` |
| | respondSwapAction · cancelSwapAction | `ctx` | `throw new HrSwapActionError(SWAP_REFUSAL.stale);` | `if (!ctx) throw …` |
| | decideSwapAction | `ctx` | `return { ok: false, reason: SWAP_REFUSAL.stale };` | `return { ok: false, reason: SWAP_REFUSAL.noPermission };` |
| actions.ts | attachLeaveFileAction | `{ tenantId: auth.active.tenantId, systemId }` | `return { ok: false, reason: LEAVE_TEXT.attachOff };` | new line `if (!systemId \|\| !leaveId) return { ok: false, reason: LEAVE_TEXT.attachOff };` |
| | leaveAttachmentLinkAction | same | `return { ok: false, reason: LEAVE_TEXT.linkNo };` | `if (!systemId \|\| !leaveId) return { ok: false, reason: CANCEL_FORM_INVALID };` |
Each of the four files ot/lifecycle/line/swap needs `import { hrTargetOwned } from "./hr-target";` (no re-export). `actions.ts` needs `LEAVE_TEXT` (exported by `./leave`).

## Rulings needed before a builder starts
- **R1 — `requestOtAction` refusal.** Brief table: `OT_TEXT.notFound`. Today an unknown / foreign / non-HR system answers `OT_TEXT.noEmp` ("บัญชีของคุณยังไม่ได้ผูกกับพนักงาน — ติดต่อผู้จัดการ") on the self path and `OT_TEXT.noPermRequest` ("คุณไม่มีสิทธิ์ยื่นคำขอ OT แทนพนักงานคนนี้") on the on-behalf path; `notFound` is what the action answers for an *empty* system id (`ot-actions.ts:37`). The oracle follows the brief table (one text, `OT_TEXT.notFound`), which changes those two answers for callers on a system that is not theirs; a caller on its own system is not affected, except on-behalf + an employee id that is not in the system: `noPermRequest` → `notFound`. If "today's bytes" should win instead: ORACLE-EDIT `SPECS` requestOtAction refusal + `CASES` `refuse` of the two requestOt rows.
- **R2 — lifecycle refusal still revalidates the other shop's path.** `back()` calls `revalidatePath(path)` before the redirect. The refusal the static check expects (`back(profilePath(systemId, …), …noAccess)`) keeps the redirect byte-identical but also keeps `revalidatePath("/app/sys/<foreign or unknown id>/hr/employees/<id>")` — one of the two effects the survey names. The oracle only prints it (`INFO revalidatePath …`: 15 refused drives on the base, 20 in the simulation). If the guard must not revalidate: ORACLE-EDIT S3 refusal to a plain `redirect(...)` and turn the INFO line into a check.
- **R3 — `requireMembership` before the guard.** The five lifecycle actions call `await requireMembership(auth.active.tenantId)` right after `requireTenant()`, before the form is read. The static rule treats both as "the session" (no id of the form is involved). Strict reading of "first await after requireTenant()" would force the builder to move it.
- **R4 — `CANCEL_NOT_FOUND`.** Private to `service.ts`. The static check accepts any single identifier in `cancelCodeOf(X), reason: X`; the live check pins the bytes. Builder either declares the constant again in `actions.ts` (as the simulation did) or exports it from `service.ts` (a file outside the brief's list).
- **R5 — guard before the service's own validation.** For a system that is not the caller's (or an employee not in it), an invalid form no longer reaches the service's validation text: e.g. offboard with a bad reason answers `l.noAccess` instead of `l.reason`, review note with a bad kind `l.noAccess` instead of `l.kind`, OT revoke with a short reason is unchanged (`notFound` both ways). Same class as the hotfix's set-PIN note; rightful callers see no change (C1–C6).
- **R6 — gate figure.** With M1 registered "red until main merge", the builder's best result is 22/23 and exit 1.

## Not covered by this oracle
- B on its **own** system SB with an employee / leave / OT / swap id of shop A (the hotfix's T9 shape) — not driven; the services look these up inside (tenant, system).
- Non-string ids: every action in scope reads ids from `FormData` through `String(…)` / `field()`; no direct-argument action is in scope.
- Branch-limited managers, non-owner deciders, swap accept / owner-auto path, OT approve + settlement, revoke of an already paid OT, offboard of an employee with a linked account: only one rightful path per action is pinned (C1–C6).
- Browser / real server-action transport; UI callers were not read.
- Older suites that read these action files (`qc-hr-h2.3`, `h2.9`, `h2.10`, `h4.4`, `h4.5`, `h0.7`, `h2.7`, `priv-2`, `priv-3`, `priv-3b`, `leave-3`, `preprod-1`, `vis-5d`, `vis-5e`) were not run; whether any pins a body the builder will touch is unknown.
- Runs were on the lane DB only (not QC4).

## Gates on this commit
fitness.mts 54/54 and fitness-hr.mts 9/9 (through iso.sh, with and without the lane env) · typecheck (iso.sh, ISO_MEM=14000M, heap 12288, behind the gate lock) exit 0 · committed with `--no-verify`.

## Controller rulings (brief, "Rulings after the oracle") — applied 3 Dec 2026
- **R1 — ORACLE-EDIT done** (two pinned lines, marked `ORACLE-EDIT (controller ruling R1)`): `SPECS` requestOtAction refusal in the lib = `return { ok: false, reason: employeeId ? OT_TEXT.noPermRequest : OT_TEXT.noEmp };` · `CASES` `refuse` of `requestOt·behalf` / `requestOt·self` = those two texts. Sections above that describe R1 as open are superseded by this block; the "own system + on-behalf employee not in the system" answer therefore stays `noPermRequest`.
- R2 stays an INFO line · R3 as written · R5, R6 accepted (builder target 22/23, M1 the only red).
- **R4**: builder exports `CANCEL_NOT_FOUND` from `service.ts` and imports it in `actions.ts`. S1 accepts it unchanged (the refusal regex takes any single identifier: `cancelCodeOf(CANCEL_NOT_FOUND), reason: CANCEL_NOT_FOUND`). This oracle has no changed-files judge, so nothing in it refuses the `service.ts` hunk; judges of other suites were not checked.
- Re-run after the edit — base 360810153, forced, twice: **10/23**, as registered 23/23, same 13 intended reds, `RESIDUE none` (`hr-TENANT-V2-red.txt` replaced). L2 on the base now fails on 4 drives, all residue writes.
- Simulation re-run (worktree `/tmp/tv2-sim`, removed): guards with R1's answers + `export const CANCEL_NOT_FOUND` in `service.ts` imported by `actions.ts` (6 files, +27 −2) → `--static` only M1 red · live **22/23, only M1 red**, RESIDUE none. Not re-run: the variant with the main-merge patch on top (23/23 was shown before the edit).
- Typecheck not repeated (the edit changes one regex source string and adds two string constants; no type touched). Fitness not repeated.
