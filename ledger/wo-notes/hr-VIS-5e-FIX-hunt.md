# VIS-5e FIX — hunter report (lane D + fix round 2) · 3 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · head 510772677 · lane DB ep-nameless-sea (through `iso.sh` → `qc-hr.sh` → `with-gate-lock.sh`).
Method: the real server actions called in-process inside a Next request scope (session cookie of a fixture user), rows read back with Prisma before/after every call.
"Old" = copies of the three action files at 89e1e790d (`scratchpad/hunt-v5e/base/*.ts`, relative imports rewritten to `@/lib/modules/hr/…`), run against the head services — `git diff 89e1e790d 510772677 -- src/lib/modules/hr` touches only the three action files and UI files, so the services are the same on both sides.
Nothing committed, no product / oracle / seed / walker file edited, no build, no server, no `.env*` read by me.

Scripts (all untracked, `// @ts-nocheck`): `scratchpad/hunt-v5e/{lib,h1-leave,h2-payroll,h3-extra,h4-loan}.mts` · logs `scratchpad/hunt-v5e/log/{h1-A,h1-BCD,h2,h2-P2,h3,h4}.log`.
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scratchpad/hunt-v5e/<file>.mts [sections]`.

**Verdict: no BLOCKER. No answer/state disagreement, no race with two winners, nobody gained access against 89e1e790d, no cross-tenant or cross-system write, money invariants around reverse hold. 2 SHOULD-FIX (both behave the same at 89e1e790d — not regressions), 7 NOTE.**

---

## 1. Findings

### F1 · SHOULD-FIX · `requestLeaveAction` still ends in a 500 for a branch manager who only uses the page (ruling F2-3 "never a 500 for an ordinary user")
- Repro: `h4-loan.mts`. Manager with `unitAccess [U1]`; employee whose home branch is U2, on loan to U1 from today−20 to today+20 (`HrEmployeeUnit`).
  The page's own picker call — `listEmployees(ctx, 200, hrScopeOf(viewer))` (`ui.tsx:248`, filter `unitWhere` = home branch OR on loan **today**) — returns that employee: `picker … : onLoan, home`.
  The action checks the branch **on the first leave day** (`hrTarget(…, fromDate)`, `actions.ts:433`) and `HrBranchError` is not caught there, nor in `requestLeaveFromPage` (`hr/leave/page.tsx:16`).
- Observed (head = 89e1e790d, same bytes):

  | employee picked · first leave day | answer | rows |
  |---|---|---|
  | on loan · inside the loan (today+10) | `{ok:true}` | 1 leave |
  | on loan · after the loan ends (today+40) | **THROW `HrBranchError`** «พนักงานคนนี้อยู่สาขาอื่น — คุณจัดการได้เฉพาะสาขาของคุณ» | 0 |
  | on loan · before the loan began (today−30) | **THROW `HrBranchError`** | 0 |
  | other branch, not in the picker | THROW `HrBranchError` | 0 |
  | no such employee | `{ok:false, code:"employeeNotFound", …}` | 0 |
- Expected: a returned refusal shown through the `?lmsg=` flash, like every other refusal of this action. Nothing is written, so it is a display fault only.
- Also visible in `h1-leave.mts A` (`mgrU1 behalfU2`). Side effect of the same lines: for a branch-limited manager "exists in another branch" (throw) and "does not exist" (returned sentence) differ — an existence signal inside one tenant, unchanged since 89e1e790d.
- The round-2 ruling says non-`HrLeaveRequestError` faults "may still throw" and oracle F2-L6 accepts the throw as a control — but this one is reachable from the form with no crafted request, so the controller should rule on it.

### F2 · SHOULD-FIX (pre-existing, service level) · a leave in Buddhist-era year is accepted and, for the owner, auto-approved
- Repro: `h1-leave.mts C` — `fromDate = toDate = "2569-03-03"` (also `2574-03-03..04`, `2099-01-05`).
- Observed: staff with `hr.leave.request` → `{ok:true}`, row `2569-03-03..2569-03-03 PENDING days=1` + approval request + `hr.leave.submitted`; manager on behalf → same; **owner → `2569-03-03 APPROVED` + USE row in the leave ledger for leave year 2569** + audit `hr.leave.owner_auto`.
  Lower bound exists (`0001-01-01` → `badDay`, `1999` → `outOfEmployment`), upper bound does not (only `9999-12-31` → `leaveTooLong`).
- Expected: a date 500+ years ahead refused (`badDay` or a window). Today it depends entirely on the browser field sending C.E.; any value that arrives as B.E. becomes a live leave / quota use. Same at 89e1e790d (`planLeaveRequest` untouched this round). Did not check what `HrDateField` submits in each locale (visual reviewer's ground).

### N1 · NOTE · `{ok:true}` with nothing written when a date or the system id is missing
`h1-leave.mts C`: `from empty`, `to empty`, `empty form`, `only systemId` → `{ok:true}`, 0 rows; the page then redirects to the leave page with no message. Deliberate ("ฟอร์มไม่ครบ = ไม่ทำอะไรตามเดิม", oracle F2-L6 pins RET). The fields are `required` in the form, so a normal browser should not reach it — but it is the one place where the answer says success and no leave exists.

### N2 · NOTE · new pre-session redirect built from an unvalidated `systemId` (`payroll-opening-actions.ts:82,86`)
`h2-payroll.mts O` (O3): `saveOpeningYtdOneAction(123, fd{systemId:"x/../../../../evil"})` **with no session** → `REDIRECT /app/sys/x/../../../../evil/hr/payroll?yty=2025&ymsg=NO#hr-ytd-card`; `"//evil.example"`, `"x?y=1#z"`, a CR/LF value and a 3 000-character value are copied in the same way. With a well-formed bound id the same caller gets `/login`.
No row, no data, target always starts with `/app/sys/` (same origin), and the only person redirected is the caller — hence NOTE. One-line hardening: test `ID_RE` on `systemId` there (as `one()` does) or let `one()` do the refusal after `requireTenant`. Header behaviour of the CR/LF case not tested (no server allowed).

