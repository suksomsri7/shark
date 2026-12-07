# HR LEAVE-CAP — oracle notes (7 Dec 2026)

Ticket: VIS-5e-FIX hunt F2 (`ledger/wo-notes/hr-VIS-5e-FIX-hunt.md`) · owner ruling 7 Dec 2026: a leave's START day may not be later than the end of the NEXT leave year; refusal = `TIME_RULE_TEXT.badDay` «วันที่ไม่ถูกต้อง»; nothing else changes.
Tree `/root/projects/shark-hr-l4` · branch `wip/hr-leave-cap` · base `bbf9becd1` (= `session/hr` = `origin/session/hr`) · lane DB ep-ancient-truth (`scripts/qc-hr.sh`).
Oracle `scripts/qc-hr-leave-cap.mts` (30 checks, 30 KB) · red output `ledger/wo-notes/hr-LEAVE-CAP-red.txt`. No `src/` or `prisma/` file touched.

## 1. Survey

### 1.1 Leave year today
- Policy-specific, month-anchored: a leave year starts on day 1 of the leave type's `yearStartMonth` (ysm) — `prisma/schema/hr.prisma:566` (`HrLeavePolicy.yearStartMonth Int @default(1)`), set per type in settings (1–12, `settings.ts:439-441`).
- Pure definition `src/lib/modules/hr/leave-rules.ts:3` (comment) · `leaveYearOf(day, ysm = 1)` `:81` (month ≥ ysm ? calendar year : year − 1) · `leaveYearBounds(year, ysm = 1)` `:89` (`[Y-ysm-01, (Y+1)-ysm-01)`). An invalid ysm counts as 1 (`validYsm` `:78`).
- Used by the request: `leave.ts:113` (`ysmOf = p.yearStartMonth || 1`) · `leave.ts:175-176` (`leaveYear = leaveYearOf(from, ysm)`; `to` in another leave year ⇒ `LEAVE_TEXT.crossYear`).
- No anniversary-based year exists. A request without a matching leave type (legacy caller; a system with no type of that category) has `policy = null` ⇒ `leaveYear = null`, no year rule at all (`leave.ts:173-177`).

### 1.2 Entry points that can create a leave
One writer: `service.ts:495` `tx.hrLeave.create` inside `requestLeave` (`service.ts:466`). (The two other `hrLeave.create` at `:558` / `:587` are inside the commented old code.) No `createMany` / `upsert` / raw `INSERT INTO "HrLeave"` in `src/` — check S3 keeps this inventory.
Callers of `requestLeave`:
| # | entry | file | notes |
|---|---|---|---|
| E1 | `requestLeaveAction(formData)` | `actions.ts:430` (call `:466`) | HR leave page form: staff own · manager/owner on behalf · owner own. Returns `{ ok:false, code, reason }` for every `HrLeaveRequestError` (`:480`), code = key of `hr.leave.requestMsg` whose Thai text equals the sentence (`leaveRefusalOf` `:491`); `badDay` is already a key ⇒ code `badDay`. Page allowlist = keys of the block (`hr/leave/page.tsx:15`). |
| E2 | `selfRequestLeaveAction` → `selfRequestLeave` | `self-actions.ts:38` → `self.ts:563` (call `:575`) | "ของฉัน" page; returns `{ ok:false, reason }` (`:588`). |
| E3 | REST `POST /api/v1/hr/leaves` (`leaves.create`) | `api/ops/leave.ts:111` (call `:147`) | on behalf only; owner's own leave refused 403 before the service (`:134`); refusal → `leaveRefusalHttp` 422 `unprocessable` (`api/http-errors.ts:34`). |
| — | AI | — | no leave-creating tool or proposal: `ai/tools.ts` has only `hr_decide_leave` (`:471`). |
| — | import / bulk / seed | — | none in `src/`. Oracles and `scripts/seed-hr-*.mts` insert rows directly (not product). |
`planLeaveRequest` (`leave.ts:144`) is called by `service.ts:488` only. `myLeavePreview` (`self.ts:402`) does NOT call it (own date checks) — see follow-ups.

