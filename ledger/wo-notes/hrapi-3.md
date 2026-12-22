# HRAPI-3 — ตัดสินคำขอ + งานของผู้ดูแลเวลา (22 ธ.ค. 2569 · `wip/hr-api-3` · ฐาน 0e1407e00)

ไฟล์ใหม่: `hr/decision-view.ts` (ตัวอ่าน "ข้อเท็จจริงของคนตัดสิน" + ด่าน 404) · `hr/api/ops/requests-decide.ts` · `hr/api/ops/time-decide.ts` · `hr/api/serialize-decide.ts` · `scripts/qc-hr-api-3.mts`
แตะเพิ่มบรรทัด: `registry.ts` · `ai/skills.ts` (สกิล hr_time) · คู่มือที่ generate · **ไม่แตะ** `hr-api-ratchet.mts` (ไม่มี op ใช้ scope รุ่นเดิม) · ไม่มีการแก้ฐาน/ตัวห่อ

## 1. ฐานที่รวมสองสาขาแล้ว (รันก่อนสร้าง)
seed-hr-qc 33/34 (D1 เศษบัญชีเดิม — LEDGER_GUARD) · api-0 27/27 · api-0b 25/25 · **api-svc 393/396** · h4.8 48/48 · h4.3 43/43 · fitness 63/63 · fitness:hr ผ่าน
- ไม่มีอะไรพังจากการรวม ⇒ ไม่มี commit `fix(hr-api): merge`
- api-svc แดง 3 ข้อ `offboardEmployee/{owner.B,mgrAll.N,staffA.A}` = ลำดับของ `leaveIds` ในประวัติไม่คงที่ (`lifecycle.ts` คำสั่ง `lvNow` ไม่มี `orderBy`) ข้อสอบเทียบเป็นลำดับ — ไม่เกี่ยวกับการรวม ไม่ได้แก้ · ผลรันซ้ำดูข้อ 7

## 2. op (11) — ทุกตัวสกิล `hr_time` · `basis` ครบทุกตัว
| op | METHOD path | เครื่องมือ | scope ของคีย์ | personKeys (+ personGate) | ช่องทาง/ระดับ |
|---|---|---|---|---|---|
| leaves.decide (L7) | POST /leaves/{leaveId}/decision | hr_leaves_decide (คีย์เท่านั้น) | hr.time.decide | hr.leave.decide | **tool · 3** |
| leaves.decideBatch (L8) | POST /leaves/decisions | hr_leaves_decide_batch | hr.time.decide | hr.leave.decide | **tool · 3** |
| leaves.revoke (L7 ถอน) | POST /leaves/{leaveId}/revoke | hr_leaves_revoke (ยืนยัน 2 ชั้น) | hr.time.decide | hr.leave.decide | **tool · 3** |
| corrections.decide (A15) | POST /corrections/{correctionId}/decision | hr_corrections_decide | hr.time.decide | hr.employee.create (+ เจ้าของร้านหรือคีย์ที่ให้ชัด) | **tool · 3** |
| swaps.decide (R13) | POST /swaps/{swapId}/decision | hr_swaps_decide | hr.time.decide | hr.employee.create (+ เหมือนบน) | **tool · 3** |
| otRequests.decide (O3) | POST /ot-requests/{otRequestId}/decision | hr_ot_requests_decide | hr.time.decide | hr.payadjust.approve (+ payView) | **tool · 3** |
| otRequests.revoke (O4) | POST /ot-requests/{otRequestId}/revoke | hr_ot_requests_revoke (danger) | hr.time.decide | hr.payadjust.approve (+ payView) | **tool · 3** |
| requests.decideBatch (I2) | POST /requests/decisions | hr_requests_decide_batch | hr.time.decide | hr.leave.decide / hr.employee.create (ตรวจต่อชนิด) | **tool · 3** |
| roster.publish (R9) | POST /roster/publish | hr_roster_publish | hr.roster.write | hr.employee.create | rest+tool · 2 (คีย์ทาง REST: เฉพาะช่วงที่เริ่มหลังสัปดาห์นี้) |
| attendance.clockFor (A8) | POST /attendance/punches | hr_attendance_clock_for | hr.time.write | hr.attendance.clock (+ hr.employee.create) | **tool · 3** |
| attendance.recompute (A12) | POST /attendance/days/{dayId}/recompute | hr_attendance_recompute | hr.time.decide | hr.employee.create | **tool · 3** |

