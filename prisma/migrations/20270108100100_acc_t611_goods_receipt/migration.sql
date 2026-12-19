-- ACC T6.11 (เลน 2): ใบรับสินค้า (GR) — ชนิดเอกสารใหม่ + บรรทัดต้นทาง · additive · design note ledger/wo-notes/T6.11.md
ALTER TYPE "AccountDocType" ADD VALUE IF NOT EXISTS 'GOODS_RECEIPT';
ALTER TABLE "AccountDocumentLine" ADD COLUMN "sourceLineId" TEXT;
CREATE INDEX "AccountDocumentLine_sourceLineId_idx" ON "AccountDocumentLine"("sourceLineId");
