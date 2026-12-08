# TRIPS A1.5a3b — ตัวอ่านของร้าน + ทางเข้าฝั่งเอเจนซี่ (ผู้สร้าง เลน l4 · 8 ธ.ค. 2569)

อ้างอิง: ใบ "A1.5a3b — ใบสรุปปัจจุบัน" (`ledger/trips-briefs/A1.5.md`) · มติผู้คุม a3/a3b (8 ธ.ค. 2569) · ข้อสอบ `scripts/qc-trips-a1.5a3b.mts` (49 ข้อ)

## สิ่งที่สร้าง
1. ตัวอ่านของร้าน (การจองเอเจนซี่ = `collectMode = 'AGENT' OR agentAccountId IS NOT NULL` ⇒ เอเจนซี่เก็บ · ค้างลูกค้า 0 · ไม่มีงวด)
   - `trips/money.ts:339` duesView คืน `[]` · `:796` tripMoneySummary `outstandingSatang` 0
   - `trips/booking-screens.ts:428` outstanding ของรายการ/ลิ้นชัก 0
   - `trips/manifest.ts:149` BookingRow `collectMode` · `:177` SELECT `b."collectMode"` · `:184` CASE ยอดค้างรวมไม่นับการจองเอเจนซี่ · `:437` ยอดค้างต่อแถว (CSV ใช้แถวเดียวกัน)
   - `trips/report-core.ts:91` NO_SHOW นับเต็มสำหรับเอเจนซี่ (`&& !agentCollect`)
   - `trips/notify.ts:176` การจองเอเจนซี่ไม่มี token ลิงก์ (ตัวแปรลิงก์ว่าง ไม่ใช่ "undefined")
   - `trips/cancel-departure.ts:165,226` ตัวอ่านแถวการจอง + `netToShopSatang` · `:270–271` event `cancel_choice_offered` เพิ่ม `agencyRemitSatang` เฉพาะ isAgency · `:747,759,767–768,774` การ์ดก่อนยกเลิก `confirm.agencyRemitSatang` (Σ netToShop ของการจองเอเจนซี่ที่ขายแล้ว) · `:755–756,803,810,825` การ์ดหลังยกเลิก `status.agencyLedgerSatang` (Σ netToShop ของแถวผล AGENCY_MONEY_HELD) · `recon` ไม่เปลี่ยน
2. ทางเข้าฝั่งเอเจนซี่ `agency/agent-book.ts` (ส่งออกทาง `agency/agent-side.ts` เท่านั้น)
   - `confirmAgentBooking` (`:66`): ผู้ใช้ → บัญชีสมาชิก active ที่พบ hold → หน่วยก่อนบทบาท (หน่วยนอก = NOT_FOUND เหมือนไม่มีจริง) → บทบาท OWNER/ADMIN/SALES (อื่น FORBIDDEN) → บัญชีไม่ ACTIVE ⇒ `AGENT_SUSPENDED` (AgencyFail) → rate limit `agency:confirm:<tenant>:<agent>` 120/ชม. → กันซ้ำก่อนเตรียม (`agencyConfirmReplayOf`) → prepare + confirm ในคำขอเดียว (R-c) ใน tx ของหน่วย (`unitTx :40` · TripBooking เป็น unit-scoped) → audit `agency.booking.confirm` แถวเดียว (R-b · SYSTEM · actorId = AgentAccountMember.id · ไม่มีข้อมูลบุคคล) · ผลไม่มีข้อมูลผู้จอง/ช่องภายในร้าน
   - `myMoney` (`:127`): OWNER/ADMIN/SALES/ACCOUNTING · หลายบัญชี ⇒ ต้องส่ง `{agentAccountId}` (ไม่ส่ง ⇒ VALIDATION ACCOUNT_REQUIRED) · คืน `{method, balanceSatang, creditLimitSatang, creditLeftSatang, overdue}`
   - `trips/agency-booking.ts`: ลบ audit ของแกน (R-b) · เพิ่ม `agencyConfirmReplayOf` (`:204` อ่านอย่างเดียว) + ตัวช่วย `replayOfBasketTx` (ใช้ร่วมกับทางซ้ำใน confirmAgencyHoldInTx — พฤติกรรมเดิม) · ส่งออกทาง `trips/index.ts:665`
