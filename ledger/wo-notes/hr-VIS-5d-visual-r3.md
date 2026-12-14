# HR VIS-5d — visual QC r3 (settings `/hr/settings?tab=*` · law table `/hr/settings/law`)

Reviewer: read-only picture review, 19 Nov 2026. No code, server, build, DB or git write. Judged from PNGs in `/root/qc/hr-vis5d-r4/` (P = this prefix), compared with `/root/qc/hr-vis5d-r3/`, mockup `ledger/design-hr/08-settings-ai.png`, r2 note `hr-VIS-5d-visual-r2.md`, builder note "Round 3 (fix round 2)" (commit a3fb007a0).

**Verdict: ACCEPT WITH NOTES.** X1, X2, M2, E1 and E2 are all fixed. No regression: every walk cell at 1440 / 1024 / 390 is pixel-identical to r3 except the four intended holidays-1024 cells. No role or privacy leak. Nothing found that needs a fix in this ticket; the notes in §6 go to VIS-5e.

Pictures opened by eye: 54 of the r4 set (31 of 128 width shots, 14 of 153 walk shots, 2 of 4 extra, 7 of 43 press) + the mockup PNG. In addition, all 157 walk + extra pictures were compared pixel-by-pixel with their r3 twins by script (top 100 px masked for the animated assistant orb) — that is a machine check, not an eye check.

## 0. Ranked findings

No BLOCKER, no FIX-NOW item.

| # | What | Picture | "Right" looks like |
|---|---|---|---|
| V1 (VIS-5e) | SSO table at 1366 is at its limit. th: header «ฐานต่ำสุด» breaks inside the word («ฐานต่ำ / สุด»), «สมทบสูงสุด/ / เดือน» two lines. en: first cell «System default (start date not set yet)» is four lines in a ~95 px column, which makes that row 100 px tall; sub-line date wraps «As of 19 พ.ย. / 69». Nothing is cut and nothing leaves the card. | `widths/law-owner-1366-th.png`, `widths/law-owner-1366-en.png` | Header words unbroken (`whitespace-nowrap` on the short th headers); first column given more of the slack so the default-set cell is ≤ 2 lines; date `nowrap`. |
| V2 (VIS-5e, pre-existing) | Lifecycle template rows, en: in rows that have both arrows the «Remove» button loses its side padding (label touches the border); rows with one arrow are fine. Same in r3 (1440 picture is pixel-identical). | `14v-settings-life/owner-1440x900-en.png`, `widths/settings-life-owner-1536-en.png`, `widths/settings-life-owner-1280-en.png` | Same button width and padding in every row. |
| V3 (VIS-5e, pre-existing) | Lifecycle, th: column header «ครบกำหนด (วัน)» wraps to two lines above an otherwise empty area. | `widths/settings-life-owner-1536-th.png` | One line. |
| V4 (VIS-5e, M6 family) | Law 1024 th: allowances foot «รับรองโดย QC walk · 19 พ.ย. / 69» wraps inside the date; «ค่าใช้จ่าย (เงิน / เดือน)» three lines. | `15-law/owner-1024x768-th.png` | `nowrap` date. |
| V5 (VIS-5e, r1 family) | Pay tab still cuts three values at every width incl. 1536: address «1 ถนนทดสอบ แขวงทดสอบ เขตทดสอบ กรุงเท», select «ยื่นด้วยสื่อบันทึกข้อมูล (1) — รหัสลงทะเบียน» / «Filing on media (1) — registration referer». Much better than r3 at 1536 (company name and RD reference now whole). | `widths/settings-pay-owner-1536-{th,en}.png` | Address field spanning two columns; shorter option label. |
| E3 (evidence note) | Width shots were taken after the press run on the same seed: the connect tab in the width set shows a revoked key row «QCV5dPress key … Revoked». Not a page defect (it also shows the revoked state has no button). | `widths/settings-connect-owner-1366-en.png` | Take width shots on the clean seed, or state it (the builder did). |
| E4 (evidence note) | `press.json` has 44 rows = 43 presses (all `ok: true`, `crash: false`, `errors: []`) + 1 counter row `preset-added-count: 14`. The builder's "44/44" counts the counter row. `summary.json` says `ranThisTime: 12` while `cellsRun: 153` — the walk was resumed, but each key appears once. | `press/press.json`, `summary.json` | — |

## 1. Round-2 items

