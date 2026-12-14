# HR VIS-5e — lane D oracle + follow-up oracle edits (oracle writer) · 27 Nov 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · base head 89e1e790d (A+B+C merged) · lane DB ep-nameless-sea (`iso.sh qc-hr.sh with-gate-lock.sh`).
Only `scripts/qc-*`, the walker (`walk-hr*.mts`, `walk-hr-matrix.json`), `scripts/hr-ui-inventory.json` and these notes are edited. No `src/`, no build/server, no push.
Scratch (untracked): `scratchpad/v5e-d/` (controls, sim patch, logs). Red output: `hr-VIS-5e-D-red.txt`.
Every edit is marked `ORACLE-EDIT (HR VIS-5e · controller) 27 Nov` (lane-D lines in the own oracle files also `HR VIS-5e · D ◂`).

## PART 1 — follow-up oracle edits

### a. priv-3 S3 pin — `scripts/qc-hr-vis-5e-a-lib.mts` `V5E_OT_PIN = "e9457428e5933eb7"`
- Re-ran `scratchpad/v5e-merge/ot-pin.mjs` myself on 89e1e790d: `{"baseSha":"7f944ec2e2c5df42","nowSha":"e9457428e5933eb7","judge":true,"uiMarked":true}`.
- `git diff -U0 e2831c861 HEAD -- src/lib/modules/hr/ui.tsx` inside HrOtSection (l.1172–1231): only `+1177` `const locale = await getLocale(); // HR VIS-5e · A ◂` and `-1174/+1199` `formatThaiDate(ARG)` → `formatShortDate(ARG, locale /* … */)`; the hunk before ends at l.1166 (HrHub).
- Control (`scratchpad/v5e-d/ot-pin-ctl.mjs`, in memory, log `log/ot-pin-ctl.txt`): built body = pin ✓ · body with `dayLabel(` instead of `formatShortDate(` → sha f82ba189… ≠ pin (the old `aOtDateOnly` rule WOULD have accepted it — the pin is stricter) · `OT_HHMM(x.startAt)`→`endAt` ≠ pin.
- priv-3 ×2: see §Runs (only S4 red = known branch static).
- A-S4 still exempts the HrOtSection body (left as is; the pin now freezes it).

### b. walker matrix — `cov-13a-report-register`
- `walk-hr-matrix.json` `hscrollDeclared[0].states` + `cov-13a-report-register` (why text extended). There is no cov-13b/13c: coverage cells take the FIRST state of a page (walk-hr.mts:155), all three report states share `/hr/reports`.
- `walk-hr.mts` matrix validation (l.263–268) accepted only `M.states` ids → added `covOfFirst(id)`: `cov-<id>` is accepted only when `<id>` is the first non-click, non-todo state of its page (same formula as l.155).
- Controls: `--dry` errors 0 (1,709 shots, unchanged) · negative: temporarily adding `cov-13b-report-payroll` → `❌ hscrollDeclared …: state cov-13b-report-payroll ไม่มี` (reverted). The cell's 1440 size is in the entry's sizes; the cell key is `cov-13a-report-register` (walk-hr.mts:915 filter matches `c.state`).

### c. walker TAP-44 — visually hidden submits
- `walk-hr-lib.mts` `v5eOf`: a control counted for TAP-44 is skipped when `visuallyHidden`: box ≤ 1×1 px AND clipped (`clip: rect(0 0 0 0)` = Tailwind 3 sr-only · `clip-path: inset(50%)` = Tailwind 4 sr-only — this repo is Tailwind 4; `hr-people-search-go` is `className="sr-only"`, ui.tsx:639).
- Self-test +2: negative `tapSrNeg` (both sr-only forms → 0 counted) · positive `tapSrPos` (an sr-only one + an UNclipped 1×1 + a visible 32 px primary → exactly the two visible ones counted). `--selftest` 32 checks (16+/16−) failed [].
- Live negative control: copy of the walker with the exemption removed (scratch, deleted) → both new self-tests fail (`log/tap44-neg.txt`): the rule really decides them.

