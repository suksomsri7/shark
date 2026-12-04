# HR MAIN-MERGE — Step A build notes (merge builder, 4 Dec 2026)

Tree `/root/projects/shark-hr-l4` · branch `wip/hr-main-merge` (cut from session/hr 222b68013) · merged `origin/main` 58c828d82 (fetched, unchanged) · merge-base 4d6ef6ee7.
No DB command, no build, no server, no push, no `.env*` read. `scripts/qc-*` not edited. Commits `--no-verify`.
Since the rehearsal (73eb1f0cc): main gained 8 commits = the HF-TENANT hotfix (r1–r3, migration `20261229000000`, `hr-target.ts`, oracle + notes) and one mobile fix (`apps/mobile` 2 files). session/hr did not change `crm-cron.mts`, `layout.tsx`, `ai/tools.ts`, `payroll.prisma`, `scope.ts`, `fitness.mts`, `ai/*`, `staff/service.ts`, `env.ts`, `account/connections.ts` since 747095210 (`git diff 747095210 session/hr -- <file>` empty for each; only `src/messages/{th,en}/common.json` moved, which main does not touch).

## 1. Conflict table (6 files)
| file | hunks | chosen | why |
|---|---|---|---|
| `scripts/crm-cron.mts` | 1 | both: HR `hr/attendance-job` import first, then CAL `calendar/jobs` | two independent minute-job registrations appended at the same place. Result = be5c14518 (neither side changed the file since) = main + 2 HR lines |
| `src/lib/ai/tools.ts` | 1 | both: `...hrTools()` then `...calendarTools()` | disjoint tool names (`hr_*` / `calendar_*`). Result = be5c14518; vs ours +8/−5 (main's calendar import/tool group), nothing of session/hr lost |
| `src/app/app/layout.tsx` | 1 | main's `navSystems(...)` registry, with the HR H2.10 `me-hr` item spread in front (line byte-identical to V2's) | main moved the list into a registry shared with the mobile app; HR only prepends one item. `case "HR"` block, `hrNavFilter`, `hrLinkedSystem` = V2 unchanged. Result = be5c14518 |
| `prisma/schema/payroll.prisma` | 2 | ours (V2) both | hunk 1 `HrSalaryProfile`: both sides already have `@@unique([tenantId, systemId, employeeId])`; V2 only adds the PRIV-3 R10 comment line above it → same key, keep the comment. hunk 2 `HrPayrollRun`: main `@@unique([tenantId, systemId, periodKey])` (full) vs V2 `@@index([systemId, periodKey])` + H0.6 comment → V2: a full unique forbids a new run of a period after REVERSED; the live key is a partial unique declared only in SQL (20261202 → tenant-scoped in 20270112). The hotfix's own full index on prod is dropped by the item-4 edits (§3). File = session/hr byte for byte |
| `src/lib/modules/hr/payroll-actions.ts` | 9 | ours (V2) for every hunk + 1 ported line | V2 already guards all 8 hotfix-guarded actions (PRIV-3 R6/R11, V2 refusal shapes; `reverseRunAction` keeps its VIS-5e result). Only the hotfix r3 `typeof systemId` line of `requestAdjustmentAction` is missing in V2 → added (§2 P1) |
| `src/lib/modules/hr/actions.ts` | 12 | ours (V2) body for every action + hotfix guards/typeof ported (15 lines + 1 import member) | ruling Q1. V2 had guards on create/update/remove/restore (PRIV-3) and attach/link/cancel (TENANT-V2) only; the other ten hotfix-guarded actions get one guard each (§2). No second guard on `cancelLeaveAction` |
`src/lib/modules/hr/hr-target.ts`: add/add, byte-identical on both sides — no conflict.

Files whose merged text is not simply one side: the six above (crm-cron, tools, layout = both sides; actions, payroll-actions = V2 + marked ports; payroll.prisma = exactly ours) + the two migration files of §3 + every auto-merged file of §5.

