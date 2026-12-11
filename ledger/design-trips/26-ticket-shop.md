# 26 · ตั๋วฝั่งร้าน (K1.2 รอบ b) — ภาพร่างฉาก B1–B8

> 11 ธ.ค. 2569 · ผู้วาดภาพร่าง · กิ่ง `wip/trips-k1.2-brief` · ยึดใบ `ledger/trips-briefs/K1.2-current.md` §8.4 (ตาราง B1–B8) + §8.1–§8.2 + ผลตรวจ `reviews/K1.2-brief-review.md` M-7
> **เลขชุด**: `11-*` ถูกใช้แล้ว (`11-departures-calendar`) และ 12–25 ถูกใช้ทั้งหมด ⇒ ใช้ **26** (เลขว่างถัดไป)
> ไฟล์: `26-ticket-shop-events.html` (B1) · `-sessions.html` (B2 B3) · `-types.html` (B4) · `-sell.html` (B5) · `-settings.html` (B6) · `-states.html` (B7) · `-checkin.html` (B8) · `-en.html` (อังกฤษ B1 B2 B3 B5 B7 B8) + PNG เต็มหน้า `…-360.png` `…-1024.png` `…-1440.png` (24 ภาพ)
> HTML ไม่มี JS ไม่โหลดของนอก · CSS + ชุดไอคอนยกจาก `09c-*` ตรงตัว + ส่วนเพิ่มท้ายไฟล์ ("26 · ส่วนเพิ่ม") ไม่มีสีใหม่ (โทเคน = `globals.css`: ink #0a0a0a · muted #737373 · line #e5e5e5 · accent #1d4ed8 · danger #b91c1c) · จอ ≥1201 คอม · 641–1200 แท็บเล็ต · ≤640 มือถือ — ถ่ายมือถือที่ **360** (แคบกว่า 390 ที่ใบขอ ⇒ พอดี 360 ก็พอดี 390)
> ต่อจากจอจริง: หัวหน้า = `PageHeader` (← ย้อนกลับ · ชื่อหน้า 24px · คำอธิบายเทา) · แท็บเส้นใต้สีเน้น = `ModuleTabs` · การ์ดสรุป 4 ช่อง = `Stat` ของ `ticket/event/[id]/page.tsx` · ฟอร์มขาย = `SellForm` (ปุ่ม "ขาย + รับเงินแล้ว" / "จองไว้ (ยังไม่จ่าย)") · ผลเช็กอิน = `CheckinForm` (กรอบดำผ่าน · กรอบแดงไม่ผ่าน) · ป้ายสถานะ = `TICKET_STATUS_LABEL`
> ⚠ ภาพร่าง ไม่ใช่โค้ด · ภาพขัดกับบริการ ⇒ ยึดบริการแล้วแจ้งผู้คุม · ตัวสร้าง HTML (python) อยู่นอกทรี ไม่ commit · ตรวจภาพเองครบ 24 ภาพ + ตัวตรวจอัตโนมัติ (ไม่มีเลื่อนแนวนอน · ไม่มีกล่องที่เนื้อหาล้นกว้างกว่ากรอบ)

## 1. ตัวเลขตัวอย่าง (ตรงกันทุกฉาก)
- ร้าน **อควาเรียมอันดามัน** (ชื่อสมมติ · ชุดตั๋วของ README) · ดู ณ **ศ. 11 ธ.ค. 2569 10:20** (B8 ดู ณ อา. 3 ม.ค. 2570) · K2 ปิดขาย = 0 (ปิดเมื่อรอบเริ่ม) · K11 ร้านตั้ง หน้าร้าน 25% · เอเจนซี่ 10% (ที่เหลือ null)
- **อควาเรียมรอบชมปกติ** (SESSION · เปิดขาย): 1 ธ.ค. 2569 – 31 มี.ค. 2570 · 09:00–18:00 วันละ 10 รอบ รอบละ 60 นาที = **1,210 รอบ** · ความจุ 120 · ผู้ใหญ่ ฿350 โควตา 80 · เด็ก ฿200 30 · ผู้สูงอายุ ฿250 10 · ยกเลิก 3 รอบ (ส. 12 ธ.ค. 16:00 · อา. 28 มี.ค. 2570 09:00 10:00) · ร้านปิดขายเอง 1 (ศ. 11 ธ.ค. 15:00) · เริ่มแล้ว 102 ⇒ **เปิดขาย 1,104 รอบ**
  - ขายแล้ว **2,486** (ผู้ใหญ่ 1,812 + เด็ก 520 + ผู้สูงอายุ 154) ถือ 14 · ยังขายได้ **130,506** (นิยามเสนอ D1) · รายได้จ่ายแล้ว ฿771,450.00 · เช็กอิน 1,804
  - วันนี้ 11 ธ.ค.: ขาย 629 ถือ 3 · 11:00 ขาย 98 ถือ 2 เหลือ 20 (ผู้ใหญ่ 8 · เด็ก 5 · ผู้สูงอายุ 7 · หน้าร้านเพดาน 30 ขาย 22 เหลือ 8)
  - **รอบแผง B3 = ส. 12 ธ.ค. 14:00**: ขาย 96 ถือ 4 / 120 เหลือ 20 · ผู้ใหญ่ 80/66/3/11 · เด็ก 30/24/1/5 · ผู้สูงอายุ 10/6/0/4 · หน้าร้าน 30/20/0/10 · เอเจนซี่ 10/6/0/4 (K11 ให้ 12 ร้านแก้เป็น 10) · หน้าเว็บ/เว็บขายออนไลน์ภายนอก ไม่มีแถว (ใช้ที่ว่างรวม)
  - สร้างเป็นชุด 25 มี.ค. – 30 เม.ย. 2570 ทุกวัน 10 เวลา = 370 ⇒ สร้าง 300 · ข้ามมีอยู่ 68 · ข้ามเคยยกเลิก 2 · ช่วง 1 เม.ย. – 30 มิ.ย. = 910 รอบ ⇒ เกิน 500
- **โชว์ให้อาหารฉลาม** (SESSION) 2 รอบ/วัน ความจุ 40 · ขาย 318 ถือ 2 · เปิดขาย 104 รอบ · เริ่ม ฿100
- **บัตรผ่านอควาเรียม 3 วัน** (OPEN_DATED · ฉบับร่าง · มีเฉพาะภาพ "เปิดสวิตช์แล้ว"/"เคยเปิดแล้วปิด") ช่วง 1 ม.ค.–31 มี.ค. 2570 และ 1 เม.ย.–30 มิ.ย. 2570 ความจุ 500 · ผู้ใหญ่ 3 วัน ฿790 (400/ช่วง) · เด็ก 3 วัน ฿450 (100) · validDays 3 · maxEntries 3 · ซื้อ 11 ธ.ค. ⇒ ใช้ได้ **ศ. 1 – อา. 3 ม.ค. 2570** (`validTo` = 2027-01-03T17:00Z = 00:00 ไทย 4 ม.ค.)
- **คืนส่งท้ายปีใต้ทะเล** ยกเลิกงาน (1 รอบ ยกเลิก · ขาย 0)
- ขายหน้าร้าน: 2 × 350 + 1 × 200 = **฿900** (เหมือนภาพ 02) เลข **TO-261211-0042** (รูป `TO-YYMMDD-NNNN` ของ createOrder §5.3) · ออเดอร์หน้าเว็บ `TK-6912-0118` (sellable X4)

## 2. ฉาก → ไฟล์ → องค์ประกอบ → ที่มาข้อมูล
| ฉาก | ไฟล์ · ภาพ | องค์ประกอบ | ที่มาข้อมูล (ฟังก์ชัน/ฟิลด์) | 360 |
|---|---|---|---|---|
| B1 | events #1 | การ์ดอีเวนต์: ชื่อ · โหมด · สถานที่ · รอบถัดไป · เปิดขาย n รอบ · ขาย (ถือ) · ยังขายได้ · จำนวนประเภท · ราคาเริ่ม · ป้ายสถานะ | `loadTicketListVM` ต่ออีเวนต์ `id name saleMode status venue startAt nextSession{startsAt,status} openSessions sold held left typeCount minPriceSatang` (**D1** นิยาม) · `canCreate` | การ์ดเรียงลง |
| B1 | events #2 | กล่องสร้าง: ชื่อ/สถานที่/ชื่ออังกฤษ · โหมด (ไม่ระบุวันปิด+ทางไปต่อ) · รอบแรก · ตารางประเภทตั้งต้นให้กรอกราคา/โควตา | `defaultTypesFromK3` (`ticket.types` = code labelTh ageFrom ageTo **ไม่มีราคา/โควตา**) · `openDatedEnabled` · ส่ง `createEvent{saleMode}` + `addTicketType` ต่อแถว | เหมือนกัน |
| B1 | events #3 | สวิตช์เปิด: เลือกไม่ระบุวัน · ช่วงแรก (ถึง = บังคับ) · คำเตือน ⚖️ OQ261 | `openDatedEnabled=true` · `endsAt` บังคับ (§8.2) | เหมือนกัน |
| B1 | events #4–#6 | ว่าง · อีเวนต์ไม่ระบุวันที่สวิตช์ถูกปิดภายหลัง ("ปิดการขายแบบนี้อยู่") · ไม่มีสิทธิ์สร้าง | `events=[]` · `saleMode`+`openDatedEnabled` · `canCreate=false` (`ticket.event.create`) | เหมือนกัน |
| B2 | sessions #1 | สรุป 4 ช่อง · ช่วงวัน (วันนี้/7/14/เดือนนี้/เลือกเอง · ค่าเริ่ม 14 วัน) · ตารางเดียวหัววัน (รวมฝั่งจอ) · แถบขาย · สถานะ 4 แบบ · เหลือ · ออเดอร์ · วันที่ 3+ พับไว้ · แบ่งหน้าทีละช่วง | `eventSummary` · `loadTicketEventVM(eventId,{from,to})` ต่อรอบ `id startsAt endsAt localDate status effectiveStatus(OPEN/CLOSED/CANCELLED/CUTOFF) sold held reserved capacity left orderCount` + `range{from,to}` + `totalSessions` | แถวสองบรรทัด |
| B2 | sessions #2–#3 | สร้างเป็นชุด: ช่วงวัน · วันในสัปดาห์ · เวลาเริ่ม (ชิป) · ยาวรอบละ · ความจุ · ข้อความโควตา/เพดาน · จำนวนรอบก่อนกด · ผล 3 กอง + คำอธิบายเวลาที่เคยยกเลิก | `createSessions` (≤500) ผล `created[] skippedExisting[] skippedCancelled[]` พร้อม `startsAt` · โควตา = `TicketType.quota` · เพดาน = K11 × ความจุ ปัดลง (**D5**) | เต็มจอ |
| B2 | sessions #4 | ไม่ระบุวัน: ตารางช่วงใช้ได้ (วันแรก–วันสุดท้ายนับรวม · ปิดขาย · ขาย/ความจุ · เหลือ) + เพิ่มช่วง | รอบ `startsAt endsAt cutoffAt` · วันสุดท้าย = วันไทยของ `endsAt − 1 ms` | รายการ |
| B3 | sessions #5 | แผงรอบ: หัว (เวลา · สถานะ · ขาย·ถือ/ความจุ · เหลือ · ออเดอร์) · เวลารอบล็อก+เหตุ · ปิดขาย (ว่าง=ค่าตั้งร้าน) · ความจุ · ตารางโควตาประเภท (โควตา/ขาย/ถือ/เหลือ) · ตารางเพดาน 4 ช่องทาง (ว่าง = ใช้ที่ว่างรวม · ป้าย K11) · ปิดขาย · ยกเลิก (ปิด+เหตุ) · บันทึก | แถว (type,"*") `quota sold held left` · แถว (null,กลุ่ม) `quota sold held left` (**D2** เมื่อไม่มีแถว) · `canEditTime`+`editTimeReason` · `canCancel`+`cancelReason` · `effectiveCutoff` · ค่า K11 ต่อกลุ่ม (**D5**) · คำสั่ง `updateSession` `setSessionCapacity` `setTypeQuota` `setChannelQuota` `setSessionStatus` | แผงเต็มจอ · ตารางเป็นแถวพับ |
| B3 | sessions #6–#9 | ยังไม่มีคนซื้อ (แก้เวลา/ยกเลิกได้) · ลดความจุต่ำกว่าที่ขาย (ตัวเลขจริง) · ลดโควตาประเภทต่ำกว่าที่ขาย · รอบยกเลิกดูอย่างเดียว | `CAPACITY_BELOW_SOLD {sold,held}` · `QUOTA_BELOW_SOLD [{ticketTypeId,sold,held}]` · `status=CANCELLED` (เวลายกเลิก **D4**) | เหมือนกัน |
| B4 | types #1 | ตารางประเภท: ลำดับ · ชื่อ+อังกฤษ+คำอธิบาย · ราคา · โควตาตั้งต้นต่อรอบ · ขายรวมทุกรอบ · เปิด/ปิด · แก้ | ประเภท `name nameEn description priceSatang quota active sortOrder` + `soldAllSessions` (Σ (type,"*").sold ไม่นับรอบยกเลิก) | การ์ดเรียงลง |
| B4 | types #2 | แก้โควตาตั้งต้น ⇒ เลือก ใช้กับรอบใหม่ / รวมรอบที่ยังไม่เริ่ม · ผลตัวอย่าง (n รอบ · ผ่าน · ไม่ผ่าน m + รายการรอบ/ตัวเลข) · บันทึกปิดเมื่อ m > 0 | `setTypeDefaultQuota(typeId, quota, {applyTo: NONE\|FUTURE_OPEN})` + **ตัวอย่างผลแบบไม่เขียน (D8)** | เต็มจอ |
| B4 | types #3 | ไม่ระบุวัน: ใช้ได้กี่วัน (นับจากวันซื้อ) · เข้าได้กี่ครั้ง · ตัวอย่างวัน 3 กรณี · ⚖️ OQ261 | `validDays maxEntries` · ตัวอย่าง = สูตร §8.2 (**D6**) | ฟอร์มเรียงลง |
| B5 | sell #1–#3 | 1 เลือกรอบ (วันนี้/พรุ่งนี้/เลือกวัน · ป้าย "หน้าร้านเหลือ n" / ไม่ขายแล้ว / ร้านปิดขาย) → 2 จำนวนต่อประเภท (เหลือ) → รวม → ชื่อ/เบอร์ → ขาย/จอง · ผลสำเร็จ · หน้าร้านไม่พอ (ตัวเลข) · ออเดอร์ของรอบแบ่งหน้า + ช่องทาง | ต่อรอบ `leftFor.COUNTER[type]` = min(เหลือประเภท, เหลือเพดานหน้าร้าน, เหลือความจุ) + `counterLeft` · `effectiveStatus` · `createOrder{sessionId,lines,buyerName,buyerPhone,markPaid}` → `{orderNo,admissionCount,totalSatang}` · ไม่พอ = **D9** · ออเดอร์ = `listSessionOrders(sessionId,{page})` (**D3**) · `canSell` | สองการ์ดเรียงลง |
| B5 | sell #4–#5 | ไม่ระบุวัน: เลือกช่วง → จำนวน → "ใช้ได้ 1–3 ม.ค. · เข้าได้ 3 ครั้ง" ก่อนกด · สวิตช์ปิด ⇒ ฟอร์มซ่อน+เหตุ | `validFrom validTo maxEntries` ที่จะได้ (**D6**) · `FORBIDDEN reason OPEN_DATED_NOT_ENABLED` | เหมือนกัน |
| B6 | settings #1 | เมนูค่าตั้งร้าน (ตั๋ว + 11 หมวด) · หัว: แม่แบบ · ปรับแล้ว n ข้อ · ชั้น แม่แบบ › ทั้งร้าน › อีเวนต์ · คำอธิบายป้าย · การ์ด 11 หมวด · ป้าย ค่าเริ่มต้น/ปรับแล้ว/นักบัญชี/สคบ./เจ้าของเท่านั้น/ยังไม่มีผล · ⚖️ K7 "ยังไม่มีผลกับใบเสร็จ" · สวิตช์ไม่ระบุวัน + ⚖️ OQ261 | `loadSettingsForm(actor,ctx,{domains:["ticket"],unitType:"TICKET",unitId,scope:"UNIT"})` → `groups[].fields[] {labelTh helpTh value source sourceLabelTh differsFromTemplate templateValue editable lockedReasonTh masked ownerOnly reviewHint reviewAuthorityTh tableSpec options percentScale}` · `templates[]` · `differsCount` · `history` · "ยังไม่มีผล" = **D11** · คีย์ใหม่ `ticket.sell.openDatedEnabled` (a3) | การ์ดเรียงลง เมนูซ่อน |
| B6 | settings #2 | ไม่มีสิทธิ์เงิน + ไม่ใช่เจ้าของ: sell/cancel/tax/agent ล็อก+เหตุ · K14 ซ่อนค่า | `editable=false` + `lockedReasonTh` (สิทธิ์ `ticket.settings.money`) · `masked=true` | เหมือนกัน |
| B6 | settings #3 | ชั้นอีเวนต์: เฉพาะคีย์ที่ตั้งรายอีเวนต์ได้ · ค่าที่ตั้งที่อีเวนต์ + ใช้ค่าทั้งร้าน | `scope` ชั้นรายสินค้า/อีเวนต์ (**D12**) | เหมือนกัน |
| B7 | states #1–#6 | รอบซ้ำเวลา · ช่วงทับ · สร้างเกิน 500 · อีเวนต์ยกเลิก (ป้าย + ดูอย่างเดียว) · ระบบไม่ว่าง · ไม่มีสิทธิ์ (แผงอ่านอย่างเดียว) | รหัส+`details` ทุกคำสั่ง (**D13**) · สิทธิ์ `{canSessions canQuota canTypes canSell canSettings}` (**D7**) | แผง/กล่องเต็มจอ |
| B7 | states #7 | แคตตาล็อก 18 การ์ด ไทย · ทางไปต่อ · อังกฤษ | §4 | การ์ดเรียงลง |
| B8 | checkin #1–#6 | เข้าครั้งเดียว (เหมือนเดิม) · ครั้งที่ 2/3 + จุดนับ + ใช้ได้ถึง · ครั้งสุดท้าย 3/3 · ใช้ครบแล้ว · ยังไม่ถึงวันใช้ · หมดอายุ | `CheckInResult.admission {code typeName buyerName eventName entries maxEntries validTo}` (เพิ่มอย่างเดียว · §8.2) · ผลไม่ผ่าน `NOT_YET` `EXPIRED` `ALREADY` + รายละเอียด (**D10**) · หัวหน้า "เข้าแล้ววันนี้" (**D15**) | เหมือนกัน |
| — | en | B1 B2 B3 B5 B7 B8 ภาษาอังกฤษ | เหมือนข้างบน · ข้อความ §3 | ครบ 3 ขนาด |

## 3. ข้อความ (ร่างคีย์) — ไฟล์ใหม่ `src/messages/{th,en}/ticket.json` (วันนี้จอตั๋วฝั่งร้านเขียนไทยตรงในโค้ด ไม่มีไฟล์ข้อความ · ตัดสินที่ Q6)
| คีย์ (เสนอ) | ไทย | English |
|---|---|---|
| `list.title` · `list.create` · `tabs.{events,checkin,settings}` | ตั๋ว / อีเวนต์ · สร้างอีเวนต์ · อีเวนต์ · เช็กอิน · ค่าตั้งตั๋ว | Tickets / events · Create event · Events · Check-in · Ticket settings |
| `mode.SESSION` · `mode.OPEN_DATED` | แบบรอบเวลา · แบบไม่ระบุวัน | Timed sessions · Open-dated |
| `list.row` | รอบถัดไป {when} · เปิดขาย {n} รอบ · ขายแล้ว {sold} (ถือ {held}) · ยังขายได้ {left} · {types} ประเภท · เริ่ม {price} | next session {when} · {n} sessions on sale · sold {sold} ({held} held) · still for sale {left} · {types} types · from {price} |
| `list.openDatedOff` | ขายไม่ได้ตอนนี้ — ร้านปิด "ขายตั๋วไม่ระบุวัน" ไว้ที่ค่าตั้งตั๋ว | Cannot sell now — open-dated tickets are switched off in ticket settings |
| `create.modeLocked` · `create.openDatedOff` | เลือกได้ตอนสร้างเท่านั้น เปลี่ยนทีหลังไม่ได้ · ยังปิดอยู่ — เจ้าของร้านเปิดได้ที่ ค่าตั้งตั๋ว › การขายตั๋ว | Chosen at creation only · Switched off — the owner can enable it in Ticket settings › Selling |
| `create.typesFromSettings` | ชื่อประเภทมาจากค่าตั้งตั๋ว › ประเภทตั๋วตั้งต้น · กรอกราคาและจำนวนต่อรอบ | Type names come from ticket settings · enter price and quantity per session |
| `law.openDated` | ข้อกฎหมายยังไม่ยืนยัน · บัตรไม่ระบุวันที่หมดอายุแล้วไม่คืนเงิน และนับวันใช้ได้จากวันซื้อ | Not legally confirmed · expired open-dated tickets are not refunded and days count from purchase |
| `tabs.event.{sessions,periods,types,sell}` | รอบ · ช่วงใช้ได้ · ประเภทตั๋ว · ขายหน้าร้าน | Sessions · Validity periods · Ticket types · Sell at counter |
| `stats.{sold,stillForSale,revenue,checkedIn}` | ขายแล้ว · ยังขายได้ · รายได้ (จ่ายแล้ว) · เช็กอิน | Sold · Still for sale · Revenue (paid) · Checked in |
| `range.{today,d7,d14,month,custom}` | วันนี้ · 7 วัน · 14 วัน · เดือนนี้ · เลือกเอง | Today · 7 days · 14 days · This month · Custom |
| `status.{OPEN,CLOSED,CUTOFF,CANCELLED}` | เปิดขาย · ปิดขาย · เลยเวลาปิดขาย · ยกเลิก | On sale · Closed · Sales closed (time) · Cancelled |
| `day.summary` | {n} รอบ · ขาย {sold} · ถือ {held} จาก {cap} | {n} sessions · sold {sold} · held {held} of {cap} |
| `batch.*` | สร้างรอบเป็นชุด · {days} วัน × {times} เวลา = {n} รอบ · สร้างได้ครั้งละไม่เกิน 500 · สร้างแล้ว · ข้าม · มีรอบนี้อยู่แล้ว · ข้าม · ช่วงเวลานี้เคยยกเลิก · ช่วงเวลาที่เคยยกเลิกแล้วสร้างซ้ำที่เวลาเดิมไม่ได้… · กดซ้ำได้ ไม่ทับรอบเดิม | Create sessions in bulk · … · Up to 500 per batch · Created · Skipped · already exists · Skipped · this slot was cancelled · Safe to repeat |
| `panel.timeLocked` · `panel.cancelLocked` · `panel.cancelFinal` | มีคนซื้อแล้ว {n} ใบ จึงแก้เวลาไม่ได้ · การเลื่อนรอบที่มีคนซื้อจะมาในรุ่นถัดไป · …การยกเลิกรอบพร้อมคืนเงินจะมาในรุ่นถัดไป · ยกเลิกแล้วเปิดกลับไม่ได้ | {n} tickets sold, so the time cannot change… · …cancelling with refunds comes later · cannot reopen after |
| `panel.cutoffDefault` · `panel.capHelp` | ตามค่าตั้งร้าน · ปิดเมื่อรอบเริ่ม {time} · ว่าง = ไม่จำกัดรวม | Shop setting · when the session starts {time} · empty = no overall limit |
| `panel.capsHelp` · `panel.pool` · `panel.k11` | เพดาน = ขายได้ไม่เกินเท่านี้จากช่องทางนั้น ไม่ใช่การกันที่ไว้ให้ · ใช้ที่ว่างรวม · ค่าตั้งร้าน {pct}% = {n} | A cap is a maximum for that channel, not seats set aside · Shared pool · Shop setting {pct}% = {n} |
| `group.{WEB,COUNTER,AGENT_PORTAL,OTA}` | หน้าเว็บ · หน้าร้าน · เอเจนซี่ · เว็บขายออนไลน์ภายนอก (= `tableTh` ของ K11) | Website · Counter · Agencies · Outside booking sites |
| `types.*` | โควตาตั้งต้นต่อรอบ · ขายรวมทุกรอบ · ใช้ได้กี่วัน (นับจากวันซื้อ…) · เข้าได้กี่ครั้ง · ใช้กับรอบที่จะสร้างใหม่เท่านั้น · ใช้กับรอบที่ยังไม่เริ่มด้วย · รอบที่ยังไม่เริ่ม {n} · ผ่าน {ok} · ไม่ผ่าน {m} | Default quota per session · Sold across sessions · Valid for (days from purchase) · Entries allowed · New sessions only · Also sessions not started yet · … |
| `sell.*` | 1 · เลือกรอบ · 2 · จำนวนตั๋ว · หน้าร้านเหลือ {n} · ไม่ขายแล้ว · ร้านปิดขายรอบนี้ · รวม · ขาย + รับเงินแล้ว · จองไว้ (ยังไม่จ่าย) (เดิม) · ออก {n} ใบ · {orderNo} · รวม {total} (เดิม) · ใช้ได้ {from} – {to} · เข้าได้ {n} ครั้ง · ออเดอร์ของรอบนี้ | 1 · Choose a session · … · Sell + paid · Reserve (not paid) · {n} tickets issued · … |
| `settings.badge.{default,adjusted,accountant,authority,ownerOnly,notInEffect}` | ค่าเริ่มต้น · ปรับแล้ว · ตรวจกับนักบัญชีของร้าน · ยังไม่ยืนยันกับ สคบ. · เจ้าของร้านเท่านั้น · ยังไม่มีผล | Default · Adjusted · Check with your accountant · Not confirmed with the consumer protection office · Owner only · Not in effect yet |
| `settings.vatNoReceipt` | **ยังไม่มีผลกับใบเสร็จ** · ค่านี้จดไว้กับออเดอร์ตั๋ว แต่ใบเสร็จยังออกแบบเดิม · ร้านที่ยกเว้น VAT ควรตรวจกับนักบัญชีก่อนเลือก | **No effect on receipts yet** · … |
| `checkin.*` | ผ่าน · เข้าครั้งที่ · ครั้งสุดท้าย · ใช้ได้ถึง {date} · เหลืออีก {n} ครั้ง · ใช้ครบ {n} ครั้งแล้ว · ยังไม่ถึงวันใช้ · ใช้ได้ตั้งแต่ {date} · ตั๋วหมดอายุ | Passed · entry · Last entry · Valid until {date} · {n} entries left · All {n} entries used · Not valid yet · Valid from {date} · Ticket expired |

## 4. ข้อความผิดตามรหัส (ภาพ `26-ticket-shop-states` #7 · ตัวเลขจาก `details` เท่านั้น)
| รหัส | หัวข้อ (ไทย) | ทางไปต่อ | English |
|---|---|---|---|
| `CAPACITY_BELOW_SOLD {sold,held}` | ความจุต่ำกว่าที่ขายไปแล้ว (ขาย {sold} + ถือ {held} = {sum}) | ตั้งตั้งแต่ {sum} ขึ้นไป หรือรอให้ที่ถือหมดเวลา | Capacity is below tickets already sold ({sold} sold + {held} held = {sum}). |
| `QUOTA_BELOW_SOLD [{ticketTypeId\|group, sold, held}]` | โควตา {ประเภท/ช่องทาง} ต่ำกว่าที่ขายไปแล้ว | ตั้งตั้งแต่ {sum} ขึ้นไป | The {type/channel} quota is below tickets already sold. |
| `SESSION_HAS_ORDERS` | รอบนี้มีคนซื้อแล้ว แก้เวลาไม่ได้ | แก้ได้เฉพาะเวลาปิดขาย | This session has buyers — its time cannot change. |
| ยกเลิกรอบที่มีคนซื้อ (`setSessionStatus` · รหัสตามใบ a2) | รอบนี้มีคนซื้อแล้ว ยกเลิกไม่ได้ | ปิดขายรอบนี้แทน | This session has buyers — it cannot be cancelled yet. |
| รอบซ้ำเวลา (**ยังไม่มีรหัส · D13**) | มีรอบที่เริ่ม {time} วันเดียวกันอยู่แล้ว | เลือกเวลาอื่น หรือแก้รอบเดิม | A session already starts at {time} on this day. |
| `SESSION_OVERLAP` (+details D13) | ช่วงใช้ได้นี้ทับกับช่วง {from} – {to} | เริ่มช่วงใหม่หลังวันสุดท้ายของช่วงเดิม | This validity period overlaps {from} – {to}. |
| `VALIDATION` (>500) | สร้างได้ครั้งละไม่เกิน 500 รอบ (ช่วงนี้ {n} รอบ) | แบ่งช่วงวันให้สั้นลง | Up to 500 sessions per batch. |
| `VALIDATION reason SESSION_CANCELLED` | รอบนี้ยกเลิกแล้ว แก้ไม่ได้ | สร้างรอบใหม่ที่เวลาเริ่มต่างไป | This session is cancelled. |
| `VALIDATION reason TYPE_NOT_IN_EVENT` · `NOT_FOUND` | ประเภทตั๋วนี้ไม่ได้อยู่ในอีเวนต์นี้ · ไม่พบรอบนี้ | โหลดหน้าใหม่ | … |
| `EVENT_CLOSED` · `SLOT_CLOSED{reason:EVENT_CLOSED}` | อีเวนต์นี้ปิดการขายแล้ว (ข้อความเดิม svc:413) | เปิดขายงานอีกครั้งที่ "สถานะงาน" ถ้ายังไม่ยกเลิก | Sales for this event are closed. |
| `CUTOFF_PASSED` | เลยเวลาปิดขายของรอบนี้แล้ว (ข้อความใบ §8.2) | เลือกรอบถัดไป | Sales for this session have closed. |
| `INSUFFICIENT_ALLOTMENT` (D9) | ที่นั่งหน้าร้านรอบนี้ไม่พอ (เหลือ {n}) | ลดจำนวน หรือเลือกรอบอื่น · ช่องทางอื่นอาจยังว่าง | Not enough counter seats ({n} left). |
| `SOLD_OUT` | ตั๋ว "{ประเภท}" รอบนี้เต็มแล้ว (ข้อความเดิม svc:410) | เลือกรอบอื่น | {type} tickets for this session are sold out. |
| `FORBIDDEN reason OPEN_DATED_NOT_ENABLED` | ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน | เจ้าของร้านเปิดได้ที่ค่าตั้งตั๋ว › การขายตั๋ว | Open-dated tickets are not enabled for this shop. |
| `BUSY` | ระบบกำลังทำรายการอื่นของงานนี้อยู่ ลองใหม่อีกครั้ง | ไม่มีอะไรถูกบันทึก | The system is busy with this event — please try again. |
| `FORBIDDEN` | คุณไม่มีสิทธิ์ทำรายการนี้ | ขอสิทธิ์จากเจ้าของร้าน | You do not have permission for this. |
| `NOT_YET` · `EXPIRED` · `ALREADY` (เช็กอิน · D10) | ยังไม่ถึงวันใช้ · ตั๋วหมดอายุ · ใช้ครบ {n} ครั้งแล้ว | ดูภาพ B8 | Not valid yet · Ticket expired · All {n} entries used |

## 5. ช่องว่างข้อมูล (ภาพต้องใช้ แต่ใบยังไม่กำหนด/บริการยังไม่ส่ง — ไม่ได้แต่งขึ้น · ใช้กำหนด VM รอบ a2)
| # | ภาพ | ขาดอะไร | ทางปิดที่เสนอ |
|---|---|---|---|
| **D1** | B1 · B2 สรุป | นิยาม `openSessions` และ `left` ไม่มีในใบ · `left` = Σquota − sold − held (แบบ `eventSummary`) นับรอบที่ผ่านไปแล้ว + ไม่ดูความจุรอบ ⇒ ตัวเลขใหญ่เกินจริง · `eventSummary` ใช้ในการ์ด "คงเหลือ" เดิมก็มีปัญหาเดียวกัน | `openSessions` = status OPEN และยังไม่ถึง `effectiveCutoff` · `left` = Σ ต่อรอบเหล่านั้นของ min(ความจุ − sold − held, Σ เหลือของประเภท) · ใช้นิยามเดียวใน `loadTicketListVM` และสรุปบน B2 (`stillForSale` + จำนวนรอบ) |
| **D2** | B3 | ช่องทางที่ไม่มีแถว (null,กลุ่ม) ไม่มี `sold/held` (ภาพโชว์ "—") | VM อ่าน `ticket_v2_i1c(...)` ต่อกลุ่มที่ไม่มีแถว (ฟังก์ชันอ่านอย่างเดียว มีใน a1) หรือรับ "—" (Q10) |
| **D3** | B5 · B2 คอลัมน์ออเดอร์ | `listOrders` ทั้งอีเวนต์ `take:200` · ไม่มีช่องทางของออเดอร์ | `listSessionOrders(sessionId,{page,pageSize:20})` → `{rows[{orderNo buyerName buyerPhone qty totalSatang status paidAt group}], total}` · `group` = `orderGroupTx` (hold.channel ถ้ามี `holdId` ไม่งั้น `legacyChannelOf`) · `orderCount` ต่อรอบใน `loadTicketEventVM` |
| **D4** | B3 รอบยกเลิก | `TicketSession` ไม่มี `cancelledAt` (มีแต่ `updatedAt`) ⇒ "ยกเลิกเมื่อ 9 ธ.ค." ไม่มีที่มา | ใช้ `updatedAt` ขณะ status CANCELLED (ปลายทาง ไม่ถูกแก้ต่อ) หรือตัดวันที่ออก |
| **D5** | B2 กล่องสร้าง · B3 ป้ายใต้ช่องทาง | ค่า K11 ที่มีผลต่ออีเวนต์ (%) + ตัวเลขที่ได้ (`floor(pct × ฐาน/100)`) ไม่อยู่ใน VM · `effectiveCutoff` (ค่าตั้ง K2 เมื่อ `cutoffAt` null) | `loadTicketEventVM.k11 {WEB,COUNTER,AGENT_PORTAL,OTA: pct\|null}` + ต่อรอบ `k11Suggest{group:n}` · ต่อรอบ `effectiveCutoff` + `cutoffFromSetting:boolean` |
| **D6** | B4 #3 · B5 #4 | ตัวอย่าง `validFrom/validTo` ก่อนขาย — สูตรอยู่ในบริการ (§8.2) จอต้องคิดซ้ำ | export ฟังก์ชันบริสุทธิ์ «validityOf({now, startsAt, endsAt, validDays})» ใช้ทั้งบริการและจอ (ห้ามสูตรสองที่) |
| **D7** | ทุกจอ | สิทธิ์ `canTypes` ไม่มีคีย์แก้ประเภท (มี `ticket.type.create/delete` · `updateTicketType` ไม่มีสิทธิ์เฉพาะ) · `canSettings` แยก edit/money | VM `perms {canCreate canSessions(ticket.session.edit) canQuota(ticket.quota.edit) canTypes canSell(ticket.order.create) canCheckin canSettings canSettingsMoney}` · ตัดสิน Q8 |
| **D8** | B4 #2 | ตัวอย่างผล `setTypeDefaultQuota(FUTURE_OPEN)` แบบไม่เขียน (n · ผ่าน · ไม่ผ่าน m + รอบ/ตัวเลข) — ใบเลื่อนไป "ตัดสินตอนเทียบภาพ" | ตัวอ่าน «previewTypeDefaultQuota(typeId, quota)» → `{futureOpen:n, fail:[{sessionId startsAt sold held}] (≤ 50) , failTotal}` อ่านไม่ล็อก (ผลจริงตัดสินใต้ล็อกตอนบันทึก) |
| **D9** | B5 #3 | createOrder แปลง `SOLD_OUT` และ `INSUFFICIENT_ALLOTMENT` เป็น "ตั๋ว … เต็มแล้ว" เหมือนกัน (svc:364–365 :409–410) ไม่มีตัวเลข | `CreateOrderResult` ไม่สำเร็จเพิ่ม `code` + `details {group, left}` (เพิ่มอย่างเดียว) · ข้อความ §4 |
| **D10** | B8 | ผลไม่ผ่านมีแค่ `reason code` · `NOT_YET/EXPIRED` ต้องมีวันที่ · `ALREADY` ของบัตรหลายครั้งต้องรู้ `entries/maxEntries` + เวลาเข้าล่าสุด · ข้อความไทยของรหัสใหม่ยังไม่มีในใบ | ผลไม่ผ่านเพิ่ม `admission? {validFrom validTo entries maxEntries lastCheckedInAt}` · ข้อความตาม §4 · `checkedInAt` = ครั้งแรก (ใบ §8.2) ⇒ "เข้าครั้งล่าสุด" ต้องมีที่เก็บแยก หรือตัดออก |
| **D11** | B6 | ป้าย "ยังไม่มีผล" — `SettingsField` ไม่มีช่องบอกว่าคีย์ถูกใช้จริงแล้ว (grep: ใช้จริงเฉพาะ K1 K2 K5 X4 + K7/K4/K6 ลง snapshot เท่านั้น · K8 K9 K10 K13 K14 K15 ไม่มีผู้อ่าน · K11 ใช้ใน a2 · K12 ไม่มีผู้อ่านแต่พฤติกรรมเช็กอินเดิมตรงค่า จึงไม่ติดป้าย) | เพิ่ม `inEffect:false` ในทะเบียน `defs/ticket.ts` ต่อคีย์ + ส่งผ่านฟอร์ม (แตะไฟล์ต้องห้ามกลาง ⇒ ผู้คุมตัดสิน Q5) หรือรายการคงที่ในจอ b2 |
| **D12** | B6 #3 | ชั้นรายอีเวนต์: `loadSettingsForm` ชั้น PRODUCT ใช้ `refsFor` ของสินค้าทริป — ไม่รู้ว่ารับ `TicketEvent.id` ได้ไหม | ตรวจ `refsFor(PRODUCT)` กับอีเวนต์ตั๋ว · ไม่ได้ ⇒ b2 ทำชั้นทั้งร้านอย่างเดียว (Q7) |
| **D13** | B7 #1 #2 | แก้เวลาชน `(eventId,startsAt)` ไม่มีรหัสในใบ (จะเป็น P2002 ดิบ) · `SESSION_OVERLAP` ไม่มี `details` ของช่วงที่ทับ | `SESSION_DUPLICATE {sessionId,startsAt}` · `SESSION_OVERLAP {sessionId,startsAt,endsAt}` |
| **D14** | B6 อังกฤษ · ทุกจอ | ทะเบียนค่าตั้งมีแต่ `labelTh/helpTh/enumLabelsTh/tableTh` · ไม่มีไฟล์ข้อความตั๋วฝั่งร้าน | B6 ไทยอย่างเดียวในรอบนี้ · จออื่นใช้ไฟล์ข้อความใหม่ §3 (Q6) |
| **D15** | B8 หัว · B2 สรุป "เช็กอิน" | `eventSummary.checkedIn` นับตั๋วสถานะ CHECKED_IN ⇒ บัตรหลายครั้งที่ยังเหลือสิทธิ์ไม่ถูกนับ (ใบจดไว้ §8.2) · "เข้าแล้ววันนี้ n ครั้ง" ไม่มีที่มา | นับ Σ `entries` หรือ "ตั๋วที่เข้าแล้วอย่างน้อย 1 ครั้ง" · ตัด "วันนี้" ออกถ้าไม่มีบันทึกรายครั้ง |
- ไม่ใช่ช่องว่าง (มีครบ): แถว (type,"*") และ (null,กลุ่ม) `quota sold held` · `TicketSession` `startsAt endsAt localDate status capacity sold held reserved cutoffAt` · `eventSummary` (ยกเว้น D1 D15) · ประเภท `name nameEn description priceSatang quota active sortOrder` + `validDays maxEntries` (a1 migration) · `loadSettingsForm` ทุกป้ายยกเว้น D11 · รหัสใน §6 ของใบ · `createOrder` ผลสำเร็จ

## 6. การตัดสินใจออกแบบที่ทำเอง
1. แท็บโมดูลเพิ่ม "ค่าตั้งตั๋ว" ต่อจาก อีเวนต์ · เช็กอิน (b2 แตะเมนู) · หน้าอีเวนต์มีแท็บ รอบ · ประเภทตั๋ว · ขายหน้าร้าน (แบบไม่ระบุวัน: "ช่วงใช้ได้" แทน "รอบ") · ปุ่ม "สถานะงาน" รวม 4 ปุ่มเดิมเป็นเมนูเดียว
2. รายการรอบ = ตารางเดียวมีหัววัน · ค่าเริ่ม 14 วัน · 2 วันแรกกางไว้ ที่เหลือพับ · แบ่งหน้าทีละช่วง (ไม่โหลดทั้ง 1,210 รอบ)
3. แผงรอบ = แผงขวาบนคอม · ซ้อนใต้รายการบนแท็บเล็ต · เต็มจอบนมือถือ (รายการซ่อน)
4. ปุ่มที่ทำไม่ได้แสดงปิด + เหตุใต้ปุ่ม (ไม่ซ่อน) เพื่อบอกว่าจะมาในรุ่นถัดไป · ไม่มีสิทธิ์ = ซ่อนปุ่ม + แถบ "ดูได้อย่างเดียว"
5. ⚖️ ทุกข้อเป็นกรอบเส้นประ/กรอบดำ "คำเตือน" ไม่บล็อกการบันทึก · K7 เขียน "ยังไม่มีผลกับใบเสร็จ" ตามใบ · ไม่สัญญาผลต่อลูกค้า
6. ช่องทางใช้ป้ายของทะเบียน K11 (`tableTh`) ทุกจอ เพื่อให้คำตรงกับค่าตั้ง
7. ขายหน้าร้าน "เหลือ" = ที่ขายได้จริงจากหน้าร้าน (min สามชั้น) ไม่ใช่เหลือรวม

## 7. คำถามที่ผู้คุมต้องตัดสิน (พร้อมคำแนะนำ)
| # | คำถาม | แนะนำ |
|---|---|---|
| Q1 | นิยาม "เปิดขาย n รอบ" / "ยังขายได้" (D1) | รอบ OPEN ที่ยังไม่ถึงเวลาปิดขาย · เหลือคิดด้วย min(ความจุ, Σ ประเภท) · ใช้กับการ์ดสรุป B2 ด้วย (แทน "คงเหลือ" เดิม) |
| Q2 | `setTypeDefaultQuota(FUTURE_OPEN)` เมื่อบางรอบไม่ผ่าน: ทั้งหมดหรือไม่ทำเลย หรือทำเฉพาะที่ผ่าน | **ทั้งหมดหรือไม่ทำ** (ตรงกับ `QUOTA_BELOW_SOLD [...]`) + ตัวอย่างผลก่อนกด (D8) + ทางไปต่อ "รอบใหม่เท่านั้น" ตามภาพ |
| Q3 | เวลาที่เคยยกเลิกสร้างซ้ำไม่ได้ (unique) | คงไว้ + ข้อความแนะนำเลื่อนนาที (ภาพ B2) · ไม่เปลี่ยนดัชนีในใบนี้ |
| Q4 | ค่าตั้ง X4 "อักษรนำเลขออเดอร์" = TK แต่ขายหน้าร้านจากจอนี้ได้ `TO-…` เสมอ (§5.3) — เจ้าของร้านจะงง | ใส่คำอธิบายใต้ช่อง X4 "ใช้กับออเดอร์จากหน้าเว็บ/ช่องทางออนไลน์ · ขายหน้าร้านในหน้าอีเวนต์ขึ้นต้น TO" จนกว่าจะรวมเลข (K1.6) |
| Q5 | แสดงป้าย "ยังไม่มีผล" ในค่าตั้งไหม (D11) | **แสดง** — กันเจ้าของร้านเข้าใจผิดว่าตั้งแล้วมีผล · ทำเป็นรายการคงที่ในจอ b2 (ไม่แตะทะเบียนกลาง) แล้วย้ายเข้าทะเบียนเมื่อมีรอบแตะ defs |
| Q6 | ภาษาอังกฤษจอร้าน: สร้าง `messages/{th,en}/ticket.json` ใน b1 หรือคงไทยตรงในโค้ด | สร้างไฟล์ใน b1 (คีย์ §3) · B6 ไทยอย่างเดียวจนทะเบียนมีชื่ออังกฤษ (D14) |
| Q7 | ชั้นค่าตั้งรายอีเวนต์ใน b2 | ทำเฉพาะเมื่อ D12 ยืนยันว่า `loadSettingsForm` รับอีเวนต์ตั๋วได้ ไม่งั้นเลื่อน (ภาพ B6 #3 เก็บไว้เป็นแบบ) |
| Q8 | สิทธิ์แก้ประเภทตั๋ว (`updateTicketType` · ราคา/ชื่อ/เปิดปิด) ไม่มีคีย์ (D7) | แก้โควตาใช้ `ticket.quota.edit` · แก้อื่นใช้ `ticket.type.create` ชั่วคราว (ไม่เพิ่มคีย์ในใบนี้) |
| Q9 | เช็กอินตั๋วแบบรอบเวลาวันนี้ไม่ตรวจวัน/รอบเลย (พฤติกรรมเดิม) — ใช้ตั๋วรอบพรุ่งนี้เข้าวันนี้ได้ | นอกขอบเขต K1.2 · จดหนี้ K1.5 · ไม่วาดในภาพนี้ |
| Q10 | ขาย/ถือของช่องทางที่ไม่มีแถว (D2) | คำนวณใน VM ด้วย `ticket_v2_i1c` (อ่านอย่างเดียว · ช่วยให้ร้านเห็นก่อนตั้งเพดาน) |
| Q11 | "เช็กอิน x/y" และ "เข้าแล้ววันนี้" กับบัตรหลายครั้ง (D15) | นับ "ตั๋วที่เข้าแล้วอย่างน้อย 1 ครั้ง" / ตั๋วทั้งหมด · ตัด "วันนี้" ออกในรอบนี้ |
| Q12 | `markPaid` ยังรับเงินออเดอร์ค้างจ่ายของอีเวนต์ที่ยกเลิก (หนี้ K1.4/K6) — จอ B7 อีเวนต์ยกเลิกควรซ่อนปุ่ม "รับเงินแล้ว" ไหม | ซ่อนปุ่มในจอ (ไม่แก้บริการ) + ข้อความ "งานยกเลิกแล้ว ติดต่อลูกค้าเรื่องคืนเงิน" |
