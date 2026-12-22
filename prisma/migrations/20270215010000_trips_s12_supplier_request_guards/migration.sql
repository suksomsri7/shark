-- TRIPS S1.2 a1 r1 — migration trips_s12_supplier_request_guards: ฐานกันแถวคำขอที่ขัดกันเอง (มติผู้คุมต่อผลผู้ตรวจโค้ด m3)
-- เพิ่มอย่างเดียว · ตารางเดียว (ยังไม่มีผู้เรียก = 0 แถว) · ถอย: down.sql (รันมือ)
-- ก่อนลงฐานจริง (ผู้คุม): SELECT count(*) FROM "TripSupplierRequest" ต้องเป็น 0 · ติด lock_timeout ⇒ migrate resolve แล้วลองใหม่
SET lock_timeout = '5s';

-- 1 การจอง = 1 แถว (รอบใหม่ใช้แถวเดิม) — คู่กับคีย์ sr:<bookingId>
CREATE UNIQUE INDEX "TripSupplierRequest_tenantId_bookingId_key" ON "TripSupplierRequest"("tenantId", "bookingId");

ALTER TABLE "TripSupplierRequest"
  -- เหตุปฏิเสธมีเมื่อปฏิเสธ และเฉพาะเมื่อปฏิเสธ
  ADD CONSTRAINT "TripSupplierRequest_declined_reason_check" CHECK ("status" <> 'DECLINED' OR "declineReason" IS NOT NULL),
  ADD CONSTRAINT "TripSupplierRequest_reason_declined_check" CHECK ("status" = 'DECLINED' OR "declineReason" IS NULL),
  -- ตอบแล้วต้องมีเวลาตอบ
  ADD CONSTRAINT "TripSupplierRequest_answered_at_check" CHECK ("status" NOT IN ('CONFIRMED', 'DECLINED') OR "respondedAt" IS NOT NULL),
  -- แจ้งผู้ให้บริการปล่อยที่ เกิดได้เฉพาะคำขอที่ถูกยกเลิก
  ADD CONSTRAINT "TripSupplierRequest_notice_cancelled_check" CHECK ("cancelNotice" IS NULL OR "status" = 'CANCELLED');

RESET lock_timeout;
