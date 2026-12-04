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

## ORACLE-EDIT after the builder — "TENANT-V2 change set" in the older file/hunk judges (controller ruling "Rulings after the builder", 3 Dec 2026)
Builder head e03592077. No `src/` edit. New file `scripts/qc-hr-tenant-v2-set.mts` (node built-ins + git only, no suite import) holds the one shared predicate; 13 older oracle files call it; every added/changed line there carries `ORACLE-EDIT (HR TENANT-V2`.

### The predicate
- The set: (a) the three ticket oracle files, by name · (b) in `actions.ts` `ot-actions.ts` `lifecycle-actions.ts` `line-actions.ts` `swap-actions.ts`: add-only lines that each carry `HR TENANT-V2` and `◂` · (c) in `service.ts` exactly `const CANCEL_NOT_FOUND = "ไม่พบใบลา หรืออยู่นอกร้านนี้";` → `export const …` (same string) · (d) the 13 older oracle files edited here, when every added line of every hunk carries `ORACLE-EDIT (HR TENANT-V2` (not in the ruling's wording — needed because those judges also judge each other's files).
- Independent of the merge-base: it compares two texts after taking the set out of both (`tv2View`), so the answer is the same against a moving merge-base, a pinned ticket base (vis-5e lane D pin, h3.x bases) and after the merge. A set line that is already in the base may not disappear again (`tv2Lost` / `tv2LostAt`).
- Functions: `tv2Only(base, f)` (a set src file whose whole difference is the set) · `tv2Accepts(base, f)` (= own oracle by name ∨ `tv2Only` ∨ marked older-oracle edit) · `tv2View` / `tv2NowView` / `tv2DiffView` (text with the set taken out, for judges that hash bodies or read hunks of a file that also carries another ticket's hunks) · `tv2RestHunks` (hunk level) · `tv2LostAt`.

### Where each judge uses it
| suite · check | edit |
|---|---|
| vis-5e C0-S1 | `outside` list: `&& !tv2Accepts(BASE, f)` |
| vis-5e D-S1 | `&& !tv2Only(BASE, f)`; `actions.ts` (VIS-5e lane D hunks + the set) goes through `vis5eOk`, which now judges the VIEW of a set file (hunks from `tv2DiffView`, texts from `tv2View`) and drops marked TENANT-V2 hunks of an edited older oracle before its own marker rule |
| vis-5e D-S2 | `dFnsOk` gets the view of pin and tree for a set file (pin unchanged: `VIS5E_D_TICKET_BASE`) + "a TENANT-V2 line of the pin was removed" |
| vis-5a S1 · S2 | `|| tv2Only(BASE, f)` · `&& !tv2Accepts(BASE, f)` |
| vis-5a S4 (body hashes) | **not re-pinned**: both sides are hashed on the view, i.e. hash(new body minus the marked lines) = hash(base body) for all 17 guarded actions — the comparison itself shows new = old + marked lines; + removed-set-line guard |
| vis-5d S1 · S3 | `&& !tv2Accepts(BASE, f)` · `&& !tv2Only(BASE, f)` |
| vis-5d I4 | the ruled `service.ts` hunk is dropped (`tv2RestHunks`) before the Thai-literal scan (R4: same one-word hunk) |
| priv-2 S4 · S5 | frozen list `&& !tv2Only` · oracle list `if (tv2Accepts(BASE, f)) return false` · S5 outside + unmarked-hunk lists `&& !tv2Only` |
| leave-3 ST2 · ST3 | allowed `|| tv2Accepts` · frozen `&& !tv2Only` · ST3 file list `&& !tv2Only` |
| preprod-1 PP1-ST2 | `!tv2Only(BASE, f) &&` |
| h3.2 S1.8 | `if (tv2Only(BASE, f)) return false` + hunk level (`tv2RestHunks`) before the later-ticket marker rule |
| h3.4 S1.6 | `&& !tv2Only(BASE, p)` + `laterOnly` on `tv2RestHunks` |
| h3.6 S1.6 · h3.9 S1.5 | `!tv2Only(BASE, f) &&` |
| h4.3 S1.6 | other-oracles list `!tv2Accepts(BASE, f) &&` |
h3.2 / h3.4 needed the hunk level: their base is merge-base(HEAD, `origin/session/hr`), older than the local `session/hr`, so `service.ts` there also carries other tickets' (marked) hunks.
Wider than the 21 listed checks in one place, stated openly: `vis5eOk` is called by other checks and suites too; for a set file / an edited oracle they now see the same view. No other check changed its result (figures below).

### Figures (lane DB, forced; before = builder head e03592077, measured by me; after = final files of this commit, one clean pass)
| suite | before | after | residue |
|---|---|---|---|
| qc-hr-vis-5e | 120/123 (C0-S1 D-S1 D-S2) | 123/123 | none |
| qc-hr-vis-5a | 39/42 (S1 S2 S4) | 42/42 | none |
| qc-hr-vis-5d | 25/28 (S1 S3 I4) | 28/28 | none |
| qc-hr-priv-2 | 45/47 (S4 S5) | 47/47 | none |
| qc-hr-leave-3 | 51/53 (ST2 ST3) | 53/53 | none |
| qc-hr-preprod-1 | 56/57 (PP1-ST2) | 57/57 | none |
| qc-hr-h3.2 | 63/64 (S1.8) | 64/64 | none |
| qc-hr-h3.4 | 84/85 (S1.6) | 85/85 | none |
| qc-hr-h3.6 | 61/62 (S1.6) | 62/62 | none |
| qc-hr-h3.9 | 59/60 (S1.5) | 60/60 | none |
| qc-hr-h4.3 | 44/45 (S1.6) | 45/45 | none |
| qc-hr-tenant-v2 | 22/23 (M1) | **23/24** (M1 only; new check P1 green) | none |
typecheck exit 0 · fitness 54/54 · fitness-hr 9/9.

### h3.6 S1.6 "bank changed: src/lib/modules/hr/bank-files/ui.tsx" — not a second cause
The check has three keys (`shaOk`, `frozen`, `bank`). On the builder head only `frozen` failed (`frozen changed: …/service.ts`). The text `bank changed: …/bank-files/ui.tsx` is the check's detail string, printed on any failure whatever the `bank` key says; a refused bank file would add ` unmarked <file>` and there was none. `bank-files/ui.tsx` differs from the merge-base by VIS-5e lane-B hunks only (9+/5−, every added line carries `HR VIS-5e`; last commit b6c3b5a39), is named for this check in `VIS5E_FROZEN_SRC["h3.6 S1.6"]`, and is untouched by TENANT-V2 (`git diff 360810153..HEAD -- bank-files` empty). With `service.ts` accepted the check is green (62/62) with no edit to the bank part.

### Negative controls
Check **P1** of `qc-hr-tenant-v2` (static, pure, on git objects pinned to ticket base 360810153 and builder head e03592077 — does not move with the merge-base): the builder's six files accepted · **32 controls refused, 0 problems**:
- each of the six files: an unmarked added line · a marked line replacing an existing line · a deleted line · a set line of the base removed again (24);
- `service.ts`: changed string in `CANCEL_NOT_FOUND` · a marked added line · a second `export` beside the old line (3);
- a marked hunk in a file outside the set (`roster-actions.ts`) · an unlisted oracle file · older oracle: unmarked hunk / hunk with one unmarked added line / pure deletion (5).
These run on the shared predicate, which is the only thing each judge was given; they were NOT run as live `src` edits against each of the 21 judges (no `src` edit allowed in the lane tree; the older suites read the working directory, so a worktree without the lane env cannot run them).

### Found outside the 11 suites (not edited — outside the grant)
- **qc-hr-vis-5b S1 and qc-hr-vis-5c S1 are red (33/34 · 42/43)**: same class of judge ("only VIS-5b/5c files"), not in the builder's picker list and not in the ruling's list. They refuse the ticket's oracle files, the set's src files and the older oracles edited here. State on the builder head before my edits: not measured (deduced red: the ticket's own files are in their lists). Fix would be the same one predicate (`!tv2Accepts(BASE, f)`), one line each — needs a ruling.
- qc-hr-priv-3 27/28 (S4) and qc-hr-h4.2 56/57 (S1.7): same figures as the builder's table; their lists are cut at 6–8 entries, so whether the files edited here are also in them was not determined.

## Second round of the judge ORACLE-EDIT (controller ruling, 3 Dec 2026)
- **vis-5b S1 · vis-5c S1 — granted, done.** Both call `diffStatics()` in `scripts/qc-hr-vis-5-lib.mts`; one marked line there (`if (tv2Accepts(BASE, f)) continue;` just before the file is pushed to `outside`) + the import. `qc-hr-vis-5-lib.mts` joined the predicate's list of edited older oracles (14 now). Negative controls: the same P1 (the judge is given nothing but `tv2Accepts`).
  vis-5b 33/34 (S1) → **34/34** · vis-5c 42/43 (S1) → **43/43**. "Before" here = measured after the first judge round (head 2b716d46b); their state on the builder head e03592077 was not measured.
- The two "wider than the wording" points (marked ORACLE-EDIT hunks of the edited older oracles are part of the set · `vis5eOk` sees a set file with the set taken out for every caller) are accepted by the controller as built.
- **Final pass on the committed files** (lane DB, forced, residue none everywhere): vis-5b 34/34 · vis-5c 43/43 · vis-5e 123/123 · vis-5a 42/42 · vis-5d 28/28 · priv-2 47/47 · leave-3 53/53 · preprod-1 57/57 · h3.2 64/64 · h3.4 85/85 · h3.6 62/62 · h3.9 60/60 · h4.3 45/45 · tenant-v2 **23/24** (M1 only). No suite changed against the first round. typecheck exit 0 · fitness 54/54 · fitness-hr 9/9.
- `hr-TENANT-V2-red.txt` / `-green.txt` regenerated for 24 checks: base 360810153 = **11/24** (as registered 24/24: 13 red by design, 11 green controls incl. P1; run from a throwaway worktree of the base with the head's three oracle files, removed) · head = 23/24.

### priv-3 S4 and h4.2 S1.7 — full refused lists (neither edited; no ruling)
- **h4.2 S1.7** prints its whole list (not cut): 32 hunks in `overview-ui.tsx` (6), `roster-ui.tsx` (17) and `page.tsx` (9). **No TENANT-V2 file and no oracle edited here is in it.**
- **priv-3 S4** cuts both lists at 6. Full lists rebuilt with a read-only replica of its file loop (same lib functions, base e2831c861; range findings not replicated; the replica also counts `scratchpad/` and `ledger/` files, which I did not check against the suite's own filter). **Yes, TENANT-V2 is in them**, next to the VIS-5e files that already made the check red before this ticket (58 non-ledger, non-scratchpad files outside · 113 hunk findings in total):
  - outside: the three ticket oracle files (`qc-hr-tenant-v2.mts`, `-lib`, `-set`) · `lifecycle-actions.ts` · `line-actions.ts`;
  - unmarked hunks (the file is on priv-3's own list, the hunk has no `HR PRIV-3`): `actions.ts` (9 hunks = VIS-5e lane D + this ticket's 5) · `ot-actions.ts` 5 · `swap-actions.ts` 5 · `service.ts` 1;
  - "oracle-edit unmarked": 13 of the 14 older oracles edited here (h3.2 · h3.4-lib · h3.6 · h3.9 · h4.3-lib · leave-3 · preprod-1 · priv-2 · vis-5-lib · vis-5a · vis-5d · vis-5e · vis-5e-lib); the 14th, `qc-hr-vis-5e-d-lib.mts`, is in `outside` (new since the base). Several of these were already listed because of their VIS-5e edits.
  priv-3 S4 has no later-ticket allowlist at all, so it stays red on this lane whatever this ticket does; whether it clears after the merges was not run.

## Integration branch `wip/hr-integ-1204` (tree shark-hr, lane DB ep-nameless-sea) — vis-5e fix-2 judges (controller ruling, 4 Dec 2026)
Head before: 4c86b6552 (session/hr with VIS-5e fix rounds 2/3/3b + TENANT-V2 412820814). qc-hr-vis-5e 141/143: F2-S1, F2-N1 — `scripts/qc-hr-vis-5e-fix2-lib.mts` was written after the ticket branch was cut and compared raw texts.
- **F2-S1** (pin `VIS5E_FIX2_BASE` 360810153, kept): `f2ActsDiff` now gets `tv2View` of pin and tree · the byte-identity loop compares views (service.ts: the one ruled `export` word) · `tv2LostAt(PIN, …)` for `actions.ts` and `service.ts`.
- **F2-N1** live part: `|| tv2Only(BASE, f)` (a file whose whole difference from BASE is the set has no VIS-5e hunk for `vis5eOk` to judge — same guard as d-lib D-S1).
- Controls added inside F2-N1 (pure, on the real texts): an unmarked line in `attachLeaveFileAction` / `leaveAttachmentLinkAction` / `cancelLeaveAction` is still reported by `f2ActsDiff` on the view, for that function · a marked line replacing a line of `cancelLeaveAction` is refused · `service.ts`: changed `CANCEL_NOT_FOUND` string, an unmarked line, a marked line, a deleted line all still differ on the view · taking the set's lines out of a text that holds them is seen by `tv2Lost`.
- Every added/changed line carries `ORACLE-EDIT (HR TENANT-V2`; `qc-hr-vis-5e-fix2-lib.mts` joined the predicate's list of edited older oracles (15).
- **fix3 lib (`qc-hr-vis-5e-fix3-lib.mts`) — no such blind spot, not edited:** it has no pinned base, no `fileAt`, no diff and no `vis5eOk` call; it only reads current files. Its one rule on `actions.ts` (F3-G7c) wants every line of the `catch` block after `await hrTarget(` inside `requestLeaveAction` to carry the lane-D marker; the set adds nothing there (and the main-merge patch's line in that function sits before the lookup, outside the catch) — a later ticket adding a line inside that catch would trip it.

Figures on the branch (forced, residue none everywhere): qc-hr-vis-5e **143/143 ×2** (141/143 before) · tenant-v2 23/24 (M1) · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-2 47/47 · leave-3 53/53 · preprod-1 57/57 · h3.2 64/64 · h3.4 85/85 · h3.6 62/62 · h3.9 60/60 · h4.3 45/45 · priv-3 27/28 (S4, base ab48e25f3: ticket notes + oracle files outside, the edited oracles "oracle-edit unmarked") · typecheck exit 0 · fitness 54/54 and fitness-hr 9/9 with and without the lane env.

**"HEAD treated as session/hr" — run, not reasoned.** No such mode exists in the suites; approximated with the suites' own base overrides pointed at the committed head 91908a97f (`QC_VIS5_BASE` for vis-5e / vis-5b / vis-5c, `QC_PRIV3_BASE` for priv-3), which is what merge-base(HEAD, session/hr) becomes once session/hr = HEAD:
- qc-hr-vis-5e: **143/143, F2-N1 green** (F2-S1 green too — its pin does not move).
- qc-hr-priv-3: **27/28, S4 still red — only `files`**: `bad=ok` (no hunk finding left), and every entry of `outside` shown is an untracked `scratchpad/…` file of this tree (the check also counts untracked files; the list is cut at 6, all six are scratchpad). Not shown by running: that S4 is green in a tree without those untracked files.
