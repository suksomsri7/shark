-- TRIPS A1.5a4 (ledger/trips-briefs/A1.5.md "A1.5a4 — ใบสรุปปัจจุบัน" ข้อ 2) — แถวผลของรอบที่ร้านยกเลิกรับค่า AGENCY_SETTLED
-- (ร้านยกเลิกการจองเอเจนซี่ทาง cancelAgencyBooking ⇒ AGENCY_MONEY_HELD → AGENCY_SETTLED · ปิดกับเอเจนซี่แล้ว) · เพิ่มค่าอย่างเดียว
-- ตรวจก่อนลง: SELECT "choice", count(*) FROM "TripDepartureCancelOutcome" GROUP BY 1 — ค่านอก 5 ค่าเดิม (PENDING MOVED REFUND NO_MONEY AGENCY_MONEY_HELD) ต้อง = 0
-- ถอย (rollback / down · MINOR 12): ถอยได้เฉพาะเมื่อไม่มีแถว AGENCY_SETTLED (SELECT count(*) FROM "TripDepartureCancelOutcome" WHERE "choice" = 'AGENCY_SETTLED' = 0) แล้วใส่ CHECK 5 ค่าเดิมกลับ:
--   ALTER TABLE "TripDepartureCancelOutcome" DROP CONSTRAINT "TripDepartureCancelOutcome_choice_check";
--   ALTER TABLE "TripDepartureCancelOutcome" ADD CONSTRAINT "TripDepartureCancelOutcome_choice_check" CHECK ("choice" IN ('PENDING','MOVED','REFUND','NO_MONEY','AGENCY_MONEY_HELD'));
ALTER TABLE "TripDepartureCancelOutcome" DROP CONSTRAINT IF EXISTS "TripDepartureCancelOutcome_choice_check";
ALTER TABLE "TripDepartureCancelOutcome" ADD CONSTRAINT "TripDepartureCancelOutcome_choice_check"
  CHECK ("choice" IN ('PENDING','MOVED','REFUND','NO_MONEY','AGENCY_MONEY_HELD','AGENCY_SETTLED'));
