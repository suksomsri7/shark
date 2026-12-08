# TRIPS A1.5a4 — ร้านยกเลิกการจองเอเจนซี่ (ผู้สร้าง เลน l4 · 9 ธ.ค. 2569)

อ้างอิง: ใบ "A1.5a4 — ใบสรุปปัจจุบัน" + §4.4 ง + มติผู้คุม a3b/a4 (9 ธ.ค. 2569) · ข้อสอบ `scripts/qc-trips-a1.5a4.mts` (52 ข้อ)
ก่อนเริ่ม: a3b r3 — `report-core.ts` ไม่ import `agency-collect-core` (เขียน `collectMode !== "AGENT"` ตรง + คอมเมนต์ชี้ตัวช่วย) ⇒ t1.7 S-3 เขียว

## สิ่งที่สร้าง
- `trips/agency-cancel.ts` (ใหม่) `cancelAgencyBooking(ctx STAFF, {bookingId, mode QUOTE|EXECUTE, reasonKind, reason 1–120, expectedVersion?, idempotencyKey?})` (:165) ส่งออกทาง `trips/index.ts:667`
  - สิทธิ์ `trips.refund.approve` ตรวจในบริการ (:74 สมาชิกที่ยอมรับแล้ว + `evaluate` ของ core/rbac กับหน่วยของ ctx)
  - ของทางนี้ = `collectMode AGENT` + มีบัญชี + `CONFIRMED` · อื่น (ตรง · PAY_NOW ที่ยัง HOLD · ร้านอื่น · ไม่มี) ⇒ `sellFail("NOT_FOUND")` ตัวเดียว
  - ด่านเหตุ (:104 · QUOTE และ EXECUTE · ใต้ล็อกใน EXECUTE): A9 CONTRACT + CUSTOMER ⇒ FORBIDDEN `CANCEL_POLICY_CONTRACT` · รอบที่ร้านยกเลิก + CUSTOMER ⇒ VALIDATION `REASON_KIND_ON_CANCELLED_DEPARTURE` · now ≥ startsAt + CUSTOMER ⇒ STATE_CONFLICT `DEPARTURE_STARTED` (ข้อความไทยตามใบใน messageTh · อังกฤษใน `AGENCY_CANCEL_TEXT`)
  - ยอด (:114): `refundQuoteFromSnapshot` (paid = payable · deductions 0 · หลักฐานเก็บแทน · ขั้นต่ำตามประกาศ = คำเตือน) → `cancellationOf` (A23 จาก snapshot · ไม่ได้จด ⇒ true) · `keepSatang = netToShop + cancellation` · `seatsBack {allot, public}`
  - EXECUTE (:202): 0 `lockMoneyKey("refund", bookingId)` → อ่าน (กันซ้ำ: audit `keyHash`/`bodyHash`) → 1a `lockDeparturesInTx` → 1b แถวโควตาของบรรทัด SEAT เรียง id FOR UPDATE → 2b การจอง FOR UPDATE (ตรวจซ้ำ: ของทางนี้ · รุ่น · ด่านเหตุบนรอบที่ล็อก) → ที่นั่ง `returnAllotSeatsInTx` (returnToQuota = X25 ∧ รอบไม่ถูกยกเลิก · MINOR 13) + `returnSoldInTx` (:228/:233) → `casStatus CONFIRMED→CANCELLED` (:236) → `releasePromoInTx` → 2e คอมฯ PENDING → status/clawback ตาม cancellationOf (:240 · ไม่ใช่ PENDING ⇒ STATE_CONFLICT COMMISSION_STATE) → 2f `postBookingLedgerInTx` ctx SYSTEM `agency.cancel` แถว CANCELLATION เดียว (refEntryId = แถว CHARGE · ยอด 0 ⇒ ไม่มีแถว · :250) → แถวผล `AGENCY_MONEY_HELD → AGENCY_SETTLED` (:254) → 2h `trips.booking.cancelled` + audit `trips.booking.agency_cancel` (:258/:260)
- migration `20270204000000_trips_a15a4`: แทน CHECK แถวผล 6 ค่า (+AGENCY_SETTLED) · หมายเหตุตรวจก่อนลง/ถอย (ถอยได้เมื่อไม่มีแถว AGENCY_SETTLED)
  - ลงฐาน QC ของเลนนี้ด้วย `bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec prisma migrate deploy` (ไม่แตะ `_prisma_migrations` เอง) · ก่อนลง PC-10: ไม่มีแถวผลบนฐาน (ค่านอกชุด 0)
