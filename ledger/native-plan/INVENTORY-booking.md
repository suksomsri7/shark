# INVENTORY — ระบบ "จองคิว" (Booking + บัตรคิว V2)

สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด) · 23 ธ.ค. 2569
ไม่ได้รัน build / typecheck / test — ทุกตัวเลขมาจาก `grep` / `wc` / `find` บนไฟล์จริง
เครื่องหมาย: **[อ่านโค้ด]** = ยืนยันจากการเปิดไฟล์ · **[อนุมาน]** = สรุปจากชื่อ/คอมเมนต์ ยังไม่ได้ไล่ถึงปลายทาง

ตัวย่อไฟล์ที่ใช้ในตาราง

| ย่อ | ไฟล์ |
|---|---|
| AB | `src/lib/actions/booking.ts` |
| AL | `src/lib/actions/booking-line.ts` |
| AC | `src/lib/actions/booking-calendar.ts` |
| AD | `src/lib/actions/booking-devices.ts` |
| AS | `src/lib/actions/booking-settings.ts` |
| CS | `src/lib/core/settings/actions.ts` |
| QA | `src/lib/modules/queue/actions.ts` |

---

## 0. ตัวเลขรวม (ข้อ 8)

| รายการ | จำนวน | หมายเหตุ |
|---|---|---|
| หน้าเว็บฝั่งร้าน (`page.tsx`) | **13** | booking 11 (รวม `setup` ที่เป็น redirect) + queue 2 · `/booking` มี 2 โหมดในไฟล์เดียว · `/booking/mine` มีแผ่น "เสร็จงาน" ซ้อนอยู่ (`?finish=`) |
| หน้าเว็บฝั่งลูกค้า/อุปกรณ์หน้าร้าน | **9** | + 1 route `.ics` + 2 route `/api/store/**` |
| action ฝั่งร้าน (แถวในข้อ 2) | **84** | BK 63 + Q 21 |
| — ในนั้นเปลี่ยนข้อมูล | **71** | ที่เหลือ 13 = ดูข้อมูล / พรีวิว / ลิงก์ / คัดลอก |
| REST op เฉพาะระบบนี้ (`/api/v1`) | **2** | `GET` ทั้งคู่ (อ่านอย่างเดียว) · ไม่มี `/api/v1/booking` · ไม่มีทะเบียน op |
| AI tool ของสกิล `booking` | **30** | อ่าน 14 · เสนอ (เขียน) 16 |
| action เปลี่ยนข้อมูลที่ **ไม่มี REST op โดยตรง** | **71 / 71** | REST เขียนโดยตรง = 0 |
| action เปลี่ยนข้อมูลที่ **ไม่มีทาง AI/MCP เลย** | **52 / 71** | ทำได้เต็ม 16 · ทำได้บางส่วน 3 |
| สถานะระบบ | **เปิดใช้** | `BOOKING` และ `QUEUE` = `status: "available"` ใน `src/lib/systems.ts:28-29` [อ่านโค้ด] |

วิธีนับ: `grep -c '^| BK-'` / `'^| Q-'` บนไฟล์นี้ · REST = `find src/app/api/v1/{appointments,queue} -name route.ts` · AI tool = รายชื่อใน `src/lib/ai/skills.ts:477-490`

---

## 1. ผังเมนู / หน้า

### 1.1 ฝั่งร้าน — หน่วยชนิด `BOOKING` (`src/app/app/u/[unitSlug]/booking/**`)

แท็บบน (`layout.tsx:43-52`): คิววันนี้ · [ปฏิทินนัด · ของฉัน — เฉพาะหน่วยที่เปิด "คิวแถวเดียว"] · <คำเรียกผู้ให้บริการ> · บริการ · เวลาทำการ · ตั้งค่า
ทุกหน้าเข้าด้วย `requireUnit(unitSlug)` (สมาชิกร้านที่เข้าถึงสาขานี้ได้) แล้วกรองเพิ่มตามตาราง

| # | เส้นทาง | ใช้ทำอะไร | ใครเห็น [อ่านโค้ด] |
|---|---|---|---|
| P1a | `/booking` (โหมดแถวเดียว) | จอ "คิววันนี้" — แถวรอ · กำลังทำ · ข้าม · สิ่งที่ต้องทำ · รับ walk-in · คิวมัดจำ · รีเฟรชทุก 5 วิ | `lineAccess().view` = ถือคีย์ใดคีย์หนึ่งใน `booking.queue.operate / checkin / walkin.create / job.run / job.runAny / appointment.setStatus` (`line-access.ts:14-24`) · ไม่ผ่าน = 404 (`page.tsx:93`) |
| P1b | `/booking` (ร้านเดิม ไม่เปิดแถวเดียว) | "รายการนัด" วันนี้ + ยอดขายวันนี้ + คิวมัดจำ | ทุกคนที่ผ่าน `requireUnit` · ปุ่มถูกกันที่ action (`AB` → `assertBookingActionAllowed`) |
| P2 | `/booking/calendar` | ปฏิทินนัด วัน/สัปดาห์ · ตามคน/ตามห้อง · ลากย้าย · จองให้ลูกค้า · การ์ดนัด | `loadCalendar` คืน null = 404 (ร้านเดิม / ดูไม่ได้) `calendar/page.tsx:40` |
| P3 | `/booking/day` | ปฏิทินรายวันตามคน อ่านอย่างเดียว (ไม่มีลิงก์จากแท็บ) | `lineAccess` · null = 404 |
| P4 | `/booking/mine` | มือถือช่าง "ของฉัน" + แผ่น "เสร็จงาน" (`?finish=<เลขบัตร\|รหัสนัด>&add=`) | `lineAccess().view` · แผ่นเสร็จงานต้องผ่าน `authorizeServiceBillOp` (`mine/page.tsx:42`) |
| P5 | `/booking/staff` | ตารางผู้ให้บริการ + ค่าตั้งการรับงานรายคน + ห้อง/เตียง/อุปกรณ์ + ติ๊กใครรับคิว | `loadBookingSettingsPage(page:"staff")` คืน null = 404 [อนุมาน: คีย์ `booking.settings.edit` หรือสิทธิ์ดูค่าตั้ง — ไม่ได้ไล่ใน `settings-model.ts`] |
| P6 | `/booking/services` | ตารางบริการ + วิธีจองรายบริการ + ใครทำได้/ราคารายคน + เปิดรับจองจากแคตตาล็อก | เหมือน P5 (`page:"services"`) |
| P7 | `/booking/hours` | เวลาทำการรายสัปดาห์ + วันหยุด/เวลาพิเศษ | ทุกคนที่ผ่าน `requireUnit` · บันทึกต้อง `booking.hours.set` |
| P8 | `/booking/settings` | แม่แบบประเภทร้าน + นโยบายการจองและคิวทุกข้อ | เหมือน P5 (`page:"policy"`) |
| P9 | `/booking/settings/messages` | ข้อความแจ้งเตือน · ค่าตั้งจอทีวี/ตู้/บัตร · ชุดสิทธิ์ผู้ใช้ | เหมือน P5 (`page:"messages"`) |
| P10 | `/booking/devices` | จัดการจอทีวี · ตู้รับบัตร + ค่าตั้งรายเครื่อง | ต้องมี `booking.devices.manage` (`devices/page.tsx:26`) |
| P11 | `/booking/setup` | redirect ไป `/booking/services` | — |

### 1.2 ฝั่งร้าน — หน่วยชนิด `QUEUE` (`src/app/app/u/[unitSlug]/queue/**`)

| # | เส้นทาง | ใช้ทำอะไร | ใครเห็น |
|---|---|---|---|
| P12 | `/queue` | กระดานบัตรคิว: QR รับบัตร · ออกบัตร · เคาน์เตอร์ · แถวรอ · ที่ข้าม · รีเฟรชอัตโนมัติ | `requireUnit` + `unit.type === "QUEUE"` (หน่วย BOOKING ที่เปิดแถวเดียวถูก redirect ไป `/booking` — `queue/page.tsx:42`) · ปุ่มกันด้วย `queue.*` ราย action |
| P13 | `/queue/setup` | ประเภทคิว · เคาน์เตอร์ · จอ TV | เหมือน P12 |