| r2 | Result | Proof |
|---|---|---|
| **X1** 1536 frame | **FIXED** | `widths.json`: at 1536 frame 1200 · menu 240 · content 936 · connections card under the menu, for all 32 pages. Law (`widths/law-owner-1536-th.png`, `-en.png`): SSO is a real table, 7 columns (effective from · employee · employer · min base · max base · max contribution/month · status), status chips one line and inside the card with right padding, five rows, foot line; page 1,743 th / 1,773 en (r3: 2,415 / 2,475) — the same rendering as `15-law/owner-1440x900-th.png`, only wider. Against mockup 08: same seven columns in the same order, same chip position, same card order (SSO → tax bands → allowances + OT side by side); the app differs only by ruled items (no «เพิ่มช่วงมีผลใหม่», no "in your shop" tax column, no AI card, extra default-set row, longer draft chip). Pay (`widths/settings-pay-owner-1536-{th,en}.png`): 2,205 / 2,193 (r3 2,697 / 2,737), three-column field grid, bank chips one line, labels ≤ 2 lines, only V5 values cut. Life (`widths/settings-life-owner-1536-{th,en}.png`): one row per template item, 1,761 / 1,729 (r3 2,357). Holidays (`widths/settings-holidays-owner-1536-{th,en}.png`): button + note on one row, note two lines. |
| **X2** SSO threshold | **FIXED** | 1366 th + en (`widths/law-owner-1366-{th,en}.png`): table in a 766 px card, all 7 columns, chip inside with padding, no scroller, no cut cell (V1 wrapping only). 1280 th + en (`widths/law-owner-1280-{th,en}.png`): five per-date cards, label left / value right, chip top right on one line, tidy; tax table and the two lower cards inside their cards. |
| **M2** holidays preset note | **FIXED** | 1024 (`14v-settings-holidays/owner-1024x768-{en,th}.png`, `…/manager-1024x768-en.png`): full-width button, note under it, 4 lines en / 3 lines th. 390 (`…/owner-390x844-{th,en}.png`): same, 4 / 5 lines. Readable in all. Holiday rows at 1024 still wrap name and kind to 2–3 lines (r2 M2 second half) → VIS-5e. |
| **E1** | **FIXED** | `results.jsonl` = 153 rows, 153 distinct keys, timestamps 14:52–15:21Z. No PAGE-HEIGHT, no FOLD. FAILs are only the two known kinds: EN-THAI 75 (HR tab strip) and PAGE-CRASH 4 (walker-blocked POST on the holiday preset). HSCROLL-EL only on the declared strips. |
| **E2** | **FIXED** | `extra/leave-presets-open-manager-branch-1440-{th,en}.png` start at the page top (top bar, page title and tab strip fully visible), fold open, nine rows, reason line, no form or button. |

## 2. Regression sweep

- **1440 / 1024 / 390, th + en, all viewers in the walk:** script comparison r3 → r4 of 157 pictures (153 walk + 4 extra): 151 identical below the top bar; 6 differ = the four holidays 1024 cells (owner + manager, th + en — the M2 change) and the two re-captured extra shots (E2). No other cell changed, so every r2 judgement for these sizes stands. By eye this round: `14v-settings-rules/owner-1024x768-en.png`, `14v-settings-pay/owner-1024x768-th.png`, `14v-settings-life/owner-1024x768-th.png`, `14v-settings-life/owner-1440x900-en.png`, `15-law/owner-390x844-en.png`, `15-law/owner-1024x768-th.png`, `x7-todo-h4.8-apikeys/owner-1024x768-en.png`, `14-settings/owner-390x844-en.png` — no table outside its card, no overlap, no wrapped button label, menu intact, connections card under the menu (below the content at 390).
- **New widths (1280 / 1366 / 1440 / 1536):** `widths.json` 128 pages — `pageH` false, `scrollers` empty, `cut` empty, `errs` empty on every row; connections card "under-menu" on every row. By eye: `widths/settings-rules-owner-1280-en.png` (labels ≤ 2 lines, all buttons one line), `widths/settings-connect-owner-1366-en.png`, `widths/settings-life-owner-1280-en.png`, `widths/settings-leave-owner-1536-en.png` — clean. Heights vs r3 at 1536: all shorter or within +18 px, except holidays +185 / +208, which is only the page now being as tall as the menu + connections column (content card itself is shorter).
- Mid-word cuts: V1 header, V4 date, V5 input values. Nothing else seen.

## 3. Roles — no leak, no finding

| Viewer | Pictures opened | Controls | Sensitive data |
|---|---|---|---|
| Manager | `widths/settings-pay-manager-1536-th.png`, `…-rules-manager-1366-th.png`, `…-shifts-manager-1536-th.png`, `…-connect-manager-1366-th.png`, `…-life-manager-1536-th.png`, `…-leave-manager-1366-th.png`, `widths/law-manager-1366-th.png`, `14v-settings-holidays/manager-1024x768-en.png` | pay: two text cards, no input, no button, no bank / filing cards. rules: OT form + deduction rule as text. shifts: archive + add + labor form; work minutes as text with «เปลี่ยนได้เฉพาะเจ้าของร้าน». connect: LINE form, no API-key card. life: one line «เมนูนี้ไม่มีส่วนที่คุณตั้งค่าได้ — เลือกเมนูอื่นทางซ้าย», menu without «สิทธิ์ผู้จัดการ» and «วงจรพนักงาน». law: same tables as owner. | none: no account number, tax id, filing data, pay figure or API key. |
| Manager-branch | `widths/settings-pay-manager-branch-1280-th.png`, `…-rules-manager-branch-1536-th.png`, `…-shifts-manager-branch-1280-th.png`, `…-connect-manager-branch-1536-th.png`, `…-holidays-manager-branch-1280-th.png`, `…-holidays-manager-branch-1536-th.png`, `…-life-manager-branch-1366-th.png`, `widths/law-manager-branch-1280-th.png`, both `extra/leave-presets-open-*` | pay: text only. rules: deduction rule text only. shifts: no archive on whole-shop rows, branch select = own branch, work minutes and labor as text. connect: LINE values as text + reason «ค่าแจ้งเตือน LINE ใช้ทั้งร้าน — ผู้ดูแลทุกสาขาเป็นผู้แก้ · คุณดูค่าได้อย่างเดียว», no API-key card. holidays: no preset button (note text only), «ลบ» only on the own-branch row, branch select = own branch. life: the "nothing to set here" line. leave fold: view-only with reason. law: tables + sentence that they apply to every branch. | labor card shows the shop target «฿1,500» sales per person-hour (shop config, accepted in r1); nothing else. |

