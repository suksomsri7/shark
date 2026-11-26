# HR VIS-5e — merged build round (builder) · 26 Nov 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start 7879a347c (A+B+C merged, 88/88) · lane DB ep-nameless-sea (wrapper `iso.sh qc-hr.sh with-gate-lock.sh`) · port 3271.
No push · no production · no `.env*` · no edit of `scripts/qc-*` / walker / matrix / seed / inventory. Scratch (untracked): `scratchpad/v5e-mb/` (runners, press scripts copied from the lanes, logs).

| sha | what |
|---|---|
| 3ddea94c3 | step A fixes 1, 2, 4 (R2 en plural · HrOtSection date locale · hub batch row) |
| e439b7202 | walker fixes (people filter menus · register-card reason) |
| this commit | these notes |

## A. Small fixes
| # | file:lines (lane) | change | evidence | result |
|---|---|---|---|---|
| 1 R2 | `src/messages/en/common.json` 1690 1697 1709 2208 2222 2622 2623 2636 2672 2711 2717 2718 (B) | the 12 ruled keys (`hr.run2.subline/tileNotePeople/totalsRow` · `hr.bank.tile/fileMeta` · `hr.ytd.ok_bulk/ok_bulkWarn/truncated` · `hr.payadj.flagLine/exclTitle/runSecondary/approveDetail`): every `{n} people` → `{n, plural, one {# person} other {# people}}`, nothing else; th file untouched. All call sites pass a number (`people`, `.length`, `Number(sp.yn)`). | vis-5e C0-S5 · vis-5d I1 · vis-5b/5c S5 · leave-3 · priv-2 · vis-5a · h4.3 green · press `B-M-extra3`: real bulk save of one row (owner en) → «Opening figures saved for 1 person» (`yn=1`, row stored 1,000.00 / 1 month) · `ymsg=bulk&yn=3` → «… 3 people» · th «บันทึกยอดยกมาแล้ว 1 คน / 3 คน» unchanged · payroll views owner/payroll en: no «1 people»; history shows «1 person: Needs review …» next to «13 people» (picture 11v-payroll-view-history owner 1024 en) | ✅ |
| 2 HrOtSection | `src/lib/modules/hr/ui.tsx:1177` `const locale = await getLocale(); // HR VIS-5e · A ◂` · `:1199` `formatThaiDate(ARG)` → `formatShortDate(ARG, locale /* HR VIS-5e · A ◂ … */)` (A) | exactly the accepted form: one date line + one locale line + markers (the marker of the date line sits inside the call's argument list as a block comment, so the stripped line is `formatShortDate(ARG, locale )`). `formatThaiDate` import left in place (still imported at l.9, no other diff outside HrOtSection). | `ot-pin.mjs` (below) · priv-3 S3 green (pin still empty ⇒ `aOtDateOnly` decides) · walker 09-leave en: **0 FAIL** in all 12 en cells (EN-THAI «ธ.ค.» gone) · press M-extra: owner en 1440 / manager en 390 «2 Dec 2026 15:00–17:00», owner th 1024 «2 ธ.ค. 69 15:00–17:00» | ✅ · pin pending |
| 3 roster «Total 360 hrs» + «Total 360 h» | `roster-ui.tsx:603,608,611` (C) — **already fixed by lane C's O1** (`sameHours`); the double line came from the lane-A walk, whose tree had no lane-C code | none needed | merged walk 04-roster owner/manager 390 en: one line «Total 360 hrs» (+ labour cost lines for the owner) | ✅ (no change) |
| 4 hub «Approve selected» wraps | `InboxBatch.tsx:416-417` (A) | selectable (hub) bar: reason «Nothing selected» on its own row (`w-full text-right`), buttons container `justify-end` ⇒ Reject + Approve share one row | walker 01-hub 1440 en/th (crop + full pictures) · press M-extra2: owner en 1440 / th 1440 / en 1024 rejectTop = approveTop (1460/1460, 2318/2318). At 390 the two buttons still wrap (318 px column < 323 px) — not part of the item. | ✅ |
| 5 opening-balance per-person buttons | finding — not fixed (needs an action change), see §5 | — | — | reported |

### HrOtSection re-pin check (`pnpm exec tsx scratchpad/v5e-merge/ot-pin.mjs`, head e439b7202 — same body as 3ddea94c3)
```
{"baseSha":"7f944ec2e2c5df42","nowSha":"e9457428e5933eb7","judge":true,"uiMarked":true}
```
`git diff e2831c861 HEAD -- src/lib/modules/hr/ui.tsx` inside HrOtSection (l.1172–1231): only `+1177` (locale line) and `-1174/+1199` (date line); the hunk before it ends at l.1166. **Pin NOT applied by me (oracle edit): pending re-pin with `V5E_OT_PIN = "e9457428e5933eb7"`.** Until then priv-3 S3 is green through `aOtDateOnly` (no red to report).

## B. Suites — see §B table at the end (two rounds: on 3ddea94c3 and on the final e439b7202)

## C. Build + full walk
- Build 1: MemAvailable 25.2 GB, no other `next build` → `next build --webpack` heap 14336 → rc 0 · BUILD_ID `Gq7lk82gAtW5MdlvbHo7D` = 3ddea94c3 → serve :3271 → `seed-hr-walk --down` (residue 0) → up → `--selftest` 30 checks (15+/15−) failed [] → **FULL walk, no `--only`, `--fresh`, under `systemd-run --unit v5emb-walk`**: 1,709 cells (305 state cells · 570 brief shots · 1,049 extra shots · 37 refusal shots · 115 states, all viewers incl. MK/MKB/MP, th+en, 1440/1024/390 + extra sizes) into `/root/qc/hr-vis5e-merged/` before any press. 07:49→11:19Z. HTTP 200 ×1,662 · 404 ×47 = the refusal cells (r-*) and coverage cells of viewers without that page (cov-*), all expected.
- Fixes from the walk (§C table) → commit e439b7202 → build 2 (26.2 GB free, none running) rc 0 · BUILD_ID **`DtZuIg3MGpKq7Jrn3dUHP` = e439b7202** → serve → re-walk the affected states into the same folder (`--only 02-employees,03-employee-namfon-history` + the two open states; prefix ⇒ the whole 02-employees-* family, 324 cells). No reseed between (no press had run). Final folder = build-1 cells for untouched states + build-2 cells for the 02-employees family and the history tab.
- Logs: `scratchpad/v5e-mb/log/chain/` (build 1, walk), `…/chain2/` (build 2, re-walk); FAIL listing `scratchpad/v5e-mb/log/fails-final.txt`.

### Walker FAIL table (final folder, 1,709 cells) — rule × owner × decision
| rule | cells | where | file / owner | decision |
|---|---|---|---|---|
| EN-THAI | 308 | single-letter avatar initials (employee names) | data | data/known (walker allow-list / tool owner) |
| EN-THAI | 49 | seed notes («ค่าเสียหาย:», «ทดลองงานครบ … ธ.ค.», «สัญญาพาร์ทไทม์ถึง … พ.ย.»), checklist titles, shift names, test address | seed data | data/known |
| EN-THAI | 21 | holiday list dates «13 เม.ย. 69 · 15 มิ.ย. 69» + «Holidays 2569» (14v-settings-holidays, 14k-…-holidays) | `hr/settings/page.tsx` — in no lane (lib: A_NOT_PAGES; integration §6) | needs-controller |
| EN-THAI | 9 | leave-preset law sections «ม.32 · ม.57 …» (14x-leave-presets-open) | `hr/settings/page.tsx` / statutory text | needs-controller (OQ8-like ruling) |
| EN-THAI | 9 | 13a register column headers | statutory, OQ8 | data/known (owner ruling: stay Thai) |
| EN-THAI | 9 | `/app/approvals` page body (only the lane-A HR link is en) | outside HR (approvals RUN) | needs-controller / other RUN |
| NATIVE-PICKER | 186 | `hr-settings-shift-start/end` (time) · `hr-settings-holiday-date` (date) on 14-settings / 14k / 14v-holidays | `hr/settings/page.tsx:327,535` — in no lane | needs-controller (D11 for the settings page has no owner) |
| TAP-44 | 82 | `hr-people-search-go` — the `sr-only` 1×1 submit of the people search (every 02-employees* cell) | `ui.tsx:639` (A) | needs-controller: walker counts an sr-only submit as a primary button; removing/enlarging it changes the inventory id `hr-people-search-go` (oracle). Not changed. |
| INV-LEAK | 29 | payrollSelf (PS) on cov-11a-payroll-open (`hr-run2*`, 16) and cov-05-attendance-day (`hr-att-*`/`hr-corr-*`, 13) | inventory rows `hiddenFor: payrollSelf` | needs-controller (inventory ORACLE-EDIT): the same cells were already INV-LEAK in `/root/qc/hr-h5.1` (pre-existing, not VIS-5e); PS holds the payroll keys and is an employee, so run page + own calendar are legitimate |
| STATE-CLICK | 18 | 02-employees-delete-confirm: `hr-people-more-{emp.fill1}` placeholder not resolved | walker/matrix | data/known (tool owner; same in the lane-A walk) |
| PAGE-CRASH + CLICK-ERROR | 1 + 1 | x5-me-unlinked: «กลับหน้าแรก» → `/app` 500 for a plain member | `src/app/app/page.tsx:61` → `calendar/actions.ts:20` `calendar.event.read` | data/known — pre-existing outside HR (owner list; server log: `ForbiddenError: ไม่มีสิทธิ์: calendar.event.read`) |
| HSCROLL-EL | 1 | cov-13a-report-register (PS, 1440): report wrapper 1765 > 1070 | matrix `hscrollDeclared` lists only 13a/13b/13c named states | needs-controller (add the coverage state to R1) |
| **fixed now** HSCROLL-PAGE | 9 → **0** | 02-employees-dept-open (O/MB 1440 th 1450>1440, 1024 th 1034>1024, 390 473–546) · 02-employees-branch-open (O/P 390 489) | `ui.tsx:626,645,659,669` (A, pre-existing VIS-5c markup) | filter row = positioning box (`relative`); branch details `sm:relative` (menu under its pill ≥ sm, row-left < sm); department details not positioned + menu `right-0` (ends at the row's right edge). Re-walked: 0 HSCROLL-PAGE; pictures dept-open owner 1440 th / 390 en, branch-open owner 390 en |
| **fixed now** DISABLED-NO-REASON | 12 → **0** | `hr-register-nationality/-benefits` grey for viewers without HR-settings rights (03-employee-namfon-history, payroll viewer) | `reports-ui.tsx:247,262,267,270` (B) | reason line with the existing key `hr.roster.readOnly` («ดูอย่างเดียว» / "View only") + `aria-describedby` on both fields; no new key, no Thai added. Re-walked: 0; picture 03-employee-namfon-history payroll 1024 en |
Totals before → after the fixes: failedCells 556 → 549; FAIL kinds HSCROLL-PAGE 9 → 0, DISABLED-NO-REASON 12 → 0, everything else unchanged.
Items of step A on the walk: 09-leave en 0 FAIL (OT dates) · 01-hub batch row one line at 1440 · roster 390 one total line · no «1 people» on any payroll picture opened.

### Pictures opened by me (≈110, both languages, 1440/1024/390 + 1280/1536)
Single: 01-hub owner 1440 en (crop) + 1440 th + 390 en · 02-employees owner 1024 en · 02-employees-dept-open owner 1440 th (before + after) · dept-open owner 390 en (before + after) · branch-open owner 390 th (before) / 390 en (after) · 03-employee-namfon owner 1440 en · 03-…-history manager 390 th + payroll 1024 en (after) · 04-roster owner/manager 390 en (footer crops) · 09-leave owner 1440 en · 10-requests owner 1440 en · 11a owner 1440 en · 11v-history owner 1024 en · 13a owner 1024 en · 14v-settings-leave manager 1024 th · 14v-settings-holidays owner 1024 en · 17-me-today staff 390 en · press hub-batch en 1440.
Contact tiles (2×2, one cell per state, rotating size/lang, `/tmp/v5em-tiles/t00–t23`, 92 pictures): every state from 01-hub … x7-todo incl. 02k/03k/14k/15k (MK/MKB/MP), 11d drawer 1440/1536/390, 11y fit, x1–x4 payroll states, 12/20/21 slips, 17–22 me pages, 15-law/15k/15x.
Seen, not fixed (not in step A / owner elsewhere): hub batch buttons wrap at 390 · «Contract until 30 Nov» chip etc. fine · `/app/approvals` body Thai on en · settings holiday dates B.E. on en · leave-type names and shift names are shop data (Thai on en).

## D. Real presses on the final build (`DtZuIg3MGpKq7Jrn3dUHP`, Chromium/puppeteer, `APP_ENV=development` on the press process only)
Scripts copied from the lanes into `scratchpad/v5e-mb/press/{A,B,C}` (only BASE/ROOT/OUT/import depth changed) + `press/M/extra.mts` (merge items). Output `/root/qc/hr-vis5e-merged/press/` (jsonl + pictures). Logs `scratchpad/v5e-mb/log/press/`.
| script | steps | result | not green (reason) |
|---|---|---|---|
| A `press.mts` | 75 rows | all rows `errs: []`, no crash; leave file native/fallback, bulk approve/reject, schedule time field native/fallback, PIN, hub batch, approvals link (owner/manager/member/staff), clock for others, offboard, requests approve/reject/batch/22 filters, kiosk right/wrong PIN, lifecycle settings, OT file/approve/revoke/reject/cancel, presses at 390, 44 links — same outcomes as the lane-A round | — |
| B `flows.mts` + `extra.mts` | 54 + 3 | 52 + 3 ✅ | A6b en banner (script order: th pass refreshed the draft first — same as lane B's final run, «Draft · 3 to fix» proven by extra X2) · H «save» of one person → `ymsg=NO` (the §5 finding) |
| C `press.mjs` + `press2.mjs` + `press-home.mjs` | 26 + 63 ids + 6 | press 15/26 · press2 56/63 | the same not-green set lane C documented: business-rule refusals with correct field values (`c.order`/`c.dup` same-minute or no IN yet, OT overlap, «ลำดับเข้า–พัก–ออกงาน…», «นาทีเดียวกัน»), `selfclock-*` obsolete after B12 (no site ⇒ no button, correct), `line-manager-th` once «—» (lane C: not reproduced in press2) · press-home: member/staff `/app` 500 (known, outside HR) |
| M `extra.mts` (+ reruns M-extra2/3) | 30 + 8 + 5 | all ✅ after fixing my own script (hub path, as-of date) | — |
Zero error pages / 5xx / pageerror / «Functions cannot be passed» in every HR press row; the only pageerror/500 of the round is the known `/app` home (`calendar.event.read`), 6 server-log lines, all that one cause.
Step-A presses: OT list dates (owner en 1440 · manager en 390 · owner th 1024 · staff en: no list) ✅ · opening per-person «บันทึก» / «ไม่มีรายได้ก่อนใช้ระบบ» owner th + payroll en → `ymsg=NO`, 0 rows stored (finding reproduced, rendered `name="$ACTION_ID_…"`) · plural n = 1 (real save) and n = 3 ✅ · hub batch one row ✅. Forced date-field fallback and one pass at 390 are inside the A/B/C scripts (A `leave-file-fallback`, `schedule-save` fallback, g5 390 · B payDate/pay-adjust/PND1 fallback, 390 draft · C `*-fallback`).
Clean-up: `seed-hr-walk --down` → residue 9 (base rows changed by presses: AccountJournalEntry, HrEmployee, HrLeave, HrOtRequest, HrPayAdjustment, HrPayrollRun, HrShiftSwapRequest, HrTimeCorrection …) → `seed-hr-qc` 34/34 → `--down` residueCount 0 → `--down` again (no manifest) 0 · `--dry-run` manifest null. Server :3271 stopped (`acc-v2-serve.sh stop`, port answers 000). Walk units v5emb-walk / v5emb-walk2 finished (collected).

## 5. Opening-balance per-person buttons — cause (not fixed)
Code path: `payroll-opening-ui.tsx` is a server component; one `<form>` holds every person's fields; per person `<button type="submit" name="one" value={employeeId} formAction={saveOpeningYtdAction}>` and `name="zero" … formAction={zeroOpeningYtdAction}` (l.131/134); `payroll-opening-actions.ts:62` reads `s(fd, zero ? "zero" : "one")` → empty → `ID_RE` fails → `redirect(…ymsg=NO)` («ไม่มีสิทธิ์ใช้งานส่วนนี้» / "You do not have access to this section"). «บันทึกทั้งหมด» (l.144) reads `emp` hidden fields, never the submitter ⇒ works.
Why the submitter's name/value never arrives — React 19 (as bundled by this Next) owns the `name` of a button whose `formAction` is a function:
- server render (`node_modules/next/dist/compiled/react-dom/cjs/react-dom-server.node.development.js:1339-1376`, `pushFormActionAttribute`): for a function `formAction` it warns «Cannot specify a "name" prop for a button that specifies a function as a formAction. React needs it to encode which action should be invoked. It will get overridden.» and writes `name = "$ACTION_ID_<id>"` (from `$$FORM_ACTION`, `react-server-dom-webpack-client.node.production.js:589`). Seen on the served page: `hr-ytd-save-…` `name="$ACTION_ID_40f9927d…"`, `hr-ytd-zero-…` `name="$ACTION_ID_40989c3d…"`, value = employee id (press M-extra, owner th + payroll en).
- client submit (`react-dom-client.production.js:13455-13460`): when the submitter carries its own `formAction`, React sets the action to it and **sets `submitter = null`**, then builds `new FormData(form, null)` ⇒ the submitter entry is never added.
So neither the no-JS path nor the hydrated path can deliver `one`/`zero`. Not caused by the O16 `<details>` fold: **pre-existing on `session/hr`** — `git show session/hr:src/lib/modules/hr/payroll-opening-ui.tsx` has the identical button lines (l.126/129) in the same single form, and `git diff session/hr HEAD -- payroll-opening-actions.ts payroll-opening.ts` is empty; code path identical ⇒ no base build needed.
Why not fixed in the lane-B file: the per-person intent can only reach the server through the submitter (no hidden field can know which button was pressed without client JS; the file is an async server component, no new src file allowed; a per-person separate form would lose the other fields the bulk save needs). The clean fix binds the id, which needs a new action signature ⇒ `payroll-opening-actions.ts` (lane D / actions). **Proposed minimal patch** (not applied):
```ts
// payroll-opening-actions.ts
async function one(fd: FormData, zero: boolean, boundId?: string): Promise<void> {
  …
  const id = boundId ?? s(fd, zero ? "zero" : "one");   // l.62 — bound id first, old form entry kept as fallback
  …
}
export async function saveOpeningYtdOneAction(employeeId: string, fd: FormData): Promise<void> { await one(fd, false, employeeId); }
export async function zeroOpeningYtdOneAction(employeeId: string, fd: FormData): Promise<void> { await one(fd, true, employeeId); }
// payroll-opening-ui.tsx l.131/134 (lane B, marked hunks)
<button type="submit" formAction={saveOpeningYtdOneAction.bind(null, r.employeeId)} data-testid={`hr-ytd-save-${r.employeeId}`} …>
<button type="submit" formAction={zeroOpeningYtdOneAction.bind(null, r.employeeId)} data-testid={`hr-ytd-zero-${r.employeeId}`} …>
```
The id stays validated by `ID_RE` and every gate after it (`hrTargetOwned`, `keyGate`, service checks) is unchanged; bound args are client-visible, which is fine because the service already checks the employee against the viewer. Suites that pin the action file (h3.4-ytd testids, fitness "use server" exports) must be re-checked by the oracle writer.

## B. Suites (forced, lane wrapper, no `timeout`; runner `scratchpad/v5e-mb/run-suites.sh`)
Final round on **e439b7202** (logs `scratchpad/v5e-mb/log/suites/`); first round on 3ddea94c3 in `…/suites-r1-3ddea94c3/`.
| suite | final (e439b7202) | first round (3ddea94c3) |
|---|---|---|
| **qc-hr-vis-5e** forced ×2 + unforced | **88/88 · 88/88 · 88/88** | 88 · 88 · 88 (+ one forced run on the fix round before its commit: 88/88) |
| vis-5a · vis-5b · vis-5c · vis-5d | 42/42 · 34/34 · 43/43 · 28/28 | 42 · 34 · **42/43 V8 `enNoBE`** (re-run 43/43; probe copy printed no match — data/timestamp hit, ORACLE-EDIT 5) · 28 |
| priv-2 · priv-3 · priv-3b | 47/47 · **27/28 (S4 only — normal on a branch; S3 green, HrOtSection judged by `aOtDateOnly`, pin pending)** · 20/20 | 47 · 27/28 S4 · 20 |
| h0.1 · h0.2 · h4.3 | 67/67 · 58/58 · 45/45 | same |
| leave-3 · preprod-1 · hf-hr-privacy | 53/53 · 57/57 · 194/194 | 53 · 57 · **193/194 Pr-11** ×2 (fixture `Date.now()` contained «5678», ORACLE-EDIT 5) → 194/194 at 1795679… |
| fitness · fitness-hr (qc-hr env / `env -u DATABASE_URL -u DIRECT_URL`) | 54/54 · 54/54 · 9/9 · 9/9 | same (also before each commit) |
| typecheck (`NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M`, MemAvailable 16.2 GB) | **rc 0, 0 errors** on e439b7202 | rc 0 on 3ddea94c3 (25.5 GB) |
| walker `--selftest` | 30 checks (15+/15−) failed [] | — |

## ORACLE-EDIT requests
1. **priv-3 S3 re-pin:** `V5E_OT_PIN = "e9457428e5933eb7"` in `scripts/qc-hr-vis-5e-a-lib.mts` (output above; judge true, ui marked).
2. Walker matrix `hscrollDeclared` (R1): add `cov-13a-report-register` (and cov-13b/13c if present) to the report-table entry — 1 FAIL cell (PS 1440).
3. Inventory: `hr-run2*` (16 ids) and `hr-att-page/cal/cal-day-*/summary/view-corr-self`, `hr-corr-*` rows list `payrollSelf` in `hiddenFor`; PS is a payroll-key holder linked as an employee — 29 INV-LEAK cells, pre-existing since the h5.1 walk.
4. Walker TAP-44: skip `.sr-only` submit buttons (`hr-people-search-go`, 82 cells) — or a product ruling to drop/enlarge the hidden search button (inventory id).
5. Test-data collisions found (red once, green on re-run, no code involved): `qc-hf-hr-privacy` Pr-11 refuses any DTO JSON containing «5678» — the fixture name «เพื่อนร่วมงาน ${Date.now()}» contains «5678» for every run started while `Date.now()` = 1795678xxxxxx (26 Nov 07:3x–07:5xZ; two runs red, third green at 1795679…) · `qc-hr-vis-5c` V8 `enNoBE` (`/2541|พ\.ย\./` on the en profile text) red once in the first batch, green on the next two runs (probe printed no match) — same kind of timestamp/data hit; suggest anchoring both regexes.
6. Settings page (`hr/settings/page.tsx`): no lane owns it — NATIVE-PICKER (shift start/end, holiday date) and en holiday dates/«2569» need an owner.

## Not done
- Opening-balance per-person buttons: not fixed (needs the actions file) — §5.
- TAP-44 sr-only search button, settings-page date fields/holiday dates, INV-LEAK rows, cov-13a scroll: needs-controller (above).
- priv-3 S3 pin line (oracle edit, pending).

## Not verified
- Real Firefox/WebKit date-field fallback (forced by stubbing input type support in Chromium, as the lanes did).
- Only the 02-employees family and the history tab were re-walked on build 2; all other cells are from build 1 (3ddea94c3), whose src differs from the final only in `ui.tsx` HrEmployeesSection filter row and `reports-ui.tsx` HrRegisterCard.
- Presses ran on build 2 (final); the walk of untouched states on build 1.
- Hub batch row at 390 still wraps (not part of the item).
- ~1,600 of the 1,709 shots only machine-checked; ≈110 opened by me (92 of them as 2×2 tiles).
