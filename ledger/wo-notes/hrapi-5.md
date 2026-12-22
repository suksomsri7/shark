# HRAPI-5 — ค่าตั้งงานบุคคล S2–S18 + P40 (22 ธ.ค. 2569 · `wip/hr-api-5`)

ไฟล์ใหม่: `hr/api/ops/settings.ts` (รายการ) · `ops/settings-policies.ts` (ชุดเดียวต่อระบบ) · `ops/settings-shared.ts` · `serialize-settings.ts` · `scripts/qc-hr-api-5.mts`
แตะของเดิม: `registry.ts` (+2 import +1 บรรทัด) · `ai/skills.ts` (รายชื่อเครื่องมือของ `hr_settings`) · `scripts/gen-hr-api-docs.mts` (ตัวอย่าง curl) · คู่มือที่ generate · **ไม่มีการแก้ไฟล์ฐาน** · รวม `wip/hr-api-full` (dc6c2d862) แล้วด้วย merge

## op 22 ตัว (เขียน 20 · อ่าน 2) — scope เขียน `hr.settings.write` · อ่าน `hr.settings.read` · สกิล `hr_settings` · personKeys `hr.employee.create` ประกาศชัด · tier 2 ทุกตัว เว้น setPaid / otPolicy.put / normalMinutes.put = tier 3 + basis
| แถว | op | REST | เครื่องมือ | channel | risk | ด่านเพิ่มของคน |
|---|---|---|---|---|---|---|
| S2 | shifts.create | POST /shifts | hr_shifts_create | rest+tool | - | สาขาปลายทาง |
| S3 | shifts.update | PATCH /shifts/{shiftId} | hr_shifts_update | rest+tool | - | สาขาของแถว + ปลายทาง |
| S4 | shifts.archive | POST /shifts/{shiftId}/archive | hr_shifts_archive | rest+tool | DESTRUCTIVE | สาขาของแถว |
| S5 | leavePolicies.create | POST /leave-policies | hr_leave_policies_create | rest+tool | - | สาขาปลายทาง |
| S6 | leavePolicies.update | PATCH /leave-policies/{policyId} | hr_leave_policies_update | rest+tool | - | สาขาของแถว + ปลายทาง |
| S6 | leavePolicies.setPaid | (PUT /leave-policies/{policyId}/paid = 403) | hr_leave_policies_set_paid | **tool** | DESTRUCTIVE | สาขาของแถว |
| S7 | leavePolicies.archive | POST /leave-policies/{policyId}/archive | hr_leave_policies_archive | rest+tool | DESTRUCTIVE | สาขาของแถว |
| S8 | leavePolicies.addPreset | POST /leave-policies/presets | hr_leave_policies_add_preset | rest+tool | - | ทุกสาขา |
| S8 อ่าน | leavePresets.list | GET /leave-policies/presets | hr_leave_presets_list | rest+tool | - | - |
| S9 | holidays.create | POST /holidays | hr_holidays_create | rest+tool | - | สาขาปลายทาง |
| S9 | holidays.update | PATCH /holidays/{holidayId} | hr_holidays_update | rest+tool | - | สาขาของแถว + ปลายทาง |
| S10 | holidays.delete | DELETE /holidays/{holidayId} | hr_holidays_delete | rest+tool | - | สาขาของแถว |
| S11 | holidays.applyPreset | POST /holidays/preset | hr_holidays_apply_preset | rest+tool | - | ทุกสาขา |
| S12 | clockSites.put | PATCH /settings/mobile-clock-sites/{unitId หรือ all} | hr_clock_sites_update | rest+tool | - | OWNER/คีย์ตรง + สาขา |
| S13 | clockPolicy.put | PATCH /settings/time-clock | hr_clock_policy_update | rest+tool | - | OWNER/คีย์ตรง + ทุกสาขา |
| S14 | attendancePolicy.put | PATCH /settings/attendance | hr_attendance_policy_update | rest+tool | - | OWNER/คีย์ตรง + ทุกสาขา |
| S15 | otPolicy.put | (PATCH /settings/ot = 403) | hr_ot_policy_update | **tool** | DESTRUCTIVE | ทุกสาขา |
| S16 | laborSettings.put | PUT /settings/labor | hr_labor_settings_update | rest+tool | - | ทุกสาขา |
| S17 | lifecyclePolicy.put | PATCH /settings/lifecycle | hr_lifecycle_policy_update | rest+tool | - | OWNER/คีย์ตรง + ทุกสาขา · ปิดการล้าง PIN/ถอนสิทธิ์ = OWNER |
| S17 อ่าน | lifecycleBoards.list | GET /settings/lifecycle/boards | hr_lifecycle_boards_list | rest+tool | - | OWNER/คีย์ตรง |
| S18 | linePolicy.put | PUT /settings/line | hr_line_policy_update | rest+tool | - | ทุกสาขา |
| P40 | normalMinutes.put | (PUT /settings/normal-minutes = 403) | hr_normal_minutes_update | **tool** | DESTRUCTIVE | OWNER |

