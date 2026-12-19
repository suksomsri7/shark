# 08b · ผังเตียงของรอบ — ขายเหมาเคบิน/แยกเตียง (L1.4 รอบ b) — ภาพร่างฉาก B1–B7 + B4c

> 11 ธ.ค. 2569 · ผู้วาดภาพร่าง · กิ่ง `wip/trips-post-batch-11` · ยึดใบ `ledger/trips-briefs/L1.4-current.md` §3.11 · §4 · §6.1 · §6.2 + มติผู้คุมรอบ 1–6 · ตัวอ่านจริง `src/lib/modules/trips/liveaboard/berth-map.ts` (`loadBerthMapVM`) · เหตุจริง `capacity.ts` `REASON_TH` · `pricing.ts` `BERTH_TH` `SplitImpacts` · `berths.ts` `BERTH_LINE_TH`
> ไฟล์: `08b-berth-sales-map.html` (B1 B3 B7) · `08b-berth-sales-book.html` (B2 B3) · `08b-berth-sales-share.html` (B1 แชร์ · B4 · B4c) · `08b-berth-sales-states.html` (B5 B6 · ผู้ไม่มีสิทธิ์) · `08b-berth-sales-en.html` (อังกฤษ) — CSS ฝังในไฟล์ · ไม่มี JS · ไม่โหลดอะไรจากภายนอก · PNG เต็มหน้า `…-360.png` `…-1024.png` `…-1440.png`
> ชื่อชุด: `08b` = ต่อจากภาพต้นแบบ 08 (ผังเรือฝั่งร้าน) · CSS + ไอคอนยกจาก `09c-departure-panel.html` ตรงตัว + ส่วนเพิ่มท้ายไฟล์ ("08b · ส่วนเพิ่ม") ไม่มีสีใหม่ · ภาษาภาพผัง (ตัวเรือ/หัวเรือ/โซน) จาก 08/09b
> ⚠ เป็นภาพร่าง ไม่ใช่โค้ด · ที่ใดภาพขัดกับบริการ ให้ยึดบริการแล้วแจ้งผู้คุม · ตัวสร้าง HTML (python) + ตัวถ่ายภาพอยู่นอกทรี ไม่ commit
> ถ่ายภาพ: ไม่พบโมดูล `playwright` ในเครื่อง (`require('playwright')` ล้มทั้งในทรีและ global) ⇒ ใช้ `puppeteer-core` (ตัวเดียวกับ `render.mjs` ของโฟลเดอร์นี้) ขับ Chromium ของ playwright ที่ติดตั้งไว้ `~/.cache/ms-playwright/chromium-1140` · ทุกภาพตรวจ `scrollWidth = viewport` และไม่มีกล่องเลยขอบจอ

## 1. ตัวเลขตัวอย่าง (ตรงกันทุกฉาก)
- ร้าน อันดามันไดฟ์ · ดู ณ ศ. 11 ธ.ค. 2569 14:20 (โซนเวลาร้าน กรุงเทพฯ)
- **สิมิลัน 4 วัน 3 คืน** · MV อันดามัน เอ็กซ์พลอเรอร์ ผังเวอร์ชัน 2 (10 เคบิน 20 เตียง ตาม 08/09c) · รอบ พฤ. 14 ม.ค. 2570 08:00 – อา. 17 ม.ค. 16:00 (รอบที่ 3 ของกฎซ้ำพฤหัสใน 09c)
- ราคา/คน (ราคาฐานของ 09c): MST ฿38,900 · DLX นักดำน้ำ ฿32,900 / ไม่ดำน้ำ ฿28,900 · STD ฿27,900 / ฿23,900 · ค่าอุทยาน ฿1,800/คน · **ค่าบังคับต่อการจอง "รถรับส่งสนามบิน" ฿1,200 (ฟิกซ์เจอร์ของภาพนี้ — ใช้แสดงค่าที่คิดซ้ำ)** · กฎกลุ่ม 4 คนขึ้นไป ลด 5% · โค้ด SIMILAN10 (สมมติ)
- เวลาถือ (ค่าเริ่ม LA `defs/trips.ts:497` `:507`): รอชำระ 30 นาที (`trips.sell.holdMinutes`) · ถือให้ลูกค้าหลายวัน 48 ชม. (`trips.sell.shopConfirmHours`)
- สถานะผัง (B1): M1 ขาย (LB-7001-0012) · M2 ว่าง · D1 ถือหลายวันโดย "กานต์" ถึง ส. 12 ธ.ค. 14:05 ยอดตอนถือ ฿70,600 · D2 ขาย (LB-7001-0015) · D3 รอชำระโดย "นภา" ถึง 14:48 · D4 ว่าง · S1 ขาย 1 ว่าง 1 · S2 ว่าง · S3 เตียง 2 ปิด (ตรึง) · S4 ว่าง ⇒ ขาย 5 · ถือ 4 · ว่าง 10 · ปิด 1 · เหมาได้ 4 (M2 D4 S2 S4) ตรง `saleOf` (`berth-map.ts:117–:124`)
- เรือใหญ่: MV ซิมิลัน แกรนด์ v1 (09c) 30 เคบิน 62 เตียง · ศ. 15 ม.ค. 2570 อันดามันเหนือ 6 วัน 5 คืน · ขาย 17 ถือ 6 ว่าง 37 ปิด 2 (เตียงเสริม T1 T2) เหมาได้ 18 · ทริปเปิลไม่มีราคา (ตาม 09c)
- ยอดเงิน: D4 นักดำน้ำ 2 = 2×32,900 + 2×1,800 + 1,200 = **฿70,600** · M2+D4 (นักดำน้ำ 2 / นักดำน้ำ 1 + ไม่ดำน้ำ 1) = ฿82,600 + ฿66,600 = **฿149,200** · ส่วนลดกลุ่มที่หาย ≈ 5% × 139,600 = **฿6,980 (ประมาณ)** · ราคาเปลี่ยน ฿70,600 → ฿73,000 (DLX ขึ้นเป็น ฿34,100)

