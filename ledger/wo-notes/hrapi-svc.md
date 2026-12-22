# HRAPI-SVC — ตัวห่อบริการที่มีด่าน (viewer-gated) ของงานบุคคล

สาขา `wip/hr-api-svc` · ฐาน 6a245b197 (origin/main 93133f7fb + บันทึก) · ยังไม่ push
ไฟล์ใหม่ (`src/lib/modules/hr/`): `action-gates.ts` · `gated-common.ts` · `employees-gated.ts` · `attendance-gated.ts` · `leave-gated.ts` · `payroll-gated.ts` · ข้อสอบ `scripts/qc-hr-api-svc.mts` + `-lib.mts`
ไฟล์เดิมที่แตะ: `actions.ts` / `payroll-actions.ts` (ย้ายตัวช่วยออก แล้ว import กลับ — ตัวฟังก์ชันเดิม) · `payroll.ts` (เติมคำว่า `export` หน้า `runEngineVersion` คำเดียว)

## 1. ผลการยืนยันข้อสันนิษฐานของ inventory §4A
- **จริง**: บริการเก่าทุกตัวในรายการไม่ตรวจคีย์/สาขา/การเห็นเงินเดือน/ทุกสาขาเลย (อ่านตัวฟังก์ชันครบ) — มีเฉพาะกติกา "ของตัวเอง/คนยื่น≠คนอนุมัติ/สถานะ" ใน `decideLeave`, `decideAdjustment`, `cancelAdjustment`, `moveStrandedAdjustment`, `approveRunV2`
- 🔴 **ผิด 1 ตัว**: `createPayrollRunV2` อยู่ในแถว "Viewer-gated services" แต่ตรวจแค่ "เห็นเงินเดือน" — **ไม่ตรวจ `hr.payroll.create` และไม่ตรวจทุกสาขา** (action ตรวจทั้งคู่) ⇒ ผู้มีแต่ `hr.payroll.read` หรือผู้จำกัดสาขาสร้างรอบทั้งร้านได้ถ้า op เรียกตรง · พิสูจน์ในข้อ `X.v2ServiceGap` · ใช้ `createPayrollRunAs`
- เพิ่มจากรายการในใบงาน (ด่านอยู่ใน action เหมือนกัน): `saveEmployeeProfile` · `requestLeave` · ล้าง PIN (`setPin("")`) · รอบจ่ายรุ่น 2 ทั้งชุด (`recomputeDraftRun`/`approveRun`/`markPaidRun`/`reverseRun` ผ่าน action V2 + เลือกปีภาษี)

## 2. สัญญาร่วม
- `xxxAs(ctx, viewer: HrViewer, input)` → `{ ok:true, … } | { ok:false, code, reason? }` · ไม่โยนเมื่อปฏิเสธ · ข้อผิดพลาดไม่คาดคิดยังโยน (op → 500) ยกเว้นตัดสิน/ลบรายการเงินที่คืน `UNEXPECTED` เหมือน action
- `reason` = ข้อความไทยคงที่ของบริการเดิม (มีเมื่อส่งต่อผู้ใช้ได้) · `INVALID_INPUT` ให้ `reason` = ชื่อช่องแรกที่ผิด · `RATE_LIMITED` ให้ `reason` = วินาทีที่ต้องรอ
- 🔴 **ผู้เรียกต้องรับประกันว่า `viewer` เป็นสมาชิกจริงของ `ctx.tenantId`** (ตัวห่อไม่อ่าน Membership ซ้ำ) — ทำได้สองทาง:
  1. op ของ API/MCP: `viewer = await hrOpViewer(actor)` และ `ctx = { tenantId: actor.tenantId, systemId: actor.systemId }` จาก **actor ตัวเดียวกัน** (`hr/api/actor.ts` บน `wip/hr-api-full`) — อ่านโค้ดแล้ว: คีย์ = อ่าน Membership ของผู้ออกคีย์ในร้านนั้นและต้องยังเป็น OWNER · คน = ผลของ `loadHrPerson(tenantId, …)` (Membership ที่ยอมรับแล้ว) · actor แปลกปลอม = 403
     ⚠️ ทางคน: Membership ถูกอ่านตอน**สร้าง** actor ไม่ใช่ตอนเรียก `hrOpViewer` ⇒ ผู้สร้าง actor (ทั้งตอนเสนอและตอนยืนยัน) ต้องส่ง tenantId เดียวกันให้ `loadHrPerson` และ `hrPersonActor` และห้ามเก็บ actor ข้ามคำขอ · ห้ามใช้ `hrReadViewer` กับตัวห่อ (คีย์ได้ `apikey:…` ⇒ ACTOR_REQUIRED)
  2. ผู้เรียกอื่น: `assertViewerOfTenant(ctx, viewer)` ใน gated-common.ts (1 คำสั่ง · null = ผ่าน · ไม่ผ่าน = ACTOR_REQUIRED) — ตรวจแถวที่ยอมรับแล้วและบทบาทตรงกัน (ไม่เทียบคีย์/สาขา)
  - ตัวห่อตรวจเองว่า `ctx.systemId` เป็นระบบ HR ของร้านนั้น (`hrTargetOwned`)
