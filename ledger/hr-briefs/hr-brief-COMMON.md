# HR V2 RUN — common brief + lane rules (read before every WO · overrides crm-brief-COMMON / pos-brief-COMMON where they differ)

Plan: `ledger/HR-V2-MASTER-PLAN.md` · design: `ledger/DESIGN-HR-V2.md` · code-vs-design: `ledger/REVIEW-HR-V2-DESIGN-2026-10-01.md` (its name corrections and §6 rulings win over the design) · owner questions: `ledger/HR-V2-OWNER-QUESTIONS.md` · mockups: `ledger/design-hr/NN-*.body.html` (read the HTML, the PNG is the same screen) · hotfix notes: `ledger/wo-notes/HF-HR-0.md` on any base that contains `hotfix/hr-privacy`.
Shared house rules = `ledger/crm-briefs/crm-brief-COMMON.md` (code rules, oracle house style, report format) — apply them verbatim, with the HR rules below.

## A. Machine, branches, database (a violation stops the WO)
1. **Base:** your branch is cut from a commit that contains `hotfix/hr-privacy` afcb9bc3 (check: `git merge-base --is-ancestor afcb9bc3 HEAD`). Without it you would re-open D3/D4/D9/D10. Accepted HR work lands on `session/hr`; each lane works on `wip/hr-<wo>` (oracle writer: `wip/hr-<wo>-oracle`).
2. **Never** push `main`, `session/pos`, `session/crm`, `rc/*` or `hotfix/*`. Never `git push --force`. Never merge into those branches.
3. **Worktree:** only the one the controller gives you (VPS, e.g. `/root/projects/shark-hr` / `shark-hr-b`). Never read-write, reset, clean or `cd` into `shark-pos*`, `shark-crm*`, `shark-hf*`, `shark-in-th`. Never sweep `/tmp`.
4. **Database = QC4 only** (`wo-pos-qc4`, host `ep-frosty-lab`), shared with the POS lanes. Every DB command goes through the wrapper that checks the host: `bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/<file>.mts`. `qc4.sh` refuses any URL that is not `ep-frosty-lab` (and refuses production/QC1 hosts). Never use `qc2.sh`/`qc3.sh`, never export another `DATABASE_URL`, never `pnpm neon:gc`.
5. **Never read, edit, source or commit `.env`, `.env.*`, `scripts/qc4.sh` secrets, or `.qc-shots/`.** If a command needs a value you don't have, stop and report.
6. **Cloud containers cannot reach QC4** (TCP 5432 blocked). DB work (oracles, seed, migrations, server) runs on the VPS only. In a cloud session do only no-DB work and say so.
7. **Schema:** only a WO marked "Mig" in the plan may edit `prisma/` — and only its builder. `prisma migrate diff` → read the SQL → apply to QC4 only (`migrate deploy` through `qc4.sh`), after checking `_prisma_migrations` on QC4 for folders your branch lacks (QC4 already has `20261103000000_crm_perf_indexes`). HR migration folder timestamps are **≥ `20261201000000`**. `ALTER TYPE … ADD VALUE` gets its own migration file. Partial unique indexes = raw SQL in the migration. **`prisma generate` / `pnpm install` only if your worktree has its own `node_modules`** — if `node_modules` is a bind mount shared with another lane, stop and ask the controller.
8. **No build or server** unless the brief says "CONTROLLER-RUN" (then the controller does it on its own port, e.g. 3226; 3215 belongs to CRM, 3225 to POS).
9. **Heavy commands** (typecheck) queue behind the shared machine lock: `env NODE_OPTIONS=--max-old-space-size=8192 ISO_MEM=9800M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` — foreground, **once per WO, at the end** (one more time only after a fix round that touched types). Wait in the shell; never kill another process to get the lock. The controller's run re-checks it; do not repeat it "to be sure".
10. **Commits:** by explicit path only (`git add <path> …`, never `-A`/`.`), on your own `wip/hr-<wo>` branch, then push that branch. Message ends with the attribution lines the controller gives you. Pre-commit hook runs tsx outside iso.sh: if it OOMs, run `scripts/fitness.mts` + `scripts/fitness-hr.mts` through iso.sh in both modes and commit with `--no-verify`, noting it in your report (HF-HR-0 C4 precedent).

