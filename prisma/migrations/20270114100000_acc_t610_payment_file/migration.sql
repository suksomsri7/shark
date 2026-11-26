-- ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — additive ล้วน (คอลัมน์ nullable 4 ตัว + 2 ตาราง) · ไม่มีอะไรส่งไปธนาคาร
ALTER TABLE "AccountContact" ADD COLUMN IF NOT EXISTS "payBankCode" TEXT;
ALTER TABLE "AccountContact" ADD COLUMN IF NOT EXISTS "payBankName" TEXT;
ALTER TABLE "AccountContact" ADD COLUMN IF NOT EXISTS "payAccountNo" TEXT;
ALTER TABLE "AccountContact" ADD COLUMN IF NOT EXISTS "payAccountName" TEXT;

CREATE TABLE "AccountPaymentFile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "template" JSONB NOT NULL,
    "payDate" TIMESTAMP(3) NOT NULL,
    "groupDocId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PREPARED',
    "itemCount" INTEGER NOT NULL,
    "totalSatang" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentSha256" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    "sentNote" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,
    CONSTRAINT "AccountPaymentFile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccountPaymentFileItem" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "documentId" TEXT NOT NULL,
    "docNo" TEXT,
    "contactId" TEXT NOT NULL,
    "payeeName" TEXT NOT NULL,
    "bankCode" TEXT,
    "bankName" TEXT,
    "accountNo" TEXT NOT NULL,
    "grossSatang" INTEGER NOT NULL,
    "whtSatang" INTEGER NOT NULL,
    "amountSatang" INTEGER NOT NULL,
    CONSTRAINT "AccountPaymentFileItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccountPaymentFile_systemId_batchNo_key" ON "AccountPaymentFile"("systemId", "batchNo");
CREATE INDEX "AccountPaymentFile_systemId_createdAt_idx" ON "AccountPaymentFile"("systemId", "createdAt");
CREATE INDEX "AccountPaymentFileItem_systemId_documentId_idx" ON "AccountPaymentFileItem"("systemId", "documentId");
CREATE INDEX "AccountPaymentFileItem_fileId_seq_idx" ON "AccountPaymentFileItem"("fileId", "seq");
ALTER TABLE "AccountPaymentFileItem" ADD CONSTRAINT "AccountPaymentFileItem_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "AccountPaymentFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
