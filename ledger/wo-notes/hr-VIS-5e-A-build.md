# HR VIS-5e — lane A builder · PAUSED 20 Nov (controller stop: quota)

Tree /root/projects/shark-hr · wip/hr-vis-5e-a · base e2831c861 · commits 8e55d1eda (main) · fix (reasonLabel key + Y10 revert) · fix (TAP-44 44 px buttons + quota col 460).
DONE: L1 hrTabsFor via hr.nav (hrTabs byte-identical) · L2/L3 sys page desc + link (narrow aSysLineOk hunk) · L2 kiosk/leave desc · L4 hub link cards (hr.hub.links) · L5 old leave/kiosk/clock in hr.legacy · L9 PinField + BulkLeaveApprovals (+B1/B10 visible reason) · L10 dates locale-aware (InboxBatch · lifecycle dayLabel = D12 · law-ui · profile LINE chip) · D11 HrDateField/HrTimeField (leave form · schedule · offboard) · Y1 wrap on 6 pages · Y2 chips · Y3 month card left when no board · Y4 bar text · Y5 line-clamp · Y6 select-all label · Y7 · Y8 legend · OQ7 no-access card hr-hub-noaccess (no link/count) · OQ10 approvals one code hunk + import hunk («คำขอพนักงานรอตัดสิน {n} รายการ →» · count via listInbox, only canOpenInbox) · B1 inbox/lifecycle reasons · O7.
STOPPED: OQ6 leave→requests redirect — old leave page has on-behalf leave filing, leave history, own balance, OT form/revoke/cancel, approved-leave impact that /hr/requests lacks; viewers with only hr.leave.request get 404 on /hr/requests. A-S9 stays RED.
REVERTED: Y10 (labor-ui LaborCardView, not the pinned HrLaborCard) — turned preprod-1 PP1-ST2 + h4.3 S1.7 red; diff in scratchpad/v5eA-log/y10-labor-ui.diff.
NOT DONE: Y9 (title already says วันนี้/today) · B8 (PageHeader has no className; sys link class line outside aSysLineOk) · O8 · 5c/5d handed-over items (profile title layers, checklist wording, ม.113, N4/N5/M1/V1–V4) · settings/law page "As of … พ.ย. 69" (VIS-5d file).
SUITES SEEN (forced, before last fix commit): vis-5e 46/48 (A-S3 ORACLE defect, A-S9 STOP) ×2 + unforced same · vis-5a 42 · 5c 43 · priv-2 47 · priv-3b 20 · leave-3 53 · h4.3 45 · preprod-1 57 · hf-hr-privacy 194 · picker 52 suites all green except h0.5 67/71 (qc4.sh child wrapper, as C0) + nav-functions S5 (known HOTEL/BOOKING) · priv-3 27/28 S4 only · vis-5b 32/34 S5 S6 · vis-5d 27/28 I4 · fitness 54/54 + fitness-hr 9/9 both modes · typecheck exit 0 (first commit).
ORACLE-EDIT requests: (1) vis-5e A-S3 aNorm blanks object literals `{…}` → base literals «เข้า/ออกงาน + ประวัติ» «รายชื่อ + เพิ่มพนักงาน» «โปรไฟล์ + รอบจ่าย + สลิป» (base ui.tsx:1060-1063) not found; search raw text too. (2) vis-5b S5 + vis-5d I4: Thai literal kept on sys page lines 90/100 (required by R4/R8) — accept aSysLineOk hunks. (3) vis-5b S6: hr-hub-* ids with wo VIS-5e rows (hr-hub-noaccess).
priv-3: only S4 red; P2/P6/P8/N1–N4 green (no redirect made).
BUILD/WALK/PRESS: build 1 OK on :3271 · walk of lane-A states done → /root/qc/hr-vis5e-a (401 cells; lane-A findings fixed in the last commit, others belong to B/C/VIS-5d files) · pictures of hub/member card/approvals/leave/law checked · rebuild after last commit NOT done · REAL PRESSES NOT RUN (script ready /tmp/v5eA/press.mts: leave filing native+fallback, bulk approve, schedule native+fallback, PIN, hub batch, approvals link, member hub, clock-in, offboard).
LEFT RUNNING/SEEDED: nothing — server :3271 stopped, seed-hr-walk --down residue 0, no build of this lane running.
NEXT: rebuild :3271 (wait for no other next build, Mem ≥17 GB) → seed-hr-walk up → re-walk 09-leave,10-requests,05-attendance-day → run press.mts (iso + qc-hr.sh + gate lock, from tree root) owner+manager th/en → seed down → typecheck once → final notes (item table) → commit.

