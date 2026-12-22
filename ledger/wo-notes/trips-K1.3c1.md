# wo-notes — TRIPS K1.3 c1 (ผู้สร้าง · ระดับเต็ม · เงิน) · 22 ธ.ค. 2569

- ทรี `/root/projects/shark-trips-l4` · กิ่ง `wip/trips-k1.3c` จาก @b5f4f7e16 · ใบ `trips-briefs/K1.3.md` §3.7 ร่าง 3 + `K1.3c-review.md` + มติ OQ286 · ไม่มี migration · ไม่มีจอ
- ข้อสอบ `qc-trips-k1.3c` 53 ข้อ (49 เดิม + U-12…U-15 ตามมติ) เขียวครบ · ตัวกลายพันธุ์ 13 ตัว (17 รูป) + เสริม 5 ถูกจับทุกตัว (`/root/trips-runs/k13c/mut.txt` · สคริปต์ `mut.py`)

## ทำอะไร
| ไฟล์ | อะไร |
|---|---|
| `payment/slip-shared.ts` | 4 จุด: domain `TICKET` + refType `TICKET_ORDER` |
| «`ticket/slip.ts`» | `submitTicketSlip` (ลูกค้าส่ง) · `extendHoldOnce` · `onTicketSlipApproved` (ลงเงิน) · `onTicketPaidAfterCancel` (แจ้งเจ้าของร้าน) |
| `ticket/service.ts` | `MarkPaidOpts.slip` ⇒ audit `ticket.order.paidBySlip` ในธุรกรรม claim · ถอย ⇒ `.reverted` ในธุรกรรมถอย · ไม่ส่ง `slip` = เส้นเดิม |
| `ticket/public-buy.ts` | `publicOrderOf.slip` = `{status, at}` ล่าสุด · `cancelPublicOrder` ขณะสลิปรอตรวจ ⇒ `STATE_CONFLICT {status, reason:"SLIP_PENDING"}` · export ตัวช่วยอ่านออเดอร์ให้ slip.ts |
| `outbox-consumers.ts` · `automation/labels.ts` | ชั้นนอก `bothMain` ต่อท้ายโรงแรม · event `ticket.order.paidAfterCancel` + ป้าย (เว็บฮุคได้จาก spread) |

## ตัดสินเอง
1. **ยืดเวลาถือครั้งเดียวด้วยสูตร ไม่ใช้ธง**: `เวลาส่งใบแรกที่รับไว้ + 120 นาที` (ไม่นับใบที่ถูกตีซ้ำทันทีตอนส่ง) ⇒ ส่งซ้ำ/ใบถัดไป/โปรเซสตายกลางทางได้ค่าเดิมเสมอ · เพดาน = min(เวลาเริ่มรอบ, เวลาปิดขายจริงรวม K2) · OPEN_DATED = เวลาปิดขาย/สิ้นสุดช่วง · เพดานสั้นกว่าเวลาเดิม ⇒ คงเดิมไม่หด · งาน/รอบยกเลิกแล้วไม่ยืด
2. **ออเดอร์ PAID ไม่ถึง 60 วิ ในหน่วยผูก POS แต่ยังไม่มีบิล** = อีกคำเรียกกำลังออกบิล (ถอยเป็น PENDING ได้) ⇒ รอไม่เกิน 5 วิ แล้ว throw ให้คิวลองใหม่ ไม่สรุปว่าจ่ายแล้ว/จ่ายซ้ำ · เกิน 60 วิแล้วไม่มีบิลและสลิปนี้เป็นผู้จ่าย ⇒ `logOps ERROR` แล้วจบ (ตามใบ) — ใบเขียนว่า "จบ" ทันที จุดนี้เข้มกว่าใบ เพราะถ้าจบระหว่างอีกตัวถอย เงินจะหายจากคิว
3. สถานะออเดอร์ + หลักฐานผู้จ่ายอ่านใน SQL คำสั่งเดียว (แยกสองคำสั่ง = ฟ้องจ่ายซ้ำผิดได้)
4. สลิปที่ไม่ถูกปฏิเสธมีได้ใบเดียวต่อออเดอร์ (รวมใบ `APPROVED` แบบยอดขาด) — ส่งอีกได้ใบเดิม ไม่เปิดช่องรวมหลายใบ (Q2)
5. อนุมัติอัตโนมัติ ⇒ ลงเงินทันที + ปลุกคิว (`scheduleDrain` โหลดตอนใช้)
6. แจ้งเตือน: audit `ticket.order.paidAfterCancel.notified` + ล็อกต่อสลิปในธุรกรรมเดียวกับการเขียนแจ้งเตือน ⇒ ครั้งเดียวจริงแม้ event ซ้ำ

## สิ่งที่ c2 ต้องได้จากชั้นนี้
- `submitTicketSlip(g, token, {data: Uint8Array, contentType}, {qrPayload?})` จาก `@/lib/modules/ticket` ⇒ `{ok:true, slip:{status, at}}` | `{ok:false, code, details?}` · **ห้ามส่ง `deps` จาก request**
- รหัส: `NOT_FOUND` · `FORBIDDEN {reason:"SLIP_NOT_ENABLED"}` · `STATE_CONFLICT {status}` หรือ `{reason:"SLIP_LIMIT"}` · `NO_PAYMENT_NEEDED` · `VALIDATION {fields:["file"]}` · `STORAGE_NOT_CONFIGURED` · `BUSY` · `UNKNOWN` — `ticketBuyFailOf` ยังไม่แยก `SLIP_LIMIT`/`SLIP_PENDING`/`fields:file` (ตอนนี้ยกเลิกขณะรอตรวจ ลูกค้าได้รหัส STATE_CONFLICT ทั่วไป) ⇒ c2 เพิ่มรหัสลูกค้า
- ถังกันยิงต้องมาก่อนอ่านไฟล์ · `TICKET_SLIP_LIMIT` export ไว้ให้ `loadTicketSlip.canSubmit` (canSubmit = PENDING ∧ สวิตช์เปิด ∧ สลิปล่าสุดเป็น null/REJECTED ∧ ไม่ครบ 5) — จำนวนสลิปยังไม่มีตัวอ่านออกมา c2 เพิ่มเอง
- `holdExpiresAt` เปลี่ยนหลังส่งสลิป ⇒ จออ่านออเดอร์ใหม่

