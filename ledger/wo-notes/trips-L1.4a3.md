# wo-notes · TRIPS L1.4 รอบ a3 (ผู้สร้าง) — รับเงินหลังหมดเวลาถือเตียงเดิม (รอบเตียง Liveaboard) + ช่องข้อมูลจอ b จากตัวอ่านผังเตียง

ใบ `ledger/trips-briefs/L1.4-current.md` §5.11 (หลัก) · §5.2–§5.8 · §1.1 I-1…I-6 · มติผู้คุมรอบ 7 · `reviews/L1.4-brief-review.md` "รอบ a3" (A3-M1 M2 · m1–m9) · มติผู้คุม 19 ธ.ค. (รับ OC-1…16 · คีย์ hold ที่ฟื้นใช้ทางเดียวกับทัวร์) · ข้อสอบ `scripts/qc-trips-l1.4a3.mts` (60 ข้อ · ไม่แก้) · กิ่ง `wip/trips-l1.4a3` ฐาน 98d5a5d9d · ระดับเต็ม · ไม่มี migration

## ไฟล์ต่อหัวข้อ
| หัวข้อ | ไฟล์ · ที่ |
|---|---|
| `berthReviveFactsTx(tx, g, d, unitIds, {lock}) → {reviveable, free, cabinTypeId}` (ฟังก์ชันใหม่ · เพิ่มอย่างเดียว หลัง `clearBookingShareSexInTx`): unitIds ว่าง/ซ้ำ/รอบไม่ใช่เตียง ⇒ `{false,false,null}` ไม่มีคำสั่ง · SELECT `id cabinId berthId status` (ไม่ครบ ⇒ false) → lock ⇒ `lockBerthsTx({cabins})` 1c ทั้งเคบิน · ไม่ล็อก ⇒ ใช้แถวจาก SELECT เดิม → `planBerthsOf` · reviveable = ครอบทุกเตียงหลักขายได้ (sellable ∧ ≠EXTRA) ของทุกเคบินที่แตะ ∧ ทุกเตียงอยู่ในผัง ∧ ประเภทเคบินเดียว · free = ทุกแถว FREE · ≤ 3 คำสั่ง (ล็อก 3 · ไม่ล็อก 2) | `trips/capacity.ts` |
| `berthFactsOf` (hold ล่าสุดของการจอง → `unitIds` → bf) · `decideOf(..., bf?)`: `sellable ∧ bf.reviveable ∧ (snap.deckPlanVersionId ?? null) === d.deckPlanVersionId ∧ |unitIds| = s.seats` · `publicLeft = bf.free ? s.seats : 0` และคืนค่าที่แปลงแล้ว (→ `seatsLeftNow` · A3-m4) · `lateDecisionOf` ไม่แตะ | `trips/late-payment.ts` |
| tx: ลบด่าน a1a `!d.deckPlanVersionId` · รอบเตียง (ทุกครั้งที่ `deckPlanVersionId` ไม่ว่าง · A3-m1) ⇒ bf ล็อก 1c **หลัง 1a ก่อน decideOf** · REVIVED บนรอบเตียง: `holdBerthsForBasketInTx({mode:"WHOLE", policy, holdId "th_"+สุ่ม})` → `insertHoldInTx(..., pre {holdId, unitIds, cabinTypeId})` → `convertHoldForBookingInTx` เดิม · ล้ม ⇒ `INTEGRITY LATE_REVIVE_HOLD_FAILED` เดิม · ทัวร์: `reserveInTx` + `insertHoldInTx` เดิม | `trips/late-payment.ts` |
| preview: ลบด่าน a1a · bf ไม่ล็อกชุดเดียวใช้ทั้ง probe และรอบจริง | `trips/late-payment.ts` (`quoteLatePayment`) |
| ตัวอ่าน: `summary.sharedOpen[{cabinId, cabinCode, freeBerths, needsShop, allowedSex}]` (allowedSex มาจาก `cabin.share` ที่กรองสิทธิ์แล้ว ⇒ null ถ้าไม่มี canViewPassengers) · `cabins[].sale.berths {free, state}` (`berthSaleOf` ลำดับ WHOLE_ONLY → NOT_READY → NEEDS_SHOP → OPEN) · `hold.bookingCode` (LEFT JOIN `TripBooking` ในคำสั่ง 4 · null ในโค้ดเมื่อไม่มี canViewBookings) · `hold.heldAt` (`createdAt` ของแถว audit เดิมใน LATERAL) · `header.homePort` (`v."homePort"` คำสั่ง 1) · ชนิด `can.viewPassengers` · ไม่เพิ่มคำสั่ง (7 เท่าเดิม) | `trips/liveaboard/berth-map.ts` |
| `can.viewPassengers` จาก `has("trips.passenger.view")` (ค่ามีอยู่แล้ว) | `trips/liveaboard/berths-actions.ts:31` |