### มติผู้คุม 22 ธ.ค. (กติกาเจ้าของ: อะไรที่กลายเป็นค่าจ้างต้องมีคนยืนยัน) — ใช้แล้ว
- op ตัดสินทุกตัว + ลงเวลาแทน + คิดผลใหม่ = **tier 3 เสนออย่างเดียว** ประกาศความเสี่ยงเอง มี `basis` · คีย์ยิง REST = 403 `human_confirmation_required`
- ใบลา: อนุมัติลาไม่รับค่าจ้าง/เกินโควตา = หักค่าจ้าง ไม่มีขั้นคนคั่น ⇒ เสนออย่างเดียว · ถอนอนุมัติ = 2 ชั้น
- **สลับกะ: เสนออย่างเดียว** — `reassignEntriesInTx` ย้ายเจ้าของแถวที่ประกาศแล้วทันที รับกะของ "วันนี้" ด้วย (ปฏิเสธเฉพาะวันที่ผ่านไป) และตัวตัดสินเวลา (`judge.ts` slotsOf) ใช้แถวนั้นคิดสาย/ขาด/วันหยุด ⇒ เปลี่ยนค่าจ้างได้โดยไม่มีคนคั่น
- เผยแพร่ตารางกะ: คีย์ทาง REST ได้เฉพาะช่วงที่ `from` อยู่หลังวันอาทิตย์ของสัปดาห์นี้ (เวลาไทย) · แตะสัปดาห์นี้/วันนี้/ย้อนหลัง = 403 (ก่อนอ่านข้อมูล ไม่บอกว่ามีสาขานี้ไหม) · ทางข้อเสนอการ์ดบอกว่ามีผลกับสาย/ขาด/วันหยุดทันที และบอกเมื่อช่วงมีวันที่เริ่มไปแล้ว · ข้อสอบ K3 มีตัวควบคุม: คนยืนยันช่วงเดียวกัน = ผลตัดสินเปลี่ยนจริง
- ข้อสอบ K2 (คีย์ 403 ทุกตัว ไม่เขียน) · T/V/P (ทางยืนยัน) · รหัสคำปฏิเสธ (SELF_DECISION, STALE …) ตรวจที่ชั้นรัน op ในนามคนกด เพราะการ์ดแสดงแต่ข้อความ

## 3. สายอนุมัติ
หน้าจอ: บริการของลา/แก้เวลา/สลับกะ ปฏิเสธคำขอที่มี `ApprovalRequest` (ที่ไม่ถูกยกเลิก) ทุกทางตรง แม้เจ้าของร้าน — ตัดสินได้ที่หน้า "อนุมัติ" (`approval_decide`) เท่านั้น · OT ไม่เข้าสาย
op ทำเหมือนกัน: เครื่องมือ = ไม่สร้างข้อเสนอ (ข้อความชี้ไปหน้าอนุมัติ / approval_decide) · เข้าสายหลังเสนอ = การ์ดค้าง ไม่เขียน · ลงมือ = `IN_APPROVAL_CHAIN` · ในชุด = รายการนั้นไม่สำเร็จ · ใบที่สายอนุมัติไปแล้วถอนไม่ได้ (`DECIDED_BY_CHAIN`) · ข้อสอบ C1 C2 เทียบกับ action จริง

