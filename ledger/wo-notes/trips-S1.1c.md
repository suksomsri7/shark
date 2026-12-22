# wo-notes · TRIPS S1.1 รอบ c — รอบแก้หลังนักล่าท้ายใบ

ใบงาน = มติผู้คุม `/root/trips-runs/reviews-S1.1-hunt.md` (22 ธ.ค. 2569) · กิ่ง `wip/trips-s1.1c` ฐาน 190b8382a · ไม่มี migration · ข้อสอบ `scripts/qc-trips-s1.1c.mts` (เขียนก่อนแก้: แดง 17 ข้อบนฐาน · ตัวควบคุม G-2 G-3 Q-4 เขียวตั้งแต่ฐาน)

## สิ่งที่ทำ
| ข้อ | ผล | ไฟล์ |
|---|---|---|
| M1.1 | `updateProduct` เปลี่ยนสกุลขณะมี `TripSupplierCost` ของสินค้า (ผู้ให้บริการใดก็ได้) ⇒ `CURRENCY_LOCKED` ใต้ล็อกแถวสินค้า · ข้อความครอบ "มีราคาทุนตั้งไว้" · ป้าย "ล็อกแล้ว" ของตัวแก้สินค้าใช้เงื่อนไขเดียวกัน | trips/products.ts · trips/screens.ts |
| M1.2 | จอส่ง `currency: base.currency` ทุกแถว + ระดับคำขอ · บริการเทียบกับสกุลสินค้าในธุรกรรม (ครอบชุดว่าง) ⇒ `CURRENCY_MISMATCH` · จอขึ้นกล่อง "สกุลเงินเปลี่ยนไปแล้ว" + ปุ่มโหลดใหม่ ปิดปุ่มบันทึก | supplier/costs{,-core}.ts · actions/trips-suppliers.ts · SupplierProductPanel.tsx |
| m1 | `planBookings` ⇒ MUST_FIX `SUPPLIER_NOT_WIRED` ตั้งแต่ขั้นตรวจ · ตอนยืนยัน (สินค้าถูกเปลี่ยนหลังตรวจ) ใช้ข้อความเดียวกันแทน "รอบปิดรับ" | trips/import.ts |
| m2 | `details.reason = SUPPLIER_NOT_WIRED` + messageTh เฉพาะ actor STAFF (ตะกร้า · placeHold/moveSold · รายการรอ) · สาธารณะ/เอเจนซี่/งานระบบรูปเดิม · จอการจองแปลเป็นข้อความไทย/อังกฤษ | trips/{booking,capacity}.ts · BookingParts.tsx |
| m3 | เพิ่มโควตา / เปิดแม่แบบของสินค้าผู้ให้บริการ ⇒ `BAD_STATE` เหตุ `SUPPLIER_NOT_WIRED` · งานสร้างจากแม่แบบข้าม · `setProductSupplier` → SUPPLIER ขณะมีโควตาค้าง ⇒ `PRODUCT_HAS_BOOKINGS` + ข้อความโควตา · ฝั่งเอเจนซี่ล็อกแถวสินค้า FOR SHARE ก่อนล็อกรอบ ⇒ ยิงพร้อมกันไม่หลุด | agency/allotment{,-core}.ts · trips/products.ts |
| m4 | ปีของช่วงวันเดินทาง > ปีปัจจุบัน + 10 ⇒ `COST_YEAR_RANGE` ชี้แถว "ใช้ปี ค.ศ." · ค่าคงที่เดียว `SUPPLIER_COST_LIMITS.yearsAhead` (จอรับ `travelYearMax` จากบริการ) | supplier/costs{,-core}.ts · SupplierProductPanel.tsx |
| m5 | ป้าย "ของผู้ให้บริการ · ยังขายไม่ได้" ในรายการสินค้า + ปฏิทินรอบ (สัปดาห์ · มือถือ · รายชื่อใต้เดือน · ทริปหลายวัน) · ช่องรอบไม่ขึ้น "เปิดขาย" | screens.ts · departure-screens.ts · ProductsScreen*.tsx · DeparturesCalendar.tsx |
| m6 | `countPartyHolders` นับ `TripSupplier` (รวมที่เก็บแล้ว) · ไม่กระทบ fitness | party/index.ts |
| เล็ก | อังกฤษ "1 product / N products" (รายการ + กล่องเก็บ) | messages/en |

