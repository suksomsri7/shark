# 04e · พอร์ทัลเอเจนซี่: การจอง · รายชื่อผู้เดินทาง · วอเชอร์ · แจ้งเตือน — ภาพร่างของ A2.2 รอบ b (ภาพ 04จ–04ซ)

ภาพ: `04e-agent-bookings.html` (จ+ฉ ฉากหลัก E1–E3 · F1–F6) · `04e-agent-bookings-states.html` (ฉากสถานะ E4–E9 · F7–F15) · `04e-agent-voucher.html` (ช วอเชอร์+โลโก้ G1–G10 · ซ แจ้งเตือน H1–H4) · PNG เต็มหน้า `<ไฟล์>-360.png` `-390.png` `-1024.png` `-1440.png` (scale 1 · ตัวตรวจล้นแนวนอนของ shot ผ่านทุกไฟล์ทุกขนาด · เปิดดูด้วยตาแล้วทุกภาพ)
ที่มา: ใบ `ledger/trips-briefs/A2.2.md` + มติผู้คุมรอบ 1–3 · บริการจริงบนฐาน `session/trips` @425de47d7: `src/lib/modules/agency/agent-portal.ts` (`portalBookingsOf :594` `portalBookingOf :646` `portalPaxPrepareOf :680` `portalPaxSaveOf :705` `portalLogoOf :733` `portalSetLogoOf :743` `portalVoucherOf :792` `portalAlertsOf :833`) · `agency/portal-core.ts` (`PortalBookingRow :235` `portalVoucherStateOf :265` `PortalVoucherVM :274` `PortalAlert :327`) · `trips/agency-portal-read.ts` (`agentBookingsOf :197` `agentBookingOf :276` `agentAlertsOf :346`) · `trips/passengers.ts` (`AgentPaxFull/Limited :2044–:2071` `agentPassengersOf :2113` `agentSavePassenger :2215`)
  ⚠️ ใบสั่งงานเขียนว่า `src/lib/modules/trips/agency/` — ไม่มีโฟลเดอร์นี้ บริการอยู่ที่ `modules/agency/` + `modules/trips/` ตามข้างบน
จอจริงที่ต่อ: `src/app/agent/**` + `src/components/agent/agent.css` ของ A2.1 b (ภาพจริง `/root/trips-runs/view-a21b/`) — **ภาพนี้ใช้ CSS จริงไฟล์นั้นทั้งไฟล์** (ตัดคอมเมนต์) + คลาสใหม่ §4 ⇒ ผู้สร้างต่อท้าย agent.css ได้ตรง ๆ
ตัวอย่าง: นภัสรา เจ้าของ "ภูเก็ตทราเวลเดสก์" (ป้าย ภภ) ตัวแทนของร้าน อันดามันไดฟ์ · รหัส `TR-6912-000x` (รูปจริงจาก A2.1) · วันนี้ ศ. 11 ธ.ค. 2569 · ไม่มีชื่อโดเมนแพลตฟอร์ม/ชื่อแพลตฟอร์มในภาพ · เบอร์/ชื่อเป็นตัวอย่าง
ต้นฉบับประกอบ: `/root/trips-runs/design-a22b/` (`src/*.body.html` + `04e-stage.css` + `agent-real.css` + `04e-new.css` · `build.cjs` → ทรี · `shot.cjs` ถ่ายภาพ · `W=360,390,1024,1440`)
ป้ายบนภาพ: กรอบเส้นประแดง `D1`… = ช่องว่างข้อมูล §5 · กล่องฟ้าเส้นประ "หมายเหตุภาพ" = ไม่ใช่ส่วนของจอจริง

