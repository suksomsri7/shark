# HR VIS-5d — visual QC r2 (settings `/hr/settings?tab=*` · law table `/hr/settings/law`)

Reviewer: read-only picture review, 19 Nov 2026. No code, server, DB or git write. Judged from PNGs in `/root/qc/hr-vis5d-r3/` (P = this prefix), compared with `/root/qc/hr-vis5d-r2/`, mockup `ledger/design-hr/08-settings-ai.png`, r1 note `hr-VIS-5d-visual-r1.md`, builder note "Round 2 (fix round 1)".

**Verdict: FIX REQUIRED — one item (X1), small.** All seven r1 findings ordered for this round are fixed and none of the fixes made a cell worse in a blocking way. No role/privacy leak. The one open item is the 1536 frame: at the only width where the mockup's three-column frame applies, the page is further from mockup 08 than at 1440 (SSO shown as five stacked cards instead of the table) and three settings tabs get worse than at 1440. If the controller prefers to rule the 1536 rendering as an accepted deviation, the verdict becomes ACCEPT WITH NOTES with the §8 list.

Pictures opened by eye: 46 of the r3 set (153 walk + 48 widths + 4 extra + 3 cov) + 1 r2 picture for comparison + the mockup PNG. 0 press PNGs opened (press result taken from the builder note only). Tall 390 pictures (rules, pay, life, law: 3,250–4,423 px) were seen only downscaled to about half size; no crops were made (one-file write limit), so small-text clipping at 390 on those four is judged from the reduced view plus the walker's scroller scan.

## 0. Ranked findings

