# HR VIS-5e — independent visual review r1 (26 Nov 2026)

Read-only review of the merged build walk `/root/qc/hr-vis5e-merged/` (1,709 cells, builds 3ddea94c3 / e439b7202) plus the lane press folders. No code, server, DB or git writes. Scratch crops only under `/tmp/v5e-vr1-*/`. Picture paths are relative to `/root/qc/hr-vis5e-merged/` unless they start with `/`.

## VERDICT: FIX REQUIRED

- **Confirmed privacy blockers: 0.** One blocker-class question needs a controller ruling (R0, payrollSelf).
- **Fix-now: 16** (3 of them fail the ticket's own acceptance lines in brief §9: NATIVE-PICKER 0, EN-THAI 0, buttons that always refuse).
- Cosmetic list → follow-up.
- No regression seen against the accepted VIS-5a–5d states or the mockups on any page family.

## R0 — payrollSelf (walker INV-LEAK ×29): what the viewer really sees

Viewer definition (read-only lookup): `scripts/hr-qc-env.mts:199-206,287` — `payrollSelf: { role: "STAFF", keys: PAYROLL_KEYS }` where `PAYROLL_KEYS` = `hr.payroll.read/create/approve/pay/reverse` + `hr.payadjust.request/approve/reject` …; matrix `walk-hr-matrix.json:17` `"PS": { money: true, pii: "payroll", selfEmployee: "koy" }`. So this viewer is a **full payroll officer who also has an employee row (ก้อย)**, not a "self-pay only" viewer.

| cell | what is on screen |
|---|---|
| `cov-11a-payroll-open/payrollSelf-1440x900-th.png` | Same page as the owner: whole-shop run มิ.ย. 2569, tiles (net ฿1,071,389.96 · 13 people · SSO · WHT −฿359,908.04), all 13 rows with base pay / SSO / PND1 / net (พี่เก่ง 32,000 · น้ำฝน 16,000 · … · ใหญ่ 1,250,000 · own row ก้อย 20,000), totals row, buttons «ดึงชั่วโมงทำงาน» «ดึงข้อมูลใหม่» «รายการเพิ่ม/หัก» «ยืนยันชั่วโมง» «อนุมัติรอบนี้», all seven payroll sub-tabs. |
| `cov-12-slip-admin/payrollSelf-1440x900-th.png` | Another employee's payslip (น้ำฝน · ฿15,200 · KBank •••4321). |
| `cov-05-attendance-day/payrollSelf-1440x900-th.png` | Only «ปฏิทินการลงเวลาของฉัน · ก้อย»: own empty November grid, own correction buttons. No team table, no other names, no pay data, no recompute / clock-for-others. **Not a leak.** |
| `cov-01-hub`, `cov-02-employees`, `cov-03-employee-namfon`, `cov-10-requests`, `cov-13a-report-register` (payrollSelf) | Shop labour card, all 22 employees, other people's pay items with amounts, another profile with masked id/SSO/bank + Pay tab, full register (visible columns: code, name, sex, nationality, birth date, age, current address, start date, position; columns right of the scroller edge not seen). |
| `cov-20-me-pay`, `cov-21-me-slip` (payrollSelf) | Own pay only (฿19,125 on a 20,000 salary). |
| `cov-14-settings`, `cov-15-law` (payrollSelf) | 404. |

Reading: the app is consistent with the keys this viewer holds; the 29 INV-LEAK rows come from inventory rows that list `payrollSelf` under `hiddenFor`. The review rule "payrollSelf sees only their own pay" holds on the "me" pages only. **Ruling needed:** either (a) PS = payroll officer → correct the inventory `hiddenFor` rows (and cov-05 self-calendar ids), or (b) a self-pay-only role is intended → then cov-11a / cov-12 / hub / register are a leak and this becomes a BLOCKER. Not introduced by VIS-5e (same cells flagged in the h5.1 walk per the merge note). No viewer holding only a self-pay right exists in the walk.

## Roles / privacy sweep (no violation seen)

- **manager (no payroll):** pay run shows only «งวดนี้มีรอบจ่ายแล้ว (ร่าง) — รายละเอียดของรอบนี้ไม่เปิดให้บัญชีของคุณ»; reports fall back to time/leave/OT (3 chips); adjust view = stock form + own requests, no amounts; profile: national id / SSO / bank «ซ่อน — เฉพาะผู้ดูเงินเดือน», no Pay tab, documents tab refused by text, edit form has no sensitive block; requests: «Pay item 0».
- **manager-branch:** 15 people of สาขาหัวหิน (borrowed person shown as «สาขาอื่น»), same hiding; pay run shows names + minutes only (rule C4), no money; hub has no labour card.
- **leave-read:** all 22 people, id/SSO/bank hidden, no Pay tab, no edit/PIN/LINE, no add.
- **staff:** hub = two link cards; profile URL lands on own «ข้อมูลของฉัน»; me pages show own data only; "on shift with you" = first name, position, shift.
- **member:** one text card; **kiosk:** one «เปิดจอลงเวลา» card.
- **payroll-branch:** own-branch rows + «ไม่รวมพนักงานที่คุณไม่มีสิทธิ์ดูค่าจ้าง 3 คน»; no bank/filing/opening tabs; no Approve.
- **MK / MKB / MP (settings):** pay tab as read-only text with reason lines; only the owner sees the source account number and can issue API keys; MP sees shop payer details (company data) read-only.
- **Refusals:** all 37 `refusals/r-*.png` are the same bare 404 page (1 opened, 36 md5-identical; HTTP 404 in results.jsonl) — no names, counts, data, stack trace.
- To confirm (not a finding): date of birth and the **contact** address (`addressLine`, e.g. «88/12 ถ.เพชรเกษม») are visible to manager / manager-branch / leave-read on panel and profile (`02-employees-panel/manager-branch-1440x900-th.png`, `02-employees-panel-more/leave-read-1440x900-en.png`). It is not the house-registration address. No profile in the seed has a house-registration value to prove that field hidden.

## FIX-NOW (ranked)

| # | picture | wrong | right | file hint |
|---|---|---|---|---|
| 1 | `14-settings/owner-1440x900-th.png`, `owner-390x844-th.png`, `manager-branch-1440x900-th.png`; `14v-settings-holidays/owner-1440x900-th.png`, `owner-390x844-en.png` | Settings page still has native fields: shift start/end show «--:-- --» (12-hour placeholder), holiday date shows «mm/dd/yyyy» on th and en. 186 NATIVE-PICKER cells; brief §9 requires 0. | C0 components (24 h; «14 พ.ย. 2569» / "14 Nov 2026"). | `src/app/app/sys/[id]/hr/settings/page.tsx:327,535` — no lane owns it |
| 2 | `14v-settings-holidays/owner-1440x900-en.png`, `owner-390x844-en.png`, `manager-branch-1024x768-en.png`, `14k-settings-keys-holidays/manager-payroll-1440x900-en.png` | en page: list dates «13 เม.ย. 69», «15 มิ.ย. 69»; heading "Holidays 2569"; button "Add public holidays for 2569". Also th and en: heading year 2569 next to a year field holding «2026». | en: "13 Apr 2026", "Holidays 2026"; th: field shows 2569 (submits C.E., like the tax-year ruling). | same page (holiday card) |
| 3 | `/root/qc/hr-vis5e-b-final/press/flows-final/H-ytd-before-th.png`, `H-ytd-after-th.png`; `press/B-flows/H-ytd-after-en.png` | Opening balances: each person's fold has a black «บันทึก» and «ไม่มีรายได้ก่อนใช้ระบบ»; pressing either answers «ไม่มีสิทธิ์ใช้งานส่วนนี้» / "You do not have access to this section" to the owner, nothing stored. Only «บันทึกทั้งหมด» works. Pre-existing on session/hr; builder's merge note §5 has the cause and a patch. | Per-person save stores the row, or the two buttons are not drawn until the action is fixed. | `payroll-opening-ui.tsx:131,134` · `payroll-opening-actions.ts:62` (actions = lane D) |
| 4 | `02-employees-add/owner-1440x900-th.png`, `owner-390x844-th.png`; `02-employees-add-nonowner/manager-390x844-en.png` | Add-employee card is a popover covering half the search box, the branch/department filters, the ended switch and the first 4 rows (at 390 also the sub-tabs). VIS-5c hand-over item, not done. | Card in flow (pushes the list down) or a modal with backdrop. | `ui.tsx` HrEmployeesSection |
| 5 | `press/C-press2/p2-roster-manager-en-publish-sheet.png` | en roster publish dialog has a Thai «ยกเลิก» button beside "Publish" (the leave bulk dialog is right: "Cancel / Confirm"). The generate dialog looks the same in code; no picture. | "Cancel". | `roster-ui.tsx:504-513` (ConfirmDialog gets no cancel label) |
| 6 | `11v-payroll-view-hours/owner-1440x900-th.png` (en same) | Hours view: top table says น้ำฝน «21 วัน · 168:00» for มิ.ย. 2569; the block «การเข้างานประกอบการจ่าย» says «ทำงาน 0 ชม.» for the same person and period (and everyone else) and lists a second month (พ.ค. 2569) that was not selected. O15 only partly done. | One period (the selected one) and agreeing figures, or a line saying the second block counts stored clock results only. | `payroll-ui.tsx` (attendance part) / `attendance-pay-ui.tsx` |
| 7 | `11b-payroll-bank/payroll-branch-1440x900-en.png` (also 390 th) | Payroll-branch on the bank-file view gets an empty page: sub-tab strip with nothing selected, no card, no message. | A no-access line or a redirect to the pay run. | `hr/payroll/page.tsx` (view=docs) |
| 8 | `09-leave/staff-1440x900-th.png`, `cov-09-leave/payrollSelf-1440x900-th.png`; `09-leave/owner-390x844-th.png`, `owner-390x844-en.png` | Leave form: on th 1440 the reason input is ~70 px wide (placeholder «เช่น พา») and «+ ยื่นใบลา» drops to its own row; at 390 the reason placeholder is cut («เช่น พาลูก», "e.g. taking my child to the doct"). en 1440 is fine. | Reason on its own full-width row, button beside/below. | `ui.tsx` HrLeaveSection |
| 9 | `02-employees/owner-390x844-th.png`, `-en.png`; `02-employees-ended/owner-390x844-en.png` | 390 cards: branch hidden behind «…» («EMP-009 · บาริสต้า · …»); name link still 165×20 (walker WARN `hr-people-name-*`, 5c-N3); ended row squeezes code + chip + «Open full profile» on one line. | Secondary line wraps; name link min-height 44; link on its own line. | `ui.tsx` card rows |
| 10 | `02-employees/owner-1024x768-en.png`, `02-employees-panel-widths/owner-1280x800-en.png` | en search placeholder cut: «Search name · code · pl», «… phor». | Shorter en placeholder. | `hr.people` en |
| 11 | `01-hub/owner-1440x900-en.png` (ต้น row; also th, 1024, manager-branch) | Leave-row bar text cut mid-word: «กะบ่าย 12:00–20:00 · ลา». Y4 fixed for normal rows only. | Bar = shift + time; leave type stays in the status column. | `hub-ui.tsx` barText |
| 12 | `11a-payroll-open/manager-branch-1440x900-en.png`, `manager-branch-390x844-th.png`; `13c-report-time/owner-1440x900-th.png` | Raw minutes: "10080 min / นาที" on the manager-branch run table; time report mixes `0`, `18` and «1 ชม. 0 นาที» in one column under headers "(นาที)". | "168 h" / «168 ชม.»; one format per column. | `payroll-run-ui.tsx:500` · `reports-ui.tsx` |
| 13 | `09-leave/owner-1440x900-th.png`, `08-kiosk/owner-1440x900-en.png`, `08-kiosk-pin/kiosk-1440x900-th.png` | Leave and kiosk pages sit in a ~675 px column, so at 1440 the HR tab strip breaks into two rows beside an empty half screen. Kiosk O9 partly done: PIN dots fixed; no clock/date/branch header; right half empty (lane C handed it to lane A; lane A does not list it). | Tab strip at full content width; kiosk header + full width — or a ruling that O9 width/header is debt. | `hr/leave/page.tsx`, `hr/kiosk/page.tsx`, `KioskClock.tsx` |
| 14 | `cov-01-hub/member-1440x900-th.png`, `cov-01-hub/kiosk-1440x900-th.png`, `/root/qc/hr-vis5e-a-final/press/hub-member-en.png` | Plain member and kiosk still see the shell link «จัดการการเชื่อมระบบ →» above the no-permission card (the card itself is right: no link, no count, no names). | No link for a viewer who cannot manage connections (ruling: shell file). | `src/app/app/sys/[id]/page.tsx` (HR branch) |
| 15 | `03-employee-namfon-history/owner-1440x900-th.png`, `03-employee-bow/owner-1440x900-th.png`, `02-employees-panel/owner-1440x900-th.png` | th pages show English «Onboarding checklist», «Onboarding ค้าง», «Offboarding» beside Thai «เริ่มรายการรับพนักงานใหม่». (Controller asked the reviewer to point at it.) | Thai heading — wording ruling, th values are frozen. | `src/messages/th/common.json:707` |
| 16 | `02-employees-delete-confirm/owner-1440x900-th.png`, `-en.png` | State never reached: the picture is only the `?q=EMP-W06` result row. No picture of the remove confirmation exists anywhere in the walk. | Fix the matrix placeholder, re-shoot (tool owner). | walker matrix |

Known, outside HR, already on the owner list: «กลับหน้าแรก» on the unlinked "me" page lands on a 500 for a plain member (`/root/qc/hr-vis5e-c-final/press-home/member-th-after-press.png`; `src/app/app/page.tsx:61`).

## COSMETIC → follow-up

Language / wording
- en plurals: "1 times", "1 days" (`01-hub/owner-1440x900-en.png`, `06-attendance-month/owner-1440x900-en.png`), "+ 1 days leave" (`04-roster/owner-1440x900-en.png`), "1 shifts affected" (`10-requests/owner-1440x900-en.png`), "1 changes" (roster publish dialog), "downloaded 1 times" (`11b-payroll-bank/owner-1440x900-en.png`).
- en law references «ม.32, ม.57», «ม.41 วรรคสี่» on the leave presets while other en cards say "s.76" (`14x-leave-presets-open/manager-branch-1440x900-en.png`) — OQ8-like ruling.
- en register: red "fields still empty" chips are Thai statutory column names (`13a-report-register/owner-1440x900-en.png`) — ruling whether OQ8 covers chips.
- en leave page shows a leave type twice in two languages ("Vacation" / «ลาพักร้อน · 6.0 days left») (`09-leave/owner-1440x900-en.png`).
- Draft banner «ร่าง · เตือน 11» versus box «ต้องตรวจ 11 รายการ» and totals «ตรวจ 11»: two words for one count (`11a-payroll-open/owner-1440x900-th.png`).
- Staff sees «ใบลารออนุมัติ (0)» and subtitle "approve / file leave" (`09-leave/staff-1440x900-th.png`); staff corrections back button "Calendar per person".
- History: action button on an approved run is labelled «จ่ายแล้ว / Paid» (reads as a status).
- Known, not counted: `/app/approvals` body Thai on en; «ยื่นโดย» on en; shell sidebar and system title «พนักงาน» Thai on en; back-link 44 px.

Dates / numbers
- th year format mixed inside one card/sentence: «พ.ย. 2569 ถึง 25 พ.ย. 69» (labour card, `01-hub/owner-1440x900-th.png`); «ยื่นเมื่อ 26 พ.ย. 69» beside «งวด พ.ย. 2569» (`10-requests/owner-1440x900-th.png`); OT field «27 พ.ย. 2569» above list «2 ธ.ค. 69»; law page «1 ม.ค. 68». Ruling: is the 2-digit short form accepted on th lists.
- en month spelling mixed on one page: «11 Sept 2026» / «Ended 30 Sept» versus «14 Sep» / «30 Sep 2026» (`02-employees/owner-1440x900-en.png`, `03-employee-bow/…en` vs `03-employee-fai/…en`) — `src/lib/ui/date.ts:25` (en-GB "Sept") vs another formatter.
- Yearly payroll report on th: field and title show «2026» (`press/B-flows/L-o17-payroll-year.png`).
- Raw «(03-31)» carry-over expiry in the leave-type row (`14v-settings-leave/owner-1440x900-en.png`); Thai placeholders with C.E. year «เช่น สำเนาบัตร 2026», «2026-Q4».
- Money without ".00" in lists (not tables): «฿180,580» beside «฿1,451,613.33» in history; «+฿500», «−฿150» in adjust; «90,000.00» without ฿ in the ytd summary.
- Empty date/time fields show a bare «—» with no prompt or icon (leave, OT, profile edit, `19b-me-form-leave/staff-390x844-th.png`) — this is the O11 complaint, half done.
- Drawer-open / 1024 table hides WHT so rows do not add up on screen (ใหญ่ 1,250,000 − 875 → 889,216.96; `11a-payroll-open/owner-1024x768-en.png`, `11d-payroll-drawer-big/owner-1280x800-th.png`) — Y18; owner chose OQ1 (a); the interim "incl. SSO/tax" hint was not added.

Layout
- Cut placeholders / values: OT-rate «Empty = statu» / «ว่าง = ตามกฎห» (`11v-payroll-view-profiles/owner-1440x900-en.png`); adjust note «e.g. Saturd»; PIN placeholder at 390 (`02-employees-menu/owner-390x844-th.png`); settings selects «Personal leav», «…RD registratic» at 1024/390 (V5 done only at ≥1440).
- 390: hours table «สาย» cell on 4 lines and status column off-screen (`11v-payroll-view-hours/owner-390x844-th.png`); pay-setup 5,462 px; requests en 5,546 px with batch bar on 3 rows; attendance-day cards ~380 px (3,505 px page); drawer-open run page 3,287 px; hub and request batch buttons stack; schedule editor two rows per day; fallback date selects wrap; leave strip "Unlimited" touches tile borders; leave date inputs 156×42; sticky "Send request" covers the balance summary; settings side menu and module tabs do not scroll the selected item into view (VIS-5d N3 not done).
- 13b at 1024/390: sticky «Net pay» column covers the «Deductions» header; time report table cut at 1440 with no scroll cue (declared scroller).
- 1280–1366: «Show ended» switch on its own row with panel open (5c-N2 half done); probation strip title two lines; drawer reason breaks mid-word («ยังไม่กรอกยอดยก / มา»); totals label two lines.
- Hub: tile text «ปอ starts…», due-soon sub-line «…73 days o…»; en buttons «Plan shifts / + Employee» drop to a second row on another day; manager-branch left column empty ~300 px; now-line through bar text; pay-item checkboxes on the hub grey without a visible reason line (requests page has one).
- Requests 1440: type chips wrap with "Certificate" alone; batch buttons at (0) look active.
- Profile: LINE chip wraps to 2 lines at 1440/390; gap before «บันทึกเพิ่มเติม»; manager's lifecycle card blank band; eye icon beside empty «—»; s.113 fields "View only" but look editable.
- Settings (VIS-5d hand-overs not done): M3 rule labels 3–4 lines at 1024 en; M4 holiday rows of MB off-grid; M5 intro line in view-only; V2 «Remove» no padding; M1 template editor label 3 lines at 390; holiday rows 2 lines at 1024; bank preset label wrap.
- Roster: unpublished dot over «ปิดร้าน» chip; O2 day header still «7 คน» with chip only where short (lane C footnote).
- Dialog title/body right-aligned in the legacy reverse confirm (`/root/qc/hr-vis5e-b-final/press/flows-final/B3a-legacy-reverse-dialog.png`).
- Seed hygiene: «labor % ทั้งเดือน 3358.9%»; staff cells show a pending certificate request and LINE link dated walk day.

## Brief items seen in pictures

**Group 1 language** — DONE: L1 L2 L3 L4 (`01-hub/owner-1440x900-en.png`), L5 (`09-leave/owner-1440x900-en.png`, `08-kiosk-pin/kiosk-1024x768-en.png`), L7 (`11v-payroll-view-adjust|profiles|history|hours/owner-1440x900-en.png`), L8 (`03-employee-namfon-edit/owner-1440x900-en.png`), L9 (`press/A/bulk-reject-confirm-manager-en.png`), 5c-N1 PIN block (`02-employees-menu/manager-branch-1440x900-en.png`), L10 hub/inbox/profile/leave OT list/law/me pages ("Filed 26 Nov 2026", "2 Dec 2026 15:00–17:00", "As of 26 Nov 2026"), L11 (`11a-payroll-open/payroll-branch-1440x900-en.png`), OQ10 approvals count + link (owner "HR requests waiting: 10 →", manager 5; staff/member none — `16-approvals/manager-390x844-en.png`, `cov-16-approvals/member-1440x900-th.png`). NOT DONE: settings holiday dates (fix 2), roster dialog cancel (fix 5). Body of `/app/approvals` still Thai (known).

**Group 2 dates** — DONE: D1 (`11v-payroll-view-adjust/owner-1440x900-th.png`), D2 (press `B3a`), D3 period label (row dates CAN'T TELL), D4 (`11b-payroll-bank/owner-1440x900-th.png` «งวด ต.ค. 2569 · จ่าย 31 ต.ค. 2569»), D5 («ปีภาษี (พ.ศ.) 2568 พ.ศ.» / "2025 AD"), D6 («ถึง 31 พ.ค. 2569»), D8 (names on chips), D9 register + monthly (yearly title C.E. on th), D10 worked time («56 ชม. 14 นาที»; late/early columns mixed — fix 12), D11 everywhere except the settings page (fix 1), D12 (`03-employee-bow/owner-1440x900-th.png`). CAN'T TELL: D7 (no rows in seed).

**Group 3 layout** — DONE: Y1 at 1024 on every family (wraps to two rows, nothing cut), Y2 (profile tabs, request chips, report chips), Y3, Y5, Y6, Y7, Y8, Y9 («วันนี้» on another day: `01-hub-rostered/owner-1440x900-th.png`), Y10, Y11 (card), Y12 (`11a-payroll-open/owner-1024x768-en.png`), Y13 (390 heights 2,681 th / 2,783 en), Y14 («—» for ปุ๋ย and old runs), Y16 (1280–1536), Y17 (฿1,250,000.00 not clipped), Y19 (closed 1440), Y20. PARTLY: Y4 (fix 11), Y15 (card content-height; sticky not judgeable from a full-page shot). NOT DONE: Y18 (accepted exception under OQ1 (a)?).

**Group 4 behaviour** — DONE: B1 (inbox reasons on requests; batch «ยังไม่ได้เลือก»; stock-take; register fields "View only"; apikeys; me leave form), B3 ("Marked as paid", «กลับรายการแล้ว»), B4 («ร่าง · พร้อมอนุมัติ», press `A1c`), B5/OQ9 («ร่าง · ต้องแก้ 1 · เตือน 10», press `A6b-th`; walk shows «ร่าง · เตือน 11» / "Draft · 11 warnings"; no en picture with both parts), B6 (framed flash), B9 (`11d-payroll-drawer-pb/payroll-branch-1440x900-th.png`), B10, B12 (`17-me-today/staff-390x844-th.png`). By eye only: B7. Not accepted this round: B8.

**Group 5 other** — DONE: O1 («รวม 360 ชม.» once), O4 at 1440, O5 (no recompute in cells, legend swatches), O7, O10 (today page strip), O12, O13 (picture), O16 (2,158 px at 1440, was 4,526), O17 (SSO «−฿875.00», WHT «−฿328,993.75», monthly + yearly; «รายการหัก» all ฿0.00 so sign unseen; monthly tax report not opened), O6 page kept. PARTLY: O9 (fix 13), O11, O14 (−฿150 still on both cards, now with a linking chip; owner sees «ยังไม่มีระบบคลังสินค้าที่ใช้ได้ในร้าน»), O15 (fix 6). NOT DONE: O2. CAN'T TELL: O3 (seed has no method).

**VIS-5c hand-overs** — DONE: PIN en, count line, probation «แผนก» / «ขาด 0», History tab wraps, pager + page 2, dept/branch dropdown inside the page, panel for MB/LR/PB, `?add=1` non-owner, date fields, D12, daily/hourly/contact profiles. NOT DONE: add card over filters (fix 4), 5c-N3 + 390 card (fix 9), en placeholder (fix 10), switch wrap at 1280, LINE chip wrap, notes gap, manager lifecycle blank, checklist squares + board note, mixed onboarding wording (fix 15), 3-layer title (debt). CAN'T TELL: delete confirm (fix 16).

**VIS-5d hand-overs** — DONE: N4, N5, V1 (th), V3, V4, V5 (≥1440), M6 (mostly), MK/MKB/MP evidence, open states (`15x-law-more-rows`, `14x-bank-preset-open`), draft label kept. NOT DONE: N3, M3, M4, M5, V2, holiday rows at 1024; M1 partly.

## Coverage — pictures opened

| family | opened |
|---|---|
| hub (01-*, cov-01) | 18 |
| employees list / panel (02-*, 02k, cov-02) | 42 |
| profile (03-*, 03k, cov-03) + press | 75 |
| roster / attendance day + month / corrections / kiosk / leave / requests / approvals + press | 71 (8 / 7 / 5 / 4 / 7 / 10 / 9 / 5 + 13 press + 3 mockups) |
| pay run / drawer / x1–x4 / bank / slip admin + press | 52 (13 / 9 / 7 / 4 / 8 + 10 press + 1) |
| payroll views (adjust, docs, history, hours, profiles, ytd) + reports ×3 + press | 62 |
| settings tabs + law + API keys + press | 74 |
| me pages + cov + press (+ refusals) | 88 viewed; 36 refusals and 12 cov cells compared by md5/pixels only |
| **total** | **≈ 480 distinct pictures viewed** (+ 8 re-opened by the lead reviewer as cross-checks: cov-11a PS, cov-12 PS, 14-settings th, holidays en, add card, PB bank, hours, staff leave form) |

Method: seven parallel reading passes, one per family, each starting from the FAIL/WARN cells in `results.jsonl`, then owner 1440 th + en per state, then 1024 en / 390 th / 390 en and non-owner viewers per family; tall pictures read as native-resolution crops.

## Not verified

- States without the required owner pair opened: `03-employee-namfon-edit-en` (both cells), `02-employees-pager`, `01-hub-rostered-branch` (payroll-branch only); x1–x4, 11d-390/-click/-pb, x5 and all cov-* have no en cells.
- Side panel of the register at 1024 / 390 (walker saw `hr-people-panel`; pictures show only the highlighted row).
- Remove-confirmation dialog; roster generate dialog; PinField on an en page at profile level; a disabled `hr-life-offboard-access`.
- Tap sizes: taken from walker numbers or judged by eye, not measured.
- Sticky behaviour (drawer, submit bars) — full-page shots cannot show it.
- Register columns right of the scroller edge (whether a national-id / SSO column is there for payroll viewers); a profile with a house-registration address value.
- Reports not walked: leave, OT, monthly tax ("stays positive"), yearly tax, wage payment record. D7 rows, «รายการหัก» sign, O3 method: no seed data.
- Profile, attendance, leave, requests at 1280 / 1366 / 1536 (no cells); 1024-th on most families.
- Lane press pictures in `hr-vis5e-{b,c}-final` predate the merge (Thai tab strip on en); only the merged-build press pictures count for the merged state.
- Real Firefox / WebKit date-field fallback (stubbed in press shots); successful mobile clock-in after refresh; whether «จัดการการเชื่อมระบบ →» refuses a member when pressed.
- Roughly 1,200 of the 1,709 cells were machine-checked only.
