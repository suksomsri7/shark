# S1.1a1 — สมมุติฐานสัญญาที่ข้อสอบรอบ 0 ตรึง (`scripts/qc-trips-s1.1a1.mts`)

> ผู้เขียนข้อสอบรอบ 0 · 19 ธ.ค. 2569 · ฐาน `wip/trips-s1.1` · ใบ `trips-briefs/S1.1-current.md` + OQ281 · ผู้สร้างทำตามนี้ — แย้งได้ที่ไฟล์นี้ (ผู้คุมตัดสิน · ORACLE-EDIT)
> รอบ 0 บนโค้ดปัจจุบัน: PC 7/7 เขียว · ข้อสัญญาใหม่ 61 ข้อ NOTBUILT · FAIL 0 · ร้านชั่วคราวล้างหมด · ~95 วินาที

## 1. ธง "สร้างแล้ว" (ก่อนธงจริง ข้อของชิ้นนั้น = NOTBUILT เสมอ)
MIG = คอลัมน์ `TripSupplier.sellerRole` · SUP = `@/lib/modules/supplier` ส่งออก `createSupplier` · SPS = `@/lib/modules/trips` ส่งออก `setProductSupplier` · GATE = `trips/products.ts` มีสตริง `SUPPLIER_NOT_WIRED`

## 2. facade `@/lib/modules/supplier` (ctx = `{tenantId, actorUserId}` · ผลแบนแบบ products.ts `{ok:true, …}` | `{ok:false, code, message}` ไม่ throw)
| ฟังก์ชัน | อินพุต | ผลสำเร็จ |
|---|---|---|
| `createSupplier` | `{unitId, name, payeeType, code?, contact?, defaultChannel?, paymentTerms?, vatRegistered?, sellerRole?, note?}` (strict · ไม่มี `status`) | `{ok, id}` |
| `updateSupplier` | `{unitId, supplierId, expectedUpdatedAt: ISO, …ช่องที่แก้}` | `{ok, id}` |
| `archiveSupplier` / `restoreSupplier` | `{unitId, supplierId}` | `{ok, id, status}` · archive ซ้ำ = ok ไม่เขียน/ไม่ audit |
| `getSupplier` | `{unitId, supplierId}` | `{ok, supplier: {id, name, code, status, payeeType, sellerRole, vatRegistered, hasContact, updatedAt (ISO), productCount, …}, canEdit}` |
| `listSuppliers` | `{unitId, q?, status?}` | `{ok, items: [{id, name, code, status, productCount, hasContact, …}], canEdit, truncated}` |
- ORACLE-EDIT S1.1 a1 r1 (มติผู้คุม 19 ธ.ค. · ผู้ตรวจโค้ดอิสระ MAJOR): `contact` · `paymentTerms` · `note` คืนเฉพาะเมื่อ `canEdit` (มี `trips.supplier.edit` / OWNER / MANAGER) · ผู้มีแค่ view ไม่มีสามคีย์นี้ (ได้ธง `hasContact`) — R-13 · audit ไม่เก็บ `paymentTerms.note` (ธง `termsNoteChanged`) — A-2 · `listSuppliers` เพดาน 500 ⇒ `truncated`
- ไม่มี `deleteSupplier`/`removeSupplier` · `productCount` = TripProduct ที่ผูก ทุกหน่วยของร้าน
- รหัส: `INVALID_INPUT` (ไม่ใช่ VALIDATION · แบบ products.ts) · `CODE_TAKEN` (code ซ้ำในร้าน · ต้องแปลง P2002 รวมกรณียิงพร้อมกัน) · `STATE_CONFLICT` (expectedUpdatedAt ไม่ตรง) · `FORBIDDEN` · `NOT_FOUND` (ไม่ใช่สมาชิกร้าน · หน่วยไม่อยู่ในสิทธิ์ · id ร้านอื่น)
- ชื่อซ้ำ **ไม่บังคับ** (R-6 · OC-3) · Party = `findOrCreate(tenantId, {name, kind})` ชื่อ + kind เท่านั้น (TH_PERSON ⇒ PERSON อื่น COMPANY) · Party.phone/email/taxId = null
- สิทธิ์: list/get = `trips.supplier.view` ∨ `.edit` · เขียน = `.edit` · OWNER/MANAGER ของหน่วยผ่าน · MANAGER หน่วยอื่น ⇒ NOT_FOUND
- audit: `trips.supplier.create|update|archive|restore` targetType `TripSupplier` · ไม่มีเบอร์/อีเมล/lineId/person ทั้ง before/after · คำสั่งล้มไม่เขียน audit

