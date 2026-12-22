# HRAPI-6 — อ่านเงินเดือน + เตรียมงวด (22 ธ.ค. 2569 · `wip/hr-api-6` · ฐาน 34ba37ae5)

18 op ใหม่ = อ่าน 16 (GET · `rest+tool` · scope `hr.payrun.read` · `money: true` · ลงประวัติทุกคำตอบ) + เสนอ 2 (tier 3 · `channel: "tool"` · scope `hr.payroll.write` · risk NORMAL พร้อมเหตุผล) · สกิล `hr_payroll` ทุกตัว

| แถว | op | REST | เครื่องมือ | ด่านของคน (personKeys · personGate) |
|---|---|---|---|---|
| P1 | payrollRuns.list | GET /payroll/runs?period&status | hr_payroll_runs_list | PAY |
| P2 | payrollRuns.get | GET /payroll/runs/{runId}?needsReview&unitId | hr_payroll_runs_get | PAY |
| P2 | payrollRuns.employee | GET /payroll/runs/{runId}/employees/{employeeId} | hr_payroll_runs_employee_get | PAY |
| P1 | payrollRuns.leftOut | GET /payroll/left-out?period | hr_payroll_left_out_list | PAY |
| P3 | salaryProfiles.list | GET /payroll/salary-profiles?employeeId&missing | hr_salary_profiles_list | PAY |
| P4 | payAdjustments.list | GET /payroll/adjustments?period&employeeId&status&kind หรือ stranded=true | hr_pay_adjustments_list | PAY |
| P6 | payrollSettings.get | GET /payroll/settings | hr_payroll_settings_get | HOURS |
| P31 | stockCharges.list | GET /payroll/stock-charges?employeeId&period หรือ attention=true | hr_stock_charges_list | PAY |
| P5 | workEntries.preview | GET /payroll/work-entries?period&unitId&state | hr_payroll_work_entries_list | HOURS |
| A7 | attendanceDeductions.list | GET /payroll/attendance-deductions?period&employeeId | hr_attendance_deductions_list | HOURS (เงินเฉพาะผู้ดูเงินเดือน) |
| A7 | attendanceDeductions.get | GET /payroll/attendance-deductions/{adjustmentId} | hr_attendance_deductions_get | PAY |
| B1 | bankFiles.list | GET /payroll/runs/{runId}/bank-files | hr_bank_files_list | STAT |
| F1 | filings.list | GET /payroll/filings?kind&period | hr_filings_list | STAT |
| F1 | taxCerts.summary | GET /payroll/tax-certs/summary?taxYear | hr_tax_certs_summary | STAT |
| C1 | salaryCerts.list | GET /payroll/salary-certs?status | hr_salary_certs_list | STAT |
| P34 | openingYtd.list | GET /payroll/opening-ytd?taxYear&state&employeeId | hr_opening_ytd_list | STAT |
| P25 | workEntries.build | POST /payroll/work-entries/build {period, unitId?} (REST = 403) | hr_payroll_work_entries_build | `hr.payroll.read` · payView |
| P18 | payrollRuns.confirmBranch | POST /payroll/runs/{runId}/branches/{unitId}/confirm (REST = 403) | hr_payroll_runs_confirm_branch | `hr.employee.create` · OWNER หรือ MANAGER ที่ระบุสาขา |

- PAY = `hr.payroll.read` · payView (canViewPayroll) · ข้อมูลเฉพาะสาขาประจำ (ยืมตัวไม่นับ)
- HOURS = `hr.payroll.read` หรือ `hr.employee.create` · canReadWorkEntries — เท่าหน้าจอ: ผู้จัดการที่ไม่เห็นเงินเดือนได้นาที ไม่ได้ยอดเงิน
- STAT = `hr.payroll.pay` · bankGateOf (เจ้าของร้าน หรือ read+pay ที่ให้ชัด + ทุกสาขา) · บริการอ่าน Membership ซ้ำเอง
- รายการทุกตัวรับ `limit` `cursor` และตอบ `items returned truncated nextCursor` (+ `capped` เมื่อตัวอ่านของหน้าจอเองหยุดที่เพดาน)