## 1. จอ → ฉาก → เส้นทาง
| ฉาก | อะไร | เส้นทาง / เงื่อนไข | ไฟล์ |
|---|---|---|---|
| E1 | รายการทั้งหมด (ค่าเริ่ม) · ค้นหา · ตัวกรอง 5 ชิป · ช่วงวัน · หัวกลุ่มตามวันเดินทาง · แถวถือที่ · แถวเพิ่งจอง · ดูเพิ่ม | `/agent/[ร้าน]/bookings` · แถบล่าง "การจอง" เปิด | bookings |
| E2 | ตัวกรองขาดรายชื่อ | `?s=NAMES_MISSING` | bookings |
| E3 | ค้นหา | `?q=` (ไม่มีแถวถือที่ระหว่างค้น — บริการตัด) | bookings |
| E4 E5 | ว่างทั้งหมด / ว่างตามตัวกรอง (ข้อความต่อตัวกรองในหมายเหตุภาพ) | items [] | states |
| E6 E7 | กำลังโหลด (.skel) / ผิดพลาด (PortalLoadFail เดิม · NOT_FOUND ไม่มีลองใหม่) | loading.tsx / ผลล้ม | states |
| E8 E9 | ยาวมาก 360 px / ภาษาอังกฤษข้อความยาว | — | states |
| F1 | รายละเอียด · ยังไม่มีช่องรายชื่อ → "เริ่มกรอกรายชื่อ N คน" | `/bookings/[รหัส]` · slotsMissing > 0 ∧ passengers [] | bookings |
| F2 | รายละเอียด · รายชื่อทีละคน (สถานะ + ช่องที่ขาด) | passengers[] | bookings |
| F3 | เพิ่งจอง + PAY_NOW รอร้านรับยอด (กำหนดโอน) | `/bookings/[รหัส]?new=1` จากหน้าผล A2.1 (Q2) | bookings |
| F4 | ฟอร์มผู้เดินทาง แถวว่าง (FULL · ALL) | `/bookings/[รหัส]?p=<passengerId>` | bookings |
| F5 | ฟอร์ม แถวที่บัญชีนี้กรอกเอง + หลังบันทึก (docMasked · dob ปิดบัง · "เปลี่ยนเลข") | editable ALL (origin บัญชีนี้) | bookings |
| F6 | ฟอร์ม เห็นจำกัด (LIMITED · PICKUP_ONLY) — แก้แค่โรงแรม · ห้ามล้าง | view LIMITED | bookings |
| F7 | NEEDS_FIX + fixReason | formStatus NEEDS_FIX | states |
| F8 | หมดเขตแก้ข้อมูลเอกสาร (หลังกดบันทึก) | VALIDATION PASSPORT_CUTOFF_PASSED | states |
| F9 | หมดเขตกรอกรายชื่อ (ปิดรับ · ดูอย่างเดียว) + กดบันทึกตอนเพิ่งปิด | editable NONE · STATE_CONFLICT BOOKING_CLOSED | states |
| F10 | มีคนแก้ก่อน (rev) + วันเกิดล็อก | STATE_CONFLICT (rev) · CONTACT_SHOP | states |
| F11 | ฝ่ายบัญชี (ไม่มีรายชื่อ) | role ACCOUNTING ⇒ passengers null | states |
| F12 | ร้านยกเลิกการจอง (ไม่มีคอมฯ) | CANCELLED ⇒ commissionSatang null | states |
| F13 | ร้านยกเลิกรอบ (ต้องมีข้อมูลเพิ่ม D7) | — | states |
| F14 F15 | ฟอร์มภาษาอังกฤษข้อความยาว + ผิดช่อง / รายละเอียด 360 px 120 คน | — | states |
| G1 | วอเชอร์ใช้ได้ มีโลโก้ ไทย + สลับภาษา + พิมพ์/บันทึก PDF + ลิงก์ตั้งโลโก้ | `/bookings/[รหัส]/voucher?lang=th` | voucher |
| G2 | ใช้ได้ ไม่มีโลโก้ English · ติดต่อ = ร้าน (DIRECT) | `?lang=en` | voucher |
| G3 | NOT_YET (PAY_NOW) ไม่มี QR · ปุ่มพิมพ์ปิด | state NOT_YET | voucher |
| G4 G5 G6 | ยกเลิก/หมดอายุ · รอบถูกยกเลิก · เดินทางแล้ว — ไม่มี QR ป้ายใหญ่ | state | voucher |
| G7 | พรีวิวพิมพ์ A5 หน้าเดียว | @media print | voucher |
| G8 G9 | ตั้งโลโก้ (OWNER/ADMIN + ผลพลาด 3 แบบ) / ยังไม่มีโลโก้ ฝ่ายขายดูอย่างเดียว | `/agent/[ร้าน]/logo` (Q3) | voucher |
| G10 | วอเชอร์ 360 px ข้อความยาว | — | voucher |
| H1 | หน้าสรุป: การ์ด "แจ้งเตือน" บนสุด (3 รายการ + ดูทั้งหมด) · "เดินทางเร็ว ๆ นี้" แตะไปรายละเอียด · แถบล่าง "การจอง" เปิด | `/agent/[ร้าน]` | voucher |
| H2 | แจ้งเตือนทั้งหมด 5 ชนิด | `?alerts=all` หรือขยายในที่ (Q1) | voucher |
| H3 | ไม่มี/ฝ่ายบัญชี (ไม่มีการ์ด) · อ่านฟีดล้ม (ไม่บล็อกหน้า) | items [] / ล้ม | voucher |
| H4 | English 360 px | — | voucher |

## 2. องค์ประกอบ → ที่มาข้อมูล (ทุกค่าบนภาพมาจากช่องเหล่านี้ · ที่ไม่มี = §5)
**รายการ (E\*) — `portalBookings({status?, from?, to?, q?, cursor?})` → `{items: PortalBookingRow[], nextCursor}`**
| องค์ประกอบ | ช่อง |
|---|---|
| หัวกลุ่มวัน "อา. 13 ธ.ค. · อีก 2 วัน / ผ่านไปแล้ว" | `travelDate` (จอเทียบกับวันนี้ — ต้องรู้เขตเวลาร้าน D1) |
| เวลา "08:00" | `timeText` (เวลาร้านแล้ว) |
| ชื่อทริป | `product.title` (ไทยเสมอ D4) |
| รหัส / "ยังไม่มีรหัสการจอง" | `code` / `code = null` (แถวถือที่) |
| อ้างอิง | `agentRef` |
| "2 คน" / "2 ที่" | `pax` |
| ชื่อผู้เดินทางคนแรก / "ยังไม่มีชื่อผู้เดินทาง" | `leadName` |
| ป้ายสถานะ | `status` (CONFIRMED/PAID/PART_PAID ⇒ ยืนยัน·จ่ายแล้ว·จ่ายบางส่วน · HOLD+code ⇒ รอร้านรับยอด (D12) · HOLD ไม่มี code ⇒ ถือที่ · TRAVELLED/NO_SHOW · CANCELLED · EXPIRED) — คำเดียวกับ `portal.home.st.*` |
| ชิป "ขาดรายชื่อ" | `namesMissing` |
| ชิป "หมดเวลา …" (ถือที่) / "โอนให้ร้านภายใน …" (PAY_NOW) | `holdExpiresAt` (ISO UTC ⇒ จอต้องแปลงเป็นเวลาร้าน D1) |
| ป้าย "เพิ่งจอง" ในรายการ | ไม่มี (D2) — ในรายละเอียดใช้ `?new=1` แทน (Q2) |
| ดูเพิ่ม | `nextCursor` |
| ตัวกรอง | `status` = ALL · HOLD · NAMES_MISSING · ACTIVE ("ยืนยันแล้ว") · CANCELLED (Q4) |
| ช่วงวัน | `from`/`to` (ค่าเริ่มของบริการ −7..+60 · ≤ 92 วัน · "ดูการจองที่ผ่านมา" = from วันนี้−92 to วันนี้ Q5) |
| ค้นหา | `q` (≤ 64) |

