# wo-notes · TRIPS L1.4 รอบ a1a (ผู้สร้าง) — แกนตัวนับเตียง

ใบ `ledger/trips-briefs/L1.4-current.md` §1–§2 + `reviews/L1.4-brief-review.md` (B-1 B-3 MJ-1 MJ-2 MJ-4) + มติเพิ่มของผู้คุม (ป้าย LATE_PAYMENT · id ซ้ำ ⇒ VALIDATION · audit `unitIds` อาร์เรย์ + `cabinTypeId`) · ข้อสอบ `scripts/qc-trips-l1.4a1a.mts` @8a63b761a · กิ่ง `wip/trips-l1.4-brief` · ไม่มี migration

## ไฟล์ต่อหัวข้อ
| หัวข้อ | ไฟล์ · ที่ |
|---|---|
| คำสั่ง SQL ใหม่ 8 ตัว (`lockBerthsTx` `holdBerthsSql` `holdBerthCountersSql` `convertBerthsSql` `releaseBerthsSql` `returnBerthsSql` `linkBerthItemsTx` `returnSoldSeatSql`) + ตรวจ §2.1 (`holdBerthsCoreTx` · `planBerthsOf`) | `capacity.ts` บล็อก `TRIPS L1.4a1a ▸ แกนตัวนับเตียง` (ก่อน `holdSeatsSql`) · คำสั่งเดิมไม่แก้ |
| `lockDepartureWithPlan` export + `readDepartureWithPlanTx` (ตัวอ่านคู่ ไม่ล็อก) | `capacity.ts` |
| รูปคำขอ `holdInput.unitIds` · id ซ้ำ ⇒ `VALIDATION BERTH_DUPLICATE_ID` · qty ≠ \|unitIds\| ⇒ `BERTH_QTY_MISMATCH` (ใน `holdShapeError` หลังด่าน AGENT/purpose) · `requestHash` รวม `unitIds` เรียงแล้วเฉพาะเมื่อมี | `capacity.ts` holdInput/holdShapeError/planHold |
| `HOLD_COLS`/`HoldRow.unitIds` (คำสั่งเดิม) · `insertHoldRow` ใส่ `unitIds` จริง · `writeHoldTx`/`insertHoldInTx` รับ `pre {holdId, unitIds}` | `capacity.ts` |
| ถือ: `placeHoldTx` → `placeBerthHoldTx` (ลำดับ §2.3) · audit `trips.hold.place {unitIds[], cabinTypeId}` | `capacity.ts` |
| ยืนยัน: `convertCoreTx` 1c → CAS `RETURNING unitIds` (ไม่ตรงชุด HELD ที่ล็อก ⇒ `STATE_CONFLICT` incident) → `convertBerthsSql` → `linkBerthItemsTx` (ถ้ามี `forBookingId` และบรรทัดมีแล้ว) · `ConvertValue.unitIds?` | `capacity.ts` |
| ผูกบรรทัดตอนจอง: หลัง `insertItems` เฉพาะบรรทัด CONVERT ที่ hold เป็นเตียง (รู้จากผล convert · ทัวร์ไม่มีคำสั่งเพิ่ม) | `booking.ts` finalizeCoreInTx |
| ปล่อย: `releaseLockedHold(..., berthUnitIds?)` 1c → CAS `RETURNING unitIds` → `releaseBerthsSql` · CAS ได้ unitIds แต่ผู้เรียกไม่ส่ง ⇒ `STATE_CONFLICT` incident · `releaseCoreTx` ส่ง `h0.unitIds` | `capacity.ts` |
| ตัวกวาด: 1a เพิ่ม `d."deckPlanVersionId"` ในคำสั่งเดิม → 1c ต่อรอบเตียงก่อน CAS → `releaseBerthsSql` ต่อรอบ | `capacity.ts` sweepDeparturesTx |
| คืน: `returnInput.bookingId?` · ทางทัวร์ `returnSoldSeatSql(qty)` · 0 แถว + รอบเตียง ⇒ `returnBerthsCoreTx` (ไม่มี bookingId ⇒ `BERTH_BOOKING_REQUIRED` · n = เตียง SOLD ของ hold CONVERTED ของการจองใต้ 1c · 0 ⇒ `BERTH_NONE_SOLD` · qty ผู้เรียกไม่ใช้) | `capacity.ts` |
| ย้าย: ต้นทาง `returnSoldSeatSql` (รอบเตียง ⇒ `SLOT_CLOSED BERTH_MODE` · m-4) | `capacity.ts` moveCoreTx |
| REHOLD (MJ-2): อ่าน `unitIds` ของ hold เดิมในคำสั่งเดิม → ปล่อย → ทัวร์ `reserveHoldsInTx` เดิม · เตียง `holdBerthsForBasketInTx` (ชุดเดิม · ไม่ครบ ⇒ `BERTH_TAKEN`) → INSERT hold ทั้งหมดหลังเฟส 1 | `booking.ts` confirmTx · `capacity.ts` holdBerthsForBasketInTx |
| แก้การจอง (MJ-1): การจองบนรอบเตียง ⇒ `VALIDATION BERTH_CHANGE_NOT_READY` ก่อนกันซ้ำ (คำสั่งอ่านเพิ่ม 1 บนทางแก้การจอง) | `booking.ts` changeImpl |
| ผู้เรียกคืน ส่ง `bookingId` | `refund.ts:737` · `cancel-departure.ts:363` · `agency-cancel.ts:249` |
| ย้ายออกจากรอบยกเลิก: นิพจน์ `berth` เดิม `OR "deckPlanVersionId" IS NOT NULL` | `cancel-departure.ts` moveSourceOf |
| รับเงินหลังหมดเวลา (MJ-4): บันทึก `lockDepartureWithPlan` แทน `lockDeparture` · preview `readDepartureWithPlanTx` แทน `readDepartureTx` · รอบเตียง ⇒ `sellable=false` ⇒ `NOT_SELLABLE` ⇒ คืนเงิน (ทางคืนป้าย `LATE_PAYMENT_PATH` เดิม) | `late-payment.ts` |
| `REASON_TH` 8 เหตุใหม่ | `capacity.ts` |