ไฟล์ใหม่: `hr/payroll-pages.ts` · `hr/api/{paging,payroll-common,serialize-payroll}.ts` · `hr/api/ops/{payroll-read,payroll-prep,statutory-read}.ts` · `scripts/qc-hr-api-6.mts` · แก้ที่เดิม: `registry.ts` `skills.ts` + คู่มือที่สร้างจากทะเบียน · **ไม่ได้แตะ** ฐาน/ตัวห่อ/บริการ/ratchet

## แต่ละตัวจงใจไม่ส่งอะไร
- ทุกตัว: เลขบัตร/ผู้เสียภาษี/ปสส./บัญชีธนาคาร (แม้ปิดบางส่วน) · หมายเหตุและเหตุผลที่พิมพ์เอง · ชื่อผู้ทำ · คีย์ที่ไม่มี `hr.employee.read` ได้ยอดแต่ `name: null`
- runs.list/get: ผู้สร้าง/ผู้อนุมัติ · itemsDigest · หมายเหตุยอดภาษีชดเชยข้ามปี (`payYearCatchUpOf` ไม่มีตัวห่อ) · สาขาที่ยืนยันบอกแค่เวลา ไม่บอกใคร
- runs.employee: รหัสอ้างอิงภายในของบรรทัด · ยอดยกไปงวดหน้า (จอก็ไม่แสดง)
- salaryProfiles: เลขผู้เสียภาษี → `hasTaxId` · payAdjustments: หมายเหตุ → `noteOnFile` · stockCharges: รายละเอียดที่พิมพ์ → `hasDescription`, เลขที่หนังสือยินยอม, เลขอ้างอิงการคืน
- payrollSettings: ชื่อบัญชีเงินของร้านมีเลขยาว → แทนด้วย ••• · ใครยกเลิกการเชื่อม · โปรไฟล์บัญชีจ่าย/ชุดคอลัมน์ของไฟล์โอน (ใบ HRAPI-9)
- bankFiles/filings: เนื้อไฟล์ · **ชื่อไฟล์** (มีเลขนายจ้าง/ผู้เสียภาษีได้) · รายชื่อคน · filings.list บอกชัดว่า "สร้างไฟล์แล้ว ≠ ยื่นแล้ว"
- taxCerts.summary: จำนวนล้วน (มติ "ไม่มีแถวรายคน") — ใบ HRAPI-9 ที่ต้องยกเลิกรายใบต้องมีตัวอ่านรายใบเอง

## ที่ตัดสินเอง
1. **ตัวอ่านแบ่งหน้าใหม่ 2 ตัว** (`payrollRunsPageAs` `payAdjustmentsPageAs`) แทนตัวห่อ: ตัวห่อตัดที่ 50 รอบ / 200 รายการโดยไม่มีทางอ่านต่อ (ร้าน 300 คนมีเกิน 200 รายการต่องวดได้) และ `listRuns` โหลดภาพนิ่งของทุกคนทุกรอบ · ด่านเดียวกัน ข้อสอบเทียบกับตัวห่อ/ตัวอ่านของจอ
2. หน้าของเครื่องมือตัดด้วยไบต์ก่อนถึงสะพาน ⇒ `nextCursor` ชี้แถวสุดท้ายที่ส่งจริง ไม่มีการข้ามแถว (ไม่ขึ้นกับ `cut` ของ `wip/hr-api-1fix` และไม่ขัดกัน)
3. **ดึงชั่วโมงทำงาน**: คนที่ดูแลไม่ครบทุกสาขาต้องระบุ `unitId` (จอทำ "ทุกสาขาที่คนกดดูแล" เงียบ ๆ) — ไม่งั้นการ์ดที่คนหนึ่งเสนอ อีกคนกด จะได้ขอบเขตคนละอัน · ทำต่อจนครบในคำขอเดียว ถ้าเกินเวลาตอบ `complete: false` และบอกให้ดึงต่อทีละสาขา
4. **ยืนยันสาขา**: ปฏิเสธเมื่อยืนยันแล้ว/ไม่มีคนในรอบ (กติกาของปุ่มบนจอ · บริการไม่ตรวจ) · `basis` = คน + ลายนิ้วมือของชั่วโมง + ลายนิ้วมือของรอบ — คำนวณรอบใหม่ด้วยข้อมูลเดิมทุกตัว = ยังยืนยันได้ ชั่วโมงเปลี่ยน = ใบเก่าใช้ไม่ได้
5. `payrollSettings.get` ไม่มียอดค่าจ้าง แต่ทำตามมติ (money + ประวัติ)

