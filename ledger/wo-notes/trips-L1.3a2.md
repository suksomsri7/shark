# wo-notes — TRIPS L1.3 รอบ a2 (ราคาเคบิน · ตัวเลือกราคา · applyCabinBasePrices · ค่าบังคับ)

กิ่ง `wip/trips-l1.3a2` · หัวกิ่งก่อนเริ่ม `791e1ff32` · ใบ `ledger/trips-briefs/L1.3.md` §3 + มติรอบ 1 (M2 M3 M4 m3 m7 OQ10 ข้อ 8) + รอบ 3 · สัญญา SN-1…SN-5 ของ `scripts/qc-trips-l1.3a2.mts`

## ทำอะไร
- `pricing-core.ts` (เพิ่มสาขาเท่านั้น):
  - อินพุต `cabinTypeId: ID.optional()` (ไม่รับ `null` · ไม่ส่ง = ไม่มีคีย์)
  - แถวที่ใช้ได้: ไม่มีเคบิน ⇒ `r.cabinTypeId === null` (เดิม) · มีเคบิน ⇒ เฉพาะแถวของเคบินนั้น ทุกระดับ (M3) — `levelPrice` เดิมให้ลำดับ "คนตรง > เด็ก % จาก ADULT ของเคบินเดียวกัน > เคบินไม่ระบุคน" โดยไม่ต้องแก้
  - `priceFingerprint`: ใส่ `cabin` เฉพาะเมื่อเป็นสตริง (M2)
  - รายการเสริม: สาขาใหม่ `passThrough` + THB + ใบสกุลอื่น + LIVEABOARD ⇒ `thbOnFx` = สูตร `FX_FROM_THB`/`thbUnitSatang` เดิม (OQ10) · บรรทัดเดิมของรายการระดับหน่วยไม่แตะ
  - W05 บนใบสกุลอื่น: เฉพาะค่าอุทยานเก็บแทนของ **สินค้า** (ทางใหม่) เทียบ `thbUnitSatang` — รายการระดับหน่วยไม่ได้ W05 (ถ้าใส่ ใบเสนอก่อนใบแบบที่ 10 ของ PC-3 จะเปลี่ยน)
  - `REASON_TH` เพิ่ม `CABIN_TYPE_ARCHIVED` `CABIN_TYPE_OTHER_VESSEL`
- `prices.ts` `setPrice`: ถอดการปฏิเสธล่วงหน้า · มีเคบิน ⇒ หลัง `assertProductSellableInTx` (สินค้า FOR SHARE) อ่าน `vesselId` → null ⇒ `CABIN_NOT_AVAILABLE` (ข้อความใหม่บอกให้ผูกเรือ) → ประเภท FOR SHARE (ร้าน/หน่วยเดียวกัน · ไม่พบ ⇒ NOT_FOUND · ไม่ ACTIVE ⇒ ARCHIVED · เฉพาะเรือลำอื่น ⇒ OTHER_VESSEL) → ทางเดิม (สกุล = สินค้า · advisory · upsert)
- «liveaboard/trip-prices.ts» `applyCabinBasePrices` (SN-3): ด่าน `trips.price.edit` · สินค้า `FOR NO KEY UPDATE` → ประเภท ACTIVE (ใช้ร่วม + ของเรือ) FOR SHARE เรียง id → advisory `trips:price:<id>` → m7 ตรวจ "มีแถวของเคบินในระดับนี้แล้ว (คนใดก็ได้)" ใต้ล็อก → INSERT + audit `trips.price.set` + event `trips.price.changed` ต่อแถว
- `products.ts`: `createExtra`/`updateExtra` M4 (`INVALID_INPUT` ข้อความ "ค่าต่อลำต่อคืนตั้งเป็นค่าบังคับไม่ได้ — ลงเป็นต้นทุนของรอบแทน (เหตุ: BOAT_NIGHT_PER_BOOKING)") · OQ10 THB เก็บแทนบน Liveaboard สกุลอื่น · m3 สกุลหลังแก้ต้องเท่าสินค้าหรือ THB เก็บแทน (ตรวจก่อน `resolveFlags`) · `updateProduct` เปลี่ยนสกุล Liveaboard → ≠ THB ไม่ลากรายการ THB เก็บแทน
- `liveaboard/vessel.ts` `updateCabinType` (มติรอบ 3 ข้อ 1): ย้ายเป็นประเภทเฉพาะเรือ ขณะมีราคาของสินค้าที่ผูกเรือลำอื่น ⇒ `CABIN_TYPE_IN_USE` (ใต้ FOR UPDATE ของแถวประเภท)
- `index.ts`: ส่งออก `applyCabinBasePrices` + ชนิด
- `pricing.ts` ไม่แตะ — ตัวโหลดไม่สร้างคีย์ `cabinTypeId` อยู่แล้ว (M2 · L1.4 ต่อจาก `LineRequest`)

