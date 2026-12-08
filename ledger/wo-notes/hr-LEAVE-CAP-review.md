# LEAVE-CAP — independent code review (8 Dec 2026)

Tree `/root/projects/shark-hr-l4` · branch `wip/hr-leave-cap` · `git diff 06c5422fd d3a7b8576 -- src` (2 files, +26 lines).
Method: reading only (no tsx / tsc / DB). One plain `node -e` was used to confirm JavaScript `Date.toISOString()` behaviour for years outside 0000–9999. Nothing in the suites was run by this review.

## Verdict: ACCEPT WITH FOLLOW-UPS

The change implements the ruling and does not exceed it. No BLOCKER. One optional one-line hardening of the pure function (F1) and comment/style notes.

## Findings

### F1 — SHOULD-FIX (small, not blocking): the pure function answers `true` for a `Date` in year 10000 or later
- `src/lib/modules/hr/leave-rules.ts:88` (`const start = dayKey(from)`), cause in `dayKey` `:58–62` (the `Date` branch returns `toISOString().slice(0, 10)` with no shape check).
- Input: `leaveStartAllowed(new Date("2026-12-08T00:00:00Z"), new Date(Date.UTC(10000, 0, 1)))`. `toISOString()` gives `"+010000-01-01T…"`, so `start = "+010000-01"`; `"+"` sorts before every digit, so `start <= "2036-12-08"` is `true`. Same for a negative year (`"-000001-01"`), which is harmless because there is no lower bound.
- Not reachable through the product: `planLeaveRequest` runs `leaveDaysBetween(from, to)` → `parseDay(from)` first (`leave.ts:148`), which refuses that string with `badDay`; and all three entry points pass strings, not `Date`. It is only the stand-alone contract ("a far day is never allowed") and the comment at `:85` ("from ไม่ใช่วันจริง ⇒ throw … จาก dayKey") that are wrong for this input.
- Smallest fix: `const start = addDays(dayKey(from), 0);` (`addDays` is already imported; `parseDay` throws `badDay` for the 5-digit form). Alternatively leave the code and correct the comment.

### F2 — NOTE: where the cap sits, a year typed in B.E. can still get a different refusal first
- `src/lib/modules/hr/leave.ts:176`. Everything above it is evaluated with the far day: `leaveRange` / `leaveTooLong` (`:148`), `policyNf` (`:151–157`, the unit is taken "on the start day" — `unitOfDay(emp, from)`), `attachOff`, `halfAndHours`, `halfNotAllowed`, `hoursNotAllowed`, `halfDayRange`, `hoursBad`.
- Input: from `2569-12-08`, to `2569-12-09`, half-day AM → «ลาครึ่งวันได้ครั้งละ 1 วัน», not «วันที่ไม่ถูกต้อง». From `2569-12-08` with a `policyId` bound to a unit the employee is only lent to today → `policyNf`.
- This is the position the brief asked for (ahead of `crossYear` / `outOfEmployment`), and all of those answers are refusals, so nothing is stored. No fix needed; recorded so nobody is surprised.

### F3 — NOTE: branch checks ahead of `requestLeave` use the far day too (unchanged code)
- `src/lib/modules/hr/actions.ts:447` (`hrTarget` on the start day) and `src/lib/modules/hr/api/ops/leave.ts:138` (`unitTargetOf` on the start day): a branch-scoped manager / API key filing on behalf with a far start day can get `noPermission` / HTTP 404 instead of the date refusal, when the employee's unit on that day is outside their scope. Pre-existing order, not changed by this diff, still a refusal.

### F4 — NOTE: the cap costs database reads before it refuses
- In `planLeaveRequest` the cap comes after `hrEmployee.findFirst` (`:150`) and the policy read (`:155` or `:159`); in `requestLeave` it also comes after the employee read, `isTenantOwner` and `approval.resolvePolicy` (`service.ts:472–487`). No read **after** the cap exists in `planLeaveRequest` (the rest is pure), so there is nothing it should precede and does not. Moving it up to line 148 would save the reads but change the answers in F2 and leave the position the oracle fixed. Leave as is.