3. R-a: `trips/money-actions.ts:164` `recordAgencyRemittanceAction(unitSlug, input)` — assertCan `trips.payment.record` (หน่วย) และ `agency.money.receive` ก่อนเรียก
4. fitness F18.3 (`scripts/fitness.mts` ต่อท้าย F18): ชื่อ `recordAgencyRemittance|prepareAgencyConfirm|confirmAgencyHoldInTx|agentMoneyFactsOf|agencyConfirmReplayOf` อ้างได้เฉพาะ `src/lib/modules/trips/**`, `agency/agent-(book|money)*.ts` · ตัวควบคุม regex ในบรรทัด
   - พิสูจน์: ไฟล์ทดลอง `src/app/qc-a15d-builder-probe.ts` ⇒ fitness exit 1 ❌ F18.3 ชี้ไฟล์ · ไฟล์ทดลอง `agency/agent-book-builderprobe.ts` ไม่ถูกจับ · ลบไฟล์ทดลองแล้ว (git status สะอาด)

## บรรทัดที่เปลี่ยนบนทางของการจองตรง (ค่าเท่าเดิมทุกไบต์)
- money.ts:339 (เงื่อนไขเอเจนซี่ false ⇒ ไหลต่อเดิม) · :796 (นิพจน์เดิมในแขน else)
- booking-screens.ts:428 (แขน else = นิพจน์เดิม)
- manifest.ts:177 (คอลัมน์เพิ่มใน SELECT) · :184 (`AND NOT (...)` = true สำหรับการจองตรง) · :437 (`&& !(...)` = true)
- report-core.ts:91 (`&& !agentCollect` = true)
- notify.ts:176 (isAgencyBooking false ⇒ token เดิม)
- cancel-departure.ts:226 (คอลัมน์เพิ่ม) · :270–271 (spread ว่างสำหรับการจองตรง ⇒ ช่อง offered เท่าเดิม RD-10) · :767–768/:774 (SUM FILTER เฉพาะเอเจนซี่ ⇒ 0) · :810/:825 (Σ เฉพาะ AGENCY_MONEY_HELD ⇒ 0)

## ข้อเบี่ยง
- D-1 `failOfTrips` คงรหัสของ trips (AGENT_SUSPENDED · CREDIT_LIMIT · PRICE_CHANGED · IDEMPOTENCY_CONFLICT …) ใน AgencyFail ด้วยการ cast `code as AgencyErrorCode` — ไม่แก้ AGENCY_ERROR_CODES (accounts-core ต้องห้าม) · ตามมติ "ข้อสอบ = สัญญา"
- D-2 เพิ่มฟังก์ชันแกน `agencyConfirmReplayOf` (ไม่อยู่ในใบ): R-c "เตรียมใหม่ทุกครั้ง" ทำให้คีย์เดิมหลัง hold แปลงแล้ว prepare คืน HOLD_NOT_FOUND — ต้องอ่านตะกร้าคีย์ก่อนเตรียม · ใส่ในรายการ F18.3 ด้วย
- D-3 `unitTx` ใน agent-book (แทน agencyTx ของ requests.ts ซึ่งไม่ใส่ unitId) — ไม่แตะ requests.ts
- D-4 myMoney หลายบัญชีไม่ระบุ ⇒ VALIDATION `ACCOUNT_REQUIRED`

## ข้อสอบที่ดูผิด (ต้อง ORACLE-EDIT · ไม่ได้ดัดโค้ด)
- O-1 S-7: `body.indexOf("recordAgencyRemittance")` เจอชื่อฟังก์ชัน `recordAgencyRemittanceAction` เอง (ตำแหน่ง 22) ⇒ แดงเสมอกับชื่อที่ใบ/มติกำหนด · ควรเป็น `lastIndexOf("recordAgencyRemittance(")`
- O-2 E-5: `new Date(String(<Date>))` ตัดมิลลิวินาที (String ของ Date ไม่มี ms) ⇒ ค่าที่ถูกต้อง `…37.866Z` ไม่ตรง `…37.000Z` · ควรเป็น `new Date(row.expiresAt as Date)` · RA-1/RA-2 พึ่ง E-5 (E.pn) จึง "not built"
- O-3 RA-1/RA-2: ชุดข้อสอบไม่ตั้ง `globalThis.AsyncLocalStorage` (ชุด t1.6b/w1.4b2 ตั้ง) ⇒ action โยน "AsyncLocalStorage accessed in runtime where it is not available"
- พิสูจน์: สำเนาชุดชั่วคราวที่แก้ 3 จุดนี้ (สร้างแล้วลบทันที ไม่ commit) ⇒ 48/49 (เหลือ S-5 ที่ต้องทดสอบสิ่งที่ commit แล้ว) · log `/root/trips-runs/l4-a15a3b-b1/a3b-oracleprobe.log`

