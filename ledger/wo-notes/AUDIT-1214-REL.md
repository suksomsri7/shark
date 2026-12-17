# AUDIT 1214 — release candidate (REL)

Tree `/root/projects/shark-acc` · branch **`wip/acc-audit-1214-rel`** (from fin tip 5554aa596 + merge of `origin/main` eb282901d) · not pushed · not deployed · nothing run against production · no `.env*` file opened.
Evidence: `/tmp/shark-acc-qc/audit1214/rel/` — `gates.txt` · `SUMMARY.txt` (one line per suite run) · `logs/<suite>.<tag>.log` · `shadow-report.txt` `shadow-rows.json` · `migrate-diff.sql` (via task output) · scripts `chain1.sh chain2.sh chain3.sh run1.sh runbase.sh start-otp.sh`.

## 1. Release branch
| | |
|---|---|
| merge | `bb2420bd4` = merge of `origin/main` **eb282901d** (`git fetch origin main` only) — exactly the 1 commit expected: "lekaa: draggable floating button that snaps to the nearest edge" · files `apps/mobile/src/components/lekaa/LekaaFab.tsx` + `apps/mobile/qc/fixtures/bizv2/bizv2.json` · no conflicts · **no new migration from main** (44 branch migrations unchanged; latest `20270121100000_acc_audit1214_fin_asset_credit`) |
| commits on top | `c812a6fa4` fix(hr): HR UI inventory rows for the PND1 combined box (see §3) · this note |
| rel tip | the commit that adds this file (child of c812a6fa4) |
| QC DB | `prisma migrate status` → "Database schema is up to date" (ep-broad-cell) |
| typecheck | no cache (`.next/types` + `tsconfig.tsbuildinfo` removed) **rc=0 · 0 errors** (05:50Z) |
| build | `next build --webpack` **rc=0** · BUILD_ID **`q0t32ShD-biLLyaRRnVTb`** (06:07Z, at bb2420bd4 — c812a6fa4 changes only `scripts/hr-ui-inventory.json`, not shipped code) · `.next/cache` removed |
| 3216 | restarted on that build · /login 200 |
| reseed | seed rc=0 · seed-member rc=0 |

### Sanity batch on the rel build (all rc=0)
audit1214 **r2 39/39 · s2a 65/65 · s2b 39/39 · a2 67/67 · b2 30/30 · rv2 62/62 · rv3 49/49 · fin 27/27** · `qc-acc-v2-guard` all pass · `qc-acc-v2-permissions` 168/168 · `qc-acc-v2-security` all pass · `fitness` 57/57.

### Draggable "L" button (main eb282901d) vs the web's bottom padding
Read on the merged tree: `DraggableFab` keeps the button on the left or right edge (snaps to the nearer one on release) at any height between `insets.top + 84` and its **old default height** (`LEKAA_BOTTOM` 18 + per-screen offset — it can never go lower than before); position remembered per device in SecureStore.
- `[data-fab-pad]` (account layout, POS register/pay screen, sheets) pads the **bottom of the whole width** by `--fab-zone` 88 px ⇒ the last control of a scrolling page can still be scrolled above the button's lowest possible position, whether the button sits left or right. Not broken.
- When the button is raised it can cover mid-page content, and when it is snapped **left** the sticky bars that only pad on the **right** (`[data-fab-bar]`: StickyBar, document editor base bar, SlideOver/AdjustWizard footers) leave their left end under it. Those bars do not scroll, so the user cannot scroll a control out from under it — but the user can simply drag the button away (it is draggable anywhere along both edges). The web side does not know where the button is (no bridge), so it cannot guarantee clearance at arbitrary positions; the guarantee holds for the default position, which is also the lowest one.
- Verdict: **no code change needed** (inferred from code reading — no device test).

