# HRAPI-1 — ตัวอ่านหลัก (22 ธ.ค. 2569 · `wip/hr-api-1` จาก 88246c311)

16 op ใหม่ (GET · read · `rest+tool`) + ตัวกรอง `status=ENDED` ของ `employees.list` + CSV ของ `reports.get`

| แถว | op | REST | เครื่องมือ | scope ของคีย์ | สกิล |
|---|---|---|---|---|---|
| E3 | employees.list (เพิ่มค่า ENDED) | GET /employees?status=ENDED | hr_employees_list | hr.employee.read | hr |
| E6 | schedule.get | GET /employees/{employeeId}/schedule | hr_schedule_get | hr.employee.read | hr_time |
| E7 | lifecycle.get | GET /employees/{employeeId}/lifecycle | hr_lifecycle_get | hr.employee.read | hr |
| E8 | lifecycle.due | GET /lifecycle/due | hr_lifecycle_due | hr.employee.read | hr |
| E9 | lineLink.get | GET /employees/{employeeId}/line | hr_line_link_get | hr.employee.read | hr |
| A3 | attendance.recomputeNeeded | GET /attendance/recompute-needed | hr_attendance_recompute_needed | hr.roster.read | hr_time |
| A4 | corrections.list | GET /corrections?status&employeeId | hr_corrections_list | hr.roster.read | hr_time |
| A5 | punches.list | GET /employees/{employeeId}/punches?from&to | hr_punches_list | hr.roster.read | hr_time |
| A6 | workEntries.days | GET /work-entries?employeeId&month | hr_work_entries_days | hr.roster.read | hr_time |
| R3 | labor.get | GET /labor?day หรือ week&unitId | hr_labor_get | hr.roster.read (เงิน: + hr.payroll.read) | hr_time |
| R14 | swaps.list | GET /swaps?status&unitId | hr_swaps_list | hr.roster.read | hr_time |
| L4 | leaves.coverage | GET /leaves/{leaveId}/coverage | hr_leaves_coverage | hr.leave.read | hr_time |
| O1 | otRequests.list | GET /ot-requests?status&from&to | hr_ot_requests_list | hr.roster.read (เงิน: + hr.payroll.read) | hr_time |
| I1 | requests.list | GET /requests?type&unitId&minAgeDays&limit&cursor | hr_requests_list | hr.employee.read + ตามชนิด | hr_time |
| RP5 | law.get | GET /law | hr_law_get | hr.employee.read | hr_settings |
| S1 | settings.get | GET /settings | hr_settings_get | hr.employee.read | hr_settings |
| S1 | holidays.list | GET /holidays?year | hr_holidays_list | hr.employee.read | hr_settings |
| RP3 | reports.get (เพิ่ม CSV) | GET /reports/{report} + `Accept: text/csv` | (REST เท่านั้น) | เดิม | - |

ไฟล์: `hr/api/ops/{people,time,requests,settings}-read.ts` · `hr/api/serialize-read.ts` · `hr/api/read-scope.ts` · ข้อสอบ `scripts/qc-hr-api-1.mts`
ไม่ได้แก้ฐาน (HRAPI-0) · แก้บริการที่เดียว: `inbox.ts listInbox` รับ `types` (แคบลงอย่างเดียว) เพื่อให้ตัวนับ/แบ่งหน้าของคีย์ที่ไม่มีสิทธิ์เงินไม่บอกว่ามีคำขอเงิน

## ที่ตัดสินเอง
1. **บันทึก/ตักเตือน/ประเมิน + เหตุผลสิ้นสุดการจ้าง**: คีย์ได้แค่ `noteCount` (ไม่มีชนิด/คะแนน/เหตุผลแม้ไม่ใช่ข้อความอิสระ — คีย์ hr-read ที่ออกไปแล้วจะได้ op นี้ทันที) · คนได้เท่าหน้าจอ (MANAGER ที่ไม่มีคีย์ hr.employee.create ไม่เห็น)
2. **เหตุผลการลาไม่ส่งให้ใคร แม้เป็นคน** ใน `requests.list` (ข้อมูลสุขภาพ · เหมือน leaves.list เดิม) — แคบกว่าหน้าจอ · เหตุผลแก้เวลา/OT/สลับกะและหมายเหตุรายการเงิน ส่งให้คนเท่านั้น
3. พนักงานที่พ้นสภาพ: schedule/line/punches/work-entries = 404 ตามมติ H4.8 · `lifecycle.get` ตอบ (ไม่งั้นดูรายการออกจากงานไม่ได้) · ยังอยู่ในรายการแก้เวลา/OT/สลับกะเหมือนหน้าจอ
4. `requests.list`: คีย์เห็นเฉพาะชนิดที่ scope ครอบ (LEAVE=leave.read · OT/SWAP/CORRECTION=roster.read · ADJUSTMENT/CERT=payroll.read) · คำขอของเจ้าของร้านผู้ออกคีย์ไม่อยู่ในกล่อง (เหมือนจอ) · เครื่องมือได้หน้าละ 10
5. เงิน: ลงประวัติเมื่อคำตอบมีเงินจริง — `hr.api.labor.read` · `hr.api.ot.read` · `hr.api.requests.read` · ส่งออก CSV ทุกครั้ง `hr.api.report.export`
6. `settings.get`: จุดลงเวลาบอกแค่ `hasLocation` · LINE ใช้ชื่อช่อง `staffMessaging` (ข้อสอบ h4.8 A4 ห้ามชื่อช่องมีคำว่า line) · ส่วนที่จอซ่อน = null
7. `law.get` ไม่ส่งชื่อผู้อนุมัติแถว (จอแสดง)