## B. Order of work (oracle-first, every WO)
1. **Oracle writer** writes `scripts/qc-hr-<wo>.mts` first, from the brief, and runs it on the base: it must be **RED for the right reason** (or SKIPPED with the right reason when a module is absent) and leave no residue. Save the output to `ledger/wo-notes/hr-<wo>-red.txt`. The oracle writer never edits product code.
2. **Builder** makes it green without editing the oracle. If a check is wrong, ask for an **ORACLE-EDIT** (check id · exact hunk · reason); the controller rules. Save the green output to `hr-<wo>-green.txt`.
3. Controller runs the **full regression once** per WO head (`ledger/hr-ctl/ctl.sh`, suites picked from the diff) → **reviewer** (read-only, fresh agent, gets the diff + brief rulings, not the whole oracle) → **hunter** only for money/privacy/PIN/race WOs → accept → merge into `session/hr` → lean post-merge (`postmerge.sh`) when the merge is a fast-forward of the controlled head. The builder does **not** run the full regression (see §E).
4. Checkpoint as you go in `ledger/wo-notes/hr-<wo>.md` (template `ledger/wo-notes/TEMPLATE-hr.md` after H0.4; before it, use the HF-HR-0 notes layout): done / next / commands + final summary lines, so a restart can continue from the files.

## C. HR code rules (in addition to crm-brief-COMMON "Code rules")
1. **Personal data first.** Any field, page, list, export, event payload, server-action return value or AI tool output that carries employee data goes through a whitelisted DTO (pattern `src/lib/modules/hr/privacy.ts` + `privacy-shared.ts`). Sensitive fields (national id, SSO number, house-registration address, bank, salary, payslip, leave reason, GPS, photo) only for the viewers the brief names. `pinCode`/`pinHash` never leave the server. Outbox payloads carry ids only.
2. **Viewer matrix in every oracle that adds a surface:** owner · payroll viewer (`hr.payroll.read`) · manager without payroll · staff with an HR key · plain member · the employee themself (linked user) · other tenant.
3. **Money = integer satang.** Per item `net = gross − ssoEmployee − wht`, and no item with `net < 0` can be approved. Σ items = run totals. JV Dr = Cr. Rounding is fixed by test vectors in the oracle.
4. **`payroll-rules.ts` stays byte-identical** (FREEZE, `qc-payroll.mts`). New rules = new functions + `engineVersion`. Never recompute an APPROVED/PAID/REVERSED run.
5. **The CRM block of `payroll.ts`** (`requestCommissionAdjustment`, `payrollEmployeeOfUser`, `withdrawCommissionAdjustment`, `moveCommissionAdjustmentPeriod`, `strandedCommissionAdjustments`, …) keeps its behaviour; `qc-crm-c3.3.mts` is a regression for every WO touching `payroll.ts`.
6. **Keep the hotfix rules:** leave transitions (PENDING→APPROVED/REJECTED, APPROVED→REJECTED revoke only with `from` and not for chain-approved leave), no self-decision (direct, chain, AI), no approve/reject-deduction/delete of one's own pay row unless OWNER, OT hours 0.25 steps for non-payroll viewers, cap 744 h, identical refusal bytes for non-viewers (no salary oracle), leave + approval request in one tx.
7. **Self-service code never accepts an `employeeId` from the client** — resolve it with `employeeOfUser(tenantId, userId)`.
8. **Transactions:** `hr/**` writes through `tenantDb(ctx)` (fitness F5.1 — no raw `prisma`, no new `$transaction` on the raw client); use `tenantDb(ctx).$transaction` like `payroll.ts`. Every statement inside a tx uses that tx client (HF-HR-0 round 5d lesson: a second connection under a lock deadlocks the pool). Serialise per entity with `pg_advisory_xact_lock(hashtextextended('<ns>:<id>',0))`, then a guarded `updateMany` with a `count` check.
9. **Rate limits** use `checkRateLimitDb` (`src/lib/core/rate-limit-db.ts:37`), never the in-memory `checkRateLimit`, for anything an attacker can repeat (PIN, verifyPin, kiosk).
10. **Events:** every new outbox event = consumer in `src/lib/outbox-consumers.ts` + exactly one label (automation or webhook) + replay-twice oracle; emitted inside the same tx as the state change unless the brief says the loss costs nothing.
11. **Time:** Asia/Bangkok via the explicit helpers (`bkkParts` `hr/service.ts:679` on the hotfix, `thaiDateKey` from `@/lib/ui/date`); never raw `getDay()/getDate()`. Oracles never depend on today's date.
12. **UI:** tokens only (`docs/UI_STANDARD.md`), strings in `src/messages/{th,en}.json` key `hr.*`, buttons ≥44 px, `data-testid` + row in `scripts/hr-ui-inventory.json` (after H0.4), match the mockup; screenshots via `scripts/visual-hr.mts <wo> --user owner|manager|staff` at 1440×900, 1024×768, 390×844 (CONTROLLER-RUN).
13. Thai comments in code (repo convention); Thai, non-blaming messages to users; reports to the controller in English.

