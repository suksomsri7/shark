# HRAPI-5-FIX — รอบแก้เดียวของค่าตั้งงานบุคคล (22 ธ.ค. 2569 · `wip/hr-api-5fix` · ฐาน c9883cbe2 · ฐานข้อมูล QC4)

ผลตรวจอิสระ = `/tmp/hr-api/hrapi-5-review.md` · ข้อสอบใหม่ `scripts/qc-hr-api-5b.mts` (17 ข้อ) · ข้อเดิมใน `qc-hr-api-5.mts` / `qc-hr-api-2.mts` ที่เปลี่ยนตามมติ ติดป้าย `ORACLE-EDIT (HRAPI-5-FIX)`

## ฐานที่รวมแล้ว (รันก่อนแก้)
seed 34/34 · api-0 27/27 · 0b 25/25 · api-1 16/16 · api-2 74/74 · api-5 21/21 · h4.8 48/48 · h4.3 43/43 · ai-skills 23/23 · tools-batch-b 98/98 · fitness 63/63 · fitness:hr 9/9 — ไม่มีของเสียจากการรวม จึงไม่มี commit `merge —`

## ข้อค้นพบ → สิ่งที่แก้ → ข้อสอบ
| ข้อ | ตรวจในโค้ดแล้ว | แก้ | ข้อสอบ |
|---|---|---|---|
| B1 วันหยุด | จริง (judge.ts อ่านแถววันหยุดสด → HOLIDAY_WORK/HOLIDAY_PAY) | 4 op = tier 3 `tool` DESTRUCTIVE + basis · การ์ดบอกผลกับงวดที่ยังไม่อนุมัติ · ชุดราชการแสดงวัน+ชื่อทุกวัน บรรทัดละวัน | T1a · N1 · S2 R2 |
| B2 ประเภทการลา | จริง (sickSplits · policyOrder เลือกแถวสาขาก่อน) | create/update/archive = tier 3 · เลือกปิดด้วยระดับ ไม่ใช่ตรวจชื่อซ้ำ · การ์ดของประเภทเฉพาะสาขาบอกว่าจะมาแทนประเภททั้งร้านตัวไหน · addPreset: คีย์ส่ง `quotaDays` `paid` `minServiceDays` = 403 | T1b · T2 |
| B2 กะ | จริงเฉพาะ `graceMin` (อ่านสด judge.ts:285 + ลายนิ้วมือ work-entries.ts:255) · เวลา/พักไม่ย้อนหลัง (แถวตารางเก็บสำเนา) แต่ไหลเข้าแถวใหม่/คัดลอก | แยก `shifts.setTimes` (เริ่ม เลิก ข้ามคืน พัก ผ่อนผัน) tier 3 · `shifts.update` เหลือ ชื่อ รหัส สี ลำดับ | T1c · R2 |
| B2 การตัดสินผล | จริง (`earlyOut*` `otStepMin`) · `absentAfterMin` ไม่กระทบวันที่ปิดแล้ว แต่อยู่กลุ่มตัดสินผล | แยก `attendanceAlerts.put` (3 ช่องเตือน) tier 2 · ที่เหลือ tier 3 | R2 · E1 G1 |
| N9 รอบลงเวลา | จริง (ผูกรอบเข้ากะ) | tier 3 | R2 |
| N8 จุดลงเวลา | จริง | คีย์ REST: เลิกบังคับตำแหน่ง · รัศมีกว้างขึ้น · แตะพิกัดที่ตั้งไว้แล้ว = 403 · **เพิ่มเอง**: รับสัญญาณแม่นยำน้อยลง (`minAccuracyM` สูงขึ้น) = 403 เหตุผลเดียวกัน · จุดที่ยังไม่มีแถวเทียบกับค่าตั้งต้น (บังคับตำแหน่ง · 150 ม. · 100 ม.) | N8 |
| F1 | จริง | คีย์ REST สลับ true→false ของสองช่อง = 403 · เสนอผ่านเครื่องมือได้ | T8 |
| F2 | จริง | `HR_ID` กลางใน `api/op.ts` (`^[\w.-]{1,64}$`) ใช้ทุกไฟล์ op · รหัสใน path ตรวจที่ `defineHrOp` ⇒ 422 ทุก op | T5 (cuid/uuid ผ่าน) |
| F3 | จริง | การ์ดที่มีพิกัดเสนอได้เฉพาะแชทส่วนตัว — **ใช้ `hr.money` ชั่วคราว มี `TODO(hr.private)`** เพราะฐานนี้ยังไม่มี · ปิดบังพิกัดใน `mcp/mask.ts` · ไม่มี "(เท่าเดิม)" · คำตอบของ REST ไม่ต่างกันเมื่อเดาถูก/ผิด | T10 |
| F4 | จริง | `typed()` ใน `card.ts`: ค่าที่คนพิมพ์อยู่ใน «…» เนื้อถูกตัด « » · ใช้กับทุกชื่อ/รหัส/สาขา/บอร์ด/หัวข้อของค่าตั้ง · แม่แบบบรรทัดละข้อพร้อมตำแหน่ง | T9 |
| F5 | จริง | การ์ดบอกเวลาที่จะบันทึกจริง (ข้ามคืน · 24:00 · รวมกี่ชั่วโมง) ด้วยตัวคิดเดียวกับบริการ (`shiftTimesPreview` ใน settings.ts) + คำเตือนกฎหมายข้อความเดียวกับจอ | T9 · T1b T2 |
| F6 | จริง | summary ตรงความจริง + การ์ดบอกจำนวนวันที่ต้องคิดผลใหม่ (นับเฉพาะเดือนที่ยังไม่อนุมัติ) — เพิ่มผ่อนผัน = จำนวนพอดี · ลดผ่อนผัน = "ไม่เกิน N" เพราะวันที่ "ตรงเวลา" ไม่ได้เก็บนาทีที่มาช้า | T1c |
| F7 | จริง | ตัด `unitId` ออกจาก shifts.update / setTimes / leavePolicies.update | T4 |
| F8 | จริง | การ์ดบอกจำนวนใบลา + basis = แถว + รหัสใบลาทุกใบ | N1 |
| N1 | จริง | การ์ดปิดใช้บอกแถวตารางตั้งแต่วันนี้ / ใบลาที่รอ | N1 |
| N3 | **จริงครึ่งเดียว** | ค่าแรงบันทึกไม่ได้ = 503 · ข้อ LINE ผู้ตรวจอ่านผิด: ข้อความเท่ากับ `HR_UNIT_NOT_FOUND_TEXT` ทุกตัวอักษร จึงตอบ 404 อยู่แล้ว (เพิ่มข้อสอบไว้) | N3 · api-5 N1 |
| N4 | จริง | ชื่อ/รหัส/หัวข้อ: ขึ้นบรรทัด+อักขระควบคุม = 422 · หัวข้อแม่แบบห้าม `\|` | T9 |
| N5 N6 N7 | จริง | รายชื่อวันหยุด · บอกการเรียงใหม่แม้มีเพิ่ม/ตัด · summary ของบอร์ดบอกว่าเป็นทุกระบบบอร์ด | N1 T9 |
| คำว่า `/clock` | เลี่ยงชื่อจริง | กติกาใหม่ `punchServiceUse` (ratchet) → fitness **F13.25** + h4.8 S8: โค้ด `hr/api/**` ห้าม import `clock` / `pos-seam` หรือเรียก `clock( clockWithPin kioskClock mobileClock clockSelf` · path เปลี่ยนเป็น `/settings/clock` `/settings/clock-sites/{unitId}` | R1 |
| HRAPI-2 `corrections.create` | จริง | `tool` tier 3 (ความเสี่ยงประกาศ NORMAL = กดครั้งเดียว: แก้ซ้ำได้ เดือนที่อนุมัติแล้วบริการปฏิเสธ) + basis = การลงเวลาของวันนั้น/แถวนั้น · เลิกบังคับ `hr.time.decide` | api-2 S1 C1 C2 `corrections.create.*` |

