# HRAPI-4 — ทะเบียนพนักงาน วงจร และคีย์ API (22 ธ.ค. 2569 · `wip/hr-api-4` · ฐาน 2403a3fa6)

11 op ใหม่ (เขียน 10 · อ่าน 1) · ไม่ได้แก้โค้ดฐาน ตัวห่อ หรือบริการเดิมเลย

| แถว | op | REST | เครื่องมือ | scope ของคีย์ | tier | ช่องทาง | personKeys (+ ด่านเพิ่ม) |
|---|---|---|---|---|---|---|---|
| E10 | employees.create | POST /employees | hr_employees_create | hr.employee.write | 2 | rest+tool | hr.employee.create |
| E11 + E12 | employees.update | PATCH /employees/{employeeId} | hr_employees_update | hr.employee.write | 2 | rest+tool | hr.employee.create |
| E14 | employees.restore | POST /employees/{employeeId}/restore | hr_employees_restore | hr.employee.write | 2 | rest+tool | hr.employee.create |
| E18 | schedule.put | PUT /employees/{employeeId}/schedule | hr_schedule_set (สกิล hr_time) | hr.employee.write | 2 | rest+tool | hr.employee.create |
| E25 | lineLink.delete | DELETE /employees/{employeeId}/line | hr_line_link_delete | hr.employee.write | 2 | rest+tool | hr.employee.create |
| E23 | employees.confirmProbation | POST /employees/{employeeId}/probation/confirm | hr_employees_confirm_probation | hr.employee.write | 2 | rest+tool | hr.employee.create + canSeeLifecycle |
| E20 | notes.create | POST /employees/{employeeId}/notes | hr_notes_create | hr.employee.write | 2 | rest+tool | hr.employee.create + canSeeLifecycle |
| E19 + E13 | employees.offboard | POST /employees/{employeeId}/offboard | hr_employees_offboard | hr.employee.write | 3 DESTRUCTIVE | tool | hr.employee.create |
| E17 | pin.clear | DELETE /employees/{employeeId}/pin | hr_pin_clear | hr.employee.write | 3 danger | tool | hr.employee.create |
| K1 | apiKeys.list | GET /api-keys | hr_api_keys_list (hr_settings) | hr.settings.read | อ่าน | rest+tool | api.key.create + ownerOnly |
| K3 | apiKeys.revoke | DELETE /api-keys/{keyId} | hr_api_keys_revoke (hr_settings) | hr.settings.write | 3 danger | tool | api.key.revoke + ownerOnly |

ไฟล์: `hr/api/ops/{employees-write,lifecycle-write,api-keys}.ts` · `hr/api/employee-target.ts` (แถวเดิม + ด่านสาขาประจำ + ภาพรวมผลสิ้นสุดการจ้าง) · `hr/api/serialize-employees.ts` · ข้อสอบ `scripts/qc-hr-api-4.mts`
เพิ่มบรรทัด: `registry.ts` · `ai/skills.ts` · คู่มือที่สร้างอัตโนมัติ · `hr-api-ratchet.mts` ไม่ต้องแก้ (ไม่มี op ใดใช้ scope รุ่นเดิม)

## 🔴 ต่างจากใบงาน
1. **ไม่ได้สร้าง "เริ่มรายการรับเข้า/ออก"** (E21): `wip/hr-api-2` commit d5532c900 สร้าง `checklists.start` แล้ว (POST /employees/{id}/checklists · `hr_checklists_start` · scope `hr.time.write` · tier 1) — สร้างซ้ำ = id/path/ชื่อเครื่องมือชนกันตอนรวม · ผู้คุมต้องเลือกว่าจะคง tier 1 ของใบนั้นหรือเปลี่ยนเป็น tier 2 ตามมติใบนี้
2. **E11 กับ E12 เป็น op เดียว**: ช่องของ E11 (ชื่อ ตำแหน่ง) เป็นส่วนย่อยของ E12 — สองเครื่องมือที่ทำเรื่องเดียวกันทำให้ผู้ช่วยเลือกผิด
3. **E13 "ลบพนักงาน" ไม่มี op แยก**: คือ `employees.offboard` เหตุผล OTHER (บริการเดียวกัน) · ต่างจุดเดียว: ปุ่มลบใช้วันสิ้นสุดที่บันทึกไว้เดิมถ้ามี ส่วน op ใช้วันที่ส่งมา หรือวันนี้ — การ์ดแสดงวันที่จริงเสมอ
4. **เลขแถวในใบงานเลื่อนจากบัญชี**: E14 = กู้คืน · E18 = ตารางงาน · E24 = ทะเบียนลูกจ้าง (สัญชาติ/ประโยชน์อื่น) ไม่ใช่รายการตรวจ — ทำตามความหมายในมติ ไม่ใช่ตามเลข
5. **ผูก/เลิกผูกบัญชีผู้ใช้ไม่ได้สร้าง**: หน้าจอ HR ไม่มีช่องนี้ · ทำได้ที่ ตั้งค่า ▸ ผู้ใช้งาน (`staff/service.ts grantStaffAccess` · คีย์ `settings.staff.write`) ซึ่งสร้างสมาชิกภาพของร้านจากอีเมลด้วย = งานของโมดูล staff ไม่ใช่ HR · การเลิกผูกมีทางเดียวใน HR คือผลของสิ้นสุดการจ้าง
6. **ไม่มี `revokeUserGrants` ในทรีนี้** (ค้นทั้ง src และบันทึก) — สิ้นสุดการจ้างถอนสิทธิ์โดยตั้ง `Membership.acceptedAt = null` + เลิกผูก + ถอดเครื่อง push · ถ้า hook อยู่ในสาขาอื่น ต้องตรวจซ้ำหลังรวม

