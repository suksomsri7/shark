-- TRIPS K1.1 — migration ticket_v2: รอบ (TicketSession) · โควตาต่อประเภท/ช่องทาง (TicketChannelQuota) · ที่ถือ (TicketHold) · ชุดเอเจนซี่ (TicketBatch · เปล่า) · บันทึกสแกน (TicketScan · เปล่า)
-- ใบ ledger/trips-briefs/K1.1-current.md §2 + มติผู้คุม รอบ 1–2 · สัญญา TRIPS-CORE-CONTRACT §B.3
-- เพิ่มอย่างเดียว · ไม่มี FK เข้า/ออกตารางใหม่ (id หลวม) · ไม่มี enum ใหม่ (สถานะ = text + CHECK ในบรรทัด CREATE TABLE · มติ 2.11)
-- ทั้งไฟล์รันซ้ำได้ (IF NOT EXISTS ทุก CREATE/ADD COLUMN · CREATE OR REPLACE FUNCTION · backfill idempotent) · ตารางเดิมเพิ่มเฉพาะคอลัมน์ nullable/ค่าเริ่มคงที่ + ดัชนี
-- ส่วนตาราง/ดัชนี = ผล `prisma migrate diff` (ฐานเลน → schema) เฉพาะ Ticket* + IF NOT EXISTS · SQL มือ: NND · partial · CHECK · ฟังก์ชัน I-1 · บล็อก backfill
-- ถอย: down.sql (รันมือ)
SET lock_timeout = '5s';

-- ── ตารางเดิม: คอลัมน์ใหม่ (nullable / ค่าเริ่มคงที่) ──
ALTER TABLE "TicketEvent" ADD COLUMN IF NOT EXISTS "nameEn" TEXT;
ALTER TABLE "TicketType" ADD COLUMN IF NOT EXISTS "nameEn" TEXT;
ALTER TABLE "TicketOrder" ADD COLUMN IF NOT EXISTS "sessionId" TEXT,
ADD COLUMN IF NOT EXISTS "agentAccountId" TEXT,
ADD COLUMN IF NOT EXISTS "batchId" TEXT,
ADD COLUMN IF NOT EXISTS "holdId" TEXT,
ADD COLUMN IF NOT EXISTS "basketId" TEXT,
ADD COLUMN IF NOT EXISTS "policySnapshot" JSONB,
ADD COLUMN IF NOT EXISTS "publicTokenHash" TEXT,
ADD COLUMN IF NOT EXISTS "code" TEXT,
ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'THB';
ALTER TABLE "TicketAdmission" ADD COLUMN IF NOT EXISTS "sessionId" TEXT,
ADD COLUMN IF NOT EXISTS "validFrom" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "validTo" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "maxEntries" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "entries" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "holderName" TEXT,
ADD COLUMN IF NOT EXISTS "transferredFromId" TEXT,
ADD COLUMN IF NOT EXISTS "batchId" TEXT;

-- ── ตารางใหม่ (CHECK อยู่ในบรรทัด CREATE TABLE · ไม่มี CHECK sold ≤ quota/capacity — ตัดสินด้วยคำสั่งอะตอม ticket/quota.ts) ──
CREATE TABLE IF NOT EXISTS "TicketSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "localDate" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "capacity" INTEGER,
    "sold" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "cutoffAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketSession_status_check" CHECK ("status" IN ('OPEN', 'CLOSED', 'CANCELLED')),
    CONSTRAINT "TicketSession_counters_check" CHECK ("sold" >= 0 AND "held" >= 0 AND "reserved" >= 0 AND ("capacity" IS NULL OR "capacity" >= 0))
);

CREATE TABLE IF NOT EXISTS "TicketChannelQuota" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "ticketTypeId" TEXT,
    "channel" TEXT NOT NULL,
    "quota" INTEGER NOT NULL,
    "sold" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketChannelQuota_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketChannelQuota_counters_check" CHECK ("sold" >= 0 AND "held" >= 0)
);

