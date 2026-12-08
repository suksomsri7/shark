-- TRIPS T1.10a — นำเข้า Excel/CSV เข้าโมดูลทัวร์ (ledger/trips-briefs/T1.10.md §2 + มติผู้คุม รอบ 1/2)
-- ขยาย TripImportBatch ให้เท่าชุดนำเข้าของหอ (fileHash · version · claim · ผลตรวจแห้ง · วงจรย้อน · ลบตามกำหนด) + ตารางแถว TripImportRow
-- เพิ่มอย่างเดียว: ข้อยกเว้นมีแค่ fileId DROP NOT NULL (ที่เก็บไฟล์ไม่พร้อม = ทำต่อไม่มีสำเนา) และทิ้ง/สร้าง CHECK kind/status ใหม่ในชื่อเดิม
-- ตรวจก่อนลง: SELECT count(*) FROM "TripImportBatch" ต้อง = 0 (ยังไม่มีโค้ดเขียนตารางนี้ก่อนใบนี้) — คอลัมน์ NOT NULL ใหม่ไม่มีค่าเริ่ม
-- ถอย: down.sql ข้างไฟล์นี้ (ไม่รันอัตโนมัติ · รันมือเมื่อยังไม่มีแถว TripImportRow/ชุดสถานะใหม่)

ALTER TABLE "TripImportBatch" ALTER COLUMN "fileId" DROP NOT NULL;

ALTER TABLE "TripImportBatch"
  ADD COLUMN "fileHash" TEXT NOT NULL,
  ADD COLUMN "fileName" TEXT NOT NULL,
  ADD COLUMN "format" TEXT NOT NULL,
  ADD COLUMN "sheet" TEXT,
  ADD COLUMN "rowCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "columnCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "parsed" JSONB,
  ADD COLUMN "proposal" JSONB,
  ADD COLUMN "options" JSONB,
  ADD COLUMN "previewHash" TEXT,
  ADD COLUMN "summary" JSONB,
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "claimToken" TEXT,
  ADD COLUMN "claimUntil" TIMESTAMP(3),
  ADD COLUMN "applyActorId" TEXT,
  ADD COLUMN "applyKey" TEXT,
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "committedAt" TIMESTAMP(3),
  ADD COLUMN "undoneAt" TIMESTAMP(3),
  ADD COLUMN "undoneById" TEXT,
  ADD COLUMN "undoReason" TEXT,
  ADD COLUMN "lastError" JSONB,
  ADD COLUMN "parsedPurgedAt" TIMESTAMP(3);

ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_kind_check";
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_kind_check"
  CHECK ("kind" IN ('PRODUCTS', 'DEPARTURES', 'BOOKINGS', 'AGENTS', 'AGENT_RATES', 'PRICES', 'SUPPLIER_COSTS'));
ALTER TABLE "TripImportBatch" DROP CONSTRAINT IF EXISTS "TripImportBatch_status_check";
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_status_check"
  CHECK ("status" IN ('DRAFT', 'APPLYING', 'APPLIED', 'UNDOING', 'UNDONE', 'PREVIEW'));
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_rowCount_check" CHECK ("rowCount" >= 0 AND "columnCount" >= 0 AND "version" >= 0);
ALTER TABLE "TripImportBatch" ADD CONSTRAINT "TripImportBatch_format_check" CHECK ("format" IN ('CSV', 'XLSX'));

-- ไฟล์เดิม (sha256) + ชนิดเดิม บนหน่วยเดิม = ชุดเดิม
CREATE UNIQUE INDEX "TripImportBatch_unitId_kind_fileHash_key" ON "TripImportBatch"("unitId", "kind", "fileHash");
-- ชุดทำงานได้ทีละชุดต่อหน่วย (แบบ DormImportBatch)
CREATE UNIQUE INDEX "TripImportBatch_unitId_running_key" ON "TripImportBatch"("unitId") WHERE "status" IN ('APPLYING', 'UNDOING');

-- แถวของชุด (ผลตรวจแห้ง → ผลยืนยัน → ผลย้อน) · ไม่มี FK (แบบตาราง Trip* อื่น) · ลบชุดร่างต้องลบแถวเอง
CREATE TABLE "TripImportRow" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "rowNo" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "issues" JSONB,
    "label" TEXT,
    "refType" TEXT,
    "refId" TEXT,
    "status" TEXT NOT NULL,
    "idemKey" TEXT NOT NULL,
    "externalRef" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripImportRow_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "TripImportRow" ADD CONSTRAINT "TripImportRow_action_check" CHECK ("action" IN ('CREATE', 'SKIP_EXISTS', 'SKIPPED', 'BLOCKED'));
ALTER TABLE "TripImportRow" ADD CONSTRAINT "TripImportRow_severity_check" CHECK ("severity" IN ('OK', 'WARN', 'MUST_FIX'));
ALTER TABLE "TripImportRow" ADD CONSTRAINT "TripImportRow_status_check" CHECK ("status" IN ('PLANNED', 'DONE', 'FAILED', 'UNDONE', 'KEPT', 'SKIPPED'));
ALTER TABLE "TripImportRow" ADD CONSTRAINT "TripImportRow_rowNo_check" CHECK ("rowNo" >= 1);

CREATE UNIQUE INDEX "TripImportRow_batchId_rowNo_key" ON "TripImportRow"("batchId", "rowNo");
CREATE INDEX "TripImportRow_tenantId_refType_refId_idx" ON "TripImportRow"("tenantId", "refType", "refId");
-- M5: สิ่งเดียวกันนำเข้าซ้ำข้ามชุดไม่ได้ (แก้เซลล์แล้วอัปใหม่) — นับเฉพาะแถวที่ยังมีผล (วางแผน/สร้างแล้ว)
CREATE UNIQUE INDEX "TripImportRow_unitId_kind_externalRef_key" ON "TripImportRow"("unitId", "kind", "externalRef")
  WHERE "status" IN ('DONE', 'PLANNED') AND "externalRef" IS NOT NULL;