## 2. ฉาก → ไฟล์ → องค์ประกอบ → ที่มาข้อมูล
| ฉาก | ไฟล์ · ลำดับ | องค์ประกอบ | ที่มาข้อมูล (ฟังก์ชัน/ฟิลด์) | 360 |
|---|---|---|---|---|
| B1 | map #1 | หัว (ชื่อสินค้า · วัน/เวลา · เรือ+ผังเวอร์ชัน · โซนเวลา) · ป้าย "ขายได้ที่หน้าร้าน" · KPI 5 ช่อง · ดาดฟ้า→เคบิน→เตียง (ทึบ=ขาย · ประ=ถือ · ลายเฉียง=ปิด · จุด=เสริม) · ป้ายเคบิน ว่าง/ราคา/เหมาได้ · "ถือให้ลูกค้า · ชื่อ · ถึง…" · "รอชำระ · ชื่อ · ถึง…" · "ขายแล้ว · เลขจอง" · "มีเตียงปิด (ตรึงจากผังเดิม)" · คำอธิบายสัญลักษณ์ | `header {productTitle localDate startsAt endsAt vesselName version tz}` · `summary {sold held free blocked freeCabins}` · `decks[] {name cabins[]}` · `cabins[] {code cabinTypeName bedType sale{canWhole reason blockedBy}}` · `berths[] {code bedKind status blockedReason}` · `hold {purpose expiresAt heldBy.displayName}` · `booking.code` (เฉพาะ `canViewBookings`) · ราคา/คน `previewCabinPrices.rows[].cells[].unitMinor` · "ห้องที่ถือ n" นับฝั่งจอจาก `hold.holdId` ไม่ซ้ำ | รายการต่อดาดฟ้า + แผงถือ |
| B3 | map #1 แผงขวา | เวลาเหลือ (นับจาก `expiresAt`) · หมดเมื่อ · ผู้ถือ (พนักงาน) · คนตามประเภทตอนถือ · ยอดตอนถือ · ต่ออายุ (บอกเวลาใหม่) · ปล่อย · ไปยืนยัน | `hold {holdId purpose expiresAt extendable heldBy quoted{pax payableSatang}}` · ป้ายประเภทคน = `paxTypes[].label` ตาม id ใน `quoted.pax` · เวลาใหม่ = ตอนกด + `holdDurations.shopConfirmHours` · ปุ่มตาม `can {extend release confirm}` | ต่ออายุ/ปล่อย · ไม่มีปุ่มยืนยัน |
| B1 | map #2 | เรือใหญ่ 30 เคบิน: ตัวกรอง ทุกห้อง/ว่าง/ถือ + ประเภท · เคบินแบบย่อ 6 คอลัมน์ · ทริปเปิล "ไม่มีราคา" สีแดง · แผง T1 ปุ่มปิด + ลิงก์ไปตั้งราคา | เหมือน #1 · ไม่มีราคา = `previewCabinPrices.cells[].missing` · ตัวกรองคิดฝั่งจอ | 2 คอลัมน์ |
| B7 | map #3 | แผงรอบ ก่อน/หลัง: ป้าย "ขายได้ที่หน้าร้าน · หน้าจองออนไลน์ยังไม่เปิด" แทน `lvb.notOnSale` · ขาย x/20 + ถือ/ว่าง/ปิด/เหมาได้ · ปุ่ม "เปิดผังเตียง · จองหน้าร้าน" · "เปลี่ยนความจุ" ปิดคงเดิม | `loadBerthMapVM.summary` (แทน `listDepartures` ที่ยังไม่มีเตียง) · บรรทัดเรือคงของ L1.3 b (`lvb.dep.plan`) | เหมือนกัน |
| B2 | book #1 | กล่องจองทั้งห้อง: ห้องที่เลือก · จำนวนคนต่อประเภท (ราคา/คน) · ถือแบบไหน (30 นาที / 48 ชม.) · รวม + สูตรย่อ · ถือห้อง / จองและรับเงินเลย | เลือกได้เมื่อ `sale.canWhole` · `paxTypes[] (countsCapacity)` · `holdDurations` → `holdPurpose: "SHOP_CONFIRM"` หรือไม่ส่ง · ยอด = `quoteTrips` (`lines[].wholeCabinIds`) · ปุ่ม `holdTrips` / `bookTripsNow` | แผ่นถือห้องเดียว |
| B2 | book #2 | หลายประเภท ⇒ แผง "แยกเป็น 2 การจอง": ค่าที่คิดซ้ำ (ชื่อ+ยอด) · ส่วนลดกลุ่มที่จะไม่ได้ + ป้าย "ประมาณ" · โค้ดส่วนลดใช้ได้การจองเดียว · ติ๊กรับทราบ · รวมต่อการจอง | `quoteTrips.splitImpacts {bookings repeatedFees[{name perBookingMinor extraBookings repeatedMinor}] groupRulesLost[{kind estimatedLostMinor estimated}] promoSingleBooking}` · ติ๊ก ⇒ `acceptSplit:true` · ปุ่มถือปิดจนติ๊ก (ถ้า `splitNeedsAck`) · ยอดต่อการจอง = บรรทัดของใบเสนอ | หมายเหตุ "ทำที่จอใหญ่" |
| B2 | book #3 | เตียงเสริม: วันนี้ปิดในผัง (ช่องติ๊กปิด + เหตุ) + `PRICE_MISSING` · ภาพสมมติเมื่อผังเปิดเตียงเสริม: ติ๊กเพิ่ม · จำนวนคนรวมเสริม · เลือก "คนที่นอนเตียงเสริม" | `berths[] {bedKind:"EXTRA" status blockedReason}` · `unitIds` ของเตียงเสริมในบรรทัดเดียวกับ `wholeCabinIds` · เลือกคน = `extraBerthPaxTypeId` (a2) | หมายเหตุ |
| B3 | book #4 | ต่ออายุแล้ว (toast) · กล่องปล่อย · กล่องยืนยัน: รับเงินตอนนี้ / ยืนยันไว้ก่อน (เวลาชำระเริ่มนับใหม่ 30 นาที) | `extendHold {holdId}` → `expiresAt` · `releaseHold {holdId}` · `confirmTrips {basketId, holdIds, quote}` · 30 นาที = `holdDurations.holdMinutes` (มติรอบ 4 A1B-M4) | ต่ออายุ/ปล่อย · ยืนยันซ่อน |
| B3·B6 | book #5 | ราคาเปลี่ยน: ยอดตอนถือ → ยอดตอนนี้ + ต่าง · ห้องยังถือถึง… · ประเภทห้องเปลี่ยน (ไม่มีตัวเลข) "ระบบยังไม่ได้จองอะไร" | `PRICE_CHANGED.details.previous[{holdId payableSatang}]` + `details.quote` (ยอดใหม่) · `PRICE_CHANGED {reason:"CABIN_CHANGED"}` | หมายเหตุ |
| B1·B4 | share #1 | ผังเมื่อสวิตช์เปิด: ป้ายเคบิน "แชร์ได้ · ว่าง 1 เตียง · รับเฉพาะหญิง" · "ว่าง 1 เตียง · ต้องพนักงานยืนยัน · มีผู้เข้าพักไม่ทราบเพศ 1" · "เหมาได้ · แยกเตียงได้" · KPI เตียงแชร์ · ป้ายหัว "แยกเตียง: เพศเดียวกัน · เปิดเก็บเพศแล้ว" · กรอบ "ผู้มีสิทธิ์ดูข้อมูลผู้เดินทางเท่านั้น" เห็นเพศรายเตียงในแผงห้อง | `cabins[].share {mode allowedSex needsShop why unknownSexOccupants switchOn}` (a2) · `summary.sharedOpen` (a2) · `berths[].shareSex` เฉพาะ `can.viewPassengers` (a2/b) | รายการ + "ทำที่จอใหญ่" |
| B4 | share #2 | 5 กรณี: ① ค่าเริ่ม (แยกเตียงปิด · ปุ่มจองทั้งห้อง) ② แชร์ได้ทุกคน (เลือกเตียง ไม่มีช่องเพศ) ③ เพศเดียวกัน+สวิตช์เปิด (ชาย/หญิง/ไม่ระบุ ต่อเตียง + "ทำไมถามเพศ" ข้อความตัวแทน + "ห้องนี้รับเฉพาะหญิง") ④ "ไม่ระบุ" ⇒ ต้องพนักงานยืนยัน **เฉพาะเมื่อเคบินมีผู้เข้าพักแล้ว** (④ข · why `UNSPECIFIED`) · เคบินยังว่าง ⇒ ถือได้ทันที แล้วผู้ถือเตียงถัดไปของเคบินนั้นต้องพนักงานยืนยัน (④ก) — ตาม OC-1 ใบ §6.2 แถว B4 (`capacity.ts:641–:643`) ⑤ คู่ต่างเพศ / เด็กเล็ก ⇒ เปลี่ยนเป็นจองทั้งห้อง | `share.switchOn` `share.mode` `share.allowedSex` · บรรทัด BERTH (`unitIds` เตียงหลัก) + `berthSex[{unitId, sex: M|F|X}]` · ผล `SHARE_NOT_READY` `SEX_NOT_NEEDED` `SHARE_NEEDS_SHOP{why}` `SHARE_GENDER` `SHARE_INFANT` | หมายเหตุ |
| B4c | share #3 | กล่องยืนยันแชร์ 3 หัวข้อตาม `why` · คำเตือน "ห้องนี้มีผู้เข้าพักที่ไม่ทราบเพศ — ตรวจรายชื่อก่อนยืนยัน" · "ไม่แสดงเพศของผู้เข้าพักคนอื่น" · ยกเลิก / ยืนยันแชร์และถือ | `SHARE_NEEDS_SHOP.details.why` · จำนวน = `share.unknownSexOccupants` · ยืนยัน = ส่งคำขอเดิม + `confirmShare:true` | หมายเหตุ |
| B6 | states #1 | ถือชนกัน: ข้อความ "มีคนถือไปแล้ว · ไม่ได้ถืออะไรไว้ · โหลดผังใหม่แล้ว" + ผังใหม่ที่ M2 ถือโดยปิยะ + แผงของผู้ถือ | `BERTH_TAKEN` (พนักงาน `details {unitIds status}`) → `loadBerthMapVM` ใหม่ | เหมือนกัน |
| B6 | states #2 | ผังเปลี่ยนระหว่างถือ (v2 → v3) · ห้องที่ถือหมดเวลา (ต่ออายุไม่ได้) · ดูอย่างเดียว (ไม่มีสิทธิ์ขาย) · ระบบไม่ว่าง · ไม่มีสิทธิ์ดูผัง | `header.version`/`versionId` ต่างจากที่โหลดไว้ (เทียบฝั่งจอ) · `HOLD_EXPIRED` · `can.*=false` · `BUSY` · `FORBIDDEN` | เหมือนกัน |
| B1 | states #3 | ผู้ไม่มีสิทธิ์ดูการจอง: "ขายแล้ว" ไม่มีเลข | `booking` ไม่ถูกส่ง (`canViewBookings=false`) | เหมือนกัน |
| ~~B5~~ | ~~states #4~~ | ~~ห้องที่เอเจนซี่ถือ~~ — **ไม่วาดในรอบ b · ย้ายไป L1.12** (มติ R7-T1 · ใบ §6.2) · ภาพใน states #4 คงไว้เป็นของเก่า ไม่ใช้ | — | — |
| B6 | states #5 | แคตตาล็อก 24 การ์ด ไทย · ทางไปต่อ · English | §4 | เรียงลง |
| — | en | B1 B3 B2(หลายประเภท) B4 B4c B7 ภาษาอังกฤษ | เหมือนข้างบน | ครบ 3 ขนาด |

