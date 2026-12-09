-- ถอย TRIPS T1.10a (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate) — ใบ T1.10 §2 "ถอย"
-- ก่อนถอย: SELECT count(*) FROM "TripImportBatch" WHERE "status" NOT IN ('PREVIEW','APPLIED','UNDONE') ต้อง = 0
--          และ SELECT count(*) FROM "TripImportBatch" WHERE "kind" NOT IN ('PRODUCTS','DEPARTURES','PRICES','BOOKINGS','SUPPLIER_COSTS') ต้อง = 0
--          และ SELECT count(*) FROM "TripImportBatch" WHERE "fileId" IS NULL ต้อง = 0
-- หลังถอย: DELETE FROM "_prisma_migrations" WHERE migration_name = '20270205000000_trips_t110_import' (ผู้คุมสั่งเท่านั้น)
DROP TABLE IF EXISTS "TripImportRow";

DROP INDEX IF EXISTS "TripImportBatch_unitId_running_key";
DROP INDEX IF EXISTS "TripImportBatch_unitId_kind_fileHash_key";
ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_format_check";
ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_rowCount_check";
ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_status_check";
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_status_check" CHECK ("status" IN ('PREVIEW', 'APPLIED', 'UNDONE'));
ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_kind_check";
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_kind_check" CHECK ("kind" IN ('PRODUCTS', 'DEPARTURES', 'PRICES', 'BOOKINGS', 'SUPPLIER_COSTS'));

ALTER TABLE "TripImportBatch"
  DROP COLUMN IF EXISTS "fileHash",
  DROP COLUMN IF EXISTS "fileName",
  DROP COLUMN IF EXISTS "format",
  DROP COLUMN IF EXISTS "sheet",
  DROP COLUMN IF EXISTS "rowCount",
  DROP COLUMN IF EXISTS "columnCount",
  DROP COLUMN IF EXISTS "parsed",
  DROP COLUMN IF EXISTS "proposal",
  DROP COLUMN IF EXISTS "options",
  DROP COLUMN IF EXISTS "previewHash",
  DROP COLUMN IF EXISTS "summary",
  DROP COLUMN IF EXISTS "version",
  DROP COLUMN IF EXISTS "claimToken",
  DROP COLUMN IF EXISTS "claimUntil",
  DROP COLUMN IF EXISTS "applyActorId",
  DROP COLUMN IF EXISTS "applyKey",
  DROP COLUMN IF EXISTS "createdById",
  DROP COLUMN IF EXISTS "committedAt",
  DROP COLUMN IF EXISTS "undoneAt",
  DROP COLUMN IF EXISTS "undoneById",
  DROP COLUMN IF EXISTS "undoReason",
  DROP COLUMN IF EXISTS "lastError",
  DROP COLUMN IF EXISTS "parsedPurgedAt";
ALTER TABLE "TripImportBatch" ALTER COLUMN "fileId" SET NOT NULL;
