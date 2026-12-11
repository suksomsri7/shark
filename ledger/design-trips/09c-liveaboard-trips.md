# 09c · ทริป Liveaboard บนเรือ (L1.3 รอบ b) — ภาพร่างฉาก B1–B8

> 11 ธ.ค. 2569 · ผู้วาดภาพร่าง · กิ่ง `wip/trips-l1.3b-design` (จาก `wip/trips-l1.3a2` = `92a771058`) · ยึดใบ `ledger/trips-briefs/L1.3.md` (§1 รายการ B1–B8 + มติผู้คุมรอบ 1–3) · wo-notes `trips-L1.3a1.md` `trips-L1.3a2.md` · ภาษาภาพของ 09/09b
> ไฟล์: `09c-product-vessel.html` · `09c-cabin-prices.html` · `09c-departure-create.html` · `09c-departure-panel.html` · `09c-states.html` · `09c-en.html` (CSS ฝังในไฟล์ · ไม่มี JS · ไม่โหลดอะไรจากภายนอก) + PNG เต็มหน้า `…-360.png` `…-1024.png` `…-1440.png`
> ชื่อชุด: `10-*` ถูกใช้แล้ว (`10-agent-pricing`) ⇒ ใช้ `09c` ต่อจาก 09 (ผังเรือ) → 09b (ตัวสร้างผัง) → 09c (ทริปบนเรือ)
> CSS + ชุดไอคอน = ยกจาก `09b-publish.html` ตรงตัว + ส่วนเพิ่มท้ายไฟล์ (หัวข้อ "09c · ส่วนเพิ่ม") ไม่มีสีใหม่ · ภาพเดียวตอบ 3 ขนาดด้วย CSS เดิม (≥1201 คอม · 641–1200 แท็บเล็ต · ≤640 มือถือ) · ถ่ายมือถือที่ 360 px (แคบกว่า 390 ของ 09b ⇒ ถ้าพอดี 360 ก็พอดี 390)
> ⚠ เป็นภาพร่าง ไม่ใช่โค้ด · ที่ใดภาพขัดกับบริการ ให้ยึดบริการแล้วแจ้งผู้คุม · ตัวสร้าง HTML (python) อยู่นอกทรี ไม่ commit

## 1. ตัวเลขตัวอย่าง (ตรงกันทุกฉาก · ต่อจาก 09b)
- ร้าน อันดามันไดฟ์ · ดู ณ ศ. 11 ธ.ค. 2569
- **MV อันดามัน เอ็กซ์พลอเรอร์** (MV-AE): v2 ใช้อยู่ตั้งแต่ 1 พ.ย. 2568 (10 เคบิน · 20 เตียง: M1 M2 / D1–D4 / S1–S4) · **v3 เผยแพร่แล้ว เริ่ม 1 พ.ค. 2570** (12 เคบิน · 24 เตียง · +S5 S6 สแตนดาร์ด — สมมติว่าเผยแพร่หลังฉาก B6 ของ 09b) · ผูก เรือ/รถ/ไกด์ แล้ว
- **MV ทะเลใต้** v1 16 เตียง / v2 เริ่ม 1 ก.พ. 2570 14 เตียง · **MV ลันตา ควีน** ไม่ผูก เรือ/รถ/ไกด์ · ไม่มีผัง (B1) / ผัง v1 เริ่ม 1 มี.ค. 2570 (B4 B5 — สมมติเผยแพร่ภายหลัง) · **MV ซีสตาร์** เก็บแล้ว · **MV ซิมิลัน แกรนด์** (สมมติ · เรือใหญ่) 30 เคบิน 62 เตียง ขายได้ 60 (T1 T2 เตียงเสริมปิด)
- ประเภทเคบิน (ราคาประเภท = ภาพ 08/03 · ฟิกซ์เจอร์ข้อสอบ a2): มาสเตอร์ MST ฿38,900 (เฉพาะ MV-AE) · ดีลักซ์ DLX ฿32,900 · สแตนดาร์ด STD ฿27,900 (ใช้ร่วม)
- สินค้า: **สิมิลัน 4 วัน 3 คืน** (THB · ฉบับร่าง · MV-AE · ออกวันพฤหัส 08:00 ทุก 2 สัปดาห์ = 13 ทริป 17 ธ.ค. 2569 – 27 พ.ค. 2570) · **Similan &amp; Richelieu 5D4N** (USD · MV-AE · วันจันทร์ 18:00 ทุก 2 สัปดาห์ 21 ธ.ค. – 10 พ.ค. = 11 ทริป) · **ลันตา–ห้วยเหลือ 3 วัน 2 คืน** (THB · MV ลันตา ควีน · วันเสาร์) · ประเภทผู้เดินทางของสินค้า = "นักดำน้ำ" / "ไม่ดำน้ำ" (`TripPaxType.label` ที่ร้านตั้ง)
- ราคาสิมิลัน: ฐาน MST ทุกคน 38,900 · DLX ทุกคน 32,900 + ไม่ดำน้ำ 28,900 · STD นักดำน้ำ 27,900 + ไม่ดำน้ำ 23,900 · ฤดู "ไฮซีซั่น" 20 ธ.ค.–10 ม.ค. MST ทุกคน 42,900 · DLX ทุกคน 35,900 · ราคาเฉพาะรอบ 31 ธ.ค. STD นักดำน้ำ 29,900 ⇒ ภาพ B7 คิดตามลำดับจริงของ `levelPrice` (ฤดูมีแถว "ทุกคน" ⇒ ไม่ดำน้ำได้ราคาฤดู)
- ค่าบังคับ (สินค้า USD): ค่าอุทยาน ฿1,800/คน (เก็บแทน) · ค่าดำน้ำในเขตอุทยาน ฿200/คน·วัน (เก็บแทน · 5 วัน) · ค่าท่าเรือ US$15 · ค่าน้ำมัน US$40 (ไม่เก็บแทน)
- ความสอดคล้องของวัน: กฎซ้ำพฤหัสของสิมิลัน 24 สัปดาห์ = ชน Similan &amp; Richelieu 11 วัน + ซ้ำ 1 (17 ธ.ค.) ⇒ สร้าง 12 (v2 ×9 · v3 ×3) — รวมรอบเดิม = 13 ทริปใน B1/B2