### N3 · NOTE · NUL byte in any id / text field = 500, nothing written
`reason`, `employeeId`, `systemId` (request) · `leaveId`, `systemId` (cancel) · `runId`, `systemId` (reverse) containing `\u0000` → `DriverAdapterError: invalid byte sequence for encoding "UTF8": 0x00` (7 cases, rows unchanged every time). `reason` with NUL on a real reverse → clean `{ok:false, code:"TX_FAILED"}`, run still APPROVED, JV untouched. Needs a crafted request.

### N4 · NOTE · a non-FormData argument = `TypeError` 500, nothing written
`requestLeaveAction` / `cancelLeaveAction` / `reverseRunAction` / both opening actions called with `null · undefined · "x" · {not:"x"} · []` → `TypeError … reading 'get'` (27 calls, 0 rows). Same class as the known debt; no object reaches a query, because every id of the changed actions is read with `String(formData.get())` or `typeof`-checked (bound id).

### N5 · NOTE · unbounded free text is stored
Leave `reason` of 200 000 characters → stored (`reasonLen=200000`). Reverse `reason` of 100 000 characters → `{ok:true}`, run note 100 016 characters (and the JV memo). A 100 000-character `runId` → refusal `NOT_FOUND` plus an audit row `hr.payroll.reverse.refused` whose `targetId` is those 100 000 characters. All need the viewer's own keys; all the same at 89e1e790d.

