# wo-notes · TRIPS L1.4 รอบ a1b (ผู้สร้าง) — ขายเหมาเคบินที่หน้าร้านผ่านตะกร้า + ราคาเคบินจากเตียง + ถือเคบินหลายวัน

ใบ `ledger/trips-briefs/L1.4-current.md` §1 · §3.0–§3.10 + มติผู้คุมรอบ 3–4 · `reviews/L1.4-brief-review.md` รอบ a1b (A1B-B1 · M1–M4 · a1b-m1…m8) + มติเพิ่มของผู้คุม (สั่งงาน 11 ธ.ค.) · ข้อสอบ `scripts/qc-trips-l1.4a1b.mts` @adbeffa70 (68 ข้อ) · กิ่ง `wip/trips-l1.4a1b` · ไม่มี migration · ไม่แตะไฟล์ต้องห้าม §3.9

## ไฟล์ต่อหัวข้อ
| หัวข้อ | ไฟล์ · ที่ |
|---|---|
| ตัวแก้เตียง `resolveLineBerths` (+ `hasBerthFields` `berthChannelOpen`) — อ่านไม่ล็อก · NOT_BERTH_MODE · BERTH_DUPLICATE_ID · NOT_FOUND · MIXED_CABIN_TYPES · BERTH_LINE_SHAPE · EXTRA_WITHOUT_CABIN · คืน `{tripUnitIds, cabinIds, cabinTypeId, nBeds}` | «liveaboard/berths.ts» (ใหม่) |
| ด่านราคา (a1b-m1): `loadAll` ด่านสินค้าเดิม → อ่านรอบ → ช่องทาง STAFF+COUNTER (`SLOT_CLOSED BERTH_CHANNEL_CLOSED`) → ตัวแก้เตียง → `BERTH_PAX_MISMATCH {nBeds, nPax}` → `cabinTypeId` ในอินพุตแกน · `priceOf`: รอบเตียง + ไม่มีเตียง ⇒ `BERTH_REQUIRED` (ไม่อยู่ใน `loadPricingInput`) | `pricing.ts` |
| `quoteTripsDetailed` (ทางเดียวกับ `quoteTrips` · คืนผลตัวแก้เตียง + ยอดต่อบรรทัด) · `splitImpacts` + คำเตือน `MULTI_CABIN_SEPARATE_BOOKINGS` · `splitNeedsAck` | `pricing.ts` |
| สคีมา `holdPurpose` (holdTrips) · `acceptSplit` (hold/confirm/bookNow) | `booking-core.ts` |
| ตะกร้า: `reserveBasketInTx` (1a ทุกรอบเรียง id · ทัวร์ = `reserveHoldsInTx` เดิมต่อรอบ · ไม่มีบรรทัดเตียง ⇒ เรียก `reserveHoldsInTx` เดิมทั้งก้อน) → `holdBerthsForBasketInTx` ต่อบรรทัดเรียง (departureId, index) + `expectCabinTypeId` → `insertHoldsInTx` (pre + unitIds + purpose) · `berthPickOf` `berthOverlap` | `booking.ts` |
| `holdTrips`: `HOLD_PURPOSE_STAFF_ONLY` · แฮชคำขอ + `holdPurpose`/`acceptSplit` (เฉพาะเมื่อส่ง) · `MULTI_CABIN_SPLIT_REQUIRED {impacts}` · `expiresAt` = min ของ hold (ทางสร้าง + `holdValueOf` ทางซ้ำ) | `booking.ts` |
| `prepareCore`: ใบเสนอ detailed (bookNow เตียงส่งเข้ามา) · ด่าน acceptSplit · `PreparedLine.berth` | `booking.ts` |
| `prepareTripConfirm` (A1B-B1 ตอนเตรียม): อ่าน `unitIds` ในคำสั่งเดิม · ตัวแก้เตียง = `TripHold.unitIds` ⇒ ไม่งั้น `HOLD_MISMATCH field berths` · หลัง prepareCore: ชุดเตียง/ประเภทที่คิดราคาจริง = ของ hold (`PRICE_CHANGED CABIN_CHANGED`) · `PRICE_CHANGED.previous` จาก audit (A1B-M3) | `booking.ts` |
| `finalizeCoreInTx` (ใต้ล็อก): คำสั่งผูก hold `RETURNING "id","unitIds","purpose"` (คำสั่งเดิม) ⇒ `HOLD_MISMATCH` · holdMode `KEEP` + hold `SHOP_CONFIRM` ⇒ `PAYMENT` + เวลาจ่ายใหม่ (A1B-M4) | `booking.ts` |
| REHOLD ส่ง `expectCabinTypeId` | `booking.ts` confirmTx |
| `bookTripsNow`: ตะกร้าที่มีบรรทัดเตียง ⇒ ใบเสนอก่อนแถวเฟส 1 (ช่องทาง/BERTH_REQUIRED ก่อน NOT_FOUND ของ capacityRowsOf) · ทัวร์ทางเดิม | `booking.ts` |
| `REASON_TH` เหตุใหม่ · `LOCK_ORDER` WeakMap (`lockDepartureWithPlan` เติม) · `assertBerthChannel` (เข็มขัด `placeBerthHoldTx` `holdBerthsForBasketInTx` `lockBerthDeparturesInTx` `reserveInTx`) · `HoldPre` + audit `pax` `payableSatang` · `lockBerthDeparturesInTx` (ใหม่) · `holdBerthsForBasketInTx.expectCabinTypeId` | `capacity.ts` |
| `reserveInTx` ทางเตียง (`reserveBerthRowsTx`): intent มี unitIds หรือมีแถว 1c · 1a = ล็อก+NOT_BERTH_MODE+blockOf · 1c = อ่าน departureId → ตรวจ LOCK_ORDER → ล็อกคำสั่งเดียวต่อรอบ ORDER BY sortKey,id · ไม่แตะตัวนับ · ROW รับ `TripUnit` | `capacity.ts` |
| ตัวกวาด m-7: CAS เพิ่ม `("id","departureId") IN unnest(คู่ของกลุ่ม)` ในคำสั่งเดิม | `capacity.ts` sweepDeparturesTx |
| `capacityRowsOf` บรรทัดเตียง: ไม่ใช่ STAFF+COUNTER ⇒ [] · [1a] + [1c ทุก TripUnit ของเคบินที่เหมา + เคบินของเตียงเสริม] | `capacity-service.ts` |

