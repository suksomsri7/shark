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
| L2 HR description on sys page (old text «ระบบพนักงาน HR») | A-S8 | RED |
| OQ6 / O6 / L5 leave page → /hr/requests | A-S9 | RED |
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
