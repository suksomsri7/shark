# wo-notes — T1.6b2 (ผู้สร้าง รอบ 1 · 4 ธ.ค. 2569)

ใบ: `ledger/trips-briefs/T1.6b.md` §5 · §6.3 · §8.1 T1.6b2 + มติรอบ 9 (K1–K4) · รอบ 10 (L1–L9) · ทรี l1 `wip/trips-t1.6b` ฐาน 8a563056b

## ก. ที่สร้าง
| ข้อ | ไฟล์ | สรุป |
|---|---|---|
| §5.2 ตัวอ่าน | `public-booking.ts` | `findBookDepCancel(ref, bookingId, departureId)` ในรั้ว `// TRIPS T1.6b ▸ … ◂` · คิวรีเดียว (รอบ `cancelKind IS NOT NULL` ⋈ แถวผล ⋈ การจอง `b.departureId = d.id` ⟕ คำขอของแถวผล) · คืน `{ kind, decideBy: Date, options, choice, request, agent, paidSatang, refundedSatang }` — เพิ่ม paid/refunded ในคิวรีเดียวกัน (ตัวคิดต้องใช้ refunded · แถวการจองของ trips-book ไม่มี) · agent = `starts_with(channel,'AGENT_') ∨ collectMode='AGENT' ∨ agentAccountId` |
| §5.2 ตัวคิด | `trips-book-core.ts` | `BookDepCancelState` `BookDepCancelVM` `bookDepCancelOf(row, { paidSatang, refundedSatang, now, tz })` บริสุทธิ์ · `decideBy`/`now` เป็น `Date` (L8ค) · held ติดลบ ⇒ 0 (L8ข) · ค่าผิดรูป ⇒ null · `BookReservationVM.depCancel` |
| §5.3 ลำดับ | `trips-book.ts` | อ่านหลัง `state` ก่อนก้อนจ่าย/QR เมื่อ `state ∈ {VOUCHER, CANCELLED}` · แถวผิดรูป ⇒ `BUSY` · ตัวอ่านโยน ⇒ catch เดิม `BUSY` · ได้ค่า ⇒ ไม่สร้าง QR วอเชอร์ · ไม่เรียก `findBookSelfFacts` (facts null ⇒ manage ENDED · nonce null) · outstanding 0 · todo/cancelRows/cancelUntil ว่าง · ไม่แตะ `BookResState`/`reservationStateOf` |
| §5.4 หน้า | `BookReservation.tsx` · `page.tsx` | ก้อน `book-res-depcancel` (role=status · data-state · data-kind · SSR ไม่มีฟอร์ม/ปุ่ม) ใต้หัว · `book-res` มี `data-depcancel` · ปิด book-res-cancelled / book-todo / ตารางคืน เมื่อมีก้อน · page: `top`/`selfManage` = null เมื่อ `vm.depCancel` (ไม่เรียก selfPanel แม้ `?do=cancel`) · L8ก: PENDING ไม่มีเงิน + ไม่มี MOVE_DATE ⇒ ไม่มี `-next` |
| §5.5 ข้อความ | `book.json` th/en | `res.depCancel.*` 20 คีย์ ตรงตารางทุกตัวอักษร |
| J2 | `DepartureDialogs.tsx` | `blockedKey(vm)`: `actions.cancelWithBookings` ⇒ useNewButton · ไม่งั้น `depCancel.needApprover` "ต้องให้ผู้มีสิทธิ์อนุมัติคืนเงินเป็นผู้ยกเลิก" (3 จุด: โน้ตกล่องตัดสิน · คำใต้ตัวเลือกยกเลิก · โน้ตกล่องยกเลิก) |
| J3/K2 | `DepartureCancel.tsx` | `useRunner` ห่อ (import เดิม alias `useBaseRunner`) ใช้กับกล่องยกเลิกรอบ · ปุ่มทางออก (OnceButton) · ฟอร์มอนุมัติ/ถอนเพื่อย้าย/บันทึกโอน (RefundForm): ผลไม่สำเร็จที่ `details.reason` ∈ {CHOICE_ALREADY_MADE, NOT_CANCELLED_BY_SHOP} หรือรหัส ∈ {FORBIDDEN_TRANSITION, STATE_CONFLICT} ⇒ ข้อความ `depCancel.lost.<เหตุ>` (L7) แทนข้อความทั่วไป + `router.refresh()` |
| J4 | `BookingDialogs.tsx` | รอบที่ร้านยกเลิก (`vm.cancelChoice !== null`): ยอดเริ่มว่าง + `trips-pay-depcancel` "บันทึกเฉพาะเงินที่ลูกค้าโอนมาแล้ว" |
| K1 | `booking-screens.ts` · `BookingDialogs.tsx` | `payRefile` = ด่านเดิมของ pay ทุกตัว ยกเว้น "ไม่มีคำขอเปิด" แทนด้วย: รอบที่ร้านยกเลิก ∧ คำขอเปิดมี 1 ใบ ∧ สถานะ QUOTED/APPROVED (ตรง `withdrawForPaymentInTx` ถอนใบแรก QUOTED/APPROVED แล้ว `openRefundOf` ⇒ REFUND_IN_PROGRESS) · `actions.pay = pay ∨ payRefile` · `qr` = pay เดิม · รอบปกติ ⇒ pay เดิมทุกไบต์ (`payRefile` ต้อง `cancelChoice ≠ null`) · กล่อง: `trips-pay-refile` (payRefile) + `trips-pay-refile-approved` เมื่อคำขอเปิดเป็น APPROVED (L3 · K-3 สังเกต APPROVED ⇒ ใบใหม่ QUOTED จริง) |
| J5 | `BookingsTable.tsx` · `booking-screens.ts` · `DepartureCancel.tsx` | (ก) แถว/การ์ดบนรอบสถานะ CANCELLED: ตัด "ครบกำหนด" · จ่ายบางส่วน ⇒ "จ่ายแล้ว ฿x" (`depCancel.rowPaid`) (ข) มีใบรับเงินสด ⇒ `trips-bk-depcancel-cash` "ใบรับเป็นเงินสด — คืนเป็นเงินสด" (ค) L6: คำขอที่ `trips-bk-depcancel` แสดงไม่อยู่ใน `trips-bk-refund-open` |
| K3 | `trips-ui-inventory.json` | +37 แถว testid จอร้านของ a1/a2/b1/b2 (wo T1.6a1/T1.6a2/T1.6b1/T1.6b2) |