ไฟล์ต้องห้ามไม่ถูกแตะ (diff = 4 ไฟล์ข้างบน + ไฟล์นี้) · `capacity.ts` diff เพิ่มอย่างเดียว (0 บรรทัดลบ) · ไม่แตะ `late-payment-core.ts`/`agency/**`/`src/app/**`/`src/components/**`

## ลำดับล็อก (รอบเตียง) — ตามใบ ไม่มีชั้นใหม่
0 advisory เลขอ้างอิง → 0 `pay:<booking>` → สินค้า SHARE → 1a `lockDepartureWithPlan` → 1c `berthReviveFactsTx({lock:true})` (ทุกเตียงของเคบินที่แตะ · `{cabins}` ไม่ใช่ `{holds}` ของ hold เก่า) → `decideOf` → [REVIVED: 1a/1c ซ้ำของ tx เดียว (ไม่รอ) → FREE→HELD + held+n → 2a INSERT hold → CAS แปลง + HELD→SOLD + ผูกบรรทัด] → 2b → 2d → 2b′ → 2h

## ผลตรวจ (รันหลังการแก้ครั้งสุดท้าย)
- `qc-trips-l1.4a3`: **60/60** · NOTBUILT 0 · SKIP 0 (รันสองครั้ง เขียวทั้งคู่) · PC 6 · L 12 · R 10 · Q 5 · X 7 (XL1/XL2 ทั้งฝั่งรับเงินชนะ และฝั่งผู้ถือชนะ) · M 6 · V 8 · N 3 · E 3
- หมวด N ตรึง: ทัวร์ REVIVED 59 · REFUND 43 · quote 22 (เท่าเดิม) · V-8 คำสั่ง VM 7 / 7 (เรือเล็ก / 30 เคบิน)
- `qc-trips-l1.4a1a` 86/86 (L-1/L-2 ยังเป็น `NOT_SELLABLE` ตามที่ใบคาด — ฟิกซ์เจอร์ STAND-IN ไม่มีผังใน snapshot) · `qc-trips-l1.4a1c` 22/22 · `qc-trips-l1.4a2` 65/65
- `qc-trips-w1.4b` 131/132 — **S-10 แดงเหตุเดิม** "ไม่เรียก lockDeparture" (regex `lockDeparture\(` ไม่ตรง `lockDepartureWithPlan(` ที่ a1a เปลี่ยนไว้) · ส่วนอื่นของ S-10 (assertProductSellableInTx · blockOf COUNTER false · publicLeftOf · reserveInTx · pay advisory · ไม่มีนาฬิกาฐาน) ยังผ่าน — a3 ไม่ทำให้เกิดเหตุใหม่ และไม่ได้แก้โค้ดเพื่อเอาใจข้อนี้
- typecheck (`pnpm typecheck` ผ่าน iso + gate lock) = 0

## ข้อที่ตัดสินเอง
1. bf ไม่ล็อก (preview) ใช้แถว SELECT ขั้น 2 แทนคำสั่งที่สาม (ใบ §5.3 ข้อ 3 "SELECT เดียวกันไม่มี FOR UPDATE") — ผลเท่ากันเพราะ free/reviveable คิดจากแถวของ unitIds เท่านั้น · ประหยัด 1 คำสั่ง (ข้อสอบ L-2 ≤ 3 ผ่าน)
2. `unitIds` ซ้ำ ⇒ `reviveable=false` (ไม่มีคำสั่ง) — ทางปลอดภัย (NOT_SELLABLE ⇒ คืนเงินทางเดิม) · ไม่ควรเกิดเพราะ hold เขียน unitIds ไม่ซ้ำ
3. bf กรณีขั้น 2 ไม่ครบ ⇒ `free=false` ด้วย (เหตุที่ได้คือ NOT_SELLABLE เพราะ sellable ตกก่อน SOLD_OUT ในลำดับ D)
4. ไม่ส่ง `expectCabinTypeId` ให้ `holdBerthsForBasketInTx` (ใบไม่กำหนด · ประเภทตรวจแล้วใน bf ใต้ล็อกเดียวกัน)
5. `holdId` ใหม่ = `th_` + 32 hex (`randomBytes(16)`) — รูปเดียวกับ `newId` ของ capacity (ไม่ส่งออก)
6. `can` ของ `BerthMapVM` ทำ `viewPassengers` เป็นช่องบังคับ (ผู้สร้าง `can` มีที่เดียวคือ action)