## ผลตรวจ (log `/root/trips-runs/l13a2/builder-*.log`)
- `qc-trips-l1.3a2`: 56/60 · ไม่ผ่าน B-6 B-7 F-9 X-1 — ทั้ง 4 ข้อเป็นข้อสอบผิด (ด้านล่าง) · PC-2/PC-3 (ค่าก่อนใบ sha256) เขียว · X-4 ข้อมูล: `updateCabinType CABIN_TYPE_IN_USE · แถวชี้เรือลำอื่น 0`
- สำเนาข้อสอบนอกทรี (แก้เฉพาะตัวอ่าน F-9 + รหัสประเภทใน X-1) ⇒ F-9 X-1 เขียว (58/60) แล้วลบสำเนา
- `qc-trips-t0.5`: 130/130 · typecheck (studio): exit 0

## ข้อสอบที่คิดว่าผิด (ไม่แก้ · ให้ผู้เขียนข้อสอบ/ผู้คุม)
1. **B-6 / B-7**: คาดจำนวนประเภทที่สร้าง 3 / 2 แต่ร้านชั่วคราว A มีประเภท "ใช้ร่วม" ACTIVE ค้างจาก S-2 (`mkType` 1,000,000) และ B-1 (1,500,000) ⇒ ใช้กับเรือทุกลำได้ตาม SN-3/B-1 ⇒ ได้ 5 / 4 (ไม่ซ้ำ · audit ต่อแถวครบ). แก้ข้อสอบ: นับเฉพาะประเภทของเรือในข้อ หรือแยกหน่วย/เก็บประเภทใช้ร่วมก่อน
2. **F-9**: ผลของ `quoteTrips` (รูปตะกร้าใน core) ไม่มี `itemRef/amountSatang` — บรรทัดมี `kind/qty/amount.satang` · ตัวอ่าน `find(itemRef startsWith "extra:")` จึงได้ `{}` เสมอ. ตรวจด้วยตัวอ่าน `kind === "EXTRA"` + `amount.satang` ⇒ 180,000/360,000 + snapshot ok
3. **X-1**: ตัวขวาง `UPDATE ... SET "vesselId" = w` ชน UNIQUE `VesselCabinType_unitId_vesselId_code_key` เพราะ `mkVes` สร้างรหัส M/D/S ให้ทุกลำ (เรือ w มี S อยู่แล้ว) — throw จากตัวขวางเอง ไม่ใช่โค้ด. ใช้รหัสอื่น ⇒ เขียว
4. X-4 (st ข้อมูล): ตามมติรอบ 3 ผลตอนนี้ = `CABIN_TYPE_IN_USE` · พลิกเป็นด่านได้เลย

## การตัดสินใจนอกใบ
- `cabinTypeId: null` ในตัวเลือกราคา ⇒ `VALIDATION` (details.reason `INVALID_INPUT` · OC-1 · ตัวโหลดไม่ส่งอยู่แล้ว)
- `applyCabinBasePrices` ล็อกสินค้า `FOR NO KEY UPDATE` (นอกจาก advisory) — ให้คิว "setPrice ได้ก่อน ⇒ apply ข้าม EXISTS" เป็นลำดับแน่นอน (X-6) และสองคนกดพร้อมกันเรียงกัน · ไม่บล็อก FK KEY SHARE ของการจอง
- `applyCabinBasePrices` ไม่ตรวจรายการสกุล T3 ซ้ำ (ใช้สกุลสินค้าที่ตรวจตอนสร้างสินค้าแล้ว) · สินค้า ARCHIVED ⇒ BAD_STATE
- `updateExtra` M4 ตรวจเฉพาะคำขอที่ส่ง `basis` หรือ `mandatory` (แถวเก่าที่ผิดกติกาแก้ชื่อได้ · ผู้คุมนับด้วยคิวรีก่อนขึ้นฐาน)
- M4 ใช้รหัส `INVALID_INPUT` + เหตุในข้อความ (รหัสใหม่ต้องแก้ `products-core.ts` ซึ่งต้องห้าม · OC-4)
- `setPrice` เคบินบนสินค้าไม่มีอยู่จริง: เดิมได้ `CABIN_NOT_AVAILABLE` ก่อนตรวจสินค้า · ตอนนี้ได้ `NOT_FOUND` (ตรวจสินค้าก่อน)

