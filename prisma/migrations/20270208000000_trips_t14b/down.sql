-- ถอย TRIPS T1.4b รอบ a (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate)
-- ก่อนถอย: แผนรถ/ชื่อคนขับ/ปลายทาง/โซนที่เลือกบนการจองจะหายทั้งหมด (ข้อมูลใหม่ของใบนี้เท่านั้น — ราคา/ยอดเงินไม่ได้อ่านคอลัมน์เหล่านี้)
-- หลังถอย: ลบแถว migration 20270208000000_trips_t14b ในตารางประวัติ migration (ผู้คุมสั่งเท่านั้น)
DROP TABLE IF EXISTS "TripPickupPlan";

DROP INDEX IF EXISTS "TripVehicleRun_tenantId_departureId_resourceId_key";
ALTER TABLE "TripVehicleRun" DROP CONSTRAINT IF EXISTS "TripVehicleRun_driverName_check";
ALTER TABLE "TripVehicleRun" DROP CONSTRAINT IF EXISTS "TripVehicleRun_endPlace_check";
ALTER TABLE "TripVehicleRun" DROP CONSTRAINT IF EXISTS "TripVehicleRun_endTime_check";
ALTER TABLE "TripVehicleRun"
  DROP COLUMN IF EXISTS "driverName",
  DROP COLUMN IF EXISTS "endPlace",
  DROP COLUMN IF EXISTS "endTime";

ALTER TABLE "TripBooking" DROP COLUMN IF EXISTS "pickupZoneId";
