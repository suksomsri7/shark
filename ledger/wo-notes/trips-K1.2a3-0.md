# wo-notes — TRIPS K1.2 รอบ a3-0 (เต็ม · ทางรับเงิน) · ผู้สร้าง · 11 ธ.ค. 2569

กิ่ง `wip/trips-k1.2a3` (ฐาน 2bc44c103) · ทรี l3 · ไม่มี migration · ไม่แตะ POS / `markPaid` / `createOrder` / `cancelOrder` (หน้าตา+พฤติกรรมเดิม · แยกแกนอย่างเดียว)

## ผลตรวจเอง
- `qc-trips-k1.2a3-0` **37/37 สี่รอบ** (ไม่ตั้งตัวกรอง · รอบ 3–4 หลังแก้สุดท้าย) · log `/root/trips-runs/k11/builder-a30-{1,2,3,4}.log`
- `qc-trips-k1.2a2` 57/57 · `qc-trips-k1.2a2v` 20/20 · `qc-trips-k1.2a1` 58/58 · `qc-trips-k1.1` 129/129 · `qc-ticket-money` 6/6 · `qc-ticket-cancel` 10/10 · `qc-ticket-public` 24/24
- typecheck ในเครื่อง (`NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M … pnpm typecheck`) 0 error
- งบคิวรี loadTicketEventVM = 7 (เท่าค่าฐาน PC-3 · pendingOrders อยู่ในคำสั่ง GROUP BY เดิม)

## ไฟล์ต่อหัวข้อ
- `ticket/service.ts`
  - แยกแกน (MINOR-1): `createEventInTx` (จาก createEvent) · `addTicketTypeInTx` (จาก addTicketType) · `updateEventTimeInTx` (จาก updateEvent ส่วนเวลา) · `setEventStatusInTx` (จาก setEventStatus) · `cancelOrderCore` (จาก cancelOrder · คืน {cancelled, wasPaid} · opts inTx/lockTimeout) — ฟังก์ชันเดิมเรียกแกน รูปผลเดิม (L-1/L-2 เขียว)
  - แกนขาย `createOrderCore(…, opts {cutoffMinutes})` ⇒ หลัง 1a + อ่านอีเวนต์ซ้ำ ตรวจ `now ≥ cutoffAt ?? startsAt − K2` ⇒ CUTOFF_PASSED (createOrder เดิมไม่ส่ง = ไม่ตรวจ)
  - `createOrderAs`: markPaid:true ⇒ (สิทธิ์ก่อน) VALIDATION reason USE_SELL_AT_COUNTER · K2 ก่อนธุรกรรม · CUTOFF_PASSED
  - `updateTicketTypeAs`: สิทธิ์ตามช่อง (active:false ⇒ ticket.type.delete · active:true/ช่องข้อมูล ⇒ ticket.type.create)
  - ตัวห่อใหม่: `createEventAs` `updateEventAs` `setEventStatusAs` `archiveEventAs` `addTicketTypeAs` `sellAtCounterAs` `markPaidAs` `cancelOrderAs` `checkInAs` + `resolvePaymentOutcome` · `payViaMarkPaid` · `cutoffMinutesOf`
- `ticket/sessions.ts`: ด่าน EVENT_CLOSED ใต้ E ใน `updateSession` `setSessionCapacity` `setTypeQuota` · `setChannelQuotaAs` ⇒ SELECT ธรรมดาหลัง 1a (`setChannelQuotaInTx(…, {eventOpenGate})` · a1 `setChannelQuota` ไม่ตรวจ = เดิม)
- `ticket/screens.ts`: `sessions[].pendingOrders` · `days[].pendingOrders` (PENDING ไม่มี hold ACTIVE · FILTER ในคำสั่ง orderCount เดิม)
- `ticket/index.ts`: export ตัวห่อ a3-0