## หนี้/ความเสี่ยง
- ยอดบาทต่อหน่วยของรายการเก็บแทนไม่ออกในบรรทัดผลคิดราคา (มติรอบ 3 ข้อ 2 · เอกสารอ่านจาก snapshot)
- W05 ระดับหน่วยบนใบสกุลอื่นยังไม่ตรวจ (คงผลเดิม M2)
- คิวรีก่อนขึ้นฐานจริง (ผู้คุม): `TripExtra WHERE mandatory AND basis='PER_BOAT_NIGHT'` ครอบ **ทั้งของสินค้า LIVEABOARD และ `productId IS NULL` (ระดับหน่วย) · ทั้ง `active = true` และ `active = false`** · `TripPrice WHERE "cabinTypeId" IS NOT NULL`

## รอบแก้เดียว (หลังผู้ตรวจโค้ดเงิน MERGE WITH DEBTS · ข้อสอบตรวจซ้ำ 98665a11f)
- **MJ-1** `products.ts`: (ก) `createExtra`/`updateExtra` ระดับหน่วย (`productId` null) + mandatory + PER_BOAT_NIGHT ⇒ `INVALID_INPUT` ข้อความเดียวกับระดับสินค้า (b) `setExtraActive(true)` บนแถว mandatory + PER_BOAT_NIGHT (ระดับหน่วย/สินค้า LIVEABOARD) ⇒ ปฏิเสธก่อนเปิด · ปิดใช้ได้เสมอ (ค) `updateExtra` ที่ไม่แตะ `basis`/`mandatory` บนแถวเดิมที่ผิดอยู่แล้ว ⇒ แก้ได้ (ไม่บังคับย้อนหลัง) · `productId` เปลี่ยนไม่ได้ในสคีมา `UPDATE_EXTRA` และกติกาไม่ขึ้นกับ `kind` ⇒ ไม่มีทางอื่นทำให้แถว "กลายเป็น" ผิดกติกา · ตัวคิดราคาของแถวเดิมไม่แตะ
- **mn-3** `applyCabinBasePrices`: สร้างเฉพาะประเภทเฉพาะเรือของเรือสินค้า + ประเภทใช้ร่วมที่ `VesselCabin` ในเวอร์ชันผังไม่ RETIRED ของเรือนั้นใช้อยู่ (ล็อก `FOR SHARE OF t` เฉพาะชุดนี้) · ใช้ร่วมที่เรือไม่ใช้ ⇒ `skipped NOT_ON_VESSEL` (อ่านไม่ล็อก)
- **mn-5** `REASON_TH.CABIN_NOT_AVAILABLE` ⇒ "ราคาเคบินใช้ได้เฉพาะทริปที่ผูกเรือ — ผูกเรือกับสินค้านี้ก่อน" (grep `scripts/` ไม่มีข้อสอบตรึงข้อความเดิม — "ยังไม่เปิดใช้ในรุ่นนี้" ใน qc-trips-a1.1 เป็นของค่าตั้งเอเจนซี่ คนละข้อความ)

## หนี้ (เพิ่มจากผู้ตรวจ)
- ปัดเศษไป-กลับของเงินเก็บแทน THB บนใบสกุลอื่น: บัญชีเป็นบาทตรงตัว (`thbUnitSatang × qty`) แต่ยอดสกุลต่างประเทศปัดต่อหน่วย (`satangToMinor`) ⇒ ใบเสร็จ/เอกสารควรแสดงบาทจาก snapshot
- W05 ไม่ตรวจค่าอุทยานระดับหน่วยบนใบสกุลอื่น และค่าอุทยานที่ตั้งเป็นสกุลอื่นแบบเก่า
- แถวราคาเคบินของเรือเดิมค้างได้หลังปลด/ผูกเรือใหม่ (`setProductVessel` แค่เตือน `CABIN_PRICES_OTHER_VESSEL`) — L1.4 ต้องรู้ว่าแถวพวกนี้ไม่ถูกใช้กับเคบินของเรือใหม่ (เพราะ cabinTypeId ไม่ตรง) แต่ยังอยู่ในตาราง
- L1.4 ต้องส่ง `cabinTypeId` เป็นค่าจริงหรือไม่ส่งเลย — ห้าม `null` (ตัวเลือกราคาปฏิเสธ · M2)

## ผลตรวจรอบแก้ (log `builder-*-fix1.log`)
- `qc-trips-l1.3a2` (98665a11f · 68 ข้อ): 65/68 · แดง B-1 B-6 B-7 = ตามมติ mn-3 (ข้อสอบคาดว่าประเภทใช้ร่วมที่เรือไม่ใช้ถูกสร้าง · ตอนนี้ได้ `NOT_ON_VESSEL`) · ไม่แก้ข้อสอบ
- `qc-trips-t0.5` 130/130 · `qc-trips-t0.2` 84/84 · typecheck (studio) exit 0
