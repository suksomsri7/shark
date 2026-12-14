# HR VIS-5e — visual review r2, delta for fix round 2 (3 Dec 2026)

Read-only review of `/root/qc/hr-vis5e-fix2/` (holiday year field · leave form hidden without the right · leave refusals on the page) against `/root/qc/hr-vis5e-fix/`. No server, build, DB, tsx/tsc, git writes. Scratch only under `/tmp/v5e-vr2d/` (tiles and contact sheets cut from the pictures). Paths are relative to `/root/qc/hr-vis5e-fix2/` unless they start with `/`. One read-only look at `/root/projects/shark-hr/src/lib/modules/hr/ui.tsx:300-322` to confirm where the two new lines are drawn.

## VERDICT: FIX REQUIRED (one small placement fix on the leave page) — the year field passes

- (a) Holiday year field: PASS, nothing to fix.
- (b) Leave page: the refusal message is drawn in the middle of the page (under the pending list, above the form). In 3 of the 13 refusal pictures it is below the first screen at 1440×900, and no refusal was pictured at 390 at all. The page comes back at the top with an empty form, and a successful request shows no line either, so from the first screen a refusal and a success look the same. This is D1. D2 (the no-permission line) is confusing where it sits and is cheap to fix in the same edit.
- Privacy by eye: no violation. One question for a ruling (D6).

## 1. Year field — PASS

| check | result | pictures |
|---|---|---|
| th shows B.E., en shows C.E. | th field «2569» + suffix «พ.ศ.», header «วันหยุด 2569». en field "2026" + suffix "AD", header "Holidays 2026". Previous round th field was «2026». | `press/pics/14v-settings-holidays--owner--th--1440.png`, `--en--1440.png`, `--th--390.png`, `--en--390.png`, same four for `manager-branch`; before/after crops of `14v-settings-holidays/{owner,manager,manager-branch}-{1024x768,1440x900}-{th,en}.png` in both rounds |
| suffix readable, aligned, not clipped | Field, suffix and the «ปี» / "Year" button sit on one line with the header at 1024, 1440 and 390, same height as the button, nothing cut. At 390 the header, field, suffix and button still fit one row in both languages. | same, plus `14v-settings-holidays/manager-390x844-th.png`, `-en.png`, `owner-390x844-en.png` |
| type + submit shows the right year | th: typed 2574 → header «วันหยุด 2574», button «ใส่วันหยุดราชการปี 2574», «ยังไม่มีวันหยุดในปีนี้»; after adding: «บันทึกแล้ว», row «7 เม.ย. 74 · QC F2 2031». en: typed 2032 → "Holidays 2032", "No holidays this year"; after adding: "Saved", row "7 Apr 2032". manager th 2576, manager-branch en 2032 and th 390 (2574) the same. Log: submitted value C.E. (2031/2032/2033), stored date C.E. | `press/f2b/1-year-*` (12), `press/f2/1-year-*` (12), `press/f2b/5-holiday-added.png` |
| settings shifts tab | Unchanged from the previous round (machine: only the avatar spinner differs; by eye the same). | `press/pics/14-settings--owner--*`, `--manager-branch--*` (8), `14-settings/manager-*` (4) |

Cosmetic, not from this round: the submit button is labelled only «ปี» / "Year"; th list rows show a two-digit year («13 เม.ย. 69») while en shows four; the "add holiday" date is not pre-set to the chosen year.

## 2. Viewer without the right (payrollSelf) — form gone, line is confusing (D2)

Seen in `press/pics/09-leave--payrollSelf--{th,en}--{1440,390}.png` and `press/f2{,b}/3-noform-payrollSelf-*` (8): no form; other blocks unchanged from `/root/qc/hr-vis5e-fix/cov-09-leave/payrollSelf-1440x900-th.png`.

What the user reads, top of the page:

> **ใบลารออนุมัติ (0)**
> ไม่มีใบลารออนุมัติ — คำขอลาของพนักงานจะมาแสดงที่นี่
> ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน

