# wo-notes TRIPS L1.1 — migration liveaboard (ผู้สร้าง · 9 ธ.ค. 2569)

ทรี `/root/projects/shark-trips-l2` · กิ่ง `wip/trips-l1.1` (แตกจาก `wip/trips-briefs-ahead`) · ใบ `ledger/trips-briefs/L1.1.md` (ร่าง 2 + มติรอบ 1–2) · ข้อสอบ `scripts/qc-trips-l1.1.mts` (f8b57b6be · ไม่แก้)

## เกณฑ์รับเพิ่ม (ใบ §8 ท้าย)
- **(ก) FK ทางไหน**: ทาง Prisma ทั้ง 9 ตัว — relation ผสมใน `liveaboard.prisma` (Prisma 7.8 รับฟิลด์ซ้อนหลาย relation · `tenantId`/`unitId` ใช้ร่วมหลาย relation) · `onDelete: Restrict, onUpdate: NoAction` · `migrate diff` หลังลงไม่เสนออะไรกับ Vessel*/TripUnit/TripDeparture นอกรายการ "ห้ามรับ DROP" (MG-13 เขียว) · ไม่มี FK SQL มือ
  - ประเภทเคบิน `vesselId?` ⇒ relation ต้องเป็น optional (`Vessel?`) · FK MATCH SIMPLE (null ข้าม) ตามใบ
- **(ข) ผล E (sweep)**: `sweepPendingDeletes` ลบร้าน P (ผังเผยแพร่ + RETIRED + ร่าง + ประเภทผูกเรือ) หมดใน **รอบแรก** ของ `purgeTenantRows` (ลำดับ scope.ts ลูกก่อนแม่) — PG-5 เขียว

## การตัดสินใจนอกใบ / ตีความ
1. `photoFileIds` 3 ตาราง: Prisma ออก `TEXT[]` แบบ nullable เสมอ ⇒ เติม `NOT NULL` มือใน CREATE TABLE (แบบ `crm.prisma:1166`) · `@default([])` ใน schema · migrate diff ไม่เสนอ drift
2. ชื่อ CHECK นอกชุดค่า: `Vessel_code_check` `Vessel_maxGuests_check` `Vessel_licenceCapacity_check` `Vessel_grossTonnage_check` · `VesselCabinType_code_check` `_price_currency_check` `_basePriceMinor_check` `_currency_check` · `VesselDeckPlanVersion_version_check` `_published_fields_check` `_retiredAt_check` `_berthCount_check` (เพิ่ม ≥ 0) `_sellableBerthCount_check` · `VesselDeck_sortOrder_check` · `VesselCabin_sortOrder_check` · `VesselBerth_sortOrder_check` `_sortKey_check`
3. ชื่อ trigger (ข้อสอบปล่อยอิสระ): `VesselDeck_plan_guard` `VesselCabin_plan_guard` `VesselBerth_plan_guard` · `VesselDeckPlanVersion_guard` · `VesselCabinType_no_delete`
4. ข้อความผิดของตัวกัน (ERRCODE 23001 ทุกตัว): G2/G3/V1/V2/V4/V5/XH-5 = `VESSEL_PLAN_LOCKED: …` · V3 = `VESSEL_PLAN_COUNT_MISMATCH` · G6 = `VESSEL_CABIN_TYPE_OTHER_VESSEL` · ลบประเภท = `VESSEL_CABIN_TYPE_NO_DELETE` · XH-2 = `VESSEL_PLAN_BASE_OTHER_VESSEL` · XH-3 = `VESSEL_PLAN_EFFECTIVE_NOT_AFTER`
   - ⚠️ PG 18 รายงาน FK `ON DELETE RESTRICT` ด้วย SQLSTATE **23001** (restrict_violation) เหมือนตัวกัน — แยกด้วยคำ `VESSEL_PLAN_LOCKED`/`VESSEL_*` ในข้อความเท่านั้น (service L1.2 ต้องอ่านข้อความ ไม่ใช่รหัสอย่างเดียว)
