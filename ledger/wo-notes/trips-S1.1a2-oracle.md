# S1.1a2 — สัญญาที่ข้อสอบรอบ 0 ตรึง (`scripts/qc-trips-s1.1a2.mts`)

> ผู้เขียนข้อสอบรอบ 0 · 19 ธ.ค. 2569 · ฐาน `wip/trips-s1.1a2` @ aba65d763 · ใบ `trips-briefs/S1.1-current.md` (รอบ a2) + `S1.1.md` §2.3 §3 §10.1 · ผลตรวจใบ `trips-briefs/reviews/S1.1a2-brief-review.md`
> ผู้สร้างทำตามนี้ — แย้งได้ที่ไฟล์นี้ (ผู้คุมตัดสิน · ORACLE-EDIT) · ⚖️ = ค่าแนะนำที่รอผู้คุม (Q10–Q12) ข้อสอบที่ผูก: K-9 K-10 K-13 K-19 K-20 C-8 C-10
> รอบ 0 บนโค้ดปัจจุบัน: 71 ข้อ · PASS 9 (PC 7/7 · S-7 · F-1) · NOTBUILT 62 · FAIL 0 · ร้านชั่วคราวเหลือ 0 · ~30 วินาที · typecheck (tsconfig ชั่วคราว + noUnusedLocals) 0
> ตรวจข้อสอบเอง: กลุ่ม K + S-1 รันกับตัวคิดอ้างอิงชั่วคราว (ไม่ได้ commit) ⇒ 21/21 เขียว · กลุ่ม C/S/T/A/X ยังไม่เคยเจอบริการจริง — ถ้าแดงเพราะข้อสอบผิด (ไม่ใช่สัญญาผิด) แจ้งที่ไฟล์นี้

## 1. ธง (ธงเท็จ ⇒ NOTBUILT)
RES = facade `@/lib/modules/supplier` ส่งออก `resolveSupplierCost` · RB = `supplierRetailBaseOf` · ACC = `supplierCostAccessOf` · COST = `getSupplierCosts` + `setSupplierCosts` · CORE = มีไฟล์ `supplier/costs-core.ts` · ข้อ st ธรรมดา (PC-* · S-7 · F-1) ต้องเขียวทั้งก่อน/หลัง

## 2. ตัวคิด (K) — ซิงก์ · บริสุทธิ์
- `resolveSupplierCost(rows, q)` · แถว = รูป DTO `{id, optionId, paxTypeId, mode, valueMinor, pctToShopBp, currency, travelFrom: YMD|null, travelTo: YMD|null}` · `q = {optionId: string|null, paxTypeId, travelDate: YMD, retailUnitMinor, currency}` → `{costUnitMinor, rowId, mode}` (เท่ากันเป๊ะ · K-1 K-2) หรือ `null` (ไม่ใช่ 0/undefined · K-11)
- NET ⇒ `valueMinor` ไม่สนปลีก · PCT ⇒ ปัดครึ่งขึ้นของ `retail × (10000 − pctToShopBp) / 10000` แบบจำนวนเต็มใหญ่ (K-3..K-7 · ค่าที่ 2,147,483,647 ต้องตรง K-6)
- ⚖️ Q11 ลำดับ: คน+ตัวเลือก → คน → ตัวเลือก → ทั้งสินค้า (K-9) · มิติไม่มีแถวครอบวัน ⇒ ตกมิติถัดไป (K-10) · ⚖️ Q12 ในมิติ: แถวมีช่วง (travelFrom ไม่ null) ชนะแถวปกติ (K-13) · ขอบรวมสองข้าง (K-12 K-17) · ข้ามแถวสกุลไม่ตรง (K-14)
- ซ้อนในฐาน: `travelFrom` มากสุด แล้ว `id` น้อยสุด · ผลไม่ขึ้นกับลำดับอินพุต (K-15) · อินพุต freeze ได้ ไม่แก้ ผลไม่ใช่ thenable (K-16) · เทียบวันเป็นสตริง ผลไม่เปลี่ยนเมื่อ `process.env.TZ` เปลี่ยน (K-18)
- ⚖️ Q10 `supplierRetailBaseOf(trace[{step, amountMinor, note?}])` = `amountMinor` ของรายการสุดท้ายที่ step ∈ RETAIL/SEASON/DEPARTURE · ไม่มี ⇒ null (K-19) · คุณสมบัติ K-20: ต่อท้าย RULE/TIER/CONTRACT/PROMO/MANUAL แล้วต้นทุน % เท่าเดิม
- "นับคำสั่ง SQL = 0" ตรึงทางอ้อม: ซิงก์ (K-16) + `costs-core.ts` ไม่ import `@/lib/core/{db,rbac,settings,audit}` `@prisma/client` `pg` `node:*` และไม่มี `$queryRaw $executeRaw $transaction tenantDb await` นอกคอมเมนต์ (F-2)

