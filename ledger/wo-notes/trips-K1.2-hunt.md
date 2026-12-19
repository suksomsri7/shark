# K1.2 รอบแก้ข้อพบนักล่า (h) — 19 ธ.ค. 2569 · เลน 3 · สาขา `wip/trips-k12-hunt` (จาก origin/session/trips @1505b84ce)

ที่มา: `/root/trips-runs/hunt-k12/report.md` (MAJOR 3 · MINOR 5 · สังเกต 2) · คำตัดสินผู้คุมในใบสั่งรอบนี้
ชุดตรวจ: `scripts/qc-trips-k1.2h.mts` (เขียนก่อนแก้ · แดงก่อน H-1 H-1b H-2 H-4 H-5 H-6)

## สิ่งที่แก้
| ข้อ | ระดับ | แก้ | ไฟล์ |
|---|---|---|---|
| 1 | MAJOR เงิน/audit (เต็ม) | `markPaid` รับ `out.claimed` (ผู้เปลี่ยน PENDING→PAID · คืน claim เมื่อ POS ล้มแล้วถอย ⇒ false) · `markPaidAs` ผู้ไม่ได้ claim และสถานะไม่ใช่ PENDING ⇒ `STATE_CONFLICT` ไม่เขียน audit · ผู้ชนะเขียน audit ในธุรกรรมที่ `SELECT … FOR UPDATE` แถวออเดอร์ก่อน — ไม่ใช่ PAID แล้ว (ยกเลิกชนะ) ⇒ ไม่เขียน audit คืน `STATE_CONFLICT` · `payAndSettle` (ขายหน้าร้าน) พฤติกรรมเดิม | `src/lib/modules/ticket/service.ts` |
| 2 | MAJOR | `checkInCore`: หลังด่าน VOID — งาน `CANCELLED` หรือรอบ `CANCELLED` ⇒ `EVENT_CANCELLED` "งานนี้ยกเลิกแล้ว ไม่ให้เข้า — ติดต่อลูกค้าเรื่องคืนเงิน" ไม่แตะ entries · จอเช็กอินแสดงผลปฏิเสธแบบเดียวกับรหัสอื่น · ข้อความ th/en (`checkin.eventCancelled*` · `err.EVENT_CANCELLED`) | service.ts · `CheckinForm.tsx` · `messages/{th,en}/ticket.json` |
| 3 | MAJOR | `sell.okPaidSub` = "รับเงินแล้ว · ตั๋วออกแล้ว" / "Paid · tickets issued" | messages |
| 4 | MINOR | ตารางออเดอร์ คำตอบหาย ⇒ `UNKNOWN_RESULT` reason `ORDERS` → `err.UNKNOWN_RESULT.ORDERS` "ไม่ได้รับคำตอบ — กำลังโหลดสถานะล่าสุด · ตรวจสถานะออเดอร์ก่อนกดซ้ำ" | `SessionOrders.tsx` · messages |
| 5 | MINOR | `createEventAs` แบบรอบเวลา `startAt <= now` ⇒ `VALIDATION PAST_SLOT {startsAt}` (กติกาเดียวกับ createSessions) · จอสร้างอีเวนต์แสดงผ่าน ErrorNotice เดิม (ข้อความ `err.VALIDATION.PAST_SLOT` เดียวกับกล่องสร้างเป็นชุด) | service.ts |
| 6 | MINOR | **ถอยกลับแล้ว — รอผู้คุม** (ดูด้านล่าง) | — |

## คำตัดสินผู้คุม (19 ธ.ค.)
- ข้อ 6 cap0: **ไม่อนุมัติ** ORACLE-EDIT a2 R-4 · คงการถอย · OQ276 · H-6 คงข้าม
- ช่องว่าง audit "ยกเลิกแทรกก่อนผู้ชนะเขียน audit": ยอมรับตามที่เป็น
- ข้อ 8: ข้าม · OQ277
- รอบแก้ผู้ตรวจโค้ด (A–D) ทำแล้ว: audit ล้ม/รอล็อกเกิน ⇒ อ่านผลจริง · ล้มหลัง claim ⇒ logOps · ล้มก่อนรู้ผล + UNCERTAIN ⇒ PAYMENT_UNCERTAIN · ข้อสอบ H-7 (พิสูจน์กัดตัวกลายพันธุ์ "ลบ out.claimed = false" แล้ว: แดง) H-4b H-5b · H-2 ต้องมีรอบ PAID