### N6 · NOTE · lenient parsing (harmless)
`fromDate "2031-03-03T00:00:00Z"` and `"2031-03-03\u0000"` are accepted as 2031-03-03 · unknown `halfDay` = full day · unknown `type` = PERSONAL · duplicate form fields = first value · back-dated leave (2021, inside employment) accepted as PENDING. Opening: `rev_ = 0 / -1` = "no row seen"; `zero` trusts the client field `start_<id>` for the as-of day when it is a real day ≤ today in the tax year (`2025-12-31` → zero row as of 31 Dec) — a viewer with the keys can save the same through the normal fields.

### N7 · NOTE · design facts worth knowing (unchanged since 89e1e790d)
- A manager / `hr.leave.decide` holder who files a leave **on behalf of the owner's employee row** gets it APPROVED at once (owner auto-approval follows the row, not the person pressing): `h1-A.log` "APPROVED straight from a request: owner filedBy=mgr / mgrU1 / decider". No non-owner row ever came out APPROVED.
- A payroll viewer with read + approve + reverse but **without** `hr.payroll.pay` can reverse a run (`h2-P2.log` P2, invariants hold); a viewer with reverse + pay but without `hr.payroll.read` cannot. Opening balances need read + pay, all branches (a viewer without the reverse key may save them).
- Guard refusals of `reverseRunAction` still throw (`ForbiddenError: ไม่มีสิทธิ์: hr.payroll.reverse` — the key name is in the message; `HrBranchError` for a branch-limited payroll viewer), as the brief says they should.

---

## 2. Attacks that held (counts = real calls)

