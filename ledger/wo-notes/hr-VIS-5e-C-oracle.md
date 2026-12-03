# HR VIS-5e — lane C oracle notes (oracle writer · 20 Nov 2026)

> **Builder, read first:** priv-3 P5/P7 goldens — do NOT re-snapshot; §6 has which checks may move and the union/diff procedure the controller runs. Controller rulings of 20 Nov are in §0 and override §3/§4.


Tree `/root/projects/shark-hr-l3` · branch `wip/hr-vis-5e-c` cut from local `session/hr` e2831c861 · lane DB ep-ancient-truth (wrapper `qc-hr.sh`).
Files: `scripts/qc-hr-vis-5e.mts` (lane-C registry rows + one call · 46.6 KB) · `scripts/qc-hr-vis-5e-lib.mts` (lane-C block appended at the end, every export lane-prefixed `laneC*` / `LC_*` / `VIS5E_C_*` / `VIS5E_CARD_SWAPS` / `vis5eCardHunkOk`) · `scripts/qc-hr-vis-5d.mts` (ORACLE-EDIT: S2 card guard, 2 hunks) · these notes · `hr-VIS-5e-C-red.txt`.
Merge with lanes A/B: registry rows sit under `// lane C — TODO`, the code is one `await laneCSection(...)` line under the lane-C TODO comment, lib block appended after `vis5eAccepts` → union merge (only EOF of the lib may conflict textually; keep both blocks).
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-vis-5e.mts`.


## 0. Rulings 20 Nov (controller) — applied in this commit
- **R1 confirmed**: register/profile leftovers stay with the lane that owns the file (ui.tsx, PinField, lifecycle-ui, profile `page.tsx` = lane A; reports-ui ม.113 = lane B). No lane-C checks for them.
- **R2**: en search placeholder = CSS/layout fix by lane A; `hr.people.search` is not re-valued.
- **R3**: `hr.line` added to lane C's message blocks (`VIS5E_ALLOW.C.blocks`, one marked line); C-S2 judges new `hr.line` keys too, C-S3 checks its parity.
- **R4**: vis-5d S2 card guard narrowed (`vis5eCardHunkOk`): inside a VIS-5d card function a VIS-5e hunk is accepted when it carries "HR VIS-5e … ◂" and names no lane other than the file's owner (LANES l.21 in-card leftovers, e.g. VIS-5d r1 N4/N5 in the LINE card). A hunk that adds/removes a date/time input (native `type=date|time|month|datetime-local` or an `Hr*Field`) must exactly match a `VIS5E_CARD_SWAPS` entry (today only line-ui `digestAt` → `HrTimeField`, at most once). Refused: unmarked, other lane, any other native-input change. C-N1 covers both directions; C-S7 = every in-card hunk accepted + the swap exactly once.
- **R5 confirmed**: `data-disabled-until="filled"` is an accepted reason for `hr-kiosk-submit|break` and `hr-self-submit` (C-S9 already accepts it).
- **R6**: rule is only "hide what the action would refuse". No shift today but the clock action accepts → button stays. C-R3 unchanged (refused clock / canWrite=false → hidden); no extra check.
- **R7**: a NEW th value is accepted when it (a) equals an old literal / existing th value, (b) appears verbatim in a mockup `ledger/design-hr/*.body.html` (`laneCMockupText` + `laneCInMockup`, negative control in C-S2), or (c) is ruled in `VIS5E_C_NEW_TH` — now «แผนก» (prefix word of the drawer sub-line; also `แผนก{x}` / `แผนก {x}`). Anything else = ORACLE-EDIT request from the builder with the exact string.
- **R8**: O12 — lane C changes `self-ui` (`hr-self-cert-slot`, l.1047) only if both «หนังสือรับรองเงินเดือน» cards render on the same page for the same viewer; the builder first shows where each renders (the other is `payslip-ui.tsx` `hr.salaryCert`, lane B, not touched). Different pages → report and leave.
- §4 below is the question list as asked; §0 is the answer.

## 1. Base (pins)
- `LCB = pinnedBase(VIS5E_C_TICKET_BASE = e2831c861, BASE, env QC_VIS5E_C_BASE)` — every "what did lane C change" check (C-S2 new keys, C-S6 base inputs, C-S7 card hunks, C-S10 base ids) reads LCB, so the meaning holds after the merge into session/hr (VIS-5c S6/S7 lesson, notes §6.4). Scope stays with C0-S1 (merge-base + VIS5E_ALLOW).
- Renders import the real forms → `src/lib/env.ts` needs SESSION_SECRET; when the wrapper has none the section sets a run-local random one (process only, precedent `qc-hr-h4.5.mts:116`). No DB query is made; C0-Z1 (files + outbound) stays green.

## 2. Item → check (base status, forced, on e2831c861 + oracle)
| check | items | base | base detail (right reason) |
|---|---|---|---|
| C-S1 no Thai literal (TS AST strings/templates/JSX text; ฿ excepted) | §1 L8 L10 · §9 | GREEN control | lane-C files are already literal-free; in-check control: synthetic literal caught, Thai comment ignored |
| C-S2 new keys in lane-C blocks (incl. `hr.line`, R3): th = old literal (placeholders normalised) / existing th value / verbatim in a mockup `ledger/design-hr/*.body.html` (R7b, `laneCMockupText`) / ruled `VIS5E_C_NEW_TH` («แผนก», R7) · existing keys unchanged (th+en) | §7.4 · R7 | GREEN control | no new keys yet; synthetic fragment control + mockup control («แสดงที่สิ้นสุด» found in 02 · made-up string, empty, markup not found) |
| C-S3 th/en parity attendance correction roster ot self kiosk people **line** | F16.4 · EN-THAI | GREEN control | — |
| C-S4 no `"th-TH"` · formatThaiDate* only on a locale-gated line | L10 · OQ3(1) | RED | `self-ui.tsx:38` beDate · `line-ui.tsx:16,17` bkkTime/bkkDate (synthetic control true) |
| C-S5 no native date/time/month/datetime-local input in lane-C files | D11 | RED | 16: correction-ui 100 · roster-ui 957 961 · ot-ui 51 55 59 · self-ui 513 689 693 866 · EmployeeProfileForm 64 105 108 120 123 · line-ui 186 |
| C-S6 each LCB native input ↔ one Hr<Kind>Field, same name/value/defaultValue/min/max/step/required/disabled/form/id, data-testid→testId, aria-label→label, onChange kept, import ./date-fields | D11 · §7.2 | RED | 22 (no import / no component per input); in-memory control on the real ot-ui text: 3 swaps → 0 · renamed field → 1 · dropped step → 2 |
| C-S7 line-ui inside `LineSettingsCard` (range at LCB 103–219): every in-card hunk accepted by `vis5eCardHunkOk` · the digestAt swap counted exactly once | LANES line-ui:186 · R4 | RED | 0 hunks / 0 swaps |
| C-N1 guard control (pure, R4 both directions) | LANES · R4 | GREEN control | ACCEPTED: marked N4-style class change in the LINE card (`· C` and untagged) · lane-A marked change in a lifecycle-ui card · exact digestAt swap (one line / split) — REFUSED: unmarked swap · unmarked class change · `· A` in line-ui · `· C` in lifecycle-ui · extra element · extra prop · renamed · second swap · other removed line · date field in a lifecycle-ui card · native digestAt restyle |
| C-S8 ≥44 px class on input/select/button/.btn (literal or const className) | B7 · 5c §8.12 | RED | 28 — all `EmployeeProfileForm` inputs/selects (`className="input"` = 41 px); synthetic control true |
| C-S9 disabled beyond the pending flag needs title/aria-describedby/data-reason/data-disabled-until — ids hr-roster-rule-* · hr-self-clock-btn · hr-self-break-btn · hr-self-submit · hr-kiosk-submit · hr-kiosk-break | B1 · B12 | RED | roster-ui 792 (`r.ok`) · self-ui 263 273 541 · KioskClock 122 132 |
| C-S10 new ids → inventory row wo VIS-5e · LCB ids not lost | O18 | GREEN control | — |
| C-R1 LineSelfCard linkedAt: th «14 พ.ย. 2569» · en «14 Nov 2026», en no Thai | L10 | RED | en shows «พ.ย.» (th key passes = control) |
| C-R2 SelfWeek: range + 7 days = `dayLabel` th/en · en no Thai | L10 · r1:113 | RED | en days in B.E. Thai (th passes = control) |
| C-R3 SelfToday: refused clock → no hr-self-clock-btn · canWrite=false → no clock/break button · control ok → enabled · en no Thai | B12 · B1(1) · §7.3 | RED | refused + read-only still show the button; en date Thai (control key passes) |
| C-R4 OtRequestForm / LineSettingsCard (digestAt 17:30) / EmployeeProfileForm (5 dates) render C0 wrappers, one named native input each, same values + ids, en «14 Nov 1998» «17:30», no Thai | D11 · OQ2 | RED | wrappers 0 (names/values already right); `control` key = real C0 HrDateField/HrTimeField accepted by the same predicates |
Total lane C: 15 checks · base RED 10 (C-S4 S5 S6 S7 S8 S9 R1 R2 R3 R4) · GREEN controls 5. Whole suite forced on base: 36/46, only the 10 lane-C reds; C0 + X sections green; C0-Z1 residue green.

## 3. vis-5d S2 card guard (ORACLE-EDIT, `scripts/qc-hr-vis-5d.mts` l.12 + l.163) — narrowed by R4 (§0); the text below describes the first version
- Before: any VIS5E_ALLOW-accepted file skipped S2 entirely (file-level) → nothing stopped VIS-5e hunks inside VIS-5d cards.
- Now: for a VIS-5e file that is a VIS-5d card file, every hunk overlapping a card function (range at vis-5d BASE) must pass `vis5eCardHunkOk`: listed in `VIS5E_CARD_SWAPS` (today ONE entry: lane C · line-ui · LineSettingsCard · removed = the `digestAt` native line · added = exactly one `<HrTimeField name="digestAt" defaultValue={policy.digestAt} step={60} disabled={!canSave} testId="hr-line-settings-digest" />` (+ optional `label`, `className`) with "HR VIS-5e … ◂", at most once). Everything else inside any card → S2 red `…@<line>:VIS-5e inside <fn>: <reason>`. Hunks outside cards (e.g. the `HrTimeField` import) stay judged by VIS5E_ALLOW only.
- vis-5d on this base: 28/28 (no lane hunk yet).
- **Live control not run** — my in-tree scratch edit of `src/` (swap + revert) was refused by this session's permission guard, so the guard is proven only by the pure control C-N1 (same function) and the green base run. Recipe for the controller/builder (2 min, revert with `git checkout -- src/lib/modules/hr/line-ui.tsx`): (P) replace line-ui l.186 with the element above + `{/* HR VIS-5e · C ▸ D11 ◂ */}` and add `import { HrTimeField } from "./date-fields"; // HR VIS-5e · C ◂` → vis-5d 28/28 · vis-5e C-S7 ✅; (N1, after R4) additionally change a class inside the card WITHOUT a marker (or with `HR VIS-5e · A ◂`) → vis-5d S2 ❌ and C-S7 ❌, while the same change with `HR VIS-5e · C ◂` stays ✅; (N2) only the swap but `name="digest"` → both ❌.