- `viewer.userId` ว่าง / `apikey:…` = `ACTOR_REQUIRED` ทุกตัว (R2)
- ลำดับ: คนจริง → คีย์ระดับร้าน → schema → ระบบ/แถวเป็นของร้าน → สาขา/ขอบเขตค่าจ้าง → คีย์ ณ สาขา → บริการ
- รหัสด่านร่วม: `FORBIDDEN` `ACTOR_REQUIRED` `INVALID_INPUT` `NOT_FOUND` `OTHER_BRANCH` `BRANCH_UNASSIGNED` `BRANCH_REQUIRED` `BRANCH_NOT_FOUND` `ALL_BRANCHES_REQUIRED` `NOT_FOUND_OR_PAY_SCOPE` `REFUSED` (บริการปฏิเสธโดยไม่มีรหัสเฉพาะ — อ่าน reason)
- บริการเก่าหลายตัวคืนแต่ข้อความไทย ⇒ รหัสมาจากตารางต้นข้อความใน `*-gated.ts` · แก้ข้อความในบริการแล้วไม่แก้ตาราง = ได้ `REFUSED` (ไม่ใช่ผ่าน) · ข้อสอบตรวจรหัสที่ใช้บ่อย ไม่ครบทุกแถวของตาราง

## 3. เมนู — ตัวห่อใหม่ 37 ตัว (เขียน 28 · อ่าน 9)
"บ้าน" = สาขาประจำเท่านั้น · "บ้าน/ยืม" = รวมยืมตัวที่ครอบวันนั้น · "เห็นเงินเดือน" = OWNER หรือ `hr.payroll.read` (MANAGER ไม่ผ่านเอง)

### พนักงาน — `employees-gated.ts` (9 + อ่าน 1)
| ฟังก์ชัน · schema | ด่าน | รหัสเฉพาะ | action ที่เลียน |
|---|---|---|---|
| `createEmployeeAs` · `createEmployeeInput` | `hr.employee.create` · สาขาปลายทาง (ว่าง = ทุกสาขาเท่านั้น) | NAME_INVALID | actions.ts:75 `createEmployeeAction` |
| `updateEmployeeAs` · `updateEmployeeInput` | คีย์เดียวกัน · บ้าน | NAME_INVALID | :145 `updateEmployeeAction` |
| `removeEmployeeAs` · `employeeIdInput` | คีย์ · บ้าน · ไม่ใช่ตัวเอง (บริการ) | SELF · ALREADY_ENDED · REVOKE_OWNER · REVOKE_MANAGER · KEEP_ACCESS · END_BEFORE | :165 `removeEmployeeAction` |
| `restoreEmployeeAs` · `employeeIdInput` | คีย์ · บ้าน | STATUS_ENDED | :185 `restoreEmployeeAction` |
| `saveEmployeeProfileAs` · `saveEmployeeProfileInput` | คีย์ · บ้าน · สาขาที่ย้ายไป · ช่องอ่อนไหวเฉพาะผู้เห็นเงินเดือน (คนอื่นถูกตัดทิ้ง คืนใน `ignored`) | DATE_INVALID · END_BEFORE_START · NAME_* · NATIONAL_ID_INVALID · รหัส remove (+`profileSaved:true`) | :214 `saveEmployeeProfileAction` |
| `addEmployeeDocAs` · `addEmployeeDocInput` | คีย์ + เห็นเงินเดือน · บ้าน | URL_INVALID · TITLE_REQUIRED | :266 `addEmployeeDocAction` |
| `removeEmployeeDocAs` · `removeEmployeeDocInput` | เหมือนบน (เจ้าของเอกสารจาก DB) | — | :286 `removeEmployeeDocAction` |
| `clearEmployeePinAs` · `employeeIdInput` | คีย์ · บ้าน · ถัง 10/10 นาทีเดียวกับหน้าจอ | RATE_LIMITED | :307 `setPinAction` |
| อ่าน `getWorkScheduleAs` · `employeeIdInput` | เปิดโปรไฟล์ได้ (`hrAccessOf.openProfile`) · บ้าน/ยืมวันนี้ | — (นอกสาขา = NOT_FOUND) | หน้า employees/[employeeId] แท็บตารางงาน |
| `setWorkScheduleAs` · `setWorkScheduleInput` | คีย์ · บ้าน (แทนที่ทั้งสัปดาห์) | TIME_RANGE | :571 `setWorkScheduleAction` |

### ลงเวลา — `attendance-gated.ts` (1)
| `clockForEmployeeAs` · `clockForEmployeeInput` | `hr.attendance.clock` **และ** `hr.employee.create` · บ้าน/ยืมวันนี้ | — (พ้นสภาพ = NOT_FOUND) | actions.ts:105 `clockAction` |
|---|---|---|---|

### ลา — `leave-gated.ts` (3)
| ฟังก์ชัน · schema | ด่าน | รหัสเฉพาะ | action |
|---|---|---|---|
| `requestLeaveAs` · `requestLeaveInput` | `hr.leave.request` · ยื่นแทนต้องมี `hr.employee.create`/`hr.leave.decide` + บ้าน/ยืม ณ วันเริ่ม (ไม่ผ่าน = FORBIDDEN) | คีย์ของ `hr.leave.requestMsg` เป็น UPPER_SNAKE (OVERLAP · BALANCE · ZERO_DAYS · LEAVE_RANGE · NO_EMPLOYEE …) | :394 `requestLeaveAction` |
| `decideLeaveGatedAs` · `decideLeaveInput` | `hr.leave.decide` · บ้าน/ยืม ณ วันเริ่มลา · ไม่ใช่ของตัวเอง · ไม่อยู่ในสายอนุมัติ | SELF_DECISION · STALE · IN_APPROVAL_CHAIN · DECIDED_BY_CHAIN · OWNER_REQUIRED · PAYROLL_APPROVED · BALANCE · OUT_OF_EMPLOYMENT · ALREADY_DECIDED · ⚠️ ZERO_DAYS_CANCELLED (ใบถูกยกเลิกจริงแล้ว) | :502 `decideLeaveAction` |
| `bulkDecideLeaveAs` · `bulkDecideLeaveInput` (≤100) | ต่อใบ = บน · `ok:true` แม้บางใบไม่ผ่าน (`failed[]` มีรหัส) | ต่อใบ | :531 `bulkDecideLeaveAction` |

