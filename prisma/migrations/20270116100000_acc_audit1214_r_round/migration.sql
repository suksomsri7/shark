-- audit 1214 รอบแก้ R (ต่อจาก 20270115100000_acc_payment_idem_per_tenant — ไฟล์นั้นห้ามแก้ เพราะ deploy แล้ว)
-- R5 — idempotencyKey ของ AccountEtaxSubmission และ AccountBadDebtRecovery: unique ทั้งแพลตฟอร์ม → unique ต่อร้าน (tenantId, idempotencyKey)
--   เหตุ: เหมือน S-L6 — ร้านอื่นที่ใช้คีย์เดียวกันก่อนทำให้การส่ง e-Tax / บันทึกหนี้สูญได้คืนของอีกร้านล้ม และบอกใบ้ว่าคีย์นั้นมีอยู่
--   ทุกจุดอ่านคีย์ผ่าน tenantDb (กรองร้าน+สมุดเอง) · ไม่มี upsert/ON CONFLICT ด้วยคีย์เดี่ยว · คีย์ใหม่กว้างกว่าเดิม ⇒ ข้อมูลที่ผ่านคีย์เดิมผ่านคีย์ใหม่เสมอ
--   สร้างตัวใหม่ก่อนแล้วจึงถอดตัวเดิม (ไฟล์นี้รันในธุรกรรมเดียว) ⇒ ไม่มีช่วงที่ไม่มี unique · ดัชนีไม่ CONCURRENT ⇒ รันช่วงเงียบ (ตารางเล็ก)
CREATE UNIQUE INDEX IF NOT EXISTS "AccountEtaxSubmission_tenantId_idempotencyKey_key" ON "AccountEtaxSubmission"("tenantId", "idempotencyKey");
DROP INDEX IF EXISTS "AccountEtaxSubmission_idempotencyKey_key";
CREATE UNIQUE INDEX IF NOT EXISTS "AccountBadDebtRecovery_tenantId_idempotencyKey_key" ON "AccountBadDebtRecovery"("tenantId", "idempotencyKey");
DROP INDEX IF EXISTS "AccountBadDebtRecovery_idempotencyKey_key";

-- R6 — ผู้เปิด "ออกอัตโนมัติ" ของกฎเอกสารประจำ (cron ตรวจสิทธิ์ออกเอกสารของคนนี้ทุกรอบ) · คอลัมน์ว่างได้ ไม่มีค่าเริ่ม ⇒ ไม่เขียนแถวเดิม
ALTER TABLE "AccountRecurringRule" ADD COLUMN IF NOT EXISTS "autoApproveById" TEXT;
