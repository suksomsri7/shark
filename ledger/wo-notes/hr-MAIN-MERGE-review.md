# MAIN-MERGE — independent code review (7 Dec 2026)

Tree `/root/projects/shark-hr-l4`, branch `wip/hr-main-merge`, head 8d1bf7f77. Merge e0de81e77 (parents 222b68013 = V2, 58c828d82 = main), follow-ups 402af4a79, 5670d30d7.
Read-only review by code reading and `git show` / `git diff` only. Nothing run against a database, no tsx/tsc/build, no `.env*` read. Reviewer did not write the merge and did not use the builder's tables.

## Verdict: ACCEPT WITH FOLLOW-UPS

No guard of production was lost or weakened. No cross-shop reach found. No rightful caller found broken. One migration statement can fail on the production path if a specific kind of residue row exists (S1) — needs either a one-line SQL change or a hard pre-check before the production deploy.

## Findings

### S1 — SHOULD-FIX · `prisma/migrations/20261202000000_hr_payroll_run_live_unique/migration.sql:17` creates a GLOBAL partial unique on the production path
On a database that has main's chain (production), line 14 drops main's tenant-scoped full unique and line 17 then creates `("systemId","periodKey") WHERE status <> 'REVERSED'` — without `tenantId`.
Concrete input that fails: two non-REVERSED `HrPayrollRun` rows with the same `(systemId, periodKey)` in different tenants (a residue run of shop B on shop A's system for a period in which A has its own run). Main's hotfix index allows that pair; before the hotfix the old global unique forbade it, so it can only have appeared in the window between the hotfix migration and the hotfix code, or after a rollback. If it exists, `CREATE UNIQUE INDEX` fails, the migration is marked failed and the deploy stops (columns are rolled back with it — one transaction).
The hotfix's own review already asked for this (F4, second bullet).
Smallest fix (either one):
- change line 17 to `ON "HrPayrollRun"("tenantId", "systemId", "periodKey") WHERE "status" <> 'REVERSED'` (same index name; 20270112 replaces it with the properly named one two steps later; no migration between them relies on the global form); or
- keep the SQL and make this query a hard stop before the production deploy and in rehearsal R2:
  `SELECT "systemId","periodKey",count(*) FROM "HrPayrollRun" WHERE status <> 'REVERSED' GROUP BY 1,2 HAVING count(*) > 1;` (must return 0 rows).
Databases that already applied 20261202 are not affected by either choice.

### N1 — NOTE · `kioskClockAction` answers two different texts for "no such system"
`actions.ts:382` (non-string `systemId`) returns «ไม่พบพนักงาน»; `actions.ts:391` (string id that is foreign / unknown / non-HR) returns «PIN ไม่ถูกต้อง». The `typeof` line also sits before the `canRunKiosk` gate (:384), so a non-kiosk account sending a non-string gets «ไม่พบพนักงาน» instead of the kiosk refusal. Tells the caller only what it sent itself. To make the action speak with one voice: return `PIN_TEXT.wrong` at :382. Not required by the rulings (main's text was kept).

### N2 — NOTE · kiosk: attempts on a foreign system no longer count on the PIN buckets
Before the merge V2 counted them (the verifier ran with the foreign system and failed). Now they stop at the guard. See "Kiosk ruling" below: nothing is learned across shops and the limit for a real employee cannot be bypassed.

### N3 — NOTE · stale index name in comments
`prisma/schema/payroll.prisma:135` and `src/lib/modules/hr/payroll.ts:52` still name `HrPayrollRun_systemId_periodKey_live_key`; the final index is `HrPayrollRun_tenantId_systemId_periodKey_live_key`. Comment only (V2 text, not from the merge).

### N4 — NOTE · calendar agenda shows pay days to every payroll viewer of the shop
`src/lib/modules/calendar/agenda.ts:507-533` and `:339,376-386` gate on `canViewPayroll(membership)` only (no branch scope, no `hrPageAccessOf`). Output: period, pay date, status "approved / paid", link to the payroll page; no amounts, no names. V2 treats a run as belonging to the whole HR system, so a branch-limited payroll viewer already sees the run list. No V2 privacy rule bypassed; recorded for the HR owner.

### N5 — NOTE · `requestLeaveAction` self path now depends on the form's system
`actions.ts:442`. Before the merge a plain employee's form system was ignored (replaced by the system of the employee row). Now a foreign / unknown / non-HR form system is refused with `employeeNotFound` (rulings Q2, R1). Only UI caller: `ui.tsx:343-344` under `app/sys/[id]/hr/leave/page.tsx`, which posts the system the page already resolved as the shop's own HR system. A shop with two HR systems: an employee linked to S2 filing from S1's page still passes (S1 is owned) and the leave lands on S2 as before.

### N6 — NOTE · "ของฉัน" is a web-menu item only
`layout.tsx:357` keeps it in front of `navSystems(...)`; main's mobile list (`/api/mobile/secretary/systems`, built from `navSystems`) does not contain it. Nothing lost in the merge — it was never in a shared registry.

## 1. Guard table (own reading: main 58c828d82 · V2 222b68013 · working tree)

Merged file vs V2: `actions.ts` +16 lines, `payroll-actions.ts` +1 line, no line removed or changed (`git diff 222b68013 HEAD`). So every V2 guard is byte-for-byte where it was; the port only adds.
"Before guard" = everything between `requireTenant()` and the guard. In all rows it is synchronous only (permission evaluation, form parsing, validation returns); no database read, write, lock, limiter or helper that reads the database.

| # | action (line of guard) | main passes | merged passes | typeof first | refusal for foreign = unknown = non-HR | result |
|---|---|---|---|---|---|---|
| 1 | createEmployeeAction :110 | system | system | – | `return` | same as main (V2 guard) |
| 2 | clockAction :149 | system + employee | system + employee | – | `{ok:false, reason:"ไม่พบพนักงาน"}` (R2) | ported |
| 3 | updateEmployeeAction :180 | system | system | – | `return` | V2 guard |
| 4 | removeEmployeeAction :199 | system | system | – | throws `HrBranchError(LIFE_TEXT.noAccess)` (V2 shape, unchanged by merge) | V2 guard |
| 5 | restoreEmployeeAction :228 | system | system | – | `return` | V2 guard |
| 6 | saveEmployeeProfileAction :260 | system + employee | system + employee | :257 yes | `{status:"error","ไม่พบพนักงาน"}` | ported |
| 7 | addEmployeeDocAction :310 | system + employee | system + employee | – | `return` | ported |
| 8 | removeEmployeeDocAction :331 | system | system | – | `return` | ported |
| 9 | setPinAction :348 | system + employee | system + employee | :345 yes | `{status:"error","ไม่พบพนักงาน"}`; before `checkRateLimitDb` (:358) | ported |
| 10 | kioskClockAction :391 | system + employee | **system only (R3)** | :382 yes | `{status:"error", PIN_TEXT.wrong}`; before `kioskClock` (verifier + both buckets) | ported, ruled deviation |
| 11 | requestLeaveAction :442 | system + employee | **system; + employee only when filing on behalf (Q2/R1)** | – | `leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND)` → `{ok:false, code:"employeeNotFound", reason}` | ported, ruled deviation |
| 12 | decideLeaveAction :546 | system | system | – | `return` (R4) | ported |
| 13 | bulkDecideLeaveAction :583 | system | system | :573 yes | `{status:"error","ไม่พบระบบ"}` (R4) | ported |
| 14 | setWorkScheduleAction :614 | system + employee | system + employee | – | `return` | ported |
| 15 | setSalaryProfileAction :87 | system + employee | system + employee | – | `return` | V2 guard |
| 16 | createPayrollRunAction :137 | system | system | – | `{ok:false, "คำสั่งไม่ถูกต้อง"}` (inside `try`, nothing awaited before it) | V2 guard |
| 17 | approvePayrollRunAction :196 | system | system | – | `{ok:false, "รอบนี้ไม่ใช่ร่างแล้ว"}` | V2 guard |
| 18 | reverseRunAction :240 | system | system | – | `{ok:false, code:"NOT_FOUND", …}` | V2 guard |
| 19 | markPaidAction :259 | system | system | – | `return` | V2 guard |
| 20 | requestAdjustmentAction :308 | system | system | :300 yes | `{status:"error","ไม่พบพนักงาน"}` | V2 guard + ported typeof |
| 21 | decideAdjustmentAction :362 | system | system | – | `{ok:false,"ไม่พบรายการ"}` | V2 guard |
| 22 | cancelAdjustmentAction :402 | system | system | – | `{ok:false,"ไม่พบรายการ"}` | V2 guard |

Counts: 22 of 22 main-guarded actions have exactly one `hrTargetOwned`; 5 of 5 direct-argument actions have the `typeof` line as the first statement after `requireTenant()`; id lists equal main's in 20, differ in 2 (both ruled). Mismatch: 0.
Indistinguishability: one resolver call, one return statement per action, so another shop's system, an unknown id and a non-HR system take the same path and give the same bytes in all 22.

Actions main does not guard but V2 has — each still has its single V2 guard, unchanged by the merge:
`actions.ts`: attachLeaveFileAction :503, leaveAttachmentLinkAction :512, cancelLeaveAction :525 (one guard — the hotfix's was not added a second time).
`payroll-actions.ts`: deleteDraftRunAction :436, recomputeDraftRunAction :456, moveStrandedAdjustmentAction :478, createPayrollRunV2Action :518, recomputeRunV2Action :533, approveRunV2Action :551, payRunV2Action :567, reverseRunV2Action :582, confirmBranchHoursAction :592, setPayrollEngineAction :602, setAdjustmentConsentAction :613, setPayrollBookAction :627, setPayrollPayAccountAction :639, setPayrollPostingAction :651, giveBackClaimAction :664.
Total exported actions in the two files: 17 + 23 = 40, each with exactly one guard (scripted count over the working tree, then read).

## 2. Kiosk ruling (R3)
Path: `actions.ts:391` → `clock.ts:329 kioskClock` → `pin.ts:428 verifyPinOfEmployee`.
Buckets: per name `hr-verifypin:<tenantId>:kiosk:<userId>:<employeeId>` (10 wrong / 10 min; no system id in the key) and per shop `hr-kiosk-shop:<tenantId>:<systemId>` (60 wrong / 60 s). `tenantId` and `userId` come from the session.
- Learn anything: the only observable difference is "never locks" (system not an HR system of the caller's shop) against "locks after 10" (caller's own HR system). Foreign, unknown and non-HR are all "never locks" with the same text, so nothing about another shop is revealed; whether a system is the caller's own is not a secret to the caller.
- Bypass the limit for a real employee of the caller's shop: no. A PIN is compared only after the guard passes, i.e. with one of the caller's own HR systems; every such attempt counts on the per-name bucket, whose key does not contain the system, so switching between two own HR systems lands in the same bucket (the wrong system answers "not found" → counted as wrong). A foreign system never reaches the comparison, so it gives no guess.
- A forged employee id on the caller's own system still reaches the verifier, answers «PIN ไม่ถูกต้อง» and counts (pin.ts:457-470) — as ruled.
- Another shop can no longer fill these buckets: all keys carry the caller's own tenant id.

## 3. `hr-target.ts`
Blob d033fd775909d57ccf5e4874ae3069833b73ac21 at 58c828d82, at HEAD and in the working tree. Byte-identical.

## 4. Conflict files
- `scripts/crm-cron.mts:85-88`: both imports present once each (`hr/attendance-job`, `calendar/jobs`).
- `src/lib/ai/tools.ts:2772,2774`: `hrTools()` and `calendarTools()` each registered once; imports at :25 and :30; no tool name appears in both `tools-hr.ts` and `tools-calendar.ts`.
- `src/app/app/layout.tsx:356-369`: "ของฉัน" item (V2) followed by main's `navSystems(...)`; `navSystems` (`src/lib/core/nav-systems.ts:24-59`) yields the same three groups, keys, hrefs (incl. the chat-channels rule), icons and labels as V2's inline list; V2's HR children filter (`hrNavFilter`, :155) untouched; `hrLinkedSystem` still used at :67, :155, :357. No dead import found.
- `prisma/schema/payroll.prisma`: `HrSalaryProfile @@unique([tenantId, systemId, employeeId])` (same on both sides); `HrPayrollRun` has `@@index([systemId, periodKey])`, `@@index([tenantId, status])` and no `@@unique` — main's `@@unique([tenantId, systemId, periodKey])` is absent on purpose (a full unique would block a new run after a reversed one; the live partial unique exists only in SQL).

### Migration paths (read statement by statement; not run)
Target set on `HrSalaryProfile` / `HrPayrollRun` (besides primary keys): `HrSalaryProfile_tenantId_idx`, `HrSalaryProfile_tenantId_systemId_employeeId_key` (unique), `HrPayrollRun_tenantId_status_idx`, `HrPayrollRun_systemId_periodKey_idx`, `HrPayrollRun_tenantId_systemId_periodKey_live_key` (unique, `WHERE status <> 'REVERSED'`). This matches the schema.

(a) Database that already has the V2 chain — only main's folders are pending.
- 20261229: line 4 `CREATE … IF NOT EXISTS` no-op; line 6 `DROP … IF EXISTS` no-op; `DO` block: old run index absent → nothing.
- Result: target set, unchanged. Cannot fail.
- A V2 database that has 20261202 but not yet 20270112: 20261229 creates the profile key and drops the old one; 20270112:10 is now `IF NOT EXISTS` → no-op; :14-16 as in (c). Target set.
- Depends on `migrate deploy` accepting the two edited, already-applied files (inferred; the lane record in the brief reports no complaint).

(b) Production (main's chain, then the V2 folders, applied in name order).
- Start: profile tenant key; `HrPayrollRun_tenantId_systemId_periodKey_key` (full unique); no old keys.
- 20261202: adds two columns (plain `ADD COLUMN`; fine, they do not exist on main); :13 no-op; :14 drops the full tenant unique; **:17 creates the global live partial unique — S1, the one statement that can fail on real data**; :20 creates the plain index.
- 20261203 … 20270111: none touches these indexes (only a comment in 20261206).
- 20270112: :10-11 no-ops; :14 creates the tenant live key (cannot fail: narrower than the index from :17); :15 drops the global live key; :16 no-op.
- Result: target set.
- No table or column is touched by both a main-only folder and a V2-only folder (scripted over the 11 + 29 folders), so the unusual order (older-named V2 folders after main's) has no object clash.

(c) Empty database, whole chain in name order.
- 20260716150542: old profile key, old run key, two plain indexes.
- 20261202: columns; :13 drops old run key; :14 no-op; :17 global live key (empty table, cannot fail); :20 plain index.
- 20261228*: unrelated.
- 20261229: profile tenant key created, old profile key dropped; `DO` block: old run key absent → nothing.
- 20270112: :10 no-op (this is why it needed `IF NOT EXISTS`), :11 no-op; :14 tenant live key; :15 drops global live key; :16 no-op.
- Result: target set.

Missing IF [NOT] EXISTS that still matter: none on these three paths. `20261229:17 DROP INDEX` is inside the `IF EXISTS` test. `20261202:9-10,17,20` are plain statements; they run once per database and the objects cannot pre-exist on any of the three paths.

## 5. Auto-merged files (one line each)
- `src/lib/core/scope.ts`: main adds calendar / team-chat / support-stage model scopes, V2 adds HR models; disjoint entries — coherent.
- `src/lib/ai/plans.ts`, `proposals.ts`: main swaps the reject check to `canActOnApproval` and renames the sender label; V2's HR proposal kinds untouched — coherent.
- `src/lib/ai/skills.ts`: main adds the `calendar` skill next to V2's `hr` skill — coherent.
- `src/lib/ai/tool-access.ts`: main adds `memberOnly` and five calendar tools; V2's HR tool rules untouched — coherent.
- `src/lib/staff/service.ts`: main adds a best-effort calendar wake after restoring access; V2's lifecycle changes untouched — coherent.
- `src/lib/env.ts`: main changes the e-mail sender default, V2 adds two variables — coherent.
- `src/lib/modules/account/connections.ts`: main changes one label, V2 adds the payroll connection — coherent.
- `scripts/fitness.mts`: main raises the raw-prisma baseline to 52 and adds `calendar→hr` (and three more) edges; V2's HR rules untouched — coherent (not run by me).
Calendar reading HR: `agenda.ts:141`, `google.ts:480` call the facade `employeeOfUser(tenantId, userId)` only (own link). `agenda.ts:536-565` reads the caller's own leaves — type and status, no reason, nobody else's. `agenda.ts:379,509` read payroll runs behind `canViewPayroll` — no amounts shown (N4). No salary, no leave reason, no other person's row reaches the output.

## Verified by reading / inferred
Verified by reading: every row of the guard table in all three versions; additive-only diff of the two action files against V2; resolver blob identity; limiter keys and verifier flow; the four conflict resolutions; every statement of the three migration files plus the creating migration; calendar code that touches HR; the nine auto-merged diffs.
Inferred, not run: that `migrate deploy` ignores edited applied files and out-of-order names; that V2's pre-merge answer for an unknown system in `clockAction` was «ไม่พบพนักงาน» (read from the action's `catch`, `clock()` body not read line by line); typecheck / fitness results (builder's claim).

## Not reviewed
- The 22 other HR `"use server"` files (not touched by the merge).
- The Step B oracle scripts (`scripts/qc-hr-main-merge*`, edited judges).
- The other ~465 files main brought in, beyond the ones named above.
- Any live behaviour: no call, no database, no browser.