### เงินเดือน — `payroll-gated.ts` (11 + อ่าน 8) ทุกตัวต้องเห็นเงินเดือน ยกเว้น `requestPayAdjustmentAs`
| ฟังก์ชัน · schema | ด่าน | รหัสเฉพาะ | action (payroll-actions.ts) |
|---|---|---|---|
| `setSalaryProfileAs` · `setSalaryProfileInput` | `hr.payroll.create` · บ้าน · ช่องที่ไม่ส่ง = คงเดิม (ข้อ 6) | BASE_SALARY_REQUIRED · OT_RATE_BELOW_LAW · OT_RATE_RECHECK · OT_RATE_NO_BASE | :58 `setSalaryProfileAction` |
| `createPayrollRunAs` · `createPayrollRunInput` | `hr.payroll.create` · ทุกสาขา · เลือกเครื่อง 1/2 เอง | DUPLICATE · PAYDATE · NO_PROFILE · NO_MEMBERS · VARIABLE_PAY · RUN_LIMIT · `Run2Code` | :106 `createPayrollRunAction` :487 `createPayrollRunV2Action` |
| `recomputePayrollRunAs` · `recomputePayrollRunInput` | เหมือนบน | NOT_DRAFT · DRAFT_HAS_JV · STALE · `Run2Code` | :426 `recomputeDraftRunAction` :503 `recomputeRunV2Action` |
| `deleteDraftPayrollRunAs` · `deleteDraftPayrollRunInput` | เหมือนบน | NOT_DRAFT · DRAFT_HAS_JV | :406 `deleteDraftRunAction` |
| `approvePayrollRunAs` · `approvePayrollRunInput` | `hr.payroll.approve` · ทุกสาขา · **ต้องส่ง `expect`** | STALE · NOT_DRAFT · NEGATIVE_NET · POST_FAILED · WORK_ENTRIES · ATTENDANCE_* · RECOMPUTE · รุ่น 2: SAME_PERSON · OWN_PAY · OT_OPEN · YTD_DRAFT · INPUTS_CHANGED | :162 `approvePayrollRunAction` :519 `approveRunV2Action` |
| `payPayrollRunAs` · `payPayrollRunInput` | `hr.payroll.pay` · ทุกสาขา · `yearChoice:"recalculate"` ต้องมี reverse+create ด้วย · 🔴 ลงบัญชี | NOT_APPROVED · ALREADY_PAID · PAY_ACCOUNT · PAY_DATE · PAY_YEAR_CHANGED · PAY_YEAR_REASON · POSTING · BOOK_GONE … | :230 `markPaidAction` :537 `payRunV2Action` · payroll-pay-year-actions.ts:25 `payRunV2YearAction` |
| `reversePayrollRunAs` · `reversePayrollRunInput` | `hr.payroll.reverse` · ทุกสาขา | ALREADY_REVERSED · NO_JV · BAD_STATUS · CARRY_BOUND · LATER_RUN · REFUND_BOUND · JV_REVERSE_FAILED | :211 `reverseRunAction` :552 `reverseRunV2Action` |
| `requestPayAdjustmentAs` · `requestPayAdjustmentInput` | `hr.payadjust.request` · บ้าน/ยืมวันนี้ · คำตอบถูกกรองเหมือนหน้าจอ (`amountSatang` เฉพาะผู้ดูยอด) | NOT_AVAILABLE (รหัสกลาง — ห้ามอธิบายเพิ่ม) · PERIOD_CLOSED · PAY_NO_RATE · AMOUNT_REQUIRED · HOURS_LIMIT | :273 `requestAdjustmentAction` |
| `decidePayAdjustmentAs` · `decidePayAdjustmentInput` | อนุมัติ `hr.payadjust.approve` / ไม่อนุมัติ `hr.payadjust.reject` · ขอบเขตค่าจ้าง (บ้าน) | SELF_DECISION · ALREADY_DECIDED · IN_RUN · ATTENDANCE_STALE | :330 `decideAdjustmentAction` |
| `cancelPayAdjustmentAs` · `cancelPayAdjustmentInput` | `hr.payadjust.approve` · ขอบเขตค่าจ้าง | SELF_DECISION · RUN_LOCKED · FROM_CRM · FROM_OT_REQUEST · FROM_ATTENDANCE_RULE · FROM_STOCK_CHARGE | :374 `cancelAdjustmentAction` |
| `moveStrandedPayAdjustmentAs` · `moveStrandedPayAdjustmentInput` | เหมือนบน | NOT_STRANDED + ชุดบน | :449 `moveStrandedAdjustmentAction` |

### วงจรพนักงาน — `lifecycle-gated.ts` (4) — ทุกตัว**บ้านเท่านั้น** (เข้มกว่าหน้าจอ · ข้อ 6)
| ฟังก์ชัน · schema | คีย์ | รหัสเฉพาะ | action (lifecycle-actions.ts) |
|---|---|---|---|
| `offboardEmployeeAs` · `offboardEmployeeInput` | `hr.employee.create` (MANAGER ผ่าน) | SELF · ALREADY_ENDED · END_FUTURE · END_BEFORE · DATE_INVALID · REVOKE_OWNER · REVOKE_MANAGER · KEEP_ACCESS | `offboardEmployeeAction` |
| `confirmProbationAs` · `confirmProbationInput` | OWNER หรือ `hr.employee.create`/`hr.*` ที่ให้ชัด | SELF · NOT_PROBATION | `confirmProbationAction` |
| `addReviewNoteAs` · `addReviewNoteInput` | เหมือนบน | SELF · KIND · TITLE · BODY · PERIOD · SCORE | `addReviewNoteAction` |
| `startChecklistAs` · `startChecklistInput` | เหมือนบน | SELF · OFF_ACTIVE | `startChecklistAction` |