## 4. Rulings needed BEFORE the lane-C builder starts
- **R1 — register/profile leftovers sit in lane-A files.** VIS5E_ALLOW gives lane C only `people-ui.tsx`, `people-rules.ts`, `EmployeeProfileForm.tsx` of the register/profile. These handed-over items are in lane-A files: name link 20 px at 390 (`ui.tsx:741/744` `hr-people-name-*`, 5c N3) · 1280 switch/count wrap (`ui.tsx:674`, N2) · en search placeholder clipped (`ui.tsx:633`) · 390 card branch lost / ended row squeeze · add card over filters (`ui.tsx:562`) · **schedule editor native 12-h time inputs + 20 px checkboxes (`ui.tsx:946/948`)** · PIN block en (`PinField.tsx:25,30`, 5c N1 — also the "PIN block en" in this lane's brief line) · checklist wording «Onboarding checklist»/«เริ่มรายการรับพนักงานใหม่» + squares (`lifecycle-ui.tsx:246/269`, `hr.life`) · history-tab banner date «29 พ.ย. 69» (`lifecycle-ui`, D12) · LINE chip Thai date + pill wrap (`hr/employees/[employeeId]/page.tsx:73-75`) · back link 20 px (page) · ม.113 fields read-only look (`reports-ui.tsx:243-255`, lane B). Kiosk header/time/branch (O9) is built in `ui.tsx` (`kioskLabels`, l.1014) too. Default proposal: these stay with lane A (B for ม.113); lane C writes no check for them. If the controller moves any to lane C, the file must move in `VIS5E_ALLOW` first.
- **R2 — en placeholder wording**: a shorter en `hr.people.search` re-values an existing key → refused by VIS5E_ALLOW and by C-S2. Either CSS width in `ui.tsx` (lane A) or an ORACLE-EDIT naming the key + exact en value.
- **R3 — `hr.line` is not a lane-C block** in `VIS5E_ALLOW.C.blocks` (line-ui is a lane-C file). The L10 fix needs no key; if the builder needs one, add `"line"` to the list (C-S3 already checks its parity).
- **R4 — the card guard is file-generic.** It also refuses lanes A/B hunks inside lifecycle-ui (SettingsForm/LifecycleSettings/tplText), labor-ui, work-entries-ui, attendance-pay-ui, payroll-run-ui (PayrollEngineCard), bank-files/ui, filings/ui cards — while LANES l.21 lets the owning lane fix VIS-5d-review leftovers inside cards with marked hunks (e.g. VIS-5d r1 N4 grey input text in the LINE card, N5 read-only reason line, r3 V2 «Remove» padding). Rule: (a) keep the guard and add an exact `VIS5E_CARD_SWAPS`-style entry per ruled in-card item (lane-prefixed, by ORACLE-EDIT), or (b) restrict the guard to line-ui. Lane C's own in-card leftovers (N4/N5 in LineSettingsCard) are refused until (a).
- **R5 — B1 "until filled" marker**: C-S9 accepts `data-disabled-until="filled"` (the walker's classifier attribute) as the declared until-filled class for `hr-kiosk-submit|break` (PIN < 4, no input field for the walker to see) and `hr-self-submit`. Confirm, or demand a visible reason line.
- **R6 — B12 scope**: C-R3 decides "refused clock (ok:false) or canWrite=false → no button". r1:69's other case (clock ok but no shift today) is left to the walker: whether `selfClockAction` refuses without a roster entry depends on policy — controller to say if the button must hide when `today.shift` is null.
- **R7 — new Thai wording**: `VIS5E_C_NEW_TH` is empty. B1 reason lines, a History scroll hint, a «แผนก» prefix (D2) must reuse an existing th value or get an exact string by ORACLE-EDIT.
- **R8 — O12** (two «หนังสือรับรองเงินเดือน» cards): one is `self-ui.tsx:1047` `hr-self-cert-slot` (lane C), the other comes from `payslip-ui.tsx` (`hr.salaryCert`, lane B) — say which lane changes.
- R9 — C-R4 expects empty `endDate`/`contractEndAt` to render without a value attribute or `value=""`; self-ui DateField's empty text stays «—» through `hr.datefield.empty` (C0 ruling 4).

## 5. Walker / visual list (not faked as statics — controller's full walk)
| item | where | expected |
|---|---|---|
| D11 native picker | all lane-C states th/en 1440/1024/390 | NATIVE-PICKER 0; press: pick via native input + submit (OT form, correction `at`, roster time editor, self leave/OT/correction forms, profile edit dates, LINE digest), stored value = picked value; Firefox/WebKit fallback for date/time/datetime-local |
| B1 | 04 roster · 07 kiosk · 19a/19b self · profile | DISABLED-NO-REASON FAIL 0 (C-S9 covers the named ids statically) |
| B7 | 05 attendance row buttons (75×36 measured although classes say 44 px) · 03 profile edit · kiosk | TAP-44 primary at 390 = 0 (C-S8 checks classes only) |
| B12 | 19a self today: no shift / mobile clock off / ended | primary clock button only when pressable |
| L10 | me/hr pages, LINE card, profile | ISO-LABEL 0 · EN-THAI 0 (dates) |
| O1 | roster footer «รวม … ชม.» once | V |
| O2 | roster day header «ต้องการ/มี», chip «5/5», names, 1024 «+» vs chip | V + FIT-CLIP |
| O3 O4 O5 | attendance day: method under clock-in; row buttons one line; month: recompute out of cells, legend swatches, payroll link per right | V |
| O9 | kiosk PIN dots size/contrast, width (header data = lane A, R1) | V |
| O10 O11 O12 O13 | self balances one strip · sticky submit · cert cards (R8) · unlinked "me" back link | V |
| 5c-r2 handed over, people-ui | drawer strip «ขาด» + number unbroken (D1) · sub-line «แผนก» (D2) · en «History» tab scroll hint 1280–1440 | V (03/02-panel en) |
| 5c-r2 §8.12 | profile edit inputs 41 px | C-S8 + TAP-44 |

## 6. priv-3 goldens (do NOT re-gold now)
- **P5** (`/hr/employees` entitled O M MB P PB SD = names + union of test ids over default · each `hr-people-tab-*` · `hr-people-ended` view): moves only if lane C changes what those views render — `people-rules.ts` (rows/tabs/counts/filters → names and row ids) or a `people-ui.tsx` part that appears on those views (ProfileTabs/Header/Probation/Checklist/Connections/ReadView render on `?emp=` only, which the union does not open today). Any added/renamed id there changes the testid hash/count.
- **P7** (`/hr/payroll` union over `hr-pay-view-*`): no lane-C module is imported by `hr/payroll/page.tsx` (imports `ui` hrTabsFor · payroll-ui · bank-files/ui · filings/ui) → P7 must not move from lane C; a P7 change on the lane-C head is a finding, not a re-gold.
- P4 (profile outcome), P8 (other pages outcome) are outcome-only and must stay green; S4 red on a lane is the known static.
- **Procedure (controller, union/diff, never a plain re-snapshot):** (1) on LCB and on the builder head run priv-3 with `QC_PRIV3_P5_IDS=1` (and `QC_PRIV3_P7_IDS=1`), save both outputs; (2) per viewer: names identical; removed ids = ∅ (else finding or explicit ruling); added ids ⊆ lane-C ids listed in the builder notes, each with an inventory row `wo: "VIS-5e"`; (3) proof: `sha16(sorted(head ids − added))|count` = the current GOLD cell; (4) write the new cell as `ORACLE-EDIT (HR VIS-5e · controller) ▸ HR PRIV-3 P5 re-gold: names unchanged · ids + <list> only · proof: new set minus these = was <old cell>` (same form as the VIS-5c r2 lines in `qc-hr-priv-3-lib.mts:200-205`); (5) priv-3 forced ×2 → only S4 red.

## 7. Runs on this head (forced, through iso.sh qc-hr.sh with-gate-lock, after the 20 Nov rulings · no `timeout` wrapper)
vis-5e forced ×2 + unforced: identical **36/46**, failing exactly C-S4 S5 S6 S7 S8 S9 R1 R2 R3 R4 (C-S2 incl. mockup control, C-N1 both directions green · C0/X green · C0-Z1 green) · vis-5d 28/28 · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · priv-2 47/47 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · fitness 54/54 + fitness-hr 9/9 with and without env · every hunk of the three oracle files vs e2831c861 carries "HR VIS-5e … ◂". (First-round runs before the rulings were wrapped in `timeout`, against LANES l.12; none was cut.)

## 8. Not covered
- Live control of the vis-5d guard and of the render/static greens on a real swap (src edit refused by the session guard — §3 recipe).
- Items of R1 (lane-A/B files), visual items of §5, kiosk header (lane A).
- C-S8 judges only literal/const classNames (unresolved expressions are skipped); real heights = walker.
- C-S9 covers the named ids only; other disabled controls in lane-C files = walker.
- Typecheck not run (oracle writer; builder runs it once).


## ORACLE-EDIT round 20 Nov (takeover)
Oracle writer of the takeover round · head before 78c3b6fbf · no `src/` file, no walker / matrix / seed / inventory file touched. Markers: `HR VIS-5e ◂ shared (takeover)` (own oracle files) · `ORACLE-EDIT (HR VIS-5e · takeover round 20 Nov) … ◂` (older suites).
Files: `qc-hr-vis-5e.mts` · `qc-hr-vis-5e-lib.mts` · `qc-hr-h2.2.mts` · `qc-hr-preprod-1.mts`.

| # | request | verdict | what changed | negative control |
|---|---|---|---|---|
| 1 | h2.2 S5.7 — `import { HrTimeField } from "./date-fields"` in roster-ui | **ACCEPTED** — verified: `bad=./date-fields` was the only finding; D11 obliges roster-ui to use the C0 component; `date-fields.tsx` is a "use client" file importing only react · next-intl · its pure rules file | the `allowed` import pattern gains `date-fields` (exact module name, `./` or `@/lib/modules/hr/`). The db-reach walk of the check still follows it | on the real roster-ui text with four injected imports (`./date-fields-rules` · `./date-fields2` · `@/lib/core/db` · `./roster`): all four still `bad`, db-reach still flags the two db paths; the real file → `bad=[] db=[]` |
| 2 | preprod-1 PP1-ST2 — accept vis5eOk for correction-ui / ot-ui | **ACCEPTED, narrow** — verified: the red list was exactly `correction-ui.tsx, ot-ui.tsx` (D11 swaps, every hunk `HR VIS-5e · C … ◂`) | shared helper `vis5eFrozen("preprod-1 PP1-ST2", f, BASE)`: the file must be NAMED for the check in `VIS5E_FROZEN_SRC` (shared lib block) AND pass `vis5eOk` (own lane's marker on every hunk). One import line + one call in the ST2 filter — **the same text as on lane B** | vis-5e **X-N10** (pure): unlisted file / judge refuses / unknown check → false. On the real lane diff: `roster-ui.tsx`, `self-ui.tsx` (marked lane-C files NOT named for this check) → false · `reports-ui.tsx` (named, lane B, no lane-C hunks) → false · `correction-ui.tsx`, `ot-ui.tsx` → true |
| 3 | old item: walker INV-LEAK staff `hr-att-slot-*` | **LEFT AS KNOWN — no oracle edit** | — | — |

Reason for 3: the finding comes from the walker (`walk-hr.mts` `invLeaks`) reading `scripts/hr-ui-inventory.json` (row `hr-att-slot-*`, page /hr/attendance, wo H2.5: `roles` owner/manager/manager-branch · `hiddenFor` … staff). Neither file is a `scripts/qc-*` oracle, so it is outside an oracle writer's edit scope, and no qc suite is red because of it. It is pre-existing: both render sites of the id (`attendance-ui.tsx` AttendanceDayView l.247 · AttendanceMonthView l.434) come from H2.5 (95d85cb18) and lane C's diff does not touch a `hr-att-slot` line. My reading (not verified in a browser): the month view is also the staff member's OWN calendar, where the slot of their own shift is their own data → the inventory row's `hiddenFor: staff` looks too wide rather than the page leaking; brief C7 already says to re-walk `refusals` + `cov-*` on current session/hr before interpreting INV-LEAK. Owner: controller (tools lane T / inventory row, or a PRIV ticket if the re-walk shows another person's slot).

Also checked (request "every suite that renders a part containing date fields"): on lane C priv-2 47/47, vis-5a 42/42, h1.1 81/81, preprod-1b 25/25 are green without the provider wrap (they render PayrollSection, which lane C does not change) → no edit here; the wrap for those four suites is on lane B only (helper `vis5eIntlWrap` is in the shared block on both lanes).

### Suites (forced, lane wrapper)
| suite | before (78c3b6fbf) | after |
|---|---|---|
| qc-hr-vis-5e | 46/46 | **47/47** (+ X-N10 shared control) · unforced 47/47 |
| qc-hr-h2.2 | 59/60 (S5.7) | **60/60** |
| qc-hr-preprod-1 | 56/57 (PP1-ST2) | **57/57** |
| vis-5a · vis-5b · vis-5c · vis-5d · priv-2 · h4.3 · leave-3 | (builder: green) | 42/42 · 34/34 · 43/43 · 28/28 · 47/47 · 45/45 · 53/53 |
| h1.1 · preprod-1b (unedited here) | 81/81 · 25/25 | not re-run after (no edit) |
| qc-hr-priv-3 | 27/28 (S4) | 27/28 (S4 — normal on a lane) |
| fitness · fitness-hr (env + no env) | — | 54/54 · 9/9 both modes |
No DB residue (suite residue checks green · C0-Z1 green); no server / walk seed started. Not run by me: typecheck (not allowed in this step), h0.5, qc-nav-functions, the rest of the picker.

### Reds left on lane C and who owns them
| red | owner |
|---|---|
| priv-3 **S4** | later re-gold / merge round (controller) |
| h0.5 S6.2/4/5/7 (backfill child via `qc4.sh`) · qc-nav-functions S5 (HOTEL/BOOKING) — reported by the builder, not re-run | known debt |
| walker: INV-LEAK `hr-att-slot-*` (staff) | controller — see 3 above |
| walker: PAGE-CRASH on `hr-me-empty-home` for plain member N | **builder** — investigate first (not an oracle matter) |

### Merge (union) notes
- `qc-hr-vis-5e-lib.mts`: the **shared block** (between `const isMsg …` and `export type Hk`) is byte-identical on lanes B and C → keep one copy. Lane-C block at the end of the file untouched.
- `qc-hr-vis-5e.mts`: `X-N10` registry line + its evaluation line + the changed `X-N8` sample line = identical on B and C.
- `qc-hr-preprod-1.mts`: identical on B and C.
- `qc-hr-h2.2.mts`: lane C only → take lane C's version.
- A new lane file for a frozen check later = one more name in `VIS5E_FROZEN_SRC` (shared block), changed identically wherever the block lives.


## ORACLE-EDIT mop-up round 21 Nov
Head before bb1412182 · no `src/`, walker, matrix, seed or inventory file touched · files: `qc-hr-vis-5e.mts` (C-R3 registry text) · `qc-hr-vis-5e-lib.mts` (lane-C block: C-R3 fixtures + judge). Marker `HR VIS-5e · C ◂ mop-up 21 Nov`.

| # | controller ruling | verdict / what changed | control | red now for the builder |
|---|---|---|---|---|
| 5 | B12 — C-R3 control fixture expected the clock button in a state where the action always refuses | **verified in the code**: `myClockState` returns `ok: true` with `site: usable(site) ? {…} : null` (`clock.ts:458`), and `mobileClock` refuses with code OFF when `!usable(site)` (`clock.ts:406-407`). The old control (`okClock … site: null`) therefore demanded a button that cannot work. Now: the control fixture has a usable site `{ gpsRequired: false, radiusM: 0 }`; new renders `ok:true, site:null` in the CLOSED state and in the OPEN state (canBreak) | not vacuous: `control` (closed + site → enabled clock button) and new `controlOpen` (open + site → clock AND break buttons, no off-hint) are green on the current code; `noSiteHint` (the line `hr.self.gpsOff` «Mobile clock-in is not available» is still shown in both site:null renders) is green | **C-R3** — `noSite: clock button (closed) + clock button (open) + break button shown — the action always refuses`. Fix = `self-ui.tsx` l.268 / l.279: add the site condition (`st.ok && st.site`), keep the hint line |
| 6 | INV-LEAK staff `hr-att-slot-*` — narrow `hiddenFor: staff` if it lives in `scripts/qc-*` | **Not in a file an oracle writer may edit — nothing changed.** The row is `scripts/hr-ui-inventory.json:4409-4432` (page `/app/sys/[id]/hr/attendance`, testid `hr-att-slot-*`, wo H2.5: `roles` owner · manager · manager-branch — `hiddenFor` payroll · payrollSelf · kiosk · member · **staff**). The finding is produced by the walker: `scripts/walk-hr-lib.mts:181-184` `invLeaks` (a row whose `hiddenFor` has the role and whose id is on the page) called from `scripts/walk-hr.mts:1018`. No `scripts/qc-*` suite reads the id or the row's `hiddenFor` (grep `hr-att-slot` in `scripts/qc-hr-*.mts` = 0 hits). | — | — |
For 6, what the owner of those files (controller / tools lane T) has to do, per the builder's browser observation (staff see only their own calendar; no selector; `?employee=` ignored): in the inventory row move `staff` from `hiddenFor` to `roles` with a `conditional` such as "staff: own calendar only (AttendanceMonthView of the linked employee)". The control the ruling asks for (another employee's slots stay hidden for staff) cannot be expressed by `invLeaks` — it matches ids by role, not by whose row it is — so it needs a walker privacy probe in lane T: as staff open `/hr/attendance?view=month&employee=<other id>` and `?view=day`, assert that no other employee's name / id appears and that the slot ids on the page equal the staff member's own days (the walker already has such a probe family: REFUSAL-LEAK / `refusalLeakNames`).

### Suites (forced, lane wrapper)
| suite | before (bb1412182, builder) | after |
|---|---|---|
| qc-hr-vis-5e | 47/47 | **46/47** — C-R3 red by design (only its `noSite` part) · unforced the same |
| vis-5a · vis-5b · vis-5c · vis-5d · preprod-1 · h4.3 | green | 42/42 · 34/34 · 43/43 · 28/28 · 57/57 · 45/45 |
| fitness · fitness-hr (env + no env) | green | 54/54 · 9/9 both modes |
No residue (C0-Z1 + suite residue checks green); no server / seed. Not run: typecheck (not allowed here), priv-3 (S4 normal), the rest of the picker.

### Builder (lane C) must make green
C-R3: hide `hr-self-clock-btn` and `hr-self-break-btn` when `st.site` is null (marked lane-C hunks in `self-ui.tsx`), keep the `gpsOff` hint; then vis-5e forced ×2 + unforced, typecheck. Note for the press round: the lane DB has no `HrClockSite` row, so the accepted mobile-clock path still cannot be pressed there (builder's finding) — say so again in the final notes or seed a site through the product UI.

### Merge (union) with lanes A and B
- This round touched only lane-C lines (the C-R3 registry row in `qc-hr-vis-5e.mts`, three lines inside the lane-C block of the lib) → no interaction with lanes A/B. The shared block and `qc-hr-preprod-1.mts` are unchanged and still byte-identical with lanes A and B.
- Size: lib 50.4 KB on lane C (A 63.3 KB · B 60.6 KB). Split proposal for the merge commit is written in `hr-VIS-5e-A-oracle.md` ("ORACLE-EDIT mop-up round 21 Nov" → Merge): core + shared block stay in `qc-hr-vis-5e-lib.mts`; the lane-C block (from the `HR VIS-5e · C` imports to the end of the file: `laneC*` / `LC_*` / `VIS5E_C_*` / `VIS5E_CARD_SWAPS` / `vis5eCardHunkOk`) moves verbatim to `scripts/qc-hr-vis-5e-c-lib.mts`; `qc-hr-vis-5d.mts` then imports `vis5eCardHunkOk` from that file.
