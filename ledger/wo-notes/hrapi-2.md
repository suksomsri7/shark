# HRAPI-2 — งานเขียนประจำวัน (22 ธ.ค. 2569 · `wip/hr-api-2` · ฐาน = `wip/hr-api-full` 0e1407e00 · ฐานข้อมูล QC4)

สร้าง 12 op จาก 13 แถว · ทุกตัว tier 1 · `rest+tool` · kind write · ไม่ได้แตะโค้ดฐาน (HRAPI-0) และไม่ได้แก้บริการเดิม

| op | REST | เครื่องมือ (สกิล) | scope | personKeys (+ personGate) | บริการ |
|---|---|---|---|---|---|
| roster.generate | POST /roster/generate | hr_roster_generate (hr_time) | hr.roster.write | hr.employee.create | generateFromTemplate |
| roster.copyWeek | POST /roster/copy-week | hr_roster_copy_week (hr_time) | hr.roster.write | hr.employee.create | copyWeek |
| rosterEntries.create | POST /roster/entries | hr_roster_entries_create (hr_time) | hr.roster.write | hr.employee.create | addEntry |
| rosterEntries.update | PATCH /roster/entries/{entryId} | hr_roster_entries_update (hr_time) | hr.roster.write | hr.employee.create | moveEntry |
| rosterEntries.delete | DELETE /roster/entries/{entryId} | hr_roster_entries_delete (hr_time) | hr.roster.write | hr.employee.create | removeEntry |
| corrections.create | POST /corrections | hr_corrections_create (hr_time) | hr.time.write + hr.time.decide | hr.employee.create | requestCorrection |
| corrections.cancel | POST /corrections/{correctionId}/cancel | hr_corrections_cancel (hr_time) | hr.time.write | hr.employee.create | cancelCorrection |
| otRequests.create | POST /ot-requests | hr_ot_requests_create (hr_time) | hr.time.write | hr.employee.create + ด่านจริงของโอที | requestOt |
| otRequests.cancel | POST /ot-requests/{otRequestId}/cancel | hr_ot_requests_cancel (hr_time) | hr.time.write | hr.employee.create | cancelOtRequest |
| leaves.cancel | POST /leaves/{leaveId}/cancel | hr_leaves_cancel (hr_time) | hr.time.write | hr.leave.request | cancelLeave |
| checklists.start | POST /employees/{employeeId}/checklists | hr_checklists_start (hr) | hr.time.write | hr.employee.create + canSeeLifecycle | startChecklistAs (ตัวห่อ SVC) |
| checklistTasks.update | PATCH /checklist-tasks/{taskId} | hr_checklist_tasks_update (hr) | hr.time.write | hr.employee.create | setTaskDone |

ไฟล์ใหม่: `hr/api/ops/{roster,requests,checklist}-write.ts` · `serialize-write.ts` · `write-lookup.ts` (อ่านแถวเดียวทำการ์ด/ตรวจเป้าหมาย) · `write-refusal.ts` (ข้อความคงที่ของบริการ → รหัส) · `scripts/qc-hr-api-2.mts`

## ไม่ได้สร้าง
- **R10 ยื่นสลับกะแทน** — แถวในรายการสำรวจผิด: `swap.ts requestSwap` รับเฉพาะเจ้าของกะที่ผูกบัญชีผู้กด ("ไม่มีการยื่นแทน" มติ Q4) · `requestSwapAction` ไม่มีผู้เรียก ทางที่ใช้จริงคือ `selfRequestSwapAction` ⇒ เป็นงานของตัวพนักงานเอง = `me.swaps.create` (M13 · HRAPI-11)
- L6 ไม่ต้องใช้ตัวห่อ: หัวไฟล์ `leave-gated.ts` บอกเองว่า `cancelLeave(…, { hideForeign: true })` ตรวจผู้ยื่นเองแล้ว

## 🔴 เรื่องที่ผู้คุมต้องรู้
1. **คีย์ยื่นแก้เวลา = แก้เวลาทันที** ไม่ใช่คำขอรออนุมัติ: เจ้าของร้านยื่น = APPROVED + ใช้ผลในธุรกรรมเดียว (H2.6 Q4) และคีย์ทำงานในนามเจ้าของร้าน · จึงบังคับคีย์ถือ `hr.time.decide` เพิ่ม (ชุด hr-operate / hr-admin มีทั้งคู่) · summary บอกตรง ๆ · การ์ดมีบรรทัด "เจ้าของร้านกดยืนยัน = แก้ทันที"
   ผลข้างเคียง: `corrections.cancel` แทบไม่มีงานให้คีย์ทำ (ใช้กับคนเป็นหลัก)
