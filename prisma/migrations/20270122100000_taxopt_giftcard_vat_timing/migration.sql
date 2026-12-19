-- TAXOPT F1: จุดเกิดภาษีขายของบัตรกำนัลต่อชนิดบัตร (additive · ค่าเริ่ม MONEY_VALUE = พฤติกรรมเดิมของบัตร/ร้านทุกใบ · ไม่แก้ข้อมูลเดิม)
CREATE TYPE "GiftCardVatTiming" AS ENUM ('MONEY_VALUE', 'SPECIFIED_SERVICE');

ALTER TABLE "GiftCardSettings" ADD COLUMN "vatTiming" "GiftCardVatTiming" NOT NULL DEFAULT 'MONEY_VALUE';
ALTER TABLE "GiftCard" ADD COLUMN "vatTiming" "GiftCardVatTiming" NOT NULL DEFAULT 'MONEY_VALUE';
ALTER TABLE "GiftCard" ADD COLUMN "saleVatSatang" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "GiftCardTxn" ADD COLUMN "vatSatang" INTEGER NOT NULL DEFAULT 0;
