# HR VIS-5e — lane A oracle notes (page frame · language · hub) · 20 Nov 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-a` from `session/hr` e2831c861 (BASE = merge-base = e2831c861 · ticket base 747095210).
Files edited: `scripts/qc-hr-vis-5e.mts` (registry A-* + a 4-line call) · `scripts/qc-hr-vis-5e-lib.mts` (one block "HR VIS-5e · A", helpers `A_*`/`a*` + `aRun`). No `src/` file touched.
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-vis-5e.mts` · output `hr-VIS-5e-A-red.txt`.
No DB: static + pure + client-component renders (`renderToStaticMarkup` through vis-5-lib `renderTree`). The section loads the QC env the same way `qc4Env` does (`QC_ENV_FILE ??= .env.qc`, never `.env`) only because `src/lib/env.ts` validates at import (ui.tsx / PinField / BulkLeaveApprovals); nothing is queried. C0-Z1 (residue · outbound) stays green.
Merge shape: oracle hunks = registry lines after the "lane A — TODO" header + the lane-A code block that replaced the lane-A TODO comment list (lane B/C headers untouched). Lib = one block inserted after `vis5eJudge` (not at the end of the file, where B/C will likely append). Every hunk carries `HR VIS-5e · A … ◂`; `vis5eOk` accepts both files. Sizes: oracle 46.1 KB (lane A adds ≈4.4 KB) · lib 36.6 KB.

## 1. Item → check
| item | check | base (forced) |
|---|---|---|
| lane hygiene (every lane-A hunk "HR VIS-5e · A … ◂" · sys page = HR branch · module-tabs = wrap branch · no A claim elsewhere incl. hr/payroll/page.tsx) | A-S1 | GREEN (control · no diff) |
| L1 L2 L4 L5 L9 (no Thai literal in lane-A code; exception hrTabs body) | A-S2 | RED ui.tsx 36 · BulkLeaveApprovals 9 · PinField 3 · kiosk page 1 · leave page 1 |
| §7.4 th = old literal · F16.4 parity · en no Thai · hr.nav exists | A-S3 | RED hr.nav absent |
| L10 · D12 · profile LINE chip date (5c) · law-ui dates | A-S4 | RED ui.tsx 100,101,211 · InboxBatch 13 · lifecycle-ui 5 · law-ui 2 · profile page 77 |
| D11 in lane-A files (ui.tsx leave form + schedule · lifecycle-ui:391) — names/test ids unchanged | A-S5 | RED |
| Y1 wrap on every lane-A HR page | A-S6 | RED attendance · kiosk · leave · reports · requests · roster |
| L1 + C6 (hrTabs frozen; hrTabsFor th = old labels, en from hr.nav) | A-S7 | RED en labels Thai |
| L2 HR description + L3 «จัดการการเชื่อมระบบ →» on the sys page (hr.nav th = old literals · narrow aSysLineOk change · R4/R8) | A-S8 | RED |
| Y10 duplicated note in pinned HrLaborCard (R7) | A-Y10 | GREEN — info only, «pending re-pin», never blocks |
| OQ6 (owner ruling 20 Nov takeover: the leave page STAYS) — `hr/leave/page.tsx` has no redirect to the request page and still renders HrLeaveSection + HrOtSection · «ใบลา» tab → …/hr/leave (hrTabs frozen + hrTabsFor th/en) · hub leave card → …/hr/leave | A-S9 | GREEN (control — the base has no redirect) · ~~redirect to /hr/requests~~ withdrawn |
| OQ7 / Y11 no-permission card in HrHub | A-S10 | RED |
| OQ10 / C3 approvals hunk | A-S11 | RED (no hunk) |
| testid ↔ inventory (new ids rows wo VIS-5e · base ids kept) | A-S12 | GREEN (control) |
| L10 (InboxBatch dates/period) · Y6 select-all label · B1 inbox check box / bar buttons | A-R1 | RED en «พ.ย.» · adj check box disabled without reason · label «ยังไม่ได้เลือก» (bar buttons already have a reason — green part) |
| L9 PinField · 5c-N1 | A-R2 | RED en Thai |
| L9 / B10 / B1 BulkLeaveApprovals | A-R3 | RED en Thai · 2 disabled buttons without reason |
| negative controls of every rule | A-N1 | GREEN (20 refused · 10 accepted) |
Base: forced 34/47 · the 13 reds are exactly A-S2…A-S11 + A-R1…A-R3. All C0 + X checks stay green, C0-Z1 green. Unforced = same 34/47 (C0 is built, so no skip). Typecheck after the edits: exit 0. `--list` of priv-2 · h4.3 · vis-5a/5b/5c/5d · leave-3 loads the edited lib (exit 0). Their forced runs were not re-run.

Controls: A-N1 feeds synthetic sources/hunks to each helper (Thai literal in a string and in JSX text · formatThaiDate · toLocaleDateString th-TH · toLocaleString th-TH {month} · HrOtSection look-alike name · native date · ModuleTabs without wrap · unmarked hunk · lane-B claim · sys hunk outside HR · module-tabs hunk without wrap · approvals with 0 hunks / 2 code hunks / a removed line / no link / Thai · leave page without redirect / with redirect + old section · reworded th value → all refused). Accept cases: comments (line, JSDoc, JSX) and "฿" · hrTabs body · th-TH number · HrOtSection body · wrap · marked hunk · HR-branch sys hunk · import hunk + one code hunk · real redirect · placeholder-normalised old text. Render checks have their own control: th must contain the old Thai (A-R2/A-R3) or «14 พ.ย.» (A-R1), so "en has no Thai" cannot pass on an empty render. A-S7 control: th ≠ en.
I did not run a live control that edits `src/` (an oracle writer may not touch src). The only proof that the reds can turn green is the synthetic accept cases.

## 2. Contract notes for the builder
- **A-S7 / C6 (answer):** yes, the nav suites compare labels. h2.2 S1.3 (literal `label: "ตารางกะ"` in hrTabs · layout = hrTabs sets) · h2.5 (canon of hrTabs labels) · h2.11 S12.1 (order "คำขอ" after "ใบลา") · h3.9 S1.8 (labels = base) · qc-hr-roster NM-3 (runtime `hrTabs("X")` labels ⇔ layout literals) · priv-3 S3 (sha of the hrTabs body = base) · vis-5b S3 (pinned hrTabs sha `db9ff39ddd0d08ca`). qc-nav-functions and priv-3 N1 compare hrefs only. ⇒ keep `hrTabs` byte-identical and translate in `hrTabsFor` (map href → `hr.nav.*`, as brief L1 says). Then no ORACLE-EDIT is needed. A-S7 calls `hrTabsFor("S", owner, false)` under the next-intl shim in th and en.
- A-S3 "old text": every Thai segment of a NEW th value under hr.nav/hub/inbox/legacy/life/labor must occur in the BASE text of the lane-A files, layout.tsx, «ระบบ<HR label>», or any BASE th message. Placeholders `{x}`, `${…}` and JSX `{…}` count as gaps. Owner wording that is new text is allowed: «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» «สาย / ยังไม่มา» «วันนี้» «เลือกทั้งหมด». Any other new Thai wording (e.g. for the approvals link) needs an ORACLE-EDIT. Reusing an existing hr.inbox text is fine.
- A-S5: leave form `<HrDateField name="fromDate">` / `name="toDate"`; schedule `<HrTimeField name={`start-${wd}`} testId={`hr-sched-start-${wd}`}>` (+ end); ui.tsx imports `./date-fields`; lifecycle-ui:391 is also lane A.
- A-S9: `redirect(\`…/hr/requests…\`)` in leave/page.tsx and no `<HrLeaveSection` / `<HrOtSection` there. If the comparison finds something missing on the request page, STOP that item (A-S9 stays RED for the controller).
- A-S10: a NEW key whose th value contains «ติดต่อเจ้าของร้าน», used inside `HrHub`, plus a new literal `data-testid` in HrHub with an inventory row `wo: "VIS-5e"`.
- A-S11: exactly one code hunk (additions only) plus at most one import-only hunk. Both must be marked `HR VIS-5e · A … ◂`. The code hunk must contain `/hr/requests` and a count identifier (count|total|decidable|pending…), and no Thai literal.

## 3. Walker / visual list (lane A — not faked as static)
L1 tab labels at 1024 en (wrap, no clip) · L2 page desc on en · L4 hub link cards en · Y1 CLIPPED/HSCROLL-EL = 0 at 1024 on every HR page · Y2 request-type chips 390 · Y3 left column gap (P/PB/PS) · Y4 shift bar text · Y5 due titles line-clamp · Y6 (also A-R1) · Y7 «ลงเวลาจาก —» hidden · Y8 legend «สาย / ยังไม่มา» · Y9 labour card «วันนี้» on other days · Y10 note once (LIMITED-NOTE of PB still present) · Y11 plain-member hub card (no names/counts) · B1 DISABLED-NO-REASON = 0 on hub/requests/lifecycle · B8 back links / «จัดการการเชื่อมระบบ →» ≥ 44 px · B10 · O6 tab ใบลา lands on /hr/requests for every viewer (incl. no leave right) · O7 quota table at 1440 · O8 request card density + holiday/rule cards · D12 lifecycle one date style · approvals page count + link for owner / manager / plain member (privacy: count only for viewers who can open the inbox).
Handed over by 5c in lane-A files: profile page title in 3 layers · empty lifecycle card for managers · checklist wording mix («Onboarding checklist» / «เริ่มรายการรับพนักงานใหม่» — the Thai may be seeded data) · LINE chip date on en (static part = A-S4) · back link/checkbox 20 px · the ม.113 field in the pay-history tab looks editable but has no save (owner of that file is not certain: profile page = A, people-ui = C).
Handed over by 5d in lane-A files: N4 grey text in lifecycle-card inputs · N5 read-only cards (M/MB) without a reason line · M1 template editor rows at 390/1024 · M6 / V1 / V3 / V4 law table and dates (law-ui; the static date part = A-S4). These are inside settings cards: marked hunks only, and vis-5d must stay 28/28.

## 4. Rulings needed BEFORE the builder starts
- **R1 approvals lane.** The lib moves `src/app/app/approvals/page.tsx` from lane D to lane A (`VIS5E_ALLOW.A.files.push` … in the lane-A block). Without this, a hunk named `HR VIS-5e · A` there is refused as cross-lane by every suite. If lane D opens later, it needs the file back, or the file needs a shared rule.
- **R2 "ONE hunk" vs the import.** With `git diff -U0`, a new import line and the JSX block are 2 hunks. A-S11 accepts 1 code hunk plus 1 import-only hunk. Alternatives: require 1 hunk strictly (the builder would then use an inline dynamic import), or confirm my reading.
- **R3 HrOtSection.** Its body is pinned by priv-3 S3 and still calls `formatThaiDate`, so A-S4 names it as an exception. This is moot once OQ6 sends the leave page away, because the leave page is the only renderer. Confirm, or ORACLE-EDIT priv-3 S3.
- **R4 sys/[id]/page.tsx L2 vs vis-5b S10.** vis-5b S10 refuses any changed sys-page line that does not match `HrHub|"HR"|max-w-…|HR VIS-5b|day|unit|searchParams|sp.`, and that includes the REMOVED desc line. Changing `desc={\`ระบบ${def?.label ?? ""}\`}` therefore turns vis-5b S10 RED. vis-5b needs an ORACLE-EDIT (accept marked VIS-5e lane-A hunks), or the brief must drop L2 for the sys page.
- **R5 th-TH scope.** A-S4 forbids only date output (formatThaiDate* / formatDateTh / toLocaleDateString th-TH / toLocaleString th-TH with day|month|year|weekday). Times and numbers formatted through th-TH (InboxBatch baht, law-ui % and baht, OT_HHMM) print the same as en, so they are allowed. §9 says "no toLocale*String("th-TH"" outright. Confirm the narrowing, or make it strict.
- **R6 year format on th pages.** The owner rule is «14 พ.ย. 2569». `formatShortDate` (th) prints «14 พ.ย. 69», while `dayLabel` prints «14 พ.ย. 2569». A-S4 accepts any locale-aware helper. Should lane A be required to use dayLabel/periodLabel (4-digit B.E.)? (D12 also asks for one style.)
- **R7 HrLaborCard is pinned** by vis-5b S3 (`fc7fe5dd23e3e2dd`). Y10 (note printed twice) lies inside it, so fixing Y10 needs an ORACLE-EDIT re-pin. Y9 «วันนี้» can be added in the overview-ui slot instead.
- **R8 L3** («จัดการการเชื่อมระบบ →», sys page, shown on the HR hub when a shop has more than one branch) is not in lane A's item list. Should lane A translate it inside the HR branch, or leave it Thai (walker allow)?
- **R9 OQ7 / priv-3.** The new member card changes the plain-member hub. priv-3 N2/N3 judge links/headcount, not HTML, so they should hold. Watch for the P/N page goldens.

## 5. Not covered
HrHub / pages are not rendered with real viewers (DB). The lane is static/pure/client-render only; page-level behaviour is in §3 for the controller's walk. The live src control was not run (see §1). Older suites were not re-run forced on this branch.

## Rulings 20 Nov (controller) — applied in the oracle
- **R1 ACCEPTED** — `src/app/app/approvals/page.tsx` is lane A (lib lane-A block moves it from D; lane D gets its own entry if it opens).
- **R2 ACCEPTED** — A-S11 = one code hunk + at most one import-only hunk (as built).
- **R3 ACCEPTED** — HrOtSection body exempt from A-S4 (priv-3 S3 pin).
- **R4 ORACLE-EDIT done** — `qc-hr-vis-5b.mts` S10: `sysBad` additionally skips a hunk for which `aSysLineOk` (lib) is true: an added line marked `HR VIS-5e · A … ◂` · every REMOVED line is exactly the old desc line `` desc={`ระบบ${def?.label ?? ""}`} `` or the old link text `จัดการการเชื่อมระบบ →` · every added code line names `"HR"` · for each removed line an added line keeps the old literal (other modules unchanged) and calls a translator with an hr.nav key whose th value = the old text («ระบบพนักงาน HR» / «จัดการการเชื่อมระบบ →»). Anything else stays sysBad. 2 hunks in vis-5b (import + S10 line), both `ORACLE-EDIT (HR VIS-5e · controller ruling R4/R8 · 20 Nov) … ◂`; `qc-hr-vis-5b.mts` added to `VIS5E_ORACLE_EDITS` (lane-A lib block) so priv-2/C0-S1/… accept the edit (`vis5eOk` = true for vis-5b, vis-5e, vis-5e-lib). Negative controls (A-N1, synthetic — an oracle writer may not edit src for a live one): unmarked · another sys line removed (`{!isChat && (`) · wrong key (th ≠ old) · old literal dropped · extra non-HR added line → all refused; desc + link accept cases accepted. **vis-5b forced after the edit: 34/34 exit 0.**
- **R5 ACCEPTED — deviation from brief §9:** §9 says "no `toLocale*String("th-TH"` in HR tsx"; A-S4 forbids only th-TH **date** output (formatThaiDate* / formatDateTh / toLocaleDateString th-TH / toLocaleString th-TH with day|month|year|weekday). th-TH numbers and times (InboxBatch baht, law-ui % and baht, OT_HHMM) are allowed — they print the same as en.
- **R6** — on th pages either short-year (`formatShortDate`) or `dayLabel`/`periodLabel` is fine for display labels. Hard rules: no Thai-formatted date on en pages (A-S4 + A-R1 render), no raw ISO (walker ISO-LABEL), no two formats inside one table/list (walker/visual list).
- **R7** — Y9 «วันนี้» goes in the overview-ui slot (walker/visual). Y10: the builder may fix the duplicated note inside HrLaborCard; vis-5b S3 will then be RED on the HrLaborCard pin until an oracle writer re-pins it AFTER the build with a diff proof (only the duplicated-note lines differ). A-Y10 is registered info-only ("pending re-pin") and prints whether HrLaborCard changed.
- **R8** — L3 is in lane A's item list: translate the link text inside the HR branch of the sys page (th value identical to the old literal, en added). A-S8 now requires an hr.nav th = «จัดการการเชื่อมระบบ →», both old lines replaced, every replacing hunk narrow (aSysLineOk). A-S3 covers the new key (parity · en no Thai · old text). A-S2 still excludes the sys page (the old literal must stay for the other modules); the R4 vis-5b edit includes this line with the same narrowness.
- **R9 — priv-3 goldens the hub / leave changes can move (builder: run priv-3 and report; do NOT re-snapshot):**
  - P2 (CRITICAL · /hr/leave K N S0 ⇒ not-found identical to an unknown system, digest + SQL count): the OQ6 redirect must come AFTER the leave-page gate, so refused viewers still get the identical not-found. A redirect before the gate turns P2 red = privacy regression, not a re-gold case.
  - P6 (/hr/leave entitled O M MB P PB S SR SD PR PA: names + test ids = base): the redirect changes the outcome for every entitled viewer → needs a re-gold.
  - P8 (other HR pages outcome per viewer = base): hub/requests outcome kind should stay "ok"; watch it.
  - N2 (hub: no card/link to a gated page · no headcount without the register): the OQ7 card must carry no link and no count → must stay green.
  - N1 / N3 / N4 (hrefs, entitled links + headcount, tabs on pages): label translation does not move them; must stay green.
  - Procedure (oracle writer, after the build): per viewer, the union of offered views, diff vs the old golden; proof = hash equality of the new render minus the new ids/keys (OQ7 card id, the redirect) — never a plain re-snapshot.
- **Allowed NEW Thai phrases (A_NEW_TEXT):** «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» (OQ7) · «สาย / ยังไม่มา» (Y8) · «วันนี้» (Y9) · «เลือกทั้งหมด» (Y6) · «คำขอพนักงานรอตัดสิน {n} รายการ →» (OQ10 approvals link; en "HR requests waiting: {n} →"). Any other NEW Thai wording needs an ORACLE-EDIT request from the builder with the exact string.

### Base after the rulings (forced, e2831c861 + this commit)
qc-hr-vis-5e 35/48 · exit 1 · reds exactly A-S2…A-S11 + A-R1…A-R3 (13) · A-S1, A-S12, A-N1 (25 refused · 12 accepted), A-Y10, all C0/X green · C0-Z1 green. qc-hr-vis-5b 34/34 (exit 0). Typecheck exit 0. fitness 54/54 + fitness-hr 9/9, with and without env. Output: `hr-VIS-5e-A-red.txt` (replaced with this run).


## ORACLE-EDIT round 20 Nov (takeover)
Oracle writer of the takeover round · head before 079469157 · files edited: `scripts/qc-hr-vis-5e.mts` · `scripts/qc-hr-vis-5e-lib.mts` · `scripts/qc-hr-vis-5-lib.mts` · `scripts/qc-hr-vis-5b.mts` · `scripts/qc-hr-vis-5d.mts` (no `src/`). Every hunk: `HR VIS-5e · A ◂` (own oracle) or `ORACLE-EDIT (HR VIS-5e · A · takeover round 20 Nov) … ◂` (older suites; all three are in `VIS5E_ORACLE_EDITS`).

| # | request | verdict | what changed | negative control |
|---|---|---|---|---|
| 1 | vis-5e A-S3 cannot see a literal inside an object (BASE ui.tsx:1060-1063) | **ACCEPTED** — verified: the three th values «เข้า/ออกงาน + ประวัติ» «รายชื่อ + เพิ่มพนักงาน» «โปรไฟล์ + รอบจ่าย + สลิป» are the BASE literals character for character; `aNorm` blanks every `{…}`, so a one-line object literal vanished from the corpus | `aCorpus` = the old normalised text **+ the same sources with only white space normalised** (`aRaw`). Nothing else loosened: a value must still occur in the BASE text | A-N1 `objLiteralReworded` (refused) / `objLiteral` (accepted) · live text: against the real BASE corpus the 3 values pass, «เข้า/ออกงาน และ ประวัติ» and «…สลิปเงินเดือน» are refused |
| 2 | vis-5b S5 + vis-5d I4 flag the old Thai literal that R4/R8 force to stay on sys page lines 90/100 | **ACCEPTED** — verified: both added lines are the narrow `aSysLineOk` hunk (old literal kept for the other modules, HR reads `hr.nav`); the checks were wrong about the ruling | new lib helper `aSysKeep(file, hunk, line)`: inside a sys-page hunk that passes `aSysLineOk`, the kept literals (`A_SYS_OLD.keep`) are removed from the line before the Thai scan — nothing else. Used by `msgStatics` (vis-5-lib → vis-5b S5, also vis-5c S5) and vis-5d I4 | A-N1 `sysKeepExtraThai` (another Thai literal on the same line is still seen) · `sysKeepBadHunk` (unmarked hunk: nothing removed) · `sysKeepOtherFile` · accept `sysKeep` |
| 3 | vis-5b S6 needs the inventory row of `hr-hub-noaccess` | **ACCEPTED** — the row exists with `wo: "VIS-5e"` (correct per the lane rules); S6 demanded a `VIS-5b` row for every `hr-hub-*` id in code | S6 `codeNoRow` skips an id that is **absent from the sources at the VIS-5e ticket base** (747095210, pinned — not merge-base) **and** has a row `wo "VIS-5e"` on the hub page (`aVis5eId` → `aNewIdRow`) | A-N1 `idOldAtBase` (an old id re-labelled VIS-5e: refused) · `idNoRow` · `idOtherPage` · accept `idNew` |
| 4 | NEW owner ruling OQ6: the leave page stays | **A-S9 rewritten** (registered GREEN control now) | `aLeaveStaysOk` (no `redirect`/`permanentRedirect` to the request page · HrLeaveSection + HrOtSection still rendered) · `aLeaveTabOk` (frozen `hrTabs` «ใบลา» → `/hr/leave`; `hrTabsFor(owner)` th and en lists it) · HrHub leave card → `/hr/leave`. `aLeaveRedirectOk` removed. Item table §1 updated | A-N1 `leaveRedirect` · `leaveRedirectVar` · `leaveNoSection` · `leaveNoOt` · `leaveTabMoved` · `leaveTabHidden` · `leaveTabGone` (all refused) · `leaveOk` `leaveTabOk` accepted · live text: real page ✅, real page + `redirect(…/hr/requests)` after the gate ❌, real page without HrOtSection ❌ |

Not done on purpose: no golden re-snapshot (priv-3) · no `src/` edit · the live controls were run on file TEXT (helpers fed the real page / the real BASE corpus), not by editing `src/`.

### Suites (forced, lane wrapper `iso.sh qc-hr.sh with-gate-lock.sh`)
| suite | before | after |
|---|---|---|
| qc-hr-vis-5e | 46/48 (A-S3 · A-S9) | **48/48** ×2 forced + unforced 48/48 (A-N1 green with the new controls) |
| qc-hr-vis-5b | 32/34 (S5 · S6) | **34/34** |
| qc-hr-vis-5d | 27/28 (I4) | **28/28** |
| vis-5a · vis-5c · priv-2 · preprod-1 · h4.3 · leave-3 | (builder: green) | 42/42 · 43/43 · 47/47 · 57/57 · 45/45 · 53/53 |
| fitness · fitness-hr (env + no env) | — | 54/54 · 9/9 both modes |
No DB residue: the suites' own residue checks are green (vis-5e C0-Z1 included); no server, no walk seed was started.

### Reds left on lane A and who owns them
| red | class | owner |
|---|---|---|
| priv-3 27/28 **S4** (files/hunks of VIS-5e + the oracle edits are "not PRIV-3") | normal on a lane | later re-gold / merge round (controller) — not touched |
| h0.5 67/71 **S6.2 S6.4 S6.5 S6.7** | known wrapper debt: the backfill child is spawned through `scripts/qc4.sh` (`qc-hr-h0.5.mts:595`) while the suite's fixtures live in the lane DB (`qc-hr.sh`) → the child counts 0 rows. Same on C0 and on lanes B/C | known debt (controller) — not a lane-A regression |
| qc-nav-functions **S5** (HOTEL · BOOKING sub-routes) | known debt | other RUNs |
| vis-5b S3 pin of `HrLaborCard` | not red now (Y10 was reverted by the builder) | if the builder redoes Y10 inside the pinned `HrLaborCard` (ruling R7): re-pin by an oracle writer after the build |

### For the builder / controller
- Nothing blocks the builder: A-S3 and A-S9 are green on the current head; resume at "rebuild :3271 → re-walk → presses → typecheck".
- **Consequence of the new OQ6 (controller item):** the OT list on the leave page (`HrOtSection`, body pinned by priv-3 S3 — ruling R3) keeps `formatThaiDate`, so the **en leave page still prints Thai-format dates in the OT list**. R3 was accepted because the redirect made it moot; it is no longer moot. Either accept it for this round (walker EN/date finding on 09-leave = known) or rule an ORACLE-EDIT re-pin of priv-3 S3 so lane A may make that list locale-aware. A-S4 still exempts the body (unchanged).
- priv-3 P6 no longer moves because of OQ6 (no redirect) — the R9 re-gold list shrinks to what the hub/OQ7 card changes.
- Y10 (`labor-ui.tsx` LaborCardView, reverted): not requested as an ORACLE-EDIT in this round; preprod-1 PP1-ST2 / h4.3 S1.7 were left as they are for that file. If the controller wants Y10, name `labor-ui.tsx` in `VIS5E_FROZEN_SRC["preprod-1 PP1-ST2"]` (shared block on lanes B/C) and ask for the h4.3 S1.7 edit.

### Merge (union) notes
- `qc-hr-vis-5e-lib.mts`: all lane-A changes are inside the lane-A block (after `vis5eJudge`) — keep the block whole. Lanes B and C carry one extra **shared block** (inserted before `export type Hk`, byte-identical on B and C; lane A does not have it — take it from either).
- `qc-hr-vis-5e.mts`: lane A changed only its own registry line A-S9 + the A-N1 text.
- `qc-hr-vis-5-lib.mts` · `qc-hr-vis-5b.mts`: edited on lane A only (one new import line + the one check line each; lanes B/C have no change in these files) → take lane A's version.
- `qc-hr-vis-5d.mts`: lane A adds an import line after the vis-5-lib import (l.11) and changes the I4 line (l.567); lane C's earlier card-guard edit is on l.12 (the vis-5e-lib import) and l.163 — different, non-adjacent lines → a plain 3-way merge keeps both.
