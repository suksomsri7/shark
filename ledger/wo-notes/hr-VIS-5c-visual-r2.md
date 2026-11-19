# HR VIS-5c — visual QC r2 (register 02-employees* · profile 03-employee-*)

Reviewer: read-only picture review, 19 Nov 2026. No code changed, no server, no DB, no git write. Judged from the PNGs in `/root/qc/hr-vis5c-r2/` (P = this prefix), the mockup `ledger/design-hr/02-employees.png`, and a few source/seed lookups in `/root/projects/shark-hr` (branch wip/hr-vis-5bc).

**Verdict: ACCEPT WITH NOTES.** No privacy finding, no blocker. Every r1 A/B finding is fixed or covered by a controller ruling. The main state (list + open panel) now follows mockup 02 in layout, order and Thai wording, inside the ruled exceptions. What remains is cosmetic and is listed in §8 for VIS-5e; three of those items (N1–N3) are small enough to fix before merge if the controller prefers, none of them blocks.

Pictures opened by eye: 62 of 339 (list in §9). The rest were not opened; for them I rely on the walker counters in `results.jsonl` (296 cells, all HTTP 200; FAIL only EN-THAI from base module tabs / avatar initials / 3 staff cells).

## 1. r1 findings (§7 of the r1 note) — status

| r1 | Status | Evidence |
|---|---|---|
| A1 panel state at 1440 broken (columns, 3-line chip, mid-word breaks, short card, strip content, footer) | **FIXED** (within ruled exceptions) | `02-employees-panel/owner-1440x900-th.png`, `…-en.png`: full-height drawer flush right with left border + shadow, footer at the bottom; every cell one line; chip «ทดลองงาน · 11 วัน» one line; title «โบว์ · EMP-009 · บาริสต้า» one line; strip «⚑ ทดลองงาน · ครบ 29 พ.ย. (อีก 11 วัน)» + «เริ่ม 31 ส.ค. 2569 · 90 วัน · สาย 0 · ขาด 3 · OT 0 ชม.» + «ประเมิน ›»; «แก้ไข» on the «ข้อมูลส่วนตัว» heading. Reduced columns (name/code · position/dept · branch · status · ⋯) and footer link «เปิดโปรไฟล์เต็ม →» = ruled. |
| A2 evidence gap (ended, leave badge, ⋯ menu, tabs, LR viewer) | **FIXED** | `02-employees-ended/*`, `02-employees-ended-switch/*`, `02-employees-menu/*`, `03-employee-namfon-{docs,schedule,leave,pay,history}/*`, `02-employees/leave-read-*`, `03-employee-namfon/leave-read-*`; ต้น carries «ลาวันนี้» in every register picture. |
| B1 fold | **FIXED** | 1440: first row y≈395, 53 px rows → 9 full rows (`02-employees/owner-1440x900-th.png`); 1024: y≈435 → 6 rows (`…-1024x768-th.png`); 390: cards from y≈448, 61 px → 6 cards th, 5 en (`…-390x844-{th,en}.png`). |
| B2 390 en profile tabs collide | **FIXED** | `03-employee-bow/owner-390x844-en.png`, `03-employee-namfon/manager-390x844-en.png`: labels separated, strip scrolls. |
| B3 en edit form body Thai | **FIXED** | `03-employee-namfon-edit/owner-1440x900-en.png`, `…/owner-390x844-en.png`: legends, labels, options, help text, placeholders all English. |
| B4 label renames | **FIXED** | «PIN POS», «เปลี่ยน PIN», «บันทึก», filter «แผนก ▾», tiles «Onboarding ค้าง» / «Offboarding», «Onboarding checklist», «ประเมิน ›» (`02-employees-panel/owner-1440x900-th.png`, `03-employee-bow/owner-1440x900-th.png`, `03-employee-namfon-edit/manager-branch-1440x900-th.png`). Column «รหัส PIN» stays = declared exception (a), F16.4. |
| B5 contract-end chip | **FIXED** | เจ = «สัญญาถึง 30 พ.ย.» / «Contract until 30 Nov» in `02-employees/owner-1440x900-{th,en}.png`. |
| B6 probation banner (position, button name, stats) | **FIXED** | `03-employee-bow/owner-1440x900-th.png`: banner is the first item under the tabs, «ประเมิน ›», stats line present; same wording as the panel. |
| B7 «แก้ไข» placement + mid-word titles | **FIXED** | same pictures; 390 title one line (`03-employee-bow/owner-390x844-th.png`). |
| B8 1024 chips / mid-word / en branches | **FIXED** | `02-employees/owner-1024x768-{th,en}.png`: all one line. |
| B9 ⋯ menu taller than the viewport | **FIXED** | `02-employees-menu/owner-1440x900-th.png`, `…/owner-1024x768-en.png`, `…/owner-390x844-th.png`: delete in the first row, schedule collapsed, menu ≈ 490 px. (Opened on row 2 it ends at y≈990, i.e. below a 900 px fold, but it is in the page flow and scrolls; delete is always on screen.) |
| B10 clean seed | **FIXED** | No «QCV5cPress…» row in any walk picture opened; header 9 + 5, tab «ทั้งหมด 14», summary «แสดง 14 คน · สาขาหัวหิน 9 · สาขาสวนผึ้ง 5» agree. The press employee appears only in `press/3b-menu.png`, `press/2-edit-save.png` (expected there). |
| B11 filter row, header tail, type sub-line, footer summary | **FIXED** | `02-employees/owner-1440x900-th.png`: search · สาขา · แผนก · switch, no «ค้นหา» button; tail «— ทะเบียนลูกจ้างตามกฎหมายแรงงานออกจากหน้านี้»; type line 2 for payroll viewers only; summary line. «+ ยืมตัวมา N» absent = ruled. |
| C/P14 module tab not highlighted on the profile | **FIXED** | every `03-*` picture: «พนักงาน» tab active. |
| C/P4 extra «ชื่อเล่น» row, mixed date styles in one card | **FIXED** | `03-employee-bow/owner-{1440x900,390x844}-th.png`. |
| C items deferred by the controller (R6/P8, P5, R13, P6, R15, Thai dates on en from base, LINE pill wrap, 12-hour inputs, back link, 41 px inputs, add card overlay, empty lifecycle card, legend divider, note gap, faint arrow, R14, C4, C5) | **NOT FIXED — as ruled (VIS-5e)** | still visible, see §8. |