## 2. ฉาก → ไฟล์ → องค์ประกอบ → ที่มาข้อมูล
| ฉาก | ไฟล์ · ลำดับ | องค์ประกอบ | ที่มาข้อมูล (ฟังก์ชัน/ฟิลด์) | 360 |
|---|---|---|---|---|
| B1 | product-vessel #1 | แท็บใหม่ "เรือและเคบิน" (แรกสุด เฉพาะ LIVEABOARD) · ตัวเลือกเรือ ACTIVE + ผังใช้อยู่/รอเริ่ม · เรือไม่มีผังเลือกได้+เตือน · การ์ด "ผูกแล้วจะเปลี่ยนอะไร" | `listVessels` (id code name status) · `getVessel.versions[] {version status effectiveFrom sellableBerthCount}` · `effectiveVersionOf` · ผูก = `setProductVessel {productId, vesselId}` · สถานะสินค้า `getProduct.status` | ดูอย่างเดียว |
| B1 | product-vessel #2 | ผูกแล้ว · ป้าย "ยังเปิดขายไม่ได้ · รอระบบจองเตียง" · ปุ่มเผยแพร่ปิด · ปุ่มเปิดผัง/เปลี่ยน/ปลด · ประเภทเคบินบนเรือ (นับเคบิน/เตียงจากผัง) | `vesselId` ของสินค้า (**D5**) · `getVessel` (homePort versions) · `loadDeckPlanVM {versionId}.cabins/berths/cabinTypes` · `publishProduct` → `BAD_STATE` | ปุ่มซ่อน |
| B1 | product-vessel #3 | toast + คำเตือน 3 ชนิด + ทางไปต่อ | `setProductVessel.warnings[] {code, n?, message}` = `NO_PUBLISHED_PLAN` `VESSEL_NO_RESOURCE` `CABIN_PRICES_OTHER_VESSEL` (หลังโหลดใหม่ → **D6**) | เหมือนกัน |
| B1 | product-vessel #4 | กล่องเปลี่ยนเรือ: ถูกปฏิเสธ + 3 ทริปแรก + "อีก n" | `PRODUCT_HAS_DEPARTURES {details.departureIds ≤ 50, total}` + `listDepartures` (localDate capacity sold status) | แจ้ง |
| B1 | product-vessel #5 | ผูกไม่ได้: ไม่ใช่ร่าง / ของผู้ให้บริการ | `BAD_STATE` ข้อความใน `setProductVessel` · ทางไปต่อ `unpublishProduct` (ACTIVE→DRAFT) | เหมือนกัน |
| B1 | product-vessel #6 | ดูอย่างเดียว | ไม่มี `trips.product.edit` (ซ่อนปุ่ม) · `FORBIDDEN` | เหมือนกัน |
| B2 | cabin-prices #1 | ตาราง แถว=ประเภทเคบินในผัง (ใช้อยู่+รอเริ่ม) · คอลัมน์ = "ทุกคน" + ประเภทผู้เดินทาง · ช่องแดง "ไม่มีราคา" · แถบช่องโหว่ · ปุ่ม "ใช้ราคาประเภท" พร้อมราคาที่จะเติม | `listPrices` (แถว `cabinTypeId` ≠ null · `paxTypeId` · `seasonId` · `departureId` null) · `loadDeckPlanVM.cabinTypes {name basePriceMinor currency}` · ประเภทผู้เดินทาง = `getProduct` · แถบ = `priceGaps` (**D3**) | รายการซ้อน · แก้ได้ |
| B2 | cabin-prices #2 | ผลปุ่ม: เติม n · ข้าม m + เหตุรายประเภท | `applyCabinBasePrices {productId, seasonId?}` → `{created[{cabinTypeId, priceId}], skipped[{cabinTypeId, reason}]}` | กล่องเต็มจอ |
| B2 | cabin-prices #3 | ตารางเต็ม · ช่องเทา "= ทุกคน ฿…" · ช่องกำลังแก้ | ช่องเทาคิดฝั่งจอจากแถวที่มี (ตรงลำดับ `levelPrice`) · แก้ = `setPrice {productId, cabinTypeId, paxTypeId?, seasonId?, amountMinor}` · ลบ = `removePrice` | แก้ได้ |
| B2 | cabin-prices #4 | สลับฤดู · ช่องว่างฤดู = "ใช้ราคาฐาน ฿…" · คำเตือนฟ้า "ทุกคน ⇒ ไม่ดำน้ำจ่ายเท่ากัน" | `listSeasons` (ACTIVE · ชื่อ ช่วงวัน) · คำเตือนคิดฝั่งจอ | แก้ได้ |
| B2 | cabin-prices #5 | สินค้า USD: แถบไม่มีอัตรา · ผลปุ่มข้ามสกุลไม่ตรง ×3 · ช่องโหว่ 1 | สกุล = `getProduct.currency` · `fxMissing` (**D4**) · `CURRENCY_MISMATCH` ใน `skipped` | แก้ได้ |
| B3 | cabin-prices #6 | ตารางค่าบังคับ (บาทเก็บแทนบนสินค้า USD · ⚖️) · การ์ด 4 เงื่อนไข · ฟอร์มเพิ่มที่ถูกปฏิเสธ 2 แบบ | รายการเสริมของสินค้า (`kind basis mandatory priceMinor currency passThrough`) · `createExtra`/`updateExtra` → `INVALID_INPUT` (ข้อความ BOAT_NIGHT_PER_BOOKING) / `CURRENCY_MISMATCH` · ข้อความ ⚖️ = `extras.passNote` เดิม · คอลัมน์ "ตัวอย่าง 2 คน" คิดฝั่งจอ (`days = nights+1`) | รายการซ้อน |
| B2 | cabin-prices #7 | ดูอย่างเดียว | ไม่มี `trips.price.edit` | เหมือนกัน |
| B4 | departure-create #1–#2 | กล่องเพิ่มรอบ: ช่องความจุล็อก "ตามผังเรือ" · กล่องสรุป ผังเวอร์ชัน/ขายได้/ปิด ตามวันที่ · เรือล็อก "มาจากสินค้า" · เพิ่มไกด์/รถได้ | `getVessel.versions` + `effectiveVersionOf(pubs, ymd)` (ฟังก์ชันเดียวกับบริการ) · `berthCount/sellableBerthCount` · `Vessel.resourceId` (เรือที่ติดมาเอง) · สร้าง = `createDeparture` **ไม่ส่ง `capacity`** | ดูอย่างเดียว |
| B4 | departure-create #3 | วันไม่มีผัง → ปุ่มปิด + ทางไปต่อ | คิดฝั่งจอ (E = null) · บริการ `NO_DECKPLAN` | ดูอย่างเดียว |
| B4 | departure-create #4 | เรือติดทริปอื่น | `RESOURCE_CLASH {conflict: departureId productId startsAt endsAt resourceId}` + `listProducts` (ชื่อ) | ดูอย่างเดียว |
| B5 | departure-create #5 | กฎซ้ำ: ไม่มีช่องความจุ · สรุปช่วงตามเวอร์ชันผัง · เรือล็อก | `createSchedule` (ยังบังคับ `capacity` — Q4) · ช่วงคิดฝั่งจอจาก versions | ดูอย่างเดียว |
| B5 | departure-create #6 | ผลสร้าง: สร้าง n · ข้าม m · ผังที่ใช้ · วันที่ข้ามจัดกลุ่มตามเหตุ | `materializeSchedule` → `{created[], conflicts[{localDate, reason, departureId?}], complete, doneUntil}` · "v2 ×9 · v3 ×3" ต้องรู้ผังของรอบที่สร้าง (**D1/D2**) | ดูอย่างเดียว |
| B6 | departure-panel #1 | มุมมอง "ทริปหลายวัน" + แผงขวา: x/cap **เตียง** · ป้ายยังขายไม่ได้ · เรือ+ผังเวอร์ชัน+เคบิน+ขายได้/ปิด · ราคา "จาก" ต่อประเภท · "เปลี่ยนความจุ" ปิด+เหตุ · เปลี่ยนเรือ/รถ/ไกด์ (เรือถอนไม่ได้) | `getDeparture`/`listDepartures` (capacity sold) · ผัง/เรือของรอบ (**D1**) · ราคา = `previewCabinPrices` (**D3**) · `BERTH_MODE` · `unassignResource` → `RESOURCE_IN_USE` | แผงเต็มจอ |
| B7 | departure-panel #2 | ตารางราคาเคบินของรอบ (อ่านอย่างเดียว) + ป้ายที่มา + ตั้งราคาเฉพาะรอบ (เคบิน × ผู้เดินทาง) | `previewCabinPrices {departureId}` → ต่อเคบิน × ประเภทคน `{unitMinor, priceSource, refId} | {missing:true}` + `currency` + `fxMissing` · ชื่อฤดูจาก `refId` → `listPrices`+`listSeasons` · ตั้ง = `setPrice {departureId, cabinTypeId, paxTypeId}` | รายการซ้อน · ตั้งราคาได้ |
| B7 | departure-panel #3 | รอบที่เคบินไม่มีราคา + ไม่มีอัตรา | `{missing:true}` · `fxMissing` | เหมือนกัน |
| B6·B7 | departure-panel #4 | เรือใหญ่ 30 เคบิน 6 ประเภท · เตียงปิด 2 | ตารางต่อ **ประเภท** ไม่ต่อเคบิน · จำนวนเตียงปิดต่อประเภท (**D1**) | รายการ |
| B8 | states #1–#4 | เรือเพิ่งถูกเก็บ · เรือไม่ผูก เรือ/รถ/ไกด์ · ทางขายที่นั่งถูกกัน · ความจุจากแท็บเก่า · เผยแพร่ถูกปฏิเสธ · BUSY | `VESSEL_ARCHIVED` `VESSEL_NO_RESOURCE` `SLOT_CLOSED{reason:"BERTH_MODE"}` `BERTH_MODE` `BAD_STATE` `BUSY` | เหมือนกัน |
| B8 | states #5 | แคตตาล็อก 33 การ์ด ไทย+อังกฤษ | §4 | การ์ดเรียงลง |
| — | en | B1 B2 B4 B6 B7 ภาษาอังกฤษ | เหมือนข้างบน | ครบ 3 ขนาด |