Plainly: yes, this is confusing. Both grey lines have the same size and colour and sit under the heading "leave awaiting approval", so the second reads as "you have no right to see pending leave". Nothing says it is about filing a leave request; the page subtitle still says «อนุมัติ/ยื่นใบลา». A payroll officer who wants a day off will not learn from this page that it is the request that is closed.

Cause: the request form never had a heading of its own; it lives inside the "pending" section, so its replacement has no context.

Proposal, existing wording only:
- Take the line out of the pending section and give it its own small section placed after it (best: directly above «วันลาคงเหลือของฉัน»), with the heading «ยื่นใบลา» / "File leave" — the existing button label without the "+" — and the existing sentence «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» / "No access yet — contact the shop owner" as its body.
- Minimum if no new section is wanted: one line «ยื่นใบลา: ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» with a visible gap from the pending text.

## 3. Refusal messages

Text and language — all correct and whole, one line each at 1440:

| refusal | th | en | pictures |
|---|---|---|---|
| overlap | «ช่วงนี้มีใบลาที่รออนุมัติหรืออนุมัติแล้ว — ยกเลิกใบเดิมก่อน หรือเลือกวันอื่น» | "These dates already have a pending or approved leave. Cancel it first or pick other dates" | `press/f2/2-overlap-{staff,manager}-{th,en}.png`, `-owner-th.png`, `-manager-branch-en.png` |
| all days off | «ช่วงที่เลือกเป็นวันหยุดทั้งหมด — ไม่ต้องยื่นลา» | "All the selected days are days off. No leave request is needed" | `press/f2b/5-daysoff-staff-{th,en}.png`, `-manager-en.png` |
| to before from | «วันเริ่มลาต้องไม่หลังวันสิ้นสุด» | "The start date must not be after the end date" | `press/f2/2-range-staff-th.png`, `-manager-en.png` |
| no permission (forged POST only) | «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» | "No access yet — contact the shop owner" | `press/f2{,b}/3-directpost-payrollSelf-{th,en}.png` |

