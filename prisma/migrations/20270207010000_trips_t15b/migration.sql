-- TRIPS T1.5 รอบแก้ a1 (มติผู้คุม รอบ 5 · MG-14 · MN-11 ข) — เพิ่มอย่างเดียว
--   tender 'NONE' (ไม่มีวิธีจ่าย) ใช้ได้กับแถวรับรู้รายได้ (REVENUE_RECOGNISED) เท่านั้น — กันแถวรับเงิน/คืนเงิน/RETAINED ที่ไม่มีวิธีจ่าย
-- ตรวจก่อนลง (คาด 0): SELECT count(*) FROM "TripMoneyEvent" WHERE "tender" = 'NONE' AND "kind" <> 'REVENUE_RECOGNISED';
-- ถอย: down.sql ข้างไฟล์นี้ (ไม่รันอัตโนมัติ)
ALTER TABLE "TripMoneyEvent" ADD CONSTRAINT "TripMoneyEvent_tender_none_check" CHECK ("tender" <> 'NONE' OR "kind" = 'REVENUE_RECOGNISED');