## ทางเงิน sellAtCounterAs (ไล่ข้อ 1–8 ของใบ §8.2.2)
1. ด่าน → สิทธิ์ (order.create · paid:true + markPaid) → zod strict (requestId uuid · ไม่รับ channel) → K2 → posBound (`systemForUnit(…,"POS")`)
2. ชั้น 0 `pg_advisory_xact_lock(hashtext('ticket-sell:' || tenantId || ':' || requestId))` → อ่าน audit `ticket.order.create` (24 ชม.) → พบ ⇒ เล่นซ้ำ · ไม่พบ ⇒ ธุรกรรม A = แกนขาย (markPaid:false · cutoff) + audit `{requestId, orderId, paidRequested}` · ล้ม ⇒ ย้อน คืนรหัสของแกน (EVENT_NOT_FOUND ⇒ NOT_FOUND)
3. paid:false ⇒ RESERVED
4–6. `markPaid` เดิมใน try (posCode = PosSaleError.code หรือ "ERROR") → `resolvePaymentOutcome` อ่านสถานะออเดอร์ + `pos.saleStatusByKey` (PAID+ไม่ผูก POS/ยอด 0/บิล PAID ⇒ PAID · PAID+ผูก POS+ไม่มีบิล PAID ⇒ PAYMENT_UNCERTAIN ไม่ยกเลิก · CANCELLED ⇒ STATE_CONFLICT {status, saleStatus} · PENDING ⇒ ข้อ 8)
7. เล่นซ้ำ: paidRequested false ⇒ RESERVED เดิม (มติเพิ่ม 1) · มี payFailed ⇒ ผลเดิมจากแถวนั้น · อื่น ⇒ ข้อ 6 · PENDING ⇒ ข้อ 4 (กู้) · ไม่เขียนฐาน (มติเพิ่ม 5)
8. PENDING: keepOnPayFail ⇒ คง PENDING · ค่าเริ่ม ⇒ `cancelOrderCore` (= cancelOrder เดิม) · ยกเลิกไม่สำเร็จ ⇒ กลับข้อ 6 · audit `ticket.order.payFailed {requestId, orderId, reason, orderCancelled}` (ธุรกรรมสั้น · ผู้กระทำ USER) ⇒ PAYMENT_FAILED
- `markPaidAs`: อีเวนต์ CANCELLED ⇒ EVENT_CLOSED · ไม่ PENDING ⇒ STATE_CONFLICT · ตัวตัดสินเดียวกัน · PENDING หลังรับเงิน ⇒ PAYMENT_FAILED คง PENDING (มติเพิ่ม 2) · PAID ⇒ audit `ticket.order.markPaid`

## จุดเบี่ยง/ตัดสินเอง
1. **ชั้น 0 ถือตลอดคำขอ (ไม่ใช่เฉพาะธุรกรรม A/R)** — ใบ §8.2.2 ข้อ 7 ให้คำขอที่สองรอ advisory เฉพาะธุรกรรม A/R แล้วอาจเห็น PENDING ระหว่างคำขอแรกรับเงิน ⇒ `markPaid` แพ้ claim แล้ว return ⇒ อ่านซ้ำเจอ PAID แต่บิลยังไม่ถูกสร้าง (คำขอแรกอยู่ใน createSale) ⇒ หน่วยผูก POS ได้ **PAYMENT_UNCERTAIN** ไม่ใช่ผลเดียวกัน (ขัด D-1 "ผลทั้ง 5 เท่ากัน" และเป้าหมาย "คลิกสองครั้ง ⇒ ผลเดิม") · ที่ทำ: ธุรกรรมกำกับ (guard · lock_timeout 5 วิ · timeout 120 วิ) ขอ advisory ก่อนเสมอแล้วถือจนคำขอจบ (ธุรกรรม A ยัง commit ก่อนรับเงินบนการเชื่อมต่ออื่น · รับเงิน/ยกเลิกชดเชยนอกธุรกรรม A ตามใบ) · ลำดับล็อก: advisory ชั้น 0 ก่อนทุกอย่าง · ไม่มีเส้นใดขอ advisory ของ requestId หลังถือล็อกอื่น ⇒ ไม่มีวง · ราคา: คำขอซ้ำรอได้ถึง 5 วิ ⇒ BUSY · ถือการเชื่อมต่อ 1 เส้นต่อคำขอที่กำลังรับเงิน · ทางเลือกถ้าผู้คุมไม่รับ: (ก) คงแบบนี้ (ข) ทำตามใบตรงตัวแล้วยอมให้ D-1 ได้ PAYMENT_UNCERTAIN ในคำขอที่ตามมา (ค) ใบใหม่ (เช่น poll บิลสั้น ๆ ในทางเล่นซ้ำ)
2. audit `ticket.order.markPaid` (markPaidAs) และ `payFailed` เขียนในธุรกรรมสั้นของตัวเองหลังตัดสินผล — `markPaid` เปิดธุรกรรมเองและห้ามแก้ จึงเข้าไปธุรกรรมเดียวกับ claim ไม่ได้
3. `setEventStatusAs` เขียน audit `ticket.event.status` เพิ่ม (ใบระบุเฉพาะ audit ซิงก์รอบ) · `setEventStatusInTx` อ่านสถานะเดิม 1 คำสั่งเพิ่ม
4. `createEventAs`: endAt ≤ startAt ⇒ VALIDATION END_BEFORE_START · saleMode ไม่ส่ง = SESSION
5. `cancelOrderAs` ออเดอร์ CANCELLED อยู่แล้ว ⇒ STATE_CONFLICT {status} (ไม่เรียกแกน) · แพ้แข่ง ⇒ STATE_CONFLICT · สำเร็จ ⇒ audit `ticket.order.cancel` ในธุรกรรมเดียวกับการยกเลิก (ผ่าน `cancelOrderCore` opts.inTx) + lock_timeout 5 วิ
6. `checkInAs` ไม่เขียน audit (ใบไม่ระบุ · รูปผลเดิม)
7. ข้อผิดพลาดไม่คาดคิด (เช่น commit ล้มจากตัวกระตุ้นเลื่อนตรวจ G-4) ยัง throw ต่อผู้เรียก (แบบ a2 · ชั้น action แปลง 500)

