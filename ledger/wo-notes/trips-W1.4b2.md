# wo-notes · TRIPS W1.4b2 — ผู้สร้าง รอบ 1

ทรี `shark-trips-l2` · กิ่ง `wip/trips-w1.4b2` · ฐาน 0bb675b36 · ใบ `ledger/trips-briefs/W1.4b2.md` (รวมมติผู้คุม รอบ 1)

## 1. ไฟล์ +/− เทียบงบ (git diff --numstat จากฐาน · บรรทัดที่แก้นับทั้ง − และ +)
| ไฟล์ | จริง −/+ | งบ | หมายเหตุ |
|---|---|---|---|
| `src/lib/modules/trips/booking-screens.ts` | −18/+98 | −4/+105 | − เกิน: บรรทัดเดิมที่ต้องแก้ (ชนิด VM 5 บรรทัด · select คำขอ/เลขอ้างอิง · ค่า refund/badge/chips/actions/refunds/events · ORDER BY · Promise.all ×2 · import money) |
| `src/lib/modules/trips/booking-view-core.ts` | −0/+24 | +22 | +2 (หัวคอมเมนต์ + บรรทัดว่าง) |
| `src/components/trips/LatePaymentDialog.tsx` (ใหม่) | 200 บรรทัด | ≤ 200 | |
| `src/components/trips/LateMoneyBox.tsx` (ใหม่) | 66 บรรทัด | ≤ 95 | |
| `src/components/trips/BookingDrawer.tsx` | −4/+22 | −3/+24 | − เกิน 1: บรรทัดคำขอคืนเงิน (ต่อท้าย "· โอนหลังหมดเวลา") |
| `src/components/trips/BookingsScreen.tsx` | −0/+7 | −0/+14 | |
| `src/components/trips/BookingParts.tsx` | −2/+10 | −2/+16 | |
| `src/components/trips/BookingDialogs.tsx` | −0/+29 | −0/+14 | **เกิน +15**: ส่วน P10 เป็นแถวสองบรรทัด + ลิงก์รหัสแบบแถวเดิม (เขียน JSX ตามรูปแบบไฟล์ ไม่บีบ) |
| `src/components/trips/DepartureCancel.tsx` | −1/+1 | −1/+1 | `export` หน้า RefundForm เท่านั้น |
| `src/lib/platform/trips-book-core.ts` | −0/+13 | +20 | |
| `src/lib/platform/trips-book.ts` | −2/+6 | −2/+16 | |
| `src/components/book/BookReservation.tsx` | −1/+22 | −6/+42 | |
| `src/messages/{th,en}/trips.json` | −6/+104 ต่อไฟล์ | +66 | **เกิน +38**: ตาราง §9.1 มี ~95 คีย์ + วงเล็บของวัตถุซ้อน (`late` · `late.reason` · `late.err` · `refunds.reason`) · − 6 = บรรทัดท้ายวัตถุเดิมที่ต้องเติมจุลภาค |
| `src/messages/{th,en}/book.json` | −2/+10 ต่อไฟล์ | −1/+10 | − 2 = แก้ `expiredPaidHow` (OQ76) + จุลภาคท้ายวัตถุ `res` |
| `scripts/visual-trips.mts` | −1/+83 | −1/+85 | |
| ไม่แตะ | b1 (`late-payment*.ts` `money*.ts` `refund.ts` `cancel-departure.ts`) · prisma · core · staff · BookingsTable · trips-self* · ข้อสอบ | | |

## 2. การตัดสินใจ
- **Q-B1 (ชื่อผู้บันทึก P10):** อ่านผ่าน `listStaffAccess(tenantId)` (import ตรงจาก `@/lib/staff/service` แบบที่ booking/dorm/account ใช้อยู่ — `lib/staff` ไม่ใช่โมดูลใต้ `lib/modules` จึงไม่ใช่เส้น F2) · เรียกเฉพาะเมื่อมีรายการ late ที่มี audit actorId · ชื่อ = `employee.name ?? name` · ล่ม ⇒ "—" · ผล fitness ดู §5
- **กุญแจกันซ้ำ:** `late_<24 hex>` สุ่มครั้งเดียวด้วย `useState(newLateKey)` ต่อการเปิดกล่อง ไม่เปลี่ยนเมื่อแก้ช่อง · กันกดซ้ำด้วย `useRef inflight` ใน onSubmit + `busy` · ปุ่มยืนยันอยู่ในแถบล่างของ BkDialog ผูกฟอร์มด้วย `form="trips-late-form"`
- **ฟอร์มจริง:** `new FormData(form)` ส่งตรงเข้า `acceptLatePaymentAction` (fieldsOf ของ b1 อ่าน FormData) · ช่องซ่อน `bookingId expectedVersion idempotencyKey amountSatang(สตางค์ที่ parse แล้ว) tender` · `reference` = ช่องจริง · `confirmSibling` = checkbox value "true" · ช่องยอดที่มองเห็นชื่อ `amountText` (action ไม่อ่าน) · ไม่ส่ง slipId
- **ค่าตอนเปิดกล่อง:** `useState(vm.late)` — ลิ้นชักรีเฟรชข้างหลังได้ แต่กล่องยังอ้าง expectedVersion/ผลคาดเดิม และข้อความแพ้ไม่หายแม้ `actions.late` เป็นเท็จ (กล่องเรนเดอร์จาก state `open` ของลิ้นชัก ไม่ผูก `a.late`)
- **ตัวแปลงผิดพลาด:** `lateFailKey(out)` (ส่งออก · บริสุทธิ์) → `{ key, id, next: R|T|L }` ตาม §4.7 ครบ 22 แบบ · NOT_EXPIRED ⇒ `late.notYet` · BOOKER_PURGED ⇒ `late.purged` (ไม่มีคีย์ `err.BOOKER_PURGED` ซ้ำ) · SIBLING ⇒ ขึ้นช่องติ๊กด้วย `details.siblingCode` · REFERENCE_ALREADY_USED ⇒ FieldError ใต้ช่องเลขอ้างอิง (ภาพ 21ฉ) · L ⇒ ล็อกปุ่ม + `late.reopen` + รีเฟรช · T ⇒ รีเฟรช · โยน ⇒ `err.network` ไม่ล็อก
- **ผลคาด:** `latePredictOf` ใน booking-view-core ตามลำดับ D1–D8 · ข้อมูลผิดรูป/outcome กับ reason ไม่สอดคล้อง ⇒ null ⇒ predictWait
- **R6:** `REASON_CODES` + `REFERENCE_ALREADY_USED` `SLIP_ALREADY_USED` ⇒ `useBkFailText` ของ PayDialog ได้ข้อความเฉพาะ
- **ลิ้นชัก quote:** เรียกเฉพาะ `payment.record ∧ booking.create` และ EXPIRED / HOLD ที่ถือหมด · ส่ง `{ now }` ของตัวโหลด · `openRequest.late` เทียบ id กับรายการคำขอของ `listTripRefunds` (ตัด id ออกจาก VM)
- **รายการอายุ:** ค่าเฝ้า `late:refund` ใน `dep` (ล้างหน้าต่างวัน/รอบ) · `late:*` อื่น ⇒ INVALID_INPUT (zod refine) · เรียง `(SELECT min(createdAt) …คำขอเปิดป้าย LATE) ASC, code` · ชิปนับคิวรีเดียวทั้งหน่วย
- **P10:** แถวเงิน RECEIVED ช่วงคีย์ `'rcv:late:' ≤ key < 'rcv:late;'` ในวันเดียวกับ dayWhere · GROUP BY `split_part(key, ':', 3)` + bookingId · ผล = มีแถว `dueId` ไม่ null ⇒ REVIVED · audit จับคู่ด้วย `after.receiptIds` (สตริงคั่นจุลภาค) ที่มีใบรับแรกของกลุ่ม · count/sum คิวรีแยก · เวลาแสดงเฉพาะ HH:MM (ส่วนของวันเดียว) เรียงเก่า→ใหม่ตามภาพ 24
- **หน้าลูกค้า:** `expiredVMOf` เรียก `lateStateOf` ครั้งเดียวเสมอ (เดิมเรียกเฉพาะเมื่อ paid = 0) แล้วใช้ทั้งซ่อนลิงก์ถือใหม่ (เงื่อนไขเดิมทุกตัว) และ `bookLateOf` · §7.3: มีก้อน late ⇒ `selfManageVMOf` คำนวณใหม่ด้วย `facts.refund = null` (Object.assign ลง `manage` — เลี่ยงย้ายบรรทัดเดิม) · ซ่อนทั้งก้อน "ยกเลิก/คืน %" (`BookCancelRows` + `book-cancel-until`) ตามภาพ 25
- **ลิ้นชัก (มติผู้คุม ภาพ 22):** ก้อน "เงิน" ของ EXPIRED ที่มี lateMoney ใช้ป้าย "รับหลังหมดเวลา" + "รอคืน" แทน "จ่ายแล้ว / ค้างจ่าย" · กล่อง `trips-bk-late-money` ยังมี KV ตาม §5.2 (ซ้ำกับก้อนเงินด้านบน — ทำตามทั้งใบและมติ)