## ยืนยันหลัก 1.5 (grep)
`grep -rn '"deckPlanVersionId" =' src` ⇒ `deckplan.ts:854` (repoint ไม่ NULL→ไม่ NULL) + `deckplan.ts:1189` (WHERE ไม่ใช่ SET) · Prisma `deckPlanVersionId:` เขียนเฉพาะ INSERT ของ `departures.ts` (L1.3) — ไม่มีทางเปลี่ยน NULL↔ไม่ NULL หลังสร้าง

## จุดเบี่ยงจากใบ
1. **REHOLD ไม่ล็อก 1c ของเตียงเดิมทุกบรรทัดก่อนปล่อย** (ใบ §2.3): ปล่อย hold เดิมล็อก 1c ตาม holdId แล้ว `holdBerthsForBasketInTx` ล็อก 1c ทั้งเคบิน — ทั้งหมดอยู่หลัง 1a ของทุกรอบในตะกร้า (หลัก 1.4) จึงไม่ก่อวง · X-9 (REHOLD ∥ ถือ) เขียว
2. `holdBerthCountersSql` 0 แถวบนรอบที่ไม่ใช่เตียง ⇒ `VALIDATION NOT_BERTH_MODE` (ไปไม่ถึงจริงเพราะตรวจหลัง 1a แล้ว)
3. ตรวจเหมาเคบินใช้คำสั่งอ่าน `VesselBerth ⋈ VesselCabin` เฉพาะเคบินที่แตะ (ไม่ใช่ `readPlanRows` ทั้งผัง) · ไม่ล็อก · หลัง 1a
4. `cabinTypeId` ใน audit: ประเภทเดียว ⇒ id · หลายประเภทใน hold เดียว ⇒ id เรียงคั่นจุลภาค · audit ทาง REHOLD ใส่ `cabinTypeId: null`
5. `linkBerthItemsTx`: เตียงเกินจำนวนคน (เตียงเสริม) ⇒ ผูกบรรทัดสุดท้าย (ตรง STAND-IN ของข้อสอบ) — ใบไม่ระบุ
6. ~~`toReserved` บนรอบเตียง "ไปไม่ถึง"~~ — **ผิด** (ผู้ตรวจ MJ-1: ไปถึงได้จากคืนมือ `capacity-actions.ts:60` → `capacity-service.ts:544`) · แก้แล้วในรอบแก้ (ข้างล่าง)