### มือถือ (360 · OQ-L10)
- ผัง = รายการต่อดาดฟ้า (รหัส · สถานะ · ประเภท · ราคา/ผู้ถือ · เตียงรายตัว) · แตะห้อง ⇒ แผงด้านล่าง
- ห้องว่าง: แผ่น "ถือห้อง" ทีละห้อง (จำนวนคน + 30 นาที/48 ชม. + รวม) · ห้องที่ถือ: ต่ออายุ / ปล่อย · **ไม่มี**: ยืนยัน/รับเงิน · จองหลายห้อง · เตียงเสริม · แยกเตียง/ช่องเพศ/กล่องยืนยันแชร์ (แสดงหมายเหตุ "ทำที่จอใหญ่")

## 3. ข้อความที่ต้องเพิ่มใน `src/messages/{th,en}/trips.json` (ร่าง · คีย์ที่เสนอ ใต้ `lvb.berth.*`)
| คีย์ (เสนอ) | ไทย | English |
|---|---|---|
| `lvb.notOnSale` (แทนค่า) | ขายได้ที่หน้าร้าน · หน้าจองออนไลน์ยังไม่เปิด | On sale at the counter · online booking page not open yet |
| `lvb.dep.openMap` · `.berthsSold` · `.counts` | เปิดผังเตียง · จองหน้าร้าน · เตียงขายแล้ว · ถือไว้ {held} · ว่าง {free} · ปิด {blocked} · เหมาได้ {cabins} ห้อง | Open berth map · book at counter · berths sold · Held {held} · Free {free} · Closed {blocked} · {cabins} whole cabins |
| `lvb.berth.title` · `.chip` · `.asOf` | ผังเตียง · {title} · ขายได้ที่หน้าร้าน · เวลาตามโซนของร้าน ({tz}) · ดู ณ {time} | Berth map · {title} · Sold at the counter · Shop time zone ({tz}) · as of {time} |
| `lvb.berth.kpi.{sold,held,free,blocked,wholeNow}` | ขายแล้ว · ถือไว้ · ว่าง · ปิด · ห้องเหมาได้ตอนนี้ | Sold · Held · Free · Closed · Whole cabins now |
| `lvb.berth.st.{FREE,HELD,SOLD,BLOCKED,EXTRA}` | ว่าง · ถือไว้ · ขายแล้ว · ปิด · เตียงเสริม | Free · Held · Sold · Closed · Extra bed |
| `lvb.berth.cabin.whole` · `.notWhole` · `.free` · `.partly` | เหมาได้ · เหมาไม่ได้ · ว่าง · {price}/คน · ขาย {s} เตียง · ว่าง {f} | Whole cabin · Not as whole · Free · {price}/person · {s} sold · {f} free |
| `lvb.berth.cabin.blocked.{PLAN,PINNED}` | มีเตียงปิด (ปิดในผังเรือ) · มีเตียงปิด (ตรึงจากผังเดิม) | A bed is closed (closed in the plan) · A bed is closed (kept from old plan) |
| `lvb.berth.hold.{PAYMENT,SHOP_CONFIRM}` · `.by` · `.until` | รอชำระ · ถือให้ลูกค้า (หลายวัน) · {name} · ถึง {time} | Awaiting payment · Held for customer (multi-day) · {name} · until {time} |
| `lvb.berth.hold.left` · `.ends` · `.heldBy` · `.whenHeld` · `.totalWhenHeld` · `.noBooking` | เวลาเหลือ · หมด {time} · ผู้ถือ · ตอนถือ · ยอดตอนถือ · ยังไม่มีการจอง | Time left · Ends {time} · Held by · When held · Total when held · No booking yet |
| `lvb.berth.hold.extend` · `.extended` · `.extendWhy` | ต่ออายุอีก {h} ชม. (ถึง {time}) · ต่ออายุ {cabin} ถึง {time} · ต่ออายุได้เฉพาะ "ถือให้ลูกค้าหลายวัน" ที่ยังไม่มีการจอง | Extend {h} h (until {time}) · {cabin} extended until {time} · Only multi-day holds without a booking can be extended |
| `lvb.berth.hold.release` · `.releaseAsk` · `.releaseBody` | ปล่อยห้อง · ปล่อยห้อง {cabin}? · {n} เตียงกลับเป็นว่างทันที คนอื่นถือหรือจองต่อได้ | Release cabin · Release {cabin}? · {n} beds become free right away |
| `lvb.berth.hold.confirm` · `.confirmNote` · `.payNow` · `.payLater` · `.payLaterNote` | ไปยืนยันการจอง · ยืนยันใช้ราคาปัจจุบัน — ถ้าราคาเปลี่ยนจะแสดงยอดเดิม/ยอดใหม่ก่อน · รับเงินตอนนี้ · ยืนยันไว้ก่อน ลูกค้าจ่ายทีหลัง · เวลาชำระเริ่มนับใหม่ {m} นาทีจากตอนยืนยัน | Go to confirm booking · … · Take payment now · Confirm now, customer pays later · Payment time restarts: {m} min from confirming |
| `lvb.berth.book.title` · `.paxRule` · `.holdType` · `.holdPay` · `.holdShop` · `.hold` · `.holdN` · `.bookNow` · `.total` · `.totalN` | จองทั้งห้อง · จำนวนคน (ไม่นับทารก) ต้องเท่ากับจำนวนเตียงของแต่ละห้อง · ถือแบบไหน · ระหว่างรอชำระ · {m} นาที · ถือให้ลูกค้าหลายวัน · {h} ชม. · ถือห้อง · ถือ {n} ห้อง · จองและรับเงินเลย · รวม · รวม {n} การจอง | Book whole cabin · … · Hold type · While paying · {m} min · Hold for customer · {h} h · Hold cabin · Hold {n} cabins · Book and take payment now · Total · Total, {n} bookings |
| `lvb.berth.split.title` · `.repeated` · `.repeatedSub` · `.groupLost.{GROUP_TIER,FREE_LEADER}` · `.approx` · `.promo` · `.ack` · `.ackSub` | ห้องต่างประเภท ⇒ แยกเป็น {n} การจอง · {name} · คิดซ้ำในการจองที่ {k} · {amount} × {x} · ส่วนลดกลุ่มที่จะไม่ได้ (ตามจำนวนคน) · ฟรีหัวหน้ากลุ่มที่จะไม่ได้ · ประมาณ · โค้ดส่วนลดใช้ได้กับการจองเดียว · รับทราบ แยกเป็น {n} การจอง · ค่าที่คิดซ้ำและส่วนลดที่หายตามรายการ · ยอดส่วนลดเป็นตัวเลขประมาณ | Different cabin types ⇒ {n} separate bookings · … · Group discount you lose (by headcount) · Free group leader you lose · approx. · Promo code valid for one booking only · I understand — split into {n} bookings · … |
| `lvb.berth.extra.add` · `.closed` · `.who` · `.whoHelp` | เพิ่มเตียงเสริม {code} · ปิดในผังเรือ — เปิดได้ที่ตัวสร้างผัง · คนที่นอนเตียงเสริม · เลือกได้เฉพาะประเภทที่มีในห้องนี้ | Add extra bed {code} · Closed in the deck plan · Who sleeps in the extra bed · Only traveller types in this cabin |
| `lvb.berth.price.changedTitle` · `.old` · `.new` · `.diff` · `.notLocked` · `.confirmNew` · `.cabinChanged` · `.nothingBooked` · `.requote` | ราคาเปลี่ยนตั้งแต่ถือห้อง {cabin} · ยอดตอนถือ · ยอดตอนนี้ · ต่างกัน {amount} · การถือห้องไม่ล็อกราคา… ห้องยังถือไว้จนถึง {time} · ยืนยันด้วยราคาใหม่ · ประเภทห้องเปลี่ยนตั้งแต่เสนอราคา · ระบบยังไม่ได้จองอะไร · เสนอราคาใหม่ | Price changed since {cabin} was held · Total when held · Total now · Difference {amount} · Holding does not lock the price… · Confirm at new price · The cabin type changed since the quote · Nothing has been booked · Re-quote |
| `lvb.berth.share.mode` · `.whole` · `.byBed` · `.sharedFree` · `.onlySex.{M,F}` · `.needsShop` · `.unknownN` · `.openByBed` | แยกเตียง: {mode} · ทั้งห้อง · แยกเตียง · แชร์ได้ · ว่าง {n} เตียง · ห้องนี้รับเฉพาะชาย / หญิง · ต้องพนักงานยืนยัน · มีผู้เข้าพักไม่ทราบเพศ {n} · เหมาได้ · แยกเตียงได้ | Shared berths: {mode} · Whole cabin · By bed · Shared · {n} beds free · Men only / Women only · Staff must confirm · {n} guest(s) of unknown gender · Whole or by bed |
| `lvb.berth.sex.label` · `.M` · `.F` · `.X` · `.why` | เพศของผู้เข้าพัก (ใช้จับคู่ห้องเท่านั้น) · ชาย · หญิง · ไม่ระบุ · **ข้อความตัวแทน — รอ OQ262** | Guest gender (for room matching only) · Male · Female · Not stated · **placeholder — OQ262** |
| `lvb.berth.shareConfirm.{SHOP_CONFIRM,UNKNOWN_SEX,UNSPECIFIED}` · `.hidden` · `.go` | ยืนยันให้แชร์ห้องนี้ · ห้องนี้มีผู้เข้าพักที่ไม่ทราบเพศ — ตรวจรายชื่อก่อนยืนยัน · ผู้เข้าพักไม่ระบุเพศ · ไม่แสดงเพศของผู้เข้าพักคนอื่น · การยืนยันถูกบันทึกพร้อมชื่อพนักงาน · ยืนยันแชร์และถือ | Confirm sharing this cabin · This cabin has a guest of unknown gender — check the guest list first · Guest gender not stated · … · Confirm and hold |
| `lvb.berth.planChanged` · `.expired` · `.viewOnly` · `.noView` · `.largeOnly` | ทริปนี้เปลี่ยนไปใช้ผังเวอร์ชัน {v}… · ห้อง {cabin} ที่ถือหมดเวลาแล้ว… · ดูอย่างเดียว · ไม่มีสิทธิ์ดูผังเตียงของทริปนี้ · …ทำที่จอใหญ่ | This trip now uses plan version {v}… · The hold on {cabin} has ended… · View only · No permission to view this berth map · …on a larger screen |
| `lvb.berth.err.{reason}` | §4 | §4 |

