# 05c — รายงานเอเจนซี่ฝั่งร้าน (A2.5) · คู่มือภาพ + ตารางที่มา

ใบ `ledger/trips-briefs/A2.5.md` · ภาพร่างนิ่ง ใช้โทเคน/ชิ้นส่วนของ `ReportScreen.tsx` + ตาราง/การ์ดของ `AgentsAccounts.tsx` (ไม่มีสีใหม่) · เงินรูป `formatBaht` (ไม่มี ฿)
ตัวเลขทุกตัวในภาพคิดจากชุดการจองตัวอย่างชุดเดียวใน A2.5 §5 — **ยกเว้นที่แต่งเพื่อให้ครบช่อง:** ค้างร้านตอนนี้ (57,050 · 22,050) · คอมฯ ค้างจากเดือนก่อน 1,225.00 · การแบ่งใบแจ้งยอด 73,500/21,000 · ตัวเลขโควตาทั้งแท็บ (ยกเว้น "ใช้") · "4 ราย" · คำเตือนสกุลอื่น

| ไฟล์ (+ `-en`) · PNG 390 / 1440 | กรอบ |
|---|---|
| `05c-shop-agency-reports.html` | 1 เอเจนซี่ · 2 คอมมิชชัน · 3 โควตา · 4 กำไรต่อช่องทาง |
| `05c-shop-agency-reports-states.html` | S1 ว่าง · S2 ไม่เห็นต้นทุน · S3 เปิดแท็บกำไรโดยไม่มีสิทธิ์ · S4 พนักงานบางสาขา · S5 เกิน 366 วัน · S6 ข้อมูลเกินเพดาน · S7 สกุลผสม · S8 วันจอง + แท็บกำไร · S9 ไม่ตรงสมุด · S10 การเชื่อมต่อของเอเจนซี่ (รอบ c · อยู่ในแผงบัญชี ไม่ใช่หน้ารายงาน) |

≥ 761px = ตาราง · ต่ำกว่า = การ์ดต่อแถว (ป้าย + ค่า ตัดบรรทัดได้) · KPI 2 คอลัมน์ที่ 390 · แท็บเป็นลิงก์ ตัวกรองเป็นฟอร์ม GET (ใช้ได้โดยไม่มี JavaScript) · `data-testid` ขึ้นต้น `trips-ar-`
บางกรอบสถานะ (S4 S7 S8) ตัดกล่องตัวกรองออกเพื่อลดความยาวภาพ — จอจริงมีครบ

