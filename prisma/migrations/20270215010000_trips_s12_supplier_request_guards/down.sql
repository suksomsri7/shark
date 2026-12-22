-- ถอย TRIPS S1.2 a1 r1 (รันมือ · ถอยก่อน 20270215000000 · แล้วลบแถว _prisma_migrations ของ 20270215010000_trips_s12_supplier_request_guards)
ALTER TABLE "TripSupplierRequest"
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_notice_cancelled_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_answered_at_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_reason_declined_check",
  DROP CONSTRAINT IF EXISTS "TripSupplierRequest_declined_reason_check";
DROP INDEX IF EXISTS "TripSupplierRequest_tenantId_bookingId_key";
