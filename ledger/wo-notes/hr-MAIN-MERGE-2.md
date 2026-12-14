# HR MAIN-MERGE-2 — second merge of `origin/main` into the HR V2 line (controller's verifier, 8 Dec 2026)

Tree `/root/projects/shark-hr` · branch `wip/hr-main-merge-2` · merge commit 9abc83a97 = `origin/main` cdaa9b39f into `session/hr` 56415b1a0 (no conflicts) · oracle edit 01d322b1e · lane DB ep-nameless-sea-aokjm6d2 through `scripts/qc-hr.sh`. Only `scripts/qc-hr-main-merge-set.mts`, `scripts/qc-hr-main-merge.mts` and this note changed; `src/`, `prisma/` untouched. No push, no production, no build, no server, no `.env*` read. Logs `/tmp/mm2/` (outside the tree).

## 1. Files both sides touched
Main brought 10 files (`git diff --stat HEAD^1 HEAD`: 1088 insertions, 31 deletions). V2 (58c828d82..56415b1a0) changed exactly one of them.

| file | V2 side | merged result |
|---|---|---|
| `src/lib/modules/approval/service.ts` | 63+/11− (LEAVE-3 R2/R3/W1/W6, H2.3, H2.6, SYNC) | V2 text + main's `countPending` appended after `listPending`; `canDecideStep` has the signature main's code expects. **Finding F1 below.** |
| `src/app/app/page.tsx` | none | main's text. V2's `src/app/app/layout.tsx` (H2.10 nav filter, "ของฉัน" item) does not meet it: no shared symbol. |
| `src/app/app/calendar/page.tsx` | none | main's text. |
| `src/lib/dashboard/widgets.ts` | none | main's text. Imports V2-changed `approval/service.ts` (`countPending`) and `pos/reports.ts` (`REPORT_PERMISSION` only; V2 added 48 lines elsewhere in that file). |
| `src/lib/dashboard/actions.ts` | none | main's text. |
| `scripts/qc-home-sales.mts`, `qc-home-no-calendar.mts`, `qc-home-sales-run.sh` | none | main's text. |
| `ledger/wo-notes/home-sales-build.md`, `home-sales-oracle.md` | none | main's text. |

### F1 — `countPending` is not `listPending(...).length` on this branch (by reading, not run)
Main's comment states `countPending(ctx, m) === listPending(ctx, m).length` always. V2's `listPending` carries LEAVE-3 W6: a non-OWNER who already decided an earlier step of a request does not see that request at a later step (`!mine.some((d) => d.requestId === r.id && d.stepOrder < r.currentStepOrder)`). `countPending` groups by `policyId · currentStepOrder · unitId` and applies `canDecideStep` only — no W6 term. Case: a policy with two steps a MANAGER may decide; the manager approves step 1; `/app/approvals` hides the request, the home card "คำขอรออนุมัติ" counts it. A number only (no row, no name), and `decide` still refuses (TWO_PERSON). `qc-home-sales` A0 compares against `listPending` but its fixture has no earlier decision by the viewer, so it would not see this.

### F2 — "ใบลารออนุมัติ" card is shop-wide (by reading, not run)
`pendingLeaves` = `hrLeave.count({ status: "PENDING" })` for anyone with `hr.leave.read`; V2 scopes leave lists by branch (H1.1 R12 `hrScopeOf` / `scopedLeaveWhere`, duplicated in `calendar/service.ts`). A branch-limited viewer gets the whole shop's count on the home card. Count only.

## 2. Prisma and lane DB
`prisma generate`: exit 0.
Pre-check, read-only (`BEGIN READ ONLY … ROLLBACK`, `/tmp/mm2/precheck.txt`):
- `_prisma_migrations`: 227 finished names · 238 local folders · no DB name without a local folder · latest `20270112000000_hr_tenant_scoped_unique_keys`.
- `20261228%` / `20261229%`: only `hr_clock_v2`, `hr_clock_break_kinds`, `hr_clock_purge_idx`. Old secretary names: absent. Main's 11 folders: none applied.
- Unfinished rows: 2 (`20260906000000_account_v2_wht_cheque`, `20260909000000_account_v2_journal_period_asset`), both rolled back on 4 Sep, same as the first merge's lane.
- Objects the pending folders create: 0 tables, 0 columns, 0 types, 0 `Cal*` / `TeamThread*` / `TeamMessage*` / `SupportStageEvent*` indexes present; the 5 altered tables exist. HR unique keys already tenant-scoped → the hotfix folder is a no-op.
Nothing would make `migrate deploy` fail → continued. Prisma CLI ran from an env-less directory with the wrapper's URL (removed afterwards).
- `migrate status` before: 11 pending, exit 1.
- `migrate deploy`: exit 0, applied in name order: `20261228000000_chat_conversation_hide` · `…000100_secretary_attachments` · `…000200_secretary_bizprofile` · `…000300_calendar_a` · `…000400_calendar_b` · `…000500_calendar_q8` · `…000600_support_case_stage` · `…000700_calendar_c` · `…000800_lekaa_fab` · `…001000_team_chat` · `20261229000000_hr_hf_tenant_unique_keys`.
- `migrate status` after: "Database schema is up to date!", exit 0.
- `seed-hr-qc`: 34/34, rc 0.