## 2. Main state vs mockup (list + panel, owner, th, 1440 and 1536)

Pictures: `02-employees-panel/owner-1440x900-th.png`, `02-employees-panel-widths/owner-1536x864-th.png`.

Matches the mockup: title + black «+ พนักงาน»; count line «2 สาขา · … 9 คน · … 5 คน — ทะเบียนลูกจ้าง…»; five status tabs with counts in the mockup's order; search placeholder «ค้นชื่อ · รหัส · เบอร์»; pill «สาขา: <value> ▾»; pill «แผนก ▾»; switch «แสดงที่สิ้นสุด»; avatar + bold name + code; position/department two-liner; outlined «ทำงาน», blue «ทดลองงาน · 11 วัน», grey «ลาวันนี้», grey «สัญญาถึง 30 พ.ย.»; selected row tint + blue left bar; summary line under the table; «ต้องจัดการ» with four tiles. Drawer: avatar, «โบว์ · EMP-009 · บาริสต้า», ×, six tabs in the mockup's order and wording, blue probation strip with flag + black «ประเมิน ›», «ข้อมูลส่วนตัว» + «แก้ไข», rows เบอร์ อีเมล บัตร ปชช. ปสส. ธนาคาร วันเกิด ที่อยู่ with masks and eyes on ID and SSO only, «Onboarding checklist 5/7» with bar and two bold open items, «เชื่อมระบบ» with «บัญชี SHARK» and «PIN POS · ✓ ตั้งแล้ว · เปลี่ยน PIN».

Ruled differences, confirmed as described: footer link «เปิดโปรไฟล์เต็ม →» only; reduced columns beside the panel; «ลาวันนี้» without type; no «ยืมตัวมา N»; phone unmasked (shown «—», seed has no phone); column header «รหัส PIN» (visible without the panel).

