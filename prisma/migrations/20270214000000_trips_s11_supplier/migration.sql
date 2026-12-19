-- TRIPS S1.1 a1 — migration trips_s11_supplier: ทะเบียนผู้ให้บริการ + คู่ sourceKind↔supplierId ของสินค้า (ใบ ledger/trips-briefs/S1.1-current.md §1 · S1.1.md §5)
-- เพิ่มอย่างเดียว · ไม่มีตารางใหม่ · ไม่มี FK · ไม่แตะ TripSupplierRequest/TripSupplierPayable · ไม่แตะดัชนี NND เดิม (TripSupplierCost_dims_key · TripDeparture/TripPrice/TripLinkStat)
-- CHECK คู่สินค้า: NOT VALID ก่อน (ไม่ล็อกยาวตอนเพิ่ม) แล้ว VALIDATE ในไฟล์เดียวกัน ⇒ จบเป็น VALID (ตรวจฐานเลน 19 ธ.ค.: แถวเดิมทุกแถว OWN + supplierId NULL)
-- ถอย: down.sql (รันมือ · ถอยโค้ด a1 ก่อน)
SET lock_timeout = '5s';

-- TripSupplier: ช่องติดต่อ (ข้อมูลบุคคลถ้า TH_PERSON) · หมายเหตุ · จด VAT · ร้านขายในฐานะ (⚖️ Q4 ค่าเริ่ม SHOP_PRINCIPAL)
ALTER TABLE "TripSupplier" ADD COLUMN "contact" JSONB;
ALTER TABLE "TripSupplier" ADD COLUMN "note" TEXT;
ALTER TABLE "TripSupplier" ADD COLUMN "vatRegistered" BOOLEAN;
ALTER TABLE "TripSupplier" ADD COLUMN "sellerRole" TEXT NOT NULL DEFAULT 'SHOP_PRINCIPAL';
ALTER TABLE "TripSupplier" ADD CONSTRAINT "TripSupplier_sellerRole_check" CHECK ("sellerRole" IN ('SHOP_PRINCIPAL','SHOP_AGENT'));

-- TripProduct: คู่ sourceKind ↔ supplierId
ALTER TABLE "TripProduct" ADD CONSTRAINT "TripProduct_supplier_check"
  CHECK (("sourceKind" = 'OWN' AND "supplierId" IS NULL) OR ("sourceKind" = 'SUPPLIER' AND "supplierId" IS NOT NULL)) NOT VALID;
ALTER TABLE "TripProduct" VALIDATE CONSTRAINT "TripProduct_supplier_check";

-- productCount ของทะเบียน (Prisma @@index([tenantId, supplierId]))
CREATE INDEX "TripProduct_tenantId_supplierId_idx" ON "TripProduct"("tenantId", "supplierId");

RESET lock_timeout;