## 4. ที่ตัดสินใจเอง / ต่างจากใบงาน
1. 🔴 **OT เข้มกว่าหน้าจอ** — คีย์ของปุ่มจริงคือ `hr.payadjust.approve` ซึ่งฐานบังคับให้คนต้องเห็นเงินเดือนด้วย ⇒ ผู้จัดการสาขาที่ไม่เห็นเงินเดือนกดบนหน้าจอได้ แต่ยืนยันข้อเสนอของผู้ช่วยไม่ได้ (เข้มกว่าหน้าจอ) — คำถาม Q1
2. กล่องคำขอ (I2) รับแค่ ลา/แก้เวลา/สลับกะ — OT เพราะข้อ 1 (ไม่งั้นคนที่ไม่เห็นเงินเดือนอ้อมด่านของ OT ได้) · ADJUSTMENT/CERT = tier 3 ของใบเงินเดือน
3. ถอนอนุมัติใบลาแยกเป็น op ของตัวเอง (ยืนยัน 2 ชั้น) — คนยังใช้ได้ ในขณะที่ `leaves.decide` ยื่นให้คีย์เท่านั้น (`handTool: hr_decide_leave` แบบเดียวกับที่ฐานทำกับของซ้ำตัวอื่น) · ของเดิมไม่ถูกแตะ
4. ชุดละ ≤ 20 (หน้าจอ 100/50) — การ์ดต้องแสดงครบทุกรายการ · ซ้ำ = 422 · สำเร็จบางส่วน = 200 `partial: true` + ผลต่อรายการ · ไม่สำเร็จเลย = 409/422 · ทางข้อเสนอ: ข้อความขึ้นต้น "สำเร็จบางส่วน" (สถานะแถวเป็น EXECUTED — ระบบข้อเสนอไม่มีสถานะ "บางส่วน")
5. เจ้าตัวกดยืนยัน = ปฏิเสธก่อนจอง ข้อเสนอคง PENDING ให้คนอื่นกด (ในชุด = เฉพาะรายการนั้นไม่สำเร็จ)
6. แก้เวลา/สลับกะที่ใช้ผลไม่ได้ บริการ**ยกเลิกคำขอไปแล้ว** ⇒ รหัสลงท้าย `_CANCELLED` และข้อความบอกว่าถูกยกเลิก
7. ลงเวลาแทน: เวลา = ตอนลงมือจริง (การ์ดบอกชัด) · การ์ดใช้ได้เฉพาะวันที่เสนอ และตายเมื่อมีการลงเวลาใหม่ของคนนั้น
8. เผยแพร่: เรียก `rosterOpCore` ตัวเดียวกับปุ่ม ⇒ event `hr.roster.published` ตัวเดียวกัน (แจ้งในแอป/LINE ที่ consumer) · หน้าจอส่งจันทร์–อาทิตย์ · op ยอมช่วง ≤ 31 วันเท่าเครื่องยนต์ · ไม่มีอะไรให้เผยแพร่ = ไม่เสนอ / REST `published: 0` · ผู้เสนอดูแลทุกสาขาแต่ผู้กดดูแลบางสาขา (ไม่ระบุ unitId) = ถือว่าข้อมูลไม่ตรงการ์ด ไม่เผยแพร่

## 5. คิดผลใหม่ (A12) — ตรวจจากโค้ด
คิดซ้ำโดยไม่มีข้อมูลใหม่ = ไม่เขียน (`changed:false`) · เปลี่ยนได้: สาย/ออกก่อน/ทำงาน/พัก/OT นาที สถานะ ช่องกะ หรือลบแถวกำพร้า · OT ที่อนุมัติแล้วของวันนั้น ตัวรายชั่วโมงคิดค่าแรงใหม่ (รายการส่วนต่าง) · เดือนที่รอบ APPROVED/PAID = บริการปฏิเสธใต้ล็อกงวด (`PAYROLL_APPROVED`) · ข้อสอบ R1 M2 · ไม่ได้ทดสอบรายการส่วนต่างของ OT ที่ตามมา

## 6. พบในของเดิม (รายงาน ไม่ได้แก้)
1. 🟠 เครื่องมือเดิม `hr_decide_leave`: การ์ดบอกแค่ชื่อ ไม่มีวัน/ประเภท · ไม่มีด่าน "การ์ดค้าง" ของตัวเอง (พึ่งบริการที่ตรวจว่ายัง PENDING) · ใช้ระบบ HR ตัวแรกของร้านเสมอ (ร้านหลายระบบ = หาใบไม่พบ)
2. 🟠 `decideOtRequest` ยกเว้นกติกาสี่ตาให้ OWNER · คำขอแก้เวลาที่ OWNER ยื่นใช้ผลทันที · ใบลาไม่มีกติกาห้ามผู้ยื่นอนุมัติ — ทางคีย์ปิดแล้วด้วยมติข้างบน บนหน้าจอยังเป็นแบบเดิม
3. 🟡 `decideOtAction` ใช้คีย์ `hr.payadjust.approve` ทั้งอนุมัติและไม่อนุมัติ (ไม่ดู `hr.payadjust.reject`)
4. 🟡 ลงเวลาแทน**ตัวเอง**ได้ ทั้งหน้าจอและ op (เจ้าของคีย์ลงให้ตัวเองได้) — ข้อ 5.6 ของ hrapi-svc
5. 🟡 `qc-mcp-platform` L2 ใช้ `findFirst` ไม่มี `orderBy` ทั้งที่มีสองแถวตรงเงื่อนไข (แดง 1 ใน 2 รอบ)
6. 🟡 `lifecycle.ts` `lvNow` ไม่มี `orderBy` (ทำให้ api-svc แดงเป็นครั้งคราว)