Differences not ruled (all small):
- D1 Strip title wraps to two lines at 1440 («ทดลองงาน · ครบ 29 พ.ย.» / «(อีก 11 วัน)»), one line at 1536. Stats line wraps to two lines at both sizes («… ขาด» / «3 · OT 0 ชม.» at 1440 — the break falls between a label and its number). Mockup: both on one line.
- D2 Header sub-line «สาขาหัวหิน · บาร์»; mockup «พิมพ์ชนก ใจดี · สาขาหัวหิน · แผนกบาร์» (legal name is seed-dependent; the «แผนก» prefix is not).
- D3 Checklist: round read-only ticks + «จัดการรายการ →» instead of squares + board footnote (controller: VIS-5e).
- D4 Connections: two rows; «ระบบจอง» / «CRM» absent (owner list). No LINE row in the panel (the profile has one).
- D5 «ต้องจัดการ»: no flag icon, sub-title «เปิดสร้างการ์ดในบอร์ดงานได้ที่หน้าตั้งค่า», Offboarding tile «5 ข้อ» (mockup «ครบ») — base component, VIS-5e.
- D6 Page title appears three times (shell «🧑‍💼 พนักงาน», module tab, h2) — R15, VIS-5e.
- D7 Type line 2 reads «รายเดือน» for every row, including มิ้นท์ («รายวัน / รายเดือน») and เจ («พาร์ทไทม์ / รายเดือน»). Seed lookup: `scripts/seed-hr-qc.mts:268` creates monthly pay for everyone, so this is seed data, but it means the DAILY / HOURLY labels are **not pictured** and the visible pairs look contradictory.
- D8 Drawer 400 px at 1440, 440 px at 1536 (mockup 460) — follows from the sidebar exception.

## 3. Per size and language

**1440 th/en, no panel** (`02-employees/owner-1440x900-{th,en}.png`): 9 columns, one line per cell, nothing clipped. en: UI labels English; Thai only in data (names, positions, branch names, checklist item names) and in base parts (module tabs, shell title, tile dates «โบว์ · 29 พ.ย.»).

**Panel 1280 / 1366 / 1440 / 1536** (`02-employees-panel-widths/*`, `02-employees-panel/owner-1440x900-*`): table stays left of the drawer in all eight pictures, ⋯ column inside the frame, no cell under the panel.
- 1280 th **and** en: the «แสดงที่สิ้นสุด» switch drops to its own row and the count line wraps to two lines (`…/owner-1280x800-{th,en}.png`). Builder declared this for en only.
- en 1280–1440: search placeholder cut («Search name · code · phoı»); panel tabs: «History» is off the strip at 1280 and cut to «Hi» at 1440 with no scroll hint (`02-employees-panel/owner-1440x900-en.png`). Complete at 1536.

**1024 th/en** (`02-employees/owner-1024x768-{th,en}.png`): 6 columns (start date dropped, type folded into the code line, account under PIN); one line per cell; module tabs wrap to a second row (base). en: search placeholder cut («Search name · code · pl»). `?emp=` at 1024 only highlights the row (`02-employees-panel/owner-1024x768-th.png`), as designed (panel ≥ 1280).

**390 th/en** (`02-employees/owner-390x844-{th,en}.png`, `…/manager-branch-390x844-th.png`, `…/payroll-390x844-en.png`): cards one line each, no overlap, no page h-scroll. The meta line is cut with «…» whenever the chip is long: โบว์ and เจ lose the branch completely («EMP-009 · บาริสต้า · …»), en loses it on most rows. Not a mid-word clip, but information is dropped. Ended row at 390 en: «EMP-010 · พนัก…» squeezed between chip and «Open full profile» (`02-employees-ended-switch/owner-390x844-en.png`).

**Profile 1440 / 1024 / 390** (`03-employee-bow/owner-{1440x900,390x844}-{th,en}.png`, `…/owner-1024x768-en.png`, `03-employee-namfon/*`): two columns at 1440, one at 1024/390; banner one line at 1440/1024, title and stats wrap at 390 (acceptable at that width; «ขาด / 3» split again). Nothing clipped or overlapping. LINE chip still wraps inside its pill («ผูก LINE แล้ว · ผูกเมื่อ 18 พ.ย. / 2569») at 1440 and 390; en chip carries a Thai date («Linked on 18 พ.ย. 2569») — both already VIS-5e.