## คำอ้างข้อสอบผิด
- ไม่มี

## หนี้ (ปลายทาง)
- OQ267 ขยาย (ไม่แก้ในใบ): ร้าน POS บังคับกะต้องมีกะที่หน่วยตั๋ว · บิลเงินสดตายตัว · outbox `ticket.order.paid` ยิงก่อน POS ใน `markPaid`
- b1: ปุ่มจอใหม่ใช้ตัวห่อเท่านั้น (createOrderAction{markPaid}/markPaidAction เดิมยังอยู่) · ข้อความไทยของ PAYMENT_FAILED/UNCERTAIN/USE_SELL_AT_COUNTER/CUTOFF_PASSED/EVENT_CLOSED · ป้าย "รับเป็นเงินสด"
- a3-1: createEventAs OPEN_DATED · addTicketTypeAs validDays/maxEntries · a3-2: checkInAs ขยายรูปผล
- K6: AI `ai/proposals.ts:1377` รับเงินบนอีเวนต์ยกเลิกได้
- a4: สำเนา TicketType.sold / 1b′

---

## รอบแก้เดียว (มติผู้คุม · ผลตรวจโค้ด REVISE MAJOR 3 · ข้อสอบ @7132189eb W-1..W-11)
| ข้อ | ไฟล์:บรรทัด (service.ts) | สิ่งที่ทำ |
|---|---|---|
| 1 MAJOR-1 (ค′) | :1001 · :1009–1050 · :1061–1098 | ถอดธุรกรรมกำกับ · ธุรกรรม A/R สั้นถือ advisory (ชั้น 0) → อ่านแถว create → [สร้าง + audit] → commit · ระหว่าง markPaid/POS/ยกเลิกชดเชย ไม่ถือธุรกรรม/การเชื่อมต่อ · เล่นซ้ำ: ผลสิ้นสุด (RESERVED · payFailed/compensated · PAID · CANCELLED) ⇒ ผลเดิม · ยังไม่สิ้นสุด (PENDING ไม่มีแถวผล / PAID ผูก POS ไม่มีบิล PAID) + แถว create อายุ ≤ 90 วิ ⇒ BUSY (ไม่รับเงิน ไม่ยกเลิก ไม่สร้าง) · เกิน ⇒ กู้ตามสถานะจริง (UNCERTAIN / รับเงินต่อ) |
| 2 MAJOR-2 | :1100–1140 · :1160–1170 | หลังตัดสินผล การบันทึก payFailed / audit markPaid ล้ม ⇒ logOps ERROR แล้วคืนผลจริง · ยกเลิกชดเชยเขียนแถว `ticket.order.compensated {requestId, orderId, reason}` **ในธุรกรรมเดียวกับการยกเลิก** ⇒ แถว payFailed หาย ส่งซ้ำยังได้ PAYMENT_FAILED orderCancelled:true รหัสเดิม (W-4 log) · ยกเลิกชดเชยล้มด้วยข้อผิดพลาดอื่น ⇒ logOps แล้วตัดสินจากสถานะจริง |
| 3 MAJOR-3 | :1354–1367 · payAndSettle | `cancelOrderCore(opts.onlyPending)` → `cancelOrderInTx({onlyPending})` (ตัดสินจากแถวที่ล็อก) · ยกเลิกชดเชยส่ง onlyPending:true ⇒ จ่ายแทรกแล้วไม่ยกเลิก/ไม่ void ⇒ ตัดสินใหม่ = PAID (W-10 ก) · `cancelOrder` เดิมไม่ส่ง = เดิม |
| 4 W-6 | :1053–1058 · :1085 | แถว create เก็บ `payloadHash` (sha256 ของ unitId·eventId·sessionId·ชื่อ·เบอร์·หมายเหตุ·paid·keepOnPayFail·lines) · requestId เดิม payload ต่าง ⇒ `REQUEST_MISMATCH` ไม่เขียน |
| 4 W-11 | :833–850 | updateEventAs: ส่งคู่ endAt ≤ startAt ⇒ VALIDATION ก่อนธุรกรรม · ส่ง endAt (≤ startAt ใหม่/เดิมใต้ E) ⇒ VALIDATION ย้อน (ส่ง startAt อย่างเดียวไม่เทียบ endAt เดิม — G-10 ต้องได้ SESSION_DUPLICATE ตามพฤติกรรม updateEvent เดิม) |
| 5 MINOR-2 | :1061–1082 | ค้นแถว audit แคบลง: tenantId + createdAt 24 ชม. (ดัชนี) + action + **unitId + targetType** + requestId ⇒ requestId เดิมข้ามหน่วยในร้านเดียว = คำขอใหม่ของหน่วยนั้น (W-6 ทาง ok) |