2. **ข้อความในใบงาน "คีย์เดิมตัดสินคำขอที่ตัวเองยื่นไม่ได้" ไม่จริงกับโอที**: `ot.ts decideOtRequest` ยกเว้น OWNER จากกติกาสองคน ⇒ ถ้า HRAPI-3 เรียกตรง คีย์เดียวยื่นแล้วอนุมัติโอทีเองได้ (โอที = เงิน) · ไม่ได้เขียนข้อความนั้นลง summary · HRAPI-3 ต้องกันเอง หรือให้ผู้คุมตัดสิน
3. **โอที แคบกว่าหน้าจอ 1 กลุ่ม**: พนักงาน (STAFF) ที่ถือ `hr.payadjust.request` อย่างเดียวยื่นแทนบนหน้าจอได้ แต่ใช้เครื่องมือไม่ได้ — ฐานถือว่าคีย์ `hr.payadjust.*` ใน `personKeys` = tier 3 จึงประกาศคีย์จริงไม่ได้ · ไม่ได้ผ่อนกติกาของฐานเอง (ปิดไว้ก่อน)

## ตัดสินใจเอง
- ข้อความเหตุผลใช้ชื่อ `requestNote` (แก้เวลาบังคับ 3–200 · โอทีไม่บังคับ ≤ 200) · ไม่ส่งกลับ ไม่ขึ้นการ์ด/ประวัติ/บันทึก MCP
- ตารางกะทุกงานได้แถว "ยังไม่ประกาศ" และไม่แจ้งใคร เหมือนบอร์ด · ลบแถวที่ประกาศแล้ว = หายทันที · ย้าย/ลบ ยกเลิกคำขอสลับกะที่ค้าง (การ์ดบอกจำนวน) · ย้าย/ลบมี `basis` ⇒ แถวเปลี่ยนหลังเสนอ = ไม่เขียน
- กติกาชั่วโมง (`checkRules`) เตือนอย่างเดียว: REST คืน `warnings` · การ์ดบอกหลังยืนยัน · อ่านคำเตือนไม่ได้ = `warnings: null` (งานเขียนสำเร็จแล้ว)
- ไม่ซ้ำกับ `hr_draft_roster` (ร่างหลายช่องว่างของคนที่ล็อกอิน ≤ 7 วัน · คีย์ใช้ไม่ได้) — hint ของ `hr_roster_entries_create` ชี้ไปหามัน
- เข้มกว่าหน้าจอ: `unitId` ที่ไม่รู้จัก = 404 (บริการเดิมตอบสำเร็จ 0 กะ) · ช่องที่ใช้กับ action ของการแก้เวลาไม่ได้ = 422 (เดิมถูกมองข้าม) · ส่งเวลาเริ่มอย่างเดียว = 422
- นอกสาขา = 404 เหมือนไม่มีจริง · รหัสของบริการอยู่ใน `hint: "code=…"` · คำปฏิเสธที่รู้แน่ว่ายังไม่ได้เขียนปล่อย Idempotency-Key
- ยกเลิกคำขอแก้เวลา/โอทีของ "ตัวเอง" โดย STAFF ที่ไม่มี `hr.employee.create` = งาน `me.*` (M12 M17) ไม่ผ่านที่นี่
- `DELETE` ต้องส่ง `Content-Type: application/json` + `{}` (ด่านเนื้อคำขอของ HRAPI-0)

- แถวลงเวลาเดิมบนการ์ด (CHANGE/VOID) อ่านผ่าน `correctablePunches` ซึ่งตรวจสาขา ณ วันท้ายช่วง ⇒ พนักงานที่ถูกยืมตัวไปสาขาอื่นวันนี้ ผู้จัดการสาขาเดิมอาจเสนอ VOID ของวันเก่าผ่านเครื่องมือไม่ได้ (REST ไม่กระทบ · ทำที่หน้าจอได้ถ้าหน้าจอแสดงแถวนั้น)

## พบในบริการเดิม (รายงาน ไม่ได้แก้)
1. ใบลาที่ยื่นแทนพนักงานซึ่งมีบัญชี และร้านมีสายอนุมัติ: ผู้ยื่นแทนยกเลิกเองไม่ได้ (คำขอในสายเป็นชื่อพนักงาน — `service.ts:828`) · API ตอบ 403 ตามนั้น ⇒ คีย์ยกเลิกใบที่ตัวเองยื่นได้เฉพาะพนักงานที่ไม่มีบัญชี หรือร้านไม่มีสาย
2. `cancelLeave` ตอบ "ยกเลิกได้เฉพาะใบลาที่คุณยื่นเอง" กับผู้ยื่นแทนตัวจริงเมื่อใบถูกตัดสินแล้ว (ข้อความผิดเหตุ) · op แปลงเป็น 409 ALREADY_DECIDED
3. `roster.list` ไม่คืนแถวที่ยังไม่ประกาศ ⇒ ผู้ใช้ API ไม่มีทางรู้รหัสแถวที่ได้จากสร้าง/คัดลอก (รู้เฉพาะแถวที่เพิ่มทีละกะ) — ต้องมีตัวอ่านแถวร่างถ้าจะให้แก้ต่อได้
4. คู่มือ: ความหมายของรหัสใน `gen-hr-api-docs.mts` (state_conflict · duplicate · unprocessable · idempotency_*) ยังพูดถึงแต่ใบลา/สลิป — ไม่ได้แก้เพราะใบอื่นแตะไฟล์เดียวกัน ควรแก้ที่ใบรวม