## สิ่งที่ตัดสินเอง
1. **Tier 3 ที่พบใน S2–S18/P40** (tool + ยืนยัน 2 ชั้น + basis): P40 = ตัวหารค่าจ้างต่อชั่วโมง (payroll.ts · attendance-pay.ts · ot.ts) · S15 = `otRoundMin` ปัดนาที OT ที่จ่ายลง · ช่อง `paid` ของ S6 = เปลี่ยนเงินของใบลาในเดือนที่ยังไม่อนุมัติ จึงแยกเป็น op ของตัวเอง ส่วนที่เหลือของ S6 ยังเป็น Tier 2
   - S15 ไม่ได้จำกัดเจ้าของร้าน เพราะหน้าจอให้ผู้ตั้งค่าทุกสาขาแก้ได้ (R4)
   - S13 S14 · `graceMin` ของกะ · วันหยุด มีผลกับเงิน**ทางอ้อม** (ผลตัดสินวัน → รายการหัก/ค่าทำงานวันหยุดของงวดที่ยังไม่อนุมัติ) — คงเป็น Tier 2 ตามใบงาน ถ้าผู้คุมเห็นว่าควรเป็น Tier 3 แก้ 2 บรรทัดต่อ op
2. S3/S6 ไม่มีปุ่มบนจอ (action ไม่มีผู้เรียก) แต่บริการมีด่านครบและมีข้อสอบ h1.2 อยู่ ⇒ สร้าง
3. **PDPA (S12):** op ไม่รับช่อง `acceptPdpaNotice` — เปิดลงเวลาด้วยมือถือครั้งแรกของจุดใดต้องให้คนติ๊กในหน้าตั้งค่า (REST และเครื่องมือตอบ `human_confirmation_required`) หลังจากนั้นเปิด/ปิดผ่าน op ได้
4. พิกัดร้าน: รับเข้าได้ ไม่คืนออก (`locationSet`) · การ์ดแสดงพิกัดใหม่ที่ผู้เสนอส่งมาเอง บอกว่าย้ายจากเดิม แต่ไม่แสดงพิกัดเดิม
5. PATCH = ช่องที่ไม่ส่งคงเดิม · PUT (labor, line) = ต้องส่งครบ เพราะบริการเขียนทับทั้งชุดและถือว่าช่องที่ขาดของ LINE = เปิด
6. ช่องที่ไม่รับ: `allowHours` (มติ H2.7) · `sortOrder` ของประเภทการลา (action ไม่ส่ง) · `note`/`presetYear` ของวันหยุด (action รับ แต่ไม่มีบนฟอร์ม) · `photoRequired`
7. การปิดใช้กะ/ประเภทการลาเปิดกลับไม่ได้ ⇒ ยืนยัน 2 ชั้น (REST ยังเรียกได้)
8. path เลี่ยง `/clock…` เพราะรายการห้าม R3 (`/(clock|punch)`) จับชื่อ — ใช้ `/settings/time-clock` `/settings/mobile-clock-sites`
9. การ์ด = `hr.card` ของฐานใหม่ ช่องละบรรทัด "เดิม → ใหม่" (`newLines` / `changeLines` ใน settings-shared.ts ห่อ `line` / `change`) · บรรทัดเตือนผลที่ตามมา = `note` · แม่แบบ 20 ข้อที่เปลี่ยนหมดยาวเกิน 1,500 ตัว ⇒ เสนอไม่ได้ (REST ทำได้)
12. ผลกระทบของฐานใหม่: `laborSettings.put` มียอดเงินบนการ์ด (`money: true`) ⇒ คนเสนอได้เฉพาะแชทส่วนตัว
10. ค่าอ่านปัจจุบันของค่าตั้ง + รายการวันหยุด = HRAPI-1 (S1) ไม่ได้ทำซ้ำ · เพิ่มแค่ 2 ตัวอ่านที่ไม่มีใบไหนมี
11. คำปฏิเสธของบริการแปลงเป็น error ทุกกรณี (403 · 404 · 409 duplicate/state_conflict · 422 · 503 เมื่อ "บันทึกไม่สำเร็จ")

