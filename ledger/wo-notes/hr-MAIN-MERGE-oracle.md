# HR MAIN-MERGE — Step B oracle notes (oracle writer, 7 Dec 2026)

Tree `/root/projects/shark-hr-l4` · branch `wip/hr-main-merge` · builder head e78c795e8 · lane DB ep-ancient-truth (already migrated). Took over the stopped writer's WIP d51894680 (`cherry-pick -n`, read file by file, re-committed). Only `scripts/qc-*` and this note changed; `src/`, `prisma/` untouched. No push, no production, no build, no server.

## 1. Judge edits — kept / retired
Every kept edit is one marked line (`ORACLE-EDIT (HR MAIN-MERGE …`) per hunk; the predicates live in `scripts/qc-hr-main-merge-set.mts` and are negative-controlled by `qc-hr-main-merge` P1 (8 accepted · 22 refused) and, for the seam, by `qc-hr-tenant-v2` P1 (still green).
What the set accepts, and nothing else: (a) add-only lines of `hr/actions.ts` / `hr/payroll-actions.ts` carrying `HR HF-TENANT ▸ merge port` + `◂` · (b) a file byte-equal to its blob at origin/main 58c828d82 · (c) the 16 files the merge left different from both parents, byte-equal to merge commit e0de81e77 · (d) the two item-4 migration files by sha256[:16] · (e) this ticket's oracle files by name, older oracles when every added line of every hunk is marked.

| file | check(s) it feeds | decision | what the edit does |
|---|---|---|---|
| `qc-hr-tenant-v2-set.mts` (seam, 11 lines) | vis-5e C0-S1 · D-S1 · D-S2 · F2-N1 · F2-S1 · vis-5b S1 · vis-5c S1 · vis-5a S1/S4 · vis-5d S3 · leave-3 ST2/ST3 · preprod-1 ST2 · priv-2 S4/S5 · h3.6 S1.6 · h3.9 S1.5 | **kept** | port lines are taken out of both texts like TENANT-V2 lines (`tv2IsSrc/View/Lost/HunkOk`); marked MAIN-MERGE oracle hunks count like TENANT-V2 ones; `tv2Only` / `tv2Accepts` also accept (b)(c)(d). Kept because several of these checks also hold guard / body pins that must not retire (D-S2 guards, F2-S1 order of the permission test, vis-5a S4 bodies) |
| `qc-hr-vis-5-lib.mts` `pinned()` (1 line) | vis-5c S3 (body pins; lib of 5b/5c/5d) | **kept** | body hash taken with the marked set lines out — pins NOT re-pinned |
| `qc-hr-vis-5e-b-lib.mts` (1 line) | vis-5e B-S1 | **kept** | `payroll-actions.ts` changed by its port line only is not a lane-B change |
| `qc-hr-vis-5a.mts` CH (1 line) | vis-5a S2 · S5 | **kept** | (b)(c)(d) files are not changes of the lane |
| `qc-hr-vis-5d.mts` CH (1 line) | vis-5d S1 · S4 · I4 | **kept** | same |
| `qc-hr-h3.9.mts` (1 line) | h3.9 S1.10 | **kept** | `scope.ts` as resolved at the merge is not an unmarked H3.9 hunk |
| `qc-hr-h4.2-lib.mts` (1 line) | h4.2 S1.7 | **kept, rewritten** | WIP touched 5 lines; now one: `files.filter((x) => !mmFileAccepts(x))` (fitness.mts as resolved) |
| `qc-hr-h4.3-lib.mts` (4 lines) | h4.3 S1.6 · S1.7 | **kept** | hr frozen list uses `tv2Accepts`; ai/prisma list and the marked-hunk list skip (b)(c)(d) files; proposals.ts as resolved |
| `qc-hr-set-1.mts` (1 line) | set-1 S1.6 | **kept** | `mmRest()` takes (b)(d) prisma files out of the changed list |
| `qc-hr-priv-3.mts` `newMigs()` (1 line) | priv-3 S6 (and S4 prisma) | **kept** | a folder whose migration.sql is byte-equal to origin/main's is not a new HR migration (rehearsal §5.2) |
| `qc-hr-priv-3.mts` S6 pin (1 line) | priv-3 S6 | **kept** | pin moves, §3 |
| `qc-hr-priv-3.mts` S4 (WIP: 4 lines — allow-list, hunk filter, prisma) | priv-3 S4 | **RETIRED (narrowed)** | WIP edits dropped. The file / hunk / prisma parts of S4 are a PRIV-3 scope freeze; PRIV-3 was merged into session/hr at b6dca189922641da1bf354592d7325276a7a1cc2 → registered in the new `scripts/qc-hr-retired.mts` (COMMON §H.1). S4 still judges the payroll-rules sha and the base; the run prints `⚪ [S4] RETIRED parts …` |

