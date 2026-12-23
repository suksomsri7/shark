-- ถอย TRIPS S1.2 a1 (รันมือ · ถอยโค้ด a1 ก่อน · แล้วลบแถว _prisma_migrations ของ 20270215000000_trips_s12_supplier_request)
-- หลังถอย: รุ่น/รอบ/รุ่นลิงก์/ผู้ตอบ/ประวัติการส่งของคำขอหายทั้งหมด
DROP INDEX IF EXISTS "TripSupplierRequest_tenantId_unitId_status_respondBy_idx";
ALTER TABLE "TripSupplierRequest"
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_declineReason_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_cancelNotice_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_respondedVia_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_payHours_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_tokenSeq_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_round_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_version_check",
  DROP COLUMN IF EXISTS "cancelNotice",
  DROP COLUMN IF EXISTS "responseNote",
  DROP COLUMN IF EXISTS "respondedName",
  DROP COLUMN IF EXISTS "respondedById",
  DROP COLUMN IF EXISTS "respondedVia",
  DROP COLUMN IF EXISTS "sendError",
  DROP COLUMN IF EXISTS "cancelledAt",
  DROP COLUMN IF EXISTS "expiredAt",
  DROP COLUMN IF EXISTS "viewedAt",
  DROP COLUMN IF EXISTS "lastSentAt",
  DROP COLUMN IF EXISTS "payHours",
  DROP COLUMN IF EXISTS "tokenSeq",
  DROP COLUMN IF EXISTS "round",
  DROP COLUMN IF EXISTS "version";