## 4. ข้อความตามรหัสผิดพลาด (จอแปลงจาก `code` + `details.reason` · ภาพ states #5)
| รหัส · เหตุ | ไทย (หัวข้อ) | ทางไปต่อ | English | ข้อความบริการเดิม |
|---|---|---|---|---|
| `BERTH_TAKEN` | ห้องหรือเตียงนี้มีคนถือ/จองไปแล้ว | โหลดผังใหม่แล้วเลือกห้องอื่น | This cabin or bed was just taken — reload and pick another | `MESSAGES.BERTH_TAKEN` "ที่นอนนี้ถูกจองแล้ว" ⇒ ปรับคำ |
| `BERTH_TAKEN` (`details.status` BLOCKED) | เตียงนี้ปิดขาย | ดูเหตุบนผัง | This bed is closed | — |
| `VALIDATION CABIN_WHOLE_ONLY` | ห้องนี้ขายเฉพาะทั้งห้อง | เลือกทั้งห้อง | This cabin is sold as a whole only | `REASON_TH` (ปรับ: ไม่พูด "ตอนนี้") |
| ป้าย `sale.reason MAIN_BERTH_BLOCKED` | ห้องนี้มีเตียงหลักปิด จองทั้งห้องไม่ได้ | ห้องอื่น · เปิดเตียงรายทริปจะมาภายหลัง | A main bed in this cabin is closed — cannot book the whole cabin | ไม่ใช่รหัสผิด (ตัวอ่าน) |
| `VALIDATION MIXED_CABIN_TYPES` | หนึ่งรายการเลือกห้องได้ประเภทเดียว | จอแยกรายการต่อประเภทให้ | One line can hold one cabin type | `REASON_TH` |
| `VALIDATION BERTH_PAX_MISMATCH {nBeds nPax}` | จำนวนคน (ไม่นับทารก) ต้องเท่ากับจำนวนเตียง | ปรับจำนวนคน · พักเดี่ยวใช้การแก้ราคา | Travellers (excl. infants) must equal the beds | `BERTH_TH` |
| `VALIDATION PRICE_MISSING` | ยังไม่มีราคาสำหรับห้องหรือประเภทผู้เดินทางนี้ | ตั้งราคาเคบินก่อน | No price for this cabin or traveller type | `pricing-core.ts:50` |
| `PRICE_CHANGED` (+`previous` `quote`) | ราคาเปลี่ยนตั้งแต่ถือ/เสนอราคา | ดูยอดเดิม/ใหม่ แล้วยืนยันอีกครั้ง | The price changed since the hold/quote | `pricing.ts:609` |
| `PRICE_CHANGED CABIN_CHANGED` | ประเภทห้องเปลี่ยนตั้งแต่เสนอราคา | เสนอราคาใหม่ก่อนจอง | The cabin type changed — re-quote first | `REASON_TH` |
| `VALIDATION MULTI_CABIN_SPLIT_REQUIRED {impacts}` | ห้องต่างประเภทจะแยกเป็นหลายการจอง | ตรวจค่าที่คิดซ้ำ/ส่วนลดที่หาย แล้วติ๊กรับทราบ | Different cabin types become separate bookings — review and accept | `REASON_TH` |
| `VALIDATION HOLD_MISMATCH` | รายการที่ยืนยันไม่ตรงกับห้องที่ถือ | ใช้ห้องเดิมหรือถือใหม่ | What you confirm does not match the held cabin | `REASON_TH` |
| `HOLD_EXPIRED` | ห้องที่ถือหมดเวลาหรือถูกปล่อยแล้ว | ถือใหม่ถ้ายังว่าง | The hold ended or was released | `MESSAGES` |
| `SLOT_CLOSED SHARE_NOT_READY` | ห้องนี้ยังขายแยกเตียงไม่ได้ — จองทั้งห้อง | จองทั้งห้อง | Shared berths are not open for this cabin — book the whole cabin | ใบ §4.8 |
| `SLOT_CLOSED SHARE_GENDER` | ห้องนี้รับผู้เข้าพักเพศอื่น — เลือกห้องอื่นหรือจองทั้งห้อง | ห้องอื่น / ทั้งห้อง | This cabin is shared with guests of another gender — choose another cabin | ใบ §4.8 |
| `SLOT_CLOSED SHARE_NEEDS_SHOP {why}` | ต้องให้พนักงานยืนยันการแชร์ห้องนี้ (+ หัวข้อตาม `why` ใน B4c) | กล่องยืนยันแชร์ | Staff confirmation is required to share this cabin | ใบ §4.8 |
| `VALIDATION SEX_REQUIRED` | ระบุเพศของผู้เข้าพักทุกเตียงที่แชร์ | เลือก ชาย/หญิง/ไม่ระบุ | Enter the gender for every shared berth | ใบ §4.8 |
| `VALIDATION SEX_NOT_NEEDED` | ห้องนี้ไม่ต้องใช้ข้อมูลเพศ | จอไม่ส่งช่องเพศ | Gender is not needed for this cabin | ใบ §4.8 |
| `VALIDATION SHARE_INFANT` | เด็กเล็กเข้าพักห้องแชร์กับผู้อื่นไม่ได้ — จองทั้งห้อง | จองทั้งห้อง | Infants cannot stay in a shared cabin — book the whole cabin | ใบ §4.8 |
| `VALIDATION EXTRA_PAX_INVALID` | ประเภทผู้เดินทางของเตียงเสริมไม่อยู่ในรายการ | เลือกประเภทที่อยู่ในห้องนี้ | Extra-bed traveller type is not in this booking | ใบ §4.8 |
| `VALIDATION EXTRA_WITHOUT_CABIN` | เลือกเตียงเสริมได้เฉพาะห้องที่จองทั้งห้อง | เลือกทั้งห้องก่อน | An extra bed needs its whole cabin in the same booking | `REASON_TH` |
| `SLOT_CLOSED BERTH_CHANNEL_CLOSED` | ทริปนี้จองได้เฉพาะพนักงานที่หน้าร้านในตอนนี้ | — (จอร้านส่ง COUNTER เสมอ) | This trip can only be booked by staff at the counter for now | `REASON_TH` |
| `FORBIDDEN` | ไม่มีสิทธิ์ทำรายการนี้ | ขอสิทธิ์ขายจากผู้ดูแลร้าน | You do not have permission for this | `MESSAGES` |
| `BUSY` | ระบบกำลังทำรายการเดียวกันอยู่ กรุณาลองใหม่อีกครั้ง (+ "ยังไม่ได้ถือหรือจองอะไร") | กดอีกครั้ง | Another action on this is in progress — try again | `MESSAGES` |
| `STATE_CONFLICT LOCK_ORDER` · `BERTH_HELD_MISMATCH` · `INTEGRITY` | ข้อมูลเตียงไม่ตรงกัน — แจ้งผู้ดูแลระบบ | แจ้งผู้ดูแล | Berth data is out of step — contact support | `REASON_TH` |
- ทุกข้อความผิดบอกว่า "ถือ/จองแล้วหรือยัง" (บริการ rollback ทั้งตะกร้าทุกกรณีข้างบน) · ไม่มีคำว่า "อัตโนมัติ/automatic" · ไม่มีชื่อแพลตฟอร์ม/โดเมน
- `NOT_BERTH_MODE` `BERTH_REQUIRED` `BERTH_LINE_SHAPE` `BERTH_QTY_MISMATCH` `BERTH_DUPLICATE_ID` `HOLD_PURPOSE_STAFF_ONLY` = จอส่งรูปที่ถูกเสมอ ⇒ ใช้ข้อความ `REASON_TH` เดิมเป็นทางหนี (ไม่วาดการ์ด)