**Who may — differential against 89e1e790d**
| action | calls | result |
|---|---|---|
| `requestLeaveAction` | 12 viewers × 10 targets = 120 old/new pairs | same writes, same refusal class on both sides; the only new-side throw is F1 (same throw at base) · no answer carries a unit id, name, tag, leave reason or foreign system id |
| `cancelLeaveAction` | 12 × 10 = 120 pairs on twin leaves | final rows identical old/new · answer = state every time · only the party cancelled (requester, filer, owner of an auto-approved leave, the other tenant's own employee in their own tenant) |
| `reverseRunAction` | 14 viewers × 7 targets − 4 own-run cells = 94 pairs | same guard outcome, nothing changed, same audit rows |
| `save/zeroOpeningYtdOneAction` | 14 × 8 × 2 = 224 pairs (bound id vs the old `name=one/zero` button) | redirect and rows byte-identical in all 224 (10 were flagged by my own wrong expectation: read + pay without the reverse key is a legitimate viewer) |

Viewers: owner · payroll (all keys) · payroll without reverse / without pay / read only / reverse+pay without read · branch-limited payroll · manager · branch-limited manager · staff with and without `hr.leave.request` (linked) · staff with the key but no employee row · `hr.leave.decide` holder · `hr.employee.create` holder · plain member · the employee themself · owner and staff of another tenant · no session.

**Refusal bytes for non-viewers** — one answer whatever the target (existing · other branch · other HR system · other tenant · not existing): request 4 viewers × 7 targets (`noPermission`), cancel 11 viewers × 6–10 targets (`notFound`), reverse 11 viewers × 6–7 targets, opening 12 viewers × 16 targets (`ymsg=NO` / `/app` / `/login`).

**Cross-tenant / cross-system** — own leave + `systemId` of another HR system / another tenant's system / junk / 5 000 chars / `__proto__` → `notFound`, leave still PENDING (5) · other tenant's owner and staff on our leave id with either system id → `notFound`, leave unchanged (4) · self-service request with a foreign `systemId` lands in the caller's own system (3) · reverse with `systemId`/`runId` crossed between S, S2, the ACCOUNT system and the other tenant → `NOT_FOUND`, both foreign runs still APPROVED and their JV untouched at the end · opening: bound id of another system / tenant → `NO`, other tenant's system → `/app` · the five direct-argument actions of ticket TENANT-V2 called by another tenant's owner with `systemId = {not:"x"} · {in:[…]} · {contains:""} · [S] · S` → victim tenant unchanged (30 calls; the array form throws `PrismaClientValidationError`). **Neither known item could be turned into a cross-tenant effect.**

**Hostile input** — request: 61 of 64 cases answered without a throw and with answer = state (the 3 others = N3) — malformed, reversed, cross-year, 400-day, month 13, 30 Feb, `0001`, `9999`, `+275760` dates · half-day + hours → `halfAndHours` · hours `0 / 7.5 / 100 / -1 / abc / 1e2 / NaN / Infinity / 0.1 / 24 / 0x10` → `hoursBad` · policy of another system / tenant → `policyNf` · `File` values · 5 000-character ids. Cancel: 10 of 12 (2 = N3). Reverse: 16 of 18 ids (2 = N3) + 2 hostile reasons. Opening: 76 calls with a hostile bound id (19 values — numbers, null, objects, object with `toString`, arrays, booleans, padded / NUL / 100 000-char strings — × save/zero × owner/no session) → redirect, 0 rows · 31 hostile values (amounts above int32, negative, `1e5`, Thai digits, `1.999`, month 13, as-of in another year / B.E. / future / before start date, tax year `2569 / 0000 / 9999 / abc`) → fixed code, answer = rows.

**The bound id cannot be redirected** (18 cases) — form fields + `one` + `zero` + `employeeId` name A while the bound id is B → only B is ever written; payroll officer bound to their own row → `OWN`, 0 rows; branch-limited payroll on a U1 and on a U2 employee → `NO`; branch manager, read-only payroll, payroll without pay key → `NO`.

**Races** (exactly one winner, clean refusal for the loser, no throw, no timeout)
| race | rounds | result |
|---|---|---|
| cancel × cancel (chain leave) | 6 | 1 `{ok:true}` + 1 `closedCancelled` · leave + request CANCELLED · 1 audit |
| cancel × direct approve / reject | 8 + 16 (decision with 0–160 ms head start) | cancel won 11, decision won 13 · winner's rows only: CANCELLED ⇒ no ledger row, no `hr.leave.decided`; APPROVED ⇒ exactly one `USE`, one event, one decide audit; loser = `decided` / `closedRejected` / (decide) «สถานะใบลาเปลี่ยนไปแล้ว» |
| cancel × approval-chain decision | 6 | cancel won 1, chain won 5 · request and leave never disagree (request decided ⇒ cancel answers `decided`, leave waits for the effect) |
| identical requests: self × 2 | 4 | 1 leave, 1 request, 1 event; loser `overlap` |
| self + manager on behalf | 4 | same |
| 12 at once (6 self + 6 manager) | 1 | 1 leave, 11 × `overlap`, 670 ms |
| 3 partly overlapping ranges at once | 1 | stored leaves never overlap; answers = rows |
| owner auto-approved leave, cancel × 2 | 1 | one `ADJUST:+1` against one `USE:-1`, one CANCELLED event |
| cancel × re-request of the same day | 3 | at most one live leave |
| reverse × 2 / × 6 (PAID) / × 3 | 3 | 1 `{ok:true}`, others `ALREADY_REVERSED` · 1 reversal JV, 1 event, 1 audit, losers logged as refused |
| opening save × zero, no row yet | 4 | 1 row rev 1, loser `REV_CHANGED`, 1 audit |
| save × zero on rev 1 | 2 | rev 1 superseded + exactly one rev 2 |
| 6 saves with different amounts | 1 | 1 row |
| 3 employees × (save + zero) at once | 1 | 1 row each, no deadlock |

**Money and status around reverse** (`h2-P2.log`) — 4 successful reversals (old owner, new owner, new payroll on a PAID run, new payroll without pay key) + 3 race winners: status REVERSED, `reversedById` = caller, the 14 total/identity columns and every item row identical before/after, original JV 9 262 500 = 9 262 500, exactly one reversal entry with Dr/Cr swapped, every journal entry of the tenant balanced at the end (23 entries, 0 unbalanced) · a REVERSED run is frozen: reverse again, recompute draft, approve, mark paid, delete draft and the four engine-2 actions all refuse, run + items + JV byte-identical · PAID run with a later APPROVED and with a later PAID run → `LATER_RUN`, nothing changed but one refused-audit row; control without the later run → reversed · DRAFT → `NO_JV` · audit and event payloads carry ids, period, codes only.

**No self-decision** — nothing in the changed actions decides; a requester cannot cancel a leave the chain already decided (`decided`), nor a rejected one (`closedRejected`); no non-owner leave came out APPROVED from a request.

---

## 3. Residue

Each script creates its own tenants `qc-hr-hunt5e{1,2,3,4}-<tag>` (+ `-b`) and users `<slug>-<key>@qc.invalid`, and removes them in `finally` (shared `cleanupFx` + a sweep of every table with a `tenantId` column for those tenant ids only).

| run | before (tenants / users by tag) | rows held before cleanup | after |
|---|---|---|---|
| h1 A | 0 / 0 | 8 employees, 122 events, 12 audit, 11 memberships … | tenants 0 · users 0 · sessions 0 · rows with our tenantId `{}` |
| h1 B C D | 0 / 0 | 18 leaves, 17 requests, 106 events, 31 audit … | 0 · 0 · 0 · `{}` |
| h2 (full) | 0 / 0 | 13 runs, 35 items, 24 JV entries, 117 lines, 135 audit … | 0 · 0 · 0 · `{}` |
| h2 P (rerun) | 0 / 0 | 12 runs, 23 JV entries … | 0 · 0 · 0 · `{}` |
| h3 | 0 / 0 | 18 leaves, 11 ledger rows, 30 events … | 0 · 0 · 0 · `{}` |
| h4 | 0 / 0 | 3 employees, 2 units … | 0 · 0 · 0 · `{}` |

Every log ends with `RESIDUE none` and `RESIDUE-PROOF tenants(tag …*)=0 users(email …*)=0 sessions=0 rows-with-our-tenantId={} list=none`. `git status` in the tree: only `?? scratchpad/`. No process left running.

Harness notes for whoever re-reads the logs: the first `h1 A` run failed as a harness (AsyncLocalStorage not set before `next/*` loaded) and was discarded — the scripts now stop if a control request is not really written. `h2.log` section P contains four red lines that are my expectation errors, not product faults (a viewer with the reverse key reversing the shared run; the other tenant's owner reversing their own run); section P was re-run clean as `h2-P2.log`. Section O of `h2.log` flags `payNoRev` ten times for the same reason.

---

## 4. Not tried

- Anything over HTTP: no server allowed, so the action transport, origin check, body-size limit, the response for the CR/LF redirect (N2) and the real 500 page are untested. The three page wrappers (`requestLeaveFromPage`, `cancelLeaveFromApprovals`, `reverseFromList`) were read, not pressed.
- Reverse with bound adjustments, carry-forward or refunds (`CARRY_BOUND`, `REFUND_BOUND`), runs posted in two steps (H3.7 book), engine-2 runs through `reverseRunAction`, a failing JV reversal, a failure between commit and the audit write. Runs here were engine 1, three employees, no adjustments.
- The approval effect after a chain decision (outbox consumer) — only the state right after the decision.
- More than 12 concurrent callers; long soak; lock behaviour under a held advisory lock (no forced interleaving, timing only).
- Leave attachments, sick-leave split, leave in a paid payroll month (`paid` refusal), days-off / holiday recount, half-day and hourly **success** rows.
- What `HrDateField` really submits per locale (relevant to F2).
- The API / AI routes to the same services (`api/ops/leave`, proposals). QC4 main database (lane DB only).
- Cross-system effects of the TENANT-V2 items inside one tenant (known, separate ticket) — only the cross-tenant question was tested.
