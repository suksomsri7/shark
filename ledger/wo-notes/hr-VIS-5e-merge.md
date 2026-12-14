# HR VIS-5e — merge of lanes A + B + C (integrator + oracle writer) · 26 Nov 2026

Tree `/root/projects/shark-hr` · branch **`wip/hr-vis-5e-merge`** cut from `wip/hr-vis-5e-a` 33f5b4d32 · lane DB ep-nameless-sea (wrapper `iso.sh qc-hr.sh with-gate-lock.sh`).
`session/hr` 043cc9d74, `wip/hr-vis-5e-b` 18c5c3fdc, `wip/hr-vis-5e-c` d52eb93d9: not touched. No push · no production · no `.env*` · no `src/` edit beyond taking the lanes' files.

| sha | what |
|---|---|
| 82cc1cd57 | `merge --no-ff wip/hr-vis-5e-b` (clean) |
| 0a79a2f2c | `merge --no-ff wip/hr-vis-5e-c` (1 conflict, resolved as union) |
| d0e38fb3d | lib split (core + `-a/-b/-c-lib.mts`) · lane-A/B ticket-base pins |
| 514948e94 | controller ORACLE-EDITs 26 Nov (R2 · R1 · hr-att-slot · HrOtSection) |
| 1493886ed | split fix: vis-5b oracle-edit registration into the core hooks |
| this commit | these notes |

## 1. Conflicts
| file | merge | resolution |
|---|---|---|
| everything in lane B | B into A: **no conflict** (git kept the shared takeover block once — A, B, C carry it byte-identical; checked: one copy, same 46 lines as C) | — |
| `scripts/qc-hr-vis-5e-lib.mts` | C into A+B: **CONFLICT** at EOF (lane-B block and lane-C block both appended after `vis5eAccepts`; git paired a few common lines) | union = the A+B file · + lane C's `VIS5E_ALLOW.C` line (blocks + `"line"`, ruling R3) · + the lane-C block (C's lines 151–407) appended after the lane-B block |
| `src/**` | — | no src file is touched by more than one lane (checked: the only multi-lane files are the two messages files, `hr-ui-inventory.json`, and the oracle files) |

Union proofs (scripts in `scratchpad/v5e-merge/`, untracked):
- every line ADDED by any lane (vs e2831c861) in every non-ledger file is present in the merged tree; no line REMOVED by a lane survives (only structural `}` lines in the JSON) · `qc-hr-preprod-1.mts` identical diff on A/B/C (kept once) · `qc-hr-vis-5d.mts` S2 order = A line (TemplateRowsEditor) → `const n` → C card-guard line (l.163–165) · the lane-B line moving `hr/payroll/page.tsx` to lane B (l.43), lane C's `hr.line` block line (l.39), lane C's card guard, lane A's approvals entry are all in.
- messages (JSON-level, th and en): 227 changed leaf keys = A 77 · B 148 · C 2, **no key changed by two lanes**, every lane's value kept, no base key lost, nothing extra.
- inventory (JSON-level): base 696 rows · A +1 · C +1 · B 0 → 698, no base row changed or lost.
- `qc-hr-vis-5e` on the merge (before the split) **86/86** = 32 (C0 + X) + 20 A + 19 B + 15 C — matches 52 / 51 / 47 on the lanes.

