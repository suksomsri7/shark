# wo-notes · TRIPS A2.2 รอบ b — จอการจองของพอร์ทัลเอเจนซี่ + ส่วนเสริมบริการอ่านอย่างเดียว (เลน l4)

ฐาน: `wip/trips-a2.2b-design` @43d451684 + merge `session/trips` (4f380e756 · K1.1 ticket_v2 + ราคาเคบิน) · migrate deploy + generate + seed บนฐาน QC ของเลน

## ทำอะไร
- บริการ (มติรอบ 4 + มติเพิ่ม · อ่านอย่างเดียว · ไม่มีเส้นเขียนใหม่ · ผ่านตัวห่อ portal* เดิม)
  - D1 `tz` ใน portalBookings / portalBooking / portalAlerts (ฝ่ายบัญชีได้ tz ด้วย) · ค่าเริ่มช่วงวัน = วันนี้ตามเขตเวลาร้าน −7..+60 (เลิก BKK ตายตัว)
  - D2 `bookedAt` (TripBooking.createdAt) · D12 `payMethod` ในแถวรายการ — แถวถือที่ = null (OC-B2)
  - D3 `label{th,en}` ใน `lines[]` และวอเชอร์ `guests[]` (ไม่มีป้าย ⇒ รหัสประเภททั้งสองภาษา)
  - D4 `product.titles{th,en}` คู่ `title` เดิม (OC-B1) · แจ้งเตือน `titles`
  - D5 `fields` (ไม่มี OFF/สุขภาพ · ฝ่ายบัญชี = null) + `birthPlace` `lastDiveAt` ในมุมมอง FULL · D7 `departureCancelled`
- จอ: `/agent/[shop]/bookings` (E) · `/bookings/[code]` (F · ?p ฟอร์ม · ?new=1) · `/bookings/[code]/voucher` (G · ?lang) · `/agent/[shop]/logo` (G8 G9) · การ์ดแจ้งเตือนบนหน้าสรุป + `?alerts=all` (H · ไม่เพิ่มเส้นทาง)
  - แถบล่าง "การจอง" เปิด · หน้าสรุป "เดินทางเร็ว ๆ นี้" เป็นลิงก์ · ลบ `home.upcomingSoon` `nav.soon`
  - หน้าจอง A2.1 ผลที่มีรหัส ⇒ `router.replace(/bookings/<code>?new=1)` · รายละเอียดลบ `new` ด้วย `router.replace` (ป้ายยังอยู่บนจอรอบนั้น)
  - action ใหม่: `agentPortalPaxPrepareAction` `agentPortalPaxSaveAction` (ส่งเฉพาะช่องที่เปลี่ยน · rev ล่าสุด · คีย์กันซ้ำสุ่มต่อการกด) `agentPortalSetLogoAction` (FormData)
  - QR วาดจากเมทริกซ์ของ `qrcode` เป็น `<path>` (`components/agent/portal-qr.tsx` · ไม่มี dangerouslySetInnerHTML)
  - ข้อความวอเชอร์ตามภาษาของวอเชอร์ (createTranslator จาก messages/{th,en}/agent.json) ไม่ผูกภาษาจอ
- หนี้ S-4: `BookShell.tsx` `text-[13px]` → `text-sm`

## ผลตรวจ
- qc-trips-a2.2b (จอ · --base 127.0.0.1:3244): 33/33 · qc-trips-a2.2b-svc: 17/20 (ข้อแดง 3 = ข้อสอบ ดูล่าง) · typecheck-studio 0 error · build-studio rc=0 · fitness-agent F-AG0–11 เขียว

