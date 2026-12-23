# wo-notes · TRIPS A2.5 รอบ a2 — แท็บโควตา + กำไรต่อช่องทาง + CSV 4 แท็บ

ใบ `ledger/trips-briefs/A2.5-current.md` §a2 · ข้อสอบรอบ 0 `scripts/qc-trips-a2.5a2.mts` (ไม่ได้แก้) · ไม่มีจอ/migration/สิทธิ์ใหม่

## ไฟล์
- `trips/agency-report-core.ts`: `agencyQuotaOf` · `agencyQuotaDrifted` · `agencyProfitOf` · `agencyDueRowsOf` (ใบจ่ายเงินต่อการจอง · ชุดเดียวกับ `payable.totals.due*`)
- `trips/agency-report.ts`: แยกตัวโหลดเป็น `agencyReportGate` → `agencyReportFilter` → `readAgencyReport` (จอและไฟล์ใช้ตัวเดียวกัน · ไม่ส่งออกทาง index) + `allotsOf`
- `trips/agency-report-export.ts` (ใหม่) `exportAgencyReportCsv` · `trips/agency-report-actions.ts` (ใหม่) `exportAgencyReportCsvAction(unitSlug, {tab, from, to, basis, productId, agentId})`
- `trips.json` th/en: `agencyReport.csv` (38 หัว) · `agencyReport.csvText` (6 คำ) — b1/b2 เพิ่มคีย์อื่นใต้ `agencyReport` ได้เลย

## รูปผลที่จอ b2 ใช้
- `vm.quota` (แท็บ `quota` ∧ `flags.quotaView` · ไม่งั้น null ทั้งที่ ok): `slots` (รอบไม่ซ้ำ) · `departed {slots qty used usedBp}` · `rows[] {agentId code name productId titleTh titleEn slots qty used held returned released dueBack left usedBp publicSeats}` · `totals` · `page pageCount total` (หน้าละ 50)
  - `totals.slots` ≠ Σ แถว (รอบเดียวหลายเอเจนซี่) · `usedBp` null ⇒ "—" · `publicSeats` null ⇒ "—" + บอกว่าตัวนับไม่ตรงการจอง (มีเหตุ ERROR แล้ว) · แถวกันไว้ 0 = ขายจากที่กลางล้วน
  - `filter.basis` คืนค่าที่ผู้ใช้เลือก แต่ตัวเลข/คำเตือนนับตามวันเดินทางเสมอ ⇒ จอต้องมีป้าย
- `vm.profit` (แท็บ `profit` ∧ เห็นต้นทุน ∧ ฐานวันเดินทาง): `groups[4] {group, channels[] {channel, …}, …}` ลำดับ DIRECT LINK AGENT OTHER · `unallocated {departures costSatang}` · `totals {… costRows}` · `pendingRefundSeats`
  - ช่องร่วม: `bookings seats salesSatang revenueExVatSatang commissionCostSatang afterCommissionSatang costSatang grossProfitSatang marginBp departuresWithoutCosts{ended upcoming} supplierSeats`
  - `totals.costRows = 0` ⇒ ต้นทุนแสดง "—" (ค่าใน VM เป็น 0) · กำไร/อัตรา null · Σ กำไรกลุ่ม − `unallocated.costSatang` = รวม
  - null มีสองเหตุ: `flags.costView = false` (การ์ดดูไม่ได้) หรือ `filter.basis = "booked"` (ให้เลือกวันเดินทาง)
  - `filter.agentId` = null เสมอบนแท็บนี้ ⇒ สลับแท็บแล้วตัวกรองเอเจนซี่หลุด จอควรซ่อนช่องและพกค่าเดิมในลิงก์แท็บเอง
- `flags.exportAvailable` = แสดงปุ่มส่งออกได้ · ผลส่งออก `{filename csv rows total truncated withCost withLedger}` · จอบอก `total − rows` เมื่อ `truncated` · ผิด: `RATE_LIMITED` + `minutes` · `REPORT_TOO_LARGE` · `BUSY` · `FORBIDDEN` · `INVALID_INPUT` + `field`
- หมายเหตุบนจอ: "หมดเวลา/ร้านคืน" · `pendingRefundSeats` · `supplierSeats` · `departuresWithoutCosts`