| # | What | Picture | "Right" looks like |
|---|---|---|---|
| **X1** (fix now, or controller ruling) | **1536 three-column frame squeezes the content column to about 522 px** (menu 249 · content 522 · aside 379; mockup: menu ~250 · content ~660 · aside ~378, because the mockup has a 56 px rail and the app a 288 px sidebar). Effects, all worse than the same page at 1440: (a) law page: SSO = five per-date cards about 740 px tall instead of the mockup's table; tax table starts at y≈1,380 instead of ≈780; page 2,415 th / 2,475 en vs 1,743 / 1,773 at 1440. (b) pay tab: 2,697 / 2,737 px; filing inputs cut their values («บริษัท บ้านกาแฟสวนผึ้», «1 ถนนทดสอบ แขวงทด», «QCREF000000000000(», selects «ยื่นด้วยสื่อบันทึกข้อ», «Kasikornbank (00», «Filing on media (1»), bank chip wraps inside its pill, labels 2–3 lines. (c) life tab: template editor drops to the stacked form (title row + days row) → 2,357 px vs 1,761 at 1440. (d) holidays: preset note squeezed to a 250 px column beside the button, 6 lines (en). Meanwhile the 379 px right column holds one card with two rows. | `widths/law-owner-1536-th.png`, `widths/law-owner-1536-en.png`, `widths/settings-pay-owner-1536-{th,en}.png`, `widths/settings-life-owner-1536-th.png`, `widths/settings-holidays-owner-1536-en.png` vs `15-law/owner-1440x900-{th,en}.png`, `14v-settings-pay/owner-1440x900-th.png`, `14v-settings-life/owner-1440x900-th.png` | See §2 (recommendation A). |
| X2 (recommended with X1, same condition) | SSO table threshold 48rem misses 1366 by about 3 px: card ≈ 765 px shows per-date cards with a wide empty middle; the th table at 1440 has visible slack in an 838 px card. 1280 (card ≈ 680) also cards. | `widths/law-owner-1366-th.png`, `widths/law-owner-1280-en.png` | Table whenever all 7 columns fit the card without h-scroll (try ≥ 44rem; prove th + en at 1366). Cards below that. |
| M1 (VIS-5e) | Life editor at 390 is now three rows per item (title / days + label / arrows + remove) — page 2,930 → 3,318 px; at 1024 two rows per item — 1,817 → 2,413 th, 1,801 → 2,429 en. Titles are no longer cut (the N2 goal). | `14v-settings-life/owner-390x844-th.png` (r2 same path), `14v-settings-life/owner-1024x768-en.png` | Days field and the three buttons on one row under the title. |
| M2 (VIS-5e) | Holidays preset strip at 1024 and 1536: note in a ~175–250 px column beside the button, 6–7 lines (the F2 pattern, now only at mid widths). Holiday rows at 1024 en: name 2 lines, kind 3 lines. | `14v-settings-holidays/owner-1024x768-en.png`, `widths/settings-holidays-owner-1536-en.png` | Note under the button whenever the card is narrower than ~40rem. |
| M3 (VIS-5e) | Rules tab, attendance block at 1024 en: field labels still 3–4 lines («Count as absent after shift start (minutes · empty = at shift end)»). The F4 button is fixed. | `14v-settings-rules/owner-1024x768-en.png` | Two fields per row at this width, or shorter labels + hint line. |
| M4 (VIS-5e) | Manager-branch holidays: the name column of the row without «ลบ» sits ~20 px right of the row with «ลบ» (rows are not on one grid). | `14v-settings-holidays/manager-branch-1440x900-th.png` | Same column x for all rows. |
| M5 (VIS-5e) | Manager-branch, open law-preset fold: intro line still says «เลือกเพิ่มทีละรายการ ปรับค่าได้ทุกช่องก่อนกดเพิ่ม» / "add one at a time, every value can be changed before adding" above the view-only reason. | `extra/leave-presets-open-manager-branch-1440-{th,en}.png` | Drop the add sentence for non-adders. |
| M6 (VIS-5e) | Law 1024 en: draft chip wraps to two lines in the first SSO card; deduction foot «Signed off by QC walk · 19 / พ.ย. 69» wraps mid-date. | `15-law/owner-1024x768-en.png` | One-line chip, `nowrap` date. |
| E1 (evidence note) | `results.jsonl` holds 168 rows, not 153: the 15-law / cov-15-law rows appear twice. The first pass (8cf64d51b build) has FAIL PAGE-HEIGHT 1823 / 1839 and FAIL FOLD on `15-law|O|1440x900|en` and `|MB|`; the second pass (9cee5bda8) is clean and the PNGs on disk are from the second pass (1,773 / 1,789 px). | `results.jsonl` | State it, or de-duplicate the file. |
| E2 (evidence note) | Both `extra/leave-presets-open-*` pictures are captured scrolled: the page title is half hidden under the top bar. Capture artefact, not a page defect as far as can be told. | `extra/leave-presets-open-manager-branch-1440-th.png` | — |

## 1. r1 findings ordered for this round

