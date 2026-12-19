-- ถอย TRIPS S1.1 a1 (รันมือ · ถอยโค้ด a1 ก่อน · แล้วลบแถว _prisma_migrations ของ 20270214000000_trips_s11_supplier)
DROP INDEX IF EXISTS "TripProduct_tenantId_supplierId_idx";
ALTER TABLE "TripProduct" DROP CONSTRAINT IF EXISTS "TripProduct_supplier_check";
ALTER TABLE "TripSupplier" DROP CONSTRAINT IF EXISTS "TripSupplier_sellerRole_check";
ALTER TABLE "TripSupplier" DROP COLUMN IF EXISTS "sellerRole";
ALTER TABLE "TripSupplier" DROP COLUMN IF EXISTS "vatRegistered";
ALTER TABLE "TripSupplier" DROP COLUMN IF EXISTS "note";
ALTER TABLE "TripSupplier" DROP COLUMN IF EXISTS "contact";
