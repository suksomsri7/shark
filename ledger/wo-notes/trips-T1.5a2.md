# บันทึกงาน T1.5 รอบ a2 — ปิดทริป + เงิน (+ รอบแก้เดียวของ a1 ตามมติผู้คุม รอบ 5)

> 9 ธ.ค. 2569 · ผู้สร้าง a2 · กิ่ง `wip/trips-t1.5` · ใบ `ledger/trips-briefs/T1.5.md` (+ มติรอบ 1–5) · ข้อสอบ `scripts/qc-trips-t1.5a2.mts` (ไม่แก้)
> ไม่ลงบัญชี V2 (ทุกแถว UNPOSTED · ไม่เรียกพอร์ตลงบัญชี) · ไม่เขียน `AgentLedgerEntry` · ไม่จ่ายคอมฯ/ไม่หัก ณ ที่จ่าย · ไม่มีจอ · ไม่แตะ `src/proxy.ts` / POS

## ไฟล์
- ใหม่ `trips/close-core.ts` (บริสุทธิ์: ผลต่อการจอง · planHash · ยอดรับรู้ M1 · RETAINED ต่อใบรับ MINOR 4 · คอมฯ ที่ได้สิทธิ์ M5/OQ184/MINOR 13 · แยก clawback กลับเป็น Cr/Vcr · ข้อความรหัส)
- ใหม่ `trips/close.ts`: `previewTripClose` · `closeTrip` · `confirmNoShowFix` · `closeLateBooking` · `listTripsAwaitingClose` · ทางของงาน `autoCloseDepartureForJob` `settleNoShowForJob` `settleCancelledDepartureForJob` (ไม่ส่งออกทาง facade)
- `trips/jobs.ts` `runTripAutoClose` + `platform/minute-jobs.ts` งาน `trips.autoClose` ทุก 60 นาที (hourly)
- `trips/money.ts` (ขอบเขต B1): `payableStatusGate(b, actorKind?)` เพิ่ม `TRAVELLED` ⇒ ผ่านเฉพาะ `actorKind === "STAFF"` (:121–:140) · ผู้เรียก 4 จุดส่ง `c.actor.kind` (:477 :493 :685 :730 เดิม) · `receiveInTx` บรรทัด `to` (TRAVELLED คงเดิม) · `duesView` นับยอดค้างของงวดเปิดของ TRAVELLED (`owes`) ให้ QR ที่พนักงานออกใช้ได้ (มติรอบ 4 ข้อ 1)
- `trips/booking-screens.ts` `PAYABLE_STATUSES` + TRAVELLED (เงื่อนไขปุ่มเท่านั้น · M6(2))
- event `trips.booking.travelled`: `outbox-consumers.ts` · `automation/labels.ts` (webhooks ได้จาก spread — ดู "ข้อสอบที่เห็นว่าผิด")
- ข้อความ ไทย/อังกฤษ `src/messages/{th,en}/trips.json` คีย์ `close.errors` `close.reasons` (ไม่มีชื่อโดเมน)
- ไม่มี migration ของ a2 (โฟลเดอร์ `20270207010000_trips_t15b` เป็นของรอบแก้ a1 — MG-14)

