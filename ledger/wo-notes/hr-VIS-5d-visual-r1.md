# HR VIS-5d — visual QC r1 (settings `/hr/settings?tab=*` · law table `/hr/settings/law`)

Reviewer: read-only picture review, 19 Nov 2026. No code changed, no server, no DB, no git write. Judged from the PNGs in `/root/qc/hr-vis5d-r2/` (P = this prefix), mockup `ledger/design-hr/08-settings-ai.{png,body.html}`, brief `hr-brief-VIS-5d.md` (+ rulings), and source lookups in `/root/projects/shark-hr-l3` (messages `hr.law` / `hr.setview`, `law-ui.tsx`, `leave-presets-ui.tsx`, `labor-ui.tsx`).

**Verdict: FIX REQUIRED** — small. One layout defect breaks an explicit acceptance line of the brief (F1), one un-ruled wording difference needs a controller ruling before merge (R1), three cheap layout fixes are recommended in this ticket (F2–F4). No privacy/role leak, no blocker, presses all OK. Everything else moves to VIS-5e (§8).

Pictures opened by eye: 40 of 150 walk pictures + 5 of 43 press pictures + the mockup PNG (list in §9). For the rest I rely on `results.jsonl` (150 cells, all HTTP 200).

## 0. Ranked findings

| # | What | Picture | "Right" looks like |
|---|---|---|---|
| **F1** (fix now) | Law page, **en, 1440**: the SSO table is wider than its card (walker: `div.hidden.overflow-x-auto 997>838`). The «Status» column is cut at the card edge — header reads «Sta», chips show only «D» / «Ir». Same for manager-branch en 1440. Brief §9(d) allows a declared h-scroller only for the 390 menu row; the walker counted this one as a WARN "declared scroller". | `15-law/owner-1440x900-en.png`, walker rows `15-law|O|1440x900|en`, `15-law|MB|1440x900|en` | All 7 columns incl. the status chip inside the card with no h-scroll at 1440 en (shorter en headers / let the first cell «System default (start date not set yet)» wrap / or switch to the per-date cards when the table does not fit). |
| **R1** (ruling needed) | Draft chip reads «ร่าง · รอนักบัญชียืนยัน»; mockup «ร่าง · ยังไม่มีผล». Not one of the three wording exceptions of brief §7.4 (#4, #16, Q5). Brief §4 #9 told the builder to report, not change, so the builder acted correctly — but no ruling exists. | `15-law/owner-1440x900-th.png` (4 chips in SSO, 1 in OT card) | Controller decides: mockup wording, or record the current text as exception 4. Reviewer's note: the current text is the truthful one for `status === "DRAFT"` (matches `hr.law.pending` / `hr.law.readOnly`), and the chip is 28 % wider than the mockup's but fits at 1440 th. |
| **F2** (recommended now) | Holidays tab at **390**: the preset note is squeezed into a ~110 px column beside the button — 8 lines in th, 14 lines in en. | `14v-settings-holidays/owner-390x844-th.png`, `…-en.png` | Button full width, note under it at full card width. |
| **F3** (recommended now) | Pay tab, engine card at **1024 en**: the three fields + button are forced on one row; labels wrap to 4–5 lines and the select shows only «New (2) — la». At 1440 th the select is also cut («…และชั่วโ») and two labels wrap. | `14v-settings-pay/owner-1024x768-en.png`, `…/owner-1440x900-th.png` | Row wraps (select on its own line or full width) so the selected option is readable and labels are ≤ 2 lines. |
| **F4** (recommended now) | Rules tab **1024 en**: button «Save clocking rules» wraps to 3 lines; field labels 3–4 lines. | `14v-settings-rules/owner-1024x768-en.png` | One-line button (drop under the inputs when narrow). |
| N1 | Law page 390: tax table 12 px wider than the card (`368>356`, th and en); en header «Tax at top of band» and the last column touch/clip the right edge. Brief §6: "tax table fits the screen". | `15-law/owner-390x844-en.png` | No scroll; right padding visible. |
| N2 | Life tab 1024 (en and th layout alike): template title inputs are narrow and cut their text («ถอนสิทธิ์บัญชี SH», «หนังสือรับรองการ») while empty space sits between the days field and the arrows; «Remove» buttons touch the list border. | `14v-settings-life/owner-1024x768-en.png` | Title input takes the free width. |
| N3 | 390: the settings menu row always starts at «กะและตารางงาน»; on other tabs the active item is off-screen with no cue. | `14v-settings-holidays/owner-390x844-th.png`, `14v-settings-life/owner-390x844-th.png` | Active item scrolled into view. |
| N4 | Muted (grey) value text inside editable inputs: LINE card (delivery, time, cap, fallback OA) and lifecycle card (14 / 30, board, assignee). Reads as disabled. Builder §2 #14 (LINE) — the lifecycle fields are not in its list. | `14v-settings-connect/owner-1440x900-th.png`, `14v-settings-life/owner-1440x900-th.png` | Ink-coloured values, muted labels only. |
| N5 | Read-only cards with no reason line: labor card for manager-branch (values only), engine card and deduction-rule card for manager / manager-branch. Not disabled controls, so not a §7.3 breach; the brief's "value + one reason line" is met only by «ชั่วโมงทำงานปกติ» and LINE. | `14-settings/manager-branch-1440x900-th.png`, `14v-settings-pay/manager-1440x900-th.png`, `14v-settings-rules/manager-branch-1440x900-th.png` | One muted line «เปลี่ยนได้เฉพาะ…». |
| N6 | Manager-branch sees the fold «เพิ่มประเภทลาตามกฎหมาย» although it cannot add (source: rows render without the form when `canAdd` is false). Fold content not pictured. | `14v-settings-leave/manager-branch-1440x900-th.png` | Different summary text or a reason line for non-adders. |

## 1. Law page vs mockup 08 (owner, th, 1440) — `15-law/owner-1440x900-th.png`

Matches: left menu heading «ตั้งค่าพนักงาน», 8 mockup items in order and wording + item 9 «วงจรพนักงาน» (ruled Q1), «ตารางกฎหมาย» current; footnote «ตารางกฎหมายใช้ร่วมทุกสาขา · กะ/วันหยุด/กฎสาย ตั้งแยกรายสาขาได้» verbatim; title «ตารางกฎหมาย»; red warn bar verbatim; card order SSO → tax → deductions | OT side by side; SSO columns «มีผลตั้งแต่ · ลูกจ้าง · นายจ้าง · ฐานต่ำสุด · ฐานสูงสุด · สมทบสูงสุด/เดือน · สถานะ» verbatim; in-force chip «ใช้อยู่» (dark outline); card titles «ประกันสังคม», «ภาษีเงินได้บุคคล (ขั้นบันได)», «ค่าลดหย่อนพื้นฐาน», «OT และค่าแรงขั้นต่ำ»; tax columns and all 8 bands and cumulative figures identical; chip «มีผล <day>»; grey footers. Page ≈ 1,730 px (≤ 1,800).

Ruled items confirmed as declared: no AI card; no «เพิ่มช่วงมีผลใหม่»; no «ประวัติ»; no «ในร้านตอนนี้» column; no «ตามตารางกฎหมาย» link; connections card has only บัญชี + แชท LINE พนักงาน + «ทั้งหมด», placed under the menu at 1440 and 1024.

Builder's §2 list:

| # | Item | Judgement | Reason |
|---|---|---|---|
| 1 | Owner-list / NF items not built | acceptable as declared | brief "NOT IN THIS TICKET" + Q7 |
| 2 | Three columns only ≥ 1536 | acceptable as declared | told to me as ruled; **no 1536 picture exists** (§7) |
| 3 | Title note «ร้านดูได้อย่างเดียว»; no «ทุกการแก้ไขเก็บประวัติ…» | acceptable as declared | brief §4 #4, #6 |
| 4 | Draft label «ร่าง · รอนักบัญชียืนยัน» | **ruling needed (R1)** | not among the §7.4 exceptions |
| 5 | Tax foot = real engine text | acceptable as declared | brief §4 #16 |
| 6 | SSO foot «รับรองโดย <name> · <day> · เงินสมทบปัดเป็นบาทเต็ม» | acceptable as declared | brief §4 #11 (`hr.law.approvedBy`; «ร้านยืนยัน» = NF). The «เงินสมทบปัดเป็นบาทเต็ม» tail is an extra existing key, harmless |
| 7 | First SSO row «ค่าตั้งต้นของระบบ (ยังไม่กำหนดวันเริ่มใช้)»; every draft row listed | acceptable as declared | data rows; hiding them would lose content. It is the widest cell and is what pushes the en table out of the card (F1) |
| 8 | OT card only ×1.5 + basis text; two header chips stacked under the title | defer VIS-5e | ×2 / ×3 are not in the law row («เพิ่มในใบงานถัดไป»); chip position (mockup: right of the title) is cosmetic |
| 9 | Deduction labels on one line, sub-text folded in | defer VIS-5e | wording differs from the mockup in 4 of 5 rows: «50% ของเงินได้ ไม่เกิน ฿100,000» (mockup «ไม่เกิน 100,000» + small «50% ของเงินได้»), «คู่สมรส (ไม่มีเงินได้)», «บุตร (ต่อคน) ฿30,000» (mockup «30,000/คน»), «ประกันสังคม (ตามจ่ายจริง ไม่เกิน) ฿9,000». Existing `hr.law.ded.*` keys; needs a two-line label component |
| 10 | 1024: SSO as per-date cards (tall, page 2,575 px), deduction/OT pair narrow (labels 2–3 lines) | acceptable as declared | brief §6 asks cards at 390 only, but nothing clips at 1024; see `15-law/owner-1024x768-th.png` |
| 11 | HR tab «ตั้งค่า» not active on the law page | defer VIS-5e | base tab strip has its own «ตารางกฎหมาย» tab |
| 12 | Mixed card styles on settings tabs | defer VIS-5e | visible (see §2) but tidy |
| 13 | Settings tabs are the builder's layout | acceptable as declared | no mockup |
| 14 | Muted text in LINE inputs | defer VIS-5e (N4) | also present on the lifecycle card |

Differences the builder did not list (all small, none ruled):
- D1 Dates use 2-digit Buddhist years («1 ม.ค. 68», «มีผล 1 ม.ค. 68»); mockup «1 ม.ค. 2569».
- D2 Second line «ระบบเลือกแถวที่มีผล ณ วันจ่ายเงินเดือน (ตามวันไทย) ให้อัตโนมัติ» — «(ตามวันไทย)» is not in the mockup (existing `hr.law.howPicked`).
- D3 Extra third line «ร้านดูได้อย่างเดียว — ทีมงาน SHARK ปรับตามประกาศ… · ข้อมูล ณ 19 พ.ย. 69» and an extra button «กลับไปหน้าตั้งค่า» top right (redundant now that the menu is on the page).
- D4 No icons in the SSO / tax card headers (mockup: people icon, % icon).
- D5 Amounts in the deduction card carry «฿»; mockup has plain numbers.
- D6 Fold rows «ช่วงมีผลอื่น (1)» / «(4)» inside the tax and deduction cards (declared in the builder's §1, not in §2).
- D7 Shell header above the tabs («🧑‍💼 พนักงาน» + description line) and a 10-item tab strip instead of the mockup's 8 icon tabs — base, same as VIS-5c R15.

## 2. Settings page (owner, th, 1440)

Frame: same menu card (active item bold with left bar), connections card under it, content column right. Consistent with the law page in all seven pictures.

| Tab | Picture | Height | Result |
|---|---|---|---|
| shifts | `14-settings/owner-1440x900-th.png` | ≈ 1,230 | Shift card in `.lt` style (rows + grey add form in the foot), then «ชั่วโมงทำงานปกติต่อวัน», «ค่าแรงต่อยอดขาย». 4 rows + add form above the fold. Tidy. |
| leave | `14v-settings-leave/…` | ≈ 1,070 | Rows are one run-on sentence per type («ลาป่วย · ลาป่วย · 30 · ได้รับค่าจ้าง · ทั้งร้าน · …»), not columns like the shift card. 3-column add form, fold «เพิ่มประเภทลาตามกฎหมาย». |
| holidays | `14v-settings-holidays/…` | ≈ 1,070 | Title «วันหยุด 2569» next to a year box showing «2026» (two calendars side by side). Rows in columns. Native date field «mm/dd/yyyy». |
| rules | `14v-settings-rules/…` | ≈ 2,050 | Clock card (3 site blocks), OT rules, deduction rule. Orderly; site blocks repeat the same 4 fields three times (long but clear). |
| pay | `14v-settings-pay/…` | ≈ 2,310 (≤ 2,400) | Four cards. Engine row cut (F3). Dense but nothing overlaps. |
| connect | `14v-settings-connect/…` | ≈ 1,250 | LINE card + API-key card. Time shows «05:30 PM» (native 12-hour). «สร้างคีย์» looks active with the hint «ใส่ชื่อคีย์ก่อนกดออกคีย์» under it. |
| life | `14v-settings-life/…` | ≈ 1,750 | Template rows editor (title · days · ↑ ↓ · ลบ), «เพิ่มรายการ», «บันทึกค่าตั้ง» (`hr-life-save`, ruling 5) present. Column header «ครบกำหนด (วัน)» wraps to two lines. |

Style gap (builder #12): shift / leave / holiday / clock / OT cards have the mockup's header row with divider; work-minutes, labor, deduction-rule, engine, accounting, bank, filings, LINE, API-key, lifecycle cards have a plain h2 with no divider, and their title indent differs by 4 px from the cards above. Not broken; VIS-5e.

## 3. Per size and language

**1440 th** — no clipping or overlap except F3 (engine select). **1440 en** — F1. Other en 1440 pictures opened (`x7…/manager-branch-1440x900-en.png`) fine.

**1024** (`14-settings/owner-1024x768-th.png`, `14v-settings-leave/owner-1024x768-en.png`, `…-pay/…-en.png`, `…-rules/…-en.png`, `…-life/…-en.png`, `15-law/owner-1024x768-th.png`, `15-law/manager-branch-1024x768-en.png`): menu 220 px + content, connections card under the menu, HR tab strip wraps to a second row (not clipped). Found: F3, F4, N2; shift name breaks mid-word «กะดึก (QC ข้ามเที่ยง / คืน)» (seed name, th 1024); connections title wraps «การเชื่อมต่อ / (ย่อ)»; en select «Personal leav» cut; filings inputs cut long values («บริษัท บ้านกาแฟสวนผึ้ง (QC) จ», «Filing on media (1) — regi»); bank chip «Not yet tested with a real bank» wraps inside its pill. No table leaves its card. No page h-scroll.

**390** (`14-settings/owner-390x844-th.png`, `…-holidays/owner-390x844-{th,en}.png`, `…-rules/owner-390x844-th.png`, `…-pay/owner-390x844-en.png`, `…-connect/owner-390x844-en.png`, `…-connect/manager-branch-390x844-en.png`, `…-life/owner-390x844-th.png`, `15-law/owner-390x844-{th,en}.png`): one column, menu as a scrolling row, connections card last, buttons full width, no page h-scroll. Heights: pay en 4,407 (≤ 4,500, close), rules th 3,418, law 3,194 / 3,300. Found: F2, N1, N3; shift rows uneven (three rows put «ปิดใช้» under the name, the fourth beside «ทั้งร้าน»); life template input cuts «แจ้งออกประกันสังคม (สปส».

**Thai UI labels on en pages**
- From `hr.setview` / `hr.law`: none seen.
- Base, known: HR tab strip, shell title «พนักงาน».
- Dates on en pages are Thai-formatted: «1 ม.ค. 68», «Effective 1 ม.ค. 68», «As of 19 พ.ย. 69», «Signed off by QC walk · 19 พ.ย. 69» (`15-law/owner-1440x900-en.png`); holiday rows «13 เม.ย. 69»; card title «Holidays 2569» / button «Add public holidays for 2569» (`14v-settings-holidays/owner-390x844-en.png`). Same class as the VIS-5c deferral.
- Data (fine): shift, leave-type, holiday, branch, template names.

**Small controls** (pictures + walker TAP-44): HR tab strip 38 px (base); `hr-apikeys-docs` link 16 px; 20 px checkboxes inside 44 px labels. No 13 px control seen.

## 4. Roles / privacy — no finding

| Viewer | Pictures | Edit/save buttons | Money / sensitive |
|---|---|---|---|
| Manager (all branches) | `14-settings`, `-rules`, `-pay`, `-connect`, `-life` /manager-1440x900-th | shifts: add + «ปิดใช้»; labor «บันทึก» (allowed by the brief table); work minutes = text «480 นาที (8:00 ชม.) — เปลี่ยนได้เฉพาะเจ้าของร้าน»; rules: OT form only, **no clock section**, deduction rule as text; pay: engine + accounting as text, **no bank / filings cards**, no buttons; connect: LINE form (allowed), **no API-key card**; life: menu item absent, panel = «เมนูนี้ไม่มีส่วนที่คุณตั้งค่าได้ — เลือกเมนูอื่นทางซ้าย»; no «สิทธิ์ผู้จัดการ» item | none; accounting card names the book «บัญชี» in a sentence (H3.10-F3, Q6 — not raised) |
| Manager-branch | all 7 tabs + `15-law` /manager-branch-1440x900-th, connect 390 en, x7 1440 en, law 1024 en | shifts: no «ปิดใช้» on whole-shop rows, branch select = «สาขาหัวหิน» only; labor = text; leave: add form with own branch, no archive on shop rows; holidays: no preset button, «ลบ» only on the branch row; rules: deduction rule text only; pay: text only; connect: LINE as text rows + reason «ค่าแจ้งเตือน LINE ใช้ทั้งร้าน — ผู้ดูแลทุกสาขาเป็นผู้แก้ · คุณดูค่าได้อย่างเดียว» (th and en), no disabled input; life: empty-panel message; law page identical to the owner's + branch sentence | labor card shows the shop target «฿1,500» sales per person-hour (shop config, existing read view; not pay data). No salary, bank account or filing data |
| Owner | all | everything | bank source account shown in full in its own edit field + «บัญชีปัจจุบัน •••3334» |

No grey/disabled button without a reason seen (walker DISABLED-NO-REASON 0). Seed clean: no «QCV5dPress…» row in any walk picture.

## 5. Press evidence

`press/press.json`: 44 entries = 43 presses `ok: true`, `crash: false`, `errors: []` + 1 count row (`preset-added-count` 14). Every URL is the normal settings page with the expected `tab`; two land without `tab=` (`?fmsg=saved#hr-filing-profile`, `?life=ok#hr-life`) and the pictures show the pay / life panels.

PNGs opened: `11-onApplyPreset.png` (flash «ใส่วันหยุดราชการที่ยังไม่มีแล้ว», 14 preset holidays listed — the real press works; the walker PAGE-CRASH on this button is not reproduced), `39-filing-profile-save.png` («บันทึกแล้ว» in the filings card), `41-apikeys-issue.png` (key box + row «QCV5dPress key … ใช้งานได้ · เพิกถอน»), `42-apikeys-revoke-confirm.png` («เพิกถอนแล้ว»), `43-lifecycle-save.png` (normal page; the flash line is above the captured viewport — relied on press.json «บันทึกแล้ว»). No error page among them. The other 38 PNGs were not opened.

## 6. (merged into §0 / §1)

## 7. Could not verify (no picture)

- 1536 three-column layout (connections card on the right) — the only width where the mockup's frame applies; 1280 and 1366 also not walked.
- MK / MKB / MP viewers: clock section for key holders, lifecycle read-only + reason (`hr.setview.ro.life`), filings read-only, `ownerOnly` reason — all code-only claims of the builder.
- Payroll / staff viewers on these URLs (404 expected) — not in this folder.
- Manager on `15-law` (cov cell not in the folder).
- Presses by non-owners, en presses, refusal messages, presses at 1024 / 390.
- Open states: «เพิ่มประเภทลาตามกฎหมาย», «เพิ่มชุดคอลัมน์», «ช่วงมีผลอื่น (n)», API-key revoke confirm dialog, error flash (`role="alert"` with a refusal).
- Law statuses «มีผลภายหลัง», «มีแถวใหม่กว่าแทนแล้ว», «เลิกใช้»; `hr-law-pending` banner; OT row with ×2 / ×3; a minimum-wage table.
- Connections card with an unticked row.
- TemplateRowsEditor without JS (textarea fallback); add / move / remove behaviour.
- Hover / focus; real scroll of the 390 menu row; whether the en 1440 SSO table can actually be scrolled sideways.
- 110 of 150 walk pictures and 38 of 43 press pictures not opened (mostly en / 1024 / 390 repeats of manager and manager-branch cells).

## 8. Moves to VIS-5e

1. N1–N6 (and F2–F4 if the controller does not want them in this ticket).
2. Deduction card two-line labels and mockup wording (§1 #9); OT card chips right of the title, ×2 / ×3 rows when the data has them (#8).
3. D1 full Buddhist year on the law page; D2 / D3 extra sentence and redundant «กลับไปหน้าตั้งค่า»; D4 header icons; D5 «฿» in the deduction card.
4. One card style for all settings cards (builder #12); leave-type rows in columns.
5. Thai-formatted dates and «2569» on en pages; holiday title «2569» vs year box «2026».
6. HR tab «ตั้งค่า» active on the law page (#11); HR tab strip Thai on en; 38 px tabs.
7. Native date / 12-hour time inputs.
8. 1024: mid-word break in long shift names, cut select / input values, wrapped bank chip; 390 uneven shift rows.
9. Walk 1536 / 1280 and the MK / MKB / MP viewers; class a table-wrapper h-scroll at ≥ 1024 as FAIL in the walker.

## 9. Pictures opened

Mockup `08-settings-ai.png` (+ `.body.html`).
`15-law/`: owner 1440 th+en, 1024 th, 390 th+en · manager-branch 1440 th, 1024 en.
`14-settings/`: owner 1440 th, 1024 th, 390 th · manager 1440 th · manager-branch 1440 th.
`14v-settings-leave/`: owner 1440 th, 1024 en · manager-branch 1440 th.
`14v-settings-holidays/`: owner 1440 th, 390 th+en · manager-branch 1440 th.
`14v-settings-rules/`: owner 1440 th, 1024 en, 390 th · manager 1440 th · manager-branch 1440 th.
`14v-settings-pay/`: owner 1440 th, 1024 en, 390 en · manager 1440 th · manager-branch 1440 th.
`14v-settings-connect/`: owner 1440 th, 390 en · manager 1440 th · manager-branch 1440 th, 390 en.
`14v-settings-life/`: owner 1440 th, 1024 en, 390 th · manager 1440 th · manager-branch 1440 th.
`x7-todo-h4.8-apikeys/`: manager-branch 1440 en.
`press/`: 11, 39, 41, 42, 43.
