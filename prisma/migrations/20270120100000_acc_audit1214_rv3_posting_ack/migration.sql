-- audit 1214 RV3 (M2): รับทราบรายการลงบัญชีที่ล้มถาวร (additive · nullable)
ALTER TABLE "OutboxEvent" ADD COLUMN "ackAt" TIMESTAMP(3);
ALTER TABLE "OutboxEvent" ADD COLUMN "ackById" TEXT;
ALTER TABLE "OutboxEvent" ADD COLUMN "ackReason" TEXT;