## 2. Other lanes' suites — what could be run and where
### 2.1 Why no isolated lane database was created
- Repo tooling for test DBs = `scripts/neon-branch.mts` (`neon:create|delete|list|gc`). `create` makes a branch **from the default branch (production)** — no parent option — and prints the connection URLs. It cannot make a copy of a lane's QC DB, and a copy of production is not a test DB ⇒ not used (approach 1 impossible with repo tooling).
- Every lane suite locks to its own hostnames **inside the suite**, with no switch that accepts another host:
  - POS: `loadPosQcEnv` accepts `POS_QC_ALLOW_HOST` (documented) but every POS suite then calls `assertQc4BeforeWrite` (host must contain `ep-frosty-lab`, or the qc-svc host under `QC_BRANCH=qc-svc`) · `qc-hf-o23` checks `ep-frosty-lab` itself.
  - HR: `qc-hr-lib.qc4Env` → host must be in `hr-qc-hosts.mjs` (QC4 + 3 HR lane branches) · `qc-hr.sh` exact allowlist.
  - SVC: `loadSvcQcEnv` → `svc-qc-hosts.mts` exact list (ep-mute-scene + 5 lane branches) "no way to unlock".
  - Secretary: `loadSecQcEnv` → `SEC_QC_HOST` must equal `ep-calm-flower-aosbmxhm`.
  - So a fresh branch (new random host) would be refused too, and this tree's DB is refused (approach 2 impossible). Proven by running (all stopped before writing anything): `qc-hf-o23` rc=4 · `qc-hr-h3.6` rc=4 · `qc-svc-h.5` rc=4 ("host … ไม่ใช่ qc-svc") · `qc-sec-s1.2` rc=4 · `qc-pos-p1.8` with `POS_QC_ALLOW_HOST=ep-broad-cell` = SKIP (POS QC seed absent here) and would then stop at `assertQc4BeforeWrite`.
- Per the brief, no other lane's shared QC DB was migrated.

