-- ACC merge lane 1 × lane 2 (T6.1 × T7.9): "ลูกค้าโต้แย้งยอด" (disputedAt/disputeNote · migration 20270111000100) กับ
-- "พักการตามหนี้" (collectionHold* · migration 20270112100000) เป็นเรื่องเดียวกัน ⇒ เก็บธงเดียว = collectionHold*
-- 1) คัดลอกใบที่ทำเครื่องหมายโต้แย้งไว้ (และยังไม่ได้พัก) เข้าช่องพักการตามหนี้ · ผู้ตั้ง = null (ระบบย้ายข้อมูล) · เหตุผลเดิม หรือข้อความแทน
-- 2) ลบสองคอลัมน์ของเลน 2
-- ปลอดภัยทั้ง DB ใหม่ / DB เลน 1 / DB เลน 2 และรันซ้ำได้ (เช็กคอลัมน์ก่อนทุกขั้น)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'AccountDocument' AND column_name = 'disputedAt') THEN
    UPDATE "AccountDocument"
       SET "collectionHoldAt" = "disputedAt",
           "collectionHoldReason" = LEFT(COALESCE(NULLIF(BTRIM("disputeNote"), ''), 'ลูกค้าโต้แย้งยอด (ย้ายจากเครื่องหมายโต้แย้งเดิม)'), 300)
     WHERE "disputedAt" IS NOT NULL AND "collectionHoldAt" IS NULL;
  END IF;
END $$;
ALTER TABLE "AccountDocument" DROP COLUMN IF EXISTS "disputedAt";
ALTER TABLE "AccountDocument" DROP COLUMN IF EXISTS "disputeNote";
