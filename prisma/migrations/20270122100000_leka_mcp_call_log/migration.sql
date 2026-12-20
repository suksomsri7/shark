-- Leka MCP phase 1: บันทึกการเรียกเครื่องมือผ่าน MCP (additive · ตารางใหม่ว่าง · ไม่แตะตารางเดิม)
CREATE TABLE "McpCallLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "keyName" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "write" BOOLEAN NOT NULL DEFAULT false,
    "ok" BOOLEAN NOT NULL,
    "errorCode" TEXT,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "proposalId" TEXT,
    "caseId" TEXT,
    "signature" TEXT,
    "userAgent" TEXT,
    "clientName" TEXT,
    "clientVersion" TEXT,
    "intent" TEXT,
    "argsJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpCallLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "McpCallLog_tenantId_createdAt_idx" ON "McpCallLog"("tenantId", "createdAt");
CREATE INDEX "McpCallLog_tenantId_tool_ok_idx" ON "McpCallLog"("tenantId", "tool", "ok");
CREATE INDEX "McpCallLog_signature_createdAt_idx" ON "McpCallLog"("signature", "createdAt");