5. ตัวกันเวอร์ชันแม่ที่ไม่มีจริง (versionId ผิด) ⇒ ปล่อยให้ FK ผสมปฏิเสธ (ไม่ยก LOCKED)
6. มติรอบ 2 ข้อ 4 (XH เป็นด่าน) — ทำในฐานแล้ว: **XH-2** (`basedOnVersionId` ต้องเป็นเวอร์ชันของเรือเดียวกัน · ตอน INSERT/แก้ในร่าง) · **XH-3** (เผยแพร่ได้เมื่อ `effectiveFrom` ไม่ก่อนวันเริ่มใช้ของ PUBLISHED ล่าสุด — ใช้ `<` เพราะวันเดียวกันชน unique 23505 อยู่แล้ว ⇒ ผลรวม = "หลังกว่าเท่านั้น" และ CK-7 ยังได้ 23505) · **XH-5** (`retiredAt` ตั้งได้เฉพาะตอน PUBLISHED→RETIRED · แก้ไม่ได้หลังจากนั้น · ร่างตั้งไม่ได้)
   - **XH-4**: ใช้ทางหนีแบบ agency ตรงตัว (GUC หรือร้านของแถว PENDING_DELETE) ตามมติ · หนี้แพลตฟอร์ม: ร้าน PENDING_DELETE ลบผังบางส่วนแล้ว `cancelTenantDeletion` ⇒ ผังเผยแพร่ไม่ครบ/berthCount ≠ จริง (proposal XH-4 ยังรายงาน "ช่องโหว่ยังเปิด" — ตั้งใจ)
   - **XH-1 ไม่ได้ผูก (ข้อขัด ดูด้านล่าง)** · XH-6 = L1.2 ตามมติ
7. `validatePlan` เพิ่ม 2 code นอกรายการ OC-3: `CABIN_TYPE_UNKNOWN` (ประเภทไม่อยู่ใน cabinTypes ที่ส่งมา) · `CABIN_TYPE_OTHER_VESSEL` (ประเภทผูกเรือลำอื่น — คู่กับ G6) · ไม่กระทบแผนที่ถูก
   - ชนิดเตียง: `EXTRA` ใส่ได้ทุกเคบิน (ไม่นับในการเทียบ bedType) · DOUBLE = DOUBLE_HALF×2 พอดี · TWIN_OR_DOUBLE = SINGLE×2 หรือ DOUBLE_HALF×2 · TWIN = SINGLE ทั้งหมด · BUNK = UPPER/LOWER ทั้งหมด · MIXED = ไม่ตรวจ
   - `diffPlans` คืนเพิ่ม `cabinKey baseBerthId nextBerthId changed[]` (ให้ตัวตรวจผลกระทบ L1.2)
8. json-schemas: `cols/rows` 1–1000 · ตำแหน่ง `x y w h` 0–1000 (ใบ "int ≥ 0" + เพดานต่อพันของโหมด IMAGE) · `areas` ≤ 50 รายการ + key ไม่ซ้ำ · `windowKind` = ข้อความ 1–40 (ใบไม่ให้ชุดค่า) · `sizeSqm` > 0 ≤ 1000
9. ค่าตั้ง: `tripEntitiesWithRows` ค่าเริ่ม `scopes` = VESSEL PRODUCT DEPARTURE (เดิม PRODUCT DEPARTURE) ⇒ `entitiesOfUnit` (UNIT/TENANT deeperPairs · RESET_ALL) นับเรือที่มีค่าตั้งด้วย · เพิ่ม `opts.vesselId` สำหรับ deeperPairs ชั้น VESSEL (สินค้า vesselId ตรง · รอบ vesselId ตรง หรือรอบไม่ระบุเรือแต่สินค้าระบุเรือนั้น — แบบ locateMany)
10. seed (`seed-trips-qc.mts` บล็อก `── L1.1 liveaboard ──`): ใบนี้ไม่มีบริการเรือ ⇒ seed เขียนตรงตารางผังด้วย prisma (ต่างจากบล็อก T0.x ที่ผ่าน facade) · ตรวจแผนด้วย `validatePlan` + ยอดเต็มลำก่อนเขียน · รันซ้ำ = อ่านทั้งต้นไม้เทียบ (ตรง ⇒ ไม่เขียน · ต่าง ⇒ ล้างเฉพาะต้นไม้ของเรือ seed id ตายตัวด้วย `SET LOCAL shark.ledger_purge='on'` แล้วสร้างใหม่ใน tx เดียว)
    - ภาพไม่มี v1 ⇒ seed เริ่มที่ v2 (`effectiveFrom 2027-01-01` · `publishedAt 2026-10-01` = ค่าฟิกซ์เจอร์ ไม่มีในภาพ) · รหัสเรือ `MV-AE` · ชื่อ en "MV Andaman Explorer" · ดาดฟ้า บน/หลัก/ล่าง · canvas GRID 12×2 · ensuite = true ทุกเคบิน · features: D {sizeSqm 12} · S5 {sizeSqm 8, windowKind "ช่องกลม"} (ภาพ 09) — ค่าที่ภาพไม่บอกเป็นค่าฟิกซ์เจอร์
    - `trips-expected.json` เพิ่ม `liveaboard {unitId, vesselId, cabinTypeIds, versionIds}`
