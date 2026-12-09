# wo-notes TRIPS L1.2 รอบ a1 — บริการเรือ/ประเภท/โปรไฟล์ · ร่าง · เผยแพร่ (ไม่มีรอบ) (ผู้สร้าง · 9 ธ.ค. 2569)

ทรี `/root/projects/shark-trips-l2` · กิ่ง `wip/trips-ahead-2` (ฐาน 3850ffca8) · ใบ `ledger/trips-briefs/L1.2.md` + มติรอบ 1–2 + `reviews/L1.2-brief-review.md` · ข้อสอบ `scripts/qc-trips-l1.2a1.mts` (40bc423e2 · ไม่แก้)

## ไฟล์
- `prisma/migrations/20270211000000_liveaboard_l12/{migration.sql,down.sql}` — ALTER TABLE เดียว 3 คอลัมน์ · down = บล็อก DO กันถอย + DROP COLUMN · deploy ด้วย `migrate deploy` ครั้งเดียว (ไม่มีแก้หลัง deploy)
- `prisma/schema/liveaboard.prisma` (3 ฟิลด์ + หัวไฟล์อ้างชื่อ migration)
- `src/lib/modules/trips/liveaboard/deckplan-core.ts` (บริสุทธิ์) · `vessel.ts` · `deckplan.ts`
- `src/lib/core/permissions.ts` (2 คีย์) · `automation/labels.ts` · `webhooks/labels.ts` (คอมเมนต์ spread) · `outbox-consumers.ts` · `trips/index.ts` (บล็อก L1.2)

## การตัดสินใจนอกใบ / ตีความ
1. **รูปผลพลาด**: `{ok:false, code, message, details?}` (VesselFail ของไฟล์ core) — ไม่ใช้ `DepartureFail`/`inTx` ของ resources.ts เพราะรหัสคนละชุด · มีตัวห่อธุรกรรมของตัวเอง `vtx` (แบบ inTx: 40P01/40001 ลองซ้ำ 1 ครั้ง → BUSY · ไม่ส่ง isolation) + ผลพลาดที่ fn คืน ⇒ ย้อนทั้งธุรกรรมเสมอ · ข้อผิดฐานที่รู้จักแปลงด้วย `mapDbError` ที่ชั้นนอก (DRAFT_EXISTS นอก openDraft ⇒ BUSY)
2. **ด่าน**: zod ก่อน (SN-2) แล้วด่านหน่วยแบบ gateUnit แต่คืน `can(action)` ด้วย (ใช้ตรวจ `trips.resource.edit` ตอน resource NEW และตัด `internalNote` ใน VM)
3. **SQL ดิบทุกการเขียนของ 7 ตาราง** (ใส่ tenantId/unitId เอง) — เพื่อให้ข้อผิดฐานพาชื่อ index/constraint จริง (P2002 ของ model API ไม่บอกชื่อ index) · ไม่ใช้ nested write · เวลาเขียน = `date_trunc('ms', now() AT TIME ZONE 'UTC')` · CAS `expectedUpdatedAt` เทียบสตริง ISO มิลลิวินาที (`to_char`) · updatedAt ใหม่ = `GREATEST(now, เดิม + 1ms)` (ไม่ชนค่าเดิม)
4. **mapDbError**: เดินสาย error เก็บทุกสตริง+รหัส · `VESSEL_[A-Z_]+` ในข้อความ ⇒ ตารางตัวกัน (บั๊ก ⇒ null) · ข้อความ "violates RESTRICT setting of foreign key" หรือ 23001 + ชื่อ `_fkey` ⇒ IN_USE (แยกจากตัวกันด้วยชื่อ constraint · MN-9) · 23503 ⇒ NOT_FOUND · 23505 ⇒ ตามชื่อ index (ไม่รู้จัก ⇒ null)
5. **saveDraft รูปผัง (OC-2)**: แถวต้องมี id หรือ tempId อย่างใดอย่างหนึ่ง · แถวใหม่ถือกุญแจ/sortKey เอง ⇒ INVALID_INPUT · id ซ้ำ ⇒ INVALID_INPUT · id ไม่อยู่ในร่าง ⇒ INVALID_INPUT · อ้าง deckId/cabinId ที่ไม่มี ⇒ ORPHAN_ROW (PLAN_INVALID) · เตียงเดิมเปลี่ยนเคบิน ⇒ BERTH_KEY_MOVED (PLAN_INVALID — เพิ่มเองด้วยเมื่อร่างไม่มีฐาน)
   - `everCabinKeys/everBerthKeys` ที่ส่งให้ validatePlan = กุญแจของเรือ "นอกเวอร์ชันนี้" (โปรไฟล์ทุกกุญแจ + เตียงเวอร์ชันอื่น) ลบกุญแจของแถวเดิมในร่างนี้ — ไม่งั้นเคบินที่เพิ่มในร่างรอบก่อนจะโดน KEY_REUSED ปลอมในการบันทึกครั้งถัดไป
   - โหมด IMAGE: กล่องเคบิน/พื้นที่ต้อง `x+w ≤ 1000 · y+h ≤ 1000` (ต่อพัน) ⇒ INVALID_INPUT · โหมด LIST: เซิร์ฟเวอร์ตั้ง layout `{x:0,y:ลำดับ,w:1,h:1}` เรียง sortOrder
   - เคบินใหม่ ⇒ โปรไฟล์ใหม่ (`ensuite=false` · ไม่มีรูป/ข้อมูล) · ลบเคบินในร่าง ⇒ โปรไฟล์คงไว้ (ล้างตอนทิ้งร่าง)
   - ลำดับเขียน: ลบเตียง → ลบเคบิน → ดาดฟ้าใหม่/แก้ → รหัสชั่วคราว `~i~id` ของเคบินที่เปลี่ยนรหัส → แก้เคบิน (รวมย้ายดาดฟ้า) → ลบดาดฟ้า → โปรไฟล์+เคบินใหม่ → รหัสชั่วคราวเตียง → แก้เตียง → เตียงใหม่ · แก้เฉพาะแถวที่ค่าเปลี่ยน
