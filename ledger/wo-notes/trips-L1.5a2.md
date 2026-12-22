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
2. `cabinSatang` = ยอดจ่ายเมื่อผู้ใหญ่ (r1: `ADULT` ก่อน แล้วค่อยถอยไปประเภทนับที่แรกที่มีราคา) เต็มเตียงหลัก · ไม่มีราคา ⇒ null · ประเภทไม่มีราคา ⇒ `pax: []` (ยังอยู่ในผัง)
3. **ความเป็นส่วนตัว (Q2)**: เคบินมีสองสถานะ FREE/UNAVAILABLE · FREE = มีเตียงหลัก ≥ 1 + ไม่มีเตียงหลักที่ร้านปิด + เตียงหลักทุกเตียง FREE · GET ของเคบินถือ/ขายได้ CABIN_TAKEN เหมือนเคบินปิด (a1b GET ถือแล้วได้ summary · สังเกต 6 ของผู้ตรวจ a1b) · รอบ OPEN/FULL นับ**เคบิน** · `options.left` = `vm.left` = จำนวนเคบิน FREE (นับจากผังได้เอง) · ไม่มีจำนวนเตียง/ผู้ถือ/เวลา
4. รอบ CLOSED ⇒ `freeCabins: 0` (ไม่บอกจำนวนของรอบที่ปิดขาย)
5. **reminderDays (Q9 ก)** อยู่ที่ `BookReservationVM` เท่านั้น ไม่ใส่ใน `BookSummaryVM` — ข้อความเตือนงวดของการจอง WEB ถึงลูกค้าได้ทางเดียวคือแชตที่ผูกกับการจอง (`notify.ts pickRecipient`: ทาง Party เฉพาะ COUNTER/POS) ซึ่งตอนเสนอราคายังไม่มีการจอง ⇒ ตอนนั้น "ส่งถึงจริง" ไม่ได้เสมอ · หน้าการจอง: `[]` เว้นแต่ (เปิด `trips.msg.enabled.paymentDue` ชั้นสินค้า) + (ผูกแชต ChatLinkCode TRIP_BOOKING ใช้แล้ว) + (มีงวดค้างที่ยังไม่ครบ) ⇒ T16 เรียงมาก → น้อย · หมายเหตุ: วันนี้ระบบยังไม่มีทางสร้างรหัสผูก TRIP_BOOKING ⇒ ลูกค้าเว็บได้ `[]` เสมอจนมีทางผูก
6. `dues[].state` = สถานะงวดดิบ (OPEN PARTLY_PAID PAID OVERDUE WAIVED) · `dueLocal` = วันตามเวลาร้านของ `dueAt` (มัดจำ = วันจอง)
7. เคบินของหน้าการจอง = hold ล่าสุด (กติกาเดียวกับ m-3) · การจองที่ไม่มี hold ⇒ `[]`

## ข้อสอบ `scripts/qc-trips-l1.5a2.mts` (44 ข้อ)
PC ตัวควบคุม 2 · M ผัง/ราคา 11 · T ref 3 · S ความเป็นส่วนตัว 5 · H m-1 ถัง 6 · R m-3 + ลิงก์ถือใหม่ที่เคบินไม่ว่าง 3 · V หน้าการจอง 3 · N ทัวร์ 2 · Q SQL คงที่ 2 · X ไม่พบ 2 · D id ภายใน 2 · I 1 · Z 2