English pages show English sentences (better than the ruling's fallback). No error page in any picture.

### D1 — fix now: the message is not on the first screen once the pending list is long

The message is drawn after the pending list and its two bulk buttons. Measured top of the red text in the 1440-wide full-page pictures (viewport 900 high):

| picture | pending rows | message at y | on first screen |
|---|---|---|---|
| `press/f2/2-overlap-staff-th.png` | 1 | 427 | yes |
| `press/f2/2-overlap-staff-en.png` | 2 | 488 | yes |
| `press/f2/2-range-staff-th.png`, `press/f2b/5-daysoff-staff-{th,en}.png` | 6 | 735–739 | yes |
| `press/f2/2-overlap-manager-th.png` | 5 | 741 | yes |
| `press/f2/2-overlap-manager-en.png` | 6 | 802 | yes, last lines |
| `press/f2/2-overlap-owner-th.png` | 7 | 865 | only the top edge of the box |
| `press/f2/2-overlap-manager-branch-en.png` | 8 | 926 | **no** |
| `press/f2/2-range-manager-en.png`, `press/f2b/5-daysoff-manager-en.png` | 12 | 1174–1177 | **no** |

- 390: **no refusal picture exists at 390** (all 13 are 1440 wide). From the 390 cells (`09-leave/manager-390x844-th.png`): two pending cards already put the form at y≈620, so with three or more pending rows the message is below an 844-high screen. For a manager on a phone this is the normal case.
- After a refusal the page is back at the top, the form is empty, and the first screen shows only the pending list. A success (`press/f2/2-success-*.png`, 6) shows no confirmation line either (the new row is the only sign). So from the first screen a refusal looks like a success, or like nothing happened.
- Styling: the box has the grey line border with red text. The other HR refusal of this ticket (`/root/qc/hr-vis5e-fix/press/B-fix-b/2-cancel-refused-staff-th.png`) is a red-framed box at the very top of the page, under the page header. The new one is neither at the top nor red-framed.

Fix: draw the message as the first thing in the leave page content (above «ใบลารออนุมัติ»), with the same red frame as the approvals page alert. Re-picture one refusal at 390 and one with ≥ 8 pending rows at 1440.

### D3 — follow-up: the form comes back empty

After any refusal every field is back to its default (all refusal pictures). At 390 the manager form is six controls on five rows (employee, leave type, part of day, from, to, reason — `09-leave/manager-390x844-th.png`); a wrong end date means choosing the employee and the type again, picking two dates again and retyping the reason. Annoying, and together with D1 it invites a second blind submit; for the overlap case a re-submit is refused again, so no double leave results. Not a blocker once D1 is fixed. Follow-up: keep the entered values after a refusal.

### D4 — cosmetic: forged POST shows the sentence twice

`press/f2b/3-directpost-payrollSelf-th.png`, `-en.png`: the red box «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» and directly under it the same sentence in grey. Reachable only by a hand-made POST. Goes away with D2.

## 4. Viewers who keep the form — unchanged

Owner, manager, manager-branch, staff (`press/pics/09-leave--{owner,manager-branch,staff}--*`, `09-leave/manager-*`, 1024: `09-leave/{owner,staff}-1024x768-th.png`, `owner-1024x768-en.png`, `manager-branch-1024x768-en.png`):
- Form identical to the previous round; reason on its own full-width row at 1440, 1024 and 390, placeholder whole, button below.
- Staff cells are pixel-identical to the previous round except the avatar spinner (machine), and read the same by eye.
- Owner/manager cells are 122–162 px taller than the previous round. Cause seen by eye (`press/pics/09-leave--owner--th--1440.png` vs `/root/qc/hr-vis5e-fix/09-leave/owner-1440x900-th.png`): a «ผลกระทบต่อกะ · ต้น · 3 ธ.ค. 69» card now shows because the seeded approved sick leave falls on the walk day (3 Dec instead of 2 Dec). Seed date, not the fix.

## 5. Privacy by eye — no violation

- staff: balance = own; history and pending = only «น้ำฝน» (own rows) in every staff picture, including after six requests (`press/f2/2-range-staff-th.png`, `press/f2b/5-daysoff-staff-*.png`); no employee picker; OT block has no other person.
- payrollSelf: own balance, empty history, no other person's leave or leave reason. The OT block still shows ต้น's pending OT request with its reason and Approve/Reject — identical to the previous round (`/root/qc/hr-vis5e-fix/cov-09-leave/payrollSelf-1440x900-th.png`), an OT request, covered by the r1 ruling that this viewer is a payroll officer.
- Settings for staff and payrollSelf: 404 (16 pictures, two distinct images).

### D6 — question for a ruling (not from this round, first time pictured)

`press/f2/2-overlap-staff-th.png`, `2-success-staff-{th,en}.png`, `2-range-staff-th.png`: once a staff member has a pending request, their page shows «ใบลารออนุมัติ (n)» with checkboxes, «เลือกทั้งหมด», «อนุมัติที่เลือก (0)» and «ไม่อนุมัติที่เลือก (0)» over their own requests. Earlier walks never showed it because the staff viewer had no pending leave. By this round's own rule ("a control whose action would refuse the viewer is not shown") the bulk approve/reject controls should not be offered to a viewer who cannot approve. I could not judge by eye whether the action refuses; nobody else's data is shown.

## 6. Other

- Cosmetic, en: leave history rows on the English page read «ยื่นโดย ผู้จัดการสาขาหัวหิน (QC HR)» (`press/f2/2-range-manager-en.png`, lower part) — Thai label on en.
- Known by ruling: `press/f2/1-year-owner-en-1440-preset.png` shows the Thai sentence «ยังไม่มีชุดวันหยุดราชการของปีนี้ — เพิ่มวันหยุดเองได้» on the English page (action result messages stay Thai).
- Evidence note: `press/f2/2-daysoff-staff-*-3.png`, `-4.png` (4) show no message — the Saturday chosen was a working day and the leave was filed (log steps 21–22 `ok:false`). Superseded by `press/f2b/5-daysoff-*`. Their leftover rows (13, 14, 20, 21 มี.ค. 70) are in later staff pictures.
- Capture artefacts, not product: a second top bar stitched into the middle of `press/f2/2-success-owner-th.png` and `2-success-manager-branch-en.png`; header shifted ~10 px in `press/f2/2-overlap-manager-th.png` and `2-range-staff-th.png`.
- Nothing else looks broken.

## Findings in one table

| # | class | what | where |
|---|---|---|---|
| D1 | **fix now** | Refusal message mid-page: off the first screen with ≥ 8 pending rows at 1440, never pictured at 390; grey frame instead of the red-framed top alert; refusal and success look the same from the top | `press/f2/2-overlap-manager-branch-en.png`, `2-range-manager-en.png`, `press/f2b/5-daysoff-manager-en.png`, `2-overlap-owner-th.png` |
| D2 | **fix now** (same edit) | No-permission line reads as "no right to see pending leave" | `press/pics/09-leave--payrollSelf--*` |
| D3 | follow-up | Form empty after a refusal (six controls to redo at 390) | all refusal pictures |
| D4 | cosmetic | Same sentence twice after a forged POST | `press/f2b/3-directpost-payrollSelf-*` |
| D5 | coverage | No 390 picture of any refusal | — |
| D6 | ruling | Staff sees bulk approve/reject controls on own pending leave | `press/f2/2-overlap-staff-th.png` |
| D7 | cosmetic | «ยื่นโดย …» on en history | `press/f2/2-range-manager-en.png` |

## Counts

Opened by me: **150 picture files** (136 distinct images).
- `press/pics/`: 48 of 48 (the 16 settings pictures of staff/payrollSelf are two distinct 404 images by md5; one of each opened). Tall pictures read as native-size tiles.
- `press/f2/`: 36 of 36 · `press/f2b/`: 22 of 22. Read at native size: the first 900 px of the 8 overlap/range pictures, a band around the message for all 13 refusal and 4 forged-POST pictures, the six f2b owner year pictures. Read on reduced contact sheets (content area, 62 %): the other year pictures, the 6 success pictures, the 4 failed days-off pictures, the 8 no-form pictures (390 at native size).
- Walker cells of the new folder: 28 (14v: 15 · 14-settings: 4 · 09-leave: 9; widths 1440, 390, 1024), partly as crops.
- Previous round: 15 (12 year-field crops, owner leave th 1440, `cov-09-leave/payrollSelf`, `press/B-fix-b/2-cancel-refused-staff-th.png`).
- Mockup: 1 (`design-hr/05-leave-ot.png`).

Machine only (Pillow, threshold 24/255): the owner / manager-branch / staff walker cells at 1440 and 390 differ from the `press/pics/` picture of the same viewer only in the header strip (avatar spinner; at 390 the scroll position of the tab strip) — so of the 40 requested 1440/390 walker cells, 12 manager cells and 3 others were read by eye and the rest stand on their `press/pics/` twin. `14-settings/*` (36 cells) differs from the previous round only in the avatar. Widths 1280/1366/1536 of `14v` and `14-settings`: machine only (difference confined to the year-field band).

## Not judged

- Any refusal message at 390 or 1024 (no pictures) — D1's 390 statement is reasoning from the layout, not a picture.
- The no-permission refusal through the real UI (the form is hidden; only the forged POST exists), and the other returned refusals of ruling 3 (balance, half-day/hours rules, employment dates, not linked) — not pressed.
- Whether the staff bulk approve/reject action refuses (D6).
- Mockups: `05-leave-ot` has no request form and no message state, so there is nothing to compare; `08-settings-ai` not opened.
- Tap sizes, focus order, real mobile browsers, sticky header behaviour (full-page shots).
- The lower parts of the six success pictures beyond the first 1,000 px, except `2-range-manager-en.png` and `2-overlap-staff-th.png` (read to the end).
