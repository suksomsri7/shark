-- ถอย TRIPS L1.2 a1 liveaboard_l12 (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate) — ลำดับถอยทั้งสาย: ไฟล์นี้ก่อน → ../20270210010000_liveaboard_b/down.sql → ../20270210000000_liveaboard/down.sql
-- หลังถอย: ลบแถว migration_name '20270211000000_liveaboard_l12' ออกจากตารางประวัติ migration (ผู้คุมสั่งเท่านั้น)

-- กันถอย (มติผู้คุม รอบ 2 ข้อ 6 · แบบ liveaboard_b): มีเรือแล้ว ⇒ หยุด — DROP COLUMN ทิ้งรุ่นร่าง (revision) และคีย์กันซ้ำของการเผยแพร่
--   (คำขอเผยแพร่ซ้ำหลังถอยจะไม่รู้ว่าเคยสำเร็จ) · MN-13: เข้มกว่าจำเป็นแต่ตามแบบ L1.1 · ถามผู้คุมก่อน
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Vessel") THEN
    RAISE EXCEPTION 'ถอย liveaboard_l12 ไม่ได้: ตาราง Vessel มีแถว — หยุดถามผู้คุม';
  END IF;
END $$;

ALTER TABLE "VesselDeckPlanVersion" DROP COLUMN IF EXISTS "lastIdemHash",
DROP COLUMN IF EXISTS "lastIdemKey",
DROP COLUMN IF EXISTS "revision";
