# HRAPI-10 + HRAPI-11 — พนักงานใช้ของตัวเอง `/me/*` (22 ธ.ค. 2569 · `wip/hr-api-10` · ฐาน cc766c733)

29 op ใหม่ (อ่าน 14 · เขียน 15) · ทุกตัว **คนเท่านั้น**: `person: true` · channel `tool` · action `hr.self.use` · สกิล `hr_self` (เปิดแล้ว) · คีย์ API = 403 `person_required` ทั้ง REST และเครื่องมือ
ไฟล์: `hr/api/self-actor.ts` (ตัวตน + แถวของตัวเอง) · `serialize-me.ts` · `ops/me-read.ts` · `ops/me-pay.ts` · `ops/me-requests.ts` · ข้อสอบ `qc-hr-api-10.mts` (อ่าน) `-10b.mts` (เขียน) `-10-lib.mts`

## op อ่าน
| op | path | เครื่องมือ | ห้องที่มีคนอื่น | ไม่ส่ง |
|---|---|---|---|---|
| me.get | GET /me | hr_me_get | ได้ | รหัสพนักงาน เลขบัตร บัญชี เบอร์ ที่อยู่ · ชื่อ LINE (หน้าจอแสดง แต่มาจากฝั่งแชท + เป็นตัวระบุ) |
| me.today | GET /me/today | hr_me_today | ได้ | จุดลงเวลา รัศมี ต้องใช้ GPS ไหม |
| me.week | GET /me/week | hr_me_week | ไม่ (มีชื่อประเภทลา) | — · นอกช่วง −4/+8 สัปดาห์ = 422 (หน้าจอเลื่อนให้เงียบ ๆ) |
| me.shifts.list | GET /me/shifts | hr_me_shifts_list | ได้ | — (28 วัน) |
| me.punches.list | GET /me/punches | hr_me_punches_list | ได้ | พิกัด อุปกรณ์ รูป หมายเหตุ · เกิน 62 วัน = 422 (ตัวอ่านเดิมคืนว่าง) |
| me.leaveBalances.list | GET /me/leave-balances | hr_me_leave_balances_list | ไม่ | — |
| me.leaves.preview | POST /me/leaves/preview | hr_me_leaves_preview | ไม่ | — (M6) |
| me.requests.list | GET /me/requests | hr_me_requests_list | ไม่ | เหตุผลที่เคยพิมพ์ (หน้าจอก็ไม่แสดง) |
| me.swaps.targets | GET /me/swaps/targets | hr_me_swaps_targets | ได้ | เหตุผลที่เพื่อนรับไม่ได้ (M7) |
| me.stockCharges.list | GET /me/stock-charges | hr_me_stock_charges_list | ไม่ (เงิน) | คำอธิบายค่าเสียหาย (หน้าจอไม่แสดง) |
| me.notes.list | GET /me/notes | hr_me_notes_list | ไม่ | ชื่อผู้เขียน · บันทึกที่ไม่เปิดให้เห็น · เนื้อเกิน 500 ตัว บอก `bodyCut` |
| me.payslips.list | GET /me/payslips | hr_me_payslips_list | ไม่ (เงิน) | ลิงก์ · ปีอื่นส่งเฉพาะยอดรวม |
| me.payslips.get | GET /me/payslips/{runId} | hr_me_payslips_get | ไม่ (เงิน) | บัญชีธนาคารแม้แบบปิดบัง |
| me.certs.list | GET /me/certificates | hr_me_certs_list | ไม่ | ไฟล์และตัวเลข |

สลิปและหนังสือรับรองลงประวัติการอ่านข้อมูลเงินเดือนทุกครั้ง (`hr.api.me.payslips` / `.payslip` / `.certs` · id กับปีเท่านั้น) — **หน้าจอเองไม่ลงประวัติ** ลงเพิ่มตามใบงาน