## 3. ข้อความที่ต้องเพิ่มใน `src/messages/{th,en}/trips.json` (ร่าง · คีย์ที่เสนอ)
| คีย์ (เสนอ) | ไทย | English |
|---|---|---|
| `editor.tabs.vessel` | เรือและเคบิน | Vessel &amp; cabins |
| `lvb.notOnSale` | ยังเปิดขายไม่ได้ · รอระบบจองเตียง | Not on sale yet · waiting for berth booking |
| `lvb.notOnSaleLong` | ทริป Liveaboard ยังเปิดขายไม่ได้จนกว่าระบบขายเตียงจะพร้อม | Liveaboard trips cannot go on sale until berth booking is ready |
| `lvb.vessel.title` · `.none` · `.linked` | เรือของทริปนี้ · ยังไม่ผูกเรือ · ผูกแล้ว | Vessel for this trip · No vessel · Linked |
| `lvb.vessel.seatMode` | ตอนนี้ทริปนี้ขายแบบนับที่นั่ง (กรอกความจุเองทุกรอบ) | This trip is sold by seat count now (capacity typed per trip) |
| `lvb.vessel.planInUse` · `.planNext` | ผังใช้อยู่ เวอร์ชัน {v} · {cabins} เคบิน · ขายได้ {n} เตียง · ผังเวอร์ชัน {v} เริ่มใช้ {date} | Plan in use · version {v} … · Version {v} starts {date} |
| `lvb.vessel.link` · `.change` · `.unlink` · `.openPlan` | ผูกกับ {name} · เปลี่ยนเรือ · ปลดเรือ · เปิดผังเรือ | Link {name} · Change vessel · Unlink · Open deck plan |
| `lvb.vessel.draftOnly` | ผูกได้เฉพาะสินค้าที่ยังเป็นฉบับร่าง | Only draft products can be linked |
| `lvb.vessel.archivedHidden` | แสดงเฉพาะเรือที่ใช้งานอยู่ · เรือที่เก็บแล้วไม่แสดง | Only active vessels are listed |
| `lvb.what.*` (4 ข้อ) | ดูภาพ B1 #1 การ์ดขวา | — |
| `lvb.warn.NO_PUBLISHED_PLAN` · `VESSEL_NO_RESOURCE` · `CABIN_PRICES_OTHER_VESSEL` | ดู §4 | ดู §4 |
| `lvb.price.title` · `.perPerson` · `.everyone` | ราคาเคบิน · ราคาต่อคน รวม VAT · {currency} · ทุกคน (ไม่แยกประเภท) | Cabin prices · per person · VAT incl. · Everyone (any type) |
| `lvb.price.none` · `.inheritAll` · `.inheritBase` | ไม่มีราคา · = ทุกคน {amount} · ใช้ราคาฐาน {amount} | No price · = everyone {amount} · Base price {amount} |
| `lvb.price.base` · `.depOnly` | ราคาฐาน · + ราคาเฉพาะรอบ (ตั้งที่รอบ) | Base price · + Trip price (set on the trip) |
| `lvb.price.apply` · `.applyResult` · `.applyRepeat` | ใช้ราคาประเภท · เติม {n} · ข้าม {m} · กดซ้ำได้ ไม่ทับของเดิม | Use cabin type prices · Added {n} · Skipped {m} · Safe to repeat |
| `lvb.price.skip.{EXISTS,NO_BASE_PRICE,CURRENCY_MISMATCH,NOT_ON_VESSEL}` | ดู §4 | ดู §4 |
| `lvb.price.gaps` · `.gapsLong` | {n} ประเภทเคบินยังไม่มีราคา · {trips} ทริปที่จะออกขาย {cabins} ไม่ได้ | {n} cabin types have no price · {trips} upcoming trips cannot sell {cabins} |
| `lvb.price.fxMissing` | ยังไม่มีอัตราแลกเปลี่ยน {currency} ในค่าตั้งของร้าน | No {currency} exchange rate in shop settings |
| `lvb.price.seasonAllHint` | ฤดูนี้ตั้งเฉพาะช่อง "ทุกคน" ⇒ … จ่ายเท่ากันในช่วงนี้ | This season only has "Everyone" ⇒ … pay the same |
| `lvb.price.order` | ลำดับที่ระบบใช้: ราคาเฉพาะรอบ › ฤดูกาล › ราคาฐาน … | Order: this trip › season › base … |
| `lvb.price.empty` | ช่องว่าง = เคบินนี้ไม่มีราคา ขายไม่ได้ (ไม่ใช้ราคาที่ไม่ระบุเคบินแทน) | Empty = this cabin has no price and cannot be sold |
| `extras.thbOnFx` | ค่าอุทยานเป็นบาท บนทริป {currency} … | Baht park fees on a {currency} trip … |
| `departures.create.capFromPlan` · `.planOnDay` · `.sellable` · `.afterCreate` | ตามผังเรือ · ผังที่ใช้วันนั้น · ขายได้ {n} เตียง · ทุกเตียงพร้อมในทริป | From the deck plan · Plan on that day · {n} sellable berths · Every berth is ready |
| `departures.create.newPlanNote` | ทริปนี้ใช้ผังใหม่ (เวอร์ชัน {v}) | This trip uses the new plan (version {v}) |
| `departures.create.boatFromProduct` | มาจากสินค้า · ถอนออกไม่ได้ | From the product · cannot be removed |
| `departures.schedules.planSpans` | {from} – {to} · เวอร์ชัน {v} · {n} เตียง | {from} – {to} · version {v} · {n} berths |
| `departures.materialize.*` (สร้าง/ข้าม/ผังที่ใช้ + เหตุ 6 ชนิด) | ดูภาพ B5 #6 + §4 | — |
| `departures.panel.plan` · `.closedExtra` · `.priceFrom` · `.capacityWhy` · `.boatWhy` | ผังเวอร์ชัน {v} · {cabins} เคบิน · ขายได้ {n} · ปิด {m} · จาก {amount} · ความจุของทริปนี้มาจากผังเรือ… · เรือของทริปนี้ถอนออกไม่ได้… | Plan version {v} … · from {amount} · … |
| `departures.cabinPrices.*` | ราคาเคบิน · {date} · {title} · ราคาตั้งต่อคน ก่อนโปรโมชัน/โค้ดส่วนลด/ราคาเอเจนซี่ · ไม่มีราคา — ขายไม่ได้ | Cabin prices · … · List prices per person, before promotions, codes and agent prices |
| `departures.priceDialog.src.SEASON_NAMED` | ราคาตามฤดู · {name} | Season · {name} |
| `departures.unit.BERTH` | มีแล้ว ("เตียง") | (มีแล้ว) |