### 1.3 ฝั่งลูกค้า / อุปกรณ์หน้าร้าน (ไม่ต้องล็อกอิน — **ไม่อยู่ในขอบเขตทำ native ฝั่งร้าน**)

| # | เส้นทาง | ใช้ทำอะไร | action [อ่านโค้ด] |
|---|---|---|---|
| C1 | `/s/[tenantSlug]/[unitSlug]` | จองออนไลน์ 3 ขั้น (บริการ → คน/วัน/เวลา → ยืนยัน) + คิวรอ "แจ้งฉันถ้ามีคนยกเลิก" | `POST /api/store/[t]/[u]/book` (`bookOnline`) · `GET /api/store/[t]/[u]/slots` · `joinWaitlistAction` / `leaveWaitlistAction` (`waitlist-actions.ts:25,38`) |
| C2 | `/s/[t]/[u]/remote` | รับบัตรคิวจากมือถือ (หน่วย BOOKING แถวเดียว) | `takeRemoteTicketAction` (`remote/actions.ts:25`) |
| C3 | `/bq/m/[token]` | ลิงก์จัดการนัด: ยกเลิก · เลื่อน · ส่งสลิปมัดจำ · ยกเลิกสาย · ดาวน์โหลด `.ics` | `cancelBookingAction` `rescheduleBookingAction` `submitDepositSlipAction` `lateCancelBookingAction` (`bq/m/actions.ts:31,38,53,70`) |
| C4 | `/bq/t/[token]` | หน้าบัตรคิวของลูกค้า (รีเฟรช 15 วิ): ขอเลื่อนคิว · ยกเลิกบัตร | `deferTicketAction` `cancelTicketAction` (`bq/actions.ts:54,60`) |
| C5 | `/bq/kiosk/[token]` | ตู้รับบัตร: เช็กอิน · รับ walk-in · พิมพ์บัตร (`window.print`) · QR | `kioskCheckInAction` `kioskWalkInAction` (`bq/actions.ts:31,40`) |
| C6 | `/bq/tv/[token]` | จอทีวีหน้าร้าน (รีเฟรช 5 วิ) | อ่านอย่างเดียว |
| C7 | `/s/[t]/[u]/queue` | รับบัตรคิวออนไลน์ (หน่วย QUEUE) | `issuePublicTicketAction` (`queue/actions.ts:16`) |
| C8 | `/s/[t]/[u]/queue/t/[publicToken]` | สถานะบัตรคิวของลูกค้า (รีเฟรช 18 วิ) | อ่านอย่างเดียว |
| C9 | `/s/[t]/[u]/queue/display/[displayToken]` | จอ TV ของหน่วย QUEUE (รีเฟรช 4 วิ) | อ่านอย่างเดียว |

---

## 2. action รายหน้า + ความครอบคลุม REST / AI (รวมข้อ 2 · 3 · 4 ไว้ในแถวเดียวกัน)

คอลัมน์ **REST** = op ใน `/api/v1` ที่ทำสิ่งเดียวกันได้โดยตรง
คอลัมน์ **AI/MCP** = `ได้ (อ่าน)` คืนข้อมูลทันที · `ได้ (ข้อเสนอ)` เครื่องมือสร้างข้อเสนอ แล้วคนกดอนุมัติในแอป · `บางส่วน` · `ไม่มี` · `—` = ไม่เกี่ยว (ลิงก์/การทำงานของเครื่อง)
ระบบนี้ **ไม่มี "สะพานทั่วไป"** (ไม่มีทะเบียน op แบบ account/kanban/pos ให้ AI เรียกปุ่มใดก็ได้) — ดูข้อ 4

### P1a `/booking` โหมดแถวเดียว (`src/components/booking/TodayLine.tsx` · `line-parts.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-01 | ดู "คิววันนี้" (การ์ดสรุป 4 ใบ · แถวรอ · กำลังทำ · ข้าม · สิ่งที่ต้องทำ · โน้ตลูกค้า) | `loadTodayLine` `today-line.ts` · `loadJobCustomerNotes` `customer-notes.ts` | ไม่ | ชื่อ/เบอร์ลูกค้า (เบอร์เต็มต้อง `booking.customer.phoneFull`) · โน้ตอ่อนไหว (`booking.customer.notes`) | บางส่วน: `GET /api/v1/appointments` (ไม่มีลำดับคิว/เลขบัตร) | บางส่วน (อ่าน): `today_appointments` `booking_appointments` — ไม่มีลำดับแถว เลขบัตร P/A เวลาที่วางให้ |
| BK-02 | + รับ walk-in (บริการ · ช่าง · ชื่อลูกค้า) | `walkInAction` AL:181 → `createWalkIn` `queue-line.ts:385` | ใช่ | ชื่อลูกค้า · `booking.walkin.create` | ไม่มี | ไม่มี (`queue_issue_ticket` ใช้กับหน่วย QUEUE เท่านั้น — `proposals.ts:1151`) |
| BK-03 | เรียก | `callJobAction` AL:60 → `callJob` `queue-line.ts:559` | ใช่ | `booking.queue.operate` (ผ่าน `authorizeLineOp`) | ไม่มี | ไม่มี |
| BK-04 | เรียกคืน | `recallJobAction` AL:68 → `recallJob` `line-ops.ts:90` | ใช่ | เหมือน BK-03 | ไม่มี | ไม่มี |
| BK-05 | ข้าม | `skipJobAction` AL:76 → `skipJob` `line-ops.ts:75` | ใช่ | เหมือน BK-03 | ไม่มี | ไม่มี |
| BK-06 | เริ่ม | `startJobAction` AL:84 → `startJob` `queue-line.ts:577` | ใช่ | `booking.job.run` (งานตัวเอง) / `booking.job.runAny` | ไม่มี | ไม่มี |
| BK-07 | เสร็จ | `completeJobAction` AL:92 → `finishJob` `finish.ts:387` | ใช่ | **เงิน**: เปิดบิลจากคิวในธุรกรรมเดียวกับ DONE (+ค่าคอมฯ) | ไม่มี | ไม่มี |
| BK-08 | ย้ายช่าง (เลือกช่างปลายทาง) | `moveJobStaffAction` AL:146 → `moveJobStaff` `line-ops.ts:131` | ใช่ | `booking.queue.operate` | ไม่มี | ไม่มี |
| BK-09 | เช็กอินให้ | `checkInAction` AL:154 → `checkIn` `queue-line.ts:214` | ใช่ | `booking.checkin` | ไม่มี | บางส่วน (ข้อเสนอ): `booking_set_appointment_status` → ARRIVED เรียก `setAppointmentStatus` ไม่ใช่ `checkIn` (`proposals-batch-b.ts:171`) — ไม่ได้ยืนยันว่าออกเลขบัตรให้ |
| BK-10 | ไม่มาแน่นอน (ยืนยัน 2 ชั้น) | `noShowAction` AL:162 → `setAppointmentStatus` `service.ts:949` | ใช่ | **เงิน**: ริบมัดจำตามเงื่อนไข · `booking.job.runAny` | ไม่มี | ไม่มี (เครื่องมือระบุว่าไม่เปิดให้ no-show) |
| BK-11 | ยกเลิกงานค้าง (ยืนยัน 2 ชั้น) | `cancelJobAction` AL:173 → `cancelByShop` `queue-line.ts:704` | ใช่ | `booking.appointment.reschedule` (`canCancelStale`) | ไม่มี | ไม่มี |
| BK-12 | โทรหา (`tel:`) | ลิงก์ `TodayLine.tsx:163` | ไม่ | เบอร์ลูกค้าเต็ม | — | — |
| BK-13 | จองให้ลูกค้า (เปิดหน้าจองสาธารณะแท็บใหม่) · จอทีวี (ไป P10) | ลิงก์ `TodayLine.tsx:45-52` | ไม่ | — | — | — |

