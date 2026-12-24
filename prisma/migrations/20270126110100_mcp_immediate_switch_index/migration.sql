-- native B2c: alone in its file so the table locks of the column migration are released before the index is built.
CREATE INDEX IF NOT EXISTS "AiProposal_tenantId_autoGrantId_executedAt_idx" ON "AiProposal"("tenantId", "autoGrantId", "executedAt");