## ที่เคยรอผู้คุม (ก่อนตัดสิน)
- **ข้อ 6 ความจุ 0**: `scripts/qc-trips-k1.2a2.mts` R-4 กรณี `cap0` ตรึง `createSessions … capacity: 0` ⇒ `ok:true` (ไม่สร้างแถวเพดานกลุ่ม) — แก้แล้ว a2 แดง R-4 จึงถอยกลับ (commit c98ca9bce → revert 0fc8db808) · ถ้าอนุมัติ ORACLE-EDIT R-4 (cap0 ⇒ VALIDATION หรือตัดกรณี cap0) ⇒ `git revert 0fc8db808` แล้วรัน `K12H_CAP_MIN=1` ชุด k1.2h (H-6)
- **ข้อ 1 ช่องว่าง audit**: ลำดับ "claim PAID → ยกเลิกถือแถวก่อนผู้ชนะเขียน audit" ⇒ ผู้ชนะได้ STATE_CONFLICT ไม่มีแถว `ticket.order.markPaid` แต่ `ticket.order.cancel` บันทึก `wasPaid:true` และ outbox `ticket.order.paid` 1 แถว (+ บิล POS ถูก void) — ร่องรอยเงินอยู่ที่ audit ยกเลิก + outbox · ถ้าต้องการแถว markPaid ด้วย ต้องย้าย audit เข้าธุรกรรม claim (ขัด W-4 ของ a3-0 ที่ตรึงว่า audit ล้มไม่ทับผลเงิน)

## หนี้ (ไม่แก้รอบนี้)
- ทาง AI `src/lib/ai/proposals.ts:1377` เรียก `markPaid` ตรง — แพ้แข่งยังตอบสำเร็จ และไม่มี audit
- เช็กอินแข่งกับยกเลิกงาน: UPDATE อะตอมของเช็กอินไม่มีเงื่อนไขสถานะงาน/รอบ (ด่านเป็นการอ่านก่อน)
- ผู้แพ้ได้ `STATE_CONFLICT` details.status = PAID ขณะผู้ claim กำลังถอยสถานะ (POS ล้ม) — สถานะที่แสดงชั่วคราวไม่ใช่สถานะจบ
- **ข้อ 7** VALIDATION ไม่บอกช่อง (ชื่อ > 200 · ความจุ 99999999999 · ยาวรอบ 100000 นาที) — จอแสดง "ข้อมูลไม่ถูกต้อง" ทั่วไป
- **ข้อ 8** ขายประเภทเดียว 2 บรรทัด 3+3 ตอนเหลือ 5 ⇒ `SOLD_OUT` คู่ `details.left:5` — **ข้าม**: ชุดเดิมตรึง SOLD_OUT เมื่อ left > 0 แบบบรรทัดเดียว (a3-0 P-9 quota 3 ขอ 4 · a2 R-7a) ⇒ เปลี่ยนเฉพาะกรณีหลายบรรทัดจะได้รหัสต่างกันในสถานการณ์เดียวกัน · ต้องมีมติ (รหัสใหม่/ปรับข้อความ SOLD_OUT ให้แสดง left)
- **ข้อ 9** STAFF ไม่มีสิทธิ์ตั๋วเลย เรียก action ได้ HTTP 500 แทน FORBIDDEN
- **ข้อ 10** สิทธิ์ `ticket.type.create` อย่างเดียวแก้ราคาได้ (ตามมติ Q8 — สังเกต)
- ข้อ 2 (อนุมานจากโค้ด): ยกเลิกงาน "พร้อมกับ" การสแกน — ด่านอ่านก่อน UPDATE อะตอม ⇒ สแกนที่อ่านก่อนยกเลิก commit ยังผ่านได้ (หน้าต่างแคบ · ไม่มีเงิน)

## นักล่า "ไม่ได้ลอง" (ยกไปรอบถัดไป)
หน่วยผูก POS/กะ POS (ข้อ 1 กับ pos.createSale จริง · PAYMENT_UNCERTAIN จริง — H-1b ของชุด h ลองรับเงินพร้อมกันบนหน่วยผูก POS แล้ว) · ปิด/ยกเลิกรอบที่มีออเดอร์ค้างจ่ายผ่านจอ · ลดความจุต่ำกว่าที่ขายแล้ว · ตัดเน็ตตอนสร้างรอบเป็นชุด/บันทึกค่าตั้ง · F5/ย้อนกลับกลางการขาย · คีย์บอร์ดในกล่อง · ข้ามเที่ยงคืน · ปิดสวิตช์ไม่ระบุวันแล้วดูจอขาย/เช็กอิน