## ลำดับล็อกจริง
- **closeTrip / งานปิดเอง**: 1a `TripDeparture FOR UPDATE` (เช็กอินถือ `FOR SHARE` ⇒ ปิดรอเช็กอินที่ค้าง · เช็กอินใหม่รอปิดแล้วเห็นแถวปิด ⇒ `LATE_AFTER_CLOSE`) → อ่านแถวปิด (มี ⇒ replay/ALREADY_CLOSED) → 2b การจอง CONFIRMED/PART_PAID/PAID ของรอบ `FOR UPDATE ORDER BY id` → อ่านเหตุการณ์เช็กอินใต้ล็อกรอบ → **คำนวณแผนใหม่จากแถวที่ล็อก** เทียบ `planHash` (≠ ⇒ `PLAN_CHANGED`) → คำขอคืนเงินเปิดของการจองที่ล็อก (มี ⇒ `OPEN_REFUND` + รายการ) → INSERT แถวปิด (`ON CONFLICT DO NOTHING`) → ต่อการจองเรียง id: CAS สถานะ (`transitionBookingInTx` · state.ts ตัดสินผู้กระทำ) → 2d `REVENUE_RECOGNISED` → 2e คอมฯ `WHERE status='PENDING'` → 2h outbox → คอมฯ ของการจองที่ยกเลิกแล้วในรอบ (2e) → audit
- **แก้ไม่มา / งานสรุปไม่มา**: 2b การจอง `FOR UPDATE` → แถวปิด (อ่าน) → 2d → 2e → 2h/audit (ไม่ถือรอบ) · ชนกันที่เส้นตาย = ใครล็อกการจองก่อนชนะ อีกฝ่ายเห็นสถานะ/`accountingState` ใหม่
- **ปิดรายการขายหลังปิด**: 1a → 2b → 2d → 2e → 2h
- **ทำไมไม่ deadlock**: ทุกเส้นที่ถือทั้งรอบและการจองล็อกรอบก่อนการจอง (เช็กอิน · ยกเลิกรอบ · ยกเลิกเอเจนซี่ · ถือที่/ยืนยัน · รับเงิน HOLD · ย้ายรอบ) · รับเงินแบบไม่ HOLD/คำขอคืนเงินล็อกการจองอย่างเดียว · การจองล็อกเรียง id ทุกเส้นที่ล็อกหลายแถว · ปิดทริปไม่แตะชั้น 2f (สมุด/ใบแจ้งยอด) · ข้อสอบ LK-1…4 + ID-2/3/4/7/9 ไม่พบ 40P01

