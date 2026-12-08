# wo-notes · TRIPS A1.5a3 — ผู้สร้าง รอบ 1 (8 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.5`)

ฐาน 432f41d7b · ใบ "A1.5a3 — ใบสรุปปัจจุบัน" + มติต่อท้าย 8 ข้อ · ข้อสอบ `scripts/qc-trips-a1.5a3.mts` (61) · ผล `/root/trips-runs/l4-a15a3-b1/`

## ข้อเท็จจริงที่ตรวจก่อนสร้าง
- `prepareCore` กับผู้กระทำ AGENT: `linesGate` (ชนิด TRIP + หน่วย) ผ่าน · `overrideGate` ผ่านเมื่อไม่มีราคาแก้มือ (มี ⇒ FORBIDDEN เพราะไม่ใช่ STAFF) · `approvalsGate` ไม่ทำอะไรเมื่อไม่มีคำอนุมัติ · `quoteTrips(sc AGENT)` ใช้ port ราคาเอเจนซี่ (ข้อสอบเรียก `installAgencyPricingPort` ก่อน) · **`loadCapacityPolicies` ปฏิเสธ AGENT** (parseCtx) ⇒ agency-booking เรียกด้วย SellCtx ผู้กระทำ SYSTEM `agency.confirm` (ค่าตั้งของรอบไม่ขึ้นกับผู้กระทำ) · `lockDeparturesInTx` (quota) ก็ parseCtx ⇒ ใช้ ctx SYSTEM เช่นกัน
- `assertDeparturesSellableInTx` กับช่อง `AGENT_*`: คำนวณปิดรับจาก T6 (`cutoffsFor`) ไม่ใช่คอลัมน์ `cutoffAt` ⇒ เพิ่มการอ่าน `cutoffAt` ของรอบหลัง 1a ใน agency-booking (แบบ `holdFailure` ของทางถือ `capacity.ts:394`) — ข้อสอบ G-6 แก้คอลัมน์
- `cancelTripBooking` (T0.6): ข้อสอบ P-8 ส่ง `{bookingId, expectedVersion, reason, idempotencyKey}` — ผ่านได้ (P-8 เขียว)
- สินค้าไม่ใช่ THB: สร้างสินค้า TOUR สกุล USD ไม่ได้เลย (CHECK `TripProduct_thb_unless_liveaboard_check`) ⇒ ทางยืนยันไม่ถึงราคา · ใน decide มีด่าน `CURRENCY_NOT_ALLOWED` (ยังไม่มีทางทดสอบ)
- snapshot เอเจนซี่มี A30/A31 (K-1 เขียว)

## สิ่งที่สร้าง
- «trips/agency-booking.ts» (ใหม่ · 343): `prepareAgencyConfirm` `:74` · `confirmAgencyHoldInTx` `:170` · `recordAgencyRemittance` `:260` · `agentMoneyFactsOf` `:327` · INSERT `AgentCommission` (NETTED · PENDING) · ก้อนเตรียมแช่แข็ง + ลงทะเบียน WeakSet
- `trips/booking.ts` (+49 −21 · เพิ่มอย่างเดียว): ส่งออก `prepareCore` `:660` `finalizeCoreInTx` `:991` `seal` `:643` `casStatus` `:1373` `basketByKey` `insertBasket` `lockProductsInTx` `ProductRef` · `extra.agency.decide` แทน `initialBookingStatus` `:718–722` · วิธีจ่าย `:749` · `holdMode "AGENCY"` `:596` · `PreparedConfirm.agency` `:622` · ช่องเอเจนซี่ตอนเขียนการจอง `:1088` · `publicTokenHash` สุ่ม `:1058` · บรรทัดแยกแหล่ง + `allotmentId` `:1092,:1161` · งวด `:1110` · ด่าน `transitionBookingInTx` `:1401` · `changeImpl` `:1693` · `moveCancelledBookingInTx` `:1858`
- `trips/cancel-departure.ts`: `:261` (AGENCY_MONEY_HELD เสมอ) · `:366` settleNoMoneyInTx เข็มขัด · `:577` NO_MONEY ของร้านบนการจองเอเจนซี่ (แถวผลเก่า PENDING) ⇒ FORBIDDEN ก่อนตรวจเหตุผล · `:658` งานเลยเส้นตาย
- `trips/agent-ledger.ts`: ทางการจอง 1–6 แถว · PAYMENT+bookingId (`:72`) · m-7 REFS_OWNER (`:152`) · `referenceSeenTx` (`:267`)
- `trips/agent-ledger-core.ts`: ข้อความไทยของเหตุใหม่ (มติข้อ 7) · `agency/agent-money.ts`: REFERENCE_SEEN (`:163`) · `outbox-consumers.ts` + `automation/labels.ts` (`agency.credit.exceeded` · เว็บฮุคได้จาก spread) · `trips/index.ts` ส่งออก