### P1 คิวมัดจำ (แสดงทั้ง 2 โหมด · `booking/page.tsx:254-316`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-14 | ยืนยันรับมัดจำ (เลือก พร้อมเพย์ / โอน / เงินสด) | `confirmDepositAction` AB:75 → `confirmDepositByShop` `deposit.ts:614` | ใช่ | **เงิน** · `booking.deposit.confirm` / `record` | ไม่มี | ไม่มี |
| BK-15 | ยอมรับยอดที่ได้ · ยืนยันนัด (จ่ายไม่ครบ) | `confirmDepositAction` AB:75 | ใช่ | **เงิน** · เหมือน BK-14 | ไม่มี | ไม่มี |
| BK-16 | ริบมัดจำตามเงื่อนไข | `forfeitDueDepositAction` AB:105 → `forfeitDepositByShop` `deposit.ts:807` | ใช่ | **เงิน** · `booking.deposit.forfeit` | ไม่มี | ไม่มี |
| BK-17 | บันทึกคืนมัดจำ (ต้องใส่เหตุผล) | `refundDueDepositAction` AB:91 | ใช่ | **เงิน** · `booking.deposit.refund` | ไม่มี | ได้ (ข้อเสนอ): `refund_booking_deposit` (`tools.ts:1582`) |

### P1b `/booking` โหมดร้านเดิม (`booking/page.tsx:101-240`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-18 | ดู "รายการนัด" วันนี้ + ยอดขายวันนี้ + ป้าย "ช่างลาวันนี้" | `listAppointments` `service.ts:888` · `daySummary` (POS) | ไม่ | ชื่อ/เบอร์ลูกค้า · ยอดขาย | ได้ (อ่าน): `GET /api/v1/appointments` | ได้ (อ่าน): `today_appointments` `booking_appointments` |
| BK-19 | มาถึง | `setStatusAction` AB:156 (ARRIVED) | ใช่ | `booking.appointment.setStatus` / `booking.checkin` | ไม่มี | ได้ (ข้อเสนอ): `booking_set_appointment_status` |
| BK-20 | เสร็จ | `setStatusAction` AB:156 (DONE) | ใช่ | `booking.job.run` / `runAny` | ไม่มี | ไม่มี |
| BK-21 | ไม่มา | `setStatusAction` AB:156 (NO_SHOW) | ใช่ | **เงิน**: ริบมัดจำ | ไม่มี | ไม่มี |
| BK-22 | ยกเลิก (ยืนยัน 2 ชั้น) | `setStatusAction` AB:156 (CANCELLED) | ใช่ | `booking.appointment.setStatus` | ไม่มี | ไม่มี (มีตัวทำ `cancel_appointment` ที่ `proposals.ts:1210` แต่ไม่พบเครื่องมือใดสร้างข้อเสนอชนิดนี้) |
| BK-23 | รับมัดจำ | `recordDepositAction` AB:53 → `recordDeposit` `service.ts:1263` | ใช่ | **เงิน** · `booking.deposit.record` | ไม่มี | ไม่มี |
| BK-24 | คืนมัดจำ (ยืนยัน 2 ชั้น · ยกเลิกบิลมัดจำ) | `refundDepositAction` AB:63 → `refundDeposit` `service.ts:1343` | ใช่ | **เงิน** · `booking.deposit.refund` | ไม่มี | ไม่มี (`refund_booking_deposit` ครอบเฉพาะสถานะ "ค้างคืน" หลังยกเลิก/ไม่มา) |

### P2 `/booking/calendar` (`CalendarBoard.tsx` · `calendar/SidePanel.tsx` · `calendar/BookDialog.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-25 | ดูปฏิทิน: วัน / สัปดาห์ · ตาม<ผู้ให้บริการ> / ตามห้อง/เตียง · เลือกคน · ก่อนหน้า/ถัดไป/วันนี้ · แผง "รับ walk-in ตอนนี้ได้ไหม" · "ห้อง/เตียง ตอนนี้" | `loadCalendar` `calendar.ts` (ลิงก์ query `CalendarBoard.tsx:177-215`) | ไม่ | ชื่อลูกค้าบนบล็อก | บางส่วน: `GET /api/v1/appointments` | บางส่วน (อ่าน): `booking_appointments` `booking_available_slots` — ไม่มีมุมมองตามห้อง/สถานะห้อง |
| BK-26 | ＋ จองให้ลูกค้า / แตะช่องว่าง → กล่องจอง (บริการ · คน · เวลา · ชื่อ · เบอร์ · หมายเหตุ) | `bookForCustomerAction` AC:115 → `bookForCustomer` `calendar.ts:524` | ใช่ | ชื่อ+เบอร์ลูกค้า · `booking.appointment.create` | ไม่มี | บางส่วน (ข้อเสนอ): `booking_create_appointment` — คนละทาง (`createAppointment` `proposals.ts:1097` ไม่ใช่ `bookForCustomer`) |
| BK-27 | ลากบล็อกนัดไปเวลา/คน/ห้องอื่น | `moveAppointmentAction` AC:72 → `moveAppointment` `calendar.ts:472` | ใช่ | `booking.appointment.reschedule` · ลูกค้าได้ข้อความแจ้ง | ไม่มี | ได้ (ข้อเสนอ): `booking_reschedule_appointment` (ทาง `moveAppointment` ตัวเดียวกัน · ไม่รับ `resourceId`) |
| BK-28 | แตะบล็อก → การ์ดนัด (บริการ · คน/ห้อง · ชำระ · กลุ่ม · โน้ตลูกค้า) | `loadCalendar(apptId)` · `?appt=` | ไม่ | ชื่อลูกค้า · สถานะมัดจำ · โน้ต | ไม่มี | ได้ (อ่าน): `booking_get_appointment` |
| BK-29 | การ์ด: เริ่มงาน / เริ่มนวด | `startJobAction` AL:84 | ใช่ | `booking.job.run` | ไม่มี | ไม่มี |
| BK-30 | การ์ด: ย้าย<ผู้ให้บริการ>/ห้อง → ยืนยันย้าย | `moveAppointmentAction` AC:72 | ใช่ | `booking.appointment.reschedule` | ไม่มี | บางส่วน (ข้อเสนอ): ย้ายคนได้ · เลือกห้องไม่ได้ |
| BK-31 | การ์ด: เลื่อนนัด (วัน · เวลา) → ยืนยันย้าย | `moveAppointmentAction` AC:72 | ใช่ | เหมือน BK-27 | ไม่มี | ได้ (ข้อเสนอ): `booking_reschedule_appointment` |
| BK-32 | เลื่อนทั้งกลุ่ม (N คน) — ปุ่มบนการ์ด หรือ ลากบล็อกของกลุ่ม (มี `window.confirm`) | `moveGroupAction` AC:158 → `moveGroup` `calendar.ts:573` | ใช่ | `booking.appointment.reschedule` | ไม่มี | ไม่มี |
| BK-33 | ยกเลิกทั้งกลุ่ม (N คน) (มี `window.confirm`) | `cancelGroupAction` AC:184 → `cancelGroupFromCalendar` `calendar.ts:623` | ใช่ | อาจกระทบมัดจำของกลุ่ม [อนุมาน] | ไม่มี | ไม่มี |

### P3 `/booking/day` (`DayCalendar.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-34 | ดูปฏิทินรายวันตามคน · ก่อนหน้า / ถัดไป | `loadDayCalendar` `today-line.ts` | ไม่ | ชื่อลูกค้า | บางส่วน: `GET /api/v1/appointments` | ได้ (อ่าน): `booking_appointments` |

### P4 `/booking/mine` + แผ่น "เสร็จงาน" (`MyQueue.tsx` · `FinishJobSheet.tsx`)