6. **คีย์กันซ้ำ**: hash = sha256(ชนิดคำขอ + JSON เรียงคีย์ของอินพุต ยกเว้น unitId/idempotencyKey · รวม expectedRevision) · คอลัมน์เดียวต่อเวอร์ชัน ใช้ร่วม saveDraft/applyTemplate/publish (คีย์เดียวข้ามชนิด ⇒ IDEMPOTENCY_MISMATCH) · ลำดับ: สถานะร่าง → คีย์ → revision (saveDraft) · publish: คีย์ (ตอบซ้ำได้แม้เผยแพร่แล้ว) → NOT_DRAFT → STALE (มติรอบ 2 ข้อ 2)
7. **applyTemplate ประเภท (MN-12 · มติรอบ 2 ข้อ 9)** — ตีความ "เรือยังไม่มีประเภท" = ไม่มีประเภทผูกลำนั้น (ไม่นับประเภทใช้ร่วมของหน่วย): ไม่ส่ง cabinTypeId + เรือไม่มีประเภทของตัวเอง ⇒ สร้าง `STD` (มาตรฐาน/Standard · ไม่มีราคา) ผูกลำนั้นในธุรกรรมเดียว · มีของตัวเอง ACTIVE ตัวเดียว ⇒ ใช้ตัวนั้น · หลายตัว ⇒ INVALID_INPUT · มี STD ของลำนั้นที่ ARCHIVED ⇒ INVALID_INPUT · ส่ง cabinTypeId ARCHIVED ⇒ INVALID_INPUT · ไม่พบ/ของลำอื่น ⇒ PLAN_INVALID (CABIN_TYPE_UNKNOWN/OTHER_VESSEL)
   - แม่แบบ: canvas GRID 12 คอลัมน์ × ceil(N/6) แถว · เคบินละ 2×1 ช่อง 6 ต่อแถว · รหัสเตียง "1","2"
