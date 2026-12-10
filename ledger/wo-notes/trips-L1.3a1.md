# wo-notes · TRIPS L1.3 รอบ a1 (ผู้สร้าง) — ผูกสินค้ากับเรือ · รอบ Liveaboard พร้อมเตียง · ด่านโหมดเตียง

ใบ `ledger/trips-briefs/L1.3.md` §2 + มติผู้คุม รอบ 1 (M1 M5 m1–m9) + รอบ 2 (ข้อ 1–6) · ข้อสอบ `scripts/qc-trips-l1.3a1.mts` (SN-1…SN-8) · กิ่ง `wip/trips-l1.3` จากหัว `35a5b2a85`

## ไฟล์
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `src/lib/modules/trips/liveaboard/trips.ts` (ใหม่) | `setProductVessel` (SN-1) + ตัวช่วยของทางสร้างรอบ: `productVesselIdTx` (อ่าน vesselId ไม่ล็อก) · `lockBerthVesselTx` (Vessel FOR SHARE → `publishedOf`) · `berthUnitsOf` (`unitsForVersion` + นับ FREE) · `insertTripUnitsTx` (unnest คำสั่งเดียว หลายรอบได้) · `planRowsMany` (แคชต่อเวอร์ชัน) |
| `departures.ts` | `createDeparture` capacity optional + ตัดสินโหมดด้วย vesselId · `createBerthDeparture` ใหม่ · `insertDepartureTx` รับ `berth?` (ไม่ส่ง = data เดิมทุกคีย์) · `materializeChunkTx` โหมดเตียง · `MaterializeConflict.reason` + `NO_DECKPLAN` `MIN_OVER_CAPACITY` `VESSEL_NOT_FOUND` · `setDepartureCapacity` เงื่อนไข `"deckPlanVersionId" IS NULL` + ตัวแยกเหตุ `BERTH_MODE` · M1 อ่าน vesselId ซ้ำหลังล็อกสินค้าทั้งทางนับที่นั่งและทางเตียง |
| `departures-core.ts` | รหัสใหม่ 5 ตัว + ข้อความไทย |
| `capacity.ts` | 4 คำสั่งเพิ่มตัวนับ (`holdSeatsSql` `holdFromReservedSql` `moveInSql` `reserveSeatsSql`) + `AND "deckPlanVersionId" IS NULL` · ตัวแยกเหตุ `isBerthModeTx` (อ่านใต้ 1a ของผู้เรียก) ⇒ `SLOT_CLOSED {reason:"BERTH_MODE"}` ก่อนเหตุอื่น · `joinWaitlistTx` `offerWaitlistTx` ตรวจหลังล็อก 1a ก่อนด่านอื่น · `offerNextInTx` มีแถวรอ + รอบโหมดเตียง ⇒ ไม่เสนอเงียบ ๆ (ไม่ล้มธุรกรรมที่ปล่อยที่) · ข้อความ `REASON_TH.BERTH_MODE` |
| `products.ts` | `publishProduct`: สินค้าที่ `vesselId` ไม่ว่าง ⇒ `BAD_STATE` ข้อความ "ทริป Liveaboard ยังเปิดขายไม่ได้จนกว่าระบบขายเตียงจะพร้อม" (ก่อนด่านครบเนื้อหา) |
| `liveaboard/deckplan.ts` | `export` ให้ `publishedOf` เท่านั้น |
| `trips/index.ts` | บล็อก `// TRIPS L1.3 ▸ … ◂` ส่งออก `setProductVessel` + ชนิดผล |