## คำอ้างข้อสอบผิด
ไม่มี

## จุดเบี่ยงจากใบ
ไม่มี (ข้อ 1 ข้างบนเป็นรายละเอียดในกรอบ "≤ 3 คำสั่ง")

## หนี้/ส่งต่อ
- ORACLE-EDIT ของผู้คุมตาม §5.9 (ชื่อข้อ L-1/L-2 ของ a1a · CC §D.5 แถวรับเงินช้าบนรอบเตียง · ภาพ 08b) — ยังไม่ทำ (ไม่ใช่ไฟล์ของผู้สร้าง)
- w1.4b S-10 regex เก่า (`lockDeparture\(`) แดงตั้งแต่ a1a — ผู้คุม/ผู้เขียนข้อสอบตัดสิน
- เพื่อนบ้านอื่นของ §5.9 (`t1.6` `a1.1` `l1.4a1b` `w1.4` `w1.4b2` `t1.6b` `t0.7` `t0.8` `l1.2a2` `l1.3a1`) = ด่านผู้คุม
- จอ b: อังกฤษของป้าย `sale.berths.state` / `sharedOpen` ยังไม่มี (รอบ b)

## รอบแก้ r1 (19 ธ.ค. · มติผู้คุม · ผู้ตรวจโค้ด = ผ่าน ไม่มี MAJOR · ผู้ตรวจข้อสอบซ้ำ = mutant รอด 5/24)
- **m1** `late-payment.ts` `decideOf`: `publicLeft = bf.free && publicLeftOf(d) >= s.seats ? s.seats : 0` (รูปตรงตามมติ) — ตัวนับรอบรับไม่ได้ ⇒ REFUND SOLD_OUT บันทึกเงิน + คำขอคืนได้ (เดิม: ตัดสิน REVIVED → ตัวถือ SOLD_OUT → INTEGRITY → รับเงินไม่ได้) · ทางทัวร์ไม่แตะ
- **m5** REVIVED ส่ง `expectCabinTypeId: bf.cabinTypeId` ให้ `holdBerthsForBasketInTx` (ไม่เพิ่มคำสั่ง · หมวด N ยัง 59/43/22)
- m2 m3 m4 ไม่ทำ (มติ)
- ข้อสอบ +6 ใน `scripts/qc-trips-l1.4a3.mts` (มติผู้คุมให้ผู้สร้างเพิ่ม · หัวไฟล์บรรทัด r1): L-13 (M4b unitIds ซ้ำ ⇒ false ไม่มี SQL) · L-14 (M19 เตียงไม่อยู่ในผังของเคบินที่แตะ — ตั้งตรงฐาน: ย้าย cabinId ของแถว F1/x ไป D1 แล้วคืน) · R-11 (M11 |unitIds| 3 ≠ ที่นั่ง 2 ⇒ REFUND NOT_SELLABLE) · R-12 (M12 hold ล่าสุดเทียบ hold เก่าที่ตั้งตรงฐาน · ฉากตรง REVIVED บน D1 + ฉากกลับ SOLD_OUT · ทั้งทำนายและรับจริง) · R-13 (m1 ตัวนับเต็มตรงฐาน ⇒ REFUND SOLD_OUT ไม่ throw) · V-9 (M15 sharedOpen เฉพาะ sellPerBerth)
- พิสูจน์ (ใส่ทีละตัว → ชุดเต็ม → คืนจาก HEAD 552a6686d · diff ว่างทุกครั้ง · ไม่ commit mutant):

| mutant | จุด | ข้อที่แดง |
|---|---|---|
| M4b | capacity: ไม่ปฏิเสธ unitIds ซ้ำ | L-13 |
| M19 | capacity: ไม่ตรวจ `planIds.has` | L-14 |
| M11 | decideOf: ไม่ตรวจ `bf.unitIds.length === s.seats` | R-11 |
| M12 | berthFactsOf: hold เก่าสุด (`ASC`) | R-12 |
| M15 | berth-map: sharedOpen ไม่เช็ก `sellPerBerth` | V-9 |
| m1rev | decideOf: ถอย m1 (`bf.free ? s.seats : 0`) | R-13 |

- ผลหลังแก้: `l1.4a3` **66/66** · `l1.4a1a` 86/86 · `l1.4a1c` 22/22 · `l1.4a2` 65/65 · `w1.4b` 131/132 (S-10 แดงเหตุเดิม "ไม่เรียก lockDeparture") · typecheck 0