| r1 | Result | Proof | Anything worse? |
|---|---|---|---|
| F1 law en 1440, SSO table out of card | **FIXED** | `15-law/owner-1440x900-en.png`, `15-law/manager-branch-1440x900-en.png`: 7 columns inside the card, «Status» header and one-line chips «Draft · awaiting accountant» / «In force» fully visible, right padding present; headers «Minimum base», «Maximum base», «Max contribution/month» and the first cell wrap to two lines. th unchanged (`15-law/owner-1440x900-th.png`). | Height 1,743 → 1,773 (owner), 1,759 → 1,789 (MB) — under 1,800. The side effect of the "table only ≥ 48rem" rule is X1 / X2. |
| F2 holidays 390 preset | **FIXED** | `14v-settings-holidays/owner-390x844-{th,en}.png`: full-width button, note under it, 3 lines th / 4 lines en. Page 1,419 → 1,395 th, 1,547 → 1,411 en. | No. Mid widths: M2. |
| F3 pay engine card | **FIXED** | `14v-settings-pay/owner-1024x768-en.png`: select «New (2) — law tables and work hours» whole, labels ≤ 2 lines, button one line. `14v-settings-pay/owner-1440x900-th.png`: select whole, labels ≤ 2 lines. | 1024 page +60 / +80 px. The two cap labels sit on different baselines at 1440 th (one wraps) — cosmetic. |
| F4 rules 1024 en save button | **FIXED** | `14v-settings-rules/owner-1024x768-en.png`, `…-th.png`: «Save clocking rules» / «บันทึกรอบลงเวลา» on one line beside the second field. | First field now sits alone on a full row — fine. Labels in the attendance block: M3. |
| N1 tax table 390 | **FIXED** | `15-law/owner-390x844-{th,en}.png` (reduced view): table inside the card with right padding; header «Tax at top of band» / «ภาษีสะสมเมื่อเต็มขั้น» on two lines; long bands break at « – ». Walker second pass: no table scroller. | +56 px page height. |
| N2 life 1024 template titles | **FIXED** | `14v-settings-life/owner-1024x768-en.png`: title input full row, all titles whole. 1440 unchanged (`…/owner-1440x900-th.png`, one row per item). | Taller pages: M1. |
| N6 MB fold «เพิ่มประเภทลาตามกฎหมาย» | **FIXED** | `14v-settings-leave/manager-branch-1440x900-th.png`: summary «ประเภทลาตามกฎหมาย (ดูอย่างเดียว)». Open: `extra/leave-presets-open-manager-branch-1440-th.png` / `-en.png`: reason line «ประเภทลาตามกฎหมายใช้ทั้งร้าน — ผู้ดูแลทุกสาขาเป็นผู้เพิ่ม · คุณดูรายการได้อย่างเดียว», nine rows, no form, no button. | M5 wording only. |

## 2. SSO table question — recommendation

**Not acceptable as the final rendering of mockup 08 at 1536; fix in this ticket (X1), by changing when the three-column frame is used — not by forcing a table into 522 px.**

Reasons, from the pictures:
1. Mockup 08 shows SSO as a 7-column table in a ~660 px card. The app at 1536 has 522 px for that card. The app's table needs more than the mockup's: an extra first row «ค่าตั้งต้นของระบบ (ยังไม่กำหนดวันเริ่มใช้)» and a longer chip «ร่าง · รอนักบัญชียืนยัน» (ruled). At 1440 the table uses an 838 px card. It cannot be a readable table at 522 px without h-scroll, so per-date cards are the correct form *for a 522 px card* — the builder's switch is right; the frame that produces a 522 px card is the problem.
2. The frame at 1536 copies the mockup's column positions but loses the mockup's main content form, and makes the page 670 px taller than at 1440. With the ruled absence of the AI card, the right column holds one two-row card; the space is taken from the tables for nothing.
3. Same squeeze harms pay, life and holidays at 1536 (X1 b–d). 1536 is a common laptop width, so this is the view many owners get.

What "right" looks like:
- **A (recommended).** Use three columns only when the content column still gets ≥ 48rem — i.e. decide by the width of the settings container, not the viewport (container ≳ 1,450 px: 250 menu + 768 content + ~330 aside + gaps). With the 288 px sidebar open at 1536 this gives the 1440 frame (aside under the menu, content ≈ 930 px): SSO table as in the mockup, pay ≤ 2,400, life one row per item. The mockup's right column then appears when the shell is as wide as the mockup assumes (wider screen, or the sidebar collapsed if the shell allows it). This changes the letter of "three columns ≥ 1536" — needs the controller's word.
- **B (only if the ruling must stand literally).** Keep three columns at 1536 but cut the aside to the menu's width (~250 px) → content ≈ 650 px ≈ mockup, and draw the SSO table from ≥ 40rem with compact cells (first cell and chip may take two lines). Must be proven with th + en pictures at 1536 with no h-scroll; en is at risk. Pay/life still narrower than at 1440.
- Either way: proof pictures `widths/law-owner-1536-{th,en}` showing the table, and pay/life/holidays at 1536 no worse than at 1440.

## 3. 1536 frame vs mockup frame (as built now)

