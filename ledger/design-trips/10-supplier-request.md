# 10 · คำขอจองไปผู้ให้บริการ (S1.2) — ภาพร่าง + ที่มาของทุกค่า

> 22 ธ.ค. 2569 · กิ่ง `wip/trips-s1.2` · ใบ `ledger/trips-briefs/S1.2.md` · ภาพขัดกับบริการ ⇒ ยึดใบ/บริการแล้วแจ้งผู้คุม · เลข 10 ใช้ร่วมกับ `10-agent-pricing` (คนละเรื่อง)
> ไฟล์: `10a-supplier-request-shop` · `10b-supplier-request-public` · `10c-supplier-request-customer` — อย่างละ `.html` (ไทย) `-en.html` (อังกฤษ) + PNG `-390` `-1440` (12 ภาพ) · ไม่มี JS ไม่โหลดของนอก · โทเคนสีชุดเดิม
> เปลือกแอปจริง (แถบบน/แถบซ้าย) ไม่ได้วาด — แถบในภาพ = แถบนำทางของหน่วยทัวร์เท่านั้น · QR ในภาพเป็นลายแทน

## ตัวเลขตัวอย่าง
- ดู ณ อ. 22 ธ.ค. 2569 10:20 · ผู้ใหญ่ 2 × ฿3,900 + เด็ก 1 × ฿2,900 = **฿10,700** · ทุน NET 2 × ฿3,100 + 1 × ฿2,300 = **฿8,500** · ร้านได้ **฿2,200**
- คำขอ 0318: ส่ง 22 ธ.ค. 09:40 · ตอบภายใน 23 ธ.ค. 09:40 (24 ชม.) · ร้านตัดสินถึง 21:40 (+12) · ภาพ b4/c4 = หลังยืนยัน 22 ธ.ค. 14:05 ⇒ จ่ายถึง 23 ธ.ค. 14:05 (+24)
- ชิป: ต้องทำ 2 + รอตอบ 1 + ยืนยันแล้ว 2 + จบแล้ว 2 = ทั้งหมด 7 · เลขจอง 0322 และ 0288 ใน a3 a7 เป็นฉากเดี่ยว ไม่อยู่ในรายการ a1

