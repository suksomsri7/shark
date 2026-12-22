# wo-notes · TRIPS L1.5 รอบ a2 (ผู้สร้าง) — ตัวอ่าน + VM ของหน้าจองเรือของลูกค้า · ระดับเบา + ผู้ตรวจโค้ด · ไม่มีจอ

ใบ `/root/trips-runs/briefs-1221/l1.md` + `ledger/trips-briefs/L1.5.md` §2.6 · กิ่ง `wip/trips-l1.5a2` ฐาน 075030cb0 · ไม่มี migration · ไม่มีคีย์ค่าตั้งใหม่ · ไม่แตะ `src/app` `src/components` `src/messages` prisma agency ticket ชุดตรวจเดิม
**รับงานต่อ**: ผู้สร้างคนแรกถูกระบบฆ่า 21 ธ.ค. 22:18 UTC (หน่วยความจำเต็ม) · งานค้าง 6 ไฟล์ commit เป็น `0941e99cf` (wip) แล้วผู้สร้างคนที่สองตรวจ/แก้/ทำต่อ
+ มติผู้คุมเพิ่ม (ภาพ 03ก `design-trips/03a-liveaboard-cabins.md` "มติผู้คุม" ข้อ 1 5 9 10) รับระหว่างรอบ

## สิ่งที่ทำ
| ที่ | ใคร | ทำ |
|---|---|---|
| `liveaboard/berth-map.ts` | คนแรก | M8: `berthAvailability` เพิ่ม `sellable` ต่อเตียงอย่างเดียว (ฟิลด์เดิมไม่เปลี่ยน) |
| `public-booking.ts` `loadBookCabins` | คนแรก | + `busy` (เตียงหลักที่ขายได้ซึ่งไม่ FREE ยกเว้นเตียงของ hold ใน `mine`) · `code` `deck` `typeName` · เรียงดาดฟ้า → ผัง · ยังคำสั่งเดียว |
| `public-booking.ts` `loadBookingCabinIds` | คนแรก | m-3: hold ล่าสุดของการจองอย่างเดียว (`createdAt DESC, id DESC LIMIT 1`) |
| `public-booking.ts` `loadBookBerthRange` | คนแรก + สอง | รอบมีผังของช่วงวัน (listAvailability ตัวกรองสาธารณะเดิม) · **คนที่สองเพิ่ม** `freeCabins` ต่อรอบในคำสั่งเดียว (นิยามเดียวกับ FREE ของผัง) |
| `public-booking.ts` `loadBookReservationLa` | สอง | คำสั่งเดียว: เคบินของ hold ล่าสุด + งวด TripPaymentDue (ไม่รวม CANCELLED) + มีแชตผูกการจองไหม |
| `trips-public.ts` `bookCabinRef` | คนแรก | ตัวช่วย ref เคบินตัวเดียว (ถือ · VM · ลิงก์ถือใหม่) — สูตรเดิมของ a1b |
| `trips-book-core.ts` | คนแรก + สอง | ชนิด `BookCabinVM` `BookCabinTypeVM` `BookLaDepartureVM` (+`freeCabins` สอง) `BookLiveaboardVM` `BookDueVM` · `BookOptionsVM.cabins/cabinTypes?` · `BookSummaryVM.cabins/schedule?` · **สอง**: `BookCabinLineVM` (code deck typeName) · `BookReservationVM.cabins/dues/reminderDays?` `BookResDueVM` |
| `trips-book.ts` | คนแรก + สอง | `loadBookLiveaboardVM` · `laMapOf` (ผัง + ราคา) · `laOptionsOf` (options จริงของ quote ทางเรือ) · `laCabinsOf` m-1 (`busy` ⇒ CABIN_TAKEN ก่อนถัง · `mine` = hold ของตะกร้า nonce เดิม อ่านก่อนด่านเคบิน) · `summaryOf` + `schedule` · `lineOfHeld` + เคบินของสรุป · `expiredVMOf` ใช้ `cabinRefOf` · **สอง**: `laFree` (มีเตียงหลัก ≥ 1 ด้วย) · สถานะรอบ OPEN/FULL จาก `freeCabins` (เดิมใช้ `publicLeft` = นับเตียง ⇒ รั่วว่า "ร้านปิดบางเตียง" ต่างจาก "ถือแล้ว" ที่ระดับรอบ) · `freeCabins` ใน VM · `laReservationOf` (ก้อนเรือของหน้าการจอง) · เคบินในสรุปเรียงตามผัง (เดิมตามลำดับ ref ที่สุ่มตามกุญแจ) |
| `scripts/qc-trips-l1.5a2.mts` | สอง | ชุดใหม่ 44 ข้อ (harness/ฟิกซ์เจอร์คัดลอกจาก a1b) |