- `cancel-departure-core.ts:13` CANCEL_OUTCOMES + `AGENCY_SETTLED` · ป้าย `AGENCY_SETTLED_LABEL` ("ปิดกับเอเจนซี่แล้ว" / "Settled with agency")
- `cancel-departure.ts:753,801` การ์ด `status.agencySettled` (recon ไม่นับเป็นรออยู่แล้ว)

## ผ่านด่านเอเจนซี่อย่างไร
`transitionBookingInTx` (booking.ts) ไม่ถูกแก้ — ด่าน "ยกเลิกการจองเอเจนซี่ที่ขายแล้ว ⇒ FORBIDDEN" ยังปิดทุกผู้เรียก · ทางนี้ไม่เรียก transitionBookingInTx แต่เรียก `casStatus` (primitive ภายในของ booking.ts ที่ส่งออกให้โมดูล trips แล้วตั้งแต่ a3 · ใช้ใน agency-booking.ts) ตรง · ผู้เรียก `cancelTripBooking` บนการจองเอเจนซี่ยังได้ FORBIDDEN AGENCY_NOT_ENABLED (DC-1)

## ลำดับล็อกที่ทำจริง
0 advisory `refund:<bookingId>` → 1a รอบ → 1b โควตา (เรียง id) → 2b การจอง → (ที่นั่ง: ล็อกเดิม) → 2b CAS → กฎโค้ด → 2e คอมฯ → 2f หัวสมุด/สมุด → แถวผล → outbox/audit
- รับยอดส่ง: advisory `pay:<id>` (คีย์ต่าง) → 1a → 1b → 2b · การจอง HOLD เท่านั้น (ทางนี้ CONFIRMED เท่านั้น)
- ยืนยัน (ใบอื่นของบัญชีเดียว): … → 1a (รอบของตัวเอง) → 1b → 2e → 2f — 2f ร่วมกัน ล็อกท้ายสุดทั้งคู่
- T1.6 ร้านยกเลิกรอบ: 1a → 2b — ตรงกัน (1a ก่อน 2b) · ใครได้ 1a ก่อนชนะ (C-2 ก/ข)
- งานเลยเส้นตาย: 1a (returnSoldInTx) → 2b → แถวผล — ตรงกัน · งานแตะเฉพาะแถว PENDING/AGENCY_MONEY_HELD (jobs.ts:849) ⇒ AGENCY_SETTLED ไม่ถูกแตะ
- ตัวกวาด: 1a → hold — ไม่แตะการจอง CONFIRMED

## บรรทัดที่การจองตรงผ่าน
- ไม่แตะ `refund.ts` `booking.ts` `money*.ts` `state.ts` `capacity*.ts` `quota.ts`
- `cancel-departure.ts:801` (+ type :753) การ์ดเพิ่มช่อง `agencySettled` = 0 สำหรับรอบที่ไม่มีเอเจนซี่ (ช่องอื่นเท่าเดิม · DC-2)
- `cancel-departure-core.ts:13` ค่าในรายการเพิ่ม 1 ค่า (ไม่มีตัวอ่านอื่นใน src)
- migration: CHECK รับค่าเพิ่ม 1 ค่า (ค่าเดิมทั้ง 5 ยังรับ)

## ข้อเบี่ยง
- D-1 คืนที่สาธารณะผ่าน `returnSoldInTx` ไม่ส่ง policies ⇒ ไม่เสนอรายการรอในธุรกรรมนี้ (แบบ settleNoMoney ของ T1.6) — ใบไม่ระบุ
- D-2 คอมฯ ที่ไม่ใช่ PENDING (EARNED/SETTLED ของ A1.7) ⇒ STATE_CONFLICT COMMISSION_STATE (ไม่ยกเลิก) — ปลอดภัยไว้ก่อน
- D-3 ไม่ส่ง idempotencyKey ⇒ ทำได้แต่ไม่มีผลเดิม (ส่งซ้ำ ⇒ NOT_FOUND เพราะไม่ CONFIRMED แล้ว)
- D-4 audit ไม่จดข้อความเหตุ (อาจมีชื่อคน) — จด reasonKind + ยอด + ที่นั่ง + keyHash/bodyHash