## วิธีพิสูจน์
ระบบคู่แฝดในร้านทดสอบ: A ผ่าน op (REST หรือ เครื่องมือ → ยืนยัน) · B ผ่าน **server action จริง**ด้วยคุกกี้ของคนเดียวกัน ⇒ แถวค่าตั้งต้องเท่ากัน · ตารางสิทธิ์ 6 คน × 20 op × สาขา (252 กรณี) ต้องตอบตรงกับ action ทุกกรณี · การ์ดต้องเปลี่ยนเมื่อเปลี่ยนช่องใดช่องหนึ่ง (ทุกช่องของทุก op) · ยืนยันโดยคนที่เสียสิทธิ์/ถูกจำกัดสาขา = ข้อเสนอคง PENDING ไม่เขียน · ปฏิเสธหลังจอง = FAILED

## ผล (รอบสุดท้าย ที่ 486e5dce5 หลังรวมฐานที่แก้แล้ว)
- qc-hr-api-5 21/21 · qc-hr-api-0b 25/25 · qc-hr-api-0 27/27 · h4.8 48/48 · h4.3 43/43 · mcp-platform 76/76 · ai-skills 23/23 · tools-batch-b 98/98 · ai-proposals 16/16
- h2.4 68/68 · h2.5 79/79 · h2.7 94/94 · h2.9 58/58 · h3.1 58/58 · h4.4 86/86 · h4.5 90/90 · fitness 63/63 · fitness:hr 9/9
- typecheck (studio) `head=486e5dce5` 0 error (รวม 3 รอบทั้งใบ เพราะต้องตรวจใหม่หลังรวมฐาน)
- แดง 4 ชุด ไม่ได้มาจากใบนี้:
  - seed-hr-qc 33/34 — D1 เดิม
  - h1.2 72/73 — S6.4 จับชื่อช่อง `lat|lng` ในไฟล์ฐานของ API (`hr/api/output.ts` รายการช่องต้องห้าม) · ไฟล์ของใบนี้เคยโดนด้วย แก้แล้ว · รอผู้คุมตัดสินข้อยกเว้น
  - h4.2 56/57 — S1.7 เทียบ diff ของ fitness.mts กับฐาน (ใบนี้ไม่ได้แตะ fitness.mts)
  - set-1 24/25 — S1.6 เทียบ prisma/ กับฐาน (migration ของบัญชี)

## ช่องโหว่/ข้อสังเกตในบริการเดิม (ไม่ได้แก้)
- ไม่พบด่านสิทธิ์ที่อยู่แต่ใน action: บริการทั้ง 14 ตัวตรวจเท่าหรือเข้มกว่า action
- บริการไม่ตรวจว่า systemId เป็นระบบ HR ของร้าน (action/ฐาน API ตรวจให้) — ห้ามเรียกจากทางอื่นโดยไม่ตรวจก่อน
- กะ/ประเภทการลา/วันหยุด/จุดลงเวลา/OT/วงจรพนักงาน/LINE: เขียน audit หลัง commit ใน try เดียวกัน ⇒ ถ้า audit ล้ม จะตอบ "บันทึกไม่สำเร็จ" ทั้งที่บันทึกแล้ว (API ตอบ 503 พร้อมบอกให้อ่านซ้ำ) — อ่านจากโค้ด ไม่ได้จำลอง
- แก้กะ/ประเภทการลาที่ปิดใช้แล้วได้ (ไม่เปิดกลับ) · ปิดแล้วเปิดกลับไม่ได้จากที่ใดเลย
- ข้อความของชุดกฎหมายบอก "แก้ที่รายการด้านบน" แต่จอไม่มีปุ่มแก้

## ยังไม่ได้ทำ/ตรวจ
- คำนำ OpenAPI (ข้อ 1, 11) และตารางความหมาย error ในคู่มือยังเขียนว่ามี write แค่ยื่นใบลา — ควรแก้ครั้งเดียวหลังรวมทุกใบ (กัน conflict)
- ไม่ได้เปิดหน้าจอ/การ์ดในเบราว์เซอร์ · ไม่ได้ลองโค้ดเสีย (mutation) · ไม่ได้รัน vis-5c/5d, tenant-v2, h2.1, h2.10 · ไม่มี scripts/qc-hr-h2.12

## คำถาม
1. S13 S14 (และ graceMin · วันหยุด) มีผลเงินทางอ้อม — คง Tier 2 หรือยกเป็น tool-only?
2. S15 หน้าจอให้ผู้ตั้งค่าทุกสาขาแก้ได้ ไม่ใช่เฉพาะเจ้าของร้าน — คงตามจอใช่ไหม? (คำสั่งข้อ 4 บอก OWNER-only "ตามหน้าจอ")
3. เปิดลงเวลาด้วยมือถือครั้งแรก: ให้การกดยืนยันการ์ดนับเป็นการรับรอง PDPA ได้ไหม หรือคงให้ติ๊กในหน้าตั้งค่าเท่านั้น?