### d. test-data flakiness
- **hf-hr-privacy Pr-11** (`/1101700000022|5556667778|5678|secret-/` on `JSON.stringify(pStaff)`): the only clock-derived string in pStaff was e2's name `เพื่อนร่วมงาน ${Date.now()}` (red whenever Date.now() contains 5678 — 26 Nov 1795678xxxxxx). Fix: e2's name = `เพื่อนร่วมงาน ${tsTag}` where tsTag = ts in base-26 letters (unique per run, no digit). **Regex unchanged.** Other strings in that DTO: cuid ids (P(4 given digits) ≈ 1.7e-6/position) and ISO dates (no 4-digit run but the year). L-5 (`ai.includes("เพื่อนร่วมงาน ")`) unaffected. Control (`log/pr11-ctl.txt`): old name with 1795678123456 → red · new name → not red · a real `pinCode:"5678"` field → still red.
- **vis-5c V8 enNoBE** (`!/2541|พ\.ย\./.test(enT)` over the whole en profile text): the fixtures' phone `08${digits(8, SEED/7+…)}` and bank/NID/SSO digits are seeded from Date.now() (vis-5c l.166–167) and print on the page → a run whose phone held «2541» was red with no B.E. date. Fix: the regex runs on `enTD` = en text with every fixture data value removed (name · code · phone · nid/sso/acc full + masked · house; longest first). Anything the page renders itself (dates, labels) is still tested. Control (`log/v8-ctl.txt`): phone 0825410000 → before red / after green · «14 พ.ย. 2541» or «14 Nov 2541» next to the phone → still red.

### e. INV-LEAK payrollSelf — verdict: **split**
Who is payrollSelf: `scripts/hr-qc-env.mts:287` `role: "STAFF", keys: PAYROLL_KEYS` (l.200–209: hr.payroll.read/create/approve/pay/reverse + payadjust.*) — the SAME keys as `payroll`, unitAccess [] (= all branches, ruling D-1), linked to employee ก้อย. Its payroll rights are NOT limited to its own pay.
- **Pay-run page (cov-11a, `hr-run2*`) — REAL exposure of other people's pay ⇒ inventory NOT touched, item stopped.** Evidence: `src/app/app/sys/[id]/hr/payroll/page.tsx:56` `requireHrPage(…, "payroll")` passes for a payroll-key holder · `payroll-run-ui.tsx:81` `payV = OWNER || permissions["hr.payroll.read"] === true` → true · `:105` `previewPayrollRunV2(ctx, viewer, { runId })` · `payroll.ts:3210` `pay = canRunV2(viewer)` · `:3217-3219` `mine = items.filter((i) => inPayScope(scope, …unitId))` with scope = all branches ⇒ every employee's row (gross/net/SSO/WHT, `hr-run2-table`, `hr-run2-lines-<every employee>`, drawer). The walked cell (`/root/qc/hr-vis5e-merged/results.jsonl` cov-11a-payroll-open|PS) shows those ids. Whether that is a leak depends on the role: by the seed (H0.4 r2) PS is a payroll officer who is also an employee — then this is by design and the inventory rows `hiddenFor: payrollSelf` are wrong; by the premise of the item (pay rights limited to own pay) it is a leak. **Ruling R1 needed** (see below).
- **Attendance page (cov-05, `hr-att-*` / `hr-corr-*`) — own data only ⇒ inventory corrected.** `src/app/app/sys/[id]/hr/attendance/page.tsx:66` `reader = canReadRoster(viewer)` → `roster-board.ts:60` needs canManageHrSettings / MANAGER / API key — PS has none ⇒ `:138` non-reader branch for every `?view=`: `:139` `myAttendanceMonth({tenantId, userId})` → `judge.ts:556` `employeeOfUser` (own link only; `:140` 404 if unlinked/other system) · `:161` `correctablePunches(ctx, viewer, {from,to})` without ids → `correction.ts:739-741` own link only · `:143` `myCorrections` → `correction.ts:710-713` own employee + own requests · `:182` `WorkEntriesMonth … self` → `work-entries-ui.tsx:124` `myWorkEntryDays` (own) · `?employee=` / `?view=day` are never read in that branch. Identical to staff's view (the 26 Nov `hr-att-slot-*` precedent).
  Change (`scripts/hr-ui-inventory.json`): on `/app/sys/[id]/hr/attendance`, every row that is hidden for payrollSelf but NOT for staff (= the rows of the self view) loses `payrollSelf` from `hiddenFor` — 24 rows: hr-att-page · -slot-* · -cal · -cal-day-* · -summary · -daylist · -dayrow-* · -view-corr-self · hr-corr-back/-open/-form/-action/-kind/-target/-time/-reason/-submit/-list/-card-*/-evidence-*/-cancel-*/-self-* · hr-we-summary · hr-we-day-*; `wo` → VIS-5e, note with the citations; `roles` unchanged; rows hidden for staff (day board, rows of others, approve/reject, attpay…) stay hidden for payrollSelf.
  Control (`scratchpad/v5e-d/inv-ps-ctl.mjs`, real `invLeaks` + real rows, log `log/inv-ps-ctl.txt`): PS with the 13 walked ids → before 13 leaks, now 0 · PS seeing `hr-att-row-<other>` / `hr-att-view-day` / `hr-corr-approve-*` → still INV-LEAK · PS on the payroll page ids → still INV-LEAK · member / payroll with the same ids → still 13.

