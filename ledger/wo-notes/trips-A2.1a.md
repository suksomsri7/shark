# A2.1 รอบ a — พอร์ทัลมือถือของเอเจนซี่: บริการ/VM/สิทธิ์ (ผู้สร้าง · 9 ธ.ค. 2569)

ฐาน: `wip/trips-a2.1` `f819064de` · ระดับเต็ม · ไม่มี migration · ไม่มี route/คุกกี้/จอ · ไม่แตะไฟล์ต้องห้าม §8 (O-7 ✅)

## ทำอะไร
- `agency/portal-core.ts` (บริสุทธิ์): `PortalScope` · `accountsInScope` (ตัดรายการบัญชีตามขอบเขต · D2) · `threeNumbersOf(quote, money)` (สร้างอ็อบเจ็กต์ใหม่จากช่องอนุญาต · การลบเดียว = วงเงินหลังจอง) · `seatsOf` · รูปคีย์ฟอร์ม `pbh_/pbc_`
- `agency/agent-sell.ts` + `agent-book.ts`: แยกแกน `…Impl(actor, input, opts, scope?)` — ชื่อเดิมเรียกแกนโดยไม่ส่ง scope (ผลเดิมทุกคีย์ · กลุ่ม O ✅ + ชุดเพื่อนบ้าน) · ชุดใหม่ 7 ตัว `…InScope(scope: PortalScope, …)` (scope บังคับในชนิด · ปฏิเสธ `channel` ในอินพุต) · `failOfTrips` ส่งออก (เดิมเป็นภายใน)
- `agency/agent-portal.ts`: บริการ `portalHomeOf · portalCatalogOf · portalAvailabilityOf · portalQuoteOf · portalHoldOf · portalBookOf · portalBookReplayOf (D5) · portalConfirmOf · portalReleaseOf · portalCancelRequestOf · portalLinkResultsOf` · ถังอ่าน `agency:portal:read:<t>:<acc>:<member>` 600/ชม. → `agency:portal:read:<t>:<acc>` 2,000/ชม.
- `platform/agent-auth.ts` บล็อกต่อท้าย (m10): ตัวห่อ 10 ตัว + `portalGateOf` (session → ร้านจาก slug → บัญชีของตัวตน → สมาชิก active · สร้าง PortalScope ที่นี่ที่เดียว) · ไม่ผ่าน = `agencyFail("NOT_FOUND")` ตัวเดียว · `portalBook` เท่านั้นลองทางผลเดิมเมื่อบัญชีไม่ ACTIVE
- `trips/agency-portal-read.ts`: `agentSalesOf` (ตามวันสร้างการจองในเขตเวลาร้าน · การจองของบัญชี = agentAccountId ?? บัญชีของลิงก์ ในคิวรีเดียว · SALES + agentUserId) · `agentUpcomingOf` · facade trips
- `trips/agency-link.ts`: แยกแกน `resultsOfLinks` ออกจาก `readerOf` · ทางร้านเดิมเรียกแกนเดียวกัน (O-6 · a1.8a ✅) · `agentLinkResultsOf` (ลิงก์ของบัญชีเท่านั้น · หน่วย = unitIds ของบัญชี · SALES = salesUserId และ agentUserId ตัวเอง · linkId กรองหลังอ่าน)
- `agency/agent-money-statement.ts`: `myOpenStatementDue` (ใบ ISSUED/PARTIAL ค้าง > 0 · ครบกำหนดเร็วสุด · ctx SYSTEM)
- `scripts/fitness.mts`: F18.5 (ตัวอ่านพอร์ทัลของ trips เรียกได้เฉพาะ trips/** + agency/agent-portal.ts) · F18.6 (agent-auth ไม่เรียกชื่อเดิม 7 ตัว · import ฝั่งเอเจนซี่ทาง agent-side เท่านั้น)

## การตัดสินใจนอกใบ
1. **บทบาทก่อน id** ในตัวห่อเขียน (hold/book/confirm/release/cancel): ACCOUNTING ⇒ FORBIDDEN ก่อนแตะ id ใด (ไม่เผยการมีอยู่ · ต่างจากทางเดิมที่ด่านหน่วยก่อนบทบาท แต่ไม่มี oracle เพราะคำตอบเหมือนกันทุก id)
2. `agentAvailabilityInScope` ยอม ACCOUNTING (ตาราง §3 "ที่ว่าง+ราคา ✓ อ่าน") — ทางเดิมคง OWNER/ADMIN/SALES
3. `portalHold` ปิด SHOP_COLLECTS ก่อนถือด้วย (มติรอบ 2 ข้อ 6 ระบุ book · ขยายให้ hold เพราะ hold นั้นยืนยันไม่ได้อยู่แล้ว) · `portalConfirm` ปิด NET/ร้านเก็บด้วย quote ก่อนยืนยัน (กัน hold ทางเดิมของสินค้า NET ถูกยืนยันผ่านพอร์ทัล)
4. ตรวจ "มีราคาขายขั้นต่ำ" จากใบเสนอราคาเท่านั้น (คำเตือน `AGENT_ACTUAL_SALE_MISSING` ของด่านขั้นต่ำ pricing-core:1110) — ไม่อ่านแถวบัตรราคาเอง (แหล่งเดียว D3)
5. `portalQuote` m9: รอบต้องอยู่ในผล `agentAvailabilityInScope` วันเดียว และ `saleBlock = null` (ปิด ⇒ BAD_STATE reason = saleBlock) · วงเงินใช้หน่วยของรอบ (m11 · `myMoneyInScope({unitId})`)
6. `perAdult` ใน portalAvailability ไม่ใส่วงเงิน (money null ⇒ creditLeft null) — วงเงินอยู่ที่ portalQuote
7. แค็ตตาล็อก: `productType <> LIVEABOARD AND currency = THB` (รวม ATTRACTION ถ้ามี) · ป้าย requestFirst = แม่แบบตัวแรกที่ตั้ง requestFirst ของบัญชี ไม่งั้นค่าตั้ง A19 (ป้ายเท่านั้น)
8. D5 หา hold ด้วย `idemKeyFor(actor AGENT, pbh_<คีย์>)` + departureId แล้วเรียกยืนยันซ้ำ · คืนเฉพาะผล `duplicated` · อื่น ⇒ NOT_FOUND
9. สรุปหน้าแรก: "ขายแล้ว" = CONFIRMED PART_PAID PAID TRAVELLED NO_SHOW · คอมฯ หักแล้วไม่กรองสถานะการจอง (กรองแค่ VOID ตามมติรอบ 2 ข้อ 2) · เงินของ SALES = `{method, creditLeftSatang}` · ต้องทำ = hold ACTIVE ของบัญชี (ไม่รวม PAY_NOW ที่ HOLD — หนี้)

## ข้อสอบที่ไม่เขียว (หยุดตามกติกา · ไม่แก้ข้อสอบ)
- **F-4**: สแกนลายเซ็น agent-auth พบ `setAccountMember(token, input: { agentAccountId; targetUserId; role })` (`agent-auth.ts:643` · ของ A1.2a มีอยู่ก่อนใบนี้) — ขัดกับกฎ §3 "ไม่มีฟังก์ชันส่งออกที่รับ agentAccountId" ตามตัวอักษร · ตัวห่อใหม่ทั้ง 10 ตัวไม่รับ · แก้ได้ทางเดียวคือเปลี่ยน API ของ A1.2 (นอกขอบเขต) หรือซ่อนชื่อช่องด้วย type alias (หลอกตัวสแกน — ไม่ทำ) ⇒ ผู้คุมตัดสิน (ยกเว้น setAccountMember ใน F-4 หรือเปิดงานแยก)
- **P-9 กรณี KM** (คอมฯ 15% + `minSellMinor` บนแถว AgentRate): แกนไม่ส่งขั้นต่ำของโหมด PCT เลย — `rates-core.ts:277` ปฏิเสธ PCT+minSell ตอนบันทึก (MODE_VALUE_MISMATCH) และ `rates-core.ts:436` สร้างระดับ PCT โดย `minSellMinor = null` ⇒ ใบเสนอราคาไม่มีสัญญาณขั้นต่ำ · แกนเองก็ไม่บังคับ ⇒ ไม่มีช่องโหว่ E1 ในโหมดคอมฯ · ฟิกซ์เจอร์ KM เป็นสถานะที่สร้างผ่านบริการไม่ได้ (insert ตรง) · ผลจริง: quote bookable true 820,000/718,150 · book ด้วย remit 720,000 ⇒ PRICE_CHANGED + hold ค้าง (เพราะข้อสอบส่งยอด NET) · KN/KK ผ่านทุกข้อ ⇒ ผู้คุมตัดสิน (ถอดกรณี KM หรือสั่งให้อ่านแถวบัตรราคาเพิ่ม — ซึ่งจะเป็นแหล่งที่สองนอก quote)

## หนี้
- p95 portalAvailability ≈ 1.7 วิ (เป้า 1.5) บนฟิกซ์เจอร์ที่วันนั้นมี ~20 รอบ — quoteTripLine ต่อรอบ ~10 คิวรี · ทางแก้: จำผล port ต่อ (สินค้า, รอบ) ในคำขอเดียว (m2)
- น้ำหนักถัง rate ตามจำนวน quote (m2 · มติรอบ 2 ข้อ 7)
- m5 (overdue + BLOCK_NEW ⇒ ปิดปุ่มยืนยัน) ยังไม่คืน `overLimitAction` · จอ (รอบ b) ใช้ `overdue` แสดงป้าย
- "ต้องทำ" ของ SALES ยังทั้งบัญชี (TripHold ไม่เก็บผู้ถือ · มติรอบ 2 ข้อ 11) · ไม่รวม PAY_NOW ที่รอร้านรับยอดส่ง
- คอมฯ ลิงก์ "ถึงกำหนด" ในการ์ดเดินทางแล้ว (มติรอบ 2 ข้อ 11)
- `dueDate` = วันที่ UTC ของ `dueAt` (ไม่แปลงเขตเวลาร้าน)
- qc-trips-a1.2 G-2 แดงเพราะ qc-trips-a1.1 T-6 (คอลัมน์ฐาน `AgentCommission.earnedSatang/earnedVatSatang` ของ T1.5a1 เกินสเปก A1.1) — ของเดิม ไม่เกี่ยวกับใบนี้ (ไม่มี migration)

## จำนวนคิวรีจริง (พูลแอป · รันข้อสอบ a2.1a ทั้งชุด · ช่วง = จากคิวรี session ของประตูถึงประตูถัดไป ⇒ อาจรวมคิวรีทางเดิมที่ข้อสอบเรียกต่อท้าย)
| ตัวห่อ | n | ต่ำสุด | มัธยฐาน | สูงสุด |
|---|---|---|---|---|
| portalHome | 16 | 23 | 31 | 103 |
| portalCatalog | 10 | 10 | 10 | 10 |
| portalAvailability (มีราคาต่อหัว) | 9 | 52 | 227 (~20 quote) | 227 |
| portalQuote (สำเร็จ) | 18 | 27 | 63 | 106 |
| portalHold (ถือสำเร็จ) | 4 | 66 | 66 | 66 |
| portalBook (จองสำเร็จ) | 13 | 176 | 211 | (B-1 ยิงพร้อมกัน 20 ครั้งรวมช่วงเดียว) |
- Q-2 ของข้อสอบ: portalHome p95 ≈ 335 มิลลิวิ / 31 คิวรี · portalCatalog ≈ 101 มิลลิวิ / 10 · portalAvailability ≈ 1,680 มิลลิวิ / 227
- รอบ 4 (M-6c · มติผู้คุม): `priorBookOf` ไม่ตรวจ `agentAccountAdmits` หน่วยปัจจุบันแล้ว — ลองซ้ำหลังจองสำเร็จได้ผลเดิมแม้ร้านเอาหน่วยออกจากบัญชีภายหลัง · เงื่อนไขที่คง: hold `pbh_` ของ tenant+บัญชี · departureId ตรง · ตะกร้า `pbc_` แฮชคำขอตรงทุกช่อง (`agencyConfirmReplayOf` ไม่มีด่านหน่วย จึงไม่ต้องผ่อน) · คำขอใหม่/ต่างยังผ่าน `slotIn` ด่านหน่วยตามเดิม

## งานเสริมหลังจอ b (10 ธ.ค. 2569 · ผู้สร้างบริการ · กิ่ง wip/trips-a2.1b · อ่านอย่างเดียว · ไม่มีสูตรเงิน/migration)
ปิดช่องว่างบริการข้อ 1–5 + 7 ของ `trips-A2.1b.md` — เพิ่มฟิลด์อย่างเดียว (ช่องเดิมทุกช่องค่าเดิม · ข้อสอบ a2.1a 114/114 ไม่แก้ข้อสอบ)
- `portalAvailability` ระดับบน: `tz` (เขตเวลาของหน่วยของสินค้า) · `paxTypes: [{paxTypeId, label{th,en}, countsCapacity, minAge|null, maxAge|null}]` (TripPaxType active ของสินค้า เรียง sortOrder,id — id ชุดเดียวกับ quote/book/confirm) · ต่อรอบ: `startsAt` (ISO) · `startTime` ("HH:mm" เวลาของหน่วย)
  - คิวรี: +1 (`productMetaOf` = หน่วย+ประเภท) แต่ตัดคิวรีหาผู้ใหญ่เดิม (ผู้ใหญ่ = ตัวแรกที่ countsCapacity ในรายการเดียวกัน ลำดับเดียวกัน) · คิวรีรอบเดิมขยายจาก "รอบที่เลือก" เป็น "ทุกรอบของช่วง" (เพื่อ startsAt · ราคายังคิดเฉพาะรอบที่เลือก) ⇒ เมื่อมีรอบในวันที่เลือก จำนวนคิวรีเท่าเดิม (Q-2 227 → 227) · วันที่เลือกไม่มีรอบ = +2
- `portalHome`: `todo[]` + `title` `localDate` `startsAt` `startTime` (คิวรีเดียวต่อคำขอเมื่อมีรายการ · Q-2 31 → 32) · `upcoming[]` + ช่องเดียวกัน (LEFT JOIN ในคิวรีเดิมของ `agentUpcomingOf` · ไม่เพิ่มคิวรี · เวลาตามหน่วยของการจอง)
- `portalLinkResults`: ระดับบน `urls: {[linkId]: url|null}` (agentLinkUrlOf ของ A1.8b · ต้นทาง APP_URL→NEXT_PUBLIC_APP_URL กติกาเดียวกับ links-vm · ไม่ฝังโดเมน · ใบ §5 ง อนุญาต URL) · +1 คิวรีเมื่อมีลิงก์ · ไม่ใส่ในแต่ละลิงก์เพราะ L-1 ตรึง links ทุกไบต์ (ลองแล้วแดง ⇒ ย้ายเป็นระดับบน)
- ผลล้ม: ชนิด `PortalFail` (`code: AgencyErrorCode | PortalTripsFailCode` รวม PRICE_CHANGED ฯลฯ · `holdId?` · `cause?`) ใช้กับ portalHold/portalBook/portalConfirm · ทางถือ (hold/book) ล้มแบบ BAD_STATE + reason รหัส trips ⇒ เติม `cause: SOLD_OUT | HOLD_LIMIT | QUOTA | CLOSED` (code/reason/message เดิม)
- ชนิดส่งออกผ่าน agent-side + agent-auth: PortalAvailability PortalSlot PortalPaxType PortalText PortalTodo PortalUpcoming PortalLink PortalLinkUrls PortalFail PortalFailCode PortalTripsFailCode PortalHoldCause
- ไม่ทำ: `tz` ระดับบนของ portalHome (ไม่ได้สั่ง · เวลาในแถวคิดเป็นเวลาหน่วยแล้ว) · ระดับบัญชี/ชั่วโมงถือ A16 (ช่องว่างข้อ 6)