## op ค่าตั้งหลังแก้ (24)
| op | REST | tier | channel |
|---|---|---|---|
| shifts.create | POST /shifts | 2 | rest+tool |
| shifts.update (ชื่อ รหัส สี ลำดับ) | PATCH /shifts/{shiftId} | 2 | rest+tool |
| **shifts.setTimes** (ใหม่ · `hr_shifts_set_times`) | PATCH /shifts/{shiftId}/times | 3 | tool |
| shifts.archive | POST /shifts/{shiftId}/archive | 2 | rest+tool |
| leavePresets.list · lifecycleBoards.list | GET | อ่าน | rest+tool |
| leavePolicies.create / update / setPaid / archive | … | 3 | tool |
| leavePolicies.addPreset | POST /leave-policies/presets | 2 | rest+tool (3 ช่องเงิน: คีย์ REST = 403) |
| holidays.create / update / delete / applyPreset | … | 3 | tool |
| clockSites.put | PATCH /settings/clock-sites/{unitId} | 2 | rest+tool (ทำให้หลวม: คีย์ REST = 403) |
| clockPolicy.put | PATCH /settings/clock | 3 | tool |
| attendancePolicy.put | PATCH /settings/attendance | 3 | tool |
| **attendanceAlerts.put** (ใหม่ · `hr_attendance_alerts_update`) | PATCH /settings/attendance/alerts | 2 | rest+tool |
| otPolicy.put · normalMinutes.put | … | 3 | tool |
| laborSettings.put · linePolicy.put | … | 2 | rest+tool |
| lifecyclePolicy.put | PATCH /settings/lifecycle | 2 | rest+tool (ปิดการถอนสิทธิ์: คีย์ REST = 403) |

