# 02b + 02c · แนบสลิปค่าตั๋ว (ลูกค้า) + คิวตรวจสลิป (ร้าน) — ภาพร่าง K1.3 b2 · 22 ธ.ค. 2569
- ภาพ: `02b-ticket-slip-customer{,-en}.html` (S1–S16) · `02c-ticket-slip-queue{,-en}.html` (Q1–Q9) + PNG เต็มหน้า `-390.png` `-1440.png` (8 ไฟล์) · ตรวจแล้ว 360/390/1440 ไม่ล้น · อังกฤษไม่มีอักษรไทย
- ต่อจากจอจริง b1 (`k13b1-shots/06-order-pending-*`): วาดเฉพาะส่วนที่เปลี่ยน · ปุ่มลบออเดอร์จากเครื่อง + เงื่อนไข K4/K5 คงเดิม ไม่ได้วาด · รูปสลิป/QR เป็นตัวแทน
- ตัวสร้าง (นอก repo) `/root/trips-runs/k13b2/src/{gen,shot}.cjs` · ถ่ายด้วย Chrome ผ่าน puppeteer (ตัวเดียวกับชุดตรวจ — โฟลเดอร์เบราว์เซอร์ของ Playwright ไม่มีบนเครื่องแล้ว)
- ภาพขัดกับบริการ ⇒ ยึดบริการแล้วแจ้งผู้คุม · ข้อความในภาพ = ข้อความเสนอสำหรับ `ticket.json` ทั้งสองภาษา

## 1. ลูกค้า — ฉาก → เงื่อนไข → ที่มา
ย่อ: O = `loadTicketOrder.order` · P = `loadTicketPay` · S = `loadTicketSlip` · `serr` = รหัสผลส่งใน URL (action ใส่)
| ฉาก | data-state | แสดงเมื่อ | ที่มาของค่าบนจอ |
|---|---|---|---|
| S1 | NONE | O.status PENDING ∧ S.canSubmit ∧ S.slip null | ยอด `P.amountSatang` · ผู้รับ `P.receiverName` · QR `P.qrSvgDataUrl` · นาฬิกา `P.serverNow` → `P.payBy` · JPG/PNG/WEBP 5 MB = `SLIP_ACCEPT_TYPES` `SLIP_MAX_BYTES` |
| S2 | NONE | กำลังส่ง (`useFormStatus`) | ไม่มีค่าจากบริการ |
| S3 | WAITING | O.slip.status PENDING/NEEDS_REVIEW | เวลาส่ง `O.slip.at` · กันที่ถึง `O.holdExpiresAt` · **ไม่เรียก P ไม่แสดง QR** |
| S4 | REJECTED | O.slip.status REJECTED ∧ S.canSubmit | เวลา `O.slip.at` · "ส่งได้อีก N ครั้ง" = `S.remaining` **(ยังไม่มี — งานบริการ)** |
| S5 | LIMIT | REJECTED ∧ S.enabled ∧ ไม่ canSubmit · `serr=SLIP_LIMIT` | เลขออเดอร์ `O.code` · 5 = `TICKET_SLIP_LIMIT` |
| S6 | REJECTED | `serr=SLIP_CONTACT_SHOP` ∧ canSubmit (ไม่ canSubmit ⇒ ข้อความ S5) | `S.remaining` |
| S7 | APPROVED | O.slip.status APPROVED/AUTO_APPROVED ∧ O.status PENDING | ลูกค้าแยก "กำลังลงเงิน" กับ "ยอดขาด" ไม่ได้ (บริการไม่บอก) ⇒ ข้อความเดียวครอบทั้งคู่ |
| S8 | WAITING | คำตอบส่ง `existing:true` ⇒ `serr=EXISTING` | เวลาใบเดิม `O.slip.at` |
| S9 | WAITING | `err=SLIP_PENDING` จาก `cancelTicketOrder` | — |
| S10 | NONE/REJECTED | `serr=BUSY` **หลังอ่านใหม่แล้วไม่มีสลิปรอ** (มี ⇒ S3 ไม่ขึ้นข้อผิด) | สถานะจาก S/O เท่านั้น |
| S11 | เดิม | `serr=INVALID` (`fields:["file"]`) | — |
| S12 | NONE/REJECTED | P.code TOO_LATE ∧ canSubmit | ออเดอร์ยังไม่ถูกยกเลิก (ช่วง 180 วิท้าย/ก่อนตัวกวาด) |
| S13 | CLOSED | P.code EVENT_CLOSED ∧ canSubmit | รหัสนี้รวม "งานยกเลิก" กับ "ร้านปิดรอบ" ⇒ ไม่ชวนส่ง แต่คนที่โอนแล้วยังส่งได้ (พับไว้) |
| S14 | — | O.status CANCELLED ∧ O.slip ไม่ REJECTED | เวลา `O.slip.at` (ไม่ต้องส่ง `slipReceived` ผ่าน URL) |
| S15 | — | CANCELLED ∧ cancelReason EVENT_CANCELLED | ข้อความเดิม b1 |
| S16 | — | **O.status PAID เท่านั้น** | ตั๋วจาก `O.tickets` แบบเดิม |
- `RATE_LIMITED` = ข้อความเดิม `buy.err.RATE_LIMITED` · `UNAVAILABLE` ของการส่ง (ปิดสวิตช์ระหว่างเปิดหน้า) ⇒ "ร้านปิดรับสลิปแล้ว ถ้าโอนแล้วติดต่อร้าน" / "The shop no longer takes slips here. If you've paid, contact the shop."
- S.enabled false ∧ ไม่มีสลิป ⇒ ไม่มีส่วนสลิปเลย หน้าเดิมทุกอย่าง · enabled false แต่ส่งไปแล้ว ⇒ S3/S7 ยังแสดง (จาก O.slip)