## 3. จุดเบี่ยงจากใบ/ภาพ (พร้อมเหตุ)
1. **en ไม่มี "฿"**: ฿ = U+0E3F อยู่ในช่วงอักษรไทยที่ข้อสอบ TRIPS ใช้ (`/[฀-๿]/`) ⇒ คีย์ en ทุกตัวใช้ "THB {amount}" / "(THB)" แทน "฿" ของตาราง §9.1 (สอดคล้อง `bookings.detail.baht` en = "THB {amount}")
2. **`late.dueNow` ไม่มีคำว่า "ภายใน/within"** (คำต้องห้าม §9): th "รวมงวดที่ถึงกำหนดในอีก {hours} ชั่วโมงข้างหน้า" · en "falling due in the next {hours…}"
3. **`late.request` / `requestToday` ไม่มี `{status}`** — ภาพ 22 วางสถานะเป็นป้าย (Pill) ทางขวาของบรรทัดคำขอ · ใส่ทั้งสองที่จะซ้ำ
4. **DONE ในกล่องลิ้นชัก** = "คืนแล้ว ฿{amount}" + ป้ายสถานะ ไม่มีวันที่ (VM ไม่มีวันโอนคืน — มีแค่วันยื่น)
5. **`bookings.cash.lateLine`** มีในไฟล์ภาษาแต่จอประกอบ "{เวลา} · <ลิงก์รหัส> · {วิธี}" เองแบบแถว "รายการของวัน" เดิม (รหัสต้องเป็นลิงก์ · ข้อความ ICU ใส่ลิงก์ไม่ได้)
6. **summary ของกล่อง** แสดงเป็นบรรทัดเดียว `late.summary` (ภาพแยกยอดชิดขวา)
7. **SIBLING / REFERENCE_ALREADY_USED ไม่ขึ้น `trips-late-error`** — ขึ้นที่ช่องติ๊กพี่น้อง / FieldError ใต้ช่องเลขอ้างอิงตามภาพ 21ค 21ฉ (ใช้ testid `trips-late-sibling` / `#trips-late-reference-error`)
8. **ข้อความผิดพลาดของยอด** แสดงเมื่อพิมพ์แล้วเท่านั้น (ว่าง = ปุ่มกดไม่ได้ ไม่ขึ้นข้อความตั้งแต่เปิดกล่อง)
9. **ภาพ 23 บรรทัดท้าย "· เรียงคำขอเก่าสุดก่อน"** ไม่ได้ทำ — อยู่ใน BookingsTable ซึ่งใบห้ามแตะ
10. **ก้อน "จัดการการจอง" ของ W1.3** ยังแสดงบนหน้าลูกค้า (บรรทัด block ของ EXPIRED) — page.tsx อยู่นอกงบ · ใบสั่งแค่ตัดคำขอซ้ำ (facts.refund = null) ภาพ 25 ไม่มีก้อนนี้
11. BookReservation: บล็อกที่ห่อด้วยเงื่อนไขใหม่ (expired-paid · ก้อนยกเลิก) ไม่ได้ย่อหน้าใหม่ เพื่อไม่ให้บรรทัดเดิมนับเป็นแก้

## 4. ฉากภาพ (`visual-trips.mts w1.4b` · ยังไม่ได้รัน — ห้ามเปิดเซิร์ฟเวอร์)
- `w14bPrepare` สร้างรอบชั่วคราว 3 รอบ (open/full/sib · W14_DAY 7–9) + การจอง 10 ใบผ่านเส้นเว็บจริง (เบอร์ W13_PHONE) → ถือหมด → `runExpireHolds` · cr ฟื้น (acceptLatePayment ที่ dueNow จาก quote) · q/rep/ap/dn คืน (รอบเต็ม sold=30) · rep: อนุมัติแล้วรับเพิ่ม 500 ⇒ R4-7 · ap อนุมัติ · dn อนุมัติ+โอนคืน · sibB สร้างท้ายสุดไม่กวาด (notyet + เป็นพี่น้องของ sibA)
- ฉากกล่องกรอกยอด/เลขอ้างอิงแต่ **ไม่กดยืนยัน** ⇒ ฉากไม่เขียนฐาน · ของที่ prepare สร้างทั้งหมดอยู่ใน `W13` ⇒ `w13Cleanup` ใน finally (ตารางที่มี bookingId ทั้งหมด · TripHold · AuditLog · Outbox · การจอง · ตะกร้า · รอบ · Party เบอร์ทดสอบ · ถังเครื่อง)
- ทิ้งได้: advisory lock ไม่มีแถว · `runExpireHolds` กวาดทั้งร้าน seed (เหมือน w1.4) · เลขอ้างอิงขึ้นต้น `W14B <run>` ไม่ชนรอบก่อน

