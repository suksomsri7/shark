# TRIPS A1.8a — ลิงก์ขายของเอเจนซี่ (เงิน/สิทธิ์ · ไม่มีจอ) · ผู้สร้างรอบ 1 · เลน l4 · 9 ธ.ค. 2569

อ้างอิง: `ledger/trips-briefs/A1.8.md` + มติผู้คุมรอบ 1 (L1–L6 + MINOR) · รอบ 2 (OE-1…OE-13) · ข้อสอบ `scripts/qc-trips-a1.8a.mts` (77 ข้อ)

## สิ่งที่สร้าง
- migration `20270206000000_agency_a18` (เพิ่มอย่างเดียว · ไม่ backfill): AgentLink + unitId/expiresAt/revokedAt/revokedById/createdById/version · แทน `AgentLink_code_check` ⇒ `^[A-Za-z0-9]{22}$` ·
  `AgentLink_revoked_check` · ดัชนี (tenantId, agentAccountId) · `TripBooking_link_check` (linkId ⇒ agentAccountId NULL ∧ collectMode SHOP · m-2/M10) · ดัชนีบางส่วน `TripBooking_link_idx`
  — คิวรีตรวจก่อนลง/ถอยอยู่หัวไฟล์ · ฐาน QC เลน l4: ลงด้วย `prisma migrate deploy` สำเร็จ (ADD CONSTRAINT ตรวจแถวเดิมแล้ว ⇒ แถวที่ฝ่า CHECK ใหม่ทั้งสอง = 0 ณ เวลาลง)
  · ⚠️ ผู้สร้างรันคิวรีตรวจหลังลง ไม่ใช่ก่อน — ฐานหลัก/prod ผู้คุมรันก่อนลงตามหัวไฟล์
- `agency/links-core.ts` (บริสุทธิ์): newLinkCode (randomBytes ไม่เอนเอียง) · linkExpiresAt (A38) · linkDiscountWithinCap (OE-4)
- `agency/links.ts`: createAgentLink · revokeAgentLink · listAgentLinks · resolveAgentLinkForBook · linkPricingOf (port) — สิทธิ์ `agency.link.manage` (เขียน) / `agency.account.view` (อ่าน) · audit `agency.link.create/revoke` ใน tx · กันซ้ำด้วยคีย์ผ่าน audit + advisory lock
- `trips/agency-link-core.ts` (บริสุทธิ์): agentLinkUsable (ตัวเดียวทั้งระบบ) · effectiveLinkCommission (CANCELLED เรียก cancellationOf เดิม) · linkCommissionBucket · linkCommissionRowOf · CSV
- `trips/agency-link.ts`: attribution ของตะกร้า · usableLinkOf (FOR SHARE เมื่อ lock) · bindLinkCommissionInTx (INSERT AgentCommission PAYOUT PENDING ON CONFLICT DO NOTHING) · attributedAgentOf · linkResults · exportLinkResultsCsv
- ค่าตั้ง A38 `agency.link.defaultExpiryDays` (U·A · 0–3650 · ค่าเริ่ม 365) · สิทธิ์ `agency.link.manage`

## hunk ในไฟล์ของใบอื่น
- `trips/pricing-core.ts`: schema `link` (nullable/optional) · เพดาน L6 `capSatang = min(round½↑(base × capPct), gross)` (แทน `mulBpHalfUp(gross, capBp)`) · d ทางลิงก์ = min(bp × base, cap, room) ตัดไม่ปฏิเสธ · ลิงก์ + agentDiscountSatang ⇒ AGENT_DISCOUNT_NOT_ALLOWED · P2 `payToAgent > payable` ⇒ COMMISSION_EXCEEDS_PAYABLE · REASON_TH +1
- `trips/pricing.ts`: PUBLIC ส่ง agentDiscountSatang ⇒ AGENT_DISCOUNT_NOT_ALLOWED · port ทางลิงก์เฉพาะ PUBLIC (เลิกผูก channel AGENT_LINK) · AGENT ไม่ส่ง linkId (m-5)
- `agency/rates.ts`: port ทาง linkId (ไม่มี agentAccountId) → linkPricingOf → loadFacts → ระดับต้องเป็น COMMISSION_PCT/FIXED ไม่มีราคารายคน (L1) → collector SHOP_COLLECTS + link · installAgencyPricingPort ลงทะเบียน registerBookLinkResolver
- `trips/booking-core.ts`: SHOP_COLLECTS ⇒ netToShopSatang = payable
- `trips/booking.ts`: insertBasket รับ attribution · holdTrips (PUBLIC เขียน attribution เฉพาะเมื่อใบเสนอราคามีชั้นเอเจนซี่ · อื่นส่ง attribution ⇒ ATTRIBUTION_PUBLIC_ONLY) · prepareTripConfirm (PUBLIC แทน attribution ด้วยของตะกร้า · ไม่ตรง ⇒ ATTRIBUTION_MISMATCH · ลิงก์ใช้ไม่ได้ ⇒ STATE_CONFLICT LINK_INVALID รวมกรณีเพิกถอนระหว่างคิดราคา) ·
  finalizeCoreInTx (linkId/agentUserId/marketingEligible(A31)/salesStaffId(?s) + ล็อกสุดท้าย AgentLink/AgentAccount FOR SHARE แล้ว INSERT คอมฯ · ไม่ผ่าน ⇒ abort LINK_INVALID) · bookTripsNow กัน attribution · changeTripBooking กัน linkId (L3 · ไม่กัน moveCancelledBookingInTx)