## เลื่อนตามมติ (ให้เจ้าของตัดสิน) — ส่งช่องเหล่านี้มา = 422
- **ข้อมูลอ่อนไหวที่หน้าจอแก้ได้**: `nationalId` `ssoNumber` `houseRegAddress` `bankName` `bankAccountNo` `bankAccountName` · `phone` `email` `birthDate` · `addressLine` `subdistrict` `district` `province` `postcode` · `emergencyName` `emergencyPhone` `emergencyRelation`
- **ไม่อยู่ในรายชื่อที่มติอนุญาต แม้ไม่อ่อนไหวเท่า**: `gender` `maritalStatus` `note` · `endDate` `probationEndAt` `contractEndAt` (3 วันที่นี้ `employees.get` อ่านได้อยู่แล้ว — คำถามข้อ 1)
- เอกสาร: E5 E15 E16 (`docs`: kind title url note) · E24/E26 ทะเบียนลูกจ้าง: `nationality` `otherBenefits`
- `phone` ตอนเพิ่มพนักงาน: หน้าจอรับ op ไม่รับ
- `name` ฯลฯ ที่ไม่ส่ง = ไม่แตะ · ตัวห่อไม่มีบั๊กล้างช่องแบบเงินเดือน (B1 + T2 พิสูจน์)

## ที่ตัดสินเอง
1. `employmentStatus` รับ PROBATION/ACTIVE (ธงสถานะ) เพราะไม่มีแล้วกู้คืนคนที่สิ้นสุดไม่ได้เลย (ต้องเปลี่ยนสถานะก่อน เท่าหน้าจอ) · แต่ **PROBATION → ACTIVE ของคนที่ยังทำงาน = 409** ให้ใช้ `employees.confirmProbation` (เข้มกว่าหน้าจอ ดูช่องโหว่ข้อ 2)
2. `employees.restore` ปฏิเสธคนที่ยังทำงานอยู่ (หน้าจอไม่มีปุ่ม แต่บริการไม่ตรวจ — ช่องโหว่ข้อ 1)
3. ตารางงานต้องส่งครบ 7 วัน + `graceMin` เสมอ (บริการลบวันที่ไม่ส่ง และตั้งผ่อนผันเป็น 15 เมื่อไม่ส่ง) — วันว่าง = `set: false`
4. คำตอบของงานเขียน = รหัส + สิ่งที่เปลี่ยน ไม่คืนข้อมูลพนักงาน (คีย์ที่มีแต่ scope เขียนต้องไม่ได้อ่าน)
5. คนที่ยืมตัวมา/สาขาอื่น = ปฏิเสธแบบเดียวกับไม่มีอยู่ ตั้งแต่ตอนเสนอ · พนักงานที่พ้นสภาพ: ตาราง/PIN = 404 · แก้ข้อมูล กู้คืน บันทึก = ทำได้
6. **คีย์เสนอเพิกถอนตัวเองไม่ได้** — เพิกถอนแล้วข้อเสนออื่นของคีย์นั้นตายหมด จึงให้คนสั่งเอง · คีย์อื่นหรือคนในแอปเสนอได้
7. รายการคีย์ไม่ส่ง `prefix` (หน้าจอแสดง) และไม่ส่งรายการ scope — มีแค่ชื่อชุด + `canUsePayData`
8. `notes.create`: หัวข้อ/เนื้อไม่ขึ้นการ์ด (มติ R3) ⇒ คนกดเห็นแค่ความยาว + รหัส · คำแนะนำในเครื่องมือให้ผู้ช่วยทวนข้อความก่อนเสนอ · ซ่อนหนังสือเตือน = 422 (บริการเดิมเปลี่ยนเป็น "เห็น" เงียบ ๆ)
9. PIN: การ์ดบอกคนกดว่าตั้งไว้ไหม/เมื่อไร · คีย์ที่เสนอไม่เห็น
10. ผู้ผูก LINE ได้แจ้งเตือนในแอปเมื่อถูกยกเลิก (บริการเดิม) — บอกบนการ์ดแล้ว

## เครื่องมือเดิมที่ซ้อน
`hr_create_employee` (เขียนมือ · คนเท่านั้น) ยังอยู่ · ต่างจาก `hr_employees_create`: ของเดิมรับเบอร์โทร ไม่มีสาขา (จึงเฉพาะผู้ดูแลทุกสาขา) และใช้ระบบ HR แรกของร้าน · คนเห็นทั้งสองตัว — ควรเลิกใช้ตัวเดิมภายหลัง