Register of retired scope judges (`qc-hr-retired.mts`): entry = suite · check · parts · ticket · full merge sha. It takes effect only where that merge commit is an ancestor of HEAD (a lane with the ticket still open keeps the judge). Controls in P1: 1 accepted · 5 refused (merge not an ancestor · unregistered check · other suite · short sha · unknown commit).
One tightening of the WIP predicate: "absent on both sides = main's deletion" now holds only for the one path main deleted (`apps/mobile/app/(app)/secretary/staff/invite.tsx`); a V2 file deleted later is refused (control added).

## 2. `qc-hr-main-merge` — 11 checks
P1 S1 S2 S3 S4 (static) · L1 L2 L3 L4 C1 (live, two shops) · Z1. Head: **11/11** twice (`QC_FORCE=1`). First parent: 4/11, BASE-EXPECTATION 11/11 as registered (RED by design: L1 L2 L3 L4 S1 S2 S3 · GREEN controls: P1 S4 C1 Z1).

### L2 / C1 expectations and their source
Source = the same drives run on the first parent of the merge: throwaway worktree `/tmp/mm-base` = e78c795e8 with `hr/actions.ts` + `hr/payroll-actions.ts` checked out from 222b68013 (`git diff 222b68013 -- src/lib/modules/hr` is empty there; the first parent itself cannot load the merged Prisma client — `scope.ts` refuses 12 unregistered models). Logs `/tmp/mm-oracle/b/mm-base.txt` (first parent) and `mm-head1.txt` (head), `QC_MM_DUMP=1`.

L2 — shop B owner on its OWN system SB with shop A's ids (answer · tables changed):
| drive | first parent | head |
|---|---|---|
| clock | `{"ok":false,"reason":"ไม่พบพนักงาน"}` · none | same |
| saveProfile | `{"message":"ไม่พบพนักงาน","status":"error"}` · none | same |
| addDoc · removeDoc · setSchedule | `undefined` · none | same |
| setPin | `{"message":"ไม่พบพนักงาน","status":"error"}` · **limiter bucket** | same answer · **none** |
| kioskClock | `{"message":"PIN ไม่ถูกต้อง","status":"error"}` · limiter bucket | same |
| requestLeave on behalf | `{"code":"employeeNotFound","ok":false,"reason":"ไม่พบพนักงานคนนี้ในระบบพนักงานนี้ — กรุณารีเฟรชหน้าแล้วเลือกใหม่"}` · none | same |
| decideLeave | throws `HrLeaveDecisionError: ไม่พบใบลา หรืออยู่นอกร้านนี้` · none | same |
| bulkDecideLeave | `{"done":0,"failed":[{"id":…,"reason":"ไม่พบใบลา หรืออยู่นอกร้านนี้"}],"status":"done"}` · none | same |
Zero rows changed in either shop in every row. The only difference (set-PIN no longer spends a `hr-setpin` token for a foreign employee id) is the ordering edge accepted in the follow-up ruling; it is why L2 is registered RED on the first parent. Not a rightful caller.

C1 — rightful callers of shop A on SA, after B's attempts (answer · tables of A written · stored state); other shop: nothing:
| drive | first parent = head |
|---|---|
| clock | `{"deduped":false,"ok":true}` · HrAttendance · 1 row |
| saveProfile | `{"message":"บันทึกแล้ว","status":"ok"}` · HrEmployee, Party · name stored |
| addDoc | `undefined` · HrEmployeeDoc · 1 |
| removeDoc | `undefined` · HrEmployeeDoc · 0 |
| setPin | `{"message":"ตั้ง PIN แล้ว","status":"ok"}` · AuditLog, limiter bucket, HrEmployee · pin set |
| kioskClock | `{"detail":"ยังไม่ได้ตั้งตารางของคุณ — ระบบไม่ตัดสินว่าสาย","message":"<name> · เข้างาน <T>","status":"ok"}` · limiter bucket, HrAttendance · 1 |
| requestLeave on behalf (owner) | `{"ok":true}` · HrLeave, OutboxEvent · 1 |
| requestLeave self (staff) | `{"ok":true}` · HrLeave, OutboxEvent · 1 |
| decideLeave | `undefined` · AuditLog, HrLeave, OutboxEvent · APPROVED |
| bulkDecideLeave | `{"done":1,"failed":[],"status":"done"}` · AuditLog, HrLeave, OutboxEvent · REJECTED |
| setSchedule | `undefined` · HrWorkSchedule · 1 |
Head vs first parent for a rightful caller: **no difference** (11 of 11 rows byte-equal after id / time normalisation).