ปุ่มต่องานบนจอ "ของฉัน" (เริ่ม · เสร็จ · เรียก · ข้าม · ย้ายช่าง · เช็กอินให้ ฯลฯ) = action ชุดเดียวกับ BK-03…BK-11 ส่ง `from=mine` — **ไม่นับซ้ำ**

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-35 | ดู "ของฉัน" (กำลังทำ · คิวถัดไปของฉัน · งานอื่นที่ฉันกดได้) | `loadTodayLine` (`mine/page.tsx:35`) | ไม่ | ชื่อลูกค้า · โน้ตลูกค้า | ไม่มี | บางส่วน (อ่าน): ไม่มีตัวกรอง "งานของฉัน" |
| BK-36 | ＋ เพิ่มบริการ/สินค้า → เพิ่มลงบิล (พรีวิวยอด) | ฟอร์ม GET `?add=` → `previewServiceBill` `finish.ts` (`mine/page.tsx:47`) | ไม่ (พรีวิว) | **เงิน**: ราคาคิดที่ server | ไม่มี | ไม่มี |
| BK-37 | ส่งไปจ่ายที่เคาน์เตอร์ · ฿… / เสร็จงาน · ฿… | `finishJobAction` AL:122 → `finishJob` `finish.ts:387` | ใช่ | **เงิน**: เปิดบิลจากคิว หักมัดจำ | ไม่มี | ไม่มี |
| BK-38 | บันทึกของที่แก้ · ต้องจ่าย ฿… | `amendServiceBillAction` AL:129 → `amendServiceBill` `finish.ts:409` | ใช่ | **เงิน** | ไม่มี | ไม่มี |
| BK-39 | ยกเลิกบิลจากคิว (ต้องใส่เหตุผล) | `cancelServiceBillAction` AL:136 → `cancelServiceBill` `finish.ts:437` | ใช่ | **เงิน** · `booking.job.runAny` | ไม่มี | ไม่มี |
| BK-40 | ยกเลิกบิลที่รับเงินแล้ว (คืนเงินลูกค้าตามจริง · ต้องใส่เหตุผล) | `voidPaidServiceBillAction` AL:199 → `voidPaidServiceBill` `finish.ts:462` | ใช่ | **เงิน** (void บิล POS) · `booking.job.runAny` | ไม่มี | ไม่มี |

### P5 `/booking/staff` (`settings/BookingStaffSettings.tsx` · `settings/BookingResources.tsx` · `staff/page.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-41 | เลือกคน (`?staff=`) → แก้ค่าตั้งการรับงานรายคน/ระดับร้าน → บันทึก (n) / ยกเลิก / กลับไปใช้ค่าร้าน | `saveSettingsAction` CS:45 · `resetSettingAction` CS:59 | ใช่ | `booking.settings.edit` · ข้อมูลพนักงาน | ไม่มี | ไม่มี (อ่านได้: `booking_list_staff`) |
| BK-42 | + เพิ่มทรัพยากร (ห้อง · เตียง · อุปกรณ์) | `createResourceAction` AS:105 → `createResource` `resources.ts:349` | ใช่ | `booking.settings.edit` | ไม่มี | ไม่มี |
| BK-43 | แก้ (ทรัพยากร) | `updateResourceAction` AS:114 → `updateResource` `resources.ts:433` | ใช่ | เหมือน BK-42 | ไม่มี | ไม่มี |
| BK-44 | ปิดซ่อม → เพิ่ม/ลบช่วง → บันทึกช่วงปิดซ่อม / ปลดปิดซ่อมทั้งหมด | `setResourceMaintenanceAction` AS:123 → `setResourceMaintenance` `resources.ts:525` | ใช่ | เหมือน BK-42 | ไม่มี | ไม่มี |
| BK-45 | ขึ้นทะเบียนให้ (ย้ายช่างเก่าเข้า HR) | `linkStaffToHrAction` AB:304 → `linkStaffToHr` `service.ts:674` | ใช่ | สร้างประวัติพนักงานใน HR · `booking.staff.create` | ไม่มี | ไม่มี |
| BK-46 | ให้รับคิว / ปิดรับคิว | `setStaffReceivingAction` AB:294 → `setStaffReceiving` `service.ts:569` | ใช่ | `booking.staff.create` | ไม่มี | ไม่มี |

### P6 `/booking/services` (`settings/BookingServicesSettings.tsx` · `services/page.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-47 | เลือกบริการ (`?service=`) → แก้ค่าตั้งรายบริการ/ร้าน (รวมป้ายชนิดบริการ) → บันทึก / กลับไปใช้ค่าร้าน | `saveSettingsAction` CS:45 · `resetSettingAction` CS:59 | ใช่ | `booking.settings.edit` | ไม่มี | ไม่มี (อ่านได้: `booking_list_services`) |
| BK-48 | ตั้งการจองรายบริการ (เวลาพักหลังบริการ · จองล่วงหน้าได้ · มัดจำ) | `setServiceBookingAction` AS:70 | ใช่ | **เงิน**: ยอดมัดจำ · `booking.service.update` | ไม่มี | ไม่มี |
| BK-49 | ใครทำบริการนี้ได้ + ราคา/เวลาเฉพาะคน → บันทึก | `setStaffServiceAction` AS:51 | ใช่ | **เงิน**: ราคารายคน · `booking.staff.create` | ไม่มี | ไม่มี |
| BK-50 | เปิดรับจอง / ปิดรับจอง | `setServiceOfferedAction` AB:270 → `setServiceOffered` `service.ts:446` | ใช่ | `booking.service.update` | ไม่มี | ได้ (ข้อเสนอ): `booking_set_service_offered` |
| BK-51 | ย้ายเข้าแคตตาล็อก (บริการเก่า) | `importServicesToCatalogAction` AB:280 → `importServicesToCatalog` `service.ts:475` | ใช่ | `booking.service.create` | ไม่มี | ไม่มี |

### P7 `/booking/hours` (`hours/page.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-52 | บันทึก (เวลาเปิด/ปิด/หยุด 7 วัน) | `setBookingHoursAction` AB:134 → `setUnitHours` `service.ts:87` | ใช่ | `booking.hours.set` | ไม่มี | ไม่มี (อ่านได้: `booking_opening_hours`) |
| BK-53 | เพิ่ม (วันหยุด / เวลาพิเศษรายวัน + หมายเหตุ) | `addClosureAction` AB:238 | ใช่ | `booking.hours.set` | ไม่มี | ได้ (ข้อเสนอ): `booking_add_closure` |
| BK-54 | ลบ (วันหยุด) | `removeClosureAction` AB:261 → `removeClosure` `service.ts:1440` | ใช่ | `booking.hours.set` | ไม่มี | ได้ (ข้อเสนอ · ยืนยัน 2 ชั้น): `booking_remove_closure` |

### P8 `/booking/settings` (`settings/BookingPolicySettings.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-55 | แก้นโยบายการจองและคิว (สวิตช์ · ตัวเลือก · ตัวเลข — คีย์ `booking.*` 82 คีย์ใน `src/lib/core/settings/defs/booking.ts`) → บันทึก (n) / ยกเลิก / กลับไปใช้ค่าเริ่ม · ดูเฉพาะที่ปรับ | `saveSettingsAction` CS:45 · `resetSettingAction` CS:59 | ใช่ | **เงิน** (กลุ่ม `booking.deposit` `booking.money` `booking.late`) · `booking.settings.edit` / `booking.settings.money` · ความเป็นส่วนตัว (`booking.privacy`) | ไม่มี | ไม่มี |
| BK-56 | เลือกแม่แบบประเภทร้าน / คืนค่าแม่แบบ → คงค่าที่ปรับไว้ หรือ ล้างค่าที่ปรับ (ใช้ค่าแม่แบบทั้งหมด) | `applyBookingTemplateAction` AS:41 | ใช่ | เปลี่ยนค่าตั้งจำนวนมากในครั้งเดียว · `booking.settings.edit` | ไม่มี | ไม่มี |

### P9 `/booking/settings/messages` (`settings/BookingMessagesSettings.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-57 | เลือกชนิดข้อความ (`?msg=`) → แก้ข้อความ (ปุ่มแทรกตัวแปร `{…}`) + ค่าตั้งจอทีวี/ตู้/บัตร → บันทึก | `saveSettingsAction` CS:45 · `resetSettingAction` CS:59 | ใช่ | ข้อความที่ส่งถึงลูกค้า · `booking.settings.edit` | ไม่มี | ไม่มี |
| BK-58 | ใช้ชุดสิทธิ์กับพนักงาน (เลือกพนักงาน + ชุดสิทธิ์ หัวหน้า/ผู้ให้บริการ/แคชเชียร์) | `applyBookingRolePresetAction` AS:87 | ใช่ | **สิทธิ์**: เขียน permissions ของสมาชิกร้าน | ไม่มี | ไม่มี |

