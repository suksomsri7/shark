# A2.2 รอบ a — พอร์ทัลเอเจนซี่: การจองของฉัน · ผู้เดินทาง (AGENT) · วอเชอร์ไม่มีราคา · โลโก้ · ฟีด (ผู้สร้าง · 11 ธ.ค. 2569)

ฐาน `wip/trips-a2.2` `79b763641` · ระดับเต็ม · ไม่มี migration · ไม่มีจอ/อีเมล/portalPaxLink · ไม่แตะไฟล์ต้องห้าม (F-3)

## ทำอะไร
- `platform/agent-auth.ts` (ต่อท้าย · เพิ่มอย่างเดียว): ตัวห่อ 8 ตัว `portalBookings portalBooking portalPaxPrepare portalPaxSave portalVoucher portalLogo portalSetLogo portalAlerts` → `portalCall` เดิม · `portalVoucher` ฉีด `bookVoucherQrPayload` (platform/trips-book) · `portalSetLogo` ส่ง `meta.storage` (OC-6)
- `agency/agent-portal.ts`: บริการ 8 ตัว · ลำดับ: บทบาท → ถัง (อ่าน/เขียน A2.1) → zod strict → (สุขภาพ/ผู้ปกครอง/isMinorDeclared/docNumber:null ⇒ FORBIDDEN ก่อนแตะ id) → การจองตามรหัสในขอบเขต (`agentBookingOf`) → trips · ไม่พบ ⇒ `agencyFail("NOT_FOUND")` ตัวเดียวกับประตู · ผลพลาดผู้เดินทาง `{code,message,reason?,rev?,fields?}` (STATE_CONFLICT ไม่อยู่ใน AGENCY_ERROR_CODES จึงไม่ผ่าน tripsFailOf)
- `agency/portal-core.ts`: VM บริสุทธิ์ (แถวรายการ · วอเชอร์ไม่มีช่องเงิน · ฟีด) · cursor ทึบ · ช่วงวัน ≤ 92
- `trips/agency-portal-read.ts`: `agentBookingsOf` (SQL เดียวต่อหน้า) · `agentBookingOf` · `agentAlertsOf` · ทุกคิวรี tenantId + agentAccountId + `linkId IS NULL` + หน่วยของบัญชี + SALES ⇒ agentUserId
- `trips/passengers.ts` (เพิ่มอย่างเดียว · numstat ลบ 0): ผู้เขียน AGENT เข้า `writeCore` เดิม (keyHash `ag:<acc>:<member>` · T30 · อ่านการจองซ้ำ FOR SHARE ใน tx · ด่าน B1 ซ้ำในแกน · audit `trips.passenger.agent_wrote` {agentAccountId, memberId}) · `agentPassengersOf` (FULL/LIMITED · HealthView SN-3 · ไม่มี MEDICAL) · `agentEnsurePassengerSlots` (ทางของ AGENT · FOR UPDATE · audit via AGENT) · `agentSavePassenger`
- `trips/passengers-core.ts` (เพิ่มอย่างเดียว): ค่า `submittedVia: "AGENT"` (อ่านผ่าน `submittedViaOf`) · `AGENT_HEALTH_VIEW`
- `scripts/fitness.mts`: F18.5 เพิ่มชื่อตัวอ่าน/ทางผู้เดินทางใหม่ 6 ชื่อ

