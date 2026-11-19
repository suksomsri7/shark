# HR VIS-5d build report — settings `?tab=` panels + law table (mockup 08)
Tree `/root/projects/shark-hr-l3` · branch `wip/hr-vis-5d` · base `session/hr` c4f5b2b99 · lane DB ep-ancient-truth (qc-hr.sh) · not pushed.
Builder commits this round (on top of WIP 426fc6839 + oracle edits 73d2ee5aa / 64ad9da78):
2a48861bb (no `min-w-[` in SSO table) · db2dab02c (frame, accounting row, SSO table by container width, LINE time width, template ink) · 6b1474473 (engine form one row, "All" link 44 px) · f7664c955 (last 13 px controls) · this report.

## 1. What was built, per tab (all from brief §3; content moved, not rewritten; actions/inputs/gates unchanged)
Frame (`settings-ui.tsx` `SettingsFrame`): ≥1536 three columns 250 | content | 380 (connections card right, as mockup) · 1024–1535 menu + connections card stacked in the left column (220/240 px) | content · <1024 one column: menu = scrolling row (`data-scroll="x"`), content, connections card last. Page `max-w-7xl`, `ModuleTabs wrap` on both pages.
Menu (`SettingsNav`): heading "ตั้งค่าพนักงาน", items in mockup order กะและตารางงาน · ประเภทลาและโควตา · วันหยุด · กฎสาย/OT · รอบจ่าย · ตารางกฎหมาย (`hr-settings-law-link`, built in page.tsx) · สิทธิ์ผู้จัดการ (OWNER only → `/app/settings/staff`, Q3) · การเชื่อมต่อระบบ · วงจรพนักงาน (Q1, `canSeeLifecycle` only); footnote "ตารางกฎหมายใช้ร่วมทุกสาขา · กะ/วันหยุด/กฎสาย ตั้งแยกรายสาขาได้" (Q5); items ≥44 px, one `aria-current`.
- **shifts** (default): shift card (rows name · time · branch · archive when `all ∨ unitId`) + add form (3-column grid) · `WorkSettingsCard` · `LaborSettingsCard` (Q2).
- **leave**: leave-type card + add form + `LeavePresetSection` (law presets fold; "off" chips removed — W2-allowed) + `LeavePolicyWarningLines`.
- **holidays**: year switch (GET form carries hidden `tab=holidays`, X3) · list + add · government preset (`all` only).
- **rules**: clock section (same `clockOk` gate; policy forms `all` only; sites per branch) · OT request policy · `AttendancePayPolicyCard`.
- **pay**: `PayrollEngineCard` (form one row) · `PayrollAccountingCard` (book · pay account · posting switch on one row) · `BankSettingsCard` (profile form 3 columns ≥1280, column-set form folded under "เพิ่มชุดคอลัมน์") · `FilingSettingsCard` (3 columns ≥1280).
- **connect**: `LineSettingsCard` (non-saver = read-only values + reason, `hr-set-readonly-*`) · `ApiKeysCard` (OWNER) .
- **life**: `LifecycleMsg` + `LifecycleSettings`; templates edited by `TemplateRowsEditor` (Q8, writes the original `key | title | dueDays` textarea; no JS = textarea); save button `hr-life-save` (ruling 5).
- Tab the viewer lacks → menu + `hr-set-empty`. Result line `hr-settings-message` in the returning tab's panel; redirects append `&tab=<const>`; 22 inline wrappers unchanged except redirect target (X1 green).
- Connections mini card: "การเชื่อมต่อ (ย่อ)" + "ทั้งหมด" → `/app/settings/connections`; 2 rows: บัญชี "ลงบัญชีเงินเดือน" (tick = `getPayrollAccounting().link === "ONE"`) → `?tab=pay#hr-pay-accounting` · แชท LINE พนักงาน → `?tab=connect#hr-line-settings` (tick = `linePolicyOf().enabled`).
- **LINE row subtitle (verbatim from mockup):** "แจ้งกะ · ผลอนุมัติ · สลิป" (en "Shift notices · approval results · payslips"). Event mapping: แจ้งกะ = ROSTER + SWAP_ASK · ผลอนุมัติ = LEAVE + OT + SWAP · สลิป = SLIP.
- **law page**: same frame/menu (law item current) · title "ตารางกฎหมาย" + "(มีวันที่มีผล · ร้านดูได้อย่างเดียว)" · howPicked · readOnly line · red warn · SSO card = 7-column table when the card is ≥48rem (1440), otherwise one card per effective date (1024–1280 content column, 390) · tax card (bands, "มีผล <day>" chip, wht method foot) · deductions + "OT และค่าแรงขั้นต่ำ" side by side ≥640 · other effective dates of a kind fold under "ช่วงมีผลอื่น (n)" (every row still rendered).
- Read-only instead of disabled (§7.3): LINE inputs (MB/MKB), lifecycle (MKB) + autoRevokePin/revokeAppAccess reason (MK), filings (MP), API-key issue reason, law-preset "off" chips removed.