## ที่มา (มี = มีแล้ว · **เพิ่ม** = ใบนี้ต้องทำ)
| ฉาก | ค่า | ฟิลด์ / ตัวอ่าน |
|---|---|---|
| a1 | เลขจอง · ลูกค้า · เบอร์ปิดบัง | มี `TripBooking.code` · `loadBookingDetail` customer (`booking-screens.ts`) |
| a1 | ทริป · วัน · จำนวนต่อประเภท · โซนรับ | **เพิ่ม** `TripSupplierRequest.requestSnapshot` (`title localDate startsAt endsAt pax pickupZone`) |
| a1 | ผู้ให้บริการ · ช่องทาง | มี `TripSupplier.name` · `TripSupplierRequest.channel` |
| a1 | ป้ายสถานะ | **เพิ่ม** `displayStatus` จาก (คำขอ, การจอง, `cancelNotice`, `sendError`) ตัดสินในบริการ จอไม่ตัดสินเอง |
| a1 | ตอบภายใน · ตัดสินภายใน · จ่ายภายใน | มีคอลัมน์ `respondBy` · `TripHold.expiresAt` ACTIVE ของการจอง · **เพิ่ม** ตัวอ่านรวม `loadSupplierRequestsVM` |
| a1 | ชิป + จำนวน | **เพิ่ม** นับในคำสั่งเดียวกับรายการ |
| a1 | "คำขอคืนเงิน 4" | มี ส่วนเดิมของจอการจอง |
| a1 | ลิงก์ | **เพิ่ม** `requestTokenOf` (เฉพาะผู้มี `trips.booking.approve`) · ภาพย่อ token |
| a1 a11 | ราคาขาย · ทุน · ร้านได้ · ไม่รู้ทุน | มี `totals.payableSatang` · **เพิ่ม** `policySnapshot.supplier` + `lines[].costSatang` → VM คิดผลต่าง (จอไม่คิด) · เฉพาะ `trips.cost.view` |
| a1 | ประวัติ | มี `createdAt sentAt respondedAt` · **เพิ่ม** `lastSentAt viewedAt expiredAt cancelledAt round attempts` |
| a2 | ต้องส่งเอง | **เพิ่ม** `channel LINE/LINK` + `DRAFT` · แชร์ = ลิงก์ `line.me/R/share` สร้างฝั่งเซิร์ฟเวอร์ |
| a3 | ส่งไม่สำเร็จ | **เพิ่ม** `sendError` (รหัส) · "แก้ข้อมูลผู้ให้บริการ" → `/trips/products/suppliers/[id]` (มี) |
| a4 | 24 ชม. · ถือถึง | มี X23 `respondHours` · `TripHold.expiresAt` |
| a5 | จ่ายภายใน · อ้างอิง · ผู้ตอบ | hold ใหม่ (**เพิ่ม** `trips.supplier.payHours`) · มี `confirmationRef` · **เพิ่ม** `respondedName respondedVia` |
| a5 a6 | "แจ้งลูกค้าแล้ว" | **เพิ่ม** `customerNotice` จาก `ServiceMessageLog` (SENT เท่านั้น · ไม่มี ⇒ "ลูกค้ายังไม่ได้รับแจ้ง") |
| a6 | เหตุ · ข้อความผู้ให้บริการ | มี `declineReason` (รหัส) · **เพิ่ม** `responseNote` |
| a7 | แจ้งยกเลิกไม่สำเร็จ | **เพิ่ม** `cancelNotice FAILED` · "แจ้งแล้วทางอื่น" ⇒ `MANUAL` |
| a8 | กล่องบันทึกแทน | **เพิ่ม** `respondSupplierRequest` ผู้กระทำ STAFF · หลักฐาน = `responseNote` บังคับ |
| a10 | ดูอย่างเดียว | **เพิ่ม** `canAct` |
| b1–b7 | ชื่อร้าน · โลโก้ · เบอร์ร้าน | มี `bookBrandOf` · `trips.public.shopContact` |
| b1–b7 | รายละเอียด · เหลือเวลา | `requestSnapshot` · `respondBy` · **เพิ่ม** `serverNow` · รายการเสริมแสดงแถวเพิ่มเมื่อมี |
| b2 b3 | ฟอร์ม | **เพิ่ม** nonce + `expectedVersion` |
| b4 | ผู้จอง | **เพิ่ม** อ่านสด `policySnapshot.booker.name` ไม่มี ⇒ ชื่อ Party · ลบแล้ว ⇒ "—" |
| b4 | เปิดดูได้ถึง | วันเดินทาง + 7 วัน |
| b8 b9 | 404 · 429 | §7 ของใบ |
| b11–b13 | อีเมล | **เพิ่ม** `supplier/request-notify.ts` · ฉบับจริงมีสองภาษาในฉบับเดียว ภาพแยกให้อ่านง่าย |
| c1 c11 | ยังไม่ต้องจ่าย · 24 ชม. · 24 ชม. | **เพิ่ม** `saleMode REQUEST` + `respondHours` `payHours` ใน VM หน้าสินค้า/หน้ายืนยัน |
| c2 c3 | รอยืนยัน | **เพิ่ม** สถานะ `AWAIT_SUPPLIER` + `respondBy`/`holdUntil` · ไม่กรอกอีเมล ⇒ ข้อความเป็น "กลับมาดูผลที่หน้านี้" (ไม่สัญญาว่าจะส่งอีเมล) |
| c4 | QR · ยอด · จ่ายภายใน | มี `tripPaymentIntent` · `payByLocal/payByDate` (หักเผื่อท้ายเวลาตามเดิม) |
| c5 | วอเชอร์ | มี หน้าเดิม |
| c6–c8 | เหตุจบ | มี `cancelReason` `EXPIRED` · **เพิ่ม** `endedBy SUPPLIER_DECLINED/SUPPLIER_TIMEOUT/UNPAID` · c8 เงินที่โอนมาแล้วใช้หน้าเดิม W1.4b |
| c9 c10 | อีเมลลูกค้า | **เพิ่ม** แม่แบบ `trips.msg.supplierConfirmed/.supplierDeclined/.supplierTimeout` |

## ตรวจภาพ
Playwright 12 ภาพ: ไม่มีเนื้อหาล้นกรอบ/หน้า · ปุ่มสูง ≥ 43px · หน้าอังกฤษไม่มีอักษรไทย (ผู้วาดเปิดดูไทย 1440 + 390 และอังกฤษบางส่วน) · แถบนำทาง 390 ตัดขอบโดยตั้งใจ (ของจริงเลื่อนได้)
