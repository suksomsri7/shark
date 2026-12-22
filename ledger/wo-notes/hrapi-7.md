# HRAPI-7 — รอบเงินเดือน + เงินเดือนรายคน + ค่าตั้งเงินเดือน (22 ธ.ค. 2569 · `wip/hr-api-7` · ฐาน cc766c733)

16 op เขียน · ทุกตัว tier 3 · `channel: "tool"` (คีย์ยิง REST ตรง = 403 `human_confirmation_required`) · สกิล `hr_payroll` · เงินบนการ์ด ⇒ แชทส่วนตัวเท่านั้น

ไฟล์ใหม่: `hr/api/ops/{payroll-run-write,payroll-settings-write,salary-profile-write}.ts` · `hr/api/payroll-card.ts` · `hr/api/serialize-payroll-write.ts` · `scripts/qc-hr-api-7{,b,-lib}.mts`
แตะของเดิม: `registry.ts` · `ai/skills.ts` · `payroll.ts` · `payroll-gated.ts` · คู่มือที่ generate · `hr-api-ratchet.mts` **ไม่ต้องแก้** (ไม่มี scope รุ่นเดิม ไม่มีบริการไร้ด่าน)

## op
| แถว | op | REST (= 403) | เครื่องมือ | scope คีย์ | risk | คนกด: personKeys · personGate |
|---|---|---|---|---|---|---|
| P8 | salaryProfiles.put | PUT /employees/{employeeId}/salary-profile | hr_salary_profiles_update | hr.payroll.write | D | hr.payroll.create · payView · สาขาประจำ (target) |
| P9 P11 | payrollRuns.create | POST /payroll/runs | hr_payroll_runs_create | hr.payroll.write | N | hr.payroll.create · payView+allBranches |
| P12 | payrollRuns.recompute | POST /payroll/runs/{runId}/recompute | hr_payroll_runs_recompute | hr.payroll.write | N | เหมือนบน |
| P17 | payrollRuns.delete | DELETE /payroll/runs/{runId} | hr_payroll_runs_delete | hr.payroll.write | D | เหมือนบน |
| P10 P13 | payrollRuns.approve | POST …/{runId}/approve | hr_payroll_runs_approve | hr.payroll.write | D | hr.payroll.approve · payView+allBranches · รุ่น 2: ไม่ใช่ผู้สร้าง/ไม่มีเงินเดือนตัวเอง |
| P14 | payrollRuns.pay | POST …/{runId}/pay | hr_payroll_runs_pay | hr.payroll.pay | D | hr.payroll.pay · payView+allBranches |
| P15 ข | payrollRuns.payAsCalculated | POST …/{runId}/pay-as-calculated | hr_payroll_runs_pay_as_calculated | hr.payroll.pay | D (danger + เหตุผล) | เหมือนบน |
| P15 ก | payrollRuns.recalculatePayYear | POST …/{runId}/recalculate-pay-year | hr_payroll_runs_recalculate_pay_year | hr.payroll.pay + write | D | บน + คีย์ reverse และ create |
| P16 | payrollRuns.reverse | POST …/{runId}/reverse | hr_payroll_runs_reverse | hr.payroll.pay | D (danger + เหตุผล) | hr.payroll.reverse · payView+allBranches |
| A17 | attendanceDeductions.sync | POST /payroll/attendance-deductions/sync | hr_attendance_deductions_sync | hr.payroll.write | D | hr.payroll.read · payView + canSyncAttendancePay |
| P26 | workEntries.finalize | POST /payroll/work-entries/finalize | hr_payroll_work_entries_finalize | hr.payroll.write | D | hr.payroll.read · payView |
| P35 | payrollSettings.engine | PUT /payroll/settings/engine | hr_payroll_settings_engine_update | hr.payroll.write | D | hr.employee.create · ownerOnly+payView |
| P36 | payrollSettings.book | PUT /payroll/settings/book | hr_payroll_settings_book_update | hr.payroll.write | D | OWNER |
| P37 | payrollSettings.payAccount | PUT /payroll/settings/pay-account | hr_payroll_settings_pay_account_update | hr.payroll.write | D | OWNER |
| P38 | payrollSettings.posting | PUT /payroll/settings/posting | hr_payroll_settings_posting_update | hr.payroll.write | D | OWNER |
| P39 | payrollSettings.attendancePay | PATCH /payroll/settings/attendance-pay | hr_payroll_settings_attendance_pay_update | hr.payroll.write | D | OWNER |

D = DESTRUCTIVE (ยืนยัน 2 ชั้น) · N = NORMAL (ชั้นเดียว): สร้าง/คำนวณใหม่แตะแต่ร่าง ไม่มีเงินออก ไม่ลงบัญชี ลบได้