## 2. Remaining differences from mockup 08 (reviewer list)
1. Owner-list / NF (ruled, not built): AI assistant card (3 observations, "ใช้ข้อเสนอจัดกะ (ร่าง)", "สร้างงานในบอร์ด", "ถามต่อ") · "เพิ่มช่วงมีผลใหม่" · law-table edit history + "ประวัติ" link · "ร้านยืนยัน <day> โดย <name>" · "ในร้านตอนนี้" column (tax card) · "ตามตารางกฎหมาย" link on the tax card · per-province minimum-wage table (shows `hr.law.minWageEmpty`) · POS / จอง / อนุมัติ / คลัง connection rows + "เปิดใช้" (Q7).
2. Three columns only ≥1536; 1024–1535 the connections card sits under the menu (app sidebar ~290 px).
3. Law title note says "ร้านดูได้อย่างเดียว" instead of "แก้ได้โดยไม่ต้องอัปเดตโปรแกรม" (§4 #4); second line has no "ทุกการแก้ไขเก็บประวัติ ผู้แก้ และเหตุผล" (#6).
4. Draft status label "ร่าง · รอนักบัญชียืนยัน" vs mockup "ร่าง · ยังไม่มีผล" (`hr.law.status.draft`, not changed — I1 forbids other keys).
5. Tax foot = real engine text ("หักส่วนที่หักไปแล้ว แล้วเฉลี่ยตามเดือนที่เหลือ"), not "÷ 12" (#16).
6. SSO card foot "รับรองโดย <platform approver> · <day> · เงินสมทบปัดเป็นบาทเต็ม" instead of "ชุดตั้งต้นจาก SHARK … ร้านยืนยัน …".
7. SSO table first row may be "ค่าตั้งต้นของระบบ (ยังไม่กำหนดวันเริ่มใช้)" (data row 1970-01-01) — mockup has only dated rows; drafts/later rows are all listed (mockup shows one "รอประกาศ" row).
8. OT card shows only the multipliers the law row has (QC data: ×1.5 weekday + basis text); mockup shows ×1.5 / ×2 / ×3 + "ตามประกาศ · ตรวจสอบ" chip. Header chips show the row's effective date + status (here "ค่าตั้งต้น…" + draft).
9. Deduction labels are one line (`hr.law.ded.*`) — mockup has a second muted line ("50% ของเงินได้", "ไม่มีเงินได้", "ตามจ่ายจริง") folded into the value/label text.
10. At 1024 the deduction / OT pair is narrow (labels wrap to 2–3 lines); at 1024 the SSO card is the per-date card list (tall), not the table.
11. ModuleTabs "ตั้งค่า" is not the active tab on `/settings/law` (law has its own HR tab "ตารางกฎหมาย", pre-existing).
12. Work / labor / attendance-pay / engine / accounting / bank / filings / LINE / API-key cards keep their own card style (h2 + padding) rather than the `.lt` header row; only shift / leave / holiday / clock / OT cards use `SetCard`.
13. Settings tabs are not drawn in the mockup — layout is the builder's (`.lt` cards, add form in the card foot).
14. Labels with muted colour on LINE selects/inputs (pre-existing pattern: label `text-muted` inherits into inputs) — not changed.

## 3. Walk (walk-hr, own build of f7664c955, :3263, clean seed `seed-hr-walk` down→up, pictures before any press) → `/root/qc/hr-vis5d-r2/`
150 cells (14-settings + 6 × 14v-settings-* × O/M/MB × 3 sizes × th/en = 126 · 15-law O/MB + cov 12 · x7 apikeys 12).
| state | cells | FAIL kinds |
|---|---|---|
| 14-settings | 18 | EN-THAI 9 (HR tab strip) |
| 14v-settings-leave / rules / pay / connect / life | 18 each | EN-THAI 9 each (HR tab strip) |
| 14v-settings-holidays | 18 | EN-THAI 9 · PAGE-CRASH 4 (walker artefact, below) |
| 15-law | 12 | EN-THAI 6 (HR tab strip) |
| x7-todo-h4.8-apikeys | 12 | EN-THAI 6 (HR tab strip) |
- PAGE-HEIGHT 0 (pay 1440 was 2653/2769 → th/en both ≤ 2400; law 1440 ≈ 1.7k ≤ 1800) · FOLD 0 · TABS-CLIP 0 · HSCROLL-PAGE 0 · HSCROLL-EL FAIL 0 (WARN 110 = declared scrollers: HR tab strip + settings menu row at 390) · DISABLED-NO-REASON 0 · RAW-ERROR / I18N 0 · SEED-DIRTY 0 · INV-LEAK 0.
- EN-THAI 75 = only the HR tab strip "ภาพรวม · ลงเวลา · … · ตั้งค่า" (pre-existing, VIS-5e); none from `hr.setview`.
- PAGE-CRASH 4 = walker primary click on `hr-holiday-preset` (O/M, 1440 + 390, th): the walker blocks the POST and Next shows "This page couldn't load" afterwards; the same button via the press-probe path is classed WARN BLOCKED-BY-WALKER, and the real press (§4) lands on `?msg=p.ok` with no error → ORACLE-EDIT request 1.
- TAP-44 WARN 608: HR tab strip 38 px (pre-existing) · 20×20 checkboxes inside 44 px labels (brief pattern) · `hr-apikeys-docs` link 16 px (H4.8, untouched) · at 390 two checkboxes squeezed to 14–19 px wide (`hr-bank-ack-untested`, lifecycle `revokeAppAccess`). No 13×13 control left on the settings page (API-key bundle radios, filing LTO fixed this round).
- Pictures opened by hand and compared with mockup 08: 15-law O 1440/1024/390 · settings shifts/rules/connect/life/pay O 1440 · leave O 1024 · shifts MB 1024 · pay O 390.

## 4. Real presses (browser, owner, th, 1440, :3263 build f7664c955) — `/tmp/v5d-b/press.mts` (= `hr-VIS-5d-press.mts.txt` + 5xx listener + error dump), output `/root/qc/hr-vis5d-r2/press/` (press.json + 44 PNG)
All 22 wrappers + cards, every result on the normal page with the Thai result line in the right panel:
onCreateShift · onArchiveShift · onSaveNormalMinutes · onSaveLabor · onCreatePolicy · onArchivePolicy · onAddLeavePreset (+ cleanup archive) · onAddHoliday · onDeleteHoliday · onApplyPreset (`msg=p.ok`, 14 holidays added, 14 deleted again) · onSaveClockPolicy · onSaveClockSite · onSaveAttendancePolicy · onSaveOtPolicy · onSaveAttPay · onSaveEngine (`run2=ok`) · onSavePayBook / onSavePayAccount / onSavePosting off + on (`pacct=ok`) · onSaveBankProfile · onSaveBankPreset · onDeleteBankPreset · filing-profile-save (`fmsg=saved`) · LINE save · API key issue (raw key shown) + revoke confirm · lifecycle save (`life=ok`).
Result: 44/44 entries ✅ (incl. 14 cleanup deletes + 1 count row) · pageerror 0 · console error 0 · HTTP 5xx 0 · server log: "Functions cannot be passed" 0, no error lines.
Note: filing-profile-save redirects to `?fmsg=saved#hr-filing-profile` without `tab=` (filings action, out of scope) — `settingsTabOf` maps `fmsg` → pay, so it lands on the pay tab (F1 green).
After: `seed-hr-walk --down` residue 0 (no base-row change reported) · QCV5dPress rows: shifts 0 · leave types 0 · holidays 0 · column sets 0 · API keys 0 · press sessions 0 · server stopped, :3263 free.

## 5. Suites (lane DB ep-ancient-truth, head f7664c955 = code head, QC_FORCE=1 unless noted) · logs `/tmp/v5d-b/suites/`
Picker: `# LEAN · changed: <15 src files> · oracles picked: qc-hr-h0.5 h2.2 h2.3 h2.4 h2.5 h2.6 h2.7 h2.9 h2.10 h2.11 h3.1 h3.2 h3.3 h3.4 h3.4-ytd-lib h3.5 h3.6 h3.7 h3.8 h3.9 h4.2-lib h4.3-lib h4.4 h4.5-lib h4.6 h4.8 hf-sso · skipped: …` (+ qc-hr-attendance qc-hr qc-bulk-ops qc-nav-functions qc-hf-hr-privacy qc-hr-leave-booking qc-payroll qc-hr-payadjust qc-payroll-reverse qc-hr-roster qc-booking-hours-hr qc-calendar qc-approval qc-approval-wiring qc-approval-edit qc-crm-c3.3 qc-crm-c0.3 qc-ai-proposals qc-ai-tools qc-chat-staff-perms qc-account-cpa seed-hr-qc), merge-base c4f5b2b99.
```
vis5d-unforced rc=0 28/28 failed=[]
vis5d-forced1 rc=0 28/28 failed=[]
vis5d-forced2 rc=0 28/28 failed=[]
seed-hr-qc rc=0 34/34 failed=[]
qc-hr-h0.5 rc=1 67/71 failed=['H0.5-S6.2', 'H0.5-S6.4', 'H0.5-S6.5', 'H0.5-S6.7']
qc-hr-h2.2 rc=0 60/60 failed=[]
qc-hr-h2.3 rc=0 79/79 failed=[]
qc-hr-h2.4 rc=0 68/68 failed=[]
qc-hr-h2.5 rc=0 79/79 failed=[]
qc-hr-h2.6 rc=0 56/56 failed=[]
qc-hr-h2.7 rc=0 94/94 failed=[]
qc-hr-h2.9 rc=0 58/58 failed=[]
qc-hr-h2.10 rc=0 57/57 failed=[]
qc-hr-h2.11 rc=0 70/70 failed=[]
qc-hr-h3.1 rc=0 58/58 failed=[]
qc-hr-h3.2 rc=0 64/64 failed=[]
qc-hr-h3.3 rc=0 51/51 failed=[]
qc-hr-h3.4 rc=0 85/85 failed=[]
qc-hr-h3.4-ytd-lib rc=0 -
qc-hr-h3.5 rc=0 53/53 failed=[]
qc-hr-h3.6 rc=0 62/62 failed=[]
qc-hr-h3.7 rc=0 68/68 failed=[]
qc-hr-h3.8 rc=0 78/78 failed=[]
qc-hr-h3.9 rc=0 60/60 failed=[]
qc-hr-h4.2-lib rc=0 -
qc-hr-h4.3-lib rc=0 -
qc-hr-h4.4 rc=0 86/86 failed=[]
qc-hr-h4.5-lib rc=0 -
qc-hr-h4.6 rc=0 69/69 failed=[]
qc-hr-h4.8 rc=0 48/48 failed=[]
qc-hr-hf-sso rc=0 41/41 failed=[]
qc-hr-attendance rc=0 31/31 failed=[]
qc-hr rc=0 9/9 failed=[]
qc-bulk-ops rc=0 13/13 failed=[]
qc-nav-functions rc=1 -
qc-hf-hr-privacy rc=0 194/194 failed=[]
qc-hr-leave-booking rc=0 14/14 failed=[]
qc-payroll rc=0 19/19 failed=[]
qc-hr-payadjust rc=0 27/27 failed=[]
qc-payroll-reverse rc=0 -
qc-hr-roster rc=0 24/24 failed=[]
qc-booking-hours-hr rc=0 13/13 failed=[]
qc-calendar rc=0 9/9 failed=[]
qc-approval rc=0 16/16 failed=[]
qc-approval-wiring rc=0 7/7 failed=[]
qc-approval-edit rc=0 12/12 failed=[]
qc-crm-c3.3 rc=0 90/90 failed=[]
qc-crm-c0.3 rc=0 88/88 failed=[]
qc-ai-proposals rc=0 16/16 failed=[]
qc-ai-tools rc=0 18/18 failed=[]
qc-chat-staff-perms rc=0 49/49 failed=[]
qc-account-cpa rc=0 107/107 failed=[]
qc-hr-h1.2 rc=0 73/73 failed=[]
qc-payroll-reverse rc=0 14/14 (PASS line; no JSON_SUMMARY)
qc-nav-functions rc=1 10/11 — S5 HOTEL (3/17 routes) + BOOKING (calendar/day) accordion only = known "nav S5 main" (HR-RESUME H2.11 control) — no HR item
```
- `-lib` entries are libraries (run = no output, rc 0); their suites were run as well (below).
- qc-hr-h0.5 67/71 = S6.2/6.4/6.5/6.7 PIN backfill = known lane-only red (HR-RESUME H2.11 "h0.5 S6.x lane-only"); untouched by this ticket.
Extra (suites with VIS-5d allowlists / brief §8 / parents of the picked libs):
```
qc-hr-h4.2 57/57 · qc-hr-h4.3 45/45 · qc-hr-h4.5 90/90 · qc-hr-h3.4-ytd 44/44 · qc-hr-vis-5a 42/42 · qc-hr-vis-5b 34/34 · qc-hr-priv-2 47/47 · qc-hr-leave-3 53/53 · qc-hr-preprod-1 57/57 · qc-hr-set-1 25/25 (all rc 0)
qc-hr-priv-3 27/28 rc=1 — S4 (expected red on a lane, per controller)
```
- fitness 54/54 noenv rc 0 · env rc 0 · fitness-hr 9/9 noenv rc 0 · env rc 0 (commits used --no-verify; these are the by-hand runs).
- typecheck (`NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M`, MemAvailable 23.7 GB) rc 0 on f7664c955.
- Every suite with a RESIDUE line: none.

## 6. §F self-check
- [x] 1 no new route (law page existed; menu = links) · `?msg=` codes unchanged allowlists · qc-nav-functions in the picked set
- [x] 2 no tx code touched
- [x] 3 scope unchanged (same `all` / unit filters; walk MB sees branch rows only)
- [x] 4 no dev text; refusals unchanged; read-only reasons are Thai `hr.setview.ro.*`
- [x] 5 no tx options
- [x] 6 no migration
- [x] 7 no privileged path touched
- [x] 8 no rate limit touched
- [x] 9 no outbox event
- [x] 10 changed files ⊆ brief §8 list + TemplateRowsEditor (Q8) + inventory + messages `hr.setview` + notes (S1 green)

## 7. ORACLE-EDIT requests
1. `scripts/walk-hr.mts` primary-click PAGE-CRASH · hunk: where the primary click outcome "page-crash … after a blocked request" is added as FAIL PAGE-CRASH · reason: the crash appears only because the walker itself blocked the server-action POST (same classification as the press-probe path, which reports WARN BLOCKED-BY-WALKER); the real press of `hr-holiday-preset` succeeds (`msg=p.ok`, 0 errors). Ask: class it WARN BLOCKED-BY-WALKER when a request was blocked before the crash.
2. None for qc-hr-vis-5d (28/28 after removing `min-w-[7rem]`).

## 8. Access
Nobody gains or loses access: same page gates (`canManageHrSettings`), same card gates and action gates; W2 per-viewer id sets green. Read-only viewers now see values as text + reason instead of disabled inputs (MB/MKB LINE, MKB lifecycle, MP filings). H3.10-F3 (managers see book/account names on the accounting card) unchanged per Q6.

## 9. Temp data left
None in the DB (residue checks above). Files outside the tree: `/tmp/v5d-b/*` (logs, build/serve/press/suite scripts), `/root/qc/hr-vis5d-r2/` (evidence). Server stopped.

## Round 2 (fix round 1) — visual review r1 `ledger/wo-notes/hr-VIS-5d-visual-r1.md` (shark-hr-merge) · controller ruling
Commits: 8cf64d51b (F1–F4, N1, N2, N6) · 9cee5bda8 (F1 follow-up: status chip one line → en 1440 height/fold back in limit). Evidence `/root/qc/hr-vis5d-r3/` (r2 untouched).
Builds: settings states walked on the 8cf64d51b build; law states (15-law, cov-15-law), width shots, extra shots and presses on the 9cee5bda8 build (9cee5bda8 changes `law-ui.tsx` only = law page only).

| finding | fix | commit | picture |
|---|---|---|---|
| F1 law en 1440 SSO table out of card | header cells + "System default…" cell wrap (`thW`/`tdW` = same classes with `whitespace-normal`), real dates `whitespace-nowrap` span, status chip one line; no `min-w-[`. Table form only when the card is ≥48rem (= 1440 here); 1024/1280/1366/1536/390 use the per-date cards. Walker: no `div.hidden.overflow-x-auto` scroller left (r2 had `997>838`); 1440 en height 1773 ≤ 1800, FOLD green | 8cf64d51b + 9cee5bda8 | `15-law/owner-1440x900-en.png` · `15-law/manager-branch-1440x900-en.png` · th: `15-law/owner-1440x900-th.png` |
| F2 holidays 390 preset | strip = column below `sm` (button `w-full`, note under it), row from `sm` | 8cf64d51b | `14v-settings-holidays/owner-390x844-th.png` · `…-en.png` |
| F3 engine card | form = flex-wrap: select its own width (whole option readable), two cap fields `w-52` (labels ≤ 2 lines), button nowrap; the 3 status lines merged into one paragraph (keeps pay 1440 ≤ 2400) | 8cf64d51b | `14v-settings-pay/owner-1440x900-th.png` · `14v-settings-pay/owner-1024x768-en.png` |
| F4 rules 1024 en save button | clock-policy form = flex-wrap, fields `basis-56`, button `whitespace-nowrap` (full width < sm) | 8cf64d51b | `14v-settings-rules/owner-1024x768-en.png` |
| N1 tax table 390 | tax headers wrap, band cell may wrap at " – "; walker: no table scroller at 390 (r2 `368>356`) | 8cf64d51b | `15-law/owner-390x844-en.png` · `…-th.png` |
| N2 life 1024 template titles | `TemplateRowsEditor` = `@container`: < 32rem the title takes the full row, days + "Due (days)" + buttons below; ≥ 32rem one row as before | 8cf64d51b | `14v-settings-life/owner-1024x768-en.png` |
| N6 MB "เพิ่มประเภทลาตามกฎหมาย" | verified refusal: `addLeavePresetAction` → `assertCan hr.employee.create` + `addLeavePreset` → `createLeavePolicy(unitId: null)` → `targetUnitRefusal` (whole-shop type needs all branches) ⇒ MB is refused. Fold kept (W2 id set), summary for `!canAdd` = new `hr.setview.lawPresetsView` "ประเภทลาตามกฎหมาย (ดูอย่างเดียว)" + reason line `hr-set-readonly-law-presets` (`hr.setview.lawPresetsRo`, inventory row VIS-5d); no add form for MB (unchanged) | 8cf64d51b | `14v-settings-leave/manager-branch-1440x900-th.png` (summary) · `extra/leave-presets-open-manager-branch-1440-{th,en}.png` (open: reason line, 0 forms) |
| R1 draft wording | ruled KEEP "ร่าง · รอนักบัญชียืนยัน" — no change | — | — |
| N3 N4 N5 + deferral list | VIS-5e — not touched | — | — |

### Walker r3 (153 cells = 150 + cov-15-law M/K/PS)
| state | cells | FAIL kinds |
|---|---|---|
| 14-settings · 14v leave · rules · pay · connect · life | 18 each | EN-THAI 9 each (HR tab strip, base) |
| 14v-settings-holidays | 18 | EN-THAI 9 · PAGE-CRASH 4 (walker-blocked POST on `hr-holiday-preset`; ORACLE-EDIT request 1 stands) |
| 15-law | 12 | EN-THAI 6 |
| cov-15-law (M 200 · K 404 · PS 404) | 3 | — |
| x7-todo-h4.8-apikeys | 12 | EN-THAI 6 |
PAGE-HEIGHT 0 · FOLD 0 · HSCROLL-EL: only declared strips (HR tab strip + 390 settings menu row) · DISABLED-NO-REASON 0 · SEED-DIRTY 0.

### Extra widths (no walker size for these states without a matrix edit → throwaway puppeteer `/tmp/v5d-b/widths.mts`, owner, th + en, 7 tabs + law, full-page) → `/root/qc/hr-vis5d-r3/widths/` (48 PNG + `widths.json`)
- 1280 / 1366: connections card under the menu · 1536: three columns, card in the right column (as mockup). Law: SSO per-date cards at all three (card < 48rem).
- Scans per page: page h-scroll none · table cell past its card none · no clipped scroller in `main` (the script's only hits were `span.sr-only`, a false positive of the scan) · pageerror/5xx 0.
- Heights (th/en): settings 1440-rule is 2400; at 1536 pay = 2697/2737 and life 2357 (content column ~520 px in the 3-column frame); at 1280 pay 2417/2549, 1366 pay 2377/2417. The 2400 limit is set for 1440 only (brief §9c) — noted, not changed.
- Viewers MK / MKB / MP: not in `walk-hr-matrix.json` (viewers O P PB PS M MB S K N) → not possible without a matrix edit; still oracle-only (W2/G1/G2).
- Manager on the law page: walker `cov-15-law|M|1440x900|th` (200, no FAIL) + `extra/law-manager-1440-{th,en}.png`.

### Presses (9cee5bda8 build, owner th 1440) → `/root/qc/hr-vis5d-r3/press/`
Re-ran the whole press script (page.tsx holds all 22 wrappers; engine, leave presets, template editor also touched): 42/44 ✅ first pass; `apikeys-issue` screenshot caught the button still "กำลังทำงาน รอสักครู่" (slow response, timing of the script) and the revoke step found no row yet → re-pressed with a 30 s wait (`press-apikeys-retry.json`, `41b-…`, `42b-…`): issue ✅ (raw key box), revoke ✅ ×2 (the first press's key had also been created), active QCV5dPress keys left 0. pageerror 0 · console error 0 · 5xx 0 · server log "Functions cannot be passed" 0, error lines 0 (pattern counts only).
After: `seed-hr-walk --down` residue 0, no base change · QCV5dPress shifts/leave/holidays/sets/keys 0 · press/width sessions 0 · server stopped, :3263 free.

### Suites round 2 (lane DB, head 9cee5bda8, QC_FORCE=1 unless noted) · logs `/tmp/v5d-b/suites-r2/`
Picker on the round's files (`pick-suites.sh <tree> f00745132 HEAD`): `# LEAN · changed: settings/page.tsx TemplateRowsEditor.tsx law-ui.tsx leave-presets-ui.tsx payroll-run-ui.tsx messages en/th · oracles picked: (same 27 as round 1) · skipped: …` + the same 22 module suites.
```
vis5d-unforced rc=0 28/28 failed=[]
vis5d-forced1 rc=0 28/28 failed=[]
vis5d-forced2 rc=0 28/28 failed=[]
seed-hr-qc rc=0 34/34 failed=[]
qc-hr-h0.5 rc=1 67/71 failed=['H0.5-S6.2', 'H0.5-S6.4', 'H0.5-S6.5', 'H0.5-S6.7']
qc-hr-h2.2 rc=0 60/60 failed=[]
qc-hr-h2.3 rc=0 79/79 failed=[]
qc-hr-h2.4 rc=0 68/68 failed=[]
qc-hr-h2.5 rc=0 79/79 failed=[]
qc-hr-h2.6 rc=0 56/56 failed=[]
qc-hr-h2.7 rc=0 94/94 failed=[]
qc-hr-h2.9 rc=0 58/58 failed=[]
qc-hr-h2.10 rc=0 57/57 failed=[]
qc-hr-h2.11 rc=0 70/70 failed=[]
qc-hr-h3.1 rc=0 58/58 failed=[]
qc-hr-h3.2 rc=0 64/64 failed=[]
qc-hr-h3.3 rc=0 51/51 failed=[]
qc-hr-h3.4 rc=0 85/85 failed=[]
qc-hr-h3.4-ytd-lib rc=0 -
qc-hr-h3.5 rc=0 53/53 failed=[]
qc-hr-h3.6 rc=0 62/62 failed=[]
qc-hr-h3.7 rc=0 68/68 failed=[]
qc-hr-h3.8 rc=0 78/78 failed=[]
qc-hr-h3.9 rc=0 60/60 failed=[]
qc-hr-h4.2-lib rc=0 -
qc-hr-h4.3-lib rc=0 -
qc-hr-h4.4 rc=0 86/86 failed=[]
qc-hr-h4.5-lib rc=0 -
qc-hr-h4.6 rc=0 69/69 failed=[]
qc-hr-h4.8 rc=0 48/48 failed=[]
qc-hr-hf-sso rc=0 41/41 failed=[]
qc-hr-attendance rc=0 31/31 failed=[]
qc-hr rc=0 9/9 failed=[]
qc-bulk-ops rc=0 13/13 failed=[]
qc-nav-functions rc=1 -
qc-hf-hr-privacy rc=0 194/194 failed=[]
qc-hr-leave-booking rc=0 14/14 failed=[]
qc-payroll rc=0 19/19 failed=[]
qc-hr-payadjust rc=0 27/27 failed=[]
qc-payroll-reverse rc=0 -
qc-hr-roster rc=0 24/24 failed=[]
qc-booking-hours-hr rc=0 13/13 failed=[]
qc-calendar rc=0 9/9 failed=[]
qc-approval rc=0 16/16 failed=[]
qc-approval-wiring rc=0 7/7 failed=[]
qc-approval-edit rc=0 12/12 failed=[]
qc-crm-c3.3 rc=0 90/90 failed=[]
qc-crm-c0.3 rc=0 88/88 failed=[]
qc-ai-proposals rc=0 16/16 failed=[]
qc-ai-tools rc=0 18/18 failed=[]
qc-chat-staff-perms rc=0 49/49 failed=[]
qc-account-cpa rc=0 107/107 failed=[]
qc-hr-h1.2 rc=0 73/73 failed=[]
qc-payroll-reverse rc=0 14/14 (PASS line)
qc-nav-functions rc=1 10/11 — S5 HOTEL + BOOKING accordion only (known "nav S5 main")
fitness noenv rc=0 :: JSON_SUMMARY {"total":54,"passed":54,"findings":[]}
fitness env rc=0 :: JSON_SUMMARY {"total":54,"passed":54,"findings":[]}
fitness-hr noenv rc=0 :: JSON_SUMMARY {"suite":"fitness-hr","total":9,"passed":9,"findings":[]}
fitness-hr env rc=0 :: JSON_SUMMARY {"suite":"fitness-hr","total":9,"passed":9,"findings":[]}
qc-hr-h4.2 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.2","total":57,"passed":57,"failed":[],"findings":[],"skipped":false,"for
qc-hr-h4.3 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.3","total":45,"passed":45,"failed":[],"findings":[],"skipped":false,"for
qc-hr-h4.5 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.5","total":90,"passed":90,"failed":[],"findings":[],"skipped":false,"for
qc-hr-h3.4-ytd rc=0 JSON_SUMMARY {"suite":"qc-hr-h3.4-ytd","total":44,"passed":44,"failed":[],"findings":[],"skipped":fa
qc-hr-vis-5a rc=0 JSON_SUMMARY {"suite":"qc-hr-vis-5a","total":42,"passed":42,"failed":[],"findings":[],"skipped":false,
qc-hr-vis-5b rc=0 JSON_SUMMARY {"suite":"qc-hr-vis-5b","total":34,"passed":34,"failed":[],"findings":[],"skipped":false,
qc-hr-priv-2 rc=0 JSON_SUMMARY {"suite":"qc-hr-priv-2","total":47,"passed":47,"failed":[],"findings":[],"skipped":false,
qc-hr-priv-3 rc=1 JSON_SUMMARY {"suite":"qc-hr-priv-3","total":28,"passed":27,"failed":["S4"],"findings":[{"id":"S4","se
qc-hr-leave-3 rc=0 JSON_SUMMARY {"suite":"qc-hr-leave-3","total":53,"passed":53,"failed":[],"findings":[],"skipped":fals
qc-hr-preprod-1 rc=0 JSON_SUMMARY {"suite":"qc-hr-preprod-1","total":57,"passed":57,"failed":[],"findings":[],"skipped":
qc-hr-set-1 rc=0 JSON_SUMMARY {"suite":"qc-hr-set-1","total":25,"passed":25,"failed":[],"findings":[],"skipped":false,"f
typecheck mem 15668 MB 13:50:15Z
typecheck rc=0 > tsc --noEmit  
DONE 13:52:44Z head 9cee5bda8
```
- Known reds unchanged from round 1: h0.5 S6.x (lane-only), nav S5 (main), priv-3 S4 (lane). Every RESIDUE line: none. `-lib` rows are libraries; their suites (h4.2/h4.3/h4.5/h3.4-ytd) are in the extra list.
- typecheck rc 0 (imports/JSX changed: leave-presets-ui imports settings-ui).

### Still not verified (round 2)
- MK / MKB / MP pictures (not in the walk matrix) · 1280/1366/1536 for manager / manager-branch (owner only, throwaway script) · non-owner and en presses · presses at 1024/390 · the open states of «เพิ่มชุดคอลัมน์» / «ช่วงมีผลอื่น» · TemplateRowsEditor add/move/remove behaviour (only the save press) · SSO table form at a width other than 1440 (it is shown only when the card is ≥48rem, i.e. 1440 in the walked/shot set).
- ORACLE-EDIT request 1 (walker primary-click PAGE-CRASH on a walker-blocked POST) still open.

## Round 3 (fix round 2) — visual review r2 `ledger/wo-notes/hr-VIS-5d-visual-r2.md` (shark-hr-merge) · controller rulings (X1 = option A)
Commit a3fb007a0 (settings-ui.tsx · law-ui.tsx · settings/page.tsx). Build of a3fb007a0 on :3263; clean seed (`seed-hr-walk` up) → walk → width/extra shots → presses → seed down. Evidence `/root/qc/hr-vis5d-r4/` (fresh folder: results.jsonl = 153 rows = 153 cells, one pass — E1).

| item | fix | commit | picture |
|---|---|---|---|
| X1 frame by container width | `SettingsFrame` is now an `@container`; columns follow the frame width, not the viewport: < 40rem one column (menu row) · 40–90rem menu (220 → 240 px from 56rem) + connections card stacked | content · ≥ 90rem three columns 250 | content | 380 (content keeps ≥ 48rem). Menu variants (`setNavCls`, nav card, heading, footnote, row→column) switched from `lg:` to the same container breakpoint. 1536 now renders like 1440 (content 936 px, SSO table) | a3fb007a0 | `widths/law-owner-1536-{th,en}.png` · `widths/settings-pay-owner-1536-{th,en}.png` · `widths/settings-life-owner-1536-th.png` · `widths/settings-holidays-owner-1536-en.png` |
| X2 SSO table threshold | table from a 44rem (704 px) card (was 48rem); status chip one line, headers + default-set cell wrap; no `min-w-[`. 1366: table th + en, all 7 columns inside the card (scan: no clipped scroller, no cell past the card). 1280 (card 680 px < 704): per-date cards in th and en — en needs ≈ 735 px | a3fb007a0 | `widths/law-owner-1366-{th,en}.png` (table) · `widths/law-owner-1280-{th,en}.png` (cards) |
| M2 holiday preset note | strip is an `@container`: < 40rem button full width + note under it (1024, 390, any narrow column); ≥ 40rem one row | a3fb007a0 | `14v-settings-holidays/owner-1024x768-en.png` · `…-390x844-{th,en}.png` · `widths/settings-holidays-owner-1536-en.png` (row) |
| E1 | fresh folder r4, one pass | — | `results.jsonl` 153 rows |
| E2 | extra shots: open the fold, scroll to top, then capture | — | `extra/leave-presets-open-manager-branch-1440-{th,en}.png` |
| M1, M3–M6 | VIS-5e — not touched | — | — |

### Measured (owner; throwaway `/tmp/v5d-b/widths4.mts`, 128 pages: owner th+en, manager th, manager-branch th × 8 pages × 1280/1366/1440/1536 → `widths/` + `widths.json`)
| viewport | frame | menu | content | connections card | SSO | law h th/en | pay h th/en | life h th/en | holidays h th/en |
|---|---|---|---|---|---|---|---|---|---|
| 1280 | 944 | 240 | 680 | under menu (240) | cards | 2345 / 2361 | 2417 / 2549 | 1761 / 1729 | 1085 / 1108 |
| 1366 | 1030 | 240 | 766 | under menu | table | 1773 / 1849 | 2377 / 2417 | 1761 / 1729 | 1085 / 1108 |
| 1440 | 1104 | 240 | 840 | under menu | table | 1743 / 1773 | 2301 / 2397 | 1761 / 1729 | 1085 / 1108 |
| 1536 | 1200 | 240 | 936 | under menu | table | 1743 / 1773 | 2205 / 2193 | 1761 / 1729 | 1085 / 1108 |
- All 128 pages: page h-scroll none, table cell past its card none, clipped scroller in `main` none (scan now skips `sr-only`), pageerror / 5xx 0. Manager / manager-branch pages are short (their tabs hold read-only cards; 989 px = shell height) — law for both: table at 1366/1440/1536, cards at 1280.
- Three columns are not reached at any of these widths: the page root is `max-w-7xl` (80rem) — pinned by qc-hr-vis-5d S6 — so the frame never reaches 90rem. See ORACLE-EDIT request 2.
- The first widths run crashed (esbuild `__name` inside `page.evaluate`) and left 3 of its own sessions; patched with a page shim, re-run, and the 3 sessions deleted (userAgent `qc-vis5d-widths`).

### Walker r4 (153 cells)
| state | cells | FAIL |
|---|---|---|
| 14-settings · 14v leave · rules · pay · connect · life | 18 each | EN-THAI 9 each (HR tab strip) |
| 14v-settings-holidays | 18 | EN-THAI 9 · PAGE-CRASH 4 (walker-blocked POST, request 1) |
| 15-law | 12 | EN-THAI 6 |
| cov-15-law (M 200 · K 404 · PS 404) | 3 | — |
| x7-todo-h4.8-apikeys | 12 | EN-THAI 6 |
HSCROLL-EL only on the declared strips · PAGE-HEIGHT 0 · FOLD 0 · DISABLED-NO-REASON 0 · SEED-DIRTY 0.

### Presses (a3fb007a0 build, owner th 1440; page.tsx holds all 22 wrappers) → `press/`
44/44 ✅ in one pass (client-side buttons now wait 4 s before the check) · pageerror 0 · console error 0 · 5xx 0 · server log "Functions cannot be passed" 0, error lines 0. After: seed down residue 0 · QCV5dPress rows 0 · test sessions 0 · server stopped, :3263 free.

### ORACLE-EDIT requests (round 3)
2. qc-hr-vis-5d **S6** · hunk `wide: /max-w-7xl/.test(frame)` · reason: under ruling X1-A the three-column frame needs the frame ≥ 90rem; the S6-pinned `max-w-7xl` caps it at 80rem, so the three-column form can never appear. If the controller wants three columns on wide screens, S6 should accept a wider cap (e.g. `max-w-[100rem]` or no cap on the settings/law root). UI not bent; the rule is coded and dormant.
1. (still open) walker primary-click PAGE-CRASH on a walker-blocked POST.
- I4 note: my first X1 edit used a multi-line `/** … */` Thai comment, which I4 ("no Thai literal in added code") counted; rewritten as `//` lines with the same text (comment syntax only).

### Suites round 3 (head a3fb007a0) · logs `/tmp/v5d-b/suites-r3/`
Picker `pick-suites.sh <tree> 482cfe063 HEAD`: `# LEAN · changed: settings/page.tsx law-ui.tsx settings-ui.tsx · oracles picked: (same 27) · skipped: …` + the same 22 module suites.
```
vis5d-unforced rc=0 28/28 failed=[]
vis5d-forced1 rc=0 28/28 failed=[]
vis5d-forced2 rc=0 28/28 failed=[]
seed-hr-qc rc=0 34/34 failed=[]
qc-hr-h0.5 rc=1 67/71 failed=['H0.5-S6.2', 'H0.5-S6.4', 'H0.5-S6.5', 'H0.5-S6.7']
qc-hr-h2.2 rc=0 60/60 failed=[]
qc-hr-h2.3 rc=0 79/79 failed=[]
qc-hr-h2.4 rc=0 68/68 failed=[]
qc-hr-h2.5 rc=0 79/79 failed=[]
qc-hr-h2.6 rc=0 56/56 failed=[]
qc-hr-h2.7 rc=0 94/94 failed=[]
qc-hr-h2.9 rc=0 58/58 failed=[]
qc-hr-h2.10 rc=0 57/57 failed=[]
qc-hr-h2.11 rc=0 70/70 failed=[]
qc-hr-h3.1 rc=0 58/58 failed=[]
qc-hr-h3.2 rc=0 64/64 failed=[]
qc-hr-h3.3 rc=0 51/51 failed=[]
qc-hr-h3.4 rc=0 85/85 failed=[]
qc-hr-h3.4-ytd-lib rc=0 -
qc-hr-h3.5 rc=0 53/53 failed=[]
qc-hr-h3.6 rc=0 62/62 failed=[]
qc-hr-h3.7 rc=0 68/68 failed=[]
qc-hr-h3.8 rc=0 78/78 failed=[]
qc-hr-h3.9 rc=0 60/60 failed=[]
qc-hr-h4.2-lib rc=0 -
qc-hr-h4.3-lib rc=0 -
qc-hr-h4.4 rc=0 86/86 failed=[]
qc-hr-h4.5-lib rc=0 -
qc-hr-h4.6 rc=0 69/69 failed=[]
qc-hr-h4.8 rc=0 48/48 failed=[]
qc-hr-hf-sso rc=0 41/41 failed=[]
qc-hr-attendance rc=0 31/31 failed=[]
qc-hr rc=0 9/9 failed=[]
qc-bulk-ops rc=0 13/13 failed=[]
qc-nav-functions rc=1 -
qc-hf-hr-privacy rc=0 194/194 failed=[]
qc-hr-leave-booking rc=0 14/14 failed=[]
qc-payroll rc=0 19/19 failed=[]
qc-hr-payadjust rc=0 27/27 failed=[]
qc-payroll-reverse rc=0 -
qc-hr-roster rc=0 24/24 failed=[]
qc-booking-hours-hr rc=0 13/13 failed=[]
qc-calendar rc=0 9/9 failed=[]
qc-approval rc=0 16/16 failed=[]
qc-approval-wiring rc=0 7/7 failed=[]
qc-approval-edit rc=0 12/12 failed=[]
qc-crm-c3.3 rc=0 90/90 failed=[]
qc-crm-c0.3 rc=0 88/88 failed=[]
qc-ai-proposals rc=0 16/16 failed=[]
qc-ai-tools rc=0 18/18 failed=[]
qc-chat-staff-perms rc=0 49/49 failed=[]
qc-account-cpa rc=0 107/107 failed=[]
qc-hr-h1.2 rc=0 73/73 failed=[]
qc-payroll-reverse rc=0 14/14 (PASS line) · qc-nav-functions rc=1 10/11 S5 HOTEL/BOOKING (known)
fitness noenv rc=0 :: JSON_SUMMARY {"total":54,"passed":54,"findings":[]}
fitness env rc=0 :: JSON_SUMMARY {"total":54,"passed":54,"findings":[]}
fitness-hr noenv rc=0 :: JSON_SUMMARY {"suite":"fitness-hr","total":9,"passed":9,"findings":[]}
fitness-hr env rc=0 :: JSON_SUMMARY {"suite":"fitness-hr","total":9,"passed":9,"findings":[]}
qc-hr-h4.2 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.2","total":57,"passed":57,"failed":[],"findings":[],"skipped":
qc-hr-h4.3 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.3","total":45,"passed":45,"failed":[],"findings":[],"skipped":
qc-hr-h4.5 rc=0 JSON_SUMMARY {"suite":"qc-hr-h4.5","total":90,"passed":90,"failed":[],"findings":[],"skipped":
qc-hr-h3.4-ytd rc=0 JSON_SUMMARY {"suite":"qc-hr-h3.4-ytd","total":44,"passed":44,"failed":[],"findings":[],"s
qc-hr-vis-5a rc=0 JSON_SUMMARY {"suite":"qc-hr-vis-5a","total":42,"passed":42,"failed":[],"findings":[],"skipp
qc-hr-vis-5b rc=0 JSON_SUMMARY {"suite":"qc-hr-vis-5b","total":34,"passed":34,"failed":[],"findings":[],"skipp
qc-hr-priv-2 rc=0 JSON_SUMMARY {"suite":"qc-hr-priv-2","total":47,"passed":47,"failed":[],"findings":[],"skipp
qc-hr-priv-3 rc=1 JSON_SUMMARY {"suite":"qc-hr-priv-3","total":28,"passed":27,"failed":["S4"],"findings":[{"id
qc-hr-leave-3 rc=0 JSON_SUMMARY {"suite":"qc-hr-leave-3","total":53,"passed":53,"failed":[],"findings":[],"ski
qc-hr-preprod-1 rc=0 JSON_SUMMARY {"suite":"qc-hr-preprod-1","total":57,"passed":57,"failed":[],"findings":[],
qc-hr-set-1 rc=0 JSON_SUMMARY {"suite":"qc-hr-set-1","total":25,"passed":25,"failed":[],"findings":[],"skipped
DONE 16:54:39Z head a3fb007a0
```
- Known reds unchanged: h0.5 S6.x (lane-only) · nav S5 (main) · priv-3 S4 (lane). RESIDUE none everywhere. Typecheck not run this round (only class names / comments changed; no type or import change) — last typecheck rc 0 on 9cee5bda8.

### Still not verified (round 3)
- Three-column frame itself (unreachable under max-w-7xl — request 2) · MK / MKB / MP pictures (matrix) · manager / manager-branch only in th · non-owner and en presses · presses at 1024/390 · width shots were taken after the press run on the same seed (press rows removed by the script; walk pictures were taken before the presses on the clean seed).
