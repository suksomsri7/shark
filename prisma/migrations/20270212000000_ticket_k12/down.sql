-- ถอย TRIPS K1.2 a1 ticket_k12 (รันมือเท่านั้น) — DROP เฉพาะของ migration นี้ (ฟังก์ชัน 2 · คอลัมน์ 3) · การนับใหม่ของแถวช่องทางไม่ถอย (ตัวเลข = ความจริง)
-- หลังถอย: prisma migrate resolve --rolled-back 20270212000000_ticket_k12 (ผู้คุมสั่งเท่านั้น)
SET lock_timeout = '5s';
DROP FUNCTION IF EXISTS ticket_v2_i1c(text, text, text, text, text);
DROP FUNCTION IF EXISTS ticket_v2_qgroup(text);
ALTER TABLE "TicketEvent" DROP COLUMN IF EXISTS "saleMode";
ALTER TABLE "TicketType" DROP COLUMN IF EXISTS "validDays",
DROP COLUMN IF EXISTS "maxEntries";
RESET lock_timeout;