No disabled or grey control without a reason seen. M4 (row misalignment, visible again in `widths/settings-holidays-manager-branch-1280-th.png`) and M5 are unchanged and already on the VIS-5e list.

## 4. Press evidence

`press/press.json`: 43 presses, all `ok: true`, `crash: false`, `errors: []` (E4). Opened 7:
- `press/11-onApplyPreset.png` — flash «ใส่วันหยุดราชการที่ยังไม่มีแล้ว», list filled (14 added), normal page.
- `press/09-onAddHoliday.png` — flash «บันทึกแล้ว», new row «QCV5dPress หยุด».
- `press/07-onAddLeavePreset.png` — flash «บันทึกแล้ว», new row with the maternity warning line.
- `press/36-onSaveBankProfile.png` — flash «บันทึกแล้ว», pay tab normal.
- `press/41-apikeys-issue.png` — copy-once key box + «เสร็จแล้ว», key row with «เพิกถอน».
- `press/42-apikeys-revoke-confirm.png` — row now «เพิกถอนแล้ว», no button.
- `press/43-lifecycle-save.png` — page scrolled to `#hr-life`, form intact; the flash is above the fold in this shot (JSON: «บันทึกแล้ว»).

No error page in any of them.

## 5. Not verified

- The three-column frame itself (unreachable under `max-w-7xl`; accepted deviation).
- Manager / manager-branch width shots in en (th only exist); MK / MKB / MP viewers (not in the matrix).
- Presses by non-owner, in en, at 1024 / 390; 36 of 43 press PNGs not opened (JSON only).
- 97 of 128 width shots and 139 of 153 walk shots not opened by eye (walk shots covered by the pixel comparison with r3; width shots by `widths.json`). r3 had no manager width shots, so those 64 pages have no earlier twin.
- Small-text clipping on the tall 390 pages (rules, pay, life) — unchanged pixels since r3, where they were seen only reduced.
- Widths between the measured ones (e.g. exactly where the SSO table switches at a 704 px card, ≈ 1304 px viewport); sidebar collapsed.
- Open states «เพิ่มชุดคอลัมน์», «ช่วงมีผลอื่น (n)»; law statuses other than in-force / draft; template add / move / remove; hover / focus.
- Width shots were taken on a seed already used by the press run (E3).

## 6. Moves to VIS-5e

1. V1–V5 above.
2. Holiday rows at 1024 wrapping name / kind to 2–3 lines (second half of r2 M2).
3. By ruling, unchanged: M1, M3–M6, N3–N5 and the r1 / r2 deferral lists.
4. Evidence hygiene: width shots on the clean seed (E3); count presses without the counter row (E4).

## 7. Pictures opened

Mockup `08-settings-ai.png`.
`widths/`: law owner 1536 th + en, 1366 th + en, 1280 th + en · law manager 1366 th · law manager-branch 1280 th · pay owner 1536 th + en · pay manager 1536 th · pay manager-branch 1280 th · life owner 1536 th + en, 1280 en · life manager 1536 th · life manager-branch 1366 th · holidays owner 1536 th + en · holidays manager-branch 1280 th, 1536 th · rules owner 1280 en · rules manager 1366 th · rules manager-branch 1536 th · shifts manager 1536 th · shifts manager-branch 1280 th · connect owner 1366 en · connect manager 1366 th · connect manager-branch 1536 th · leave owner 1536 en · leave manager 1366 th.
`15-law/`: owner 1440 th, 1024 th, 390 en.
`14v-settings-holidays/`: owner 1024 en + th, 390 th + en · manager 1024 en.
`14v-settings-rules/`: owner 1024 en. `14v-settings-pay/`: owner 1024 th. `14v-settings-life/`: owner 1024 th, 1440 en.
`x7-todo-h4.8-apikeys/`: owner 1024 en. `14-settings/`: owner 390 en.
`extra/`: leave-presets-open th + en.
`press/`: 07, 09, 11, 36, 41, 42, 43.
