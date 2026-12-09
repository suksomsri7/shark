-- TRIPS A1.8a (ledger/trips-briefs/A1.8.md §3.1 §6 + มติผู้คุม รอบ 1 m-2 · รอบ 2) — ลิงก์ขายของเอเจนซี่: รหัสสุ่ม 22 ตัว · หมดอายุ · เพิกถอน · หน่วย
--   + CHECK ของการจองผ่านลิงก์ (linkId ⇒ ไม่มี agentAccountId และร้านเก็บเงิน) · เพิ่มอย่างเดียว · ไม่ backfill
-- ตรวจก่อนลง (ผู้คุมรัน ฐาน QC ทุกเลน + ฐานหลัก + prod · จดลง ledger/wo-notes/trips-A1.8a.md):
--   SELECT count(*) FROM "AgentLink";                                                                            -- คาด 0 (ไม่ใช่ 0 ⇒ หยุด: รหัสเดิมอ่านง่ายผิด CHECK ใหม่)
--   SELECT count(*) FROM "AgentLink" WHERE "code" !~ '^[A-Za-z0-9]{22}$';                                       -- คาด 0
--   SELECT count(*) FROM "TripBooking" WHERE "linkId" IS NOT NULL AND ("agentAccountId" IS NOT NULL OR "collectMode" <> 'SHOP');  -- คาด 0
--   SELECT count(*) FROM "TripBooking" WHERE "linkId" IS NOT NULL;                                               -- คาด 0 (ยังไม่มีใครเขียน linkId ก่อนใบนี้)
-- ถอย (rollback / down): ห้ามลบแถว _prisma_migrations · ถอย = migration ตามหลัง:
--   DROP INDEX "TripBooking_link_idx"; ALTER TABLE "TripBooking" DROP CONSTRAINT "TripBooking_link_check";
--   DROP INDEX "AgentLink_tenantId_agentAccountId_idx"; ALTER TABLE "AgentLink" DROP CONSTRAINT "AgentLink_revoked_check";
--   ALTER TABLE "AgentLink" DROP CONSTRAINT "AgentLink_code_check"; ALTER TABLE "AgentLink" ADD CONSTRAINT "AgentLink_code_check" CHECK ("code" ~ '^[A-Za-z0-9_-]{2,32}$');
--   ALTER TABLE "AgentLink" DROP COLUMN "unitId", DROP COLUMN "expiresAt", DROP COLUMN "revokedAt", DROP COLUMN "revokedById", DROP COLUMN "createdById", DROP COLUMN "version";

-- 1. AgentLink: หน่วย (null = ทุกหน่วยที่บัญชีรับ) · อายุ · เพิกถอน (ทางเดียว) · ผู้สร้าง · รุ่น (CAS ของการเพิกถอน)
ALTER TABLE "AgentLink" ADD COLUMN "unitId" TEXT;
ALTER TABLE "AgentLink" ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "AgentLink" ADD COLUMN "revokedAt" TIMESTAMP(3);
ALTER TABLE "AgentLink" ADD COLUMN "revokedById" TEXT;
ALTER TABLE "AgentLink" ADD COLUMN "createdById" TEXT;
ALTER TABLE "AgentLink" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;

-- 2. รหัส = สุ่ม 22 ตัว [A-Za-z0-9] เท่านั้น (OQ150 · ไม่มีรหัสตั้งเอง) — แทน CHECK เดิม (2–32 ตัวอ่านง่าย)
ALTER TABLE "AgentLink" DROP CONSTRAINT "AgentLink_code_check";
ALTER TABLE "AgentLink" ADD CONSTRAINT "AgentLink_code_check" CHECK ("code" ~ '^[A-Za-z0-9]{22}$');

-- 3. เพิกถอนแล้วเปิดกลับไม่ได้ (revokedAt ⇒ active = false)
ALTER TABLE "AgentLink" ADD CONSTRAINT "AgentLink_revoked_check" CHECK ("revokedAt" IS NULL OR "active" = false);

-- 4. รายการลิงก์ต่อเอเจนซี่ของร้าน
CREATE INDEX "AgentLink_tenantId_agentAccountId_idx" ON "AgentLink"("tenantId", "agentAccountId");

-- 5. m-2 / M10: การจองผ่านลิงก์ = ไม่มี agentAccountId และร้านเก็บเงิน (ไม่ใช้ CHECK กว้าง agentAccountId ⇒ AGENT — แถวผสมของ a1.5a3 จงใจ)
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_link_check" CHECK ("linkId" IS NULL OR ("agentAccountId" IS NULL AND "collectMode" = 'SHOP'));

-- 6. ผลของลิงก์ (§3.8) — ดัชนีบางส่วน
CREATE INDEX "TripBooking_link_idx" ON "TripBooking"("tenantId", "linkId") WHERE "linkId" IS NOT NULL;
