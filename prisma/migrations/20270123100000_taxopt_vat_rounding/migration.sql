-- TAXOPT F2: วิธีปัด VAT ต่อสมุด + สำเนาบนเอกสาร (additive · ค่าเริ่ม LINE = พฤติกรรมเดิม · เอกสารเดิม null = LINE · ไม่แก้ข้อมูลเดิม)
CREATE TYPE "AccountVatRounding" AS ENUM ('LINE', 'DOCUMENT');

ALTER TABLE "AccountSettings" ADD COLUMN "vatRounding" "AccountVatRounding" NOT NULL DEFAULT 'LINE';
ALTER TABLE "AccountDocument" ADD COLUMN "vatRounding" "AccountVatRounding";
