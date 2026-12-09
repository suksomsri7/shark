-- TRIPS W3.2a (ledger/trips-briefs/W3.2.md §3 + มติผู้คุม รอบ 1 S9 · รอบ 2) — โดเมนฝังที่ต้องยืนยันเจ้าของก่อน (ตาราง TripEmbedDomain)
-- เพิ่มอย่างเดียว: ตารางใหม่ 1 ตาราง + ดัชนี + FK หน่วย (CASCADE) + CHECK · ไม่คัดลอกค่าตั้งเดิม trips.public.embedDomains (S9 — ไม่มีแถวใดเป็น VERIFIED จาก migration)
-- ตรวจก่อนลง (ฐานหลัก/prod): SELECT count(*) FROM "SettingValue" WHERE key = 'trips.public.embedDomains' — มี ≥ 1 แถว ⇒ หยุดถามเจ้าของ (S9 · ไม่คัดลอกอัตโนมัติ)
-- ถอย (down): DROP TABLE "TripEmbedDomain"; + ย้อนโค้ด ⇒ ทุกร้านฝังหน้าจองไม่ได้ (bookFramePolicy คืน 'none' = ปิดแบบปลอดภัย)
-- คอลัมน์นอกใบ 2 ตัว (ตัวนับของตารางเวลา S4/OC-5): "pendingSince" (เริ่มนับ 48 ชม. ของ PENDING — ขอตรวจจาก FAILED/EXPIRED เริ่มใหม่) · "softFails" (ผลชั่วคราวติดกันบน VERIFIED)
CREATE TABLE "TripEmbedDomain" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "method" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "nextCheckAt" TIMESTAMP(3),
    "failStreak" INTEGER NOT NULL DEFAULT 0,
    "softFails" INTEGER NOT NULL DEFAULT 0,
    "pendingSince" TIMESTAMP(3),
    "lastError" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripEmbedDomain_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TripEmbedDomain_status_nextCheckAt_idx" ON "TripEmbedDomain"("status", "nextCheckAt");

CREATE INDEX "TripEmbedDomain_tenantId_unitId_idx" ON "TripEmbedDomain"("tenantId", "unitId");

CREATE UNIQUE INDEX "TripEmbedDomain_unitId_host_key" ON "TripEmbedDomain"("unitId", "host");

ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BusinessUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SQL มือ (CHECK · ชื่อ "<Table>_<col>_check")
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_status_check" CHECK ("status" IN ('PENDING', 'VERIFIED', 'FAILED', 'EXPIRED'));
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_host_check" CHECK ("host" ~ '^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$');
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_token_check" CHECK ("token" ~ '^[A-Za-z0-9_-]{22}$');
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_method_check" CHECK ("method" IS NULL OR "method" IN ('META', 'TXT'));
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_verifiedAt_check" CHECK ("status" <> 'VERIFIED' OR "verifiedAt" IS NOT NULL);
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_verified_method_check" CHECK ("status" <> 'VERIFIED' OR "method" IS NOT NULL);
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_failStreak_check" CHECK ("failStreak" >= 0);
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_softFails_check" CHECK ("softFails" >= 0);
ALTER TABLE "TripEmbedDomain" ADD CONSTRAINT "TripEmbedDomain_lastError_check" CHECK ("lastError" IS NULL OR "lastError" IN (
  'META_MISSING', 'TOKEN_MISMATCH', 'HTTP_STATUS', 'REDIRECT', 'NOT_HTML', 'TOO_LARGE', 'TIMEOUT', 'BLOCKED_ADDRESS', 'DNS_FAIL', 'TLS', 'ABORTED', 'OTHER', 'INVALID_HOST', 'PLATFORM_HOST'));