## ตัดสินเอง
1. โควตาอ่านด้วย `slotId = ANY(รอบที่ build คืนและไม่ยกเลิก)` แทนการ JOIN รอบใหม่ — หน่วย/ช่วงวัน/สินค้า/สถานะรอบตรงกับชุดการจองโดยโครง · tenantId + unitId ยังผูกซ้ำใน SQL
2. กรองเอเจนซี่บนแท็บโควตากรองในโค้ด (คิวรีอ่านทุกราย) เพื่อให้ตัวเลือกกรองครบ รวมบัญชีที่ถอนหน่วยแล้วแต่มีโควตา · การโหลดซ้ำ/เหตุ ERROR ดูเฉพาะรายที่กรอง
3. ผู้ไม่มีสิทธิ์โควตาเปิดแท็บโควตา: ยังโหลด `build` เพื่อตรวจช่วงวัน/คำเตือน (เหมือนแท็บคอมฯ ของ a1)
4. ไฟล์คอมมิชชัน: ช่วงวันผิด/เกิน 366 วัน และสินค้าที่ไม่พบ **ไม่กันไฟล์** (ยอดไม่ขึ้นกับสองอย่างนี้) · audit จดช่วงวันถ้าใช้ได้ ไม่งั้น null · `basis`/`productId` = null
5. audit ของไฟล์โควตาจด `basis: "travel"` = ฐานที่ใช้จริง แม้ผู้ใช้เลือกวันจอง
6. ไฟล์เอเจนซี่ไม่ยิงเหตุ "ไม่ตรงสมุด" (จอยิงแล้ว · ไฟล์ไม่มีช่องกระทบยอด) · ไฟล์โควตายิงเหตุตัวนับเพี้ยนเหมือนจอ (ผ่านตัวอ่านเดียวกัน)
7. เหตุตัวนับโควตาแยกข้อความจากเหตุสมุด ⇒ ครั้งเดียวต่อ (เรื่อง, หน่วย, วัน)

## หนี้ / ส่งต่อ
- การยกเลิกแทรกหลังอ่านการจองก่อนอ่านโควตา ⇒ "ที่กลาง" เกินจริงชั่วขณะ (ค่าบวก จับไม่ได้ · โหลดใหม่หาย) — ตามใบ (โหลดซ้ำเฉพาะติดลบ)
- การจองที่เอเจนซี่เก็บเงินแต่มีคำขอคืนเงินเปิด (วันนี้เกิดไม่ได้ทางบริการ) จะไม่นับ LIVE แต่ `used` ยังนับ ⇒ ที่กลาง null + เหตุ — ถ้าใบหน้าเปิดทางนี้ต้องแก้นิยาม
- กำไรยังไม่หักต้นทุนผู้ให้บริการ (A4 · ต้องแก้ T1.7 พร้อมกัน)
- ไฟล์โหลดเขตเวลา/สินค้าซ้ำหนึ่งครั้ง (`basicsOf` ของ `reports.ts` ไม่ส่งออก และใบห้ามแตะ) ยังอยู่ในงบ
- ป้ายที่ไม่มีการตรวจด้วยข้อสอบ: action (ตรวจแค่โครง S-2) — b2 ต้องลองกดจริง

## ผลตรวจ
- `a2.5a2` 48/48 · คิวรี: T1.7 9 · โควตา 12 · กำไร 11 · ไฟล์ เอเจนซี่ 15 / คอมมิชชัน 7 / โควตา 15 / กำไร 14 (เท่ากันที่ 24 และ 240 การจอง)
- ตัวกลายพันธุ์ 19 ตัว ถูกจับ 17 · รอด 2 ตัวเพราะเป็นชั้นซ้ำ: ตัด `bookingUnitId` ออกจากค้างจ่าย (JOIN การจองผูกหน่วยอยู่ · ตัดทั้งสองชั้นแล้วแดง X-2 X-6) · ตัด tenantId/unitId ออกจากโควตา (`slotId` มาจากรอบของหน่วยแล้ว)
- เพื่อนบ้านรันบนโค้ดปลายกิ่ง เขียวครบ: `a2.5a1` 64 · `t1.7` 111 · `t1.7a2` 133 · `a1.4a1` 120 · `a1.4a2` 133 · `a1.5a4` 62 · `a2.3a` 86 · `a1.1` 125 · `t1.6` 125 · `a1.8a` 91 · typecheck เต็ม rc=0 · fitness เขียว · ไม่ได้ build
- ไม่มีชื่อแบรนด์ในข้อความใหม่ · ไม่มี ORACLE-EDIT ที่เสนอ