## 2. Patch-hunk table — `hr-MAIN-MERGE-hf-resolution.patch`
Base for the patch = V2 files (`git checkout HEAD -- actions.ts payroll-actions.ts payroll.prisma`), then `git apply --reject`. Marker on every ported line: `// HR HF-TENANT ▸ merge port — … ◂` — the patch's "(NEEDS-CONTROLLER)" was removed (ruled), and the two lines the patch carried with the hotfix's own marker (`decideLeaveAction` guard, `requestAdjustmentAction` typeof — git had auto-merged them in the rehearsal) now carry the merge-port marker too, so that all 16 added lines are add-only and marked.
| # | action | status | final line (actions.ts unless noted) |
|---|---|---|---|
| A1 | `clockAction` guard | applied | :148 `if (!(await hrTargetOwned({…systemId }, { employeeId }))) return { ok: false, reason: "ข้อมูลไม่ครบ" };` |
| A2a | `saveEmployeeProfileAction` typeof | applied | :256 `if (typeof systemId !== "string" \|\| typeof employeeId !== "string") return { status: "error", message: "ไม่พบพนักงาน" };` |
| A2b | `saveEmployeeProfileAction` guard | applied | :259 `… { employeeId }))) return { status: "error", message: "ไม่พบพนักงาน" };` |
| A3 | `addEmployeeDocAction` guard | applied | :309 `… { employeeId }))) return;` |
| A4 | `removeEmployeeDocAction` guard | applied | :330 `…systemId }))) return;` |
| A5a | `setPinAction` typeof | applied | :344 (same text as A2a) |
| A5b | `setPinAction` guard | applied | :347 `… { employeeId }))) return { status: "error", message: "ไม่พบพนักงาน" };` (before the set-PIN bucket) |
| A6a | `kioskClockAction` typeof | applied | :381 `if (typeof systemId !== "string") return { status: "error", message: "ไม่พบพนักงาน" };` |
| A6b | `kioskClockAction` guard | applied | :390 `… { employeeId }))) return { status: "error", message: "ไม่พบพนักงาน" };` (after canRunKiosk + key + form checks, before PIN/limiter) |
| A7 | `requestLeaveAction` guard | **hand-ported** (context changed by VIS-5e; refusal shape per ruling) | :441 `if (!(await hrTargetOwned({…systemId }, posted ? { employeeId: posted } : {}))) return leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND);` + import member :30 `LEAVE_EMPLOYEE_NOT_FOUND,` (marked) |
| A8 | `decideLeaveAction` guard | applied, marker changed to merge port | :545 `…systemId }))) return;` |
| A9a | `bulkDecideLeaveAction` typeof | applied | :572 `if (typeof systemId !== "string") return { status: "error", message: "ไม่พบระบบ" };` |
| A9b | `bulkDecideLeaveAction` guard | applied | :582 `…systemId }))) return { status: "error", message: "ไม่พบระบบ" };` |
| A10 | `setWorkScheduleAction` guard | applied | :613 `… { employeeId }))) return;` |
| P1 | `requestAdjustmentAction` typeof (payroll-actions.ts) | applied, marker changed to merge port | payroll-actions.ts:300 `if (typeof systemId !== "string") return { status: "error", message: "ไม่พบพนักงาน" };` |
Dropped: none. Not added twice: `cancelLeaveAction`, `attachLeaveFileAction`, `leaveAttachmentLinkAction` (TENANT-V2 guards kept as they are).

### `requestLeaveAction` — today's answer for an unknown system (by reading; no live call — DB commands are forbidden in Step A)
- On-behalf path (caller has `hr.employee.create` ∨ `hr.leave.decide`, form carries `employeeId`): `hrTarget` → `employeeUnitsOf` reads through `tenantDb({tenant, posted system})` → no row → `{}` → key check passes → `requestLeave` → `HrLeaveRequestError(LEAVE_EMPLOYEE_NOT_FOUND)` → the action returns `leaveRefusalOf(...)` = `{ ok:false, code:"employeeNotFound", reason:"ไม่พบพนักงานคนนี้ในระบบพนักงานนี้ — กรุณารีเฟรชหน้าแล้วเลือกใหม่" }`. Not a throw. **The ported guard returns exactly this value** (`leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND)`), now before any other read.
- Self path (no `employeeId` read): today the form's `systemId` is only tested for emptiness and then replaced by the system of the caller's own employee row → today's answer for a foreign/unknown form system is `{ ok:true }` (leave written into the caller's own system) or the `noEmployee` refusal. Per ruling Q2 the ported guard now refuses this too, with the same `employeeNotFound` result (one guard, one refusal, same bytes for SA/U/SN). NEEDS-RULING R1 below (text for the self path).

