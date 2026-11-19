# HR — rehearsal: merge `origin/main` into `session/hr` (+ variant with HF-TENANT) — 19 Nov 2026

Tree `/root/projects/shark-hr-l4` (own node_modules). Throwaway branches only, nothing pushed, `session/hr` / `main` / `hotfix/*` untouched.
- `tmp/hr-main-rehearsal` = session/hr 747095210 + merge of origin/main 73eb1f0cc → **be5c14518** (merge commit, `--no-verify`) + this note + 2 patches (next commit).
- `tmp/hr-main-rehearsal-hf` = same head (be5c14518). The hotfix merge on top was rehearsed, resolved, verified (patches apply, no markers, fitness green) and then **aborted** because 3 hunks need controller rulings; the resolution is kept as a patch.
- No DB, no migration, no build, no typecheck. Ran: `prisma validate` (valid), `prisma format --check` (unformatted files exist on BOTH parents already — not merge-introduced), `prisma generate` (into l4's own node_modules — the next user of l4 must re-generate for their branch), `scripts/fitness.mts` + `scripts/fitness-hr.mts` via `scripts/iso.sh` without env: merge 54/54 · 9/9; merge+hotfix 54/54 · 9/9. Prisma commands ran from a copy dir so `prisma.config.ts` did not load `.env`.

## 1. What main gained
- Since the hotfix was cut (`bda823d22..origin/main`): **1 commit**, docs only — `73eb1f0cc docs(ledger): Lekaa build 28 handoff` (adds `ledger/LEKAA-B28-HANDOFF.md`). Touches nothing in `src/lib/modules/hr/**`, `prisma/**`, `src/app/app/sys/[id]/hr/**`, payroll, or any hotfix file.
- `git merge-tree --write-tree origin/main hotfix/hr-hf-tenant` → clean (tree 2580e8d8f). **The hotfix needs no code rebase.** The handoff rule "origin/main moved → rebase + re-run the oracle" is formally triggered; the substance is zero (no file overlap). Controller choice: (a) rule the docs-only move exempt and merge the hotfix branch as is (`--no-ff`), or (b) rebase the 7 commits onto 73eb1f0cc (identical trees for every hotfix file) and re-run `qc-hr-hf-tenant` once on `hf_tenant`. Re-check `origin/main` again right before the push either way.
- Since the session/hr merge-base (`4d6ef6ee7..origin/main`): 115 commits, 465 files — Lekaa mobile app (build 26–28), secretary calendar CAL1.x/2.x, help cases, team chat, Lekaa rename, chat hide, bizprofile. HR-relevant touches: `src/lib/modules/calendar/**` (new: reads `HrLeave` + `hr/index.employeeOfUser`; fitness gains edge `calendar→hr`), `src/lib/core/scope.ts`, `scripts/fitness.mts` (F5 baseline 50→52), `src/lib/ai/{tools,plans,proposals,skills,tool-access}.ts`, `scripts/crm-cron.mts`, `src/app/app/layout.tsx`, `src/messages/{th,en}/pos.json`, schema files `ai/chat/core/secretary/support.prisma` + new `calendar.prisma`, `team_chat.prisma`. No change to `hr.prisma`, `payroll.prisma`, `payroll-rules.ts`, `src/lib/modules/hr/**`, HR pages.

## 2. Conflicts — merge of origin/main (16 files changed on both sides, 3 conflicts)
| file | hunk | winner | risk |
|---|---|---|---|
| `scripts/crm-cron.mts` | both sides appended one minute-job import after `crm/scoring-job` (HR H2.5 `hr/attendance-job` vs CAL1.4 `calendar/jobs`) | **both** (HR first, then CAL) — resolved | low · qc-hr-h2.5 S9.2 looks for the HR import line, still present |
| `src/lib/ai/tools.ts` (§D hot file) | both appended a tool group after `posTools()` (`hrTools()` vs `calendarTools()`) | **both** — resolved · names disjoint (`hr_*` 6 vs `calendar_*` 5) | low · AI suites that count tools may move (qc-ai-tools/qc-ai-proposals in pm-full) |
| `src/app/app/layout.tsx` | main replaced the inline `items` list with the shared `navSystems()` registry (web + mobile); HR added one `me-hr` "ของฉัน" item at the top (H2.10) | **main's registry + HR item prepended** (marked `HR H2.10` line unchanged) — resolved · unused imports went with main's side; `hrLinkedSystem` still defined | low-med · HR nav oracles (h2.10 S7.2/S10.7, h2.2, h3.9, roster, h4.4) read `case "HR":` / `/app/me/hr` — both unchanged · "ของฉัน" is not in the mobile systems list (main's design: navSystems = systems only) → question Q5 |
Auto-merged without conflict but worth a reviewer glance (hot files): `scope.ts`, `fitness.mts`, `plans.ts`, `proposals.ts`, `skills.ts`, `tool-access.ts`, `staff/service.ts`, `env.ts`, `account/connections.ts`. `prisma validate` passes on the merged schema; fitness 54/54.

Semantic interaction (no conflict, NEEDS-CONTROLLER follow-up, not part of the merge): main's new calendar code reads HR data — `calendar/agenda.ts:538` (own leaves; selects id/type/dates/status only — no reason → privacy OK), `calendar/google.ts:480`, and `employeeOfUser` (signature on session/hr unchanged: `{employeeId, systemId, name}`). V2's `calendar/service.ts` H1.1 R12 comment says the branch-scope logic is duplicated "because fitness F2 has no calendar→hr edge — replace with `scopedLeaveWhere` if the controller approves the edge"; main now adds that edge → optional later cleanup.

## 3. Migration folders main has that session/hr lacks (10)
`20261228000000_chat_conversation_hide` · `…000100_secretary_attachments` · `…000200_secretary_bizprofile` · `…000300_calendar_a` · `…000400_calendar_b` · `…000500_calendar_q8` · `…000600_support_case_stage` · `…000700_calendar_c` · `…000800_lekaa_fab` · `…001000_team_chat` (no 000900). With the hotfix: + `20261229000000_hr_hf_tenant_unique_keys`.

Ordering analysis
- All 10 sort **inside** the HR range: after `20261206000000_hr_money_law_model`, interleaved with `20261228000000..000002_hr_clock_*` (same timestamp `20261228000000` as `hr_clock_v2`; full-name sort puts `chat_…` first — no collision), before `20261230…` HR. The hotfix folder sorts between `20261228001000_team_chat` and `20261230000000_hr_judgement`.
- Tables are disjoint: main's touch `ChatConversation`, `AiMessage`, `Tenant` (+`businessType`), `AiRoom`, `SupportCase`, new `Cal*`/`Team*`/`SupportStageEvent`; no HR migration touches those, no main migration touches `Hr*` → any interleaving yields the same end state (fresh-DB chain safe).
- DBs that already applied the HR chain up to `20270112` (lanes 1, 2/5, 3/4, QC4): `migrate deploy` will apply the 10 (and the hotfix) as pending even though they are older than the latest applied — expected Prisma behaviour (deploy does not enforce order); **verify once in R4**. `migrate dev`/`status` will list them as unapplied, not as drift.
- Risk 1 — **renamed folders on main**: `bf7849299` / `05d6210ff` renamed `20261228000000_secretary_{bizprofile,attachments}` → `…000200` / `…000100` (100 % same SQL: plain `ALTER TABLE … ADD COLUMN`, no IF NOT EXISTS). Any DB that applied the old names (a sec-ui lane, possibly QC4 if those lanes used it) will re-run the ALTER and **fail** (column exists). Pre-check every target DB: `SELECT migration_name FROM _prisma_migrations WHERE migration_name LIKE '20261228%' ORDER BY 1;` — if old names exist, `migrate resolve --applied` the new names there (controller, per DB).
- Risk 2 — main folders already on a shared DB: QC4 is shared with POS/other lanes; if it already has some of the 10 they are simply skipped. Check the same query.
- Risk 3 — editing already-applied V2 files (item 4 below) changes their checksum. `migrate deploy` does not re-check applied checksums (precedent: `20270112` was edited in place in PRIV-3 R14 and lanes kept deploying). Verify in R4.

## 4. Variant: hotfix already on main (`tmp/hr-main-rehearsal-hf`, merge aborted, resolution in patch)
`git merge --no-commit hotfix/hr-hf-tenant` on top of be5c14518 → 3 conflicts; `hr-target.ts` add/add is **byte-identical** (no conflict); the migration folder, `qc-hf.sh`, `qc-hr-hf-tenant.mts` and the 6 HF notes come in clean.
| file | conflict | proposed | status |
|---|---|---|---|
| `prisma/schema/payroll.prisma` | 2 hunks: HrSalaryProfile comment line; HrPayrollRun V2 `@@index([systemId, periodKey])` + H0.6 comment vs hotfix `@@unique([tenantId, systemId, periodKey])` | **V2 (ours)** — a full unique would break "re-run after REVERSED"; the live partial key lives in SQL | mechanical (brief §4) |
| `src/lib/modules/hr/payroll-actions.ts` | 9 hunks (import, P1–P8) | **V2** for every hunk (V2 already carries the PRIV-3 R6/R11 guard with V2 refusal shapes) + git auto-merged the hotfix r3 `typeof systemId` line in `requestAdjustmentAction` (kept) | mechanical; parity table below |
| `src/lib/modules/hr/actions.ts` | 16 hunks | **V2 body + hotfix r2/r3 guards ported** — see below | **NEEDS-CONTROLLER** |

Key finding: brief HF-TENANT §2 "pick V2 every time" predates hotfix rounds 2–3. The hotfix now guards **22** actions; V2 (PRIV-3) guards only create/update/remove/restore employee + all payroll actions. Taking V2 wholesale would **drop the hotfix guards** from 10 actions in `actions.ts` (prod regression the moment V2 replaces main's code): `clockAction`, `saveEmployeeProfileAction`, `addEmployeeDocAction`, `removeEmployeeDocAction`, `setPinAction`, `kioskClockAction`, `requestLeaveAction`, `decideLeaveAction` (git auto-merged this one), `bulkDecideLeaveAction`, `setWorkScheduleAction`, plus the r3 `typeof` checks (direct-argument ids) in saveEmployeeProfile/setPin/kiosk/bulkDecide/requestAdjustment. V2's `hrTarget`/`payTarget` read rows through `tenantDb(caller tenant, posted system)`, so a foreign/unknown system is refused only when the caller has no rows there — residual rows from past exploitation (hotfix T9/T10) still pass.
Proposed resolution (`ledger/wo-notes/hr-MAIN-MERGE-hf-resolution.patch`, relative to `tmp/hr-main-rehearsal`): one line per action, marked `// HR HF-TENANT ▸ merge port (NEEDS-CONTROLLER) — … ◂`, inserted after V2's input validation and before the first other `await`, with V2's return shape:
- clock → `{ ok: false, reason: "ข้อมูลไม่ครบ" }` · saveProfile / setPin / kiosk → `{ status: "error", message: "ไม่พบพนักงาน" }` · bulkDecide → `{ status: "error", message: "ไม่พบระบบ" }` · docs / schedule / requestLeave / decideLeave → `return;`
- requestLeave: `hrTargetOwned(ctx, posted ? { employeeId: posted } : {})` — the self path also refuses a foreign form system (T8: no HrLeave for SA/U/SN), although V2's self path writes into the caller's own system anyway.
After the port, every exported action has the same guard count / employee-scope / typeof as the hotfix (scripted parity check). Fitness 54/54, fitness-hr 9/9 on that tree. Refusal texts satisfy T6 (SA = U = SN) by construction; whether they equal V2's "unknown system" bytes for each action needs an oracle run.
Apply: `git merge --no-ff --no-commit <hotfix or origin/main with hotfix>` → `git checkout <pre-hotfix head> -- src/lib/modules/hr/actions.ts src/lib/modules/hr/payroll-actions.ts prisma/schema/payroll.prisma` → `git apply ledger/wo-notes/hr-MAIN-MERGE-hf-resolution.patch` (tested: applies, no markers).

### HF-TENANT item 4 — V2 migration edits (`ledger/wo-notes/hr-MAIN-MERGE-item4-migrations.patch`, not applied, no DB touched)
- `20261202000000_hr_payroll_run_live_unique` line 13 → `DROP INDEX IF EXISTS "HrPayrollRun_systemId_periodKey_key";` + `DROP INDEX IF EXISTS "HrPayrollRun_tenantId_systemId_periodKey_key";` (sha16 b93df1f99b39d1d8 → afa054a84bc60e17; h0.6 S8.3 regex already accepts IF EXISTS — no edit).
- `20270112000000_hr_tenant_scoped_unique_keys`: line 10 and 14 `CREATE UNIQUE INDEX IF NOT EXISTS …`; after line 15 `DROP INDEX IF EXISTS "HrPayrollRun_tenantId_systemId_periodKey_key";`. Required on fresh DBs: the hotfix folder (20261229) creates `HrSalaryProfile_tenantId_systemId_employeeId_key` before 20270112 runs → without IF NOT EXISTS, line 10 fails. Content sha16 **95fb5ad171abc2e3 → d93dd4f6a52e73d9**. S6 statement rules re-checked by emulation: all 5 statements pass `okStmt`, CREATE-before-DROP holds.

## 5. Estimated oracle edits (pins that move)
1. `qc-hr-priv-3` S6 `P3_MIG_SHA` 95fb5ad171abc2e3 → d93dd4f6a52e73d9 (accept both while lanes cut before the edit are alive). ORACLE-EDIT.
2. `qc-hr-priv-3` S6/S4 `newMigs()` = folders absent at BASE (= merge-base with local session/hr). Green once the merge is **in** local session/hr (newMigs = [] → in-base mode). Red if run on a branch whose base predates the merge (10 main folders + hotfix → `folders=11`; S4 `prisma` false because main changed other schema files). Proposed edit: exclude folders that exist on `origin/main` (`git cat-file -e origin/main:prisma/migrations/<d>/migration.sql`) from `newMigs()`.
3. File-scope checks with a P3/lane allowlist (`qc-hr-priv-2` P3_FILES, `qc-hr-leave-3`, `qc-hr-preprod-1`, `qc-hr-h4.3-lib` P3_ALLOW, `qc-hr-h4.4` layoutOk, `qc-hr-h2.11` markOnly): relative to their base; fine on session/hr head after the merge, red on any branch whose base predates it. No edit expected if run on the merged session/hr.
4. Unchanged: `PAYROLL_RULES_SHA` (payroll-rules.ts untouched by main), h0.6 S8.3, h1.3 S1.10 (DB indexdef identical), priv-3 S5 cycle, `hr-target.ts` sha (identical).
5. Possibly moving (non-HR goldens, check in pm-full): `qc-nav-functions` (main added calendar/team/help routes), AI tool-count suites (hr + calendar tools), `qc-hr-hf-tenant` is main-base only (refuses a DB with `reversedAt`) — not part of session/hr gates.

## 6. Runbook for the real merge (controller, tree shark-hr-merge)
1. Gate: VIS-5c/5d merged into session/hr as planned; decide whether the hotfix is on main first (recommended: owner GO → hotfix on main → then this merge, so the item-4 edits and the guard port land together).
2. `git fetch origin`; note origin/main SHA; push a backup tag `backup-<date>/session/hr` at the current session/hr.
3. `git merge --no-ff --no-commit origin/main`.
4. Resolve: crm-cron.mts + ai/tools.ts = both; layout.tsx = main's navSystems + `me-hr` item (copy from `tmp/hr-main-rehearsal` be5c14518: `git checkout be5c14518 -- <3 files>` if session/hr did not change them since 747095210).
5. If the hotfix is in origin/main: `git checkout <pre-merge session/hr> -- src/lib/modules/hr/actions.ts src/lib/modules/hr/payroll-actions.ts prisma/schema/payroll.prisma`, then `git apply ledger/wo-notes/hr-MAIN-MERGE-hf-resolution.patch` (after the controller rules Q1–Q2).
6. `git apply ledger/wo-notes/hr-MAIN-MERGE-item4-migrations.patch`; ORACLE-EDIT priv-3 S6 pin (+ newMigs exclusion).
7. No-DB checks in a tree with its own node_modules: `prisma validate`, `prisma generate`, fitness + fitness-hr (iso.sh, with and without env), typecheck once (ISO_MEM=14000M, heap 12288).
8. Commit `--no-verify` (pre-commit OOM precedent).
9. DB pre-check on QC4 + every lane DB: `_prisma_migrations` names `LIKE '20261228%'` (old secretary names?) and which of the 10 main folders already exist.
10. Migration rehearsals (brief §5): R2 on `hf_tenant` (main chain + hotfix → `migrate deploy` from the merged session/hr), R3 full chain on an empty Neon branch, R4 `migrate deploy` on one lane DB; then h0.6 S2.4, h1.3 S1.10, priv-3, priv-3b.
11. QC4 pm-full (`seed-hr-walk --down`, `MIGRATE=1`, EXTRA list from the handoff §2 step 5) + calendar suites (`qc-cal-*`, they read HrLeave) + AI suites.
12. Reviewer (fresh, read-only) on the merge diff for the hot files + the guard port.
13. Push session/hr; move the backup tag; lanes merge session/hr and `migrate deploy` their DBs.

## 7. Open questions (controller / owner)
- Q1 (controller): accept the guard port in `actions.ts` (10 actions + typeof) instead of "V2 always" — and the refusal text per action (needs a run of priv-3/priv-3b + a static T7-style check on session/hr).
- Q2 (controller): `requestLeaveAction` self path — refuse a foreign form `systemId` (proposed) or ignore it (V2 writes into the own system anyway)?
- Q3 (controller): V2-only actions without any system-ownership guard: `attachLeaveFileAction`, `cancelLeaveAction`, `leaveAttachmentLinkAction` (actions.ts) and V2 action files with direct-argument ids not covered by r3 `typeof` (`ot-actions`, `swap-actions`, `self-actions`, … — not audited here). New WO or part of this merge?
- Q4 (controller): hotfix handling given main moved by one docs-only commit — exempt from "rebase + re-run", or rebase + one oracle run?
- Q5 (owner/controller): "ของฉัน" (HR self page) is web-menu only; main's shared `navSystems` feeds the mobile systems grid — should the mobile app also show it?
- Q6 (controller): QC4/lane `_prisma_migrations` — old secretary folder names present? (blocks `migrate deploy` there until resolved).
- Q7: Prisma `migrate deploy` behaviour on older pending folders + edited applied files — confirm in R4 before prod.
- Q8 (later cleanup): calendar `service.ts` duplicated HR scope logic can now use `scopedLeaveWhere` (edge `calendar→hr` exists on main).
