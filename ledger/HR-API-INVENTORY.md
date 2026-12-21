# HR V2: inventory of what is missing from the REST API and MCP (21 Dec 2026, branch `wip/hr-api-full`)

This is research only. No code was changed and nothing was run: no tsc, tsx or QC. Every `file:line` below was read directly or found by grep.

**Path abbreviations**
- `H/` = `src/lib/modules/hr/`
- `P/` = `src/app/app/sys/[id]/hr/`
- `M/` = `src/app/app/me/hr/`

**Column meanings**
- **Tier**:
  - T1 = reads, plus low-risk day-to-day writes
  - T2 = decisions, master data and settings
  - T3 = money, legal or irreversible actions
  - NEVER = should not be exposed at all
- **Covered**: the REST op id or AI tool name that already does this, or `NO`.
- **Proposed op**: written as `id · METHOD /api/v1/hr<path> · kind`.

---

## 0. What exists today (verified)

| Surface | What is there | Evidence |
|---|---|---|
| REST | 14 ops: 13 reads and 1 write. The ops are `units.list`, `employees.list`, `employees.get`, `shifts.list`, `roster.list`, `attendance.day`, `attendance.month`, `leavePolicies.list`, `leaves.list`, `leaveBalances.list`, `leaves.create`, `reports.get`, `payslips.history` and `payslips.get`. | `H/api/registry.ts:19`; the comment at `:6-7` lists what was deliberately left out |
| `defineHrOp` | The type forbids the `tool` field (`Omit<…"tool">`). Every handler first runs `assertHrIssuer` (the key issuer must still be OWNER). Every write also runs `assertHrWriteBody`. | `H/api/op.ts:13`, `:22-26` |
| Key actor | Scopes count only when the key is bound to this HR system. Membership is a synthetic STAFF with `unitAccess ["*"]` and `userId: null`. | `H/api/actor.ts:35-53` |
| Viewer type 1 | `hrKeyViewer` = STAFF, permissions = the key's scopes minus `hr.payroll.read`, `userId: "apikey:<keyId>"`. | `H/api/actor.ts:59-64` |
| Viewer type 2 | `hrIssuerViewer` = the real membership of the issuer, used only when the issuer is OWNER. Used only by the reports and payslips ops. | `H/api/actor.ts:91-96` |
| Key issuing | Only an OWNER can issue, and only the bundles `hr-read`, `hr-leave` and `hr-payroll-read`. Issuable scopes are `hr.employee.read`, `hr.roster.read`, `hr.leave.read`, `hr.leave.request`, `hr.leave.decide` and `hr.payroll.read`. | `H/api/keys.ts:22-24`, `:38-48`; `src/lib/api-keys/scopes.ts:311-313` |
| `reports.get` | Covers 8 of the 9 UI reports. The `register` report is excluded. | `H/api/ops/reports.ts:15` |
| `leaves.create` | Has no `reason` field. Needs `hr.leave.decide` on top of `hr.leave.request`. Refuses leave for the owner or the issuer. | `H/api/ops/leave.ts:112-160` |
| Serializer | Allow-list only. It never returns national id, SSO number, address, bank details (including masked), phone, email, PIN, photo, coordinates, device, notes, leave reason, filed-by or hrefs. | `H/api/serialize.ts:1-6` |
| AI tools, read | `hr_who_is_on_today`, `hr_late_report`, `hr_labor_percent`, `hr_leave_balance` | `src/lib/ai/tools-hr.ts:45,58,72,85` |
| AI tools, propose | `hr_draft_roster` adds draft roster entries (at most 7 days). `hr_flag_pattern` adds a private lateness/absence note. | `tools-hr.ts:98,123`; executor `H/ai.ts:480-483` |
| AI tools, propose (older, in tools.ts) | `hr_decide_leave` and `hr_create_employee` | `src/lib/ai/tools.ts:488`, `:737`; kinds at `kind-tables.ts:93,99`; executor at `proposals.ts:786`, `:895` |
| AI tools, generic | `approval_decide` and `approvals_pending`. These decide chain-routed HrLeave, HrShiftSwapRequest and HrTimeCorrection requests. | `tools.ts:1790`, `:1879`; `src/lib/modules/approval/actions.ts:22-24` |
| MCP | Authenticated by API key through `authenticateApiRequest` and `aiApiKeyActor`. That actor has **no `createdById`**. | `src/lib/mcp/server.ts:14-15`, `:100`; `src/lib/ai/actor.ts:82-91` |
| Approval REST | None. `src/app/api/v1/` has no `approval` folder. | `ls src/app/api/v1` |

Totals: 12 UI capabilities are covered by REST and 4 more by AI tools only. No HR REST op is exposed as an AI tool.

---

## 1. Recipe: expose HR ops as AI/MCP tools the way other modules do

Each module has its own copy of the bridge from REST ops to tools. There is **no generic helper** (grep for opsToTools, registryTools and toolsFromOps found nothing). The thinnest template to copy is POS.

1. **Fix the blocker in `H/api/op.ts:22-26` first.**
   - `assertHrIssuer` runs for every actor. Assistant and user actors have no `EXTRA` entry (`actor.ts:32`, `:51`), so every tool call would get 403.
   - Make the gate and the viewer depend on `actor.kind`:
     - an API key keeps today's behaviour;
     - `user` and `assistant` actors use their real Membership through `hrViewerOf`.
   - `hr.employee.read`, `hr.roster.read` and `hr.leave.read` exist only as API scopes. People do not normally hold them (`qc-hr-h4.8` F2), so `tool-access.ts:344` `evaluate` passes only OWNER and MANAGER. Add an `hr` branch to `membershipCan` that uses `hrPageAccessOf`, `canReadRoster` and `canViewPayroll`.
2. In `H/api/op.ts:13`, remove `"tool"` from the `Omit` and update the comments at `op.ts:4` and `registry.ts:6`.
3. Create `H/api/tools.ts` by copying `src/lib/modules/pos/api/tools.ts`:
   - `:40-148`: `posToolOps`, `posToolInfos`, `posKindOf`, `isPosKind`, `posKindAccess`, `posDestructiveKinds`, `posToolScope`, `posToolAllowedForScopes`
   - `:230-260`: the 8 KB result cap and the salary/phone key filter (HR already has `capHrToolResult` at `H/ai-rules.ts:75`)
   - `:321-359`: `runPosTool`, which runs reads immediately and turns writes into proposals
   - `:374-427`: `dispatchPosKind`, which runs `runOpAsActor` with `idempotencyKey = proposalId` and audit `{proposalId, actor:"ai-assistant"}`
   - Kind naming: `` `hr.${opId}` ``.
4. Register `...hrRegistryTools()` next to `...hrTools()` in `src/lib/ai/tools.ts:2815`; keep `tools-hr.ts` thin, like `tools-pos.ts:91-109`.
5. `src/lib/ai/proposals.ts`:
   - add `` `hr.${string}` `` to `ProposalKind` (`:79`);
   - add `...hrKindAccess()` and `...hrDestructiveKinds()` to `registerDerivedKinds` (`:87-115`; `kind-tables.ts:224` makes destructive kinds need a second confirmation);
   - add an `isHrKind` branch next to the POS one at `:748-751`.
6. `src/lib/ai/tool-access.ts`: update `moduleToolQuery` (`:304-318`), `registryToolWrite` (`:512-517`) and `toolModuleOf` (`:496`).
7. `src/lib/ai/skills.ts`:
   - add the tool names to the `hr` skill (`:454-461`) and keep its summary in English;
   - AND `hrToolAllowedForScopes` into `toolAllowedForApiKey` (`:619-643`);
   - add an `hr` block to `assertSkillRegistryComplete` (`:782-826`, copying POS at `:819-822`).
8. `src/lib/mcp/tools.ts`: update `MODULE_LABEL` (`:67-73`) and the `regInfo` annotations (`:144`). `server.ts` needs no change.
9. `src/app/api/v1/ai/general-key-gate.ts:18-25`: add `hrToolScope`, because HR keys are system-bound.
10. `src/lib/ai/plans.ts:38-62`: make `hr.*` human-only, as POS does at `:57`. Optionally add an edit-before-confirm entry in `secretary/teach.ts:206-212`.
11. `scripts/fitness.mts`: add an F13 HR block modelled on F13.13-15 (`:1285-1322`). There is no HR F13 block today.
12. Docs:
    - `scripts/gen-hr-api-docs.mts` regenerates `docs/api/HR-API.md` and `skills/shark-hr-api/references/endpoints.md`;
    - OpenAPI adds `x-shark-tool` by itself (`src/lib/api/openapi.ts:346`);
    - `src/app/developers/hr.md` lists paths and must be edited (P5 checks it).

**Key and scope work that the tool recipe does not cover.** `HR_ISSUABLE_SCOPES` (`keys.ts:24`) only allows read, leave and payroll-read. Every new write family needs:
- a scope in `src/lib/api-keys/scopes.ts`;
- a bundle, possibly gated by owner consent like `hr-payroll-read`;
- `HR_BUNDLE_IDS` and the issuing UI (`P/settings/ApiKeysCard.tsx:137-178`).

T3 scopes must never be in a default bundle.

**Naming conflict.** `op.ts:35-37` (core) requires tool names to start with the module name, i.e. `hr_`. But `qc-hr-h4.3.mts:130` pins the set of `hr_*` tool names to exactly the 6 in `tools-hr.ts`. See section 5 (C).

---

## 2. Inventory

Scope rules use these short forms:
- **br** = `hrTarget` / `unitTargetOf`: the employee's home branch, or a loaned branch covering that day.
- **allBr** = `assertRunAllBranches` / `isAllBranches`.
- **pay** = `canViewPayroll` (OWNER or `hr.payroll.read`).
- **payScope** = `inPayScope` (home branch only; loans do not widen it).
- **self** = derived from the session user through `employeeOfUser` / `selfActorOf`.
- **own** = the filer only.
- **¬self** = may not decide one's own request.
- Every action also checks `hrTargetOwned`, i.e. that the HR system belongs to this tenant.

### 2.1 Employees: `P/employees`, `P/employees/[employeeId]`