## ข. L4 (ช่องทางในกล่องรับเงิน)
กล่องของ a1 (H8) ทำอยู่แล้ว — คงไว้ ไม่แก้: บนรอบที่ร้านยกเลิก ตัวเลือกช่องทาง = TRANSFER/PROMPTPAY เท่านั้น (ไม่มีเงินสด/บัตร) · PROMPTPAY ไม่ออก QR (กรอกยอด + เลขอ้างอิง) · ช่องเลขอ้างอิง `required` + ป้าย `payReferenceRequired` + ส่งไม่ได้ถ้าว่าง (ขึ้น `DEPARTURE_CANCELLED_SLIP_ONLY`) · บริการรับ `tenderGroupOf ∈ BANK (PROMPTPAY|TRANSFER) ∧ reference` ⇒ สิ่งที่กล่องเสนอ ⊆ สิ่งที่บริการรับ

## ค. ทางเบี่ยง/ข้อสังเกต (ผู้คุมตัดสิน)
1. **ส่งข้อมูลเงินสดเข้าลิ้นชัก (J5ข):** `BookingCancelChoiceVM` อยู่ใน `cancel-departure.ts` (ห้ามแตะ) และผู้เรียก `BookingDrawer.tsx` อยู่นอกตาราง ⇒ `booking-screens.ts` เติมช่อง `cashReceipts` ลงวัตถุ `cancelChoice` (Object.assign) · คอมโพเนนต์อ่านด้วย `"cashReceipts" in cc` — ชนิดไม่ประกาศในชนิด VM · เงื่อนไข = มีใบรับ RECEIVED ที่ tender CASH อย่างน้อย 1 ใบ (บริการคืนตามช่องทางใบรับเดิม · ใบผสมก็มีส่วนที่คืนเป็นเงินสด)
2. **L6 ตัดซ้ำ:** ตัดด้วย `items.splice` (สำเนาผลของตัวโหลดนี้ · หลังใช้ครบแล้ว) แทนแก้บรรทัด `refunds:` — เพื่ออยู่ในงบลบ −2 ของกลุ่ม
3. **ตรวจ "รอบที่ร้านยกเลิก" ในลิ้นชัก = `cancelChoice !== null`** (แบบเดียวกับกล่อง H8 เดิม) แทนอ่าน `cancelKind` (ต้องแก้ ROW_COLS) — เท่ากันสำหรับสถานะที่รับเงินได้: CHECK รวมบังคับ cancelKind ⇔ decideBy และการยกเลิกรอบสร้างแถวผลให้การจองขายแล้วทุกราย (HOLD/PENDING ถูกปล่อย)
4. **J5(ก) ตัดสินจาก `departureStatus === "CANCELLED"`** ของแถว (แถวรายการไม่มี cancelKind) — รอบ CANCELLED แบบเก่า (T0.3) ยกเลิกได้เฉพาะรอบว่าง
5. **J4:** ยอดเริ่มว่าง ⇒ บรรทัดผิดของช่องยอด ("ยอดไม่ถูกต้อง") ขึ้นทันทีที่เปิดกล่อง (ตัวคิด `amountProblemOf("")` เดิม) — แก้ต้องลบอีก 1 บรรทัด (งบ −1 ใช้ไปแล้ว) · ปุ่มยืนยันถูกปิดถูกต้อง
6. **ข้อความผู้แพ้:** ทุก `STATE_CONFLICT` ของกล่อง/ปุ่มในไฟล์ `DepartureCancel.tsx` (รวมอนุมัติ/บันทึกโอน) ได้ "รายการนี้เปลี่ยนไปแล้ว กำลังโหลดข้อมูลล่าสุด" + รีเฟรช ตาม L7 "ทุกทาง"
7. **K3:** testid หน้าลูกค้า (`book-res-depcancel*`) ลงทะเบียนไม่ได้ — สคีมา S-12 ของ t1.1 บังคับ page ขึ้นต้น `/app/u/[unitSlug]/trips` และบทบาท owner/editor/viewer · testid ของใบอื่นที่ยังไม่มีแถว (W1.4b late*, T1.8 msg*) ไม่ลง (นอกขอบเขต a1/a2/b1/b2)