## ลำดับล็อก (ตามที่สร้าง)
- ยืนยัน: 0 ตะกร้า INSERT ON CONFLICT (คีย์ `ag:<agent>:<key>` · ชน ⇒ แฮชเดิม = ผลเดิม duplicated / ต่าง = IDEMPOTENCY_CONFLICT) → 0′ `agentGateTx` → สินค้า FOR SHARE → 1a `lockDeparturesInTx` → อ่าน cutoffAt → หยุดขายรายเอเจนซี่ → 1b `lockAllotsOfHoldsTx` → 2a ผูก basket → `finalizeCoreInTx` (ยืนยันขายได้ · ผู้จอง · เลขจอง · การจอง/บรรทัด · event · ตะกร้า) → CREDIT/WALLET `convertCoreTx(allowAllot)` | PAY_NOW CAS purpose→PAYMENT → 2e คอมฯ → 2f `postBookingLedgerInTx` (SYSTEM `agency.confirm` + guard `creditDecision` ค่า ณ prepare) → 2h event `agency.credit.exceeded` (WARN) + audit
- รับยอดส่ง: runTx → 0 `lockMoneyKey("pay")` → อ่านการจอง → replay/ALREADY_CONFIRMED (ก่อน expectedVersion · มติข้อ 3) → version → ยอด → hold PAYMENT ACTIVE → REFERENCE_SEEN → `convertCoreTx` (1a→1b) → 2b `casStatus HOLD→CONFIRMED` → 2e คอมฯ → 2f ชุด CHARGE + PAYMENT −R (`pay:rem:<b>`) → 2h `trips.booking.confirmed` + audit `trips.booking.agency_remittance` (keyHash)

## บรรทัดที่การจองตรงผ่าน (เปลี่ยนแล้ว)
- `booking.ts:718–722` ตัดสินสถานะ: `extra.agency` ไม่มี ⇒ เรียก `initialBookingStatus` เหมือนเดิม (นิพจน์เงื่อนไข) · `:749` payMethod: `agencyPay` null ⇒ นิพจน์เดิม
- `:1058` publicTokenHash: `P.agency` ไม่มี ⇒ `sha256hex(token)` เดิม · `:1088` spread ว่าง · `:1092` `cols.items` เดิม · `:1110` งวดเดิม · `:1161` ไม่มีคีย์ allotmentId (แถวเดิมทุกไบต์)
- **คำสั่งเพิ่มในทางการจองตรง**: `transitionBookingInTx :1401` — SELECT อ่านอย่างเดียว 1 คำสั่ง เฉพาะเมื่อ `to = CANCELLED` จากสถานะขายแล้ว · `changeImpl :1693` — SELECT อ่านอย่างเดียว 1 คำสั่งหลัง readBooking · `moveCancelledBookingInTx :1856` — SELECT FOR UPDATE เดิมเพิ่มคอลัมน์คำนวณ `agency` (แถวเดียวกัน ล็อกเดียวกัน)
- `cancel-departure.ts :261` นิพจน์ (การจองตรง ⇒ PENDING เหมือนเดิม) · `:658` ข้อความ SQL ของงานเลยเส้นตายเปลี่ยน (การจองตรงได้ผลเดิม) · `:366` `:577` เงื่อนไขบริสุทธิ์ (การจองตรงไม่เข้า)

## การเบี่ยง / ตีความ
1. `BAD_STATE` ไม่อยู่ใน SellErrorCode ของ trips — รับยอดส่งซ้ำบนการจองที่ CONFIRMED แล้วคืน `BAD_STATE ALREADY_CONFIRMED` ตามข้อสอบ (cast) — ข้อความต่อรหัสของ trips ว่าง
2. A13/A14 + overdue อ่าน ณ prepare (ใบสรุป) · audit ของยืนยัน `actorId` = agentUserId (ใบเขียน AgentAccountMember.id — ไม่ได้ค้น member)
3. ตรวจ `cutoffAt` ของรอบเพิ่มใน agency-booking (ดูข้อเท็จจริงข้างบน)
4. สิทธิ์ `trips.payment.record` ของรับยอดส่งตรวจที่ action (แบบบริการ trips อื่น) — บริการตรวจแค่ STAFF