## ลำดับล็อก (ให้ผู้คุม ORACLE-EDIT CC §D.5 แถว "สร้างรอบ Liveaboard")
- รอบเดียว: อ่าน vesselId ไม่ล็อก (ก่อนเปิด tx) → **Vessel FOR SHARE** → เวอร์ชัน PUBLISHED (ไม่ล็อก) → **TripProduct FOR SHARE** (`sellableOptionInTx` เดิม) → อ่าน vesselId ซ้ำ (≠ ⇒ BUSY) → **TripResource FOR SHARE เรียง id ครั้งเดียว** (เรือ ∪ ผู้ใช้ส่ง) → E(localDate) + `readPlanRows(E)` (ไม่ล็อก) → INSERT รอบ → TripResourceUse → INSERT TripUnit → outbox/audit
- กฎซ้ำต่อช่วง: อ่าน vesselId (ใน tx ไม่ล็อก) → Vessel SHARE → TripProduct SHARE → อ่านซ้ำ → TripSchedule (advisory + FOR UPDATE) → TripResource SHARE (กฎ ∪ เรือ) → E ต่อวัน + ผังทุกเวอร์ชันที่ใช้ในช่วง (อ่านครบก่อน INSERT แรก) → ต่อวัน: INSERT รอบ → TripResourceUse (ใต้ savepoint ต่อวัน) → ท้ายช่วง INSERT TripUnit ของทุกรอบในคำสั่งเดียว
- ทางนับที่นั่ง (สินค้าไม่ผูกเรือ): ลำดับล็อกเดิม · เพิ่มเฉพาะคำสั่งอ่านไม่ล็อก (vesselId ก่อน tx 1 ครั้ง + หลังล็อกสินค้า 1 ครั้ง · กฎซ้ำ 2 ครั้งต่อช่วง)
- ไม่ส่ง isolation · ไม่เรียก repoint หลังสร้าง (OQ1) — X-1 X-2 X-3 เขียว

## การตัดสินใจนอกใบ
1. **ลำดับใน tx รอบเดียว**: ทำตามข้อความผู้คุม (V → สินค้า → อ่านซ้ำ → ทรัพยากร → หา E) ไม่ใช่ลำดับใน §2.2 (E ก่อนสินค้า) — ทั้งสองแบบอ่าน Vessel* เสร็จก่อน INSERT แรก · ผลต่าง: เมื่อมีหลายเหตุพร้อมกัน `RESOURCE_*`/`NOT_FOUND` สินค้าออกก่อน `NO_DECKPLAN`
2. **สินค้าไม่พบ + ไม่ส่ง capacity** ⇒ `NOT_FOUND` ทันที (ก่อน tx) — เพื่อให้ร้าน B ที่ใช้สินค้า A ได้ NOT_FOUND ไม่ใช่ INVALID_INPUT (T-1) · สินค้าไม่พบแต่ส่ง capacity = ทางเดิมทุกประการ (ลำดับรหัสเดิม)
3. **ผังที่มีผลมีเตียงขายได้ 0** ⇒ รอบเดียว `NO_DECKPLAN` ข้อความ "ไม่มีเตียงที่ขายได้" · กฎซ้ำ conflict `NO_DECKPLAN` (ไม่สร้างรอบความจุ 0)
4. **เรือของสินค้าไม่อยู่ในร้าน/หน่วยนี้ (ข้อมูลผิด · รอบ 2 ข้อ 3)**: รอบเดียว ⇒ `NOT_FOUND` + audit `trips.departure.create_blocked` (TripProduct · `{reason:"VESSEL_NOT_FOUND", vesselId}`) · กฎซ้ำ ⇒ conflict ต่อวัน `VESSEL_NOT_FOUND` + audit `trips.schedule.materialize` เดิม (เพิ่ม `vesselId capacityFrom reasons`)
5. **กฎซ้ำบนเรือ ARCHIVED / ไม่ผูกทรัพยากร (OC-3)**: เลือกแบบผลพลาดทั้งช่วง (`VESSEL_ARCHIVED`/`VESSEL_NO_RESOURCE`) — ช่วงแรก ⇒ คืนผลพลาด · ช่วงถัดไป ⇒ `stoppedBy`
6. **ทางล้ม "ที่ไม่พอ" ก่อนคำสั่งตัวนับ** (`phase1HoldInTx` · `agentHoldInTx` เช็ก publicLeft ก่อน SQL): เส้นทางล้มเท่านั้นอ่าน `deckPlanVersionId` แล้วตอบ `BERTH_MODE` แทน `SOLD_OUT` (ทางสำเร็จไม่มีคำสั่งเพิ่ม)
7. **`offerWaitlistTx` บนรอบโหมดเตียง ⇒ throw `SLOT_CLOSED BERTH_MODE`** (ก่อนด่านหมดอายุแถว) · `offerNextInTx` (เรียกจากทางปล่อยที่) ⇒ ไม่เสนอเงียบ ๆ ไม่ลง sink (ไม่ให้ตัวกวาด/คืนที่ล้มหรือส่ง ops ทุกครั้ง)
8. `setProductVessel`: ค่าเดิม ⇒ ok + คำเตือนของเรือ (ไม่เขียน) · อ่านซ้ำแล้ว vesselId ≠ ที่อ่านก่อนล็อก ⇒ `BUSY` (ล็อกเรือเดิมผิดลำ) · ปลด (null) ไม่มีคำเตือน · `NO_PUBLISHED_PLAN` = ไม่มีเวอร์ชัน PUBLISHED เลย (ไม่ดูวันเริ่มใช้)
9. ประตูสิทธิ์ของ `setProductVessel` เขียนในไฟล์ใหม่ (แบบ `gateUnit` · สิทธิ์ `trips.product.edit`) เพราะ `gate` ของ products.ts ไม่ส่งออกและแตะได้เฉพาะ `publishProduct`
10. `publishProduct` ใส่เหตุ `BERTH_SALE_NOT_READY` ไม่ได้ (`Fail` ของ products-core ไม่มี details · ไฟล์นอกขอบเขต) — ใช้ข้อความไทยแทน (OC-5)
11. import วง `departures.ts → liveaboard/trips.ts → liveaboard/deckplan.ts → departures.ts` (ใช้ในฟังก์ชันเท่านั้น ไม่มีการใช้ระดับโมดูล · fitness ไม่มีกฎวง) — ทางเลี่ยงคือคัด SQL ของ `publishedOf` ซ้ำ ซึ่งขัด SN-8

