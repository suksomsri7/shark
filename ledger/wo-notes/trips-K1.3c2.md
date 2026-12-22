# wo-notes — TRIPS K1.3 c2 (ผู้สร้าง · ระดับเต็ม · เงิน/สิทธิ์ · ไม่มีจอ) · 22 ธ.ค. 2569

- ทรี `/root/projects/shark-trips-l4` · กิ่ง `wip/trips-k1.3c2` จาก session/trips @c752a523a · ใบ `l4-k13c2.md` + `trips-briefs/K1.3c-review.md` (J-1 · §4) + มติ OQ286 · ไม่มี migration · ไม่แตะ `src/app/**` `core/**` `src/lib/payment/**`
- ข้อสอบ `scripts/qc-trips-k1.3c2.mts` 23 ข้อ (รอบ 0 ก่อนสร้าง: ผ่าน 3 · ยังไม่สร้าง 20)

## ทำอะไร
| ไฟล์ | อะไร |
|---|---|
| `platform/ticket-buy.ts` | `submitTicketSlip` · `loadTicketSlip` · `loadTicketNames` (หนี้ `nameEn`) · ถังใหม่ `ticket:s:` 10/ชม./IP/ร้าน |
| `platform/ticket-buy-core.ts` | `TICKET_SLIP_ERROR_CODES` = `SLIP_LIMIT` `SLIP_PENDING` `SLIP_CONTACT_SHOP` · `slipReceived` · `ticketBuyFailOf` แยกเหตุของสลิป |
| `ticket/slip.ts` | `ticketSlipStateOf` (เงื่อนไข `canSubmit`) · export `approvedOf` |
| «`ticket/slip-review.ts`» | `listTicketSlipQueue` · `ticketSlipFlags` · `listTicketSlipUnapplied` |
| `ticket/public-buy.ts` | `publicNamesOf` · ราคาเริ่มต้นไม่นับประเภทราคา 0 · export `maskPhone` |

ลำดับด่านของการส่ง: IP → ถังอ่าน 60/นาที + ถังสลิป → ร้าน/หน่วย → กุญแจ → คุกกี้ `tk_ord` → ชนิด/ขนาดที่แจ้ง → **อ่านไบต์** → บริการ (สวิตช์ · สถานะ · เพดาน · ไบต์หัว) → ที่เก็บ

## ตัดสินเอง
1. **รหัสใหม่อยู่รายการแยก** ไม่เพิ่มใน `TICKET_BUY_ERROR_CODES` เพราะ `qc-trips-k1.3a2` M-1 ตรึง 19 ตัว
2. ระบบตีซ้ำทันที / ตัวตรวจปฏิเสธ ⇒ `ok:false SLIP_CONTACT_SHOP` (ไม่ใช่ `ok:true` + REJECTED) — จอพลาดแสดง "สำเร็จ" ไม่ได้
3. ร้านอนุมัติใบก่อนแล้ว (เช่น ยอดขาด) ลูกค้าส่งใบใหม่: บริการ c1 คืนใบเดิม `ok:true APPROVED` ทั้งที่รูปใหม่ไม่ถูกเก็บ ⇒ platform ตอบ `SLIP_CONTACT_SHOP`
4. สวิตช์สลิปปิด ⇒ `UNAVAILABLE` (ตารางเดิมแปลงเป็น `NOT_FOUND` = บอกลูกค้าว่าไม่มีออเดอร์) · ที่เก็บไฟล์ยังไม่ตั้ง ⇒ `UNAVAILABLE` ไม่ใช่ `BUSY` (ลองใหม่ไม่ช่วย)
5. `qrPayload` ยาวเกิน 4096/ผิดชนิด ⇒ ทิ้ง สลิปยังเข้าคิว — ส่งต่อจะได้ `VALIDATION` แล้วลูกค้าเห็นว่าไฟล์เสียทั้งที่รูปดี
6. จากคำขอรับ `code` `file` `qrPayload` เท่านั้น · `put`/`del` มาจาก `opts` ของเซิร์ฟเวอร์
7. คิวร้านเรียงเก่าสุดก่อน (`slipQueue` กลางเรียงใหม่สุด) + `total`/`hasMore` เพราะที่นั่งใบเก่าหมดเวลาก่อน · เพิ่ม `orderId` `status` `holdExpiresAt` จากรายการในใบ · สลิปที่ไม่พบออเดอร์ในหน่วยยังแสดง
8. คิว/เงินไม่ลง ใช้สิทธิ์ `payments.slip.review` (คีย์เดียวกับ `decideSlip`) · ธงเห็นได้ด้วยสิทธิ์ออเดอร์ข้อใดข้อหนึ่งด้วย (พนักงานรับเงินต้องรู้) และคืนแค่ id ที่ถาม
9. รายการเงินไม่ลงทำครบในรอบนี้: เหตุอ่านจาก event `ticket.order.paidAfterCancel` ไม่ใช่ audit การแจ้ง (ร้านไม่มีเจ้าของ = ไม่มี audit แต่มี event)
10. มีแต่ประเภทราคา 0 ⇒ ราคาเริ่มต้น 0 เหมือนเดิม (คีย์เป็นตัวเลข)

