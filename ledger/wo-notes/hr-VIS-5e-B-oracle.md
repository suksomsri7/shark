# HR VIS-5e — lane B oracle notes (payroll · documents · reports) · 20 Nov 2026

Tree `/root/projects/shark-hr-b` · branch `wip/hr-vis-5e-b` from local `session/hr` e2831c861 (= BASE, merge-base) · ticket base TB 747095210.
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-vis-5e.mts` (lane-B ids `B-*`).
Red output: `hr-VIS-5e-B-red.txt`. No DB query: `qc4Env` is called once only to load the QC env, so `payroll-run-ui.tsx` can be imported (it validates `SESSION_SECRET` on import). C0-Z1 (residue + outbound) stays green.

## 0. Files changed (oracle-only)
| file | hunks | what |
|---|---|---|
| `scripts/qc-hr-vis-5e.mts` | 3 | import `v5eBRun` (own line after the h4.3-lib import) · 18 registry rows under the "lane B — TODO" comment · one call line after the lane-B TODO comment block. +4.3 KB → 45.7 KB (room left for A and C). |
| `scripts/qc-hr-vis-5e-lib.mts` | 2 | **(1) one marked line right after `VIS5E_ALLOW`: `hr/payroll/page.tsx` moves from lane A to lane B** (A's page pattern excludes it, B's file list gets it) — **keep this line on merge**. (2) appended block "lane B helpers" — every export prefixed `v5eB`/`V5EB` (+ aliased imports `jsonOfB`, `stripB`, `fileAtB`, `qc4EnvB`, `createRequireB`), so a union with lanes A/C appends cannot collide. |
| `scripts/qc-hr-priv-2.mts` | 2 | C5 ORACLE-EDIT (ruled): S2 `note` = `v5eBNoteOk(payroll-ui) && v5eBNoteOk(payroll-run-ui)` — the constant, or a lane-B key whose th value IS `PAY_SCOPE_EXCLUDED_TEXT` (en non-empty, no Thai, keeps `{n}`) and the file calls it. |
| `scripts/qc-hr-vis-5a.mts` | 2 | C5 consequence: K4 `excludedOnNote` also accepts the key call within 300 chars after `data-testid="hr-run2-excluded"` (`v5eBNoteNear`). Without it K4 turns red the moment L11 is done. |
Every hunk carries `HR VIS-5e … ◂` (own oracles) or `ORACLE-EDIT (HR VIS-5e · B oracle) 20 Nov … ◂` (priv-2, vis-5a — both in `VIS5E_ORACLE_EDITS`).

## 1. Contract for the builder (what the checks expect)
- **Pure helpers exported from `payroll-run-ui.tsx`** (no new src file):
  - `run2WorkedDays(days: ReadonlyMap<string, number> | null, employeeId: string): number | null` → `null` (UI "—") when `days` is null, the id is missing, or its count is 0; else the count. Table cell (`:336`) and drawer (`:405`) use it; no `days.get(…) ?? 0` into `t("days")`. `pay-run-view.ts` stays frozen.
  - `run2ReviewSplit(review: readonly { code: string }[]): { fix: number; warn: number }` — warn = `WORKED_ON_LEAVE UNPLANNED HOLIDAY_LEAVE RECEIVABLE RECEIVABLE_ATT YTD_OPENING`; every other code (today `PENDING_LEAVE`, `YTD_REBUILD`; any new one) = fix. Basis: approval refuses PENDING_LEAVE (WE_BLOCKING → WORK_ENTRIES gate) and YTD_REBUILD (digest → INPUTS_CHANGED); the others are WE_INFO / receivable notes / "เตือนเท่านั้น".
  - `run2DraftTexts(t, split): { banner: string; step: string }` with `t` = the `hr.run2` translator. th banner contains «ต้องแก้ N» and/or «เตือน M»; a part with 0 is not shown; nothing → contains «พร้อมอนุมัติ» and no digit; warn-only never says «ต้องแก้» or «ก่อนอนุมัติ»; en no Thai, shows the non-zero numbers. `step` shows only the fix count ("" or digit-free when 0). Banner (`:262`) and stepper (`:281`) use them — the old `t("banner_DRAFT"|"stepReviewSub", { n: reviewN })` calls go.
- **B3:** payroll page `pay` → `run2Back(…, r.ok ? "paid" …)`, `reverse` → `"reversed"`; `r2Ok` lists created done approved synced paid reversed; new keys `hr.run2.paid` th «บันทึกว่าจ่ายแล้ว», `hr.run2.reversed` th «กลับรายการแล้ว» (brief wording); RUN2_MSG keeps no such key.
- **L11:** a new lane-B key (e.g. `hr.run2.excluded`) with th = `PAY_SCOPE_EXCLUDED_TEXT` byte for byte, used by `payroll-run-ui.tsx:192` and `payroll-ui.tsx:390` (both files); `reports.ts` keeps the constant for the CSV.
- **D11 pins** (Hr*Field from `./date-fields` / `../date-fields`, same `name`, test id moved to `testId`): PayAdjustForm `periodKey` (Month) · RunRowActions `periodKey` (Month), `payDate` (Date) · bank `beff` · opening `asof_${id}` · run `payDate` · run `paidOn` testId `hr-markpaid-date` (**the account-v2 `DateInput` at `payroll-run-ui.tsx:634` is a Thai-C.E. text field on every locale — not in the brief census, included**) · stock `consentAt` testId `hr-stock-consent-at` keeps `required` + `max` · reports `period` Month/Date testId `hr-report-period`.
- **OQ2 tax year (filings):** `ty` → `HrYearField name="ty" testId="hr-taxcert-year"`; `fp` → `HrMonthField` (PND1) / `HrYearField` (PND1A), testId `hr-filing-period`; hidden `ty` (C.E.) stays; labels must not use keys whose th says ค.ศ./ปปปป (`hr.filing.month/year/taxYear` today) → new B.E. label keys; bulk button year by locale (th B.E. · en C.E.; today `ty + 543` on both).
- **B6:** `hr-run2-flash` bordered box (`border` + `rounded…`) · `<section id="hr-run2">` gets `scroll-mt-*`.
- **Y1:** payroll page `<ModuleTabs … wrap />` (lane B now owns the page).
- **Language:** no Thai literal left in lane-B files except `V5EB_TH_KEEP` (after R-B2: only the filings deptName default «สำนักงานใหญ่»); every literal removed must reappear as a th value under `hr.*` character for character (`${x}` ↔ `{x}`); new keys only under run2 payview payadj stock we attpay bank filing ytd report.
- **Hunks:** every lane-B hunk adds a line with `HR VIS-5e · B … ◂`; a hunk inside a VIS-5d card (PayrollEngineCard · WorkSettingsCard · AttendancePayPolicyCard · BankSettingsCard · FilingSettingsCard) must also name its VIS-5d review item (`VIS-5d r3 V5` …) and vis-5d must stay 28/28.

## 2. Item → check
| item | check | note |
|---|---|---|
| L7 legacy payroll views Thai | B-L1 · B-L3 · B-L4 | + walker EN-THAI |
| L10 dates (lane files) | B-L2 · B-D1 | + walker ISO-LABEL |
| L11 / C5 | B-L5 + priv-2 S2 + vis-5a K4 edits | walker LIMITED-NOTE (selector-based, unaffected) |
| D1 stock period/status/signed | B-D1 (stock 168 222 227 252) | |
| D2 old-run dialog titles | B-D1 (RunRowActions 60 70 81) | + V |
| D3 hours view | B-D1 (we 38 161) | |
| D4 bank file line + file times | B-D1 (bank 117 · bkkTime 311) | |
| D5 filings period/tile/file list | B-D1 (filings 163 197 287 290) · B-D4 | |
| D6 opening as-of | B-D1 (opening 95) | |
| D7 deduction days | B-D1 (attpay 156 201) | |
| (found) payslip opening as-of | B-D1 (payslip 231) | not in brief list |
| D8 slip chip name / review count | — | V (investigate first; formula untouched) |
| D9 report dates in tables | — | walker ISO-LABEL; CSV bytes = h3.9 + B-S1 (reports.ts, reports-rules.ts frozen) |
| D10 minutes "3374" | — | V |
| D11 swap in lane files | B-D3 · B-D4 | + walker NATIVE-PICKER + builder presses |
| Y1 payroll page wrap | B-W1 | |
| Y2 report chips · Y12 Y13 Y15–Y20 | — | walker FIT-CLIP/HSCROLL · V; Y13 also vis-5a (b) |
| Y14 / OQ5 | B-V1 | |
| Y18 / OQ1 money «฿x.00» | B-M1 (control) | + V |
| B1 stock take disabled | — | walker DISABLED-NO-REASON |
| B3 | B-V2 | |
| B4 · B5 · OQ9 | B-V3 | |
| B6 | B-V4 | + V |
| B7 (lane files) | B-T44 | + walker TAP-44 (primary at 390 = FAIL) |
| B9 YTD hint for limited payroll viewer | — | V + vis-5a Y1 (walk) |
| O14–O17 | — | V (O14/O17 need investigation / controller ruling first) |
| VIS-5d r1 N5 (read-only engine + deduction-rule cards without reason line, M/MB) | — | V/walker (inside cards; marker must name "VIS-5d r1 N5") |
| VIS-5d r3 V5 · r2 X1(b) · r1 §8.8 (filing address/select cut, bank chip wraps, cut select values 1024/1536) | — | walker FIT-CLIP 1024/1280/1536 + V |
| VIS-5d r1 §8.4 one card style (engine, bank, filings, work-minutes, deduction cards) | — | V |
| scope / marking / companions | B-S1 (control) | |
| test ids ↔ inventory | B-I1 (control) | |
| controls | B-N1 | synthetic + reference-good/bad implementations |

## 3. Rulings asked (answered — see "Rulings 20 Nov" at the end; that section wins)
- **R-B1 (OQ9 classification):** warn = WORKED_ON_LEAVE UNPLANNED HOLIDAY_LEAVE RECEIVABLE RECEIVABLE_ATT YTD_OPENING; fix = PENDING_LEAVE YTD_REBUILD + any unknown code; zero parts hidden; stepper counts fixes only. NEGATIVE_NET is a row flag (approval refuses it) and is NOT a review item today — default: not counted in the banner (unchanged). Confirm or change the lists.
- **R-B2 (source-frozen Thai):** three older suites read Thai literals from lane-B SOURCE: `qc-hf-hr-privacy` OT-7 (`PayAdjustForm` «กรอกทีละ 0.25 ชม.»), `qc-hr-h0.1` S7.1 (`RunRowActions` triggerLabel «ดึงข้อมูลใหม่», «ลบร่าง», dialog «ยืนยันคำนวณใหม่»), `qc-hr-h0.2` (`payroll-ui`+`RunRowActions` include «ยังไม่คิดตามสัดส่วน» — `PARTIAL_MONTH_TEXT`). Default in this oracle: they stay Thai (named exceptions `V5EB_TH_KEEP`), so those strings remain Thai on en pages. Alternative: ORACLE-EDIT those three checks to accept "a key whose th = the literal" (same shape as C5) and drop them from `V5EB_TH_KEEP`. `filings/ui.tsx:454` «สำนักงานใหญ่» is a submitted default VALUE → exception kept either way.
- **R-B3:** helper names/signatures in §1 (exported from `payroll-run-ui.tsx`).
- **R-B4:** vis-5a K4 edited together with priv-2 S2 (C5 covers priv-2 only by name).
- **R-B5:** `paidOn` DateInput (account-v2) and the filings `fp` text field (PND1 month / PND1A year) are in D11/OQ2 scope here although the brief's census lists only native inputs. Not checked (default: leave): `ClaimGiveBack` `periodKey` text field (pattern YYYY-MM) and reports-ui year (`type="number"`, C.E.).
- **R-B6:** B-L3 is strict: a Thai literal deleted from a lane-B file with no identical th value under `hr.*` is RED (that is how rewording is caught). A builder who removes a text on purpose (dead/duplicate) asks for an ORACLE-EDIT with the line.
- **R-B7:** hunks inside VIS-5d cards only for the VIS-5d hand-over items, marker names the item.

## 4. Walker / visual list (not faked as statics)
EN-THAI on every lane-B state (11a 11b 11v-* 13a–c) · ISO-LABEL incl. report tables (D9) and the engine card in-force dates (`${x.from} – ${x.to}`) · NATIVE-PICKER + real picker presses (month fallback forced) for all §1 D11 fields + `ty`/`fp` round-trip (th shows 2568, URL/submit carries 2025) · FIT-CLIP/HSCROLL at 1024/1280/1366/1536: Y12 tiles, Y15 drawer, Y17 big amounts, Y19 widths, Y2 report chips, VIS-5d V5/X1(b)/§8.8 · Y13 390 height ≤ 3000 · Y16 reason under «ต้องตรวจ» with drawer open · Y18/OQ1 table money · Y20 en drawer title · D8 slip chips · D10 minutes as h/m · B1 `hr-stock-take` · B6 flash visible under the top bar · B9 PB view · O14–O17 · VIS-5d N5 reason lines (M/MB) and §8.4 card style · TAP-44 at 390 for every lane-B button · LIMITED-NOTE of PB (en text now from the key).

## 5. Base status (forced, this branch)
See `hr-VIS-5e-B-red.txt`. Lane B: RED 12 for the right reason — B-L1 (132 Thai literals; 6 named exceptions), B-L2 (th-TH in payroll-ui/payroll-run-ui + DateInput), B-L5 (constant on screen, no key), B-D1 (20 ISO sites), B-D3 (6 native + DateInput, 10 pins missing), B-D4 (ty/fp text inputs, ค.ศ. keys, `ty + 543`), B-V1/B-V3 (exports absent), B-V2 (pay/reverse → done, keys absent), B-V4, B-W1, B-T44 (10 controls < 44 px). GREEN as registered: B-S1, B-L3, B-L4, B-M1, B-I1, B-N1. C0 and X sections unchanged and green; C0-Z1 green.
Live controls and suite results: §6.

## 6. Controls + suites
**Pure controls (every run, B-N1):** literal scanner (string / template / JSX run, comment + ฿ ignored) · message normaliser (moved vs reworded) · ISO scanner (raw ICU value, JSX child, bkkTime, title flagged; periodLabel(), `key=`, `${…}` in href not flagged) · 44 px scanner · native/DateInput scanner · field pin · lane-B marker (B / no lane / A) · translator-key scanner (scope + shadowed param + namespace object + .rich) · money regex · reference-good `run2ReviewSplit`/`run2DraftTexts`/`run2WorkedDays` pass the judges; reference-bad (all-fix split · old «ต้องตรวจ N รายการก่อนอนุมัติ» texts · `?? 0` days) fail.

**Live controls** — a scratch `git worktree` of HEAD under /tmp (the oracle edits copied in, node_modules symlinked, suites run there with the lane wrapper; removed afterwards). Editing src in the lane tree itself was refused by the session's permission guard, so no live edit touched `/root/projects/shark-hr-b/src`.
| state (scratch tree) | vis-5e lane B | priv-2 | vis-5a |
|---|---|---|---|
| P: page `wrap` + pay→paid / reverse→reversed + r2Ok + `hr.run2.paid/reversed/excluded` (th = constant) + run-ui note via `t("excluded")` + flash box + scroll-mt, all hunks `HR VIS-5e · B ◂` | B-W1 B-V2 B-V4 GREEN · B-L5 RED `run=excluded ui=null constantOnScreen=payroll-ui` (payroll-ui not converted — correct) · B-S1 C0-S1 C0-S5 B-L3 green · 40/49 | 47/47 (S2 green via the key — without the edit S2 would see no constant use in run-ui) | 42/42 (K4 green via `v5eBNoteNear`) |
| Na: same, th `excluded` one word different | B-L5 RED `run=null` | **46/47 S2 RED** `note` | **39/42 K4 RED** (`excludedOnNote=false`) + R5/R6 RED (rendered note) |
| Nb: unmarked line in run-ui · page hunk marked `HR VIS-5e · A` · new `data-testid="hr-run2-qcnew"` without inventory row | **B-S1 RED** `run-ui@29:unmarked · page@168:unmarked` · **C0-S1 RED** (vis5eOk: unmarked / cross-lane) · **B-I1 RED** `new=hr-run2-qcnew` | — | — |
| Nc: marked `HR VIS-5e · B ◂` line inside PayrollEngineCard | **B-S1 RED** `run-ui@642:card` | — | — |
| Nd: same line naming `VIS-5d r1 N5` | B-S1 GREEN | — | — |
| Ne: ClaimGiveBack «งวดที่คืน» replaced, no message with that th | **B-L3 RED** `lost=ClaimGiveBack«งวดที่คืน»` | — | — |
| Nf: + `hr.run2.giveBackPeriod` th «งวดที่คืน» / en | B-L3 GREEN | — | — |
Found by Na and fixed: `v5eBNoteOk` first accepted the constant's kept `import` line (as the old S2 regex did); it now needs a use outside the import.

**Suites on the final oracle (lane tree, forced, `iso.sh qc-hr.sh with-gate-lock.sh`):** vis-5e 37/49 exit 1 (= the 12 lane-B reds above; C0 + X 31/31 green, C0-Z1 green) · unforced the same 37/49 (C0 marker present → not skipped) · priv-2 47/47 · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · fitness 54/54 env + no env · fitness-hr 9/9 env + no env · typecheck exit 0, 0 errors (one earlier run: 1 error in my own lib, `AnyBB` typo, fixed — type-only; vis-5e re-run unchanged).
Not run: priv-3 (its S4 knows only its own marker — the known lane red class for oracle edits), picker suites (no src change), walker (no server in this step).
Sizes: qc-hr-vis-5e.mts 45.7 KB · qc-hr-vis-5e-lib.mts ≈ 44 KB.

## Rulings 20 Nov (controller · binding · applied in this oracle)
- **R-B1 ACCEPTED with a condition.** The fix/warn split must mirror the real approve gate: a code is **fix** iff the existing approve action/service (`approveRunV2Action` → `payroll.ts approveRunV2` + `workEntriesApproveCheckInTx` + the digest/INPUTS_CHANGED and attendance checks) refuses approval while the code is present; **warn** iff approval is allowed. Unknown code = fix. Zero parts hidden; the stepper counts fixes only.
  - **Builder, first step (before any UI work):** verify every code of `V5EB_WARN` (WORKED_ON_LEAVE · UNPLANNED · HOLIDAY_LEAVE · RECEIVABLE · RECEIVABLE_ATT · YTD_OPENING) and `V5EB_FIX` (PENDING_LEAVE · YTD_REBUILD) against the approve gate in the service code (read the code path, cite file:line per code in the build notes). If any code's class disagrees with these lists, **STOP and report** — the lists in `qc-hr-vis-5e-lib.mts` are then corrected by ORACLE-EDIT. The UI must never call something "warn" that blocks approval. (Oracle writer's reading, not a proof: PENDING_LEAVE ∈ WE_BLOCKING → WORK_ENTRIES refusal; YTD_REBUILD → rebuilt digest ≠ inputDigest → INPUTS_CHANGED; RECEIVABLE_ATT sits next to the leaver ATTENDANCE_PENDING / INPUTS_CHANGED checks (`payroll.ts` ≈2990–3000) — check it with particular care.)
- **R-B2 ORACLE-EDIT APPROVED and done.** `qc-hf-hr-privacy` OT-7, `qc-hr-h0.1` S7.1, `qc-hr-h0.2` S5.5 now accept the literal in the source OR a lane-B message key whose th value equals the BASE literal exactly (en non-empty, no Thai) and which the snippet calls — lib helpers `v5eBKeyOf` / `v5eBLitOk` / `v5eBAttrOk` (h0.1: `triggerLabel={t("…")}` with th «ดึงข้อมูลใหม่» / «ลบร่าง»; the recompute dialog with th «ยืนยันคำนวณใหม่»; h0.2: th = PARTIAL_MONTH_TEXT «ต้องตรวจ · เข้า/ออกกลางเดือน — ยังไม่คิดตามสัดส่วน»; hf: th «กรอกทีละ 0.25 ชม.»). Those three suites were added to `VIS5E_ORACLE_EDITS` (one marked line) so every older suite accepts the edits. `V5EB_TH_KEEP` now holds only «สำนักงานใหญ่» (filings deptName default — submitted data value) ⇒ B-L1 requires the five labels to move, so they become English on en pages. h0.2 S5.4 (non-viewer branch must not show the flag text) was left as is: it still keys on `flags|NEGATIVE_NET|PARTIAL_MONTH`, which a key-based branch would also contain.
- **R-B3 CONFIRMED** — `run2WorkedDays`, `run2ReviewSplit`, `run2DraftTexts` exported from `payroll-run-ui.tsx`.
- **R-B4 CONFIRMED** — vis-5a K4 edit.
- **R-B5 CONFIRMED** — `paidOn` and filings `fp` in D11/OQ2 scope (B-D3/B-D4). **Left as is (not to be changed):** `ClaimGiveBack.tsx` period text field (`name="periodKey"`, pattern YYYY-MM) · `reports-ui.tsx` year field (`type="number"`, C.E.).
- **R-B6 CONFIRMED** — strict B-L3.
- **R-B7 CONFIRMED** — in-card hunks only for VIS-5d hand-over items, marker names the item (B-S1). Compatibility: lane C's oracle writer narrowed the shared vis-5d S2 card guard on its branch (marked hunks of the file's owner accepted inside cards; date/time changes inside cards must be a listed exact swap). B-S1 is lane-B-only and stricter (names "VIS-5d …"), so both rules hold together after a union merge; no lane-B pin swaps a date/time input inside a card (all B-D3 pins are outside the VIS-5d card functions).

### R-B2 controls + re-run (20 Nov, after the rulings)
Scratch `git worktree` of HEAD under /tmp (oracle files copied in, node_modules symlinked, removed afterwards; the lane tree's src untouched).
- **P (exact):** PayAdjustForm hint, RunRowActions recompute/delete triggers + recompute confirm label, and the PARTIAL_MONTH text shown through `hr.run2` keys whose th equals the BASE literals (en English); literals removed from code → h0.1 S7.1 ✅ · h0.2 S5.5 ✅ · hf-hr-privacy OT-7 ✅ (h0.1 66/67, h0.2 58/58, hf 194/194); vis-5e B-L1 137 → 132 (the five moved).
- **N (th one character off — last char replaced):** h0.1 **S7.1 ❌** (65/67) · hf **OT-7 ❌** (193/194) · h0.2 **S5.5 ❌** (57/58) · vis-5e **B-L3 ❌** (moved literal lost).
- Found by N and fixed: h0.2 S5.5 stayed green in the first N run because the fragment «ยังไม่คิดตามสัดส่วน» also sits in a comment (`payroll-ui.tsx:382`) and the old check read raw source. `v5eBLitOk`/`v5eBAttrOk` now read code with comments stripped (on base the literal at `:68` is code, so still green); re-run N → S5.5 ❌, P → ✅.
- h0.1 **S4.2 is red on the lane tree before and after these edits** (`schema=false`: `prisma/schema/payroll.prisma` sha differs from h0.1's pinned SCHEMA_SHA since PRIV-3 r2 2fea7f599 changed the schema). Pre-existing, unrelated (no prisma file touched), for the controller.

**Suites on the final head (lane tree, forced):** vis-5e 37/49 (the same 12 lane-B reds; B-L1 now 137 because the five former exceptions count; C0 + X 31/31; C0-Z1 green) · h0.1 66/67 (S4.2 pre-existing) · h0.2 58/58 · hf-hr-privacy 194/194 · priv-2 47/47 · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · fitness 54/54 + fitness-hr 9/9 (env and no env) · typecheck exit 0, 0 errors.


## ORACLE-EDIT round 20 Nov (takeover)
Oracle writer of the takeover round · head before 2a1416b93 · no `src/` file touched. Marker of every hunk: `HR VIS-5e · B ◂` / `HR VIS-5e ◂ shared (takeover)` (own oracle files) or `ORACLE-EDIT (HR VIS-5e · takeover round 20 Nov) … ◂` (older suites).
Files: `qc-hr-vis-5e.mts` · `qc-hr-vis-5e-lib.mts` · `qc-hr-h0.1.mts` · `qc-hr-priv-2.mts` · `qc-hr-vis-5a.mts` · `qc-hr-preprod-1.mts` · `qc-hr-h3.6.mts` · `qc-hr-h3.9.mts` · `qc-hr-h1.1.mts` · `qc-hr-preprod-1b.mts`.

| # | request | verdict | what changed | negative control |
|---|---|---|---|---|
| 1 | B-L3 accept JSX white space (attLine · stockSrc · strandedLine) | **ACCEPTED** — verified on the BASE JSX (payroll-ui.tsx): React drops a text made only of white space with a line break and `{" "}` IS a space, so the three th values equal what the base rendered, character for character | `v5eBLiterals` gives every JSX run a second form `rt` = the run as React renders it (`v5eBJsxText`: line-break-only text dropped · lines trimmed · `{" "}`/string expression = its text). B-L3: a removed literal is "lost" only when neither its old form nor `rt` is a th value under `hr.*`. B-L1 (literal scan) unchanged | B-N1 `jsxWs`: three synthetic runs shaped like the three cases → `rt` = the th value; a th value with one extra space (`{c} {d}`) or a missing separator ≠ `rt` (refused) |
| 2 | h0.1 S7.7 accept the key shape of triggerLabel | **ACCEPTED** — same shape as the ruled R-B2 edit of S7.1 | `/triggerLabel="อนุมัติ"/` → `v5eBAttrOk(apD, "triggerLabel", "อนุมัติ")` (literal attribute OR `triggerLabel={x("leaf")}` of a lane-B key whose th value is exactly «อนุมัติ», en non-empty without Thai) | B-N1 `attr`: literal ok · key call when no lane-B th value equals the literal → refused · bare variable → refused (the helper's live off-by-one control is in "R-B2 controls" above) |
| 3 | priv-2 + vis-5a: wrap rendered nodes in `NextIntlClientProvider` | **ACCEPTED** — reproduced: C1–C3/D6 (priv-2) and W1 W2 K1 R0 R2 Y1 B1 (vis-5a) were `THROW Error:` from the C0 fields. **Also needed (found by running): qc-hr-h1.1 S10.6 and qc-hr-preprod-1b V5.5 / V7.2** (they render PayrollSection with their own renderToStaticMarkup) | shared helper `vis5eIntlWrap(node, locale)` (lib, shared block): real `NextIntlClientProvider` + the real message file of the locale; a missing key prints `‹MISSING:ns.key›`. The four suites wrap the node inside their `renderHtml`/`html` (2 lines each; vis-5a passes `LOC.cur`, the others "th"). Nothing else about the renders changed | vis-5e **X-N10**: a next-intl client probe THROWS without the wrap and renders inside it (th · en) with the missing key visible |
| 4 | vis-5a S1 · preprod-1 PP1-ST2 · h3.6 S1.6 · h3.9 S1.5 accept vis5eOk for lane-B files (+ `qc-hf-hr-privacy.mts` of R-B2) | **ACCEPTED, narrow** — verified: the red lists were exactly bank-files/ui + filings/ui (vis-5a) · attendance-pay-ui + reports-ui (preprod-1) · payroll-ui + bank-files/ui + qc-hf-hr-privacy (h3.6, h3.9) | shared helper `vis5eFrozen("<suite> <check>", f, BASE)`: the file must be NAMED for that check in `VIS5E_FROZEN_SRC` (lib, shared block) AND pass `vis5eOk` (own lane's marker on every hunk / ORACLE-EDIT marker). One call added to each check's filter. preprod-1, preprod-1b, h3.6, h3.9, h2.2, h1.1 joined `VIS5E_ORACLE_EDITS` (shared block); X-N8's "not listed" sample moved from h3.6 to h1.2 | X-N10: unlisted file / judge refuses / unknown check → false · every listed file is a lane file or a listed oracle edit. On the real lane diff: `payroll-ui.tsx` (marked but not named for PP1-ST2) → false · `labor-ui.tsx`, `payroll.ts`, `qc-hr-lib.mts` → false · named + marked → true |
| 5 | h0.1 S4.2 red on the base (stale pin of payroll.prisma) | **RE-PINNED with proof** | `SCHEMA_SHA` 2c5cb6c9… → **42f5f26a59dcde568cd626c2cc679c6329adeab3688d901dceda4a264fd12260**. Proof: sha256 of `prisma/schema/payroll.prisma` at `2fea7f599^` = 2c5cb6c9… (the old pin) · 2fea7f599 (PRIV-3 r2) is the last commit touching the file · `git diff 2fea7f599^ HEAD -- prisma/schema/payroll.prisma` = ONE hunk in model HrSalaryProfile: `@@unique([systemId, employeeId])` → `@@unique([tenantId, systemId, employeeId])` + one comment line (R10) | the old pin is the control (S4.2 red before, with `schema=false` only) |
| 6 | NEW owner ruling **O17** + controller scope ruling (20 Nov, 2nd): ALL THREE deduction-type cells negative | **check B-O17 — RED now, for the right reason only** | render of `HrReportsSection` (vis-5-lib `renderTree`, synthetic DTO, no DB) for `payroll-month` and `payroll-year`: the **SSO (employee) · deductions · withholding tax** cells of a row and of the totals row must read «-฿750.00» «-฿500.00» «-฿100.00» (ASCII or U+2212 minus) · a `0.00` value of any of the three stays «฿0.00» · a hidden (blank) money cell stays blank · gross / net / SSO (employer) unchanged · control: `tax-month` keeps «฿750.00» (and «฿100.00» for wht when that report has the column) · control: `reportTable` + `reportBytes(CSV)` of the same DTO still carry 750.00 · 500.00 · 100.00 unsigned (reports.ts / reports-rules.ts also frozen by B-S1) | B-N1 `sso` (15 refused cases): today's all-positive render · **only SSO negative (the first reading)** · each of the three left positive in the row · each left positive in the totals · minus on zero · minus on a hidden cell · employer / gross flipped · tax report flipped (sso · wht) → each refused; the reference-good cells pass |
| 7 | (found) vis-5a **Y1** fixture control vs brief item B9 | **ORACLE-EDIT made** — once the renders work, Y1 was red for payU1 only: its control looked for the full `rv_YTD_OPENING` text, but brief B9 makes a viewer WITHOUT the ytd view read the short `rs_YTD_OPENING` + "ask the owner" (builder did exactly that, `payroll-run-ui.tsx` rvText) | the fixture control accepts the short line only for the viewer without the ytd view (`want = false`); the assertion (no link to `?view=ytd` for that viewer; owner / all-branch link → ytd card) is unchanged | in-check predicate control: short line alone refused for a viewer with the ytd view · unrelated text refused · full text accepted |

**B-O17 for the builder (lane B, `reports-ui.tsx` only — reports.ts / reports-rules.ts / the export route stay frozen):** in the screen formatter negate the `ssoEmployee`, `deduct` and `wht` cells of `payroll-month` and `payroll-year` (rows and totals) when the value is a non-zero amount; leave "" and "0.00" as they are; do not touch `ssoEmployer`, `gross`, `add`, `net`, other reports, the DTO or the CSV/XLSX. **Scope = controller ruling (20 Nov, 2nd): all three, no SSO-negative next to positive deductions.** Evidence that the pay-run page shows all three negative (`src/lib/modules/hr/payroll-run-ui.tsx`): totals tiles `["deduct", -totals.deductSatang]` :135 · `["ssoEe", -totals.ssoEmployeeSatang]` :136 · `["wht", -totals.whtSatang]` :138 (employer `["ssoEr", totals.ssoEmployerSatang]` :137, net :132, gross :133 stay positive) · rows `cellsOf` :142 `deduct: -r.deductSatang, sso: -r.ssoEmployeeSatang, wht: -r.whtSatang` · printed by `baht(c.deduct)` :371 · `baht(c.sso)` :374 · `baht(c.wht)` :375 (rows) and `baht(tileOf.deduct)` :396 · `baht(tileOf.ssoEe)` :397 · `baht(tileOf.wht)` :398 (totals row) · `baht` :30 prints «−» (U+2212) only when the value is < 0, so zero is unsigned there too. Remaining scope reading by the oracle writer: "payroll report" = payroll-month + payroll-year — `tax-month` stays positive (pinned control, confirmed by the ruling). The `add` (additions) cell is not judged. First version of this check (SSO only) is superseded.

### Suites (forced, lane wrapper)
| suite | before (2a1416b93) | after |
|---|---|---|
| qc-hr-vis-5e | 48/49 (B-L3) | **50/51** — only **B-O17** (new, red by design; after scope ruling 2 its 12 findings are exactly row + totals of the three cells on both reports — zero / blank / employer / gross / net / tax-month / CSV parts pass) · B-L3 ✅ · B-N1 ✅ · X-N10 ✅ · unforced the same 50/51 (before ruling 2) |
| qc-hr-h0.1 | 65/67 (S4.2 · S7.7) | **67/67** |
| qc-hr-priv-2 | 43/47 (C1 C2 C3 D6) | **47/47** |
| qc-hr-vis-5a | 34/42 (S1 W1 W2 K1 R0 R2 Y1 B1) | **42/42** |
| qc-hr-preprod-1 | 56/57 (PP1-ST2) | **57/57** |
| qc-hr-h3.6 | 61/62 (S1.6) | **62/62** |
| qc-hr-h3.9 | 59/60 (S1.5) | **60/60** |
| qc-hr-h1.1 | 80/81 (S10.6 THROW) | **81/81** |
| qc-hr-preprod-1b | 23/25 (V5.5 THROW · V7.2) | **25/25** |
| vis-5b · vis-5c · vis-5d · h0.2 · hf-hr-privacy · h4.3 · leave-3 | — | 34/34 · 43/43 · 28/28 · 58/58 · 194/194 · 45/45 · 53/53 |
| qc-hr-priv-3 | 27/28 (S4) | 27/28 (S4 — normal on a lane) |
| fitness · fitness-hr (env + no env) | — | 54/54 · 9/9 both modes |
No DB residue (suite residue checks green · C0-Z1 green); no server / walk seed started. Not run by me: typecheck (not allowed in this step — the edited `.mts` files were only executed by tsx), picker suites other than the ones above, h0.5, qc-nav-functions.

### Reds left on lane B and who owns them
| red | owner |
|---|---|
| vis-5e **B-O17** | **builder** (first thing) |
| priv-3 **S4** | later re-gold / merge round (controller) |
| h0.5 S6.x (backfill child goes through `qc4.sh`, fixtures are in the lane DB) · qc-nav-functions S5 (HOTEL/BOOKING) — not re-run here, reported by the builder | known debt |

### Merge (union) notes — lanes B and C
- **Shared block in `qc-hr-vis-5e-lib.mts`** (between `const isMsg …` and `export type Hk`, starts `HR VIS-5e ▸ shared helpers of the ORACLE-EDIT round 20 Nov (takeover)`): byte-identical on lanes B and C → keep one copy; lane A does not carry it (take it from B or C).
- **`qc-hr-vis-5e.mts`**: registry line `X-N10`, its one evaluation line before `const tb = pinnedBase(…` and the changed `X-N8` sample line are identical on B and C. Lane B additionally has the `B-O17` registry line.
- **`qc-hr-preprod-1.mts`**: identical on B and C (one import line + the ST2 filter line).
- Only on lane B: `qc-hr-h0.1.mts` · `qc-hr-priv-2.mts` · `qc-hr-vis-5a.mts` · `qc-hr-h3.6.mts` · `qc-hr-h3.9.mts` · `qc-hr-h1.1.mts` · `qc-hr-preprod-1b.mts` → take lane B's version. Only on lane C: `qc-hr-h2.2.mts`. Only on lane A: `qc-hr-vis-5-lib.mts` · `qc-hr-vis-5b.mts` · `qc-hr-vis-5d.mts` (lane C's earlier vis-5d card-guard edit is on different lines).
- A new lane file that a frozen check must accept later = one more name in `VIS5E_FROZEN_SRC` (shared block) — change it identically wherever the block lives.
- Size: `qc-hr-vis-5e-lib.mts` is 60.6 KB on lane B alone after scope ruling 2 (just over the 60 KB guide); the union of the three lane blocks will pass the 60 KB guide of COMMON §G (controller: split the lane blocks into per-lane lib files at merge if the limit is enforced).