## หนี้
- **m4 / รอบ 2 ข้อ 5 (jobs.ts ต้องห้าม)**: งานรายวันกับกฎซ้ำของสินค้าที่เรือ ARCHIVED/ไม่ผูกทรัพยากร ⇒ ผลพลาดซ้ำทุกวันจนร้านพัก/แก้กฎ · วันไม่มีผัง/เรือไม่อยู่ในหน่วย ⇒ conflict + audit materialize ทุกครั้งที่งานรายวันเปิด tx ช่วงนั้น (ช่วงที่มีรอบครบทุกวันข้ามโดยไม่เปิด tx แต่วันที่ข้ามเพราะไม่มีผังทำให้ช่วงนั้น "ไม่ครบ" ตลอด)
- `runWaitlistOffers` (jobs.ts) เลือกรอบโหมดเตียงที่มีแถว WAITING ทุกรอบงาน → `offerWaitlistTx` ⇒ SLOT_CLOSED ลงรายงานล้ม (แถวแบบนี้เกิดจากทางปกติไม่ได้แล้ว เพราะ join ถูกกัน — มีได้จากข้อมูลเก่า/มือ) · L1.4 ตัดสินชะตาแถวพวกนี้
- `grantFromBlockInTx` (quota.ts · แม่แบบโควตาเอเจนซี่) บนรอบโหมดเตียงที่ `granted > 0` ⇒ throw `SLOT_CLOSED BERTH_MODE` ทั้งคำขอ (ไม่ข้ามรอบ) · แก้ใน quota.ts ไม่ได้ (ต้องห้าม)
- `TripSchedule.capacity` ยังบังคับใน `createSchedule` (ไม่แก้ตามใบ) — ค่าไม่ถูกใช้กับสินค้าที่ผูกเรือ · จอ (รอบ b) ควรซ่อน/ส่งค่าใดก็ได้
- `updateDeparture.minPax` เทียบ capacity เดิม (ถูกตามใบ §2.3)

