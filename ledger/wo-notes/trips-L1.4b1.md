# wo-notes · TRIPS L1.4 รอบ b1 — จอผังเตียงของรอบ ฝั่งร้าน (B1 B2 B3)

> 19 ธ.ค. 2569 · ผู้สร้างจอ · กิ่ง `wip/trips-l1.4b1` จาก `session/trips` @ee9a85184 · ใบ `ledger/trips-briefs/L1.4-current.md` §6.1 §6.2 §5.7 §4.7–4.8 · ภาพ `ledger/design-trips/08b-*`

## สิ่งที่ทำ
1. **ขั้น 0 ภาพ 08b (commit แยก)** — `08b-berth-sales.md` แถว B4 กรณี ④ · ข้อ 8 · Q7 แก้ตาม OC-1 ("ไม่ระบุ" ⇒ ต้องพนักงานยืนยันเฉพาะเมื่อเคบินมีผู้เข้าพักแล้ว · เคบินว่างถือได้ทันที) · `08b-berth-sales-share.html` ฉาก ④ แยกเป็น ④ก/④ข · ลบ "โควตาเอเจนซี่" จากคำอธิบายสัญลักษณ์ใน map/book/share · B5 ขีดฆ่าใน md + หัว states · G11 ปิด · **PNG ทั้งชุดยังเป็นของเก่า** (ไม่ได้ถ่ายใหม่)
2. **หน้า** `src/app/app/u/[unitSlug]/trips/departures/[departureId]/berths/page.tsx` — URL `/app/u/<หน่วย>/trips/departures/<รอบ>/berths`
   - เหตุผลที่วางตรงนี้: หน้ารอบ L1.3 b เป็นแผงใน `departures/page.tsx` (`?dep=`) และหน้าย่อยของรอบมีอยู่แล้วที่ `departures/[departureId]/{ops,manifest,costs,close}` ⇒ ผังเตียงเป็นหน้าย่อยตัวที่ห้าของรอบ · ปุ่ม "เปิดผังเตียง" ในแผงรอบ = B7 (b2) ยังไม่ทำ — รอบ b1 เข้าได้ด้วย URL ตรง
3. **server action ของหน้า** `…/berths/actions.ts` (ไฟล์ใหม่ใต้ src/app — แตะ `src/lib/modules/**` ไม่ได้):
   `loadBerthsAction` · `quoteCabinsAction` · `holdCabinsAction` · `bookCabinsNowAction` · `extendBerthHoldAction` · `releaseBerthHoldAction` · `prepareConfirmAction` · `confirmBerthHoldsAction`
   - ห่อ action/บริการเดิมทั้งหมด (`loadBerthMapAction` · `previewCabinPricesAction` · `getDeparture` · `quoteTrips` · `holdTripsAction` · `confirmTripsAction` · `bookTripsNowAction` · `extendHoldAction` · `releaseHoldAction`) — ไม่มีบริการใหม่
   - ร้าน/หน่วย/ผู้กระทำจาก `requireUnit` · ตรวจสิทธิ์ก่อนเรียกบริการ · client ส่งแค่ id เคบิน + จำนวนคน + id เตียงเสริม — บรรทัดขาย (productId · optionId · slotId) ประกอบที่เซิร์ฟเวอร์จากผังที่บริการอ่าน · hold ต้องอยู่บนผังของรอบนี้ก่อนต่ออายุ/ปล่อย/ยืนยัน
   - ตัดข้อมูลก่อนส่งเข้า client: ไม่ส่ง `heldBy.userId` · เลขจอง/`bookingId` ใช้ค่าที่บริการตั้ง null ตามสิทธิ์ · `shareSex` ส่งเฉพาะเมื่อบริการใส่มา (`trips.passenger.view`) · `details` ของผลผิดส่งเฉพาะ `previous` `quote` (ยอด) `status` `split`
   - วันเวลาจัดตามโซนของร้านที่เซิร์ฟเวอร์ (`Intl.DateTimeFormat` ใน action) ⇒ client ได้ `{ymd, hm}` แล้วใช้ชื่อวัน/เดือนจาก messages (`useDepDates`)