## แย้งข้อสอบ (ไม่ได้แก้ไฟล์ข้อสอบ)
- svc K-1 / K-2: `hold ? hold.bookedAt ?? "ไม่มีช่อง" : null` — `??` ทำให้ค่า null ที่ถูกต้อง (มติ OC-B2) กลายเป็น "ไม่มีช่อง" ⇒ ผ่านไม่ได้ทุกกรณี (ผลจริง: แถวถือที่มีคีย์ `bookedAt: null` / `payMethod: null`) — เสนอ `"bookedAt" in hold ? hold.bookedAt : "ไม่มีช่อง"`
- svc X-2 ข้อ 3 `a.includes(BC.cIn1)`: รหัสการจองเป็นลำดับต่อร้าน (`TR-YYMM-NNNN`) ร้าน A กับ C ได้รหัสเลขเดียวกันได้ (มติ a2.2a ORACLE-EDIT r1 "รหัสไม่ซ้ำเฉพาะในร้าน") ⇒ ตรวจรหัสข้ามร้านด้วยสตริงรหัสไม่ได้ — ข้ออื่นของ X-2 (tz/ชื่อสินค้า) ผ่าน
- qc-trips-a2.2a แดงเพราะคีย์ใหม่ (ตามมติข้อ 5 — รอ ORACLE-EDIT):
  - B-1 แถวรายการ: `bookedAt` `payMethod`
  - B-4 / B-7 รายละเอียด: `bookedAt` `tz` `fields` `departureCancelled` + สแกนคีย์ต้องห้ามเจอ `docNumber` = คีย์ใน `fields` (ค่า "REQUIRED" ไม่ใช่เลขเอกสาร · มติ D5 กำหนดรูป `fields: Record<key,…>`)
  - H-2 มุมมองเต็ม: `birthPlace` `lastDiveAt` + `docNumber` (ตัวเดียวกับ fields)
  - L-1 สแกนผลทั้งรัน: `portalBooking: คีย์ docNumber` (fields)
  - N-1 แจ้งเตือน: `titles`
  - V-6 วอเชอร์ guests: `label`

## ต่างจากภาพ/มติ
- วอเชอร์มีหัวจอเอเจนซี่ (.agtop) + แถบล่าง (ข้อสอบ W-10 ต้องมี .agtop/.tabs บนหน้า แล้วซ่อนตอนพิมพ์) — ภาพมีแค่หัวย่อย
- ป้าย "ไม่มีราคา" ใต้หัววอเชอร์ตามภาษาของวอเชอร์ (G-1 ต้องมีข้อความอังกฤษเมื่อ ?lang=en)
- รายการ: "เพิ่งจอง" = จองภายใน 1 ชม. (bookedAt) · ดูเพิ่ม = ไปหน้าถัดไปด้วย cursor (ไม่ต่อท้ายหน้าเดิม) · เปลี่ยนช่วง = ลิงก์ "ช่วงนี้/ที่ผ่านมา" + กล่องเลือกวัน (details)
- ฟอร์ม: ช่องเรียงทีละแถว (ภาพจับคู่ สัญชาติ/เพศ · ชนิดเอกสาร/วันหมดอายุ) · สัญชาติเป็นช่องรหัส 2 ตัว + ชื่อประเทศใต้ช่อง (ภาพเป็นตัวเลือก) · วันเกิดไม่เติมค่าเดิม (แสดงรูปปิดบัง · ใส่ใหม่เมื่อจะแก้) · ชื่อผู้เดินทางแสดงบนหัวฟอร์มตามที่พิมพ์
- หน้า NOT_YET ไม่บอกเวลาโอน (Q6 portalVoucher ตัวเดียว) · .bk ของ CSS ใหม่ผูกใต้ .pg (กันชนปุ่มย้อนกลับ .mh .bk)
- การจองที่ร้านยกเลิกยังแสดงกล่องรายชื่อ "0 จาก N" (ไม่มีปุ่ม) — ควรซ่อน (ยังไม่แก้)

## ทำไม่ได้/ไม่ทำ (นอกขอบเขตมติรอบ 4)
- D6 วันปิดรับเอกสาร · D8 เวลาจบ · D9 included · D10 ลบโลโก้ · D11 holdId/ผลคำขอ · D13 · D14