## ง. งบจริง (เทียบ merge-base กับ session/trips · ก่อน commit = working tree)
| กลุ่ม | จริง | งบ |
|---|---|---|
| public-booking.ts | +27/−0 | +40/−0 |
| index.ts | +1/−0 | +2/−0 |
| trips-book-core.ts | +42/−0 | +60/−0 |
| trips-book.ts | +10/−2 | +30/−4 |
| page.tsx | +2/−2 | +4/−2 |
| BookReservation.tsx | +37/−5 | +75/−6 |
| book.json th / en | +20/−0 · +20/−0 | +24/−0 |
| DepartureDialogs.tsx + departure-screens.ts | **+6/−3** | +10/−2 ❌ ลบเกิน 1 |
| DepartureCancel.tsx + DeparturePanel.tsx | **+20/−1** | +20/−0 ❌ ลบเกิน 1 |
| BookingDialogs.tsx | +10/−1 | +14/−1 |
| BookingsTable.tsx + booking-screens.ts | +20/−2 | +25/−2 |
| trips.json th / en | +7/−0 · +7/−0 | +14/−0 |
| trips-ui-inventory.json | +801 | ไม่จำกัด |

- J2 ต้องเปลี่ยน 3 บรรทัดที่เรียก `t("depCancel.useNewButton")` (ทั้งสามจุดแสดงต่อผู้ใช้ js ใน J-1) — ไม่มีทางเพิ่มอย่างเดียว ⇒ −3
- J3 ห่อ runner ด้วยการเปลี่ยนบรรทัด import 1 บรรทัด (alias) — ทางเพิ่มอย่างเดียวต้องประกาศชื่อซ้ำกับ import (ผิดไวยากรณ์) หรือแก้ 3 จุดเรียก ⇒ −1
- ⇒ S2-1 แดงด้วยเหตุนี้เท่านั้น · ขอผู้คุมตัดสินงบลบ (DepartureDialogs −3 · DepartureCancel −1)

