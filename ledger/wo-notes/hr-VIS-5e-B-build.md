# HR VIS-5e — lane B builder notes (payroll · documents · reports) · 20 Nov 2026

Tree `/root/projects/shark-hr-b` · branch `wip/hr-vis-5e-b` · oracle head 60ed530a7 · merge-base e2831c861 · lane DB ep-orange-dust (`qc-hr.sh`) · port 3272.
Builder commits: c6ba6a39f (first pass) · c983e3835 (client texts as props · O14 · O15 · N5) · this notes commit.

## 0. R-B1 — fix/warn codes against the real approve gate (done FIRST, before any UI work)
Approve path: `approveRunV2Action` → `payroll.ts approveRunV2` :2939–3021. Gates in order: SAME_PERSON :2965 · OWN_PAY :2967 · STALE :2972 · **WORK_ENTRIES :2974–2975** (`workEntriesApproveCheckInTx` work-entries.ts:525–534 = every person `CURRENT`; `statesOf` work-entries.ts:295 sets `REVIEW` when any stored day has a `WE_BLOCKING` code via `isBlocking` work-entries-rules.ts:429) · OT_OPEN :2976 · attendance gate :2977–2978 (`attendance-pay.ts:597–647`) · YTD_DRAFT :2979 · **digest rebuild → INPUTS_CHANGED :2980–2987** · leaver checks :2989–2998 (both keyed on `periodKey = P`) · NEGATIVE_NET :2999–3005.
Review list = `previewPayrollRunV2` payroll.ts:3224–3261.
| code | source of the review line | class by the gate | list says |
|---|---|---|---|
| PENDING_LEAVE | HrWorkDay.review (work-entries-rules.ts:173) | `WE_BLOCKING` (work-entries-rules.ts:21) → day REVIEW → WORK_ENTRIES refusal (payroll.ts:2975) | fix ✓ |
| YTD_REBUILD | draft ∧ live opening (id,rev) ≠ the one the row used (payroll.ts:3252) | opening id+rev is in the digest (payroll.ts:2731) → rebuilt digest ≠ inputDigest → INPUTS_CHANGED (payroll.ts:2987) | fix ✓ |
| WORKED_ON_LEAVE | HrWorkDay.review (work-entries-rules.ts:188,296,356) | `WE_INFO` (work-entries-rules.ts:24), also `ATT_INFO_FLAGS` (attendance-pay-rules.ts:47) → no gate | warn ✓ |
| HOLIDAY_LEAVE | HrWorkDay.review (work-entries-rules.ts:359) | `WE_INFO` + `ATT_INFO_FLAGS` → no gate | warn ✓ |
| UNPLANNED | `unplannedMin > 0` on a day (payroll.ts:3225 — the code is never stored in HrWorkDay.review: not in `WorkReview` type :25) | row flag only (payroll-run-rules.ts:378) · no gate reads unplannedMin | warn ✓ |
| RECEIVABLE | snapshot `receivable` of the row (payroll.ts:3258) | no gate reads it (final-period leaver keeps it as an employee receivable, planCarryRows :2893) | warn ✓ |
| RECEIVABLE_ATT | leaver's LATE/ABSENT deduction, PENDING/APPROVED, unbound, **periodKey > P** (payroll.ts:3241–3243, 3260) | approve gates :2991 and :2996 read `periodKey = P` only; attendance gate sums by `workPeriodKey` (attendance-pay.ts:300 rowsOf) and refuses only on SYNC/STALE/LOCK mismatches, not on the presence of a later-period row → approval allowed while the code is present | warn ✓ (looked at with care: a stale or mismatching row refuses with its own ATTENDANCE_* code, independent of this line) |
| YTD_OPENING | snapshot MISSING ∧ no live opening (payroll.ts:3253; YTD_REBUILD wins when the opening changed) | used = live = "" → digest unchanged · no gate | warn ✓ |
Verdict: every code agrees with `V5EB_WARN` / `V5EB_FIX` — no STOP. Unknown codes count as fix (`run2ReviewSplit`).

(sections 1–8 below are filled at the end of the build)