## 4. ข้อความผิด/เหตุตามรหัส (ไทย · ทางไปต่อ · English) — ภาพ `09c-states` #5
| รหัส | หัวข้อ (ไทย) | ทางไปต่อ | English |
|---|---|---|---|
| `NO_DECKPLAN` | เรือลำนี้ยังไม่มีผังเรือที่ใช้ได้ในวันเดินทางนี้ | เลือกวันตั้งแต่วันเริ่มใช้ของผัง หรือเผยแพร่ผังที่เริ่มใช้ไม่หลังวันเดินทาง | No deck plan applies on this date — pick a later date or publish a plan. |
| `BERTH_MODE` | ความจุของทริปนี้มาจากผังเรือ แก้ตัวเลขเองไม่ได้ | ดูผังเรือ · ปิดเคบินรายทริป = เร็ว ๆ นี้ | This trip's capacity comes from the deck plan. |
| `SLOT_CLOSED` · BERTH_MODE | ทริปนี้ขายเป็นเตียง — ยังจอง/ถือที่/รายการรอ/โควตาไม่ได้ | รอระบบจองเตียง · ทริปไม่ผูกเรือขายได้ตามปกติ | This trip sells berths — not bookable yet. |
| `VESSEL_ARCHIVED` | เรือลำนี้ถูกเก็บแล้ว ใช้กับทริปไม่ได้ | นำเรือกลับมาใช้ หรือเลือกเรือลำอื่น | This vessel is archived. |
| `VESSEL_NO_RESOURCE` | เรือลำนี้ยังไม่ได้ผูกกับรายการ เรือ/รถ/ไกด์ | แก้ข้อมูลเรือ › ผูกกับเรือในรายการ เรือ/รถ/ไกด์ | This vessel is not linked to a boat in Boats/vehicles/guides. |
| `PRODUCT_HAS_DEPARTURES` | สินค้านี้มีทริปที่ยังไม่ถึง {n} รอบ | ยกเลิกทริปเหล่านั้นก่อนเปลี่ยนหรือปลดเรือ | This product has {n} upcoming trips — cancel them first. |
| `RESOURCE_CLASH` | {เรือ} ติดทริปอื่นในช่วงเวลานี้ | เลือกวันอื่นหรือเลื่อนเวลา · เปิดทริปที่ชน | {vessel} is already on another trip at this time. |
| `RESOURCE_IN_USE` (เรือ) | เรือของทริป Liveaboard ถอนออกจากรอบไม่ได้ | ถอน/เพิ่มได้เฉพาะไกด์และรถ | The vessel cannot be removed from a Liveaboard trip. |
| `BAD_STATE` ×4 | ฉบับร่างเท่านั้น · ของผู้ให้บริการ · ไม่ใช่ Liveaboard · เผยแพร่ไม่ได้ | ดูภาพ | ดูภาพ |
| `INVALID_INPUT` (ความจุ) | ความจุมาจากผังเรือ | จอไม่ส่งค่านี้ | Capacity comes from the deck plan. |
| `BUSY` · `NOT_FOUND` · `FORBIDDEN` | ข้อความกลาง (ดูภาพ) | — | — |
| `CABIN_NOT_AVAILABLE` · `CABIN_TYPE_OTHER_VESSEL` · `CABIN_TYPE_ARCHIVED` · `PRICE_MISSING` · `FX_RATE_MISSING` | ข้อความ `REASON_TH` เดิม ปรับคำ | ดูภาพ | ดูภาพ |
| `CURRENCY_MISMATCH` (รายการเสริม) | รายการสกุลบาทบนทริปสกุลอื่นต้องเป็น "เก็บแทน" | ตั้งเป็นสกุลสินค้า หรือติ๊กเก็บแทน | A baht extra on a foreign-currency trip must be pass-through. |
| `INVALID_INPUT` · BOAT_NIGHT_PER_BOOKING | ค่าต่อลำต่อคืนตั้งเป็นค่าบังคับไม่ได้ | ลงเป็นต้นทุนของรอบ หรือเปลี่ยนเป็นเลือกได้ | A per-boat-night fee cannot be mandatory — record it as a trip cost. |
| ข้าม `EXISTS` · `NO_BASE_PRICE` · `CURRENCY_MISMATCH` · `NOT_ON_VESSEL` | มีราคาแล้ว—ไม่ทับ · ประเภทไม่มีราคา · คนละสกุล · ประเภทใช้ร่วมไม่อยู่ในผังเรือนี้ | ดูภาพ | ดูภาพ |
| ข้ามวัน `NO_DECKPLAN` · `MIN_OVER_CAPACITY` · `VESSEL_NOT_FOUND` · `RESOURCE_CLASH` · `DUPLICATE_DEPARTURE` · `RESOURCE_INACTIVE` | ดูภาพ B5 #6 + การ์ด | ดูภาพ | ดูภาพ |
| คำเตือน `CABIN_PRICES_OTHER_VESSEL` · `NO_PUBLISHED_PLAN` | ดูภาพ B1 #3 | ดูภาพ | ดูภาพ |
- การปรับคำ: "ทรัพยากรเรือ" (ข้อความบริการ `VESSEL_NO_RESOURCE`) → "รายการ เรือ/รถ/ไกด์" (คำเดียวกับ 09b) · ข้อความบริการคงเดิม จอแปลงตามรหัส