## 3. สินค้าภายนอก (facade trips)
- `createProduct` รับ `sourceKind` + `supplierId` · SUPPLIER ไม่มี supplierId / OWN มี supplierId ⇒ `INVALID_INPUT` · ผู้ให้บริการ ARCHIVED ⇒ `SUPPLIER_ARCHIVED` · ร้านอื่น/ปลอม ⇒ `NOT_FOUND` · audit `trips.product.create`
- `setProductSupplier(ctx, {unitId, productId, sourceKind, supplierId|null})` ⇒ `{ok, …}` · สิทธิ์ `trips.product.edit` · รหัส: `BAD_STATE` (ไม่ใช่ DRAFT · มี vesselId) · `PRODUCT_HAS_BOOKINGS` (TripBooking ใดก็ได้ของสินค้า รวม EXPIRED) · `SUPPLIER_HAS_COSTS` (มีแถว TripSupplierCost ของ supplierId เดิม+สินค้านี้ — ทั้งเปลี่ยนและปลด) · `SUPPLIER_ARCHIVED` · `NOT_FOUND` · อินพุตไม่คู่ ⇒ `INVALID_INPUT` · ค่าเดิม ⇒ ok ไม่แตะ updatedAt/ไม่ audit · audit `trips.product.setSupplier` targetType `TripProduct`
- ล็อก: TripSupplier **FOR SHARE** แล้วอ่านสถานะซ้ำหลังได้ล็อก (X-1) · archiveSupplier ใช้ **FOR UPDATE** (X-2) · ยิงพร้อมกันบนสินค้าเดียวไม่มี 40P01 (X-4)
- `getProduct` → `product.supplierId` + `product.supplierName` (OWN ⇒ supplierId null/ไม่มี)

## 4. ด่านกันขาย (G · F-3 F-4)
- `assertProductSellableInTx(tx, ref, { forSale: true })` อ่าน `"sourceKind"` · SUPPLIER ⇒ throw `TripProductNotSellableError("SUPPLIER_NOT_WIRED")` (อยู่ใน `ProductSellableCode`)
- ผู้เรียก (ไล่ 19 ธ.ค.): **ขาย** `booking.ts:461` · `capacity.ts:1006` · `late-payment.ts:176` ⇒ ส่ง `forSale` บนบรรทัดเรียก · **ไม่ขาย** `departures.ts:272` · `prices.ts:270` · `prices.ts:400` ⇒ ห้ามส่ง (F-4 ตรวจบรรทัดต่อบรรทัด · PC-7 ตรึงรายการไฟล์)
- ผลที่ตรึง: STAFF holdTrips/bookTripsNow/confirmTrips/placeHold ⇒ `SLOT_CLOSED` · PUBLIC holdTrips ⇒ `NOT_FOUND` · placeAgentHold ⇒ `NOT_FOUND|SLOT_CLOSED` · confirmAgentBooking ⇒ ok:false (ไม่ใช่ PRICE_CHANGED) · acceptLatePayment/quoteLatePayment ⇒ `REFUND` เหตุ `NOT_SELLABLE` · ไม่มีแถว hold/การจอง/ตัวนับขยับ
- `publishProduct` SUPPLIER ⇒ `BAD_STATE` · quoteTrips **ไม่กัน** (OC-5) · createDeparture/setPrice บนสินค้าผู้ให้บริการต้องยังได้ (G-10 G-11)

## 5. migration (M)
`TripSupplier.contact jsonb?` `note text?` `vatRegistered boolean?` `sellerRole text NOT NULL DEFAULT 'SHOP_PRINCIPAL'` + `TripSupplier_sellerRole_check` · `TripProduct_supplier_check` **VALID** (ไม่ใช้ NOT VALID) · ดัชนี `TripProduct(tenantId, supplierId)` · ของเดิมคงอยู่ (dims_key NND · CHECK เดิม · Request 18 / Payable 14 คอลัมน์)

## 6. ORACLE-EDIT ที่ผู้สร้างลงเอง (อนุมัติล่วงหน้า · F-2 ตรวจ)
`scripts/fitness.mts` ALLOWED_EDGES + `"supplier→party"` · `scripts/qc-trips-a1.1.mts:161` `TripSupplier.cols` + `contact:j? note:t? vatRegistered:b? sellerRole:t` (ชนิดตามตัวแยกของไฟล์นั้น)

## 7. OC (ใบไม่ชัด · ผู้เขียนข้อสอบเลือก)
- OC-1 ผลแบน `{ok, id}` แทน `{ok, value}` — ตามแบบ products.ts (ผู้คุมเปลี่ยนได้ทีเดียวทั้งชุด)
- OC-2 รหัสข้อมูลผิด = `INVALID_INPUT` (ใบใช้คำนี้ · ทาง SellResult ใช้ VALIDATION แต่ทะเบียนไม่ใช่ทางขาย)
- OC-3 ชื่อซ้ำได้ · กันซ้ำเฉพาะ code
- OC-4 archive/restore ซ้ำ = ok ไม่เขียน
- OC-5 quote ไม่ถูกกัน (ใบ §2.4 กันที่ถือ/ยืนยัน) — ถ้าผู้คุมต้องการกัน quote ด้วย แก้ G-1
- OC-6 ด่านเอเจนซี่ G-8 ใช้ hold ตรงฐาน (แบบ a2.2a) · G-4 G-9 ใช้การพลิกสินค้าเป็น SUPPLIER ตรงฐานหลังถือ/หลังหมดเวลา (จำลองข้อมูลที่ไม่ควรเกิดหลัง a1 แต่พิสูจน์ด่านที่ยืนยัน/ถือซ้ำ)