### F5 — NOTE: comments and small code points
- `leave-rules.ts:85` — "from ไม่ใช่วันจริง ⇒ throw" is not true for the F1 input.
- `leave.ts:141–144` — the doc comment of `planLeaveRequest` lists the fixed order of checks and does not mention the new step (between "ครึ่งวัน/ชั่วโมง" and "ปีการลาเดียว"). One clause would fix it.
- `leave-rules.ts:9–10` — two import statements from `./time-rules`; could be one (may trip a duplicate-import lint rule if one is on; not checked).
- `leave-rules.ts:96` — `leap` can never be true when it is consulted: a leap year plus 10 is ≡ 2 (mod 4), never a leap year. The test is correct and keeps the function right if the constant changes; not worth removing.
- `leave-rules.ts:98` — `padStart(4, "0")` only matters for a clock before year 1000; harmless.
- The comment at `leave.ts:174–175` is accurate (position, both with and without a leave type, the one clock read, unchanged signatures).

## Q1 — Boundary correctness

At the call site `from` is already `dayKey(input.fromDate)` and has passed `parseDay` inside `leaveDaysBetween`, so it is always a real `YYYY-MM-DD`. The second `dayKey` inside the function is idempotent on that.

| Input for `from` | Result |
|---|---|
| `"2036-12-08"` with today `2026-12-08` | allowed (limit day itself) |
| `"2036-12-09"` | refused |
| `"2036-12-08T23:59:00+07:00"` / any string with a time part | first 10 characters are used (`dayKey`, existing behaviour) → as the row would be stored |
| `"  2036-12-08 "` | trimmed, allowed; inner spaces → `badDay` |
| `"2569-12-08"` (B.E.), `"2099-01-01"` | real days, greater than the limit → refused |
| `"20260-01-01"` (5 digits) | `slice(0,10)` = `"20260-01-0"` fails the pattern → `badDay` thrown |
| `"0999-01-01"` | real day, allowed (no lower bound) |
| `"0050-01-01"` (year < 100) | `Date.UTC(50, …)` maps to 1950, so `parseDay` throws `badDay` — existing behaviour, a refusal |
| `""`, a number, `null` | `badDay` thrown |
| `Date` at UTC midnight (a `@db.Date` value) | its UTC day, correct |
| `Date` with a time part | its **UTC** day, not its Bangkok day — the documented contract of `dayKey`, and the same value `planLeaveRequest` stores, so cap and row agree |
| invalid `Date` | `badDay` thrown |
| `Date` in year ≥ 10000 | **F1** — `true` from the pure function; refused by `planLeaveRequest` |

- String comparison: both sides are zero-padded 4-digit `YYYY-MM-DD` (apart from F1), so lexicographic order equals calendar order. `<=` gives "that day itself allowed". Correct.
- 29 Feb: today `2028-02-29` → limit `2038-02-28`; `2038-02-28` allowed, `2038-03-01` refused. Matches the brief. `2028-02-28` → `2038-02-28`; `2028-03-01` → `2038-03-01`.
- Bangkok day of `now`: `bkkDayKey` adds a fixed +7 h (Thailand has no daylight saving). `2026-12-07T16:59:59.999Z` → today 7 Dec → limit `2036-12-07`; `2026-12-07T17:00:00Z` → 8 Dec → `2036-12-08`. Around UTC midnight (`23:59Z` / `00:00Z`) the Bangkok day does not change. The process time zone plays no part. Correct.
- Invalid `now` (`new Date(NaN)`, or a non-Date): `bkkDayKey` throws, caught → `false`; `from` is still validated first, so a bad `from` throws `badDay` regardless. A `now` at the very edge of the Date range makes `toISOString()` throw `RangeError`, also caught → `false`. A `now` in year ≥ 10000 yields a nonsense limit that no real day satisfies → `false`. In production `now` is `new Date()`.

## Q2 — Can an `HrLeave` be created without passing this line?

No path found in `src/`.