## 3. Item-4 migration patch — applied exactly (`git apply`, no fuzz)
- `20261202000000_hr_payroll_run_live_unique/migration.sql`: sha256[:16] b93df1f99b39d1d8 → **afa054a84bc60e17**
- `20270112000000_hr_tenant_scoped_unique_keys/migration.sql`: 95fb5ad171abc2e3 → **d93dd4f6a52e73d9**
No other edit under `prisma/migrations` (the rest of the status there = 11 folders added by main).

Folders main adds (11) and their sort position:
`20261228000000_chat_conversation_hide` (sorts right before `20261228000000_hr_clock_v2` — same timestamp, name order) · after `…000002_hr_clock_purge_idx`: `20261228000100_secretary_attachments` · `…000200_secretary_bizprofile` · `…000300_calendar_a` · `…000400_calendar_b` · `…000500_calendar_q8` · `…000600_support_case_stage` · `…000700_calendar_c` · `…000800_lekaa_fab` · `…001000_team_chat` · `20261229000000_hr_hf_tenant_unique_keys` — all before `20261230000000_hr_judgement`. None of the ten non-HR folders mentions an `Hr*` table (grep). Fresh chain: 20261202 (V2) runs before 20261229 → the hotfix's `DO` block finds no old full index and skips; its `CREATE UNIQUE INDEX IF NOT EXISTS HrSalaryProfile_tenantId_systemId_employeeId_key` runs first → 20270112's `IF NOT EXISTS` (item 4) is what keeps the chain from failing. Read only — not executed.

