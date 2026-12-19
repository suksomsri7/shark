-- audit 1214 FIN (B2 5c): ใบลดหนี้ที่รับของเอกสารซื้อสินทรัพย์ปรับทะเบียนสินทรัพย์ (additive · nullable · ตารางใหม่ว่าง)
ALTER TABLE "AccountFixedAsset" ADD COLUMN "originalCost" INTEGER;

CREATE TABLE "AccountFixedAssetAdjustment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "costBefore" INTEGER NOT NULL,
    "statusBefore" "AccountAssetStatus" NOT NULL,
    "reversedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountFixedAssetAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccountFixedAssetAdjustment_documentId_key" ON "AccountFixedAssetAdjustment"("documentId");
CREATE INDEX "AccountFixedAssetAdjustment_systemId_assetId_idx" ON "AccountFixedAssetAdjustment"("systemId", "assetId");