## 5. ช่องว่างข้อมูล (ภาพต้องใช้ แต่ตัวอ่าน/บริการยังไม่ส่ง — ไม่ได้แต่งขึ้น)
| # | ภาพที่ใช้ | ขาดอะไร | ที่มาที่มี / ทางปิด |
|---|---|---|---|
| **G1** | B1 หัว (ใบ §6.1 "วัน/ท่า") | `header` ไม่มีท่าเรือ/จุดขึ้นเรือ · ภาพจึงไม่แสดงท่า | ตัวอ่านรอบเดิม/ข้อมูลเรือ (`Vessel.homePort` ที่ 09c ใช้) — เพิ่มใน `depOf` (คำสั่ง 1 · ไม่เพิ่มจำนวนคำสั่ง) หรือรับว่าไม่แสดง |
| **G2** | B1·B4 ป้ายแชร์ · KPI เตียงแชร์ · เพศรายเตียง | `cabins[].share` · `summary.sharedOpen` · `berths[].shareSex` · `can.viewPassengers` ยังไม่มีในโค้ด (`berth-map.ts:21–:62` · `berths-actions.ts:314`) | ตามใบ a2 §4.7 + §6.1 (b เพิ่ม `viewPassengers` ใน `can`) |
| **G3** | B5 | `hold.agentName` ไม่มี · ทางเอเจนซี่บนรอบเตียงปิด | a3 · ฉากเป็นโครง |
| **G4** | B2 แผงผลกระทบ | `groupRulesLost[]` มีแค่ `ruleId kind estimatedLostMinor` — ไม่มี **ชื่อกฎ** (ส่วน `repeatedFees` มี `name`) · ภาพใช้ชื่อตามชนิด ("ส่วนลดกลุ่ม" / "ฟรีหัวหน้ากลุ่ม") | เพิ่ม `name` ใน `splitImpactsOf` (`pricing.ts:401–`) จากแถวกฎที่ `loadAll` โหลดแล้ว (ไม่มีคำสั่งเพิ่ม) — มติรอบ 3 ต้องการ "ชื่อ + ยอด" |
| **G5** | B3·B6 ประเภทห้องเปลี่ยน | `PRICE_CHANGED {reason:"CABIN_CHANGED"}` ไม่มี `quote`/`previous` (`booking.ts:993`) · ภาพไม่แสดงตัวเลข | จอเรียก `quoteTrips` ใหม่เองเมื่อกด "เสนอราคาใหม่" (ไม่ต้องแก้บริการ) |
| **G6** | B3 แผงห้องที่ "รอชำระ" (D3) | hold มี `bookingId` แต่ **ไม่มีเลขจอง** (`booking.code` ส่งเฉพาะเตียง SOLD `berth-map.ts:196`) · ภาพไม่แสดงเลขจองของห้องที่รอชำระ | เพิ่ม `hold.bookingCode` (JOIN ในคำสั่ง 8 เดิมด้วย `bookingId` ของ hold · ยังเป็นคำสั่งเดียว) |
| **G7** | B3 "ยอดตอนถือ · เมื่อไร" | `previous[]`/`quoted` ไม่มีเวลาที่ถือ (audit `createdAt` ไม่ถูกคืน) · ภาพไม่แสดงเวลาตอนถือ | เพิ่ม `quoted.at` จาก `AuditLog.createdAt` ในคำสั่ง 4 เดิม — ไม่จำเป็นถ้าผู้คุมไม่ต้องการ |
| **G8** | B1 KPI ถือไว้ "2 ห้อง" · B3 จำนวนห้องในตะกร้าเดียวกัน | ไม่มีตัวนับห้องที่ถือ · ไม่มีรายการห้องอื่นในตะกร้าเดียวกัน | คิดฝั่งจอ: ห้อง = `hold.holdId` ไม่ซ้ำ · ตะกร้า = `hold.basketId` เดียวกัน (มีครบ ไม่ต้องแก้) |
| **G9** | B1 ราคา/คนบนเคบิน | ตัวอ่านผังไม่มีราคา — ต้องเรียก `previewCabinPrices` คู่ (แยก action) | มีแล้ว (L1.3 b) · จอเรียกสองตัวพร้อมกัน · ราคาเป็นราคาตั้ง (ไม่ใช่ใบเสนอ) |
| **G10** | B1 ผังเปลี่ยนระหว่างถือ | ไม่มีสัญญาณจากบริการ (ไม่มีรหัสผิด) | จอเทียบ `header.versionId` กับที่โหลดไว้ตอนโหลดใหม่ (ไม่ต้องแก้) |
| **G11** | B1 สถานะ "โควตาเอเจนซี่" | `ALLOTTED` = 0 ในใบนี้ (L1.12) · `summary` ไม่มีช่อง `reserved` | **ปิดแล้ว: ลบออกจากคำอธิบายสัญลักษณ์ทุกไฟล์** (ใบ §6.2 B1 · 4 สถานะ) |
- ไม่ใช่ช่องว่าง (มีครบ): `heldBy.displayName` · `quoted {pax payableSatang}` · `expiresAt` ของ hold · `extendable` · `holdDurations` · `paxTypes` · `sale {canWhole reason blockedBy}` · `blockedReason` · `splitImpacts` (ยกเว้น G4) · `PRICE_CHANGED.previous` · `can {hold release extend confirm viewBookings}`