# RESUMED 20 Nov (takeover builder) — log
Start head c03c2be14 (oracle takeover commit on 079469157). Rulings applied: OQ6 = leave page stays (no redirect in the tree: `grep redirect hr/leave/page.tsx` = none; A-S9 green) · OT-list Thai dates on the en leave page = deferred to the priv-3 re-gold round (not touched) · Y10 not re-applied (oracle notes do not say the checks accept it).
## Commit 4d1daaddd (code, 5 files, every hunk `HR VIS-5e · A ◂`)
| item | file | what | check |
|---|---|---|---|
| B8 (HR sys link) | `sys/[id]/page.tsx` link line (same narrow aSysLineOk hunk as L3) | HR branch wraps the text in `inline-flex min-h-11 items-center` (the `<a>` is a flex item ⇒ 44 px); other modules unchanged | A-S8 · vis-5b S10 green · walker TAP-44 |
| O8 (density part) | `InboxBatch.tsx` card class | request page cards use the hub's `gap-2 p-3` | pictures 10-requests |
| L10 (found on the picture) | `overview-ui.tsx` quota title | year C.E. on en («Team leave quota 2026»), B.E. on th unchanged | picture 10-requests en |
| 5d-N4 | `lifecycle-ui.tsx` settings card (2 number inputs · 2 selects) | value text ink colour (labels stay muted) | vis-5d 28/28 · picture 14v-settings-life |
| 5d-V1 | `law-ui.tsx` SSO table header | a header without a space (Thai) keeps `whitespace-nowrap` ⇒ no cut inside «ฐานต่ำสุด»; en headers still wrap | vis-5d L1 green · picture 15-law 1366 |
| 5d-M6 / V4 | `law-ui.tsx` dayText + Approved | date uses no-break spaces ⇒ never wraps inside the date | picture 15-law 1024 |
First attempt at V1 (a span per word) turned vis-5d L1 red (text extraction adds a space between spans) → replaced by the class switch above before the commit.
## NOT done (reason)
- B8 back links «← พนักงานทั้งหมด» / «← <ชื่อระบบ>» (20 px): rendered by the shared `src/components/ui/PageHeader.tsx` (`back` = {href,label}, no className) — not a lane file (C3 default: only if PageHeader accepts a className). Needs a ruling: optional `backClassName` on PageHeader (shared component, 1 hunk) or leave.
- O8 holiday card + OT/late rule card on the request page: a new data surface (`listHolidays` / `getOtPolicy` read on a page whose viewers include branch managers and payroll viewers) with no viewer-matrix check in the oracle (COMMON §C.2), plus a rights condition the brief leaves open («ถ้าผู้ดูมีสิทธิ์หน้าตั้งค่า — ไม่งั้นลิงก์» = a link to a page the viewer cannot open, against LANES "a control whose action would refuse the viewer is not shown"). Not built; needs an oracle item + ruling.
- «As of 20 พ.ย. 69» on the en statutory page: `hr/settings/law/page.tsx:63` (`formatThaiDate`) — that page is excluded from lane A (`A_NOT_PAGES`, `laneOf` = null ⇒ a lane-A hunk there is refused by A-S1 and by vis-5d). ORACLE-EDIT request below.
- 5c: profile title in 3 layers (page header + tabs + `ProfilePageHeader` in people-ui = lane C; which layer goes = design ruling) · checklist wording mix (`hr.life.*.onboarding` th value is the BASE text «Onboarding checklist»; changing it = new Thai wording, not allowed without a ruling) · ม.113 field (`HrRegisterCard` lives in `reports-ui.tsx` = lane B).
- 5d: N5 (labor card for MB = `labor-ui.tsx`, frozen by preprod-1 PP1-ST2 + h4.3 S1.7 — same collision as Y10; engine / deduction-rule cards = lane B files; a reason line also needs new Thai wording) · M1 + V3 (`TemplateRowsEditor.tsx` — in no lane's file list) · N3 / V5 / M3–M5 (settings page / other lanes' cards).
- Y9: card title already says «วันนี้ / today» (previous builder) · Y10: reverted, open (diff `scratchpad/v5eA-log/y10-labor-ui.diff`).
## Commit e584eed4e — walker fix
`overview-ui.tsx` request page grid `…_460px` → `…_472px` (en quota table 434 px > 426 px inner width = FAIL HSCROLL-EL at 1440 en ×3). Re-walk of 10-requests on the rebuilt head: HSCROLL-EL gone. Side effect seen on the picture (10-requests owner 1440 en): the left column is 12 px narrower, so the top batch bar («Select all decidable · Nothing selected · Reject · Approve») and the Branch / Waiting filters now wrap to two rows at 1440 en (th fits). Cosmetic, not fixed (would need a third build).
## Suites (forced, lane wrapper) — full list on 4d1daaddd, named list again on the final src head e584eed4e
- qc-hr-vis-5e 48/48 forced ×2 + unforced 48/48 (both heads) · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-2 47/47 · priv-3b 20/20 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · hf-hr-privacy 194/194.
- Picker (`# LEAN`, 51 suites + seed-hr-qc 34/34): all green except the known reds — h0.5 67/71 (S6.2 S6.4 S6.5 S6.7 wrapper debt) · qc-nav-functions S5 (HOTEL / BOOKING) · priv-3 27/28 (S4). 65 suite runs, 62 exit 0. Logs `scratchpad/v5eA2/c-*.log`, `d-*.log` (untracked).
- fitness 54/54 + fitness-hr 9/9, with and without env (on 4d1daaddd; e584eed4e changes one class value).
- Typecheck once on e584eed4e: exit 0 (includes the oracle writer's edited `.mts` files).
## Build / walk
- Build 1: src 4d1daaddd (BUILD_ID AxjABDglmBOD2nxIxXjPM, stamped 4f5a89016 = notes-only commit on top). `seed-hr-walk --down` (residue 0) → up (complete) → `--selftest` 30 checks, failed [] → walk 26 states / 482 cells (th + en · 1440/1024/390 + 1280/1366/1536 where the matrix lists them) into `/root/qc/hr-vis5e-a` BEFORE any press.
- Build 2: e584eed4e (BUILD_ID f6e3CPPpUeQQGAl_h01b1) → re-walk of 10-requests only (30 cells). So 25 states carry build-1 pictures; the src difference is the one class value above.
- Pictures opened by me: 20 walk pictures (hub owner 1024 en · hub-rostered owner 390 th · hub payroll 1440 th · member hub · requests manager 1440 en (build 1) + owner 1440 en (build 2) · leave owner 1440 en · approvals owner 1440 en · profile history owner 1024 en · profile staff 1024 en · employees ⋯ menu owner 1440 en · kiosk owner 390 en · attendance day owner 1024 en · report register owner 1024 en · settings life owner 1440 th · law owner 1366 th / 1280 th / 1024 th / 1024 en) + 1 press picture. Not every cell was opened.
### Walker FAIL findings left (482 cells) — owner of each
| finding | where | owner |
|---|---|---|
| EN-THAI «ต · น · ป …» (avatar initials of Thai names) | 01-hub · 05-attendance · 02/03 profile pages | data (names) — walker allow list (tool owner) |
| EN-THAI «พ.ย.» | 09-leave (OT list, `HrOtSection` pinned by priv-3 S3 — deferred by ruling) · 15-law / 15x («As of …», `settings/law/page.tsx:63`, not a lane-A page) · 03-employee-namfon as staff + 06-attendance-month (`line-ui` / `attendance-ui`, lane C) | ruling / ORACLE-EDIT / lane C |
| EN-THAI seed note «ค่าเสียหาย:» · shift names · register headers (OQ8) · whole `/app/approvals` page (L13, out of scope; the lane-A link is en) | 10-requests · 04-roster · 13a · 16-approvals | data / owner ruling / other RUN |
| NATIVE-PICKER | `EmployeeProfileForm` (03-edit) · `hr-corr-time` (05/06) · `hr-ot-form` (09-leave, `ot-ui.tsx`) · `hr-report-period` (13a/13c) | lanes C / B |
| DISABLED-NO-REASON | `hr-register-*` (reports-ui, B) · `hr-roster-rule-*` (C) · `hr-kiosk-submit/break` (KioskClock, C) | lanes B / C |
| ISO-LABEL | 13a register table (reports-ui, B) · roster demand panel (C) | lanes B / C |
| HSCROLL-EL | report tables 13a / 13c (B) | lane B |
| TAP-44 FAIL | `hr-people-search-go` sr-only 1×1 (people-ui, C) · «ดู» 43×44 (attendance-ui, C) | lane C |
| INV-LEAK `hr-att-slot-*` hiddenFor staff | 06-attendance-month | lane C / tool |
No FAIL left in a lane-A file. No PAGE-CRASH / CLICK-ERROR / RAW-ERROR / PRIVACY blocker in the run (blockers []).
## Real presses (Chromium via puppeteer, POST not blocked; script untracked in the session scratch dir; log `/root/qc/hr-vis5e-a/press/press.jsonl` 39 rows + pictures)
Zero crash pages, zero 5xx, zero pageerror, zero «Functions cannot be passed» in all 39 rows; server log clean.
| press | viewer · lang | result (stored value checked in the lane DB) |
|---|---|---|
| old leave page: file leave on behalf, native date field | owner th · manager en · owner th ×2 | overlay «31 ธ.ค. 2569» / «1 Jan 2027» · HrLeave rows with the picked dates, PENDING |
| leave form in fallback mode (type support stubbed) | owner en | 2 selects + year box → hidden ISO 2027-01-02 → stored |
| bulk approve / bulk reject (BulkLeaveApprovals, confirm dialog) | owner th / manager en | disabled reason «ยังไม่ได้เลือก» / «Nothing selected» · APPROVED / REJECTED stored |
| schedule editor HrTimeField native / fallback | owner en / manager th | 08:15 → startMin 495 · fallback selects → hidden 08:45 → startMin 525 |
| PinField (⋯ menu) | manager th | PIN set (pinHash present) · «ตั้ง PIN แล้ว» |
| kiosk page: name → PIN pad → clock | owner th (right PIN) / manager en (wrong PIN) | attendance +1, result line / refusal «PIN ไม่ถูกต้อง» (action messages stay Thai, OQ3-2) · submit disabled until 4 digits |
| hub inbox (selectable): batch approve · batch reject with reason | owner en / owner th | Y6 label «Select all decidable» → «เลือกแล้ว 1 รายการ» · leave APPROVED · OT REJECTED · result box |
| request page: approve one · reject one with reason (confirm disabled until a reason) · top batch bar · 22 filter links | manager en · owner th · owner en · manager-branch th · payroll en | APPROVED / REJECTED / APPROVED stored · every filter page 200 |
| approvals page HR link (OQ10) | owner th · manager en · member th · staff en | «คำขอพนักงานรอตัดสิน 11 รายการ →» / «HR requests waiting: 6 →» lands on /hr/requests · member / staff: no link |
| hub as plain member (OQ7) | member th / en · manager th | card only, 0 HR links · manager: no card |
| clock in / clock out for someone (attendance) | owner th / manager en | HrAttendance +1 each |
| offboard date field (lifecycle) | owner en | endDate 2026-11-20 · ENDED |
| lifecycle settings save (5d-N4 inputs) | owner en · manager th | lead days 21 saved and shown · value colour rgb(10,10,10) · manager: no form (read-only values) |
| links: every HR tab, hub cards, B8 «Manage connections →» (44 px high) | owner en 1024 · manager th 390 · staff en 1440 · payroll th 1024 | 44 links, none ≥ 400, no crash |
Press-script mistakes (mine, not the product): first run selected hour "08" in the fallback (option values are unpadded) → empty hidden → server stored its default 09:00; fixed and re-pressed (525 stored). First bulk-reject attempt found no pending leave; re-pressed after filing two.
### Seen while pressing (not fixed)
- InboxBatch result line prints the request id instead of the name when the decided card is no longer in the refreshed list («ลา · cmwpfsb0…»); `nameOf = byId.get(id)?.employeeName ?? id` is BASE behaviour (e2831c861 line 211). Lane-A file, not a brief item — needs a ruling (small fix: keep the names of the sent ids).
- en leave history shows «ยื่นโดย <ชื่อ>» for leave filed on behalf: the string is built in `hr/privacy.ts:217` (DTO, no lane).
- Kiosk wrong-PIN refusal is Thai on the en page (action result, OQ3-2 = stays Thai).
## Clean-up
Server :3271 stopped (acc-v2-serve stop, pid file). `seed-hr-walk --down` after the presses: walk rows removed, residue 3 = base rows the presses changed (HrLeave · HrOtRequest · HrWorkSchedule) → `seed-hr-qc` re-run (34/34, tenant rebuilt) → `--down` residueCount 0 · `--dry-run` manifest null · foreignWalk users [] law 0. Tree clean (scratchpad/ untracked).
## ORACLE-EDIT requests
1. «As of» date on the en statutory page: allow ONE lane-A hunk in `src/app/app/sys/[id]/hr/settings/law/page.tsx:63` (`formatThaiDate(...)` → locale-aware) — today `A_NOT_PAGES` (`scripts/qc-hr-vis-5e-lib.mts:81-84`) excludes the page, `laneOf` = null, so A-S1 and vis-5d refuse a marked hunk there.
2. (ruling, not an edit) B8 back links: `src/components/ui/PageHeader.tsx:13` renders `back` with a fixed class; a 44 px back link needs a hunk in that shared component.
3. (ruling) Y10 / 5d-N5 in `labor-ui.tsx`: preprod-1 PP1-ST2 + h4.3 S1.7 freeze the file (see oracle notes "ORACLE-EDIT round 20 Nov").
4. (ruling) 5d-M1 / V3: `TemplateRowsEditor.tsx` is in no lane's file list.
## §F self-check
1 no new page/route ✔ · 2 no tx code touched ✔ · 3 no scope code touched ✔ · 4 no dev text added (one BASE case reported above) · 5–9 n/a (no tx / migration / grant / rate-limit / event change) · 10 changed files ⊆ lane-A list, shared files one marked hunk each ✔ (A-S1, A-S8, A-S11 green).
## Who gains / loses access
Nobody: no gate changed in this round. (Earlier commits: plain members see the OQ7 note card; viewers who can open the inbox see a count + link on /app/approvals.)
## Not verified
Pictures of every cell (20 of ~1,500 opened) · Firefox/WebKit (fallback forced by stubbing type support) · presses at 390 except link navigation · OT form / OT decide buttons on the leave page (`HrOtSection` pinned; `ot-ui` lane C) · «Start onboarding checklist», add-note and other lifecycle buttons (not touched by lane-A hunks beyond dates) · 25 states were not re-walked on build 2.

# MOP-UP ROUND — builder (26 Nov 2026) · final build + walk + presses
Start: head 9fe0fcd48 (code of the mop-up already committed by the paused builder, no notes) · tree clean. Stale `next-server` :3271 from 20 Nov (pid 1630927 + parent pnpm 1630869, cwd = this tree) stopped by PID · `seed-hr-walk --down` → residueCount 0 (no base rows changed). No `src/` change in this round (head src = 9fe0fcd48): the true count before any edit was already **qc-hr-vis-5e 52/52**, so the work left was verification.
## Per item (files:lines → evidence → result)
| item | files:lines (9fe0fcd48) | evidence | result |
|---|---|---|---|
| A-S13 law «As of» date by locale | `sys/[id]/hr/settings/law/page.tsx:3,7,63` (getLocale + formatShortDate) | A-S13 green · press g6-law-asof: en «As of 26 Nov 2026» (owner, manager-branch), th «ข้อมูล ณ 26 พ.ย. 69» · pictures 15-law owner 1366 en, 15x MB 1024 th · walker: 15-law/15x no EN-THAI cell | done |
| A-Y10 scope note once on the labour card | `labor-ui.tsx:169` (month line hidden when the bottom note says the same count) | A-Y10 green · press g6-hub-labor PB th/en: month block has no smallGroup line, note block prints it once («Excludes 1 staff whose pay you cannot see»); owner: no note · pictures 01-hub-rostered-branch PB 1440 th, 01-hub PB 1440 en · preprod-1 57/57 + h4.3 45/45 + vis-5b 34/34 (accepting path of the marked labor-ui hunk now verified live) | done |
| A-S14 / 5d-N5 read-only reason line | `labor-ui.tsx:240` + `messages/{th,en}/common.json:2576` key `hr.labor.roNote` (th value = BASE text of `shopWide`, character for character) | A-S14 + A-S3 green · press g6-labor-settings-view: manager-branch en shows «Shop-wide setting — edited by an all-branch admin», owner/manager (all-branch, can edit) see the form and no line · picture 14-settings MB 1024 en | done |
| A-S15 inbox result line shows names | `InboxBatch.tsx:218-219,224` (names kept in a ref when sent; fallback «—», never the id) | A-S15 green · press G7 (list stays non-empty, decide the LAST card): manager en approve → card gone, result «Leave · น้ำฝน · Approved»; owner th reject → «ลา · ต้น · ไม่อนุมัติแล้ว»; idInResult false both · also requests-approve/reject + 390 approve: names, no id | done |
| 5d-M1 / V3 template editor | `TemplateRowsEditor.tsx:48,62,70,73,89` | vis-5d 28/28 · press G4 (owner th 390 · en 1024): days field + label + buttons on ONE row under the title (sameRowDaysButtons true, li ≈ 113 px), add/move/remove/save → reload equals the edited list, days 5 stored · pictures 14v-settings-life owner 390 th + 1024 en, g4-tpl-edit-th-390 | done |
| request page batch/filter bar on one row at 1440 en | `overview-ui.tsx:183` (grid back to `_460px`) · `:260,:275` (quota cells `px-1.5`) | pictures 10-requests owner/manager/payroll 1440 en: batch bar one row, Branch + Waiting filters one row · press g6-requests-bar owner en/th: batch rows 1 · walker 10-requests: no HSCROLL-EL / no FAIL on 1440 en | done |
## Suites (forced, lane wrapper; logs `scratchpad/v5eA3/*.log`, untracked)
qc-hr-vis-5e **52/52** forced ×2 + unforced 52/52 · vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-2 47/47 · **priv-3 27/28 (S4 only — lane normal: VIS-5e files/hunks + oracle edits are "not PRIV-3")** · priv-3b 20/20 · h4.3 45/45 · leave-3 53/53 · preprod-1 57/57 · hf-hr-privacy 194/194 · picker LEAN 52 entries (e2831c861..HEAD): all exit 0 except **h0.5 67/71 (S6.2 S6.4 S6.5 S6.7, known qc4.sh wrapper debt)** and **qc-nav-functions S5 (HOTEL 14 routes · BOOKING 2 routes, known)**; seed-hr-qc 34/34 · fitness 54/54 + fitness-hr 9/9 with env and with `env -u DATABASE_URL`.
Typecheck (MemAvailable 20.4 GB, ISO_MEM 14000M): first run exit 2 only on my untracked scratch press script (TS7006 in `scratchpad/v5eA3/press/*.mts` — tsconfig picks up scratchpad); `// @ts-nocheck` added to the scratch files → **exit 0** on head 9fe0fcd48.
## Build / walk (final build)
Build: waited Mem ≥ 17 GB + no other `next build` (01:29Z, 17.9 GB, none running) → `next build --webpack` heap 14336 → rc 0, **BUILD_ID vGJyFWUvFIdfLcjAJ0Cml = src 9fe0fcd48** → served :3271. `seed-hr-walk --down` (0) → up (complete) → `--selftest` 30 checks (15+/15−) failed [] → walk 43 states (31 named, prefix match adds the 02-employees-* family) th+en × 1440/1024/390 + matrix extra sizes → **884 cells** into the fresh folder `/root/qc/hr-vis5e-a-final/` BEFORE any press. blockers [] · 0 PAGE-CRASH / CLICK-ERROR / RAW-ERROR / PRIVACY.
### Walker FAIL table (final build) — none in a lane-A file
| finding | cells | where | owner |
|---|---|---|---|
| EN-THAI avatar initials / names / seed data («ต · น · ป …», «ป», «ฝ», «บ · ต», bow notes + checklist titles, «ค่าเสียหาย:» seed note, shift names) | ~280 | 01-hub · 02-employees-* · 03-* · 04-roster · 05 · 07 · 10-requests | data (walker allow list / tool owner) |
| EN-THAI «พ.ย.» | 9 | 03-employee-namfon as staff (`line-ui.tsx:17` bkkDate th-TH) · 06-attendance-month | lane C |
| EN-THAI «ธ.ค.» | 9 | 09-leave OT list (`HrOtSection` pinned by priv-3 S3, deferred to the union re-gold) | controller (HANDOFF-1121 §2) |
| EN-THAI register headers (OQ8 statutory) · whole `/app/approvals` page body (only the lane-A link is en) | 18 | 13a · 16-approvals | owner ruling / other RUN |
| NATIVE-PICKER | 544 | EmployeeProfileForm (03-edit) · `hr-corr-time` (05/06) · `hr-ot-form` (09-leave, ot-ui) · `hr-report-period` (13a/13c) · `hr-settings-shift-start/end` (14-settings) | lanes C / B / VIS-5d card |
| DISABLED-NO-REASON | 60 | `hr-register-nationality/benefits` (profile history, HrRegisterCard in reports-ui) · `hr-roster-rule-*` · `hr-kiosk-submit/break` | lanes B / C |
| ISO-LABEL | 225 | 13a register rows (B) · roster demand panel (C) | lanes B / C |
| HSCROLL-EL / HSCROLL-PAGE | 24 / 9 | 13a / 13c report tables (B) · 02-employees-dept/branch-open (people-ui, C) | lanes B / C |
| TAP-44 | 80 | `hr-people-search-go` sr-only 1×1 (people-ui, C) · «ดู» 43×44 (attendance, C) | lane C |
| INV-LEAK `hr-att-slot-*` hiddenFor staff | 6 | 06-attendance-month | inventory row (HANDOFF-1121 §2) |
| STATE-CLICK `hr-people-more-{emp.fill1}` not found | 18 | 02-employees-delete-confirm | walker/seed state (tool owner) |
Pictures opened by me (44): mop-up items — 15-law owner 1366 en, 15x MB 1024 th, 01-hub-rostered-branch PB 1440 th, 01-hub PB 1440 en, 14-settings MB 1024 en + owner 1440 th, 14v-settings-life owner 390 th + 1024 en, 10-requests owner/manager/payroll 1440 en + owner 390 th + MB 1024 th, press g7-result-approve-manager-en, g4-tpl-edit-th-390, g6-labor-settings-manager-branch-en · others — 01-hub owner 390 en, manager 1024 th, staff 1440 en, payroll 390 th, 01-hub-rostered-en owner 1440, 02-employees owner 1024 en, 02-employees-menu manager 1440 en, 02-employees-panel MB 390 en, 03-bow owner 1440 en, 03-history owner 1024 en + manager 390 th, 03-schedule owner 1440 en, 03-pay owner 1024 th, 03-leave manager 1440 en, 04-roster manager 390 en, 05-attendance-day owner 1024 en, 06-attendance-month staff 390 th, 07-corrections staff 390 en, 08-kiosk owner 390 en + MB 1440 th, 08-kiosk-pin kiosk 1024 th, 09-leave owner 1440 en + staff 390 en, 13c MB 1024 en, 14v-settings-rules manager 1024 en, 16-approvals manager 1440 en + owner 390 th.
Seen on pictures, not lane-A items (not fixed): roster 390 prints «Total 360 hrs» and «Total 360 h» (C) · manager 390 profile history shows an empty first card (5c hand-over, known) · hub right column at 1440 en wraps «Approve selected (0)» under «Reject selected» (hub compact InboxBatch; not part of the requested request-page bar item) · request-page quota header leaves a wide gap before «ลาพักร้อน» when one cell carries «left 5.0 · +1.0 pending» (cosmetic).
## Real presses (Chromium/puppeteer on the final build; script `scratchpad/v5eA3/press/press.mts` (untracked, in the tree); log `/root/qc/hr-vis5e-a-final/press/press.jsonl` 75 rows + 76 pictures)
Zero crash pages, zero 5xx, zero pageerror, zero «Functions cannot be passed» in every row; server log: 0 error lines.
| press | viewer · lang | result (stored in the lane DB) |
|---|---|---|
| leave page: file leave on behalf, native date | owner th · manager en | overlay «5 ม.ค. 2570» / «6 Jan 2027» · HrLeave rows PENDING with the picked dates |
| leave date fields in fallback (type support stubbed) | owner en | 2 selects + year box → hidden 2027-01-07 → stored |
| bulk approve / reject on the leave page | owner th · manager en | disabled reason «ยังไม่ได้เลือก» / «Nothing selected» · APPROVED / REJECTED |
| schedule HrTimeField native / fallback | owner en · manager th | startMin 495 / 525 |
| PinField (⋯ menu) | manager th | pinHash set · «ตั้ง PIN แล้ว» |
| hub batch approve / reject with reason | owner en · owner th | Y6 label · OT REJECTED · result «ล่วงเวลา (OT) · ต้น · ไม่อนุมัติแล้ว» |
| request page approve · reject (reason required) · batch · 22 filter links | manager en · owner th · owner en · manager-branch th · payroll en | APPROVED / REJECTED / APPROVED · every filter page 200 |
| **A-S15** decide the last card of a list that stays non-empty | manager en · owner th | names in the result line, never the id (above) |
| approvals HR link (OQ10) | owner th · manager en · member th · staff en | «คำขอพนักงานรอตัดสิน 11 รายการ →» / «HR requests waiting: 6 →» land on /hr/requests · member/staff: no link |
| hub as plain member (OQ7) | member th/en · manager th | card only, 0 HR links · manager: no card |
| clock in / out for someone | owner th · manager en | HrAttendance +1 each |
| kiosk name → PIN pad → clock | owner th (right PIN) · manager en (wrong PIN) | +1 attendance · refusal «PIN ไม่ถูกต้อง» (OQ3-2) · submit disabled before 4 digits |
| offboard date field | owner en | endDate 2026-11-25 · ENDED |
| lifecycle settings save | owner en · manager th | lead days 21 saved/shown · manager: no form |
| **extra: OT form on the leave page** (native date + 2 native times) | manager en · owner th · owner en · manager th | 4 rows PENDING, 18:00–20:00 → minutes 120 · «Saved / บันทึกแล้ว» |
| **extra: OT decide, row-scoped** | owner th approve + revoke with reason · manager en approve · manager th reject | APPROVED → CANCELLED (revoke) · APPROVED · REJECTED · cancel button not offered to a manager who filed for someone else (cancel = own request only — correct) |
| **extra: lifecycle buttons** (profile history) | owner en · owner th · manager th | start onboarding checklist → 7 tasks, tick task 1 (aria-pressed true), add note (stored, shown «Hidden from employee») · probation «pass» → ?life=ok · manager: no lifecycle controls (tasks 0) |
| **extra: presses at 390** | manager th · owner en · owner th | leave filed + bulk approved at 390 (no page h-scroll) · schedule 10:30 → startMin 630 · request approve → result «Pay item · เจ» · template editor full edit/save at 390 |
| links: every HR tab, hub cards, «Manage connections →» (44 px) | owner en 1024 · manager th 390 · staff en 1440 · payroll th 1024 | 44 links, none ≥ 400, no crash |
Press-script notes (mine, not the product): the first OT pass (G2) typed into the revoke reason box after approving and pressed Enter, so the owner's row went APPROVED → CANCELLED by revoke; re-pressed row-scoped (G8, above). G1 (decide the only remaining card) shows no result line because the page then renders the empty-list branch instead of InboxBatch (`overview-ui.tsx:227`, BASE behaviour) — re-proved with a list that stays non-empty (G7).
## Clean-up
`seed-hr-walk --down` after the presses: residue = base rows changed by presses (HrEmployee · HrLeave · HrOtRequest · HrPayAdjustment · HrWorkSchedule …) → `seed-hr-qc` 34/34 → `--down` residueCount 0 → again `--down` (no manifest) residueCount 0 · `--dry-run` manifest null · foreignWalk users [] · law 0. Server :3271 stopped (`acc-v2-serve.sh stop`, port free). Tree clean (scratchpad/ untracked).
## ORACLE-EDIT requests
None new. (Earlier rounds' requests are resolved by the 21 Nov oracle round.)
## Found, not fixed (needs a ruling — not a brief item)
- Request page: deciding the LAST remaining card of a filtered list removes the result line (the server re-render switches to the empty-list paragraph, `overview-ui.tsx:227-228`; BASE e2831c861:226). The outcome is stored correctly; only the confirmation disappears. Fix would be to keep `InboxBatch` mounted with an empty list (lane-A file, one marked hunk) — not done without an item/check.
## §F self-check
1 no new page/route ✔ · 2 no tx code ✔ · 3 no scope code ✔ · 4 no dev text added (roNote th = existing BASE value) ✔ · 5–9 n/a · 10 changed files ⊆ lane-A list (+ the narrow law-page hunk) ✔ (A-S1 / A-S8 / A-S11 / A-S13 green).
## Who gains / loses access
Nobody (no gate changed). Read-only viewers of the labour settings card now see one reason line.
## Not done / not verified
- Not accepted this round (debt, untouched): PageHeader back-link 44 px · «ยื่นโดย» Thai on en (`hr/privacy.ts:217`) · O8 · O5 link · OT-list Thai dates on the en leave page (priv-3 S3 re-gold).
- Firefox/WebKit not run (fallback forced by stubbing input type support) · mobile self clock-in success path (no HrClockSite in the lane DB) · 1,709 matrix shots exist; 884 cells walked for lane-A states, 44 pictures opened by me — the rest only machine-checked.