## การตัดสินใจนอกใบ
1. **planHash** = sha256 ของ `["trips.close.v1", departureId, allTravelled, [id, status, version, checkedInPax, paidSatang, ผล] เรียง id]` ของการจองที่ขายแล้วเท่านั้น (รวม `checkedInPax` ตาม MN-10 ก) · HOLD/PENDING ไม่อยู่ใน hash (แสดงเป็น `unfinished`)
2. **"มีเหตุการณ์เช็กอิน"** = มีแถว `TripCheckinEvent` ใดของรอบ (ทุกผล) — ร้านที่สแกนแล้ว (แม้ QR ผิด) เลือก "ทุกคนเดินทาง" ไม่ได้และงานไม่ปิดเอง (ปลอดภัยกว่า · SYSTEM ทำ NO_SHOW ไม่ได้)
3. **การจองที่ยอดใน snapshot อ่านไม่ได้**: ผล `SKIPPED` (SNAPSHOT_INVALID · ไม่แตะการจอง · ร้านเห็นในหน้าตัวอย่าง) ตามมติ M1 — มติรอบ 4 ข้อ 5 ("ข้ามเฉพาะค่าคอมฯ") ใช้กับข้อมูลคอมฯ ที่อ่านไม่ได้ (คอมฯ คง PENDING + WARN + รายการ `NEEDS_REVIEW`) · งานอัตโนมัติไม่ปิดรอบที่มี SKIPPED
4. **ยอดที่มีผล 0 ⇒ VOID ทุกกรณี** (ไม่เฉพาะการจองที่ยกเลิก): ลิงก์ไม่มาที่ไม่เคยจ่าย ⇒ VOID
5. **NETTED ยกเลิกแล้ว**: แยก `clawbackSatang` (= Cr + Vcr) กลับด้วยสูตร `cancellationOf` (ค้นยอดคืน r ที่ให้ผลรวมตรง · ทุก r ที่ตรงต้องได้ Cr เดียวกัน ไม่งั้น SKIP `CLAWBACK_SPLIT`) · Vc = 0 ⇒ Cr = clawbackSatang ตรงตัว
6. **earnedAt**: `COALESCE(earnedAt เดิม, ON_CONFIRM ? createdAt : เวลาปิด)` · กติกาอ่านจาก snapshot (`agency.comm.earnedAt` · ไม่มี ⇒ AFTER_TRAVEL)
7. **ช่วงแก้ของการจองที่ปิดทีหลัง** = `closedOutAt + (noShowFixUntil − closedAt)` ของแถวปิด (ตรึงความยาวช่วง ณ วันปิดรอบ · ไม่อ่าน X19 ซ้ำ)
8. **RETAINED ต่อใบรับ**: ข้ามใบรับที่ส่วนไม่ใช่เก็บแทน = 0 และ VAT = 0 · มี REFUNDED อยู่ก่อน ⇒ ไม่สรุป + WARN `REFUNDED_BEFORE_SETTLE` · `receivedAt` = เวลาสรุป
9. **event `trips.booking.travelled`**: คีย์ outbox = `trips.booking.travelled:<bookingId>` (ครั้งเดียวต่อการจองทุกทาง) · `amountSatang` = Σ RECEIVED − REFUNDED ส่วนไม่ใช่เก็บแทน (≥ 0) · + `agentAccountId` เมื่อมี
10. **ชื่อปฏิเสธ**: code `STATE_CONFLICT`/`VALIDATION` + `details.reason` (`PLAN_CHANGED` `OPEN_REFUND` `ALREADY_CLOSED` `BEFORE_START` `BEFORE_END` `CANCELLED` `CONFIRM_NO_SHOW_REQUIRED` `ALL_TRAVELLED_NOT_ALLOWED` `FIX_WINDOW_PASSED` `NOT_CLOSED` `NOT_NO_SHOW` `NOT_SOLD` `SNAPSHOT_INVALID` `NOTES_HAVE_CONTACT`) · สิทธิ์ ⇒ `FORBIDDEN`/`NOT_FOUND` (ผู้ถือลิงก์ไม่มี membership ⇒ NOT_FOUND)
11. **รายการรอปิด** (`listTripsAwaitingClose`): หนึ่งแถวต่อรอบ · `reasons[]` + `bookings{เหตุ: ids}` · ยังไม่ปิด: `OVERDUE` (> 72 ชม.) `PARTIAL_SCAN` `OPEN_REFUND` ไม่งั้น `UNSCANNED` · ปิดแล้ว: `LATE_SALE` `LATE_CHECKIN` `NEEDS_REVIEW` `OWED_AFTER_TRAVEL` `PASS_THROUGH_TO_RETURN` · รอบที่จบ/ปิดใน 90 วัน · ≤ 200 รอบต่อชนิด
12. **หน้าตัวอย่าง** (12b §5): `planHash` `unfinished` `openRefunds` `hasCheckinEvents` `noShowOwing` (MN-10 ข) `bookings[]` (ผล · ยอดค้างเมื่อมี `trips.booking.view` · เก็บแทนของคนไม่มา (มาบางคน = ประมาณตามที่นั่ง) · คอมฯ ที่จะได้) `beforeStart/beforeEnd/cancelled` `closed` `noShowFixUntilIfClosedNow` `vatRegistered` `crewReport` ล่าสุด · ไม่มีชื่อผู้จอง (จอรอบ b ใช้ตัวอ่านเดิมถ้าต้องการ)
13. **งาน `trips.autoClose`**: ก. ปิดเอง (X17 ของหน่วย/สินค้า · รอบที่จบใน 31 วัน · cursor ทีละ 200) ข. สรุปไม่มาทุกร้าน ค. คอมฯ ของรอบที่ร้านยกเลิก (พ้น startsAt) ง. WARN วันละครั้งต่อรอบ (OVERDUE · LATE_SALE · ไม่ปิดเอง) — ไม่ส่งข้อความหาลูกค้า