## 7. ผล
รอบสุดท้ายหลังมติ (c48dc0b7d = โค้ดสุดท้าย): qc-hr-api-3 69/69 · api-0 27/27 · api-0b 25/25 · fitness 63/63 · typecheck (studio) `head=c48dc0b7d` rc=0 errors=0 (รวม 3 รอบ: รอบแรก 1 error แก้แล้ว · รอบสามตามคำสั่งผู้คุม)
รอบก่อนมติ (f2f3d7cd3 / e27c572e5) ไม่ได้รันซ้ำตามที่ผู้คุมสั่ง: api-svc 396/396 (3 ข้อ offboard ของรอบฐานหายเอง) · h4.8 48/48 · h4.3 43/43 · fitness:hr 9/9 · qc-ai-skills / qc-ai-proposals exit 0 · h2.1 90/90 · h2.2 60/60 · h2.3 79/79 · h2.5 79/79 · h2.7 94/94 · h2.9 58/58 · h0.3 37/37 · qc-mcp-platform 75/76 แล้ว 76/76 เมื่อรันซ้ำ
- 🔴 **แดงเพราะใบนี้ 3 ข้อ — static ทั้งหมด ไม่ได้แก้ข้อสอบเอง รอผู้คุม**:
  - `qc-hr-h2.11` R2.8 (69/70): `decideInbox` เรียกได้จาก inbox-actions.ts เท่านั้น → เพิ่ม `hr/api/ops/requests-decide.ts`
  - `qc-hr-h2.6` S1.3 (55/56): รายชื่อปิดของผู้อ่าน `hrAttendance` → เพิ่ม `hr/decision-view.ts` (กรอง `voidedAt: null` แล้ว)
  - `qc-ai-tools-batch-b` W1p.8 (97/98): kind ที่ยอมหลายคีย์มีแค่ booking_set_status → ยอม kind `hr.*` ที่ประกาศ `personKeys` หลายตัว (`hr.requests.decideBatch` — กลไกของ HRAPI-0)
- ทดลองทำโค้ดเสีย (ลายนิ้วมือการ์ดคงที่ · ถอดด่านสาขาใบลา · ถอดกติกาคู่กรณีสลับกะ · ชุดล้มทั้งหมดนับว่าเสร็จ) ⇒ แดง 18 ข้อตรงจุด แล้วคืนโค้ด

## 8. ไม่ได้ทำ / ยืนยันไม่ได้
- 🔴 ผู้เรียกยัง**หา id ไม่ได้**จาก API บนฐานนี้: `dayId` ไม่อยู่ในคำตอบ `attendance.day` · รายการคำขอแก้เวลา/OT/สลับกะเป็น op ของ HRAPI-1 — ต้องมีก่อนใช้งานจริง (`attendance.day` ต้องเพิ่ม `dayId`)
- หน้าจอการ์ดจริงบนเว็บ/แอป · โมเดลจริง · ลูกข่าย MCP จริง · การส่ง LINE/แจ้งเตือนจริงหลัง event (เทียบแค่ event กับประวัติเท่ากัน)
- การกดยืนยันข้ามคนในข้อสอบ: ย้ายข้อเสนอไปแชทของผู้กดเอง (ด่านมองเห็นบทสนทนาของแพลตฟอร์มไม่ใช่เรื่องของใบนี้)
- OT ที่คิดค่าแรงแล้ว/เข้ารอบแล้วค่อยยกเลิก: ไม่ได้ทดสอบผ่าน op (บริการเดิมมี qc-hr-h2.9)

## 9. คำถาม
1. OT ผ่านผู้ช่วย: คงเข้มกว่าหน้าจอ (ต้องเห็นเงินเดือน · REST ไม่ได้) หรือให้ฐานเพิ่มข้อยกเว้นแบบ `noPayGate` สำหรับการตัดสิน OT (การ์ดไม่มีจำนวนเงิน)?
2. อนุมัติให้แก้ข้อสอบ static 3 ข้อในข้อ 7 ไหม?
