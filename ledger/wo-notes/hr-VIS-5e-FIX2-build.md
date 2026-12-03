# HR VIS-5e — fix round 2, step 2 (builder) · 3 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start 7901a3a10 (= 360810153 + the round-2 oracle) · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-f2/` (scripts, logs; press scripts in `press/`).
No edit of `scripts/qc-*`, walker, matrix, seed, `prisma/`, `.env*` · no push.

| sha | what |
|---|---|
| 94f8813d4 | F2-1 + F2-3 (6 src files + 2 inventory rows) |
| 07cc57736 | type of the leave form's `action` (typecheck red on 94f8813d4: TS2322 at `ui.tsx:322`, the fallback `requestLeaveAction` now returns a value) |

Head of the source and of the build: **07cc57736** · BUILD_ID **`7cDYh6TH3MYNWmt0AS0Tw`** (one build, `--webpack`) · typecheck inner exit code **0** on 07cc57736 (`scratchpad/v5e-f2/log/tc.rc`; the first run, on 94f8813d4, was 2 — fixed by 07cc57736).

## Items
| item | files:lines | verified by | result |
|---|---|---|---|
| F2-1 holiday year field | `src/app/app/sys/[id]/hr/settings/page.tsx:8` (import) · `:480` (`HrYearField name="year" defaultValue={String(year)} testId="hr-settings-holiday-year"`) | F2-S2 F2-Y1 A-S16 A-N3 · pictures · presses (below) | done |
| F2-3 action returns its refusals | `src/lib/modules/hr/actions.ts:417–472`: both key tests → `leaveRefusal("noPermission")` (same `evaluate(memberOf(auth), …)` query `assertHrCan` made; second one with the target's unit) · not linked → `leaveRefusalOf(LEAVE_NO_EMPLOYEE)` · `requestLeave` in try/catch: `HrLeaveRequestError` → `{ ok:false, code, reason: e.message }`, anything else rethrown · success `{ ok:true }` after `revalidate` · helpers `REQUEST_MSG`, `leaveRefusal`, `leaveRefusalOf` (private) | F2-S1 F2-L2 F2-L3 F2-L4 F2-L5 F2-L6 | done |
| F2-3 flash | `src/app/app/sys/[id]/hr/leave/page.tsx:15–22` module-level server action `requestLeaveFromPage(systemId, fd)` (bound with the page's id; redirects to the leave page, `?lmsg=<code>` on refusal) · `:26–28` allowlist = keys of `hr.leave.requestMsg` · `src/lib/modules/hr/ui.tsx:318` `role="alert"` `data-testid="hr-leave-request-flash"` | F2-L7 · presses | done |
| F2-3 form rule | `src/lib/modules/hr/ui.tsx:252–253` (`hadLeaveForm` = the old rule · `showLeaveForm = hadLeaveForm && evaluate(hrViewerOf(auth), { module: "hr", action: "hr.leave.request" })`) · `:319` the line `data-testid="hr-leave-request-none"` (text = `hr.leave.requestMsg.noPermission` = th/en of `hr.hub.noAccess`) | F2-L1 · pictures · presses | done |
| messages | `src/messages/{th,en}/common.json` block `hr.leave.requestMsg` (22 keys) | F2-M1 | th = the existing sentences byte for byte (checked by F2-M1); en: short English ≤ 100 characters for every code (`failed` = en of `hr.leave.cancelMsg.failed`) |
| inventory | `scripts/hr-ui-inventory.json`: `hr-leave-request-flash`, `hr-leave-request-none` (`wo: "VIS-5e"`) | inventory checks of vis-5e | done |

## Decisions of the builder
- The leave page's action is a module-level server function bound with the page's system id (same shape as `cancelLeaveFromApprovals`), not an inline closure. `HrLeaveSection` takes it as `onRequest`; the old direct `requestLeaveAction` stays as the fallback of the prop (cast to the form-action type — nobody renders the section without the prop today; removing the import would have been a deletion-only hunk).
- en texts of the 21 refusal codes are short English (≤ 100 characters), not the Thai fallback the ruling allowed; `reason` in the returned object is always the Thai sentence. If the owner ruling "action results stay Thai" is meant for the screen too, replace the en values with the th ones (F2-M1 accepts both).
- The no-permission line is printed where the form used to be, only for a viewer who had the form by the old rule (linked to an employee of this system, or an on-behalf viewer with employees in scope). An unlinked viewer without the key sees nothing new.
- After a refusal the browser comes back to the leave page with the form empty (Next resets the form after the action); the sentence is above the form. Not changed.

## Suites (lane DB ep-nameless-sea, forced unless said)
Picker: `# LEAN · changed: src/app/app/sys/[id]/hr/leave/page.tsx src/app/app/sys/[id]/hr/settings/page.tsx src/lib/modules/hr/actions.ts src/lib/modules/hr/ui.tsx src/messages/en/common.json src/messages/th/common.json · oracles picked: qc-hr-h0.3 qc-hr-h0.5 qc-hr-h0.7 qc-hr-h1.1 qc-hr-h2.2 qc-hr-h2.3 qc-hr-h2.4 qc-hr-h2.5 qc-hr-h2.6 qc-hr-h2.7 qc-hr-h2.9 qc-hr-h2.10 qc-hr-h2.11 qc-hr-h3.1 qc-hr-h3.2 qc-hr-h3.3 qc-hr-h3.4 qc-hr-h3.4-ytd-lib qc-hr-h3.5 qc-hr-h3.6 qc-hr-h3.7 qc-hr-h3.8 qc-hr-h3.9 qc-hr-h4.1 qc-hr-h4.2-lib qc-hr-h4.3-lib qc-hr-h4.4 qc-hr-h4.5-lib qc-hr-h4.6 qc-hr-h4.8 qc-hr-hf-sso · skipped: …` (the `-lib` names were run as their suites h3.4-ytd, h4.2, h4.3, h4.5).
- **qc-hr-vis-5e 136/136**: forced ×2 + unforced on 94f8813d4, and again forced ×2 + unforced on the final source (07cc57736; the head was the notes commit 787575ac4).
- On the final source (re-run after the type fix): vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5d 28/28 · priv-2 47/47 · priv-3b 20/20 · leave-3 53/53 · priv-3 27/28 (S4, known).
- On the final source, green: preprod-1 57 · hf-hr-privacy 194 · h4.3 45 · leave-booking 14 · approval 16 · h0.7 74 · h2.7 94 · h2.10 57 · h1.1 81 · h1.2 73 · h0.3 37 · h2.2 60 · h2.3 79 · h2.4 68 · h2.5 79 · h2.6 56 · h2.9 58 · h2.11 70 · h3.1 58 · h3.2 64 · h3.3 51 · h3.4 85 · h3.4-ytd 44 · h3.5 53 · h3.6 62 · h3.7 68 · h3.8 78 · h3.9 60 · h4.1 47 · h4.4 86 · h4.5 90 · h4.6 69 · h4.8 48 · hf-sso 41 · attendance 31 · hr 9 · bulk-ops 13 · payroll 19 · payadjust · payroll-reverse 14 · roster 24 · booking-hours-hr 13 · calendar 9 · approval-wiring 7 · approval-edit 12 · crm-c3.3 90 · crm-c0.3 88 · ai-proposals 16 · ai-tools 18 · chat-staff-perms 49 · account-cpa 107.
  (preprod-1 … approval ran a few minutes after the one-line type fix was written to disk but before/around its commit; they do not read that line statically. Not re-run.)
- Known reds, same as before the round: priv-3 S4 · qc-nav-functions 10/11 (S5 HOTEL/BOOKING) · h0.5 67/71 (S6.2 S6.4 S6.5 S6.7) · h4.2 56/57 (S1.7).
- fitness 54/54 + fitness-hr 9/9, with and without DB env: rc 0 ×4 before each of the two source commits.
- Logs: `scratchpad/v5e-f2/log/SUITES.txt`, `SUITES2.txt`, one log per suite.

## Pictures (before any press) — `/root/qc/hr-vis5e-fix2/`
- Walker (`--selftest` rc 0 first; `--only 09-leave,14-settings,14v-settings-holidays --clicks none --no-refusals`): 96 cells, **0 failed cells**, build `7cDYh6TH3MYNWmt0AS0Tw`; folders `09-leave/`, `14-settings/`, `14v-settings-holidays/`, `sheets/`. The matrix has 09-leave for owner, manager, manager-branch, staff and the settings states for owner, manager, manager-branch (all sizes of the matrix, th + en).
- Own pictures for the four viewers of the brief (owner, staff, payrollSelf, manager-branch · th + en · 1440 + 390 · the three pages): `press/pics/<state>--<viewer>--<lang>--<width>.png`, 48 files + `press.jsonl`. staff and payrollSelf get 404 on the settings page (as before; pictured).
- Read from the pages: year field th «2569» + «พ.ศ.», en «2026» + "AD", hidden `year` 2026 on both; payrollSelf: no form, line «ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน» / "No access yet — contact the shop owner"; owner, manager-branch: form + picker; staff: form, no picker.
- Opened by me: 14v owner th 1440, owner th 390, manager-branch en 390 · 09-leave payrollSelf th 1440, payrollSelf en 390, staff th 390 · press pictures overlap staff th, days-off manager en, holiday added owner th. The rest only machine-checked.
- For the visual reviewer: the no-permission line sits directly under the "ใบลารออนุมัติ (0)" empty text; with the existing wording it does not say what the viewer has no access to.

## Presses on the build (`press/f2`, `press/f2b`, `press/B-flows`: press.jsonl + png) — script `scratchpad/v5e-f2/press/f2.mts`
Final results: 49 steps, 0 failed (run `f2`: 33 steps, 6 red = 3 faults of my script, fixed and re-run as `f2b`: 22 steps, 0 red). Server log: 0 error lines; no 5xx, page error or error page in any step.
| press | who · lang | result |
|---|---|---|
| holiday year typed + «ปี» pressed | owner th 1440, owner en 1440, manager-branch th 390, manager-branch en 1440, manager th 1440 | th field starts «2569», typed «2574»/«2576» → URL `year=2031`/`2033` (one `year`, `tab=holidays` kept), field still B.E., title «วันหยุด 2574»; en typed 2032 → `year=2032` |
| holiday added while the typed year is shown | owner th (2031), owner en (2032) | stored `2031-04-07` / `2032-04-07` (no row with a B.E. year), listed under the typed year, page stays on it |
| leave request success, own | staff th, staff en | one PENDING leave, `filedById` null, no alert |
| leave request success, on behalf | manager th, manager en, owner th, manager-branch en | one PENDING leave, `filedById` = the presser |
| same dates again → overlap | the six above | `?lmsg=overlap`, one `role=alert` with the th / en sentence, still one leave |
| all days off (holiday added by the owner through the page, year typed in B.E.) | staff th, staff en, manager en (on behalf) | `?lmsg=zeroDays`, sentence shown, nothing written |
| to-date before from-date | staff th, manager en | `?lmsg=leaveRange`, sentence shown, nothing written |
| unknown / free-text code in the URL | staff th, en | no alert |
| viewer without `hr.leave.request` | payrollSelf th + en, 1440 + 390 | no form, the no-permission line |
| direct POST of the action (the form fields of a staff page, posted from payrollSelf's session) | payrollSelf th, en | HTTP 200 after the redirect to `?lmsg=noPermission`, sentence in `role=alert`, leave count unchanged (14 → 14), no error page |
Faults of my script in run `f2` (not product): (1) it pressed «ใส่วันหยุดราชการปี» for 2031/2032, nothing was stored (result code not read; replaced by adding a holiday); (2) "all days off" tried a Sunday and a Saturday for น้ำฝน — both are working days for her, four leaves were created (test data, removed with the seed); replaced by a real holiday; (3) the error-page test matched text inside the page's script payload.
Not pressed: balance, cross-year, eligibility, half-day/hours refusals, `failed`, not-linked — covered by F2-L6 / F2-M1 / F2-L7 only.

## November pay run («A1 create draft») — cause
Re-run (`press/B-flows`, 54 steps, 3 red: A1, its follower A1c, and A6b = known script order): creating 2026-11 is refused again with `r2=e.approveBlocked` «ชั่วโมงทำงานของงวดนี้ยังไม่พร้อม…»; in the same run October (C1) was created and approved (C2).
**Cause = the base seed on these dates, not the create path.**
- `createPayrollRunV2` (`payroll.ts:2787`) first builds the work entries of the period (`buildAllWorkEntries`), then `buildRunV2InTx` (`payroll.ts:2572–2574`) refuses with `WORK_ENTRIES` unless every included employee is `CURRENT`; a stored day with a blocking review makes the employee `REVIEW` (`work-entries.ts:295`, `WE_BLOCKING` in `work-entries-rules.ts:21`).
- After the press (`press/nov-after/out.txt`): 390 work-day rows for 2026-11; the nine shift employees of `seed-hr-qc` each have exactly three blocking days, **23, 24, 25 Nov = `DAY_OFF / PENDING [NOT_STORED]`**; the other employees have none. Before the press (`nov-before`): 0 rows, the only run of the period is the engine-1 PAID run of the seed.
- `seed-hr-qc` writes roster rows and stored attendance results only for today−7 … today−1 (`hr-qc-env.mts:315, 363` `days: 7`; `seed-hr-qc.mts:344, 513`). With today = 3 Dec that is 26 Nov – 2 Dec. The roster week Mon 23 – Sun 29 Nov therefore has entries from the 26th only; its first three days are closed days of a rostered week with no stored result → `NOT_STORED` (`work-entries-rules.ts:179–183`), which blocks. Days up to the 22nd are `UNSCHEDULED` with no review (no roster that week).
- In the November round (20 Nov) the same partial week was 9–12 Nov, inside the current month, so October — the period the step creates — was clean. The step fails whenever the Monday of the week of today−7 lies in the previous month, i.e. in the first days of a month.
- Product behaviour is the documented H3.1 rule (the way out on the page is «ปิดผลวันที่ค้าง», `finalizeWorkEntryDays`, `work-entries.ts:503`). Payroll code not touched. Not tried: pressing «ปิดผลวันที่ค้าง» and creating again.

## ORACLE-EDIT requests
None.

## Who gains / loses access
- Gains: nobody.
- Loses (screen only, the action already refused them): a linked employee without `hr.leave.request` (payroll officer, leave reader) and an on-behalf viewer with `hr.employee.create` but without `hr.leave.request` no longer see the leave request form.
- Guards of `requestLeaveAction` and their order unchanged; the two key tests return the refusal instead of throwing.

## §F self-check
1. No new page/route; `?lmsg=` codes from an allowlist (keys of `hr.leave.requestMsg`), free text prints nothing (F2-L7 + press) — ok.
2. No transaction touched; `requestLeaveAction` has no `tenantDb(` / `prisma.` / `$transaction` (F2-S1) — ok.
3. Scope rules unchanged (`hrTarget`, `listEmployees` scope as before) — ok.
4. No dev text: both key tests give one byte-identical answer without key name or unit id (F2-L2); the refusal sentences are the existing Thai ones — ok.
5. n/a. 6. n/a. 7. n/a. 8. n/a. 9. No new event — n/a.
10. Changed files: `hr/leave/page.tsx`, `hr/settings/page.tsx`, `hr/actions.ts`, `hr/ui.tsx`, `messages/{th,en}/common.json` (one block each), `scripts/hr-ui-inventory.json` (2 rows), these notes — ok.

## Not done / not verified
- Not done: nothing of the work order.
- Not verified: real Firefox/WebKit; the refusal codes listed under "Not pressed"; the second key test in a browser (F2-L2 only); about 9 pictures opened by me, the rest machine-checked; the full matrix walk was not repeated (three states only, as the brief asks); lane A/C press scripts of the earlier rounds not re-run.

## Clean-up
`seed-hr-walk --down` after the presses: 3 changed base rows (as last round) → `seed-hr-qc` 34/34 → `--down` residue 0. Press holidays removed by the script; press sessions removed. Server stopped, port 3271 closed, no unit left (`v5ef2-tcb` failed record of the first typecheck reset).