## ข้อสอบที่เห็นว่าผิด (ไม่แก้ไฟล์ข้อสอบ · ขอ ORACLE-EDIT)
- **EX-1** แดงที่บรรทัดฟิกซ์เจอร์ `eq(await payableOf(b.id), HAND.E1.payable)` ได้ 1,175,000 ต้อง 1,145,000 — ฟิกซ์เจอร์ `mkProd` ใส่ `TripExtra PARK_FEE PER_PAX priceMinor = PARK_ADULT` (60,000 ทุกคนรวมเด็ก) ⇒ เก็บแทน 3 × 60,000 = 180,000 ไม่ใช่ 2 × 60,000 + 30,000 · ข้อนี้ยังไม่ถึงโค้ดของใบ
- **EX-4** แดงที่ `ฟิกซ์เจอร์งวด` ได้ `[1230000]` ต้อง `[315000, 915000]` — หน่วย uD ได้งวดเดียว (`pricing-core.ts:1144`: งวดมัดจำเกิดเมื่อมี `trips.pay.balanceDueDaysBefore` และวันครบ > วันจอง — ฟิกซ์เจอร์ไม่ได้ตั้ง) · ข้อนี้ยังไม่ถึงโค้ดของใบ (PY-1/PY-2 ที่ใช้ฉากเดียวกันเขียว)
- **EV-1** ต้องการสตริง `"trips.booking.travelled"` ใน `src/lib/webhooks/labels.ts` นอกคอมเมนต์ — ขัดกติกาของไฟล์ ("ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่" — ช่องติ๊กซ้ำ 2 แถว) · ชุดก่อนหน้า (a1.5a3 :476 · a1.4a1 :441) ตรวจด้วย `WEBHOOK_EVENTS.some(...)` · ค่าจริง: `WEBHOOK_EVENTS` มี `trips.booking.travelled` จาก spread · เสนอ: ตรวจด้วย import `WEBHOOK_EVENTS`

## หนี้
- ไม่มีงานทวงลูกหนี้หลังเดินทาง (มติรอบ 4 ข้อ 3) · รายงาน T1.7 "ลูกหนี้หลังเดินทาง" = ใบตามหลัง (ยอดค้างในรายงานของการจองที่กลายเป็น TRAVELLED เปลี่ยนได้ตามมติรอบ 4 ข้อ 2 — AR-3 INFO)
- คืนเก็บแทนของคนไม่มา (OQ179 ⚖️) / VAT ของยอดค้างหลังเดินทาง (OQ182 ⚖️): แสดงเป็นรายการ (`PASS_THROUGH_TO_RETURN` · `vatRegistered` ในหน้าตัวอย่าง) ไม่ลงบัญชี
- คอมฯ PENDING ของการจอง EXPIRED (ลิงก์ที่ถือหมดเวลา) ไม่ถูกปิด (ใบไม่ครอบ)
- การจองที่ SKIPPED (snapshot เสีย) บนรอบที่ปิดแล้วจะขึ้น `LATE_SALE` และ `closeLateBooking` ปฏิเสธ SNAPSHOT_INVALID — ต้องซ่อมข้อมูลมือ
- แถวปิด `travelledCount/noShowCount` = ภาพ ณ เวลาปิด (แก้ไม่มา/ปิดทีหลังไม่ปรับ · มติรอบ 4)
- `closeCoreTx` ไม่ตรวจว่ามีแถว `TripCheckinEvent` APPLIED ของรอบนี้รองรับ `checkedInPax` (ข้อเสนอ MJ-1 ส่งต่อ) — ปิดช่องที่ต้นทางแทน (ย้ายรอบล้างค่าเช็กอิน · MJ-1)

## คิวรีตรวจก่อนลง (ผู้คุมรันทุกฐานก่อนขึ้น main)
```sql
SELECT count(*) FROM "TripDepartureClose";                                                      -- คาด 0 ก่อนเปิดใช้
SELECT count(*) FROM "TripBooking" WHERE status IN ('TRAVELLED','NO_SHOW');                     -- คาด 0
SELECT count(*) FROM "TripMoneyEvent" WHERE kind = 'REVENUE_RECOGNISED' OR "idempotencyKey" LIKE 'trips-ns:%';  -- คาด 0
SELECT count(*) FROM "TripMoneyEvent" WHERE tender = 'NONE' AND kind <> 'REVENUE_RECOGNISED';   -- คาด 0 (ก่อนลง t15b)
SELECT count(*) FROM "AgentCommission" WHERE status = 'EARNED' OR "earnedSatang" IS NOT NULL;   -- คาด 0
```

---

