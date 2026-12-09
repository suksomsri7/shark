-- ถอย TRIPS L1.1 liveaboard (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate) — ใบ L1.1 §6 "down.sql"
-- ก่อนถอย (ต้อง = 0 ทุกบรรทัด · ไม่ใช่ ⇒ หยุดถามผู้คุม):
--   SELECT count(*) FROM "Vessel";
--   SELECT count(*) FROM "TripDeparture" WHERE "deckPlanVersionId" IS NOT NULL OR "vesselId" IS NOT NULL;
-- หลังถอย: DELETE FROM "_prisma_migrations" WHERE migration_name = '20270210000000_liveaboard' (ผู้คุมสั่งเท่านั้น)
DROP TRIGGER IF EXISTS "VesselCabinType_no_delete" ON "VesselCabinType";
DROP TRIGGER IF EXISTS "VesselDeckPlanVersion_guard" ON "VesselDeckPlanVersion";
DROP TRIGGER IF EXISTS "VesselBerth_plan_guard" ON "VesselBerth";
DROP TRIGGER IF EXISTS "VesselCabin_plan_guard" ON "VesselCabin";
DROP TRIGGER IF EXISTS "VesselDeck_plan_guard" ON "VesselDeck";
DROP FUNCTION IF EXISTS "vessel_cabin_type_guard"();
DROP FUNCTION IF EXISTS "vessel_plan_version_guard"();
DROP FUNCTION IF EXISTS "vessel_plan_guard"();

-- ตาราง (ลูกก่อนแม่ · ดัชนี/CHECK/FK ของตารางหายตาม)
DROP TABLE IF EXISTS "VesselBerth";
DROP TABLE IF EXISTS "VesselCabin";
DROP TABLE IF EXISTS "VesselDeck";
DROP TABLE IF EXISTS "VesselDeckPlanVersion";
DROP TABLE IF EXISTS "VesselCabinProfile";
DROP TABLE IF EXISTS "VesselCabinType";
DROP TABLE IF EXISTS "Vessel";

-- ตารางเดิม
DROP INDEX IF EXISTS "TripUnit_departureId_cabinId_sortKey_idx";
ALTER TABLE "TripDeparture" DROP CONSTRAINT IF EXISTS "TripDeparture_deckplan_needs_vessel_check";