CREATE TABLE IF NOT EXISTS "TicketHold" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "orderId" TEXT,
    "basketId" TEXT,
    "channel" TEXT NOT NULL,
    "agentAccountId" TEXT,
    "lines" JSONB NOT NULL,
    "qty" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "capKeyHash" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "releasedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketHold_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketHold_status_check" CHECK ("status" IN ('ACTIVE', 'CONVERTED', 'EXPIRED', 'RELEASED'))
);

CREATE TABLE IF NOT EXISTS "TicketBatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "agentAccountId" TEXT NOT NULL,
    "ticketTypeId" TEXT NOT NULL,
    "sessionId" TEXT,
    "qty" INTEGER NOT NULL,
    "issued" INTEGER NOT NULL DEFAULT 0,
    "returned" INTEGER NOT NULL DEFAULT 0,
    "consignment" BOOLEAN NOT NULL DEFAULT false,
    "returnBy" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketBatch_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketBatch_status_check" CHECK ("status" IN ('ACTIVE', 'SETTLED', 'VOID')),
    CONSTRAINT "TicketBatch_counters_check" CHECK ("qty" >= 0 AND "issued" >= 0 AND "returned" >= 0)
);

CREATE TABLE IF NOT EXISTS "TicketScan" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "gateId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "scannedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "result" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketScan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TicketScan_result_check" CHECK ("result" IN ('FIRST', 'REENTRY', 'DUPLICATE', 'INVALID'))
);