# รอบแก้เดียวของ a1 (มติผู้คุม รอบ 5 · `scratchpad/t1.5/review-code-a1.md`)
- **MJ-1** `booking.ts` ทั้งสองทางที่เปลี่ยน `departureId` (แก้/เลื่อนวัน :1858 · ย้ายรอบที่ร้านยกเลิก `moveCancelledBookingInTx` :1918) ⇒ `checkedInPax = 0` · `checkinAt = NULL` · `checkinEpoch + 1` (ทางแก้การจองล้างเฉพาะเมื่อรอบเปลี่ยนจริง)
- **MJ-2** `crew.ts` `crewRoster` บทบาทคนขับ ⇒ แถว `{bookingId, bookerShort, seats, paxTypes, pickup}` · `platform/trips-crew.ts` ไม่เติม `voucherDigest` ให้คนขับ
- **MJ-3** ถังต่อลิงก์ `trips:crew:link:<id>` 120/นาที (หลังตรวจคุกกี้) · ตัวนับล่ม ⇒ `RATE_LIMITED` reason `LIMITER_DOWN` (ทั้งถัง clientKey และถังลิงก์) · ทางลิงก์ ≤ 50 เหตุการณ์/คำขอ (`CREW_CHECKIN_EVENTS_MAX`) · สะสม ≤ max(500, 10 × ที่นั่งของรอบ) ⇒ `RATE_LIMITED` `LINK_QUOTA` · บันทึกไกด์ ≤ 20 แถว/ลิงก์ · ตัวอ่านใหม่ `listCrewReports` (ทุกแถวของรอบ ≤ 200 · มี actorKind/actorRef)
- **MJ-4** `staff/levels.ts` `SENSITIVE_KEYS` + `trips.trip.close` `trips.booking.fix` `trips.ops.share` (แตะเฉพาะรายการคีย์)
- **MN-1** audit `trips.crew_link.redeem` (ทุกการแลก) · `trips.crew_report.submit` (ไม่มีข้อความ — แค่มี/ไม่มี) · actorType SYSTEM · targetId = linkId
- **MN-2** ค่าที่ส่งออก (รายชื่อ · ผลเหตุการณ์ · บันทึก) = `least(checkedInPax, ที่นั่ง)` (ฐานเก็บค่าเดิม)
- **MN-4** กรองการจองของคนขับใน SQL ก่อน LIMIT · ธง `truncated` ใน VM รายชื่อ
- **MN-5** `opsUnitOf` กรองหน่วย ACTIVE
- **MN-7** คุกกี้ต่อลิงก์ `trips_crew_<12 ตัวของ sha256(linkId)>` (path เดิม `/crew/<shop>`) — **route รอบ b ต้องอ่านคุกกี้ทุกตัวที่ขึ้นต้น `CREW_COOKIE_PREFIX` แล้วส่งตัวของรอบ/ลิงก์ที่เปิด**
- **MN-8** เลขไทยนับเป็นตัวเลขในตัวตรวจเบอร์ของบันทึก · **MN-9** ชื่อย่อตัดคำนำหน้า · มีตัวเลข ≥ 3 ตัว/`@` ⇒ null · **NT-4** คำ JSDoc · **NT-6** ข้อความยาวเกินเพดาน zod ⇒ reason `NOTE_TOO_LONG`
- **MG-14 / MN-11 ข** migration ตามหลัง `20270207010000_trips_t15b` (เพิ่มอย่างเดียว + down.sql): `CHECK ("tender" <> 'NONE' OR "kind" = 'REVENUE_RECOGNISED')` · ลงฐานเลน l3 ด้วย `migrate deploy` (ไม่ใช้ `migrate dev`)
- **ไม่ทำ (หนี้)**: MN-3 แยกถังคำขอไม่มีตัวตน (ถังลิงก์ของ MJ-3 ทำให้ไกด์จริงไม่ถูกบล็อกด้วยคำขอขยะที่ผ่านคุกกี้ไม่ได้ไม่ครบ — ยังใช้ถัง clientKey ร่วม) · MN-6 เพดานจำนวนลิงก์ต่อรอบ/เพิกถอนเมื่อพนักงานออก (รอบ b) · MN-12 INSERT ทีละแถว (ลดด้วยเพดาน 50 ทางลิงก์) · MN-13 ชนิด branded (FT-1 ตรวจผู้เรียก) · NT-1 ชื่อ facade `submitCrewReport` (เปลี่ยนแล้วชุด a1 เดิมแตก — รอบ b) · NT-2 คำนำหน้า actorRef · NT-3 regex deviceId · MN-11 ก `NOT VALID` (ตารางเล็ก)