**Thai UI labels on English pages**
- **⋯ menu, en:** PIN block is Thai — label «PIN ลงเวลาเอง (4-6 หลัก)», placeholder «ตั้งไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน», button «บันทึก PIN» (`02-employees-menu/owner-1024x768-en.png`, `…/manager-branch-1440x900-en.png`). Source: hard-coded literals in `src/lib/modules/hr/PinField.tsx:25,30` (base component, outside the brief's file list; the oracle's V9 excludes it). Same pattern as r1 B3. → N1.
- Base, already deferred: module tabs, shell title, tile dates, LINE chip date.
- From `hr.people`: none seen.

**Touch targets at 390** (walker TAP-44 + pictures): name link in a card is 165×20 px and is the only way into the profile for editors (`hr-people-name-*`); back link 358×20; schedule checkboxes 20×20; edit-form inputs 41 px high; module tabs 38 px (base). ⋯, ›, eye and «แก้ไข» (44 px high) are fine. Add-form and ⋯-menu inputs look ≥ 44.

**Other states**
- Add form (`02-employees-add/owner-1440x900-th.png`, `…/owner-390x844-en.png`): tidy 2-column card, full-width name input. It floats over the filters and the first rows at 1440 and now also over the tabs/filters/first cards at 390 (VIS-5e item).
- Ended tab / switch (`02-employees-ended/owner-1440x900-th.png`, `02-employees-ended-switch/owner-1440x900-th.png`): ฝ้าย greyed, «สิ้นสุด 30 ก.ย.», «ปิดแล้ว» ×2, link «เปิดโปรไฟล์เต็ม»; with the switch on, «ทั้งหมด 15» and «แสดง 15 คน · … · สิ้นสุด 1» agree.
- Tabs: documents (owner form / manager notice «เอกสารพนักงานเป็นข้อมูลอ่อนไหว…»), schedule (payroll read-only table; owner editor), leave (balances table), pay (link card only), history (checklist + notes + «สิ้นสุดการจ้าง» + ม.113 card) — orderly, no clipping. Schedule editor at 390 en: each day takes two rows and the time fields are cut («07:00 Al», «03:00 Pl») (`03-employee-namfon-schedule/owner-390x844-en.png`) — native 12-hour input, VIS-5e.
- History tab: manager sees a card with blank space above a lone «สิ้นสุดการจ้าง» (`03-employee-namfon-history/manager-1440x900-th.png`); payroll sees the two ม.113 fields as input boxes with no save button and no hint they are read-only (`…/payroll-1440x900-en.png`, walker DISABLED-NO-REASON); th heading «Onboarding checklist» sits over the button «เริ่มรายการรับพนักงานใหม่» (`…/owner-1440x900-th.png`). History-tab banner (base) writes «ครบ 29 พ.ย. 69» while the general-tab strip writes «ครบ 29 พ.ย.» (`press/5b-review-link-top.png`).
- Edit mode: full-page captures draw the sticky footer mid-form (capture artefact); real position confirmed by `press/2-edit-save.png` («บันทึก · ยกเลิก · บันทึกแล้ว · สิ้นสุดการจ้าง» at the viewport bottom).

## 4. Privacy by role — no finding

| Viewer | Pictures opened | Salary / rate | ID · SSO · bank | House-reg. address | Scope |
|---|---|---|---|---|---|
| Owner | register, panel, profile, edit, tabs | none; pay-type word only | masked by default; full values only in `?edit=1` (ruled 5c-1) | only as an empty field in the edit form | all 14 |
| Payroll (all) | `02-employees-panel/payroll-1440x900-th.png`, `03-employee-namfon/payroll-1440x900-th.png`, schedule, history, pay 390 | none; pay tab = link card | masked, no eye, no edit (ruled) | not shown | all 14 |
| Payroll-branch | `02-employees/payroll-branch-1440x900-th.png`, `03-employee-namfon/payroll-branch-1440x900-en.png`, `-edit/payroll-branch-1024x768-th.png` | none; เจ (other home branch) gets **no** pay-type line | masked, no eye; `?edit=1` = read view | not shown | 10 = 9 หัวหิน + เจ |
| Manager (all) | `03-employee-namfon/manager-390x844-en.png`, docs, leave, history | none; no pay tab; no type line 2 | «ซ่อน — เฉพาะผู้ดูเงินเดือน» ×3 | not shown | — |
| Manager-branch | `02-employees-panel/manager-branch-1440x900-th.png`, `03-employee-bow/manager-branch-1440x900-th.png`, `-edit/manager-branch-1440x900-th.png`, menu en, ended 1024, register 390 | none | «ซ่อน» ×3; edit form has no sensitive block | not shown | 10 = 9 หัวหิน + เจ |
| Leave-read | `02-employees/leave-read-1440x900-th.png`, `03-employee-namfon/leave-read-1440x900-th.png`, `-edit/leave-read-1440x900-th.png` | none; no type line 2 | «ซ่อน» ×3 | not shown | 14, read-only (› rows, no +, no ⋯, no edit) |
| Staff | `03-employee-namfon/staff-1440x900-th.png` | none | none | none | redirected to own «ข้อมูลของฉัน» |

