-- ACC T6.7 (เลน 2): สายอนุมัติหลายขั้น (append-only) + มิติโครงการ/ศูนย์ต้นทุน · additive · design note ledger/wo-notes/T6.7.md
ALTER TABLE "AccountDocument" ADD COLUMN "projectCode" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "costCentreCode" TEXT;
ALTER TABLE "AccountDocumentLine" ADD COLUMN "projectCode" TEXT;
ALTER TABLE "AccountDocumentLine" ADD COLUMN "costCentreCode" TEXT;
ALTER TABLE "AccountJournalLine" ADD COLUMN "projectCode" TEXT;
ALTER TABLE "AccountJournalLine" ADD COLUMN "costCentreCode" TEXT;
CREATE INDEX "AccountJournalLine_systemId_projectCode_idx" ON "AccountJournalLine"("systemId", "projectCode");
CREATE INDEX "AccountJournalLine_systemId_costCentreCode_idx" ON "AccountJournalLine"("systemId", "costCentreCode");

CREATE TABLE "AccountDocApproval" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "totalSteps" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "amountSatang" INTEGER NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountDocApproval_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccountDocApproval_documentId_createdAt_idx" ON "AccountDocApproval"("documentId", "createdAt");
CREATE INDEX "AccountDocApproval_systemId_action_idx" ON "AccountDocApproval"("systemId", "action");
ALTER TABLE "AccountDocApproval" ADD CONSTRAINT "AccountDocApproval_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "AccountDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ด่านสมุดรายวัน (T4.4): มิติของบรรทัดที่ลงแล้วห้ามแก้ (ใส่ได้ตอนสร้างบรรทัดเท่านั้น) — แทนฟังก์ชันเดิมของ 20270105100000 โดยเพิ่มสองคอลัมน์
CREATE OR REPLACE FUNCTION public.account_journal_line_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF public.account_ledger_bypass(OLD."tenantId") THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' THEN
    PERFORM public.account_ledger_reject(format('LEDGER_GUARD: ลบบรรทัดสมุดรายวันไม่ได้ (%s)', OLD.id), TG_TABLE_NAME, TG_OP, OLD.id, NULL);
    RETURN OLD;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW."tenantId" IS DISTINCT FROM OLD."tenantId" OR NEW."systemId" IS DISTINCT FROM OLD."systemId"
     OR NEW."entryId" IS DISTINCT FROM OLD."entryId" OR NEW."accountId" IS DISTINCT FROM OLD."accountId"
     OR NEW.debit IS DISTINCT FROM OLD.debit OR NEW.credit IS DISTINCT FROM OLD.credit OR NEW.note IS DISTINCT FROM OLD.note
     OR NEW."projectCode" IS DISTINCT FROM OLD."projectCode" OR NEW."costCentreCode" IS DISTINCT FROM OLD."costCentreCode" THEN
    PERFORM public.account_ledger_reject(format('LEDGER_GUARD: แก้จำนวนเงิน/บัญชีของบรรทัดสมุดรายวันที่ลงแล้วไม่ได้ (%s)', OLD.id), TG_TABLE_NAME, TG_OP, OLD.id,
      public.account_ledger_changed_cols(to_jsonb(OLD), to_jsonb(NEW)));
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;
