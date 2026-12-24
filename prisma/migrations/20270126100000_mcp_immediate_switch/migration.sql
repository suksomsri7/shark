-- native B2c: "let the connected AI act at once" switch, second level (per connection). Additive only: every column is nullable, nothing is rewritten.
-- First level (per shop system) reuses "AiSystemAccess"."level" = 'AUTO', which older code already reads as DRAFT.
ALTER TABLE "McpOAuthGrant" ADD COLUMN "immediateAt" TIMESTAMP(3);

-- Which connection an immediately executed proposal came from (written by B2d; null = a person confirmed it, or still pending).
ALTER TABLE "AiProposal" ADD COLUMN "autoGrantId" TEXT,
ADD COLUMN "autoClientName" TEXT;

CREATE INDEX "AiProposal_tenantId_autoGrantId_executedAt_idx" ON "AiProposal"("tenantId", "autoGrantId", "executedAt");