Scope note: branch-scoped viewers list เจ (home branch สวนผึ้ง) with the branch shown as «สาขาอื่น». Seed lookup `scripts/hr-qc-env.mts:266`: `borrowedTo: "huahin"` — a borrowed-in person, so this is inside scope, not a leak. No other out-of-branch employee appears in the scoped pictures.

Evidence contamination: none in the walk pictures opened (no «QCV5cPress…», counts 14 = 9 + 5 everywhere).

## 5. Builder's §2 "remaining differences" — judgement

| Item | Judgement | Reason |
|---|---|---|
| Title shown 3× (R15) | defer VIS-5e | controller already deferred; shell + module-tab are base |
| Reduced columns beside the panel; panel 380/400/440 px | acceptable as declared | ruled sidebar exception; nothing clips or wraps |
| 1024 = 6 columns (start date dropped) | acceptable as declared | brief planned 7; the 7th overflowed; folded data is still visible |
| Type line 2 only for payroll viewers; no ฿, ยืมตัว, CSV, kiosk hint; account yes/no | acceptable as declared | rulings / owner list |
| «ลาวันนี้» | acceptable as declared | ruling 5 |
| ⋯ menu, schedule one click deeper | acceptable as declared | no mockup; fixes B9 |
| ต้องจัดการ icon / sub-title / «5 ข้อ» / Thai tile dates on en | defer VIS-5e | frozen base component |
| en 1280 with panel: search placeholder clipped, switch wraps | defer VIS-5e (N2) | cosmetic; note it also happens in th at 1280 and the placeholder is also cut at en 1024 and en 1440 |
| Name links 20 px tall | defer VIS-5e (N3 if cheap) | TAP-44 on the main phone entry to a profile |
| Panel sub-line without legal name / «แผนก» | defer VIS-5e | name is data-dependent; prefix is a one-word wording gap |
| Strip title/stats wrap at 380–440 px | defer VIS-5e | follows from the panel width; ask for no break between a label and its number |
| Panel footer link | acceptable as declared | ruled |
| Checklist read-only round ticks + «จัดการรายการ →» | defer VIS-5e | controller already deferred (R6/P8) |
| Connections without ระบบจอง / CRM / role text | acceptable as declared | owner list, ruling 5c-5 |
| en panel tabs: «History» scrolls off at 1280–1440 | defer VIS-5e | works, but no visible scroll hint |
| Profile banner full-width card | acceptable as declared | mockup has only the drawer; position under the tabs is right |
| Extra «การจ้างงาน» block, note gap | defer VIS-5e | useful content; gap is cosmetic |
| SSO hospital, one-line address | acceptable as declared | no field / seed data |
| «บัญชี LINE» row; LINE chip Thai date on en | defer VIS-5e | already deferred |
| Sticky footer only in edit mode | acceptable as declared | brief §4 |
| Native mm/dd/yyyy and 12-hour inputs | defer VIS-5e | ruling 5c-3 |
| 390: active module tab scrolled out of view | defer VIS-5e | base |

## 6. Could not verify (no picture)

- Pager (14 people < 20), «แสดง a–b จาก N คน».
- Department dropdown open or with a department selected; branch dropdown open; search results by eye (only the press shot).
- Pay-type labels «รายวัน» / «รายชั่วโมง» on line 2 (seed is monthly for everyone).
- Panel for manager (all), leave-read and payroll-branch; panel on an employee without probation; panel for เจ as seen by a branch-scoped viewer.
- Register without panel at 1280 / 1366 / 1536.
- `?add=1` for non-owners; add-form validation error.
- Delete confirm dialog; a removed («ลบแล้ว») row and its restore control; PIN error state.
- Staff on the register URL.
- Profile of an ended employee (ฝ้าย) and of the contract employee (เจ) — the non-probation LifecycleBanner on the general tab.
- Employee with phone, e-mail, emergency contact, multi-part address, long name / position / department.
- Hover / focus states; real scroll behaviour of the tab strips and of the ⋯ menu's internal scroll.
- 277 of the 339 pictures were not opened (mostly the 1024 / 390 / en repeats of states checked at one size); `--clicks primary` and the refusal sweep were not run by the builder.
- Whether the walker's HTML/RSC PII scan is sound — relied on its zero BLOCKER count.