## 3. บริการ (C) — ctx `{tenantId, actorUserId}` · ผลแบน `{ok:true,…}|{ok:false, code, message, row?}` ไม่ throw
| ฟังก์ชัน | อินพุต | ผลที่ข้อสอบอ่าน |
|---|---|---|
| `getSupplierCosts` | `{unitId, productId}` | `key` (สตริง) · `rows` (DTO) · `currency` · `supplierId` · `canEdit` · `options[].id` · `paxTypes[].id` · `examples[{rowId, retailUnitMinor, costUnitMinor, shopGetsUnitMinor}]` |
| `setSupplierCosts` | `{unitId, productId, expectedKey, rows}` | `applied` · `key` (= get ถัดไป) |
- แถวเข้า: `{mode:"NET", valueMinor}` / `{mode:"PCT_OF_RETAIL", pctToShopBp}` + `optionId? paxTypeId? travelFrom? travelTo? currency?` · strict (คีย์ `valueBp` ⇒ INVALID_INPUT)
- ฐาน (C-2 C-13 C-20): NET ⇒ `valueMinor`, `valueBp` null · PCT ⇒ `valueBp = 10000 − pctToShopBp`, `valueMinor` null · `currency` = สกุลสินค้า (USD บน Liveaboard) · `supplierId` = ของสินค้า · tenant/unit ของสินค้า · DTO ไม่มีคีย์ `valueBp`
- แทนทั้งชุด (C-3 C-6): หลัง set เหลือเฉพาะชุดใหม่ · ชุดว่างลบหมด · สินค้าอื่น/ร้านอื่นไม่ถูกแตะ (T-4) · ไม่แตะ TripProduct/TripPrice/TripCost (C-17)
- กุญแจ: key เก่า + เนื้อหาใหม่ ⇒ `STATE_CONFLICT` (C-4) · เนื้อหาเท่าเดิม (ลำดับแถวไม่สำคัญ · key เก่าหรือใหม่) ⇒ ok `applied:false` ไม่เขียน id เดิม ไม่ audit (C-5 A-2)
- รหัส: option/paxType ไม่ใช่ของสินค้า (รวมร้านอื่น) ⇒ `NOT_FOUND` (C-7 T-3) · ⚖️ ซ้อนช่วงมิติเดียวรวมขอบ / ปกติซ้ำ ⇒ `COST_OVERLAP` + `row` = ลำดับแถวหลังที่ชน (C-8 C-9 · ห้ามเป็น CODE_TAKEN/throw) · ติดกัน/ต่างคน/ปกติ+มีช่วง ได้ · วันผิด (to<from · ⚖️ to ไม่มี from · รูปผิด · วันไม่มีจริง · Date object) ⇒ `INVALID_INPUT` `row` (C-10) · ค่าผิด 11 แบบ ⇒ `INVALID_INPUT` · NET 1,000,000,000 ได้ (C-11) · 201 แถว ⇒ `COST_ROWS_LIMIT` · 200 ได้ (C-12) · สกุลส่งมาไม่ตรง ⇒ `CURRENCY_MISMATCH` (C-13) · OWN ⇒ `BAD_STATE` ทั้ง get/set (C-14) · สินค้า ARCHIVED ⇒ `BAD_STATE` · id ปลอม ⇒ `NOT_FOUND` (C-15)
- ลำดับตรวจที่ข้อสอบพึ่ง: สิทธิ์ ⇒ สินค้า (BAD_STATE/NOT_FOUND มาก่อน key — C-14 C-15 ส่ง key "x") ⇒ ผู้ให้บริการ ⇒ แถว ⇒ key
- ผู้ให้บริการ ARCHIVED: ชุดไม่ว่าง ⇒ `SUPPLIER_ARCHIVED` แถวเดิมคง · get ได้ · ชุดว่างได้ · แล้ว `setProductSupplier(OWN)` ปลดได้ (C-16)
- ตัวอย่าง (C-19): ราคาปลีกพื้นฐานของประเภทคน (แถวไม่ระบุคน ⇒ ADULT) · `shopGets = retail − cost` ติดลบได้ · ฟิกซ์เจอร์ TripPrice ADULT 100,000 / CHILD 80,000 (optionId null)
- round-trip: `get().rows` ป้อน `resolveSupplierCost` ได้ตรง (C-18)

