-- TRIPS A1.5a1 (ledger/trips-briefs/A1.5.md §2.1 · มติ §10 ข้อ 8) — สมุดเอเจนซี่: ช่องรับ/คืนเงิน + เหตุรายการมือ · เพิ่มอย่างเดียว
-- ตรวจก่อนลงตาม §2.2 (ฐาน QC เลน l4 = 0 ทุกบรรทัด · บัญชีไม่มีหัวสมุด 1 — ตัวเขียนสร้างหัวสมุดให้) · ตัวกัน agent_ledger_entry_guard เทียบทั้งแถว ⇒ คุมคอลัมน์ใหม่อัตโนมัติ
ALTER TABLE "AgentLedgerEntry" ADD COLUMN "tender" TEXT, ADD COLUMN "reference" TEXT, ADD COLUMN "receivedAt" TIMESTAMP(3), ADD COLUMN "reasonCode" TEXT;
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_tender_check"
  CHECK ("tender" IS NULL OR "tender" IN ('CASH', 'TRANSFER', 'PROMPTPAY', 'CHEQUE'));
-- PDPA (MINOR 10 · มติ §10 ข้อ 8 · §11 R-5): เลขอ้างอิงธนาคารเท่านั้น — ตัวอักษร/ตัวเลข/ขีด ไม่มีช่องว่าง มีตัวเลข ≥ 4 ตัว · ตัด [-._/ ] แล้วไม่ใช่รูปเบอร์มือถือไทย
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_reference_check"
  CHECK ("reference" IS NULL OR ("reference" ~ '^[A-Za-z0-9._/-]{4,40}$' AND "reference" ~ '([0-9].*){4}'
    AND regexp_replace("reference", '[-._/ ]', '', 'g') !~ '^0[689][0-9]{8}$'));
-- เหตุของรายการมือ = รหัสจากรายการ (ไม่ใช่ข้อความอิสระ) · reason (ข้อความ · CHECK เดิมบังคับกับ ADJUSTMENT) จำกัดยาว
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_reasonCode_check"
  CHECK ("reasonCode" IS NULL OR "reasonCode" IN ('RECEIPT_ERROR', 'AMOUNT_ERROR', 'GOODWILL', 'BANK_FEE', 'WHT_MANUAL', 'OTHER'));
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_reason_len_check" CHECK ("reason" IS NULL OR char_length("reason") <= 120);
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_money_in_check"
  CHECK ("kind" NOT IN ('PAYMENT', 'WALLET_TOPUP', 'REFUND_TO_AGENT') OR ("tender" IS NOT NULL AND "receivedAt" IS NOT NULL AND "unitId" IS NOT NULL));
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_manual_check"
  CHECK ("kind" NOT IN ('REFUND_TO_AGENT', 'ADJUSTMENT') OR ("approvalId" IS NOT NULL AND "reasonCode" IS NOT NULL));
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_cancel_check"
  CHECK ("kind" <> 'CANCELLATION' OR ("bookingId" IS NOT NULL AND "refEntryId" IS NOT NULL));
-- L11(ค): แถวคอมฯ/VAT/WHT ของการจองต้องมี bookingId
ALTER TABLE "AgentLedgerEntry" ADD CONSTRAINT "AgentLedgerEntry_bookingref_check"
  CHECK ("kind" NOT IN ('COMMISSION_NETTED', 'COMMISSION_VAT', 'WHT_GROSSUP') OR "bookingId" IS NOT NULL);
-- คิวเอกสารเงินรอออก (MINOR 14: มี unitId) — ดัชนี partial อยู่ใน SQL เท่านั้น (Prisma ประกาศ WHERE ไม่ได้ · แบบ AgentStatement_dueAt_open_idx)
CREATE INDEX "AgentLedgerEntry_docs_pending_idx" ON "AgentLedgerEntry"("tenantId", "unitId", "createdAt")
  WHERE "accountDocId" IS NULL AND "kind" IN ('PAYMENT', 'WALLET_TOPUP', 'REFUND_TO_AGENT');
