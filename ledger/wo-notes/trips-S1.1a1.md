# wo-notes · TRIPS S1.1 รอบ a1 (ผู้สร้าง) — ทะเบียนผู้ให้บริการ · สินค้าภายนอก · ด่านกันขาย · สิทธิ์ 2 ตัว · migration เพิ่มอย่างเดียว

ใบ `ledger/trips-briefs/S1.1-current.md` · `S1.1.md` §2.1 §2.2 §2.4 §4 §5 · สัญญาข้อสอบ `ledger/wo-notes/trips-S1.1a1-oracle.md` (ทำตามทั้ง 8 OC ตามคำตัดสินผู้คุม) · ข้อสอบ `scripts/qc-trips-s1.1a1.mts` (72 ข้อ · ไม่แก้) · กิ่ง `wip/trips-s1.1` ฐาน 011661fbc · ระดับเต็ม

## สิ่งที่ทำ (ไฟล์ต่อหัวข้อ)
| หัวข้อ | ไฟล์ |
|---|---|
| migration `20270214000000_trips_s11_supplier` + down.sql (มือ): TripSupplier `contact jsonb?` `note text?` `vatRegistered boolean?` `sellerRole text NOT NULL DEFAULT 'SHOP_PRINCIPAL'` + `TripSupplier_sellerRole_check` · `TripProduct_supplier_check` (NOT VALID → VALIDATE ในไฟล์เดียว ⇒ จบ VALID) · ดัชนี `TripProduct_tenantId_supplierId_idx` | `prisma/migrations/20270214000000_trips_s11_supplier/` · `prisma/schema/supplier.prisma` · `prisma/schema/trips.prisma` (บรรทัด @@index) |
| ทะเบียน: list/get (view∨edit) · create/update(expectedUpdatedAt)/archive/restore (edit) · ไม่มีลบ · Party ชื่อ+ชนิดในธุรกรรมเดียว · audit `trips.supplier.*` ไม่มีช่องติดต่อ/หมายเหตุ (บอกแค่ `contactChanged`/`noteChanged`/`hasContact`) · P2002 (รวมยิงพร้อมกัน) ⇒ CODE_TAKEN · 40P01/40001 ซ้ำ 1 ครั้ง ⇒ BUSY · ไม่ import trips (productCount อ่าน TripProduct ตรงด้วย SQL ใส่ tenantId) | `src/lib/modules/supplier/{index,suppliers,suppliers-core}.ts` |
| สินค้าภายนอก: `createProduct` รับ SUPPLIER+supplierId (ผู้ให้บริการ FOR SHARE · ARCHIVED ⇒ SUPPLIER_ARCHIVED · ร้านอื่น ⇒ NOT_FOUND · คู่ผิด ⇒ INVALID_INPUT) · `setProductSupplier` (ผู้ให้บริการ FOR SHARE → สินค้า FOR UPDATE · ค่าเดิม ⇒ ok ไม่เขียน · BAD_STATE/PRODUCT_HAS_BOOKINGS/SUPPLIER_HAS_COSTS) · DTO `supplierId` `supplierName` · รายการสินค้า `sourceKind` `supplierId` + ตัวกรอง `source` | `trips/products.ts` · `trips/products-core.ts` · `trips/index.ts` (ส่งออก `setProductSupplier`) |
| ด่านกันขาย: `assertProductSellableInTx(tx, ref, opts?: {forSale?: true})` อ่าน `"sourceKind"` · forSale ∧ SUPPLIER ⇒ `SUPPLIER_NOT_WIRED` · ส่ง forSale เฉพาะ booking.ts:461 · capacity.ts:1006 · late-payment.ts:176 · publishProduct SUPPLIER ⇒ BAD_STATE (`// S1.2 ถอด`) | `trips/products.ts` · `trips/{booking,capacity,late-payment}.ts` (บรรทัดเดียวต่อไฟล์) |
| สิทธิ์ `trips.supplier.view` / `.edit` ในกลุ่ม trips | `core/permissions.ts` |
| ข้อความรหัสใหม่ th/en (`errors`) | `src/messages/{th,en}/trips.json` |
| ORACLE-EDIT ที่อนุมัติล่วงหน้า | `scripts/fitness.mts` (+`supplier→party`) · `scripts/qc-trips-a1.1.mts` (TripSupplier +4 คอลัมน์) — คอมเมนต์ `ORACLE-EDIT S1.1 a1` |