`setTaskDone` ไม่ห่อ: ติ๊กงานประจำวันของคนที่ยืมมา เป็นมติเดิม (VIS-1 B1) ไม่ใช่ข้อมูลหลัก — เรียกบริการตรงได้

### ตัวอ่านเงินเดือน — `payroll-gated.ts` (8)
ด่านของหน้า /hr/payroll: เห็นเงินเดือน + ขอบเขตค่าจ้าง (บ้าน) · ผลสร้างทีละช่อง ไม่มีชื่อ/เลขผู้เสียภาษี/หมายเหตุ
| ฟังก์ชัน | แทนบริการ | หมายเหตุ |
|---|---|---|
| `listSalaryProfilesAs({employeeId?})` | `listSalaryProfiles` | เฉพาะคนที่ยังทำงาน · `hasTaxId` แทนเลข |
| `listPayAdjustmentsAs({periodKey?, take?})` | `listAdjustments` | |
| `strandedPayAdjustmentsAs()` | `strandedAdjustments` | |
| `payrollRunExclusionsAs({periodKey})` | `runExclusions` | |
| `listPayrollRunsAs({take?})` | `listRuns` | ทุกสาขา: ยอดรอบ + `itemsDigest` (ใช้เป็น `expect`) · จำกัดสาขา: ผลรวมแถวที่เห็น + `excluded` |
| `payrollRunPayAccountsAs({runId})` | `payAccountsOfRun` | + ทุกสาขา |
| `giveBackPeriodAs({adjustmentId})` | `giveBackPeriodOf` | |
| `payrollSettingsAs()` | `getPayrollEngine` + `getPayrollAccounting` | ผู้ตั้งค่า HR **หรือ** ผู้เห็นเงินเดือน |

### `…As` ที่มีอยู่ก่อน
- `decideLeaveAs` (leave.ts) = ทางต่อใบของ bulk: ใช้ซ้ำข้างใน `decideLeaveGatedAs`/`bulkDecideLeaveAs` (ตัวเดิมไม่คืนรหัส และถอนอนุมัติไม่ได้) · แปลงข้อความเป็นรหัสด้วย `leaveDecisionCode`
- `decideAdjustmentAs` (payroll.ts · กล่องคำขอ) **ไม่เท่ากับ action** ดูข้อ 5.3 — op ของ `/payroll/adjustments/{id}/decision` ใช้ `decidePayAdjustmentAs`; op ของกล่องคำขอใช้ `decideInbox`

## 4. บริการที่ตรวจเองแล้ว (ไม่ต้องมีตัวห่อ)
ทุกตัว `(ctx, viewer, input)` · ต้องส่ง viewer จริง + ctx ที่เป็นระบบ HR ของร้าน · **DB** = อ่าน Membership ซ้ำและบทบาทต้องตรง (viewer สังเคราะห์ถูกปฏิเสธ)
| บริการ | ด่านในบริการ | หมายเหตุสำหรับผู้สร้าง op |
|---|---|---|
| `requestCorrection(ctx, v, {action, kind, attendanceId, at:Date\|null, reason, employeeId?})` | OWNER/MANAGER/คีย์ ในสาขา ณ วันนั้น · ไม่ส่ง employeeId = ของตัวเอง | |
| `decideCorrection(ctx, v, id, {decision})` | OWNER หรือคีย์ `hr.employee.create`/`hr.*` **ที่ให้ชัด** (MANAGER เฉย ๆ ไม่ผ่าน) · ไม่ใช่ของตัวเอง | เข้มกว่า action |
| `cancelCorrection(ctx, v, id)` · `cancelLeave(ctx, id, {actorUserId, hideForeign:true})` · `cancelOtRequest(ctx, v, id, {hideForeign:true})` · `cancelSwap(…, {hideForeign:true})` | เจ้าของคำขอเท่านั้น | **ต้องส่ง `hideForeign:true`** ไม่งั้นบอกว่าใบของคนอื่นมีอยู่ |
| `requestOt(ctx, v, {employeeId?, date, start, end, reason})` · `decideOtRequest(ctx, v, id, status)` · `revokeOtRequest(ctx, v, id, {reason})` · `saveOtPolicy` | บทบาท/คีย์ + สาขา ณ วันนั้น · ตัวเอง/สี่ตา | |
| `requestSwap(ctx, v, {fromEntryId, targetEmployeeId, toEntryId?, reason?})` · `decideSwap(ctx, v, id, {decision})` | ตัวตน / คีย์ชัด + สองสาขา + ไม่ใช่คู่กรณี | |
| `rosterOpCore(auth, {kind, systemId, …})` | `hr.employee.create` + ระบบ + สาขา | รับ `{user:{id}, active:{tenantId, role, unitAccess, permissions}}` ไม่ใช่ viewer |
| กะ/ประเภทลา/วันหยุด: `createShift` `updateShift(ctx,v,id,patch)` `archiveShift` `create/update/archiveLeavePolicy` `upsertHoliday` `deleteHoliday` `applyHolidayPreset` `addLeavePreset` · `saveClockSite` `saveClockPolicy` `saveAttendancePolicy` `setLaborSettings`(DB) `saveLineNotifyPolicy`(DB) `saveLifecyclePolicy` | คีย์ตั้งค่า + สาขาของแถว / ทั้งร้าน = ทุกสาขา | หน้าจอ**จงใจไม่ส่ง** `allowHours` ของประเภทลา (D-H27-hourly) — schema ของ op ต้องไม่มีช่องนี้ |
| `recomputeAttendanceDay(ctx, v, {dayId, reason})` | คีย์ตั้งค่า + สาขา · ไม่ใช่ของตัวเอง (เว้น OWNER) | |
| `syncAttendanceDeductions(ctx, v, {periodKey, after?})`(DB) · `saveAttendancePayPolicy`(DB · OWNER) · `buildWorkEntrySnapshot` `finalizeWorkEntryDays` (เห็นเงินเดือน) · `setNormalMinutesPerDay` (OWNER) | ตามวงเล็บ | |
| `setTaskDone(ctx, v, taskId, done)` | คีย์ + สาขา (บ้านหรือยืม) · ไม่ใช่ของตัวเอง | ตัวอื่นของ lifecycle ใช้ตัวห่อ |
| `adminUnlinkLine(ctx, v, {employeeId})`(DB) · `saveRegisterFields`(DB) · `setReportSettings`(DB · OWNER) | คีย์ + สาขา | |
| ไฟล์ธนาคาร/แบบยื่น/50 ทวิ/หนังสือรับรอง/ยอดยกมา (ทุกตัว DB) | OWNER หรือ read+pay+ทุกสาขา · บางตัว OWNER | `generateBankFile`: ติ๊กรับทราบ "ยังไม่ทดสอบกับธนาคาร" อยู่ที่ **action เท่านั้น** (bank-files/actions.ts) — op ต้องบังคับเอง |
| `requestStockCharge` `withdrawStockCharge` `markStockRefundRepaid` | คีย์ + สาขา/ขอบเขตค่าจ้าง · ไม่ใช่ของตัวเอง | |
| `confirmBranchHours` `setAdjustmentConsent` `setPayrollEngine`(OWNER) `setPayrollBook`/`PayAccount`/`Posting`(DB · OWNER) `giveBackClaim`(DB) | ครบเท่า action | |
| `decideInbox(ctx, v, {batchKey, items, decision, reason?})` | ต่อชนิด | ดู 5.3 |
| 🔴 `createPayrollRunV2` | **ไม่ครบ** | ใช้ `createPayrollRunAs` |

