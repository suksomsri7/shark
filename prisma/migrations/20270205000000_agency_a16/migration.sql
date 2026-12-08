-- TRIPS A1.6a1 (ledger/trips-briefs/A1.6.md §5 + มติผู้คุม รอบ 1 R4 R7 R9 · รอบ 2) — ใบแจ้งยอดรายงวดเอเจนซี่ · เพิ่มอย่างเดียว · ไม่ backfill (R7 · ไม่มีคำสั่งแก้ข้อมูล)
-- ตรวจก่อนลง (ผู้คุมรัน ฐาน QC ทุกเลน + ฐานหลัก + prod · จดลง ledger/wo-notes/trips-A1.6a1.md):
--   SELECT count(*) FROM "AgentStatement";                                                                       -- คาด 0
--   SELECT count(*) FROM "AgentLedgerEntry" WHERE "statementId" IS NOT NULL OR "settlesStatementId" IS NOT NULL;  -- คาด 0
--   SELECT count(*) FROM "AgentCommission" WHERE "clawbackSatang" > 0;                                            -- ฐานหลัก/prod ต้อง 0 (ไม่ใช่ 0 ⇒ หยุด · R7) · ฐาน QC เลน = seed ใหม่
--   SELECT count(*) FROM "AgentAccount" WHERE "code" !~ '^[A-Z0-9][A-Z0-9-]{0,15}$';                             -- คาด 0 (เลข ST ใช้ code ตรงตัว · ไม่ใช่ 0 ⇒ ถามผู้คุม)
--   SELECT "agentAccountId", count(*) FROM "AgentStatement" WHERE "status" <> 'VOID' AND "prevStatementId" IS NULL GROUP BY 1 HAVING count(*) > 1;  -- คาด 0 แถว (หลังลง)
-- ถอย (rollback / down): ห้ามลบแถว _prisma_migrations · ถอย = migration ตามหลัง — ไม่เสียข้อมูลเมื่อยังไม่มีใบ ISSUED และยังไม่มีการยกเลิกที่จด clawbackWhtSatang จริง
--   (มีแล้ว ⇒ ห้ามถอยคอลัมน์ clawbackWhtSatang: 50 ทวิสุทธิคิดย้อนไม่ได้):
--   DROP INDEX "AgentLedgerEntry_unbilled_idx"; DROP INDEX "AgentStatement_prev_key";
--   ALTER TABLE "AgentStatement" DROP CONSTRAINT "AgentStatement_prev_check", DROP CONSTRAINT "AgentStatement_issued_check", DROP CONSTRAINT "AgentStatement_voided_check";
--   ALTER TABLE "AgentCommission" DROP CONSTRAINT "AgentCommission_clawbackWht_check";
--   ALTER TABLE "AgentStatement" DROP COLUMN "prevStatementId"; ALTER TABLE "AgentCommission" DROP COLUMN "clawbackWhtSatang";

-- 1. ภาษีหัก ณ ที่จ่ายที่กลับรายการตอนยกเลิก (R4 · ฐาน = whtSatang ของคอมฯ ไม่ขึ้นกับ gross-up) — ADD COLUMN NOT NULL DEFAULT 0 (metadata) · แถวเดิม = 0 ผ่าน CHECK
ALTER TABLE "AgentCommission" ADD COLUMN "clawbackWhtSatang" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_clawbackWht_check"
  CHECK ("clawbackWhtSatang" >= 0 AND "clawbackWhtSatang" <= COALESCE("whtSatang", 0));

-- 2. โซ่ใบเส้นเดียว (ยอดสะสม · opening = total ของใบก่อน) — ใบแรกได้ใบเดียว · ใบหนึ่งมีใบถัดไปไม่ VOID ได้ใบเดียว
ALTER TABLE "AgentStatement" ADD COLUMN "prevStatementId" TEXT;
ALTER TABLE "AgentStatement" ADD CONSTRAINT "AgentStatement_prev_check" CHECK ("prevStatementId" IS NULL OR "prevStatementId" <> "id");
CREATE UNIQUE INDEX "AgentStatement_prev_key" ON "AgentStatement"("agentAccountId", COALESCE("prevStatementId", '')) WHERE "status" <> 'VOID';

-- 3. สถานะคู่เวลา (R9 · m-7): DRAFT ไม่มี issuedAt · ISSUED/PARTIAL/PAID มี issuedAt · VOID ⇔ voidedAt (VOID ของร่างไม่มี issuedAt ได้)
ALTER TABLE "AgentStatement" ADD CONSTRAINT "AgentStatement_issued_check"
  CHECK (("status" = 'DRAFT' AND "issuedAt" IS NULL) OR ("status" IN ('ISSUED', 'PARTIAL', 'PAID') AND "issuedAt" IS NOT NULL) OR "status" = 'VOID');
ALTER TABLE "AgentStatement" ADD CONSTRAINT "AgentStatement_voided_check" CHECK (("status" = 'VOID') = ("voidedAt" IS NOT NULL));

-- 4. แถวที่ยังไม่ออกใบ (สร้างใบ · ยอดเรียกเก็บ R1′)
CREATE INDEX "AgentLedgerEntry_unbilled_idx" ON "AgentLedgerEntry"("agentAccountId", "createdAt") WHERE "statementId" IS NULL;