## ตัดสินใจนอกใบ / เบี่ยงจากใบ (ผู้คุมโปรดยืนยัน)
1. **ด่าน `MULTI_CABIN_SPLIT_REQUIRED` ปฏิเสธเฉพาะเมื่อมีผลกระทบจริง** (`repeatedFees` หรือ `groupRulesLost` ไม่ว่าง หรือ `promoSingleBooking`) — ใบ §3.8 เขียนแบบไม่มีเงื่อนไข แต่ข้อสอบ **B-6** (`qc:842–:846`) ส่งตะกร้า [D1 · S1 · S2] รอบเดียว ไม่ส่ง `acceptSplit` และคาด `BERTH_TAKEN` (ฟิกซ์เจอร์ไม่มีเสริมบังคับต่อการจอง/กฎกลุ่ม/โค้ด) · ถ้อยคำผู้ตรวจ A1B-M1 ("ปฏิเสธ…เมื่อมี (ข) หรือยอดซ้ำของ (ก) > 0") ตรงกับแบบมีเงื่อนไข · `splitImpacts` + คำเตือนยังขึ้นในใบเสนอทุกครั้งที่ > 1 ประเภท · ทางเลือกอื่น: บังคับทุกครั้ง ⇒ ต้อง ORACLE-EDIT B-6
2. **1c ของตะกร้าไม่ได้ล็อกล่วงหน้าทั้งตะกร้าในก้อน ≤ 50** (§3.5 "1c ทุกเตียงของทุกเคบินที่แตะ" ก่อนถือต่อบรรทัด): ล็อก 1c อยู่ใน `holdBerthsForBasketInTx` ต่อบรรทัด (เคบินทั้งห้อง · ORDER BY sortKey,id) หลัง 1a ของทุกรอบในตะกร้า — ตามหลัก 1.4 ไม่ก่อวง (X-1 X-2 X-3 X-6 X-7 เขียว ไม่มี 40P01) · `reserveInTx` ทาง 1c มีให้ตามใบ (R-2…R-4) แต่ตะกร้าของ trips ไม่ใช้ (intent unitIds จำกัด 50 ต่อการเรียก)
3. A1B-B1 ตรวจสองชั้นตอนเตรียม: ก่อน prepareCore (ตัวแก้เตียงของบรรทัด ↔ `TripHold.unitIds` ⇒ HOLD_MISMATCH มาก่อน) และหลัง prepareCore (ชุดเตียง/ประเภทที่ใบเสนอคิดราคาจริง) — ผู้ที่ไม่ใช่ STAFF+COUNTER ข้ามชั้นแรก (ให้ใบเสนอคืนเหตุตามลำดับด่านสินค้า → ช่องทาง) · บรรทัดทัวร์ ↔ hold เตียง (หรือกลับกัน) ⇒ HOLD_MISMATCH
4. `PRICE_CHANGED CABIN_CHANGED` ตอนเตรียมยืนยันไม่แนบใบเสนอใหม่ (ไม่มีอยู่ในมือหลัง prepareCore) · `PRICE_CHANGED` อื่นบนตะกร้าเตียงแนบ `previous` ตาม SN-3
5. เตียงซ้ำระหว่างบรรทัดของตะกร้า (B-5) ⇒ `VALIDATION BERTH_DUPLICATE_ID` ก่อนเปิด tx
6. ยืนยันแบบยังไม่จ่าย = `holdMode` `KEEP` (ชื่อจริงใน `state.ts`) — ใบเรียก "HOLD"
7. `holdTrips` value.expiresAt = min ของเวลาหมดของ hold ในตะกร้า ทั้งทัวร์และเตียง (ตะกร้าทัวร์หลายรอบที่เวลาต่างกันจะเห็นค่าเล็กสุด — เดิมเห็นค่ามากสุดของตะกร้า) · `SellBasket.expiresAt` คงเดิม
8. ป้าย "ยังเปิดขายไม่ได้" บนจอยังไม่ปลด (รอบ b)