## แตะไฟล์นอก HR
`src/lib/mcp/mask.ts` (ชื่อช่องพิกัด) · `src/lib/ai/skills.ts` (2 ชื่อเครื่องมือ) · บริการ HR: เพิ่ม `shiftTimesPreview` ใน `hr/settings.ts` ตัวเดียว (ไม่เปลี่ยนพฤติกรรมเดิม)

## ไม่ได้แก้ / ต้องให้ผู้คุมตัดสิน
1. **N2** PATCH พร้อมกันสองครั้งของ `updateShift` ทับกันได้ (basis ตรวจนอกธุรกรรม) — ไม่อยู่ในมติ · ช่องเวลาเล็ก
2. 🔴 **ทางอ้อมที่ยังเหลือของเวลาผ่อนผัน**: คีย์สร้างกะใหม่ผ่าน REST ได้ (`shifts.create` tier 2 รวม `graceMin`) แล้วย้ายแถวตารางไปใช้กะนั้นด้วย `rosterEntries.update` (HRAPI-2 · tier 1) — ตารางกะเองก็เป็นฐานของเงิน ควรตัดสินพร้อมการตรวจ HRAPI-2
3. เปลี่ยน `money:` ของ clockSites.put เป็น `private:` ตอนรวม `wip/hr-api-1fix` (ข้อความปฏิเสธตอนนี้พูดเรื่องเงินเดือน) · ใบ 1fix บังคับ `hr.private` กับช่องข้อความอิสระของงานเขียนด้วย ⇒ หลังรวม `corrections.create` / `otRequests.create` (`requestNote`) จะโหลดไม่ขึ้นจนกว่าจะประกาศ
4. `typed()` ใช้เฉพาะการ์ดค่าตั้ง — การ์ดของ HRAPI-2 (ชื่อพนักงาน กะ) และใบอื่นยังไม่ครอบ «…» (สั่งให้ปล่อย HRAPI-2 ไว้) · ควรเพิ่มในสูตรของใบถัดไป
5. ตัวเลขบนการ์ดปิดใช้/แก้เวลา (N1 F6) เป็นข้อมูลประกอบ ไม่อยู่ใน basis (เปลี่ยนเองทุกวัน) — เฉพาะ setPaid ที่มติสั่งให้อยู่

