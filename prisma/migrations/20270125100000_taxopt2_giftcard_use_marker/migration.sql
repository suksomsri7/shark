-- TAXOPT2 REVIEW-FIX (N1/N5/S5): เครื่องหมายบนรายการ USE ของบัตรแลกบริการที่ขายก่อนจด VAT — การคิด VAT ที่ใช้จริงกับการใช้ครั้งนั้น ณ สมุดที่จด VAT
--   (CHARGE | NO_VAT · null = ไม่ใช่บัตรชนิดนี้ หรือใช้ตอนสมุดไม่จด VAT) · additive · nullable · ไม่มีค่าเริ่ม ⇒ metadata-only ไม่เขียนข้อมูลเดิม
ALTER TABLE "GiftCardTxn" ADD COLUMN "preRegUseVat" "GiftCardPreRegUseVat";
