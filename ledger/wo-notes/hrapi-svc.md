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
- 🔴 **ผู้เรียกต้องรับประกันเอง**: `viewer` เป็นสมาชิกภาพจริงของ `ctx.tenantId` (ตัวห่อไม่อ่าน Membership ซ้ำ — action ได้จาก session) · ตัวห่อตรวจว่า `ctx.systemId` เป็นระบบ HR ของร้านนั้น (`hrTargetOwned`)
- `viewer.userId` ว่าง / `apikey:…` = `ACTOR_REQUIRED` ทุกตัว (R2)
- ลำดับ: คนจริง → คีย์ระดับร้าน → schema → ระบบ/แถวเป็นของร้าน → สาขา/ขอบเขตค่าจ้าง → คีย์ ณ สาขา → บริการ
- รหัสด่านร่วม: `FORBIDDEN` `ACTOR_REQUIRED` `INVALID_INPUT` `NOT_FOUND` `OTHER_BRANCH` `BRANCH_UNASSIGNED` `BRANCH_REQUIRED` `BRANCH_NOT_FOUND` `ALL_BRANCHES_REQUIRED` `NOT_FOUND_OR_PAY_SCOPE` `REFUSED` (บริการปฏิเสธโดยไม่มีรหัสเฉพาะ — อ่าน reason)
- บริการเก่าหลายตัวคืนแต่ข้อความไทย ⇒ รหัสมาจากตารางต้นข้อความใน `*-gated.ts` · แก้ข้อความในบริการแล้วไม่แก้ตาราง = ได้ `REFUSED` (ไม่ใช่ผ่าน) · ข้อสอบตรวจรหัสที่ใช้บ่อย ไม่ครบทุกแถวของตาราง

## 3. เมนู — ตัวห่อใหม่ 24 ตัว
"บ้าน" = สาขาประจำเท่านั้น · "บ้าน/ยืม" = รวมยืมตัวที่ครอบวันนั้น · "เห็นเงินเดือน" = OWNER หรือ `hr.payroll.read` (MANAGER ไม่ผ่านเอง)

### พนักงาน — `employees-gated.ts` (9)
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

### เงินเดือน — `payroll-gated.ts` (11) ทุกตัวต้องเห็นเงินเดือน ยกเว้น `requestPayAdjustmentAs`
| ฟังก์ชัน · schema | ด่าน | รหัสเฉพาะ | action (payroll-actions.ts) |
|---|---|---|---|
| `setSalaryProfileAs` · `setSalaryProfileInput` | `hr.payroll.create` · บ้าน | OT_RATE_BELOW_LAW · OT_RATE_RECHECK · OT_RATE_NO_BASE | :58 `setSalaryProfileAction` |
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
| `offboardEmployee(ctx, v, empId, {reason, endDate, note?, revokeAccess?})` · `addReviewNote` `startChecklist` `setTaskDone` `confirmProbation` | คีย์ + สาขา (**บ้านหรือยืม** — ข้อ 5.4) · ไม่ใช่ของตัวเอง | |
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

## 6. จุดที่ตั้งใจต่างจาก action (เข้มกว่าหรือชัดกว่า — ไม่มีข้อไหนกว้างกว่า)
- `requestLeaveAs`: ผู้ไม่มีสิทธิ์ยื่นแทนส่ง id คนอื่น = FORBIDDEN (action ทิ้งช่องแล้วยื่นเป็นของตัวเอง — API ไม่ควรยื่นลาผิดคนเงียบ ๆ)
- `setSalaryProfileAs`: `spouse` `children` `ssoEligible` บังคับส่ง · `updateEmployeeAs`/โปรไฟล์: ช่องที่ไม่ส่ง = ไม่แตะ (หน้าจอส่งครบเสมอ) · `bulkDecideLeaveAs` ≤ 100 ใบ · จำนวนเงิน ≤ int4

## 7. ไม่ได้ทำ / ยืนยันไม่ได้
- ตัวอ่านที่ด่านอยู่ที่**หน้า** ไม่ใช่ใน action (จึงอยู่นอกใบนี้ แต่ op ต้องระวัง): `getSchedule` · `listSalaryProfiles` (ทุกคน ไม่กรองขอบเขตค่าจ้าง) · `listRuns` · `strandedAdjustments` และ `runExclusions` (หน้ากรอง `inPay` เอง payroll-ui.tsx:126-127) · `listAdjustments`(ส่ง scope) · `payAccountsOfRun` · `getPayrollEngine` · `getPayrollAccounting` — ไม่มี viewer
- จ่ายข้ามปีภาษี (`yearChoice`): ทดสอบเฉพาะด่านคีย์ · ทางสำเร็จไม่ได้ทดสอบ (action ไม่รับนาฬิกาจำลอง) · การลงบัญชีจริง (มีสมุด) ไม่ได้ทดสอบที่นี่ — ร้านทดสอบไม่มีระบบบัญชี ตัวห่อเรียกบริการเดียวกันด้วยอาร์กิวเมนต์เดียวกัน
- ยื่นลาที่เลือก `policyId` · ใบที่อยู่ในสายอนุมัติ · รหัสในตารางข้อความบางแถว: ไม่มีข้อสอบตรง
- ใช้ร้านชั่วคราวของข้อสอบเอง ไม่ใช้ร้าน seed (ตารางเทียบเขียนเยอะ ต้องมีระบบคู่แฝด)

## 8. ผลทดสอบ (ฐานเลน · 21–22 ธ.ค.)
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

## 9. คำถามถึงผู้คุม
1. `taxId` ที่ไม่ส่ง: คงพฤติกรรม "ล้าง" เหมือนหน้าจอ (ตอนนี้) หรือให้เก็บค่าเดิม? แนะนำแก้ที่หน้าจอ/บริการพร้อมกันกับข้อ 5.1
2. ข้อ 5.1 กระทบเงินที่หักจริง — ออกใบแก้ด่วนแยกหรือไม่?
3. op ของปุ่มตัดสินรายการเงิน: ยึด action (`reject` แยกคีย์) ตามที่ทำไว้ใช่ไหม และจะปรับกล่องคำขอให้ตรงกันหรือไม่?
4. สิ้นสุดการจ้าง: ขอบเขตที่ถูกคือ "บ้าน" หรือ "บ้านหรือยืม"? op `employees.offboard` ที่เรียก `offboardEmployee` ตรงจะได้แบบหลัง
