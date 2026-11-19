-- ACC T7.3 ตรวจสมุด: ข้อค้นพบที่คนปิดพร้อมเหตุผล (additive)
CREATE TABLE "AccountAuditDismissal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "findingKey" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "dismissedById" TEXT,
    "actorType" TEXT NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reopenedAt" TIMESTAMP(3),
    "reopenedById" TEXT,
    CONSTRAINT "AccountAuditDismissal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountAuditDismissal_systemId_checkId_findingKey_key" ON "AccountAuditDismissal"("systemId", "checkId", "findingKey");
CREATE INDEX "AccountAuditDismissal_tenantId_systemId_idx" ON "AccountAuditDismissal"("tenantId", "systemId");