- `hrLeave.create` occurs three times, all in `src/lib/modules/hr/service.ts`: `:495` is the live one, inside `requestLeave`, after `planLeaveRequest` (`:488`) in the same `try`; `:558` and `:587` are inside the block comment `:554–633` (old code kept verbatim), not executable.
- No `createMany`, `upsert`, nested `leaves: { create }`, or raw SQL insert/update on `HrLeave` anywhere in `src/`.
- `planLeaveRequest` has one caller: `requestLeave` (`service.ts:488`).
- `requestLeave` has three callers, all going through that line: `requestLeaveAction` (`actions.ts:466`), `selfRequestLeave` (`self.ts:575`, reached from `selfRequestLeaveAction`), REST `leavesCreate` (`api/ops/leave.ts:147`). No AI tool, LINE, kiosk, automation or import path calls it.
- No edit path changes dates: every `hrLeave.updateMany` in `src/` (`approval-effects.ts:224`, `lifecycle.ts:521`, `leave.ts:551/557/562/567`, `service.ts:728/738/745/847`) writes only `status`, `decidedById` and/or `days`. `fromDate` / `toDate` are never updated.
- Approval of a stored row (`decideLeave`, `applyLeaveDecision`, `decideLeaveAs`, the approval-engine effect) does not call `planLeaveRequest`: a row stored before this change with a far start day can still be approved. The brief lists this as a known follow-up, not built.
- `myLeavePreview` does not apply the cap (also a listed follow-up): it can show a day count for a day the submit will refuse.
- The cap is read before the transaction, not under the employee lock; a request planned at 23:59:59 Bangkok and written just after midnight is judged by the earlier day, which is the stricter one. No gap.
- Outside `src/`: `scripts/qc-*.mts` suites insert `HrLeave` rows directly (test fixtures only).

## Q3 — Position and which refusal an ordinary user gets

Order now: bad day → `leaveRange` / `leaveTooLong` → employee → `policyNf` → `attachOff` → `halfAndHours` → `halfNotAllowed` → `hoursNotAllowed` → `halfDayRange` → `hoursBad` → **cap** → `crossYear` → `outOfEmployment` → `noStart` / `notEligible` → (in the transaction) overlap, balance.

With a start day inside the cap nothing changes for any mistake. Differences exist only when the start day is past the cap:

| Mistake (start past the cap) | Before | Now |
|---|---|---|
| To-date before from-date | `leaveRange` | `leaveRange` (same) |
| Half-day over two days | `halfDayRange` | `halfDayRange` (same) |
| Unknown / inactive leave type | `policyNf` | `policyNf` (same) |
| Crosses a leave year (e.g. 2569-12-31 → 2570-01-01) | `crossYear` | `badDay` |
| Outside employment (employee has an end / contract-end day) | `outOfEmployment` | `badDay` |
| Service-age refusals | `noStart` / `notEligible` | `badDay` |
| Overlap / not enough balance (in the transaction) | overlap / balance text | `badDay` |
| None of the above | **accepted** | `badDay` (the purpose) |

A leave whose start is inside the cap and whose end is past it is accepted, as the ruling says (start day only).

## Q4 — How the refusal surfaces

`requestLeave` catches the `TimeRuleError` (`service.ts:549–552`: `leaveRefusalText` covers `TimeRuleError`) and rethrows `HrLeaveRequestError("วันที่ไม่ถูกต้อง")` — the same route as `leaveRange` and `halfDayRange`.

- `requestLeaveAction` (`actions.ts:479–481`): returns `{ ok: false, code: "badDay", reason: "วันที่ไม่ถูกต้อง" }`. `hr.leave.requestMsg.badDay` exists in `src/messages/th/common.json` with exactly that text and in `src/messages/en/common.json` ("The date is not valid"); no other key in `requestMsg` has the same text, so the code is unambiguous.
- Self-service `selfRequestLeave` (`self.ts:587–590`): `no("วันที่ไม่ถูกต้อง")` — the ordinary refusal shape, not `failed(e)`.
- REST `POST` leaves (`api/ops/leave.ts:161–164` → `leaveRefusalHttp`, `http-errors.ts:34–37`): **HTTP 422**, code `unprocessable`, `message_th` «วันที่ไม่ถูกต้อง», `message_en` "The HR system refused this leave request. See message_th.", flagged `nothingWritten` (the idempotency key is released). Same as the other date refusals. Not a 500 on any path. (See F3 for the 404 a branch-scoped key can get earlier.)

## Q5 — Anything else

- `src` diff is exactly: one import line + the function and its constant in `leave-rules.ts`; one import line + one comment + one statement in `leave.ts`. No signature changed, no other rule touched, no wording added. The commit also adds `ledger/wo-notes/hr-LEAVE-CAP-build.md` (outside `src`, not reviewed).
- `leaveStartAllowed` is used once in `src` (`leave.ts:176`) and by `scripts/qc-hr-leave-cap.mts`. `LEAVE_START_MAX_YEARS` is module-private.
- No dead code introduced beyond the notes in F5.
