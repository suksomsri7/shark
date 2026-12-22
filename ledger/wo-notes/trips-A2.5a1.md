# wo-notes · TRIPS A2.5 รอบ a1 — ตัวอ่านรายงานเอเจนซี่ฝั่งร้าน + งานพ่วงคอมฯ สุทธิของพอร์ทัล

ฐาน `wip/trips-a2.5` @341ff4f88 · ใบ `ledger/trips-briefs/A2.5-current.md` + `A2.5.md` ร่าง 2 · ข้อสอบรอบ 0 `scripts/qc-trips-a2.5a1.mts` (ไม่ได้แก้)

## ไฟล์
- `src/lib/modules/trips/agency-report-core.ts` (ใหม่ · บริสุทธิ์): `agencyAgentsOf` · `agencyReconcileOf` (E5) · `agencyPayableOf` · `agencyCommissionRangeOf`
- `src/lib/modules/trips/agency-report.ts` (ใหม่ · อ่าน): `loadAgencyReportVM` + ชนิด VM
- `trips/reports.ts`: เติมคำว่า `export` 5 ที่ (`enter` `filtersOf` `build` `warningsOf` ชนิด `Built`) · `trips/index.ts`: ส่งออก
- `trips/agency-portal-read.ts` เฉพาะ `agentSalesOf` (commit แยก)

## รูปผลที่จอ b1 ใช้
`loadAgencyReportVM({tenantId, actorUserId}, {unitId, from?, to?, basis?, productId?, agentId?, tab?, page?})` ⇒ `{ok:true, vm}` | `{ok:false, code, message, field?, today?}`
- `field` ∈ `range basis product agent tab page` ⇒ หน้าทิ้งช่องนั้นแล้วโหลดใหม่ (แบบ `reports/page.tsx`) · `today` มีเฉพาะ `REPORT_TOO_LARGE` (ทำลิงก์ 7 วัน) · `page` ต้องเป็นตัวเลข (ใช้ `reportQueryOf` แบบเดิม)
- `vm.unit {id slug tz today nowIso}` · `vm.filter {from to days basis productId agentId tab page}` · `vm.presets` · `vm.products` + `productsTotal` `productsTruncated` · `vm.agentOptions {id code name}[]` (เรียงรหัส) · `vm.warnings {code n?}[]` ชุดเดียวกับ T1.7
- `vm.flags`: `costView` `ledgerView` `quotaView` · `balanceComplete` = true/false · **null = ไม่ได้อ่านยอด** (ไม่มีสิทธิ์สมุด หรืออยู่แท็บคอมฯ) · `commissionWithVat` (null เมื่อไม่เห็นต้นทุน) · `exportAvailable` = false จนรอบ a2
- `vm.agents` (แท็บ `agents` · อีกแท็บ = null): `totals` = ช่องตัวเลขชุดเดียวกับแถว (ไม่มี agentId/code/name/status/via) · `direct` (null เมื่อกรองเอเจนซี่) · `grandSalesSatang` · `shareBp` · `rows[]` · `page pageCount total` (หน้าละ 50) · `idleActiveAgents` · `reconcile` (null เมื่อไม่มีสิทธิ์สมุด)
  - แถว: `agentId code name status via{portal,link} bookings seats salesSatang vatSatang revenueExVatSatang commissionCostSatang afterCommissionSatang noShow cancelled held pendingRefund cancelRateBp feeSatang balanceSatang shareBp`
  - **`agentId: null`** = มีลิงก์แต่หาบัญชีไม่พบ (code/name/status = null) จอต้องมีป้ายของมันเอง
  - แถวที่มีแต่ยอดค้าง (ไม่มีการจองในช่วง) อยู่ใน `rows` ด้วยเลข 0 · `via` = false ทั้งคู่
  - `totals.balanceSatang` = KPI ค้างร้าน (Σ ยอดบวก) ≠ Σ ช่องในตารางเมื่อมียอดติดลบ
- `vm.commission` (แท็บ `commission` ∧ เห็นต้นทุน · ไม่งั้น null ทั้งที่ `ok:true` ⇒ การ์ด "ดูไม่ได้"):
  - `payable {complete rows[] totals paidSatang:null}` · แถว/รวม: `bookings` (ที่ค้างจ่าย) `earned… toClose… due… awaiting…` อย่างละ `Satang` + `VatSatang` · `oldestTravelDate` · เกินเพดาน ⇒ `complete:false` `rows:[]` `totals:null`
  - `range {rows[{agentId code name nettedSatang linkSatang totalSatang}] totals linkNoShowDeltaSatang}` (delta null เมื่อ `complete:false`)
- `vm.quota` `vm.profit` = null
- หมายเหตุบนจอตามมติ: Q11 รอเดินทางรวมการจองที่กำลังคืนเงิน/รอบที่ยกเลิก · Q12 บรรทัดส่วนต่างไม่มา · "จ่ายแล้ว" = — · ค่ายกเลิกไม่ใช่รายได้ (MINOR 4)