## 5. ช่องว่างข้อมูล (ภาพต้องใช้ แต่บริการยังไม่ส่ง — ไม่ได้แต่งขึ้น)
| # | ภาพที่ใช้ | ขาดอะไร | ที่มาที่มีอยู่ / ทางปิด |
|---|---|---|---|
| **D1** | B6 แผง · B6·B7 เรือใหญ่ · B5 "ผังที่ใช้" · B1 #4 คอลัมน์ผัง | `DepartureDTO` (`getDeparture`/`listDepartures`) ไม่มี `vesselId` `deckPlanVersionId` (+ เลขเวอร์ชัน) และจำนวนเตียง ทั้งหมด/ขายได้/ปิด (BLOCKED) | คอลัมน์มีใน `TripDeparture` + `TripUnit.status` · เพิ่มในตัวอ่านของรอบ b (`liveaboard/trips-actions.ts` หรือ VM ใหม่) — `departures.ts` ไม่อยู่ในรายการไฟล์ของ b |
| **D2** | B5 #6 "v2 ×9 · v3 ×3" | `MaterializeResult.created` เป็นรหัสรอบอย่างเดียว | คิดฝั่งจอจากวันที่ + versions ได้ (ไม่ต้องอ่านเพิ่ม) หรือใช้ D1 · ถ้าไม่ทำ ตัดกล่อง "ผังที่ใช้" |
| **D3** | B2 แถบช่องโหว่ · B6 ราคา "จาก" · B7 ทั้งฉาก · EN | `previewCabinPrices` · `priceGaps` · `loadLiveaboardProductVM` **ยังไม่มีในโค้ด** (มติรอบ 1 ข้อ 8 ย้ายมารอบ b) | สร้างใน «liveaboard/trip-prices.ts» ตามใบ §3.2 / §3.4 (`loadPricingInput` + `resolveTripPrice` ผู้กระทำ STAFF · ไม่เขียน) |
| **D4** | B2 #5 · B7 #3 แถบ "ไม่มีอัตรา" | `fxMissing` ไม่มีตัวอ่าน (วันนี้รู้ได้แค่ตอนคิดราคาล้ม `FX_RATE_MISSING`) | อ่านค่าตั้ง `trips.fx.rates` แบบอ่านอย่างเดียวในตัวอ่าน D3 (ไม่แก้ `src/lib/core`) |
| **D5** | B1 ทุกฉาก · B2 (รู้ว่าเป็นสินค้าผูกเรือ) · B4 (ซ่อนช่องความจุ) | `getProduct`/`listProducts` (ProductDTO) ไม่มี `vesselId` | ส่วนหนึ่งของ `loadLiveaboardProductVM` (D3) · `products.ts` ไม่อยู่ในรายการไฟล์ของ b ⇒ ต้องอ่านผ่านตัวอ่านใหม่ |
| **D6** | B1 #2/#3 หลังโหลดหน้าใหม่ | คำเตือนของ `setProductVessel` ออกเฉพาะตอนเขียน | คิดได้จาก `getVessel.resourceId` + versions (2 ข้อ) และ `listPrices`+`listCabinTypes` (ข้อ 3) · หรือรวมใน D3 |
| **D7** | B1 #1 ตัวเลือกเรือ | `listVessels.publishedVersion` = เวอร์ชันที่ `effectiveFrom` ล่าสุด (อาจเป็นผังอนาคต) · ไม่มีผังใช้อยู่วันนี้ · ไม่มี `resourceId` | เรียก `getVessel` ต่อเรือ (เรือต่อร้านน้อย) หรือรวมใน D3 |
| **D8** | B2 คอลัมน์ "อยู่ในผัง" (+S5 S6 ตั้งแต่ 1 พ.ค.) | ไม่มีตัวอ่านรวม "ประเภท → เคบินในผังใช้อยู่ + รอเริ่ม" | `loadDeckPlanVM {versionId}` 2 ครั้ง (v2 v3) แล้วรวมฝั่งจอ · หรือรวมใน D3 |
- ไม่ใช่ช่องว่าง (มีครบ): ราคาประเภท (`basePriceMinor`) · เหตุข้าม 4 ชนิด · เหตุ conflict 6 ชนิด · `PRODUCT_HAS_DEPARTURES.details` · `RESOURCE_CLASH.conflict` · ผังตามวัน (`effectiveVersionOf` + `getVessel.versions` — สิทธิ์ดูผ่าน `trips.departure.view`/`trips.product.view` ได้)