| Part | Mockup 08 | App at 1536 (`widths/law-owner-1536-th.png`, `widths/settings-shifts-owner-1536-th.png`) |
|---|---|---|
| Left menu | ~250 px, heading «ตั้งค่าพนักงาน», 8 items, footnote | 249 px card, same heading, 8 items + «วงจรพนักงาน» (ruled), current item bold with left bar, footnote verbatim — match |
| Content | ~660 px | 522 px — 21 % narrower (X1) |
| Right column | AI card, then «การเชื่อมต่อ (ย่อ)» with 6 rows | AI card absent (ruled); connections card at the top of the right column, 379 px, title + «ทั้งหมด», rows บัญชี + แชท LINE พนักงาน (ruled) — position matches |
| Settings tabs | no mockup | same three columns on all seven tabs; holidays/leave/shifts/connect tidy at 1536 (`widths/settings-leave-owner-1536-th.png`, `…-connect-…-en.png`, `…-shifts-…-th.png`); pay/life/holidays note per X1 |
| 1280 / 1366 | — | two columns, connections card under the menu (`widths/law-owner-1366-th.png`, `widths/law-owner-1280-en.png`, `widths/settings-pay-owner-1280-en.png`) — tidy, nothing clipped; SSO cards (X2) |

## 4. Page heights at 1536

Pay 2,697 th / 2,737 en, life 2,357, rules 2,246 / 2,298, law 2,415 / 2,475. Looking at the pictures: **not acceptable as they are, but only as a symptom of X1** — the pay page at 1536 is longer than at 1440 (2,301 / 2,397) while the screen is wider, and it also cuts input values that are whole at 1440. Nothing overlaps and nothing leaves its card. If X1 is fixed by A, the 1536 heights fall to about the 1440 figures and no separate height rule is needed. If the controller rules the 1536 frame as is, the heights alone are tolerable (orderly, scroll only), and the cut filing inputs move to VIS-5e.
1280 pay 2,417 / 2,549 and 1366 pay 2,377 / 2,417: acceptable by eye (`widths/settings-pay-owner-1280-en.png`: fields readable, only «บริษัท บ้านกาแฟสวนผึ้ง (QC) จำ» and «Filing on media (1) — regis» cut, as r1 noted at 1024).

## 5. Regression sweep 1440 / 1024 / 390

| Tab | 1440 | 1024 | 390 |
|---|---|---|---|
| holidays | MB / M th fine (M4) | en: M2 | th + en fixed, clean |
| pay | th clean; M and MB text-only cards | en clean in the engine card; filing inputs cut as r1 | en (reduced view): one column, buttons full width or own row, bank chip wraps in pill (r1) |
| rules | M, MB th clean | en + th: button fixed; M3 | en (reduced view): one column, no overlap seen |
| life | th one row per item, clean | en: titles whole; M1 | th: titles whole; M1 |
| leave | MB th clean | th: rows wrap to 2 lines beside «ปิดใช้», 3-column form readable | en: rows 2–4 lines beside «Archive», form one column, clean |
| law | th + en table inside card | en: M6; cards, nothing clipped | th + en: cards, tax table inside card |

No table outside its card, no overlap, no page h-scroll seen in any opened picture. No wrapped button label seen (the r1 «Save clocking rules» case is gone). Mid-word cuts: only input/select values listed above. Walker second pass: HSCROLL-EL only on the two declared strips (HR tab strip, 390 settings menu row); PAGE-HEIGHT 0; FOLD 0 (see E1).

## 6. Roles — no leak, no finding