8. **openDraft**: Vessel FOR SHARE (MJ-3) → มีร่าง ⇒ คืนตัวเดิม · เรือ ARCHIVED ⇒ VESSEL_ARCHIVED · INSERT ใต้ SAVEPOINT — ชน `_draft_key` หรือ `_vesselId_version_key` (สองคนคิด max+1 เดียวกัน) ⇒ อ่านร่างที่อีกธุรกรรม commit แล้วคืน `created:false` (D-4) · fromVersionId รับ PUBLISHED/RETIRED/ร่างของลำนี้ (ของลำอื่น ⇒ NOT_FOUND)
9. **discardDraft**: ลบโปรไฟล์ของเรือที่ "ไม่มีเคบินใดอ้าง" หลังลบลูก (= ไม่เคยอยู่ในเวอร์ชันอื่น + ล้างโปรไฟล์กำพร้าจากเคบินที่ลบระหว่างร่าง) · ถือ Vessel FOR UPDATE จึงไม่มีร่างอื่นแทรก
10. **publishVersion a1**: วันเริ่มใช้เทียบวันนี้ตามเขตเวลาหน่วย (`utcToLocal(g.tz)`) · `EFFECTIVE_NOT_AFTER` ตรวจในบริการก่อน (ตัวกัน/unique เป็นด่านสุดท้าย) · validatePlan ERROR ใด ⇒ PLAN_INVALID (W28 ไม่บล็อก → ลง `impactReport.warnings`) · รอบให้ย้ายตาม §4.1 + MJ-2 (ไม่ CANCELLED รวม CLOSED · ยังไม่เริ่ม · ไม่มีแถว `TripDepartureClose`) ⇒ `REPOINT_NOT_READY {departureIds}` · `pin` ไม่ว่างขณะไม่มีรอบให้ย้าย ⇒ INVALID_INPUT (MN-6)
    - `impactReport` a1 = `{fromVersionIds, toVersionId, effectiveFrom, computedAt, before:{departures}, after:{departures:0}, departures:[], warnings}` — **ยังไม่นับ bookings** (a2 นิยามเต็ม)
    - event payload `{vesselId, versionId, effectiveFrom, unitId}` · idempotencyKey ของ outbox = `trips.deckplan.published:<versionId>`
11. **updateVessel**: m4 ตรวจเฉพาะ PUBLISHED (MN-10 เบี่ยงตั้งใจ) · W28 = `warnings[{code:"W28"}]` เทียบกับ sellableBerthCount สูงสุดของ PUBLISHED · เปลี่ยน/ปลดทรัพยากรเมื่อมีรอบอนาคต ⇒ VESSEL_IN_USE · resource NEW ต้องมี `trips.resource.edit`
12. **setVesselStatus ARCHIVED**: รอบอนาคตไม่ CANCELLED ⇒ VESSEL_IN_USE · สินค้าที่ผูกเรือ ⇒ `warnings[PRODUCT_LINKED]`
13. **copyVessel**: ไม่ระบุ fromVersionId = PUBLISHED ล่าสุด → ร่าง → ผังว่าง · คัดลอกประเภทเฉพาะเรือ "ทุกตัว" (ทุกสถานะ) เป็นประเภทใหม่ผูกลำใหม่ ไม่เอา basePriceMinor/currency · โปรไฟล์ใหม่เฉพาะเคบินของเวอร์ชันที่คัดลอก (คัดรูป/features/ensuite/internalNote) · sortKey คัดตาม (กุญแจใหม่) · ล็อกเรือต้นทาง FOR SHARE
14. **updateCabinType**: ล็อกเรือปลายทาง (ถ้าย้าย) FOR SHARE ก่อนแถวประเภท FOR UPDATE · ตรวจเคบินอ้างก่อน (ตัวกันเป็นด่านสุดท้าย) · ราคา: ส่ง basePriceMinor ไม่ส่ง currency ⇒ THB
15. **listCabinTypes**: รับ `includeArchived?` เพิ่ม (false = เฉพาะ ACTIVE · ไม่ส่ง = ทั้งหมด)

## ข้อขัด ข้อสอบเพื่อนบ้าน ↔ ใบ/สัญญา L1.2 (หยุด · ไม่แก้ข้อสอบ)
`qc-trips-l1.1` ตรึงสภาพ "ก่อนมี L1.2" ไว้ 4 ข้อ (ผล 100/104) — แดงโดยเลี่ยงไม่ได้เมื่อทำตามสัญญา L1.2 (ต้อง ORACLE-EDIT ของผู้คุม):
- **MG-1** (`qc-trips-l1.1.mts:694`): โฟลเดอร์ที่ชื่อมี `liveaboard` ต้องเป็น `[20270210000000_liveaboard, 20270210010000_liveaboard_b]` ตรงตัว — ชื่อที่สัญญากำหนด `20270211000000_liveaboard_l12` (SN-9 · MG-1 ของ a1) มีคำ liveaboard
- **MG-3** (`:162–:170` COLS): VesselDeckPlanVersion ต้องไม่มีคอลัมน์นอกใบ L1.1 — 3 คอลัมน์ใหม่ (§2.0 · OQ10) = "นอกใบ"
- **P0-4** (`:610`) และ **ST-4** (`:1458`): "ไม่มีสิทธิ์ trips.vessel.*" — ใบ §5 + SN-8 บังคับ 2 คีย์ (ST-4 เขียนเองว่า "เสนอให้ L1.2")
- ข้อเสนอ ORACLE-EDIT: MG-1 ยอมชื่อ l12 · MG-3 เพิ่ม `revision I false` `lastIdemKey T true` `lastIdemHash T true` · P0-4/ST-4 คาด `[trips.vessel.edit, trips.vessel.publish]`