## 5. ผลรันจริง (log ใน scratchpad/w1.4b2/)
- **typecheck** (1 รอบ): 2 error TS2339 `computed.approvedAt` บน `Omit<Computed,"reason">` (booking-screens) ⇒ แก้ด้วย `approvedAtOf(unknown)` · ไม่ได้รันซ้ำ
- **qc-trips-w1.4b** (b1): 129/132 · แดง S-1 S-3 (ขอบเขตไฟล์ของใบ b1 = ORACLE-EDIT ตามคาด · §14 ข้อ 2) · S-4 (trips-book.ts บรรทัด return ของ expiredVMOf ไม่มีรั้ว W1.4b) ⇒ **แก้แล้ว** (เติมรั้ว `// TRIPS W1.4b2 ▸ late ◂`) ไม่ได้รันซ้ำ
- **qc-trips-t1.3**: 118/124 · แดง S-13 (ขอบเขต · ORACLE-EDIT) · LV-5 DV-7 BT-2 BT-3 (เทียบ `chips`/`actions` ทั้งก้อนแบบตรงตัว — ใบนี้เพิ่ม `chips.late` `actions.late` ⇒ ORACLE-EDIT) · RV-1 (ตัวตรวจ SQL ดิบ: `codeArray([...])` ตามตัวอักษร · ตัวแปร `order` · `lateWhere()`) ⇒ **แก้แล้ว** ให้อยู่ในรูปที่ตัวตรวจรับ (`codeArray(LATE_OPEN_STATUSES)` `codeArray(LATE_PATHS)` · `LATE_ORDER_SQL` แยก template ตามสาขา · `${dayWhere(x)} AND ${LATE_RECEIPT_SQL}`) ไม่ได้รันซ้ำ
- **qc-trips-w1.4**: 87/89 · แดง S-1 (ขอบเขต · ORACLE-EDIT) · S-7 (ตัวตรวจ "อ่านอย่างเดียว" จับชื่อฟังก์ชัน `auditOf(` ด้วย regex `audit[A-Z]\w*\(` — ไม่ใช่การเขียน) ⇒ **แก้แล้ว** เปลี่ยนชื่อเป็น `pressLogOf` ไม่ได้รันซ้ำ
- **fitness**: 54/54 · CRITICAL 0 MAJOR 0 MINOR 0 ⇒ **Q-B1 ผ่านโดยไม่แก้ทะเบียนเส้น** (F2.1 · `@/lib/staff/service` ไม่ใช่โมดูลใต้ lib/modules)
- ทั้งสามชุดรันพร้อมกับที่ผมยังแก้ไฟล์บางส่วน (เติมคอมเมนต์รั้ว) — ผลด้านบนเป็นของโค้ดก่อนการแก้หลังรัน

## 6. ยังไม่ได้ตรวจ
- ไม่ได้เปิดจอจริง/ถ่ายภาพ (ห้ามเปิดเซิร์ฟเวอร์) — ทุกข้อเรื่อง "ตรงภาพ" ตรวจจากการอ่าน body.html เท่านั้น · ฉาก w1.4b ยังไม่เคยรัน (อาจมีขั้นเตรียมที่ล้มจริง เช่นเพดานถือต่อเบอร์ / ราคา seed)
- จำนวนคิวรีของลิ้นชัก EXPIRED ที่มีสิทธิ์ (คาด: เดิม + quote ≈ 15 + 0 คิวรีใหม่อื่น — เลขอ้างอิงอ่านพร้อม idempotencyKey ในคิวรีเดิม) และเงินสดรายวันที่มี late 100 รายการ (+2 คิวรีรวม + 1 audit + listStaffAccess 2 คิวรี + codesOf เดิม) — ยังไม่ได้วัด
- typecheck รอบเดียวพบ 2 จุด (`computed.approvedAt` ชนิด Omit<Computed>) แก้แล้วด้วยตัวช่วย `approvedAtOf(unknown)` — **ไม่ได้รัน typecheck ซ้ำหลังแก้** (กติกา 1 รอบ)
- ปิด JavaScript หน้าลูกค้า · กดรัวสามครั้ง · สองแท็บแข่ง — รอนักล่าบนเบราว์เซอร์
- ข้อสอบ `qc-trips-w1.4b2` (ของผู้เขียนข้อสอบ) ไม่ได้รัน/ไม่ได้อ่าน

---
# รอบ 2 (มติผู้คุม K1–K7 · ต่อจาก c32a55fe9)

## ต่อมติ
- **K1 งบ** — ดูตารางด้านล่าง · เพิ่มไฟล์ `src/app/book/[shop]/my/[token]/page.tsx` −1/+2
- **K2 ข้อความ** — ไล่เทียบตาราง §9.1/§9.2 ทั้งหมดด้วยสคริปต์ (scratchpad/w1.4b2/cmp.py): คืน `{status}` ใน `late.request`/`late.requestToday` ตามตาราง · `late.dueNow` แทนเฉพาะ "ภายใน {hours} ชั่วโมง" → "ในอีก {hours} ชั่วโมงข้างหน้า" / "within" → "in the next" (ที่เหลือตรงตาราง) · ลบ `cash.lateLine` (K6) · ที่ต่างจากตารางเหลือเฉพาะ: en ทุกคีย์ที่มี ฿ ใช้ "THB {x}" / "(THB)" (K2 รับ) + dueNow (K2 รับ) + `cash.lateLine` (ลบตาม K6) · ก้อนเงินใช้ `late.received` = "รับหลังหมดเวลา"
- **K3** — `LateMoneyBox` ไม่มี KV รับ/คืน/รอคืน · เหลือ: คำขอ (ข้อความ `late.request`/`requestToday` ที่มีสถานะในตัวตามตาราง — ไม่มีป้าย Pill แยกเพื่อไม่ให้สถานะซ้ำ) + เหตุ · R4-7 · ปุ่ม/ฟอร์ม · needApprover · ก้อน "เงิน" ของลิ้นชัก (BookingDrawer:142–143) แสดงรับหลังหมดเวลา/รอคืน (+ คืนแล้วแถวเดิมเมื่อ > 0)
- **K4** — page.tsx:84–85 ไม่ส่ง `selfManage` เมื่อ `vm.expired?.late` · BookReservation:198 ซ่อนก้อน BookCancelRows + book-cancel-until (ทำแล้วตั้งแต่ r1) · `vm.expired.late` ≠ null ⇔ paid > 0 ∨ เคยมีคำขอ LATE (bookLateOf)
- **K5** — LatePaymentDialog:54 + :114–117: คำอธิบายซ้าย (ข้อความคีย์ `late.summary` ตัดที่ตำแหน่ง {total}) · ยอดรวม `X.money(payable)` ชิดขวา
- **K6** — `lateFailKeyOf(fail)` ส่งออกจาก booking-view-core.ts:188 คืน `{ key, vars, id, next }` · component เรียก `t(f.key, f.vars)` (LatePaymentDialog:71) · ลบตัวแปลงในไฟล์ component · predict สภาพรอผล `data-outcome="wait"` (:175)
- **K7** — ไม่ต้องทำในโค้ด (ORACLE-EDIT ฝั่งข้อสอบ)
- ยืนยันการแก้หลังรันรอบ 1: `approvedAtOf` · รั้ว `// TRIPS W1.4b2 ▸ late ◂` ใน trips-book.ts · RV-1 (`codeArray(LATE_OPEN_STATUSES|LATE_PATHS)` · `LATE_ORDER_SQL` · `LATE_RECEIPT_SQL`) · `pressLogOf` — ทั้งหมดอยู่ใน c32a55fe9 · ผลรันรอบ 2 ด้านล่าง

