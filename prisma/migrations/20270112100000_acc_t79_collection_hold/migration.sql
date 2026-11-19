-- ACC T7.9 (Job C) พักการตามหนี้ต่อเอกสาร (additive · null = ตามปกติ) — แทนธรรมเนียมป้าย "โต้แย้ง"
ALTER TABLE "AccountDocument" ADD COLUMN "collectionHoldAt" TIMESTAMP(3);
ALTER TABLE "AccountDocument" ADD COLUMN "collectionHoldById" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "collectionHoldReason" TEXT;