### f. settings/page.tsx → lane A (two ruled kinds of hunk)
- Core lib hooks: `A_SET` pushed to `VIS5E_ALLOW.A.files`, narrow judge `VIS5E_NARROW[A_SET] = aSettingsPageOk` (so every suite that calls `vis5eOk` accepts ONLY these hunks). a-lib: `aHunkOk` routes A_SET to the same judge (A-S1), `aFiles()` excludes A_SET from the broad lane-A statics (A-S2…, like law/page).
- `aSettingsPageOk(hunks)`: every hunk marked `HR VIS-5e · A … ◂`, no other lane tag; import lines only from `@/lib/ui/date` · `@/lib/modules/hr/date-fields` · `@/lib/modules/hr/period-label` · `next-intl/server`; at most ONE `const <id> = await getLocale();`; then per hunk either
  (1) a listed swap (`A_SET_SWAPS`, the extension of lane C's listed-swap idea for a page instead of a card): the removed line = exactly the base native input (l.327 start/time · l.331 end/time · l.535 date/date) and the added code = exactly one `<HrTimeField|HrDateField …/>` with name (same) · `required` · `testId` (= the old data-testid), optional only className/label/id; each swap once;
  (2) line pairs where `formatThaiDate(h.date)` → `formatShortDate(h.date, LOC)` | `dayLabel(h.date, LOC)` and `year + 543` → `LOC === "en" ? year : year + 543` | `LOC === "th" ? year + 543 : year` (LOC = the locale line's id or `await getLocale()`), everything else on the line identical.
- New lane-A checks (body `scripts/qc-hr-vis-5e-aset-lib.mts`, called at the end of `aRun`): **A-S16** (no native date/time input left · the 3 C0 fields with name+required+testId · date-fields import · every hunk vs the lane-A pin accepted) RED · **A-S17** (holiday date via formatShortDate/dayLabel(h.date, locale) · no formatThaiDate( · every `year + 543` inside a locale ternary · one getLocale line) RED · **A-N3** control GREEN: the realistic patch (`aSetPatch`) applied in memory to the real base page → accepted; the same + one unrelated line → refused; 22 synthetic refusals (unmarked · lane B · name/required/testId changed · extra prop · wrong component · two elements · swap twice · another native input · another line · wrong date arg · no locale line · other date helper · year+542 · year without ternary · other locale var · two locale lines · import of another module · removing another import) all refused; 6 more acceptances (label/attribute order · dayLabel · th-first ternary · import-only hunk).
- vis-5d stays 28/28 on base. vis-5d **S5** ORACLE-EDIT: its "lost test ids" scan reads `data-testid=` only — it now also counts `testId="…"` on `<HrDateField|HrTimeField>` (otherwise the ruled swap would show as lost ids). vis-5e **X-N4**: its «file of no lane» case was settings/page.tsx → now `settings/ApiKeysCard.tsx` (still VIS-5d, no lane).
- Base: A-S16 `native:left=hr-settings-shift-start,hr-settings-shift-end,hr-settings-holiday-date · fields:missing=… · imp:no date-fields import · judge:page unchanged since the lane-A pin` · A-S17 `locale:no getLocale line · thaiDate:formatThaiDate( still called · holidayDate:not locale-aware · year:year+543 2 · in locale ternary 0` — the right reasons.
- Not covered here: leave-preset law sections «ม.32 · ม.57» (14x, 9 EN-THAI cells) — not asked (statutory, OQ8-like); `/app/approvals` body Thai on en — not asked.

## PART 2 — lane D oracle (`D-*` in qc-hr-vis-5e.mts · helpers `scripts/qc-hr-vis-5e-d-lib.mts` · judges in the core lib)
Sizes: qc-hr-vis-5e.mts 59.7 KB · d-lib ≈ 42 KB · core lib ≈ 41 KB · a-lib 51.9 KB · aset-lib 12.3 KB (all ≤ 60,000 B; the main file's lane-B/D TODO comment lists were trimmed to make room).
The d-lib is the FIRST import of qc-hr-vis-5e.mts (puts AsyncLocalStorage on globalThis before any next/* loads — the request-scope technique of h0.1). The DB part runs in its own try/finally (cleanup + D-Z1); a crash there does not stop the rest of the suite.
Lane-D "what changed" checks read `VIS5E_D_TICKET_BASE` = 89e1e790d (pinnedBase, env `QC_VIS5E_D_BASE`); registration/scope checks read BASE.

### Registration (core lib, used by every older suite through vis5eOk / vis5eFrozen)
- Lane D files: `hr/actions.ts`, `hr/payroll-actions.ts` (already), `hr/payroll-opening-actions.ts` (new). `D_NAMED`: actions.ts → `cancelLeaveAction` · payroll-actions.ts → `reverseRunAction` · payroll-opening-actions.ts → `one` + NEW exports `saveOpeningYtdOneAction` / `zeroOpeningYtdOneAction`.
- `dFnsOk` (= `VIS5E_NARROW_SRC`, applied by vis5eOk after the marker rule): every hunk has `HR VIS-5e · D … ◂` · every top-level statement of the base that is not a named function is byte-identical INCLUDING its leading comment lines (the trailing comment on the previous statement's last line excluded) and the file end · imports may change · named functions may change, not disappear · new statements: imports, non-exported helpers, types, or the listed exports only. (Hunk positions are not used: git slides inserted blocks across identical `}` lines.) This replaces **vis-5a S4**'s byte pin for these three files (`D_NAMED[f] && vis5eOk(BASE, f) === true` → skip the byte pin; anything else still falls to it).
- Shared files `VIS5E_SHARED`: `/app/approvals/page.tsx` A+D · `payroll-opening-ui.tsx` B+D. vis5eJudge's cross-lane rule accepts the second lane's tag there; `dSharedOk` (VIS5E_NARROW) lets a lane-D hunk remove only: approvals — the `action={cancelLeaveAction}` line, the cancelLeaveAction import line, the `export default async function ApprovalsPage() {` line; opening card — the two per-person button lines and the payroll-opening-actions import line; a hunk may not carry D and another lane tag.
- Older checks adjusted (marked): **A-S11** counts only non-D hunks of the approvals page · **A-S12** ignores D hunks of the approvals page (outside fitness-hr F16.8 roots: an inventory row there is «row without code» — found by the simulation) · **B-S1** skips D hunks of the shared opening card and does not count payroll-actions.ts as a frozen lane-B companion when dFnsOk accepts it · `VIS5E_FROZEN_SRC["vis-5a S1" | "h3.6 S1.6" | "h3.9 S1.5"]` += the three lane-D action files (each still only through vis5eOk). New own-oracle files registered (C0 fresh + own oracles): d-lib, aset-lib.

### Builder contract (lane D)
**D1 · B2 — cancelLeaveAction** (`hr/actions.ts`, only this function; hrTarget/hrHomeTarget and every other export byte-identical):
- `cancelLeaveAction(formData): Promise<{ ok: true } | { ok: false; code: string; reason: string }>` — never throws for a refusal: form invalid → `{ ok:false, code:"invalid", reason: CANCEL_FORM_INVALID }`; `cancelLeave` `{ok:false}` → `{ ok:false, code, reason: res.reason }` (reason = today's thrown bytes); success → `{ ok: true }` after the same revalidates. Unexpected errors may still throw. `cancelLeave(…, { actorUserId: auth.active.userId, hideForeign: true })` call unchanged.
- `code` = the key of `hr.leave.cancelMsg` whose **th value equals the reason byte for byte**; anything else → `"failed"`. Codes and th texts (D-M1 reads them from the pin): invalid «ข้อมูลใบลาไม่ครบ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง» · notFound CANCEL_NOT_FOUND · notMine CANCEL_NOT_MINE · decided CANCEL_DECIDED · started CANCEL_STARTED · noActor CANCEL_NO_ACTOR · stale LEAVE_STALE · closedRejected «ใบลานี้ไม่อนุมัติแล้ว» · closedCancelled «ใบลานี้ยกเลิกแล้ว» · paid CORRECTION_TEXT.paid. en: non-empty (ruling R3). A safe way: import the th message file and look the reason up (the oracle does not pin the technique).
- No new Thai literal in the action file (vis-5d I4 / lane statics) — texts live in the message files.
- approvals page (shared, lane-D hunks): a module-level server function (no captured function) awaits cancelLeaveAction and `redirect("/app/approvals")` on success / `redirect("/app/approvals?hrleave=" + code)` on refusal (code only — no reason text in the URL); the ConfirmDialog binds that function; the page takes `searchParams`, accepts `hrleave` only from the allowlist and renders the text `hr.leave.cancelMsg.<code>` in `data-testid="hr-leave-cancel-flash"` (no inventory row — F16.8). Outsider answers (no such leave · other tenant · foreign) are the same code/text (notFound).
**B11 — reverseRunAction** (`hr/payroll-actions.ts`, only this function):
- `Promise<{ ok: true } | { ok: false; code: string; reason: string }>`; keep `assertHrCan(auth, "hr.payroll.reverse")` + `assertRunAllBranches` (forbidden viewers still THROW ForbiddenError — D-F6); missing ids / `!hrTargetOwned` → `{ ok:false, code:"NOT_FOUND", reason: RUN2_REVERSE_TEXT.NOT_FOUND }` WITHOUT calling the service (priv-3b X2: no audit in either tenant); otherwise `const r = await reverseRun(…)` → `r.ok ? {ok:true} : { ok:false, code: r.code, reason: r.note }`.
- Showing it on screen: payroll-ui.tsx:423 binds it in a lane-B file — see ruling R4.
**D2 — opening balance per-person buttons**:
- `saveOpeningYtdOneAction(employeeId, fd)` / `zeroOpeningYtdOneAction(employeeId, fd)` (new exports): FIRST `typeof employeeId === "string" && ID_RE.test(employeeId)` else `redirect(back(systemId, year, "ymsg=NO"))` — before requireTenant (D-F7 calls them outside any request scope); then `one(fd, false|true, employeeId)`. `one(fd, zero, boundId?)` uses the bound id instead of `fd.get("one"|"zero")`; everything after (systemId ID_RE + hrTargetOwned, keyGate, ID_RE, rowOf, saveOpeningYtd(…, hrViewerOf(auth), …), redirects) unchanged. Old exports stay.
- payroll-opening-ui.tsx (lane-D hunks): `formAction={saveOpeningYtdOneAction.bind(null, r.employeeId)}` / `{zeroOpeningYtdOneAction.bind(null, r.employeeId)}`, `name`/`value` removed, test ids kept, «บันทึกทั้งหมด» line untouched, import line updated.
- The simulation's first version validated the bound id inside `one` only when it was not `undefined` → D-F7 caught `save(undefined)` reaching requireTenant (`cookies was called outside a request scope`) — keep the check in the new exports.

### D checks — base status (head 89e1e790d, forced)
| id | kind | base | reason on base |
|---|---|---|---|
| D-S1 | registration · every D/shared file unchanged or accepted | GREEN ✅ | control |
| D-S2 | only named functions differ · guards kept · shared hunks ok | GREEN ✅ | control |
| D-N1 | pure judge controls (3+3 accepted · 15 refused) | GREEN ✅ | control |
| D-S3 | B2 contract (no throw · result · binding · hrleave · flash) | RED ❌ | throw in cancelLeaveAction · Promise<void> · raw binding · no hrleave / flash |
| D-M1 | hr.leave.cancelMsg 10 codes, th = today's bytes | RED ❌ | keys missing |
| D-S4 | D2 contract (two bound exports · one(boundId) · buttons bound) | RED ❌ | exports missing · buttons name=one/zero |
| D-S5 | B11 contract | RED ❌ | result of reverseRun discarded · no ok type |
| D-F1 | 9 cancel refusals → {ok:false, code, reason} · outsiders identical · no row | RED ❌ | every case THROWs HrLeaveRequestError with exactly today's text |
| D-F2 | cancel success rows (leave + request CANCELLED · 1 audit · others same) | GREEN ✅ | control |
| D-F3 | cancel success returns {ok:true} | RED ❌ | RET undefined |
| D-F5 | reverse refusals → {ok:false, code, reason} · unknown system / other tenant NOT_FOUND, no audit | RED ❌ | RET undefined (want NOT_FOUND «ไม่พบรอบจ่าย» · NO_JV «รอบนี้ยังไม่ได้ลงบัญชี — …») |
| D-F6 | member / manager still ForbiddenError | GREEN ✅ | control |
| D-F7 | bound non-string / malformed id, no request scope → ymsg=NO, no row | RED ❌ | function absent |
| D-F8 | other system · other tenant · branch-limited payroll = today's bytes | RED ❌ | function absent (today: ymsg=NO) |
| D-F9 | viewer matrix = today byte for byte · owner/payroll exactly 1 row | RED ❌ | function absent (today: saved / NO / OWN / /app) |
| D-F10 | issued 50 ทวิ → CERT_ISSUED like today | RED ❌ | function absent (today: ymsg=CERT_ISSUED) |
| D-F11 | bulk save unchanged (yn=2, +2 rows) | GREEN ✅ | control |
| D-Z1 | residue | GREEN ✅ | none |
Lane A addendum: A-S16 RED · A-S17 RED · A-N3 GREEN (above).

### Positive control — simulated builder (throwaway worktree `/tmp/v5ed-wt`, removed afterwards)
`scratchpad/v5e-d/sim-patch.py` + `aSetPatch`: the contract above implemented in src (cancelLeaveAction + approvals binding/flash + messages · reverseRunAction · bound opening actions + buttons · settings page swaps/locale). Results: see §Runs — vis-5e 109/109 there; the older suites found four things the registration had missed, all fixed in the libs (vis-5a S1 frozen table · h3.9 S1.5 / h3.6 S1.6 frozen table · A-S12 approvals flash vs F16.8) plus two implementation mistakes of my own sim that the suites rightly refused (a Thai literal in payroll-actions → vis-5d I4; calling reverseRun for a foreign system → priv-3b X2 audit row) — both written into the contract.

## Rulings needed
- **R1 (item e, payroll page):** is payrollSelf a payroll officer (seed: same keys as `payroll`, all branches) — then the `hr-run2*` rows' `hiddenFor: payrollSelf` (16 ids) are wrong and should get the same correction as the attendance rows; or must a viewer who is also an employee not see colleagues' pay — then it is a privacy defect in `payroll-run-ui.tsx` / `previewPayrollRunV2` (no oracle change). I changed nothing for the pay-run page.
- **R2 (D1 scope):** the brief lists more "throw instead of result" spots in actions.ts (`:72/:84` hrTarget/hrHomeTarget, `:193/:200` removeEmployeeAction, `:226` restoreEmployeeAction, `:436` requestLeaveAction); their bindings live in `ui.tsx` (lane A) and the lane-D file list does not include it. Default here: only cancelLeaveAction (B2) + reverseRunAction (B11) — `D_NAMED` is one line to widen.
- **R3:** en values of `hr.leave.cancelMsg.*` — the owner said refusal messages stay Thai this round; D-M1 only requires non-empty en (Thai copy or English both pass).
- **R4 (B11 display):** reverseRunAction's result is pinned at the action level only. The v1 reverse ConfirmDialog is in `payroll-ui.tsx:423` (lane B) — which lane binds it to a flash (e.g. a module-level server function in `hr/payroll/page.tsx` redirecting with `r2=<code>` through the existing RUN2_MSG / `hr.run2.*` texts)? Not pinned.
- **R5:** `failed` code text (unknown refusal) — new Thai wording would be needed; D-M1 does not require the key.

## Not covered
- Real presses on a built page (approvals flash, payroll flash, opening buttons with React's `$ACTION_ID_` name) — controller walk/press after the build.
- requestLeave/remove/restore throwing spots (R2) · B11 on-screen text (R4).
- C0-Z1's title still says "C0 opens no DB connection" (D now does; residue checked by D-Z1).

## Runs (forced, lane wrapper, no `timeout`; runner `scratchpad/v5e-d/run-suites.sh`, logs `scratchpad/v5e-d/log/{base,sim,sim2}/`)
| suite | base = 89e1e790d + this oracle | simulated builder (worktree, final) |
|---|---|---|
| **qc-hr-vis-5e** forced ×2 · unforced | **96/109 ×2 · 96/109** — red = exactly A-S16 A-S17 D-S3 D-M1 D-S4 D-S5 D-F1 D-F3 D-F5 D-F7 D-F8 D-F9 D-F10 (red file `hr-VIS-5e-D-red.txt`) · RESIDUE none | **109/109** |
| vis-5a · vis-5b · vis-5c · vis-5d | 42/42 · 34/34 · 43/43 · 28/28 | 42/42 (after the vis-5a S1 table fix) · 34/34 · 43/43 · 28/28 |
| priv-2 · priv-3 ×2 · priv-3b | 47/47 · 27/28 ×2 (S4 only — known branch static, S3 green with the pin) · 20/20 | 47 · 27/28 (S4) · 20/20 (after the reverse-contract fix) |
| h0.1 · h0.2 · h4.3 | 67/67 · 58/58 · 45/45 | 67 · 58 · 45/45 (after removing the inventory row of the flash) |
| leave-3 · preprod-1 · hf-hr-privacy | 53/53 · 57/57 · 194/194 | 53 · 57 · 194 |
| h3.6 · h3.9 (frozen tables touched) | 62/62 · 60/60 | 62/62 · 60/60 |
| more in the sim: h0.6 55 · h0.7 74 · h1.1 81 · h2.2 60 · h2.3 79 · h2.5 79 · h2.7 94 · h2.9 58 · h3.4 85 · h3.5 53 · h3.7 68 · h4.4 86 · h4.8 48 | — | all green |
| fitness · fitness-hr (qc-hr env / `env -u DATABASE_URL -u DIRECT_URL`) | 54/54 · 9/9 · 54/54 · 9/9 | fitness-hr 9/9 without env (sim) |
| walker `--selftest` · `--dry` | 32 checks (16+/16−) failed [] · errors 0, 1,709 shots | — |
Simulated src diff kept for the builder: `hr-VIS-5e-D-sim.diff.txt` (NOT a prescription of wording — en values there are placeholders).
- typecheck (NODE_OPTIONS 12288 · ISO_MEM 14000M, MemAvailable 22.3 GB): first run rc 2 — 1 error in my core-lib hunk (TS2352 `st as ts5.Declaration`) → `as unknown as` → re-run **rc 0, 0 errors**.