### P10 `/booking/devices` (`DevicesPanel.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| BK-59 | เพิ่ม (จอทีวี / ตู้รับบัตร + ชื่อเครื่อง) → ลิงก์แสดงครั้งเดียว | `createDeviceAction` AD:25 → `createDevice` `devices.ts:56` | ใช่ | **ความลับ**: token ของเครื่อง · `booking.devices.manage` | ไม่มี | ไม่มี |
| BK-60 | เปลี่ยนลิงก์ | `rotateDeviceTokenAction` AD:36 → `rotateDeviceToken` `devices.ts:111` | ใช่ | เหมือน BK-59 | ไม่มี | ไม่มี |
| BK-61 | ถอน (มี `window.confirm`) | `revokeDeviceAction` AD:49 → `revokeDevice` `devices.ts:129` | ใช่ | เหมือน BK-59 | ไม่มี | ไม่มี |
| BK-62 | คัดลอกลิงก์ | `navigator.clipboard` `DevicesPanel.tsx:30` | ไม่ | ลิงก์ลับ | — | — |
| BK-63 | ค่าตั้งของเครื่องนี้ → บันทึก | `saveSettingsAction` CS:45 (scope `DEVICE`) | ใช่ | `booking.devices.manage` | ไม่มี | ไม่มี |

### P12 `/queue` (`queue/page.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| Q-01 | ดูกระดานบัตรคิว (สรุป · เคาน์เตอร์ · แถวรอ · ที่ข้าม) รีเฟรชอัตโนมัติ | `getBoard` `queue/service.ts:535` | ไม่ | ชื่อผู้ถือบัตร (ถ้ามี) | บางส่วน: `GET /api/v1/queue/tickets` (เลข/สถานะ ไม่มีเคาน์เตอร์) | ได้ (อ่าน): `queue_board` `queue_waiting` `queue_ticket_status` `queue_day_stats` |
| Q-02 | QR รับบัตรคิว + เปิดหน้ารับบัตร → | `QrCode` `queue/page.tsx:110-115` | ไม่ | — | — | — |
| Q-03 | ออกบัตรคิว (ปุ่มต่อประเภท) | `issueTicketAction` QA:181 → `issueTicket` `queue/service.ts:126` | ใช่ | `queue.ticket.issue` | ไม่มี | ได้ (ข้อเสนอ): `queue_issue_ticket` |
| Q-04 | เปิดช่อง | `openCounterAction` QA:135 | ใช่ | `queue.counter.open` | ไม่มี | ไม่มี |
| Q-05 | ปิดช่อง | `closeCounterAction` QA:145 | ใช่ | `queue.counter.close` | ไม่มี | ไม่มี |
| Q-06 | เรียกคิวถัดไป | `callNextAction` QA:198 → `callNext` `queue/service.ts:320` | ใช่ | `queue.ticket.callNext` | ไม่มี | ได้ (ข้อเสนอ): `queue_call_next` |
| Q-07 | เรียกซ้ำ | `recallAction` QA:217 → `recall` `:422` | ใช่ | `queue.ticket.recall` | ไม่มี | ได้ (ข้อเสนอ): `queue_recall_ticket` |
| Q-08 | เริ่ม | `serveAction` QA:223 → `serve` `:449` | ใช่ | `queue.ticket.serve` | ไม่มี | ได้ (ข้อเสนอ): `queue_serve_ticket` |
| Q-09 | ข้าม (ยืนยัน 2 ชั้น) | `skipAction` QA:220 → `skip` `:430` | ใช่ | `queue.ticket.skip` | ไม่มี | ได้ (ข้อเสนอ): `queue_skip_ticket` |
| Q-10 | จบ | `doneAction` QA:226 → `markDone` `:462` | ใช่ | `queue.ticket.done` | ไม่มี | ได้ (ข้อเสนอ): `queue_mark_done` |
| Q-11 | โอน (เลือกช่องปลายทาง) | `transferAction` QA:241 → `transfer` `:504` | ใช่ | `queue.ticket.transfer` | ไม่มี | ได้ (ข้อเสนอ): `queue_transfer_ticket` |
| Q-12 | เรียกคืน (บัตรที่ข้าม · เลือกช่อง) | `recallSkippedAction` QA:233 → `recallSkipped` `:438` | ใช่ | `queue.ticket.recallSkipped` | ไม่มี | ได้ (ข้อเสนอ): `queue_recall_skipped` |
| Q-13 | ยกเลิก (ยืนยัน 2 ชั้น) | `cancelAction` QA:229 → `cancel` `:487` | ใช่ | `queue.ticket.cancel` | ไม่มี | ได้ (ข้อเสนอ · ยืนยัน 2 ชั้น): `queue_cancel_ticket` |

### P13 `/queue/setup` (`queue/setup/page.tsx`)