4. **คอมโพเนนต์** `src/components/trips/berths/` — `BerthMapScreen.tsx` (B1 + แผงข้าง) · `BerthBook.tsx` (B2 + กล่องจองเลย) · `BerthHold.tsx` (B3 + กล่องปล่อย/ยืนยัน) · `berth-ui.ts` (เงิน · ข้อความผิด · `guarded()` · คีย์กันซ้ำ · นาฬิกาหลัง mount) · `berth-types.ts`
   - ทุกจุดเรียก action ผ่าน `guarded()` ⇒ ไม่ได้คำตอบ = ป้าย "ไม่ทราบผล — ดูผังก่อนทำซ้ำ" + โหลดผังใหม่ · คีย์กันซ้ำของ ถือ/จองเลย/ยืนยัน คงเดิมเมื่อคำขอเดิม (ลองซ้ำ) เปลี่ยนเมื่อคำขอเปลี่ยน
   - ไม่มี Intl/Date/toLocale* ใน client · เวลาเหลือนับหลัง mount (ชดเชยเวลาเครื่องด้วยเวลาเซิร์ฟเวอร์ตอนโหลด)
   - มือถือ ≤ 640: เลือกได้ทีละห้อง · ไม่มีเตียงเสริม/จองเลย/ปุ่มยืนยัน · ต่ออายุ/ปล่อยได้
5. **ข้อความ** `lvb.berth.*` 222 บรรทัดต่อภาษา (th/en ครบคู่) ใน `src/messages/{th,en}/trips.json` (แทรกเป็นบล็อกเดียว ไม่จัดรูปไฟล์ใหม่)
6. **ชุดตรวจ** `scripts/qc-trips-l1.4b1.mts` — N-1…N-6 (ไม่ใช้เบราว์เซอร์) · F-1 ฟิกซ์เจอร์ผ่านบริการจริง · B-1…B-6 (ต้อง `--base`) · E-1