## สิ่งที่จอ b2 ต้องรู้
**ลูกค้า**
- action ส่ง `submitTicketSlip({...(await buyInput(t,u)), code, file: formData.get("<ช่อง>"), qrPayload?})` **ส่ง `File` ตรง ๆ ห้ามอ่านไบต์เอง และห้ามส่ง `opts`** · ตั้งคุกกี้ตาม `setCookies` ทุกคำตอบ · `formOf` ของ `ticket/actions.ts` ทิ้งค่าที่ไม่ใช่สตริง จึงต้องหยิบไฟล์แยก
- 🔴 ตัวกรอง `err` ของ `ticket/actions.ts` และหน้า order/checkout รับเฉพาะ `TICKET_BUY_ERROR_CODES` ⇒ ต้องรับ `TICKET_SLIP_ERROR_CODES` ด้วย + ข้อความ th/en · ก่อน b2 ลูกค้าที่กดยกเลิกขณะสลิปรอตรวจจะไม่เห็นข้อความ (เดิมเห็นของ `STATE_CHANGED`) — เกิดเฉพาะร้านที่เปิดสวิตช์สลิป ซึ่งห้ามเปิดก่อน b2 อยู่แล้ว
- `loadTicketSlip({code})` ⇒ `{enabled, canSubmit, slip:{status,at}|null}` · `canSubmit:false` + `REJECTED` + ออเดอร์ PENDING + `enabled` = ส่งครบ 5 ⇒ "ติดต่อร้าน"

| ผล | ข้อความ |
|---|---|
| `ok` | ร้านได้รับสลิปแล้ว รอตรวจ (**ไม่ใช่จ่ายสำเร็จ** — ดู `order.status = PAID`) · อ่านออเดอร์ใหม่เพราะ `holdExpiresAt` ขยับ · ส่งซ้ำขณะรอ = ได้ `at` ของใบเดิม รูปใหม่ไม่ถูกเก็บ ⇒ ซ่อนฟอร์มเมื่อ `canSubmit:false` |
| `SLIP_CONTACT_SHOP` | สลิปนี้ไม่เข้าคิวร้าน: เลือกรูปผิดส่งใหม่ได้ถ้า `canSubmit` · โอนจริงแล้วติดต่อร้าน |
| `SLIP_LIMIT` · `SLIP_PENDING` | ส่งครบแล้ว ติดต่อร้าน · ยกเลิกเองไม่ได้ ร้านกำลังตรวจสลิป |
| `STATE_CHANGED` + `slipReceived` | ออเดอร์ถูกยกเลิกระหว่างส่ง แต่ร้านได้สลิปแล้ว ติดต่อร้าน · ไม่มี `slipReceived` = ร้านไม่มีสลิปใบนี้ |
| `INVALID ["file"]` | รูป JPG/PNG/WEBP ≤ 5 MB · ย่อรูปฝั่งเครื่องก่อนส่ง (เพดาน body ของ Vercel ยังไม่ได้ลอง) |
| `RATE_LIMITED` | มี `retryAfterSec` · การส่ง 1 ครั้งนับทั้งถังอ่านและถังสลิป (นับแม้ไฟล์เสีย) |
- ชื่ออังกฤษ: `loadTicketNames({code})` หน้าออเดอร์ · `loadTicketNames({})` หน้ายืนยัน ⇒ จับคู่ `types[].typeName` กับ `lines[].typeName`/`tickets[].typeName` · ไม่มีคู่ ⇒ ใช้ชื่อไทย · เรียกเฉพาะ `locale=en` (นับถังอ่าน 1)