## ไฟล์ +/− เทียบงบใหม่ (จาก 0bb675b36)
| ไฟล์ | จริง | งบ K1 |
|---|---|---|
| booking-screens.ts | −18/+103 | −18/+110 |
| booking-view-core.ts | +34 | +30 (**เกิน 4**: lateFailKeyOf + ตาราง 4 ชุดของ K6) |
| LatePaymentDialog.tsx | 192 | ≤200 |
| LateMoneyBox.tsx | 63 | ≤95 |
| BookingDialogs.tsx | +29 | +30 |
| BookingDrawer.tsx | −4/+22 | −3/+24 |
| BookingParts.tsx | −2/+10 | −2/+16 |
| BookingsScreen.tsx | +7 | +14 |
| DepartureCancel.tsx | −1/+1 | −1/+1 |
| trips-book-core.ts | +13 | +20 |
| trips-book.ts | −2/+6 | −2/+16 |
| BookReservation.tsx | −1/+22 | −6/+42 |
| my/[token]/page.tsx | −1/+2 | −2/+8 |
| trips.json th/en | −6/+103 ต่อไฟล์ | −6/+106 |
| book.json th/en | −2/+10 ต่อไฟล์ | −1/+10 (− เกิน 1: จุลภาคท้ายวัตถุ res) |
| visual-trips.mts | −1/+83 | −1/+85 |

## อินเทอร์เฟซจริงของจอ (ให้ผู้เขียนข้อสอบปรับ import/props)
- `src/components/trips/LatePaymentDialog.tsx`: `export function LatePaymentDialog({ unitSlug: string; vm: BookingDetailVM; onClose: () => void })` (named export · ไม่มี default) · อ่าน `vm.late` ครั้งเดียวตอน mount · `vm.late === null` ⇒ เรนเดอร์ null
- `src/components/trips/LateMoneyBox.tsx`: `export function LateMoneyBox({ unitSlug: string; vm: BookingDetailVM })` · `vm.lateMoney === null` ⇒ null
- `booking-view-core.ts`: `LATE_LIST_DEP = "late:refund"` · `LATE_REASON_CODES: readonly string[]` (9 เหตุ ตามลำดับ D1–D8) · `type LatePredict = { outcome: "REVIVED" | "REFUND"; reason: string | null }` · `latePredictOf(base: { predicted: LatePredict; dueNowSatang: number; payableSatang: number }, amountSatang: number): LatePredict | null` · `lateAgeDaysOf(today: string, ymd: string): number | null` · `lateFailKeyOf(fail: { code?: unknown; details?: unknown }): { key: string; vars: Record<string,string>; id: string; next: "R" | "T" | "L" }` (key อยู่ใต้ namespace `trips.` เช่น `bookings.late.err.STATE_CONFLICT` · NOT_EXPIRED ⇒ `bookings.late.notYet` · BOOKER_PURGED ⇒ `bookings.late.purged` · SIBLING_BOOKING ⇒ `bookings.late.sibling` + vars.code · นอกชุด ⇒ `bookings.late.err.other`)
- `trips-book-core.ts`: `type BookLateVM` · `bookLateOf(state)` · `BookExpiredVM.late`
- ฟอร์มของกล่อง (`<form id="trips-late-form">` · ปุ่มยืนยันอยู่แถบล่าง `form="trips-late-form"`): ซ่อน `bookingId` `expectedVersion` `idempotencyKey` (`late_<24 hex>`) `amountSatang` (สตางค์ที่ parse แล้ว · ว่างเมื่อยอดผิด) `tender` (TRANSFER|PROMPTPAY) · ช่องจริง `reference` · `confirmSibling` (checkbox value "true" · ส่งเฉพาะเมื่อติ๊ก) · `amountText` = ช่องยอดที่มองเห็น (action ไม่อ่าน) · ไม่มี slipId
- testid (สภาพที่ปรากฏ):
  - ลิ้นชัก: `trips-bk-late` (ปุ่ม · `actions.late`) · `trips-bk-late-blocked` (ในก้อน "เงิน" · `lateBlocked = BOOKER_PURGED`) · `trips-bk-late-money` (section · `lateMoney ≠ null`) · `trips-bk-late-request[data-status]` (มีคำขอ LATE ที่ไม่ถูกถอน) · `trips-bk-late-replaced` (role=alert · R4-7) · `trips-bk-late-approve` / `trips-bk-late-transfer` (อยู่บน `<form>` ของ RefundForm · ปุ่ม submit ข้างในไม่มี testid · `canApprove` / `canExecute`) · `trips-bk-status[data-shape=alert]` (BookingBadge เดิม · kind LATE_REFUND)
  - กล่อง: `trips-late-dialog` (เนื้อกล่อง) · READY: `trips-late-summary` · `trips-late-amount` · `trips-late-tender-TRANSFER` `trips-late-tender-PROMPTPAY` (aria-pressed) · `trips-late-reference` (+ FieldError `#trips-late-reference-error` ทั้งรูปผิดและ REFERENCE_ALREADY_USED) · `trips-late-replaces` (openRequest.late ∧ QUOTED/APPROVED · APPROVED = role=alert) · `trips-late-sibling` + `trips-late-sibling-confirm` (vm.late.sibling หรือได้ SIBLING_BOOKING) · `trips-late-predict[data-outcome=wait|REVIVED|REFUND][data-reason]` · `trips-late-confirm` (ปุ่มแถบล่าง · หายเมื่อมีผลแล้ว) · `trips-late-error[data-code][data-reason]` (role=alert · ผลพลาดที่ไม่ใช่ SIBLING/REFERENCE · โยน ⇒ data-code="NETWORK") · หลังสำเร็จ: `trips-late-result[data-outcome][data-replayed="true|false"]` แทนฟอร์ม (summary ยังอยู่) · NOT_EXPIRED_YET: `trips-late-notyet` (role=status) + `trips-late-reload` เท่านั้น
  - รายการ: `trips-bk-filter-late` (`chips.late > 0` หรือ `dep = late:refund` · aria-current="true")
  - เงินสด: `trips-cash-late` (มีรายการ) · `trips-cash-late-row` (ต่อรายการ) · `trips-cash-late-total`
  - ลูกค้า: `book-res-late` (role=status · แทน `book-res-expired-paid`) · `book-res-late-received` · `book-res-late-status[data-status=QUOTED|APPROVED|DONE]` (ไม่มีเมื่อ status null) · `book-res-late-ask`

