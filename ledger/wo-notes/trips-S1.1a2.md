# wo-notes · TRIPS S1.1 รอบ a2 (ผู้สร้าง) — ต้นทุนของสินค้าผู้ให้บริการ · ตัวคิดล้วน · ฐาน % · สิทธิ์แคบ · ระดับเต็ม (เงิน)

ใบ `ledger/trips-briefs/S1.1-current.md` (รอบ a2) · `S1.1.md` §2.3 §3 §10.1 · ผลตรวจใบ `reviews/S1.1a2-brief-review.md` · สัญญาข้อสอบ `wo-notes/trips-S1.1a2-oracle.md` · ข้อสอบ `scripts/qc-trips-s1.1a2.mts` (71 ข้อ · ไม่แก้) · กิ่ง `wip/trips-s1.1a2` ฐาน d43822e4e · คำตัดสินผู้คุม OQ283 (รับ Q10–Q15 ค่าแนะนำทั้งหมด) · ไม่มี migration

## สิ่งที่ทำ
| หัวข้อ | ไฟล์ |
|---|---|
| ตัวคิดล้วน `resolveSupplierCost` (Q11 คน+ตัวเลือก → คน → ตัวเลือก → ทั้งสินค้า · ตกมิติเมื่อไม่มีแถวครอบวัน · Q12 แถวมีช่วงชนะแถวปกติ · ซ้อน ⇒ travelFrom ใหม่สุด แล้ว id น้อยสุด · ข้ามสกุลไม่ตรง · ไม่พบ ⇒ null · เทียบวันเป็นสตริง) · `supplierRetailBaseOf` (Q10 รายการสุดท้าย RETAIL/SEASON/DEPARTURE) · `supplierCostUnitOf` · สำเนา `mulDivHalfUp` (BigInt half-up) · `supplierCostAccessOf` (สำเนา `costAccessOf` ทุกบิต) · zod แถว strict · ตรวจซ้อน · สรุป audit · ชุดรหัส/ข้อความต้นทุนแยก · ชนิด `SupplierCostSnapshot` `SupplierCostRowDTO` `SupplierCostsView` | `src/lib/modules/supplier/costs-core.ts` (ใหม่ · ไม่ import อะไรนอกจาก zod) |
| `getSupplierCosts` (view) · `setSupplierCosts` (edit · แทนทั้งชุดในธุรกรรมเดียว) · ด่านของตัวเอง (สำเนาแบบ `suppliers.ts gate` + สิทธิ์แคบ) · ธุรกรรมของตัวเอง `costTx` (23505 ⇒ COST_OVERLAP · 40P01/40001 ซ้ำ 1 ⇒ BUSY) · ล็อก: อ่าน supplierId → TripSupplier FOR SHARE → TripProduct FOR UPDATE → อ่านซ้ำ ไม่ตรง ⇒ STATE_CONFLICT · กุญแจ = sha256 [supplierId, แถวเรียง id] · เนื้อหาเท่าเดิม ⇒ ok applied:false ไม่เขียน ไม่ audit · audit `trips.supplier.costs.set` before/after `{count, modes{NET,PCT_OF_RETAIL}, dated}` · อ่าน TripProduct/Option/PaxType/Price ตรงด้วย SQL ใส่ tenantId+unitId (ไม่ import trips) | `src/lib/modules/supplier/costs.ts` (ใหม่) |
| ส่งออกทีละชื่อ (ไม่มี export-star) | `src/lib/modules/supplier/index.ts` |

