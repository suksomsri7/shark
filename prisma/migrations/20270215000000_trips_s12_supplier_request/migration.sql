-- TRIPS S1.2 a1 — migration trips_s12_supplier_request: เครื่องสถานะคำขอไปผู้ให้บริการ (ใบ ledger/trips-briefs/S1.2-current.md §2.1)
-- เพิ่มอย่างเดียว · ตารางเดียว (TripSupplierRequest · ยังไม่มีโค้ดใดเขียนก่อนรอบนี้ = 0 แถว) · แถวแบบเดิมที่ไม่ส่งคอลัมน์ใหม่ยังเขียนได้
-- ก่อนลงฐานจริง (ผู้คุม): SELECT count(*) FROM "TripSupplierRequest" WHERE "declineReason" IS NOT NULL ต้องเป็น 0
-- ไม่แตะดัชนี NND เดิม (TripSupplierCost_dims_key) · ถอย: down.sql (รันมือ · ถอยโค้ด a1 ก่อน)
SET lock_timeout = '5s';

ALTER TABLE "TripSupplierRequest"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "round" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "tokenSeq" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "payHours" INTEGER,
  ADD COLUMN "lastSentAt" TIMESTAMP(3),
  ADD COLUMN "viewedAt" TIMESTAMP(3),
  ADD COLUMN "expiredAt" TIMESTAMP(3),
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "sendError" TEXT,
  ADD COLUMN "respondedVia" TEXT,
  ADD COLUMN "respondedById" TEXT,
  ADD COLUMN "respondedName" TEXT,
  ADD COLUMN "responseNote" TEXT,
  ADD COLUMN "cancelNotice" TEXT,
  ADD CONSTRAINT "TripSupplierRequest_version_check" CHECK ("version" >= 0),
  ADD CONSTRAINT "TripSupplierRequest_round_check" CHECK ("round" BETWEEN 1 AND 5),
  ADD CONSTRAINT "TripSupplierRequest_tokenSeq_check" CHECK ("tokenSeq" >= 1),
  ADD CONSTRAINT "TripSupplierRequest_payHours_check" CHECK ("payHours" IS NULL OR "payHours" BETWEEN 1 AND 168),
  ADD CONSTRAINT "TripSupplierRequest_respondedVia_check" CHECK ("respondedVia" IS NULL OR "respondedVia" IN ('LINK','STAFF')),
  ADD CONSTRAINT "TripSupplierRequest_cancelNotice_check" CHECK ("cancelNotice" IS NULL OR "cancelNotice" IN ('PENDING','SENT','FAILED','MANUAL','NONE')),
  ADD CONSTRAINT "TripSupplierRequest_declineReason_check" CHECK ("declineReason" IS NULL OR "declineReason" IN ('FULL','NOT_RUNNING','PRICE_CHANGED','OTHER'));

CREATE INDEX "TripSupplierRequest_tenantId_unitId_status_respondBy_idx" ON "TripSupplierRequest"("tenantId", "unitId", "status", "respondBy");

RESET lock_timeout;