## 4. Guard / typeof parity (scripted: `scratchpad/main-merge-parity.mjs`, `node scratchpad/main-merge-parity.mjs` → rc 0)
Rule checked per exported action: exactly one `hrTargetOwned` call, it is the first `await` after `const auth = await requireTenant();`, ids passed = main's, typeof line = first statement after the session = main's.
`guarded on origin/main: 22 · guarded in tree: 40 · typeof on origin/main: 5 · typeof in tree: 5 · mismatches: 0`
| file | action | main ids | main typeof | mine guards | first await | mine ids | mine typeof | mine refusal | marker |
|---|---|---|---|---|---|---|---|---|---|
| actions | createEmployeeAction | system | – | 1 | guard | system | – | `return;` | PRIV-3 |
| actions | clockAction | system+employeeId | – | 1 | guard | system+employeeId | – | `{ ok:false, reason:"ข้อมูลไม่ครบ" }` | merge port |
| actions | updateEmployeeAction | system | – | 1 | guard | system | – | `return;` | PRIV-3 |
| actions | removeEmployeeAction | system | – | 1 | guard | system | – | `throw new HrBranchError(LIFE_TEXT.noAccess)` | PRIV-3 |
| actions | restoreEmployeeAction | system | – | 1 | guard | system | – | `return;` | PRIV-3 |
| actions | saveEmployeeProfileAction | system+employeeId | systemId+employeeId | 1 | guard | same | same | `{ status:"error", message:"ไม่พบพนักงาน" }` | merge port |
| actions | addEmployeeDocAction | system+employeeId | – | 1 | guard | same | – | `return;` | merge port |
| actions | removeEmployeeDocAction | system | – | 1 | guard | system | – | `return;` | merge port |
| actions | setPinAction | system+employeeId | systemId+employeeId | 1 | guard | same | same | `{ status:"error", message:"ไม่พบพนักงาน" }` | merge port |
| actions | kioskClockAction | system+employeeId | systemId | 1 | guard | same | same | `{ status:"error", message:"ไม่พบพนักงาน" }` | merge port |
| actions | requestLeaveAction | system+employeeId | – | 1 | guard | system + (`posted ? { employeeId: posted } : {}`) — ruled Q2 | – | `leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND)` | merge port |
| actions | decideLeaveAction | system | – | 1 | guard | system | – | `return;` | merge port |
| actions | bulkDecideLeaveAction | system | systemId | 1 | guard | system | systemId | `{ status:"error", message:"ไม่พบระบบ" }` | merge port |
| actions | setWorkScheduleAction | system+employeeId | – | 1 | guard | same | – | `return;` | merge port |
| payroll | setSalaryProfileAction | system+employeeId | – | 1 | guard | same | – | `return;` | PRIV-3 |
| payroll | createPayrollRunAction | system | – | 1 | guard | system | – | `{ ok:false, reason: BAD_REQUEST_TH }` | PRIV-3 |
| payroll | approvePayrollRunAction | system | – | 1 | guard | system | – | `{ ok:false, reason: APPROVE_NOT_DRAFT_TH }` | PRIV-3 |
| payroll | reverseRunAction | system | – | 1 | guard | system | – | `{ ok:false, code:"NOT_FOUND", reason: RUN2_REVERSE_TEXT.NOT_FOUND }` | VIS-5e D |
| payroll | markPaidAction | system | – | 1 | guard | system | – | `return;` | PRIV-3 |
| payroll | requestAdjustmentAction | system | systemId | 1 | guard | system | systemId | `{ status:"error", message:"ไม่พบพนักงาน" }` | PRIV-3 (+ typeof = merge port) |
| payroll | decideAdjustmentAction | system | – | 1 | guard | system | – | `{ ok:false, reason:"ไม่พบรายการ" }` | PRIV-3 |
| payroll | cancelAdjustmentAction | system | – | 1 | guard | system | – | `{ ok:false, reason:"ไม่พบรายการ" }` | PRIV-3 |
V2-only actions (absent on main), each exactly one guard as first await: actions.ts `attachLeaveFileAction`, `leaveAttachmentLinkAction`, `cancelLeaveAction` (TENANT-V2); payroll-actions.ts `deleteDraftRunAction`, `recomputeDraftRunAction`, `moveStrandedAdjustmentAction`, `createPayrollRunV2Action`, `recomputeRunV2Action`, `approveRunV2Action`, `payRunV2Action`, `reverseRunV2Action`, `confirmBranchHoursAction`, `setPayrollEngineAction`, `setAdjustmentConsentAction`, `setPayrollBookAction`, `setPayrollPayAccountAction`, `setPayrollPostingAction`, `giveBackClaimAction` (PRIV-3).
Limits of the script: text-level (regex per exported function body); "first await" = first line with `await` after the session line, comments stripped; it does not prove what runs between the session and the guard is synchronous beyond "no `await`".