## เบี่ยงจากใบ / ตัดสินเอง
1. **`TripProductNotSellableError` มีพารามิเตอร์ชนิด `<C extends ProductSellableCode = ProductSellableCode>`** — เพิ่ม `SUPPLIER_NOT_WIRED` ใน `ProductSellableCode` (F-3 ตรึง) ทำให้ `departures.ts:275` (`failOf(e.code)` · ไฟล์ต้องห้าม) typecheck ไม่ผ่าน · พารามิเตอร์ชนิดทำให้ `instanceof` ไม่บีบ `e.code` ⇒ ไม่ต้องแตะ departures · ใช้งานจริงไม่มีผล (departures ไม่ส่ง forSale จึงไม่มีวันได้รหัสนี้) · **หนี้**: S1.2 ถอดรหัส หรือผู้คุมเพิ่มรหัสในชุดรหัสของ departures
2. `trips/index.ts` ไม่อยู่ในรายการไฟล์เจ้าของ แต่ต้องส่งออก `setProductSupplier` (ธง SPS ของข้อสอบ) — แก้ 2 บรรทัด
3. `SOURCE_NOT_SUPPORTED` คงในชุดรหัส/ข้อความ (t0.2 ตรึงว่ามีรหัส) แต่ `createProduct` ไม่คืนแล้ว
4. ผลของ list/get เพิ่ม `canEdit` (ให้จอ b1 ซ่อนปุ่ม) · get คืน `contact` เต็มให้ผู้มี view (ใบ §3: ทะเบียน/ช่องติดต่อ = supplier.view)
5. `code` ต้องเป็นตัวพิมพ์ใหญ่ตามรูป (ไม่แปลงให้) · ชื่อไม่บังคับไม่ซ้ำ (OC-3)
6. ข้อความ BAD_STATE ของ setProductSupplier เมื่อมีเรือ: "สินค้าที่ผูกเรือขายแบบนับที่นั่งของร้านเอง — ปลดเรือก่อนผูกผู้ให้บริการ"
7. คอมมิต "บริการ" รวมตัวด่าน `assertProductSellableInTx` + publish ไว้ด้วย (อยู่ใน products.ts ไฟล์เดียวกัน) · คอมมิต "ด่าน" = บรรทัดผู้เรียก 3 จุด

## ชุดเพื่อนบ้านที่แดงโดยสัญญาใบนี้ (ต้อง ORACLE-EDIT ผู้คุม · ไม่ได้แก้เอง)
- **qc-trips-t0.2 I-11** (83/84): ตรึง `createProduct {sourceKind SUPPLIER}` ไม่มี supplierId ⇒ `SOURCE_NOT_SUPPORTED` · ใบนี้ (P-2) ตรึง ⇒ `INVALID_INPUT` — ขัดกันโดยตรง
- **qc-trips-t1.7** (51/111): (ก) ฟิกซ์เจอร์ `mkProd("PS", …, {source: "SUPPLIER"})` (`qc-trips-t1.7.mts:680` · :672) ใส่ SUPPLIER ไม่มี supplierId ⇒ ชน `TripProduct_supplier_check` (CHECK VALID ที่ใบ/M-3 บังคับ) ⇒ ตั้งร้านล้ม ข้อที่พึ่งฟิกซ์เจอร์แดงต่อกัน (54 บรรทัดอ้าง CHECK · AC-* แดงเพราะรอบ DEP.AC ไม่ถูกสร้าง — อนุมาน) · แก้: ฟิกซ์เจอร์ใส่แถว TripSupplier + supplierId · (ข) **R-20** `LEVEL_SNAP` ตรึงชุดคีย์ต่อระดับ — `src/lib/staff/levels.ts:128–130` ใส่ `trips.supplier.view` ใน VIEW และ `.edit` ใน USE เอง (คีย์ read/write ของโมดูล) ⇒ ผู้คุมตัดสิน: รับเข้า snapshot หรือให้เป็นคีย์อ่อนไหว (แบบ trips.cost.*)