## ข้อสอบที่เห็นว่าผิด (ไม่แก้โค้ดให้ผ่าน · รายงานผู้คุมเพื่อ ORACLE-EDIT)
`scripts/qc-trips-l1.4a1a.mts` หลัง a1b: **78/86** (จำนวนข้อหลัง ORACLE-EDIT §3.12 = 86 เท่าเดิม) · แดง 8 ข้อ ทุกข้อเป็นฟิกซ์เจอร์ที่ **เรียก `quoteTrips` ด้วยบรรทัดทัวร์บนรอบที่ STAND-IN แปลงเป็นรอบเตียงแล้ว** ซึ่ง a1b ต้องคืน `VALIDATION BERTH_REQUIRED` ตามใบ §3.2 (ข้อสอบ a1b S-2 S-9 ตรึง) — ข้อ §3.12(4) เขียนว่า STAND-IN "ไม่เรียก quoteTrips บนรอบเตียง" แต่ตัวช่วยเหล่านี้เรียก:
- **R-1 R-2 X-9 X-13 X-14**: ตัวช่วย `rehold` (`qc:977–:980`) เรียก `quote(ctx, bs.lines)` หลัง `basketOn` แปลงรอบเป็นเตียง (`qc:974`) ⇒ `quote` โยน AssertFail ⇒ X-9/X-13/X-14 ไม่มีผู้รอล็อก ("ผู้รอ 0") · แม้ใบเสนอผ่าน การยืนยันด้วยบรรทัดทัวร์บน hold ที่มี `unitIds` ก็ต้องได้ `HOLD_MISMATCH field berths` ตาม A1B-B1 · ทางจริงแทนอยู่ใน a1b B-8 (REHOLD) · X-6 (ยืนยัน ∥ REHOLD) · X-7 (REHOLD ∥ ตัวกวาด) ซึ่งเขียว
- **C-5 C-6**: ตัวช่วย `chg` (`qc:860–:863`) เรียก `quote` ก่อน `changeTripBooking` ⇒ ไม่ถึงด่าน MJ-1 (`BERTH_CHANGE_NOT_READY` ในบริการยังอยู่ · ถึงได้เมื่อเรียกด้วยใบเสนอที่ได้มาก่อนแปลงรอบ)
- **G-3** (`qc:1045–:1051`): คาด `reasonOf(r) === "BERTH_REQUIRED"` แต่ `catch` แทนผลด้วย `{ok:false, code:"QUOTE", e}` ⇒ เหตุหาย · ข้อความใน `e` คือ `BERTH_REQUIRED` จริง (log builder-a1a-1)
ข้อเสนอ ORACLE-EDIT: ข้อ R/X/C ข้างต้นใช้ใบเสนอที่ได้ **ก่อน** standIn (หรือย้ายไปหมวด STAND-IN ที่ตรวจเฉพาะทางบริการหลังใบเสนอ) · G-3 ให้ `catch` เก็บ `details.reason`

