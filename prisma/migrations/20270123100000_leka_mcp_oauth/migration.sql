-- Leka MCP phase 2: OAuth 2.1 ให้คนเชื่อมผู้ช่วยภายนอก (additive · ตารางใหม่ว่าง 4 ตาราง · McpCallLog เพิ่มคอลัมน์ nullable + apiKeyId เลิกบังคับ)
--   ไม่แตะข้อมูลเดิม · โค้ดที่ไม่รู้จักตาราง/คอลัมน์ใหม่ทำงานได้เหมือนเดิม (แถวเดิมทุกแถวมี apiKeyId อยู่แล้ว)

-- AlterTable
ALTER TABLE "McpCallLog" ALTER COLUMN "apiKeyId" DROP NOT NULL;
ALTER TABLE "McpCallLog" ADD COLUMN "oauthGrantId" TEXT;
ALTER TABLE "McpCallLog" ADD COLUMN "oauthClientId" TEXT;
ALTER TABLE "McpCallLog" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE INDEX "McpCallLog_oauthGrantId_createdAt_idx" ON "McpCallLog"("oauthGrantId", "createdAt");

-- CreateTable
CREATE TABLE "McpOAuthClient" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "redirectUris" JSONB NOT NULL,
    "metadataJson" JSONB,
    "registeredIp" TEXT,
    "fetchedAt" TIMESTAMP(3),
    "cacheUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    CONSTRAINT "McpOAuthClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpOAuthCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "grantId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpOAuthCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpOAuthGrant" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "redirectHost" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "conversationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "revokeReason" TEXT,
    CONSTRAINT "McpOAuthGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpOAuthToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpOAuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "McpOAuthClient_clientId_key" ON "McpOAuthClient"("clientId");
CREATE INDEX "McpOAuthClient_kind_createdAt_idx" ON "McpOAuthClient"("kind", "createdAt");
CREATE INDEX "McpOAuthClient_registeredIp_createdAt_idx" ON "McpOAuthClient"("registeredIp", "createdAt");
CREATE UNIQUE INDEX "McpOAuthCode_codeHash_key" ON "McpOAuthCode"("codeHash");
CREATE INDEX "McpOAuthCode_expiresAt_idx" ON "McpOAuthCode"("expiresAt");
CREATE INDEX "McpOAuthGrant_tenantId_userId_idx" ON "McpOAuthGrant"("tenantId", "userId");
CREATE INDEX "McpOAuthGrant_tenantId_revokedAt_idx" ON "McpOAuthGrant"("tenantId", "revokedAt");
CREATE UNIQUE INDEX "McpOAuthToken_tokenHash_key" ON "McpOAuthToken"("tokenHash");
CREATE INDEX "McpOAuthToken_grantId_idx" ON "McpOAuthToken"("grantId");
CREATE INDEX "McpOAuthToken_expiresAt_idx" ON "McpOAuthToken"("expiresAt");