### 2.2 Per-lane table
| lane | DB used | suites run (rel build/code) | result | failures + triage |
|---|---|---|---|---|
| **POS** | ep-broad-cell (only the suites that accept it) | `qc-pos-account` 16/16 · `qc-restaurant-pay` 19/19 · `qc-pos-p1.10u-print` 8/8 (pure) · `fitness-pos` 8/8 | all green | — |
| POS (lane-locked) | — **not run** | `qc-pos-p1.6 p1.8 p1.9b p1.10 p1.11 p1.12 p1.13 p2.1 p2.9 p2.9b p2.13 p2.14 p3.4 p3.5 p3.6 p4.3 p5.1` `qc-hf-tx` `qc-hf-o23` `visual-pos` | — | see §4 |
| **CRM↔account/POS** | ep-broad-cell | `qc-crm-c2.7` ×2 (73/79 both) · **baseline from an `origin/main` worktree ×2 on the same DB**: 74/79 and 73/79 | 6 red | S7.3 (PosSale.crmDealId — main POS P3.6) · S7.5 (pos.sale.voided chain has main's hotel room-charge `bothMain`) · S7.6 · S9.2 · U.3 (POS CHANNEL_INVALID) = **C** (identical on main, code this branch did not touch: crm module and the pos.sale.* chains are unchanged vs main) · F1.2a (timing positive control of the race sweep: no PAY-first round seen) = **C** flaky — also red on the 2nd main run; the real exactness checks F1.2/F1.2b are green on rel |
| CRM | — not run | `qc-crm-buttons` | — | needs the CRM QC seed + its answer key (`CRM_EXPECTED_PATH`) and a 5-user × 2-viewport browser sweep; not seeded on this DB (seeding CRM here was not part of the approved scope) |
| **HR** | ep-broad-cell | `qc-payroll` 19/19 · `qc-payroll-reverse` 14/14 · `fitness-hr` 8/9 → **9/9 after fix** | fixed | F16.8 = **B** (fixed): audit 1214 B2 (58e07633e) added `hr-filing-pnd1-combined/-payroll/-docpart/-total` without rows in `scripts/hr-ui-inventory.json` → 4 rows added (c812a6fa4), with `wo H3.6 / oracle qc-hr-h3.6` because `qc-hr-h3.6` S1.8 requires that for every `hr-filing-*` row (S1.8 itself not runnable here — inferred) |
| HR (lane-locked) | — not run | `qc-hr-h3.4* h3.6* h3.7` | — | see §4 |
| **SVC/hotel/dorm** | ep-broad-cell | `qc-hotel-money` 5/5 · `qc-hotel-refund` 15/15 · `qc-hotel-public` 15/15 · `qc-booking-deposit` 18/18 · `qc-public-links` 11/11 · `qc-ticket-money` 6/6 · `qc-ticket-cancel` 10/10 | all green | — |
| SVC (lane-locked) | — not run | `qc-svc-h.5` + `qc-svc-d.* b.* h.7/8/9-e2e r0.6` (shadow) | — | see §4 |
| **member** | ep-broad-cell | `qc-member-m2.1` 29/30 · m2.2 14/15 · m2.3 20/22 · m2.4 15/18 · m2.5 24/26 · m2.6 23/25 · m2.7 22/23 · m2.8 22/31 · m2.9 20/22 · m2.10 19/20 · m1.11 24/26 · m3.10 18/21 | no B | m2.6 S1.1 S7.2 · m2.7 S4.2 · m2.8 S6.1 S7.1–S7.8 · m2.10 S1.2 = **C** (same ids as every earlier gate) · "migrate diff = empty" checks m2.1 S1.2 · m2.3 S1.1 · m2.4 S1.1 · m2.5 S1.1 · m2.9 S1.1 = **C**: the diff (`migrate-diff.sql`) is exactly `DROP INDEX "DormUtilityRate_unitId_buildingId_kind_periodKey_key"` (the known baseline drift, also `qc-acc-v2-schema` 60/61) + `DROP TABLE "qc_ledger_guard_shadow"` (QC-only shadow-log table of `acc-ledger-guard-mode`) · screenshot checks m2.2 S5.1 · m2.3 S6.3 · m2.4 S6.1 S6.2 · m2.5 S7.2 · m2.9 S5.2 · m1.11 S5.2 · m3.10 S4.3 = **C**: they read `.qc-shots/member/*` (gitignored, produced by the member visual runner) — the folder does not exist in this tree |
| secretary | — not run | `qc-sec-*` | — | see §4 |
| TRIPS | — not run | trips posting suites | — | trips code + suites live only on `session/trips` (`/root/projects/shark-trips`, 1,162 commits not on main, `trips-qc-env` host-locked); nothing to run against this branch until trips merges main + this release |
| core/platform | ep-broad-cell | `fitness` 57/57 (F1.1 scope registry incl. `AccountFixedAssetAdjustment`) · `qc-pdpa` CRASH BigInt 0/1 | — | qc-pdpa = **C** (main-owned, known) |

Shadow window (step 2 suites, ledger guard `shadow` → back to `qc`, checked): 792 rows · `analyze.cjs` = FIXTURE_DELETE 790 · FIXTURE_UNLINK_REVERSAL 2 · **unexplained 0 · from shark-server 0**.

### 2.3 The member suites asked about (m1.11 · m3.10)
- **M1.11-S3.3** — reads `.claude/skills/shark-member-api/SKILL.md` of the tree. `.claude/` is gitignored; in this tree that folder holds only `references/endpoints.md` (13 Nov), no SKILL.md (`skill=false curl=0`). Not commit-dependent. Run from a temporary `origin/main` worktree against the same DB/server (rel's reseeded `member-expected.json` copied in): **S3.3 + S5.2 fail identically** (+ S3.2, because that worktree has no `.claude/skills` at all). ⇒ **C** (environment). Fix if wanted: copy the owner's skill (`/root/.claude/skills/shark-member-api/SKILL.md`, which exists) into the tree's `.claude/skills/shark-member-api/` — not done (outside the repo).
- **M1.11-S5.2 / M3.10-S4.3** — screenshots absent (above) ⇒ **C**.
- **M3.10-S3.11 / S3.12** — `verify` 422 because `start` returned no `devOtp`: `otpPreviewOn()` (customer-session.ts, identical to main) returns false under `next start` (NODE_ENV=production) unless `QC_OTP_PREVIEW=1`, which the 3216 start script does not set. **Positive control:** same rel build restarted with `QC_OTP_PREVIEW=1` → m3.10 **20/21** (S3.11 + S3.12 pass; only S4.3 screenshot left); server then restarted with the normal script. ⇒ **C** (server env), not caused by 5554aa596 (a summary string) nor by this branch (join/OTP code unchanged vs main).

## 3. ORACLE-EDITs · code fixes
- ORACLE-EDITs: **none** in this round (no expected assertion change from §3.5 surfaced in a suite that could run here).
- Fix (registry, not shipped code): `c812a6fa4` — 4 rows in `scripts/hr-ui-inventory.json` (fitness-hr F16.8). No product code changed ⇒ no rebuild needed; the running build stays q0t32ShD-biLLyaRRnVTb.

## 4. Lanes that could NOT be run — exactly what is needed
Common reason: each suite hard-locks its DB host (§2.1) and those lane DBs do not have this branch's migrations (FINAL-GATE §4: POS QC4 lacks 92 · SVC 84 · HR 42 · secretary 83 · trips 71).
Either (a) the lane merges `wip/acc-audit-1214-rel` into its tree, runs `migrate deploy` on **its own** QC DB (the lane's or controller's decision), reseeds, sets `acc-ledger-guard-mode qc` → `shadow`, runs the list below, then `qc`; or (b) the controller creates a child Neon branch of the lane DB (Neon API with `parent_id`; `neon:create` cannot) **and** adds its host to that lane's allowlist (`pos-qc-env`/suite `assertQc4BeforeWrite`, `hr-qc-hosts.mjs`, `svc-qc-hosts.mts`, `sec-qc-env.mts` + the `qc-*.sh` wrappers) — a guard change only the lane owner/controller should make.
| lane | suites | expected assertion changes (FIN §3.5) |
|---|---|---|
| POS (QC4 ep-frosty-lab) | `qc-pos-p1.6 p1.8 p1.9b p1.10 p1.11 p1.12 p1.13 p2.1 p2.9 p2.9b p2.13 p2.14 p3.4 p3.5 p3.6 p4.3 p5.1` `qc-hf-tx` `qc-hf-o23` `visual-pos` (+ `qc-crm-buttons` with the CRM seed) | gift card on legacy POS = GIFT_CARD payment row · REST giftcards.use has VAT · wallet.apply + card on SHARK POS bill refused · MEMBER-module bills accept real money only · `data-fab-pad` on legacy register |
| SVC (qc-svc) | `qc-svc-h.5` + `qc-svc-d.* b.* h.7 h.8 h.9-e2e r0.6` in shadow | h.5 GL-1/2/3 POS_CHARGE = ON_BEHALF (`#RCXFER#`) · rounding not on POS_CHARGE · over-deposit refund failure = `hotel.deposit.refund_due` |
| HR (QC4) | `qc-hr-h3.4* h3.6* h3.7` (+ re-run `qc-payroll*` there) | PND1/1A only PAID runs by pay date · keyed V1 JV when no userId · posting after unlinking · payroll JV reversal only from HR · h3.6 S1.8 must still pass with the 4 new inventory rows |
| secretary (ep-calm-flower) | `qc-sec-*` after updating `qc-sec-s3a5 s3a1-r2 real` (+ snapshots `s1.2 s1.10`) | calendar/links.ts SF9 · AI financial_summary by rights/branch |
| TRIPS | trips deposit/ticket posting suites in the trips tree after merging main + this release | deposit/invoice posting (REVIEW3) |

## 5. Final state
- Clean reseed after all runs (07:21Z · seed rc=0 + seed-member rc=0 · tenantId `cmxr875210000mhkz23nggb2w` · accounting systemId `cmxr8753t0004mhkzd2djw4dz` → http://127.0.0.1:3216/app/sys/cmxr8753t0004mhkzd2djw4dz/account · `scripts/acc-v2-expected.json` not committed) · ledger guard mode `qc` · 3216 active on **q0t32ShD-biLLyaRRnVTb** (normal start script) · no `.next/cache` · temporary worktree `/root/projects/shark-acc-relbase` (origin/main, own `node_modules` + client) **removed** + `git worktree prune` · no Neon branch created · seed-rewritten oracle files not committed.

## 6. Go / no-go
**Recommendation: GO for the accounting side, conditional on the lanes' own runs — i.e. "no-go until §4 is done" for the cross-lane part.**
- For: merge with main is clean (1 mobile-only commit, no migration); typecheck/build green; every audit 1214 suite + guard/permissions/security/fitness green on the merged build; every lane suite that can legally run on this DB is green or fails identically on `origin/main`/environment; the only real regression found (HR inventory parity) is fixed; shadow window shows no app-side writes to posted ledger rows.
- Against / still open: the POS, SVC, HR (h3.*), secretary and trips suites — where most of FIN §3.5's expected behaviour changes live — have **not** run against this code; production order of FIN §3.3 still applies (44 migrations in one deploy before the code switch, quiet window for 0115/0116, `rerun-perm-splits.sql` right after the switch, scripts 01–03 + orphan payroll JV check not yet run on prod). Production deploy is the controller's step with the owner's explicit order.

## 7. Verified by running vs inferred
- **Ran:** fetch/merge, migrate status, no-cache typecheck, build, 3216 restart, reseeds, the sanity batch, all lane-table suites marked with counts, the 5 lock-proof runs, `prisma migrate diff`, c2.7 + m1.11 from an origin/main worktree, the m3.10 `QC_OTP_PREVIEW=1` positive control, shadow report.
- **Inferred (not run):** LekaaFab clearance analysis (code reading, no device) · that `qc-hr-h3.6` S1.8 accepts the new rows (static reading) · all §4 suites and their expected changes · the c2.7 F1.2a explanation (timing of the sweep; red on main once, green once) · anything about production.