### 1.3 Where the date rules live
- Shape: `dayKey` (`leave-rules.ts:57`) → `parseDay` (`time-rules.ts:40-48`): `YYYY-MM-DD` + a real calendar day, else `TimeRuleError(badDay)`.
- Range: `leaveDaysBetween` (`time-rules.ts:134`): from > to ⇒ `leaveRange`; > 366 days ⇒ `leaveTooLong`.
- Order inside `planLeaveRequest` (`leave.ts:145-184`): badDay (from, to) → leaveRange / leaveTooLong → [read employee] → policyNf → attachOff → halfAndHours / halfNotAllowed / hoursNotAllowed / halfDayRange / hoursBad → **leave year (crossYear)** → outOfEmployment → noStart / notEligible. In the tx: overlap → zeroDays → balance. Before the plan, in `requestLeave`: employeeNotFound → employeeEnded → noRequester. Before that, in the action: noPermission → `{ok:true}` for an incomplete form → employeeNotFound (other tenant / system) → noPermission (branch) → noEmployee.
- `leave-rules.ts` is pure (no clock; imports `./time-rules` only — check V7). The request path reads the server clock once, for the carry-over rule: `leave.ts:357` `thaiDateKey(new Date())`.

### 1.4 Lower bound
- Years 0000–0099 ⇒ `badDay` by accident (`Date.UTC` maps them to 19xx, the round-trip in `parseDay` fails) — check O4 (`0099-01-05`).
- No explicit lower bound otherwise. A day before the employee's `startDate` ⇒ `outOfEmployment` (`leave.ts:179`; O4 `1999-12-30`, start 2020). An employee with no `startDate` and a type with no service rule can file any past day ≥ year 0100 (from the code; not run).
- Past days inside employment are accepted today (C5 `2021-03-01`). The ruling adds no lower bound; V3 pins that.
- Upper bound before this ticket: none (only `9999-12-31` with a long range ⇒ `leaveTooLong`).

## 2. Proposed contract (the builder writes it)
`src/lib/modules/hr/leave-rules.ts`:
```ts
/** วันเริ่มลาต้องไม่เกินวันสุดท้ายของปีการลาถัดจากปีการลาที่มี "วันนี้" (เวลาไทย) */
export function leaveStartAllowed(now: Date, ysm: number, from: string | Date): boolean
```
- `now` = an instant (the caller passes the server clock); "today" = its Asia/Bangkok day (`bkkDayKey` `time-rules.ts:52`). The function reads no clock.
- `ysm` = the leave type's `yearStartMonth` (invalid ⇒ 1, like the other functions of the file). `from` = `YYYY-MM-DD` or a `@db.Date` value (as `dayKey`).
- **Allowed ⇔ `dayKey(from) <= leaveYearBounds(leaveYearOf(today, ysm) + 1, ysm).to`.** Last allowed day = last day of the leave year after the one containing today. ysm 1, today 7 Dec 2026 ⇒ 2027-12-31 allowed, 2028-01-01 refused. ysm 4, same today (leave year 2026 = Apr 2026–Mar 2027) ⇒ 2028-03-31 allowed, 2028-04-01 refused. Turn of the year at 00:00 +07.
- No lower bound: every day ≤ the cap is allowed, past days included.
- `from` not a real day ⇒ throws `TimeRuleError(badDay)` (never `true`). Invalid `now` ⇒ never `true` (throw or `false`).
- Call site (one, so every entry point is covered): `planLeaveRequest`, at the leave-year step, before the `crossYear` test: not allowed ⇒ `throw new TimeRuleError(TIME_RULE_TEXT.badDay)`; ysm = `ysmOf(policy)`, and 1 when `policy` is null. `actions.ts`, `service.ts`, `self.ts`, the REST op and both message files need no change (`badDay` is already mapped everywhere).