## การตัดสินใจนอกใบ
1. **F-4 (ห้ามลบบรรทัด) บังคับวิธีเขียน**: `Writer`/`keyHashOf`/`nextFormStatus`/T30 ของ T0.8 แก้บรรทัดไม่ได้ ⇒ ใน `writeCore` ใช้ตัวแปรเงา (`keyHashOf`, `nextFormStatus` ในฟังก์ชัน) + บล็อกแทรก · ผู้เขียน AGENT ส่งเป็น `as unknown as Writer` · ทาง LINK/STAFF ไม่เปลี่ยน (ตัวเงาคืนค่าเดิมเมื่อไม่ใช่ AGENT)
2. แถว PICKUP_ONLY (VERIFIED · SUBMITTED ของ STAFF · ส่งผ่าน LINK) แก้โรงแรมแล้ว **คงสถานะแบบฟอร์มและผู้ส่งเดิม** (VERIFIED ไม่ถูกลดขั้น · แถวของลูกค้ายังเป็น LINK/มุมมอง LIMITED) — ไม่งั้นแถว LINK กลายเป็น AGENT แล้วเปิดมุมมองเต็ม
3. "แก้ dob ไม่ได้": ล็อกเมื่อสุขภาพ ∉ {MISSING, NOT_COLLECTED} **หรือมีหลักฐานลงนามใด ๆ** (รวม NEEDS_RESIGN · ปลอดภัยกว่า "SIGNED")
4. **รายการรวม hold ที่ยังถือ** (ACTIVE · ยังไม่มีการจอง · ไม่มีรหัส) เป็นแถว "ถือที่" ในมุมมอง ALL/HOLD (ใบ §1 ตัวกรอง "ถือที่" · `holdExpiresAt`) · เรียง (travelDate, hold ก่อน, รหัส) · cursor มี id ของ hold (A2.1 คืน holdId อยู่แล้ว) — R-3 นับ 20 แถว = 18 การจอง + 2 hold ของ N-1
5. ACTIVE = CONFIRMED/PART_PAID/PAID · ปิดรับรายชื่อ = CANCELLED EXPIRED TRAVELLED NO_SHOW · piiPurgedAt · หลัง endsAt
6. ช่วงค่าเริ่มคิดด้วย Asia/Bangkok (SN-1) · timeText ตามเขตเวลาหน่วย · ชื่อทริปในรายการ/ฟีดเป็นไทย (ไม่มี lang ในสัญญา)
7. วอเชอร์: `included = []` (แหล่งยังไม่ตัดสิน · ข้อความอิสระของสินค้าอาจมีราคา ⇒ ไม่ใส่) · `contact` ตาม A33 (VIA_AGENT = ชื่อตัวตน + `AgentAccount.contact.phone` · DIRECT = ชื่อร้าน + `trips.public.shopContact.phone`) · pickup = โซนของการจอง + โรงแรมของผู้เดินทางคนแรก · `shopContact.phone` จากค่าตั้ง shopContact (ไม่ใช้ promptpay)
8. ชื่อเอเจนซี่จาก `entry.identityPublicByIds` (F17.1) · A34 ไม่อ่านเลย — ปฏิบัติเหมือนปิดเสมอ (OQ-A22-5)
9. ฟีด: REQUEST_DECIDED = REJECTED หรือ APPROVED ที่ยังไม่มีการจอง ใน 72 ชม. (SALES = ที่ตัวเองขอ) · BOOKING_CANCELLED_BY_SHOP = การจองของฉันที่ CANCELLED ใน 7 วัน (เอเจนซี่ยกเลิกเองไม่ได้)

## ข้อสอบที่แดงโดยตั้งใจ/ขัดกันเอง (ไม่แก้ข้อสอบ)
- **P-10**: มติรอบ 2 ข้อ 1 — แถว SUBMITTED ที่ AGENT ส่งเอง ⇒ `editable ALL` (ข้อสอบยังคาด CONTACT_SHOP ตาม OC-4 เดิม)
- **L-1**: `FORBIDDEN_KEYS` มี `url` แต่ SN-1 กำหนด `portalLogo/portalSetLogo → { url }` · และ URL โลโก้มี tenantId ใน path (มติรอบ 1 ข้อ 8 รับเป็นข้อยกเว้น) ⇒ แดงจากผลของสองตัวห่อนี้เท่านั้น