## ผลตรวจ (รันจริง · โค้ด src/scripts ที่ d1509027d)
- l1.5a2 44/44 · l1.5a1b 70/70 · l1.5a1a 68/68 · w1.4 89/89 · w1.3 120/120 · w1.2 99/99 · w1.2b 72/72 · l1.4a3 66/66 · SKIP 0 ทุกชุด · fitness ผ่าน
- typecheck เต็ม: exit 0 (0 error · บน bbec09afa · src/scripts เท่ากับ d1509027d) · `tsconfig.json` ครอบ `**/*.mts` ⇒ ชุดตรวจถูก typecheck แล้ว (แก้ r1 — บันทึกเดิมผิด)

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
- **ผัง**: `vm.cabins[]` {ref, code, deck, type (ลำดับใน cabinTypes), typeName, nMain (คนที่ต้องครบ), state FREE|UNAVAILABLE, cabinSatang|null} · `vm.cabinTypes[]` {name, free, **rates[{nMain, pax[{code, label, ageMin, ageMax, seat, unitSatang}]}]**} (r1: แทน `pax` เดิม · ดูหัวข้อ r1) · `seat:false` = ทารก "ไม่นับเตียง" · `pax: []` = ยังไม่มีราคา (อย่าให้เลือก)
- **เลือกแล้ว**: `quoteBookSelection({…, kind:"liveaboard", query:{d, t, c, n.*}})` ⇒ `options` (ผังเดียวกับ VM) + `summary` {totalSatang, lines, cabins, schedule[{kind DEPOSIT|BALANCE, amountSatang, dueLocal|null = จ่ายวันนี้}], cancelRows} + nonce · จอห้ามคิดเลขเอง
- `options.pax` = ราคาของเคบินแรกใน `c` (ประเภท + nMain ของห้องนั้น · ไม่มี c ⇒ ห้องว่างแรกในผัง)
- **เคบินไม่ว่าง**: GET และถือได้ `CABIN_TAKEN` รูปเดียว รวมถึงลิงก์ถือใหม่ที่ห้องหลุดไปแล้ว — ผลนี้**ไม่มี `options`** ⇒ จอต้องวาดผังจาก `loadBookLiveaboardVM` เอง · ไม่กินถังอัตราถือ
- **หน้าการจอง (b2)**: `vm.cabins` `vm.dues` `vm.reminderDays` มีเฉพาะการจองเรือ

## หนี้ / ส่งต่อ
- ทางสร้างรหัสผูกแชต TRIP_BOOKING ยังไม่มี (notify อ่านอย่างเดียว) ⇒ `reminderDays` ของลูกค้าเว็บว่างเสมอ — ถ้าจะให้ภาพ "เตือน 7 และ 1 วัน" ขึ้นจริงต้องมีใบเพิ่ม
- `lineOfHeld` ยังเรียก `loadBookCabins` ทุกครั้งของหน้ายืนยัน/ยืนยัน (หนี้ a1b เดิม)
- สังเกต 7 ของผู้ตรวจ a1b (ก่อนตัวกวาดวิ่ง เตียงของ hold ที่หมดเวลาแล้วยัง HELD ⇒ ลิงก์ถือใหม่ได้ CABIN_TAKEN กับเคบินของตัวเอง) คงเดิม — ชั้นบริการ
- จอ b1: ข้อความ/รายละเอียดเคบิน/รูป (มติ 03ก ข้อ 4 → L1.6) · เฟรมฝังของ `/l/` (หนี้ a1b)

---
## รอบแก้เดียว r1 (ผู้ตรวจโค้ดอิสระ `/root/trips-runs/reviews-L1.5a2-code.md` + มติผู้คุม 22 ธ.ค.)
| ข้อ | ทำ (`trips-book.ts` ถ้าไม่ระบุ) |
|---|---|
| M-1 | `laMapOf`: คิดที่จำนวนคน = เตียงหลัก ต่อขนาดเคบินที่มีจริงในประเภท · `unitSatang` = ราคาต่อหน่วยของบรรทัด SEAT ที่จ่ายจริง (ข้ามบรรทัดฟรี) · ทารก = พ่วงห้องที่ผู้ใหญ่เต็มเตียง · `BookCabinTypeVM.rates[]` แทน `pax` (`trips-book-core.ts`) |
| m-1 | `laMapOf` (รอบขายไม่ได้ ⇒ ไม่มี FREE · left/free 0) · `laQuoteOf` มี `c` ⇒ `blockCode` · `slot.state` ใน VM และ `options.slot` (`laSlotState`) |
| m-2 | `startBookHold`: ได้ CABIN_TAKEN + ตะกร้าแรกเป็น null ⇒ อ่านตะกร้าซ้ำหนึ่งครั้ง พบ ⇒ ตรวจเคบินใหม่ด้วย `mine` |
| m-3 | `chooseSlot` ใช้ `freeCabins ?? publicLeft` · `loadBookDay({freeCabins:true})` เฉพาะ GET ทางเรือ · SQL นับเคบินว่างแยกเป็น `freeCabinsOf` ตัวเดียว (`public-booking.ts`) |
| m-4 | `laCabinsOf`: `!laFree` ⇒ CABIN_TAKEN |
| m-5 | ผู้ใหญ่ (`code === "ADULT"`) ก่อนเสมอ |