## 5. ช่องโหว่/ความไม่ตรงที่พบในของเดิม (รายงาน — ไม่ได้แก้)
1. 🔴 **หน้าจอเงินเดือนปิดประกันสังคมไม่ได้**: checkbox ที่ไม่ติ๊กไม่ถูกส่ง แต่ `setSalaryProfileAction` อ่าน "ไม่มีช่อง" เป็น `on` ⇒ `ssoEligible` เป็น true ทุกครั้งที่กดบันทึก (คนที่ยกเว้นไว้ก็กลับมาถูกหัก) · พิสูจน์ `X.screenSsoTaxId` · ตัวห่อรับ `false` ได้
2. 🔴 **ทุกการบันทึกเงินเดือนจากหน้าจอล้าง `taxId`**: ฟอร์มไม่มีช่อง taxId แต่ action ส่ง null เข้าบริการที่เขียนทับ · ตัวห่อทำเหมือนกันเมื่อไม่ส่ง (คำถาม Q1)
3. 🟠 กล่องคำขอ (`decideAdjustmentAs`) ใช้คีย์ `approve` ทั้งอนุมัติและไม่อนุมัติ ขณะที่ปุ่มหน้าเงินเดือนใช้ `hr.payadjust.reject` ⇒ คนที่ถูกตั้งใจไม่ให้คีย์ reject ยังไม่อนุมัติได้จากกล่อง (พิสูจน์ `X.inboxKeyDrift`) · กลับกัน กล่องไม่รับแถวจากคำขอ OT แต่ action รับ
4. 🟠 สิ้นสุดการจ้างจากปุ่มในโปรไฟล์ (`offboardEmployeeAction`) ใช้ขอบเขต "บ้านหรือยืมวันนี้" แต่ "ลบพนักงาน"/แก้โปรไฟล์ใช้ "บ้าน" ⇒ ผู้จัดการสาขาที่แค่ยืมคนมา สิ้นสุดการจ้างของสาขาอื่นได้ (พิสูจน์ `X.offboardLoanDrift`) · `addReviewNote`/`startChecklist`/`setTaskDone`/`confirmProbation` ใช้ขอบเขตเดียวกัน (อ่านจากโค้ด)
5. 🟠 ไม่มีประวัติ (AuditLog) ของ: สร้าง/แก้/กู้คืนพนักงาน · บันทึกโปรไฟล์ · แนบ/ลบเอกสารส่วนตัว · ตารางเวลา · **เปลี่ยนเงินเดือน** · ยื่นรายการเงิน · **จ่ายรอบรุ่น 2** (รุ่น 1 action ลงให้) — ทาง REST แกนลงประวัติ API_KEY เอง แต่ทางเครื่องมือ/ข้อเสนอต้องดูว่าประวัติของ proposal พอไหม
6. 🟠 รอบรุ่น 1 ไม่มีกติกา "คนสร้าง ≠ คนอนุมัติ" / "เงินเดือนตัวเอง" (รุ่น 2 มี) · ผู้มี `hr.payroll.create` ตั้งเงินเดือน**ตัวเอง**ได้ (`setSalaryProfile/mgrAllPay.A.self` = ผ่าน) · ผู้จัดการลงเวลาแทน**ตัวเอง**ได้โดยไม่ต้อง PIN/GPS
7. 🟡 `requestAdjustmentAction` ส่ง `kind` จากฟอร์มตรง ⇒ POST ที่แต่งเองเป็น `REFUND` (เครื่องรุ่น 2) สร้างรายการคืนเงินที่ไม่อ้างรายการหัก ข้ามกติกา `giveBackClaim` (ยังต้องอนุมัติ) · ตัวห่อไม่รับ REFUND
8. 🟡 `approveRunV2Action`: `net`/`items` ที่อ่านเป็นตัวเลขไม่ได้ ⇒ อนุมัติโดยไม่ตรวจยอดที่เห็น (รุ่น 1 ปฏิเสธ) · ตัวห่อบังคับ `expect`
9. 🟡 `createPayrollRunV2Action`: วันที่จ่าย 2026-02-31 ปัดเป็น 3 มี.ค. เงียบ ๆ (รุ่น 1 ปฏิเสธ) · ตัวห่อปฏิเสธ
10. 🟡 `updateEmployeeAction`/`addEmployeeDocAction`/`setWorkScheduleAction` ทิ้งคำปฏิเสธของบริการ (หน้าจอเงียบ) · ชื่อมีอักขระต้องห้าม = หน้า error 500 ตอนสร้าง