## 6. การตัดสินใจออกแบบที่ทำเอง
1. ผังใช้ภาษาภาพ 08 (ตัวเรือ · หัวเรือ › · โซนประ) แต่ **สถานะอยู่ที่เม็ดเตียง** (ทึบ/ประ/ลายเฉียง/จุด) ส่วนกรอบเคบินบอกสถานะรวม (กรอบหนา = ขายทั้งห้อง · ประ = ถือ) — ไม่ใช้สีใหม่ · ไม่มียอดเงินรายเคบิน/ลำ (ใบห้าม)
2. ราคา/คนบนเคบินว่างเท่านั้น (ราคาตั้งจาก `previewCabinPrices` · ราคาจริงอยู่ในกล่องจองจากใบเสนอ)
3. ป้ายผู้ถือใช้ชื่อพนักงาน (`heldBy`) — ไม่มีชื่อลูกค้าที่ใดในภาพ (ตัวอ่านไม่มี · L1.6)
4. "ห้องเหมาได้ตอนนี้" นับตาม `freeCabins` (รวมห้องที่ไม่มีราคา — เรือใหญ่บอกในบรรทัดย่อย)
5. กล่องจองอยู่แผงขวาจอใหญ่ · แท็บเล็ต (1024) แผงลงใต้ผัง (ผังเต็มความกว้าง เคบินไม่เบียด)
6. ปุ่มถือของกล่องหลายประเภทปิดจนติ๊กรับทราบ (ส่ง `acceptSplit` เฉพาะเมื่อติ๊ก)
7. ยืนยันจากห้องที่ถือเป็นกล่องสองทาง (รับเงินตอนนี้ / ยืนยันไว้ก่อน) บอกชัดว่าเวลาชำระเริ่มนับใหม่ (มติรอบ 4)
8. แชร์ห้อง: ช่องเพศอยู่ต่อ "เตียง" ไม่ใช่ต่อคน (ตาม `berthSex[{unitId}]`) · ตัวเลือก "ไม่ระบุ" อยู่เสมอ (เคบินว่าง ⇒ ถือได้ทันที · เคบินมีผู้เข้าพักแล้ว ⇒ ต้องพนักงานยืนยัน `UNSPECIFIED` · OC-1) · เพศรายเตียงไม่อยู่บนผัง — แสดงเฉพาะในแผงห้องของผู้มีสิทธิ์ดูผู้เดินทาง · กล่องยืนยันไม่บอกเพศของผู้อื่น
9. ข้อความ "ทำไมถามเพศ" เป็นตัวแทนในวงเล็บเหลี่ยม รอถ้อยคำเจ้าของ (OQ262)
10. แผงรอบ (B7): ใช้คำ "หน้าจองออนไลน์ยังไม่เปิด" แทน "รอ L1.5" (ภาษาคนทั่วไป) · ปุ่มเปิดผังเป็นปุ่มหลักของแผงรอบเตียง