## สิ่งที่ a2 / L1.4 / ผู้คุม ต้องรู้
- **a2**: สินค้าที่ผูกเรือรู้ได้จาก `productVesselIdTx` (อ่านไม่ล็อก) · ตรวจประเภทเคบินตามเรือของสินค้าให้อ่าน vesselId หลังล็อกสินค้า (แบบ M1)
- **L1.4**: ถอดด่าน = ลบ `AND "deckPlanVersionId" IS NULL` 4 ที่ + `isBerthModeTx` ในตัวแยกเหตุ/`joinWaitlistTx`/`offerWaitlistTx`/`offerNextInTx`/`setDepartureCapacity` (ค้นคำ `L1.3a1 M5`) แล้วต่อทางเตียง · แถว TripUnit ของรอบที่สร้างจากทางนี้ผ่าน `departureIntegrity` = null ทันที (bInv ทุกข้อ C/R/X/T/L)
- **L1.5**: ถอดการห้ามเผยแพร่ใน `publishProduct` (ค้นคำ `OQ3 · รอบ 2 ข้อ 1`)
- **ผู้คุม ORACLE-EDIT** (มติรอบ 1 ข้อ 9): CC :246 "ทุกเตียง · ขายไม่ได้ = BLOCKED" · §D.5 แถว "สร้างรอบ Liveaboard" ตามลำดับข้างบน · `L1.2.md:182` ไม่เรียก repoint หลังสร้าง
- **คิวรีตรวจก่อนขึ้นฐานจริง** (ใบ §5 + มติรอบ 1 ข้อ 10): `TripProduct WHERE vesselId IS NOT NULL` · `TripDeparture WHERE deckPlanVersionId IS NOT NULL` · `TripDeparture WHERE vesselId IS NOT NULL AND deckPlanVersionId IS NULL` · `TripPrice WHERE cabinTypeId IS NOT NULL` · `TripExtra WHERE mandatory AND basis='PER_BOAT_NIGHT'` · จำนวน `TripProduct LIVEABOARD` ที่มีรอบอนาคต — ไม่ใช่ 0 ⇒ หยุดถาม

## ผลตรวจเอง (10 ธ.ค. · log `/root/trips-runs/l13a1/builder-*.log` · ทุกชุดผ่าน iso.sh + qc-trips.sh + with-gate-lock)
l1.3a1 **63/63** (SKIP 0 · ครั้งแรก) · l1.2a2 97/97 · l1.2a1 126/126 · l1.1 104/104 · t0.3 116/116 · t0.4 107/107 · t0.6 126/126 · t1.6 125/125 · a1.1 125/125 · t1.6b 91/91 · a2.1a 114/114 · t1.10a 114/114 · fitness 73/73 · typecheck 0
- ข้อสอบที่เห็นว่าผิด: ไม่มี (กลุ่ม X 12/12 เดินผ่านจุดหลังสร้างรอบจริง · X-12 ได้ create ok · updateVessel VESSEL_IN_USE · setResourceActive RESOURCE_IN_USE)