## 6. ตัวห่อที่เข้มกว่า/ต่างจากหน้าจอ (รายการครบ)
ไม่มีข้อไหนให้สิทธิ์กว้างกว่าหน้าจอ · action ของหน้าจอไม่ถูกแก้
| ตัวห่อ | ต่างอย่างไร | เหตุผล |
|---|---|---|
| `offboardEmployeeAs` `confirmProbationAs` `addReviewNoteAs` `startChecklistAs` | สาขาประจำเท่านั้น (หน้าจอรับคนที่ยืมตัวมาวันนี้ด้วย) | มติผู้คุมข้อ 3 — ข้อมูลหลัก/แฟ้มของคนเป็นของสาขาประจำ กติกาเดียวกับลบพนักงาน |
| `setSalaryProfileAs` | ช่องที่ไม่ส่ง = คงค่าเดิม · `ssoEligible:false` ปิดจริง · ล้าง taxId ต้องส่ง `null` | มติข้อ 1 — ไม่ลอกบั๊กหน้าจอ (ข้อ 5.1–5.2) |
| `decidePayAdjustmentAs` | ไม่อนุมัติต้องมีคีย์ `reject` (เท่าหน้าเงินเดือน · เข้มกว่ากล่องคำขอ) | มติข้อ 2 |
| `requestLeaveAs` | ไม่มีสิทธิ์ยื่นแทนแต่ส่ง id คนอื่น = FORBIDDEN (หน้าจอทิ้งช่องแล้วยื่นเป็นของตัวเอง) | ไม่ยื่นลาผิดคนเงียบ ๆ |
| `approvePayrollRunAs` | บังคับ `expect` ทุกรุ่น | ข้อ 5.8 |
| `createPayrollRunAs` | วันที่จ่ายต้องมีจริงในปฏิทินทั้งสองรุ่น | ข้อ 5.9 |
| `requestPayAdjustmentAs` | ไม่รับ `REFUND` · ยอด ≤ int4 | ข้อ 5.7 |
| `bulkDecideLeaveAs` | ≤ 100 ใบ | เท่าที่หน้าจอแสดงได้ |
| `updateEmployeeAs` `saveEmployeeProfileAs` | ช่องที่ไม่ส่ง = ไม่แตะ (หน้าจอส่งครบเสมอ) · ช่องผิดแบบ = ปฏิเสธพร้อมรหัส | ไม่ล้างข้อมูลเพราะลืมส่ง |
| `getWorkScheduleAs` + ตัวอ่านเงินเดือน | ไม่คืนชื่อ เลขผู้เสียภาษี หมายเหตุ | R3 |
| ทุกตัว | viewer สังเคราะห์ = ACTOR_REQUIRED | R2 |