## ผลรัน
ดู `/root/trips-runs/l4-a15a3b-b1/summary.txt`

## r2 (ผู้ตรวจ: MERGE WITH DEBTS · m-1 m-2 m-4 m-5)
- m-4 สองความหมาย สองตัวช่วย — `trips/agency-collect-core.ts` (ใหม่ · บริสุทธิ์)
  - `agentHoldsCustomerMoney(b)` = `collectMode === "AGENT"` เท่านั้น (+ `agentHoldsCustomerMoneySql(alias)`) — ตัวอ่านของ a3b ทุกจุด:
    money.ts:340 (duesView) · :797 (summary outstanding) · booking-screens.ts:429 · manifest.ts:185 (ยอดค้างรวม SQL) · :438 (แถว/CSV) · report-core.ts:92 (NO_SHOW) · notify.ts:177 (ลิงก์) ·
    cancel-departure.ts:272 (offered.agencyRemitSatang) · :769 (confirm.agencyRemitSatang SQL) · :826 (status.agencyLedgerSatang)
  - `isAgencyBooking(b)` = `collectMode AGENT หรือมี agentAccountId` — ด่าน a3 คงเดิม: cancel-departure.ts:146 (`isAgency` = ตัวนี้ · ใช้ :262 AGENCY_MONEY_HELD :271 ผู้รับ :368 :441 :579 :580 :593 :707 :868 :881 :914) · notify-core.ts:79 (re-export · :84) · notify.ts:435
  - ไม่แตะ (นอกขอบ r2 · ตัวตัดสินเดิมก่อน a3b): booking.ts:1403 :1694 :1857 (SQL ด่าน a3) · money.ts:115 · manifest.ts:186 นับ `agentCollect` · report-core.ts:86/110 `agentCollect` (ยอดค้างรายงาน/ตัวนับ — มาก่อน a3b) · booking-view-core.ts:45 · public-booking.ts:308
- m-1 agency-booking.ts:196 `tripsFailTextOf(code, details)` (LEDGER_REASON_TH → REASON_TH/ข้อความรหัส) ส่งออกทาง trips/index.ts · agent-book.ts:113 ผลพลาดในธุรกรรมใช้ข้อความนี้ (เดิม CapacityAbort ไม่มี messageTh ⇒ BAD_STATE)
- m-2 agent-book.ts:84 จด `suspended` ตอน resolve (หลังหน่วย/บทบาท/สมาชิก) · :98 ด่านสถานะหลังกันซ้ำ (replay ก่อน)
- m-5 fitness: F18.1 เพิ่ม `agentLedgerReferenceSeenTx` · F18.3 ใน trips/** ไฟล์ `*-actions.ts` อนุญาตเฉพาะ money-actions.ts (+ ตัวควบคุม regex) · พิสูจน์: `trips/qc-probe-actions.ts` อ้าง recordAgencyRemittance ⇒ ❌ F18.3 · `src/app/qc-a15d-builder-probe2.ts` อ้าง agentLedgerReferenceSeenTx ⇒ ❌ F18.1 · ลบไฟล์ทดลองแล้ว
- หนี้ (รอบจอ): PAY_NOW ของเอเจนซี่ที่รอยอดส่ง จอร้านแสดง "ค้าง 0" ⇒ ต้องเป็น "รอเอเจนซี่ส่ง ฿X"
- ผลรัน: `/root/trips-runs/l4-a15a3b-b2/summary.txt`