## ผลตรวจใบที่ตกในรอบนี้
| ข้อ | ปิดด้วย |
|---|---|
| B1 | KPI อ่านหัวสมุดของทุกบัญชีที่รับหน่วยนี้ ไม่ขึ้นกับชุดการจอง (E-11 · ตัวกลายพันธุ์ m6) |
| B2 | ก้อนยกเลิก/รอบร้านยกเลิก = payable − เก็บแทน ของการจอง (ผ่าน `bookingMoneyInOfRow` ตัวแปลงแถวของ T1.7) (E-10 · m7) |
| MAJOR 1 3 5 8 | B-4 · E-5 (ที่นั่งตาม `sumMoney`) · C-1/C-3 · ช่อง VM ครบตาม §3 |
| MINOR 1 2 3 8 9 10 | L-3 · L-7 · คิวรีจริง T1.7 + 3 · `commissionWithVat` · L-2 · tenantId ทุก SQL (m5) |

## ตัดสินเอง
1. **การจองจ่ายทันทีที่ยังไม่รับยอดส่งแล้วถูกยกเลิก** (HOLD → CANCELLED ตอนร้านยกเลิกรอบ `cancel-departure.ts:243`) ไม่เคยมีแถว CHARGE — ทำตามตัวอักษรของ §4.2 จะขึ้น "ไม่ตรงสมุด" + เหตุ ERROR ปลอม ⇒ ไม่นับใน `cancelledCharge` เมื่อ `payMethod = PAY_NOW` และไม่มีที่ถือสถานะ CONVERTED (หลักฐานจากฝั่งที่นั่ง ไม่ใช่จากสมุด จึงยังจับแถวสมุดหายได้) — ทดลองด้วยข้อเสริมชั่วคราว X-1 (นอก repo) เขียว · ตัดเงื่อนไขออกแล้วแดง
2. การจองที่เอเจนซี่เก็บเงิน สถานะยังขาย แต่ T1.7 นับเป็นรอคืนเงิน (วันนี้เกิดไม่ได้ทางบริการ) ⇒ เงินเข้าก้อน `heldCharge` (สมุดยังมียอด) แต่จำนวนอยู่ใน `pendingRefund` ไม่นับซ้ำใน `held`
3. "มีการจองในช่วง" = ที่ T1.7 นับ หรือ `held` · HOLD/PENDING/หมดเวลา ไม่ทำให้มีแถว (แถวจะเป็น 0 ทั้งแถว)
4. `idleActiveAgents` นับทั้งหน่วยเสมอ แม้กรองเอเจนซี่
5. ค้างจ่าย: แถวที่คอมฯ มีผล 0 (ไม่มาไม่เคยจ่าย) ไม่นับใน `bookings`/ไม่สร้างแถว (ยอดเท่าเดิม)
6. เหตุ ops: ข้อความมี `unit=` `day=` (วันของหน่วย) เทียบข้อความตรงตัวก่อนเขียน · อ่าน `OpsEvent` ด้วย SQL ที่ผูก tenantId (ห้าม import `prisma` ดิบ · F5) — เพิ่ม 1 คิวรีเฉพาะตอนไม่ตรง · สองคำขอพร้อมกันอาจเขียนซ้ำ 2 แถว (รับได้)

## หนี้ / ส่งต่อ
- **a2:** เพิ่มแท็บใน `AGENCY_REPORT_TABS` · โควตาต้องเรียก `build` ฐานวันเดินทางเสมอ (MAJOR 4) · กำไรใช้ `b.calcs[].money.costSatang` + `perBooking` (LIVE) ปันด้วย `allocateLastRemainder` · CSV เอเจนซี่ใช้ `agencyAgentsOf(...).rows` (ก่อนแบ่งหน้า) · CSV คอมฯ ต่อการจองต้องเพิ่ม `b."code"` ใน `payableRowsOf` และ export ตัวตัดสินช่อง `payCellOf` · เปิด `flags.exportAvailable`
- **A1.7 (จ่ายคอมฯ):** เมื่อเริ่มมีแถว `SETTLED` ส่วนต่างไม่มา (`linkNoShowDelta`) จะถือว่าแถวนอกชุดค้างจ่าย = มีผล 0 — ต้องอ่าน `earnedSatang` ของแถวที่จ่ายแล้วด้วย
- บัญชีที่เลิกรับหน่วยนี้แล้วแต่ยังค้างร้าน: ไม่อยู่ใน KPI (นิยามใบ §4.2 "บัญชีที่รับหน่วยนี้") — ขอผู้คุมพิจารณาว่าจะให้รวมบัญชีที่เคยมีแถวสมุดของหน่วยนี้หรือไม่ · บัญชีแบบนี้ที่มีคอมฯ ค้างจ่ายขึ้นในตารางค้างจ่าย แต่ไม่อยู่ในตัวเลือกกรอง (เว้นมีการจองในช่วง)
- แท็บที่ผู้ไม่มีสิทธิ์ต้นทุนเปิด (`commission`) ยังโหลด `build` เพื่อตรวจช่วงวัน/คำเตือน (ราคาเท่า T1.7)
