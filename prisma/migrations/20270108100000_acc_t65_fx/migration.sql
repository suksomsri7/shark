-- ACC T6.5 (เลน 2): สกุลเงินต่างประเทศบนเอกสาร — additive ล้วน (คอลัมน์ว่างได้) · design note ledger/wo-notes/T6.5.md
-- ยอดเดิม (subTotal vatAmount grandTotal amount …) = บาทเสมอ · คอลัมน์ fc* = สกุลเงินของเอกสาร (หน่วยย่อย ×100)
ALTER TABLE "AccountDocument" ADD COLUMN "currency" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "fxRate" DECIMAL(18,6);
ALTER TABLE "AccountDocument" ADD COLUMN "fxRateDate" TIMESTAMP(3);
ALTER TABLE "AccountDocument" ADD COLUMN "fxRateSource" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "fxRateBank" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "fcSubTotal" INTEGER;
ALTER TABLE "AccountDocument" ADD COLUMN "fcDiscountAmount" INTEGER;
ALTER TABLE "AccountDocument" ADD COLUMN "fcVatAmount" INTEGER;
ALTER TABLE "AccountDocument" ADD COLUMN "fcGrandTotal" INTEGER;
ALTER TABLE "AccountDocumentLine" ADD COLUMN "fcUnitPrice" INTEGER;
ALTER TABLE "AccountDocumentLine" ADD COLUMN "fcDiscount" INTEGER;
ALTER TABLE "AccountDocumentLine" ADD COLUMN "fcAmount" INTEGER;
-- รับ/จ่ายชำระสกุลต่างประเทศ: กำไร(+)/ขาดทุน(−) จากอัตราแลกเปลี่ยนที่เกิดขึ้นจริง (สตางค์ · 0 = ไม่มี)
ALTER TABLE "AccountDocumentPayment" ADD COLUMN "fcAmount" INTEGER;
ALTER TABLE "AccountDocumentPayment" ADD COLUMN "fxRate" DECIMAL(18,6);
ALTER TABLE "AccountDocumentPayment" ADD COLUMN "fxRateDate" TIMESTAMP(3);
ALTER TABLE "AccountDocumentPayment" ADD COLUMN "fxGainLoss" INTEGER NOT NULL DEFAULT 0;