**รายละเอียด (F1–F3 F9 F11–F13 F15) — `portalBooking({code})` → `PortalBookingDetail`**
| องค์ประกอบ | ช่อง |
|---|---|
| หัวจอ วัน เวลา ชื่อทริป · รหัส · ป้ายสถานะ · อ้างอิง | ช่องของแถว (ตามตารางบน) |
| "ผู้ใหญ่ 4 · เด็ก 2" | `lines[]{paxType, qty}` — paxType = รหัส ไม่ใช่ป้าย (D3) |
| วิธีจ่าย | `payMethod` (CREDIT ⇒ หักวงเงิน · WALLET ⇒ หักกระเป๋าเงิน · PAY_NOW ⇒ โอนก่อนทุกการจอง) |
| ส่งร้าน | `remitSatang` (ตัวเลขตรง ไม่คำนวณ) |
| คอมมิชชันของคุณ | `commissionSatang` (null ⇒ ไม่มีแถว · F12) |
| แถบ PAY_NOW "โอน ฿… ภายใน …" | `payMethod = PAY_NOW` ∧ `status = HOLD` ⇒ `remitSatang` + `holdExpiresAt` |
| ป้าย "เพิ่งจอง" | พารามิเตอร์ `?new=1` จากหน้าผลการจอง (ไม่ใช่ข้อมูลบริการ) |
| ปุ่มติดต่อร้าน "โทร …" | `shopContact{name, phone}` (phone null ⇒ แสดงชื่อร้านอย่างเดียว) · `cancel = "CONTACT_SHOP"` |
| "0 จาก 6 คน" | นับ `passengers[]` ที่ formStatus ∈ {SUBMITTED, VERIFIED} / (`passengers.length + slotsMissing`) — จอนับจำนวนคนได้ (ไม่ใช่เงิน) |
| ปุ่ม "เริ่มกรอกรายชื่อ N คน" | `slotsMissing` > 0 ⇒ `portalPaxPrepare({code})` |
| ปุ่มวอเชอร์ เปิด/ปิด | `voucherReady` |
| ไม่มีส่วนรายชื่อ (ACCOUNTING) | `passengers = null` |
| แถบ "ปิดรับรายชื่อแล้ว" | ทุกแถว `editable = NONE` |
| แถบ "ร้านยกเลิกรอบนี้" | ไม่มี (D7) |

**ผู้เดินทาง (F2 F4–F10 F14) — `passengers[]` = `AgentPaxFull | AgentPaxLimited`**
| องค์ประกอบ | ช่อง |
|---|---|
| แถวในรายละเอียด: ชื่อ / "ยังไม่กรอก" · สถานะ · "ขาด: …" · เหตุที่ร้านขอแก้ | `fullName` · `formStatus` (PENDING ⇒ ยังไม่ครบ · SUBMITTED ⇒ ครบแล้ว — รอร้านตรวจ · NEEDS_FIX ⇒ ร้านขอให้แก้ · VERIFIED ⇒ ร้านตรวจแล้ว) · `missing[]` · `fixReason` |
| ฟอร์ม FULL | `fullName nationality sex dob docType docMasked docExpiry phone pickupHotel finSize certLevel diveCount isMinor` (ช่องไหนแสดง/จำเป็น = D5) |
| เลขพาสปอร์ต "•••• 4821" + "เปลี่ยนเลข" | `docMasked` (เลขเต็มไม่มาที่จอ · ส่งใหม่ได้ทาง `fields.docNumber`) |
| วันเกิด "••/••/1988" | `dob` (ปิดบังแล้วตามค่าตั้งร้าน) |
| ส่วน "ลูกค้าทำเองกับร้าน" | `health` (NOT_REQUIRED/MISSING/PROVIDED) · `waiver.status` · `documents[]{kind, uploadedAt, deleted}` — ไม่มีปุ่มเปิดไฟล์ |
| แก้ได้แค่ไหน | `editable` ALL ⇒ ทุกช่อง · PICKUP_ONLY ⇒ โรงแรมอย่างเดียว (F6) · NONE ⇒ อ่านอย่างเดียว (F9) |
| เห็นจำกัด | `view = LIMITED` ⇒ `fullName formStatus missing pickupHotel` เท่านั้น |
| บันทึก | `portalPaxSave({code, passengerId, expectedRev = rev, idempotencyKey, fields})` → `{rev, formStatus}` ⇒ toast ตาม formStatus |
| ผลพลาด | `VALIDATION fields[]` ⇒ ช่องแดง · `reason PASSPORT_CUTOFF_PASSED` (F8) · `FIELD_OFF` · `STATE_CONFLICT reason BOOKING_CLOSED` (F9) · `CONTACT_SHOP` (F10) · ไม่มี reason + `rev` ⇒ มีคนแก้ก่อน (F10) · `IDEMPOTENCY_CONFLICT` ⇒ "โหลดใหม่แล้วลองอีกครั้ง" · `RATE_LIMITED` · `FORBIDDEN` (ACCOUNTING — ไม่มีปุ่มอยู่แล้ว) · `NOT_FOUND` ⇒ E7 |
- จอ**ไม่ส่ง** `health` `guardian` `isMinorDeclared` `docNumber: null` เลย (บริการตอบ FORBIDDEN) · ไม่มีช่องแพ้อาหาร/สุขภาพ/ผู้ปกครองในฟอร์ม