## หนี้ / สิ่งที่ a2 · a3 · b ต้องรู้
- a2: แยกเตียง/แชร์ต้องผ่าน `resolveLineBerths` (ตอนนี้ unitIds เตียงหลักเดี่ยว ⇒ `BERTH_LINE_SHAPE`) · `extraBerthPaxTypeId` ยังไม่มี (เตียงเสริมผูกบรรทัด SEAT สุดท้ายเสมอ)
- a3: `holdBerthsForBasketInTx` / `lockBerthDeparturesInTx` / `placeBerthHoldTx` ปิดทุกช่องทางยกเว้น STAFF+COUNTER (เข็มขัด) — เปิดเอเจนซี่ต้องแก้ `assertBerthChannel` · `quota.ts:570` ยังไม่ส่ง `berthUnitIds`
- b (จอ): ใช้ `quoteTrips` ด้วย `wholeCabinIds` · อ่าน `splitImpacts` + ส่ง `acceptSplit` · `holdPurpose:"SHOP_CONFIRM"` · `PRICE_CHANGED.details.previous` · ป้าย OQ259 ปลดในรอบ b
- ใบสายราคา (หนี้เดิม): รวมการจองหลายประเภทเคบิน · พักเดี่ยว · `groupRulesLost` เป็นยอดประมาณ (`estimated:true`)
- ORACLE-EDIT ผู้คุม (§3.12): CC N-8 ข้อยกเว้นแถว 1c + `Reservation.unitIds` · §C `acceptSplit`/`holdPurpose` เป็นฟิลด์ trips · §D.5 แถวตะกร้าเตียง

## ผลตรวจเอง (log `/root/trips-runs/l14a1b/`)
- `qc-trips-l1.4a1b` **68/68 สองรอบ** (`builder-1.log` `builder-2.log` · SKIP 0 · NOTBUILT 0) · รอบลองก่อนแก้ `KEEP` 67/68 (`builder-try1.log` · K-5)
- N-1 จำนวน SQL ทัวร์: placeHold 17 · convertHold 7 · moveSold 17 · releaseHold 15 · returnSold 11 · extendHold 11 · holdTrips 43 · bookTripsNow 84 (เท่าก่อน a1b)
- `qc-trips-l1.4a1a` 78/86 (`builder-a1a-1.log`) — แดง 8 ข้อตามหัวข้อ "ข้อสอบที่เห็นว่าผิด"
- typecheck: เครื่อง LimitRACK ถูกพัก (`/root/trips-runs/STUDIO_PAUSED` · สคริปต์ exit 75) ⇒ ใช้ตัวสำรองที่สคริปต์ระบุ `ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` (+ `NODE_OPTIONS=--max-old-space-size=12288` · ครั้งแรก heap 3.5G OOM) ⇒ 0 error (`builder-tc-final.log`)
- คิวรีก่อนขึ้นฐานจริง = §2.8 ซ้ำ (ผู้คุมรัน)