## D. Shared hot files (other RUNs edit them — smallest marked hunk only, and only if your brief names the file)
`src/lib/outbox-consumers.ts` · `src/lib/approval-effects.ts` · `src/lib/modules/approval/service.ts` · `src/lib/ai/tools.ts` · `src/lib/ai/proposals.ts` · `src/lib/ai/plans.ts` · `src/lib/core/permissions.ts` · `src/lib/modules/account/**` · `src/lib/modules/crm/**` · `scripts/fitness.mts` · `scripts/qc-all.mts` · `src/messages/*.json` · `package.json`. Marker: `// HR <WO> ▸ … ◂`.

## E. Before claiming done (paste the final summary line + exit code of each)
**Token economy (6 Nov 2026, owner-approved):** the builder runs its own oracle ×3 (unforced + forced ×2, no residue) and only the suites that `bash /root/projects/shark-hr-c/ledger/hr-ctl/pick-suites.sh <tree> <merge-base> HEAD` prints for the files you touched (paste the picker's `# LEAN/FULL` line in the report). The controller runs the complete set once on your final head. The list below is the superset the picker chooses from:
Your WO oracle ×2 (no residue) · `qc-hf-hr-privacy` · `qc-hr` · `qc-hr-attendance` · `qc-hr-roster` · `qc-hr-leave-booking` · `qc-hr-payadjust` · `qc-payroll` · `qc-payroll-reverse` · `qc-booking-hours-hr` · `qc-crm-c3.3` (payroll WOs) · `qc-approval` + `qc-approval-wiring` (approval WOs) · `qc-ai-tools` + `qc-ai-proposals` (AI files) · `qc-account-cpa` (posting WOs) · `qc-nav-functions` (new pages) · `pnpm fitness` + `scripts/fitness-hr.mts` (after H0.4) with and without env · typecheck (§A.9). Known pre-existing: `qc-ai-actions` 11/12 CRASH on QC4 (identical before/after is fine).
Report format: crm-brief-COMMON "Reports" — per acceptance item → files:lines → how → result · DEFERRED + reason · ORACLE-EDIT requests · decisions for the controller · who gains/loses access to what · temp data left (should be none).

## F. Builder self-check before reporting (paste the ticked list in the report — these were the fix-round causes of H0.5–H1.2)
1. New page/route → entry in the HR sidebar list and `qc-nav-functions` green; `?msg=` codes from an allowlist, never free text.
2. Inside `tenantDb(ctx).$transaction` only the tx client is used — grep your diff for `tenantDb(` / `prisma.` inside tx bodies (H1.2 F2).
3. Scope: a member with unit list `[]` (default invited STAFF) = ทุกสาขา on reads **and** writes; an explicit list is refused without leaking unit ids or dev text (H1.1 C-1/M-1).
4. No dev/debug text reaches a user: refusals are Thai, identical bytes for non-viewers; no `@<unitId>`, stack text or English template strings.
5. Transaction options (`timeout`/`maxWait`) ≤ the calling route's `maxDuration`; audits written per chunk, not after all chunks (H0.6 R3-1/R3-2).
6. Migration WOs: runbook says **migrate first, then deploy code**; pre-check SQL in notes, not inside the migration (H0.6 R1/R2).
7. Privileged link/grant paths (owner account, manager self-link, PIN) guarded inside the same tx; no second connection under a lock (H0.7 M1, HF-HR-0 5d).
8. Rate limits: count first, refund on refusal; no peek-then-consume (H0.5 G1); caller keys validated.
9. Every new outbox event: consumer + exactly one label + replay-twice check; emitted inside the state-changing tx.
10. Changed files ⊆ the brief's file list (+ oracle, notes, ledger); shared hot files (§D) only as one marked hunk.

## G. Size limits (token economy)
- New oracles ≤ 60 KB: put fixture/seed/digest/tx/git-base helpers in `scripts/qc-hr-lib.mts` (create it in the first oracle after 6 Nov 2026 by lifting the shared helpers out of `qc-hr-h2.1.mts`; later oracles import it; `pnpm typecheck` covers it). Addendum checks go into the same oracle file, not a new one.
- Reports and notes: facts, ids, numbers; no restating the brief. Reviewer reports: findings + verdict only.

## H. Lean process (owner-approved 7 Dec 2026 — wins over §B and §E where they differ)
Reason: the 3–4 Dec round used about 5 M subagent tokens for a few hundred changed lines; most went to process, not product.
1. **Scope judges retire at merge.** A file/hunk freeze check ("only these files / every hunk marked for ticket X") is valid while ticket X is open. Once X is merged into `session/hr`, the controller disables that check (registered as retired, with the merge sha) instead of opening an ORACLE-EDIT round for every later ticket. Scope of a later ticket is judged by the code reviewer on the diff. Behaviour, money, privacy and permission checks never retire.
2. **Oracle-first only where it pays:** money, permissions, privacy, tenant isolation, state transitions. Layout, wording, placement and "hide a control the action already refuses" go builder → pictures → reviewer, no red-first oracle and no simulation worktree.
3. **Review before build.** The code reviewer reads the diff as soon as the builder's suites and typecheck are green; build, walk and presses happen once, after the reviewer's findings are in.
4. **One fix round.** Collect every finding (code review, visual, hunt) first, then one builder round and one build. A finding that is not a wrong result, a leak, a lost guard or a 500 for an ordinary user goes to the follow-up list, not into the round.
5. **Suites:** between rounds only the suites of the touched files (picker LEAN) by the builder; the full list runs once, at the gate.
6. **Hunter** only for money, privacy/tenant and race tickets, and not when a live two-party oracle already drives the same matrix.
7. **One lane at a time** while the machine is shared; no parallel agents "to save time".
8. **Agents:** a new agent with a short written brief instead of resuming one whose context is above ~300k tokens.
9. **Scope changes go to the owner first.** The controller does not widen an approved item (more refusal cases, extra rows) without asking; it lists them as follow-ups.
10. **Never cut:** independent code review of anything that changes an action's result or a guard · visual review of changed screens at 1440 and 390 · running two separately verified branches together before merging · guard-parity table when merging main · one fresh-database migration rehearsal before production.