## ข้อสอบที่เห็นว่าผิด (ไม่แก้ · รายงานผู้คุม)
- **C-3**: ตัวช่วย `cancelDep` ส่ง `confirmBookings = count(การจอง status ∈ ACTIVE_BK)` ซึ่งรวม `HOLD`/`PENDING` (`qc:145` · ตัวช่วย `qc:545–:546` — เดิมอ้าง `:564` ผิด · m-10) แต่บริการเดิม (ไม่ถูกแตะในใบนี้) นับเฉพาะ `SOLD = {CONFIRMED, PART_PAID, PAID}` (`cancel-departure.ts:53` `:231–:232` · คำอธิบาย `:170` "confirmBookings = จำนวนการจองที่ยืนยันแล้ว") ⇒ ฟิกซ์เจอร์ C-3 มีการจอง HOLD 1 ⇒ ส่ง 1 ได้ `STATE_CONFLICT BOOKINGS_CHANGED {bookings:0}` ก่อนถึงทางปล่อยเตียง · ข้ออื่นที่ใช้ `cancelDep` (C-2 C-7 X-6) มีแต่การจอง CONFIRMED จึงผ่าน · ORACLE-EDIT: `confirmBookingsOf` นับ `status IN ('CONFIRMED','PART_PAID','PAID')`

## หนี้
- `releaseLockedHold` ทาง `quota.ts:570` ไม่ส่ง `berthUnitIds` ⇒ ถ้า hold เอเจนซี่บนรอบเตียงเกิดขึ้น (a3) จะได้ `STATE_CONFLICT BERTH_HELD_MISMATCH` incident — a3 ต้องปิด `AGENT_REQUEST` บนรอบเตียงตามใบ §5
- ลำดับเหตุบนรอบเตียงยังไม่เป็น BERTH_MODE ก่อนทุกทาง (หนี้ L1.3a1 เดิม)
- แก้การจองบนรอบเตียงทุกรูปปิดจน L1.7

## ผลตรวจเอง (log `/root/trips-runs/l14a1a/builder-{1,2}.log`)
- `qc-trips-l1.4a1a` สองรอบ: **76/77** ทั้งสองรอบ · แดง C-3 เท่านั้น (ข้อสอบ · ข้างบน) · SKIP 0 · N-1 SQL: placeHold 17 · convertHold 7 · moveSold 17 · releaseHold 15 · returnSold 11 · extendHold 11 (เท่าก่อนใบ)
- typecheck (`/root/trips-runs/typecheck-studio.sh l1`) 0 error
- คิวรีก่อนขึ้นฐานจริง: ตามใบ §2.8 (ผู้คุมรัน)