## 7. Notes that could be fixed before merge (optional, none blocks)

- **N1** en ⋯ menu shows Thai PIN label / placeholder / button. `02-employees-menu/owner-1024x768-en.png`. Right: «Clock-in PIN (4–6 digits)», English placeholder, «Save PIN». Needs a ruling because `PinField.tsx` is a base file.
- **N2** 1280 with panel: switch on its own row, count line on two lines (th and en). `02-employees-panel-widths/owner-1280x800-th.png`. Right: one filter row as at 1366.
- **N3** 390 card name link 20 px tall. `02-employees/owner-390x844-th.png`. Right: ≥ 44 px target (or the whole card row tappable).

## 8. Moves to VIS-5e

1. N1–N3 if not fixed now.
2. Strip title / stats wrapping in the drawer; no break between «ขาด» and its number (D1).
3. Drawer sub-line «แผนก» prefix / legal name (D2).
4. en: search placeholder clipped at 1024 and beside the panel; «History» tab off the strip with no hint at 1280–1440.
5. 390 cards: branch lost behind «…» on rows with long chips; ended row squeeze.
6. Checklist squares + board footnote (R6/P8); mixed wording «Onboarding checklist» / «เริ่มรายการรับพนักงานใหม่» on the history tab.
7. ต้องจัดการ icon / sub-title / Offboarding «5 ข้อ»; Thai dates on en in tiles, LINE chip; history-tab banner date style «29 พ.ย. 69» vs «29 พ.ย.».
8. Title shown three times (R15).
9. LINE pill wrap; unlabelled gap before «บันทึกเพิ่มเติม»; empty lifecycle card for the manager (edit mode and history tab); legend divider.
10. Payroll history tab: ม.113 fields look editable with no save button.
11. Add card overlaying filters / tabs (1440 and 390).
12. Native date and 12-hour time inputs (schedule editor at 390 cuts «07:00 Al»); edit-form inputs 41 px; back link 20 px; schedule checkboxes 20 px.
13. Seed: give มิ้นท์ / เจ their daily / hourly pay type so line 2 can be pictured (D7); add an employee with phone / address / > 20 people for the pager.

## 9. Pictures opened

`02-employees/`: owner 1440 th+en, 1024 th+en, 390 th+en · leave-read 1440 th · payroll-branch 1440 th · payroll 390 en · manager-branch 390 th.
`02-employees-panel/`: owner 1440 th+en, 1024 th · payroll 1440 th · manager-branch 1440 th.
`02-employees-panel-widths/`: owner 1280 th+en, 1366 th, 1536 th+en.
`02-employees-menu/`: owner 1440 th, 1024 en, 390 th · manager-branch 1440 en.
`02-employees-ended/`: owner 1440 th · manager-branch 1024 th. `02-employees-ended-switch/`: owner 1440 th, 390 en.
`02-employees-add/`: owner 1440 th, 390 en.
`03-employee-bow/`: owner 1440 th+en, 1024 en, 390 th+en · manager-branch 1440 th.
`03-employee-namfon/`: owner 1440 th · leave-read 1440 th · payroll 1440 th · payroll-branch 1440 en · staff 1440 th · manager 390 en.
`03-employee-namfon-edit/`: owner 1440 en, 390 en · manager-branch 1440 th · leave-read 1440 th · payroll-branch 1024 th.
`03-employee-namfon-pay/`: owner 1440 th · payroll 390 en. `-docs/`: manager 1440 th · owner 1440 en. `-history/`: manager 1440 th · payroll 1440 en · owner 1440 th+en. `-leave/`: manager 1440 th. `-schedule/`: payroll 1440 th · owner 390 en.
`press/`: 2-edit-save, 3b-menu, 5b-review-link-top.
