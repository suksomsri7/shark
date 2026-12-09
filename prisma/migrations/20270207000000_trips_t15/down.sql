-- ถอย TRIPS T1.5 รอบ a1 (20270207000000_trips_t15) — ไม่รันอัตโนมัติ (prisma อ่านเฉพาะ migration.sql)
-- ใช้: ย้อนโค้ดก่อน แล้วลงเป็น migration ตามหลัง (ห้ามลบแถว _prisma_migrations)
-- 🔴 ก่อนคืน CHECK tender: ต้องไม่มีแถว tender = 'NONE' (SELECT count(*) FROM "TripMoneyEvent" WHERE tender = 'NONE' ⇒ 0) — มี ⇒ หยุด ถามผู้คุม
-- 🔴 ข้อมูลในตารางใหม่ (เหตุการณ์เช็กอิน · ลิงก์ทีมงาน · บันทึกไกด์ · แถวปิดทริป) หายทั้งหมด

ALTER TABLE "TripMoneyEvent" DROP CONSTRAINT IF EXISTS "TripMoneyEvent_tender_check";
ALTER TABLE "TripMoneyEvent" ADD CONSTRAINT "TripMoneyEvent_tender_check" CHECK ("tender" IN ('CASH', 'PROMPTPAY', 'TRANSFER', 'CARD', 'AGENCY'));

ALTER TABLE "AgentCommission" DROP CONSTRAINT IF EXISTS "AgentCommission_earned_check";
ALTER TABLE "AgentCommission" DROP CONSTRAINT IF EXISTS "AgentCommission_earnedVatSatang_check";
ALTER TABLE "AgentCommission" DROP CONSTRAINT IF EXISTS "AgentCommission_earnedSatang_check";
ALTER TABLE "AgentCommission" DROP COLUMN IF EXISTS "earnedVatSatang";
ALTER TABLE "AgentCommission" DROP COLUMN IF EXISTS "earnedSatang";

ALTER TABLE "TripBooking" DROP CONSTRAINT IF EXISTS "TripBooking_checkinEpoch_check";
ALTER TABLE "TripBooking" DROP CONSTRAINT IF EXISTS "TripBooking_checkedInPax_check";
ALTER TABLE "TripBooking" DROP COLUMN IF EXISTS "closedOutAt";
ALTER TABLE "TripBooking" DROP COLUMN IF EXISTS "checkinEpoch";
ALTER TABLE "TripBooking" DROP COLUMN IF EXISTS "checkinAt";
ALTER TABLE "TripBooking" DROP COLUMN IF EXISTS "checkedInPax";

DROP TABLE IF EXISTS "TripCrewReport";
DROP TABLE IF EXISTS "TripPickupEvent";
DROP TABLE IF EXISTS "TripCrewLink";
DROP TABLE IF EXISTS "TripCheckinEvent";
DROP TABLE IF EXISTS "TripDepartureClose";