## 3. Pins and goldens
- `qc-hr-priv-3` S6 `P3_MIG_SHA` 95fb5ad171abc2e3 → also d93dd4f6a52e73d9 (item 4). Accepted: tree d93d… with base 95fb… or d93d… · tree 95fb… only while the base is 95fb… · never back from d93d… to 95fb….
- `qc-hr-priv-3` `newMigs()`: main's 11 folders excluded (byte-equal to origin/main).
- `qc-hr-main-merge` P1 control counts pinned: set 8 / 22 · register 1 / 5.
- No golden moved. `qc-nav-functions`: one failing check, S5, lines HOTEL (14 routes) and BOOKING (2 routes) only — the merge changes no file under a hotel or booking route (`git diff --name-status 222b68013 HEAD -- src/app | grep -i 'hotel\|booking'` empty) and adds no `page.tsx` under `src/app/app`; the suite file is unchanged by the merge → not re-golded. AI tool count: `qc-ai-tools`, `qc-ai-proposals`, `qc-hr-h4.3` green on the merged code (run1 / this run) — nothing to move.

## 4. Runs on the final files (all `QC_FORCE=1`, lane DB, through `iso.sh` + `qc-hr.sh` + `with-gate-lock.sh`; logs `/tmp/mm-oracle/b/`)
qc-hr-main-merge 11/11 ×2 · qc-hr-tenant-v2 24/24 · qc-hr-vis-5e 143/143 · qc-hr-priv-3 28/28 (S4 parts retired) · qc-hr-h3.9 60/60 · qc-hr-h4.2 57/57 · qc-hr-h4.3 45/45 · qc-hr-set-1 25/25 · qc-hr-vis-5a 42/42 · qc-hr-vis-5b 34/34 · qc-hr-vis-5c 43/43 · qc-hr-vis-5d 28/28 · qc-hr-h3.6 62/62 · qc-hr-leave-3 53/53 · qc-hr-preprod-1 57/57 · qc-hr-priv-2 47/47.
fitness 54/54 rc 0 and fitness-hr 9/9 rc 0, each with the lane env and with `DATABASE_URL` / `DIRECT_URL` unset. Typecheck exit 0 (helper script writes the code; run after the last script edit).

## 5. Still red, and why
- `qc-nav-functions` S5 (HOTEL / BOOKING accordion completeness) — old red, not from this merge (§3).
- `qc-hr-h0.5` S6.2 S6.4–S6.7 (run1 only, not re-run): the backfill sub-script exits 2 with "no .env.qc4" in this lane tree — environment, not code.
- `qc-hr-hf-tenant`, `qc-cal-1.1…1.8`, `1.10`, `1.7-live`: exit 4 before any check (main-base suites that refuse this DB / env); `qc-cal-1.9` 17/17.
- priv-3 S4 with the untracked `scratchpad/` files: before this round S4 listed them as "outside" (plus `ledger/wo-notes/hr-MAIN-MERGE-build.md`, so it was red with or without them); with the scope parts retired S4 is green with and without them.

## 6. Not verified
- The behaviour suites of run1 (4 Dec, same product code) were not re-run; only the suites listed in §4.
- "First parent" for the live drives is the two-file substitution described in §2, not a checkout of 222b68013 with its own Prisma client.
- The retired-register only covers priv-3 S4. The other scope judges were kept by edit; they will go red again for a later ticket that changes main's files — candidates for the register at that point.
- `mmIsMainFile` accepts any non-port file byte-equal to origin/main 58c828d82 for good; a later ticket that reverts a V2 file to main's text would pass the scope judges (behaviour suites would still judge it).
- For the base run a symlink `/tmp/mm-base/.env.qc-hr` → the lane's env file was created for the harness and removed right after; the file itself was not read or edited by me.
- Item-4 SQL still not executed on any DB (pre-production step). No picture, no page render.