## จ. ข้อสอบที่เห็นว่าผิด (ไม่ได้แก้)
1. **PG2-1 "ก้อนอังกฤษมีอักษรไทย" (9 ภาพ: ทุกภาพ PENDING ของ en ร้าน A)** — มาจากชื่อร้าน `ทดสอบ T1.6b …` (ฟิกซ์เจอร์ A ตั้งชื่อร้านเป็นไทย) ที่อยู่ใน `{contact}` ของ `nextMove`/`nextMoveNoMoney` (`bookContactText` = ชื่อ · เบอร์ · LINE แบบเดียวกับ `res.pay.nothingDue`/`notShop`) — เป็นข้อมูลร้าน ไม่ใช่ถ้อยคำ · ข้อสอบเองตั้งชื่อร้าน PG เป็นอังกฤษเพื่อเลี่ยงเรื่องนี้ (`:608`) แต่ร้าน A ไม่ได้ตั้ง · ถ้าให้ `{contact}` ว่างเมื่อไม่มีเบอร์/LINE ⇒ อังกฤษเป็น "Tell the shop () with booking code …"
2. **PG2-3 "?lang=en อักษรไทย ["ไทย"]" ทุกหน้า** — คือป้ายสลับภาษา `book.json` en `langTh: "ไทย"` (ชื่อภาษาเขียนด้วยภาษาตัวเอง · มีมาก่อนใบนี้ใน BookShell ทุกหน้า) · ตัวควบคุม pN1 ใช้ตัวตรวจเดียวกันจึงควรแดงด้วย (รายการแสดงแค่ 6 ตัวแรก) · ตัวตรวจต้องยกเว้นป้ายนี้ (แบบหนี้ J7 "ร่วมกลุ่ม")

3. **w1.4b2 TX-3** (ชุดเก่า) ตรวจคำ "ภายใน" ในทุกคีย์ใหม่ของ book.json เทียบฐานของตัวเอง ⇒ จับ `res.depCancel.deadline`/`deadlineNoMoney` ("ภายในวันที่ {date}" = เส้นตายเป็นวันที่ ไม่ใช่ระยะเวลา) ซึ่งเป็นถ้อยคำบังคับของใบ §5.5 (PG2-5 ตรึงทุกตัวอักษร) ⇒ ต้อง ORACLE-EDIT ให้ชุดเก่าไม่ตรวจคีย์ของ T1.6b2 (หรือยกเว้น "ภายในวันที่ {date}")
4. **w1.2 S-10** (ชุดเก่า · ขอบเขต) แดงทั้งก่อนและหลัง commit 8517e3bf1: "แตะไฟล์นอกขอบเขต BookingDialogs.tsx · BookingsTable.tsx · DepartureDialogs.tsx" — `qc-trips-w1.2.mts` ไม่เรียก `fromT16bLane` เลย (มีแค่ t16Allowed/fromT16a2Lane/fromT18Lane/…) ⇒ ต้อง ORACLE-EDIT เติม `fromT16bLane` ระยะ b2 (BookingDialogs/BookingsTable อยู่ในงบ b2 · DepartureDialogs เกินงบลบ 1 ตามข้อ ง)

## ฉ. ไม่ได้ตรวจ
- ภาพจริง 1440/390 th/en ของหน้าลูกค้าและ J2–J5 (ไม่ได้เปิดเบราว์เซอร์ · นักล่า/ผู้คุม)
- พฤติกรรมผู้แพ้บนเบราว์เซอร์จริง (J-2 ตรวจแบบคงที่ + ผลบริการ)
- ชุดถดถอยเลนเต็ม (รันเฉพาะเพื่อนบ้าน 3 ชุด)