## op เขียน (เจ้าตัวเสนอ เจ้าตัวกดยืนยัน)
| op | path (POST) | ระดับ/ความเสี่ยง | ผลทันที |
|---|---|---|---|
| me.leaves.create | /me/leaves | 3 NORMAL | เจ้าของร้าน = อนุมัติทันที หักวันลา |
| me.leaves.cancel | /me/leaves/{leaveId}/cancel | 3 NORMAL | ถอนคำขอ · เจ้าของร้านถอนใบที่อนุมัติแล้ว = คืนวันลา วันกลับเป็นวันทำงาน |
| me.ot.create / cancel | /me/ot · /me/ot/{otId}/cancel | 1 | create ไม่มี (เจ้าของร้านก็ PENDING) |
| me.swaps.create | /me/swaps | 1 | ไม่มี |
| me.swaps.respond | /me/swaps/{swapId}/respond | 3 DESTRUCTIVE (2 ชั้น) | ฝ่ายใดเป็นเจ้าของร้าน = กะย้ายทันที · ไม่รับ = ปิดทันที |
| me.swaps.cancel | /me/swaps/{swapId}/cancel | 1 | ถอนคำขอ |
| me.corrections.create | /me/corrections | 3 NORMAL | เจ้าของร้าน = แก้เวลาทันที ค่าจ้างงวดที่ยังไม่อนุมัติคิดใหม่ |
| me.corrections.cancel | /me/corrections/{correctionId}/cancel | 1 | ถอนคำขอ |
| me.advances.create | /me/advances | 3 DESTRUCTIVE (2 ชั้น) | ไม่มี (รออนุมัติเสมอ) |
| me.advances.cancel | /me/advances/{advanceId}/cancel | 3 NORMAL | ลบแถวคำขอ |
| me.notes.ack | /me/notes/{noteId}/ack | 3 DESTRUCTIVE (2 ชั้น) | บันทึกการรับทราบถาวร |
| me.salaryCerts.request / cancel | /me/salary-certificates · /{certId}/cancel | 1 | ไม่มี / ถอนคำขอ |
| me.line.delete | DELETE /me/line | 2 | หยุดแจ้งเตือน LINE ทันที |

- เครื่องมือ = `hr_me_<area>_<verb>` ตามชื่อ op (เช่น `hr_me_leaves_create` `hr_me_salary_certs_request`)
- การ์ดของทางที่มีผลทันทีขึ้นบรรทัด "มีผลทันที: …" · ทางที่เป็นคำขอขึ้น "เมื่อยืนยัน: ส่งคำขอ…" · ใครเป็นเจ้าของร้านอยู่ใน `basis` ⇒ บทบาทเปลี่ยนระหว่างรอ การ์ดเก่าใช้ไม่ได้
- `basis` ทุกตัวที่เขียน = สถานะที่เห็น + พนักงานที่บัญชีผูกอยู่ (บัญชีถูกย้ายไปผูกพนักงานคนอื่นระหว่างรอ = ปฏิเสธ)
- เหตุผล/หมายเหตุของเจ้าตัว: ขึ้นการ์ดเต็มเพราะแชทส่วนตัวเท่านั้น · เก็บในแถวคำขอเหมือนหน้าจอ · ไม่อยู่ใน audit, บันทึกการกระทำของผู้ช่วย, บันทึก MCP, แจ้งเตือน, outbox

## แก้ฐาน (commit แยก `fix(hr-api): foundation — …` 274c47d87) — 🔴 ขอให้ผู้คุมดู
| ไฟล์ | อะไร | ทำไม |
|---|---|---|
| `api/tools.ts` | op ของตัวเองที่ไม่ระบุระบบ ใช้ระบบที่บัญชีผูก | เดิมใช้ระบบแรกของร้าน ⇒ พนักงานของระบบที่สองใช้ไม่ได้เลย |
| `api/actor.ts` `op.ts` | การอ่านของตัวเองยอมคนพ้นสภาพ (`assertHrSelf({ ended })`) | หน้าจอให้ดูประวัติตัวเองได้ · งานเขียนยังต้องทำงานอยู่ |
| `api/card.ts` `tools.ts` | ข้อความของเจ้าตัวขึ้นการ์ดได้ เฉพาะ `person` **และ** คำสั่งที่เป็น private | เดิมเสนอไม่ได้ ("เนื้อข้อความส่วนตัวขึ้นการ์ด") ขัดกับใบงาน |
| `api/tools.ts` + `ai/proposals.ts` (1 บรรทัด) | `AiActionLog` ของงานตัวเองเก็บแค่ชื่องาน | เจ้าของร้านอ่านบันทึกนี้ได้ทุกแถว ⇒ เหตุผลลา/ยอดเบิกจะรั่ว |
| `api/tools.ts isHrPayTool` | บันทึก MCP ไม่เก็บอาร์กิวเมนต์/เจตนาของเครื่องมือ me | ยอดเบิกและเหตุผลลา |
| `line-link.ts myLineStatus` | ตัวเลือก `readOnly` | ตัวอ่านเดิมปิดการผูกที่ใช้ไม่ได้ (เขียนฐาน) |

