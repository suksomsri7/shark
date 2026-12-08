# TRIPS OQ126 — เลขอ้างอิงโอนซ้ำในรอบปกติ (ขยายกฎ T1.6b2 V1)

มติเจ้าของ: ปฏิเสธทุกกรณี · ระดับเต็ม (ไฟล์เงิน) · branch `wip/trips-oq126` (ฐาน session/trips 0c9ae5f46)

## เปลี่ยน
- `src/lib/modules/trips/money.ts` payTx: บรรทัด V1 ใช้เงื่อนไข `refRule = shopCancelled || (STAFF && tenderGroupOf(tender) === "BANK")`
  ⇒ IDEMPOTENCY_CONFLICT / REFERENCE_ALREADY_USED (รหัส/เหตุเดิม) · ตำแหน่งเดิม (หลังตรวจ prior · ใต้ล็อกเลขอ้างอิงชั้นก่อน 0 ที่ payTx ขอก่อน `pay:<booking>` อยู่แล้ว ⇒ ลำดับล็อกไม่เปลี่ยน)
  · การนับ "ใช้แล้ว" = `referenceUsedOf(…, false)` เดิม (ใบรับ RECEIVED ใดของร้าน ทุกหน่วย · lower(trim))
- `src/components/trips/BookingDialogs.tsx`: ข้อความ `depCancel.payRefUsed` แสดงเมื่อ REFERENCE_ALREADY_USED ทุกรอบ (ข้อความทั่วไป `bookings.reason.REFERENCE_ALREADY_USED` พูดถึงแค่เงินหลังหมดเวลา)

## ทางรับเงิน
| ทาง | โดนกฎใหม่ | เหตุผล |
|---|---|---|
| พนักงานบันทึก recordTripPayment · PROMPTPAY/TRANSFER · มีเลข | โดน (ทุกรอบ) | มติ OQ126 |
| พนักงาน · CASH / CARD | ไม่โดน (รอบปกติ) | กลุ่มไม่ใช่ BANK |
| พนักงาน · ไม่มีเลข / ช่องว่างล้วน | ไม่โดน | ไม่มีเลข |
| SYSTEM (สลิปอนุมัติอัตโนมัติ · ต้องมี slipId) รอบปกติ | ไม่โดน | เงินเข้าแล้วไม่ปฏิเสธ · สลิปซ้ำกันด้วยคีย์ `rcv:slip:` อยู่แล้ว · ปัจจุบันไม่มีผู้เรียกใน src |
| รอบที่ร้านยกเลิก (ทุกผู้กระทำ/ทุก tender) | V1 เดิม | ไม่เปลี่ยน |
| ฟื้นจ่ายช้า late-payment.ts | ไม่เปลี่ยน | เรียก receiveInTx ตรง ไม่ผ่าน payTx (ปฏิเสธเลขซ้ำของตัวเองอยู่แล้ว) |
| เกตเวย์/QR ออนไลน์ (tripPaymentIntent) | ไม่เปลี่ยน | ไม่เขียนเงิน · ไม่มีทางเขียนผ่าน payTx |
| สมุดเอเจนซี่ agent-ledger / agency-booking | ไม่เปลี่ยน | ไม่ใช้ payTx/TripMoneyEvent (OQ132 เตือนไม่ห้าม) |

## ข้อสอบ
- ใหม่ `scripts/qc-trips-oq126.mts` (17 ข้อ)
- `scripts/qc-trips-t1.6b.mts` V1-1: ORACLE-EDIT OQ126 — ค่าคาดรอบปกติ (vn2 เลขซ้ำ / เลข A ⇒ REFERENCE_ALREADY_USED) + regex รูปเงื่อนไขใน money.ts
- ข้อขอบเขต v1MoneyCheck (S-3/S2-1 ของ t1.6b · เป็นข้อมูล scopeInfo) จะรายงานว่า money.ts ต่างเกินช่วง V1 — ไม่ได้แก้ (ข้อขอบเขต)