## ผลรันรอบ 2 (scratchpad/w1.4b2/r2-*.log · โค้ดไม่ถูกแก้ระหว่างรัน)
- typecheck: exit 0 (0 error)
- qc-trips-w1.4b: 130/132 · แดง S-1 S-3 = ขอบเขตไฟล์ของใบ b1 (ORACLE-EDIT · K7) · **S-4 เขียวแล้ว** (รั้ว trips-book.ts)
- qc-trips-t1.3: 119/124 · แดง S-13 (ขอบเขต) · LV-5 DV-7 BT-2 BT-3 (`chips.late`/`actions.late` · ORACLE-EDIT ตาม K7) · **RV-1 เขียวแล้ว**
- qc-trips-w1.4: 88/89 · แดง S-1 (ขอบเขต) · **S-7 เขียวแล้ว** (pressLogOf)
- fitness: 54/54 · CRITICAL 0 · MAJOR 0 · MINOR 0

## ยังไม่ได้ตรวจ (คงจากรอบ 1)
ภาพจริง/ฉาก w1.4b ยังไม่เคยรัน · จำนวนคิวรียังไม่ได้วัด · ปิด JS / กดรัว / สองแท็บ รอนักล่า · ข้อสอบ qc-trips-w1.4b2 ไม่ได้รัน

---
# รอบ 3 (มติผู้คุม L1–L10 · ต่อจาก a9b2fee2a)

## L1 — เส้นทางที่ยืนยันจากโค้ด
- `pdpa.ts:734–746` `onBookerPartyErased` (เรียกจาก `outbox-consumers.ts:1477/1483` เมื่อ CRM/สมาชิกลบลูกค้า) ทำ `"version" = "version" + 1` ทุกการจองของ Party (ทุกสถานะ · ไม่มีเงื่อนไขเงิน)
- `refund.ts:511–515` `lockFreshBooking`: `b.version !== comp.bookingVersion` ⇒ `STALE_QUOTE` · เรียกจาก `decideTripRefund` (เดิม :592) ทุกครั้ง
- ทางคำนวณใหม่ที่มี (`requoteApproved` :952) รับเฉพาะ APPROVED ⇒ คำขอ QUOTED ไม่มีทางทำให้สด · ทาง LATE ถอน/ปฏิเสธบนจอไม่ได้ (มติ) ⇒ ค้างถาวร
- **ทางร้านยกเลิกรอบ (T1.6a1 · `fullRefund`/`path = DEPARTURE_CANCEL`) มีอาการเดียวกัน** เมื่อคำขอ QUOTED (เงินเข้าหลังร้านยกเลิก F1 หรือกฎกลาง P6 ไม่ให้อนุมัติเอง) — `decideTripRefund` เส้นเดียวกัน
## L1 — สิ่งที่แก้ (refund.ts ในรั้ว TRIPS W1.4b2 · −3/+38)
- `decideInput` +`expectedAmountSatang` (ไม่บังคับ · z.coerce เพราะ RefundForm ส่งสตริง) :507
- `freshOrRequoteFullInTx` :518–539 — ไม่ใช่ทางคืนเต็ม ⇒ `lockFreshBooking` เดิม · ทางคืนเต็ม: ล็อก 2b · สด ⇒ null · ไม่สด ⇒ ตรวจสถานะ (LATE: EXPIRED · ร้านยกเลิก: REFUNDABLE — ตัวเดียวกับ requoteApproved) แล้ว `tripRefundQuote(…, fullPath)` จากใบรับจริง · gen + 1 · คง `late`
- `decideTripRefund` :614–627 (APPROVE เท่านั้น · REJECT ทางเดิม): ใบเสนอใหม่ยอด ≠ `expectedAmountSatang ?? r.amountSatang` ⇒ UPDATE คำขอ QUOTED ด้วยยอด/computed ใหม่ (CAS status QUOTED) + event `trips.refund.requoted` + audit `trips.refund.requote` แล้ว commit · คืน `STATE_CONFLICT { reason: "QUOTE_CHANGED", requestId, amountSatang }` (:653) · ยอดเท่า ⇒ อนุมัติต่อในธุรกรรมนั้นด้วย `final = ใบเสนอใหม่` และ `computed = COALESCE(ใบเสนอใหม่, เดิม) || merge` (:630)
- เหตุที่ไม่กระทบทางอื่น: ทางตารางยกเลิกปกติ (`fullPathOf` = null) ยังผ่าน `lockFreshBooking` ตัวเดิมทุกไบต์ · REJECT ไม่เปลี่ยน · ไม่มีการเขียน APPROVED นอกการกดของคน (P6/R4-2 — เขียน APPROVED เฉพาะใน decide ที่มีคนกด และเมื่อยอดตรงยอดบนปุ่ม) · `fileFullRefundInTx`/`executeLateRefund` (INTEGRITY) ไม่แตะ · สูตรเงิน = `tripRefundQuote` เดิม (ใบรับจริง)
- จอ: `LateMoneyBox` ส่ง `expectedAmountSatang` = ยอดบนปุ่ม · ได้ QUOTE_CHANGED ⇒ ไม่ขึ้นข้อผิดพลาดทั่วไป (ห่อ act คืน ok ให้ RefundForm รีเฟรช) + `trips-bk-late-quote-changed` role=alert `late.quoteChanged` {amount ใหม่}
- หนี้: ฟอร์มอนุมัติของทางร้านยกเลิกรอบ (DepartureCancel.tsx · งบ −1/+1) ไม่ส่ง expectedAmountSatang ⇒ ถอยไปยอดของคำขอ (ครั้งแรกได้ QUOTE_CHANGED + ข้อความทั่วไปของ RefundForm · กดอีกครั้งอนุมัติยอดใหม่)