### Ported refusal vs what V2 answered before the merge for an unknown system / employee (by reading)
| action | V2 before the merge | ported guard returns | same? |
|---|---|---|---|
| clockAction | `{ ok:false, reason:"ไม่พบพนักงาน" }` (clock.ts:190 `ClockRefusedError` → action) | `{ ok:false, reason:"ข้อมูลไม่ครบ" }` (patch text) | **no** — R2 |
| saveEmployeeProfileAction | `{ status:"error", message:"ไม่พบพนักงาน" }` (service) | same | yes |
| addEmployeeDocAction / setWorkScheduleAction | service `{ ok:false }` ignored → void | `return;` | yes |
| removeEmployeeDocAction | `employeeIdOfDoc` null → `return;` | `return;` | yes |
| setPinAction | consumes one `hr-setpin` token, then the service answer for 0 rows | `"ไม่พบพนักงาน"`, bucket untouched | text not compared here (not verified); bucket no longer consumed |
| kioskClockAction | `kioskClock` → wrong-PIN text, counted on the limiter (H2.4 r2 R2: forged name = wrong PIN, counted) | `"ไม่พบพนักงาน"`, limiter untouched | **no** — R3 |
| requestLeaveAction | on-behalf: `employeeNotFound` result · self: form system ignored | `employeeNotFound` result | on-behalf yes · self: new refusal (Q2) — R1 |
| decideLeaveAction | `decideLeave` throws `HrLeaveDecisionError("ไม่พบใบลา หรืออยู่นอกร้านนี้")` | `return;` | **no** (hotfix shape; silent) — R4 |
| bulkDecideLeaveAction | `{ status:"done", done:0, failed:[…] }` | `{ status:"error", message:"ไม่พบระบบ" }` | **no** (hotfix shape; equals V2's own answer for an empty systemId) — R4 |

## 5. Auto-merged files changed on both sides — coherence (read: main's hunks as they sit in V2's file)
- `src/lib/core/scope.ts` — coherent: main adds `Cal*`, `Team*`, `SupportStageEvent` keys; V2 adds `Hr*` keys; disjoint keys in one object literal (duplicate keys would fail typecheck).
- `scripts/fitness.mts` — coherent: main raises F5 baseline 50→52 (calendar/fire.ts, brief.ts) and adds edges `calendar→crm/member/kanban/hr`; V2's HR checks (F2.1h etc.) untouched; fitness 54/54.
- `src/lib/ai/plans.ts` / `proposals.ts` — coherent: main swaps `canSeeConversationById` → `canActOnApproval` in `rejectPlan` / `rejectProposal` and renames two user texts (Shark → เลขา); V2's HR kinds (`hr/ai` dispatch, leave branch refusal) are in other hunks.
- `src/lib/ai/skills.ts` — coherent: main adds the `calendar` skill block; V2's `hr` skill edit is a different block.
- `src/lib/ai/tool-access.ts` — coherent: main adds `memberOnly` (rule type + 5 `calendar_*` rows + 2 verdict lines); V2 adds `hr_*` rows (`needsPerson`); the two verdict branches are independent, `memberOnly` is tested before `needsPerson`.
- `src/lib/staff/service.ts` — coherent: main adds a best-effort `wakeMemberCalendar` call in `restoreStaffAccess` (try/catch, after the membership update); V2's H4.4/H4.5 changes are elsewhere in the file.
- `src/lib/env.ts` — coherent: main changes the `EMAIL_FROM` default text; V2 adds 2 other keys.
- `src/lib/modules/account/connections.ts` — coherent: main changes one hint text; V2's 139 lines are elsewhere.
- `src/messages/**` — no file changed by both sides (main: `th/en pos.json` only; V2: `th/en common.json` only).
- Also both-sided, text only (Lekaa rename on main, one added line on V2): `docs/api/ACCOUNT-API.md`, `scripts/gen-account-api-docs.mts`, `src/app/developers/page.tsx`, `src/components/account-v2/ConnectionsPanel.tsx` — coherent.

## 6. Main's code that touches HR models / functions
- `src/lib/modules/calendar/agenda.ts:141-142` — `employeeOfUser(tenantId, userId)` via `@/lib/modules/hr` (facade export, V2 signature `{ employeeId, systemId, name } | null` unchanged; main uses `employeeId`, `systemId`).
- `src/lib/modules/calendar/agenda.ts:379` — `tenantDb({tenant, system}).hrPayrollRun.findMany` (`payDate`, `status notIn [DRAFT, REVERSED]`, select `totalSsoEmployeeSatang`) for the ภ.ง.ด.1 / ปกส. reminders.
- `src/lib/modules/calendar/agenda.ts:509` — `hrPayrollRun.findMany` (`status in [APPROVED, PAID]`, select `id, periodKey, payDate, status`), only for `canViewPayroll` members.
- `src/lib/modules/calendar/agenda.ts:538` — `hrLeave.findMany` of the caller's own employee row (`status in [PENDING, APPROVED]`, select `id, type, fromDate, toDate, status` — no reason).
- `src/lib/modules/calendar/google.ts:480,490` — `employeeOfUser` per membership (own booking appointments).
- `src/lib/staff/service.ts` `restoreStaffAccess` — no HR model; sits in the file V2 edits for `HrEmployee.linkedUserId`.
- Test data only: `scripts/seed-calendar-qc.mts:232,256-265` (creates `HrEmployee`, 2 `HrPayrollRun`, 2 `HrLeave` with `satisfies Prisma.Hr…UncheckedCreateInput`), `scripts/qc-cal-1.3.mts:86,112-115` (`hrPayrollRun` read/update).
- `scripts/fitness.mts` edge `calendar→hr`; `scripts/qc-hr-hf-tenant.mts` + `scripts/qc-hf.sh` (main-base hotfix oracle; refuses a DB with `reversedAt`).
Compile status against V2 (`employeeOfUser`, V2 schema, the `satisfies` seed rows): see §8 typecheck.
Semantics not verified (no run): a V2 half-day / hourly leave shows as an all-day agenda item in main's calendar; V2 run statuses beyond the four main names.

## 7. Judges expected to refuse this head until Step B (by reading, none run)
| suite | check | hunk / reason |
|---|---|---|
| `qc-hr-priv-3` | S6 `P3_MIG_SHA` | `20270112…/migration.sql` 95fb5ad171abc2e3 → d93dd4f6a52e73d9 (item 4) |
| `qc-hr-priv-3` | S6/S4 `newMigs()` / schema scope | 11 folders from main + main's schema files (`calendar.prisma`, `team_chat.prisma`, `ai/chat/core/secretary/support.prisma`) when the base predates the merge |
| file/hunk judges that use the TENANT-V2 set (`qc-hr-tenant-v2-set` users: vis-5e, vis-5e-lib, vis-5e-d-lib, vis-5a, vis-5d, priv-2, leave-3, preprod-1, h3.2, h3.4-lib, h3.6, h3.9, h4.3-lib, vis-5-lib, vis-5e-fix2-lib) and base-relative allowlists (h4.4 layoutOk, h2.11 markOnly, h4.3-lib P3_ALLOW) | file scope / marked-hunk | 15 add-only lines + 1 import member in `actions.ts`, 1 line in `payroll-actions.ts`, all carrying `HR HF-TENANT ▸ merge port` + `◂`; `layout.tsx` (main's `navSystems`); `ai/tools.ts`; `crm-cron.mts`; all of main's own files |
| `qc-hr-h0.6` | S8.3 (static, migration text of 20261202) | `DROP INDEX` → `DROP INDEX IF EXISTS` + second drop; the rehearsal says the regex already accepts it — not re-checked |
| `qc-hr-tenant-v2` | M1 | expected **green** now: the five typeof lines match `const auth = await requireTenant(); if (<typeof>) <return>` |
| `qc-hr-vis-5e-d-lib` / fix2 / fix3 (requestLeaveAction body checks) | any check that pins the body or the await order of `requestLeaveAction` | one new line at :441 before `let employeeId = posted;` |
| `qc-hr-h0.3` / `qc-hr-h1.1` live action checks | X2.1, X2.3, S5.7 | expected green (0 rows / error / out-of-branch text unchanged because the guard passes for an employee of the same system); the reason text of `clockAction` for an employee of another system changes to "ข้อมูลไม่ครบ" (R2) — red only if a check pins that text (none found by grep) |
| `qc-hr-h2.4` | S6.4 | expected green — drives the service `kioskClock`, not the action (R3 is a behaviour note, not a red) |
| `qc-nav-functions`, AI tool-count suites, `qc-cal-*` | goldens | main adds routes and 5 `calendar_*` tools; `qc-cal-*` have never run against the V2 schema |
Not a judge of session/hr: `qc-hr-hf-tenant` (main-base only).

## 8. Results
- `prisma validate` — valid (run through `iso.sh` from `scratchpad/mm-prisma/` with a copy of `prisma.config.ts` pointing at the repo's schema by absolute path; that directory has no env file; `DATABASE_URL` / `DIRECT_URL` unset).
- `prisma generate` — done into this tree's own `node_modules` (same way). The next user of l4 on another branch must re-generate.
- fitness 54/54 rc 0 (as is) · 54/54 rc 0 (`env -u DATABASE_URL -u DIRECT_URL`) · fitness-hr 9/9 rc 0 in both modes.
- typecheck — see the last section.
- Parity script rc 0.

## 9. Rulings needed
- **R1** `requestLeaveAction` self path: the guard now refuses a foreign/unknown form system with the `employeeNotFound` result (text speaks of "this employee"). Before the merge that request succeeded in the caller's own system. Keep this text, or use `noPermission`?
- **R2** `clockAction`: the patch's refusal `"ข้อมูลไม่ครบ"` differs from V2's answer for an unknown system/employee (`"ไม่พบพนักงาน"`). Applied as the accepted patch has it. It also changes the visible answer for a stale employee id inside the caller's own system. Change to `"ไม่พบพนักงาน"`?
- **R3** `kioskClockAction`: the guard checks the posted `employeeId` before the PIN verifier, so a forged / other-system employee id now answers `"ไม่พบพนักงาน"` without counting on the limiter, while the service still answers wrong-PIN (counted) as H2.4 r2 R2 ruled. Tells "id exists in this system" from "does not" at the action. Keep the hotfix's employee-scoped guard (parity with main), or guard the system only and let the verifier answer?
- **R4** `decideLeaveAction` (`return;` instead of V2's thrown "ไม่พบใบลา หรืออยู่นอกร้านนี้") and `bulkDecideLeaveAction` (`error "ไม่พบระบบ"` instead of a `done` state with failures): hotfix shapes carried as the patch has them — confirm.
- **R5** marker: "(NEEDS-CONTROLLER)" dropped and the two auto-merged hotfix lines re-marked as merge port (§2) — the Step B set predicate should key on `HR HF-TENANT ▸ merge port` + `◂`.

## 10. Not verified
- Nothing ran against a database: no migration, no suite, no oracle (`qc-hr-tenant-v2 --static` included), no live call of any action — every "today's answer" above is from reading the code.
- §7 is a reading of the judges, not a run; file/hunk judges were not enumerated one by one.
- Migration chain order / idempotency (§3) reasoned from the SQL only (R2–R4 are Step C).
- `prisma format --check` not run. No lint run (unused imports after the merge are not covered by tsc).
- No build, no server, no page render; `layout.tsx` nav not looked at in a browser. `node_modules/next/dist/docs` not consulted — no framework-dependent code was written (the ported lines are plain statements inside existing server actions).
- Pre-commit hook skipped (`--no-verify`); fitness run by hand instead.
- main's Lekaa rename vs texts in V2-only HR files (remaining "SHARK" strings) not audited.

## 11. Typecheck
Command: `env NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh bash scratchpad/mm-tc.sh typecheck` (helper runs `pnpm typecheck`, writes `$?` to `scratchpad/mm-tc.rc`; the trailing word `typecheck` makes the lock script take a typecheck slot).
- Run 1 (waited ~33 min for a slot): exit 2, 94 errors — **all** in ten untracked scratch files left in this tree by the 19 Nov rehearsal (`scratchpad/{a-base,a-final,a-prop,a2,a3,oursmerged,p-base,p-prop,s2,s3}.ts`, copies of action files without `// @ts-nocheck`); 0 errors outside `scratchpad/` (output kept: `scratchpad/mm-tc-run1.out`).
- Fix: `// @ts-nocheck` prepended to those ten untracked files (nothing tracked changed).
- Run 2: **exit 0**, 0 errors — covers the merged tree at 402af4a79 (the notes commit adds only this file), incl. main's calendar code against V2's `employeeOfUser` / schema and the `satisfies Prisma.Hr…UncheckedCreateInput` rows of `scripts/seed-calendar-qc.mts`.