**วอเชอร์ (G1–G7 G10) — `portalVoucher({code, lang})` → `voucher: PortalVoucherVM`** · หน้าวอเชอร์เรียกบริการนี้ตัวเดียว (มติรอบ 1 MINOR)
| องค์ประกอบ | ช่อง |
|---|---|
| โลโก้ / ตัวอักษรย่อ · ชื่อเอเจนซี่ | `brand.logoUrl` (null ⇒ ตัวย่อจาก `brand.agentName`) · `brand.agentName` |
| อ้างอิง / "ไม่มีเลขอ้างอิง" | `agentRef` |
| QR + รหัส | `qr` (มีเฉพาะ VALID) · `code` |
| ทริป · วันที่ · เวลาออก | `product.title` (ตาม lang) · `date` · `timeText` (เวลาจบ D8) |
| ผู้เดินทาง | `guests[]{paxType, qty}` (D3) · `leadName` |
| รับที่ | `pickup{hotel, zone, timeWindow}` (null ⇒ ไม่มีแถว · ACCOUNTING ไม่มี hotel) |
| รวมในทริป | `included[]` — ว่างเสมอ ⇒ ซ่อนแถว (D9) |
| ผู้ให้บริการ | `operatedBy` |
| เปลี่ยนแปลง/ติดต่อ | `contact{kind, name, phone}` (AGENT/SHOP ตามค่าตั้ง — เบอร์อย่างเดียว D14) |
| ป้ายใหญ่แทน QR · ปุ่มพิมพ์ | `state` (NOT_YET ⇒ ป้ายฟ้า + ปุ่มพิมพ์ปิด · CANCELLED/EXPIRED/DEPARTURE_CANCELLED ⇒ ป้ายแดง · TRAVELLED ⇒ ป้ายเทา) · กำหนดโอนใน G3 = `holdExpiresAt` ของ portalBooking (หน้าวอเชอร์ไม่เรียก ⇒ ใช้ข้อความไม่มีเวลา ถ้ายึดมติ "portalVoucher เท่านั้น" — Q6) |
- **ไม่มีช่องเงินใดในหน้าวอเชอร์** (ไม่ใช่ซ่อน) · ไม่มีคำว่าชื่อแพลตฟอร์ม · ไม่มี URL ของหน้าในงานพิมพ์

**โลโก้ (G8 G9)** — `portalLogo({})` → `{url|null}` · `portalSetLogo({file:{contentType, data}})` → `{url}` · ผลพลาด `VALIDATION LOGO_TYPE` · `LOGO_SIZE` · `BUSY UPLOAD_FAILED` · `FORBIDDEN` (SALES/ACCOUNTING ⇒ ไม่มีปุ่ม)
**แจ้งเตือน (H1–H4)** — `portalAlerts({})` → `items: PortalAlert[] {kind, code?, at, title, travelDate}` (ACCOUNTING ⇒ [] ⇒ ไม่มีการ์ด)
| kind | บรรทัดหลัก (`at` หมายถึง) | แตะไป |
|---|---|---|
| DEPARTURE_CANCELLED | "ร้านยกเลิกรอบ {travelDate}" (`at` = เวลาบันทึกผล) | รายละเอียด `code` |
| BOOKING_CANCELLED_BY_SHOP | "ร้านยกเลิกการจอง {code}" (`at` = เวลายกเลิก) | รายละเอียด `code` |
| HOLD_EXPIRING | "ที่ที่ถือไว้จะหมดเวลา {at}" (`at` = เวลาหมด · อนาคต) | "ต้องทำ" หน้าสรุป (ไม่มี holdId D11) |
| NAMES_MISSING | "ยังขาดรายชื่อ · เดินทาง {at}" (`at` = เวลาออกเดินทาง) | รายละเอียด `code` |
| REQUEST_DECIDED | "ร้านตอบคำขอที่ของคุณแล้ว" (`at` = เวลาตัดสิน · ไม่รู้ว่าอนุมัติ/ปฏิเสธ D11) | "ต้องทำ" หน้าสรุป |
- บรรทัดรอง = `title` + `travelDate` (+ `code`) · ไม่มีชื่อผู้เดินทาง/ผู้จอง (ตามบริการ)

## 3. หนี้จอของ A2.1 ที่เก็บในรอบนี้ (`TRIPS-RUN.md` บรรทัด A2.1 นับ)
| หนี้ | ทางในภาพ | ต้องเพิ่มบริการไหม |
|---|---|---|
| รีเฟรชหน้าผลแล้วไม่เห็นผลเดิม (ไม่มีตัวอ่านผลของคีย์ฟอร์ม) | ผลสำเร็จที่มีรหัส (CONFIRMED / HOLD PAY_NOW) ⇒ `router.replace('/agent/[ร้าน]/bookings/[รหัส]?new=1')` ⇒ รีเฟรช = อ่านด้วยรหัส (F3) · ผลถือที่/ส่งคำขอ (ไม่มีรหัส) ⇒ คงหน้าผลเดิม + "ดูที่ต้องทำ" | ไม่ (Q2) |
| ไม่มีป้าย "เพิ่งจองรอบนี้" | รายละเอียด: ป้ายจาก `?new=1` (F3) · รายการ: ต้องมี `bookedAt` (D2) — ถ้าไม่เพิ่ม ใช้กรอบเข้มเฉพาะแถวที่ตรง `?new=<รหัส>` เมื่อกลับจากรายละเอียด | D2 ถ้าต้องการในรายการ |
| หน้าผล PAY_NOW ไม่บอกกำหนดโอน | F3 แถบฟ้า "โอน ฿… ภายใน …" จาก `holdExpiresAt` ของ portalBooking · รายการ: ชิป "โอนให้ร้านภายใน …" | ไม่ (D13 เป็นทางเลือก) |
| เวลาใช้เวลาไทย (portalHome ไม่ส่ง tz) | ทุกจอเขียน "เวลาของร้าน" · `timeText`/`travelDate` เป็นเวลาร้านแล้ว · แต่ `holdExpiresAt`/`at` เป็น UTC ⇒ ต้องรู้ tz (D1) | **ใช่ D1** |
| (นอกคำสั่ง) ลิงก์เพิกถอนยังคัดลอกได้ · N+1 portalAvailability | ไม่อยู่ในภาพชุดนี้ | — |
- หน้าสรุป: ข้อความ "ดูรายละเอียดการจองได้ที่เมนู การจอง เร็ว ๆ นี้" (`portal.home.upcomingSoon`) ⇒ ลบ · แถว "เดินทางเร็ว ๆ นี้" เป็นลิงก์ไปรายละเอียด (H1) · แถบล่าง `PortalTabs` "การจอง" เป็นลิงก์ `/agent/[ร้าน]/bookings` + `on: "bookings"`