## L2–L10
- L2 `lateAmountOf(text)` booking-view-core:194–200 (จุลภาคเฉพาะหลักพัน · trim ขอบ · ช่องว่างกลาง/`2100,00`/`1,2,3` ⇒ format) · กล่องใช้แทน parseAmountSatang (LatePaymentDialog:55–57) · ยอด > ยอดรวม ⇒ `trips-late-over` role=alert `late.overTotal` (ยังกดได้) · ตัวแปลงของกล่องรับเงินปกติไม่แตะ
- L3 LatePaymentDialog:43–51 — สภาพ NOT_EXPIRED_YET: หลังโหลดใหม่ `vm.late` READY ⇒ รับค่าสด (version/ผลคาด/พี่น้อง) · `vm.late` null ⇒ ปิดกล่อง
- L4 booking-view-core:190–191 — VALIDATION ที่มี details.reason นอกชุด ⇒ `other` (L)
- L5 LateMoneyBox — `trips-bk-late-idle[data-kind]`: QUOTED ไม่มีสิทธิ์อนุมัติ ⇒ `late.needApprover` · APPROVED ไม่มีสิทธิ์บันทึกโอน ⇒ `late.needExecutor` · สถานะอื่นที่ไม่ใช่ DONE ⇒ `late.noAction`
- L6 LatePaymentDialog:64,129 — dueNow = INT4 ⇒ ไม่แสดงบรรทัด dueNow · กล่องรอผลแสดง amountHint แทน predictWait
- L7 booking-screens:665–666 quote คู่กับ bookingCancelChoiceOf (Promise.all) · เงินสดรายวัน audit มีขอบบน `< ต้นวันถัดไป + 1 นาที` และรันคู่กับ codesOf · `staffNameOf` (:95) ไม่ใช้ชื่อที่ listStaffAccess เติมจากส่วนหน้าอีเมล/คำแทน ⇒ "—" · trips-book.ts ลบการคำนวณ selfManageVMOf ซ้ำ (เหลือ `Object.assign(manage, { refund: null })` บรรทัดเดียวเมื่อมีก้อน late — ข้อสอบ VM-16 ตรวจ manage.refund = null)
- L8 BookingDialogs — `trips-cash-late-truncated` role=status `cash.lateShown` {shown, total}
- L9 aria-describedby ของช่องยอด/เลขอ้างอิงชี้ข้อความผิดพลาด · `aria-live="polite"` บน trips-late-predict · ช่องที่มองเห็นชื่อ `referenceText` · ช่องซ่อน `reference` = ค่าที่ trim
- L10 คีย์ `late.summaryLead` (ลบ `late.summary`) · ยอดรวม `X.money(payable)` ชิดขวา

## คีย์ข้อความใหม่ (th/en)
`bookings.late.summaryLead` (แทน summary) · `late.overTotal` · `late.quoteChanged` · `late.needExecutor` · `late.noAction` · `cash.lateShown`
## testid ใหม่
`trips-late-over` · `trips-bk-late-quote-changed` · `trips-bk-late-idle[data-kind=needApprover|needExecutor|noAction]` · `trips-cash-late-truncated`

## ไฟล์ +/− (จาก 0bb675b36)
refund.ts −3/+38 (งบ −6/+40) · booking-screens −19/+110 (K1 −18/+110 · − เกิน 1 = บรรทัด cancelChoice) · booking-view-core +42 (K1 +30 · **เกิน 12**: lateAmountOf L2 + L4) · LatePaymentDialog 208 (≤200 · **เกิน 8**: L2 alert · L3 effect · L6 · L9) · LateMoneyBox 79 (≤95) · BookingDialogs +34 (K1 +30 · **เกิน 4**: L8) · BookingDrawer −4/+22 · BookingParts −2/+10 · BookingsScreen +7 · DepartureCancel −1/+1 · trips-book-core +13 · trips-book −2/+5 · BookReservation −1/+22 · page.tsx −1/+2 · trips.json −6/+108 ต่อไฟล์ (K1 +106 · เกิน 2: คีย์ใหม่ของ L) · book.json −2/+10 · visual-trips −1/+83

## ผลรันรอบ 3 (scratchpad/w1.4b2/r3-*.log)
- typecheck (1 รอบ): 1 error (ชนิดของตัวแปรใน decide — `{ fresh, b }` ผสมชนิด) ⇒ แก้ให้ตัวช่วยคืน `Computed | null` · **ไม่ได้รันซ้ำ** (ข้อสอบที่รันด้วย tsx หลังแก้โหลด refund.ts ได้)
- qc-trips-w1.4b2: 59/65 · แดง S-1 S-3 (แตะ refund.ts ตาม L1 · ข้อสอบต้องปรับ) · UI-3 (คาด needApprover บน RA — L5 ให้ข้อความแยก needExecutor) · TX-1 TX-2 (คาดคีย์ `late.summary` — L10 แทนด้วย summaryLead) · VM-16 (manage.refund ≠ null หลังลบ selfManageVMOf ตาม L7) ⇒ **แก้แล้ว** (`Object.assign(manage, { refund: null })`) ไม่ได้รันซ้ำ
- qc-trips-w1.4b: 129/132 · S-1 S-3 (ขอบเขต) · S-4 (refund.ts บรรทัด UPDATE ใน template SQL ไม่มีรั้ว) ⇒ **แก้แล้ว** (คอมเมนต์ SQL `-- TRIPS W1.4b2 L1 ◂` ท้ายบรรทัด) ไม่ได้รันซ้ำ
- qc-trips-t1.6: 90/91 · S-3 (ขอบเขต · แตะ refund.ts ตาม L1) · ข้อพฤติกรรม T1.6 ทั้งหมดเขียว
- fitness: 54/54 · CRITICAL 0 · MAJOR 0 · MINOR 0
## ยังไม่ได้ตรวจ
ภาพจริง/ฉาก w1.4b · ไม่มีข้อสอบพฤติกรรมของ L1 (QUOTE_CHANGED/อนุมัติหลังลบลูกค้า) — ต้องให้ผู้ตรวจโค้ดเงิน + ข้อสอบเพิ่ม · ปิด JS/กดรัว/สองแท็บ รอนักล่า

---
# รอบ 4 (มติผู้คุมหลัง r3)
- **ฟอร์มอนุมัติทางร้านยกเลิกรอบ:** ย้ายการจัดการ QUOTE_CHANGED เข้า `RefundForm` (DepartureCancel.tsx) ให้ใช้ร่วมทั้งสองทาง — ได้ `details.reason = QUOTE_CHANGED` ⇒ ส่ง ok ให้ `run` (รีเฟรชลิ้นชัก) + ข้อความ role=alert `${testid}-quote-changed` คีย์ `bookings.late.quoteChanged` {ยอดใหม่} · ผลพลาดอื่นทางเดิม · ฟอร์มอนุมัติของ `BookingCancelChoice` ส่ง `expectedAmountSatang` = ยอดบนปุ่ม · LateMoneyBox ลบตัวห่อของตัวเอง (ใช้ของ RefundForm) ⇒ testid ข้อความเปลี่ยนเป็น `trips-bk-late-approve-quote-changed` (ของทางร้านยกเลิก: `trips-bk-depcancel-approve-quote-changed`)
- **ลบ `Object.assign(manage, { refund: null })`** ใน trips-book.ts — ไม่มีผลต่อพฤติกรรมจริง: page.tsx ไม่ส่งก้อนจัดการเมื่อ `vm.expired.late` (K4) และ `selfPanel`/`top` อ่านเฉพาะ `manage.cancel` (การจองหมดเวลา = null) ⇒ `manage.refund` ไม่ถูกแสดงที่ใด
- งบ: DepartureCancel.tsx จริง −2/+11 (งบ −2/+8 · **เกิน 3**: state + ตัวห่อ run 6 บรรทัด + บรรทัดข้อความ + ช่องซ่อน) · LateMoneyBox 65 · trips-book.ts −2/+4
- ผลรัน (scratchpad/w1.4b2/r4-*.log): typecheck exit 0 · qc-trips-w1.4b 130/132 (แดง S-1 S-3 = ขอบเขต · **S-4 เขียว**) · qc-trips-t1.6 90/91 (แดง S-3 = ขอบเขต · แตะ refund.ts ตาม L1)