## ตัดสินเอง
1. **ราคาต่อประเภทเคบิน** ใช้ `loadPricingInput` ครั้งเดียวต่อคำขอ + `resolveTripPrice` ต่อประเภท (`cabinTypeId`) แบบ `optionsOf` W1.5c — ไม่ใช่ `quoteTrips` เหมาเคบินตัวแทน (ห้อง FREE แรก) ตามตัวอักษรของ §2.6 · เหตุ: คำสั่ง SQL คงที่ไม่ว่ากี่ประเภท/เคบิน (Q-1) · ราคาได้แม้ไม่มีห้องว่างของประเภทนั้น · ไม่มีสูตรเงินใหม่ (สองขั้นเดียวกับ quoteTripLine) · พิสูจน์เท่ากับบริการ: M-3 (ต่อคน = SEAT ของ quoteTripLine เหมาเคบินจริง) M-4 (ทุกห้อง = quoteTrips PUBLIC) M-5 M-6 M-7 (ใบเสนอ = ยอดถือ · ร้านภาษีรวม/เพิ่ม)
2. `cabinSatang` = ยอดจ่ายเมื่อผู้ใหญ่ (ประเภทนับที่แรกที่มีราคา) เต็มเตียงหลัก · ไม่มีราคา ⇒ null · ประเภทไม่มีราคา ⇒ `pax: []` (ยังอยู่ในผัง)
3. **ความเป็นส่วนตัว (Q2)**: เคบินมีสองสถานะ FREE/UNAVAILABLE · FREE = มีเตียงหลัก ≥ 1 + ไม่มีเตียงหลักที่ร้านปิด + เตียงหลักทุกเตียง FREE · GET ของเคบินถือ/ขายได้ CABIN_TAKEN เหมือนเคบินปิด (a1b GET ถือแล้วได้ summary · สังเกต 6 ของผู้ตรวจ a1b) · รอบ OPEN/FULL นับ**เคบิน** · `options.left` = `vm.left` = จำนวนเคบิน FREE (นับจากผังได้เอง) · ไม่มีจำนวนเตียง/ผู้ถือ/เวลา
4. รอบ CLOSED ⇒ `freeCabins: 0` (ไม่บอกจำนวนของรอบที่ปิดขาย)
5. **reminderDays (Q9 ก)** อยู่ที่ `BookReservationVM` เท่านั้น ไม่ใส่ใน `BookSummaryVM` — ข้อความเตือนงวดของการจอง WEB ถึงลูกค้าได้ทางเดียวคือแชตที่ผูกกับการจอง (`notify.ts pickRecipient`: ทาง Party เฉพาะ COUNTER/POS) ซึ่งตอนเสนอราคายังไม่มีการจอง ⇒ ตอนนั้น "ส่งถึงจริง" ไม่ได้เสมอ · หน้าการจอง: `[]` เว้นแต่ (เปิด `trips.msg.enabled.paymentDue` ชั้นสินค้า) + (ผูกแชต ChatLinkCode TRIP_BOOKING ใช้แล้ว) + (มีงวดค้างที่ยังไม่ครบ) ⇒ T16 เรียงมาก → น้อย · หมายเหตุ: วันนี้ระบบยังไม่มีทางสร้างรหัสผูก TRIP_BOOKING ⇒ ลูกค้าเว็บได้ `[]` เสมอจนมีทางผูก
6. `dues[].state` = สถานะงวดดิบ (OPEN PARTLY_PAID PAID OVERDUE WAIVED) · `dueLocal` = วันตามเวลาร้านของ `dueAt` (มัดจำ = วันจอง)
7. เคบินของหน้าการจอง = hold ล่าสุด (กติกาเดียวกับ m-3) · การจองที่ไม่มี hold ⇒ `[]`

## ข้อสอบ `scripts/qc-trips-l1.5a2.mts` (44 ข้อ)
PC ตัวควบคุม 2 · M ผัง/ราคา 11 · T ref 3 · S ความเป็นส่วนตัว 5 · H m-1 ถัง 6 · R m-3 + ลิงก์ถือใหม่ที่เคบินไม่ว่าง 3 · V หน้าการจอง 3 · N ทัวร์ 2 · Q SQL คงที่ 2 · X ไม่พบ 2 · D id ภายใน 2 · I 1 · Z 2

## ผลตรวจ (รันจริง · โค้ด src/scripts ที่ d1509027d)
- l1.5a2 44/44 · l1.5a1b 70/70 · l1.5a1a 68/68 · w1.4 89/89 · w1.3 120/120 · w1.2 99/99 · w1.2b 72/72 · l1.4a3 66/66 · SKIP 0 ทุกชุด · fitness ผ่าน
- typecheck เต็ม: exit 0 (0 error · บน bbec09afa · src/scripts เท่ากับ d1509027d) · tsconfig ไม่ครอบไฟล์ .mts ⇒ ชุดตรวจไม่ถูก typecheck

