-- ACC T6.1 T6.3 T6.4 T6.9 (เลน 2 · T6b): ส่งเอกสาร/เตือนชำระ · statement + จับคู่ · พื้นที่นักบัญชี · ตลาดออนไลน์ — additive ทั้งหมด
-- design notes: ledger/wo-notes/T6.1.md T6.3.md T6.4.md T6.9.md

ALTER TABLE "AccountDocument" ADD COLUMN "disputedAt" TIMESTAMP(3);
ALTER TABLE "AccountDocument" ADD COLUMN "disputeNote" TEXT;
ALTER TABLE "AccountContact" ADD COLUMN "reminderOptOut" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AccountBankStatementLine" ADD COLUMN "suggestedConfidence" INTEGER;
ALTER TABLE "AccountBankStatementLine" ADD COLUMN "suggestedKind" TEXT;
ALTER TABLE "AccountBankStatementLine" ADD COLUMN "suggestedFinanceId" TEXT;
ALTER TABLE "AccountBankStatementLine" ADD COLUMN "suggestedDocumentId" TEXT;

CREATE TABLE "AccountDocSend" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "contactId" TEXT,
    "channel" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "ruleKey" TEXT,
    "language" TEXT NOT NULL DEFAULT 'TH',
    "recipient" TEXT,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "transport" TEXT,
    "providerId" TEXT,
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountDocSend_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccountDocSend_systemId_documentId_createdAt_idx" ON "AccountDocSend"("systemId", "documentId", "createdAt");
CREATE INDEX "AccountDocSend_systemId_purpose_createdAt_idx" ON "AccountDocSend"("systemId", "purpose", "createdAt");

CREATE TABLE "AccountBankContactAlias" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'LEARNED',
    "hits" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountBankContactAlias_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountBankContactAlias_systemId_alias_key" ON "AccountBankContactAlias"("systemId", "alias");
CREATE INDEX "AccountBankContactAlias_systemId_contactId_idx" ON "AccountBankContactAlias"("systemId", "contactId");

CREATE TABLE "AccountBankImportMapping" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "financeId" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountBankImportMapping_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountBankImportMapping_systemId_financeId_key" ON "AccountBankImportMapping"("systemId", "financeId");

CREATE TABLE "AccountReviewItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorId" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolveNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountReviewItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccountReviewItem_systemId_resolvedAt_createdAt_idx" ON "AccountReviewItem"("systemId", "resolvedAt", "createdAt");
CREATE INDEX "AccountReviewItem_systemId_targetType_targetId_idx" ON "AccountReviewItem"("systemId", "targetType", "targetId");

CREATE TABLE "AccountPeriodSignoff" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "note" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountPeriodSignoff_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccountPeriodSignoff_systemId_periodKey_idx" ON "AccountPeriodSignoff"("systemId", "periodKey");

CREATE TABLE "AccountAccountantInvite" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "staffInviteId" TEXT NOT NULL,
    "firmName" TEXT,
    "roleKey" TEXT NOT NULL,
    "membershipId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountAccountantInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountAccountantInvite_staffInviteId_key" ON "AccountAccountantInvite"("staffInviteId");
CREATE INDEX "AccountAccountantInvite_systemId_createdAt_idx" ON "AccountAccountantInvite"("systemId", "createdAt");

CREATE TABLE "AccountMarketplaceMapping" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "bankFinanceId" TEXT,
    "feeTaxInvoice" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountMarketplaceMapping_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountMarketplaceMapping_systemId_platform_key" ON "AccountMarketplaceMapping"("systemId", "platform");

CREATE TABLE "AccountMarketplaceImport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "dupCount" INTEGER NOT NULL DEFAULT 0,
    "totals" JSONB NOT NULL,
    "feeTaxInvoice" TEXT NOT NULL DEFAULT 'PENDING',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "entryIds" JSONB,
    "postDate" TIMESTAMP(3),
    "importedById" TEXT,
    "postedAt" TIMESTAMP(3),
    "postedById" TEXT,
    "voidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountMarketplaceImport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountMarketplaceImport_systemId_platform_fileHash_key" ON "AccountMarketplaceImport"("systemId", "platform", "fileHash");
CREATE INDEX "AccountMarketplaceImport_systemId_createdAt_idx" ON "AccountMarketplaceImport"("systemId", "createdAt");

CREATE TABLE "AccountMarketplaceRow" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderDate" TIMESTAMP(3),
    "saleSatang" INTEGER NOT NULL,
    "platformFeeSatang" INTEGER NOT NULL DEFAULT 0,
    "commissionSatang" INTEGER NOT NULL DEFAULT 0,
    "shippingSatang" INTEGER NOT NULL DEFAULT 0,
    "voucherPlatformSatang" INTEGER NOT NULL DEFAULT 0,
    "voucherSellerSatang" INTEGER NOT NULL DEFAULT 0,
    "payoutSatang" INTEGER NOT NULL,
    CONSTRAINT "AccountMarketplaceRow_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountMarketplaceRow_systemId_platform_orderId_key" ON "AccountMarketplaceRow"("systemId", "platform", "orderId");
CREATE INDEX "AccountMarketplaceRow_importId_seq_idx" ON "AccountMarketplaceRow"("importId", "seq");
ALTER TABLE "AccountMarketplaceRow" ADD CONSTRAINT "AccountMarketplaceRow_importId_fkey" FOREIGN KEY ("importId") REFERENCES "AccountMarketplaceImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