## แถว/ส่วนที่ไม่ได้ทำ
- ปุ่ม "ดึงชั่วโมง + คำนวณรายการหักสาย/ขาด" ของหน้ารอบ = P25 + `syncAttendanceDeductions` (ไม่อยู่ในใบนี้) · P26 ปิดผลวันที่ค้างก็ไม่อยู่ — งวดที่มีวันค้างจะดึงแล้วยังขึ้น "ต้องตรวจ" จนกว่าจะปิดผลที่จอ
- `myFiledStockCharges` (ผู้ยื่นที่ไม่เห็นเงินเดือนดูคำขอของตัวเอง) — ควรอยู่กับการถอนใน HRAPI-8 · `giveBackPeriodAs` → HRAPI-8
- ตัวเลือกพนักงานของหนังสือรับรอง = `employees.list` · ตัวอย่างไฟล์/แบบยื่นก่อนสร้าง และโปรไฟล์ธนาคาร/ผู้ยื่น → HRAPI-9
- ใช้ตัวไหนเมื่อไร: สลิปที่ออกแล้ว = `payslips.get` · ตารางรายเดือน/ปี = `reports.get` · รายวันของคนเดียว = `workEntries.days` · คำขอรออนุมัติ = `requests.list` (เขียนไว้ใน hint ของเครื่องมือแล้ว)

## ช่องโหว่/ความไม่ตรงในของเดิม (รายงาน — ไม่ได้แก้)
1. `strandedAdjustments` ตัดที่ 200 แถว **ก่อน** กรองขอบเขตค่าจ้าง ⇒ ผู้ดูที่จำกัดสาขาเห็นรายการค้างไม่ครบเงียบ ๆ (op ตอบ `capped`)
2. `listStockCharges` กรองงวดหลังตัด 200 แถว ⇒ งวดเก่าในร้านใหญ่ว่างทั้งที่มี (op ตอบ `capped`) · หน้าเงินเดือนแสดงรายการเพิ่ม/หักแค่ 30 แถวแรกโดยไม่บอก
3. `confirmBranchHours`: ยืนยันซ้ำเขียนทับชื่อผู้ยืนยันเดิม · รับสาขาที่ไม่มีคนในรอบ · คำขอปลอมจากฟอร์มทำได้ (จอซ่อนปุ่มเท่านั้น) · ชั่วโมงเปลี่ยนภายหลังโดยไม่คำนวณรอบ การยืนยันเดิมยังค้างอยู่
4. ผู้จัดการ `unitAccess: []` ที่อื่นแปลว่าทุกสาขา แต่ `confirmBranchHours` แปลว่าไม่มีสาขา · ผู้จัดการ `["*"]` ที่ไม่เห็นเงินเดือนยืนยันได้ผ่านบริการ แต่จอไม่แสดงรอบให้เขา
5. `workedDaysOf` อ่านแค่ 500 คนแรกเงียบ ๆ (จอของร้านใหญ่กว่านั้นขึ้น "—")
6. `output.ts` ตัดทุกช่องที่ลงท้าย Note รวมถึง boolean อย่าง `hasNote` โดยไม่เตือนตอนโหลดทะเบียน — ผู้สร้างใบอื่นควรรู้

## ควรรู้
- ข้อเสนอเงินเดือนอยู่ในแชทส่วนตัวเท่านั้น ⇒ กติกาแพลตฟอร์มทำให้ **คนอื่นมองไม่เห็นและกดแทนไม่ได้** · ข้อเสนอจากคีย์ เจ้าของร้านเท่านั้นที่เห็น ⇒ คีย์เสนอให้ผู้จัดการสาขายืนยันชั่วโมง (P18) ไม่ได้ผลตามความหมายของงาน — ผู้จัดการต้องสั่งในแชทของตัวเอง