## ผลรัน (ฐาน QC เลน l3 · 9 ธ.ค. 2569)
| ชุด | ผล | หมายเหตุ |
|---|---|---|
| qc-trips-t1.5a2 | 94/97 (รันซ้ำ 2 ครั้งเท่ากัน) | EX-1 EX-4 EV-1 = ข้อสอบ (ดูบน) |
| qc-trips-t1.5a1 (`42650fa34` รวมข้อ R5) | 128/128 | |
| qc-trips-t0.7 | 150/150 | |
| qc-trips-t1.7 | 110/111 | R-20 (`qc-trips-t1.7.mts:1437`) ตรึงชุดคีย์ระดับ USE เดิม — มติรอบ 5 MJ-4 ถอด close/fix/share ⇒ ORACLE-EDIT |
| qc-trips-t1.7a2 | 133/133 | |
| qc-trips-a1.5a3 | 62/63 | S-2 (`qc-trips-a1.5a3.mts:462`) ตัวเขียน AgentCommission เดียว — ใบ T1.5 §3/M5 ให้ปิดทริปเขียน EARNED/VOID (`trips/close.ts`) ⇒ ORACLE-EDIT เพิ่ม close.ts ในรายการ |
| qc-trips-a1.6a2 | 64/64 | |
| qc-trips-a1.8a | 91/91 | |
| qc-trips-t1.6 | 124/125 | S-8 แดงที่คีย์ `channels.*` ของ W3.x (ไม่ใช่ของใบนี้ · คีย์ `close.*`/`ops.*` ผ่าน) |
| qc-trips-w1.4 | 89/89 | |
| fitness | 59/59 | |
| typecheck | 0 error | |
| prisma migrate status | up to date (ลง `20270207010000_trips_t15b` ด้วย migrate deploy) | |

---

# รอบแก้เดียวของ a2 (มติผู้คุม รอบ 6 · `scratchpad/t1.5/review-code-a2.md`)
ไฟล์: `trips/close.ts` · `trips/close-core.ts` · `trips/jobs.ts` · ไม่มี migration ใหม่ · ไม่แตะ `src/proxy.ts`/POS/ไฟล์ข้อสอบ
- **MJ-1** งานขั้น ค ทำ**ทุกรอบที่พ้น `startsAt`** (ร้านยกเลิกหรือไม่ · ปิดแล้วหรือยัง ⇒ ครอบการจองที่ขายหลังปิดแล้วยกเลิกทีหลัง) · คิวรีกรองการจองที่มีคำขอคืนเปิดออก · cursor `(startsAt, id)` ใหม่ → เก่า + เพดาน `AUTO_CLOSE_MAX_ROWS` (MN-5) · `settleCancelledDepartureForJob`: 1a `lockDeparture` → `settleCancelledCommissionsInTx` 2b `FOR UPDATE OF b` เรียง id → คำขอคืนเปิดตรวจใต้ล็อก (มี ⇒ ข้ามการจองนั้น) → `settleCommissionsInTx` เดิม (`earnedOf` → `cancellationOf`/`effectiveLinkCommission` · `WHERE status='PENDING'`) · ไม่สร้างแถวปิด · ไม่เขียนสมุด · ทางปิดทริปใช้ฟังก์ชันล็อกเดียวกัน (MN-6) · ข้ามคอมฯ ⇒ WARN วันละครั้งต่อรอบ (ไม่ใช่ทุกชั่วโมง)
- **MJ-2** `appliedCheckinSql` = `EXISTS (… TripCheckinEvent … result = 'APPLIED')` ส่วน SQL เดียวใช้ใน `hasCheckinEventsOf` (หน้าตัวอย่าง · closeTrip · งานปิดเอง) และรายการรอปิด (`scanned` ⇒ PARTIAL_SCAN) · planHash สูตรเดิม
- **MN-1** `planRowsOf`: เดินทาง + snapshot อ่านไม่ได้ ⇒ ผล `TRAVELLED` + `reason SNAPSHOT_INVALID` (ไม่มีผล `SKIPPED` แล้ว) · `travelInTx` เปลี่ยนสถานะ (+closedOutAt) → snapshot อ่านไม่ได้ ⇒ ไม่เขียนแถวรับรู้/คอมฯ (`accountingState` คงเดิม · คอมฯ PENDING ขึ้นรายการข้าม + WARN) แต่ยิง event travelled (คีย์ต่อการจอง · ซ้ำ = ข้าม) · งานปิดเองไม่ถือเป็นเหตุไม่ปิดแล้ว · `counts.skipped`/`skippedCount` = จำนวนการจอง SNAPSHOT_INVALID · รายการรอปิด `NEEDS_REVIEW` ⇐ TRAVELLED ∧ ไม่ RECOGNISED
  - **ทางซ่อมที่เลือก = `closeLateBooking` เดิม** (เล็กที่สุด · ไม่มีฟังก์ชัน/สิทธิ์ใหม่): การจอง `TRAVELLED` ∧ `accountingState ≠ RECOGNISED` + `outcome: "TRAVELLED"` ⇒ `recogniseTravelInTx` (ส่วนเงินที่แยกออกจาก travelInTx: CAS accountingState → `trips-rev:<id>` → คอมฯ → event) · ไม่เปลี่ยนสถานะ/closedOutAt · เวลาแถวเงิน/earnedAt = `closedOutAt ?? closedAt` ของแถวปิด (มติรอบ 4: receivedAt = closedAt) · ยังอ่านไม่ได้ ⇒ `SNAPSHOT_INVALID` · outcome NO_SHOW ⇒ `NOT_SOLD` · ซ้ำ ⇒ คีย์ idem เดิม replay / คีย์ใหม่ ⇒ `NOT_SOLD` (RECOGNISED แล้ว) · audit `trips.booking.close_late` `repair: true`
  - `confirmNoShowFix` บนการจองที่ snapshot เสีย ⇒ เปลี่ยนเป็น TRAVELLED ได้ (ไม่ปฏิเสธ SNAPSHOT_INVALID แล้ว) · ส่วนเงินซ่อมทางเดียวกัน