## 6ก. DO NOT CALL FROM OPS — use X instead
รายชื่อ export ตรงตัว (`ชื่อ` → ใช้แทน) · op = ไฟล์ใต้ `hr/api/` · ข้อยกเว้นที่มีอยู่: `ops/leave.ts` (`leaves.create`) เรียก `requestLeave` + `getEmployee` ตรงโดยมีด่านของตัวเอง (H4.8)
```
# service.ts
createEmployee -> createEmployeeAs
updateEmployee -> updateEmployeeAs
saveEmployeeProfile -> saveEmployeeProfileAs
setEmployeeActive -> removeEmployeeAs / restoreEmployeeAs
addEmployeeDoc -> addEmployeeDocAs
removeEmployeeDoc -> removeEmployeeDocAs
setSchedule -> setWorkScheduleAs
getSchedule -> getWorkScheduleAs
requestLeave -> requestLeaveAs
decideLeave -> decideLeaveGatedAs
bulkDecideLeave -> bulkDecideLeaveAs
addEmployeeBorrowing -> (none: no screen, no wrapper)
endEmployeeBorrowing -> (none: no screen, no wrapper)
getEmployee -> loadEmployeeProfileForViewer (privacy.ts)
listAttendance -> loadAttendanceBoard / loadAttendanceMonth
monthlyAttendance -> loadAttendanceMonth
monthlyMinutes -> loadAttendanceMonth
employeesWithSchedule -> getWorkScheduleAs
kioskRoster -> (none: kiosk)
# pin.ts
setPin -> clearEmployeePinAs (clear only; setting a PIN is never exposed)
hashPin -> (none)
verifyPinForEmployee -> (none)
verifyPinOfEmployee -> (none)
activateEmployeeKeepingPinUnique -> restoreEmployeeAs
# clock.ts
clock -> clockForEmployeeAs
clockWithPin -> (none: kiosk)
kioskClock -> (none: kiosk)
mobileClock -> (none: GPS, self only)
# leave.ts
decideLeaveAs -> decideLeaveGatedAs (same gate, adds codes + system check)
applyLeaveDecision -> (none: approval effect)
# lifecycle.ts
offboardEmployee -> offboardEmployeeAs
confirmProbation -> confirmProbationAs
addReviewNote -> addReviewNoteAs
startChecklist -> startChecklistAs
linkTaskCard -> (none: kanban bridge)
# payroll.ts (writers)
setSalaryProfile -> setSalaryProfileAs
createPayrollRun -> createPayrollRunAs
createPayrollRunV2 -> createPayrollRunAs
recomputeDraftRun -> recomputePayrollRunAs
deleteDraftRun -> deleteDraftPayrollRunAs
approveRun -> approvePayrollRunAs
markPaid -> payPayrollRunAs
markPaidRun -> payPayrollRunAs
reverseRun -> reversePayrollRunAs
requestAdjustment -> requestPayAdjustmentAs
decideAdjustment -> decidePayAdjustmentAs
decideAdjustmentAs -> decidePayAdjustmentAs (inbox batch: decideInbox)
cancelAdjustment -> cancelPayAdjustmentAs
moveStrandedAdjustment -> moveStrandedPayAdjustmentAs
requestSelfAdvance -> selfRequestAdvance (self.ts)
cancelSelfAdvance -> selfCancelAdvance (self.ts)
cancelStockChargeDraftAdjustment -> withdrawStockCharge
postUnpostedPayrollRun -> (none: accounting module)
rehomeStrandedSystemAdjustments -> (none: job)
withdrawCommissionAdjustment -> (none: CRM bridge)
moveCommissionAdjustmentPeriod -> (none: CRM bridge)
# payroll.ts (readers)
listSalaryProfiles -> listSalaryProfilesAs
listAdjustments -> listPayAdjustmentsAs
strandedAdjustments -> strandedPayAdjustmentsAs
runExclusions -> payrollRunExclusionsAs
listRuns -> listPayrollRunsAs
payAccountsOfRun -> payrollRunPayAccountsAs
giveBackPeriodOf -> giveBackPeriodAs
getPayrollEngine -> payrollSettingsAs
getPayrollAccounting -> payrollSettingsAs
payslipData -> loadPayslipForViewer (privacy.ts) / payslips.* ops
otRateFor -> (none: pay rate)
payYearCatchUpOf -> (none: no wrapper yet)
# other files
applyCorrectionDecision -> decideCorrection
applySwapDecision -> decideSwap
endLineLinks -> adminUnlinkLine
workedDaysOf -> previewPayrollRunV2
```
และห้ามทุก export ที่ลงท้าย `InTx` กับ `writeHrSettingsKeys` / `lockHrSettings` (ชิ้นส่วนในธุรกรรม)
ตัวที่รับ `scope`/`viewer` เอง (`listEmployees` `listRemovedEmployees` `listShifts` `listLeavePolicies` `listHolidays`) เรียกได้ แต่**ต้องส่ง `hrScopeOf(viewer)`** — ไม่ส่ง scope = ทุกสาขา

## 7. ไม่ได้ทำ / ยืนยันไม่ได้
- ตัวอ่านที่ด่านอยู่ที่หน้า: ทำตัวห่อแล้ว 9 ตัว (ข้อ 3) · เหลือ `payYearCatchUpOf` (หมายเหตุชดเชยภาษีข้ามปีบนหน้ารอบ) ยังไม่มีตัวห่อ
- `setSalaryProfileAs` อ่านค่าเดิมแล้วเขียนทับ (บริการไม่มีธุรกรรม/ล็อก) ⇒ สองคำขอบางช่องพร้อมกันบนคนเดียวกัน อาจทับช่องของกันได้
- จ่ายข้ามปีภาษี (`yearChoice`): ทดสอบเฉพาะด่านคีย์ · ทางสำเร็จไม่ได้ทดสอบ (action ไม่รับนาฬิกาจำลอง) · การลงบัญชีจริง (มีสมุด) ไม่ได้ทดสอบที่นี่ — ร้านทดสอบไม่มีระบบบัญชี ตัวห่อเรียกบริการเดียวกันด้วยอาร์กิวเมนต์เดียวกัน
- ยื่นลาที่เลือก `policyId` · ใบที่อยู่ในสายอนุมัติ · รหัสในตารางข้อความบางแถว: ไม่มีข้อสอบตรง
- ใช้ร้านชั่วคราวของข้อสอบเอง ไม่ใช้ร้าน seed (ตารางเทียบเขียนเยอะ ต้องมีระบบคู่แฝด)