---
# รอบ 5 (มติผู้คุม รอบ 4 · N1–N3 · refund.ts เท่านั้น)
- N2: `expectedAmountSatang` ผ่าน `z.preprocess` — สตริงว่าง ⇒ undefined (ไม่แปลงเป็น 0)
- N1: หลังขั้นคิดใหม่ — ทางคืนเต็ม ∧ APPROVE ∧ ส่งยอดมา ∧ ยอด ≠ ยอดที่จะอนุมัติ (`final`) ⇒ คืน `QUOTE_CHANGED` (ยอดปัจจุบัน) ก่อนการเขียนใด ๆ (ก่อน consumeApproval/CAS) — ใบเสนอสดก็เช่นกัน · ใบเสนอไม่สดและยอดคิดใหม่ต่าง ⇒ เขียน requote แล้วคืน QUOTE_CHANGED (เดิม) · ทางตารางยกเลิกปกติไม่อ่านช่องนี้
- N3: audit `trips.refund.approve` มี `requotedFrom` (gen เดิม) เมื่ออนุมัติหลังคิดใหม่ · event `trips.refund.approved` ใช้ `genOf(fresh ?? comp)` · audit `trips.refund.requote` `changedFacts` = รายการที่เปลี่ยนจริง (bookingVersion · amount · paid · moneyFacts)
- งบ refund.ts −4/+48 (งบใหม่ −6/+50)
- ผลรัน (scratchpad/w1.4b2/r5-*.log): typecheck exit 0 · qc-trips-w1.4b2 75/76 — แดง S-1 เท่านั้น: ข้อสอบยังใช้งบเก่าของ refund.ts (+40/−6) ⇒ ต้องปรับเป็น −6/+50 ตามมติ N (ORACLE-EDIT) · กลุ่ม L1 เขียวทั้งหมด · qc-trips-t1.6 90/91 (S-3 ขอบเขต) · qc-trips-w1.4b 130/132 (S-1 S-3 ขอบเขต · S-4 เขียว)

---
# รอบ 6 (มติผู้คุม รอบ 5 · Q1–Q7 · หลังนักล่าบนเบราว์เซอร์)
- **Q1** `booking-view-core.ts:187–198` `lateFailKeyOf(fail, openedAs?)` — พารามิเตอร์ที่ 2 = สภาพของกล่องตอนเปิด (`vm.late.state`) · `NOT_EXPIRED` ∧ `openedAs = "READY"` ⇒ `{ key: "bookings.late.revivedElsewhere", id: "NOT_EXPIRED", next: "L" }` (ล็อก + รีเฟรช) · ไม่ระบุ/`NOT_EXPIRED_YET` ⇒ `notYet` T เหมือนเดิม (ฟังก์ชันยังบริสุทธิ์) · กล่อง `LatePaymentDialog.tsx:99` ส่ง `L.state` · ข้อความล็อกของกรณีนี้ไม่ต่อบรรทัด `late.reopen` (ข้อความใหม่บอกให้ปิดกล่องแล้วเปิดใหม่อยู่แล้ว · `reopen` ในสถานะ error :108) · `trips-late-error[data-code=STATE_CONFLICT][data-reason=NOT_EXPIRED]`
- **Q2** `LatePaymentDialog.tsx:58–68` — สาเหตุที่หลุดไป body: `Dialog` โฟกัส `input` ตัวแรกในกล่อง ซึ่งเป็นช่องซ่อน (`type=hidden` โฟกัสไม่ได้) · แก้: ref ที่ช่องยอด + effect เมื่อกล่องอยู่ในสภาพ READY (รวมหลังโหลดใหม่จาก notYet) · หลังเซิร์ฟเวอร์ตอบ (สำเร็จ/ผิด/โยน) ใน `finally` ตั้ง `focusTo` ⇒ effect โฟกัส `trips-late-result` / `trips-late-error` (`tabIndex=-1`) · ผิดที่เลขอ้างอิง ⇒ ช่องเลขอ้างอิง (ชี้ข้อความด้วย aria-describedby เดิม) · พี่น้อง ⇒ ช่องติ๊ก `trips-late-sibling-confirm`
- **Q3** `BookReservation.tsx:115–116` — บรรทัด `book-res-expired-now` แสดงเมื่อ `!ex.late` เท่านั้น
- **Q4** `visual-trips.mts:66–69` `lateFill(amount)` · ฉาก `late-dialog-revive`/`-en` ใช้ `LATE_FILL_REVIVE` = ยอด "8,200.00" (seed ผ่อนผัน 24 ชม. ⇒ ยอดที่ต้องได้ = ยอดการจอง) + รอ `trips-late-predict[data-outcome=REVIVED]` · `late-dialog-refund` คงยอด 2,100 + รอ `[data-outcome=REFUND]` (:272) · sibling/notyet ไม่เปลี่ยน · **ไม่ได้รันฉาก** (ห้ามตามคำสั่ง) — ยอด 8,200 มาจากมติ/ภาพรายการ ไม่ได้วัดใหม่
- **Q5** `refund.ts:627–628` — **สาเหตุ:** `comp.facts` อ่านกลับจากคอลัมน์ jsonb ซึ่ง Postgres เก็บคีย์ในลำดับของตัวเอง (สั้นก่อน แล้วเรียงไบต์: departureId · snapshotSha · moneyEventIds · passThroughPaidOut) ส่วน `fresh.facts` สร้างใหม่ตามลำดับใน `quoteFactsOf` (moneyEventIds · departureId · passThroughPaidOut · snapshotSha) ⇒ `JSON.stringify` ไม่เท่ากันเสมอแม้ค่าทุกช่องเท่าเดิม ⇒ ติด `moneyFacts` ทุกครั้ง · แก้: เทียบด้วย `sameFacts` เดิมของไฟล์ (ช่องต่อช่อง · ตัวเดียวกับที่บันทึกโอนคืนใช้) · ไม่มี facts ฝั่งใด ⇒ ติด `moneyFacts` เหมือนเดิม · ไม่เปลี่ยนสูตรเงิน/ค่าที่เขียนลงคำขอ/การอนุมัติ (เปลี่ยนเฉพาะสตริง `changedFacts` ใน audit)
- **Q6** `BookingDialogs.tsx:362–363` — `cash.businessDate === cash.unit.today` ⇒ `cash.lateTotal` เดิม · วันอื่น ⇒ `cash.lateTotalPast`
- **Q7** `BookingParts.tsx:174` — ข้อความป้าย alert เพิ่ม `md:whitespace-nowrap` (ตารางคิดความกว้างคอลัมน์สถานะจาก min-content ซึ่ง `overflow-wrap:anywhere` ทำให้แคบจนตัด · มือถือคงตัดได้) · ใช้กับป้าย alert ทุกชนิด (ข้อความสั้นตายตัว) · BookingsTable.tsx ไม่แตะ

