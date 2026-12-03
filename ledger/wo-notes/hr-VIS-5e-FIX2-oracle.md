# HR VIS-5e — fix round 2, step 1 (oracle writer) · 3 Dec 2026

**§9 (after the controller's rulings) wins over §1, §3, §4, §5 and §6 where they differ.**

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · base = builder head 360810153 · lane DB ep-nameless-sea. Only `scripts/` and these notes changed; every hunk in an existing file is marked `ORACLE-EDIT (HR VIS-5e · controller) 3 Dec … ◂`. Red output: `hr-VIS-5e-FIX2-red.txt`. New checks: `scripts/qc-hr-vis-5e-fix2-lib.mts` (ids `F2-*`, registered and run through the F section of `qc-hr-vis-5e`; main file untouched, 59.7 KB).

## 0. Re-run of the builder's figure
`qc-hr-vis-5e` forced on 360810153, before any edit: **123/123** (log kept outside the tree; the builder's figure holds).

## 1. Ruling → check
| ruling | check | base | what decides |
|---|---|---|---|
| F2-1 judge opened | A-N3 (extended) · F2-N1 live part | GREEN | §2.1 |
| F2-1 page | **F2-S2** | RED | `<HrYearField name="year" defaultValue={String(year)} testId="hr-settings-holiday-year">`, no native year input, and vs 360810153 the page differs by that one line + the import line |
| F2-1 shown / submitted | **F2-Y1** | RED | settings page rendered as owner, `?tab=holidays&year=2031`: visible field 2574 (th) / 2031 (en); the GET form has exactly one `year` = 2031 on both; `tab=holidays` kept; rule vectors (typing 2575 th / 2032 en submits 2032) |
| F2-3 freeze opened | F2-N1 · **F2-S1** (control) | GREEN | §2.2 |
| F2-3a form | **F2-L1** | RED | leave page, 11 viewers (§3) |
| F2-3b no permission | **F2-L2** | RED | 5 viewers without the key + empty form + unknown employee id: one byte-identical `{ ok: false, code, reason }`, nothing written |
| F2-3b overlap | **F2-L3** | RED | second request on taken dates, own and on behalf |
| success unchanged | **F2-L4** (control) · **F2-L5** | GREEN · RED | rows (leave + approval request + event, row = the service's own row) · return value `{ ok: true }` |
| other refusals | **F2-L6** (control) | GREEN | today's bytes, thrown or returned |
| on screen | **F2-L7** | RED | the form of the rendered page is pressed, its redirect followed, the page that opens is read; allowlist; success |
| messages | **F2-M1** | RED | §4 |
| residue | F2-Z1 | GREEN | — |

## 2. What was opened, and how far
1. **Settings page (`aSettingsPageOk`, used by A-S1, A-S16 and by every older suite through `vis5eOk`, vis-5d included).** `A_SET_SWAPS` gets a fourth listed swap: removed line = exactly `<input name="year" type="number" min={2000} max={2999} defaultValue={year} className="input min-h-[44px] w-28" data-testid="hr-settings-holiday-year" />`; added code = exactly one `<HrYearField …/>` with `name="year"`, `testId="hr-settings-holiday-year"`, `defaultValue={String(year)}` (also accepted: `` {`${year}`} ``, `{year.toString()}`); optional only `className`, `label`; once. The import line may name `HrYearField` (the date-fields module was already allowed).
   A-N3 now also: accepted on the real VIS-5e base page and in 2 synthetic spellings; **refused, 17 wider edits**: min/max kept · `required` · other name · other test id · `year + 543` as default · no default · `thisYear` · `id` · another component · a native text input · two elements · the swap twice · unmarked · lane-D marker · the leave-year month field (`yearStartMonth`) · the hidden `year` of the preset form · the «ปี» button in the same hunk.
   vis-5d S5 (kept test ids) counts `testId="…"` on `HrYearField` too (it knew only the date and time fields).
2. **`actions.ts` (lane D, `dFnsOk`; vis-5a S4 reads it through `D_NAMED`).** `D_NAMED[actions.ts].fns` = `cancelLeaveAction`, `requestLeaveAction`. Everything else as before: every hunk `HR VIS-5e · D … ◂`, every other top-level statement byte-identical including its comment lines, imports free, new private helpers / types allowed, no new export.
   **F2-S1** is stricter than `dFnsOk` for this round: against 360810153 only `requestLeaveAction` may differ (`cancelLeaveAction`, `cancelCodeOf` and the constants are frozen again). Inside the function it keeps: `requireTenant()` → first `"hr.leave.request"` test → first form read, in that order; two tests of the key (shop level, branch of the target); `hrPageAccessOf(hrViewerOf(auth)).leaveOnBehalf`; `hrTarget(auth, …, employeeId,`; `employeeOfUser(auth.active.tenantId, auth.active.userId)`; `systemId = own.systemId`; `revalidate(systemId)`; the text of the `requestLeave(ctx, {…})` call; no `$transaction` / `tenantDb(` / `prisma.`. `service.ts`, `leave.ts`, `leave-rules.ts`, `privacy.ts`, `core/rbac.ts` byte-identical — the one-transaction rule lives in `requestLeave` and is not touched.
   D-N1: the case "requestLeaveAction changed → refused" moved to the accepted list; the refused neighbour is now `bulkDecideLeaveAction`.
3. **priv-3 S1** ("no inline `evaluate(` in page / ui / nav hunks"). There is no exported predicate for `hr.leave.request` and `privacy.ts` is frozen, so the form rule cannot be written in `ui.tsx` without one `evaluate(`. Opened for exactly ONE line of `ui.tsx`: marked `HR VIS-5e · A … ◂`, one `evaluate(` call, on `{ module: "hr", action: "hr.leave.request" }`. A second such line, another key, or an unmarked line is refused as before. See §6 (ruling 2): the alternative is a flag in `hrPageAccessOf`.
4. **`qc-hr-vis-5-lib.mts`**: `hostActions()` (additive) returns the functions bound to host `<form action>` of the last render, so F2-L7 can press the real form. Nothing else in the lib changes.
5. Already open, no change needed (shown by the simulation): `ui.tsx` and `hr/leave/page.tsx` (lane A, marker rule + lane-A statics), new keys under `hr.leave.*` (lane-D block), inventory rows with `wo: "VIS-5e"`.

## 3. Contract for the builder (F2-3)
- `requestLeaveAction(formData): Promise<{ ok: true } | { ok: false; code: string; reason: string }>`.
  - viewer without `hr.leave.request` (the first guard, before any form read): `{ ok: false, code, reason }`, the same bytes for everybody, whatever was posted; nothing but `ok`, `code`, `reason` in it; no key name, no unit id.
  - overlap (`HrLeaveRequestError` whose message is `LEAVE_TEXT.overlap`): `{ ok: false, code, reason: that text }`.
  - `code` = a key of `hr.leave.requestMsg`; its th value equals `reason` byte for byte.
  - success: `{ ok: true }` after the same `revalidate`.
  - every other refusal (not linked, branch of the target, rule refusals of the service): today's bytes. F2-L6 accepts them thrown as today or returned with `reason` = the same text; the ruling asks only for the two above (§6, ruling 3).
  - no new Thai literal in `actions.ts` (older lane statics): the texts come from the message file, as `cancelCodeOf` does.
- Leave page: the form's action redirects back to `/app/sys/<id>/hr/leave` with the code only (values `[\w.-]{1,40}`, no sentence in the URL). The page takes the code from an allowlist and prints its text once in `role="alert"`; an unknown code or free text prints nothing. Success: no alert. The parameter name and the test id are the builder's choice (a test id needs its inventory row, `wo: "VIS-5e"`).
- Form (F2-L1), fixtures = COMMON §C.2:
  | viewer | today | wanted |
  |---|---|---|
  | owner · manager · staff with `hr.leave.request` + `hr.leave.decide` | form + employee picker | same |
  | linked employee with `hr.leave.request` | form, no picker | same |
  | linked employee with payroll keys only (payrollSelf) · linked employee with `hr.leave.read` only | form | no form; the no-permission sentence (th and en) |
  | staff with `hr.employee.create` only (may file for others by the page rule, the action refuses) | form + picker | no form; the sentence (§6, ruling 1) |
  | payroll keys, not linked · `hr.leave.request`, not linked | no form | no form (whether the sentence shows is not pinned) |
  | plain member · owner of another tenant | 404 | 404 |
- Markers: `actions.ts` hunks `HR VIS-5e · D ◂`; `ui.tsx`, `hr/leave/page.tsx`, settings page `HR VIS-5e · A ◂`.

## 4. Existing Thai sentences (nothing invented)
No permission — candidates found in `src/messages/th/common.json`:
| key | th | en | fit |
|---|---|---|---|
| `hr.hub.noAccess` | ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน | No access yet — contact the shop owner | **proposed** (the owner's "no permission — contact the shop owner" card; tells the person what to do) |
| `hr.ytd.err_NO` | ไม่มีสิทธิ์ใช้งานส่วนนี้ | You do not have access to this section | accepted by the checks too |
| `hr.roster.msg.noPerm` | คุณไม่มีสิทธิ์จัดตารางกะ | … manage the roster | names the roster — no |
| `hr.inbox.blocker.NO_RIGHT` | ดูได้อย่างเดียว — คุณไม่มีสิทธิ์ตัดสินคำขอชนิดนี้ | … | about deciding — no |
| `hr.people.prof.leave.no` | ไม่มีสิทธิ์ดูยอดวันลาของพนักงานคนนี้ | … | about a balance — no |
| `hr.payadj.noAccess` | ข้อมูลเงินเดือนจำกัดเฉพาะเจ้าของกิจการ… | … | about salaries — no |
Overlapping dates:
| source | th | fit |
|---|---|---|
| `LEAVE_TEXT.overlap` (`leave-rules.ts:23`; shown today on the employee's own page through `self.ts`) | ช่วงนี้มีใบลาที่รออนุมัติหรืออนุมัติแล้ว — ยกเลิกใบเดิมก่อน หรือเลือกวันอื่น | **proposed** — it is the sentence the action throws today; no message key holds it yet, so the new key's th value must equal it byte for byte (F2-M1, F2-L3) |
| `hr.inbox.impact.othersNone` «ไม่ทับกับคนอื่นในทีม» · `hr.roster.rule.OVERLAP` «กะซ้อนกัน» · `hr.we.review.OVER_1440` | — | other subjects — no |
F2-M1: block `hr.leave.requestMsg`, same keys th/en, one key = the overlap sentence, one key = th of `hr.hub.noAccess` or `hr.ytd.err_NO`, and **every** th value of the block must already exist at 360810153 (message file, `leave-rules.ts`, `service.ts`, `actions.ts`). en: non-empty, no Thai, ≤ 100 characters (same rule as D-M1); no en sentence for overlap exists yet — the builder writes a short one.

## 5. Runs (forced, lane wrapper)
| | base = 360810153 src + this oracle | simulated builder (throwaway worktree, removed) |
|---|---|---|
| qc-hr-vis-5e | before my edits 123/123 · now **128/136** forced ×2 + unforced | **136/136** ×2 |
| vis-5a · 5b · 5c · 5d | 42 · 34 · 43 · 28, all green | same |
| priv-2 · priv-3 · priv-3b | 47/47 · 27/28 (S4, known on the branch) · 20/20 | same (priv-3 26/28 before the S1 edit of §2.3) |
| h0.7 · h2.7 · leave-3 · preprod-1 · hf-hr-privacy | 74 · 94 · 53 · 57 · green | same |
| h4.3 · h4.1 · h1.1 · h0.1 · h0.2 · h2.10 · h1.2 | 45 · 47 · 81 · 67 · 58 · 57 · 73, all green | same |
| qc-nav-functions | 10/11 (S5, known) | same |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | rc 0 | — |
Red on base (8, all intended): **F2-S2 F2-Y1 F2-M1 F2-L1 F2-L2 F2-L3 F2-L5 F2-L7**. Reasons as printed: no `HrYearField` / native input left · th field shows «2031» · block has 0 keys · payrollSelf, reader, key viewer have the form · `THROW ForbiddenError: ไม่มีสิทธิ์: hr.leave.request` · `THROW HrLeaveRequestError: <overlap sentence> (= today's text, thrown)` · `RET undefined` · the pressed form throws. Residue none.

Simulated builder: `hr-VIS-5e-FIX2-sim.diff.txt` (6 src files + 2 inventory rows). It shows the judges let the round through; it is not a prescription, its en overlap text and test ids are placeholders, and nothing was looked at on a screen.
Mutants on the simulation, each caught:
| mutant | red |
|---|---|
| `required` added to the year field | A-S1, A-S16, F2-S2, F2-N1 (live), C0-S1 |
| form also for on-behalf viewers without the key | F2-L1 |
| page prints the code without an allowlist | F2-L7 |
| th of the no-permission code = a new sentence | F2-M1, F2-L1, F2-L2, F2-L7 |
| key test moved behind the form reads (empty form → `{ ok: true }`) | F2-S1, F2-L2 (+ D-S1/D-S2: the moved line lost its marker) |

## 6. Needs a controller ruling before the builder starts
1. **Staff with `hr.employee.create` only** (no `hr.leave.request`): today the page shows them the form with the employee picker and the action refuses. F2-L1 hides the form for them too, by the rule quoted in the ruling ("a control whose action would refuse the viewer is not shown"). The ruling text names only the linked employee. If they should keep the form, one row of `WANT` in F2-L1 changes.
2. **Where the form rule lives.** With `privacy.ts` frozen the builder needs one `evaluate(…hr.leave.request…)` line in `ui.tsx` (priv-3 S1 opened for exactly that, §2.3). The other design is a field in `hrPageAccessOf` (the "single decision point" of PRIV-3) used by page and action; that needs `privacy.ts` opened and is not allowed now.
3. **Other refusals of the same action still end in the error page**: not linked to an employee · all days are days off («ช่วงที่เลือกเป็นวันหยุดทั้งหมด», the builder's press script met it) · balance · half-day / hours rules · employment dates · on-behalf target outside the branch. The ruling limits the round to no-permission and overlap. F2-L6 accepts both behaviours for them (thrown as today, or a result with the same text; F2-M1 then demands an existing sentence for every key). Say which one is wanted.
4. The second key test (`assertHrCan(auth, "hr.leave.request", t.unitId)`, branch of the on-behalf target) still throws `ForbiddenError` with the unit id in its text. Reaching it needs a branch-limited on-behalf viewer whose target passed `hrTarget`; not exercised here.

## 7. Final runs
- qc-hr-vis-5e on the base: forced 128/136 ×2, unforced 128/136, the same 8 reds; residue none (`hr-VIS-5e-FIX2-red.txt` = the second forced run).
- fitness 54/54 and fitness-hr 9/9, each with and without the DB env: rc 0 ×4.
- typecheck (heap 12288, ISO_MEM 14000M, through the gate lock): inner exit code **0** (written to a file by the inner command).
- Throwaway worktree `/tmp/v5e-fix2-wt` removed with `git worktree remove`.

## 8. Not verified
- No build, no server, no browser: the holiday-year field typed by hand, the flash after a real POST, the no-permission line on a screen (builder presses + pictures per the brief).
- F2-Y1 reads the server-rendered default; the typed value is covered only by the rule vectors of `date-fields-rules.ts`.
- Suites of the picker list not run in this step: attendance, roster, booking, payroll, AI, CRM, account, h0.3–h0.6, h2.1–h2.6, h2.9, h2.11, h3.x, h4.2, h4.4–h4.8, preprod-1b, money-2.
- Ruling 4 above (branch-limited on-behalf refusal).

## 9. After the rulings on §6 (brief, "Rulings after the round-2 oracle") — this section wins
Rulings 1 and 2 accepted as built (F2-L1 unchanged; one `evaluate(… "hr.leave.request")` line in `ui.tsx`, `privacy.ts` frozen). Two ORACLE-EDITs, both in `scripts/qc-hr-vis-5e-fix2-lib.mts`:

**Ruling 3 — every leave refusal is returned.**
- **F2-L6** is now RED-first (was a control): nine refusals that are an `HrLeaveRequestError` today must come back as `{ ok: false, code, reason }`, nothing else in the object, `reason` = the sentence the service itself gives for the same input (asked from `requestLeave` directly before the action is called), th of the code = `reason`, nothing written. Cases: not linked to an employee · to-date before from-date · half day over two days · hours on a type without hours · unknown leave type · employee ended · employee not found · outside the employment dates · all days are holidays (a holiday row on that day).
  Kept as controls inside it: a refusal that is neither `HrLeaveRequestError` nor `ForbiddenError` — the other-branch target of a branch manager (`HrBranchError` from `hrTarget`) — may still throw with today's bytes (or be returned), and never carries the unit id; a form without dates neither throws nor writes.
- **F2-M1**: the block needs a code for each of the 20 sentences a request can meet (table below), th byte-identical; the no-permission code = th of `hr.hub.noAccess` only (`hr.ytd.err_NO` is no longer accepted, also in F2-L1/L2/L7); a code `failed` whose th = th of `hr.leave.cancelMsg.failed`, for a leave refusal with any other text (e.g. the paid-period refusals of an owner's own leave) — `reason` still carries that text. Every th value must exist at 360810153 (message file, `leave-rules.ts`, `time-rules.ts`, `service.ts`, `actions.ts`). en: the no-permission code stays English (no Thai, ≤ 100 characters); every refusal code may be the Thai sentence itself, or English ≤ 100 characters.
- **F2-L7**: one more press (to-date before from-date → code in the URL → its sentence in `role=alert`), and **every code of the block is on the page's allowlist**: the page opened with that code prints its th text once in `role=alert`. Unknown and free-text codes still print nothing.

**Ruling 4 — second key test.** **F2-L2** has an eighth case: a holder of `hr.leave.request` + `hr.leave.decide` whose branch list passes the HR scope but not the core unit test (the stored id has a leading space: `hrScopeOf` trims it, `canAccessUnit` compares the raw string), filing for an employee of that branch. It is the only way to reach the second test: every ordinary branch mismatch is stopped by `hrTarget` first. Wanted: the same bytes as the first key test; the unit id appears in none of the eight answers. Base: `THROW ForbiddenError: ไม่มีสิทธิ์: hr.leave.request @<unit id>`.

**Contract (replaces the "every other refusal" line of §3).** `requestLeaveAction` returns `{ ok: false, code, reason }` for: both key tests (code of `hr.hub.noAccess`, `reason` = that sentence) and every `HrLeaveRequestError` (its own `LEAVE_NO_EMPLOYEE` included; `reason` = the error's message, `code` = the key whose th equals it, else `failed`). Only other errors propagate. The page allowlist = every key of `hr.leave.requestMsg`.

**Code → sentence** (key names are the builder's choice except `failed`; the checks find a code by its th value):
| source of the sentence | when | th (the new key's value must equal it byte for byte) |
|---|---|---|
| `hr.hub.noAccess` (message file) | no permission — both key tests | ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน |
| `LEAVE_TEXT.policyNf` | policyNf | ไม่พบประเภทการลานี้ หรือปิดใช้แล้ว — กรุณาเลือกใหม่ |
| `LEAVE_TEXT.halfNotAllowed` | halfNotAllowed | ประเภทการลานี้ลาครึ่งวันไม่ได้ |
| `LEAVE_TEXT.hoursNotAllowed` | hoursNotAllowed | ประเภทการลานี้ลาเป็นชั่วโมงไม่ได้ |
| `LEAVE_TEXT.hoursBad` | hoursBad | ลาเป็นชั่วโมงได้ครั้งละ 1 วัน จำนวน 1 ถึง 7 ชั่วโมงเต็ม |
| `LEAVE_TEXT.halfAndHours` | halfAndHours | เลือกลาครึ่งวันหรือลาเป็นชั่วโมงอย่างใดอย่างหนึ่ง |
| `LEAVE_TEXT.crossYear` | crossYear | ใบลาข้ามปีการลา — กรุณาแยกเป็น 2 ใบตามปีการลา |
| `LEAVE_TEXT.outOfEmployment` | outOfEmployment | วันลาอยู่นอกช่วงการจ้างงาน — ตรวจวันที่อีกครั้ง |
| `LEAVE_TEXT.noStart` | noStart | ยังไม่ได้บันทึกวันเริ่มงานของพนักงาน — ให้ผู้จัดการบันทึกก่อน |
| `LEAVE_TEXT.notEligible` | notEligible | ยังไม่ครบอายุงานสำหรับการลาประเภทนี้ |
| `LEAVE_TEXT.overlap` | overlap | ช่วงนี้มีใบลาที่รออนุมัติหรืออนุมัติแล้ว — ยกเลิกใบเดิมก่อน หรือเลือกวันอื่น |
| `LEAVE_TEXT.zeroDays` | zeroDays | ช่วงที่เลือกเป็นวันหยุดทั้งหมด — ไม่ต้องยื่นลา |
| `LEAVE_TEXT.balance` | balance | วันลาคงเหลือไม่พอสำหรับใบลานี้ — ดูยอดคงเหลือก่อนยื่น |
| `TIME_RULE_TEXT.badDay` | badDay | วันที่ไม่ถูกต้อง |
| `TIME_RULE_TEXT.leaveRange` | leaveRange | วันเริ่มลาต้องไม่หลังวันสิ้นสุด |
| `TIME_RULE_TEXT.halfDayRange` | halfDayRange | ลาครึ่งวันได้ครั้งละ 1 วัน |
| `TIME_RULE_TEXT.leaveTooLong` | leaveTooLong | ใบลาหนึ่งใบยาวได้ไม่เกิน 366 วัน |
| `LEAVE_EMPLOYEE_NOT_FOUND` | LEAVE_EMPLOYEE_NOT_FOUND | ไม่พบพนักงานคนนี้ในระบบพนักงานนี้ — กรุณารีเฟรชหน้าแล้วเลือกใหม่ |
| `LEAVE_EMPLOYEE_ENDED` | LEAVE_EMPLOYEE_ENDED | พนักงานคนนี้พ้นสภาพแล้ว — ยื่นใบลาใหม่ไม่ได้ |
| `LEAVE_NO_REQUESTER` | LEAVE_NO_REQUESTER | ใบลานี้ยังไม่มีบัญชีผู้ยื่น — ให้ผู้จัดการยื่นแทน |
| `LEAVE_NO_EMPLOYEE` | LEAVE_NO_EMPLOYEE | บัญชีของคุณยังไม่ได้ผูกกับรายชื่อพนักงาน — ให้ผู้จัดการยื่นใบลาแทน หรือขอให้ผู้ดูแลผูกบัญชีก่อน |
| `hr.leave.cancelMsg.failed` (message file) | code `failed`: a leave refusal with any other text (reason still = that text) | ทำรายการไม่สำเร็จ — กรุณาลองอีกครั้ง |

**Runs.**
| | base = 360810153 src + this oracle | simulated builder (throwaway worktree, removed) |
|---|---|---|
| qc-hr-vis-5e | **127/136** forced ×2 + unforced, residue none | **136/136** |
| vis-5a · vis-5d · priv-3 | 42/42 · 28/28 · 27/28 (S4, known) | same |
| priv-3b · h0.7 · h2.7 · vis-5b · vis-5c · priv-2 · leave-3 · preprod-1 · hf-hr-privacy · h4.3 · h4.1 · h1.1 · h0.1 · h0.2 · h2.10 · h1.2 | not re-run on the base (no src change, these suites do not read the edited lib) | 20 · 74 · 94 · 34 · 43 · 47 · 53 · 57 · green · 45 · 47 · 81 · 67 · 58 · 57 · 73, all green |
| fitness · fitness-hr, with and without DB env | rc 0 ×4 | — |
| typecheck | inner exit code 0 | — |
Red on base (9, all intended): F2-S2 F2-Y1 F2-M1 F2-L1 F2-L2 F2-L3 F2-L5 **F2-L6** F2-L7. F2-L6 prints, for each of the nine cases, `THROW HrLeaveRequestError: <sentence> (= today's text, thrown)`; no premise failed. `hr-VIS-5e-FIX2-red.txt` and `hr-VIS-5e-FIX2-sim.diff.txt` are replaced by this round's.
h1.2 first showed 70/73 in the simulation: the throwaway tree lacked the git-ignored `scripts/hr-expected.json`; with the file copied in, 73/73.
The first round's mutants were not repeated and no new mutant was run for this edit; the evidence that the new clauses decide is the base run (each new clause red with today's behaviour) against the simulation (green).

**Not verified in this follow-up.** `failed` fallback and `LEAVE_NO_REQUESTER`, balance, cross-year, eligibility, half-day-not-allowed sentences are pinned as message keys and allowlist entries only, not produced through the action (they share the one catch path) · the paid-period refusal of an owner's own leave · no build / browser / press · the picker-list suites named in §8.