| ID | ป้ายใน UI | เรียก (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | REST | AI/MCP |
|---|---|---|---|---|---|---|
| Q-14 | เพิ่ม (ประเภทคิว: ชื่อ · อักษร · ลำดับ · รับออนไลน์) | `addTypeAction` QA:49 | ใช่ | `queue.type.create` | ไม่มี | ไม่มี (อ่านได้: `queue_setup`) |
| Q-15 | ลบ (ประเภทคิว) | `removeTypeAction` QA:76 | ใช่ | `queue.type.delete` | ไม่มี | ไม่มี |
| Q-16 | เพิ่ม (เคาน์เตอร์: ชื่อช่อง · รหัส) | `addCounterAction` QA:93 | ใช่ | `queue.counter.create` | ไม่มี | ไม่มี |
| Q-17 | ลบ (เคาน์เตอร์) | `removeCounterAction` QA:108 | ใช่ | `queue.counter.delete` | ไม่มี | ไม่มี |
| Q-18 | บันทึก (ประเภทที่ช่องนี้รับ) | `setCounterTypesAction` QA:116 | ใช่ | `queue.counter.setTypes` | ไม่มี | ไม่มี |
| Q-19 | สร้างจอ (TV) | `createDisplayAction` QA:161 | ใช่ | ลิงก์จอ (token) · `queue.display.create` | ไม่มี | ไม่มี |
| Q-20 | ยกเลิกลิงก์ (จอ · ยืนยัน 2 ชั้น) | `revokeDisplayAction` QA:171 | ใช่ | `queue.display.revoke` | ไม่มี | ไม่มี |
| Q-21 | เปิดจอ → | ลิงก์ `queue/setup/page.tsx:161` | ไม่ | ลิงก์จอ | — | — |

### server action ที่มีในไฟล์แต่ไม่พบหน้าที่เรียก [อ่านโค้ด: `grep` หา import จาก `@/lib/actions/booking*`]

`setServiceDepositAction` AB:40 · `addStaffAction` AB:117 · `removeStaffAction` AB:147 · `excuseNoShowAction` AB:313 (ยกเว้นไม่มาครั้งนี้ — `booking.deposit.waive`) · `markPaidAction` AL:141 (บันทึกรับเงินเมื่อไม่มี POS)
แผ่น "เสร็จงาน" (`?finish=`) — ไม่พบลิงก์ใดในโค้ดที่พาไป (`grep "finish="` เจอเฉพาะตัวหน้าเองและ `finish.ts:264`); ปุ่ม "เสร็จ" บนจอเรียก `completeJobAction` ตรง ๆ
→ ของพวกนี้มีความสามารถฝั่ง server แล้ว แต่คนยังกดไม่ได้จากเว็บ — native ควรตัดสินใจว่าจะเปิดให้ใช้หรือไม่ (ไม่นับใน 84)

---

## 3. REST API

### 3.1 จำนวนและรายการ [อ่านโค้ด]

`find src/app/api/v1/appointments src/app/api/v1/queue -name route.ts` = **2 ไฟล์ · 2 op · `GET` ทั้งคู่**

| ทรัพยากร | op | ทำอะไร | ข้อจำกัด |
|---|---|---|---|
| นัดหมาย | `GET /api/v1/appointments?take=` | นัดทุกกิจการของร้าน ใหม่→เก่า (id · unitId · ชื่อ · **เบอร์เต็ม** · เวลา · สถานะ · ชื่อบริการ) สูงสุด 200 | ต้องเป็นคีย์ทั่วไปรุ่นเดิม (`requireLegacyFullAccessKey`) — คีย์ที่มี scope/ผูกระบบใช้ไม่ได้ · ไม่มีตัวกรองวัน/สาขา/สถานะ · ไม่ปิดเบอร์ตามสิทธิ์ `booking.customer.phoneFull` |
| บัตรคิว | `GET /api/v1/queue/tickets?date=&take=` | บัตรคิวตามวันของทุกกิจการ (id · unitId · เลข · สถานะ · วันทำการ · เวลาออก) | เหมือนกัน · ไม่มีเคาน์เตอร์/ประเภท |

- `/api/v1/booking` **ไม่มี** (`ls` = No such file) · ไม่มี `openapi.json` · ไม่มีทะเบียน op แบบ `account` / `kanban` / `member` / `pos` / `hr` / `crm` ที่มี `[...path]`
- `GET /api/v1/reservations` = การจองห้องพักของระบบโรงแรม (`hotelReservation`) — **ไม่ใช่ระบบนี้**
- ทางอ้อม: `POST /api/v1/ai/tools/<name>` (`src/app/api/v1/ai/tools/[name]/route.ts:26`) เรียก AI tool 30 ตัวของข้อ 4 ได้ผ่าน REST — อ่านได้ทันที แต่เขียน = สร้างข้อเสนอ ไม่ใช่การทำรายการ
- ฝั่งลูกค้า (ไม่ใช้คีย์): `POST /api/store/[tenantSlug]/[unitSlug]/book` · `GET /api/store/[tenantSlug]/[unitSlug]/slots` — เป็นของหน้าจองสาธารณะ ไม่ใช่ API ร้าน

### 3.2 ตารางครอบคลุม

อยู่ในคอลัมน์ **REST** ของทุกตารางในข้อ 2 · สรุป:

- action เปลี่ยนข้อมูล 71 ตัว → REST เขียนโดยตรง **0 ตัว** (ช่องว่าง 71/71)
- action ดูข้อมูล → มี `GET` ตรงตัว 1 (BK-18) · บางส่วน 4 (BK-01 BK-25 BK-34 Q-01) · ไม่มี 2 (BK-28 BK-35)
- native จะเรียก server action ของ Next ไม่ได้ ⇒ ต้องสร้าง REST ใหม่ทั้งชุดสำหรับระบบนี้ (ไม่มีของเดิมให้ต่อยอด)

---

## 4. AI tool / MCP

### 4.1 รายการเครื่องมือ (สกิล `booking` · `src/lib/ai/skills.ts:477-490` · ระบบ `["BOOKING","QUEUE"]`) [อ่านโค้ด]

**อ่าน 14 ตัว** — คืนข้อมูลทันที

| กลุ่ม | เครื่องมือ | ไฟล์ |
|---|---|---|
| นัด (7) | `booking_list_services` `booking_list_staff` `booking_available_slots` `booking_appointments` `booking_get_appointment` `booking_opening_hours` `booking_closures` | `src/lib/ai/tools-booking.ts:70-306` |
| คิว (4) | `queue_board` `queue_setup` `queue_ticket_status` `queue_day_stats` | `src/lib/ai/tools-queue.ts:20-120` |
| รุ่นเดิม (3) | `today_appointments` `queue_waiting` `upcoming_schedule` | `src/lib/ai/tools.ts:1373,1414,2249` |

**เสนอ (เขียน) 16 ตัว** — ทุกตัวสร้าง "ข้อเสนอ" เท่านั้น

| กลุ่ม | เครื่องมือ | ทำอะไรเมื่อคนยืนยัน |
|---|---|---|
| นัด (5) `tools-write-booking.ts:56-189` | `booking_set_appointment_status` (เฉพาะ CONFIRMED / ARRIVED) · `booking_reschedule_appointment` · `booking_add_closure` · `booking_remove_closure` · `booking_set_service_offered` | `proposals-batch-b.ts:155-260` เรียก service ตัวเดียวกับปุ่มเว็บ (`setAppointmentStatus` · `moveAppointment` ฯลฯ) |
| คิว (8) `tools-write-booking.ts:290-316` | `queue_call_next` `queue_recall_ticket` `queue_skip_ticket` `queue_serve_ticket` `queue_mark_done` `queue_cancel_ticket` `queue_recall_skipped` `queue_transfer_ticket` | `proposals-batch-b.ts:264-301` เรียก `queue/service.ts` ตัวเดียวกับปุ่ม |
| รุ่นเดิม (3) `tools.ts:1188,1275,1582` | `booking_create_appointment` · `queue_issue_ticket` · `refund_booking_deposit` | `proposals.ts:1075,1149,1659` |

ชุดที่ AI **อ่านได้แต่แก้ไม่ได้**: เวลาทำการรายสัปดาห์ · ประเภทคิว/เคาน์เตอร์ · รายชื่อบริการ/ผู้ให้บริการ

### 4.2 กลไกที่พบในโค้ดจริง [อ่านโค้ด]

1. ทะเบียนเดียว: `toolRegistry` ใน `src/lib/ai/tools.ts:2842-2852` รวม `bookingReadTools()` `queueReadTools()` `bookingWriteTools()` — ผู้ช่วยในแอป, REST และ MCP ใช้ทะเบียนนี้ร่วมกัน
2. ช่องทางออกสู่ภายนอก 2 ทาง ใช้ด่านชุดเดียวกัน:
   - REST: `POST /api/v1/ai/tools/<name>` (`src/app/api/v1/ai/tools/[name]/route.ts`)
   - MCP: `POST /api/v1/mcp` → `handleLekaMcp` (`src/lib/mcp/server.ts`) · Streamable HTTP ไม่มีสถานะ · `tools/list` = ทะเบียน ∩ ด่านของ REST (`gatewayVerdict` `src/lib/mcp/tools.ts`) ∩ ระบบที่ร้านเปิด ∩ ตัวกรอง URL `?skills=booking` / `?mode=read`
3. ผู้เรียกมี 2 แบบ: คีย์ API ของร้าน (ต้องเปิด MCP ที่คีย์ `ApiKey.mcpEnabledAt`) หรือ token OAuth ของบุคคล (`McpPersonCtx` · ต้องมีขอบเขต `leka:propose` จึงเสนอได้ — `mcp/tools.ts:205`)
4. เครื่องมือเขียนถูกห่อด้วย `writeTool` (`tools-write-kit.ts:24`) → ตรวจสิทธิ์ผู้เสนอด้วยคีย์สิทธิ์ของปุ่มเว็บจริง (`canBookingAction` / `evaluate(queue.ticket.*)`) → `proposeB` สร้างแถว `AiProposal` (หมดอายุ 24 ชม. `server.ts:46`)
5. คนอนุมัติใน "กล่องรออนุมัติ" ของแอปมือถือ (`/api/mobile/proposals/confirm` · `reject`) → ตัวทำใน `proposals-batch-b.ts` ตรวจสิทธิ์ของ **คนกด** ซ้ำ + ตรวจว่าสถานะยังเหมือนตอนเสนอ แล้วเรียก service ตัวเดียวกับปุ่มเว็บ
6. **ไม่มีสะพานทั่วไป** สำหรับระบบนี้: บัญชีมี `account-screen-actions.ts` / ทะเบียน `ACCOUNT_OPS`, บอร์ดงาน/สมาชิก/POS/HR/CRM มี `*ToolInfos` ที่สร้างเครื่องมือจากทะเบียน op — จองคิวไม่มีทะเบียนแบบนั้น เครื่องมือ 30 ตัวเขียนมือทีละตัว ปุ่มที่ไม่มีเครื่องมือ = AI ทำไม่ได้เลย
7. ผลต่อเป้าหมาย "AI เสียงทำได้ทุกอย่าง": วันนี้ AI **ไม่เคยทำรายการเองได้** แม้ตัวที่ครอบคลุม — ต้องมีคนกดอนุมัติเสมอ งานหน้าร้านที่ต้องเร็ว (เรียกคิว · เช็กอิน) จึงยังไม่ใช่การสั่งด้วยเสียงแบบจบในตัว

### 4.3 ความครอบคลุมต่อ action

อยู่ในคอลัมน์ **AI/MCP** ของข้อ 2 · สรุป action เปลี่ยนข้อมูล 71 ตัว:

- **ได้ (ข้อเสนอ) 16**: BK-17 BK-19 BK-27 BK-31 BK-50 BK-53 BK-54 · Q-03 Q-06 Q-07 Q-08 Q-09 Q-10 Q-11 Q-12 Q-13
- **บางส่วน 3**: BK-09 (ARRIVED คนละทางกับ `checkIn`) · BK-26 (จองผ่าน `createAppointment` ไม่ใช่ `bookForCustomer`) · BK-30 (ย้ายคนได้ เลือกห้องไม่ได้)
- **ไม่มี 52**: งานแถวเดียวทั้งชุด (walk-in · เรียก · เรียกคืน · ข้าม · เริ่ม · เสร็จ · ย้ายช่าง · ไม่มา · ยกเลิกงานค้าง) · มัดจำ 3 ใน 4 ปุ่ม + รับ/คืนมัดจำโหมดเดิม · บิลจากคิวทั้ง 4 · กลุ่ม 2 · สถานะ เสร็จ/ไม่มา/ยกเลิก โหมดเดิม · เวลาทำการรายสัปดาห์ · ค่าตั้ง/แม่แบบ/ข้อความ/ชุดสิทธิ์ · ทรัพยากร 3 · ผู้ให้บริการ 2 · บริการ 3 · อุปกรณ์ 4 · เปิด/ปิดช่อง · ตั้งค่าคิว 7

---

## 5. แอปมือถือวันนี้ [อ่านโค้ด]

- **ไม่มีจอ native ของระบบจองคิว** — `find apps/mobile/app` ไม่มีโฟลเดอร์ booking / queue (มี `crm` `member` `customers` `secretary` `business`)
- **ไม่มี `/api/mobile/booking` หรือ `/api/mobile/queue`** — `ls src/app/api/mobile` = auth chat conversations crm dna inbox me member plans proposals push secretary tenants usage webview-exchange webview-session
- สิ่งที่แตะระบบนี้ทางอ้อม:
  - ปฏิทินเลขา `apps/mobile/app/(app)/secretary/calendar/**` + `/api/mobile/secretary/calendar/{agenda,today,month}` — นัดของร้านโผล่เป็นแหล่ง `"booking"` (`src/lib/modules/calendar/agenda.ts:218`) อ่านอย่างเดียว · มีหมายเหตุ `BOOKING_UNLINKED` เมื่อบัญชียังไม่ผูกกับพนักงาน · ส่งออกนัดไป Google ได้ (`exportKinds: "BOOKING"`)
  - กล่องรออนุมัติ `/api/mobile/proposals` (+ `confirm` `reject`) — ที่ที่ข้อเสนอของ AI ถูกอนุมัติ
  - ไอคอนระบบ: `apps/mobile/src/components/secretary/navSystems.ts:41-42` (`BOOKING` = clock · `QUEUE` = credit-card)
- **เปิดเว็บอย่างไร**: `useOpenSystem` (`apps/mobile/src/components/secretary/openSystem.ts`) — ระบบที่ไม่อยู่ใน `NATIVE_CODES` → `router.navigate({ pathname: "/", params: { open: <href>, t } })` → จอ `apps/mobile/app/(app)/index.tsx` เป็น WebView: ขอรหัสจาก `POST /api/mobile/webview-session` แล้วโหลด `/api/mobile/webview-exchange?code=` เพื่อรับ session เว็บ จากนั้นเปิดพาธที่ผ่าน `OPEN_PATH_RE` (`index.tsx:34` — เฉพาะ `/app/...`)
- การ์ดผลงาน AI ชนิด `booking.appointment` แตะแล้วเปิด `/app/calendar` ใน WebView (`apps/mobile/src/api/secretary.ts:897`) — ไม่ใช่หน้าของนัดนั้น

---

## 6. จุดที่ยาก / ต่างใน native

| เรื่อง | ทำไมยาก | อ้างอิง |
|---|---|---|
| ปฏิทินวัน/สัปดาห์ + ลากย้าย | เว็บใช้ HTML5 drag (`draggable` `onDragOver` `onDrop`) คำนวณนาทีจากตำแหน่ง · ส่ง `expectStartAt` / `expectStaffId` กันชนกัน · นัดกลุ่มต้องถามยืนยันก่อน · คอลัมน์เป็นได้ทั้งคนและห้อง · native ต้องเขียน gesture + scroll 2 แกน + snap เองทั้งหมด | `CalendarBoard.tsx:81-131,284-345` · `calendar.ts:472` |
| ไม่มี realtime | ทุกจอใช้ `router.refresh()` ตามเวลา (`AutoRefresh` ค่าเริ่ม 5 วิ · ทีวี 4–5 วิ · บัตรลูกค้า 15–18 วิ) · blueprint ระบุ "SSE/realtime ยังไม่มี" · native ต้องเลือก poll หรือสร้างช่อง push ใหม่ | `src/components/queue-auto-refresh.tsx` · `docs/modules/03-booking.md` §16 |
| ลำดับแถวมาจากตัววางคิว | จอคิววันนี้ไม่ใช่รายการเรียงเวลา แต่เป็นผลของ planner (เวลาที่วางให้ · ปุ่มที่กดได้ต่อใบ `j.actions`) · REST ต้องคืน "ปุ่มที่กดได้" ต่อใบด้วย ไม่งั้น native ต้องเลียนตรรกะสิทธิ์+สถานะ | `today-line.ts` (`authorizeLineOp`) · `planner.ts` 1052 บรรทัด · `planner-run.ts` |
| จอทีวี / ตู้รับบัตร | เป็นหน้าเว็บเปิดด้วย token รายเครื่อง ไม่ล็อกอิน · ตู้มีรีเซ็ตเมื่อนิ่ง · ควรคงเป็นเว็บ — native ทำเฉพาะจัดการเครื่อง (สร้าง/หมุน/ถอน) และต้องแสดง "ลิงก์ครั้งเดียว" + คัดลอก/แชร์ | `src/components/booking/public/Kiosk.tsx` `TvBoard.tsx` · `devices.ts` |
| พิมพ์บัตร | ทางเดียวที่มี = `window.print()` บนตู้ · ฝั่งร้านไม่มีปุ่มพิมพ์ · native ถ้าจะพิมพ์ต้องต่อเครื่องพิมพ์ความร้อนเอง (ยังไม่มีอะไรรองรับ) | `Kiosk.tsx:264` |
| QR | เว็บวาดด้วย `@/components/qr-code` (QR รับบัตร · QR บนตู้) · QR พร้อมเพย์มัดจำอยู่ฝั่งลูกค้า (`/bq/m`) · native ต้องมีตัววาด QR + แชร์/บันทึกรูป | `queue/page.tsx:110` · `Kiosk.tsx:273,293` |
| เงิน: มัดจำ + บิลจากคิว | สถานะมัดจำ 7 แบบ (`AWAITING` `IN_REVIEW` `UNDERPAID` `REFUND_DUE` `FORFEIT_PENDING` `RECORDING` `PAID`) · ผูก POS (เปิด/แก้/ยกเลิก/void บิล) · คืนเงินต้องใส่เหตุผล · ต้องมี idempotency ฝั่ง REST ใหม่ · สลิปรอตรวจตัดสินที่ "คิวตรวจสลิป" (อีกระบบ) | `deposit.ts` 820 บรรทัด · `finish.ts` 554 บรรทัด · `booking/page.tsx:245-316` |
| ฟอร์มค่าตั้งยาว | คีย์ `booking.*` 82 คีย์ 15 กลุ่ม · ทับได้หลายชั้น (ร้าน → สาขา → บริการ/คน → เครื่อง) · มี "ตามค่าเริ่ม" รายแถว · ร่างฝั่ง client แล้วบันทึกเป็นชุด · มีคำเตือนกฎหมาย (`ackLegalWarn`) · แม่แบบเขียนทับหลายคีย์ | `settings/BookingPolicySettings.tsx` 636 บรรทัด · `settings-model.ts` 705 บรรทัด · `defs/booking.ts` |
| ข้อมูลส่วนบุคคล | เบอร์เต็มเฉพาะผู้มี `booking.customer.phoneFull` · โน้ตลูกค้าตามนโยบายอ่อนไหวของสมาชิก · REST เดิมคืนเบอร์เต็มเสมอ — REST ใหม่ต้องปิดตามสิทธิ์คนเรียก | `privacy-shared.ts` · `customer-notes.ts` · `api/v1/appointments/route.ts:27` |
| 2 โหมดในระบบเดียว | หน่วย BOOKING มีโหมดร้านเดิม (รายการนัด) กับโหมดแถวเดียว (แท็บ/ปุ่ม/action คนละชุด) + หน่วย QUEUE แยกอีกแบบ — native ต้องรองรับ 3 แบบ หรือตัดสินใจเลิกโหมดเดิม | `booking/layout.tsx:29-40` · `booking/page.tsx:72-93` · `queue/page.tsx:42-43` |
| นาฬิกา QC | ทุกฟอร์มมีช่อง `at` (ใช้เมื่อ `SVC_QC_CLOCK=1`) — REST ใหม่ไม่ควรรับค่านี้ใน prod | AL:30-32 |

---

## 7. รายการจอ native ที่เสนอ (ครอบคลุม action ฝั่งร้านครบ 84)

ขนาด: S ≈ รายการ/ฟอร์มเดียว · M ≈ หลายส่วน + แผ่นล่าง · L ≈ ท่าทางซับซ้อน หรือฟอร์มยาวหลายชั้น

| # | จอ | action ที่รองรับ | ขนาด |
|---|---|---|---|
| N1 | คิววันนี้ (แถวเดียว) — การ์ดสรุป · แถวรอ/กำลังทำ/ข้าม/ต้องทำ · ปุ่มต่อใบ | BK-01 BK-03 BK-04 BK-05 BK-06 BK-07 BK-08 BK-09 BK-10 BK-11 BK-12 BK-13 | L |
| N2 | แผ่น "รับ walk-in" | BK-02 | S |
| N3 | คิวมัดจำ (แท็บ/ส่วนของ N1 และ N5) | BK-14 BK-15 BK-16 BK-17 | M |
| N4 | ของฉัน (มือถือช่าง) | BK-35 + ปุ่มชุด BK-03…BK-11 | M |
| N5 | รายการนัดวันนี้ (โหมดร้านเดิม) | BK-18 BK-19 BK-20 BK-21 BK-22 BK-23 BK-24 | M |
| N6 | แผ่น "เสร็จงาน / บิลจากคิว" | BK-36 BK-37 BK-38 BK-39 BK-40 | M |
| N7 | ปฏิทินนัด วัน/สัปดาห์ · ตามคน/ห้อง · ลากย้าย (+ มุมมองรายวันอ่านอย่างเดียว) | BK-25 BK-27 BK-32 (ลาก) BK-34 | L |
| N8 | แผ่น "จองให้ลูกค้า" | BK-26 | M |
| N9 | การ์ดนัด (แผ่นล่าง) — เริ่ม · ย้ายคน/ห้อง · เลื่อน · กลุ่ม | BK-28 BK-29 BK-30 BK-31 BK-32 BK-33 | M |
| N10 | ผู้ให้บริการ — รายชื่อ · รับ/ปิดรับคิว · ขึ้นทะเบียน HR · ค่าตั้งรายคน | BK-41 BK-45 BK-46 | M |
| N11 | ห้อง · เตียง · อุปกรณ์ — เพิ่ม/แก้/ปิดซ่อม | BK-42 BK-43 BK-44 | M |
| N12 | บริการ — รายการ · เปิด/ปิดรับจอง · ย้ายเข้าแคตตาล็อก | BK-50 BK-51 | S |
| N13 | รายละเอียดบริการ — วิธีจอง · มัดจำ · ใครทำได้/ราคารายคน · ค่าตั้งรายบริการ | BK-47 BK-48 BK-49 | M |
| N14 | เวลาทำการ + วันหยุด/เวลาพิเศษ | BK-52 BK-53 BK-54 | S |
| N15 | ตั้งค่าการจองและคิว (นโยบาย 82 คีย์ · แบ่งกลุ่ม · ค้นหา · แม่แบบ) | BK-55 BK-56 | L |
| N16 | ข้อความแจ้งเตือน + ค่าตั้งจอ/ตู้/บัตร | BK-57 | M |
| N17 | ชุดสิทธิ์ผู้ใช้ของระบบจอง | BK-58 | S |
| N18 | จอทีวี · ตู้รับบัตร — เพิ่ม · เปลี่ยนลิงก์ · ถอน · แชร์ลิงก์ · ค่าตั้งรายเครื่อง | BK-59 BK-60 BK-61 BK-62 BK-63 | M |
| N19 | กระดานบัตรคิว (หน่วย QUEUE) — เคาน์เตอร์ · ออกบัตร · แถวรอ · ที่ข้าม · QR | Q-01 Q-02 Q-03 Q-04 Q-05 Q-06 Q-07 Q-08 Q-09 Q-10 Q-11 Q-12 Q-13 | L |
| N20 | ตั้งค่าบัตรคิว — ประเภท · เคาน์เตอร์ · จอ TV | Q-14 Q-15 Q-16 Q-17 Q-18 Q-19 Q-20 Q-21 | M |

รวม 20 จอ: L 4 · M 11 · S 5
ไม่ทำ native: หน้าลูกค้า C1–C9 (จองออนไลน์ · จัดการนัด · บัตร · ตู้ · ทีวี) — คงเป็นเว็บ เปิดด้วยลิงก์/token

งานฝั่ง server ที่ต้องมาก่อนจอ (ไม่ใช่จอ):
1. REST ชุดใหม่ของระบบนี้ (เช่น `/api/v1/booking/**` + `/api/v1/queue/**` แบบมีทะเบียน op) — อ่าน 7 มุมมอง + เขียน 71 action
2. ทะเบียน op → สร้าง AI tool / MCP จากทะเบียนเดียวกัน เพื่อปิดช่องว่าง 52 action โดยไม่ต้องเขียนมือทีละตัว
3. นโยบาย "AI ทำเองได้ / ต้องอนุมัติ" ราย action (วันนี้ทุกตัวต้องอนุมัติ)

---

## 8. สิ่งที่ยังไม่ได้ยืนยัน

- คีย์สิทธิ์ที่ทำให้หน้า P5 P6 P8 P9 เปิดได้ (`loadBookingSettingsPage` คืน null เมื่อใด) — ไม่ได้ไล่ `settings-model.ts`
- `booking_set_appointment_status` → ARRIVED บนหน่วยแถวเดียว ออกเลขบัตร/เข้าแถวเหมือน `checkIn` หรือไม่ — ไม่ได้ไล่ `setAppointmentStatus` (`service.ts:949`)
- `booking_create_appointment` (`createAppointment`) เคารพทรัพยากรห้อง/เตียงและกติกาแถวเดียวเท่า `bookForCustomer` หรือไม่
- "คิวตรวจสลิป" ที่จอมัดจำชี้ไป (`IN_REVIEW`) อยู่หน้าใด — พบเฉพาะข้อความและ `src/lib/payment/slip-verify.ts` ไม่ได้ตามหา UI
- จำนวนแม่แบบประเภทร้าน และจำนวนชนิดข้อความแจ้งเตือน — ไม่ได้นับ
- 5 คีย์ค่าตั้งที่ `ledger/SVC-RUN.md:139` ระบุว่า "ไม่มีโค้ดอ่าน" ยังเป็นจริงบน main ล่าสุดหรือไม่
- ร้านจริงมีกี่ร้านใช้โหมดร้านเดิมเทียบกับโหมดแถวเดียว (ต้องดูฐานข้อมูล — อยู่นอกขอบเขตอ่านโค้ด)
- พฤติกรรมจริงบนจอ (ไม่ได้เปิดเบราว์เซอร์/รันแอป) — ป้ายปุ่มทั้งหมดอ่านจากซอร์ส