**ตัดสินเอง (r1)**
- **ร้านภาษีเพิ่ม**: ดูหัวข้อ r1b (มติ X12 ชนะ — ราคาต่อคนรวม VAT)
- **หารไม่ลงตัวไม่เกิดบนทางเรือ**: ยอดบรรทัด = ราคาต่อหน่วย × จำนวนเสมอ (ส่วนลดระดับบรรทัดมาจากโค้ด/แต้ม/ลิงก์/แก้มือ ซึ่งทางเรือสาธารณะไม่ส่ง) ⇒ ไม่เพิ่มฟิลด์ "ยอดรวม + จำนวน" · มีด่านกัน: ถ้าไม่เท่ากัน แถวนั้นไม่แสดง ไม่ปัดเอง
- **เตียงไม่เท่ากันในประเภทเดียว**: `rates[]` หนึ่งแถวต่อ `nMain` จับคู่ด้วย `cabin.type` + `cabin.nMain` · ไม่แยกเป็นคนละ `cabinTypes` เพราะกติกา "ประเภทเดียวต่อคำขอ" ยังดูที่ `type`
- SQL: VM 47 → **48** · quote ทางเรือ 37 → **38** (+1 = นับเคบินว่างของวัน) ยังคงที่เมื่อเคบิน/ประเภท/รอบเพิ่ม (Q-1 Q-2) · ทัวร์ 52/86 เท่าเดิม

**ข้อสอบเพิ่ม G-1…G-6** (ชุดเป็น 50 ข้อ) — รันบน `src` ของ 3927b189c: **แดงทั้ง 6** (G-1 ราคาไม่ลดตามกฎ · G-2 รอบปิดได้ 10 ห้องว่าง · G-3 CABIN_TAKEN · G-4 ปิด ≠ ถือ · G-5 พ่วงได้ + ราคาเด็ก · G-6 แดงที่ราคาต่อคนร้านภาษีเพิ่มเท่านั้น ส่วนงวด/เที่ยงคืนถูกอยู่แล้วตามผู้ตรวจ) · M-3 M-7 M-9 M-10 แดงด้วยเพราะสัญญา VM เปลี่ยน · G-2 ครอบ stop-sell ช่องทาง WEB ด้วย

**ผลตรวจ r1 (รันจริง · src/scripts ที่ 3d05dc6bd)**: l1.5a2 50/50 · l1.5a1b 70/70 · l1.5a1a 68/68 · w1.4 89/89 · w1.3 120/120 · w1.2 99/99 · w1.2b 72/72 · l1.4a3 66/66 · w1.1 82/84 (S-5 XR-15 แดงเท่าฐาน ไม่มีเพิ่ม) · fitness 73/73 · typecheck เต็ม exit 0