## บริการที่แก้ (เพิ่มอย่างเดียว · หน้าจอไม่ส่ง = ทางเดิม)
`payroll.ts`
1. `RunExpect` + `runStaleInTx` ใหม่: สถานะ + สุทธิ + จำนวนคน + ลายนิ้วมือแถว อ่านด้วย SQL ใต้ล็อกแถวรอบ (tx ของจ่าย/กลับรายการเปิดบนขอบเขตสมุดบัญชี จึงใช้ตัวอ่านของ model ไม่ได้)
2. `deleteDraftRun(…, expect?)` · `recomputeDraftRun` (อาร์กิวเมนต์ที่ 4 `expect` ทั้งสองรุ่น — ลายเซ็นคงเดิม) · `markPaidRun(opts.expect)` (รุ่น 1 ใช้ตัวใหม่ `markPaidV1Expected` — `markPaid` ถูกข้อสอบตรึงไบต์ จึงไม่แตะ) ทั้งรอบมีสมุด/ไม่มีสมุด และส่งต่อให้การกลับรอบเมื่อเลือกคำนวณใหม่ข้ามปี · `reverseRun(rOpts.expect)` + `reverseRunH37` — ไม่ตรง = `STALE` ไม่เขียน
3. `ReverseRefusalCode` และ `Run2Code` + `STALE` (ตารางข้อความกลับรายการมีเพิ่มหนึ่งแถว)
4. `setSalaryProfile(…, tx?)` / `otRateData(…, db)` รับธุรกรรมของผู้เรียก
5. ประวัติคำปฏิเสธของลบร่าง/คำนวณใหม่: `seen` = ยอดที่ส่งมา (เดิม null เสมอ — หน้าจอยัง null)

`payroll-gated.ts`: ตัวห่อ recompute/delete/pay/reverse รับ `opts.expect` · `setSalaryProfileAs` อ่าน-เทียบ-เขียนใต้ advisory + `FOR UPDATE` ในธุรกรรมเดียว (+ `opts.expect.version`) · ตัวอ่านของการ์ด 4 ตัว `salaryProfileNowAs` `payrollRunFactsAs` `payrollPeriodFactsAs` `payrollHoursFactsAs`

## กันยอดเลื่อน
basis (ก่อนลงมือ) → `hrExpected` → ตัวเทียบใต้ล็อกในบริการ → เครื่องสถานะ · basis มี "รุ่นของรอบ" (หมายเหตุ/inputDigest/ผู้สร้าง/JV) ⇒ คำนวณใหม่ได้ยอดเท่าเดิมก็นับว่าเปลี่ยน
จ่าย: บัญชีเริ่มต้นและ "วันนี้" ถูกแปลงเป็นค่าชัดตอนเสนอ ลงมือด้วยค่านั้น · ข้อเสนอที่ไม่ระบุวันของรอบที่มีสมุด กดข้ามวัน = ข้อมูลเปลี่ยน ต้องเสนอใหม่

## การ์ดแสดงอะไร
- ทุกการ์ดของรอบ: งวด · สถานะ · รุ่นเครื่อง · คนรวมและต่อสาขา · สุทธิ · ยอดก่อนภาษี · เพิ่ม · หัก · ปสส.ลูกจ้าง/นายจ้าง · ภาษี · วันจ่ายตามแผน + ปีภาษี
- สร้าง: จำนวนคน · เงินเดือนฐานรวม · รายการเพิ่ม/หักที่จะเข้า · **บอกว่ายังไม่มียอดสุทธิ** (คิดตอนสร้างเท่านั้น หน้าจอก็ไม่มี) · รายการที่ยังรออนุมัติ · คนไม่มีเงินเดือน · คนไม่เข้ารอบ+เหตุ · รุ่น 2: ชั่วโมงไม่พร้อม ใบลาค้าง · ยอดจริงอยู่ในข้อความหลังสร้าง
- คำนวณใหม่: ยอดเดิม + รุ่น 2 เตือนว่าผู้กดกลายเป็นผู้สร้าง · ลบ: รายการที่จะหลุดกลับ
- อนุมัติ: สมุด + ยอดที่จะลง (รุ่น 1 = ลงครั้งเดียวตัดเงินฝากทันที · รุ่น 2 = ตั้งค้างจ่าย) หรือเหตุที่ไม่ลง · รายการต้องตรวจ · ติดลบ = ไม่ให้เสนอ
- จ่าย: วันจริง · บัญชี (เลขบัญชีเหลือ 4 ตัวท้าย) · รายการบัญชี · "ระบบไม่ได้โอนเงินให้" · ข้ามปี: สองปีภาษี ภาษีเดิม/คิดใหม่ ปีที่นับใน ภ.ง.ด.1/1ก/50 ทวิ
- กลับรายการ: รายการบัญชีที่จะกลับ · รายการที่หลุดกลับ · เงินที่โอนแล้วไม่ย้อน
- เงินเดือน: ทุกช่องเดิม → ใหม่ (ช่องที่ไม่ส่ง = "คงเดิม") · งวดร่างที่ต้องคำนวณใหม่
- ค่าตั้ง: เดิม → ใหม่ + ผลกับรอบที่ค้าง (รอบร่างคงรุ่นของมัน · กลับเป็นรุ่น 1 ไม่ได้เมื่อมีร่างรุ่น 2 — บริการปฏิเสธเอง)