---
# รอบ a1c (เบา) — ตัวอ่านของจอ (§3.11)
## ไฟล์
- «liveaboard/berth-map.ts» (ใหม่ · แยกจาก berths.ts ตามใบเมื่อทำขนาน): `loadBerthMapVM(ctx, {unitId, departureId}, {canViewBookings?, can?})` · `berthAvailability(ctx, {departureId})`
- «liveaboard/berths-actions.ts» (ใหม่ · "use server"): `loadBerthMapAction(unitSlug, {departureId})` — requireUnit + ชุดสิทธิ์ VIEW แบบ `capacity-actions.ts` · เลขจองเฉพาะ `trips.booking.view` · `can {hold, release, extend (trips.seat.sell) · confirm (trips.booking.create) · viewBookings}` · ไม่รับเวลาจากผู้เรียก
- `trips/index.ts` บล็อก `TRIPS L1.4` ส่งออก `loadBerthMapVM` `berthAvailability` + ชนิด
## ตัดสินใจ
- คำสั่งต่อการเรียก 7 (รอบ+สินค้า+เรือ+ผัง+หน่วย+ประเภทคน json · เคบิน+ดาดฟ้า+ประเภท · TripUnit+VesselBerth · hold ACTIVE + audit ถือ (LATERAL) + ชื่อพนักงาน · ค่าตั้ง T5/X2 ผ่าน `resolveSettings` · การจองของเตียงที่ขาย (รันทุกครั้งที่มีสิทธิ์)) — ไม่ใช้ `policiesFor` (ไม่ต้องการคีย์อื่น)
- `sale.reason`: เตียงหลักที่ผังเปิดขายไม่มีเลย ⇒ `MAIN_BERTH_BLOCKED/PLAN` · เตียงหลัก sellable แต่ TripUnit BLOCKED ⇒ `MAIN_BERTH_BLOCKED/PINNED` (ตามข้อมูลจริง · ไม่ต้องอ่านรายการตรึง) · ไม่ว่างทุกเตียง/มีขาย ⇒ `TAKEN` · บางเตียง ⇒ `PARTLY_HELD` · เตียงเสริมไม่นับ · `freeCabins` = เคบินที่ `canWhole`
- `blockedReason` ต่อเตียง BLOCKED: PLAN (ผัง sellable=false) | PINNED · ไม่มี "ท่า" ในหัวรอบ (ไม่มีคอลัมน์ใน TripDeparture — หนี้ L1.5/b)
- `hold.bookingId` คืน null เมื่อไม่มีสิทธิ์ดูการจอง · `extendable` = SHOP_CONFIRM และยังไม่ผูกการจอง · `quoted` เฉพาะ audit ที่มี pax + payableSatang (ทางตะกร้า a1b)
- `berthAvailability`: PUBLIC/AGENT เห็นเฉพาะสินค้า ACTIVE · ไม่มี hold/การจอง/ผู้ถือ
## ผลตรวจเอง (log `/root/trips-runs/l14a1c/`)
- `qc-trips-l1.4a1c` **21/21 สองรอบ** (`builder-1.log` `builder-2.log` · SKIP 0) · A-12 คำสั่ง VM = 7 ทั้งเรือ 10 และ 30 เคบิน
- typecheck 0 (รันพร้อม a1b ด้วยตัวสำรองในเครื่อง · `l14a1b/builder-tc-final.log`)