ไฟล์ต้องห้ามทั้งหมด `git diff --stat d43822e4e` ว่าง (trips/** agency/** prisma/** permissions.ts suppliers*.ts messages/** app/** components/** ข้อสอบ)

## เบี่ยงจากใบ / ตัดสินเอง
1. **คอมเมนต์หัว `index.ts` ของ a1** มีคำว่า `` `export *` `` (ในความหมาย "ไม่มี") ⇒ regex F-3 `/export\s+\*/` จับคอมเมนต์ ⇒ แดง · แก้ถ้อยคำคอมเมนต์เป็น "ไม่ส่งออกแบบดาว (export-star)" (ไฟล์เจ้าของ · ไม่แก้ข้อสอบ) — ผู้เขียนข้อสอบอาจอยากให้ F-3 ตัดคอมเมนต์ก่อนตรวจแบบ F-2
2. **ลำดับตรวจรหัสต่อแถว**: เพดาน 200 → รูปทีละแถว (INVALID_INPUT row) → สกุล (CURRENCY_MISMATCH row) → ตัวเลือก/ประเภทคนของสินค้า (NOT_FOUND + row) → ซ้อน (COST_OVERLAP row) → เนื้อหาเท่าเดิม → กุญแจ · ทุกขั้นอยู่ในธุรกรรมหลังล็อก (ตรวจแถวหลังรู้สกุลสินค้า)
3. **แถวเข้ารับ `null`** ในช่อง optional (optionId/paxTypeId/valueMinor/pctToShopBp/travelFrom/travelTo/currency) = ไม่ส่ง ⇒ ป้อน DTO กลับได้ (ตัด `id` ออก) · NET + `pctToShopBp: null` ได้ · NET + ค่า ⇒ INVALID_INPUT ตามใบ
4. **get สินค้า ARCHIVED** ได้ (อ่านประวัติ) · set ⇒ BAD_STATE ตามใบ · get OWN ⇒ BAD_STATE
5. **ตัวอย่างเมื่อไม่มีราคาปลีกพื้นฐาน**: `retailUnitMinor null` · NET ยังคืน `costUnitMinor = valueMinor` · PCT ⇒ `costUnitMinor null` · `shopGetsUnitMinor null` เมื่อใดใดเป็น null · หลายแถวราคาพื้นฐานตรงกัน ⇒ priority มากสุด แล้ว id น้อยสุด · สินค้าไม่มี paxType ADULT + แถวไม่ระบุคน ⇒ retail null
6. **`supplierStatus`** อ่านจาก TripSupplier (ไม่ล็อก) · ไม่พบ (ไม่ควรเกิด) ⇒ "ARCHIVED"
7. **ตัวคิดกับแถวเก่าที่มีแต่ `travelTo`** (บริการใหม่ห้ามแล้ว · ฐานยังรับได้): ถือเป็นแถวปกติที่หมดอายุหลัง `travelTo`
8. **ตัวคิดคืน null** เมื่อแถวที่เลือกได้คิดไม่ได้ (PCT ไม่มีค่า / retail ไม่ใช่จำนวนเต็ม) — ไม่ตกไปมิติถัดไป (แถวถูกเลือกแล้ว) · ไม่ throw
9. **ข้อความรหัสใหม่** อยู่ใน `costs-core.ts SUPPLIER_COST_MESSAGES` (แบบ a1 `SUPPLIER_MESSAGES`) · ไม่ได้เพิ่ม `trips.json` (ใบ "ถ้าจำเป็น" — จอ b2 ใช้ `message` จากผล หรือเพิ่มคีย์ en ตอนทำจอ) · ข้อความไม่มีตัวเลข
10. ไม่เพิ่มคีย์สิทธิ์ใหม่ (ใช้ `trips.cost.view/edit` เดิม) ⇒ ไม่กระทบ LEVEL_SNAP ของ t1.7

## หนี้
- ป้ายสิทธิ์ `trips.cost.*` ใน `permissions.ts:908` เขียน "ต้นทุนรอบ" ไม่ครอบต้นทุนผู้ให้บริการ (ข้อพบ 16 · ไฟล์ต้องห้าม)
- `SUPPLIER_HAS_COSTS` บอก "มีต้นทุน" กับผู้มี product.edit ที่ไม่เห็นต้นทุน (ยอมตามผลตรวจใบ · ไม่มีตัวเลข)
- `gate`/`errCodes`/`isRetryable`/`isUnique` ซ้ำกับ `suppliers.ts` (ห้ามแก้ a1 เพื่อใช้ร่วม) — รวมเป็นตัวช่วยกลางได้ในรอบที่เปิดไฟล์ a1
- 23505 จากยิงพร้อมกัน ⇒ COST_OVERLAP ไม่มี `row` (ไม่รู้ว่าแถวไหนชน)
- X-5 จับ MU-22 ได้บางรอบ (ลำดับหลังปล่อยล็อกไม่กำหนด — oracle §5) · ผลดูด้านล่าง
- ราคาปลีกพื้นฐานของตัวอย่างไม่ดูฤดู/รอบ ⇒ ตัวอย่าง ≠ ต้นทุนจริงของรอบที่มีราคาฤดู (จอควรบอกว่า "ตัวอย่างบนราคาปกติ")

## จอ b2 (แผงต้นทุน + ตัวอย่าง "ขาย ฿X · ทุน ฿Y · ร้านได้ ฿Z") ได้จากบริการครบหรือยัง
ครบ: `getSupplierCosts` คืน `rows` (DTO · `pctToShopBp` อย่างเดียว) · `key` · `canEdit` · `supplierStatus` (ARCHIVED ⇒ จอให้ล้างได้อย่างเดียว) · `currency` · `options[{id,name,active}]` · `paxTypes[{id,code,label}]` · `examples[{rowId, retailUnitMinor, costUnitMinor, shopGetsUnitMinor}]` (ติดลบได้ ⇒ จอเตือนกำไรติดลบ) · `setSupplierCosts` คืน `{applied, key, rows}` · ข้อผิดมี `row` (ลำดับเริ่ม 0) ให้ชี้แถว · `SUPPLIER_COST_LIMITS` (200 แถว · NET ≤ 1e9 · bp ≤ 10000) ส่งออกให้จอตรวจก่อนส่ง
จอต้องทำเอง: แปลง "12.34%" → 1234 ด้วยสตริง (ไม่ใช้ x*100 ทศนิยมลอย · ข้อพบ 9) · ตัวอย่างหลังแก้แต่ยังไม่บันทึก (คิดฝั่งจอด้วยสูตรเดียวกัน หรือบันทึกแล้วอ่านใหม่ — ยังไม่มีบริการ "preview" · ถ้าจอต้องการ ให้ส่งออก `supplierCostUnitOf` ทาง facade ในรอบ b)

## ข้อที่ S1.2/S1.3 ต้องตรึงในข้อสอบของตัวเอง
1. **S1.2 ห้ามส่ง `PricedItem.unitMinor` เป็นฐาน %** — ต้องส่ง `supplierRetailBaseOf(item.priceTrace)` (ข้อพบ 1 · Q10) · ข้อสอบควรมีรายการที่มีส่วนลดเอเจนซี่/กฎราคา/ที่นั่งฟรี/แก้มือ แล้วต้นทุน % เท่ากับไม่มีส่วนลด · null ⇒ ไม่มีฐาน (ตัดสินเองว่าเป็นข้อผิด ไม่ใช่ 0)
2. **S1.2 จด `SupplierCostSnapshot` ตอนสร้างการจอง** (Q15 · พร้อม snapshot ราคา) ต่อบรรทัดที่นั่ง · ต้นทุนบรรทัด = `costUnitMinor × qty` (ปัดต่อหน่วยแล้วคูณ · 101 × 50% × 3 = 153) · `resolveSupplierCost` คืน null ⇒ ไม่ใช่ 0 (ตัดสินว่าขายได้ไหม) · `travelDate` = `TripDeparture.localDate` · `costsKey` = `key` ของชุด ณ ตอนนั้น · ยืนยันแล้วผู้ให้บริการแจ้งต่าง = แก้ใน S1.2
3. **S1.3 ทบทวนฐานะตัวแทน/ซื้อมาขายไปก่อนลงบัญชี** (ข้อพบ 17 · LEGAL :30 N8 · :112) — a2 เก็บข้อมูลกลาง (ยอดจ่ายผู้ให้บริการ) ไม่ตัดสินฐานะ · ค่าเริ่ม SHOP_PRINCIPAL (OQ281 Q4) อาจขัดแนวสรรพากร "ราคาเน็ตก็เป็นตัวแทน" · USD→สตางค์ใช้อัตราใน snapshot · ต่อรายงานรอบ (ถอดคำเตือน `SUPPLIER_COSTS_NOT_INCLUDED`) ใน S1.3
4. Q13 ไม่ปรับ VAT ของฐาน · Q14 ของเสริม/รับส่ง/เก็บแทนไม่มีต้นทุนผู้ให้บริการ (S1.2 ห้ามเรียกตัวคิดกับบรรทัดเหล่านั้น)

## ผลตรวจ (รันจริง · โค้ด @807f0e83d)
- `qc-trips-s1.1a2` **71/71** · NOTBUILT 0 · SKIP 0 · ร้านชั่วคราวเหลือ 0 · X-5 เขียว 2/2 รอบบนโค้ดสุดท้าย (รอบแรกแดงเฉพาะ F-3 ก่อนแก้คอมเมนต์ · X-5 เขียวด้วย ⇒ รวม 3/3)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว + noUnusedLocals) 0 · typecheck เต็ม (iso 14G) **0**
- เพื่อนบ้าน: `s1.1a1` 81/81 · `t1.7` 111/111 (LEVEL_SNAP ไม่กระทบ — ไม่มีคีย์สิทธิ์ใหม่) · `t1.7a2` 133/133 · `t1.6` 125/125 · `a1.1` 125/125 · `a2.2a` 89/89 · `pnpm fitness` 73/73 (pre-commit ทุกคอมมิตเขียว)

## ตัวกลายพันธุ์ (หลัง commit · ใส่ทีละตัว · รันชุดเต็ม · `git checkout` คืน)
| ตัว | ผล (ข้อที่แดง) |
|---|---|
| MU-11 ฐาน % = รายการสุดท้ายของ trace (แบบส่ง unitMinor) | ❌ K-19 K-20 |
| MU-2 ปัดลง (floor) | ❌ K-3 K-4 K-6 |
| MU-3 `Math.round` บน float | **รอด 71/71** — ตัวกลายพันธุ์สมมูลในโดเมนนี้: ปลีก ≤ int4 × bp ≤ 1e4 < 2^53 ⇒ ผลคูณทศนิยมลอยตรงเป๊ะ การหารปัดถูกต้อง ⇒ Math.round ให้ผลเท่า half-up เสมอสำหรับค่าบวก (หัวข้อสอบอ้างว่า K-6 จับได้ — ไม่จริง · แจ้งผู้เขียนข้อสอบ ไม่ใช่ช่องโหว่โค้ด) |
| MU-3b ปัดครึ่งคู่ (banker's) | ❌ K-3 K-4 |
| MU-4 ลำดับมิติ ตัวเลือกก่อนคน | ❌ K-9 C-18 |
| MU-14 ลบนอกธุรกรรม (ไม่อะตอม) | ❌ X-4 |
| MU-12 `trips.*` นับเป็นสิทธิ์ต้นทุน | ❌ S-1 S-2 S-8 S-9 A-2 |
| MU-LEAK ข้อความ FORBIDDEN สะท้อนตัวเลขที่เก็บ (ผู้ไม่มีสิทธิ์เห็นตัวเลข) | ❌ S-2 S-8 |
| MU-13 ตรวจแถวก่อนด่านสิทธิ์ | ❌ C-8 C-9 S-9 |
| MU-22 ไม่อ่าน supplierId ซ้ำหลังล็อก | ❌ X-5 · **3/3 รอบ** |
| MU-21 DTO คืน valueBp | ❌ C-2 |
- "ปัดต่อบรรทัดแทนต่อหน่วย": ตัวคิดคืนต่อหน่วย (ไม่มีจำนวนในอินพุต) ⇒ เขียนเป็นตัวกลายพันธุ์ในรอบนี้ไม่ได้ — K-3 ตรึง `costOf(101) × 3 = 153` ไว้ · S1.2 (ผู้คูณจำนวน) ต้องตรึงเอง

## รอบแก้ r1 (ผลผู้ตรวจโค้ดอิสระ `/root/trips-runs/reviews-S1.1a2-code.md` · ผู้คุมสั่ง 20 ธ.ค.)
- **M1 แก้**: `NormalizedSupplierCostRow.currency` (แถวใหม่ = สกุลสินค้า) ร่วมใน `supplierCostContentOf` ⇒ แถวค้างสกุลเก่าไม่ถือว่า "เท่าเดิม" ⇒ บันทึกซ้ำแล้วเขียนสกุลใหม่ (applied:true) · แถวที่ส่ง `currency` สกุลเก่ายังได้ `CURRENCY_MISMATCH` ตามปกติ · `examples` ของแถวสกุลไม่ตรงสินค้า ⇒ `costUnitMinor` และ `shopGetsUnitMinor` null (retail ยังแสดง)
- **ORACLE-EDIT S1.1a2 r1** (อนุมัติเฉพาะเพิ่มข้อ · คอมเมนต์ในไฟล์ข้อสอบ): K-21 (m2: PCT ถูกเลือก + ปลีก NaN/1.5/null ⇒ null ไม่ถอยมิติ) · C-21 (M1/G1: เปลี่ยนสกุลผ่าน `updateProduct` — ถ้าทางจริงไม่ยอม ⇒ เปลี่ยนตรงฐานเป็นฟิกซ์เจอร์) · C-22 (G6) · C-23 (G7 กุญแจ) · S-11 (G5 ด่านจริง: cost.edit หน่วยอื่น · สมาชิกยังไม่ตอบรับ) · F-3 ตัดคอมเมนต์ก่อนตรวจ ⇒ ชุดเป็น 76 ข้อ
- **หนี้ใหม่ (ฝั่ง trips · ไฟล์ต้องห้าม)**: `updateProduct` ควรล็อกสกุลเมื่อมีแถวต้นทุนผู้ให้บริการ (`TripSupplierCost`) แบบ `CURRENCY_LOCKED` ที่ทำกับ TripPrice/TripPriceRule (`trips/products.ts:619–634`)
- **ส่งรอบ b2 (ไม่แก้ในรอบนี้)**: m1 ราคาปลีกของตัวอย่างไม่ไล่แบบ `levelPrice` (เด็ก 70% ของผู้ใหญ่ · แถวราคาไม่ระบุคน) ⇒ ไล่ตามลำดับเดียวกันหรือให้จอเขียน "ไม่มีราคาปกติของประเภทนี้" · m3 `costTx` โยนข้อผิดฐานอื่น (P2028/23514/หลุด) ออกตรง ⇒ ชั้น API/จอ b2 ห้ามส่ง `e.message` ดิบถึงผู้ใช้ (CHECK มี "Failing row contains" ที่มีตัวเลขเงิน)
- **ส่ง S1.2**: ข้อสังเกต 2 — รายการเสริม/รับส่งมี step RETAIL ด้วย ⇒ เรียก `supplierRetailBaseOf` เฉพาะบรรทัด `kind === "SEAT"` (Q14)