## 6. การตัดสินใจออกแบบที่ทำเอง
1. แท็บ "เรือและเคบิน" เป็นแท็บแรกของสินค้า LIVEABOARD (สินค้าประเภทอื่นไม่เห็น) · ตารางราคาเคบินอยู่ในแท็บนี้ใต้กล่องเรือ (ไม่อยู่ใน "ตัวเลือกและราคา") เพราะผูกกับเรือ
2. ตารางราคา: แถว = **ประเภท** (ไม่ใช่เคบิน) · คอลัมน์แรก "ทุกคน" = แถว `paxTypeId null` (ที่ปุ่มใช้ราคาประเภทสร้าง) · ช่องเทาคำนวณฝั่งจอให้เห็นราคาที่ใช้จริง
3. ตามมติ M3 ช่องว่าง = "ไม่มีราคา ขายไม่ได้" — **ไม่** เขียน "ใช้ราคาไม่ระบุเคบิน" ตามข้อความ B2 ในใบ (ใบเขียนก่อนมติ)
4. มือถือ: ตาราง → รายการซ้อนต่อประเภท · **แก้ราคาได้** (ใบ B8) · ผูกเรือ/สร้างรอบ/กฎซ้ำ = ดูอย่างเดียว (แบบ 09b)
5. ป้าย "ยังเปิดขายไม่ได้ · รอระบบจองเตียง" แสดงบนหัวสินค้าและแผงรอบ แทนป้ายสถานะขาย — กันร้านเข้าใจผิดว่าเปิดขายแล้ว (แผงรอบไม่โชว์ "เปิดขาย")
6. กล่องเพิ่มรอบ: ช่องความจุคงตำแหน่งแต่ล็อก (คนเคยเห็นช่องนี้) + กล่องสรุปผังแทน · เรือที่ติดมาเองล็อก
7. "เปลี่ยนความจุ" ปิดพร้อมเหตุ (ไม่ซ่อน) ตามใบ B6 · "เปลี่ยนเรือ/รถ/ไกด์" เปิด แต่บอกว่าถอนเรือไม่ได้ (ตามรอบแก้ a1 ข้อ 1)
8. B7 ใช้ชื่อ "ราคาตั้ง" + หมายเหตุว่าก่อนโปร/เอเจนซี่ (ใบ §3.2) · ป้ายที่มาใช้คำเดิมของ `priceDialog.src` + ชื่อฤดู
9. เรือใหญ่: ตารางต่อประเภท จึงไม่ยาวตามจำนวนเคบิน · แผงราคา "จาก" ต่อประเภท
10. B3: แสดงยอดบาทของค่าอุทยานเท่านั้น ไม่แสดงยอดเทียบ USD (ยอดเทียบไม่ออกในบรรทัดผลคิดราคา — หนี้มติรอบ 3 ข้อ 2)

