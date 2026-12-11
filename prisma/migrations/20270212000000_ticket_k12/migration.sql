-- TRIPS K1.2 a1 — migration ticket_k12: กลุ่มช่องทาง 4 กลุ่ม (ticket_v2_qgroup) · สูตรแถวช่องทาง I-1c (ticket_v2_i1c) · นับแถวช่องทางใหม่ · 3 คอลัมน์ของ a3
-- ใบ ledger/trips-briefs/K1.2-current.md §2 · ผลตรวจ M-2 · เพิ่มอย่างเดียว · ไม่มี CHECK/FK/enum ใหม่ · รันซ้ำได้ทั้งไฟล์ · ถอย: down.sql (รันมือ)
SET lock_timeout = '5s';

-- ── คอลัมน์ (ใช้จริงใน a3 · ค่าคงที่ = แก้ metadata) ──
ALTER TABLE "TicketEvent" ADD COLUMN IF NOT EXISTS "saleMode" TEXT NOT NULL DEFAULT 'SESSION';
ALTER TABLE "TicketType" ADD COLUMN IF NOT EXISTS "validDays" INTEGER,
ADD COLUMN IF NOT EXISTS "maxEntries" INTEGER NOT NULL DEFAULT 1;

-- ── กลุ่มช่องทางของแถวโควตา (คู่กับ quotaChannelOf ใน ticket/quota.ts — เปลี่ยนต้องเปลี่ยนคู่กัน) ──
-- ค่า SELL_CHANNELS (core/sellable.ts) + STAFF/ONLINE (TicketOrder.channel เดิม) · อื่น ⇒ NULL
CREATE OR REPLACE FUNCTION ticket_v2_qgroup(ch text) RETURNS text
LANGUAGE sql IMMUTABLE AS $ticket_v2_qgroup$
  SELECT CASE
    WHEN ch IN ('WEB', 'LIFF', 'EMBED', 'CHAT_AI', 'API', 'ONLINE') THEN 'WEB'
    WHEN ch IN ('COUNTER', 'POS', 'STAFF') THEN 'COUNTER'
    WHEN ch IN ('AGENT_PORTAL', 'AGENT_LINK', 'AGENT_API') THEN 'AGENT_PORTAL'
    WHEN ch IN ('OTA', 'IMPORT') THEN 'OTA'
  END
$ticket_v2_qgroup$;

-- ── สูตร I-1c: แถวช่องทาง (type|ทุกประเภท, กลุ่ม, รอบ) — ที่เดียวของสูตร (setChannelQuota · บล็อกนับใหม่) ──
-- sold = ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID ที่ไม่ผูก hold ACTIVE · นับเข้ารอบตามเงื่อนไข I-1 (ticket_v2_i1) · (p_type NULL = ทุกประเภท)
--        กลุ่มของออเดอร์ = กลุ่มของช่องทาง hold ที่ผูก (ทุกสถานะ) ไม่งั้นช่องทางเดิม (ONLINE ⇒ WEB · อื่น ⇒ COUNTER)
-- held = Σ qty บรรทัดของ TicketHold ACTIVE ของรอบนี้ที่กลุ่มของ hold = p_group (และตรงประเภทถ้าระบุ)
CREATE OR REPLACE FUNCTION ticket_v2_i1c(p_tenant text, p_unit text, p_session text, p_type text, p_group text)
RETURNS TABLE ("sold" integer, "held" integer)
LANGUAGE sql STABLE AS $ticket_v2_i1c$
  SELECT
    (SELECT count(*)::int
       FROM "TicketAdmission" a
       JOIN "TicketOrder" o ON o."id" = a."orderId" AND o."tenantId" = a."tenantId"
       JOIN "TicketType" t ON t."id" = a."ticketTypeId" AND t."tenantId" = a."tenantId"
       JOIN "TicketEvent" e ON e."id" = t."eventId" AND e."tenantId" = t."tenantId"
       JOIN "TicketSession" s ON s."id" = p_session AND s."tenantId" = p_tenant AND s."unitId" = p_unit AND s."eventId" = t."eventId"
       LEFT JOIN "TicketSession" own ON own."id" = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId"
       LEFT JOIN "TicketHold" oh ON oh."id" = o."holdId" AND oh."tenantId" = o."tenantId"
      WHERE a."tenantId" = p_tenant AND (p_type IS NULL OR a."ticketTypeId" = p_type)
        AND a."status"::text <> 'VOID' AND o."status"::text IN ('PENDING', 'PAID')
        AND (oh."id" IS NULL OR oh."status" <> 'ACTIVE')
        AND (own."id" = s."id" OR (own."id" IS NULL AND s."startsAt" = e."startAt"))
        AND (CASE WHEN oh."id" IS NOT NULL THEN ticket_v2_qgroup(oh."channel") WHEN o."channel" = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END) = p_group),
    (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int
       FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h."lines") l
      WHERE h."tenantId" = p_tenant AND h."unitId" = p_unit AND h."sessionId" = p_session AND h."status" = 'ACTIVE'
        AND ticket_v2_qgroup(h."channel") = p_group
        AND (p_type IS NULL OR COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = p_type))
$ticket_v2_i1c$;

-- ── นับแถวช่องทางใหม่ (M-2 · idempotent · ฐานจริงว่าง = ไม่ทำอะไร · ข้อสอบดึงบล็อกนี้ไปรันกับฟิกซ์เจอร์) ──
-- BEGIN ticket_k12_recount
-- (1) แถวที่ตั้งชื่อเป็นช่องทางดิบ (ไม่ใช่ "*" หรือ 4 กลุ่ม) — หลัง a1 ไม่มีเส้นใดแตะ
DELETE FROM "TicketChannelQuota" WHERE "channel" NOT IN ('*', 'WEB', 'COUNTER', 'AGENT_PORTAL', 'OTA');
-- (2) แถวกลุ่ม = I-1c (เขียนเฉพาะแถวที่ตัวเลขต่าง)
UPDATE "TicketChannelQuota" q SET "sold" = c."sold", "held" = c."held", "updatedAt" = now()
  FROM (SELECT q2."id", i."sold", i."held"
          FROM "TicketChannelQuota" q2
          CROSS JOIN LATERAL ticket_v2_i1c(q2."tenantId", q2."unitId", q2."sessionId", q2."ticketTypeId", q2."channel") i
         WHERE q2."channel" <> '*') c
 WHERE q."id" = c."id" AND (q."sold", q."held") IS DISTINCT FROM (c."sold", c."held");
-- END ticket_k12_recount

RESET lock_timeout;