## ที่มาของตัวเลข
"มี" = ฟิลด์/ตัวคิดมีในโค้ดวันนี้ · "เพิ่ม" = ช่องใหม่ใน `AgencyReportVM` (คิดจากของที่มี ไม่มีคอลัมน์ใหม่)
| จอ | ช่องใน VM | ที่มา | สถานะ |
|---|---|---|---|
| ยอดขายผ่านเอเจนซี่ · รายแถว · รายได้ก่อน VAT · คอมมิชชัน · ที่นั่ง · การจอง | `agents.totals/rows[].{salesSatang,revenueExVatSatang,commissionCostSatang,seats,bookings}` | `reports.ts build()` → `perBooking[].m` → `sumMoney` จัดกลุ่มด้วย `attributedAgentsOf` | ตัวคิดมี · จัดกลุ่มเพิ่ม |
| ส่วนแบ่ง % · ยอดขายทั้งหมด | `shareBp` · `grandSalesSatang` | `mulDivHalfUp` · = `loadTripReportVM.totals.salesSatang` | เพิ่ม |
| ไม่ผ่านเอเจนซี่ | `agents.direct` | การจองที่ `attributedAgentsOf` = null | เพิ่ม |
| หลังหักคอมฯ | `afterCommissionSatang` | รายได้ก่อน VAT − คอมมิชชัน | เพิ่ม |
| อัตรายกเลิก · ไม่มา · รอปิดยอด | `cancelled cancelRateBp noShow held` | สถานะการจอง + สถานะรอบ (`BookingReadRow.status/depStatus`) | เพิ่ม |
| ค่ายกเลิกในสมุดเอเจนซี่ | `feeSatang` | Σ `AgentLedgerEntry` ของการจอง CANCELLED (ชุด CHARGE + CANCELLATION + COMMISSION_CLAWBACK) | แถวมี · ตัวอ่านเพิ่ม |
| เอเจนซี่ค้างร้านตอนนี้ | `balanceSatang` | `AgentBalance.balanceSatang` + ด่าน `seesAll` | มี · ตัวอ่านเป็นชุดเพิ่ม |
| กระทบยอด 6 บรรทัด + "ตรงกันทุกสตางค์" | `reconcile.{liveSales,cancelledCharge,heldCharge,ledgerCharge,billed,unbilled,diffSatang}` | แถว `CHARGE` ของการจองชุดเดียวกัน + `statementId` → `AgentStatement.status` | ตัวอ่านเพิ่ม |
| เอเจนซี่ที่ไม่มีการจองในช่วง | `idleActiveAgents` | `AgentAccount.status='ACTIVE'` ที่รับหน่วยนี้ − ที่มีการจอง | เพิ่ม |
| ค้างจ่ายตอนนี้ · ปิดทริปแล้ว | `payable.{dueSatang,earnedSatang}` | `AgentCommission` PAYOUT/EARNED `earnedSatang` | มี |
| เดินทางแล้ว รอปิดทริป · รอเดินทาง · เก่าสุด | `toCloseSatang awaitingSatang oldestTravelDate` | PENDING + `effectiveLinkCommission` + `linkCommissionBucket` | ตัวคิดมี · รวมเพิ่ม |
| จ่ายแล้ว "—" | `null` | **ระบบไม่มีข้อมูล** (A1.7) | ไม่มี |
| หักจากยอดส่งแล้ว · ผ่านลิงก์ขาย · ส่วนต่างไม่มา | `commission.range.rows` · `linkNoShowDeltaSatang` | `commissionCostSatang` แยกตาม `linkId` · C − คอมฯ ที่มีผล | เพิ่ม |
| กันไว้ · ใช้ · ถืออยู่ · คืนจากการยกเลิก · หมดเวลา · รอระบบคืน · เหลือ | `quota.rows[]` | `AgentAllotment.{qty,used,held,returnedToPublic,releasedQty,releaseAt,releasedAt}` GROUP BY | คอลัมน์มี · ตัวรวมเพิ่ม |
| เฉพาะรอบที่ออกแล้ว | `quota.departed` | + `TripDeparture.endsAt ≤ now` | เพิ่ม |
| ขายจากที่กลาง | `publicSeats` | ที่นั่ง LIVE ที่เอเจนซี่เก็บเงิน − `used` | เพิ่ม |
| ต้นทุนที่ปัน · กำไร · อัตรากำไร ต่อช่องทาง | `profit.groups[].{costSatang,grossProfitSatang,marginBp}` | `TripCost` ต่อรอบ → `allocateLastRemainder` ตามที่นั่ง → `profitOf` | ตัวคิดมี · การปันเพิ่ม |
| ต้นทุนที่ไม่มีที่นั่งให้ปัน | `profit.unallocated` | รอบที่ Σ ที่นั่ง LIVE = 0 | เพิ่ม |
| รวม = รายงานทัวร์ | `profit.totals` | ต้องเท่า `loadTripReportVM.totals` | มี |
| คำเตือนสกุลอื่น/ต้นทุนผู้ให้บริการ/ไม่รู้สถานะ VAT | `warnings` | `MONEY_WARNING_CODES` ข้อความเดิม `costs.warn.*` | มี |
| คีย์ (ชื่อ ••••last4 ใช้ล่าสุด หมดอายุ) · โฮสต์ฮุค · ส่งถึงล่าสุด | `listAgentConnections` (รอบ c) | `AgentApiKey` · `AgentWebhook` | คอลัมน์มี · บริการฝั่งร้านเพิ่ม |
| สวิตช์ API / webhook รายเอเจนซี่ (รอบ c) | `listAgentConnections().{apiEnabled,webhookEnabled}` | `agentDevSwitchesOf` (`agency/entry.ts:824`) · เขียนผ่าน `setSettings` ชั้น AGENT | ค่าตั้งมี · จอเพิ่ม |