## รุ่น 1 / 2
ค่าปริยายของระบบ = รุ่น 1 (`payrollEngineOf` — ไม่มีคีย์ = 1 · อ่านจากโค้ด ไม่ได้เปิดดู production) · ตัวห่อเลือกตามรอบ · รุ่น 1 รับ `financeAccountId`/`paidOn` ไม่ได้ (บริการจะทิ้งเงียบ ๆ) ⇒ ปฏิเสธตอนเสนอ · รุ่น 1 ที่ไม่ได้ลงบัญชีกลับรายการไม่ได้ (`NO_JV`) — การ์ดอนุมัติเตือนไว้

## เรื่องของตัวเอง (เลียนหน้าจอ)
- รุ่น 1: คนที่มีเงินเดือนในรอบ สร้าง/อนุมัติ/จ่ายเองได้ทั้งหมด — ไม่มีกติกา · การ์ดขึ้น "มีเงินเดือนของผู้สั่งเอง"
- รุ่น 2: คนสร้าง/คำนวณ และคนที่มีเงินเดือนในรอบ อนุมัติไม่ได้ (เว้นเจ้าของร้าน) — ปฏิเสธก่อนจอง ใบคงรอคนอื่น · **แต่จ่ายและกลับรายการเองได้**
- ตั้งเงินเดือนตัวเองได้ (คีย์ create + เห็นเงินเดือน) — การ์ดขึ้นเตือน

## ต่างจากใบงาน / ตัดสินเอง
1. P15 = สอง op แยก (ผลคนละอย่าง) · จ่ายปกติที่ข้ามปีถูกปฏิเสธตั้งแต่เสนอพร้อมชื่อเครื่องมือทั้งสอง
2. sync และ finalize ใส่ DESTRUCTIVE: sync ถอนรายการที่อนุมัติแล้วแต่ยังไม่เข้ารอบได้ · finalize ปิดผลวัน
3. sync/finalize ไม่บังคับทุกสาขา (เท่าปุ่มจริง) — ทำเฉพาะสาขาของ **คนกด** การ์ดบอกไว้ (ใบ 6 เลือกบังคับ unitId กับการดึงชั่วโมง)
4. ลบร่าง/อนุมัติไม่ขอเหตุผล (หน้าจอไม่มีช่อง) · กลับรายการบังคับเหตุผล ≥ 5 (หน้าจอไม่บังคับ — เข้มกว่า)
5. เงินเดือนของคนพ้นสภาพ = ปฏิเสธ (หน้าจอไม่มีฟอร์มให้ แต่ action เองไม่กัน)
6. ไม่รับเลขผู้เสียภาษี/ปสส./บัญชี/รูปแบบค่าจ้าง (`.strict()` ⇒ ปฏิเสธ validation ที่ทางเครื่องมือ · REST ได้ 403 ก่อนเสมอ)
7. ข้อความหลังทำสำเร็จมียอดเงิน (อยู่ใน `resultNote` ของข้อเสนอในแชทส่วนตัว)

## ไม่ได้สร้าง
- **P27 ส่งค่าคอมฯ POS**: `syncStaffCommissionToPayroll` ไม่มีด่านในตัว (ด่านอยู่ใน server action) และไม่ได้ export จากหน้าร้าน `modules/pos/index.ts` ⇒ ต้องแก้โมดูล POS ก่อน · งานรายชั่วโมงส่งให้อยู่แล้ว ปุ่มแค่เร่ง

## ช่องโหว่/ความไม่ตรงในของเดิม (รายงาน — ไม่ได้แก้)
1. รุ่น 1 จ่ายข้ามปีภาษีไม่มีด่าน `PAY_YEAR_CHANGED` (มีเฉพาะรุ่น 2 — อ่านโค้ด `markPaidRun`) ⇒ การ์ดขึ้นคำเตือนแทน
2. `recalcRunForPayYear` กลับรอบเดิมแล้วค่อยสร้างใหม่ คนละธุรกรรม — สร้างไม่ได้ = งวดเหลือแต่รอบที่กลับแล้ว (op ตอบล้มพร้อมบอก · Y2)
3. เลือกคำนวณใหม่ข้ามปี บริการถามบัญชีจ่ายก่อน ทั้งที่ไม่มีการจ่าย — op ส่งบัญชีที่ใช้ได้ของสมุดไปแทน
4. คำนวณใหม่รุ่น 2 ดึงชั่วโมงทำงานและแบ่งใบลาป่วย **ก่อน** ล็อกรอบ ⇒ ถูกปฏิเสธ STALE ในธุรกรรมแล้วชั่วโมงที่ดึงยังอยู่ (basis กันไว้ชั้นหน้า · หน้าจอเป็นแบบเดียวกัน)
5. ไม่มีประวัติเปลี่ยนเงินเดือนจากหน้าจอ (SVC 5.5) · ทาง op มีแถว `hr.api.salaryProfiles.put` + ข้อเสนอที่มีการ์ดเดิม → ใหม่
6. `HrPayrollRun` ไม่มี `updatedAt`
7. ชั้นยืนยันที่สองบนเว็บยังเขียน "ลบ/ยกเลิกถาวร" กับการอนุมัติ/จ่าย (รายงานแล้วใน hrapi-0-fix)