**ร้าน**
- `listTicketSlipQueue` · `ticketSlipFlags {unitId, orderIds ≤ 200}` · `listTicketSlipUnapplied` (ctx `{tenantId, actorUserId}` จาก session)
- รูป = `slipFileUrl` · ตัดสิน = `decideSlip` แล้ว **`scheduleDrain()` ทุกครั้ง** · `amountSatang:null` = ไม่รู้ยอด (วันนี้ทุกใบ เพราะไม่มีตัวตรวจจริง) · `orderStatus` ไม่ใช่ PENDING ⇒ เตือนก่อนอนุมัติ
- ออเดอร์ใน `waiting` ⇒ ปุ่มรับเงินพาไปคิวสลิป (ธงเป็นตัวช่วยของจอ — `markPaidAs` เองไม่กัน)
- `NOT_APPLIED` ปกติหายในไม่กี่วินาทีหลังอนุมัติ ⇒ ห้ามขึ้นเป็นข้อผิดพลาดทันที

## หนี้ส่งต่อ b2 (บริการไม่ได้ทำ)
- ปุ่ม "ปฏิเสธ + ยกเลิกออเดอร์" (จาก c1) · ไม่มีสถานะ "จัดการแล้ว" ของรายการเงินไม่ลง (แถวอยู่เป็นประวัติ · จะทำต้องมีคำสั่งเขียน)
- ผู้มีแค่ `ticket.order.markPaid` ไม่เห็นรายการ `PAY_FAILED` ที่ตัวเองแก้ได้ (เจ้าของร้านได้แจ้งเตือน)
- ตัวอ่านร้านสามตัว throw เมื่อฐานล่ม (แบบ `screens.ts`) ⇒ จอใช้ error boundary เดิม
- ห้ามเปิด `ticket.sell.slipEnabled` กับร้านจริงจนมีจอคิว + กำหนดอายุเก็บรูป (OQ286 Q7)

## ORACLE-EDIT
ไม่ต้องมีเพื่อปิดรอบนี้ (ดูทางเลือกในรายงาน)

## ผลรันจริง (โค้ด @d12c70763 · หลังจากนั้นมีเฉพาะบันทึกนี้ · log `/root/trips-runs/k13c2/`)
- k1.3c2 23/23 · k1.3c 61/61 · k1.3a1 71/71 · k1.2a1 58/58 · ticket-public 24/24 · ticket-money 6/6 · ticket-cancel 10/10 · a1.1 125/125 · fitness ผ่าน · typecheck 0
- k1.3a2 59/60: S-2 แดงขอบเขต diff เทียบ origin/session/trips (LEAN §2)
- ตัวกลายพันธุ์ 23 รูปถูกจับครบ (`mut.py` · `mut.txt`) — ถอดถัง · อ่านไฟล์ก่อนถัง · อ่านไฟล์ก่อนคุกกี้ · ถอดการผูกร้าน/หน่วย · รับ deps จากคำขอ · ฯลฯ
- ไม่ได้รัน: `qc-trips-k1.3b1` (ต้องมี build + เซิร์ฟเวอร์) · ที่เก็บไฟล์จริง (ใช้ `put` จำลอง) · การส่งผ่าน server action จริง (b2)
- เซิร์ฟเวอร์ 3244 ปิดก่อนติดตั้งแพ็กเกจใหม่ และไม่ได้เปิดคืน เพราะ `.next` เป็น build ก่อนรอบนี้