## ข้อที่ตัดสินเอง
- **ด่านปุ่มถือ = `trips.seat.sell` และ `trips.booking.create`**: ธง `can.hold` ของตัวอ่าน = seat.sell แต่ทางถือเหมาเคบินคือ `holdTrips` (ตะกร้า) ซึ่ง action เดิมต้องการ booking.create ⇒ จอแสดงกล่องจองเมื่อมีทั้งสอง (`can.hold && can.confirm`) · action ของหน้าตรวจทั้งสอง · ต่ออายุ/ปล่อย = seat.sell (ตาม action เดิม)
- **บรรทัดขาย**: หนึ่งบรรทัดต่อประเภทเคบิน (บริการห้ามหลายประเภทในบรรทัดเดียว) · ห้องประเภทเดียวกันหลายห้อง = บรรทัดเดียว คนรวมกัน ⇒ ได้หนึ่ง hold ครอบหลายห้อง
- **ยืนยันจาก hold (B3)**: ยืนยันทั้งตะกร้า (ทุก hold ที่ยัง ACTIVE และไม่มีการจองใน basket เดียวกันบนผังนี้) · บรรทัดประกอบใหม่จากผัง (เตียงของ hold → เคบิน) + คนจาก `quoted.pax` (audit ตอนถือ) · ขั้นแรก `prepareConfirmAction` ขอราคาปัจจุบัน (quoteTrips) แล้วเทียบยอดตอนถือ ⇒ ต่าง = แผงยอดเดิม/ใหม่ (B3 #5) · ยืนยันแล้วยังเจอ `PRICE_CHANGED` ⇒ ใช้ `details.quote` + `details.previous` แสดงยอดเดิม/ใหม่ ปุ่ม "ยืนยันด้วยราคาใหม่" · `CABIN_CHANGED` ⇒ "ระบบยังไม่ได้จองอะไร" + เสนอราคาใหม่
- **ชื่อผู้จอง**: ภาพ book #4 ไม่มีช่องผู้จอง แต่ `confirmTrips`/`bookTripsNow` บังคับ `booker.name` ⇒ เพิ่มช่องชื่อ (บังคับ) + เบอร์ (ไม่บังคับ) ในกล่องยืนยันและกล่องจองเลย
- **"จองและรับเงินเลย"** = `bookTripsNow` `PAY_NOW` · หลังสำเร็จแสดงเลขจอง + ลิงก์ `/trips/bookings?b=<id>` (ไม่มีหน้ารับเงินใหม่)
- **ราคา/คนบนการ์ดเคบิน** = ค่าต่ำสุดของประเภทคนที่นับที่ (`previewCabinPrices`) · ไม่มีราคา ⇒ "ไม่มีราคา" สีแดง · ไม่มีสิทธิ์อ่านราคา ⇒ ไม่แสดงราคา
- **ยอดต่อบรรทัดในกล่องจอง** = ผลรวม `items[].amount` ของบรรทัดใบเสนอ (แสดงในรายละเอียดพับได้) · ยอดรวมหลัก = `totals.payable`
- **ป้ายแชร์ (a2) อ่านอย่างเดียว**: ตาม `sale.berths.state` + `share` · เพศรายเตียงแสดงเฉพาะในแผงเคบิน (ไม่บนผัง · Q6) และเฉพาะเมื่อบริการส่ง `shareSex`
- **ปล่อยห้อง**: ซ่อนปุ่มสำหรับ hold ที่ผูกการจองแล้ว (ปล่อยของการจองควรไปทางยกเลิก/คืน) · เหตุปล่อย = ข้อความคงที่ "ปล่อยจากผังเตียงหน้าร้าน"
- **เคบินที่ไม่ว่างและไม่มี hold** (ขายแล้ว/ปิด/บางส่วน) ⇒ แผงข้อมูลอ่านอย่างเดียว (เตียง · สถานะ · เลขจองตามสิทธิ์)

## ช่องว่างของบริการ (ไม่ได้เปิดรอบบริการ · ทำเท่าที่มี)
- **G-b1-1 `optionId` ไม่อยู่ใน `loadBerthMapVM.header`** — action ของหน้าอ่านจาก `getDeparture` (ต้องมีสิทธิ์ `trips.departure.view|edit|status`) · ผู้ขายที่มีแค่ `trips.seat.sell` อ่านไม่ได้ ⇒ บรรทัดไม่มี optionId (บริการอาจปฏิเสธถ้าสินค้าต้องมีตัวเลือก) — เสนอเพิ่ม `header.optionId` ในคำสั่ง 1 เดิม
- **G-b1-2 ไม่มี server action ของ `quoteTrips` (ตะกร้า) ในโมดูล** — มีแค่ `quoteTripLineAction` ⇒ หน้าเรียก `quoteTrips` จาก facade เองหลังตรวจสิทธิ์
- **G-b1-3 `extraBerthPaxTypeId` ไม่อยู่ในตัวอ่าน hold** — ยืนยัน hold ที่มีเตียงเสริมหลังโหลดผังใหม่ต้องให้พนักงานเลือก "คนที่นอนเตียงเสริม" อีกครั้งในกล่องยืนยัน
- **G-b1-4 ธง `can.hold` (seat.sell) ไม่ตรงด่านของ `holdTrips` (booking.create)** — ดูข้อตัดสินด้านบน
- **G-b1-5 `quoted.payableSatang` เป็นสตางค์** — สกุลไม่ใช่ THB อาจไม่ตรงหน่วยย่อยของใบเสนอ (ยอดเดิม/ใหม่) · ฟิกซ์เจอร์เป็น THB
- ชื่อกฎใน `groupRulesLost` ไม่มี (ใบ §5.7 รับแล้ว) ⇒ ใช้ชื่อตามชนิด

## สิ่งที่ยังไม่แน่ใจ
- `tripsPageGate(page: "departures")` ของผู้ที่มีแค่ `trips.seat.sell` (ไม่มี departure.view) — ถ้าด่านหน้าไม่ให้ผ่าน ผู้ขายล้วนจะเข้าหน้านี้ไม่ได้ (ฟิกซ์เจอร์ให้ผู้ขายมี departure.view ด้วย)
- ยืนยันทั้งตะกร้า: ถ้าตะกร้ามี hold ของรอบอื่น (จอนี้สร้างตะกร้ารอบเดียวเสมอ แต่ตะกร้าจากทางอื่นอาจมี) จอจะส่ง holdIds เฉพาะของรอบนี้ — บริการอาจยอมให้ยืนยันบางส่วนของตะกร้า (ไม่ได้ทดสอบ)
- `bookTripsNow` `PAY_NOW` ที่หน้าร้านได้สถานะใด (ขาย/รอชำระ) ขึ้นกับบริการ — จอแสดงตามผังที่โหลดใหม่
- PNG ภาพ 08b ยังเป็นของเก่า (ฉาก share ④ และคำอธิบายสัญลักษณ์ใน PNG ยังมีโควตา)