## ช่องโหว่ด่านในโค้ดเดิม (รายงาน ไม่ได้แก้)
1. 🟠 `restoreEmployeeAction` / `restoreEmployeeAs` ไม่ตรวจว่าพนักงานพ้นสภาพ — ยิงฟอร์มกับคนที่ยังทดลองงาน = กลายเป็น "ประจำ" โดยไม่ผ่านด่าน/ประวัติของการผ่านทดลองงาน (อ่านจากโค้ด + ข้อสอบ T3 แดงเมื่อถอดด่านของ op)
2. 🟠 ฟอร์มโปรไฟล์เปลี่ยนสถานะ ทดลองงาน → ประจำ ได้ด้วยคีย์ทะเบียนธรรมดา (ผู้จัดการตามบทบาทก็ได้ และทำกับตัวเองได้) ขณะที่ปุ่ม "ผ่านทดลองงาน" ต้องมีคีย์ชัด ห้ามทำกับตัวเอง และลงประวัติ (อ่านจากโค้ด ไม่ได้ทดสอบทางหน้าจอ)
3. 🟡 `setSchedule` ลบแล้วเขียนทีละวันนอกธุรกรรม — ล้มกลางทาง = ตารางครึ่งเดียว · REST จะตอบ 5xx โดยไม่รู้ว่าเขียนไปแค่ไหน

## ผล (โค้ดเดียวกับ commit สุดท้าย)
- **qc-hr-api-4 24/24** · RESIDUE none · ลองทำโค้ดเสีย 7 จุด (กู้คืนคนทำงาน · สาขา · บัญชีผู้จัดการ · คีย์ปิดตัวเอง · เนื้อบันทึกบนการ์ด · ล้างอีเมล · basis ของ PIN) = แดง 8 ข้อตรงจุด แล้วคืนโค้ด
- qc-hr-api-0 27/27 · 0b 25/25 · 1 16/16 · h4.8 48/48 · h4.3 43/43 · qc-mcp-platform 76/76 · qc-ai-skills 23/23 · tools-batch-b 98/98 · proposals 16/16 · h1.1 81/81 · h4.4 86/86 · h4.5 90/90
- ที่ 8887f34dd (commit โค้ด): qc-hr-api-4 24/24 · 0b 25/25 · h4.8 48/48 รันซ้ำ · fitness + fitness:hr exit 0 · typecheck (studio) `head=8887f34dd` 0 error (รอบที่ 2 · รอบแรก 0 error ที่โค้ดเดียวกัน) — ชุดอื่นรันก่อน commit บนโค้ดเดียวกันทุกไบต์
- **แดงอยู่ก่อน ไม่ใช่ของใบนี้** (รันซ้ำโดยใช้ทะเบียน + สกิลของฐาน 2403a3fa6 แล้วแดงเหมือนกัน):
  - `qc-hr-api-svc` 393–394/396 (ฐาน 393/396): `offboardEmployee/*` 2–3 ข้อ — ต่างแค่ลำดับรหัสใบลาใน `after.leaveIds` ของประวัติระหว่างคู่แฝด · ชุดข้อที่แดงเปลี่ยนทุกรอบ
  - `qc-hr-h0.5` 67/71 (ฐาน 67/71): S6.2 S6.4 S6.5 S6.7 สคริปต์ backfill PIN เห็น 0 แถวในฐานเลน
  - seed-hr-qc 33/34 (D1 เดิม)

## ยังไม่ได้ตรวจ
- โมเดลจริง / ลูกข่าย MCP จริง / หน้าจอการ์ดบนเว็บและแอป · ค่าตั้งวงจรที่ไม่ใช่ค่าเริ่มต้น (ปิดการล้าง PIN / ปิดการถอนสิทธิ์) ไม่มีข้อสอบของ op · คำขอสลับกะที่ถูกยกเลิกตอนสิ้นสุดการจ้างไม่มีแถวทดสอบ · ถังจำกัด 10 ครั้ง/10 นาทีของ PIN ผ่านข้อเสนอ · ผลต่อรอบเงินเดือนหลังสิ้นสุดการจ้าง (ข้อความบนการ์ดอ่านจาก `payroll.ts` ไม่ได้รันรอบ)

## คำถามถึงผู้คุม
1. ให้ `employees.update` รับ `probationEndAt` `contractEndAt` `endDate` ไหม? (ไม่มีแล้วเริ่มทดลองงานผ่าน API ได้แต่ตั้งวันครบไม่ได้ · วันสิ้นสุดเก่าของคนที่กู้คืนแก้ไม่ได้)
2. `checklists.start` ใช้ของ HRAPI-2 (tier 1 · `hr.time.write`) ตามที่ทำไว้ได้ไหม?
3. เนื้อบันทึก/หนังสือเตือนที่คนกดยืนยันมองไม่เห็นบนการ์ด ยอมรับไหม? (แก้ทีหลังไม่ได้ และหนังสือเตือนพนักงานเห็นทันที)
4. เลิกใช้ `hr_create_employee` เมื่อรวมครบไหม?
