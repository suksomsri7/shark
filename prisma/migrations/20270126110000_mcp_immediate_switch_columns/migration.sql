-- native B2c: "let the connected AI act at once" switch, second level (per connection). Additive only: every column is nullable, nothing is rewritten.
-- First level (per shop system) reuses "AiSystemAccess"."level" = 'AUTO', which older code already reads as DRAFT.
-- IF NOT EXISTS: the QC branch wo-native-qc already has these from 20270126100000_mcp_immediate_switch (never released; split into two files).
ALTER TABLE "McpOAuthGrant" ADD COLUMN IF NOT EXISTS "immediateAt" TIMESTAMP(3);

-- Which connection an immediately executed proposal came from (written by B2d; null = a person confirmed it, or still pending).
ALTER TABLE "AiProposal" ADD COLUMN IF NOT EXISTS "autoGrantId" TEXT,
ADD COLUMN IF NOT EXISTS "autoClientName" TEXT;
