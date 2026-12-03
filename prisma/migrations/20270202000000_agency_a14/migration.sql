-- TRIPS A1.4a1 (ledger/trips-briefs/A1.4.md §2.1) — เพิ่มอย่างเดียว · ไม่มีคอลัมน์ใหม่ · ตรวจก่อนลงตาม §2.2 (ต้องได้ 0 ทุกบรรทัด)
-- TripHold: โควตาต้องมีที่มา (I7)
ALTER TABLE "TripHold" ADD CONSTRAINT "TripHold_allot_check" CHECK (("qtyAllot" = 0) = ("allotmentId" IS NULL));
ALTER TABLE "TripHold" ADD CONSTRAINT "TripHold_agent_check"
  CHECK (("allotmentId" IS NULL AND "purpose" NOT IN ('AGENT_HOLD','AGENT_REQUEST')) OR "agentAccountId" IS NOT NULL);
-- AgentAllotment: โควตาทริปต้องมีวันคืน (I11)
ALTER TABLE "AgentAllotment" ADD CONSTRAINT "AgentAllotment_releaseAt_trip_check" CHECK ("productKind" <> 'TRIP' OR "releaseAt" IS NOT NULL);
-- คำขอหนึ่งใบต่อ hold (ซ้อนกับ AgentRequest_holdId_idx เดิม — ไม่เสียหาย ลบตัวเดิมได้ภายหลัง)
CREATE UNIQUE INDEX "AgentRequest_holdId_key" ON "AgentRequest"("holdId") WHERE "holdId" IS NOT NULL;
-- หา hold ของโควตา / ปล่อยทั้งรอบ · หยุดขายรายเอเจนซี่
CREATE INDEX "TripHold_allotmentId_active_idx" ON "TripHold"("allotmentId") WHERE "status" = 'ACTIVE' AND "allotmentId" IS NOT NULL;
CREATE INDEX "AgentStopSell_agent_open_idx" ON "AgentStopSell"("tenantId", "agentAccountId") WHERE "liftedAt" IS NULL;