## 4. CSS ใหม่ (ต่อท้าย `agent.css` · ใต้ `.agp` · ไม่เพิ่มสี) — ตัวจริงอยู่ใน `/root/trips-runs/design-a22b/src/04e-new.css`
`.fch` (ชิปตัวกรองเลื่อนแนวนอน) · `.srch` (ช่องค้นหา) · `.rng` (บรรทัดช่วงวัน) · `.grp` (หัวกลุ่มวัน) · `.bk` `.bk.hl` `.bk.off` + `.l1 .l2 .l3 .tt .tm` (แถวการจอง) · `.bh` `.cdl` (หัวรายละเอียด) · `.sbar.acc/.dg/.mu` (แถบสถานะ) · `.newb` (ป้ายเพิ่งจอง) · `.px` `.no.ok/.dg` (แถวผู้เดินทาง) · `.grpf` (กลุ่มช่อง) · `.fld2.ro` `.fld2 select` `.fld2 .rw/.req/.fe/.fh` · `.rst` (แถวสถานะอ่านอย่างเดียว) · `.vtool` `.vch` `.vch.void` `.vlg` `.vqr` `.vkv` `.vst.wt/.mu` `.vfoot` (วอเชอร์) · `.lgrow` `.lgbox` (โลโก้) · `.al` (แถวแจ้งเตือน) · `@media print` (ซ่อน `.agtop .mh .tabs .vtool .noprint` · `@page A5 10mm`)
- ชิ้นเดิมที่ใช้ซ้ำ: `.agtop` `.mh` `.tabs` `.bb` `.pg` `.mcd` `.ln` `.chip` `.seg` `.k2/.kc` `.todo` `.stbox/.okc` `.skel` `.note` `.toast` `.fld2` `.g2` `.errl` `.inbtn` `.btn` `.lnk` `.tagdg`

## 5. ช่องว่างข้อมูล (บริการยังไม่ส่ง — ไม่ได้แต่งในภาพ · ป้ายแดงบนภาพ)
| # | ขาดอะไร | ที่ไหน | ผลถ้าไม่เพิ่ม | ข้อเสนอ |
|---|---|---|---|---|
| D1 | เขตเวลาร้าน (`tz`) ในผล `portalBookings` `portalBooking` `portalAlerts` · ค่าเริ่มช่วงวันใช้ `Asia/Bangkok` คงที่ (`agent-portal.ts:565,:600`) | `holdExpiresAt` · `at` เป็น ISO UTC · "อีก 2 วัน" | ร้านนอกเขตไทยแสดงเวลาผิด (หนี้ A2.1 ต่อ) | ส่ง `tz` (มีแล้วใน `agentBookingsOf/agentBookingOf` → `r.tz`/`b.tz`) หรือส่งข้อความเวลาท้องถิ่นแทน ISO · ใช้ `agentPortalTzOf` คิดค่าเริ่มช่วงวัน |
| D2 | วันเวลาที่จอง (`bookedAt`/`createdAt`) ในแถวรายการ | ป้าย "เพิ่งจอง" ในรายการ | ป้ายมีแค่ในรายละเอียดผ่าน `?new=1` | เพิ่ม `bookedAt` ใน `PortalBookingRow` |
| D3 | ป้ายประเภทผู้เดินทาง — `lines[].paxType`/`guests[].paxType` = `TripPaxType.code` | รายละเอียด · วอเชอร์ | จอเห็น "ADULT 2" · ไม่มีภาษาไทย/อังกฤษ | ส่ง `label{th,en}` (รูป `PortalPaxType.label` ของ A2.1) หรือ VM วอเชอร์แปลตาม `lang` |
| D4 | ชื่อทริปตามภาษา — `portalBookingRowOf`/`portalAlertOf` ใส่ `"th"` ตายตัว (`portal-core.ts:252,:329`) | รายการ · รายละเอียด · แจ้งเตือน ภาษาอังกฤษ | จอ en แสดงชื่อทริปไทย | รับ `lang` หรือส่ง `title{th,en}` (แบบ `PortalUpcoming`) |
| D5 | สเปกช่องของสินค้า (OFF/OPTIONAL/REQUIRED ต่อช่อง) · `AgentPaxFull` ไม่มี `birthPlace` `lastDiveAt` | ฟอร์ม F4 | จอไม่รู้ว่าแสดงช่องไหน (มีแค่ `missing` = ช่องจำเป็นที่ขาด) ⇒ ต้องแสดงทุกช่อง แล้วได้ FIELD_OFF | ส่ง `fields: Record<key, "OPTIONAL"\|"REQUIRED">` (ไม่ส่งช่อง OFF/สุขภาพ) + ค่า birthPlace/lastDiveAt ใน FULL |
| D6 | วันปิดรับแก้ข้อมูลเอกสาร (T30) | ฟอร์ม | รู้ได้หลังกดบันทึกเท่านั้น (F8) | ส่ง `docCutoffDate` ต่อการจอง |
| D7 | รอบถูกยกเลิก (`depCancelled`/สถานะวอเชอร์) ในรายละเอียด | F13 | รายละเอียดดูเหมือนปกติ (มีแค่ `voucherReady=false`) · รู้จากฟีดเท่านั้น | ส่ง `voucherState` หรือ `departureCancelled: bool` ใน `portalBooking` |
| D8 | เวลาจบทริป (ภาพ 13ข "08:00–16:30") | วอเชอร์ | แสดงเวลาออกอย่างเดียว | ส่ง `endTimeText` (มี `endsAt` ในตัวอ่านแล้ว) |
| D9 | `included[]` ว่างเสมอ (`portal-core.ts:318`) | วอเชอร์ | ซ่อนแถว "รวมในทริป" | อ่านจากสินค้า (ใบตามหลัง) |
| D10 | ลบโลโก้ (ไม่มีบริการ) | G8 | ตั้งแล้วเอาออกไม่ได้ (แทนได้อย่างเดียว) | `portalClearLogo` หรือยอมรับ |
| D11 | ฟีด: `HOLD_EXPIRING`/`REQUEST_DECIDED` ไม่มี id · `REQUEST_DECIDED` ไม่บอกอนุมัติ/ปฏิเสธ · แถวถือที่ในรายการไม่มี `holdId` | H2 · E1 | แตะแล้วไปแค่ "ต้องทำ" · ข้อความกลาง ๆ "ร้านตอบแล้ว" | ส่ง `decision` + `holdId` |
| D12 | `payMethod` ในแถวรายการ | E1 ชิป "รอร้านรับยอด/โอนภายใน" | จออนุมานจาก `status=HOLD ∧ code≠null` (ยืนยันจากโค้ด: HOLD ที่มีรหัสมาจาก PAY_NOW เท่านั้น `agent-book.ts:66`) | ส่ง `payMethod` (ไม่ใช่เงิน) |
| D13 | `PortalBookResult` ตัด `holdExpiresAt` ของ `AgentConfirmResult` ทิ้ง (`agent-portal.ts:410`) | หน้าผล A2.1 | ใช้ทาง Q2 แทนได้ | ส่งต่อช่องนี้ (บรรทัดเดียว) ถ้าไม่รับ Q2 |
| D14 | ช่องทางติดต่อบนวอเชอร์มีแค่เบอร์ (13ข มี LINE) · `shopContact` มีแค่เบอร์ | วอเชอร์ · รายละเอียด | แสดงชื่อ + เบอร์ | ยอมรับ (ข้อมูลส่วนบุคคล OQ252) |