## 2. ร้าน — ฉาก → ที่มา
| ฉาก | อะไร | ที่มา |
|---|---|---|
| Q1 | การ์ดสลิป: เลขออเดอร์ · สถานะ · ยอดต้องจ่าย · ยอดในสลิป · ส่งเมื่อ · กันที่ถึง · เบอร์ · เหตุ | `listTicketSlipQueue.items[]`: `orderCode orderStatus expectedSatang amountSatang(null ⇒ "ระบบอ่านไม่ได้") at holdExpiresAt phoneMasked reasons[]` · จำนวน `total` · เกิน 200 `hasMore` |
| Q1 | รูป (กดเปิด · ลิงก์ ≤ 300 วิ) | `slipFileUrl` ผ่านบริการใหม่ `ticketSlipImageAs` |
| Q1 | ช่องเลขอ้างอิง (บังคับ) | `decideSlip` ไม่ยอมอนุมัติถ้าสลิปไม่มี `transRef` (`slip-verify.ts:663`) — วันนี้ไม่มีทุกใบ |
| Q1 | คำเตือน CANCELLED / PAID + ติ๊กรับทราบ | `orderStatus` · ส่ง `seenOrderStatus` กลับ |
| Q2 | อนุมัติแล้วยังไม่ออกตั๋ว | `listTicketSlipUnapplied.items[]`: `reason orderStatus approvedSatang totalSatang at` |
| Q3 | ธง "สลิปรอตรวจ" + "ไปตรวจสลิป" แทนปุ่มรับเงิน | `ticketSlipFlags.waiting` · แถวจาก `listSessionOrders` เดิม |
| Q4 Q5 | ยืนยันปฏิเสธ / ปฏิเสธและยกเลิก · เหตุผลบังคับ (ลง audit · ลูกค้าไม่เห็น) | `decideTicketSlipAs` REJECT / REJECT_CANCEL **(ใหม่)** · ปุ่มแดงแสดงเมื่อมี `ticket.order.cancel` ∧ PENDING |
| Q6 Q7 | ผล/ข้อผิด | ok · `orderCancelled:false` · INVALID_STATE · VALIDATION transRef · DUPLICATE · ORDER_CHANGED · รูปเปิดไม่ได้ |
| Q8 Q9 | ว่าง · ไม่มีสิทธิ์ `payments.slip.review` | `items:[]` · `code:"FORBIDDEN"` |

