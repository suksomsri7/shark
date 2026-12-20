-- TAXOPT2: บัตรแลกบริการที่ขายตอนสมุดยังไม่จด VAT แล้วใช้หลังจด — ช่องการตัดสินของเจ้าของต่อใบ (additive · nullable · ไม่แก้ข้อมูลเดิม)
CREATE TYPE "GiftCardPreRegUseVat" AS ENUM ('CHARGE', 'NO_VAT');

ALTER TABLE "GiftCard" ADD COLUMN "preRegUseVat" "GiftCardPreRegUseVat";
ALTER TABLE "GiftCard" ADD COLUMN "preRegDecidedAt" TIMESTAMP(3);
ALTER TABLE "GiftCard" ADD COLUMN "preRegDecidedById" TEXT;
ALTER TABLE "GiftCard" ADD COLUMN "preRegDecisionReason" TEXT;