## ช. ผลรัน (`/root/trips-runs/l1-t16b2-b1/`)
- qc-trips-t1.6b: 79/82 · แดง PG2-1 PG2-3 (ข้อ จ.1 จ.2 · ข้อสอบ) · S2-1 (งบลบเกิน ข้อ ง) · J 4/4 · K 6/6 · PG2 4/6 · cleanup ok
- qc-trips-t1.6: 125/125 · qc-trips-w1.2: 98/99 (S-10 ข้อ ค.4) · qc-trips-w1.4b2: 89/90 (TX-3 ข้อ ค.3)
- typecheck exit 0 · fitness 54/54

## ซ. ผู้สร้าง รอบ 2 (มติรอบ 11)
- **M1** `cashReceipts: boolean` เป็นช่องของ `BookingDetailVM` (booking-screens.ts ชนิด + ค่า `events.some(RECEIVED ∧ CASH)`) · `BookingDrawer.tsx` ส่ง `cashReceipts={vm.cashReceipts}` · `BookingCancelChoice` รับ prop `cashReceipts?: boolean` (เปลี่ยนบรรทัดลายเซ็น 1 บรรทัด — จำเป็น เพราะคอมโพเนนต์ต้องรับ prop) · ลบ `Object.assign` และการอ่าน `"in"` แล้ว
- **M2** `BookingDialogs.tsx`: รอบที่ร้านยกเลิก + ช่องยอดว่าง ⇒ `amountError = null` (ไม่ขึ้น "ยอดไม่ถูกต้อง") · `amount` ยัง null ⇒ ยืนยันปิด · รอบปกติพฤติกรรมเดิม
- **M3** `items` = `refundList.value.items` ซึ่ง `listTripRefunds` สร้างใหม่ทุกครั้ง (`rows.map(dtoOf)` · ไม่มีแคช) และมีผู้ใช้คือตัวโหลดนี้เท่านั้น · ทุกตัวที่อ่าน `items` (`late.openRequest.late` = `items.some` · `lateReqs`/`lr`/`rep`/`lateMoney` = `items.filter` อาร์เรย์ใหม่ · `openReqs`) คำนวณเสร็จก่อน splice · หลัง splice มีแค่ `refunds: items.map(...)` ⇒ ไม่กระทบส่วนอื่นของ VM · คง splice
- **N1 (ผู้ตรวจโค้ด)** `lostOf` ใน DepartureCancel.tsx: ใช้เหตุจาก `details.reason` ก่อน · ใช้รหัส (FORBIDDEN_TRANSITION/STATE_CONFLICT) เฉพาะเมื่อไม่มีเหตุ · มีเหตุอื่น ⇒ ข้อความเดิมของบริการ (msgOf) ไม่รีเฟรชเพิ่ม · แก้ `.map(lostOf)` เป็น `.map((x) => lostOf(x))` (พารามิเตอร์ที่สองเป็นค่าเริ่ม)
- **N2 (ผู้ตรวจโค้ด)** `bookDepCancelOf`: วันเส้นตาย = `utcToLocal(tz, decideBy).ymd` จาก `@/lib/modules/trips/departures-core` (บริสุทธิ์ · ไม่มี I/O · import แค่ zod + sellable) แทน `Intl.DateTimeFormat` · tz ผิดรูป ⇒ ใช้เขตเริ่มต้นแบบ trips-book.ts (เดิมได้ null) · ค่าอื่นผิดรูป ⇒ null เหมือนเดิม
- งบ r2 (เทียบ merge-base): DepartureCancel + DeparturePanel **+22/−2** (มติรับ +20/−1 + N1 +3 = +23/−1 · ลบเกิน 1 จากลายเซ็น prop ของ M1) · trips-book-core +40/−0 · BookingDialogs +11/−2 (≤ +16/−2) · BookingDrawer +1/−1 (≤ +4/−1) · BookingsTable + booking-screens +21/−2 (≤ +25/−2)
- ผล r2 (`/root/trips-runs/l1-t16b2-b2/`): t1.6b 79/82 (PG2-1 PG2-3 = ข้อสอบรอ ORACLE-EDIT · S2-1 = ตารางงบในตัวช่วยเลนยังไม่ปรับตามมติรอบ 11 + BookingDrawer ยังไม่อยู่ในตาราง) · t1.6 125/125 · typecheck 0 · fitness 54/54