## สิ่งที่ b2 ต้องได้
- สถานะลูกค้า: `PENDING`/`NEEDS_REVIEW` = ร้านกำลังตรวจ · `REJECTED` = ส่งใหม่ได้ (จนครบ 5) · `AUTO_APPROVED`/`APPROVED` + ออเดอร์ยัง PENDING = กำลังลงเงิน **หรือยอดขาด/งานยกเลิก** ⇒ ข้อความ "ติดต่อร้าน" ห้ามเขียนว่าจ่ายสำเร็จ (จ่ายสำเร็จดูจาก order.status = PAID เท่านั้น)
- คิวพนักงาน: `slipQueue(actor, ctx, {unitId, domain:"TICKET"})` · `slipFileUrl` · `decideSlip` (สิทธิ์ `payments.slip.review`) → **หลังตัดสินต้อง `scheduleDrain()`** (แบบ `hotel/actions.ts`) ไม่งั้นรอ cron รายชั่วโมง · refId = id ออเดอร์ ใช้จับคู่เลขออเดอร์/เบอร์ปิดบัง
- ออเดอร์ที่มีสลิปรอตรวจ: ปุ่มรับเงินต้องพาไปอนุมัติสลิป (J-3) · รายการเงินเข้าไม่ออกตั๋ว อ่านจาก `OutboxEvent` type `ticket.order.paidAfterCancel` หรือ audit `ticket.order.paidAfterCancel.notified` (มี `{orderId, slipId, reason, amountSatang}`)

## หนี้ / ความเสี่ยง
- ลูกค้ายกเลิกพร้อมกับส่งสลิปในเสี้ยววินาทีเดียวกัน (ตรวจก่อนธุรกรรมยกเลิก) ⇒ ยกเลิกได้ แล้วสลิปที่อนุมัติทีหลังเข้า `ORDER_CANCELLED` + แจ้งร้าน (ไม่เงียบ) · สลิป `APPROVED` ที่รอคิวลงเงินไม่กันการยกเลิก (ข้อสอบ M-5 กำหนด) ผลเดียวกัน
- งาน/รอบถูกยกเลิกแทรกระหว่างตรวจกับ claim (มิลลิวินาที) ⇒ ลงเงินได้ แบบเดียวกับ `markPaidAs`
- ไม่ส่งชื่อผู้ซื้อให้ตัวตรวจ (ใบไม่ได้สั่ง) ⇒ ร้านที่ตั้ง payerNameMatch = BLOCK จะได้ตรวจมือทุกใบ
- แจ้งเตือนเป็นข้อความไทยล้วน (แบบแจ้งเตือนเดิมของระบบ) · อายุเก็บรูปสลิป = OQ286 Q7 ห้ามเปิดสวิตช์กับร้านจริงก่อน

## ชุดที่รันจริง (ฐาน QC เลน 4 · ทีละชุด)
- เขียวครบ: k1.3c 53/53 · k1.3a1 71/71 · k1.2a1 58/58 · k1.1 129/129 · k1.2a3-0 48/48 · k1.2h 10/11 (ข้าม H-6) · t1.6 125/125 · ticket-money 6/6 · ticket-cancel 10/10 · ticket-public 24/24 · typecheck 0 · fitness ผ่าน
- k1.3a2 59/60: S-2 = แดงขอบเขต diff (ไฟล์ของรอบนี้ · LEAN §2)
- a1.1 122/125 (T-7 X1-1 D-1: ฐานเลน 4 ยังไม่มี migration `TripSupplier` ของ S1.1) — รันบน @b5f4f7e16 แดง 3 ข้อเดียวกัน
- svc-h.8 73/84 · svc-d.10 74/79 · svc-b.8 87/94: ข้อแดงเป็นเรื่องฐาน/ฉาก/ชุดลูกที่ไม่รับฐานนี้ · h.8 (PC-3 Q-1 Q-2) และ d.10 (Q-2) รันบน @b5f4f7e16 แดงข้อเดียวกัน · ชุดลูกใน G-* ไม่ได้รันซ้ำบนฐาน (อ่านข้อความผิด: host · migration หลัง svc_b · seed-calendar)
- **svc-r0.6 รันไม่ได้**: exit 4 "ไม่ได้รันใต้ gate lock ของ SVC" (ด่านในชุดรับเฉพาะล็อก `shark-gate-svc*.lock` จาก `qc-svc.sh`) — ไม่ปลอมค่าล็อก ให้ผู้คุมรันผ่าน `qc-svc.sh` ก่อนนับ
- ข้อสอบที่แก้เชิงกลไก: ตัวฉีดความล้มเหลว SQL (X-2) เดิมไม่ล้มจริงเมื่อ `pg.Pool` เรียกแบบ callback