## หนี้ / ส่งต่อ
- S1.2: ถอด `SUPPLIER_NOT_WIRED` (products.ts ด่าน + publishProduct `// S1.2 ถอด`) · ใช้ `contact`/`defaultChannel`
- a2: `supplier/costs*.ts` · ต้นทุน (ใบนี้ไม่มีตัวเลขต้นทุนใน DTO/VM ใด)
- `updateSupplier` เปลี่ยน `name` ไม่อัปเดตชื่อ Party (Party ชื่อเดิม · S1.3 ผูกบัญชี)
- `listSuppliers` เพดาน 500 แถว (ไม่มีแบ่งหน้า)

## ผลตรวจ (รันจริง · หลังการแก้โค้ดครั้งสุดท้าย)
- `qc-trips-s1.1a1` **72/72** · NOTBUILT 0 · SKIP 0 · ร้านชั่วคราวเหลือ 0
- typecheck เต็ม (`pnpm typecheck` ผ่าน iso 14G) **0** · typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว) 0
- `qc-trips-a1.1` 125/125 (หลัง ORACLE-EDIT) · `qc-trips-t1.6` 125/125 · `qc-trips-l1.3b-svc` 54/54 · `qc-trips-a2.2a` 89/89 · `pnpm fitness` 73/73 (pre-commit ทุกคอมมิตเขียว)
- `qc-trips-t0.2` 83/84 (I-11) · `qc-trips-t1.7` 51/111 — ดูหัวข้อ "ชุดเพื่อนบ้านที่แดง" ด้านบน
- `migrate deploy` + `generate` บนฐาน QC เลน (ep-red-cake) · `migrate diff` ฐาน→schema ฝั่ง Trip* เหลือแค่ DROP `TripSupplierCost_dims_key` (NND เดิม · ไม่รับ) · ตรวจก่อน: แถว TripProduct เดิม 6 แถว OWN+NULL ทั้งหมด

## mutant (ใส่ → รันชุดเต็ม → คืนด้วย git checkout · ต้นไม้สะอาดหลังรัน)
| ตัว | แก้ | ชุดแดง |
|---|---|---|
| MU-1 | ถอด forSale ที่ booking.ts lockProductsInTx | G-4 G-8 F-4 (G-2/G-3/G-6 ยังเขียวเพราะทางถือของ holdTrips/bookTripsNow ผ่าน capacity productGateInTx ที่ยังส่ง forSale — ด่านสองชั้น) |
| MU-4 | ส่ง forSale ที่ departures.ts:272 | G-10 F-4 |
| MU-5 | ถอดด่าน SUPPLIER ใน publishProduct | G-12 |
| MU-6 | lockSupplierShared ไม่ตรวจ ARCHIVED | P-3 P-9 A-3 X-1 |
| MU-9 | คำสั่งเขียนทะเบียนตรวจสิทธิ์ view | S-2 A-3 |
| MU-14 | archive/restore ไม่ FOR UPDATE | **รอด (72/72)** — ข้อสังเกตต่อข้อสอบ: UPDATE ของ archive เองต้องรอล็อกแถวที่ตัวขวางถือ FOR SHARE อยู่แล้ว X-2 จึงแยกไม่ออก (ตัวกลายพันธุ์เทียบเท่าในผล เพราะ updateMany มี `status = เดิม`) · โค้ดจริงมี FOR UPDATE |
