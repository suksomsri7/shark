-- Lekha AI v2 (W01 per-shop state, W06 task history + consent).
-- Additive only: three new tables with their own indexes; no existing table, column, type or row is touched. No foreign keys to existing tables.
CREATE TABLE "LekhaAiShop" (
    "tenantId" TEXT NOT NULL,
    "allowedAt" TIMESTAMP(3),
    "allowedBy" TEXT,
    "openedAt" TIMESTAMP(3),
    "openedBy" TEXT,
    "termsVersion" TEXT,
    "pausedAt" TIMESTAMP(3),
    "pausedBy" TEXT,
    "pauseReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiShop_pkey" PRIMARY KEY ("tenantId")
);

CREATE TABLE "LekhaAiConsent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT false,
    "termsVersion" TEXT NOT NULL,
    "byUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LekhaAiTask" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientMessageId" TEXT,
    "roomId" TEXT,
    "messageId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'TYPE',
    "jobId" TEXT,
    "screen" JSONB,
    "focus" JSONB NOT NULL DEFAULT '[]',
    "appVersion" TEXT,
    "platform" TEXT,
    "fileCount" INTEGER NOT NULL DEFAULT 0,
    "commandText" TEXT,
    "answerText" TEXT,
    "askOptions" JSONB,
    "wipedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "step" TEXT,
    "tools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "systems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resultKind" TEXT,
    "reason" TEXT,
    "money" BOOLEAN NOT NULL DEFAULT false,
    "proposalIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "caseId" TEXT,
    "decision" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),
    "tier" TEXT,
    "model" TEXT,
    "escalateReason" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "cacheRead" INTEGER NOT NULL DEFAULT 0,
    "cacheWrite" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "trainingConsent" BOOLEAN NOT NULL DEFAULT false,
    "consentVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LekhaAiConsent_tenantId_kind_createdAt_idx" ON "LekhaAiConsent"("tenantId", "kind", "createdAt");
CREATE UNIQUE INDEX "LekhaAiTask_tenantId_userId_clientMessageId_key" ON "LekhaAiTask"("tenantId", "userId", "clientMessageId");
CREATE INDEX "LekhaAiTask_tenantId_userId_createdAt_idx" ON "LekhaAiTask"("tenantId", "userId", "createdAt");
CREATE INDEX "LekhaAiTask_tenantId_createdAt_idx" ON "LekhaAiTask"("tenantId", "createdAt");
CREATE INDEX "LekhaAiTask_wipedAt_createdAt_idx" ON "LekhaAiTask"("wipedAt", "createdAt");