## หนี้ / สิ่งที่ a2 ต้องรู้
- `vtx` + `lockVessel` + `readPlanRows` + `insert*` + `checkFiles` อยู่ใน `vessel.ts` (deckplan.ts import ทางเดียว · ไม่มีวง) — a2 ใช้ต่อได้
- `departuresToRepoint` (deckplan.ts) = นิยาม §4.1 + MJ-2 แล้ว (ไม่รวมเงื่อนไข `deckPlanVersionId ≠ E(localDate)` แบบทั่วไป — a1 ใช้ "≠ เวอร์ชันนี้" เพราะ XH-3 ทำให้ E(d ≥ eff) = เวอร์ชันนี้เสมอ) · เพดาน LIMIT 301 (เผื่อ REPOINT_TOO_MANY)
- publish ล็อก Vessel FOR UPDATE ก่อนแถวเวอร์ชันแล้ว (MJ-3) · a2 ต่อชั้น 1a/1c หลังจุด `departuresToRepoint` ได้เลย
- `impactReport` a1 ไม่มี bookings/รายรอบ — a2 ต้องนิยามเต็มตาม §4.1 (+ MN-7 ตัดเลขจองตามสิทธิ์)
- คอลัมน์ `revision/lastIdem*` แช่แข็งหลังเผยแพร่ ⇒ retireVersion ห้ามเขียน (MJ-4) · `retireVersion` กันซ้ำด้วยสถานะ
- `loadDeckPlanVM.checklist.repointReady = null` (a2 ใส่สรุปผลกระทบโดยประมาณ) · `getVessel.staleDepartureCount = null` (a2)
- OQ14 (`setResourceActive` ปิด BOAT ที่ผูกเรือ ⇒ RESOURCE_IN_USE) ยังไม่ทำ — อยู่ในรายการไฟล์ a2 (`resources.ts`)
- หนี้ส่งต่อ L1.3 (MJ-3): สร้างรอบ Liveaboard ต้องล็อก `Vessel` FOR SHARE ก่อนคำนวณ E และ INSERT รอบ

## รอบแก้เดียว (มติผู้คุม รอบ 3 · 9 ธ.ค. 2569)
1. MJ-A: `saveDraft`/`applyTemplate` ⇒ `VESSEL_ARCHIVED` เมื่อเรือไม่ ACTIVE (หลัง `draftGuards` — replay ยังตอบได้) · `openDraft` ตรวจสถานะเรือก่อนหาร่างเดิม (ARCHIVED ⇒ `VESSEL_ARCHIVED` ทั้งมี/ไม่มีร่าง) · `discardDraft` ไม่เปลี่ยน (ทิ้งร่างค้างของเรือ ARCHIVED ได้)
2. MJ-B: `copyVessel` — `fromVersionId` ต้อง PUBLISHED/RETIRED (ร่าง ⇒ `INVALID_INPUT`) · ไม่ระบุ = PUBLISHED ล่าสุด · ไม่มีเวอร์ชันเผยแพร่ ⇒ เรือ + ประเภทเฉพาะเรือ + ร่างว่าง v1 (ไม่อ่านร่างต้นทาง)
3. mn-3: `publishVersion` — ไม่มีเตียง `sellable` เลย (รวมผังว่าง) ⇒ `PLAN_INVALID` `details.issues=[{level:ERROR, code:NO_SELLABLE_BERTH}]` (ตรวจหลัง validatePlan · plan-core ไม่แก้)
4. mn-1 `mapDbError` จับตัวกันเฉพาะ "ข้อความหลัก" (pg `message` ที่มี SQLSTATE คู่ · `originalMessage` · "Message: `…`") ที่ขึ้นต้น `VESSEL_*` · mn-2 23503: "update or delete on table" ⇒ IN_USE · ชื่อ `Vessel*_fkey` ⇒ NOT_FOUND · อื่น ⇒ null (throw) · mn-4 `lengthM` ทศนิยม ≤ 2 หลัก · mn-5 `openDraft` จับ 23505 เฉพาะ `_draft_key`/`_vesselId_version_key` (`isDraftRaceUnique`) · mn-6 `bumpDraft` 0 แถว ⇒ `NOT_DRAFT` (abort ย้อนธุรกรรม) · mn-8 `updateCabinType` ประเภทเฉพาะเรือที่รหัสซ้ำประเภทใช้ร่วมของหน่วย ⇒ `DUPLICATE_CODE`