## 6. ข้อความ th/en ที่ต้องเพิ่ม (`src/messages/{th,en}/agent.json` ส่วน `portal`)
| คีย์ | th | en |
|---|---|---|
| `nav.bookings` (เปิดแล้ว · ลบ `soon` ของแท็บนี้) | การจอง | Bookings |
| `bk.title` / `bk.shopOf` | การจองของฉัน / ตัวแทนของ {shop} | My bookings / Agent of {shop} |
| `bk.search` | ค้นรหัสการจอง หรือเลขอ้างอิงของคุณ | Search booking code or your reference |
| `bk.f.ALL HOLD NAMES_MISSING ACTIVE CANCELLED` | ทั้งหมด · ถือที่ · ขาดรายชื่อ · ยืนยันแล้ว · ยกเลิก | All · Held · Names missing · Confirmed · Cancelled |
| `bk.range` / `bk.shopTime` / `bk.change` | {from} – {to} / เวลาของร้าน / เปลี่ยนช่วง | {from} – {to} / shop's local time / Change dates |
| `bk.past` / `bk.inDays` | ผ่านไปแล้ว / อีก {n} วัน | past / in {n, plural, one {# day} other {# days}} |
| `bk.noCode` / `bk.seats` / `bk.pax` / `bk.ref` / `bk.noLead` | ยังไม่มีรหัสการจอง / {n} ที่ / {n} คน / อ้างอิง {ref} / ยังไม่มีชื่อผู้เดินทาง | No booking code yet / {n, plural, one {# seat} other {# seats}} / {n, plural, one {# guest} other {# guests}} / Ref. {ref} / No guest names yet |
| `bk.st.HELD CANCELLED EXPIRED` (+ใช้ `home.st.*` เดิม) | ถือที่ · ยกเลิกแล้ว · หมดอายุ | Held · Cancelled · Expired |
| `bk.namesMissing` / `bk.new` / `bk.holdUntil` / `bk.payBy` / `bk.inTodo` | ขาดรายชื่อ / เพิ่งจอง / หมดเวลา {when} / โอนให้ร้านภายใน {when} / จัดการที่ "ต้องทำ" หน้าสรุป | Names missing / Just booked / Expires {when} / Pay the shop by {when} / Manage under "To do" |
| `bk.more` / `bk.linkNote` | ดูเพิ่ม / การจองผ่านลิงก์ขายเป็นลูกค้าของร้าน — ดูผลได้ที่ "ลิงก์ขายของฉัน" | Show more / Bookings made through sales links belong to the shop's customers — see them under "My sales links" |
| `bk.empty.ALL/HOLD/NAMES_MISSING/ACTIVE/CANCELLED/q` + `bk.emptyLead` `bk.bookNow` `bk.seePast` `bk.seeAll` | ตาม E4 E5 | ตามความหมายเดียวกัน |
| `bk.notFound` | ไม่พบการจองนี้ — อาจไม่ใช่การจองของคุณ หรือร้านปิดการขายให้บัญชีนี้แล้ว | We can't find this booking — it may not be yours, or the shop stopped selling to this account |
| `bd.ref` `bd.guests` `bd.pay.CREDIT/WALLET/PAY_NOW` `bd.remit` `bd.comm` `bd.onlyYou` | อ้างอิงของคุณ {ref} · ผู้เดินทาง · หักวงเงิน/หักกระเป๋าเงิน/โอนก่อนทุกการจอง · ส่งร้าน · คอมมิชชันของคุณ · ตัวเลขเหล่านี้เห็นเฉพาะคุณ — ไม่อยู่บนวอเชอร์ | Your ref. {ref} · Guests · From credit/From wallet/Pay before each booking · To shop · Your commission · Only you see these numbers — they're not on the voucher |
| `bd.payNowTitle` / `bd.payNowLead` | โอน {amount} ให้ร้านภายใน {when} / เวลาของร้าน · การจองยืนยันเมื่อร้านได้รับยอด — ถ้าเลยเวลา ที่นั่งจะถูกปล่อย | Pay the shop {amount} by {when} / Shop's local time · the booking confirms once the shop receives it — after that the seats are released |
| `bd.pax` `bd.paxCount` `bd.start` `bd.startLead` `bd.selfNote` | รายชื่อผู้เดินทาง · {done} จาก {all} คน · เริ่มกรอกรายชื่อ {n} คน · ร้านต้องมีชื่อตามบัตรหรือพาสปอร์ตของทุกคนก่อนวันเดินทาง · สุขภาพ เอกสารแนบ และใบรับทราบความเสี่ยง ลูกค้ากรอกเองกับร้าน | Guest list · {done} of {all} · Start the guest list ({n}) · The shop needs every guest's name as on their ID or passport before the trip · Health details, attachments and the risk acknowledgement are done by the customer with the shop |
| `bd.fs.PENDING/SUBMITTED/NEEDS_FIX/VERIFIED` `bd.empty` `bd.missing` | ยังไม่ครบ · ครบแล้ว — รอร้านตรวจ · ร้านขอให้แก้ · ร้านตรวจแล้ว · ยังไม่กรอก · ขาด: {list} | Incomplete · Complete — waiting for the shop · The shop asked for a fix · Checked by the shop · Not filled in · Missing: {list} |
| `bd.voucher` `bd.voucherWait` `bd.cancelTitle` `bd.cancelLead` `bd.call` | เปิดวอเชอร์ (ไม่มีราคา) · วอเชอร์ใช้ได้เมื่อร้านรับยอดแล้ว · ยกเลิกหรือเลื่อนวัน · ทำในพอร์ทัลไม่ได้ — ติดต่อร้านโดยตรง · โทร {shop} · {phone} | Open voucher (no prices) · The voucher works once the shop receives your payment · Cancel or change date · Not possible in the portal — contact the shop directly · Call {shop} · {phone} |
| `bd.closed` `bd.cancelled` `bd.depCancelled` `bd.acctNoPax` | ปิดรับรายชื่อแล้ว … · ร้านยกเลิกการจองนี้แล้ว … · ร้านยกเลิกรอบนี้ … (D7) · ฝ่ายบัญชีไม่เห็นรายชื่อผู้เดินทาง — เจ้าของ ผู้ดูแล หรือฝ่ายขายเป็นผู้กรอก | ตาม F9 F12 F13 F11 |
| `px.title` `px.g.id/contact/dive/self` | ผู้เดินทางคนที่ {n} จาก {all} · ตามบัตรหรือพาสปอร์ต · ติดต่อและรับส่ง · การดำน้ำ · ลูกค้าทำเองกับร้าน | Guest {n} of {all} · As shown on ID or passport · Contact and pickup · Diving · Handled by the customer with the shop |
| `px.f.fullName nationality sex dob docType docExpiry docNumber phone pickupHotel finSize diveCount certLevel` | ชื่อ-นามสกุล ตามพาสปอร์ต · สัญชาติ · เพศ · วันเกิด · ชนิดเอกสาร · วันหมดอายุ · เลขพาสปอร์ต · โทรศัพท์ / WhatsApp · โรงแรมที่ให้ไปรับ · ขนาดตีนกบ · จำนวนครั้งที่ดำ · ระดับใบดำน้ำ | Full name as in passport · Nationality · Sex · Date of birth · Document type · Passport expiry date · Passport number · Phone / WhatsApp · Hotel for pickup · Fin size · Number of dives · Certification level |
| `px.docHelp` `px.docChange` `px.dobMasked` `px.health.*` `px.waiver.*` `px.files` `px.filesNo` | เก็บแบบเข้ารหัส — บันทึกแล้วจะเห็นแค่ 4 ตัวท้าย · เปลี่ยนเลข · ซ่อนบางส่วนตามที่ร้านตั้ง · ไม่ต้องกรอก/ยังไม่ส่ง/ส่งแล้ว · ยังไม่ลงนาม/ลงนามแล้ว/ต้องลงนามใหม่ · ไฟล์แนบ · ยังไม่มี / เปิดดูไม่ได้ | Stored encrypted — after saving you'll only see the last 4 characters · Change number · Partly hidden by shop setting · Not required/Not sent/Sent · Not signed yet/Signed/Needs re-signing · Attachments · None / Can't be opened here |
| `px.save` `px.saveHotel` `px.saveHint` `px.saved.*` `px.limited` `px.hotelNoClear` | บันทึก · บันทึกโรงแรม · ยังไม่ครบก็บันทึกได้ … · บันทึกแล้ว · {สถานะ} · ลูกค้ากรอกเองกับร้าน … · ลบออกไม่ได้ — แก้เป็นชื่อใหม่ได้ หรือแจ้งร้าน | Save · Save hotel · … |
| `px.err.CUTOFF` `px.err.CLOSED` `px.err.CONTACT_SHOP` `px.err.REV` `px.reload` `px.err.date` | ตาม F8 F9 F10 F14 | ตาม F8 F9 F10 F14 |
| `vc.title` `vc.noPrice` `vc.print` `vc.printHint` `vc.logoLink` | วอเชอร์ {code} · ไม่มีราคา · ส่งให้ลูกค้าได้ · พิมพ์ / บันทึก PDF · ในหน้าพิมพ์ เลือก "บันทึกเป็น PDF" แล้วส่งไฟล์ให้ลูกค้าทางแชทได้ · โลโก้บนวอเชอร์ · เปลี่ยน | Voucher {code} · No prices · safe to send to your customer · Print / Save as PDF · … |
| ป้ายในตัววอเชอร์ (ตาม `lang` ของคำขอ ไม่ใช่ภาษาจอ): `vc.k.code trip date departs guests pickup zone operator contact noRef scan foot` | รหัสการจอง · ทริป · วันที่ · ออกเดินทาง {time} · ผู้เดินทาง · รับที่ · โซน{zone} · ผู้ให้บริการ · เปลี่ยนแปลง / ติดต่อ · ไม่มีเลขอ้างอิง · ให้เจ้าหน้าที่สแกนตอนขึ้นเรือ · เวลาตามเวลาท้องถิ่นของผู้ให้บริการ · แสดงวอเชอร์นี้ตอนขึ้นเรือ | Booking code · Trip · Date · departs {time} · Guests · Pickup · {zone} zone · Operated by · Changes / contact · No agency reference · Show this to the crew at check-in · Times are the operator's local time · show this voucher at boarding |
| `vc.st.NOT_YET CANCELLED EXPIRED DEPARTURE_CANCELLED TRAVELLED` (+ บรรทัดรอง) | ยังใช้เดินทางไม่ได้ · ยกเลิกแล้ว · หมดอายุ · รอบนี้ถูกยกเลิก · เดินทางแล้ว | Not valid yet · Cancelled · Expired · Departure cancelled · Travelled |
| `logo.*` | โลโก้บนวอเชอร์ · ใช้กับร้าน {shop} เท่านั้น · โลโก้ปัจจุบัน · เลือกไฟล์ใหม่ · PNG JPEG หรือ WEBP ไม่เกิน 512 KB … · ยังไม่ได้ตั้งโลโก้ · เจ้าของหรือผู้ดูแลของเอเจนซี่เป็นผู้ตั้งโลโก้ · err.LOGO_TYPE/LOGO_SIZE/UPLOAD (G8) | Voucher logo · Used for {shop} only · … |
| `al.title` `al.all` `al.foot` `al.fail` + `al.k.<kind>` (บรรทัดหลัก 5 ชนิด H2) | แจ้งเตือน · ดูทั้งหมด {n} รายการ · รายการหายเองเมื่อจัดการแล้ว — ไม่ต้องกดอ่าน · โหลดแจ้งเตือนไม่สำเร็จ | Alerts · See all {n} · Alerts disappear on their own once they're dealt with · Couldn't load alerts · (H4) |
- ลบ/เปลี่ยน: `home.upcomingSoon` (ไม่ใช้แล้ว) · `nav.soon` ยังใช้กับปุ่มอื่นไม่ได้ ⇒ ลบถ้าไม่มีผู้ใช้
- ไม่มีชื่อแพลตฟอร์มในข้อความใหม่ใด ๆ

## 7. คำถามที่ผู้คุมต้องตัดสิน
| # | คำถาม | ค่าที่ภาพใช้ (แนะนำ) |
|---|---|---|
| Q1 | แจ้งเตือนทั้งหมดอยู่ที่ไหน (ใบระบุแค่เส้นทาง bookings) | การ์ดบนหน้าสรุป 3 รายการ + "ดูทั้งหมด" = `?alerts=all` บนหน้าสรุปเดิม (ไม่เพิ่มเส้นทาง · ไม่ต้องจุดแดงบนแถบล่าง ⇒ ไม่เรียก portalAlerts ทุกหน้า) |
| Q2 | หน้าผลการจอง A2.1 พาไป `/bookings/[รหัส]?new=1` เมื่อมีรหัส (แก้หนี้ 3 ข้อโดยไม่เพิ่มบริการ) | รับ · แตะไฟล์ `portal-book.tsx` ของ A2.1 (ขยายขอบเขต b ⇒ ผู้คุมอนุญาต) |
| Q3 | หน้าตั้งโลโก้: `/agent/[ร้าน]/logo` (ภาพ) หรือใน `/agent/me` | `/agent/[ร้าน]/logo` เพราะโลโก้ผูก AgentAccount ต่อร้าน (OQ-A22-8) · ทางเข้าจากหน้าวอเชอร์ (OWNER/ADMIN เห็น "เปลี่ยน") |
| Q4 | ตัวกรอง 5 ชิป (เพิ่ม "ยืนยันแล้ว" = ACTIVE ที่บริการมี) หรือ 4 ตามใบ | 5 ชิป เลื่อนแนวนอน |
| Q5 | เปลี่ยนช่วงวัน: ตัวเลือกวันเต็ม หรือ 2 ปุ่ม "ช่วงนี้ (−7..+60)" / "ที่ผ่านมา (−92..วันนี้)" | 2 ปุ่ม + ตัวเลือกวันในกล่อง "เปลี่ยนช่วง" (≤ 92 วัน) |
| Q6 | วอเชอร์ NOT_YET จะบอกเวลาโอนไหม (ต้องเรียก portalBooking เพิ่ม ขัดมติ "หน้าวอเชอร์ใช้ portalVoucher เท่านั้น") | ไม่บอกเวลา — "รอร้านรับยอดส่ง แล้ววอเชอร์จะใช้ได้" (ภาพ G3 มีเวลา = ถ้าผู้คุมอนุญาต) |
| Q7 | วอเชอร์ NOT_YET ปิดปุ่มพิมพ์ · CANCELLED/EXPIRED/รอบยกเลิก พิมพ์ได้แต่ติดป้าย | รับตามภาพ |
| Q8 | ชิ้นวอเชอร์ภาษาตาม `lang` คำขอ (สลับ ไทย/EN บนหน้า) ไม่ผูกภาษาจอ | รับ · ค่าเริ่ม = ภาษาจอ (ใบ: ค่าเริ่ม th) |
| Q9 | ฟอร์มรายชื่อ: หน้าย่อย `?p=<passengerId>` ในหน้ารายละเอียด (ใบมีแค่ 3 เส้นทาง) | รับ · ย้อนกลับ = รายละเอียด · ไม่มีเส้นทางใหม่ |
| Q10 | ช่องว่าง D1 D3 D4 D5 กระทบความถูกต้องของจอ (เวลา/ภาษา/ช่องฟอร์ม) — ทำส่วนเสริมบริการก่อน b (แบบ "งานเสริมหลังจอ" ของ A2.1) หรือ b ทำทางสำรอง | ส่วนเสริมบริการระดับเบาก่อน b: D1 D3 D4 D5 (+D7 D12 ถ้าคุ้ม) · ที่เหลือเป็นหนี้ |
| Q11 | ปุ่ม "เริ่มกรอกรายชื่อ" เรียก portalPaxPrepare ทันที (ถังเขียน) หรือเตรียมเองตอนเปิดคนแรก | ปุ่มชัด ๆ (ไม่เขียนตอนแค่เปิดดู) |
| Q12 | `?new=1` ค้างใน URL ⇒ แชร์/รีเฟรชวันหลังยังขึ้น "เพิ่งจอง" | ลบด้วย `router.replace` หลังแสดงครั้งแรก หรือยอมรับ (ไม่มีผลเงิน) |