## หนี้ / ยังไม่มั่นใจ
- แถว LINK ที่ NEEDS_FIX แล้วเอเจนซี่แก้โรงแรมจนครบ ⇒ สถานะคงเดิม แต่ `writeCore` ยังยิงอีเวนต์ form_completed (ตัวแปร `transitioned` แก้ไม่ได้โดยไม่ลบบรรทัด)
- ช่วงเวลาฟีดเป็นค่าคงที่ (OQ-A22-6) · `included[]` ว่าง
- มุมมองเต็มส่ง `phone` ของผู้เดินทางที่ร้าน/เอเจนซี่กรอก (ตามใบ §2.2) · แถว LINK ส่งชื่อ+โรงแรม (OQ251 ประกาศความเป็นส่วนตัว)

## รอบแก้เดียว (มติผู้คุม รอบ 3 · ผู้ตรวจ FIX FIRST)
- **BLOCKER-1 ที่มาของแถว (ปิดไว้ก่อน):** `agentOwnsRow` — FULL + ALL เฉพาะ (ก) แถวว่างไม่เคยถูกเขียน: rev 0 · PENDING · answers มีแค่ v/rev/fields ว่าง · ทุกคอลัมน์ค่าว่าง · ไม่มีหลักฐานลงนาม/ผู้ปกครอง/เลขเอกสาร · ไม่มีแถว TripDocument ใด (รวมที่ลบแล้ว) หรือ (ข) `answers.origin = {via:"AGENT", agentAccountId = ผู้เรียก, rev = rev ปัจจุบัน}` ∧ ไม่ VERIFIED · นอกนั้น LIMITED + PICKUP_ONLY
  - origin ตั้งในทาง AGENT ของ writeCore ทุกครั้ง (ผูก rev ใหม่) · ทาง LINK/STAFF/ลงนาม/ถอน/สถานะ/ลบ PII สร้าง answers ใหม่ (parseAnswers ไม่รู้จัก origin) และ rev ขึ้นเสมอ ⇒ เครื่องหมายหาย/ไม่ตรง rev ⇒ ไม่กลับเป็นของเอเจนซี่อีก — ใช้หลักฐาน "origin ตรง rev" แทน flag linkTouched/staffTouched (มติรอบ 3 ข้อ 1 "หรือเทียบจากหลักฐานที่ไม่ถูกทับ") ⇒ **ไม่ต้องแตะทาง LINK/STAFF เลย** (t0.8 ตรึง)
  - ไม่ใช้ submittedVia ตัดสินอีก (`submittedViaOf` คงไว้ใน core แต่ไม่ใช้เป็นด่าน)
- **MAJOR-1:** `agentPickupCore` ทางแยก — UPDATE `answers || {rev, fields.pickupHotel}` CAS rev · ไม่แตะ formStatus/submittedVia/fixReason/คอลัมน์อื่น · ไม่มีอีเวนต์ · ค่าว่าง/ไม่ส่ง ⇒ VALIDATION · ช่อง OFF ⇒ FIELD_OFF · อ่านการจอง FOR SHARE ใน tx · audit `trips.passenger.agent_wrote` {op PICKUP_ONLY, keyHash, bodyHash · ไม่มีค่าโรงแรม} · กันซ้ำจากแถว audit นี้ · ตัวเงา `nextFormStatus`/keep ของรอบก่อนถูกถอด
- **W-10:** `portalLogoTypeOf` (portal-core) — PNG: IHDR ยาว 13 ที่ไบต์ 8–15 + กว้าง/สูง > 0 · ≥ 33 ไบต์ · JPEG: SOI + มาร์กเกอร์ถัดไปถูกรูป (APPn/DQT/SOFn/DHT/COM) · ≥ 100 ไบต์ · WEBP: RIFF…WEBP + chunk แรก VP8␠/VP8L/VP8X ยาวไม่เกินไฟล์ · ≥ 30 ไบต์ · ต้องตรงกับชนิดจาก sniff
- MINOR: วอเชอร์ของ ACCOUNTING ไม่มีโรงแรมรับ · ลบโลโก้เดิมล้ม ⇒ ops WARN ผลยัง ok · ฟีด HOLD_EXPIRING กรอง `bookingId IS NULL` · `agentBookingOpenInTx` ตรวจ endsAt (วันเดินทาง/ปิดรับ) ใน tx + `linkId IS NULL`