## ตัดสินเอง
- โควตาที่นับว่า "มีอยู่" = ยังไม่คืน และเหลือกันไว้ > 0 (แถวที่ลดเหลือ 0 หรือคืนแล้วไม่กัน) · ปลดกลับเป็น OWN ไม่ถูกกันด้วยโควตา
- ลด/คืนโควตาและปิดแม่แบบของสินค้าผู้ให้บริการทำได้เสมอ (ทางออกของข้อมูลที่ค้างมาก่อนรอบนี้) · กันเฉพาะการเพิ่ม/เปิด
- แม่แบบโควตาที่เปิดอยู่แต่ยังไม่มีโควตา ไม่กันการเปลี่ยนเป็น SUPPLIER (งานสร้างข้ามให้) — ดูส่งต่อ S1.2
- ใช้ `PRODUCT_HAS_BOOKINGS` เดิมกับโควตา (ปรับข้อความให้ครอบ) · รหัสใหม่มีตัวเดียว `COST_YEAR_RANGE` เพราะจอต้องแยกข้อความจาก INVALID_INPUT
- `currency` ระดับคำขอเป็นค่าไม่บังคับ (ข้อสอบ a2 เรียกโดยไม่ส่ง) — จอส่งเสมอ
- ช่องของมุมมองเดือนไม่ใส่ข้อความ (แคบจนเหลือตัวอักษรเดียว) ใช้ป้ายในรายชื่อใต้ตาราง + title

## ไม่ทำ
- รหัสผู้ให้บริการตัวเล็ก `kata-1` ⇒ ตัวใหญ่ให้เอง: ขัดข้อสอบเดิม `qc-trips-s1.1b` R-2 (ตรึงว่า `gd-1` ต้องขึ้นข้อผิดที่ช่องและไม่ส่งคำขอ) — คงเดิมตามมติ

## หนี้
- มุมมองเดือนบนมือถือเป็นจุด ไม่มีชื่อสินค้า จึงไม่มีป้าย (กดแล้วไปรายการวันซึ่งมีป้าย)
- แผงรายละเอียดรอบ (คลิกจากปฏิทิน) ยังไม่มีป้ายผู้ให้บริการ — นอกขอบเขต m5
- แถวทุนปี พ.ศ. ที่บันทึกไว้ก่อนรอบนี้ไม่ถูกแก้ย้อน — บันทึกครั้งถัดไปจะชี้แถวให้แก้
- เหตุ `SUPPLIER_NOT_WIRED` ของโควตาคืนเป็นข้อความไทยจากบริการ (ยังไม่มีจอโควตาของร้าน) — จอ A1.4b ต้องแปลตาม `reason`

## ส่งต่อ S1.2 (ห้ามทำในรอบนี้)
- ด่านกันขายมี 4 จุดบริการ + 2 จุดจอ: `trips/products.ts` `assertProductSellableInTx` (forSale) และ `publishProduct` · `trips/capacity.ts` `offerNextInTx` และ `joinWaitlistTx` · จอ `ProductsScreenEditor.tsx` `supLocked` · `SupplierProductPanel.tsx`
- รอบ c เพิ่มจุดที่ต้องถอด/ทบทวนพร้อมกัน (ค้น `S1.1c`): `trips/import.ts` planBookings + sellIssue · `supplierGateDetails` · `agency/allotment.ts` 3 จุด (`supplierProductInTx`) · ด่านโควตาใน `setProductSupplier` · ป้าย `suppliers.badge.*` (ProductsScreen · DeparturesCalendar) · ข้อความ
- ต้องมีตัวอ่านต้นทุนภายในที่รับ `tx` (ห้ามถึงจอ) + เส้น `trips→supplier` ใน fitness
- `SupplierCostSnapshot` เพิ่ม `supplierId` `sellerRole`/`vatRegistered` · `rowId` ย้อนหาไม่ได้ (บันทึกชุดใหม่ = id ใหม่) ⇒ ต้องเก็บค่าในภาพถ่ายให้ครบ
- `resolveSupplierCost` คืน null = ไม่รู้ทุน ห้ามแปลงเป็น 0 · ฐานของ % เฉพาะบรรทัด SEAT
- โควตา/ลิงก์เอเจนซี่ (รวมแม่แบบที่เปิดค้างและลิงก์ที่สร้างไว้แล้ว) มีผลทันทีเมื่อถอดด่าน — ตัดสินก่อนถอดว่าต้องให้ร้านยืนยันใหม่หรือไม่