ไม่พบบริการที่ขาดด่านสิทธิ์ใน 12 ตัวที่เรียก (เรื่องอนุมัติโอทีของตัวเองอยู่ในหัวข้อ 🔴 ข้อ 2)

## ผล
โค้ดตัวสุดท้าย = 617310a8a · typecheck (studio) `head=617310a8a` rc=0 errors=0 (รอบสองจากสองรอบ · รอบแรก 9b60a4370 ก็ 0)

รันที่โค้ดสุดท้าย: qc-hr-api-2 **74/74** · qc-hr-h2.6 56/56 · qc-hr-h4.8 48/48 · fitness (ด่านก่อน commit) ผ่าน

รันที่ 9b60a4370 (ก่อนเปลี่ยนวิธีอ่านแถวลงเวลาบนการ์ดแก้เวลา · ไม่ได้รันซ้ำ): seed-hr-qc 34/34 · qc-hr-api-0 27/27 · 0b 25/25 · h4.3 43/43 · qc-mcp-platform 76/76 · qc-ai-skills 23/23 · tools-batch-b 98/98 · proposals 16/16 · fitness 63/63 · fitness:hr 9/9 · h2.1 90/90 · h2.2 60/60 · h2.3 79/79 · h2.9 58/58 · h4.4 86/86

🔴 ยังแดง 2 ชุด (ไม่ได้แก้):
- `qc-hr-leave-3` 52/53 — ST4 ฟ้อง `system-catalog.ts` เขียน settings · ใบนี้ไม่ได้แตะไฟล์นั้น และ commit ล่าสุดของไฟล์อยู่บน main แล้ว
- `qc-hr-api-svc` 394/396 แล้ว 393/396 — ทุกข้อเป็น `offboardEmployee/*`: `leaveIds` ใน audit ครบแต่**เรียงคนละลำดับ** และข้อที่แดงเปลี่ยนไปในแต่ละรอบ ⇒ น่าจะเป็นข้อสอบ/บริการที่ไม่ได้กำหนดลำดับ ไม่เกี่ยวกับ op ของใบนี้ (ไม่ได้รันบนฐานเปล่าเพื่อยืนยัน) — ให้ผู้สร้าง SVC ดู

h2.6 S1.3 เคยแดงเพราะใบนี้อ่านตารางลงเวลาเอง → แก้ที่โค้ดให้ใช้ `correctablePunches` (ข้อสอบไม่ถูกแก้)

ลองทำโค้ดเสีย 4 แบบพร้อมกัน (ด่านสาขาของการ์ด · basis ของการย้ายกะ · กลืนคำปฏิเสธของแก้เวลา/ยกเลิกโอที) บนข้อสอบรุ่น 69 ข้อ = แดง 11 ข้อ ตรงจุด

## ยังไม่ได้ตรวจ
- ไม่ได้เปิดหน้าจอ (การ์ดบนเว็บ/แอป) · ไม่ได้เรียกโมเดลจริงหรือลูกข่าย MCP จริง
- การสร้างการ์ดบนบอร์ดงานหลัง `checklists.start` (ตัวรับ event เดิม ไม่ได้รันในข้อสอบนี้)
- ยกเลิกใบลาที่อนุมัติทันทีของเจ้าของร้านผ่าน API ไม่มีข้อสอบของตัวเอง (บริการเดิมมี)

## คำถาม
1. คีย์แก้เวลาพนักงานได้ทันทีโดยไม่มีคนยืนยัน — ยอมรับ หรือเปลี่ยน `corrections.create` เป็น `tool` อย่างเดียว?
2. โอที: ให้ฐานยกเว้น `personKeys: ["hr.payadjust.request"]` ของ op ที่ไม่ใช่การปรับเงินจาก tier 3 ไหม (จะได้เท่าหน้าจอ · HRAPI-3 O3/O4 ชนเรื่องเดียวกันกับ `hr.payadjust.approve`)?