| ตัวกลายพันธุ์ (ใส่ → รันชุด a2 → git checkout คืน) | แดง |
|---|---|
| MU1 cabinSatang ไม่รวมค่าเก็บแทน | M-4 M-5 M-7 M-10 |
| MU2a สถานะรอบจาก publicLeft (เตียง) | S-3 |
| MU2b เคบินที่ร้านปิดบางเตียงแสดง FREE | S-1 S-3 |
| MU3 ไม่ตรวจถือ/ขายก่อนถัง | S-2 H-1 H-2 H-5 H-6 R-3 (+ M-5 แดงจากเหตุอื่น ดูล่าง) |
| MU4 ref ไม่ผูกรอบ | 18 ข้อ รวม PC-1 M-2 T-2 (M-5 ในรอบนี้อาจเป็นเหตุเดียวกับล่าง) |
| MU5 ลิงก์ถือใหม่ใช้ทุก hold | R-1 |
| MU6 ไม่ยกเว้นตะกร้าของ nonce เดิม | H-4 |

- MU1–MU5 รันก่อน d1509027d · MU6 รันหลัง
- M-5 แดงใน MU3 ไม่ใช่เพราะตัวกลายพันธุ์: เจอบั๊กจริงที่ลำดับเคบินในสรุปขึ้นกับ ref (สุ่มตามกุญแจ) ⇒ แก้ที่ d1509027d

## สิ่งที่ b1 ต้องได้จากชั้นนี้
- **หน้าเลือกรอบ/ผัง**: `loadBookLiveaboardVM({shop, productSlug, query:{m, d, t, lang}, acceptLanguage, clientKey})` ⇒ `{ok, vm}` · `vm.departures[]` {token (= `t`), date, endDate, timeText, optionName, state OPEN|FULL|CLOSED, freeCabins} (การ์ด "ว่าง n เคบิน") · ไม่มี `d` ⇒ `slot` null + ผังว่าง
- **ผัง**: `vm.cabins[]` {ref, code, deck, type (ลำดับใน cabinTypes), typeName, nMain (คนที่ต้องครบ), state FREE|UNAVAILABLE, cabinSatang|null} · `vm.cabinTypes[]` {name, free, pax[{code, label, ageMin, ageMax, seat, unitSatang}]} · `seat:false` = ทารก "ไม่นับเตียง" · `pax: []` = ยังไม่มีราคา (อย่าให้เลือก)
- **เลือกแล้ว**: `quoteBookSelection({…, kind:"liveaboard", query:{d, t, c, n.*}})` ⇒ `options` (ผังเดียวกับ VM) + `summary` {totalSatang, lines, cabins, schedule[{kind DEPOSIT|BALANCE, amountSatang, dueLocal|null = จ่ายวันนี้}], cancelRows} + nonce · จอห้ามคิดเลขเอง
- `options.pax` = ประเภทของเคบินแรกใน `c` (ไม่มี c ⇒ ประเภทแรกที่มีห้องว่าง)
- **เคบินไม่ว่าง**: GET และถือได้ `CABIN_TAKEN` รูปเดียว รวมถึงลิงก์ถือใหม่ที่ห้องหลุดไปแล้ว — ผลนี้**ไม่มี `options`** ⇒ จอต้องวาดผังจาก `loadBookLiveaboardVM` เอง · ไม่กินถังอัตราถือ
- **หน้าการจอง (b2)**: `vm.cabins` `vm.dues` `vm.reminderDays` มีเฉพาะการจองเรือ

## หนี้ / ส่งต่อ
- ทางสร้างรหัสผูกแชต TRIP_BOOKING ยังไม่มี (notify อ่านอย่างเดียว) ⇒ `reminderDays` ของลูกค้าเว็บว่างเสมอ — ถ้าจะให้ภาพ "เตือน 7 และ 1 วัน" ขึ้นจริงต้องมีใบเพิ่ม
- `lineOfHeld` ยังเรียก `loadBookCabins` ทุกครั้งของหน้ายืนยัน/ยืนยัน (หนี้ a1b เดิม)
- สังเกต 7 ของผู้ตรวจ a1b (ก่อนตัวกวาดวิ่ง เตียงของ hold ที่หมดเวลาแล้วยัง HELD ⇒ ลิงก์ถือใหม่ได้ CABIN_TAKEN กับเคบินของตัวเอง) คงเดิม — ชั้นบริการ
- จอ b1: ข้อความ/รายละเอียดเคบิน/รูป (มติ 03ก ข้อ 4 → L1.6) · เฟรมฝังของ `/l/` (หนี้ a1b)
