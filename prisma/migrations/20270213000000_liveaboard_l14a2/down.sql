-- ถอย TRIPS L1.4 a2 liveaboard_l14a2 (รันมือเท่านั้น · ถอยโค้ด a2 ก่อน — a1b ไม่อ่านสองคอลัมน์นี้) + ถอยแถว UNION ของเตียงที่มีเพศใน jobs.ts (runPdpaPurge)
-- หลังถอย: prisma migrate resolve --rolled-back 20270213000000_liveaboard_l14a2 (ผู้คุมสั่งเท่านั้น)
SET lock_timeout = '5s';
ALTER TABLE "TripUnit" DROP CONSTRAINT "TripUnit_share_state_check", DROP CONSTRAINT "TripUnit_shareSex_check", DROP COLUMN "paxTypeId", DROP COLUMN "shareSex";
RESET lock_timeout;