| Viewer | Pictures opened | Controls | Sensitive data |
|---|---|---|---|
| Manager | `14v-settings-pay/manager-1440x900-th.png`, `14v-settings-rules/manager-1440x900-th.png`, `14v-settings-holidays/manager-1440x900-th.png`, `extra/law-manager-1440-th.png` | pay: two text cards, no input, no button, no bank / filings cards; rules: OT form + deduction rule as text, no clock section; holidays: preset button, add form, «ลบ»; law: same tables as owner, menu without «สิทธิ์ผู้จัดการ» and «วงจรพนักงาน» | none: no account number, tax id, filing data or pay figure. Law tables are shop-wide statutory figures |
| Manager-branch | `14-settings/…-th`, `14v-settings-leave/…-th`, `…-holidays/…-th`, `…-rules/…-th`, `…-pay/…-en`, `…-connect/…-th` (all manager-branch-1440x900), `15-law/manager-branch-1440x900-en.png`, both `extra/leave-presets-open-*` | shifts: no «ปิดใช้» on whole-shop rows, branch select = own branch, work minutes as text + «เปลี่ยนได้เฉพาะเจ้าของร้าน», labor as text; leave: add form with own branch only, no archive on shop rows, preset fold view-only with reason; holidays: no preset button, «ลบ» only on own-branch row; rules: deduction rule text only; pay: text only; connect: LINE values as text + reason line, no API-key card; law: tables + sentence that the tables apply to every branch | labor card shows the shop target «฿1,500» sales per person-hour (shop config, as r1); nothing else |
| payrollSelf / kiosk on law | `cov-15-law/payrollSelf-1440x900-th.png` (404 page); kiosk by `results.jsonl` (404) | — | — |

No disabled or grey control without a reason seen. N5 (read-only cards without a reason line: engine, accounting, deduction rule, MB labor) is still as r1 described — moved to VIS-5e by ruling, not re-raised.

## 7. Not verified

- 1536 / 1366 / 1280 for manager and manager-branch (owner only).
- MK / MKB / MP viewers (not in the walk matrix).
- Presses: no press PNG opened this round; non-owner, en, 1024 / 390 presses not run.
- Small-text clipping on the four tall 390 pages (reduced view only); `x7-todo-h4.8-apikeys` pictures not opened; `14v-settings-connect` only MB 1440 th and owner 1536 en opened.
- Whether the en SSO table fits at 1366 (X2) — no picture of a table below 838 px exists.
- Whether the shell sidebar can be collapsed and what the frame does then.
- Open states «เพิ่มชุดคอลัมน์», «ช่วงมีผลอื่น (n)»; law statuses other than in-force / draft; TemplateRowsEditor add / move / remove; hover / focus.
- 124 of 153 walk pictures and 35 of 48 width pictures not opened (mostly th/en or viewer repeats of opened cells).

## 8. Moves to VIS-5e

1. M1–M6 above.
2. From r1 by ruling: N3, N4, N5 and r1 §8 items 2–9.
3. If X1 is ruled "as is" instead of fixed: cut filing inputs / selects and wrapped bank chip at 1536, 1536 page heights, X2.
4. Walker: de-duplicate `results.jsonl` per key (E1); capture `extra/` shots unscrolled (E2).

## 9. Pictures opened

Mockup `08-settings-ai.png`. r2: `14v-settings-life/owner-390x844-th.png`.
r3 `15-law/`: owner 1440 th + en, 1024 en, 390 th + en · manager-branch 1440 en.
`widths/`: law 1536 th + en, 1366 th, 1280 en · pay 1536 th + en, 1280 en · shifts 1536 th · life 1536 th · rules 1536 en · holidays 1536 en · leave 1536 th · connect 1536 en.
`extra/`: law-manager 1440 th · leave-presets-open th + en. `cov-15-law/`: payrollSelf.
`14-settings/`: manager-branch 1440 th.
`14v-settings-holidays/`: owner 390 th + en, 1024 en · manager 1440 th · manager-branch 1440 th.
`14v-settings-pay/`: owner 1440 th, 1024 en, 390 en · manager 1440 th · manager-branch 1440 en.
`14v-settings-rules/`: owner 1024 en + th, 390 en · manager 1440 th · manager-branch 1440 th.
`14v-settings-life/`: owner 1440 th, 1024 en, 390 th.
`14v-settings-leave/`: owner 1024 th, 390 en · manager-branch 1440 th.
`14v-settings-connect/`: manager-branch 1440 th.