## 4. สิทธิ์ (S) · แยก (T) · audit (A)
- `supplierCostAccessOf(m, unitId)` = ตาราง 12 แถวเดียวกับ `costAccessOf` (PC-6 ตรึงตัวอ้างอิง · S-1 เทียบ)
- STAFF `trips.*` / `trips.supplier.edit`+`trips.product.edit` / ไม่มีสิทธิ์ ⇒ `FORBIDDEN` ทั้ง get/set · ข้อความ FORBIDDEN ไม่มีตัวเลขใด ๆ (S-2 S-6) · `trips.cost.view` ⇒ get `canEdit:false` · set FORBIDDEN (S-3) · `trips.cost.edit` ⇒ ได้ (S-4) · MANAGER หน่วยนั้นได้ · MANAGER หน่วยอื่น ⇒ `NOT_FOUND` (S-5)
- FORBIDDEN มาก่อนตรวจแถวทุกชนิด (S-9) · สแกนลึกตัวเลขเฝ้า (987,653 · 3721 · 6279 · 62,790 · 37,210 รวมรูปทศนิยม/คั่นหลัก) ไม่พบใน: คำตอบ FORBIDDEN (S-8) · ข้อผิดของผู้มีสิทธิ์แก้ (S-10) · getProduct/listProducts/getSupplier/listSuppliers/departureMoneySummary ของ `trips.*` และ OWNER (S-7) · audit (A-1)
- ร้านอื่น / หน่วยอื่น (ส่ง unitId ของตัวเองหรือของเจ้าของ) ⇒ `NOT_FOUND` แถวไม่เปลี่ยน (T-1 T-2)
- audit: 1 แถวต่อการเปลี่ยนจริง · action `trips.supplier.costs.set` · targetType `TripProduct` · targetId = productId · tenantId/unitId ของสินค้า (A-1) · ล้ม/FORBIDDEN/ซ้ำ ⇒ ไม่มี (A-2) · ข้อสอบนับเฉพาะ action ที่ขึ้นต้น `trips.supplier.cost`

## 5. ยิงพร้อมกัน (X · สองการเชื่อมต่อจริง · ยืนยันการรอด้วย `pg_blocking_pids`)
- X-1 ตัวขวางถือ `TripProduct FOR UPDATE` · set สองชุด key เดียว ⇒ OK + STATE_CONFLICT · ฐาน = ชุดผู้ชนะทั้งชุด · audit 1
- X-2 set ∥ ปลด(OWN): ผลคู่ต้องเป็น (OK, SUPPLIER_HAS_COSTS, SUPPLIER, 1 แถว) หรือ (BAD_STATE, OK, OWN, 0 แถว)
- X-3 ตัวขวางถือ `TripSupplier FOR UPDATE` + ARCHIVED ยังไม่ commit ⇒ set ต้องรอ (บริการล็อก FOR SHARE) ⇒ `SUPPLIER_ARCHIVED`
- X-4 อะตอม: ตัวขวางใส่แถวมิติ NULL ทั้งหมด (ยังไม่ commit) · set ชุดที่มีแถวปกติรอที่ดัชนี → commit ⇒ set `ok:false` ไม่ throw (รหัสใดก็ได้) · แถวเดิมครบ · ไม่มีแถวชุดใหม่ · ไม่มี audit
- X-5 set ∥ เปลี่ยนเป็นผู้ให้บริการ S2: ทุกแถวต้นทุนของสินค้า `supplierId` = ผู้ให้บริการปัจจุบันของสินค้า (จับ MU-22 ได้เมื่อ setProductSupplier ได้ล็อกก่อน — ลำดับหลังปล่อยไม่กำหนด ⇒ จับได้บางรอบ)

## 6. golden เพื่อนบ้าน (PC · ต้องเขียวทั้งก่อน/หลัง)
PC-4 `departureMoneySummary` ของรอบสินค้า SUPPLIER ที่มีแถวต้นทุน ⇒ ยังเตือน `SUPPLIER_COSTS_NOT_INCLUDED` · `costSatang 0` · `noCosts true` (a2 ไม่ต่อรายงาน) · PC-5 ด่านกันขาย a1 (placeHold SLOT_CLOSED · publish BAD_STATE · OWN ได้) · PC-7 `SUPPLIER_HAS_COSTS` ไม่มีตัวเลข · PC-2 PC-3 ดัชนี NND + CHECK เดิม

## 7. นอกข้อสอบ (ผู้ตรวจโค้ดดู)
ตัวอย่างเมื่อไม่มีราคาปลีกพื้นฐาน (retail null) · ข้อความไทยของรหัสใหม่ · 40P01/40001 ⇒ BUSY · ชนิด `SupplierCostSnapshot` (ใบ §3) · ลำดับล็อกผู้ให้บริการ → สินค้า (X-3 X-5 ยืนยันบางส่วน)
