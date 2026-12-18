-- TRIPS L1.4 a2 — migration liveaboard_l14a2: เพศของเตียงแชร์ + ประเภทคนของเตียงเสริมบน TripUnit (ใบ ledger/trips-briefs/L1.4-current.md §4.1 · มติผู้คุมรอบ 5 OQ-A1)
-- เพิ่มอย่างเดียว · ไม่มีตารางใหม่ · ไม่มี FK/ดัชนีใหม่ · CHECK สองตัว: ค่า M/F/X · มีค่าได้เฉพาะแถว HELD/SOLD (ล้างพร้อมสถานะในคำสั่งปล่อย/คืนเดิม)
-- ถอย: down.sql (รันมือ · ถอยโค้ด a2 ก่อน)
SET lock_timeout = '5s';
ALTER TABLE "TripUnit" ADD COLUMN "shareSex" TEXT;   -- M | F | X · NULL = ไม่เก็บ/ล้างแล้ว
ALTER TABLE "TripUnit" ADD COLUMN "paxTypeId" TEXT;  -- id หลวมไป TripPaxType (ไม่มี FK แบบ trips.prisma:5) · ประเภทคนของเตียงเสริม
ALTER TABLE "TripUnit" ADD CONSTRAINT "TripUnit_shareSex_check" CHECK ("shareSex" IS NULL OR "shareSex" IN ('M','F','X'));
ALTER TABLE "TripUnit" ADD CONSTRAINT "TripUnit_share_state_check" CHECK (("shareSex" IS NULL AND "paxTypeId" IS NULL) OR "status" IN ('HELD','SOLD'));
RESET lock_timeout;