11. `vessel_cabin_type_guard` มีสาขา UPDATE (XH-1) อยู่ในฟังก์ชันแล้ว แต่ **ไม่ผูก trigger UPDATE** — เปิดใช้ = migration ต่อท้ายบรรทัดเดียว `CREATE TRIGGER … BEFORE UPDATE OF "vesselId" ON "VesselCabinType" …` หลังผู้คุมแก้ MG-8

## ข้อขัด ใบ/มติ ↔ ข้อสอบ (หยุดข้อนั้น · ไม่แก้ข้อสอบ)
- **CK-3** (ข้อสอบผิด): ใช้ `eq(…, ["23514", REJ, REJ, REJ, REJ])` (เทียบตรงตัว) แทน `expectCodes` ⇒ ค่า "REJ" ไม่มีทางเกิดจาก `codeOf` · ผลจริง `["23514","23514","23514","23001","23001"]` = ปฏิเสธครบทุกขั้นตามเจตนา
- **CK-10 · GD-17 ขั้นสุดท้าย** (ข้อสอบผิด): คาด FK RESTRICT = `23503` แต่ PG 18 (ฐานเลน `18.7`) รายงาน `ON DELETE RESTRICT` เป็น **23001** restrict_violation (`NO ACTION` เท่านั้นที่ได้ 23503 — ทดลองบน temp table ในฐานเลน) · ใบ §2 + MG-6 บังคับ RESTRICT (`confdeltype = 'r'`) ⇒ ทำให้เขียวทั้งคู่ไม่ได้ · ผลจริง CK-10 `["23505","23001","23001","23001","",""]` · GD-17 `[…,"23001"]` (ข้อความ "violates RESTRICT setting of foreign key" ไม่มี VESSEL_PLAN_LOCKED)
- **PL-8** (ข้อสอบผิด): เปลี่ยนรหัส D2 เป็น "D2-ใหม่" ในแผน next แล้วเรียก `k(n, "D2")` ⇒ `cabOf` โยน "ไม่มีเคบิน D2" ก่อนเทียบผล
- **XH-1** (ใบ/มติขัดกันเอง + ข้อสอบ): มติรอบ 2 ข้อ 4 ให้ XH-1 เป็นด่าน แต่ข้อ 3 + ใบ §3.4 + MG-8 ตรึง `vessel_cabin_type_guard` เป็น BEFORE DELETE เท่านั้น และห้าม trigger อื่นบน 7 ตาราง ⇒ เลือกให้ MG-8 เขียว (ข้อสอบ = สัญญา) · ทางแก้: ผู้คุม ORACLE-EDIT MG-8 (ยอม `VesselCabinType:vessel_cabin_type_guard:ROW:BEFORE:DU`) + migration ต่อท้ายผูก trigger UPDATE (ฟังก์ชันพร้อมแล้ว)

## ชุดเพื่อนบ้านที่พลิกตามคาด (มติรอบ 2 ข้อ 5 — ORACLE-EDIT ของผู้เขียนข้อสอบ ยังไม่ลง)
- `qc-trips-t0.1` 95/96 — **RS-5** ได้ `VESSEL:NOT_FOUND:NOT_FOUND` (id เรือที่ไม่มีจริง · ชั้นรองรับแล้ว) แทน `VESSEL:VALIDATION:SCOPE_UNSUPPORTED`
- `qc-trips-a1.1` 123/125 — **S-8** (`SUPPORTED_SCOPES` มี "VESSEL") · **RS-5** (VESSEL id ไม่มีจริง ⇒ `NOT_FOUND:NOT_FOUND`)
- อื่นเขียวเท่าเดิม: `t0.4` 107/107 · `p0.1` 56/56 · `t1.4b` 112/113 (T5-6 ข้าม · เท่ารอบ a)
- ⚠️ ฐานก่อนสร้าง (baseline) ของ a1.1/p0.1/t1.4b ในเลนนี้ปนเพราะแก้ scope.ts ระหว่างรัน (ทะเบียนมี Vessel* แต่ client ยังไม่ generate) — ไม่ใช้เทียบ · t0.1 96/96 · t0.4 107/107 ก่อนแก้ = ฐานจริง

## หนี้ส่งต่อ (เพิ่มจากใบ §9.2)
- L1.2: อ่านข้อความผิดตัวกันแยกจาก RESTRICT (รหัส 23001 ซ้ำ) · XH-1 ถ้ายังไม่ผูก trigger ให้ service ห้ามแก้ `vesselId` ของประเภทที่มีเคบินอ้าง · XH-6
- แพลตฟอร์ม: XH-4 (ยกเลิกการลบร้านหลังลบผังบางส่วน)
