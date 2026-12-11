-- ถอย TRIPS K1.1 ticket_v2 (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate) — ใบ K1.1-current §2 "down.sql"
-- DROP เฉพาะของใหม่ (ตาราง/ดัชนี/คอลัมน์/ฟังก์ชันของ migration นี้) · ไม่แตะตาราง/คอลัมน์เดิม
-- ก่อนถอย (ต้อง = 0 ทุกบรรทัด · ไม่ใช่ ⇒ หยุดถามผู้คุม — ข้อมูลรอบ/ที่ถือจะหาย):
--   SELECT count(*) FROM "TicketHold" WHERE "status" = 'ACTIVE';
--   SELECT count(*) FROM "TicketOrder" WHERE "code" IS NOT NULL OR "policySnapshot" IS NOT NULL;
-- หลังถอย: prisma migrate resolve --rolled-back 20270211010000_ticket_v2 (ผู้คุมสั่งเท่านั้น)
SET lock_timeout = '5s';

DROP FUNCTION IF EXISTS ticket_v2_i1(text, text, text, text);

-- ตารางใหม่ (ดัชนี/CHECK ของตารางหายตาม)
DROP TABLE IF EXISTS "TicketScan";
DROP TABLE IF EXISTS "TicketBatch";
DROP TABLE IF EXISTS "TicketHold";
DROP TABLE IF EXISTS "TicketChannelQuota";
DROP TABLE IF EXISTS "TicketSession";

-- ตารางเดิม: ดัชนีและคอลัมน์ที่ migration นี้เพิ่ม
DROP INDEX IF EXISTS "TicketOrder_publicTokenHash_key";
DROP INDEX IF EXISTS "TicketOrder_tenantId_code_key";
DROP INDEX IF EXISTS "TicketOrder_sessionId_status_idx";
DROP INDEX IF EXISTS "TicketAdmission_sessionId_status_idx";
ALTER TABLE "TicketOrder" DROP COLUMN IF EXISTS "sessionId",
DROP COLUMN IF EXISTS "agentAccountId",
DROP COLUMN IF EXISTS "batchId",
DROP COLUMN IF EXISTS "holdId",
DROP COLUMN IF EXISTS "basketId",
DROP COLUMN IF EXISTS "policySnapshot",
DROP COLUMN IF EXISTS "publicTokenHash",
DROP COLUMN IF EXISTS "code",
DROP COLUMN IF EXISTS "currency";
ALTER TABLE "TicketAdmission" DROP COLUMN IF EXISTS "sessionId",
DROP COLUMN IF EXISTS "validFrom",
DROP COLUMN IF EXISTS "validTo",
DROP COLUMN IF EXISTS "maxEntries",
DROP COLUMN IF EXISTS "entries",
DROP COLUMN IF EXISTS "holderName",
DROP COLUMN IF EXISTS "transferredFromId",
DROP COLUMN IF EXISTS "batchId";
ALTER TABLE "TicketEvent" DROP COLUMN IF EXISTS "nameEn";
ALTER TABLE "TicketType" DROP COLUMN IF EXISTS "nameEn";

RESET lock_timeout;
