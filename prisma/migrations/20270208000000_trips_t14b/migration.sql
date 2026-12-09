-- TRIPS T1.4b รอบ a — แผนรถของรอบ (ใบ ledger/trips-briefs/T1.4b.md §2 + มติผู้คุมรอบ 1–3)
-- เพิ่มอย่างเดียว: คอลัมน์ nullable ของ TripVehicleRun + CHECK · UNIQUE (ร้าน, รอบ, รถ) · ตาราง TripPickupPlan · TripBooking.pickupZoneId (nullable · มติรอบ 3 ข้อ 2)
-- ก่อนลงฐานจริง (ผู้คุม): SELECT "tenantId", "departureId", "resourceId", count(*) FROM "TripVehicleRun" GROUP BY 1, 2, 3 HAVING count(*) > 1 ต้องว่าง

-- 1) TripVehicleRun: ชื่อคนขับ · ปลายทาง · เวลาถึง (ไม่มี sortOrder — B-m1)
ALTER TABLE "TripVehicleRun" ADD COLUMN "driverName" TEXT,
  ADD COLUMN "endPlace" TEXT,
  ADD COLUMN "endTime" TEXT;
ALTER TABLE "TripVehicleRun" ADD CONSTRAINT "TripVehicleRun_driverName_check"
  CHECK ("driverName" IS NULL OR (char_length("driverName") BETWEEN 1 AND 60 AND char_length(btrim("driverName")) >= 1 AND "driverName" !~ '[[:cntrl:]]'));
ALTER TABLE "TripVehicleRun" ADD CONSTRAINT "TripVehicleRun_endPlace_check"
  CHECK ("endPlace" IS NULL OR (char_length("endPlace") BETWEEN 1 AND 120 AND char_length(btrim("endPlace")) >= 1 AND "endPlace" !~ '[[:cntrl:]]'));
ALTER TABLE "TripVehicleRun" ADD CONSTRAINT "TripVehicleRun_endTime_check"
  CHECK ("endTime" IS NULL OR "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
CREATE UNIQUE INDEX "TripVehicleRun_tenantId_departureId_resourceId_key" ON "TripVehicleRun"("tenantId", "departureId", "resourceId");

-- 2) TripPickupPlan: หนึ่งแถวต่อรอบ (เป้า CAS ของทั้งแผน)
CREATE TABLE "TripPickupPlan" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "departureId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "selfStops" JSONB NOT NULL DEFAULT '[]',
    "lastIdemKey" TEXT,
    "lastIdemHash" TEXT,
    "updatedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripPickupPlan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TripPickupPlan_version_check" CHECK ("version" >= 0)
);
CREATE UNIQUE INDEX "TripPickupPlan_tenantId_departureId_key" ON "TripPickupPlan"("tenantId", "departureId");

-- 3) TripBooking: โซนรับส่งที่เลือกตอนจอง (ไม่มีผลต่อราคา · การจองเก่า = NULL)
ALTER TABLE "TripBooking" ADD COLUMN "pickupZoneId" TEXT;