- **MN-2** สรุปไม่มาที่ถูกข้าม (SNAPSHOT_INVALID ของเอเจนซี่ · REFUNDED_BEFORE_SETTLE · RECEIPT_SHAPE) ⇒ ในธุรกรรมเดียวกันเขียน audit `trips.booking.no_show_settle_blocked` ตรา `{version, updatedAtMs}` ของแถวการจอง + WARN ครั้งเดียว · คิวรีงานขั้น ข ตัดการจองที่มี audit ตราตรงกับแถวปัจจุบัน (ไม่หยิบซ้ำ) · ใต้ล็อกตรวจตราซ้ำ (ชนกันไม่เตือนสองครั้ง) · ซ่อมข้อมูลแล้วขยับ version หรือ updatedAt ⇒ งานลองใหม่ (เตือนใหม่ได้หนึ่งครั้งถ้ายังข้าม) · รายการรอปิด NEEDS_REVIEW ⇐ NO_SHOW ∧ ไม่ RECOGNISED ∧ มี audit นี้ · (ไม่เพิ่มเหตุ SETTLE_BLOCKED ใหม่ — ใช้ NEEDS_REVIEW "ปิดแล้ว · มีเรื่องต้องดู" ตามมติ)
- **MN-3** งานขั้น ก/ง และรายการรอปิด: ไม่มีขอบล่างของเวลา (เลิก 31/90 วัน) · ขั้น ก cursor `(endsAt, id)` ใหม่ → เก่า + เพดาน 2000 แถว/รอบงาน (`more`) · ขั้น ง ใหม่ → เก่า 200 ต่อชนิด · รายการรอปิด ข = 200 รอบล่าสุด**ที่ยังมีเรื่อง** (ไม่ใช่ 200 รอบล่าสุดที่ปิด)
- **MN-4** `closeRowOf(db, {tenantId, unitId}, departureId)` กรองหน่วยทุกผู้เรียก (ทางเร็ว closeTrip · หน้าตัวอย่าง · แก้ไม่มา · ขายหลังปิด · งาน)
- **MN-7** งานปิดเองข้ามหน่วยที่ไม่ ACTIVE (คิวรี JOIN BusinessUnit + ตรวจซ้ำใน `autoCloseDepartureForJob`) · สรุปไม่มา/คอมฯ ยกเลิกทำต่อ
- **MN-8** คอมฯ ของการจอง EXPIRED ไม่ VOID · รายการรอปิด (ส่วน ค) ขึ้น `NEEDS_REVIEW` เมื่อรอบพ้น `startsAt` (รอบปิดแล้วหรือยังก็ได้) · A1.7 ต้องอ่านเฉพาะ EARNED (ส่งต่อใบ A1.7)
- **MN-9** `warnAutoCloseOnce` ค้น OpsEvent เฉพาะ 26 ชม. ล่าสุด (นาฬิกาจริง · ดัชนี source+createdAt · คีย์มีวันอยู่แล้ว)
- **NIT-1** UPDATE คอมฯ ตรวจ RETURNING = 1 แถว ไม่งั้น abort INTEGRITY · **NIT-3** ประมาณเก็บแทนของคนไม่มา (มาบางคน) ใช้ `mulDivHalfUp` · **NIT-7** ทางสำรองสิทธิ์ `trips.departure.view` ไม่มี `trips.booking.view` ⇒ ไม่เห็นรหัสการจองของ OWED_AFTER_TRAVEL (เหตุยังขึ้น)
- **ไม่ทำ (หนี้ + เหตุผล)**: NIT-2 `amountSatang` ของ event travelled = ยอด ณ ตอนปิด (ข้อกำหนดของ X.2 — จดใน OQ187) · NIT-4 ขอบ `createdAt` ของ `idemAuditOf` (AuditLog.createdAt = นาฬิกาจริง ส่วนบริการใช้ `opts.now` ที่ฉีด ⇒ ขอบเวลาผิดฝั่งเสี่ยงทำ replay พัง · action หายากจึงยังเร็ว) · NIT-5 เพดานสะสมต่อลิงก์ไม่อยู่ใต้ล็อก (a1 · เพดานอ่อนยอมรับได้) · NIT-6 ลบคุกกี้ลิงก์ที่ตอบ 410 (จอรอบ b) · หน้าตัวอย่าง `rejectedEvents` (ผู้ตรวจเสนอ · มติไม่สั่ง) · รอบเก่าที่ค้างเกินเพดาน 2000 แถว/ขั้น ไม่ถูกลองใหม่ในรอบงานนั้น (อยู่ใน WARN/รายการรอปิดแล้ว)
- **X1 (ผู้คุมเพิ่ม · ใบ §3)** สรุปไม่มาที่มีแถว REFUNDED อยู่ก่อน: ไม่ข้ามแล้ว · RETAINED ต่อใบรับ = ส่วนคงเหลือหลังหักแถวคืนที่อ้างใบรับนั้น (`remainingReceiptsOf` ของ `money-core.ts` ตัวเดียวกับ refund.ts · คีย์ `trips-ref:<คำขอ>:<ใบรับ>`) · ยอด/เก็บแทน/VAT หักตามแถวคืน · ไม่ติดลบ (ติดลบ/ผูกใบรับไม่ได้ ⇒ ข้าม `REFUND_SHAPE` → audit blocked + WARN ครั้งเดียว + NEEDS_REVIEW) · มีแถว RETAINED อยู่ก่อน ⇒ ข้าม `RETAINED_BEFORE_SETTLE` (กันเก็บซ้ำ)
- **X2 (ผู้คุมเพิ่ม · M6)** สาเหตุ AR-3: `report-core.ts` ใช้ `outstandingOf` (`BOOKING_OWES_STATUSES` ไม่รวม TRAVELLED) ⇒ ลูกหนี้หลังเดินทางเป็น 0 · แก้เฉพาะที่ `report-core.ts` (TRAVELLED ⇒ max(0, payable − paid) · เอเจนซี่เก็บ 0 · NO_SHOW คง 0) — ไม่แก้ตัวช่วยร่วมเพราะ `platform/trips-book.ts:1112` (หน้าลูกค้า) ใช้ตัวเดียวกัน (มติรอบ 4 ข้อ 1: ไม่เปิดยอด/ทางจ่ายให้ลูกค้า)
