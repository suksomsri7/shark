-- native member r15d: a campaign being sent is held through its own columns (nullable only, no default, no backfill, no index).
ALTER TABLE "MktCampaign" ADD COLUMN "sendClaimedAt" TIMESTAMP(3);
ALTER TABLE "MktCampaign" ADD COLUMN "sendClaimId" TEXT;
ALTER TABLE "MktCampaign" ADD COLUMN "sendClaimBy" TEXT;
ALTER TABLE "MktCampaign" ADD COLUMN "sendStartedAt" TIMESTAMP(3);