## ลองทำด่านเสีย (ทีละจุด — แดงครบ)
| จุด | ข้อที่แดง |
|---|---|
| 1 `rowTarget` ตัดการตรวจสาขาของแถว / ปลายทาง | 5b T3 / T4 |
| 2 setPaid เป็น rest+tool + `paid` ใน leavePolicies.update | api-5 S2 R2 และอีก 10 ข้อ (ชุดล้มกลางทางที่ R2) |
| 3 `noticeNeeded` ใน target / ใน handler | 5b T6 / T6 |
| 4 ด่าน OWNER ของการปิดถอนสิทธิ์อัตโนมัติ | api-5 G3 |
| 5 `ownerOnly` ชั่วโมงปกติ / `allBranches` OT | api-5 G2 G3 / G2 |
| เพิ่มเอง 8 จุดพร้อมกันรอบเดียว (N8 · F1 · addPreset · แชทส่วนตัว · ปิดบังพิกัด · รหัสใน path · holidays.create และ setTimes เป็น rest+tool) | 5b N8 T8 T2 T10 (`room` + `masked`) T5 T1a T1c · T6 พลอยแดง — T1a/T1c แดงที่ "ยอดเงินเปลี่ยนโดยไม่มีคนยืนยัน" = ข้อสอบเงินไม่ลวง |

## ผลชุดสุดท้าย (โค้ดที่ 43f2ef65b)
- fitness 64/64 · fitness:hr 9/9 · seed 34/34 · api-0 27/27 · 0b 25/25 · api-1 16/16 · api-2 74/74 · api-5 21/21 · **5b 17/17** · h4.8 48/48 · h4.3 43/43 · ai-skills 23/23 · tools-batch-b 98/98 · mcp-platform 76/76 · ai-proposals 16/16
- h2.1 90/90 · h2.4 68/68 · h2.5 79/79 · h2.6 56/56 · h2.7 94/94 · h2.9 58/58 · h2.10 57/57 · h3.1 58/58 · h3.4 85/85 · h4.4 86/86 · h4.5 90/90 · tenant-v2 24/24
- typecheck (studio) รอบแรก head=d809c4aca 0 error · รอบสอง head=43f2ef65b rc=0 errors=0 STUDIO_TYPECHECK_DONE · commit หลังจากนั้น = ไฟล์บันทึกนี้อย่างเดียว
- แดงอยู่ก่อน (ใบนี้ไม่ได้แตะไฟล์ที่ฟ้อง):
  - h1.2 72/73 S6.4 — ชื่อช่อง `lat|lng` ใน `hr/api/output.ts` (1220678ed)
  - vis-5c 42/43 S5 และ vis-5d 23/28 I1 — คีย์ข้อความชุดสิทธิ์ `hr.apiKeys.bundle.*` (27f6bfbd8)
  - vis-5d S2 S3 S4 I4 — ข้อเทียบ diff กับฐานเก่า ฟ้องไฟล์ของใบอื่น (LekaMcpCard · filings/ui · permissions.ts …) · ไม่ได้รันบนฐานเปล่าเพื่อยืนยัน

## ยังไม่ได้ตรวจ
- ไม่ได้เปิดการ์ดในเบราว์เซอร์/แอป · ไม่ได้เรียกโมเดลจริงหรือลูกข่าย MCP จริง · ไม่ได้รัน `qc-hr-api-svc`
- T1 คิดเงินด้วยเครื่องรุ่น 2 ซึ่งไม่รับพนักงานรายวัน ⇒ พิสูจน์ HOLIDAY_WORK ของรายเดือน (30,000 → 31,000 บาท) ไม่ได้พิสูจน์ HOLIDAY_PAY ของรายวัน · ผ่อนผันสายพิสูจน์ด้วยยอดหักของ `attendanceDeductionPreview` ไม่ใช่ยอดรอบจ่าย
- clockPolicy / attendancePolicy พิสูจน์แค่ว่าคีย์เรียกตรงไม่ได้ ไม่ได้คิดเงินให้ดู
