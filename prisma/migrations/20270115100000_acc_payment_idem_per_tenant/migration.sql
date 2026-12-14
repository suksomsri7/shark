-- audit 1214 S-L6 — AccountDocumentPayment.idempotencyKey: unique ทั้งแพลตฟอร์ม → unique ต่อร้าน (tenantId, idempotencyKey)
--   เหตุ: ทุกจุดอ่านคีย์กรอง tenantId อยู่แล้ว แต่ unique เดิมข้ามร้าน ⇒ ร้านอื่นที่ใช้คีย์เดียวกันก่อน (เช่น คีย์ที่ client สร้าง/เดาได้)
--   ทำให้การบันทึกรับ/จ่ายของอีกร้านล้ม และบอกใบ้ได้ว่าคีย์นั้นมีอยู่จริงในระบบ
--   ไม่เปลี่ยนคอลัมน์/ข้อมูล · คีย์ใหม่กว้างกว่าเดิม (เพิ่ม tenantId นำหน้า) ⇒ ข้อมูลที่ผ่านคีย์เดิมผ่านคีย์ใหม่เสมอ (CREATE ไม่ล้ม)
--   สร้างตัวใหม่ก่อน แล้วจึงถอดตัวเดิม — Prisma รันไฟล์นี้ในธุรกรรมเดียว ⇒ ไม่มีช่วงที่ไม่มี unique
--   โค้ดไม่มีที่ใช้คีย์เดี่ยวใน where/upsert/ON CONFLICT (findFirst กรอง tenantId+systemId ทุกจุด)
CREATE UNIQUE INDEX IF NOT EXISTS "AccountDocumentPayment_tenantId_idempotencyKey_key" ON "AccountDocumentPayment"("tenantId", "idempotencyKey");
DROP INDEX IF EXISTS "AccountDocumentPayment_idempotencyKey_key";