## ข้อสอบที่แดงเพราะมติรอบ 3 (r1 `63f4b7284` · 68/75)
- P-9 · P-11 · H-1 · H-2 · L-2 · W-7: แถวในฟิกซ์เจอร์ที่ STAFF/ข้อสอบเขียนตรง ตอนนี้เป็น LIMITED (+PICKUP_ONLY) ตามข้อ 1
- LG-2 (webp): ฟิกซ์เจอร์ WEBP มีแค่ RIFF…WEBP ไม่มี chunk แรก ⇒ ปฏิเสธตามข้อ 3

## หนี้เพิ่ม
- เหตุ CONTACT_SHOP ของล็อก dob อาจบอกใบ้ว่ามีสถานะสุขภาพ/ลงนาม (โอกาสต่ำ: หลังข้อ 1 แก้ dob ได้เฉพาะแถวที่เอเจนซี่กรอกเองและไม่เคยผ่านลิงก์/พนักงาน)
- REQUEST_DECIDED ในฟีดยังไม่มีข้อสอบ
- OQ252: เบอร์ติดต่อบนวอเชอร์ = `AgentAccount.contact.phone` ที่เอเจนซี่กรอกตอนสมัคร
- พนักงานส่ง NEEDS_FIX บนแถวที่เอเจนซี่กรอก ⇒ rev ขึ้น ⇒ เอเจนซี่แก้ได้แค่โรงแรม (ปิดไว้ก่อนตามมติ · ร้านต้องแก้เองหรือออกลิงก์)

## ต่อท้ายรอบแก้ (ผู้คุม: วงจร "ร้านตีกลับ → เอเจนซี่แก้")
- `setPassengerFormStatus` (แทรก 3 บรรทัด): เปลี่ยนเป็น **NEEDS_FIX** (สถานะอย่างเดียว ไม่แก้ค่าช่อง) บนแถวที่ origin ยังมีผล (via AGENT · `origin.rev` = rev ก่อนเปลี่ยน) ⇒ คง origin และเลื่อน `origin.rev` = rev ใหม่ · VERIFIED/ทางอื่นทั้งหมด ⇒ origin หลุดเหมือนเดิม · ผล/audit/อีเวนต์ของทางพนักงานไม่เปลี่ยน (t0.8 160/160)
- ทดสอบเอง (สำเนาชุด a2.2a + 2 ข้อ วางชั่วคราวใน scripts แล้วลบ · log `/root/trips-runs/a22a/builder-r2-selftest.log`): เอเจนซี่กรอกครบ → ร้าน NEEDS_FIX ⇒ FULL · ALL · fixReason → แก้ ⇒ SUBMITTED + origin ตรง rev ✓ · พนักงานแก้ช่องแล้ว NEEDS_FIX ⇒ LIMITED ✓ · VERIFIED ⇒ LIMITED ✓ · ชุดเดิมยังแดง 7 ข้อเดิม (ไม่เพิ่ม)
- ปิดหนี้ "พนักงานส่ง NEEDS_FIX ⇒ เอเจนซี่แก้ได้แค่โรงแรม" (ข้างบน)

## O-12 (ข้อสอบ r2 de3e1ba7e)
- `agentBookingOpenInTx`: ล็อกการจอง FOR SHARE (ตารางเดียว) แล้วอ่าน `TripDeparture.endsAt` ด้วยคำสั่งแยก (snapshot ใหม่หลังรอล็อก · ไม่ล็อกแถวรอบ) — ใช้ทั้งทางเต็ม (writeCore) และทางโรงแรม · a2.2a 88/88 · t0.8 160/160