**r1b (มติผู้คุม 22 ธ.ค.: X12 ชนะ)** — ทุกยอดที่ลูกค้าเห็นรวม VAT
- `rates[].pax[].unitSatang` ร้านภาษีเพิ่ม = ราคาต่อหน่วยของบรรทัดเต็มเตียง (หลังกฎ) ส่งให้แกนราคาคิดใบเสนอหนึ่งคนที่ราคานั้น แล้วอ่านด้วย `unitShown` ตัวเดียวกับหน้าทัวร์ (`shownOf` ใน `laMapOf`) — ไม่มีสูตร VAT/การปัดใหม่ ไม่มี SQL เพิ่ม · ร้านภาษีรวม/ไม่จดไม่เปลี่ยน
- คิดเฉพาะที่นั่งคนเดียว ไม่พ่วงรายการบังคับ (หน้าทัวร์คิดทั้งใบ แล้วแบ่ง VAT ลงบรรทัด ⇒ เศษอาจต่างกัน 1 สตางค์ได้เมื่อมีค่าบังคับที่คิด VAT)
- ถอด `vatNote` ออกจาก `rates` (ราคารวม VAT เสมอ ไม่มีอะไรให้จอกำกับ) · ข้อความ "รวม VAT แล้ว" ใช้ `summary.vatNote` ตามหน้าทัวร์
- ตัวอย่างร้านภาษีเพิ่ม: ปกติ 3,290,000 → 3,520,300 · ลดกลุ่ม 10% 2,961,000 → 3,168,270 · ลด 20% ห้อง 3 เตียง 2,632,000 → 2,816,240 · ราคาฤดู 3,333,333 → 3,566,666
- `summary.lines` ไม่แตะ: ทางเรือกับทัวร์ใช้ `summaryOf` → `lineVMs` ตัวเดียวกัน ⇒ บรรทัดที่นั่งเป็นยอดก่อน VAT + บรรทัด VAT แยก + ยอดรวมหลัง VAT เหมือนกัน
- ชุดเป็น 52 ข้อ (G-6 แยกเป็น G-6 ราคา · G-7 งวด · G-8 ข้ามเที่ยงคืน)
- ผลรันจริงที่ 177e79cc0: l1.5a2 52/52 · w1.1 82/84 (S-5 XR-15 เท่าฐาน) · w1.2 99/99 · l1.5a1b 70/70 · fitness 73/73 · typecheck เต็ม exit 0

## สิ่งที่ b1/b2 ต้องรู้
- b1: **ห้ามบวก `cabinSatang` หลายห้องเอง** (ค่าต่อการจอง/กฎกลุ่มทำให้ผลรวมไม่เท่าใบเสนอ · G-6) — ยอดหลายห้องมาจาก `quoteBookSelection` เท่านั้น
- b1: `rates[].pax[].unitSatang` = ราคาเมื่อจอง**ห้องเดียว**เต็มเตียง · เลือกหลายห้องแล้วกฎกลุ่มอาจลดเพิ่ม ⇒ หลังเลือกให้แสดงราคาต่อคนจาก `summary.lines`
- b1: `unitSatang` รวม VAT เสมอ (X12) · **ห้ามคูณ `unitSatang` × คน เพื่อให้ได้ยอด** — การปัด VAT ต่อคนกับต่อใบต่างกันได้ (3,566,666 × 2 = 7,133,332 แต่ VAT ทั้งบรรทัดได้ 7,133,333)
- b1: ร้านภาษีเพิ่ม ราคาต่อคนในผัง (รวม VAT) จะไม่เท่าราคาต่อหน่วยใน `summary.lines` (ก่อน VAT + บรรทัด VAT แยก) — เหมือนหน้าทัวร์
- b1: ใช้ `vm.slot.state` ตัดสินว่ารอบที่เลือกปิด/เต็ม ไม่ใช่หาในรายการรอบ · quote ที่มี `c` บนรอบปิดได้ `SLOT_CLOSED`/`CUTOFF_PASSED` และไม่มี `options`
- b2: ข้ามเที่ยงคืนเข้าวันครบ ⇒ `PRICE_CHANGED` ที่ยอดเดิม = ยอดใหม่ — ต้องมีข้อความเฉพาะ "กำหนดจ่ายเปลี่ยน"
- m-6 `reminderDays` สัญญาเกินได้เมื่อแชตที่ผูกเป็นคนละ Party กับผู้จอง (`notify.ts:96–109`) — หนี้ของใบที่เปิดทางผูกแชต
- m-7 `berthAvailability.sellable` (`berth-map.ts:337`) ไม่มีผู้ใช้ และจะรั่ว Q2 ถ้าต่อ route ให้ PUBLIC/AGENT — ห้ามต่อ route โดยไม่ตัดฟิลด์นี้
- มติผู้คุม: รับการเบี่ยงจากใบ §2.6 เรื่อง `reminderDays` ไม่อยู่ใน `BookSummaryVM` (ถูกตาม Q9 ก)