## รอบแก้เดียว a1b (มติผู้คุม หลังผู้ตรวจโค้ด `reviews/L1.4a1b-code-review.md` @0b289078c · ข้อสอบ @834e5c90c)
1. **MJ-1** (`pricing.ts` `splitImpactsOf` ช่วงกฎกลุ่ม): เลิกตัดทั้งกฎด้วย `reached` · คิดต่อบรรทัด `lost_l = max(0, round((ส่วนลดถ้ารวมทั้งรอบ ณ ราคาของบรรทัด) × คนของบรรทัด / คนรวม) − (ส่วนลดจริงของบรรทัด))` ทุกค่าจาก `resolveTripPrice` เดิม (`priceSeats`) บนอินพุตสมมติ · รวมเป็น `groupRulesLost[].estimatedLostMinor` (ยัง `estimated:true`) · > 0 ⇒ `splitNeedsAck` จริง ⇒ ต้อง `acceptSplit` (ไม่ส่ง ⇒ `MULTI_CABIN_SPLIT_REQUIRED`) แม้ไม่มีค่าเสริม/โค้ด · ทุกบรรทัดได้เท่าตอนรวม ⇒ 0 ⇒ ไม่รายงาน · ไม่แตะ `pricing-core.ts` · ไม่มีสูตรเงินใหม่
2. **m-4** (`capacity.ts` `reserveBerthRowsTx` ท้ายฟังก์ชัน): **ทำไม่ได้ตามที่สั่ง (ปฏิเสธด้วย `KIND_NOT_SUPPORTED`)** — ข้อสอบ `R-2` (`qc-trips-l1.4a1b.mts:1095–:1104` · `okR(r, "reserveInTx")`) และ `R-4` (`:1109–:1114` · "1a + 49 ⇒ ok") ตรึงทางนี้ให้ ok ⇒ หยุดตามคำสั่งแล้วรายงาน · ทำแทนตามทางเลือกของผู้ตรวจที่ไม่ชนข้อสอบ: คืน `Reservation.qtyPublic = 0` (= "ไม่ได้ปรับตัวนับ") แทน `intent.qtyPublic` ⇒ ผู้เรียกในอนาคตจะไม่เข้าใจผิดว่าปรับตัวนับแล้ว · grep ผู้เรียก `reserveInTx` จริง: `booking.ts:468` (1a CONVERT) · `booking.ts:481` (1a HOLD ทัวร์) · `late-payment.ts:289` (1a HOLD) — ไม่มีผู้เรียกที่ส่งแถว 1c/`unitIds` (มีแต่ข้อสอบ R) · ถ้าผู้คุมต้องการปฏิเสธทั้งทาง ⇒ ORACLE-EDIT R-2 R-4
3. MINOR อื่น: ผู้ตรวจจัดทุกข้อเป็นหนี้ (ไม่มีกอง "แก้ได้เลย") ⇒ ไม่แก้

### หนี้จากผู้ตรวจ a1b/a1c
- **a2**: m-1 (`holdValueOf` เอา min จาก hold ทุกสถานะ ⇒ หลัง REHOLD + ส่งซ้ำคีย์เดิมได้เวลาในอดีต · กรอง ACTIVE)
- **b**: m-2 (`PRICE_CHANGED.previous` ตัดเงียบเมื่อไม่พบ audit · REHOLD ไม่ส่ง pax/payable เข้า audit) · m-3 (`CABIN_CHANGED` ไม่มีใบเสนอใหม่ — จอขอเอง) · m-5 (สองบรรทัดประเภทเดียวกันบนรอบเดียวแยกการจองโดยไม่มีคำเตือน) · **c-1 (ค้น `heldBy` ใน AuditLog ด้วย `targetId` ไม่มีดัชนี ⇒ ต้องวัด EXPLAIN บนฐานจริงก่อนเปิดจอ · ทางแก้: ดัชนี `("action","targetId")` หรือเก็บ heldBy กับ hold)** · c-2 (`loadBerthMapVM` ตรวจแค่ STAFF · สิทธิ์อยู่ใน action) · c-4 (แถวเตียงที่ berthId ไม่อยู่ในผังถูก JOIN ตัดเงียบ)
- **a3/K1.x**: m-4 (ปฏิเสธทาง `reserveInTx` เตียงทั้งทางเมื่อมีผู้เรียกจริง + ข้อสอบทางจริง) · m-9 (ไม่มีข้อสอบพนักงาน POS ยืนยันตะกร้าเตียงผ่าน `confirmTrips` ⇒ `BERTH_CHANNEL_CLOSED`)
- **ใบสายราคา**: m-8 (`resolveTripPrice` ล้มบนอินพุตสมมติ ⇒ กฎหายจากรายการเงียบ)
- **L1.5**: c-3 (`berthAvailability` ไม่ผ่าน `parseCtx` · `available` รายเตียงทั้งที่ขายเหมาเคบิน)
- **ผู้คุม**: m-6 (CC §D.5 "1a ครอบ") · m-7 (CC §C `Hold.expiresAt` = min)

### ผลตรวจเอง รอบแก้ (log `/root/trips-runs/l14a1b-r1/`)
สองรอบ ไม่ตั้งตัวกรอง: `qc-trips-l1.4a1b` **77/77 · 77/77** · `qc-trips-l1.4a1c` **22/22 · 22/22** · `qc-trips-l1.4a1a` **86/86 · 86/86** · SKIP 0 · typecheck ในเครื่อง (iso.sh ISO_MEM=14000M · NODE_OPTIONS 12288) 0 error (`tc.log`)