-- ── ดัชนี (ชื่อตาม Prisma) ──
CREATE UNIQUE INDEX IF NOT EXISTS "TicketSession_eventId_startsAt_key" ON "TicketSession"("eventId", "startsAt");
CREATE INDEX IF NOT EXISTS "TicketSession_tenantId_unitId_localDate_idx" ON "TicketSession"("tenantId", "unitId", "localDate");
CREATE INDEX IF NOT EXISTS "TicketChannelQuota_sessionId_idx" ON "TicketChannelQuota"("sessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "TicketHold_tenantId_idempotencyKey_key" ON "TicketHold"("tenantId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "TicketHold_orderId_idx" ON "TicketHold"("orderId");
CREATE INDEX IF NOT EXISTS "TicketBatch_tenantId_agentAccountId_idx" ON "TicketBatch"("tenantId", "agentAccountId");
CREATE INDEX IF NOT EXISTS "TicketScan_admissionId_scannedAt_idx" ON "TicketScan"("admissionId", "scannedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "TicketOrder_publicTokenHash_key" ON "TicketOrder"("publicTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "TicketOrder_tenantId_code_key" ON "TicketOrder"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "TicketOrder_sessionId_status_idx" ON "TicketOrder"("sessionId", "status");
CREATE INDEX IF NOT EXISTS "TicketAdmission_sessionId_status_idx" ON "TicketAdmission"("sessionId", "status");

-- ── SQL มือ (จดชื่อใน prisma/schema/ticket.prisma) ──
-- แถวโควตาหนึ่งแถวต่อ (รอบ, ประเภท|ทุกประเภท, ช่องทาง) — NULL ของ ticketTypeId นับว่าซ้ำกัน
CREATE UNIQUE INDEX IF NOT EXISTS "TicketChannelQuota_sessionId_ticketTypeId_channel_key" ON "TicketChannelQuota"("sessionId", "ticketTypeId", "channel") NULLS NOT DISTINCT;
-- ตัวกวาด ticket.expireHolds อ่านเฉพาะที่ถือ ACTIVE ที่ครบกำหนด
CREATE INDEX IF NOT EXISTS "TicketHold_expiresAt_active_idx" ON "TicketHold"("expiresAt") WHERE "status" = 'ACTIVE';

-- ── สูตรตัวนับ I-1 (มติผู้คุม 2.1) — ตัวเดียวที่ใช้ทั้ง backfill (ข้างล่าง) · สร้างแถว (type,"*") ตอนขาย · ตัวอ่านที่ยังไม่มีแถว (ticket/quota.ts) ──
-- แถว (type,"*", รอบ).sold = ตั๋วไม่ VOID ของประเภทนี้ ของออเดอร์ PENDING|PAID ที่ไม่ผูก hold ACTIVE
--   ตั๋วนับเข้ารอบของตัวเองเมื่อรอบนั้นเป็นของอีเวนต์ของประเภท · ไม่งั้น (sessionId NULL / รอบของอีเวนต์อื่น) นับเข้ารอบเริ่มต้น (startsAt = TicketEvent.startAt) ของอีเวนต์ของประเภท
-- held = Σ qty ของบรรทัดใน TicketHold ACTIVE ของรอบนี้ที่เป็นประเภทนี้
CREATE OR REPLACE FUNCTION ticket_v2_i1(p_tenant text, p_unit text, p_session text, p_type text)
RETURNS TABLE ("sold" integer, "held" integer)
LANGUAGE sql STABLE AS $ticket_v2_i1$
  SELECT
    (SELECT count(*)::int
       FROM "TicketAdmission" a
       JOIN "TicketOrder" o ON o."id" = a."orderId" AND o."tenantId" = a."tenantId"
       JOIN "TicketType" t ON t."id" = a."ticketTypeId" AND t."tenantId" = a."tenantId"
       JOIN "TicketEvent" e ON e."id" = t."eventId" AND e."tenantId" = t."tenantId"
       JOIN "TicketSession" s ON s."id" = p_session AND s."tenantId" = p_tenant AND s."unitId" = p_unit AND s."eventId" = t."eventId"
       LEFT JOIN "TicketSession" own ON own."id" = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId"
      WHERE a."tenantId" = p_tenant AND a."ticketTypeId" = p_type
        AND a."status"::text <> 'VOID' AND o."status"::text IN ('PENDING', 'PAID')
        AND NOT EXISTS (SELECT 1 FROM "TicketHold" h WHERE h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."status" = 'ACTIVE')
        AND (own."id" = s."id" OR (own."id" IS NULL AND s."startsAt" = e."startAt"))),
    (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int
       FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h."lines") l
      WHERE h."tenantId" = p_tenant AND h."unitId" = p_unit AND h."sessionId" = p_session AND h."status" = 'ACTIVE'
        AND COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = p_type)
$ticket_v2_i1$;

-- ── backfill ขั้นเดียว (ใบ §2 · มติ 2.1) — ทุกคำสั่ง idempotent · ฐานว่าง = ไม่ทำอะไร · ข้อสอบดึงบล็อกนี้ไปรันซ้ำกับฟิกซ์เจอร์ ──
-- BEGIN ticket_v2_backfill
-- (1) รอบเริ่มต้นของทุกอีเวนต์ที่ยังไม่มีรอบ (รวม archived · ทุกสถานะ · ทุกหน่วย) · localDate = วันไทย · capacity NULL (OQ-K2)
INSERT INTO "TicketSession" ("id", "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", "status", "capacity", "sold", "held", "reserved", "version", "createdAt", "updatedAt")
SELECT 'tks_' || md5(e."id" || '|' || e."startAt"::text), e."tenantId", e."unitId", e."id", e."startAt", e."endAt",
       ((e."startAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date,
       CASE e."status"::text WHEN 'ENDED' THEN 'CLOSED' WHEN 'CANCELLED' THEN 'CANCELLED' ELSE 'OPEN' END,
       NULL, 0, 0, 0, 0, now(), now()
  FROM "TicketEvent" e
 WHERE NOT EXISTS (SELECT 1 FROM "TicketSession" s WHERE s."eventId" = e."id" AND s."tenantId" = e."tenantId")
ON CONFLICT DO NOTHING;

-- (2) ผูกออเดอร์/ตั๋วที่ยังไม่มีรอบ เข้ารอบเริ่มต้นของ eventId ของแถวนั้น (ไม่พบรอบเริ่มต้น ⇒ คง NULL = ส่วนต่าง)
UPDATE "TicketOrder" o SET "sessionId" = s."id"
  FROM "TicketEvent" e JOIN "TicketSession" s ON s."eventId" = e."id" AND s."tenantId" = e."tenantId" AND s."startsAt" = e."startAt"
 WHERE o."sessionId" IS NULL AND e."id" = o."eventId" AND e."tenantId" = o."tenantId";
UPDATE "TicketAdmission" a SET "sessionId" = s."id"
  FROM "TicketEvent" e JOIN "TicketSession" s ON s."eventId" = e."id" AND s."tenantId" = e."tenantId" AND s."startsAt" = e."startAt"
 WHERE a."sessionId" IS NULL AND e."id" = a."eventId" AND e."tenantId" = a."tenantId";

-- (3) แถวโควตา (type,"*"): รอบเริ่มต้น × ทุกประเภทของอีเวนต์ (รวม inactive) + รอบอื่นของอีเวนต์เดียวกันที่มีตั๋วของประเภทนั้น · quota = TicketType.quota (ไม่ทับแถวที่มีแล้ว)
INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
SELECT 'tkq_' || md5(s."id" || '|' || t."id"), t."tenantId", t."unitId", s."id", t."id", '*', t."quota", 0, 0, now(), now()
  FROM "TicketType" t
  JOIN "TicketEvent" e ON e."id" = t."eventId" AND e."tenantId" = t."tenantId"
  JOIN "TicketSession" s ON s."eventId" = e."id" AND s."tenantId" = e."tenantId" AND s."startsAt" = e."startAt"
ON CONFLICT DO NOTHING;
INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
SELECT DISTINCT 'tkq_' || md5(s."id" || '|' || t."id"), t."tenantId", t."unitId", s."id", t."id", '*', t."quota", 0, 0, now(), now()
  FROM "TicketAdmission" a
  JOIN "TicketType" t ON t."id" = a."ticketTypeId" AND t."tenantId" = a."tenantId"
  JOIN "TicketSession" s ON s."id" = a."sessionId" AND s."tenantId" = a."tenantId" AND s."eventId" = t."eventId"
ON CONFLICT DO NOTHING;

-- (4) นับใหม่ทั้งฐานด้วย I-1 (แถว (type,"*") ที่ประเภท/รอบยังอยู่) — เขียนเฉพาะแถวที่ตัวเลขต่าง
UPDATE "TicketChannelQuota" q SET "sold" = c."sold", "held" = c."held", "updatedAt" = now()
  FROM (SELECT q2."id", i."sold", i."held"
          FROM "TicketChannelQuota" q2
          JOIN "TicketType" t ON t."id" = q2."ticketTypeId" AND t."tenantId" = q2."tenantId"
          JOIN "TicketSession" s ON s."id" = q2."sessionId" AND s."tenantId" = q2."tenantId" AND s."eventId" = t."eventId"
          CROSS JOIN LATERAL ticket_v2_i1(s."tenantId", s."unitId", s."id", t."id") i
         WHERE q2."channel" = '*') c
 WHERE q."id" = c."id" AND (q."sold" <> c."sold" OR q."held" <> c."held");

-- (5) TicketSession.sold/held = Σ แถว (type,"*") ของรอบ (รอบที่อีเวนต์ยังอยู่)
UPDATE "TicketSession" s SET "sold" = c."sold", "held" = c."held", "updatedAt" = now()
  FROM (SELECT s2."id", COALESCE(sum(q."sold"), 0)::int AS "sold", COALESCE(sum(q."held"), 0)::int AS "held"
          FROM "TicketSession" s2
          JOIN "TicketEvent" e ON e."id" = s2."eventId" AND e."tenantId" = s2."tenantId"
          LEFT JOIN "TicketChannelQuota" q ON q."sessionId" = s2."id" AND q."tenantId" = s2."tenantId" AND q."channel" = '*' AND q."ticketTypeId" IS NOT NULL
         GROUP BY s2."id") c
 WHERE s."id" = c."id" AND (s."sold" <> c."sold" OR s."held" <> c."held");

-- (6) สำเนา TicketType.sold = Σ ทุกรอบของ (type,"*").(sold + held) (OQ-K1 · มติ 2.10)
UPDATE "TicketType" t SET "sold" = c."n", "updatedAt" = now()
  FROM (SELECT q."ticketTypeId" AS "id", q."tenantId", sum(q."sold" + q."held")::int AS "n"
          FROM "TicketChannelQuota" q
         WHERE q."channel" = '*' AND q."ticketTypeId" IS NOT NULL
         GROUP BY q."ticketTypeId", q."tenantId") c
 WHERE t."id" = c."id" AND t."tenantId" = c."tenantId" AND t."sold" <> c."n";
-- END ticket_v2_backfill

RESET lock_timeout;