## รอบแก้เดียว (มติผู้คุม หลังผู้ตรวจโค้ดอิสระ = MERGE WITH DEBTS · ข้อสอบตรวจซ้ำ 1453cfe66 73 ข้อ)
1. **ถอนทรัพยากรเรือออกจากรอบเตียงไม่ได้** (`resources.ts` `unassignResource` เท่านั้น): คำสั่ง SELECT…FOR UPDATE ของแถวใช้เดิมเพิ่ม `NOT EXISTS (รอบมี deckPlanVersionId และ Vessel.resourceId ของเรือของรอบ = resourceId)` · 0 แถว ⇒ แยกเหตุ: ตรงกรณีเรือ ⇒ `RESOURCE_IN_USE` "เรือของทริป Liveaboard ถอนออกจากรอบไม่ได้" · ไม่งั้น `NOT_FOUND` เดิม · ไกด์/รถของรอบเตียงถอนได้ · รอบนับที่นั่ง: จำนวนคำสั่งเท่าเดิม (คำสั่งแยกเหตุมีเฉพาะทางล้ม)
2. **ไม่มีคำสั่งอ่านแยกบนทางรายการรอ**: **ไม่ได้ใส่ `deckPlanVersionId` ใน `DEP_COLS` ตามข้อความผู้คุม** — ข้อสอบ N-5 (1453cfe66) นับทุกคำสั่งที่ไม่ใช่ UPDATE ซึ่งมีคำ `deckPlanVersionId` บนทางสำเร็จ placeHold/convertHold/moveSold ⇒ DEP_COLS (อยู่ใน SELECT/ล็อก 1a ของทางเหล่านั้น) ทำให้ N-5 แดง `[true,3]` (ลองแล้ว · log `builder-r1-l1.3a1.log` รอบแรก) · ทำแทน: `lockDepartureWithPlan` (= `SELECT DEP_COLS, d."deckPlanVersionId" … FOR UPDATE`) **แทน** คำสั่งล็อกเดิมใน `joinWaitlistTx` `offerWaitlistTx` `holdFailure` (จำนวนคำสั่งเท่าเดิม) · `offerNextInTx` ตัดการตรวจแยกออก — อาศัยเงื่อนไขใน `holdSeatsSql` (0 แถว ⇒ `holdFailure` ⇒ BERTH_MODE) แล้ว `break` เงียบ ๆ ไม่ลง sink · ผล: N-5 placeHold 17 · convertHold 7 · moveSold 17 (เท่าที่ตรึง) · ทางรายการรอของทัวร์ไม่มีคำสั่งเพิ่มจากก่อนใบ · ที่เหลืออ่านแยก (`isBerthModeTx`) = ทางล้มเท่านั้น (0 แถวของ holdFromReserved/moveIn/reserveSeats · ที่ไม่พอก่อน SQL ใน phase1/agentHold)
3. **แม่แบบโควตาเอเจนซี่ข้ามรอบเตียง** (`agency/allotment.ts` `materializeBlockById` ช่วงเลือกรอบเท่านั้น): สินค้า LIVEABOARD ⇒ อ่าน id รอบที่ `deckPlanVersionId IS NOT NULL` ในชุด (คำสั่งเดียว · tenantId+unitId) แล้วตัดออกจาก `todo` · สินค้าอื่นไม่มีคำสั่งเพิ่ม · ไม่มี `SLOT_CLOSED` ซ้ำรายวัน/ไม่มีแถว qty 0 บนรอบเตียง (`departuresForBlock` อยู่ quota.ts ต้องห้าม จึงไม่เพิ่มคอลัมน์ที่นั่น)

### หนี้เพิ่ม (จดตามมติ · ไม่แก้)
- ลำดับเหตุบนรอบเตียงยังไม่เป็น BERTH_MODE ก่อนทุกทาง: HOLD_LIMIT · CUTOFF_PASSED · INSUFFICIENT_ALLOTMENT · `growReservedTx` SOLD_OUT (quota.ts) ออกก่อนได้ — กระทบเฉพาะรอบเตียงที่ยังขายไม่ได้
- `grantFromBlockInTx` ทีละคำขอที่มีรอบเตียงปน ⇒ ย้อนทั้ง tx (quota.ts ต้องห้าม) — ทางแม่แบบข้ามรอบเตียงแล้ว (ข้อ 3) เหลือผู้เรียกอื่น
- งานรายวันกับเรือ ARCHIVED (m4) · งาน waitlist รายงานล้มกับแถว WAITING ค้างบนรอบเตียง (เกิดใหม่ไม่ได้แล้ว)

### ผลตรวจเอง รอบแก้ (log `/root/trips-runs/l13a1/builder-r1-*.log`)
l1.3a1 73/73 (N-5 SQL 17/7/17 ไม่เปลี่ยน) · t0.3 116/116 · t0.4 107/107 · a1.4a1 120/120 · a1.4a2 133/133 · t1.6 125/125 · a1.1 125/125 · l1.2a2 97/97 · fitness 73/73 · typecheck 0