## 8. ผลทดสอบรอบ 1 (ฐานเลน · 21–22 ธ.ค.) — ผลล่าสุดดูข้อ 9
- `qc-hr-api-svc` **340/340** · RESIDUE none — แต่ละกรณีเรียก **server action จริง** (คุกกี้ผู้ใช้ ใน Next request scope) กับตัวห่อ บนระบบ HR คู่แฝด แล้วเทียบแถว+ประวัติ · ปฏิเสธ = 13 ตารางของทั้งสองร้านไม่เปลี่ยน
- ตัวควบคุม: ถอดด่านทุกสาขา และเปลี่ยนขอบเขตค่าจ้างเป็นขอบเขตยืมตัว (ชั่วคราว) ⇒ ข้อสอบแดง 2 และ 5 ข้อตรงจุด แล้วคืนโค้ด
- typecheck (studio) `head=c807c5745` rc=0 errors=0 · ใช้ 2 รอบ (รอบแรก 1 error ในไฟล์ข้อสอบ) + 1 รอบที่ผู้คุมให้ทิ้ง · fitness ผ่านทุก commit
- ชุดเดิม เขียวครบ: vis-5e ยกเว้น 3 ข้อด้านล่าง · priv-2 47/47 · main-merge 11/11 · h1.1 81/81 · payadjust 27/27 · payroll-reverse · audit-trail · h0.3 37/37 · h0.7 74/74 · h4.4 86/86
- 🔴 **แดงใหม่ 7 ข้อเพราะใบนี้ — ทุกข้อเป็นข้อ static (ไม่มีข้อพฤติกรรม) · ไม่ได้แก้ข้อสอบเอง รอผู้คุม ORACLE-EDIT**:
  - `qc-hr-preprod-1` PP1-ST6: หา `payTarget` ใน payroll-actions.ts → อ่าน `action-gates.ts` แทน (ตัวฟังก์ชันยังใช้ `inPayScope`)
  - `qc-hr-vis-5e` D-S1 · D-S2 · F2-N1: ตรึงไบต์/เครื่องหมายของ actions.ts, payroll-actions.ts (ใบ merge แล้ว) → ลงทะเบียนปลดใน qc-hr-retired ตาม COMMON §H.1
  - `qc-hr-h2.11` R2.8: ผู้เรียก `decideLeaveAs` ต้องมีแต่ inbox.ts → เพิ่ม leave-gated.ts
  - `qc-hf-hr-privacy` S-20 · F1-10: `decideAdjustment` / `cancelAdjustment` ถูกเรียกจุดเดียว → เพิ่ม payroll-gated.ts (ข้อเหล่านี้มีความหมาย: ควรเป็นรายชื่ออนุญาตที่ปิด ไม่ใช่ถอดทิ้ง)
- แดงอยู่ก่อน: preprod-1 ST2 · ST5 · Z1 และ h0.6 S8.2 · S8.6 · Z1 (รันบนโค้ดเดิมแล้วแดงเหมือนกัน) · `qc-hr-hf-tenant` exit 4 (ปฏิเสธฐานของเลน — **ไม่ได้รัน**)
- แดงที่ไม่ได้รันเทียบบนโค้ดเดิม แต่เนื้อหาไม่เกี่ยวกับใบนี้: priv-3 S6 (migration `McpCallLog` ของใบอื่น) · h0.1/h0.2/h1.3/h3.4/h3.7 ข้อ Z1 (เศษ AccountLedger/JournalEntry — อาการเดียวกับ Z1 ที่แดงอยู่ก่อน) · `seed-hr-qc` 33/34 (D1 เศษบัญชีชนิดเดียวกัน รันก่อนแก้โค้ด)

## 9. รอบ 2 (มติผู้คุม 22 ธ.ค.)
ทำ: ค่าเงินเดือนที่ไม่ส่ง = คงเดิม · ตัวห่อวงจรพนักงาน 4 ตัว · ตัวอ่าน 9 ตัว · `assertViewerOfTenant` · รายชื่อห้ามเรียก (6ก) · แก้ข้อสอบ static ที่ได้รับอนุญาต (ทำเครื่องหมาย `ORACLE-EDIT (HRAPI-SVC)`)
- `qc-hr-api-svc` **396/396** · RESIDUE none (รอบแรกของรอบ 2 = 392/396: 4 ข้อยืมตัวแดงเพราะข้อสอบเทียบสถานะตั้งต้นของคู่แฝดที่หน้าจอเพิ่งแก้ไปโดยเจตนา — แก้ที่ข้อสอบ ไม่ใช่ตัวห่อ)
- ชุดที่แก้ static: `qc-hf-hr-privacy` 194/194 · `qc-hr-h2.11` 70/70 · `qc-hr-vis-5e` 143/143 · `qc-hr-preprod-1` 54/57 · `qc-hr-main-merge` 11/11 (ตัวควบคุมของทะเบียน retired)
- typecheck (studio) `head=d9f8a1599` rc=0 errors=0 · หลังจากนั้นแก้เฉพาะเงื่อนไขหนึ่งบรรทัดใน `scripts/qc-hr-api-svc.mts` (ไม่ได้ typecheck ซ้ำ — รันจริงผ่าน)
- ข้อสอบ static ที่แก้: PP1-ST6 อ่าน `payTarget` จาก action-gates.ts และบังคับว่า payroll-actions ต้อง import ไม่มีสำเนา · H2.11-R2.8 = รายชื่อปิด inbox.ts + leave-gated.ts · S-20/F1-10 ยอมเฉพาะบรรทัดเรียกตรงตัวใน payroll-gated.ts 1 จุดต่อข้อ และ `actorOf` ต้องเป็นรูปเดิม · vis-5e ปลด 3 ส่วน (`D-S1.files` `D-S2.pay` `F2-N1.live`) ผ่าน qc-hr-retired — ส่วนอื่นของสามข้อนั้นยังตัดสิน
- **ยังแดง (ไม่ใช่ของใบนี้ · แดงบน origin/main ด้วย)**: PP1-ST2 (ไฟล์ตรึงถูกแก้โดยใบอื่น เช่น migration McpCallLog, reports-rules.ts) · PP1-ST5 (`system-catalog.ts` เขียน settings เอง) · PP1-Z1 (เศษแถวบัญชีของร้านทดสอบ) · ชุดที่ไม่ได้รันซ้ำรอบนี้: ดูข้อ 8

## 10. ส่งให้เจ้าของ/ใบอื่น
- ข้อ 5.1–5.5 (ผู้คุมส่งเจ้าของแล้ว) · หน้าจอและกล่องคำขอไม่ถูกแก้
- ผู้สร้าง judge: แยกบรรทัดใน 6ก ด้วย ` -> ` · ชื่อซ้ายตรวจแล้วว่ามี export จริงทุกตัว