## แถวในบัญชีที่ต่างจากโค้ดจริง
- A3: ด่านจริงของตัวอ่าน = ผู้อ่านตารางกะ (`canReadRoster`) ไม่ใช่ `canManageHrSettings` (นั่นคือด่านปุ่มคิดใหม่)
- L4 ครึ่งหลัง (`teamLeaveQuota`) = ข้อมูลเดียวกับ `leaveBalances.list` ที่มีแล้ว — ไม่สร้างซ้ำ
- S1: ค่าตั้งเงินเดือน/บัญชี/ธนาคาร/แบบยื่นไม่รวม (อยู่กับใบเงินเดือน)
- E3: จอมีค้นชื่อ/แผนกด้วย ไม่เปิดเป็น query (ชื่อคนห้ามอยู่ใน URL — R7 ของ H4.8)

## ควรรู้
- `lineLink.get` เรียกตัวอ่านของจอ ซึ่งปิดการผูกที่ใช้ไม่ได้แล้วเป็นผลข้างเคียง (พฤติกรรมเดิมของหน้าโปรไฟล์)
- ข้อสอบเดิมที่แก้: api-0 C1 `ORACLE-EDIT (HRAPI-1)` — "เท่ากับ 9 ตัวพอดี" → "9 ตัวเดิมอยู่ครบ และรายการ = เครื่องมือในทะเบียนที่ scope ของคีย์ยอม"

## ผล (โค้ดที่ 88732f5a7)
- qc-hr-api-1 14/14 · qc-hr-api-0 27/27 · qc-hr-h4.8 48/48 · qc-hr-h4.3 43/43 · qc-hr-h2.11 70/70 (เพราะแตะ inbox.ts) · qc-ai-skills 23/23 · qc-ai-tools-batch-b 98/98
- fitness 61/61 · fitness:hr 9/9 · typecheck (studio) 0 error ใน 1 รอบ · gen-hr-api-docs --check ผ่าน
- seed-hr-qc 33/34 (D1 เดิม)
- **qc-mcp-platform ไม่นิ่ง: 75, 76, 75 จาก 3 รอบ** (อีก 2 รอบของสำเนาที่เพิ่มบรรทัดพิมพ์ = 76, 76) — ล้มข้อ L2 ข้อเดียว: ข้อสอบมีแถว `kb_create_article` ที่สำเร็จ 2 แถว แต่ `row3` ใช้ `findFirst` ไม่มี `orderBy` แล้วเทียบกับแถวแรก · ไม่เกี่ยวกับ HR · ไม่ได้แก้ (เติม `orderBy: { createdAt: "asc" }` ที่บรรทัด 383 ก็หาย)
- ลองทำโค้ดเสีย 8 จุด (เงิน · ข้อความอิสระ · สาขา · ชนิดคำขอ · ชื่อประเภทลา · สูตร CSV · ด่านแถวลงเวลา · พิกัด) ข้อสอบแดงทุกจุด

## ยังไม่ได้ตรวจ
- ค่าแรงที่มียอดขาย POS จริง (ร้านทดสอบไม่มี POS ผูกสาขา ⇒ sales = NO_POS) · สถานะ LINE แบบ ACTIVE (ทดสอบ PENDING) · เพดาน/`truncated` ของรายการยาว · ไม่ได้เรียกโมเดลจริงหรือลูกข่าย MCP จริง

## คำถามถึงผู้คุม
1. คีย์ hr-read ที่ออกไปแล้วจะอ่าน op ใหม่ทั้งหมดได้ทันทีเมื่อขึ้น main (รวมวงจรพนักงาน ค่าตั้ง และรายชื่อคนที่พ้นสภาพ) — ยอมรับ หรือต้องแจ้งเจ้าของร้าน/แยก scope?
2. E3: การเปิดรายชื่อคนที่พ้นสภาพกลับมติ H4.8 ข้อ 5 บางส่วน (บัญชีบอกว่าต้องให้เจ้าของอนุมัติ) — ยืนยันไหม?
3. เหตุผลการลาใน `requests.list` ให้คนที่มีสิทธิ์เห็นผ่านผู้ช่วยไหม (ตอนนี้ไม่ส่ง)