- `platform/trips-book.ts`: หน้าสินค้า/ถือ/หน้ายืนยันใช้ลิงก์ที่เซิร์ฟเวอร์ผูก (L2) · ถือ: ผูก a/s ใหม่ · nonce เดิมแต่ attribution ต่างจากตะกร้า ⇒ STALE_FORM · backQuery + sel (ra/rs) พารหัสกลับตอนถือใหม่ · บรรทัด VAT นับส่วนลดจากคอมฯ
- `platform/trips-public.ts`: ชนิด resolver (+productId/unitId/showBrand) · bindLink ติดตั้งชั้นเอเจนซี่ก่อนผูกครั้งแรก (sellableFor) · ref ชนิด "staff" + resolveBookStaff (เพดาน 200 · trips.booking.create ในหน่วย) · bookLinkOf · carry.s
- `platform/trips-public-core.ts`: BookCarry.s · bookHref พา s

## ต่างจากใบ/มติ/OE
- effectiveLinkCommission อยู่ฝั่ง trips (agency-link-core) ไม่ใช่ agency/links-core ตามข้อเสนอ M-3 — trips import agency ไม่ได้ (F2) · ใช้ cancellationOf เดิมตามมติ L4
- ?s: trips-book แก้รหัส HMAC → userId แล้วส่งเป็น `attribution.staffCode` ให้ holdTrips · บริการตรวจซ้ำแค่ "เป็นสมาชิกที่ตอบรับแล้วของร้าน" (ผู้เรียกบริการตรงด้วย userId ที่รู้ได้ — ไม่มีเงิน)
- `salesUserId` ของลิงก์ไม่ถูกตรวจกับ AgentUser (ตารางตัวตนเอเจนซี่แตะได้เฉพาะ entry.ts · F17.1) — ตรวจรูปอย่างเดียว
- ลิงก์ไม่มีหน่วย/สินค้า: ค่าตั้ง A24/A38 ตอนสร้างอ่านที่หน่วยอ้างอิง (หน่วยแรกที่บัญชีรับ → หน่วยทัวร์แรกของร้าน) — ScopeRefs บังคับ unitId
- รหัส STATE_CONFLICT ของ revokeAgentLink อยู่ในชนิด AgentLinkFail ของไฟล์ (AGENCY_ERROR_CODES อยู่ใน accounts-core ไฟล์ต้องห้าม)
- linkResults.rows มี bookingId/linkId/pax เพิ่ม (ฝั่งร้าน · ไม่มีชื่อ/เบอร์)

## ยังไม่ยืนยัน
- คิวรีตรวจก่อนลงบนฐานหลัก/prod (ผู้คุม) · LIFF/ฝังเว็บ data-agent (ไม่มีข้อ) · marketingEligible เมื่อ A31 เปิด (ไม่มีข้อ) · ขีด room ของ d

## รอบแก้ (มติผู้คุม รอบ 3 · G1–G5) — ผู้สร้าง b2
- **G1** `agency-link-core.ts` CANCELLED: refundNonPt ที่ส่งเข้า cancellationOf = base − clamp(รับสุทธิส่วนไม่ใช่เก็บแทน − คืนส่วนไม่ใช่เก็บแทน, 0, base) ⇒ ไม่เคยจ่าย 0 · มัดจำตามสัดส่วน (21,000) · จ่ายครบค่าเดิม (ง′ 52,500 · ง 0)
- **G2** `trips-book.ts confirmBookHold`: STATE_CONFLICT LINK_INVALID ⇒ PRICE_CHANGED { heldTotalSatang, totalSatang = quoteTrips ไม่มีลิงก์, rehold (ตัด `a` ออกจาก query) }
- **G3** `links.ts createAgentLink`: ผู้ใช้ไม่ unrestricted ไม่ส่ง unitId ⇒ ส่ง productId ⇒ ผูก unitId = หน่วยของสินค้า (ตรวจบัญชีรับหน่วยนั้น) · ไม่ส่งทั้งคู่ ⇒ VALIDATION UNIT_REQUIRED
- **G4** `agency-link.ts linkResults/CSV`: JOIN AgentAccount แล้วกรองแบบ visible() ของ listAgentLinks (unitIds ว่าง หรือมีหน่วยที่ผู้อ่านเข้าได้)
- **G5** `rates.ts` port ทางลิงก์ทับ sellerOfRecord = SHOP_PRINCIPAL
- นอก G (ตามข้อสอบ LB-15 ของผู้เขียนข้อสอบ · ผู้คุมข้อ 3จ): `trips-public.ts openBookShop` หน้าร้าน ?a ของลิงก์ทั้งร้าน ⇒ carry.a = รหัส (ไม่นับเปิดดู)
- ผล: a1.8a 90/90 (P0 13/13) · w1.2 ดู summary.txt · fitness 58/58 · typecheck rc 0 · log /root/trips-runs/l4-a18a-b2/
- **G6** หน้าร้าน `openBookShop` ผูก ?a ฝั่งเซิร์ฟเวอร์ (ลิงก์ทั้งร้านเท่านั้น · ใช้ไม่ได้ ⇒ เหมือนไม่มีรหัส) + ?s (ตรวจกับหน่วยใดของร้าน) · `carry.s` ใส่เฉพาะเมื่อแก้ได้ (w1.1 TK-7/TK-8 ตรึง carry = {lang, a}) ·
  หน้า `/book/[shop]` `/t/[slug]` `/cal` + BookIndex/BookProduct/BookCalendar พา a/s ทุกลิงก์ · หน้าสินค้าใส่ a/s ใน `base` ของใบเสนอราคา/ฟอร์มถือ (ก่อนหน้านี้ฟอร์มถือไม่พา a ⇒ ลิงก์ไม่ถึงตะกร้าจริงบนเว็บ) · ไม่มี ?a/?s ⇒ HTML เดิม
- ผลหลัง G6: a1.8a 90/90 · w1.1 84/84 · w1.2 99/99 · fitness ผ่าน (pre-commit) · typecheck rc 0
