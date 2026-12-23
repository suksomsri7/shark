# INVENTORY — ระบบโรงแรม (HOTEL) สำหรับแผนทำจอ native

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด · HEAD `2c6318859`) · 23 ธ.ค. 2569
> ไม่ได้รัน build / typecheck / test — ทุกข้อมาจากการอ่านโค้ด เว้นแต่ระบุว่า "อนุมาน"
> ตัวย่อ path: **H/** = `src/app/app/u/[unitSlug]/hotel/` · **C/** = `src/components/hotel/` · **M/** = `src/lib/modules/hotel/` · **A:** = `src/lib/modules/hotel/actions.ts:` (เลขบรรทัด) · **S/** = `src/app/(store)/s/[tenantSlug]/[unitSlug]/hotel/` · **P/** = `src/lib/platform/`
> โครงเอกสารเดียวกับ `INVENTORY-dorm.md` — เรื่องแกนห้องร่วม (rooms core) อ้างผลของเอกสารหอ ไม่ไล่ซ้ำ

## 0. สรุปตัวเลข

| รายการ | จำนวน | วิธีนับ |
|---|---|---|
| หน้าเว็บฝั่งพนักงาน | **22** หน้า (+1 route ส่งออก CSV) | `find H/ -name page.tsx \| wc -l` = 22 · `route.ts` = 1 |
| หน้าฝั่งแขก (สาธารณะ ไม่มี session) | **5** หน้า (+1 route อัปโหลดสลิป) | `find S/ -name page.tsx \| wc -l` = 5 · `route.ts` = 1 |
| การกระทำฝั่งพนักงาน (แถว H### ในข้อ 2.1) | **130** | `grep -c '^| H[0-9]' ไฟล์นี้` |
| — ในนั้นที่แก้ข้อมูล | **68** | แถว H### ที่คอลัมน์ "แก้" ขึ้นต้นด้วย ✔ |
| การกระทำฝั่งแขก (แถว G##) | **9** (แก้ข้อมูล 4) | `grep -c '^| G[0-9]' ไฟล์นี้` |
| server action ที่ export ใน `M/actions.ts` | **73** (ไฟล์เดียว 983 บรรทัด) | `grep -cE '^export async function \w+Action' M/actions.ts` |
| — ในนั้นที่ไม่มีจอใดเรียก | **6** (`createReservationAction` `cancelReservationAction` `recordDepositAction` `refundStayAction` `deleteGuestAction` `forfeitSecurityDepositAction`) | grep ชื่อ action ทุก `.tsx` (ดูข้อสังเกตท้ายข้อ 2.1) |
| REST op ของโรงแรมแบบทะเบียน (`defineOp`) | **0** — ไม่มี `M/api/` | โมดูลที่มีทะเบียน op: account crm hr kanban member pos เท่านั้น |
| REST route รุ่นเดิมที่แตะโรงแรม | **1** (อ่านอย่างเดียว): `GET /api/v1/reservations` | `src/app/api/v1/reservations/route.ts` (54 บรรทัด · ใช้ได้เฉพาะคีย์ full-access รุ่นเดิม) |
| AI tool ของโรงแรม | **1** เขียน (เสนอ): `hotel_create_reservation` · + **1** อ่านข้ามระบบ: `upcoming_schedule` | `src/lib/ai/skills.ts:506-511` · `src/lib/ai/tools.ts:1231,2245` |
| การกระทำพนักงานที่ไม่มี REST op | **129 จาก 130** (H018 ได้บางส่วนจาก route รุ่นเดิม) · ถ้านับเฉพาะตัวแก้ข้อมูล = **68 จาก 68 (100%)** | |
| การกระทำพนักงานที่ AI/MCP ทำไม่ได้วันนี้ | **127 จาก 130** — ทำได้บางส่วน 3 แถว: H027 (เสนอจองแบบง่าย) · H002/H018 (อ่านรายการเข้าพักล่วงหน้า) | |
| สถานะเปิดให้บริการ | **เปิด (available)** ตั้งแต่ commit `2c6318859` (23 ธ.ค. "เจ้าของสั่ง: เปิดให้บริการ") | `src/lib/systems.ts:25` |
| สถานะ RUN สร้างระบบ | **RUN HOTEL (เฟส H · V2) ปิดแล้ว 11/11 (100%)** 8 พ.ย. · ค้างนอกตัวนับ: H2.1–H2.3 ตัวต่อ channel manager เจ้าจริง + หนี้ H.5b | `ledger/SVC-HOTEL-RUN.md:30` |

### 0.1 สถานะการเปิดให้บริการ + V1/V2 (ยืนยันจากโค้ด)

- `src/lib/systems.ts:25` — `{ code: "HOTEL", no: 1, kind: "business", label: "โรงแรม", …, status: "available" } // 23 ธ.ค. (เจ้าของสั่ง): เปิดให้บริการ` · ประวัติไฟล์: `a86bbbf20` (ปิดเป็น coming_soon 10 ระบบ) → `2c6318859` (เปิด POS HOTEL HR คืน)
- **มี V1 กับ V2 แต่เป็นโค้ดชุดเดียว เส้นเดียว** — V1 (ชื่อในโค้ด "P1") = `M/service.ts` (ประเภทห้อง ห้อง จองง่าย เช็กอิน/เอาต์ด่วน) · V2 (เฟส H ของ RUN SVC) = ไฟล์ที่เหลือใน `M/` (booking rates tape folio checkout checkin guest tm30 housekeeping night-audit reports storefront channel/*)
  - ฟังก์ชัน V1 ถูกเปลี่ยนเป็น "ตัวห่อ" ที่เรียกเครื่อง V2: `createReservation` → `createBooking` (`M/service.ts:307-309`) · `checkIn` → `checkInV2Legacy` (`:357-363`) · `checkOut` → `settleAndCheckOut` (`:378-383`) · `cancelReservation` → `cancelBooking` (`:391-392`) ⇒ **ที่ใช้งานจริง = V2** ไม่มีเส้นข้อมูลคู่ขนาน
  - เศษจอ V1 ที่ยังอยู่: หน้า `/hotel/setup` (เพิ่ม/ลบประเภทห้อง-ห้อง แบบฟอร์ม HTML) · ปุ่มเช็คอิน/เช็คเอาท์ด่วนบนหน้าเคาน์เตอร์ `/hotel` · ไฟล์ `H/reservation-form.tsx` (ไม่มีใคร import = โค้ดตาย)
- RUN: `ledger/SVC-HOTEL-RUN.md:15-30` — ใบ H.0–H.10 ✅ ครบ 11 ใบ "**11/11 (100%)** 🏁 · นอกตัวนับ: H2.1–H2.3 ตัวต่อ channel manager เจ้าจริง (รอชื่อจากลูกค้า)" · ข้อสอบ `scripts/qc-svc-h.*` 12 ไฟล์
- `ledger/UAT-HOTEL-V2.md` (ร่าง 8 พ.ย. — ตอนนั้นโค้ดยังอยู่ branch `session/svc`) ระบุ **go-live blocker 5 ข้อ**: (1) ไฟล์ส่วนตัวบน Bunny CDN ยังไม่มี token (รูปบัตร/พาสปอร์ต/ลายเซ็น/สลิป) (2) ปิดวันอัตโนมัติเปิดเป็นค่าเริ่ม (3) Turnstile หน้าจองเว็บยังไม่มีคีย์ (4) OTA เจ้าจริงยังไม่เปิด + หนี้ H.5b (จอง prepaid จาก OTA ถูกเก็บค่าห้องซ้ำที่ folio) (5) คูปองหน้าเว็บจดไว้แต่ไม่หักตอนเช็กเอาต์
  - **ยืนยันจากโค้ดวันนี้:** `grep -ril turnstile src` พบเฉพาะโมดูล forms — หน้าจองโรงแรมยังไม่ใช้ · `grep "H.5b" src` ไม่พบ · **อนุมาน:** blocker (3)(4)(5) ยังเปิดอยู่ · (1) เป็นการตั้งค่า CDN ดูจากโค้ดไม่ได้
- แอปมือถือ: HOTEL มีไอคอนในแถบระบบ (`apps/mobile/src/components/secretary/navSystems.ts:38`) แต่ไม่อยู่ใน `NATIVE_CODES` (`:30` = TEAM, CALENDAR) ⇒ เปิดเป็น WebView

### 0.2 ขอบเขตโมดูล

- `M/` 32 ไฟล์ (16,516 บรรทัดรวม rooms/rental) · facade `M/index.ts` (209 บรรทัด) · UI ใน `C/` 60 ไฟล์ (รวม `hk/` 8 · `channel/` 8) + `src/components/store/hotel/` 9 ไฟล์ (ฝั่งแขก)
- ฐานข้อมูล `prisma/schema/hotel.prisma` 22 model: HotelRoomType HotelRoom HotelReservation **RoomBuilding RoomOccupancy** (แกนร่วมกับหอ) HotelRatePlan HotelSeason HotelHoliday HotelRate HotelRateOverride HotelCancelRule HotelBookingNight HotelFolio HotelFolioItem HotelGuestRecord HotelHousekeepingLog HotelNightAudit ChannelRoomMap ChannelRateMap ChannelAriJob ChannelReservationInbox ChannelInventoryBuffer
- สิทธิ์ `hotel.*` 23 คีย์ (`src/lib/core/permissions.ts:265-288`): reservation.create/checkIn/checkOut/cancel/refund · room.create/delete/setStatus · roomType.create/delete · rates.read/write · settings.edit · booking.manage · folio.post/void · guest.register/viewId · housekeeping · housekeeping.inspect · audit.run · reports.read · channel.manage · + `payments.slip.review` (คิวสลิปกลาง)
- งานเบื้องหลัง (ไม่มีปุ่ม · `P/minute-jobs.ts:556-595,756-770`): `hotel.sweepExpiredHolds` · `hotel-guest-reminder` (อีเมลก่อนเข้าพัก 1 วัน) · `hotel-night-audit` (ปิดวันอัตโนมัติทุก 15 นาที) · `hotel.tm30Sweep` · `hotel.purgeExpiredGuestRecords` (ลบข้อมูลแขกตามอายุ PDPA) · `pushAriJobs` / `resyncAriAll` / `pullAll` (OTA)
- ข้ามระบบ: เงินทุกบาทผ่านบิล POS (มัดจำ · เงินประกัน · เช็กเอาต์ = บิล POS ใบเดียวต้นทาง HOTEL → ลงบัญชีอัตโนมัติ) · ลงห้องจาก POS ร้านอาหาร (`ROOM_CHARGE` · `M/room-charge.ts`) · แจ้งของเสีย → ใบซ่อมของหอ (`dorm.createStaffRepair` · `M/housekeeping.ts:654`) · สลิปมัดจำ → ระบบสลิปกลาง (`src/lib/payment/slip-verify`) · ตั้งค่าผ่านเครื่องยนต์ค่าตั้งกลาง (`src/lib/core/settings` คีย์ `rooms.hotel.*`) · เรียลไทม์บอร์ดแม่บ้าน `GET /api/realtime/hotel-hk-token`
- `src/lib/modules/rental/` = เช่าสินทรัพย์ (UnitType RENTAL) ไม่ใช่โรงแรม — ไม่นับ

---

## 1. ผังเมนู / หน้า

ทุกหน้าเรียก `requireUnit` + ตรวจ `unit.type === "HOTEL"` · ไม่ผ่านสิทธิ์ = 404 · บทบาทในฟิกซ์เจอร์ UAT: เจ้าของ · ผู้จัดการ · หน้าเคาน์เตอร์ · แม่บ้าน · หัวหน้าแม่บ้าน
แถบแท็บ (`H/layout.tsx` + `C/hotel-tabs-shared.ts:11-19`): ปฏิทินห้อง · การจอง · หน้าเคาน์เตอร์ · แม่บ้าน · ราคา · รายงาน · ตั้งค่า — "แม่บ้านล้วน" (มีแค่ `hotel.housekeeping`) เห็นแท็บแม่บ้านแท็บเดียว (`H/layout.tsx:42-44`)
หน้าที่ **ไม่มีแท็บ**: ทะเบียนผู้พัก · ตม.30 · บิลลงห้องยังไม่ผูก · ตั้งค่าห้องพัก (setup) · ปิดวัน · ช่องทาง OTA 3 หน้า (เข้าจากศูนย์เชื่อมต่อ `/app/settings/integrations`)

### 1.1 ฝั่งพนักงาน (22 หน้า)

| # | เส้นทาง (ต่อจาก `/app/u/<slug>`) | ใช้ทำอะไร | ด่านสิทธิ์ของหน้า |
|---|---|---|---|
| P01 | `/hotel` | หน้าเคาน์เตอร์ · วันนี้: KPI 5 การ์ด · ถึงวันนี้ · กำลังพัก · ป้ายค้างปิดวัน · การ์ด ตม.30 | ไม่มีด่านเฉพาะ (แค่เข้าหน่วยได้) · ปุ่มตรวจใน action |
| P02 | `/hotel/calendar?view=week\|2w\|month&from=` | ปฏิทินห้อง (tape chart): ลากย้าย/ยืด · ปิดห้อง | ดู = `reservation.create` \| `booking.manage` \| `housekeeping` · ลาก/ปิดห้อง = `booking.manage` (`H/calendar/page.tsx:28-31`) |
| P03 | `/hotel/reservations` | รายการการจอง + ตัวกรอง + แถบสลิปรอตรวจ + มัดจำรับไม่ครบ | `listBookings` ตรวจเอง · จองใหม่ = `reservation.create` · สลิป = `payments.slip.review` |
| P04 | `/hotel/reservations/new` | วิซาร์ดจอง 3 ขั้น | `hotel.reservation.create` (`:26`) |
| P05 | `/hotel/reservations/[id]` (`?tab=guests` `?tab=money` `?checkout=1`) | รายละเอียดการจอง 4 แท็บ + แผงเช็กอิน/ทะเบียนผู้พัก + บิลระหว่างพัก (folio) + เช็กเอาต์ | `getBooking` ตรวจเอง · ปุ่มตาม `booking.manage` / `reservation.cancel` / `checkIn` / `guest.register` / `guest.viewId` / สิทธิ์ folio |
| P06 | `/hotel/reservations/[id]/folio/print` | พิมพ์รายการบิลระหว่างพัก | สิทธิ์อ่าน folio (`getFolio`) |
| P07 | `/hotel/guests` | ทะเบียนผู้พัก (ร.ร.4 บนจอ) | `guest.register` \| `guest.viewId` \| `checkIn` \| `checkOut` (`:29`) |
| P08 | `/hotel/guests/[guestId]/rr3/print` | พิมพ์บัตรทะเบียนผู้พัก (ร.ร.3) | `guest.register` \| `guest.viewId` \| `checkIn` (`:19`) |
| P09 | `/hotel/guests/rr4/print?from=&to=[&registrar=1]` | พิมพ์ทะเบียนผู้พัก (ร.ร.4) / สำเนานายทะเบียน (เลขเต็ม) | `guest.register` \| `guest.viewId` · เลขเต็ม = `guest.viewId` (`:29,34`) |
| P10 | `/hotel/tm30` | คิวแจ้งที่พักคนต่างด้าว (ตม.30) | `guest.register` \| `guest.viewId` \| `checkIn` · ทำรายการ = `guest.register` (`:20,40`) |
| P11 | `/hotel/folio/unmatched` | คิวบิลลงห้อง (POS) ที่ยังไม่ผูกห้อง | `folio.post` \| `booking.manage` |
| P12 | `/hotel/housekeeping` | แม่บ้าน · งานห้องวันนี้ (มือถือ) | `hotel.housekeeping` (`:23`) |
| P13 | `/hotel/housekeeping/[roomId]` | ทำห้อง 1 ห้อง (เช็กลิสต์ มินิบาร์ แจ้งเสีย ตรวจ) | `hotel.housekeeping` · ตรวจ = `housekeeping.inspect` · ปิดห้อง = `booking.manage` หรือค่าตั้ง `rooms.hotel.hk.canBlock` |
| P14 | `/hotel/housekeeping/logs?from=&to=&roomId=&mine=1` | ประวัติแม่บ้าน | `hotel.housekeeping` (`:53`) |
| P15 | `/hotel/rates` | ราคา 4 แท็บย่อย: ปฏิทินราคา · แผนราคา · ฤดู/วันพิเศษ · กติกา | ดู = `rates.read` · เขียน = `rates.write` (`:35`) |
| P16 | `/hotel/reports?tab=&groupBy=&from=&to=` | รายงาน 6 แท็บ | `hotel.reports.read` (`:40`) |
| P17 | `/hotel/reports/audit[?date=]` | ปิดวัน (night audit) + ประวัติ + เปิดวันซ้ำ | `hotel.audit.run` (`:32`) · เปิดซ้ำ = OWNER/MANAGER |
| — | `/hotel/reports/export?kind=&from=&to=&groupBy=` (GET) | ดาวน์โหลด CSV รายงาน | `reports.read` (หรือ `audit.run` สำหรับ `kind=history`) |
| P18 | `/hotel/settings[?scope=RATE_PLAN\|ROOM_TYPE&id=]` | ตั้งค่าโรงแรม 12 การ์ด × 3 ชั้น (ทั้งโรงแรม/แผนราคา/ประเภทห้อง) | `loadHotelSettings` ตรวจเอง · แก้ = `hotel.settings.edit` |
| P19 | `/hotel/setup` | (V1) ประเภทห้อง + ห้องพัก + สถานะห้อง | ไม่มีด่านหน้า · action ตรวจ `roomType.*` / `room.*` |
| P20 | `/hotel/channels` | ช่องทางขายห้อง (OTA): การ์ดตัวต่อ | `hotel.channel.manage` (`:20`) |
| P21 | `/hotel/channels/[connectionId]` | ตั้งค่าตัวต่อ: แม็ปห้อง · แม็ปแผน+markup · กันห้อง · ทดสอบ ARI · ประวัติ | `hotel.channel.manage` (`:24`) |
| P22 | `/hotel/channels/inbox` | การจองจากช่องทาง: คิว "ต้องจัดห้อง" + inbox | `hotel.channel.manage` (`:21`) |

### 1.2 ฝั่งแขก (สาธารณะ · ไม่มี session · TH/EN · บันทึกแยก — ไม่อยู่ในขอบเขตจอ native ของพนักงาน)

| # | เส้นทาง | ใช้ทำอะไร | ไฟล์ |
|---|---|---|---|
| GP1 | `/s/<tenant>/<unit>/hotel` | ค้นหาห้อง: ราคาตามคืนจริง · เหลือ N ห้อง | `S/page.tsx` |
| GP2 | `…/hotel/book` | ยืนยันการจอง: สรุปราคา · มัดจำ · คูปอง | `S/book/page.tsx` |
| GP3 | `…/hotel/pay/<publicToken>` | จ่ายมัดจำ: นับถอยหลังถือห้อง · QR พร้อมเพย์ยอดล็อก · แนบสลิป | `S/pay/[publicToken]/page.tsx` + `POST S/slip/[publicToken]/route.ts` |
| GP4 | `…/hotel/r/<publicToken>` | สถานะการจอง + ยกเลิกเอง | `S/r/[publicToken]/page.tsx` |
| GP5 | `…/hotel/my` | ดูการจองของฉัน (รหัส + อีเมล) | `S/my/page.tsx` |

ทุกการอ่าน/เขียนฝั่งแขกผ่าน `P/hotel-web` (rate limit ต่อ IP+หน่วย · honeypot · ด่านโดเมนร้าน) · ช่องทางอีเมลถึงแขก = `P/hotel-mail` · **ควรคงเป็นเว็บ**

---

## 2. การกระทำทุกตัว ต่อหน้า (+ คอลัมน์ REST และ AI/MCP = ตารางครอบคลุมของข้อ 3 และ 4)

คอลัมน์ "อ่อนไหว": **ง** = เงิน · **ส** = สิทธิ์/การเข้าถึง · **บ** = ข้อมูลส่วนบุคคล · **ก** = เอกสาร/หน้าที่ทางกฎหมาย (ร.ร.3 ร.ร.4 ตม.30 ใบเสร็จ ใบกำกับ)
คอลัมน์ "แก้": ✔ = เปลี่ยนข้อมูล · – = อ่าน/สถานะในจอ

### 2.1 ฝั่งพนักงาน

| ID | หน้า | ป้ายใน UI | เรียกอะไร (file:line) | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|---|
| H001 | P01 | ลิงก์ "การจอง" / "ตั้งค่า" (ไป P19) | `H/page.tsx:59,62` | – | – | ไม่มี | ไม่มี |
| H002 | P01 | KPI 5 การ์ด (เข้าวันนี้ · ออกวันนี้ · พักอยู่ · แม่บ้าน · สัปดาห์นี้+ADR) + รายการ "ถึงวันนี้" / "กำลังพัก" | `hotelToday` + `dashboardData` `H/page.tsx:32-34` | – | ง บ | ไม่มี | อ่านบางส่วน (`upcoming_schedule` — เฉพาะรายการเช็กอินล่วงหน้า) |
| H003 | P01 | ป้าย "ยังไม่ปิดวัน …" → "ไปหน้าปิดวัน" | `pendingAuditDays` `H/page.tsx:35,73` | – | – | ไม่มี | ไม่มี |
| H004 | P01 | การ์ด "ตม.30 ค้าง N คน · เลยกำหนด N คน" (ลิงก์ P10) | `tm30Queue` `H/page.tsx:40,85` | – | บ ก | ไม่มี | ไม่มี |
| H005 | P01 | "เช็กอิน + ลงทะเบียนผู้พัก →" (ค่าเริ่ม: ต้องลงทะเบียน ร.ร.3 ก่อน) | ลิงก์ P05 `?tab=guests` `H/page.tsx:113` | – | – | ไม่มี | ไม่มี |
| H006 | P01 | เลือกห้อง + "เช็คอิน" (ทางด่วน V1 · แสดงเมื่อปิดบังคับลงทะเบียน) | `checkInAction` A:180 (`H/page.tsx:123`) | ✔ | บ ก | ไม่มี | ไม่มี |
| H007 | P01 | "เช็คเอาท์" → "ยืนยันเช็คเอาท์" (ทางด่วน V1 → `settleAndCheckOut`) | `checkOutAction` A:191 (`H/page.tsx:175`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H008 | P02 | สลับมุมมอง สัปดาห์ / 2 สัปดาห์ / เดือน | ลิงก์ `C/TapeChart.tsx:178-180` (ข้อมูล `tapeChart` `H/calendar/page.tsx:40`) | – | บ | ไม่มี | ไม่มี |
| H009 | P02 | ช่วงก่อนหน้า / ถัดไป / "วันนี้" | ลิงก์ `C/TapeChart.tsx:186-194` | – | – | ไม่มี | ไม่มี |
| H010 | P02 | แตะแถบ → แผ่น "สรุปรายการ" → เปิดรายละเอียดการจอง (แถบสัญญาหอ → ลิงก์ระบบหอ ถ้ามี `dorm.view`) | `C/TapeChart.tsx:346-373` · `C/TapeBar.tsx:45` | – | บ | ไม่มี | ไม่มี |
| H011 | P02 | ลากแถบ (ย้ายห้อง/เลื่อนวัน) หรือปุ่ม "ย้ายห้อง/เลื่อน" (มือถือ) → ดูผล+ราคาใหม่ก่อนยืนยัน | `previewMoveAction` A:581 (`C/MoveConfirmDialog.tsx:36`) | – | ง | ไม่มี | ไม่มี |
| H012 | P02 | ยืนยันย้ายห้อง / เลื่อนวัน | `moveBookingAction` A:554 (`C/MoveConfirmDialog.tsx:56`) | ✔ | ง | ไม่มี | ไม่มี |
| H013 | P02 | ลากขอบขวา (ยืด/ย่นคืน) → ยืนยัน | `resizeBookingAction` A:565 (`C/MoveConfirmDialog.tsx:55`) | ✔ | ง | ไม่มี | ไม่มี |
| H014 | P02 | "ปิดห้อง" → ห้อง · วันเริ่ม · วันจบ · เหตุผล (บังคับ) | `blockRoomAction` A:589 (`C/BlockDialog.tsx:32`) | ✔ | ง (กระทบห้องขาย) | ไม่มี | ไม่มี |
| H015 | P02 | "ปล่อยห้องที่ปิดไว้" (ยืนยันด้วย `window.confirm`) | `releaseBlockAction` A:599 (`C/TapeChart.tsx:126-130`) | ✔ | – | ไม่มี | ไม่มี |
| H016 | P02 | "＋ จองใหม่" (ลิงก์ P04) | `C/TapeChart.tsx:204` | – | – | ไม่มี | ไม่มี |
| H017 | P02 | มือถือ: แถบวันของสัปดาห์ → รายการห้องของวัน | สถานะในจอ `C/TapeChart.tsx:283-326` | – | – | ไม่มี | ไม่มี |
| H018 | P03 | ตัวกรอง สถานะ / แหล่ง / ช่วงวัน / ค้นชื่อ-เบอร์-รหัส | ฟอร์ม GET `C/BookingList.tsx:56-74` → `listBookings` `H/reservations/page.tsx:27` | – | ง บ | บางส่วน: `GET /api/v1/reservations?take=` (ไม่มีตัวกรอง · ข้อ 3) | อ่านบางส่วน (`upcoming_schedule`) |
| H019 | P03 | แบ่งหน้า ก่อนหน้า / ถัดไป (หน้าละ 50) | ลิงก์ `C/BookingList.tsx:141-151` | – | – | ไม่มี | ไม่มี |
| H020 | P03 | แตะรหัสการจอง → P05 | `C/BookingList.tsx:99` | – | – | ไม่มี | ไม่มี |
| H021 | P03 | "จองใหม่" (ลิงก์ P04) | `C/BookingList.tsx:50` | – | – | ไม่มี | ไม่มี |
| H022 | P03 | แถบ "สลิปรอตรวจ N": กรอกเลขอ้างอิงในสลิป + "อนุมัติ" | `decideHotelSlipAction` A:611 (`H/reservations/page.tsx:83-92`) → `slip-verify.decideSlip` | ✔ | ง ก | ไม่มี | ไม่มี |
| H023 | P03 | แถบสลิป: เหตุผล + "ปฏิเสธ" | `decideHotelSlipAction` A:611 (`H/reservations/page.tsx:93`) | ✔ | ง | ไม่มี | ไม่มี |
| H024 | P03 | แถบ "มัดจำรับไม่ครบ N" → เปิดการจอง | `partialDepositsOf` `H/reservations/page.tsx:50,112` | – | ง | ไม่มี | ไม่มี |
| H025 | P04 | ขั้น 1: วันเข้า-ออก · ประเภทห้อง (เหลือ N + ราคารวม) · จำนวนห้อง · "ดูห้องว่าง" | `hotelAvailability.get` + `quoteStay` `H/reservations/new/page.tsx:36-47` (`C/BookingWizard.tsx:127,152`) | – | ง | ไม่มี | ไม่มี |
| H026 | P04 | ขั้น 2: ชื่อ เบอร์ อีเมล ผู้ใหญ่/เด็ก · แผนราคา · แหล่งที่มา · เลขการจองของช่องทาง · หมายเหตุ | สถานะในจอ `C/BookingWizard.tsx:162-217` | – | บ | ไม่มี | ไม่มี |
| H027 | P04 | ขั้น 3: "ยืนยันการจอง" (1 ห้องหรือกลุ่ม) | `createBookingAction` A:380 (`C/BookingWizard.tsx:70`) | ✔ | ง บ | ไม่มี | **เสนอได้บางส่วน**: `hotel_create_reservation` (1 ห้อง · ไม่เลือกแผน/มัดจำ/กลุ่ม — ข้อ 4.2) |
| H028 | P04 | ขั้น 3: รับมัดจำทันที (เงินสด · พร้อมเพย์ · โอน · บัตร) หรือ "รอโอน" (ถือห้อง HOLD) | `takeBookingDepositAction` A:387 (`C/BookingWizard.tsx:88`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H029 | P05 | แท็บ แขก / ห้องและคืน / เงิน / ประวัติ | `getBooking` `H/reservations/[id]/page.tsx:49` (`C/BookingDetail.tsx:196-198`) | – | ง บ | ไม่มี | ไม่มี |
| H030 | P05 | "ยืนยันการจอง" (ไม่รอมัดจำ) | `confirmBookingAction` A:394 (`C/BookingDetail.tsx:316`) | ✔ | ง | ไม่มี | ไม่มี |
| H031 | P05 | "รับมัดจำ" → วิธีรับเงิน + เลขอ้างอิง | `takeBookingDepositAction` A:387 (`C/BookingDetail.tsx:428` · `C/BookingDepositDialog.tsx`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H032 | P05 | "กำหนดห้อง" → เลือกห้อง | `assignRoomAction` A:422 (`C/BookingDetail.tsx:394`) | ✔ | – | ไม่มี | ไม่มี |
| H033 | P05 | "ต่อคืน" → เลือกวันออกใหม่ → "ดูราคา" | `quoteExtendBookingAction` A:450 (`C/BookingDetail.tsx:84,349`) | – | ง | ไม่มี | ไม่มี |
| H034 | P05 | ยืนยันต่อคืน | `extendBookingAction` A:408 (`C/BookingDetail.tsx:362`) | ✔ | ง | ไม่มี | ไม่มี |
| H035 | P05 | "ย่นคืน" → วันออกใหม่ → ยืนยัน | `shortenBookingAction` A:415 (`C/BookingDetail.tsx:374`) | ✔ | ง | ไม่มี | ไม่มี |
| H036 | P05 | "ไม่มา" → "บันทึกว่าแขกไม่มา?" (ริบมัดจำตามนโยบาย) | `markNoShowAction` A:436 (`C/BookingDetail.tsx:403`) | ✔ | ง | ไม่มี | ไม่มี |
| H037 | P05 | "ย้อนสถานะไม่มา" (ผู้จัดการ/เจ้าของ · วันเดียวกัน) | `undoNoShowAction` A:443 (`C/BookingDetail.tsx:412`) | ✔ | ง ส | ไม่มี | ไม่มี |
| H038 | P05 | "ยกเลิก" → แสดงยอดคืนตามขั้นบันได + เหตุผล → ยืนยัน | `cancelBookingAction` A:401 (`C/BookingDetail.tsx:339`) | ✔ | ง | ไม่มี | ไม่มี (มี kind `cancel_reservation` ฝั่งกดยืนยัน แต่ไม่มี tool ใดเสนอ — ข้อ 4.2) |
| H039 | P05 | "ยกเลิกทั้งกลุ่ม" | `cancelBookingAction` A:401 ด้วย `groupId` (`C/BookingDetail.tsx:176,339`) | ✔ | ง | ไม่มี | ไม่มี |
| H040 | P05 | รายการห้องในกลุ่ม → เปิดการจองห้องอื่น | ลิงก์ `C/BookingDetail.tsx:184` | – | – | ไม่มี | ไม่มี |
| H041 | P05 | "เช็กอิน · ลงทะเบียนผู้พัก (ร.ร.3) →" / "แขก · ทะเบียนผู้พัก (ร.ร.3) · ตม.30 →" | ลิงก์ `?tab=guests` `H/reservations/[id]/page.tsx:90` → `checkinView` + `listGuests` `:129` | – | บ | ไม่มี | ไม่มี |
| H042 | P05 (เช็กอิน) | เลือก "ห้องที่เข้าพัก" (ห้องพร้อม/ยังไม่พร้อม) | `assignableRooms` `:129` · `C/RoomPicker.tsx:17-24` | – | – | ไม่มี | ไม่มี |
| H043 | P05 (เช็กอิน) | ฟอร์มผู้พัก (ชื่อ สัญชาติ ชนิด+เลขเอกสาร วันเกิด ที่อยู่ อาชีพ ฯลฯ ตามช่อง ร.ร.3) · "เพิ่มผู้พัก" / "เอาออก" | สถานะในจอ `C/GuestForm.tsx` · `C/CheckinPanel.tsx:245,251` | – | บ ก | ไม่มี | ไม่มี |
| H044 | P05 (เช็กอิน) | "สแกนพาสปอร์ต" (ถ่าย/เลือกรูป → AI เสนอค่า → ติ๊กยืนยัน) | `readIdDocumentAction` A:956 (`C/IdScanButton.tsx:26,42`) · ใช้เครดิต AI · แสดงเมื่อเปิด `rooms.hotel.guest.aiIdReader` | – | บ | ไม่มี | ไม่มี |
| H045 | P05 (เช็กอิน) | ติ๊กยินยอม: เก็บสำเนารูปเอกสาร · สมัคร/ผูกสมาชิก · รับข่าวสาร | ค่าในฟอร์ม `C/CheckinPanel.tsx:255-275` (ส่งพร้อม H046) | – | บ (PDPA) | ไม่มี | ไม่มี |
| H046 | P05 (เช็กอิน) | "เช็กอิน + บันทึกทะเบียนผู้พัก" | `checkInV2Action` A:896 (`C/CheckinPanel.tsx:139,282`) | ✔ | บ ก | ไม่มี | ไม่มี |
| H047 | P05 (เช็กอิน) | "ดูเลขเต็ม" (เลขบัตร/พาสปอร์ต · บันทึกการเปิดดู) | `revealGuestIdAction` A:937 (`C/CheckinPanel.tsx:148,205,221`) | ✔ (AuditLog) | ส บ | ไม่มี | ไม่มี |
| H048 | P05 (เช็กอิน) | แขกลงชื่อบนแท็บเล็ต (ร.ร.3) → "บันทึก" | `signRr3Action` A:944 (`C/CheckinPanel.tsx:156` · `C/SignaturePad.tsx:73`) | ✔ | บ ก | ไม่มี | ไม่มี |
| H049 | P05 (เช็กอิน) | "ลงชื่อบนกระดาษแล้ว" | `signRr3Action` A:944 `method: "PAPER"` (`C/CheckinPanel.tsx:159,302`) | ✔ | ก | ไม่มี | ไม่มี |
| H050 | P05 (เช็กอิน) | "พิมพ์บัตร ร.ร.3 →" (ไป P08) | ลิงก์ `C/CheckinPanel.tsx:308` | – | บ ก | ไม่มี | ไม่มี |
| H051 | P05 (เช็กอิน) | "เพิ่มผู้พักร่วม" → "บันทึกผู้พักร่วม" | `upsertGuestAction` A:917 (`C/CheckinPanel.tsx:163,369`) | ✔ | บ ก | ไม่มี | ไม่มี |
| H052 | P05 (เช็กอิน) | "ย้อนการเช็กอิน" (ต้องมีเหตุผล) | `undoCheckInAction` A:907 (`C/CheckinPanel.tsx:166,389`) | ✔ | ส ก | ไม่มี | ไม่มี |
| H053 | P05 (เช็กอิน) | ขั้น ตม.30 ในแผง: ดาวน์โหลดไฟล์ + บันทึกเลขรับแจ้ง (ไดอะล็อกเดียวกับ P10) | `C/CheckinPanel.tsx:314-330` → `C/Tm30FileDialog.tsx` (H073 H074) | ✔ | บ ก | ไม่มี | ไม่มี |
| H054 | P05 (เช็กอิน) | ขั้น "เงินประกันห้อง" → ไปแท็บเงิน | ลิงก์ `C/SecurityDepositStep.tsx:25` | – | ง | ไม่มี | ไม่มี |
| H055 | P05 (เงิน) | ดูบิลระหว่างพัก: ค่าห้องรายคืน · ลงห้องจาก POS · มินิบาร์/บริการ · ส่วนลด · ภาษี · มัดจำ · คงค้าง | `getFolio` `H/reservations/[id]/page.tsx:60` (`C/FolioPanel.tsx`) | – | ง | ไม่มี | ไม่มี |
| H056 | P05 (เงิน) | "พิมพ์รายการ" (ไป P06) | ลิงก์ `C/FolioPanel.tsx:46` | – | ง | ไม่มี | ไม่มี |
| H057 | P05 (เงิน) | "ลงรายการ" (มินิบาร์ · บริการ · ค่าปรับ · ส่วนลด + จำนวน + ราคา) | `postFolioItemAction` A:484 (`C/PostItemDialog.tsx:29`) | ✔ | ง | ไม่มี | ไม่มี |
| H058 | P05 (เงิน) | "ยกเลิกรายการ" (เหตุผล ≥ 3 ตัวอักษร · สิทธิ์ `folio.void`) | `voidFolioItemAction` A:491 (`C/VoidItemDialog.tsx:20` · `C/FolioItemRow.tsx:29`) | ✔ | ง ส | ไม่มี | ไม่มี |
| H059 | P05 (เงิน) | เงินประกันห้อง: เลือกวิธี+ยอด → "รับเงินประกัน" | `takeSecurityDepositAction` A:513 (`C/SecurityDepositCard.tsx:74`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H060 | P05 (เงิน) | "คืนเงินประกัน" (คืนเต็มผ่าน POS) | `refundSecurityDepositAction` A:520 (`C/SecurityDepositCard.tsx:52`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H061 | P05 (เงิน) | "เช็กเอาต์ · รับ ฿…" → เปิดไดอะล็อก โหลดยอด (บรรทัดบิล · มัดจำที่ใช้ · ยอดต้องจ่าย · กะที่เปิด · ตรวจภาษี) | `prepareCheckoutAction` A:498 (`C/CheckoutDialog.tsx:41`) | – | ง | ไม่มี | ไม่มี |
| H062 | P05 (เงิน) | ในไดอะล็อก: วิธีรับเงิน 4 ปุ่ม หรือ "แยกจ่าย" ≤ 6 แถว · รับเงินมา/เงินทอน · เลขอ้างอิง | สถานะในจอ `C/CheckoutDialog.tsx` · `C/SplitPayEditor.tsx:12-37` | – | ง | ไม่มี | ไม่มี |
| H063 | P05 (เงิน) | ในไดอะล็อก: "ขอใบกำกับภาษีเต็มรูป" → ชนิดผู้ซื้อ ชื่อ เลขผู้เสียภาษี สาขา ที่อยู่ อีเมล + ติ๊กรับทราบคำเตือน | สถานะในจอ `C/CheckoutDialog.tsx` (ส่งพร้อม H065) | – | ง บ ก | ไม่มี | ไม่มี |
| H064 | P05 (เงิน) | ในไดอะล็อก: เงินประกัน "คืนเต็มให้แขก" / "ริบเต็มเป็นค่าเสียหาย (ผู้จัดการ)" + เหตุผล | สถานะในจอ `C/CheckoutDialog.tsx:28,73,272` (ส่งพร้อม H065) | – | ง ส | ไม่มี | ไม่มี |
| H065 | P05 (เงิน) | "เช็กเอาต์ · ปิดบิล POS ใบเดียว" | `settleAndCheckOutAction` A:505 (`C/CheckoutDialog.tsx:80,280`) | ✔ | ง ก บ | ไม่มี | ไม่มี |
| H066 | P06 | พิมพ์รายการบิลระหว่างพัก (คำสั่งพิมพ์ของเบราว์เซอร์ · ไม่ใช่ใบกำกับ) | `getFolio` `H/reservations/[id]/folio/print/page.tsx` | – | ง | ไม่มี | ไม่มี |
| H067 | P07 | กรองช่วงวันเข้า · ค้นชื่อ/4 ตัวท้าย · สถานะ ตม.30 | ฟอร์ม GET `H/guests/page.tsx:80` → `listGuests` `:35` | – | บ ก | ไม่มี | ไม่มี |
| H068 | P07 | ลิงก์ "ตม.30" / "พิมพ์ ร.ร.4" / บัตร ร.ร.3 รายคน / ไปการจอง | `H/guests/page.tsx:48,51,104,111` | – | บ | ไม่มี | ไม่มี |
| H069 | P08 | พิมพ์บัตรทะเบียนผู้พัก (ร.ร.3) + ลายเซ็น + รูปเอกสาร (เฉพาะ `guest.register`) | `rr3Card` `H/guests/[guestId]/rr3/print/page.tsx:20` (`C/Rr3Card.tsx`) | – | บ ก | ไม่มี | ไม่มี |
| H070 | P09 | พิมพ์ทะเบียนผู้พัก (ร.ร.4) ของช่วงวัน (เลข 4 ตัวท้าย) | `rr4Register` `H/guests/rr4/print/page.tsx:36` | – | บ ก | ไม่มี | ไม่มี |
| H071 | P09 | "สำเนานายทะเบียน" (`?registrar=1` · เลขเอกสารเต็ม · AuditLog ต่อแขก) | `rr4RegistrarCopy` `H/guests/rr4/print/page.tsx:36,46` | ✔ (AuditLog) | ส บ ก | ไม่มี | ไม่มี |
| H072 | P10 | ดูคิว ตม.30 (รอแจ้ง / เกินกำหนด) + เลือกหลายคน | `tm30Queue` `H/tm30/page.tsx:21` (`C/Tm30Queue.tsx`) | – | บ ก | ไม่มี | ไม่มี |
| H073 | P10 | "ดาวน์โหลดไฟล์สำหรับอัปโหลด" (CSV · มีเลขหนังสือเดินทางเต็ม) | `tm30ExportAction` A:964 (`C/Tm30FileDialog.tsx:23,69`) | – | ส บ ก | ไม่มี | ไม่มี |
| H074 | P10 | กรอกเลขรับแจ้ง (+แนบหลักฐาน รูป/PDF) → "บันทึก" | `markTm30FiledAction` A:973 (`C/Tm30FileDialog.tsx:53,80-82`) | ✔ | ก | ไม่มี | ไม่มี |
| H075 | P11 | ดูคิวบิลลงห้องที่ยังไม่ผูก (บิล · ยอด · เลขอ้างอิง · เวลา · เหตุผล) | `H/folio/unmatched/page.tsx:21` (`C/UnmatchedChargesList.tsx`) | – | ง | ไม่มี | ไม่มี |
| H076 | P11 | เลือกแขกที่เข้าพักอยู่ → "ผูกกับการจอง…" | `attachRoomChargeAction` A:534 (`C/UnmatchedChargesList.tsx:22,71`) | ✔ | ง | ไม่มี | ไม่มี |
| H077 | P12 | ชิป ของฉัน / ทั้งหมด / เสร็จ + พับ "ห้องอื่น" (อัปเดตสด Ably + poll 15 วิ) | `hkBoard` `H/housekeeping/page.tsx:25` (`C/hk/HkBoard.tsx:40,72,98`) | – | – | ไม่มี | ไม่มี |
| H078 | P12 | แตะการ์ดห้อง → P13 | `C/hk/HkBoard.tsx:94` · `C/hk/HkRoomCard.tsx:13` | – | – | ไม่มี | ไม่มี |
| H079 | P12 | แถบล่าง "แจ้งเสีย" → เลือกห้อง + รูป ≤ 3 + อาการ + แจ้งช่าง/ปิดห้อง | `reportDefectAction` A:793 (`C/hk/HkBoard.tsx:116` · `C/hk/HkDefectDialog.tsx:95,117`) | ✔ | – | ไม่มี | ไม่มี |
| H080 | P12 | แถบล่าง "ฉัน" (ไป P14 `?mine=1`) | `C/hk/HkBoard.tsx:119` | – | – | ไม่มี | ไม่มี |
| H081 | P12,P13 | คิวออฟไลน์ "ส่งอีกครั้ง" (รายการที่ส่งไม่ถึง · idempotencyKey) | `C/hk/HkOfflineQueue.tsx:15-24,115` → ส่งซ้ำ `hkSetStatus/hkFinish/hkInspect/postMinibar` | ✔ | – | ไม่มี | ไม่มี |
| H082 | P13 | "เริ่มทำ" / "รับงานแทน · เริ่มทำ" | `hkStartAction` A:742 (`C/hk/HkRoomSheet.tsx:141`) | ✔ | – | ไม่มี | ไม่มี |
| H083 | P13 | "ยกเลิกเริ่มทำ (ให้คนอื่นทำแทน)" | `hkReleaseAction` A:752 (`C/hk/HkRoomSheet.tsx:133`) | ✔ | – | ไม่มี | ไม่มี |
| H084 | P13 | ติ๊กเช็กลิสต์ทำห้อง (เก็บชั่วคราวในเครื่อง ส่งพร้อม "เสร็จ") | `C/hk/HkChecklist.tsx:11,24` (localStorage) | – | – | ไม่มี | ไม่มี |
| H085 | P13 | มินิบาร์ที่ใช้ + / − (ลงบิลห้องแขกตอนกด "เสร็จ") | `C/hk/HkMinibar.tsx:24,30` → ไปกับ H086 (`postMinibarAction` A:782 ใช้ในคิวออฟไลน์) | – | ง | ไม่มี | ไม่มี |
| H086 | P13 | "เสร็จ · ส่งให้ตรวจ" / "เสร็จ · ห้องพร้อมขาย" | `hkFinishAction` A:762 (`C/hk/HkRoomSheet.tsx:73-79,146`) | ✔ | ง (มินิบาร์เข้า folio) | ไม่มี | ไม่มี |
| H087 | P13 | "ผ่านการตรวจ" (หัวหน้าแม่บ้าน) | `hkInspectAction` A:772 `pass: true` (`C/hk/HkRoomSheet.tsx:155`) | ✔ | ส | ไม่มี | ไม่มี |
| H088 | P13 | "ไม่ผ่าน" + บอกเหตุผล | `hkInspectAction` A:772 `pass: false` (`C/hk/HkRoomSheet.tsx:152`) | ✔ | ส | ไม่มี | ไม่มี |
| H089 | P13 | "สั่งทำใหม่ (ห้องยังไม่เรียบร้อย)" | `hkSetStatusAction` A:732 `to: "DIRTY"` (`C/hk/HkRoomSheet.tsx:161`) | ✔ | – | ไม่มี | ไม่มี |
| H090 | P13 | "แจ้งของเสีย/ของหาย (รูป → ช่าง)" (แจ้งช่าง = ใบซ่อม · ปิดห้อง = BLOCK) | `reportDefectAction` A:793 (`C/hk/HkRoomSheet.tsx:121`) → `dorm.createStaffRepair` / `blockRoom` | ✔ | – | ไม่มี | ไม่มี |
| H091 | P14 | กรองช่วงวัน / ห้อง / ของฉัน (สูงสุด 92 วัน · 500 แถว) | ฟอร์ม GET `H/housekeeping/logs/page.tsx:82` → `hkLogs` `:59` | – | – | ไม่มี | ไม่มี |
| H092 | P15 | แท็บย่อย ปฏิทินราคา / แผนราคา / ฤดู·วันพิเศษ / กติกา + เลือกแผน + เลื่อนช่วง 14 วัน | `loadRatesScreen` `H/rates/page.tsx:38` (`C/RatesScreen.tsx:73`) | – | ง | ไม่มี | ไม่มี |
| H093 | P15 | แตะช่องราคา / "แก้ราคาช่วงวัน" → ประเภท · แผน · ช่วงวัน · ราคา · เหตุผล → "บันทึก" | `setOverrideAction` A:323 (`C/RatesScreen.tsx:116,131,253`) | ✔ | ง | ไม่มี | ไม่มี |
| H094 | P15 | "ล้างราคาแก้มือ" | `clearOverrideAction` A:330 (`C/RatesScreen.tsx:120,207`) | ✔ | ง | ไม่มี | ไม่มี |
| H095 | P15 | "เพิ่มแผนราคา" / "แก้" (ชื่อ · รวมอาหารเช้า · คืนเงินได้ · ขายเว็บ ฯลฯ) → "บันทึก" | `saveRatePlanAction` A:267 (`C/RatesScreen.tsx:306,318,481`) | ✔ | ง | ไม่มี | ไม่มี |
| H096 | P15 | ขั้นบันไดยกเลิกของแผน (เพิ่ม/ลบแถว วันก่อนเข้า × % คืน) | `saveCancelRulesAction` A:281 (`C/RatesScreen.tsx:309,391,396`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H097 | P15 | "เก็บแผนเข้าคลัง" | `archiveRatePlanAction` A:274 (`C/RatesScreen.tsx:325,485`) | ✔ | ง | ไม่มี | ไม่มี |
| H098 | P15 | ตารางราคา (ประเภท × ฐาน/ฤดู/ศ.-ส.) → "บันทึกตารางราคา" | `saveRatesAction` A:316 (`C/RatesScreen.tsx:510,560`) | ✔ | ง | ไม่มี | ไม่มี |
| H099 | P15 | "เพิ่มฤดู" / "แก้" (ชื่อ ช่วงวัน ลำดับ คืนขั้นต่ำ) | `saveSeasonAction` A:288 (`C/RatesScreen.tsx:596,613,628`) | ✔ | ง | ไม่มี | ไม่มี |
| H100 | P15 | "เก็บฤดูเข้าคลัง" | `archiveSeasonAction` A:295 (`C/RatesScreen.tsx:631`) | ✔ | ง | ไม่มี | ไม่มี |
| H101 | P15 | "ใช้วันหยุดไทย" / "เพิ่มวันหยุด" (วัน + ชื่อ) | `saveHolidaysAction` A:302 (`C/RatesScreen.tsx:602,644,672`) | ✔ | ง | ไม่มี | ไม่มี |
| H102 | P15 | ลบวันหยุด | `removeHolidayAction` A:309 (`C/RatesScreen.tsx:655`) | ✔ | ง | ไม่มี | ไม่มี |
| H103 | P15 | แท็บ "กติกา": ลิงก์ไปตั้งค่า (ทั้งโรงแรม / เฉพาะแผน) | `C/RatesScreen.tsx:758,772` | – | – | ไม่มี | ไม่มี |
| H104 | P16 | แท็บ อัตราเข้าพัก / รายได้ / การจอง / ล่วงหน้า 30 วัน / แม่บ้าน / มัดจำ + ช่วงวัน + จัดกลุ่มรายได้ (แหล่ง/แผน/ประเภท) | RSC อ่าน facade `H/reports/page.tsx` (`C/ReportsScreen.tsx:125-164` · `C/reports-shared.ts:8-19`) | – | ง | ไม่มี | ไม่มี |
| H105 | P16 | "ส่งออก CSV" (ต่อแท็บ) | `GET H/reports/export/route.ts:17-67` | – | ง | ไม่มี | ไม่มี |
| H106 | P16 | "ปิดวัน" (ลิงก์ P17 · เฉพาะ `audit.run`) | `C/ReportsScreen.tsx:90` | – | – | ไม่มี | ไม่มี |
| H107 | P17 | ดูตัวอย่างวันที่จะปิด (ไม่มา N · ลงค่าห้อง N คืน · ห้องค้างต่อ) + เลือก "วันเริ่มใช้" (ครั้งแรก) | `auditPreview` `H/reports/audit/page.tsx:39-41` (`C/NightAuditPanel.tsx:57`) | – | ง | ไม่มี | ไม่มี |
| H108 | P17 | "ปิดวัน" → ยืนยัน (ตั้ง "ไม่มา" + ริบมัดจำ + ลงค่าห้อง + freeze KPI) | `closeNightAuditAction` A:831 (`C/NightAuditPanel.tsx:30,127,132`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H109 | P17 | ประวัติวันปิด → "เปิดอีกครั้ง" + เหตุผล (ผู้จัดการ/เจ้าของ) | `reopenNightAuditAction` A:841 (`C/AuditHistory.tsx:31,95,101`) | ✔ | ง ส | ไม่มี | ไม่มี |
| H110 | P17 | ส่งออก CSV ประวัติปิดวัน | ลิงก์ `C/AuditHistory.tsx:49` → route `kind=history` | – | ง | ไม่มี | ไม่มี |
| H111 | P18 | เมนูชั้น: ทั้งโรงแรม / ตั้งเฉพาะแผนราคา / ตั้งเฉพาะประเภทห้อง | ลิงก์ `C/HotelSettings.tsx:59-70` → `loadHotelSettings` `H/settings/page.tsx:25-28` | – | – | ไม่มี | ไม่มี |
| H112 | P18 | การ์ด 12 ใบ → "แก้" → ฟอร์มค่าตั้ง → บันทึก (+ติ๊กรับทราบคำเตือนกฎหมาย) | `saveHotelSettingsAction` A:337 (`C/HotelSettings.tsx:118,145`) | ✔ | ง ก บ | ไม่มี | ไม่มี |
| H113 | P18 | "คืนค่าเริ่มต้น" รายช่อง | `resetHotelSettingAction` A:346 (`C/HotelSettings.tsx:36,181`) | ✔ | ง ก | ไม่มี | ไม่มี |
| H114 | P18 | "ประวัติการแก้" (พับ/กาง) | สถานะในจอ `C/HotelSettings.tsx:84` | – | – | ไม่มี | ไม่มี |
| H115 | P19 | ประเภทห้อง: ชื่อ · รหัส · ความจุ · ราคา/คืน · มัดจำ → "เพิ่ม" | `addRoomTypeAction` A:55 (`H/setup/page.tsx:59-82`) | ✔ | ง | ไม่มี | ไม่มี |
| H116 | P19 | "ลบ" ประเภทห้อง | `removeRoomTypeAction` A:78 (`H/setup/page.tsx:52-54`) | ✔ | – | ไม่มี | ไม่มี |
| H117 | P19 | ห้องพัก: เลขห้อง · ชั้น → "เพิ่มห้อง" | `addRoomAction` A:94 (`H/setup/page.tsx:130-151`) | ✔ | – | ไม่มี | ไม่มี |
| H118 | P19 | เลือกสถานะห้อง → "บันทึก" | `setRoomStatusAction` A:117 (`H/setup/page.tsx:104-120`) | ✔ | – | ไม่มี | ไม่มี |
| H119 | P19 | "ลบ" ห้อง | `removeRoomAction` A:108 (`H/setup/page.tsx:122-124`) | ✔ | – | ไม่มี | ไม่มี |
| H120 | P20 | ดูการ์ดตัวต่อ (สถานะ · ARI ล่าสุด · การจองเข้า 7 วัน) + ป้าย "ต้องจัดห้อง N" | `H/channels/page.tsx:22-43` (`C/channel/ChannelCard.tsx`) | – | – | ไม่มี | ไม่มี |
| H121 | P20 | "ดึงการจองตอนนี้" | `pullNowAction` A:688 (`C/channel/ChannelCard.tsx:22,78`) | ✔ | – | ไม่มี | ไม่มี |
| H122 | P20 | ลิงก์ "ตั้งค่า" ตัวต่อ / "การจองจากช่องทาง" / "ศูนย์เชื่อมต่อ" (เชื่อม-ถอดตัวต่อทำที่นั่น) | `H/channels/page.tsx:32,38,43` · `C/channel/ChannelCard.tsx:75` | – | – | ไม่มี | ไม่มี |
| H123 | P21 | แม็ปประเภทห้อง ↔ รหัสห้องของช่องทาง → "บันทึก" | `saveRoomMapAction` A:647 (`C/channel/RoomMapEditor.tsx:20`) | ✔ | – | ไม่มี | ไม่มี |
| H124 | P21 | แม็ปแผนราคา ↔ รหัสแผน + markup % → "บันทึก" | `saveRateMapAction` A:656 (`C/channel/RateMapEditor.tsx:28`) | ✔ | ง | ไม่มี | ไม่มี |
| H125 | P21 | กันห้องไม่ส่งช่องทาง (buffer ต่อประเภท) → "บันทึก" | `saveBufferAction` A:665 (`C/channel/BufferEditor.tsx:25`) | ✔ | – | ไม่มี | ไม่มี |
| H126 | P21 | "ทดสอบส่ง ARI 7 วัน" (dry-run แสดง payload) | `previewAriAction` A:674 (`C/channel/AriPreview.tsx:20`) | – | ง | ไม่มี | ไม่มี |
| H127 | P21 | ดูประวัติการส่งราคา/ห้องว่าง | `H/channels/[connectionId]/page.tsx:25,42` | – | – | ไม่มี | ไม่มี |
| H128 | P22 | คิว "ต้องจัดห้อง": "ลองอีกครั้ง" | `retryInboundAction` A:699 (`C/channel/NeedsRoomQueue.tsx:23,75`) | ✔ | – | ไม่มี | ไม่มี |
| H129 | P22 | คิว "ต้องจัดห้อง": "ปฏิเสธ" + เหตุผล | `rejectInboundAction` A:709 (`C/channel/NeedsRoomQueue.tsx:36,90`) | ✔ | ง | ไม่มี | ไม่มี |
| H130 | P22 | inbox ทุกสถานะ (อ่านอย่างเดียว) + ลิงก์ปฏิทินห้อง/การจอง | `listInbox` `H/channels/inbox/page.tsx:23` (`C/channel/InboxList.tsx:38,77` · `NeedsRoomQueue.tsx:82`) | – | – | ไม่มี | ไม่มี |

ข้อสังเกตจากการอ่าน (ยืนยันจากโค้ด):
- **action ที่ไม่มีจอเรียก 6 ตัว:** `createReservationAction` A:149 (เรียกจาก `H/reservation-form.tsx` เท่านั้น ซึ่งไม่มีไฟล์ใด import) · `cancelReservationAction` A:201 · `recordDepositAction` A:213 · `refundStayAction` A:224 (**คืนเงินหลังเช็กเอาต์ — มีสิทธิ์ `hotel.reservation.refund` และ facade แต่ไม่มีปุ่ม**) · `deleteGuestAction` A:928 (ลบผู้พักจากทะเบียน) · `forfeitSecurityDepositAction` A:527 (ผูกเป็น prop ที่ `H/reservations/[id]/page.tsx:76` แต่ไม่มี component เรียก — การริบทำผ่านไดอะล็อกเช็กเอาต์ H064 เท่านั้น) → จอ native ควรตัดสินว่าจะเติมปุ่มคืนเงินหลังเช็กเอาต์/ลบผู้พัก/ริบประกันแยกหรือไม่
- หน้า **P11 (บิลลงห้องยังไม่ผูก) ไม่มีลิงก์เข้าจากจอใด** — `grep "folio/unmatched" src` พบแค่ `revalidatePath` (A:478) · เข้าได้ด้วย URL ตรงเท่านั้น
- หน้า P07 (ทะเบียนผู้พัก) เข้าได้ทางเดียวคือจากหน้า ตม.30 (P10) ซึ่งเข้าจากการ์ดบนหน้าเคาน์เตอร์
- หน้า P19 (setup · V1) ไม่ตรวจสิทธิ์ระดับหน้า (ใครเข้าหน่วยได้ก็เห็นรายการห้อง) และแยกจากจอ "ตั้งค่า" V2 (P18) — ไม่มีจอแก้ประเภทห้อง (มี `updateRoomType` ใน `M/service.ts:181` แต่ไม่มี action/ปุ่ม) · อาคาร/ชั้นของแกนร่วม (`rooms.createBuilding` ฯลฯ) โรงแรมไม่มีจอ
- หน้าเคาน์เตอร์ P01 ยังใช้ปุ่มเช็คเอาท์ด่วน V1 (H007) ที่ไม่เปิดไดอะล็อกเลือกวิธีรับเงิน — ต่างจากทาง V2 (H061–H065) · **อนุมาน:** เป็นหนี้ UI ที่ควรรวมเป็นทางเดียวใน native
- จอมือถือของเว็บ: ปฏิทินราคา/ตารางการจองตัดขอบขวา ต้องเลื่อนแนวนอน (หนี้ PARITY ใน `SVC-HOTEL-RUN.md:38,42`)

### 2.2 ฝั่งแขก (บันทึกแยก)

| ID | หน้า | ป้าย/การกระทำ | เรียกอะไร | แก้ | อ่อนไหว |
|---|---|---|---|---|---|
| G01 | GP1 | ค้นหาห้อง (วัน · จำนวนคน) → ราคา + เหลือ N ห้อง | `P/hotel-web` ผ่าน `S/page.tsx` (`src/components/store/hotel/SearchBar.tsx` `RoomTypeCard.tsx`) | – | – |
| G02 | GP2 | กรอกชื่อ อีเมล เบอร์ คูปอง → "จอง" (ถือห้อง HOLD 15 นาที) | `publicCreateHoldAction` `S/actions.ts:31` | ✔ | ง บ |
| G03 | GP3 | ดู QR พร้อมเพย์ยอดล็อก + นับถอยหลัง | `S/pay/[publicToken]/page.tsx` (`DepositPay.tsx` `HoldCountdown.tsx`) | – | ง |
| G04 | GP3 | แนบสลิป (multipart ≤ 5 MB) | `POST S/slip/[publicToken]/route.ts:36` | ✔ | ง |
| G05 | GP3 | แนบสลิปซ้ำ (ทาง action) | `publicAttachSlipAction` `S/actions.ts:66` | ✔ | ง |
| G06 | GP4 | ดูสถานะการจอง (HOLD / รอยืนยัน / ยืนยันแล้ว) | `S/r/[publicToken]/page.tsx` (`StatusCard.tsx`) | – | บ |
| G07 | GP4 | "ยกเลิกการจอง" (เฉพาะจองผ่านเว็บ/LINE) | `publicCancelAction` `S/actions.ts:82` | ✔ | ง |
| G08 | GP5 | ค้นการจองด้วยรหัส + อีเมล | `publicLookupAction` `S/actions.ts:94` | – | บ |
| G09 | GP4 | ลิงก์เพิ่มเพื่อน LINE / กลับหน้าค้นหา | `S/r/[publicToken]/page.tsx` | – | – |

---

## 3. REST API

- **ทะเบียน op (`defineOp` · `src/lib/api/op.ts`) ของโรงแรม = 0** · ไม่มีโฟลเดอร์ `M/api/` · `find src/app/api/v1 -name route.ts` = 38 ไฟล์ ไม่มี `hotel/[...path]`
- **มี 1 route รุ่นเดิม:** `GET /api/v1/reservations?take=` (`src/app/api/v1/reservations/route.ts:11-54` · "Wave6-D")
  - คืน `id unitId code guestName guestPhone checkInDate checkOutDate status roomTypeName` ของ**ทุกหน่วยในร้าน** เรียงเช็กอินล่าสุด · สูงสุด 200 แถว
  - `requireLegacyFullAccessKey` (`:14`) — คีย์ที่มี scope/ผูกระบบใช้ไม่ได้ ⇒ ไม่มีสิทธิ์ละเอียด ไม่มีตัวกรองหน่วย/วัน/สถานะ ไม่มี audit ระดับ op · **ส่งเบอร์โทรแขกเต็ม** (ข้อมูลส่วนบุคคล)
- route อื่นใต้ `src/app/api` ที่แตะโรงแรม: `GET /api/realtime/hotel-hk-token?unitId=` (token Ably ฟังบอร์ดแม่บ้าน · session เว็บ) — ไม่ใช่ API ข้อมูล
- เอกสารแบบ `docs/modules/01-hotel.md` §5 (บรรทัด 683-783) ออกแบบ "API Endpoints" ไว้ 7 หมวด — **ไม่ได้ถูกสร้าง** (ของจริงเป็น server action ทั้งหมด)
- **ตารางครอบคลุม = คอลัมน์ "REST" ของข้อ 2.1: H018 ได้บางส่วน · อีก 129 แถว = "ไม่มี"**

สิ่งที่ต้องทำให้เทียบ kanban/pos (รูปแบบ "ทะเบียนเดียว หลายทางออก"):
1. สร้าง `M/api/` = `op.ts` `registry.ts` `actor.ts` `serialize.ts` `openapi.ts` + `ops/*.ts` — หมวดที่แนะนำ: inventory (ประเภทห้อง/ห้อง/ปิดห้อง) · availability-quote · bookings · checkin-guests · tm30 · folio · checkout · housekeeping · rates · night-audit · reports · settings · channels · slips
2. route รวม `src/app/api/v1/hotel/[...path]/route.ts` + `openapi.json/route.ts`
3. op ห่อ facade เดิมใน `M/index.ts` — action วันนี้บางมาก (แปลง input + ด่านสิทธิ์ + revalidate) · facade V2 รับ `(actor, ctx, input)` และตรวจสิทธิ์/หน่วยซ้ำเองอยู่แล้ว ⇒ งานหลัก = สคีมา zod + serialize (มาสก์เลขเอกสาร 4 ตัวท้ายต้องคงไว้) + scope ของคีย์ API
4. เส้นเงินทุกตัว (มัดจำ ประกัน เช็กเอาต์ ลงรายการ void) ต้องมี `idempotencyKey` ที่ชั้น op (แม่บ้านมีแล้ว · เงินบางตัวพึ่งคีย์ภายใน `hotel-sale-<id>`)
5. ไฟล์: รูปบัตร/พาสปอร์ต (`readIdDocument` · `upsertGuest`) · ลายเซ็น PNG (`signRr3`) · หลักฐาน ตม.30 · รูปของเสีย (FormData) — วันนี้รับ dataURL/FormData ต้องกำหนดทางอัปโหลดของ REST
6. เลิก/แทน `GET /api/v1/reservations` รุ่นเดิมด้วย op ที่มี scope
7. ใส่ `tool: { name, hint }` ให้ op ที่เปิดให้ AI + ขยายสกิล `hotel` (ข้อ 4)

---

## 4. AI tool / MCP

### 4.1 กลไกที่พบจริงในโค้ด (เหมือนเอกสารหอ ข้อ 4.1)

- ทะเบียน tool กลาง `toolRegistry()` (`src/lib/ai/tools.ts`) = tool เขียนมือ + tool ที่สร้างจากทะเบียน op ของ 6 โมดูล (account kanban member crm pos hr) — **โรงแรมไม่อยู่ในกลุ่มหลัง**
- MCP (`src/lib/mcp/tools.ts:1-9` · `src/app/api/v1/mcp/route.ts`) = ทะเบียนเดียวกัน กรองด้วยด่านชุดเดียวกับ `/api/v1/ai/tools/<name>` + ตัดระบบที่ร้านยังไม่เปิด (`skillsForTenant`) + `?skills=` / `?mode=read`
- tool เขียน = "เสนอ" (proposal) → คนกดยืนยันในแอป/เว็บ → `executeProposal` (`src/lib/ai/proposals.ts`) รันจริง
- ระดับต่อระบบของเลขา: `"hotel"` อยู่ใน `AI_MODULES` (`src/lib/ai/secretary/access-rules.ts:17,48` ป้าย "ห้องพัก/โรงแรม")

### 4.2 สิ่งที่มีของโรงแรมวันนี้

| ชื่อ | ชนิด | ทำอะไร | ข้อจำกัด | หลักฐาน |
|---|---|---|---|---|
| `hotel_create_reservation` | เขียน (เสนอ) · สกิล `hotel` (`systems: ["HOTEL"]`) | เสนอจองห้อง: `roomTypeName` (จับคู่ชื่อบางส่วน) `guestName` `guestPhone?` `checkInDate` `checkOutDate` `unitName?` → ยืนยันแล้วเรียก `hotelSvc.createReservation` (ตัวห่อ V1 → `createBooking`) | สถานะ CONFIRMED ทันที · `source: "PHONE"` · 1 ห้อง · **เลือกแผนราคา / จำนวนคน / อีเมล / กลุ่ม / มัดจำ / HOLD ไม่ได้** · ไม่มี tool อ่านห้องว่าง-ราคาให้ถามก่อนเสนอ | `src/lib/ai/tools.ts:1231-1269` · `src/lib/ai/proposals.ts:1114-1146` · `src/lib/ai/skills.ts:506-511` · `src/lib/ai/tool-access.ts:182` |
| `upcoming_schedule` | อ่าน · ข้ามระบบ (นัด + เข้าพัก + วันลา) | รายการ `hotelReservation` ที่ `checkInDate` อยู่ใน N วันข้างหน้า (≤ 50 แถว ไม่รวม CANCELLED) ตามหน่วยที่ผู้ถามเข้าได้ | ด่าน `calendar.event.read` · ข้ามเมื่อระดับ hotel = OFF · ไม่มีห้อง/เงิน/สถานะแม่บ้าน | `src/lib/ai/tools.ts:2245-2330` · `src/lib/ai/tool-access.ts:103` |
| kind `cancel_reservation` | ตัวรันข้อเสนอ (ไม่มี tool เสนอ) | `executeProposal` รองรับยกเลิกการจอง (DESTRUCTIVE ยืนยัน 2 ชั้น) | `grep '"cancel_reservation"' src` พบแค่ `kind-tables.ts` `kind-labels.ts` `proposals.ts:1225` — **ไม่มี tool ใดสร้างข้อเสนอชนิดนี้** = ทางตัน | `src/lib/ai/kind-tables.ts:54,133,203` |

- ปฏิทินเว็บ `/app/calendar` อ่านการเข้าพัก (`src/lib/modules/calendar/service.ts:102`) · ปฏิทินเลขา (`agenda.ts`) ไม่มีแหล่ง hotel (`grep -i hotel agenda.ts` = ไม่พบ)
- **อนุมาน:** บิล POS ที่โรงแรมสร้าง (มัดจำ/เช็กเอาต์) และรายการบัญชี อ่านได้ผ่าน tool ของ POS/บัญชี — ไม่ได้ไล่ยืนยันทีละ tool
- **ตารางครอบคลุม = คอลัมน์ "AI/MCP" ของข้อ 2.1: ทำแทนจอได้บางส่วน 1 แถว (H027) · อ่านบางส่วน 2 แถว (H002 H018) · อีก 127 แถว = "ไม่มี"**

ช่องว่างสำคัญสำหรับ "AI ภายนอกทำได้เท่าคน": ไม่มี tool อ่านห้องว่าง/ราคา (quote) · ไม่มี tool อ่านการจอง 1 ใบ/โฟลิโอ · ไม่มีทางเช็กอิน-เช็กเอาต์-ลงรายการ-ยกเลิก-ย้ายห้อง · ไม่มีงานแม่บ้าน · ไม่มีราคา/ปิดวัน/รายงาน

---

## 5. แอปมือถือวันนี้

- จอ native ของโรงแรม: **ไม่มี** (`apps/mobile/app/(app)/` = business chat crm customers member secretary sessions — ตามเอกสารหอ ข้อ 5)
- `/api/mobile/*` ของโรงแรม: **ไม่มี** (`grep -ril hotel src/app/api/mobile src/lib/mobile` = ไม่พบ)
- จุดที่ "hotel" โผล่ในแอป (`grep -rn -i hotel apps/mobile` = 7 ไฟล์ · ทั้งหมดเป็นป้าย/สี/ไอคอน):
  - ไอคอนระบบ `HOTEL: "key"` (`apps/mobile/src/components/secretary/navSystems.ts:38`) · ป้าย `sec.sys.hotel` (`src/i18n/th.ts:250` `en.ts:249`) · สี (`secretary/sys.ts:33` ใช้โทนเดียวกับ dorm · `LevelGrid.tsx:24` · `theme/light.ts` `dark.ts`)
- วิธีเปิด: HOTEL ไม่อยู่ใน `NATIVE_CODES` (`navSystems.ts:30`) ⇒ `useOpenSystem` เปิด WebView ไปหน้าเว็บ `/app/u/<slug>/hotel…` ด้วย session จาก `/api/mobile/webview-exchange`
- **อนุมาน:** เพราะ HOTEL เป็น `available` ใน `SYSTEM_DEFS` แล้ว หน่วยโรงแรมจึงขึ้นในแถบระบบของแอป (ไม่ได้ยืนยันด้วยการรันจริง) · จอเว็บที่ออกแบบเป็นมือถือ 390 อยู่แล้ว = แม่บ้าน (P12–P14) และหน้าจองฝั่งแขก

---

## 6. จุดที่ยาก/ต่างใน native

| เรื่อง | ทำไมยาก | อ้างอิง |
|---|---|---|
| ปฏิทินห้อง (tape chart) | กริด ห้อง × วัน (7/14/28–31 คอลัมน์) หัวกลุ่มประเภท+ราคา · แถบเริ่ม "กลางวันเข้า" จบ "กลางวันออก" · สี/ลาย 6 แบบ · แถบสัญญาหอ (LEASE) และ BLOCK ปนอยู่ · แถวอัตราเข้าพักรายวัน · เว็บมือถือ **ไม่วาดกริด** เปลี่ยนเป็น "รายการรายวัน" — native ต้องตัดสินว่าจะทำกริดเลื่อน 2 แกน (แท็บเล็ต) + รายการ (โทรศัพท์) | `C/TapeChart.tsx:2-7,221-330` · `C/tape-shared.ts` · `M/tape.ts` (498 บรรทัด) |
| ลากการจอง | เว็บเขียน pointer events เอง (ไม่มีไลบรารี): ลากตัวแถบ = ย้ายห้อง/เลื่อนวัน · ลากขอบขวา = ยืด/ย่น · **ปล่อยแล้วต้องเปิดไดอะล็อกยืนยันเสมอ** พร้อมราคาใหม่จากเซิร์ฟเวอร์ (`previewMove`) · ล้ม = แถบเด้งกลับ · native ต้องใช้ gesture-handler + reanimated และกันชนกับการเลื่อนกริด · โทรศัพท์ควรใช้ทาง "แก้เอง" (เลือกห้อง/วันในแผ่น) เหมือนเว็บ | `C/TapeChart.tsx:84-126` · `C/TapeBar.tsx:54-73` · `C/MoveConfirmDialog.tsx:36-56` |
| บิลระหว่างพัก (folio) | กลุ่มรายการ 5 ชนิด + ภาษี 2 โหมด (รวม/แยก · service charge) + มัดจำที่ใช้ + คงค้าง · ลง/void ตามสิทธิ์ 2 ระดับ · รายการจาก POS ร้านอาหาร (`ROOM_CHARGE`) ไหลเข้าเอง + คิว "ยังไม่ผูกห้อง" | `C/FolioPanel.tsx` · `C/folio-shared.ts` · `M/folio.ts` (576) · `M/room-charge.ts` (291) |
| เช็กเอาต์/รับเงิน | ไดอะล็อกเดียว 290 บรรทัด: โหลดยอดสด → วิธีจ่าย 4 แบบหรือแยกจ่าย ≤ 6 แถว (ยอดรวมต้องพอดี) → เงินทอน → ใบกำกับภาษีเต็มรูป (ข้อมูลผู้ซื้อ + คำเตือนกฎหมายต้องติ๊กรับทราบ) → เงินประกัน คืน/ริบ → **ปิดเป็นบิล POS ใบเดียว** ต้องมีกะ POS เปิด (`posLinked` · `taxOk`) · เงินล้มครึ่งทางต้องไม่ทำซ้ำ | `C/CheckoutDialog.tsx:41-280` · `C/SplitPayEditor.tsx` · `M/checkout.ts` (850) |
| รับเงิน (มัดจำ · ประกัน) | ไม่มี payment gateway — เงินสด/พร้อมเพย์ (QR สถิตยอดล็อก)/โอน/บัตร = "บันทึกว่ารับแล้ว" ผ่านใบรับ POS · สลิปจากเว็บเข้าคิวสลิปกลาง พนักงานกรอกเลขอ้างอิงแล้วอนุมัติ/ปฏิเสธ (อนุมัติบางส่วนได้ → "มัดจำรับไม่ครบ") | `C/BookingDepositDialog.tsx` · `C/SecurityDepositCard.tsx` · `H/reservations/page.tsx:69-119` · `src/lib/payment/slip-verify` |
| ถ่ายบัตร/พาสปอร์ต | เว็บใช้ `<input type="file" capture="environment">` → dataURL → AI อ่าน (ใช้เครดิต · เสนอค่า · **ต้องติ๊กยืนยัน**) · เก็บรูปเฉพาะเมื่อแขกยินยอม (`keepIdImage`) · native ต้องใช้กล้อง + ย่อรูป + อัปแบบไฟล์ · พิจารณาอ่าน MRZ ในเครื่อง (ไม่มีในเว็บ) · เลขเอกสารห้ามค้างใน log/แคช/ภาพหน้าจอ | `C/IdScanButton.tsx:24-42` · `C/GuestForm.tsx:2-5` · `M/guest-id-ai.ts` · `M/guest.ts` (1,144) |
| ข้อมูลส่วนบุคคลของแขก | เลขเอกสารแสดง 4 ตัวท้ายเสมอ · "ดูเลขเต็ม" ต้องมี `hotel.guest.viewId` + ลง AuditLog ทุกครั้ง · รูป/ลายเซ็นเป็นลิงก์ `/api/files` ผูกผู้ดู อายุ ≤ 15 นาที · ลบตามอายุอัตโนมัติ · **blocker เดิม: CDN ยังไม่มี token** | `C/CheckinPanel.tsx:148,205` · `H/guests/[guestId]/rr3/print/page.tsx:8` · `ledger/UAT-HOTEL-V2.md:7` |
| ลายเซ็นแขก (ร.ร.3) | canvas + pointer events → PNG dataURL (ไม่มีไลบรารี) · native ต้องใช้ไลบรารีลายเซ็น + โหมดส่งเครื่องให้แขก (ซ่อนข้อมูลอื่น) · ทางสำรอง "ลงชื่อบนกระดาษแล้ว" | `C/SignaturePad.tsx:73-93` · `C/CheckinPanel.tsx:156-159` |
| เอกสารพิมพ์ 4 แบบ | บัตร ร.ร.3 · ทะเบียน ร.ร.4 (+สำเนานายทะเบียนเลขเต็ม) · รายการ folio · (ใบเสร็จ/ใบกำกับ = ของ POS) — ทั้งหมดเป็น **HTML + คำสั่งพิมพ์ของเบราว์เซอร์ ไม่มีไลบรารี PDF** · native ต้องเลือก WebView พิมพ์ / `expo-print` จาก HTML เดิม / PDF ฝั่งเซิร์ฟเวอร์ · ร.ร.3/ร.ร.4 เป็นแบบตามกฎหมาย (พ.ร.บ.โรงแรม ม.35) ห้ามเพี้ยน | `H/guests/rr4/print/page.tsx:8-12` · `C/Rr3Card.tsx` · `H/reservations/[id]/folio/print/page.tsx:6-7` |
| ตม.30 | ระบบไม่ส่งเอง — ออกไฟล์ CSV (มีเลขพาสปอร์ตเต็ม) ให้พนักงานอัปโหลดเว็บ ตม. แล้วกลับมากรอกเลขรับแจ้ง + แนบหลักฐาน · native ต้องเขียนไฟล์ + แผ่นแชร์ (ไฟล์อ่อนไหว) · นับถอยหลัง 24 ชม. | `C/Tm30FileDialog.tsx:2-4,23,53` · `M/tm30.ts` |
| แม่บ้าน (เหมาะ native ที่สุด) | เว็บเป็นจอมือถืออยู่แล้ว: คิวออฟไลน์ใน localStorage + `idempotencyKey` ทุกการกด + ส่งซ้ำเมื่อออนไลน์ · เช็กลิสต์เก็บในเครื่อง · เรียลไทม์ Ably + poll 15 วิ · รูปของเสีย ≤ 3 (ต้องออนไลน์) · native ต้องย้ายคิวไป storage ของแอป + token เรียลไทม์ทางมือถือ (วันนี้ผูก session เว็บ) + push แจ้งห้องด่วน | `C/hk/HkOfflineQueue.tsx:2-24` · `C/hk/HkRoomSheet.tsx:61-161` · `C/hk/HkBoard.tsx:4,40` · `src/app/api/realtime/hotel-hk-token/route.ts` |
| ราคา | 4 แท็บย่อยในจอเดียว 778 บรรทัด: ปฏิทินราคา ประเภท × 14 วัน (ช่องแก้มือไฮไลต์) · แผนราคา + ขั้นบันไดยกเลิก · ตารางราคาฐาน/ฤดู · ฤดู/วันหยุด · เหมาะแท็บเล็ต — โทรศัพท์ต้องออกแบบใหม่ (เว็บตัดขอบขวา) | `C/RatesScreen.tsx` · `M/rates.ts` (969) · `M/pricing.ts` |
| ตั้งค่า | 12 การ์ด × 3 ชั้น (ทั้งโรงแรม/แผนราคา/ประเภทห้อง) ผูกเครื่องยนต์ค่าตั้งกลาง + คำเตือนกฎหมาย (`ackLegalWarn`) + ประวัติการแก้ · ใช้ตัวสร้างฟอร์มเดียวกับหอ | `C/HotelSettings.tsx` · `C/hotel-settings-shared.ts:19-44` · `M/hotel-settings.ts` |
| ปิดวัน (night audit) | ตัวอย่างก่อนปิด → ปิด = ตั้ง "ไม่มา" + ริบมัดจำ + ลงค่าห้อง + freeze KPI · เปิดซ้ำได้ (ผู้จัดการ) · มีงานอัตโนมัติคู่ขนาน — จอต้องบอกชัดว่าปิดเองหรือระบบปิด | `C/NightAuditPanel.tsx` · `C/AuditHistory.tsx` · `M/night-audit.ts` (797) |
| ช่องทาง OTA | มีแค่ **โครง + ตัวต่อทดสอบ** (ตัวต่อเจ้าจริง H2.1–H2.3 ยังไม่สร้าง) · งานพื้นหลัง push/resync/pull ARI · คิว "ต้องจัดห้อง" เมื่อจองเข้าแล้วห้องเต็ม · หนี้ H.5b prepaid ซ้ำ · **แนะนำคงเป็นเว็บ** ยกเว้นคิว "ต้องจัดห้อง" + แจ้งเตือน | `M/channel/*` (1,559 บรรทัด) · `ledger/SVC-HOTEL-RUN.md:30,52` |
| รายงาน/ส่งออก | กราฟเส้น SVG วาดเอง + ตาราง 6 แท็บ · CSV เป็น route GET (UTF-8 BOM) — native ต้องดาวน์โหลดด้วย session แล้วเปิดแผ่นแชร์ | `C/ReportsScreen.tsx` · `C/ForecastChart.tsx` · `H/reports/export/route.ts` |
| กันจองซ้อน | ห้องว่าง "สูตรเดียว" + guard transaction ฝั่งเซิร์ฟเวอร์ (`claimRoom` · exclusion ระดับฐานข้อมูล) — แอปห้ามคำนวณห้องว่างเอง ต้องถามเซิร์ฟเวอร์ทุกครั้ง และรับผลปฏิเสธแบบ ROOM_TAKEN ให้สวย | `M/availability.ts` · `src/lib/modules/rooms/occupancy.ts:212` |

---

## 7. รายการจอ native ที่เสนอ (ครอบคลุมการกระทำพนักงาน 100%)

ขนาด: **S** ≤ 1 รายการ/ฟอร์มสั้น · **M** = รายการ + แผ่นรายละเอียด/ฟอร์มหลายช่อง · **L** = หลายขั้น/ออฟไลน์/เงิน-กฎหมายหนัก

| # | จอ native | การกระทำที่อยู่ในจอ | ขนาด |
|---|---|---|---|
| N01 | หน้าเคาน์เตอร์วันนี้: KPI + ถึงวันนี้ + กำลังพัก + ป้ายค้างปิดวัน/ตม.30 (รวมทางเช็กอิน-เอาต์ให้เหลือทาง V2) | H001–H007 | M |
| N02 | ปฏิทินห้อง: กริด (แท็บเล็ต) / รายการรายวัน (โทรศัพท์) + แผ่นสรุปแถบ | H008 H009 H010 H016 H017 | L |
| N03 | ย้ายห้อง / เลื่อนวัน / ยืด-ย่น (ลากบนแท็บเล็ต + แผ่นแก้เอง) พร้อมราคาใหม่ก่อนยืนยัน | H011 H012 H013 | L |
| N04 | ปิดห้อง / ปล่อยห้อง | H014 H015 | S |
| N05 | รายการการจอง (ตัวกรอง ค้น แบ่งหน้า) | H018 H019 H020 H021 | M |
| N06 | คิวสลิปมัดจำ + มัดจำรับไม่ครบ (รูปสลิป + เลขอ้างอิง + อนุมัติ/ปฏิเสธ) | H022 H023 H024 | M |
| N07 | จองใหม่ (ตัวช่วย 3 ขั้น: วัน/ห้อง → แขก/แผน → ยืนยัน + มัดจำ) | H025 H026 H027 H028 | L |
| N08 | รายละเอียดการจอง (4 แท็บ + ปุ่มตามสถานะ: ยืนยัน มัดจำ กำหนดห้อง ต่อ/ย่น ไม่มา ยกเลิก กลุ่ม) | H029–H041 | L |
| N09 | เช็กอิน: เลือกห้อง + ลงทะเบียนผู้พัก + สแกนบัตร/พาสปอร์ต + ความยินยอม | H042 H043 H044 H045 H046 | L |
| N10 | หลังเช็กอิน: ลายเซ็น ร.ร.3 (โหมดส่งเครื่องให้แขก) + ผู้พักร่วม + ดูเลขเต็ม + ย้อนเช็กอิน + ขั้น ตม.30/ประกัน | H047–H054 | L |
| N11 | บิลระหว่างพัก (folio): รายการ + ลงรายการ + void + เงินประกัน + พิมพ์/แชร์ | H055–H060 H066 | L |
| N12 | เช็กเอาต์ (ยอด + วิธีจ่าย/แยกจ่าย + ใบกำกับ + ประกัน → ปิดบิล POS) | H061–H065 | L |
| N13 | ทะเบียนผู้พัก (ร.ร.4 บนจอ) + บัตร ร.ร.3 + พิมพ์/แชร์ ร.ร.3-ร.ร.4-สำเนานายทะเบียน | H067–H071 | M |
| N14 | คิว ตม.30 (เลือกหลายคน → ไฟล์ → เลขรับแจ้ง + หลักฐาน) | H072 H073 H074 | M |
| N15 | บิลลงห้องที่ยังไม่ผูก (เติมทางเข้าที่เว็บไม่มี) | H075 H076 | S |
| N16 | แม่บ้าน: งานห้องวันนี้ (ชิป + การ์ด + เรียลไทม์ + คิวออฟไลน์ + แจ้งเสีย) | H077–H081 | L |
| N17 | แม่บ้าน: ทำห้อง (เริ่ม/คืนงาน + เช็กลิสต์ + มินิบาร์ + เสร็จ + ตรวจ + สั่งทำใหม่ + แจ้งของเสียด้วยกล้อง) | H082–H090 | L |
| N18 | ประวัติแม่บ้าน | H091 | S |
| N19 | ราคา: ปฏิทินราคา + แก้ราคาช่วงวัน/ล้าง | H092 H093 H094 | L |
| N20 | ราคา: แผนราคา + ขั้นบันไดยกเลิก + ตารางราคา | H095 H096 H097 H098 | L |
| N21 | ราคา: ฤดู + วันหยุด + กติกา | H099–H103 | M |
| N22 | รายงาน (6 แท็บ + ช่วงวัน + ส่งออก) | H104 H105 H106 | M |
| N23 | ปิดวัน: ตัวอย่าง + ปิด + ประวัติ + เปิดซ้ำ + ส่งออก | H107–H110 | M |
| N24 | ตั้งค่าโรงแรม (12 การ์ด × 3 ชั้น · ฟอร์มจากเครื่องยนต์ค่าตั้ง — ใช้ตัวเดียวกับหอ N23) | H111–H114 | L |
| N25 | ห้องพัก: ประเภทห้อง + ห้อง + สถานะ (แทน setup V1 · ควรใช้จอเดียวกับหอ N26) | H115–H119 | M |
| N26 | ช่องทาง OTA: การ์ดตัวต่อ + คิว "ต้องจัดห้อง" + inbox | H120 H121 H122 H128 H129 H130 | M |
| N27 | ตั้งค่าตัวต่อ OTA: แม็ปห้อง/แผน/กันห้อง/ทดสอบ ARI/ประวัติ (แนะนำ: ปุ่มเปิดเว็บ · ถ้าต้อง native เต็ม = M) | H123–H127 | M |

รวม 27 จอ: S 3 · M 11 · L 13
ตรวจการครอบคลุม: ทุก ID H001–H130 ปรากฏในคอลัมน์ "การกระทำ" อย่างน้อย 1 จอ (ช่วง "H029–H041" ฯลฯ นับรวมทุกตัวในช่วง)

ลำดับที่แนะนำ (อนุมานจากการใช้งานหน้างาน + ความพร้อมของเว็บ): N16 N17 N18 (แม่บ้าน — เว็บเป็นมือถือ + ออฟไลน์อยู่แล้ว) → N01 N05 N08 → N09 N10 N14 (เช็กอิน + กล้อง + ลายเซ็น) → N11 N12 N06 (เงิน) → N07 → N02 N03 N04 (ปฏิทินห้อง) → N13 N15 N23 N22 → N19 N20 N21 N24 N25 → N26 N27

---

## 8. สิ่งที่ใช้ร่วมกับหอพัก (ทำพร้อมกันได้)

| ของร่วม | โรงแรมใช้อย่างไร | หอใช้อย่างไร | ผลต่อแผน native |
|---|---|---|---|
| แกนห้อง `src/lib/modules/rooms/` (`service.ts` 498 · `occupancy.ts` 437) | `claimRoom` / `moveOccupancy` / `resizeOccupancy` / `releaseOccupancy` / `expireHolds` (`M/booking.ts` `checkin.ts` `block.ts` `checkout.ts`) · `setHkStatus` (`M/housekeeping.ts`) · `affectedByOutOfOrder` | `roomBoard` / `availability` / สัญญา = occupancy ชนิด LEASE (`dorm/lease.ts` `home.ts` `moveout.ts`) | REST op ชุด "rooms" (อาคาร ชั้น ห้อง ประเภท สถานะ ห้องว่าง) ควรทำ **ชุดเดียว** ให้สองระบบ |
| ตาราง `HotelRoomType` / `HotelRoom` / `RoomBuilding` / `RoomOccupancy` (`prisma/schema/hotel.prisma`) | ห้อง `rentMode` NIGHTLY | ห้อง `rentMode` MONTHLY (`rooms.effectiveRentMode` · `rentModeAccepts`) | ห้องเดียวกันขายได้ทั้งรายคืน-รายเดือน ⇒ ปฏิทินห้องโรงแรมแสดงแถบสัญญาหอ (`M/tape.ts:36,340` · `C/TapeChart.tsx:372`) |
| จอตั้งค่าห้อง | P19 setup (V1 · ไม่มีอาคาร/ชั้น/แก้ประเภท) | P22 `/dorm/settings/rooms` (อาคาร ชั้น ห้อง ประเภท) | **จอ native เดียว** (หอ N26 = โรงแรม N25) + สลับช่องตาม rentMode |
| ผังห้อง `src/components/rooms/RoomBoard.tsx` | **ไม่ได้ใช้** (โรงแรมใช้ tape chart + บอร์ดแม่บ้าน) — แก้ข้อความในเอกสารหอ 0.2 ที่ว่า "ใช้ `roomBoard()` ทั้งสองระบบ": `grep RoomBoard\|roomBoard` พบผู้ใช้เฉพาะฝั่ง dorm | P01 ผังห้อง | component กริดห้อง native ทำครั้งเดียวได้ แต่โรงแรมต้องการ "กริดเวลา" เพิ่ม |
| เครื่องยนต์ค่าตั้ง `src/lib/core/settings` (คีย์ `rooms.*`) | `rooms.hotel.*` + `rooms.money.rounding` `rooms.locale.docLanguage` `rooms.legal.mode` (`C/hotel-settings-shared.ts:44`) | `rooms.lateFee.*` ฯลฯ + คีย์ร่วมเดียวกัน | ตัวสร้างฟอร์มค่าตั้ง native **ตัวเดียว** (หอ N23 = โรงแรม N24) · op settings ชุดเดียว |
| ใบซ่อม | แจ้งของเสีย → `dorm.createStaffRepair` (`M/housekeeping.ts:654`) | แจ้งซ่อม P16/P17 | จองานซ่อมของช่าง (หอ N19/N20) ใช้กับงานจากโรงแรมได้เลย |
| ระบบสลิปกลาง `src/lib/payment/slip-verify` | สลิปมัดจำจากเว็บ domain HOTEL (H022 H023) | สลิปค่าเช่า (หอ N12) | จอตรวจสลิป native ตัวเดียว ต่าง domain |
| ลายเซ็นบนจอ | `C/SignaturePad.tsx` ("แบบลายเซ็นสัญญาหอ") | ลายเซ็นรับพัสดุ `DormParcels.tsx` | component ลายเซ็น native ตัวเดียว |
| กล้อง + AI อ่านรูป (เสนอ → คนยืนยัน · ใช้เครดิต) | อ่านบัตร/พาสปอร์ต (`M/guest-id-ai.ts`) | อ่านเลขมิเตอร์ (`dorm/meter-ai.ts`) | โครงเดียว: ถ่าย → ย่อ → อัป → ข้อเสนอ → ติ๊กยืนยัน |
| คิวออฟไลน์ + idempotencyKey | แม่บ้าน (`C/hk/HkOfflineQueue.tsx`) | จดมิเตอร์ (`dorm/meter-queue.ts`) | ชั้นคิวออฟไลน์ native ตัวเดียว |
| เอกสารพิมพ์ HTML (ไม่มีไลบรารี PDF) | ร.ร.3 ร.ร.4 folio | สัญญา ใบแจ้งหนี้ ใบกำกับ หนังสือบอกเลิก | ตัดสินวิธีพิมพ์/PDF ครั้งเดียวใช้ทั้งสองระบบ |
| ไฟล์ส่วนตัว `/api/files` (ลิงก์ผูกผู้ดู ≤ 15 นาที) + blocker CDN token | รูปบัตร ลายเซ็น หลักฐาน | รูปห้อง สัญญา สลิป | ทางส่ง session/โทเคนไปกับคำขอรูปของแอป ทำครั้งเดียว |
| เงินผ่าน POS + สะพานบัญชี | บิล POS ต้นทาง HOTEL | ใบแจ้งหนี้/ใบเสร็จผ่าน `dorm/account-bridge` | ต่างเส้นกัน (โรงแรม = POS · หอ = บัญชีตรง) — **ไม่ร่วม** |
| กฎหมาย/โหมดกฎหมาย `rooms.legal.mode` | ร.ร.3/ร.ร.4/ตม.30 · ภาษีโรงแรม | สัญญา สคบ. · ค่าน้ำไฟ | โครงคำเตือน+รับทราบร่วม · เนื้อหาต่าง |
| RUN/แบบ | `ledger/DESIGN-DORM-HOTEL.md` · `SVC-CORE-CONTRACT.md` · `SVC-MASTER-PLAN.md` (เฟส R0 แกนร่วม → D หอ → H โรงแรม) · ภาพ `ledger/design-dorm/` | เดียวกัน | แผน native ควรมีเฟส "R0-native" (rooms op + component ร่วม) ก่อนแยกสองระบบ |

ข้อต่างที่ทำให้รวมไม่หมด: สถานะเปิดบริการ (HOTEL = available · DORM ไม่อยู่ใน `SYSTEM_DEFS`) · หน่วยเวลา (คืน vs เดือน) · โรงแรมมี tape chart / folio / night audit / OTA / ทะเบียนผู้พัก ที่หอไม่มี · หอมีมิเตอร์ / รอบบิล / ย้ายออก / พัสดุ / พอร์ทัล LINE ที่โรงแรมไม่มี

---

## 9. สิ่งที่ยังไม่ได้ยืนยัน

- ไม่ได้รันระบบ — ไม่ได้ดูหน้าจอจริง · ป้ายปุ่มหลายตัวอ่านจาก grep เป็นช่วง ๆ (ไม่ได้เปิดทุกบรรทัดของ `C/` 8,139 บรรทัด — โดยเฉพาะ `RatesScreen.tsx` `GuestForm.tsx` `HkBoard.tsx` `ReportsScreen.tsx`) ⇒ อาจมีปุ่มย่อย/ตัวเลือกในฟอร์มที่ไม่ได้แยกเป็นแถว
- go-live blocker 5 ข้อใน `UAT-HOTEL-V2.md` ถูกปิดก่อนเปิดบริการ 23 ธ.ค. หรือยัง — ยืนยันได้แค่ว่า Turnstile ยังไม่อยู่ในโค้ดโรงแรม · เรื่อง CDN token / คำตอบเจ้าของ (Q-H7-1 ฯลฯ) ดูจากโค้ดไม่ได้
- มีร้านจริงที่มีหน่วย HOTEL ใน prod หรือไม่ · backfill ข้อมูล V1 → V2 รันบน prod แล้วหรือยัง (`rooms.backfillHotelOccupancy`) — ดูจากโค้ดไม่ได้
- จำนวน AI tool ทั้งระบบไม่ได้นับ (ต้องรัน `toolRegistry()`); ยืนยันได้แค่ tool ที่ชื่อ/สกิล/อ่านตารางโรงแรม
- `hotel_create_reservation` เรียกผ่าน MCP จากภายนอกได้จริงหรือถูกด่านคีย์ตัด — อ่านแค่ทะเบียน (`tool-access.ts:182` `skills.ts:506`) ไม่ได้ไล่ `generalToolGate` ทุกเงื่อนไข
- ทางอ้อมผ่าน tool ของ POS/บัญชี (ข้อ 4.2) เป็นการอนุมาน
- หน่วยโรงแรมขึ้นในแถบระบบของแอปมือถือจริงหรือไม่ (ข้อ 5) เป็นการอนุมานจาก `SYSTEM_DEFS`
- พฤติกรรมอีเมลถึงแขก (`P/hotel-mail`) และด่านฝั่งแขก (`P/hotel-web`) อ่านแค่หัวไฟล์/คอมเมนต์ของหน้า
