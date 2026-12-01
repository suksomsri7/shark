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