## 7. คำถามที่ผู้คุมต้องตัดสิน (พร้อมคำแนะนำ)
- **Q1 ป้ายแผงรอบ (B7)**: "ขายได้ที่หน้าร้าน · หน้าจองออนไลน์ยังไม่เปิด" แทน `lvb.notOnSale` เฉพาะรอบเตียงที่สินค้า DRAFT ก็ได้ (พนักงานขาย DRAFT ได้) — **แนะนำ**: ใช้ป้ายเดียวทุกสถานะสินค้า · ปุ่ม "เผยแพร่" คงปิดจน L1.5 (ข้อความ `notOnSaleBody` "ปุ่มเผยแพร่จะเปิดเองเมื่อระบบพร้อม" ยังถูก)
- **Q2 G4 ชื่อกฎส่วนลดกลุ่ม**: เพิ่ม `name` ใน `groupRulesLost` (รอบ b แตะ `pricing.ts` ส่วน `splitImpactsOf` ได้ไหม) หรือรับชื่อตามชนิด — **แนะนำ**: เพิ่ม (มติรอบ 3 ต้องการชื่อ+ยอด · ไม่มีคำสั่งเพิ่ม)
- **Q3 G6 เลขจองของห้องที่รอชำระ**: เพิ่ม `hold.bookingCode` ในตัวอ่าน (คำสั่ง 8 เดิม) — **แนะนำ**: เพิ่ม (พนักงานต้องรู้ว่าห้องที่รอชำระเป็นของการจองไหน)
- **Q4 G1 ท่าเรือในหัว**: **แนะนำ**: เพิ่มในคำสั่ง 1 ถ้ามีคอลัมน์ท่าบนเรือ/สินค้า · ไม่มี ⇒ ตัดออกจาก §6.1
- **Q5 มือถือ "ถือ"**: OQ-L10 = ดูผัง + ถือ/ปล่อย/ต่ออายุ · ภาพให้มือถือ **ถือได้ทีละห้อง** (ทั้งห้อง · ไม่มีเตียงเสริม/แยกเตียง/หลายห้อง) — **แนะนำ**: ตามภาพ (ตะกร้าหลายห้องต้องมีแผงผลกระทบซึ่งยาวเกินมือถือ)
- **Q6 เพศรายเตียงของผู้มีสิทธิ์ดูผู้เดินทาง**: ใบอนุญาต (§4.7) แต่ภาพไม่วางบนผัง — แสดงเฉพาะในแผงห้อง — **แนะนำ**: ตามภาพ (ลดการเห็นโดยไม่ตั้งใจหน้าเคาน์เตอร์) · หรือไม่แสดงเลยจน L1.6 ถ้าผู้คุมต้องการเข้มกว่า
- **Q7 ตัวเลือก "ไม่ระบุ"**: ใบ §6.2 ให้มี · ใช้ได้ทุกห้องแชร์เพศเดียวกัน · ~~พาไป B4c ทุกครั้ง~~ **มติ OC-1: พาไป B4c เฉพาะเมื่อเคบินมีผู้เข้าพักแล้ว · เคบินว่างถือได้ทันที** — **แนะนำ**: ตามใบ + ปุ่มรอง "เปลี่ยนเป็นจองทั้งห้อง" ในกล่อง B4c
- **Q8 สถานะ "โควตา" ในคำอธิบายสัญลักษณ์ (G11)**: ใบ B1 นับ 5 สถานะแต่ `ALLOTTED` ไม่เกิดจน L1.12 — **แนะนำ**: ตัดออกจากคำอธิบายสัญลักษณ์ของจอจริงจนมีโควตาเคบิน (ภาพแสดงไว้ให้เห็นรูปทรงเท่านั้น)
- **Q9 ปุ่ม "จองและรับเงินเลย" (`bookTripsNow`) บนตะกร้าหลายประเภท**: ได้หลายการจองในครั้งเดียว — ต้องรับเงินแยกต่อการจองที่ POS/หน้ารับเงินเดิม — **แนะนำ**: เปิดได้ แต่หลังสำเร็จพาไปหน้ารายการการจองของตะกร้า (`basketId`) แทนหน้าการจองเดียว