## 7. คำถามที่ผู้คุมต้องตัดสิน
- **Q1 มือถือ**: ยืนยันขอบเขต "ดู + ตั้งราคา" = แก้ตารางราคาเคบิน + ปุ่มใช้ราคาประเภท + ตั้งราคาเฉพาะรอบได้บนมือถือ · ผูกเรือ/สร้างรอบ/กฎซ้ำ/ค่าบังคับ ดูอย่างเดียว?
- **Q2 ตัวอ่านใหม่ (D1 D3–D8)**: ใบให้ b แตะ «liveaboard/trips-actions.ts» + «trip-prices.ts» (§3.4 `loadLiveaboardProductVM`) — ยืนยันว่ารวม D1 (ผัง/เตียงของรอบ) และ D4 (อ่านค่าตั้ง fx) ไว้ในตัวอ่านใหม่ได้ โดยไม่แตะ `departures.ts`/`products.ts`/core
- **Q3 นิยาม `priceGaps`**: ใบ §3.4 = "ประเภทในผังของรอบอนาคตที่ไม่มีแถวราคาระดับ**ฐาน**เลย" — ประเภทที่มีแค่ราคาฤดู/รายรอบจะถูกนับเป็นช่องโหว่ทั้งที่บางรอบขายได้ · และประเภทที่ไม่มีช่อง "ทุกคน" แต่ตั้งครบทุกประเภทผู้เดินทาง (ภาพ B2 #3 สแตนดาร์ด) ไม่ควรนับ — เสนอ: ช่องโหว่ = (ประเภท × ประเภทผู้เดินทางที่เปิด) ที่ไม่มีราคาฐาน · แถบแยก "บางรอบไม่มีราคา" มาจาก `previewCabinPrices` ต่อรอบ
- **Q4 กฎซ้ำ `capacity`**: `createSchedule` ยังบังคับ `capacity` (หนี้ a1) — จอส่งค่าอะไร? เสนอ: ส่งเตียงขายได้ของผังปัจจุบัน (บริการไม่ใช้ค่านี้กับสินค้าผูกเรือ) · แผงกฎซ้ำเดิมแสดง "{cap} ที่" ⇒ เปลี่ยนเป็น "ตามผังเรือ" สำหรับสินค้าผูกเรือ
- **Q5 ราคาเฉพาะรอบบนรอบที่ผูกเรือ**: กล่องเดิม `priceDialog` ตั้งราคาต่อประเภทคนไม่มีเคบิน — บนสินค้าผูกเรือแถวไม่ระบุเคบินจะไม่ถูกใช้ (M3) ⇒ เสนอ: บนรอบที่ผูกเรือ แทนกล่องเดิมด้วย B7 (บังคับเลือกเคบิน)
- **Q6 คำเตือน `CABIN_PRICES_OTHER_VESSEL`**: ให้มีปุ่ม "ลบราคาเหล่านี้" (ลบทีละแถวด้วย `removePrice {id, reason}` — มีช่องเหตุผล) หรือแค่บอก — ภาพแค่บอก
- **Q7 สินค้า USD + ใช้ราคาประเภท**: ราคาประเภทเคบินมีสกุล (`currency`) แต่หน้าประเภทเคบิน (09b) ไม่ได้ให้เลือกสกุล ⇒ สินค้า USD ข้ามทุกประเภทเสมอ — ยอมรับ (พิมพ์เอง) หรือให้ปุ่มซ่อนบนสินค้าสกุลอื่น?
- **Q8 B3 ค่าจอดเรือต่อลำต่อคืน**: ให้ตัวเลือก "ลำ·คืน" ยังอยู่ในฟอร์ม (ล้มเมื่อเลือกบังคับ) หรือซ่อนเมื่อเลือก "บังคับ" บนสินค้า LIVEABOARD — ภาพแสดงแบบล้มพร้อมทางไปต่อ

## 8. สิ่งที่ยังไม่พอใจ
- ปุ่มแบ่งฤดูบนมือถือเรียงลงเป็น 3 บรรทัด (ใช้ CSS เดิมของ 09b) — ใช้ได้แต่เปลืองที่
- B5 #6 กล่องผลของ "ลันตา–ห้วยเหลือ" เป็นตัวอย่างเหตุอื่นในหน้าเดียวกัน (ในจอจริงเป็นคนละครั้ง)
- รูปเรือในกล่อง B1 เป็นช่องเทาแทนรูปจริง (`photoFileIds[0]`)