### เหตุเงินไม่ลง → ข้อความ + ปุ่ม
| reason / orderStatus | ปุ่ม |
|---|---|
| PAY_FAILED / PENDING | รับเงินที่ออเดอร์นี้ (`markPaidAs`) |
| AMOUNT_SHORT / PENDING | รับเงินที่ออเดอร์นี้ หลังรับส่วนต่างครบ (มีกล่องยืนยัน) |
| AMOUNT_SHORT / PAID | จัดการแล้ว · ข้อความเฉพาะ (รับส่วนต่างแล้ว **หรือ** รับเต็มซ้ำ) |
| DUPLICATE_PAYMENT / PAID · ORDER_CANCELLED · EVENT_CANCELLED / CANCELLED · PAY_FAILED / CANCELLED | จัดการแล้ว (`resolveTicketSlipUnapplied` **ใหม่**) |
| NOT_APPLIED | ไม่มีปุ่ม ไม่ใช่กล่องแดง — `at` คือเวลาส่ง ไม่ใช่เวลาอนุมัติ จึงบอกไม่ได้ว่าค้างมานานเท่าไร |
- อนุมัติบางส่วน (`APPROVE_PARTIAL`) ไม่มีบนจอ: ไม่ลงเงินและลูกค้าส่งส่วนต่างไม่ได้ (OQ286 Q2) ⇒ ยอดไม่ครบให้ปฏิเสธแล้วคุยกับลูกค้า

## มติผู้คุม 22 ธ.ค. 2569 (ตัดสินแทนเจ้าของ — เจ้าของมอบระหว่างพัก)
- ภาพ 02c คิวตรวจสลิป (ผู้คุมดู 1440 ไทย Q1–Q9): **รับ** · ภาพ 02b จอลูกค้า: ผู้คุมดูก่อนเปิดรอบ b2b
- Q1 **ซอย b2a (บริการที่ขาด + คิวร้าน) → b2b (จอลูกค้า + ครบวง)** · b2a ต้องรวมก่อน b2b
- Q2 ปฏิเสธ+ยกเลิก: คืนที่นั่งทันที ย้อนไม่ได้ · ต้องมีสิทธิ์ตรวจสลิป**และ**ยกเลิกออเดอร์ · จำกัดเฉพาะออเดอร์ค้างจ่าย (BLOCKER 3) · แพ้แข่ง ⇒ ข้อความ ไม่โยน error
- Q3 รูปสลิป: เฉพาะ `payments.slip.review` · ลิงก์อายุ 300 วิ ออกตอนกด
- Q4 แจ้งร้านเมื่อสลิปเข้า: รอบ b2a = ตัวเลขบนแท็บ **+ แจ้งเตือนในแอปถึงผู้มีสิทธิ์ตรวจสลิป ถ้าทำได้ด้วยตัวแจ้งเตือนที่ c1 ใช้อยู่แล้วภายใน ~40 บรรทัด** (กุญแจกันซ้ำต่อสลิป) · ถ้าเกินให้จดเป็นเงื่อนไขก่อนเปิดสวิตช์
- Q5 สวิตช์: แก้ป้าย (ไม่ใช่ "อัตโนมัติ") + คำเตือนบนจอค่าตั้ง · ไม่ทำกลไกล็อก (งานนี้ขึ้น main พร้อมกันทั้งชุดเมื่อครบ) · รายการก่อนเปิดสวิตช์ §7 ของใบคงอยู่
- Q6 งาน/รอบปิดแล้ว: ยังแนบได้ แต่พับไว้ไม่ชวน · Q7 มีสลิปรอตรวจ ⇒ กดรับเงินไม่ได้จนสลิปถูกตัดสิน (ทั้งบริการและจอ — กันจอเก่าเปิดค้าง J-4) · Q8 ไม่มีปุ่มอนุมัติบางส่วน
- Q9 หนี้จอร้านเดิมของ K1.3 (ป้ายต้นทาง · `okPaidSub` · เตือนผู้รับเงิน): **รอบจอเล็ก b2c หลัง b2b** · K1.3 นับเมื่อ b2a b2b b2c รวมครบ
- J-3: อนุมัติต้องกรอกเลขอ้างอิง (ตามชั้นสลิปกลางเดิม) · ปฏิเสธต้องใส่เหตุผล — คงตามภาพ · J-7 ย่อรูปเฉพาะไฟล์เกิน 3 MB
- **ORACLE-EDIT อนุมัติ**: `scripts/qc-trips-k1.3c2.mts:385` เพิ่มคีย์ `"remaining"` ของ `loadTicketSlip` (ลงใน b2a · commit แยก)
- 🔴 `.env.qc-trips` มี `SHARK_BUNNY_*` จริง ⇒ ทุกการทดสอบที่ส่งรูปผ่านจอต้องใช้ `bash scripts/qc-trips-serve-slip.sh <พอร์ต>` (ที่เก็บจำลอง) เท่านั้น · ห้ามกดส่งสลิปบนเซิร์ฟเวอร์ปกติ
- ข้อตัดสินเองของผู้ออกแบบ: รับ