## 2. Lib split (d0e38fb3d)
The merged lib was 141.7 KB. Now:
| file | bytes | content |
|---|---|---|
| `qc-hr-vis-5e-lib.mts` (core) | 25,497 | lines 1–123 unchanged (VIS5E_ALLOW … vis5eJudge + shared block) · **lane-A hooks** moved verbatim from the lane-A block because `VIS5E_ALLOW` / `VIS5E_FROZEN_SRC` / `vis5eOk` read them at import time (approvals → A, law page + TemplateRowsEditor → A, labor-ui frozen names, `A_LAW/A_TRE/A_LABOR`, `aCode`, `A_MARK` (gained `export`), `aLawPageOk`, `VIS5E_NARROW`, `aHunks`) · the base tail (`hunksAt` … `vis5eAccepts`) · one `export { H, PG, TH, EN, INV, git, gitOk, LANE_TAG, isMsg, hunksAt, atBase, flatJ }` line · the three lane files pushed to `VIS5E_ALLOW.C0.fresh` + `VIS5E_OWN_ORACLES` |
| `qc-hr-vis-5e-a-lib.mts` | 50,947 | lane-A block verbatim minus the hook lines (re-imported/re-exported from core) |
| `qc-hr-vis-5e-b-lib.mts` | 45,263 | lane-B block verbatim |
| `qc-hr-vis-5e-c-lib.mts` | 34,756 | lane-C block verbatim |
| `qc-hr-vis-5e.mts` | 59,979 | (≤ 60,000 bytes) |
Why the hooks stay in core: a lane file importing core and core importing a lane file is an ESM cycle; the lane file's top-level code (`VIS5E_ALLOW.A.files.push`) would hit core's bindings before they exist (TDZ) when core is entered first. Keeping them in core gives every older suite that imports only the core exactly the lane table + narrow judge it had before.
Proof it is a pure move: a line-multiset check (every original line lands in exactly one output; the only "lost" line is `const A_MARK` → `export const A_MARK`) and **vis-5e output before vs after the split: byte-identical check list (86/86)**. Also removed by the split: three duplicate import bindings (`flat`, `jsonOf`, `importsOf` imported by both the A and C blocks — tsx tolerated it, tsc would not).
**Correction found by vis-5a S2 (1493886ed):** one more lane-A side effect, `VIS5E_ORACLE_EDITS.push("scripts/qc-hr-vis-5b.mts")`, had stayed in the lane-A file; it is now in the core hooks too (grep of all three lane files: no other top-level mutation of a core binding).
Import paths changed (one line each, already ORACLE-EDIT-marked): h0.1 · h0.2 · hf-hr-privacy · priv-2 · vis-5a → `-b-lib` (`v5eB*`) · vis-5-lib · vis-5d · vis-5b → `-a-lib` (`aSysKeep`, `aSysLineOk`, `aVis5eId`) · vis-5d → `-c-lib` (`vis5eCardHunkOk`) · vis-5e → `-b-lib` (`v5eBRun`), `-c-lib` (`laneCSection`), dynamic `-a-lib` (`aRun`).

### Base / pin logic on a branch with all lanes (and after the merge into session/hr)
Lane C already pinned its "what did lane C change" checks to `VIS5E_C_TICKET_BASE` e2831c861 (LCB). Lanes A and B read the suite BASE (= merge-base). Gate simulation `QC_VIS5_BASE=QC_VIS5A_BASE=HEAD` on the merge before the fix: **82/86 — A-S8 · A-S10 · A-S11 · A-S14 red** (diff vs HEAD is empty), and lane-B checks such as B-L3 ("a removed literal must reappear as a th value") passed only vacuously.
Fix (same as lane C): `VIS5E_A_TICKET_BASE` / `VIS5E_B_TICKET_BASE` = e2831c861 (`pinnedBase`, env `QC_VIS5E_A_BASE` / `QC_VIS5E_B_BASE`); every "what changed" check in `aRun` / `v5eBRun` reads the pin; the scope checks **A-S1** (lane-A hunks marked · no A claim outside lane A) and **B-S1** (lane-B hunks marked · in-card hunks named · companions unchanged) stay on merge-base, as does C0-S1.
Proof: plain 86/86 · gate-sim 86/86 · gate-sim with all three pins overridden to HEAD 79/86 (A-S8 A-S14 A-S10 A-S11 C-S6 C-S7 C-N1 red — the pins are what keeps them meaningful) · negative control for the B pin: a dangling commit object 180ff80b4 (= e2831c861 + one Thai JSX literal «ข้อความควบคุมคิวซี» in payroll-ui.tsx, never on a branch, no work-tree change) as `QC_VIS5E_B_BASE` under the gate sim → **85/86, B-L3 red `lost=payroll-ui.tsx«ข้อความควบคุมคิวซี»`**.

