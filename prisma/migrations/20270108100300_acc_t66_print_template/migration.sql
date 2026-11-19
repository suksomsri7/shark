-- ACC T6.6 (เลน 2): แม่แบบ/ภาษาใบพิมพ์ต่อเอกสาร (รูปแบบการแสดง ไม่ใช่เนื้อหาตามกฎหมาย) · additive · design note ledger/wo-notes/T6.6.md
ALTER TABLE "AccountDocument" ADD COLUMN "printTemplate" TEXT;
ALTER TABLE "AccountDocument" ADD COLUMN "printLanguage" TEXT;