## 7b. แก้ตามมติ (19 ธ.ค. · ก่อนรอบ b1)
- ฉาก ④ ใน `08b-berth-sales-share.html` แยกเป็น ④ก (เคบินว่าง ⇒ ถือได้ทันที) / ④ข (เคบินมีผู้เข้าพัก ⇒ ต้องพนักงานยืนยัน) ตาม OC-1 · ลบ "โควตาเอเจนซี่" จากคำอธิบายสัญลักษณ์ใน map/book/share · B5 ขีดฆ่า
- **PNG ทั้งชุดยังเป็นของเก่า** (ไม่ได้ถ่ายใหม่) — ภาพ share ฉาก ④ และคำอธิบายสัญลักษณ์ใน PNG ยังเป็นแบบเดิม · ยึด HTML/md นี้

## 8. สิ่งที่ยังไม่พอใจ
- ผังเรือใหญ่บนมือถือยาว (15 แถว) — ใช้ตัวกรอง ทุกห้อง/ว่าง/ถือ เพื่อย่อ · ยังไม่ได้วาดผลของตัวกรอง
- รหัสเตียงในผังเป็นเลขย่อ ("1" "2") ส่วนกล่องแชร์ใช้รหัสเต็ม ("S2-1") — จอจริงใช้ `berths[].code` ตามที่ผังตั้ง
- เม็ด "ถือไว้" (เส้นประ) เล็กจนอ่านเลขยากที่ 1024 — อาจต้องขยายเม็ดเมื่อเคบินแคบ