### ผลตรวจรอบแก้ (รันทุกชุดหลังแก้ครั้งสุดท้าย)
- `qc-trips-k1.2a3-0` **48/48 สองรอบ** · a2 57/57 · a2v 20/20 · a1 58/58 · k1.1 129/129 · money 6/6 · cancel 10/10 · public 24/24 (log `/root/trips-runs/k11/builder-fx2-*.log`) · typecheck ในเครื่อง 0 error
- W-1: ขาย 12 คำขอพร้อมกัน POS หน่วง 1 วิ/ใบ ⇒ ทั้ง 12 PAID · ตัวอ่าน VM 528/459 ms

### จุดเบี่ยง/ตัดสินเอง (รอบแก้)
1. แถวผลเพิ่ม `ticket.order.compensated` (ในธุรกรรมยกเลิกชดเชย) — เพื่อให้ "ส่งซ้ำหลังแถวผลหาย ⇒ รหัสเดียวกับผลเดิม" ทำได้โดยไม่มี migration
2. ยกเลิกชดเชยยังไม่ตั้ง lock_timeout (MINOR-7) — W-10 (ก) ให้ยกเลิกชดเชยรอ 1a ระหว่างอีกคนรับเงินผ่าน POS (อาจเกิน 5 วิ) · ตอนนี้ไม่ถือการเชื่อมต่อค้างอื่นแล้ว (ค′) ⇒ รอใน 1 เส้นที่ active
3. ทางกู้หลัง 90 วิ สองคำขอกู้พร้อมกันอาจเรียก markPaid ซ้อน (claim อะตอม + บิลคีย์เดียว ⇒ ไม่ซ้ำเงิน · ผู้แพ้อาจได้ UNCERTAIN/BUSY ชั่วคราว) — ยอมรับ

### หนี้เพิ่ม
- K6: ออเดอร์ PAID ไม่มีบิล (PAYMENT_UNCERTAIN) ยังไม่มีทางสร้างบิลภายหลัง · markPaidAs audit ซ้ำเมื่อกดพร้อมกัน (MINOR-5) · markPaidAs ด่านอีเวนต์อ่านไม่ล็อก (MINOR-6)
- OQ267: outbox `ticket.order.paid` ยิงก่อน POS และค้างหลังยกเลิกชดเชย (W-7: 1 แถวต่อออเดอร์ที่ยกเลิก)
- K1.7: คอลัมน์/ดัชนี requestId (MINOR-2 ระยะยาว)
- b1: MINOR-8 (เล่นซ้ำ PAYMENT_FAILED เดิมแม้รับเงินภายหลัง — จออ่านสถานะล่าสุด) · MINOR-9 (pendingOrders รวมออเดอร์เว็บรอ PromptPay) · MINOR-10 (actions เดิม)
- MINOR-7: lock_timeout ของยกเลิกชดเชย