## PAUSED (20 Nov · controller stop — quota) · head before this commit c983e3835
- **R-B1 done** (table §0): all 8 codes agree with V5EB_WARN/V5EB_FIX — no STOP.
- **Done (committed c6ba6a39f + c983e3835):** L7 (all legacy literals → `hr.payadj`, client parts get texts as a plain `text` prop — no next-intl in client files) · L10 · L11 (`hr.run2.excluded`) · D1–D7 · D9 · D10 · D11 (all pins incl. paidOn, consentAt, filings fp/ty with B.E. display) · OQ2 bulk/myCert year by locale · Y1 wrap · Y2 report chips · Y12 (header wraps < lg, no "…") · Y14 `run2WorkedDays` · Y15 sticky drawer · Y20 `drawerHead` · B1 stock-take reason · B3 paid/reversed · B4/B5/OQ9 `run2ReviewSplit`/`run2DraftTexts` (+ review box open when fixes) · B6 · B7 lane buttons · B9 · D8 removed-employee names · O14 owner-without-stock message · O15 attendance block follows ?period · VIS-5d r1 N5 reason lines (engine + attpay cards).
- **Not started / not done:** O16 (`<details>` per ytd row) · O17 (controller ruling) · Y13/Y16/Y17/Y18/Y19 + VIS-5d V5/X1(b)/§8.8/§8.4 (visual, need walk) · investigation notes for D8 "ต้องตรวจ" count (legacy PARTIAL_MONTH flag count vs v2 review list — different concepts, formula untouched).
- **Last suites seen (on c983e3835, forced, lane wrapper):** vis-5e 48/49 (B-L3 only) · h0.1 65/67 (S4.2 known schema pin · S7.7 approve `triggerLabel="อนุมัติ"` literal) · h0.2 58/58 · hf-hr-privacy 194/194 · priv-2 43/47 (C1–C3, D6) · vis-5a 34/42 (S1 + W1 W2 K1 R0 R2 Y1 B1) · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-3b 20/20 · h4.3 45/45 · leave-3 53/53 · preprod-1 56/57 (PP1-ST2) · h3.2 64/64 · h3.4 85/85 · h3.5 53/53 · h3.6 61/62 (S1.6) · h3.8 78/78 · h3.9 59/60 (S1.5) · h4.6 69/69 · priv-3 27/28 (S4 known). Round 1 on c6ba6a39f: all other picker suites green except known h0.5 S6.x (wrapper) and qc-nav-functions S5 (HOTEL/BOOKING). fitness 54/54 + fitness-hr 9/9 both modes on c983e3835.
- **ORACLE-EDIT requests (none applied):** (1) B-L3: also accept JSX whitespace semantics (`{" "}` = space, newline-only JsxText dropped) — lost now: payroll-ui attLine «…ลา {leave} วัน…», stockSrc «…(ม.76/77): {consent} {ended}», strandedLine «{name} · {kind} {sign}{amount} · งวด {period} · {status}» (render identical to base). (2) h0.1 S7.7: `triggerLabel` approve via `v5eBAttrOk(apD,"triggerLabel","อนุมัติ")` (same shape as R-B2). (3) priv-2 renderHtml + vis-5a renderHtml: wrap node in `NextIntlClientProvider` (C0 Hr*Field throws "" without it — reproduced) → C1–C3/D6 and W1/W2/K1/R0/R2/Y1/B1. (4) vis-5a S1, preprod-1 PP1-ST2, h3.6 S1.6, h3.9 S1.5: accept `vis5eOk(BASE,f)` for lane-B files (h3.6/h3.9 also list `qc-hf-hr-privacy.mts` = the B-oracle R-B2 edit, red on the oracle head too).
- **Not done:** build (queued behind other sessions' gate lock ~1 h, killed by PID at stop) · serve · seed-hr-walk (never brought up) · walk · presses (script ready: `/tmp/v5eB-build/press.mts`, untracked, not run) · typecheck (not run; createTranslator/`canReadInventory` typing unverified) · vis-5e unforced + 2nd forced.
- **Next steps:** typecheck → build+serve 3272 (`/tmp/v5eB-build/build.sh`) → `seed-hr-walk` up → walker `--selftest` (was 30/30 green) + lane-B states th/en 1440/1024/390 (+11y extra sizes) into `/root/qc/hr-vis5e-B/` → press script (owner th + payroll en, forced fallback) → `seed-hr-walk --down` → finish §1–8 of these notes.
- **Left running / seeded:** nothing (no server, no walk seed; my build PIDs killed; lane DB only has suite fixtures cleaned by the suites themselves).

## RESUMED (20–21 Nov · second builder) · start head 554372ec6
- **O17 done** (6ee9799c6) `reports-ui.tsx:64-67` — `drawn()` negates `ssoEmployee` / `deduct` / `wht` at draw time on `payroll-month` + `payroll-year` (rows + totals); "" and 0.00 untouched; employer SSO / gross / net / tax-month untouched; DTO, `reports.ts`, `reports-rules.ts`, export route not touched. B-O17 green; vis-5e 51/51 forced ×2 + unforced.
- **O16 done** (8cc3dd35b) `payroll-opening-ui.tsx:86-141` — each person is a `<details>` inside the SAME single form (same hidden/visible fields, same three submit buttons; a closed fold still submits its fields, so «บันทึกทั้งหมด» behaves as before). Open by default when the list has ≤ 3 people or the row is read-only (50 ทวิ issued).
- **D8 "ต้องตรวจ" count (investigation only, formula untouched):** the history view (`payroll-ui.tsx:362-365`) counts the run's rows whose snapshot carries the legacy `PARTIAL_MONTH` flag (people who joined/left mid-month, not prorated) among the rows the viewer may see. The pay-run page counts lines of the v2 review list (`previewPayrollRunV2`: PENDING_LEAVE · YTD_REBUILD · WORKED_ON_LEAVE · UNPLANNED · HOLIDAY_LEAVE · RECEIVABLE · RECEIVABLE_ATT · YTD_OPENING — now split fix/warn). Two different lists, so "1 คน ต้องตรวจ" (one mid-month person) next to "10" (review lines) is not a counting bug.
- Build of 8cc3dd35b: rc 0 (webpack, heap 14336), BUILD_ID `QvHXljX5_I4xCXm1ev8ng`, served on 3272. `seed-hr-walk --down` (nothing to remove) → up rc 0. Walker `--selftest` 30/30.

## FINISH ROUND (26 Nov · third builder) · start head 3b3077bde · final head see §8
Start: stale `next-server` pid 1647313 (cwd = this tree, started 20 Nov) stopped by PID · `seed-hr-walk --down` residue 0 (nothing up) · `qc-hr-vis-5e` forced = **51/51** before any edit. The second builder's scratch scripts (walk/press/build) were found in its session /tmp folder and copied into `scratchpad/v5e-b/prev/` (untracked); the press script was extended (fix/warn banner flow, 390 pass, en fix banner) in `scratchpad/v5e-b/press/`.
Commits this round: 385a89c9f (Y12 header) · 98a6b0aed (filings chips) · 4473a08e1 (en plural + ytd fold gap) · 982129495 / 5b69ff131 (en plural reverted — see §2) · this notes commit. A first walk + presses ran on a 98a6b0aed build (folder kept as `/root/qc/hr-vis5e-b-final.superseded-98a6b0aed/`); everything below is from the FINAL build.

## 1. Items → files:lines → how verified → result
Pictures: `/root/qc/hr-vis5e-b-final/<state>/<viewer>-<size>-<lang>.png` (final build) · presses on the final build: `/root/qc/hr-vis5e-b-final/press/{flows-final,extra-final}/` (+ `press.jsonl`) · scripts `scratchpad/v5e-b/press/{lib,flows,extra}.mts`.
| item | files:lines (marker `HR VIS-5e · B ◂`) | verified by | result |
|---|---|---|---|
| L7 legacy views language | payroll-ui.tsx · RunRowActions.tsx · PayAdjustForm.tsx · PayAdjustRowActions.tsx · ClaimGiveBack.tsx | B-L1 B-L3 B-L4 · walker EN-THAI (only the lane-A module tabs remain) · 11v-* en pictures | ✅ |
| L10 dates | attendance-pay-ui.tsx:117,201 · payroll-ui.tsx:109 · payroll-run-ui.tsx:30 | B-L2 B-D1 · walker ISO-LABEL 0 | ✅ |
| L11 / C5 excluded note | payroll-run-ui.tsx:215 · payroll-ui.tsx:370 | B-L5 · priv-2 S2 · vis-5a K4 · picture 11d-payroll-drawer-pb («ไม่รวมพนักงานที่คุณไม่มีสิทธิ์ดูค่าจ้าง 3 คน») | ✅ |
| D1 stock period/status/signed | stock-charge-ui.tsx | B-D1 · press J (consent date shown «24 พ.ย. 2569», stored 2026-11-24) · J-stock-after.png | ✅ |
| D2 old-run dialog titles | RunRowActions.tsx:33,68 · payroll-ui.tsx:395 | B-D1 · press I / B3a («กลับรายการเงินเดือนงวด ต.ค. 2569?», en «Approve the pay run of Oct 2026?») | ✅ |
| D3 hours view | work-entries-ui.tsx:39,127,163 | B-D1 · 11v-payroll-view-hours pictures (h:mm) | ✅ |
| D4 bank file line + times | bank-files/ui.tsx:74,121,315 | B-D1 · press E · 11v-payroll-view-docs | ✅ |
| D5 filings period/tile/files | filings/ui.tsx:99,168,202,292,295 | B-D1 B-D4 · press F1–F3 · F3-taxyear-th.png | ✅ |
| D6 opening as-of | payroll-opening-ui.tsx:100 · payslip-ui.tsx:232 | B-D1 · H4 pictures | ✅ |
| D7 deduction days | attendance-pay-ui.tsx:161,207 | B-D1 · 14v-settings-rules | ✅ |
| D8 slip chip / review count | payroll-ui.tsx:118 | investigation note in RESUMED block (two different lists, formula untouched) · 11v-payroll-view-history | ✅ (note) |
| D9 report dates · D10 minutes | reports-ui.tsx:62 | walker ISO-LABEL · 13c-report-time («1 h 0 min») | ✅ |
| D11 date/month fields | PayAdjustForm.tsx:51 · RunRowActions.tsx:125 · stock-charge-ui.tsx:148 · payroll-opening-ui.tsx · payroll-run-ui.tsx (payDate, paidOn) · bank beff · filings fp/ty · reports period | B-D3 B-D4 · walker NATIVE-PICKER 0 · presses A1 B2 C1 D E F G H4 J K (native + forced fallback) | ✅ |
| OQ2 tax year B.E. shown / C.E. stored | filings/ui.tsx:27,176,314,324 | press F2/F3: th typed 2568 → URL `fp=2025` / `ty=2025`, field shows 2568, bulk «ออกหนังสือรับรองสิ้นปี 2568»; en typed 2025 → 2025 «Issue year-end certificates 2025» | ✅ |
| Y1 page wrap | page.tsx:168 | B-W1 · 11a 390 pictures | ✅ |
| Y2 report chips | reports-ui.tsx:77 | 13* pictures (chips wrap ≥ md, declared scroller < md) | ✅ |
| Y12 header / tiles at 1024 | payroll-run-ui.tsx:161,163,207,304 — **this round: header row `xl:` instead of `lg:` (385a89c9f)** | walk 1 picture showed «รอบจ่าย มิ.ย. / 2569» broken beside 3 buttons at 1024 → fixed; 11a/11y 1024 th+en final pictures: title one line, buttons below | ✅ |
| Y13 390 height ≤ 3000 | payroll-run-ui.tsx:352-358 | 11a/11y 390 pictures: 2,386–2,783 px (owner/payroll/PB, th/en) | ✅ |
| Y14 worked days «—» | payroll-run-ui.tsx:49,124,361,430 | B-V1 · drawer pictures («21 วัน», «—» for ปุ้ย) | ✅ |
| Y15 sticky drawer | payroll-run-ui.tsx:424 | 11d-* pictures | ✅ |
| Y16 reason under «ต้องตรวจ» with drawer open | payroll-run-ui.tsx status cell (reasonOf kept in both column sets) | 11d-payroll-drawer 1440 th/en, 11d-big 1280–1536 | ✅ |
| Y17 big amounts | payroll-run-ui.tsx:149,161,163,402 | seed «ใหญ่» ฿1,250,000 / net ฿889,216.96: tiles + table + drawer inside at 1024/1280/1366/1440/1536 (11y, 11d-big) | ✅ |
| Y18 drawer-open column set | — (OQ1 (ก) exception per controller) | 11d-big 1280: name/add/deduct/net/status; 1440 shows SSO column too | ⚠️ exception kept (not changed) |
| Y19 status column | payroll-run-ui.tsx:379 | 11a 1440 (one-line reasons), drawer-open 1280 reasons wrap to 2 lines (frame < 680 px) | ✅ (1280 drawer-open two-line reason accepted) |
| Y20 en drawer title | payroll-run-ui.tsx:427 (`drawerHead`) | 11d-payroll-drawer en «น้ำฝน · line sources» one line | ✅ |
| B1 stock take reason | stock-charge-ui.tsx:120,123 | walker DISABLED-NO-REASON 0 | ✅ |
| B3 paid / reversed codes | page.tsx:79,102,107 | B-V2 · press B2 `r2=paid` «Marked as paid» · B3 `r2=reversed` «กลับรายการแล้ว» | ✅ |
| B4/B5/OQ9 banner split | payroll-run-ui.tsx:54,61,122,285,304 | B-V3 · press A0/A4 «ร่าง · เตือน 11» / «Draft · 11 warnings» · A6b «ร่าง · ต้องแก้ 1 · เตือน 10» + stepper «ต้องแก้ 1» + review box open · X2 en «Draft · 3 to fix» · A1c «ร่าง · พร้อมอนุมัติ» | ✅ |
| B6 flash box | payroll-run-ui.tsx:206,242 | B-V4 · press A1b `1px solid 12px` · A6c picture (red bordered refusal under the header) | ✅ |
| B7 44 px | lane files | B-T44 · walker TAP-44 FAIL 0 (WARN only) | ✅ |
| B9 PB ytd hint | payroll-run-ui.tsx:125,464,488 | 11d-payroll-drawer-pb («ยังไม่กรอกยอดยกมา — แจ้งเจ้าของร้าน/ผู้ดูแลเงินเดือน», no ytd link) | ✅ |
| O14 / O15 | stock-charge-ui.tsx:13,80 · page.tsx:182 · payroll-ui.tsx:58,106 | 11v-payroll-view-adjust (no-stock line) · 11v-payroll-view-hours (attendance block follows ?period) | ✅ |
| O16 opening folds | payroll-opening-ui.tsx:86-141 — **this round: the closed fold lost its empty 8 px gap (flex gap → `[&>:not(summary)]:mt-2`)** | press A6a/H4 th+en: fill one fold, CLOSE it, «บันทึกทั้งหมด» → stored as-of 2026-01-28 / 2026-02-28 (closed fold still submits) · 11v-payroll-view-ytd pictures | ✅ |
| O17 deductions negative on the payroll report | reports-ui.tsx:64-66 | B-O17 · press L (month + year, th + en): row/totals «−฿875.00» · «−฿328,993.75», employer SSO positive; **CSV downloaded through the page's CSV link: HTTP 200, 0 lines with a minus**; L2 tax-month 126 cells, 0 negative · L-o17-*.png | ✅ |
| VIS-5d r1 N5 reason lines | attendance-pay-ui.tsx:89 · payroll-run-ui.tsx:689 | 14v-settings-rules / -pay manager pictures («…แก้ได้เฉพาะเจ้าของร้าน · คุณดูค่าได้อย่างเดียว») | ✅ |
| VIS-5d r3 V5 · r2 X1(b) · r1 §8.8 | filings/ui.tsx:409,425-471 · bank-files/ui.tsx | 14v-settings-pay 1024/1280/1366/1440/1536 th+en: address full row, payer name full row at 1024, bank chips one line in their pill | ✅ at ≥ 1280 · ⚠️ 1024: the filing-channel `<select>` still shows its long option cut («ยื่นด้วยสื่อบันทึกข้อมูล (1) — รหัสลงทะเบียน = เลขอ้างอิงการลง…») — a native select cannot wrap; not changed |
| VIS-5d r1 §8.4 one card style | — | 14v pictures: lane-B cards (engine · posting · bank · filings · deduction rule) share one style (rounded-2xl border p-4, plain title); the OT-request card next to the deduction card is the settings page's `SetCard` (header rule) — other owner | ✅ lane-B cards · difference across owners left |
| (found) filings «not yet tested» chips full-width | filings/ui.tsx:185,194 (98a6b0aed) | F3-taxyear-th.png: chip at its own width | ✅ |

## 2. Items NOT done + reason
- **en «1 people»** (`hr.payadj.flagLine` · `exclTitle` · `runSecondary` · `approveDetail` · `hr.bank.tile/fileMeta` · `hr.ytd.ok_bulk*` · `hr.run2.subline/tileNotePeople/totalsRow`) — seen on 11v-payroll-view-history en («1 people: Needs review …»). An ICU plural fix (4473a08e1) turned **C0-S5** (vis-5e), **vis-5d I1**, **vis-5b S5**, **vis-5c S5** red: those keys are frozen at older suites' bases ("no other message key changed"). Reverted (982129495, 5b69ff131) → ORACLE-EDIT request R2 below.
- Y18 column set unchanged (OQ1 exception) · 1024 filing-channel select value cut (native select) · report tables scroll sideways ≥ 1024 (ORACLE-EDIT R1).
- **Found, not in lane scope (pre-existing, for the controller):** on the opening-balance card the per-person «บันทึก» / «ไม่มีรายได้ก่อนใช้ระบบ» buttons (`name="one"|"zero"` + `formAction`) arrive WITHOUT their name/value → `payroll-opening-actions.ts:62` refuses with `ymsg=NO` «ไม่มีสิทธิ์ใช้งานส่วนนี้» (press H, owner th + payroll en; H2). Button/form lines are byte-identical to the base (`git show e2831c861:…payroll-opening-ui.tsx:126,129`), so not caused by O16; not reproduced on a base build. «บันทึกทั้งหมด» works (A6a, H4). Fix belongs to lane D / actions (hidden input per button or one form per person).
- Visual nits left for the independent reviewer: drawer-open «เพิ่ม» cell lists every addition code (6 short lines in narrow columns, 1366–1440); Y19 reason two lines with the drawer open at 1280; legacy bank effective date / Run-history create fields show «—» when empty (by design of C0 fields).

## 3. ORACLE-EDIT requests (none applied)
- **R1 · walker matrix `hscrollDeclared`** — add `{ "sel": "[data-testid=\"hr-report-table\"]" wrapper (`div.overflow-x-auto` around it), "states": ["13a-report-register","13b-report-payroll","13c-report-time"], "sizes": ["1024x768","1440x900"], "why": "report data grids mirror the CSV columns (register 17+ statutory columns, time report 14); first column sticky + pinned net column were built for sideways scroll (VIS-5a); 654 px frame at 1024 cannot hold them" }`. Walker FAIL HSCROLL-EL = exactly these 30 cells (13a 12 · 13b 6 at 1024 only · 13c 12).
- **R2 · C0-S5 (vis-5e) · vis-5d I1 · vis-5b S5 · vis-5c S5** — allow an en-only value change of a lane-B key when the change is `{n} people` → `{n, plural, one {# person} other {# people}}` (th untouched, placeholders kept), so «1 people» can be fixed. Keys: hr.payadj.flagLine/exclTitle/runSecondary/approveDetail · hr.bank.tile/fileMeta · hr.ytd.ok_bulk/ok_bulkWarn/truncated · hr.run2.subline/tileNotePeople/totalsRow.

## 4. Mockup / wording deviations
- No Thai wording changed this round. en: none kept (plural change reverted).
- Report payroll tables keep horizontal scroll at 1024 (R1).

## 5. Who gains / loses access
Nobody. No action, permission, route or query changed; no control added or removed (presentation/wording only). `payroll-rules.ts` byte-identical to the base; `payroll.ts`, `hr/actions.ts`, `payroll-actions.ts`, `reports.ts`, `reports-rules.ts`, prisma: no diff (`git diff e2831c861 HEAD -- …` empty).

## 6. §F self-check
No new `src/` file · every lane-B hunk marked (B-S1 green) · in-card hunks name their VIS-5d item (B-S1) and vis-5d 28/28 · no `toLocale*String("th-TH"`, no native date/time input outside `date-fields.tsx` (B-L2, B-D3) · no inline `"use server"` closures, no «Functions cannot be passed» (presses + walker) · no `.env*`, no push, no production · commits by explicit path `--no-verify` · scratch scripts under `scratchpad/` (untracked; `.mts` scratch files renamed `.txt` or importing `./lib.mjs` so the tree's `tsc` stays clean).

## 7. What was not verified
- Real WebKit/Firefox date-field fallback (forced by stubbing `HTMLInputElement.type` in Chromium) · per-person opening save on a base build (see §2) · CSV of `payroll-year` byte-compare against the base (only «no minus in any line» + HTTP 200) · XLSX export (not downloaded) · mockup-pair review (independent reviewer) · pictures opened by me: ~60 of the final + press folders (not all 393 × sizes).

## 8. Final state
- Head (code) **5b69ff131** · final BUILD_ID `Q7iNfWXieQqp3spxsrtNs` (webpack, heap 14336, served 3272) · typecheck on 5b69ff131: exit 0, 0 errors (earlier runs flagged only untracked scratch `.mts` files, fixed) · fitness 54/54 + fitness-hr 9/9, env and no env.
- **vis-5e 51/51** forced ×2 + unforced (run r5 on 5b69ff131). Logs `scratchpad/v5e-b/logs/r5/`, `r5u/`.
- Suites (forced, lane wrapper, r5 on 5b69ff131): vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-2 47/47 · priv-3 27/28 (S4 — lane red, oracle-edit/lane files; payroll-rules sha part ok) · priv-3b 20/20 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · preprod-1b 25/25 · h1.1 81/81 · picker (lean, 51 suites): all green except **h0.5 67/71** (S6.2 S6.4 S6.5 S6.7 — known backfill-wrapper red) and **qc-nav-functions S5** (known HOTEL/BOOKING); h0.1 67/67 (S4.2 green after the takeover re-pin) · h0.2 58/58 · hf-hr-privacy 194/194 · seed-hr-qc 34/34.
- Walker `--selftest` 30/30 · walk of all 27 lane-B states × viewers × th/en × 1440/1024/390 (+1280/1366/1536 for 14v-* and 11y) = **393 cells, all HTTP 200, 0 pageerror / 5xx / "Functions cannot be passed"**, into `/root/qc/hr-vis5e-b-final/`. FAIL: EN-THAI 177 (all = the HR module tabs from `hrTabsFor` — lane A's file) · HSCROLL-EL 30 (13a 12 · 13b 6 at 1024 · 13c 12 → ORACLE-EDIT R1). Everything else WARN only (TAP-44 1169 · HSCROLL-EL 129 · BLOCKED-BY-WALKER 88 · PRESS-PROBE 7).
- Presses on the final build: 57 steps, 55 ✅; the 2 ❌ = (a) flows A6b en — script order (the th pass had already refreshed the draft); the en fix banner is proven by extra X2 «Draft · 3 to fix» + stepper «3 to fix»; (b) per-person opening «save» refused `ymsg=NO` (pre-existing, §2). Owner th/en, payroll-key non-owner (payroll) th/en, forced fallback (run payDate selects · pay-adjust month · PND1 month), one pass at 390 (draft page + pay-adjust submit, scrollWidth 390).
- `seed-hr-walk --down` → base rows changed by the presses → `seed-hr-qc` 34/34 → `--down` residue **0** (manifest removed, `scripts/hr-walk-expected.json` unchanged in git) · server on 3272 stopped · nothing left running.
- Pictures opened by me this round: ~60 (final walk + press + the walk-1 set used to find Y12 / chip / fold / plural).