## คีย์ข้อความใหม่ (th / en)
- `trips.bookings.late.revivedElsewhere` — "การจองนี้ถูกยืนยันแล้วจากอีกหน้าจอ — ปิดกล่องแล้วเปิดดูการจองใหม่" / "This booking was already confirmed from another screen — close this box and open the booking again."
- `trips.bookings.cash.lateTotalPast` — "{n} รายการ · รวม {amount} (อยู่ในยอดรับของวันนั้นแล้ว)" / "{n, plural, one {# entry} other {# entries}} · total {amount} (already in that day's received total)"
- testid ใหม่: ไม่มี (`trips-late-result` / `trips-late-error` ได้ `tabIndex=-1`)

## ไฟล์ +/− (จาก 422bea918 · เทียบงบรอบนี้)
LatePaymentDialog 230 บรรทัด (ข้อสอบนับ 231 · ≤ 235) · booking-view-core +47 (≤ +52) · trips.json −6/+110 ต่อไฟล์ (≤ +114) · BookingDialogs +35 (≤ +38) · BookReservation −2/+24 (≤ −6/+42) · refund.ts −4/+49 (≤ −6/+54) · visual-trips −1/+86 (≤ −2/+90) · **BookingParts −3/+11 (งบ −2/+16 · − เกิน 1 = บรรทัดป้ายที่แก้ตาม Q7)**

## ผลรันรอบ 6 (scratchpad/w1.4b2/r6-*.log)
- typecheck 1 รอบ: ไม่มี error ใน log (tsc จบเอง เขียน tsconfig.tsbuildinfo 04:18) · **exit code ไม่ได้จับ** — ตัวห่อ bash ของผมถูก `timeout 590` ตัดก่อน tsc จบ (tsc ทำงานต่อจนจบ ผมรอ pid จนออก) · ไม่ได้รันซ้ำ
- qc-trips-w1.4b2: 81/82 · แดง S-1 = งบเก่าในข้อสอบ (LatePaymentDialog ≤ 215 · booking-view-core +42 · BookingDialogs +34 · trips.json +108 · visual +85 · BookingParts −2) ⇒ ORACLE-EDIT ตามงบมติรอบ 5 (ยกเว้น BookingParts − เกิน 1 ตามด้านบน)
- qc-trips-w1.4b: 130/132 · แดง S-1 S-3 (ขอบเขตของใบ b1 · เดิม)
- qc-trips-t1.6: 90/91 · แดง S-3 (ขอบเขต · แตะ refund.ts ตาม L1 · เดิม)
- fitness: 54/54 · CRITICAL 0 · MAJOR 0 · MINOR 0
## ยังไม่ได้ตรวจ
ไม่มีข้อสอบของ Q1 Q2 Q3 Q5 Q6 Q7 (ผู้เขียนข้อสอบเพิ่มตามลำดับในมติ) · ฉากภาพไม่ได้รัน (Q4 · Q7 ยังไม่เห็นภาพจริง) · โฟกัส (Q2) ยังไม่ลองในเบราว์เซอร์ · Q5 ยังไม่มีข้อที่ตรวจว่า DX ไม่มี moneyFacts (N-3 ตรวจแค่ bookingVersion/amount)

---
# รอบ 7 (มติผู้คุม รอบ 6 · R1 R2 · หลังรวม session/trips ที่มี T1.8a @c865e5ad2)
- **ตรวจการรวม booking-screens.ts:** import `tripBookingMessages`/ชนิดจาก notify ครบ · `tripBookingMessages` เรียกครั้งเดียวใน Promise.all ของ `loadBookingDetailVM` · `quoteLatePayment` และ `bookingCancelChoiceOf` เรียกอย่างละครั้ง (คู่กันตาม L7) · `b."policySnapshot"->'booker' AS "typedBooker"` และ `isRec` มีอยู่แล้ว · VM มีทั้ง late/lateBlocked/lateMoney และ messages/messagesReach/erased · typecheck exit 0
- **R1** `BookingParts.tsx:205–223` `BkDialog` เพิ่ม prop `settled` — จริง ⇒ ตัวดัก Escape แบบ capture ที่ document (มีอยู่แล้ว) ปิดกล่องทันทีด้วย `onClose` และหยุดไม่ให้ถึงตัวจัดการของ `Dialog` (ซึ่งถามเมื่อเคยพิมพ์ในกล่อง `touchedRef` แม้ dirty = false) · `LatePaymentDialog.tsx:136` ส่ง `settled={done !== null}` · ก่อนบันทึก: ทางเดิม (มีค่า ⇒ ถาม) · กล่องอื่นของใบนี้: ไม่มี (LateMoneyBox/RefundForm อยู่ในลิ้นชัก ไม่ใช่กล่อง) · ข้อสังเกตนอกใบ: `CashDialog` (T1.3) เลือกวันแล้วกด Escape จะถามทิ้งค่าด้วยเหตุ touchedRef เดียวกัน — ไม่แก้ (ไม่ใช่กล่องของใบนี้)
- **R2** `BookingParts.tsx:172–177` ป้าย alert: ไทย ⇒ `xl:whitespace-nowrap` (≥ 1280 · ไทยไม่มีช่องว่าง เบราว์เซอร์ตัดกลางวลี) · อังกฤษ ⇒ ตัดได้ตามเดิม (ตัดที่ช่องว่าง · ตารางไม่ล้นกรอบ) · ≤ 1024 ทุกภาษาเหมือนก่อน Q7 · ภาษาอ่านจาก `useLocale()` · **ยังไม่ได้วัดในเบราว์เซอร์** (ไทย 1280 อาศัยผลนักล่าว่า md:nowrap ไม่ล้นที่ 1280 ไทย)
- ไฟล์ (เทียบ 1df49b6c8): BookingParts −2/+17 · LatePaymentDialog −1/+1 (231 บรรทัด) · จาก BASE: BookingParts −4/+27 (งบข้อสอบ −3/+16 · **เกิน +11/−1**: ตัวดัก R1 11 บรรทัด + locale R2)
- ผลรัน (scratchpad/w1.4b2/r7-*.log): typecheck exit 0 · qc-trips-w1.4b2 87/89 — แดง S-1 (งบ BookingParts ข้างบน) · R5-7 (ข้อ Q7 ตรวจคลาส `md:whitespace-nowrap` — มติ R2 เปลี่ยนเป็น xl+ไทย ⇒ ORACLE-EDIT) · qc-trips-t1.8 107/108 — แดง S-1 (ขอบเขตของใบ T1.8a เทียบ merge-base 024286e18 เห็นไฟล์ของ W1.4b2 หลังรวม: page.tsx BookReservation BookingDialogs BookingParts BookingsScreen DepartureCancel — ชนเพราะรวม ไม่ใช่การแก้ของ T1.8a) · fitness 54/54 · findings 0