## 3. Controller ORACLE-EDITs (514948e94) — marked `ORACLE-EDIT (HR VIS-5e · controller) 26 Nov`
### a. R2 (lane B) — en «1 people» → ICU plural
`vis5eEnPluralOk(lc, key, before, after)` + `VIS5E_EN_PLURAL_KEYS` (core lib): true only for **en**, one of the 12 ruled keys (`hr.payadj.flagLine/exclTitle/runSecondary/approveDetail` · `hr.bank.tile/fileMeta` · `hr.ytd.ok_bulk/ok_bulkWarn/truncated` · `hr.run2.subline/tileNotePeople/totalsRow`), the old value contains `{n} people`, and the new value with every `{n, plural, one|=1 {# person} other {# people}}` put back to `{n} people` equals the old value (same count) — so every other placeholder and word is kept. th → always false.
Wired into: vis-5e **C0-S5** · vis-5d **I1** · vis-5-lib `msgStatics` (**vis-5b S5 / vis-5c S5**) · **`vis5eOk` messages branch** (found while looking for other freezers: leave-3 / priv-2 / vis-5a / h4.3 / C0-S1 all judge the messages files through `vis5eOk`, which refuses any change of an existing key). No other suite freezes those values (grep of the 12 key names in `scripts/qc-*`: 0 hits outside VIS-5e).
Controls: **X-N11** (pure, every run): accepted exact · `=1` · two placeholders; refused th · unlisted key · dropped placeholder · another word changed · no plural · another variable · new key · another plural form. In-memory run of the four filters on the real base/current message files (`scratchpad/v5e-merge/r2-ctl.mjs`; a scratch edit of `src/messages` was refused by the session guard): P (all 12 converted) → all four GREEN; without the edit P is red on 8 keys; N1 th changed / N2 unlisted key → red on C0-S5, I1, vis5eOk (msgStatics already exempted `hr.run2.*` before this ticket); N3 placeholder dropped / N4 word changed → red on all four. **The messages themselves were not changed** (builder).
### b. R1 (lane B) — walker matrix
`scripts/walk-hr-matrix.json` `hscrollDeclared` = one entry: `div.overflow-x-auto:has(> table[data-testid="hr-report-table"])` · states 13a-report-register / 13b-report-payroll / 13c-report-time · sizes 1024x768, 1440x900 · why (CSV columns, sticky first + pinned net column). Nothing else in the matrix. The test id is on the `<table>` (reports-ui.tsx:147) and the walker matches the scrolling wrapper (`el.matches(sel) || el.closest(sel)`, walk-hr-lib.mts:145), hence `:has(>…)`.
Control (`scratchpad/v5e-merge/r1-ctl.mjs`, real `v5eOf` in Chromium, 1440): report wrapper → WARN (declared) · same wrapper around another table → FAIL · table without id → FAIL · report table one div deeper → FAIL. Walker `--dry` errors 0 (1,709 shots) · `--selftest` 30/30.
### c. Inventory `hr-att-slot-*` (now `scripts/hr-ui-inventory.json` ≈ l.4436–4458)
Page gate read first: `src/app/app/sys/[id]/hr/attendance/page.tsx:137` `if (!reader)` → `:138` `myAttendanceMonth({ tenantId, userId: auth.user.id }, { month })` → `judge.ts:556` `employeeOfUser(tenant, user)` → the user's OWN linked employee only · `:139` 404 when not linked / other system · `:165-180` `AttendanceMonthView … people={[]} self` · `?employee=` and `?view=day` are never read in that branch (the day board `AttendanceDayView`, attendance-ui.tsx:247, renders only for roster readers). ⇒ a staff member sees only their own shift slots — not a leak.
Change: `staff` removed from `hiddenFor` (payroll · payrollSelf · kiosk · member kept), `roles` unchanged (not made a required id — slots are data-dependent), `wo` H2.5 → `VIS-5e` (vis5eOk / C0-S6 rule: a changed row carries wo VIS-5e; h2.5 S9.7 judges only its own H2.5 rows and counts a code id as registered when any row of the page has it), note with the citations. Control (`scratchpad/v5e-merge/inv-ctl.mjs`, real `invLeaks` + real rows): staff with own slots → no leak · staff seeing `hr-att-row-*` (another person's row, reader views) → **still INV-LEAK** · member / payrollSelf with slots → still INV-LEAK.
### d. HrOtSection (priv-3 S3 pin) — oracle side for the builder's date-locale change
`aOtDateOnly(baseBody, nowBody)` (lane-A lib) + priv-3 S3 `ot:` = `base sha equal || (V5E_OT_PIN ? sha16(now) === V5E_OT_PIN : aOtDateOnly(base, now) === true) && vis5eOk(BASE, ui.tsx) === true`. Accepted diff, line by line: unchanged lines, except (a) the line calling `formatThaiDate(ARG)` becomes the same line with `formatShortDate(ARG, LOC)` or `dayLabel(ARG, LOC)` — ARG byte-identical, LOC = the variable of (b) or `await getLocale()` — and (b) at most one added line `const <id> = await getLocale();` / `= useLocale();`. Plus every ui.tsx hunk marked `HR VIS-5e · A … ◂` (vis5eOk). Anything else refused. `priv-3` joined `VIS5E_ORACLE_EDITS`.
Controls: **A-N2** in vis-5e (pure): accepted formatShortDate · dayLabel · inline `await getLocale()`; refused unchanged · ARG changed · other helper · no locale arg · extra line · other line changed · line removed · two locale lines · foreign locale expression. On the REAL body (in memory): the realistic fix (`formatShortDate(new Date(\`${x.date}T00:00:00Z\`), locale)` + `const locale = await getLocale();` after `getTranslations("hr.ot")`) → true; locale line alone → refused. `getLocale` and `formatShortDate` are already imported in ui.tsx (l.66–67). formatShortDate("th") = formatThaiDate, so th output is unchanged.
**Re-pin procedure (controller/oracle writer, right after the builder's commit):**
1. `pnpm exec tsx scratchpad/v5e-merge/ot-pin.mjs` (text below) → prints `{ baseSha, nowSha, judge, uiMarked }`. Today: `7f944ec2e2c5df42 / 7f944ec2e2c5df42 / "unchanged" / true`.
2. Accept only `judge === true` and `uiMarked === true`, and `git diff e2831c861 HEAD -- src/lib/modules/hr/ui.tsx` limited to: the one date line inside HrOtSection, at most one locale line inside it, marker comments. Any other line in HrOtSection = finding, no pin.
3. Set `V5E_OT_PIN = "<nowSha>"` in `scripts/qc-hr-vis-5e-a-lib.mts` (one marked line) → priv-3 S3 then needs exactly that body; run priv-3 forced ×2 (only S4 red on a branch) + vis-5e (A-N2, A-S4 — A-S4 still exempts the HrOtSection body; drop that exemption in the same edit if wanted) + walker 09-leave en (EN-THAI «ธ.ค.» gone).
```js
// scratchpad/v5e-merge/ot-pin.mjs (run from the tree root; PIN_BASE overrides e2831c861)
const R = process.cwd() + "/scripts/";
const { aOtDateOnly } = await import(R + "qc-hr-vis-5e-a-lib.mts"), { bodyOf } = await import(R + "qc-hr-priv-2-lib.mts"), { stripComments, rd } = await import(R + "qc-hr-lib.mts"), { sha16 } = await import(R + "qc-hr-priv-3-lib.mts"), { vis5eOk } = await import(R + "qc-hr-vis-5e-lib.mts");
const { execFileSync } = await import("node:child_process"); const F = "src/lib/modules/hr/ui.tsx", PIN = process.env.PIN_BASE || "e2831c8610c29c6088ca65b2190d498ac537fc32";
const now = bodyOf(stripComments(rd(F)), "HrOtSection"), was = bodyOf(stripComments(execFileSync("git", ["show", `${PIN}:${F}`]).toString()), "HrOtSection");
console.log(JSON.stringify({ baseSha: sha16(was), nowSha: sha16(now), judge: aOtDateOnly(was, now), uiMarked: vis5eOk(PIN, F) }));
```
Note: after the merge into session/hr, priv-3 BASE (merge-base) = HEAD, so S3's base-equality half is trivially true there; the pin in step 3 is what keeps the body frozen afterwards.

## 4. priv-3 on the merged branch
Forced, with `QC_PRIV3_P5_IDS=1 QC_PRIV3_P7_IDS=1`: **27/28, only S4** (known lane static: VIS-5e notes/files + oracle edits "not PRIV-3"). P1–P10 all green ⇒ **no golden moved, no re-gold done**. Per viewer (names + union-of-ids hash = the GOLD cell ⇒ added ∅ · removed ∅):
| check | viewer | views | ids | vs GOLD |
|---|---|---|---|---|
| P5 /hr/employees | O · M · MB · P · PB · SD | default + 4 tabs + ended | 70 · 70 · 63 · 25 · 18 · 25 | = (names + hash) |
| P7 /hr/payroll | O · M · MB · P · PB · PR | O/P 6 views · M/MB 3 · PB 4 · PR 2 | 47 · 19 · 19 · 47 · 23 · 15 | = |
| P6 /hr/leave | O M MB P PB S SR SD PR PA | — | — | = |
| P1–P3 refusals · P4 profile · P8 other pages (incl. hub with the OQ7 card) · P9 · P10 | — | — | — | = |

## 5. Suites
All forced through `iso.sh qc-hr.sh with-gate-lock.sh env QC_FORCE=1` (no `timeout` wrapper), runner `scratchpad/v5e-merge/run-suites.sh`, logs `scratchpad/v5e-merge/log/suites/` (+ `STATUS.txt`). Heads: d0e38fb3d…1493886ed (src identical on all of them).
| suite | result | exit |
|---|---|---|
| **qc-hr-vis-5e** | **88/88** (= 32 C0+X + X-N11 + A-N2 + 20 A + 19 B + 15 C) · unforced 88/88 | 0 · 0 |
| vis-5a | 42/42 (first run 41/42 **S2 `outside=qc-hr-vis-5b.mts`** — a split bug: lane A's `VIS5E_ORACLE_EDITS.push("…vis-5b.mts")` stayed in the lane-A file, so suites importing only the core did not see it; moved to the core hooks in **1493886ed**, re-run 42/42) | 0 |
| vis-5b · vis-5c · vis-5d | 34/34 · 43/43 · 28/28 | 0 |
| priv-2 · priv-3 · priv-3b | 47/47 · **27/28 (S4 only, known branch static)** · 20/20 | 0 · 1 · 0 |
| h0.1 · h0.2 · h0.3 | 67/67 · 58/58 · 37/37 | 0 |
| h1.1 · h1.2 · h1.3 | 81/81 · 73/73 · 63/63 | 0 |
| h2.2 · h2.3 · h2.4 · h2.5 · h2.6 · h2.7 · h2.9 · h2.10 · h2.11 | 60 · 79 · 68 · 79 · 56 · 94 · 58 · 57 · 70 (all green) | 0 |
| h3.1 · h3.2 · h3.3 · h3.4 · h3.5 · h3.6 · h3.7 · h3.8 · h3.9 | 58 · 64 · 51 · 85 · 53 · 62 · 68 · 78 · 60 (all green) | 0 |
| h4.1 · h4.3 · h4.4 · h4.6 · h4.8 · hf-sso | 47 · 45 · 86 · 69 · 48 · 41 (all green) | 0 |
| h0.5 | **67/71 — S6.2 S6.4 S6.5 S6.7** (known: backfill child spawned through `qc4.sh` while fixtures are in the lane DB) | 1 |
| leave-3 · preprod-1 · preprod-1b · hf-hr-privacy | 53/53 · 57/57 · 25/25 · 194/194 | 0 |
| qc-nav-functions | **10/11 — S5 HOTEL (3/17 routes) · BOOKING (2 missing)** known | 1 |
| picker rest (`pick-suites.sh … session/hr HEAD`, 55 entries) | qc-hr-attendance 31 · qc-hr 9 · bulk-ops 13 · leave-booking 14 · payroll 19 · payadjust 27 · payroll-reverse 14/14 · roster 24 · booking-hours-hr 13 · calendar 9 · approval 16 · approval-wiring 7 · approval-edit 12 · crm-c3.3 90 · crm-c0.3 88 · ai-proposals 16 · ai-tools 18 · chat-staff-perms 49 · account-cpa 107 · seed-hr-qc 34 — all green; `h3.4-ytd-lib`, `h4.2-lib`, `h4.3-lib`, `h4.5-lib` are libraries (exit 0, no checks) | 0 |
| fitness · fitness-hr (qc-hr env / `env -u DATABASE_URL -u DIRECT_URL`) | 54/54 · 54/54 · 9/9 · 9/9 | 0 |
| walker `--selftest` · `--dry` | 30 checks (15+/15−) failed [] · errors 0, 1,709 shots, 305 state cells | 0 · 0 |

**Simulated gate (HEAD == session/hr): `QC_VIS5_BASE=QC_VIS5A_BASE=<HEAD 1493886ed>`** — vis-5e 88/88 · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 (all exit 0). Pin proof + negative control: §2.
Not simulated: a real checkout of session/hr after the merge; priv-2 / h4.3 / leave-3 / priv-3 with their own base envs.

## 6. Typecheck
`env NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` at MemAvailable 18.2 GB: first run exit 2 — 25 errors, **all in my scratch copy** `scratchpad/v5e-merge/lib-before-split.mts` (tsconfig picks up scratchpad `.mts`; incidentally it shows the pre-split lib's duplicate `flat`/`jsonOf`/`importsOf` imports, TS2300); renamed to `.txt` → re-run at 26.6 GB: **exit 0, 0 errors** (covers the split libs, the oracle edits, the merged src).

## 7. Open points for the builder who comes next
- **R2 builder:** convert the 12 en values (`{n} people` → `{n, plural, one {# person} other {# people}}`, th untouched); then vis-5e (C0-S5) · vis-5d (I1) · vis-5b/5c (S5) · leave-3 · priv-2 · vis-5a · h4.3 must stay green. Any other wording change of those keys is still refused.
- **HrOtSection builder (lane A, ui.tsx):** one date line + at most one locale line, marked `HR VIS-5e · A … ◂`; then the re-pin procedure §3d.
- Walker: re-walk 13a–13c (HSCROLL-EL should drop to WARN for the report wrapper only) and 06-attendance-month as staff (INV-LEAK gone) — not run here (no build/server in this step).
- Known reds carried: priv-3 S4 (branch static) · qc-nav-functions S5 (HOTEL/BOOKING) · h0.5 S6.x (backfill child via qc4.sh). `/app` home 500 for viewers without `calendar.event.read` (owner list, pre-existing).
- Lane B finding (pre-existing, lane D/actions): per-person «บันทึก» on the opening-balance card is refused (`payroll-opening-actions.ts:62`).
- Independent visual reviewer still to do (HANDOFF-1121 §2 item 2).