## รอบแก้เดียว (มติผู้คุม หลังผู้ตรวจโค้ด `reviews/L1.4a1a-code-review.md` @ac0d89ef8 · ข้อสอบ @19395bea1 86 ข้อ)
ไฟล์: `capacity.ts` (หลัก) · `booking.ts` (ส่ง `cabinTypeId` ของ REHOLD · m-2) — ไม่แตะไฟล์อื่น
1. **MJ-1** `toReserved` บนรอบเตียง ⇒ `VALIDATION {reason:"BERTH_TO_RESERVED"}` ทั้ง `returnSoldInTx` และคืนมือ `returnSold` — ผู้เรียกที่ยืนยันด้วย grep: `capacity-service.ts:558` (คืนมือ ← `capacity-actions.ts:61`) · `refund.ts:737` · `cancel-departure.ts:363` · `agency-cancel.ts:249` · `booking.ts:1874` (หลังด่าน MJ-1 ของแก้การจอง) · **เบี่ยงจากข้อเสนอผู้ตรวจ**: ไม่ใช้ `lockDepartureWithPlan` ใน `returnCoreTx` เพราะ N-1 (`qc:1298` ข้อ `st`) นับทุกคำสั่งที่ไม่ใช่ UPDATE ซึ่งมีคำ `deckPlanVersionId` บนทาง `returnSold` สำเร็จ ⇒ จะแดง · ทำแทน: คำสั่งใหม่ `returnSoldToReservedSeatSql` (สำเนา `returnSoldToReservedSql` + `AND "deckPlanVersionId" IS NULL` · UPDATE เดียวเท่าเดิม) · 0 แถว ⇒ `isBerthModeTx` (ทางล้มเท่านั้น) ⇒ VALIDATION · `returnSoldToReservedSql` เดิมไม่แก้ (quota.ts ใช้) · N-1 returnSold 11 เท่าเดิม
2. **MJ-2** `returnInput` (คืนมือ · ส่งออกให้ capacity-service) กลับรูปเดิมไม่มี `bookingId` ⇒ คืนมือพร้อม `bookingId` = `VALIDATION` (strict) · `returnInTxInput` (มี `bookingId`) ใช้ใน `returnSoldInTx` อย่างเดียว · `returnCoreTx` รับชนิดของ `returnInTxInput`
3. **MJ-3 (ก)** `convertCoreTx`: hold มี `unitIds` และไม่มี `forBookingId` ⇒ `STATE_CONFLICT {reason:"BERTH_BOOKING_REQUIRED"}` ก่อนล็อก (เตียง/ตัวนับ/hold ไม่เปลี่ยน) · ผู้เรียกที่ส่ง `forBookingId` (grep): finalize (`booking.ts` convertHoldForBookingInTx) · `money.ts:488` · `booking.ts:1724` · `late-payment.ts:293` · `agency-booking.ts:273` `:357` · ผู้เรียกที่ไม่ส่ง = `capacity-service.ts:523` (convertHold ตรง) + `convertHoldInTx` (ส่งออกใน index · ไม่มีผู้เรียกใน src)
4. **m-3** `holdBerthsCoreTx`: เคบินที่แตะไม่มีเตียงในผังที่รอบชี้ หรือแถวที่ล็อกมี `berthId` ไม่อยู่ในผัง ⇒ `STATE_CONFLICT {reason:"INTEGRITY"}` incident `BERTH_PLAN_MISMATCH`
5. **m-1** `berthAudit` ทำแบบ `audit()` ของเส้นลูกค้า W1.3 (`actorId = job` · `by: "PUBLIC"`) · **m-2** REHOLD ใส่ `cabinTypeId` จริง (`holdBerthsForBasketInTx` คืนค่า → `pre.cabinTypeId`) · **m-10** แก้ wo-notes ข้อ 6 + บรรทัด C-3
- REASON_TH เพิ่ม `BERTH_TO_RESERVED` `INTEGRITY`

### หนี้จากผู้ตรวจ (ไม่แก้รอบนี้)
- **a1b**: m-4 (เคบินที่เตียงหลักถูกตรึง BLOCKED ขายทั้งห้องไม่ได้ · ผู้คุมตัดสินความหมาย "เหมาเคบิน") · m-5 (กติกาผูกเตียงเสริมกับบรรทัด · ตอนนี้บรรทัดสุดท้ายตาม `p.code`) · m-7 (ตัวกวาดล็อก 1c ตามกลุ่มแต่ CAS ใช้ ANY ของทุกรอบ)
- **a3/ops**: m-6 (`releaseBerthsSql` ไม่ครบในตัวกวาด ⇒ กลุ่มค้างถาวร · ต้องแจ้งเตือน/กัก) · `toReserved` ความหมายโควตาเอเจนซี่บนรอบเตียง (ตอนนี้ VALIDATION)
- **ผู้คุม**: m-8 ORACLE-EDIT CC §D.5 "ความปลอดภัยพึ่ง 1a ครอบ" (finalize ผูก hold ก่อน 1c ของบรรทัดถัดไป · REHOLD ปล่อยก่อน 1c ของเคบิน) · m-9 รับแล้ว

### ผลตรวจเอง รอบแก้ (log `/root/trips-runs/l14a1a/builder-r1-{1,2}.log`)
`qc-trips-l1.4a1a` **86/86 สองรอบ** (ไม่ตั้ง QC_ONLY · SKIP 0) · N-1 SQL placeHold 17 · convertHold 7 · moveSold 17 · releaseHold 15 · returnSold 11 · extendHold 11 (เท่าเดิม) · typecheck-studio l1 0 error