## ผล (โค้ดที่ 76abe98ab · ผลดิบใน `/root/hr-runs/hrapi-6/`)
- `qc-hr-api-6` 18/18 · RESIDUE none — ร้าน seed ตรงทุกสตางค์ · ร้าน 300 คนเดินครบทุก id ครั้งเดียวทั้ง REST และเครื่องมือ · ความลับที่ฝังไว้ไม่หลุดใน REST/เครื่องมือ/MCP/การ์ด/ประวัติ/บันทึกการเรียก
- typecheck (studio) 2 รอบ: `head=7c8e7f3d9` 0 error · `head=76abe98ab` 0 error · fitness 63/63 · fitness:hr 9/9 · gen-hr-api-docs --check ผ่าน
- เขียวครบ: api-0 27/27 · api-0b 25/25 · api-1 16/16 · api-2 74/74 · api-4 24/24 · api-5 21/21 · h4.8 48/48 · h4.3 43/43 · mcp-platform 76/76 · ai-skills 23/23 · tools-batch-b 98/98 · ai-proposals 16/16 · h3.1 58/58 · h3.2 64/64 · h3.4-ytd 44/44 · h3.5 53/53 · h3.8 79/79 · h4.6 69/69
- แดง (รู้อยู่ก่อน): seed-hr-qc 33/34 (D1) · api-svc 393/396 (3 ข้อ offboard ลำดับ `leaveIds`)
- แดง (ไม่อยู่ในรายการที่ผู้คุมแจ้ง · ไม่ได้รันเทียบบนโค้ดฐาน): h3.4 84/85 (Z1 เศษแถวสมุดบัญชี — อาการ LEDGER_GUARD เดียวกับ D1) · h3.6 63/64 (S1.6 เทียบ diff กับฐาน: ฟ้อง payroll.ts, payroll-actions.ts, mcp.ts, qc-hf-hr-privacy.mts — ใบนี้ไม่ได้แตะทั้งสี่ไฟล์)
- ทำโค้ดเสียทีละจุด 8 แบบ แดงครบ: ด่านเห็นเงินเดือน→V1 · ขอบเขตค่าจ้าง→V2 · ห้องส่วนตัว→S1 H1 · ประวัติ→A1 · ช่องทาง tier 3→ทะเบียนโหลดไม่ขึ้น · ใบทั้งร้านกับคนจำกัดสาขา→W1 · ธง truncated→P1 · ชื่อคนกับคีย์→K1 · (ด่านเห็นเงินเดือนมีสองชั้น — ต้องถอดทั้งที่ op และตัวอ่านจึงแดง)

## ยังไม่ได้ตรวจ
- `payAccounts` ที่มีบัญชีจริงและ `payrollSettings` ที่เชื่อมสมุดบัญชี (ร้านทดสอบไม่มีสมุด — ตรวจตัวปิดเลขในชื่อบัญชีแบบ pure) · 50 ทวิ ที่ออกแล้ว/ยกเลิก (ทดสอบเมื่อยังไม่มีใบ)
- ทาง `complete: false` ของการดึงชั่วโมง (ต้องเกิน 25 วินาที) และเวลาจริงของร้าน 300 คนตอนกดยืนยันบน production · `capped` ของทุกรายการ · โมเดลจริง/ลูกข่าย MCP จริง
- กดปุ่มบนจอจริง: P25/P18 เทียบกับ **บริการ** ที่ action เรียก ไม่ได้รัน server action เอง

## คำถามถึงผู้คุม
1. ผู้จัดการที่ไม่เห็นเงินเดือน ใช้ workEntries.preview / attendanceDeductions.list / payrollSettings.get ได้ (นาที/ค่าตั้ง ไม่มีเงิน) เท่าหน้าจอ — ยืนยันไหม หรือให้เฉพาะผู้ดูเงินเดือน?
2. P18 จากคีย์: เจ้าของร้านเท่านั้นที่เห็นการ์ด — ยอมรับ หรือให้แพลตฟอร์มส่งการ์ดถึงผู้จัดการสาขา?
3. 50 ทวิ รายใบ (เลขที่ + ชื่อ) ให้มีตัวอ่านใน HRAPI-9 ไหม?