| # | screen | operation (Thai label) | server action (file:line) | service fn | RBAC key(s) | scope rules | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| E1 | employees | list, search, filters (ค้นชื่อ · รหัส · เบอร์, สาขา, แผนก) | loader `listEmployees` (ui.tsx:516) | `listEmployees` | page `requireHrPage(..,"register")` (employees/page.tsx:19) | br | **employees.list** | — | T1 | filters partly UI-only |
| E2 | employee profile | read profile | loader `loadEmployeeProfileForViewer` (employees/[employeeId]/page.tsx:44) | same | page | br; sensitive fields need pay | **employees.get** (non-sensitive only) | — | T1 | |
| E3 | employees | แสดงที่สิ้นสุด / removed rows | loader `listRemovedEmployees` (ui.tsx:516) | `listRemovedEmployees` | page | br | NO. The API hides ended staff everywhere (`api/actor.ts:110-116`). | extend `employees.list` with `status=ENDED` | T1 | deliberate earlier decision ("มติรอบแก้ ข้อ 5"); needs owner sign-off |
| E4 | profile edit | 🔒 sensitive fields (national id, SSO, house registration, bank account) | inside `saveEmployeeProfileAction` | `saveEmployeeProfile` | pay (actions.ts:241-247) | | NO | — | **NEVER** | serialize.ts strips these on purpose |
| E5 | profile, docs tab | document list | loader (people-ui.tsx docs tab) | (profile view) | pay | br | NO | `employeeDocs.list` · GET `/employees/{id}/documents` · read | T3 | whole tab hidden unless sensitive access |
| E6 | schedule tab | read weekly schedule | `getSchedule` (ui.tsx:534, 1005) | `getSchedule` | page | br | NO | `schedule.get` · GET `/employees/{id}/schedule` · read | T1 | |
| E7 | profile | lifecycle panel (checklists, review notes, probation) | `loadLifecycleForViewer`, `listChecklist`, `listReviewNotes` | `H/lifecycle.ts` | `canSeeLifecycle` (settings page :145) | br; ¬self | NO | `lifecycle.get` · GET `/employees/{id}/lifecycle` · read | T1 | review notes are private HR data; tool hint must say so |
| E8 | employees | LifecycleDuePanel | `lifecycleDue` (lifecycle-ui.tsx:70) | `lifecycleDue` | same | br | NO | `lifecycle.due` · GET `/lifecycle/due` · read | T1 | |
| E9 | profile | LINE chip | `employeeLineStatus` (page.tsx:61) | `H/line-link.ts` | page | br | NO | `lineLink.get` · GET `/employees/{id}/line` · read | T1 | never return the LINE user id |
| E10 | employees | **+ เพิ่มพนักงาน** | `createEmployeeAction` actions.ts:103 | `createEmployee` (service.ts) | `hr.employee.create` (also at the home branch, :114) | `hrHomeTarget`: an unset branch is allowed only for all-branch viewers | **AI `hr_create_employee`** (proposal); REST NO | `employees.create` · POST `/employees` · write | T2 | FormData; `revalidatePath` |
| E11 | employees | ข้อมูลพื้นฐาน **บันทึกข้อมูล** | `updateEmployeeAction` :173 | `updateEmployee` | `hr.employee.create` | br | NO | `employees.update` · PATCH `/employees/{id}` · write | T2 | name, position, phone only. **Phone is PII**, so the op input must not accept phone unless that is decided |
| E12 | profile edit | EmployeeProfileForm **บันทึก** | `saveEmployeeProfileAction` :251 | `saveEmployeeProfile`; `offboardEmployee` if status is set to ENDED (:280-297) | `hr.employee.create` (+ the destination branch) | br; moving home branch needs `hrHomeTarget`; sensitive fields need pay | NO | `employees.profile.update` · PATCH `/employees/{id}/profile` · write | T2 | API input must leave out sensitive fields and ENDED (use E19). Signature `(systemId, empId, prev, FormData)`; `getTranslations` |
| E13 | employees | ลบพนักงานคนนี้ → ยืนยันลบ | `removeEmployeeAction` :193 | `offboardEmployee(reason OTHER)` | `hr.employee.create` | br | NO | covered by E19 `employees.offboard` | T2 | can `redirect` (:210) |
| E14 | employees | **กู้คืน** | `restoreEmployeeAction` :222 | `setEmployeeActive(true)` | `hr.employee.create` | br; refused while status is ENDED (:233) | NO | `employees.restore` · POST `/employees/{id}/restore` · write | T2 | |
| E15 | docs tab | **+ แนบเอกสาร** | `addEmployeeDocAction` :303 | `addEmployeeDoc` | `hr.employee.create` + pay | br | NO | `employeeDocs.create` · POST `/employees/{id}/documents` · write | T3 | URL only, no upload |
| E16 | docs tab | ลบ (doc) | `removeEmployeeDocAction` :323 | `removeEmployeeDoc` | `hr.employee.create` + pay | br (via the doc's owner, `employeeIdOfDoc`) | NO | `employeeDocs.delete` · DELETE `/employees/{id}/documents/{docId}` · danger | T3 | |
| E17 | employees | PIN **บันทึก PIN** | `setPinAction` :344 | `setPin` (pin.ts:110) | `hr.employee.create` | br; DB rate limit of 10 per 10 min per user (:359) | NO | clear only: `pin.clear` · DELETE `/employees/{id}/pin` · danger | T3 | **Setting a PIN through the API = NEVER** (the raw PIN would travel). Even a "set" message leaks PIN uniqueness (:358 comment) |
| E18 | schedule | **บันทึกตาราง** | `setWorkScheduleAction` :608 | `setSchedule` | `hr.employee.create` | br | NO | `schedule.put` · PUT `/employees/{id}/schedule` · write | T2 | the FormData day fields must become JSON |
| E19 | profile | สิ้นสุดการจ้าง → **ยืนยันสิ้นสุดการจ้าง** | `offboardEmployeeAction` lifecycle-actions.ts:44 | `offboardEmployee` (lifecycle.ts:453) | in the service via viewer (`canOffboard`); action only `requireMembership` | br; ¬self; revoking the SHARK account is OWNER-only (lifecycle-ui) | NO | `employees.offboard` · POST `/employees/{id}/offboard` · danger | T2 | clears PIN, may revoke app access, cancels pending requests (actions.ts:35 comment); redirect (:32) |
| E20 | profile | เพิ่มบันทึก **บันทึก** | `addReviewNoteAction` :61 | `addReviewNote` | service viewer | ¬self | partial: AI `hr_flag_pattern` makes lateness notes only | `notes.create` · POST `/employees/{id}/notes` · write | T2 | private notes and scores; redirect |
| E21 | profile | เริ่มรายการรับพนักงานใหม่ / ออกจากงาน | `startChecklistAction` :90 | `startChecklist` | service viewer | br | NO | `checklists.start` · POST `/employees/{id}/checklists` · write | T1 | may create kanban cards (lifecycle policy) |
| E22 | profile | checklist task toggle | `setTaskDoneAction` :101 | `setTaskDone` | service viewer | br | NO | `checklistTasks.update` · PATCH `/checklist-tasks/{taskId}` · write | T1 | |
| E23 | profile | **ผ่านทดลองงาน** | `confirmProbationAction` :111 | `confirmProbation` | service viewer (`records`) | ¬self | NO | `employees.confirmProbation` · POST `/employees/{id}/probation/confirm` · write | T2 | |
| E24 | profile | ทะเบียนลูกจ้าง **บันทึก** | `saveRegisterFieldsAction` reports-actions.ts:29 | `saveRegisterFields` | `hr.employee.create` (keyGate); service `canManageHrSettings` | br (in service) | NO | `registerFields.put` · PUT `/employees/{id}/register-fields` · write | T2 | nationality and other benefits; redirect; `getLocale` |
| E25 | profile | **ยกเลิกการผูก LINE** | `adminUnlinkLineAction` line-actions.ts:30 | `adminUnlinkLine` | service via `actorOf` (requireMembership) | br | NO | `lineLink.delete` · DELETE `/employees/{id}/line` · write | T2 | |
| E26 | profile | ทะเบียนลูกจ้าง card (read) | `loadRegisterFields` (reports-ui.tsx:242) | same | `canManageHrSettings` | br | NO | `registerFields.get` · GET `/employees/{id}/register-fields` · read | T3 | statutory register; may include national id |

### 2.2 Attendance and clocking: `P/attendance`, `P/kiosk`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| A1 | attendance | team day board | `loadAttendanceBoard` (page.tsx:253) | same | `canReadRoster` (:66) | br | **attendance.day**; AI `hr_who_is_on_today` | — | T1 | |
| A2 | attendance | per-person month | `loadAttendanceMonth` (:220) | same | same | br | **attendance.month**; AI `hr_late_report` (summary) | — | T1 | |
| A3 | attendance | "n วันต้องคิดผลใหม่" | `attendanceNeedsRecompute` (:255) | same | `canManageHrSettings` | br | NO | `attendance.recomputeNeeded` · GET `/attendance/recompute-needed` · read | T1 | |
| A4 | attendance | คำขอแก้เวลา list | `listCorrections` (:192) | `H/correction.ts` | `canDecide` (:196) | br | NO | `corrections.list` · GET `/corrections` · read | T1 | free-text reasons: decide on serialization |
| A5 | attendance | correctable punches (form choices) | `correctablePunches` (:161, 223, 257) | same | page | br | NO | `punches.list` · GET `/employees/{id}/punches?day=` · read | T1 | strip GPS, photos and device |
| A6 | attendance | WorkEntriesMonth | `workEntryDays` (work-entries-ui.tsx:124) | `H/work-entries.ts` | `canReadWorkEntries` | br | NO | `workEntries.days` · GET `/work-entries?employeeId&month` · read | T1 | |
| A7 | attendance (month) | late/absence deduction preview | `attendanceDeductionPreview` / `attendanceDeductionLines` (attendance-pay-ui.tsx:102,~110) | `H/attendance-pay.ts` | `canSyncAttendancePay` / pay | br, payScope | NO | `attendanceDeductions.preview` · GET `/attendance-deductions?period=` · read | T1 (pay-scoped) | money amounts; needs a payroll scope |
| A8 | attendance | + ลงเวลาแทน → เข้างาน / ออกงาน | `clockAction` actions.ts:133 | `clock(source:"MANAGER")` | `hr.attendance.clock` + `hr.employee.create` (:135-145) | br (today) | NO | `attendance.clockFor` · POST `/attendance/punches` · write | T2 | note defaults to "ลงเวลาแทนโดย <name>" (needs a real actor name); 60-second dedupe |
| A9 | kiosk | **ลงเวลา** / **เริ่มพัก** (name + PIN) | `kioskClockAction` :381 | `kioskClock` (clock.ts:329) | `canRunKiosk` + `hr.attendance.clock` | kiosk account scope | NO | — | **NEVER** | PIN entry on a shop device; rate-limit bucket `kiosk:<userId>` |
| A10 | (dead UI) | mobile clock | `mobileClockAction` clock-actions.ts:20 | `mobileClock` (clock.ts:389) | self | self + GPS | NO | — | **NEVER** | `H/MobileClock.tsx` is imported nowhere |
| A11 | POS shifts | clock at a POS shift | `posClockAction` pos/hr-link-actions.ts:29 | `posClockForShift` | `pos.sale.create` + unit | device cookie (:44) | NO | — | **NEVER** (POS-owned, device-bound) | |
| A12 | attendance | คิดผลใหม่ → **ยืนยันคิดผลใหม่** | `recomputeAttendanceDayAction` attendance-actions.ts:41 | `recomputeAttendanceDay` (judge.ts:839) | `hr.employee.create` (keyGate :23-28); service `canManageHrSettings` | br | NO | `attendance.recompute` · POST `/attendance/days/{dayId}/recompute` · write | T2 | reason 3-200 characters |
| A13 | attendance | แก้เวลา → **ส่งคำขอ** (for someone else) | `requestCorrectionForAction` correction-actions.ts:55 | `requestCorrection` (correction.ts:322) | `hr.employee.create` (keyGate :34) | br | NO | `corrections.create` · POST `/corrections` · write | T1 | |
| A14 | attendance (self view) | ขอแก้เวลา → **ส่งคำขอ** | `requestMyCorrectionAction` :44 | `requestCorrection` (self) | none beyond the viewer | self | NO | see M16 `me.corrections.create` | T1 | |
| A15 | attendance | ปฏิเสธ / อนุมัติ (correction) | `decideCorrectionAction` :68 | `decideCorrection` (correction.ts:436) | `hr.employee.create`; service `isDecider` (correction.ts:103-106) | br; ¬self (:450); chain-routed items must be decided in Approvals | NO | `corrections.decide` · POST `/corrections/{id}/decision` · write | T2 | |
| A16 | attendance | ยกเลิกคำขอ | `cancelCorrectionAction` :81 | `cancelCorrection` | own | own | NO | `corrections.cancel` · POST `/corrections/{id}/cancel` · write | T1 | |
| A17 | attendance / payroll | **คำนวณรายการหักสาย/ขาด** | `syncAttendanceDeductionsAction` attendance-pay-actions.ts:53 | `syncAttendanceDeductions` | `canSyncAttendancePay` + (OWNER or `hr.payroll.read`) | payScope | NO | `attendanceDeductions.sync` · POST `/payroll/attendance-deductions/sync` · write | T3 | creates pay deductions; paginated with `next` |
| A18 | (no caller) | my clock state | `myClockStateAction` clock-actions.ts:38 | `myClockState` | self | self | NO | fold into M1 | T1 | |

### 2.3 Roster and swaps: `P/roster`, `/app/approvals`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| R1 | roster/settings | shifts | `listShifts` | same | page | br | **shifts.list** | — | T1 | |
| R2 | roster | board | `loadRosterBoard` (roster/page.tsx:29) | same | roster reader | br | **roster.list** | — | T1 | not verified whether `roster.list` returns unpublished drafts |
| R3 | roster | labor strip | `laborWeek` / `laborDay` (:40, :45) | `H/labor.ts` | page | br | AI **hr_labor_percent**; REST NO | `labor.get` · GET `/labor?day|week` · read | T1 | |
| R4 | roster | ใช้แม่แบบ → สร้างกะ | `generateRosterAction` roster-actions.ts:13 | `rosterOpCore` → `generateFromTemplate` | `hr.employee.create` (roster-board.ts:367) + service | br | NO | `roster.generate` · POST `/roster/generate` · write | T1 | input is an object, not FormData |
| R5 | roster | คัดลอกจากสัปดาห์ก่อน → คัดลอก | `copyRosterWeekAction` :20 | `rosterOpCore("copy")` | same | br | NO | `roster.copyWeek` · POST `/roster/copy-week` · write | T1 | |
| R6 | roster | add shift (picker, กำหนดเวลาเอง **บันทึกเวลา**) | `addRosterEntryAction` :27 | `rosterOpCore("add")` → `addEntry` | same | br | partial: AI `hr_draft_roster` (batch, ≤7 days) | `rosterEntries.create` · POST `/roster/entries` · write | T1 | |
| R7 | roster | move / เปลี่ยนกะ / drag | `moveRosterEntryAction` :34 | `rosterOpCore("move")` | same | br | NO | `rosterEntries.update` · PATCH `/roster/entries/{id}` · write | T1 | |
| R8 | roster | ลบกะ | `removeRosterEntryAction` :41 | `rosterOpCore("remove")` | same | br | NO | `rosterEntries.delete` · DELETE `/roster/entries/{id}` · write | T1 | UI asks for confirmation |
| R9 | roster | **เผยแพร่ให้ทีม** | `publishRosterAction` :48 | `rosterOpCore("publish")` | same + `b.canPublish` | br | NO | `roster.publish` · POST `/roster/publish` · write | T2 | sends notifications to staff |
| R10 | (no UI caller) | manager files a swap | `requestSwapAction` swap-actions.ts:36 | `requestSwap` (swap.ts:318) | service | br | NO | `swaps.create` · POST `/swaps` · write | T1 | |
| R11 | /app/approvals | รับกะ / ไม่รับ | `respondSwapAction` :52 | `respondSwap` | counterparty only | self | NO | see M14 | T1 | person only |
| R12 | /app/approvals | cancel swap | `cancelSwapAction` :62 | `cancelSwap` | own | own | NO | see M15 | T1 | person only |
| R13 | requests | decide swap | `decideSwapAction` :72 | `decideSwap` (swap.ts:467) | `hr.employee.create` (:79) | br; ¬self | NO | `swaps.decide` · POST `/swaps/{id}/decision` · write | T2 | returns roster warnings |
| R14 | requests | swap list | (inside `listInbox`) | `H/swap.ts` | | br | NO | `swaps.list` · GET `/swaps` · read | T1 | |

### 2.4 Leave: `P/leave`, `/app/approvals`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| L1 | leave/settings | leave policies | `activeLeavePolicies` / `listLeavePolicies` | same | | br | **leavePolicies.list** | — | T1 | |
| L2 | leave | leave list | `leaveItemsForViewer` (ui.tsx:251) | same | `requireHrPage(..,"leave")` | br | **leaves.list** | — | T1 | |
| L3 | leave/profile | balances | `leaveBalances` / `myLeaveBalances` | same | | br | **leaveBalances.list**; AI `hr_leave_balance` | — | T1 | |
| L4 | leave | duty hints / team quota | `leaveDutyHintsMany` (ui.tsx:295), `teamLeaveQuota` (requests/page.tsx:42) | same | | br | NO | `leaves.coverage` · GET `/leaves/{id}/coverage` · read | T1 | |
| L5 | leave | **+ ยื่นใบลา** (on behalf) | `requestLeaveAction` actions.ts:431 | `requestLeave` | `hr.leave.request` + on-behalf (`hr.employee.create` or `hr.leave.decide`, :435) | br at the start day | **leaves.create** | — | T1 | the API drops `reason` |
| L6 | /app/approvals | ยกเลิกใบลา (own) | `cancelLeaveAction` :521 | `cancelLeave` | filer only | own | NO | `leaves.cancel` · POST `/leaves/{id}/cancel` · write | T1 | for a key this only works on leaves filed by the issuer |
| L7 | (inbox path) | decide one leave | `decideLeaveAction` :539 (no UI caller; the inbox calls `decideLeaveAs`, leave.ts:945) | `decideLeave` / **`decideLeaveAs(ctx, viewer, id, status)`** | `hr.leave.decide` | br at fromDate; ¬self; chain-routed leaves must go through Approvals (service.ts:639) | AI **hr_decide_leave**; REST NO | `leaves.decide` · POST `/leaves/{id}/decision` · write | T2 | prefer `decideLeaveAs` (already viewer-gated) |
| L8 | leave | อนุมัติที่เลือก / ไม่อนุมัติที่เลือก → ยืนยัน | `bulkDecideLeaveAction` :568 | `bulkDecideLeave` | `hr.leave.decide` per leave | br per leave | NO | `leaves.decideBatch` · POST `/leaves/decisions` · write | T2 | signature `(systemId, prev, FormData)` |
| L9 | — | attach leave file | `attachLeaveFileAction` :499 | `attachLeaveFile` | | | NO | — | skip (feature off: always refuses, :496-497) | |
| L10 | — | leave attachment link | `leaveAttachmentLinkAction` :508 | `leaveAttachmentLink` | | | NO | — | **NEVER** | medical documents |

### 2.5 Overtime: `P/leave` (OT section)

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| O1 | leave | OT list | `otRequestList` / `myOtRequests` (ui.tsx:1210) | `H/ot.ts` | | br | NO | `otRequests.list` · GET `/ot-requests` · read | T1 | |
| O2 | leave | **ส่งคำขอ OT** | `requestOtAction` ot-actions.ts:35 | `requestOt` (ot.ts:234) | service: on-behalf needs OWNER, MANAGER, `hr.payadjust.request` or `hr.*` | br | NO | `otRequests.create` · POST `/ot-requests` · write | T1 | `(prev, FormData)`; returns `warnWeek` |
| O3 | leave | อนุมัติ / ไม่อนุมัติ (OT) | `decideOtAction` :47 | `decideOtRequest` (ot.ts:338) | `hr.payadjust.approve` (:51) | br; ¬self | NO | `otRequests.decide` · POST `/ot-requests/{id}/decision` · write | T2 | approved OT turns into pay |
| O4 | leave | **ยกเลิก OT นี้** (approved) | `revokeOtAction` :60 | `revokeOtRequest` | `hr.payadjust.approve` | br; ¬self | NO | `otRequests.revoke` · POST `/ot-requests/{id}/revoke` · danger | T2 | |
| O5 | leave | ยกเลิกคำขอ | `cancelOtAction` :72 | `cancelOtRequest` | own | own | NO | `otRequests.cancel` · POST `/ot-requests/{id}/cancel` · write | T1 | |

### 2.6 Requests inbox: `P/requests`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| I1 | requests | inbox list (types ลา/OT/สลับกะ/แก้เวลา/เพิ่ม/หักเงิน/หนังสือรับรอง) | `listInbox` (requests/page.tsx:38) | `listInbox` (inbox.ts:334) | `assertInboxAccess` (inbox.ts:362) | br, payScope | NO | `requests.list` · GET `/requests?type&unitId&age&cursor` · read | T1 | ADJUSTMENT items carry money |
| I2 | requests | อนุมัติที่เลือก / ไม่อนุมัติที่เลือก / per-item / **ยืนยันไม่อนุมัติ** | `decideInboxAction` inbox-actions.ts:11 | `decideInbox` (inbox.ts:392) | per type (inside) | per type | NO | `requests.decideBatch` · POST `/requests/decisions` · write | T2 (T3 for ADJUSTMENT/CERT items) | ADJUSTMENT must be decided one at a time (InboxBatch "เงินต้องตัดสินทีละรายการ"); reject needs a reason of 3-200 characters |
| I3 | /app/approvals | chain decisions (CHAIN blocker "เปิดหน้าอนุมัติ") | approval/actions.ts:175 `decideAction`, :196 `bulkDecideAction`, :233 `cancelMyRequestAction` | `approval.bulkDecide` | approval module | | AI **approval_decide** / **approvals_pending** (generic); REST NO | out of HR scope (approval module) | T2 | |

### 2.7 Payroll: `P/payroll` (views run, history, hours, adjust, profiles, ytd) and POS staff cards

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | payroll | run list / chips | `listRuns`, `hrPayrollRun.findMany` (payroll-run-ui.tsx:94) | `H/payroll.ts` | pay | allBr for actions | NO | `payrollRuns.list` · GET `/payroll/runs` · read | T1 (pay) | |
| P2 | payroll | run detail / employee drawer | `previewPayrollRunV2` (:102), `workedDaysOf` | same | pay; MANAGER gets the confirm view (:84-86) | | NO | `payrollRuns.get` · GET `/payroll/runs/{id}` · read | T1 (pay) | |
| P3 | payroll profiles | salary profiles | `listSalaryProfiles` (payroll-ui.tsx:92) | same | pay | payScope | NO | `salaryProfiles.list` · GET `/payroll/salary-profiles` · read | T1 (pay) | |
| P4 | payroll adjust | adjustments + stranded | `listAdjustments`, `strandedAdjustments` (:98, :127) | same | pay | payScope | NO | `payAdjustments.list` · GET `/payroll/adjustments` · read | T1 (pay) | |
| P5 | payroll hours | hours preview | `workEntryPreview` (work-entries-ui.tsx:27) | same | `canReadWorkEntries` | | NO | `workEntries.preview` · GET `/payroll/work-entries?period=` · read | T1 | |
| P6 | payroll/settings | engine, accounting, pay accounts | `getPayrollEngine`, `getPayrollAccounting`, `payAccountsOfRun` | same | pay | | NO | `payrollSettings.get` · GET `/payroll/settings` · read | T1 (pay) | |
| P7 | /me + reports | payslips and pay reports | — | — | — | — | **payslips.history, payslips.get, reports.get** | — | T1 | |
| P8 | payroll profiles | **บันทึก** (เงินเดือน · บุตร · คู่สมรส · ประกันสังคม · อัตรา OT) | `setSalaryProfileAction` payroll-actions.ts:79 | `setSalaryProfile` | `hr.payroll.create` + pay (:42-51) | br | NO | `salaryProfiles.put` · PUT `/employees/{id}/salary-profile` · write | T3 | |
| P9 | payroll (engine 1) | **+ สร้างรอบจ่าย** | `createPayrollRunAction` :127 | `createPayrollRun` | `hr.payroll.create` + pay | allBr | NO | folded into `payrollRuns.create` (engine dispatch) | T3 | legacy engine; recommend no API for engine 1 |
| P10 | payroll (engine 1) | อนุมัติ → ยืนยันอนุมัติ | `approvePayrollRunAction` :183 | `approveRun` | `hr.payroll.approve` + pay | allBr | NO | folded into `payrollRuns.approve` | T3 | expects net/items/gross/digest |
| P11 | payroll run | **สร้างรอบจ่ายงวด {period}** | `createPayrollRunV2Action` :508 | `createPayrollRunV2` (payroll.ts:2824) | `hr.payroll.create` + pay | allBr | NO | `payrollRuns.create` · POST `/payroll/runs` · write | T3 | |
| P12 | payroll run | ดึงข้อมูลใหม่ / ยืนยันคำนวณใหม่ | `recomputeRunV2Action` :524; v1 `recomputeDraftRunAction` :447 | `recomputeDraftRun` | `hr.payroll.create` + pay | allBr | NO | `payrollRuns.recompute` · POST `/payroll/runs/{id}/recompute` · write | T3 | |
| P13 | payroll run | **อนุมัติรอบนี้** | `approveRunV2Action` :540 | `approveRun` | `hr.payroll.approve` + pay | allBr | NO | `payrollRuns.approve` · POST `/payroll/runs/{id}/approve` · danger | T3 | must send expected net and item count |
| P14 | payroll run | จ่ายจากบัญชี · **บันทึกว่าจ่ายแล้ว**; v1 จ่ายแล้ว | `payRunV2Action` :558; v1 `markPaidAction` :251 | `markPaidRun` | `hr.payroll.pay` + pay | allBr | NO | `payrollRuns.pay` · POST `/payroll/runs/{id}/pay` · danger | T3 | **posts to accounting**; a tax-year mismatch leads to P15 |
| P15 | payroll run | **กลับรายการและสร้างรอบใหม่** / **จ่ายตามที่คำนวณไว้** | `payRunV2YearAction` payroll-pay-year-actions.ts:25 | `markPaidRun`; reverse + create | `hr.payroll.pay` (+ reverse + create) + pay | allBr | NO | `yearChoice` field on `payrollRuns.pay` | T3 | |
| P16 | payroll run/history | **กลับรายการ** | `reverseRunV2Action` :573; v1 `reverseRunAction` :232 | `reverseRun` | `hr.payroll.reverse` + pay | allBr | NO | `payrollRuns.reverse` · POST `/payroll/runs/{id}/reverse` · danger | T3 | reverses the accounting post |
| P17 | history | ลบร่าง → ยืนยันลบร่าง | `deleteDraftRunAction` :427 | `deleteDraftRun` | `hr.payroll.create` + pay | allBr | NO | `payrollRuns.delete` · DELETE `/payroll/runs/{id}` · danger | T3 | |
| P18 | payroll run | **ยืนยันชั่วโมง {name}** | `confirmBranchHoursAction` :588 | `confirmBranchHours` | service viewer (MANAGER of the branch) | that branch | NO | `payrollRuns.confirmBranch` · POST `/payroll/runs/{id}/branches/{unitId}/confirm` · write | T2 | |
| P19 | adjust | **+ ยื่นรายการ** | `requestAdjustmentAction` :294 | `requestAdjustment` | `hr.payadjust.request` (+ branch) | br; payScope decides the reply text (:320-321) | NO | `payAdjustments.create` · POST `/payroll/adjustments` · write | T3 | `(systemId, prev, FormData)` |
| P20 | adjust | อนุมัติ / ไม่อนุมัติ | `decideAdjustmentAction` :351 | `decideAdjustment` | `hr.payadjust.approve` / `.reject` + pay | payScope | NO | `payAdjustments.decide` · POST `/payroll/adjustments/{id}/decision` · write | T3 | writes its own audit (:377) |
| P21 | adjust | ลบ | `cancelAdjustmentAction` :395 | `cancelAdjustment` | `hr.payadjust.approve` + pay | payScope | NO | `payAdjustments.delete` · DELETE `/payroll/adjustments/{id}` · danger | T3 | |
| P22 | history | **ย้ายไปงวดถัดไป** | `moveStrandedAdjustmentAction` :470 | `moveStrandedAdjustment` | `hr.payadjust.approve` + pay | payScope | NO | `payAdjustments.move` · POST `/payroll/adjustments/{id}/move` · write | T3 | |
| P23 | adjust | คืนเงิน **บันทึกคืนเงิน** | `giveBackClaimAction` :658 | `giveBackClaim` (payroll.ts ~3980-3996, checks the DB membership) | non-owner: pay + `hr.payadjust.request` + branch | payScope | NO | `payAdjustments.giveBack` · POST `/payroll/adjustments/{id}/give-back` · write | T3 | |
| P24 | (no UI caller) | adjustment consent | `setAdjustmentConsentAction` :609 | `setAdjustmentConsent` | service `hr.payadjust.approve` | br | NO | `payAdjustments.consent` · PUT `/payroll/adjustments/{id}/consent` · write | T3 | no screen found; confirm it is still needed |
| P25 | hours | **ดึงชั่วโมงทำงาน** | `buildWorkEntriesAction` work-entries-actions.ts:33 | `buildWorkEntrySnapshot` | OWNER or `hr.payroll.read` | | NO | `workEntries.build` · POST `/payroll/work-entries/build` · write | T2 | paginated with `next` |
| P26 | hours | **ปิดผลวันที่ค้าง** | `finalizeWorkEntriesAction` :46 | `finalizeWorkEntryDays` | OWNER or `hr.payroll.read` | | NO | `workEntries.finalize` · POST `/payroll/work-entries/finalize` · danger | T3 | closes days |
| P27 | POS settings / shifts | sync staff commission now | `syncStaffCommissionNowAction` pos/hr-link-actions.ts:57 | `syncStaffCommissionToPayroll` | pay (:62) | tenant | NO | `commission.sync` · POST `/payroll/commission-sync` · write | T3 | lives on a POS screen; owning module to be decided |
| P28 | adjust | **ยื่นรายการหัก (รออนุมัติ)** (stock) | `requestStockChargeAction` stock-charge-actions.ts:62 | `requestStockCharge` | `hr.payadjust.request` | br | NO | `stockCharges.create` · POST `/payroll/stock-charges` · write | T3 | can cut stock; consent document fields; redirect |
| P29 | adjust | ถอนรายการ / ถอน/คืนเงิน | `withdrawStockChargeAction` :84 | `withdrawStockCharge` | `hr.payadjust.request` or `.approve` | | NO | `stockCharges.withdraw` · POST `/payroll/stock-charges/{id}/withdraw` · write | T3 | |
| P30 | adjust | **คืนแล้ว** | `markStockRefundRepaidAction` :95 | `markStockRefundRepaid` | `hr.payadjust.approve` | | NO | `stockCharges.repaid` · POST `/payroll/stock-charges/{id}/repaid` · write | T3 | |
| P31 | adjust | stock list | `listStockCharges`, `stockAttention`, `myFiledStockCharges` (stock-charge-ui.tsx:29-41) | `H/stock-charge.ts` | | | NO | `stockCharges.list` · GET `/payroll/stock-charges` · read | T1 (pay) | |
| P32 | ytd | per row **บันทึก** / ไม่มีรายได้ก่อนใช้ระบบ | `saveOpeningYtdOneAction` :81, `zeroOpeningYtdOneAction` :85 (+ `saveOpeningYtdAction` :72 / `zeroOpeningYtdAction` :76 with no UI caller) | `saveOpeningYtd` | keyGate `hr.payroll.pay`; service OWNER or (`hr.payroll.read` + `.pay`, all branches) | allBr | NO | `openingYtd.put` · PUT `/payroll/opening-ytd/{employeeId}` · write | T3 | redirect |
| P33 | ytd | **บันทึกทั้งหมด** | `saveOpeningYtdBulkAction` :90 | `saveOpeningYtdBulk` | same | allBr | NO | `openingYtd.putBulk` · PUT `/payroll/opening-ytd` · write | T3 | `OPENING_BULK_MAX` |
| P34 | ytd | list | `listOpeningYtd` (payroll-opening-ui.tsx:34) | `H/payroll-opening-read.ts` | same | | NO | `openingYtd.list` · GET `/payroll/opening-ytd?taxYear=` · read | T1 (pay) | |
| P35 | settings pay | **บันทึกรุ่นเครื่อง** | `setPayrollEngineAction` :598 | `setPayrollEngine` | service: OWNER | | NO | `payrollSettings.engine` · PUT `/payroll/settings/engine` · write | T3 | |
| P36 | settings pay | **บันทึกสมุดบัญชี** | `setPayrollBookAction` :622 | `setPayrollBook` | service: OWNER | | NO | `payrollSettings.book` · PUT `/payroll/settings/book` · write | T3 | accounting link |
| P37 | settings pay | **บันทึกบัญชีจ่าย** | `setPayrollPayAccountAction` :634 | `setPayrollPayAccount` | service: OWNER | | NO | `payrollSettings.payAccount` · PUT `/payroll/settings/pay-account` · write | T3 | |
| P38 | settings pay | เปิด/ปิดการลงบัญชีเงินเดือน | `setPayrollPostingAction` :646 | `setPayrollPosting` | service: OWNER | | NO | `payrollSettings.posting` · PUT `/payroll/settings/posting` · write | T3 | |
| P39 | settings rules | กฎหักสาย/ขาด **บันทึกกฎ** | `saveAttendancePayPolicyAction` attendance-pay-actions.ts:34 | `saveAttendancePayPolicy` | OWNER + `hr.employee.create` (:36) | | NO | `payrollSettings.attendancePay` · PUT `/payroll/settings/attendance-pay` · write | T3 | |
| P40 | settings shifts | ชั่วโมงทำงานปกติต่อวัน **บันทึก** | `saveNormalMinutesAction` work-entries-actions.ts:57 | `setNormalMinutesPerDay` | `hr.employee.create`; service OWNER | | NO | `settings.normalMinutes` · PUT `/settings/normal-minutes` · write | T2 | |

### 2.8 Bank transfer files: `P/payroll?view=docs`, settings

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| B1 | docs | bank runs, profile, presets | `listBankRuns`, `getBankProfile`, `listBankPresets` (bank-files/ui.tsx:77) | `H/bank-files/*` | `canUseBankFiles` | allBr | NO | `bank.overview` · GET `/payroll/bank` · read | T1 (pay) | account number must be masked |
| B2 | settings | bank profile **บันทึก** | `saveBankProfileAction` bank-files/actions.ts:38 | `saveBankProfile` | keyGate `hr.payroll.pay`; service OWNER | | NO | `bank.profile.put` · PUT `/payroll/bank/profile` · write | T3 | source account number |
| B3 | settings | **บันทึกชุดคอลัมน์** | `saveBankPresetAction` :57 | `saveBankPreset` | same | | NO | `bank.presets.put` · PUT `/payroll/bank/presets/{id?}` · write | T2 | |
| B4 | settings | ลบ (preset) | `deleteBankPresetAction` :82 | `deleteBankPreset` | same | | NO | `bank.presets.delete` · DELETE `/payroll/bank/presets/{id}` · write | T2 | |
| B5 | docs | **สร้างไฟล์และดาวน์โหลด** | `generateBankFileAction` :97 | `generateBankFile` (bank-files/service.ts:402) | keyGate + service | allBr | NO | `bank.files.create` · POST `/payroll/runs/{id}/bank-files` · danger | T3 | redirect; requires the "untested format" acknowledgement |
| B6 | docs | ดาวน์โหลด | route `P/payroll/bank-file/[fileId]/route.ts` → `bankFileGet` | | `hrViewerOf` | | NO | `bank.files.get` · GET `/payroll/bank-files/{id}` · read (binary) | T3 | REST only, base64; **no tool** |

### 2.9 Filings (ภ.ง.ด.1, ภ.ง.ด.1ก, สปส.1-10) and 50 ทวิ: `P/payroll?view=docs`, settings

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| F1 | docs | runs, preview, files, certificates | `listFilingRuns`, `previewFiling`, `listFilingFiles`, `listTaxCertificates`, `listCertCandidates` (filings/ui.tsx:108-120) | `H/filings/service.ts` | `canUseFilings` | allBr | NO | `filings.overview` · GET `/payroll/filings?kind&period` · read | T1 (pay) | |
| F2 | settings | filing profile **บันทึก** | `saveFilingProfileAction` filings/actions.ts:54 | `saveFilingProfile` | keyGate `hr.payroll.pay`; service OWNER | | NO | `filings.profile.put` · PUT `/payroll/filings/profile` · write | T3 | employer tax id; redirect |
| F3 | docs | person form **บันทึก** | `saveFilingPersonAction` :70 | `saveFilingPerson` | same | | NO | `filings.person.put` · PUT `/employees/{id}/filing-person` · write | T3 | **contains the national id: REST only, never a tool** |
| F4 | docs | + **สร้างไฟล์** | `generateFilingAction` :83 | `generateFiling` (filings/service.ts:501) | same | | NO | `filings.files.create` · POST `/payroll/filings/files` · danger | T3 | |
| F5 | docs | ออกหนังสือรับรอง (per person) | `issueTaxCertAction` :98 | `issueTaxCertificate` (filings/service.ts:690) | same | | NO | `taxCerts.create` · POST `/payroll/tax-certs` · write | T3 | |
| F6 | docs | ออกหนังสือรับรองสิ้นปี {year} ให้ทุกคน | `issueTaxCertsBulkAction` :109 | `issueTaxCertificatesBulk` | same | | NO | `taxCerts.createBulk` · POST `/payroll/tax-certs/bulk` · write | T3 | |
| F7 | docs | ยกเลิกใบนี้ (50 ทวิ) | `voidTaxCertAction` :120 | `voidTaxCertificate` | OWNER (UI) | | NO | `taxCerts.void` · POST `/payroll/tax-certs/{id}/void` · danger | T3 | |
| F8 | docs | ดาวน์โหลด {file} | route `P/payroll/filing/[fileId]` → `filingFileGet` | | | | NO | `filings.files.get` · GET `/payroll/filings/files/{id}` · read (binary) | T3 | no tool |
| F9 | docs | ดาวน์โหลด PDF (50 ทวิ) | route `P/payroll/tax-cert/[certId]` → `taxCertGet` | | | | NO | `taxCerts.pdf` · GET `/payroll/tax-certs/{id}/pdf` · read (binary) | T3 | no tool |

### 2.10 Salary certificates: `P/payroll?view=docs`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| C1 | docs | certificate list and requests | `listSalaryCertificates`, `listSalaryCertEmployees` (payslip-ui.tsx:373) | `H/payslip.ts` | `canUseSalaryCerts` | | NO | `salaryCerts.list` · GET `/payroll/salary-certs` · read | T1 (pay) | |
| C2 | docs | ออกหนังสือรับรอง (request, or new) | `issueSalaryCertAction` payslip-actions.ts:49 | `issueSalaryCertificate` (payslip.ts:428) | service viewer | | NO | `salaryCerts.create` · POST `/payroll/salary-certs` · write | T3 | states salary; redirect |
| C3 | docs | ไม่อนุมัติ | `rejectSalaryCertAction` :60 | `rejectSalaryCertRequest` | service viewer | | NO | `salaryCerts.reject` · POST `/payroll/salary-certs/{id}/reject` · write | T2 | |
| C4 | docs | ยกเลิกใบนี้ | `voidSalaryCertAction` :70 | `voidSalaryCertificate` | OWNER (UI) | | NO | `salaryCerts.void` · POST `/payroll/salary-certs/{id}/void` · danger | T3 | |
| C5 | docs | ดาวน์โหลด PDF | route `P/payroll/salary-cert/[certId]` → `salaryCertGet` | | | | NO | `salaryCerts.pdf` · GET `/payroll/salary-certs/{id}/pdf` · read (binary) | T3 | no tool |

### 2.11 Reports and law: `P/reports`, `P/settings/law`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| RP1 | reports | 8 reports (เวลาทำงาน · วันลา · OT · สรุปเงินเดือนรายงวด/รายปี · ภาษีและประกันสังคมรายเดือน/ทั้งปี · เอกสารการจ่ายค่าจ้าง) | `loadReport` (reports/page.tsx:40) | `loadReport` | `reportAccessOf` | br | **reports.get** | — | T1 | |
| RP2 | reports | ทะเบียนลูกจ้าง | same | same | `reportAccessOf` | br | NO; `LEFT_OUT` forbids `register` | `reports.get` with `register` | T3 | statutory; never a national-id column through the API |
| RP3 | reports | ไฟล์ CSV / ไฟล์ Excel | route `P/reports/export/route.ts` → `reportExportGet` | | | | NO | add a `csv` renderer to `reports.get` (`Accept: text/csv`, as POS reports do). Do not do XLSX through the API | T1 (pay columns need pay scope) | |
| RP4 | reports | ใส่เลขประจำตัวประชาชนเต็มในไฟล์ทะเบียนลูกจ้าง **บันทึก** | `saveReportSettingsAction` reports-actions.ts:48 | `setReportSettings` | OWNER + `hr.payroll.read` (:52) | | NO | — | **NEVER** | turns on full national ids |
| RP5 | settings/law | LawTableView | `loadLawView` (law/page.tsx:33) | `H/law.ts` | `canManageHrSettings` | | NO | `law.get` · GET `/law` · read | T1 | |

### 2.12 Settings: `P/settings` (tabs shifts, leave, holidays, rules, pay, connect, life)

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| S1 | settings | read all settings: holidays, clock sites/policy, attendance/OT/LINE/labor/lifecycle policy | loaders at settings/page.tsx:127-140 (`listHolidays`, `listClockSites`, `getClockPolicy`, `getAttendancePolicy`, `getOtPolicy`, `linePolicyOf`, `getLaborSettings`, `getLifecyclePolicy` …) | various | `canManageHrSettings` (:115) | allBr | NO (only shifts and leave policies are exposed) | `settings.get` · GET `/settings` (+ GET `/holidays?year=`) · read | T1 | clock-site GPS: see the special-handling list |
| S2 | shifts | **เพิ่มกะ** | `createShiftAction` settings-actions.ts:170 | `createShift` | `hr.employee.create` (:33, :58) | unit of the row (`settingsRowUnit`) | NO | `shifts.create` · POST `/shifts` · write | T2 | |
| S3 | (no UI caller) | update shift | `updateShiftAction` :176 | `updateShift` | same | same | NO | `shifts.update` · PATCH `/shifts/{id}` · write | T2 | |
| S4 | shifts | ปิดใช้ (shift) | `archiveShiftAction` :188 | `archiveShift` | same | same | NO | `shifts.archive` · POST `/shifts/{id}/archive` · write | T2 | |
| S5 | leave | **เพิ่มประเภทการลา** | `createLeavePolicyAction` :197 | `createLeavePolicy` | same | same | NO | `leavePolicies.create` · POST `/leave-policies` · write | T2 | |
| S6 | (no UI caller) | update leave policy | `updateLeavePolicyAction` :203 | `updateLeavePolicy` | same | same | NO | `leavePolicies.update` · PATCH `/leave-policies/{id}` · write | T2 | |
| S7 | leave | ปิดใช้ (policy) | `archiveLeavePolicyAction` :215 | `archiveLeavePolicy` | same | same | NO | `leavePolicies.archive` · POST `/leave-policies/{id}/archive` · write | T2 | |
| S8 | leave | **เพิ่มประเภทนี้** (legal preset) | `addLeavePresetAction` leave-presets-actions.ts:12 | `addLeavePreset` | `hr.employee.create` | allBr | NO | `leavePolicies.addPreset` · POST `/leave-policies/presets` · write | T2 | |
| S9 | holidays | **เพิ่มวันหยุด** | `upsertHolidayAction` :225 | `upsertHoliday` | same | row unit | NO | `holidays.put` · PUT `/holidays/{id?}` · write | T2 | |
| S10 | holidays | ลบ (holiday) | `deleteHolidayAction` :242 | `deleteHoliday` | same | row unit | NO | `holidays.delete` · DELETE `/holidays/{id}` · write | T2 | |
| S11 | holidays | ใส่วันหยุดราชการปี {year} | `applyHolidayPresetAction` :252 | `applyHolidayPreset` | same | allBr | NO | `holidays.applyPreset` · POST `/holidays/preset` · write | T2 | |
| S12 | rules | clock site **บันทึก** (GPS, radius, PDPA acknowledgement) | `saveClockSiteAction` :266 | `saveClockSite` | same; service also checks `canManageClockSettings` | row unit | NO | `clockSites.put` · PUT `/clock-sites/{unitId}` · write | T2 | the PDPA acknowledgement must stay a human step; consider REST only |
| S13 | rules | **บันทึกรอบลงเวลา** | `saveClockPolicyAction` :278 | `saveClockPolicy` | same | allBr | NO | `clockPolicy.put` · PUT `/settings/clock` · write | T2 | |
| S14 | rules | **บันทึกการตัดสินผล** | `saveAttendancePolicyAction` attendance-actions.ts:54 | `saveAttendancePolicy` | `hr.employee.create` | allBr | NO | `attendancePolicy.put` · PUT `/settings/attendance` · write | T2 | |
| S15 | rules | **บันทึกกฎ OT** | `saveOtPolicyAction` ot-actions.ts:84 | `saveOtPolicy` | `hr.employee.create` | allBr | NO | `otPolicy.put` · PUT `/settings/ot` · write | T2 | |
| S16 | shifts | ค่าแรงต่อยอดขาย **บันทึก** | `saveLaborSettingsAction` labor-actions.ts:29 | `setLaborSettings` | `hr.employee.create` | allBr | NO | `laborSettings.put` · PUT `/settings/labor` · write | T2 | |
| S17 | life | **บันทึกค่าตั้ง** | `saveLifecyclePolicyAction` lifecycle-actions.ts:122 | `saveLifecyclePolicy` | service viewer (shop-wide) | allBr | NO | `lifecyclePolicy.put` · PUT `/settings/lifecycle` · write | T2 | includes the automatic "revoke SHARK account" behaviour |
| S18 | connect | LINE settings **บันทึก** | `saveLinePolicyAction` line-actions.ts:42 | `saveLineNotifyPolicy` | service (allBr) | allBr | NO | `linePolicy.put` · PUT `/settings/line` · write | T2 | |

### 2.13 API keys: `P/settings/ApiKeysCard.tsx`

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| K1 | settings | key list | `listHrApiKeysAction` api-key-actions.ts:39 | `listHrApiKeys` | OWNER + `api.*` | | NO | `apiKeys.list` · GET `/api-keys` · read | T3 | |
| K2 | settings | **สร้างคีย์** | `issueHrApiKeyAction` :50 | `issueHrApiKey` (keys.ts) | OWNER + `api.key.create` | | NO | — | **NEVER** | a key minting keys; the payroll consent must come from a human |
| K3 | settings | เพิกถอน → ยืนยันเพิกถอน | `revokeHrApiKeyAction` :65 | `revokeHrApiKey` | OWNER + `api.key.revoke` | | NO | `apiKeys.revoke` · DELETE `/api-keys/{id}` · danger | T3 | |

### 2.14 Employee self-service: `M/*` (and the LINE linking on the profile page)

All of these depend on the **person**: `selfActorOf` (self.ts:94) / `employeeOfUser`. An HR API key has no person (`userId: null`), so these ops only make sense for a person actor. That means either a confirmed AI proposal, or a future key bound to a user. MCP today authenticates by key with no person (`ai/actor.ts:82-91`).

| # | screen | operation | server action | service fn | RBAC | scope | covered? | proposed op | tier | notes |
|---|---|---|---|---|---|---|---|---|---|---|
| M1 | วันนี้ / ตาราง / ฉัน | today, week, balances, documents, requests, leave form, shifts ahead, punches, stock requests | `mySelf`, `myToday`, `myWeek`, `myBalances`, `myRequests`, `myLeaveForm`, `myShiftsAhead`, `myCorrectablePunches`, `myStockRequests`, `myDocuments` (`H/self.ts`) | same | self | self | NO | `me.get` · GET `/me` (+ `/me/week`, `/me/requests`) · read | T1 | |
| M2 | เงินเดือน | slips list / slip / history | `mySlips`, `mySlip`, `mySlipHistory` | `H/payslip.ts` | self | self | NO | `me.payslips.list/get` · GET `/me/payslips[/{runId}]` · read | T1 | |
| M3 | เงินเดือน | my salary and tax certificates | `listMySalaryCertificates`, `listMyTaxCertificates` | | self | self | NO | `me.certs.list` · GET `/me/certificates` · read | T1 | |
| M4 | slip | ดาวน์โหลด PDF | route `M/pay/[runId]/pdf` → `myPayslipPdfGet` | | self | self | NO | `me.payslips.pdf` · read (binary) | T1 | no tool |
| M5 | pay | ดาวน์โหลด PDF (salary cert, 50 ทวิ) | routes `M/salary-cert/[certId]` → `mySalaryCertGet`; `M/tax-cert/[certId]` → `myTaxCertGet` | | self | self | NO | `me.certs.pdf` · read (binary) | T1 | no tool |
| M6 | คำขอ | leave preview | `myLeavePreviewAction` self-actions.ts:24 | `self.myLeavePreview` | self | self | NO | `me.leaves.preview` · POST `/me/leaves/preview` · read | T1 | |
| M7 | คำขอ | swap targets | `mySwapTargetsAction` :28 | | self | self | NO | `me.swaps.targets` · GET `/me/swaps/targets?fromEntryId=` · read | T1 | |
| M8 | วันนี้ | ลงเวลาเข้า / ออก / เริ่มพัก | `selfClockAction` :34 | `self.selfClock` | self | self + site GPS | NO | — | **NEVER** | clocking needs the person to be physically present (GPS) |
| M9 | คำขอ | ยื่นลา **ส่งคำขอ** | `selfRequestLeaveAction` :38 | `self.selfRequestLeave` | self | self | NO | `me.leaves.create` · POST `/me/leaves` · write | T1 | includes the reason field (unlike `leaves.create`) |
| M10 | คำขอ | ยกเลิกคำขอ (leave) | `selfCancelLeaveAction` :42 | | self | own | NO | `me.leaves.cancel` · write | T1 | |
| M11 | คำขอ | ขอ OT | `selfRequestOtAction` :46 | | self | self | NO | `me.ot.create` · write | T1 | |
| M12 | คำขอ | ยกเลิก (OT) | `selfCancelOtAction` :50 | | self | own | NO | `me.ot.cancel` · write | T1 | |
| M13 | คำขอ | ขอเปลี่ยนกะ | `selfRequestSwapAction` :54 | | self | self | NO | `me.swaps.create` · write | T1 | |
| M14 | คำขอ | รับกะ / ไม่รับ | `selfRespondSwapAction` :58 (and `respondSwapAction`) | | counterparty | self | NO | `me.swaps.respond` · write | T1 | |
| M15 | คำขอ | ยกเลิก (swap) | `selfCancelSwapAction` :62 (and `cancelSwapAction`) | | own | own | NO | `me.swaps.cancel` · write | T1 | |
| M16 | คำขอ | ขอแก้เวลา | `selfRequestCorrectionAction` :66 (and `requestMyCorrectionAction`) | | self | self | NO | `me.corrections.create` · write | T1 | |
| M17 | คำขอ | ยกเลิก (correction) | `selfCancelCorrectionAction` :70 | | own | own | NO | `me.corrections.cancel` · write | T1 | |
| M18 | คำขอ | เบิกล่วงหน้า **ส่งคำขอ** | `selfRequestAdvanceAction` :74 | `self.selfRequestAdvance` | self | self | NO | `me.advances.create` · write | T1 (it is a money request: confirm the tier) | |
| M19 | คำขอ | ยกเลิก (advance) | `selfCancelAdvanceAction` :78 | | own | own | NO | `me.advances.cancel` · write | T1 | |
| M20 | ฉัน | **รับทราบ** (review note) | `selfAcknowledgeNoteAction` :82 (and `acknowledgeReviewNoteAction` lifecycle-actions.ts:81, no UI caller) | | self | self | NO | `me.notes.ack` · write | T1 | |
| M21 | เงินเดือน | หนังสือรับรองเงินเดือน **ส่งคำขอ** | `requestSalaryCertAction` payslip-actions.ts:31 | `requestSalaryCertificate` | self | self | NO | `me.salaryCerts.request` · write | T1 | redirect |
| M22 | เงินเดือน | ยกเลิกคำขอ (cert) | `cancelSalaryCertRequestAction` :40 | `cancelMySalaryCertRequest` | own | own | NO | `me.salaryCerts.cancel` · write | T1 | |
| M23 | ฉัน | **ขอรหัสผูก LINE** | `issueMyLineCodeAction` platform/hr-line-actions.ts:7 | `issueHrLineCode` | self | self | NO | — | **NEVER** | one-time link secret |
| M24 | ฉัน | ยกเลิกการผูก LINE | `unlinkMyLineAction` line-actions.ts:22 | `unlinkMyLine` | self | self | NO | `me.line.delete` · write | T1 | |
| M25 | ฉัน | LINE status | `myLineStatusAction` platform:15 | | self | self | NO | fold into `me.get` | T1 | |

### 2.15 Controls that are UI state only (do not expose)

These change `searchParams` or client state only:
- tabs, sub-nav and chips (`?view=`, `?tab=`, `?type=`, `?unit=`, `?age=`, `?cursor=`, `?week=`, `?day=`, `?month=`, `?emp=`, `?page=`, `?q=`, `?ended=1`)
- GET filter forms (สาขา / ดู, ช่วงเวลา / แสดง, ปีภาษี / ดูตัวอย่าง, the bank and filing "ดูตัวอย่าง" option forms, stock search)
- kiosk name buttons and keypad (ล้าง / ลบ)
- select-all checkboxes
- TemplateRowsEditor buttons (เลื่อนขึ้น / ลง / ลบ / เพิ่มรายการ)
- roster mobile day tabs and rule highlight
- the ApiKeysCard "เสร็จแล้ว" button
- confirm-dialog cancel buttons
- every plain link (เปิดโปรไฟล์เต็ม, ดูสลิป, ไปที่ประวัติรอบจ่าย …)

The payslip page `/app/sys/{id}/payroll/{run}/slip/{emp}` sits **outside** `hr/` and was **not read**.

---

## 3. Special handling

**NEVER expose**
- E4: sensitive profile fields
- E17: setting a PIN
- A9: kiosk PIN clock
- A10: mobile GPS clock
- A11: POS clock
- M8: self GPS clock
- L10: leave attachment (medical)
- RP4: "full national id in the register" switch
- K2: issuing keys
- M23: LINE link code

L9 (attach leave file) is disabled in the product and should also be left out.

**REST only, never an AI tool**
- F3: filing person (national id)
- E5, E15, E16: documents
- E26 and RP2: the register
- every binary output: B6, F8, F9, C5, M4, M5

**Binary outputs**
- Other modules do not expose files as tools. Tool results are capped at about 8 KB, and MCP has no resource or download path.
- Through REST, files travel as base64 in JSON: account `etax.file` returns `contentBase64` (`src/lib/modules/account/api/ops/etax.ts:205-218`).
- CSV is a renderer on the op: `csv` / `csvAlways`, `src/lib/api/op.ts:84-90`, rendered by `csvResponse` in `respond.ts:170`.
- Proposal for HR:
  - PDFs and bank/filing files as `{filename, contentType, contentBase64}` on GET ops, REST only, with an audit row (as `auditPayRead` does, `H/api/actor.ts:106`);
  - report CSV through `reports.get` with `Accept: text/csv`;
  - no XLSX.
- The existing routes guard against router prefetch (`isRouterFetch`, `notGet`); a REST op does not need that.

**Device- or PIN-bound flows:** A9, A11, M8, plus E17 (rate-limit bucket per user).

**Free text that may hold medical or private content:** leave `reason` (already dropped by `leaves.create`), correction and OT reasons, review notes (E7, E20), offboarding notes (E19).

**Money audit:** every pay read must audit the way `reports.get` does (`ops/reports.ts`: `auditPayRead`).

---

## 4. Answers to A and B

### A. Actions that cannot be called from an op, and what to call instead

| Pattern | Actions | Call this service directly |
|---|---|---|
| **`redirect()` as the result** | bank-files `generateBankFileAction`; all 6 filings actions; payslip-actions (5); reports-actions (2); payroll-opening (5); lifecycle-actions (6 via the helper at `:32`); stock-charge (3 via `back()`, `:58`); `removeEmployeeAction` (conditional, actions.ts:210) | `generateBankFile`, `saveFilingProfile`, `saveFilingPerson`, `generateFiling`, `issueTaxCertificate`, `issueTaxCertificatesBulk`, `voidTaxCertificate`, `requestSalaryCertificate`, `cancelMySalaryCertRequest`, `issueSalaryCertificate`, `rejectSalaryCertRequest`, `voidSalaryCertificate`, `saveRegisterFields`, `setReportSettings`, `saveOpeningYtd`, `saveOpeningYtdBulk`, `offboardEmployee`, `addReviewNote`, `startChecklist`, `setTaskDone`, `confirmProbation`, `saveLifecyclePolicy`, `requestStockCharge`, `withdrawStockCharge`, `markStockRefundRepaid`. All take `(ctx, viewer, input)` and return `{ok, code/reason}` |
| **useActionState signature `(…, prev, FormData)`** | `saveEmployeeProfileAction`, `setPinAction`, `kioskClockAction`, `bulkDecideLeaveAction`, `requestAdjustmentAction`, `createPayrollRunAction`, the 4 OT actions | `saveEmployeeProfile`, `setPin`, `bulkDecideLeave` / `decideLeaveAs`, `requestAdjustment`, `createPayrollRun`, `requestOt` / `decideOtRequest` / `revokeOtRequest` / `cancelOtRequest` |
| **FormData-only input** | most of the rest | object input exists only in `roster-actions` (rosterOpCore), `self-actions`, `api-key-actions`, `inbox-actions` and `hr-link-actions` |
| **`requireTenant()` / cookie session** | every action. `getTranslations` / `getLocale`: actions.ts:295 and reports-actions.ts:43, :57. `cookieDeviceId`: pos/hr-link-actions.ts:44 | — |
| **`revalidatePath`** | every non-redirect writer (e.g. actions.ts:100) | harmless to skip in an op |
| **Gate lives in the action, not the service** (as far as the action code shows; service bodies not read in full) | the older `service.ts` writers: `createEmployee`, `updateEmployee`, `setEmployeeActive`, `addEmployeeDoc`, `removeEmployeeDoc`, `setSchedule`, `clock`, `decideLeave`, `bulkDecideLeave`, `setPin`; and payroll `setSalaryProfile`, `createPayrollRun`, `approveRun`, `markPaidRun`, `reverseRun`, `requestAdjustment`, `decideAdjustment`, `cancelAdjustment`, `deleteDraftRun`, `recomputeDraftRun`, `moveStrandedAdjustment` | These take `(ctx, …, userId/actor)` and **do not take a viewer**. The RBAC key, branch target (`hrTarget` / `payTarget`), pay check and all-branches check live in the action (`actions.ts:65-92`, `payroll-actions.ts:42-77`). Ops must re-implement these gates, or better, extract `xxxAs(ctx, viewer, …)` wrappers like `decideLeaveAs` (leave.ts:945) |
| **Viewer-gated services** (safe to call from an op once a correct viewer exists) | | `requestCorrection` / `decideCorrection` / `cancelCorrection`; OT; `requestSwap` / `decideSwap`; settings-actions services; `recomputeAttendanceDay`; `saveAttendancePolicy`; `syncAttendanceDeductions`; work-entries; lifecycle; bank; filings; opening; salary certs; stock; `createPayrollRunV2`; `confirmBranchHours`; `setPayrollEngine` / Book / PayAccount / Posting; `decideInbox`; `rosterOpCore` (takes the auth shape) |

### B. Viewers, and whether today's key viewer can be used for writes

- **Service signatures that take a viewer or membership:** `HrViewer` = `{role, unitAccess, permissions, userId}` (privacy.ts:24-32). Used by correction, ot, swap (`actorOf`), settings, judge, attendance-pay, work-entries, labor, lifecycle (`LifeViewer`, lifecycle.ts:31), bank-files, filings, payroll-opening, payslip, stock-charge, inbox, roster-board, leave `decideLeaveAs` and `leaveDetailsMany`, and the v2 payroll fns. Self-service fns take `SelfActor` (self.ts:94). `giveBackClaim` re-reads the DB membership of `userId` (payroll.ts ~3982).
- **How the 14 ops build a viewer:**
  - `hrKeyViewer(actor)` gives a synthetic STAFF with `unitAccess ["*"]` and `userId "apikey:<keyId>"`;
  - `hrIssuerViewer` gives the real OWNER membership of the issuer (reports and payslips only);
  - the only write (`leaves.create`) passes `actorUserId: hrIssuerId(actor)` to `requestLeave` (ops/leave.ts:142-160).
- **Why that is not good enough for write ops:**
  1. **Audit actor is wrong.**
     - Viewer services write `actorType: viewer.userId ? "USER" : "SYSTEM", actorId: viewer.userId` (lifecycle.ts:279, ot.ts:187).
     - With `hrKeyViewer` that records a USER row whose id is `"apikey:…"`, which is not a user.
     - Columns such as `decidedById` and `requestedByUserId` probably have foreign keys to User. That was not verified against the Prisma schema; check it before using the synthetic id.
     - The core already writes its own `API_KEY` audit row per write op (`src/lib/api/run.ts:115-129`). The service-level actor must therefore be a real user: either the issuer (today's `leaves.create` pattern) or, for AI proposals, the confirming person.
  2. **Role and branch are wrong.**
     - The synthetic viewer is STAFF with `["*"]`, so every branch check passes (all branches).
     - Role-based checks fail: OWNER-only settings (engine, book, posting, attendance-pay, report settings, bank/filing profile), MANAGER `confirmBranchHours`, and `isDecider` / `isManagerReader` (correction.ts:103-107) need a real role or key.
     - If the issuer viewer is used instead, every key acts as OWNER, so the key's **scope must be checked first in the op** (`actor.can(action)`).
     - Recommended: issuer's membership (OWNER) ∩ key scopes, with `unitAccess` from the issuer.
  3. **Self-approval.**
     - Services refuse when the decider is the filer or the linked employee: correction.ts:450, lifecycle.ts:410, and `decideLeave` (comment at service.ts:639-645).
     - Every key write runs as the issuer's userId. So a request filed through a key and then decided through the same key (same issuer) is refused as self-decision. That is a safe default, but it means one key cannot "file and approve".
     - The owner's own leave is auto-approved, which is why `leaves.create` refuses owner leave (ops/leave.ts:106, :137).
  4. **Self-service has no person.** `/me` ops cannot run under an HR key. MCP keys (`aiApiKeyActor`) carry no `createdById` at all (ai/actor.ts:82-91), so `assertHrIssuer` would fail for **every** MCP call routed to HR REST ops. Step 0 in section 1 fixes that.

---

## 5. (C) Tests and scripts that will break

| File:line | Assertion | Breaks when |
|---|---|---|
| `scripts/qc-hr-h4.8-lib.mts:8-10` | `OPS` = 14 pinned `[id, method, path, action, rate]` | any op is added |
| `scripts/qc-hr-h4.8-lib.mts:34` | `LEFT_OUT = /approv\|decid\|reject\|clock\|punch\|correction\|swap\|overtime\|\/ot\b\|payroll\|bank\|filing\|50\|cert\|pdf\|csv\|xlsx\|register\|pin\b\|document\|webhook\|labou?r\|opening\|ytd\|employees\/\{employeeId\}\/(?!payslips…/` | almost every proposed path |
| `scripts/qc-hr-h4.8.mts:164` | `if (HR_OPS.length !== OPS.length)` | op count changes |
| `scripts/qc-hr-h4.8.mts:174` (per the subagent; I read :164 and :186 only) | `op.tool` must be falsy (`module/audit/tool`) | any `tool` is declared |
| `scripts/qc-hr-h4.8.mts:186` | `chk("S2", …, "14 pinned ops")` | |
| `scripts/qc-hr-h4.8.mts:191` | S3 `oneWrite: srt(writes) === "POST /leaves"` and no `LEFT_OUT` match | any second write |
| `scripts/qc-hr-h4.8.mts:278` | P2: the OpenAPI (method, path) set equals OPS (`"14 operations"`) | |
| `scripts/qc-hr-h4.8.mts:286` | P3: `doc: lists(doc) === 14, ep: lists(ep) === 14, noExtra…` | the docs and endpoints lists grow |
| `scripts/qc-hr-h4.8.mts:290`, `:301` (per the subagent) | P4: every curl in the skill matches an op, SKILL.md ≤ 14 KB. P5: every path appears in `/developers/hr.md` | docs not updated |
| `scripts/qc-hr-h4.8.mts:716` | A7b `n: q14.length === 14` (issuer-demotion matrix) | |
| `scripts/qc-hr-h4.8.mts:451` (per the subagent) | A2: the 7 keys × 22 requests matrix | |
| `scripts/qc-hr-h4.8-lib.mts:30-32` | `QUERY_OK` and `POST_FIELDS` allow-lists | new query or body fields |
| `scripts/qc-hr-h4.3.mts:130-134` | `hrNew = names /^hr_/ minus hr_decide_leave, hr_create_employee` must equal the 6 pinned tools | **any new `hr_*` tool name**. This conflicts with the core naming rule (`src/lib/api/op.ts:35-37`, tool names start with the module name) |
| `scripts/qc-hr-h4.3.mts:143-155` (per the subagent) | `assertSkillRegistryComplete()` must not throw | new tools missing from skills.ts |
| `scripts/qc-hr-h4.3-lib.mts:194`, `~247-280` (per the subagent) | S1.6 freezes ai/actor.ts, ai/service.ts, persona, the pos/account/crm modules, prisma, core/permissions.ts and package.json. S1.7 requires every hunk in ai/tools, tool-access, kind-tables, proposals, plans, skills… to carry a ticket marker (`HR H\d+\.\d+` …) | edits to those files without the marker; edits to `core/permissions.ts` (new HR keys) |
| `scripts/qc-ai-skills.mts:40`, `:79`, `:92` (per the subagent) | SK-1.1; skill index < 1,500 characters; English summaries | |
| `scripts/qc-ai-tools-batch-b.mts:77` (per the subagent) | `toolRegistry().length === reg.size` (unique names) | |
| `scripts/qc-hr-h1.3.mts` ~:843 (per the subagent) | S6.1 scans `src/lib/ai` for new readers of sensitive HR fields | a tool reading ytd/law fields |
| `scripts/fitness.mts` | no HR F13 block yet | (one should be added) |
| `scripts/gen-hr-api-docs.mts` | used by the P3 `--check` | must be re-run |

---

## 6. (D) Proposed build tickets (in dependency order)

| Ticket | Contents | New ops | Tiers |
|---|---|---|---|
| **HRAPI-0 Foundation** (no new ops) | Actor/viewer for writes (issuer ∩ key scopes; person actor for user/assistant); lift the `tool` ban; `H/api/tools.ts` bridge + proposals / tool-access / skills / mcp / general-key-gate / plans glue; new scopes and bundles (keys.ts, scopes.ts, ApiKeysCard); base64 file and CSV conventions; rewrite the qc-hr-h4.8 pins as a ratchet; resolve the qc-hr-h4.3 S1.2 naming rule; add an F13 HR fitness block; add `tool` to the existing 13 reads | 0 (+13 tools) | — |
| **HRAPI-1 Core reads** | E3 (filter), E6, E7, E8, E9, A3, A4, A5, A6, R3, R14, L4, O1, I1, RP5, S1 (+ holidays), RP3 (CSV renderer) | 16 | T1 |
| **HRAPI-2 Day-to-day writes** | R4–R8 (5), A13, A16, O2, O5, R10, L6, E21, E22 | 13 | T1 |
| **HRAPI-3 Decisions** | L7, L8, A15, O3, O4, R13, I2, R9, A8, A12 | 10 (+1 if `requests.decideBatch` is split by type) | T2 |
| **HRAPI-4 Employee master + sensitive** | E10, E11, E12, E14, E18, E19 (covers E13), E20, E23, E24, E25; sensitive, REST-only: E5, E15, E16, E17 (clear), E26/RP2, K1, K3 | 17 | T2 / T3 |
| **HRAPI-5 Settings** | S2–S18, P40 | 18 | T2 |
| **HRAPI-6 Payroll reads + prep** | P1–P6, P31, P34, A7, B1, F1, C1, P25, P18 | 14 | T1 / T2 |
| **HRAPI-7 Payroll runs + settings** | P8, P11 (engine 1 folded in), P12, P13, P14 (+ P15 `yearChoice`), P16, P17, A17, P26, P27, P35–P39 | 15 | T3 |
| **HRAPI-8 Adjustments, stock, opening YTD** | P19–P24, P28–P30, P32, P33 | 11 | T3 |
| **HRAPI-9 Statutory + files** (REST-only for the binaries) | B2–B6, F2–F9, C2–C5 | 17 | T2 / T3 |
| **HRAPI-10 Self-service reads** (person actor) | M1 (3 paths), M2 (2), M3, M4, M5 (2), M6, M7 | 11 | T1 |
| **HRAPI-11 Self-service writes** (person actor) | M9–M22, M24 | 15 | T1 |

That is about **157 new ops**. HRAPI-10 and HRAPI-11 should wait until a person-bound key (or OAuth) exists; until then, the only route to self-service is AI proposals confirmed by that person. If you want at most 10 tickets, merge HRAPI-10 and HRAPI-11 (26 ops) or drop the "+ sensitive" half of HRAPI-4.

---

## 7. (E) Totals

| Area | Capabilities | Covered today | NEVER / skip | Missing T1 | Missing T2 | Missing T3 |
|---|---|---|---|---|---|---|
| Employees (E) | 26 | 3 (E1, E2 REST; E10 AI) | 1 | 7 | 10 | 5 |
| Attendance (A) | 18 | 2 | 3 | 9 | 3 | 1 |
| Roster / swaps (R) | 14 | 3 (R1, R2 REST; R3 AI) | 0 | 9 | 2 | 0 |
| Leave (L) | 10 | 5 (L1, L2, L3, L5 REST; L7 AI) | 2 | 2 | 1 | 0 |
| OT (O) | 5 | 0 | 0 | 3 | 2 | 0 |
| Inbox / approvals (I) | 3 | 1 (I3 generic AI) | 0 | 1 | 1 | 0 |
| Payroll (P) | 40 | 1 (P7) | 0 | 8 | 3 | 28 |
| Bank (B) | 6 | 0 | 0 | 1 | 2 | 3 |
| Filings (F) | 9 | 0 | 0 | 1 | 0 | 8 |
| Salary certificates (C) | 5 | 0 | 0 | 1 | 1 | 3 |
| Reports / law (RP) | 5 | 1 | 1 | 2 | 0 | 1 |
| Settings (S) | 18 | 0 | 0 | 1 | 17 | 0 |
| API keys (K) | 3 | 0 | 1 | 0 | 0 | 2 |
| Self-service (M) | 25 | 0 | 2 | 23 | 0 | 0 |
| **Total** | **187** | **16** (12 REST, 4 AI-only) | **10** | **68** | **42** | **51** |

Partial coverage is counted as missing: E20 (`hr_flag_pattern`) and R6 (`hr_draft_roster`). `units.list` is a REST helper with no row of its own.

**Not verified**
- Whether `roster.list` returns unpublished entries.
- Whether `decidedById` / `requestedByUserId` are foreign keys to User.
- The service bodies of the older `service.ts` and `payroll.ts` writers, i.e. whether they re-check RBAC. My reading comes from the action code and comments only.
- The `/app/sys/{id}/payroll/{run}/slip/{emp}` page.
- The full field list of `EmployeeProfileForm.tsx` (lines 43-190).
- The overview / hub page.
- The roster-ui grid sections (a grep found no further actions there).
- Assertions marked "(per the subagent)" in section 5.