## พิสูจน์ว่าแตะได้แต่ของตัวเอง
- ไม่มี op ใดรับ `employeeId` / `userId` / `systemId` (ยกเว้นเพื่อนที่จะรับกะ ซึ่งต้องอยู่ในรายชื่อของกะนั้น) — S1
- id 9 ชนิด (ใบลา OT สลับกะทั้งสองบทบาท แก้เวลา เวลาที่ลง เบิก หนังสือรับรอง บันทึก กะ) + รอบเงินเดือน + เพื่อนต่างร้าน: คำตอบของ id คนอื่น = ของ id ที่ไม่มี ทุกตัวอักษร · ไม่มีข้อเสนอเกิด — `X.ids` `I1`
- สามชั้น: `target` ตอนเสนอ/ก่อนจอง → `basis` → `hr/self.ts` ตรวจเจ้าของซ้ำ · แก้ payload ในฐาน หรือเรียก handler ตรงด้วย id คนอื่น = 404 ไม่เขียน — `X.tamper`
- บัญชีเดียวสองระบบในร้านเดียว: ฐานห้ามอยู่แล้ว (partial unique) · สองร้าน = เห็นเฉพาะของร้านนั้น — `I2` `I3`
- เจ้าของร้าน/ผู้จัดการ/พนักงานคนอื่นกดแทน = ปฏิเสธ `REQUESTER` คง PENDING ไม่เขียนอะไร (ตรวจทั้งในแชทส่วนตัวและเมื่อย้ายใบไปห้องร่วม) — `T.*` ทั้ง 21 กรณี
- ลิงก์ถูกถอดระหว่างรอ = ปฏิเสธ `LINKED` คง PENDING — `X.link`

## ตรวจแถวในรายการ (inventory §2.14)
M1–M3 M6 M7 M9–M22 M24 M25 = จริงและทำแล้ว · **"documents" ของ M1** = สลิป + บันทึกถึงฉัน (ช่อง certificate เป็น null) ไม่ใช่เอกสารพนักงาน (`HrEmployeeDoc`) — หน้า "ของฉัน" ไม่แสดงเอกสารพนักงานเลย จึงไม่มี op
ไม่ทำ: M8 ลงเวลา · M23 รหัส LINE · M4 M5 ไฟล์ PDF · ตั้ง PIN · ไฟล์แนบใบลา

## ต่างจากใบงาน / ตัดสินใจเอง
1. `corrections.create` `leaves.create` `leaves.cancel` = ยืนยันชั้นเดียว (tier 3 + เหตุผล) — ความเสี่ยงประกาศได้ต่อ op ไม่ได้ต่อคน ถ้าใส่ DESTRUCTIVE พนักงานทุกคนต้องกดสองชั้นเพื่อขอแก้เวลา
2. เหตุผลลา ≤ 500 ตัว (หน้าจอไม่จำกัด) — การ์ดรับได้ 1,500 ตัว
3. ขอเปลี่ยนกะได้เฉพาะ 28 วันข้างหน้า เท่ารายการของหน้าจอ
4. การ์ดรับทราบแสดงเนื้อ 700 ตัวแรก แล้วบอกว่ายังเหลืออีกกี่ตัวให้ไปอ่านที่หน้าจอ
5. เครื่องมือเดิม `hr_leave_balance` ตอบยอดวันลาได้เหมือนกัน (และของคนในสาขา) — ไม่ได้ปิด ให้ใช้ `hr_me_leave_balances_list` ต่อไปสำหรับ "ของฉัน"

## ช่องที่พบในโค้ดเดิม (ไม่ได้แก้)
1. 🔴 `hr/self.ts swapTargetsOf`: `NOT { employmentStatus: "ENDED" }` ตัดคนที่สถานะเป็น NULL (พนักงานก่อน H1.1 ที่ไม่ได้ backfill) ⇒ หน้าจอไม่ขึ้นให้เลือกเป็นคนรับกะ — `judge.ts:668` เผื่อ NULL ไว้แล้ว
2. `correctablePunches` เกิน 62 วันคืนรายการว่างเงียบ ๆ · `myWeek` เลื่อนสัปดาห์นอกช่วงเงียบ ๆ
3. `myLineStatus` (หน้าจอ) เขียนฐานตอนอ่าน
4. `serializeHistory` (`payslips.history` ของ H4.8) ไม่ส่ง `unpaid` และ `opening` ⇒ คีย์/ผู้ดูแลเห็นสลิปที่ยังไม่จ่ายเหมือนจ่ายแล้ว และยอดปีไม่รู้ว่ามียอดยกมา

## งานแพลตฟอร์มที่ยังค้าง
- ด่านห้องเลขา (`approval-gate.ts`) — อีกตัวแทนทำอยู่ · op ที่ใช้ในห้องได้มีแค่ `ot.cancel` `swaps.respond/cancel` `corrections.cancel` `line.delete` (+ ขอ OT/สลับกะแบบไม่ใส่เหตุผล) ที่เหลือ private
- ชุดฝึกโมเดล `ai/service.ts`: ถ้าเปิด `SHARK_AI_COLLECT=1` เทิร์นที่ใช้ `hr_me_*` ยังเข้า — ต้องเพิ่มในเงื่อนไขเดียวกับที่ hrapi-0-fix เสนอ (`isHrPayTool` ครอบ `hr_me_*` แล้ว)
- การ์ดสองชั้นบนเว็บเขียน "ขอยืนยันการลบ/ยกเลิกถาวร" แม้เป็นการขอเบิกหรือรับกะ