## 3. Oracle edit (01d322b1e)
Seen red first, before any edit: `qc-hr-vis-5d` 27/28 — **I4** "no Thai literal in added code lines": `page.tsx:2 | page.tsx:1 | widgets.ts:7` (main's `src/app/app/page.tsx`, `calendar/page.tsx`, `dashboard/widgets.ts` counted as lane changes, because they equal origin/main cdaa9b39f and not 58c828d82). The other 13 HR suites of the list were already green before the edit.
Edit, every line marked `ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec`:
- `qc-hr-main-merge-set.mts`: `MM_MAIN2` cdaa9b39f… and `MM_MERGE2` 9abc83a97… pinned by full sha, `MM_MAINS = [MM_MAIN, MM_MAIN2]`; `mmMainEither(f, text)`; `mmIsMainFile` = byte-equal to the blob at either pinned commit. No merge-base is read. Seven controls added.
- `qc-hr-main-merge.mts`: `P1_WANT` 8/22 → 12/25.
New controls — accepted: two full-sha pins and a sample main changed between them · `page.tsx` at cdaa9b39f · `page.tsx` at 58c828d82 · new file `qc-home-sales.mts` at cdaa9b39f. Refused: `page.tsx` altered after the second merge · the new file altered · `approval/service.ts` as merged (V2 hunks + main's hunk) passed off as main's.
Retire register: **no entry added** — after the set edit no scope judge of the list refused main's files.

## 4. Runs on 01d322b1e (`QC_FORCE=1`, lane DB, `iso.sh` + `qc-hr.sh` + `with-gate-lock.sh`)
| suite | result |
|---|---|
| qc-hr-main-merge | 11/11 |
| qc-hr-tenant-v2 | 24/24 |
| qc-hr-leave-cap | 30/30 |
| qc-hr-vis-5e | 143/143 |
| qc-hr-vis-5a · 5b · 5c · 5d | 42/42 · 34/34 · 43/43 · 28/28 |
| qc-hr-priv-2 · priv-3 | 47/47 · 28/28 |
| qc-hr-h4.3 · h4.4 | 45/45 · 86/86 |
| qc-hr-h2.10 · h2.11 | 57/57 · 70/70 |
| qc-approval · -wiring · -edit | 16/16 · 7/7 · 12/12 |
| qc-calendar | 9/9 |
| qc-nav-functions | 10/11 — S5 only (HOTEL 14 routes, BOOKING 2 routes): the known old red |
| qc-dashboard · -builder | 7/7 · 6/6 |
| qc-add-system-modal | 10/10 (static, no DB) |
| fitness · fitness-hr, lane env | 54/54 · 9/9 |
| fitness · fitness-hr, `DATABASE_URL` / `DIRECT_URL` unset | 54/54 · 9/9 |
Typecheck: exit 0 (helper script wrote the code).

## 5. Home suites (`qc-home-sales`, `qc-home-no-calendar`) — not run here
They need a dev server on :3274 inside one iso unit through `scripts/qc-hf.sh` (`hf_tenant` database, `HF_QC_HOST_MARK`), via `scripts/qc-home-sales-run.sh`; `hf_tenant` must carry the V2 schema for the merged client.
V2-changed code the home page reaches: `approval/service.ts` (F1), `pos/reports.ts` (constant only), `calendar/service.ts` through `getCalendarEventsAction` (H1.1 R12 branch scope of leave events), `core/db.ts` (HrLawTable read-only branch), `src/app/app/layout.tsx` (H2.10: `selfLinkedSystemOf` query + HR nav filter on every `/app` render), and the message catalogue.
**Expected red on this branch, by reading:** root layout renders `<NextIntlClientProvider>` without `messages`, and next-intl 4.13 then passes the whole catalogue to the client (`NextIntlClientProviderServer`: `messages: void 0 === v ? await getMessages() : v`). V2's `src/messages/th/common.json` holds "ใบลารออนุมัติ" 6 times (main: 0). `qc-home-sales` HID / L3 / CUST fail when a hidden card's label is anywhere in the HTML/RSC text, and the LEAVE label is "ใบลารออนุมัติ" → every viewer without `hr.leave.read` would fail those checks on catalogue text, not on the card. The other labels and all card keys are absent from both catalogues. The suite fixtures still fit the V2 schema (`HrEmployee`, `HrLeave` have no new required column without default).

## 6. Not verified
- F1, F2 and the §5 prediction are from reading; none was executed.
- Suites of the first merge's list that are not in this run's list (`qc-hr-h3.9`, `h4.2`, `set-1`, `h3.6`, `leave-3`, `preprod-1`) were not run; they read the same set and may still refuse `approval/service.ts` (differs from both pinned commits).
- `mmMainEither` accepts a main file reverted to its 58c828d82 text after this merge (scope judges would pass it; `qc-home-*` would judge the behaviour).
- No page render, no picture, no QC4 run. Item-4 SQL still not executed on any DB.
- The lane DB now carries main's 11 folders: a branch without the merge on this lane sees them as applied-but-missing in `migrate status`.