## ผล — ดูท้ายไฟล์
- `qc-trips-a1.5a3` **54/61** — แดงทั้งหมดเป็นข้อสอบ/ฟิกซ์เจอร์ (ไม่แก้โค้ดตาม):
  - G-7: ฟิกซ์เจอร์สร้างสินค้า TOUR สกุล USD ไม่ได้ (CHECK `TripProduct_thb_unless_liveaboard_check` 23514) — ข้อสอบพัง
  - P-5 P-8 ST-1 Z-1: ค่าคงที่ I9b ชี้ hold เดียวกันทุกข้อ = hold ฟิกซ์เจอร์ของ G-1 (`fxHold purpose AGENT_REQUEST` โดยไม่มี AgentRequest PENDING) — ฟิกซ์เจอร์ทำ I9b ผิดเอง · ส่วนพฤติกรรมของข้อเหล่านี้ผ่าน (ผลเดียว · ไม่มี 40P01 · L4)
  - C-3: ส่วนการจองเอเจนซี่ผ่าน (FORBIDDEN AGENCY_NOT_ENABLED) · ตัวควบคุม "การจองตรง NO_MONEY ⇒ ok" throw `Cannot read properties of undefined (reading 'filter')` จาก `seatsOfSnapshot` ของ `settleNoMoneyInTx` เพราะฟิกซ์เจอร์ `rawBooking` ใส่ `policySnapshot "{}"` — ทางเดิมไม่เปลี่ยน (การจองตรงไม่เข้าเงื่อนไขใหม่)
  - O-2: ข้อสอบส่ง `changeTripBooking` โดยไม่มี `quoteId`/`quoteExpiresAt` ⇒ VALIDATION ของ schema ก่อนถึงด่าน (ใบ: ด่าน "หลังอ่านการจอง") — ไม่ย้ายด่านขึ้นก่อนตรวจรูป (จะเพิ่มคำสั่งอ่านให้คำขอผิดรูปของการจองตรง)
- `qc-trips-t0.6` 126/126 · `qc-trips-t1.6` 115/125 — S-1 (โฟลเดอร์ migration agency_a15 ของฐาน) S-3 (agent-money.ts) = ขอบเขต · CD-3 CD-7 NM-1 NM-2 MV-15 RC-1 RC-2 MV-25 = ตรึงพฤติกรรมเดิมของการจองเอเจนซี่ยอด 0 (PENDING) ที่ใบ B-1 เปลี่ยนเป็น AGENCY_MONEY_HELD/ปฏิเสธ NO_MONEY · การจองตรงในชุดเดียวกันเขียว
- `qc-trips-a1.5a1` 99/101 (S-1 S-2 ขอบเขต) · `qc-trips-a1.5a2` 59/61 (S-1 ขอบเขต · V-2 ฟิกซ์เจอร์ใช้ reference เดิมซ้ำ ⇒ ได้ REFERENCE_SEEN ตามใบ a3)
- typecheck 0 (หลังแก้ชนิดคำขอราคา) · fitness 56/56

## ไม่ได้ยืนยัน
- `CURRENCY_NOT_ALLOWED` (ไม่มีทางสร้างสินค้าไม่ใช่ THB) · พายุ CS-1…CS-8 นอกจาก ST-1 · คอมฯ เกิน int4 · ชุดถดถอยอื่น (t1.6b w1.2 t0.7 ฯลฯ — มติข้อ 8 ผู้คุมรัน)

## รอบ 2 (8 ธ.ค. · ผู้ตรวจ m-1 m-3 m-5 m-6)
- m-1 นาฬิกาสดในธุรกรรมยืนยัน = now ของ prepare + เวลาจริงที่ผ่านไป (คิดหลังได้ล็อก 1a) ใช้กับ cutoffAt · หยุดขาย · ผูก hold · finalize/แปลง — `agency-booking.ts:220` (ก้อนเตรียมเก็บ `wallAt` `:168`) · ราคา/ยอด/วงเงินยังเป็นค่า ณ prepare
- m-3 รับยอดส่งที่ยืนยันแล้ว ⇒ `STATE_CONFLICT ALREADY_CONFIRMED` `:319` · ข้อความไทยของเหตุ: `abort` ใส่ message/messageTh `:37` · `withText` ครอบผล prepare/รับยอดส่ง `:46` · เติม PREPARED_REQUIRED BASKET_PENDING AGENT_STOP_SELL ใน `LEDGER_REASON_TH`
- m-5 หัวไฟล์ `:15` + ชนิดผล `:87`: ยืนยันซ้ำคืน creditLeftSatang null · warning null · สัญญาก้อนเตรียม (โพรเซสเดียว · ห้ามเก็บ) หัวไฟล์ `:13`
- m-6 รับยอดส่ง receivedAt ขอบเดียวกับ a2 (ไม่อนาคต · ไม่เกิน 400 วัน) `:296`
- ผล (`/root/trips-runs/l4-a15a3-b2/summary.txt`): a1.5a3 **63/63** · t0.6 126/126 · typecheck 0 · fitness 56/56 · ไม่มีข้อที่ตรึงนาฬิกา prepare แดง