## 3. Order pinned by the oracle (from today's code)
- Wins over the cap (earlier in today's order, O1 GREEN control): `noPermission` (action gate), `employeeEnded` / `employeeNotFound` / `noRequester` (service, before the plan), `leaveRange`, `leaveTooLong`, `policyNf` (and the half-day / hours refusals — they sit before the leave-year step; not vectored).
  Why: the cap needs the leave type's ysm, which is known only after the type is resolved; everything before that step is untouched.
- Loses to the cap (O2, O3 RED): `crossYear` (a far start that also crosses a year: splitting in two would not help) and `outOfEmployment` (far start of an employee with an end date), and so every later one (`noStart`, `notEligible`, `overlap`, `zeroDays`, `balance`).
  Why: the cap is a rule about the leave year of the start day, so it sits with the leave-year step and that step comes before the employment step today. If you prefer `outOfEmployment` to keep winning, O3 flips — ruling R3.

## 4. Clock ("today") in the checks
- **Existing leave oracles inject nothing.** `requestLeave` has no clock parameter, and the request rules never needed one; the suites stay date-independent by filing on fixed far days (2030–2032; `qc-hr-leave-3.mts:2` "2031 dates"). Product precedents for a clock parameter exist elsewhere (`requestOt(…, { now })`, `mobileClock(…, { now })`, `selfClock(actor, input, { now })` — `self.ts:556`, `:603`), with the rule that server actions never pass it (`self-actions.ts:4`).
- This oracle: pure vectors inject `now` (V1–V6). Live vectors through the entry points use fixed days whose answer is the same on any real day from 2026-01-01 to 2097: accepted = Jan 2027 (inside the window now, a past day later — past days stay allowed), refused = 2099 / 2569 / 2574.
- Group W (3 checks) judges the wiring of "today" (Bangkok day of the server clock, not UTC) by moving `Date` of the oracle process around two service calls — the mechanism of `qc-hr-vis-5b.mts:17` (controller ORACLE-EDIT of 2 Dec), scoped to the call and restored (W0 control). Nothing in the product is touched and no product clock seam is assumed. Without W a builder who wires `new Date().toISOString().slice(0, 10)` (UTC) passes everything and is wrong for 7 hours every leave-year turn. Ruling R2: keep W, or drop it and accept that gap.

## 5. Checks (base figures in §6)
| id | base | what |
|---|---|---|
| S1 | GREEN | the sentence exists: `TIME_RULE_TEXT.badDay` = th `requestMsg.badDay`; one code for it; en present |
| S2 | GREEN | [scope judge — retire at merge] `LEAVE_TEXT`, `TIME_RULE_TEXT`, `hr.leave.requestMsg` th+en identical to `bbf9becd1` (no new wording) |
| S3 | GREEN | entry-point inventory (§1.2) |
| V1–V6 | RED | pure vectors, `now` injected: boundary · B.E. / 2099 / 9999 · current + next year + past · Bangkok turn (31 Dec 23:59:59.999 +07 vs 1 Jan 00:00 +07) · ysm 4 / 3 (29 Feb 2028) / 12 / invalid · input forms |
| V7 | GREEN | `leave-rules.ts` reads no clock |
| C1–C6 | GREEN | normal request Jan 2027 keeps its rows: action staff / manager on behalf / OWNER (APPROVED + USE + decided + audit) · self action staff + OWNER · service direct + system without a leave type + past day · REST |
| L1–L3 | RED | `requestLeaveAction` staff / manager on behalf / OWNER × 2569-03-03, 2574-03-03..04, 2099-01-05 ⇒ exactly `{ ok:false, code:"badDay", reason:"วันที่ไม่ถูกต้อง" }`, 0 new rows (leave · approval request · ledger · outbox · audit) |
| L4 | RED | `selfRequestLeaveAction` staff + OWNER ⇒ `{ ok:false, reason }`, 0 rows |
| L5 | RED | `requestLeave` direct: staff · OWNER · legacy caller (no `actorUserId`) · ysm-4 type · type found by category · system without a leave type ⇒ `HrLeaveRequestError` with the sentence, 0 rows |
| L6 | RED | REST: 422, the envelope of an existing `requestLeave` refusal (control: leaveTooLong) with this sentence, 0 rows |
| O1, O4 | GREEN | order controls (§3) · inside the window nothing moves (crossYear, outOfEmployment ×2, 2027-02-30, 0099) |
| O2, O3 | RED | cap wins over crossYear / outOfEmployment |
| W0 | GREEN | moved clock read and restored |
| W1, W2 | RED | clock 1 Jan 2031 00:30 +07: 2032-12-31 filed, 2033-01-03 refused · ysm 4: 2032-03-31 filed / 2032-04-01 refused; clock 1 Apr 2031 00:30 +07: 2033-03-31 filed / 2033-04-01 refused |
| Z1 | GREEN | no residue |
Rows are compared as labelled new rows of the tenant (`leave:STATUS:day:days:filer`, `appr:STATUS:requester`, `txn:KIND:days:year`, `outbox:type`, `audit:action`). The GRANT row of a year (written with the first leave of a type in that year) is not part of the C comparisons.

## 6. Base runs
All through `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 … pnpm exec tsx scripts/<suite>.mts` on `bbf9becd1` + the new oracle file (untracked at run time).
| suite | result | notes |
|---|---|---|
| `qc-hr-leave-cap` ×2 (final file) | passed 14/30 · BASE-EXPECTATION 30/30 as registered (RED 16 · GREEN 14) · RESIDUE none · exit 1 · both runs identical | RED: V1–V6 (function absent) · L1–L6 (every far day filed: PENDING + request + events, OWNER APPROVED + USE + audit; REST 200) · O2 (answers crossYear) · O3 (answers outOfEmployment) · W1 W2 (day after the cap filed). Two earlier runs of a draft had fixture faults (API key issued by a non-owner; repeated far days answering "overlap") — fixed before these figures. |
| `qc-hr-leave-3` (QC_H06_BASE=d350c26cb…) | passed 52/53 · RESIDUE none · exit 1 | only ST2 red: `outside=scripts/qc-hr-leave-cap.mts` (scope judge of merged LEAVE-3 meeting this ticket's oracle file) |
| `qc-hr-leave-3b` (same env) | passed 11/11 · RESIDUE none · exit 0 | registry says W3.1 / W4.2 RED-by-design; both pass (stale registry, as before) |
| `qc-hr-vis-5e` | passed 142/143 · RESIDUE none ×4 · exit 1 | only C0-S1 red: `outside=scripts/qc-hr-leave-cap.mts` (scope judge of merged VIS-5e lane C0) |
| `qc-hr-h2.7` | passed 94/94 · RESIDUE none · exit 0 | |
| typecheck (`pnpm typecheck`, 12288 / ISO_MEM 14000M, behind the lock) | exit 0 | run again on the final oracle file: exit 0 (incremental, 32 s) |
Not run: the oracle unforced, any suite on QC4, fitness (no product file changed). Commit with `--no-verify`.

## 7. Older judges and suites the builder's change will meet
### 7.1 The builder's change set (expected)
`src/lib/modules/hr/leave-rules.ts` (new function, marked `// HR LEAVE-CAP ▸ … ◂`) + `src/lib/modules/hr/leave.ts` (`planLeaveRequest`: import + the test). **`actions.ts`, `service.ts`, `self.ts`, the REST op, both message files: no change needed** — so the byte freezes of `actions.ts` (VIS-5e D `D-*` / fix-2 `F2-S1` "only requestLeaveAction differs") and of `service.ts` (H2.7 S11.3, TENANT-V2 view) are not met at all if the builder stays inside the two files.

### 7.2 Scope judges of merged tickets that will refuse it (read from the code; only `qc-hr-leave-3` ST2 and `qc-hr-vis-5e` C0-S1 seen red in a run — both already red on this base because of the new oracle file alone)
All compare the working tree with `merge-base(HEAD, origin/session/hr)` and accept only hunks carrying an earlier ticket's marker. Per COMMON §H.1 they are retired, not edited. Each retirement = one `RETIRED` entry in `scripts/qc-hr-retired.mts` + the suite reading `retiredAt(suite, check)` at that check (today only `qc-hr-priv-3` S4 does — `qc-hr-priv-3.mts:132`).
| suite · check | what it freezes | meets | ticket · merge sha |
|---|---|---|---|
| `qc-hr-leave-3` ST2 | changed ⊆ LEAVE-3 files · frozen `leave` / `leave-rules` (`:144`) | new oracle file (red now: `outside=scripts/qc-hr-leave-cap.mts`), `leave.ts`, `leave-rules.ts` | HR-LEAVE-3 · `8e36991a6f637734ef4e365e07daf3e743631b5a` |
| `qc-hr-leave-3` ST3 | every src hunk marked HR LEAVE-3 (`:158`) | both files (expected) | same |
| `qc-hr-vis-5e` C0-S1 | diff vs base ⊆ lane C0 files (red now: `outside=scripts/qc-hr-leave-cap.mts`) | new oracle file now; `leave.ts`, `leave-rules.ts` later | VIS-5e · `ab48e25f327a0763ef514dd30d81036702d1d626` |
| `qc-hr-vis-5e` F2-S1 | `service.ts`, `leave.ts`, `leave-rules.ts`, `privacy.ts` equal to the fix-2 pin (`qc-hr-vis-5e-fix2-lib.mts:106`) | `leave.ts`, `leave-rules.ts` | VIS-5e · `ab48e25f327a0763ef514dd30d81036702d1d626` |
| `qc-hr-h3.2` S1.8 | FROZEN list with `leave.ts`, `leave-rules.ts` (`:31`, `:226`) — `leave.ts` passes only with HR PREPROD-1 hunks | both files | H3.2 · `a8ee8c1ad731e47d69d85be257002782e78c0c56` |
| `qc-hr-h3.4` S1.6 | FROZEN list with both files (`qc-hr-h3.4.mts:34`, lib `:255`) | both files | H3.4 · `3ed365be29d4c7045eb755dc9b7f4215c103ab82` |
| `qc-hr-h3.9` S1.5 | FROZEN list with both files (`:47`, `:338-372`) | both files | H3.9 · `13c9eae5719c1ce5dc06afe1e16880bb1cd60b76` |
| `qc-hr-h4.3` S1.6 | whole diff ⊆ per-ticket allowlists (`qc-hr-h4.3-lib.mts:198-232`); `leave.ts` only with MONEY-2 / PREPROD-1 marks | both files + the new oracle file (expected) | H4.3 · `dace682c8bcbde0a92b5db44ef53eab8ce309c45` |
| `qc-hr-priv-2` S4 (+ S5 "outside") | FROZEN regex `leave[^/]*` (`:25`, `:136-154`) | both files (+ new oracle file in S5, expected) | HR-PRIV-2 · `cb0fd6e5823ad892748226c0ccb44a786ec22788` |
| `qc-hr-h3.6` S1.6 | FROZEN list (`:40-45`) has `service.ts`, `self.ts`, not the two leave files | nothing, if the builder stays in the two files | H3.6 · `d295e6d09c2e1a807cdd34af017635680732be26` |
| `qc-hr-h4.5` (lib `:320`) | FROZEN_FILES with `leave.ts`, `service.ts` + the hr directory | `leave.ts` unless the check is n/a in base — not read to the end | H4.5 |
| `qc-hr-preprod-1` PP1-ST2 | n/a once PREPROD-1 is in the base for the allowed-file part; its FROZEN part still runs (`:132`) — list not read | unknown | HR-PREPROD-1 · `1cb71443589492663303428442cb70ace19c7f11` |
Already n/a in base (no entry needed): `qc-hr-h2.6` (correction.ts in base), `qc-hr-h2.9` S1.4, `qc-hr-h3.1`, `qc-hr-h4.1` S1.4, `qc-hr-h4.8` S9, `qc-hr-h2.11` S13.1/S13.2, `qc-hr-money-2` ST2. Already retired: `qc-hr-priv-3` S4.
Not read: the lane judges inside `qc-hr-vis-5a`, `-5d`, `-5e` (A/B/C/D sets, `vis5eOk`), `qc-hr-tenant-v2`, `qc-hr-hf-tenant`, `qc-hr-set-1`, `qc-hr-main-merge`, `qc-hr-h1.3`, `qc-hr-h3.8`, `qc-hr-h2.7` S11.x. The gate run will name any that are left.
This oracle's own scope judge: `qc-hr-leave-cap` S2 (no new wording) — retire it when LEAVE-CAP merges.

### 7.3 Behaviour checks of other suites that will turn red — the fixtures file leaves after the cap (not a scope matter, cannot be retired)
Every HR leave oracle keeps itself date-independent by filing on fixed days in 2030–2032. With the cap (today: last allowed start 2027-12-31 for ysm 1) each `requestLeave` / `requestLeaveAction` / `selfRequestLeave` / `POST /leaves` on those days is refused with «วันที่ไม่ถูกต้อง». Suites with such call sites and far days (grep count of call sites / far-day literals; not run with the rule):
`qc-hr-h0.7` 33/58 · `qc-hr-vis-5e` (fix2-lib 27/23, fix3-lib 2/9, d-lib 3/1 — e.g. F2-L4 files 2031-03-03 through the action, `qc-hr-vis-5e-fix2-lib.mts:186-189`) · `qc-hr-h4.8` 13/21 (+lib 7/10) · `qc-hr-hf-tenant` 12/14 · `qc-hr-h2.10` 9/66 · `qc-hr-h2.5` 5/198 · `qc-hr-h1.2` 4/72 · `qc-hr-h2.7` 3/274 · `qc-hr-money-2` 3/73 · `qc-hr-preprod-1` 2/76 · `qc-hr-leave-3` 2/71 · `qc-hr-leave-3b` 2/44 · `qc-hr-h4.4` 2/53 · `qc-hr-h1.1` 2/42 · `qc-hr-h2.1` 1/322 · `qc-hr-preprod-1b` 1/91 · `qc-hr-preprod-1c` 1/55 · `qc-hr-h2.11` 1/53 · `qc-hr-h4.1` 1/18 · `qc-hr-h2.3` 1/4 · `qc-hr-lib` 1/29 (shared frozen fixture).
Suites that file near today or in 2026–2027 (`qc-hr`, `qc-hf-hr-privacy`, `qc-hr-priv-3`, `qc-hr-main-merge`, `qc-approval-wiring`, `qc-ai-*`, `qc-kanban-k3.3`, seeds) stay inside the window.
This is ruling R1 — it decides how much of the ticket is oracle work.

## 8. Rulings needed
- **R1 · the other suites' far-day fixtures (§7.3).** About twenty suites file leaves in 2030–2032 through the product and will be refused. Options: (a) those suites run with the clock of their own process moved (the `qc-hr-vis-5b.mts:17` mechanism, as group W here) to a day from which their fixtures are inside the window, e.g. 15 Jun 2030 — one shared helper in `qc-hr-lib.mts` + one line per suite, proven by one full run; (b) a `now` option on `requestLeave` (precedent `requestOt` / `mobileClock`) — covers direct service calls only, not the action / self-action / REST calls those suites make, and widens the ticket; (c) re-date the fixtures into 2027 — large edits, and rules tied to "before the leave starts" behave differently once those days are past. I did not choose; no global product clock was added or assumed.
- **R2 · group W** (W0–W2) uses the oracle-side moved clock to judge that "today" is the Bangkok day. Keep, or drop (then the Bangkok wiring is covered by the pure vectors only, and the call site by review).
- **R3 · order vs `outOfEmployment` (O3)** and vs `crossYear` (O2): the oracle pins the cap first (§3). Say if `outOfEmployment` should keep winning.
- **R4 · leave year when there is no leave type** (`policy = null`: legacy caller / system without a type of that category): the oracle pins the calendar year (ysm 1) — L5 "system without a leave type", C5.
- **R5 · contract name / signature** `leaveStartAllowed(now: Date, ysm: number, from: string | Date): boolean` in `leave-rules.ts` (V1–V6 call it by this name).
- **R6 · retire entries** of §7.2 (each also needs the suite to read `retiredAt`), and `qc-hr-leave-3` ST2 + `qc-hr-vis-5e` C0-S1 now: both are red on this base from the oracle file alone.

## 9. Follow-ups (not in this ticket) · not verified
Follow-ups seen, not in the ticket:
- `myLeavePreview` (`self.ts:402`) has its own date checks and does not call `planLeaveRequest`: for a day after the cap the preview still shows a day count; the submit is then refused. Display only.
- The approval-time path (`leaveApprovalCheckInTx`, `applyLeaveDecision`) has no cap: rows already stored with a far day (if any exist in production) can still be approved. Whether such rows exist was not checked (no production access).
- `requestLeaveAction` answers `{ ok: true }` with nothing written for an incomplete form (hunt N1) — unchanged.
Not verified:
- Nothing was run with the rule in place: no simulation tree (COMMON §H.2). §7.2 is from reading the judges, §7.3 from grep counts.
- What `HrDateField` submits per locale (hunt note) — not checked.
- "Any past day ≥ year 0100 for an employee without a start date" — from the code, not run.
- REST for the owner's own leave: refused 403 before the service today (`api/ops/leave.ts:134`), so the cap is not reachable there; not vectored.
- Half-day / hours refusals vs the cap: before the leave-year step in the code; not vectored.
- QC4 (ep-frosty-lab): the oracle ran on the lane branch only.