## ข้อสอบที่ดูผิด (ไม่ได้ดัดโค้ด)
- O-1 X-8: ฟิกซ์เจอร์ `mkConf("NP0", {prod: "NP"})` ส่ง `expectedRemitSatang` 718,150 ของสินค้า A — สินค้า NP ไม่มีค่าอุทยาน ยอดส่งร้านจริง 598,150 ⇒ prepare ปฏิเสธ PRICE_CHANGED (แกน a3 ถูก) ก่อนถึงทาง a4
- O-2 G-4: `requestAgentAdjustApproval` ⇒ FORBIDDEN APPROVAL_POLICY_REQUIRED — ฟิกซ์เจอร์ไม่ได้ตั้งผู้อนุมัติของร้าน (ขั้น 1 −718,150 หัวสมุด 0 ผ่านแล้วก่อนถึงขั้น 2)
- O-3 C-2: `outcomeOf` ประกาศ (const) ในส่วน D หลังข้อ C-2 ⇒ "Cannot access 'outcomeOf' before initialization" (TDZ)
- O-4 D-4: `snapB` รวมตัวนับที่นั่งของรอบ — งานเลยเส้นตายปิดการจองตรงของรอบเดียวกัน (ตัวควบคุมที่ข้อเดียวกันบังคับ) ⇒ sold 2→0 ⇒ snapB ต้องเปลี่ยน · ส่วนของเอเจนซี่ (สถานะ/สมุด/คอมฯ/หัวสมุด/แถวผล AGENCY_SETTLED) เท่าเดิมตามผลที่พิมพ์

## ผลรัน
`/root/trips-runs/l4-a15a4-b1/summary.txt`

## หมายเหตุเพิ่ม r1
- t1.6 P-5 ตรึง CANCEL_OUTCOMES 5 ค่า — ใบ a4 ข้อ 3 + a4 MG-3 บังคับเพิ่ม AGENCY_SETTLED ⇒ ต้อง ORACLE-EDIT (ค่าคงที่ ไม่ใช่พฤติกรรม)

## r2 (ผู้ตรวจ MERGE WITH DEBTS · m-1 m-2 m-3)
- m-1 agency-cancel.ts:180 EXECUTE ต้องมี `expectedCancellationSatang` (ไม่มี ⇒ VALIDATION details.field) · :238 ยอดใต้ล็อก (หลัง 2b · ก่อนคืนที่นั่ง/เขียนใด) ≠ ยอดที่ส่ง ⇒ PRICE_CHANGED reason CANCELLATION_CHANGED + `details.quote` ใบเสนอใหม่ + ข้อความไทย (:47)
- m-2 agency-cancel.ts:206 `loadCapacityPolicies` ก่อนเปิด tx (แบบ refund.ts executeTripRefund :793) · :249 `returnSoldInTx(…, policies)` ⇒ returnCoreTx → offerNextInTx ทางเดียวกับคืนเงินการจองตรง · ที่คืนเข้าโควตา (returnAllotSeatsInTx) ไม่เสนอ
- m-3 :179 EXECUTE ต้องมี `idempotencyKey` (ไม่มี ⇒ VALIDATION details.field) · :59 `goneOrNF` — การจองเอเจนซี่ของร้านนี้ที่ CANCELLED แล้ว (คีย์ใหม่ หรือ QUOTE) ⇒ STATE_CONFLICT ALREADY_CANCELLED + ข้อความไทย (:48) · ตรง/ร้านอื่น/ไม่มี/HOLD ⇒ NOT_FOUND เดิม · คีย์เดิม ⇒ replayed เดิม
- หนี้: ป้าย AGENCY_SETTLED บนจอ (รอบจอ) · คอมฯ ที่ไม่ใช่ PENDING ขวางการยกเลิก (A1.7)
- ผลรัน: `/root/trips-runs/l4-a15a4-b2/summary.txt`

## r2 ผู้สร้างคนที่ 2 (ต่อจาก wip d88fb6b59 · 9 ธ.ค.)
- ตรวจโค้ดค้าง m-1 m-2 m-3 ครบตามใบ · เพิ่ม: `runTx` → `runTxC` + ส่ง `offerFailures` ของ returnSoldInTx เข้า ctx ⇒ ข้อเสนอรายการรอที่ล้มถูกรายงานหลัง commit (แบบ T0.6)
- ผล: a4 54/56 · a3b 53/53 · a3 63/63 · typecheck 0 error
- แดง 2 ข้อ = ข้อสอบยังเขียนตามพฤติกรรมก่อนมติ r2 (ไม่ดัดโค้ด):
  - G-6 คาด NOT_FOUND สำหรับคีย์ใหม่บนการจองที่ยกเลิกแล้ว — m-3 กำหนด STATE_CONFLICT ALREADY_CANCELLED (ได้ตามนั้น · คีย์เดิม replayed ✓)
  - SX-3 คาดที่ว่าง [0,2] หลังยกเลิก — m-2 เสนอรายการรอใน tx เดียวกัน ⇒ ที่ว่าง [0,0] + คนรอ OFFERED ทันที (imm OFFERED · ทางเดียวกับคืนเงินการจองตรง)
