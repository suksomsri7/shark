# AUDIT 1214 — รอบแก้ RV3 (ผู้ตรวจอิสระรอบ 3 + ผลด่านรวม "พบ 1/2")

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-rv3` จาก `wip/acc-audit-1214-rv2` 5cd295817 · ไม่ push · ไม่ deploy · หลักฐาน `/tmp/shark-acc-qc/audit1214/rv3/`
ข้อสอบใหม่ `scripts/qc-acc-v2-audit1214-rv3.mts` (ส่วน M1(+S5) M2 S4 S1 S2 S6 S7 F2 SF7 SF3 F1 · `RV3_ONLY=` รันเฉพาะส่วน · S2 ใช้ร้านสมาชิก QC — ต้อง seed-member-qc ก่อน)
ก่อนแก้: `logs/qc-acc-v2-audit1214-rv3.before.log` (โค้ด 5cd295817 · ฐานมีคอลัมน์ใหม่แล้ว) = ผ่าน 9 ตก 35 + CRASH ที่ SF3 (ฟังก์ชันยังไม่มี) — ผ่านเฉพาะ positive control / ฟิกซ์เจอร์ / F2.2–F2.4 (ทาง service ของหน้ารายการ — บั๊กอยู่ที่ action ของฟอร์ม ซึ่ง F2.1 ตก) / M2.10

## สถานะต่อข้อ
| ข้อ | สถานะ | แก้ที่ | ข้อสอบ (ตกก่อนแก้) |
|---|---|---|---|
| M1 ตัวปิดบังเงินเดือน fail-closed | ✅ | `payroll-mask.payrollMatcher` (เครื่องหมายเดิม **หรือ** ใบที่ `HrPayrollRun.journalEntryId` ผูก — facade `hr.payrollJournalEntryIds` lazy · **หรือ** ใบกลับรายการที่ `reversalOfId` ชี้ใบที่ผูก/มีเครื่องหมาย) ใช้ทุกตัวอ่าน: `journal-v2` (รายการ · ใบ · แยกประเภท) · `books-report` (สมุดรายวันเต็ม · แยกประเภททั้งเล่ม) · `books-export` (ZIP) · ชุดปิดบัญชี · REST (ผ่านฟังก์ชันเดียวกัน) · กลับรายการที่สมุดรายวันของ JV รุ่น 1 ที่รอบผูก = ปฏิเสธ (ให้กลับที่ HR) · `hr/payroll.ts` approveRunV2 ทางไม่มี userId → `postPayrollV1KeyedJV` (คีย์รอบ · มีเครื่องหมาย · กดซ้ำใช้ใบเดิม) · ไม่เหลือผู้เรียก `postPayrollJV` | M1.1 M1.3–M1.12 (ตก) · M1.0 M1.2 positive |
| S5 บัญชีย่อยไม่ปิดบัง | ✅ | `subsidiaryLedger({ showPayroll })` คำอธิบายบรรทัดจากใบเงินเดือน = ป้าย (ยอดคงไว้) · หน้า / ชุดปิดบัญชี / REST ส่งค่า | S5.1 S5.3 (ตก) · S5.2 positive · S5.4 (เจ้าหนี้: บรรทัด 2100 ของ JV รุ่น 1 — เพิ่มหลังแก้) |
| M2 รายการล้มกันปิดงวดตลอดกาล | ✅ | `posting-queue`: กันเฉพาะ event ชนิดลงบัญชี · PENDING/FAILED · **ยังไม่รับทราบ** · **ไม่ใช่ "ไม่มี consumer"** · เดือนของ event ≤ งวดที่ปิด **และงวดนั้นยังไม่ปิด** · ปุ่ม "รับทราบ/ปิดรายการ" (เหตุผล ≥5 ตัว · `account.period.close` · audit `account.posting.ack` ผู้กดจริง) · ลองใหม่ = ล้างการรับทราบ · หลายสมุด: event ที่ไม่มีเล่มไหนอ้าง = ทุกเล่มเห็น/กัน | M2.1–M2.9 (ตก) · M2.10 |
| S4 ลองใหม่ซ้อน lease | ✅ | `resetPostingEventsForRetry` ข้าม PENDING ที่ `availableAt > now` ทุกตัว (lease/backoff แยกไม่ได้ — ดูข้อตัดสินใจ) · หน้าไม่แสดงปุ่มลองใหม่ของแถวที่รอบถัดไปอยู่ในอนาคต | S4.1 (ตก) · S4.2 positive |
| S1 room charge ข้ามสมุด + ปัดเศษ | ✅ | `account/index.shiftRoomChargePosting` โอน (Dr 2160 / Cr ลูกหนี้) เฉพาะเมื่อบิลเช็กเอาต์ลงเล่มเดียวกับบิลร้าน (`settleInSameBook`) ไม่งั้นทางเดิม (กลับรายการบิลร้าน — สองเล่มสมดุลในตัว) · `hotel/checkout` บรรทัด POS_CHARGE เป็น ON_BEHALF เฉพาะบิลร้านเล่มเดียวกัน (`roomChargesInBookOf`) · ปัดเศษ EXCLUSIVE ไม่ลงบรรทัด POS_CHARGE (แยก 1 หน่วยจากบรรทัดของโรงแรมที่จำนวน >1 แล้วปัดที่หน่วยนั้น) | S1.1–S1.3 (ตก) |
| S2 wallet.apply บัตรของขวัญซ้ำ | ✅ | `member/wallet.applyOnSale`: `giftCardAsTender` + saleId เป็น PosSale ของร้าน ⇒ ปฏิเสธก่อนตัดอะไร (บัตรบนบิล SHARK = แถวชำระ GIFT_CARD ตอนขาย — ตัดใน tx ของบิล ไม่ลงซ้ำ) · บิลระบบภายนอกตัดได้ตามเดิม | S2.1 (ตก) · S2.2 positive (บัญชีเชื่อมเปิด) |
| S3 ใบกำกับของบัตรที่ใช้ผ่าน REST | ⏸ เจ้าของตัดสิน | — (แจ้งใน "ต้องให้เจ้าของตัดสิน") | — |
| S6 OWNER ผ่านคีย์ | ✅ | `periods.signoff`: role OWNER + คีย์ API = ปฏิเสธ · ACCOUNTANT ผ่านคีย์ได้ · ยืนยันข้อเสนอ AI (actor user) ได้ | S6.1 (ตก) · S6.2 S6.3 positive |
| S7 action ฝั่งจ่ายที่เหลือ | ✅ | `recordVendorPaymentAction` `receivePtxAction` `notClaimablePtxAction` + `assertExpenseDocId(…, "account.expense.view", …)` | S7.1 (ตก) · S7.2 |
| Found 1 ปุ่มใต้ L | ✅ | `account/layout.tsx` ครอบทุกหน้า `data-fab-pad` (CSS เดิมของรอบ 1: ในแอปเว้นล่าง `--fab-zone` 88px · นอกแอป 0) · หน้าขาย POS รุ่นเดิม (`pos-register` ตะกร้า+แผงสิทธิ์ และจอชำระ) `data-fab-pad` · แถบ sticky/แถบยอดของฟอร์มไม่แตะ | F1.1 (ตรวจโค้ด) + Playwright ทุก route (ดูด่าน) |
| Found 2 PO จากฟอร์ม | ✅ | `editor-actions.approveDocAction`: PO/APO → `submitAndApprovePo` (ส่งอนุมัติ → วงเงิน `checkApprovalCap` → `approvePurchaseOrder`) = ทางเดียวกับหน้ารายการ/REST ⇒ APPROVED · ไม่มี `account.expense.approve` = หยุดที่รออนุมัติพร้อมข้อความ · แผงรับสินค้าไม่ขยายสถานะ | F2.1 (ตก) · F2.2–F2.4 + Playwright |
| SF7 ส่วนที่เหลือ | ✅ (รุ่น 1) | `hr.unpostedPayrollRunsForBook` / `hr.postUnpostedPayrollRun` · หน้า รายงาน › รายการลงบัญชีที่ค้าง ส่วน "เงินเดือนที่อนุมัติแล้วแต่ยังไม่ได้ลงบัญชี" (เหตุผล · ยอดเฉพาะผู้มี hr.payroll.read) + ปุ่ม "ลงบัญชีตอนนี้" (`account.journal.adjust` · audit `account.payroll.post_late`) เมื่อการเชื่อมชี้มาที่เล่มนี้ · รอบรุ่น 2 (สองขั้น) แสดงเหตุผลอย่างเดียว | SF7.2–SF7.4 (ตก) |
| SF3 (หมายเหตุ) | ✅ | ผู้ช่วย AI: ข้อเสนอ `account_decide_approval` เติม `contentHash` ของเนื้อหาตอนเสนอ (`account-ops.fillApprovalHash`) · ตีกลับเทียบ hash เมื่อส่งมา (ไม่ว่าง) | SF3.1 SF3.2 (CRASH ก่อนแก้) |
| B2 5c ใบลดหนี้ซื้อสินทรัพย์ | ❌ ไม่ได้ทำ (งบเวลา) | — | — |

## ข้อตัดสินใจ
- **M1 ทางระบุ**: ใช้ลิงก์ของรอบ (`HrPayrollRun.journalEntryId` ทุกสถานะ รวม REVERSED) + `reversalOfId` แทนการเดาจากความจำ (memo "เงินเดือนงวด …" ผู้ใช้พิมพ์เองได้) · ถาม HR เฉพาะใบ refType `AccountManualJV` ที่ยังไม่มีเครื่องหมาย ⇒ หน้าที่ไม่มี JV มือ = ไม่มีคิวรีเพิ่ม (perf P3 คงที่ต่อหน้า) · JV รุ่น 1 ที่หลุดลิงก์ (JV กำพร้าก่อน fix r2 G5) ระบุไม่ได้ — ไม่มีข้อมูลให้ผูก
- **M1 คิวรี**: ถาม HR เฉพาะใบมือเล่ม PAYMENTS ที่ไม่มีเครื่องหมาย (ตัวลงรุ่น 1 ทั้งสองแบบลงเล่มนี้เสมอ · ใบกลับคงเล่ม · ไม่รู้เล่ม = ถาม) ⇒ สมุดรายวัน 10 คิวรีต่อหน้า (เดิม 9 · คงที่ไม่ขึ้นกับจำนวนแถว)
- **M1 กลับรายการ**: JV รุ่น 1 ไม่มีคีย์ที่รอบผูก เดิมกลับที่สมุดรายวันได้ (= รอบกับบัญชีไม่ตรง) ⇒ ตอนนี้ปฏิเสธเหมือนใบ H3.7 (ให้กลับรอบที่หน้าเงินเดือน)
- **M2 วันลงบัญชีของ event** = เดือน (เวลาไทย) ที่ event เกิด — ตัวรับทุกตัวลงวันที่ของรายการต้นทาง (บิล/สลิป/บัตร) ซึ่งเกิดพร้อม event · ไม่มี "ลงในงวดปัจจุบัน" เพราะไม่มีตัวรับไหนรับวันที่ใหม่ได้อย่างปลอดภัย (คีย์ใบสำคัญ + วันที่ผูกกับต้นทาง) ⇒ ทางออก = เปิดงวด + ลองใหม่ (เดิม) หรือ "รับทราบ" (ใหม่ · มีเหตุผล · ผู้กดจริง)
  - การรับทราบเก็บบนแถว outbox (`ackAt/ackById/ackReason` — additive) ไม่เปลี่ยนสถานะ ⇒ drain ไม่เห็นผล · รับทราบได้เฉพาะ FAILED (แถวที่ระบบยังลองอยู่ต้องรอหรือกดลองใหม่) · event ที่ไม่มีเล่มอ้างแสดงทุกเล่ม — รับทราบในเล่มหนึ่ง = รับทราบทั้งร้าน (แถวเดียว)
  - NO_CONSUMER = ไม่กันปิดงวด (ปัญหาการ deploy ไม่ใช่ของงวด · ยังเห็นในรายการ · ปุ่มลองใหม่ซ่อนเหมือนเดิม)
- **S4**: enum outbox ไม่มี PROCESSING ⇒ lease กับ backoff แยกไม่ได้จากแถว (backoff 2/4 นาที < lease 6 นาที) — ข้ามทั้งคู่ (ปลอดภัยกว่า: backoff หมดแล้ว drain หยิบเอง · กดใหม่หลังเวลา "รอบถัดไป") · FAILED ไม่มีใครถือ lease (เขียน FAILED ตอนปล่อย lease) ⇒ ลองใหม่ได้ทันที
- **S1**: เลือก "ทางเดิมเมื่อต่างเล่ม" แทน due-to/due-from (ต้องมีบัญชีระหว่างกันทั้งสองเล่ม + ผังบัญชีใหม่ — นอกขอบเขต) · ผลภาษี: กรณีต่างเล่มบิลเช็กเอาต์ออกใบกำกับรวมรายการร้านแบบก่อน B2 (เดิม) — แจ้งเจ้าของ
- **S2**: ปฏิเสธแทน "ข้ามการลงของ giftcard.use" — บิล SHARK ที่ชำระครบแล้วด้วยเงินสด + ตัดบัตรอีก = เก็บเงินเกิน ข้ามการลงอย่างเดียวทำให้เงินสด/2110 ผิด · บิลที่ต้องการใช้บัตรต้องใส่บัตรเป็นแถวชำระตอนขาย (หน้าขายรุ่นใหม่/รุ่นเดิม MF4 · POS API)
- **Found 1**: แก้ที่ชั้น layout (ทุกหน้าใต้ `/account`) ด้วยตัวแปรเดิม `--fab-zone` — ไม่ใส่ทีละหน้า · ไม่แตะ `[data-fab-bar]` (แถบ sticky/แถบยอด) · นอกแอป (เบราว์เซอร์) ไม่เปลี่ยน
- **Found 2**: แก้ที่ทางของฟอร์ม (ไม่ขยายสถานะที่แผงรับสินค้า/แปลงยอมรับ) · `issueExpenseDoc` ไม่ถูกแก้ (REST/เอกสารประจำไม่ส่ง PO เข้า) · ใบสั่งซื้อเก่าบน production ที่ออกจากฟอร์มแล้วค้าง AWAITING_PAYMENT ดู "ข้อมูลเดิม"
- **SF7**: ลงย้อนได้เฉพาะรอบรุ่น 1 (JV ใบเดียว · คีย์รอบ `postPayrollV1KeyedJV` — กดซ้ำ/พร้อมกัน = ใบเดียว · วันที่ = วันจ่ายของรอบ ⇒ งวดปิดแล้ว = ข้อความ "งวด … ปิดแล้ว") · รอบรุ่น 2 ต้องตั้งค้างจ่าย + จ่าย สองขั้น (H3.7) — ไม่ทำในเลนบัญชี

## ข้อสอบเดิมที่เปลี่ยน (ORACLE-EDIT)
- `qc-acc-v2-audit1214-rv2` MF4.5 — wallet.apply + บัตรบนบิล SHARK POS (บิลชำระเงินสดครบแล้ว) เดิมคาดว่าตัดบัตรได้ = นับรายได้/ภาษีขายซ้ำ (S2) ⇒ คาดว่าปฏิเสธ บัตรไม่ถูกตัด · ทางบิลภายนอกตรวจใน rv3 S2.2
- `qc-acc-v2-audit1214-a2` SO4 — คีย์ที่เจ้าของออกรับทราบในฐานะเจ้าของ เดิมคาดว่าได้ ⇒ คาดว่าปฏิเสธ 422 + ไม่มีแถว OWNER (S6 ของผู้ตรวจรอบ 3)
- `qc-acc-v2-perf` P1/P6 สมุดรายวัน เพดาน 9 → 10 คิวรี — ตัวปิดบังเงินเดือนถาม HR หนึ่งคิวรีต่อหน้า (ไม่ขึ้นกับจำนวนแถว · P3 ยังจับ N+1)
- `scripts/fitness.mts` — ALLOW_SEARCH เพิ่มคำนำหน้าคงที่ "ไม่มี consumer" ใน `posting-queue.ts` (F15.4) · หมายเหตุ account→hr เพิ่มผู้ใช้ `payroll-mask.ts` (lazy · อ่านอย่างเดียว)

## เปลี่ยนในเลนอื่น (แจ้งเจ้าของเลน)
- **HR**: `hr/payroll.ts` — approveRunV2 ทางไม่มี userId ใช้ `postPayrollV1KeyedJV` (เดิม `postPayrollJV`) · ลบ import `postPayrollJV` · ใหม่ `payrollJournalEntryIds` `unpostedPayrollRunsForBook` `postUnpostedPayrollRun` (+ re-export ที่ `hr/index.ts`) ⇒ รัน `qc-hr-h3.7` (S1.7 ตรวจ "frozen" ของ approveRun รุ่น 1 — ไม่แตะ :1225 แต่ approveRunV2 เปลี่ยน) `qc-hr-h3.4*` `qc-payroll*` บนฐาน HR (QC4)
- **โรงแรม (SVC)**: `hotel/checkout.ts` — POS_CHARGE ON_BEHALF เฉพาะบิลร้านเล่มเดียวกัน · ปัดเศษไม่ลง POS_CHARGE (แยกหน่วยค่าห้อง) ⇒ `qc-svc-h.5` `qc-svc-h.7/8/9-e2e` บนฐาน qc-svc (ร้านเล่มเดียว = ผลเดิม · บรรทัดค่าห้องอาจแตกเป็นสองบรรทัดในกรณีปัดเศษ)
- **สมาชิก/POS**: `member/wallet.ts` — wallet.apply + บัตรบนบิล SHARK POS = ปฏิเสธ ⇒ ชุด POS ที่เรียก wallet.apply พร้อมบัตรบน PosSale (ถ้ามี) จะเปลี่ยน · `pos/register-ui.tsx` จอชำระ `data-fab-pad`
- **แกน outbox**: `OutboxEvent` + 3 คอลัมน์ nullable (drain ไม่อ่าน)
- **AI**: `ai/account-ops.ts fillApprovalHash`

## migration / ลำดับขึ้นจริง
- ใหม่ `20270120100000_acc_audit1214_rv3_posting_ack` (ALTER TABLE ADD COLUMN ×3 nullable · ไม่มีข้อมูล) — รันใน `migrate deploy` เดียวกับ 0115–0119 ก่อนสลับโค้ด · ใช้กับฐาน QC ของทรีนี้แล้ว
- ลำดับเดิมของ REVIEW3 "ลำดับขึ้นจริง" คงเดิม

## ข้อมูลเดิม (production)
- JV เงินเดือนรุ่น 1 เก่า (ไม่มีคีย์) ที่รอบผูก: ถูกปิดบังทันทีหลัง deploy (ไม่ต้องแก้ข้อมูล) · JV กำพร้าที่ไม่มีรอบผูก ระบุไม่ได้ — ตรวจด้วย SQL: `AccountManualJV` memo `เงินเดือนงวด %` ที่ไม่มีใน `HrPayrollRun.journalEntryId`
- event ล้มเก่าของงวดที่ปิดแล้ว: เลิกกันปิดงวดทันที (ยังอยู่ในรายการ) · ของงวดที่ยังเปิด: ยังกันจนลองใหม่สำเร็จหรือ "รับทราบ"
- ใบสั่งซื้อที่ออกจากฟอร์มก่อนแก้ (สถานะ AWAITING_PAYMENT ชนิด PURCHASE_ORDER/ASSET_PURCHASE_ORDER — ไม่ใช่สถานะของใบสั่งซื้อ) รับสินค้า/แปลงไม่ได้ ⇒ ต้องให้เจ้าของตัดสินแก้ข้อมูล (เสนอ: `UPDATE "AccountDocument" SET status='APPROVED', "approvedById"=<ผู้ออก> WHERE "docType" IN ('PURCHASE_ORDER','ASSET_PURCHASE_ORDER') AND status='AWAITING_PAYMENT'` ต่อร้าน หลังตรวจรายชื่อ — **ไม่ได้รัน**)
- รอบเงินเดือนรุ่น 1 ที่อนุมัติแล้วไม่ได้ลง (ไม่มีสมุด/ยกเลิกเชื่อม): แสดงในหน้าค้างของสมุดที่การเชื่อมชี้ (หรือทุกเล่มเมื่อยังไม่เชื่อม) — ลงย้อนด้วยปุ่ม (วันจ่ายในงวดที่ปิด = ต้องเปิดงวดก่อน)

## ของเลน main (ไม่แก้ตามคำสั่ง)
- `qc-pdpa` CRASH `Do not know how to serialize a BigInt` — `platform/pdpa.exportTenantData` `JSON.stringify` แถว `Customer.spent12mSatang` (BigInt) · ไม่ได้รันในรอบนี้

## ต้องให้เจ้าของตัดสิน
1. S3 — บัตรของขวัญที่ใช้ผ่าน REST มี VAT ตอนใช้แต่ไม่มีใบกำกับ (CVI §4 ม.86) · บัตรที่ขายเพื่อบริการที่ระบุ = VAT ตอนขาย [V] ระบบไม่แยกชนิดบัตร
2. S1 — ร้านที่บิลร้านกับโรงแรมอยู่คนละสมุด: ใช้ทางเดิม (บิลเช็กเอาต์ออกใบกำกับรวมรายการร้าน + ภาษีขายที่โรงแรม · สมุดร้านกลับรายการขาย) จนกว่าจะเลือก due-to/due-from
3. ใบสั่งซื้อค้าง AWAITING_PAYMENT บน production (ข้างบน)

## ด่าน (รันจริงทั้งหมด · `/tmp/shark-acc-qc/audit1214/rv3/` gates.txt · batch-*.txt · logs/ · pw/*.out · shots/)
ลำดับ: migrate deploy (QC) → generate → **รอบ 1** typecheck ไม่ใช้แคช 0 (22:25Z) · `next build --webpack` rc=0 · ลบ .next/cache · 3216 restart · reseed + seed-member → ชุดทดสอบ (ข้างล่าง) → แก้ M1 (กรองเล่ม PAYMENTS — perf) ⇒ **รอบ 2** typecheck 0 · build rc=0 (`cmSHod2EAak-BoMPLe0_e`) · reseed · รันซ้ำชุดที่แตะ → Playwright → แก้หน้าขาย POS (พบใน Playwright) ⇒ **รอบ 3** typecheck · build · rv3 · fitness · Playwright F1 ซ้ำ · reseed สะอาด (ผลรอบ 3 ท้ายส่วนนี้)

ก่อนแก้ (โค้ด 5cd295817): `logs/qc-acc-v2-audit1214-rv3.before.log` ผ่าน 9 ตก 35 + CRASH (SF3)

### ชุดทดสอบ (build รอบ 1 · `batch-g1/api/oth/mem/keep/vis.txt`)
- audit 1214: **rv3 48/48** · rv2 62/62 (ORACLE-EDIT MF4.5) · a2 66/67 → ORACLE-EDIT SO4 → 67/67 (รอบ 2) · b2 30 · s2a 65 · s2b 39 · r2 39
- บัญชี: period-assets 129 · month-close 20 · journal 115 · jv-manual 30 · books 27 · cash-book 13 · goods-receipt 25 · approval-dims 28 · recurring 184 · guard 218 · permissions 168 · security 330 · expense-view 58 · coa 113 · posvat 61 · buyer-taxid 47 · depreciation 34 · accountant 20 · reports-drill 57 · inputvat 57 · purchasetax 22 · editor 239 · t6a-screens 31 · t6b-screens 33 · t6b-ux 14 · home 92 · dashboard 175 · nav 334
  - perf 90/92 (journal 11 query > เพดาน 9) → แก้ตัวปิดบัง (ถามเฉพาะใบมือเล่ม PAYMENTS) = 10 → ORACLE-EDIT เพดาน 10 → 92/92
  - mobile 54/57 (J3 ×3 = baseline ที่เก็บไฟล์) · schema 60/61 (drift ดัชนีหอพัก = baseline)
- REST: api-t6a 32 · api-t6b 38 · read-gl 55 · books-t4 39 · ai-fence 45 · ai-coverage 32 · mcp 27 · write-docs 58 · openapi 26 · cpa 107
- โมดูลอื่น: hotel-money 5 · hotel-refund 15 · hotel-public 15 · pos-account 16 · payroll 19 · payroll-reverse 14
- สมาชิก: m2.6 23/25 (S1.1 S7.2) · m2.7 22/23 (S4.2) · m2.8 22/31 (S6.1 S7.1–S7.8) · m2.10 19/20 (S1.2) = baseline ทุก id
- KEEP=1: audit-trail 67 · pos-link 24 · stock-deposits 24 · equity 23 · goods 23 · deferral 24 · branches 17 · t7a-leftovers 14 · audit-engine 37 → visual t4b 24/24 · t5b 19/19 · t7a 15/15 · t7b 18/18
- fitness 57/57

### build รอบ 2 (`batch-p2.txt`)
rv3 49/49 · a2 67/67 · perf 92/92 · journal 115 · jv-manual 30 · books 27 · cash-book 13 · accountant 20 · reports-drill 57 · period-assets 129 · mobile 54/57 (baseline) · read-gl 55 · books-t4 39 · fitness 57/57

### Playwright (412×915 · UA SharkApp · ปุ่ม L ปลอม 62px ล่าง 18/ขวา 20 · ทีละเบราว์เซอร์ใต้ gate lock · `pw/*.out` · `shots/`)
- **Found 1** `pw/pfab.js`: ทุก route ของบัญชี (67 หน้า: รายการ/รายงาน/ตั้งค่า/ฟอร์มสร้างทุกชนิด) เลื่อนทุกกล่องจนสุด ⇒ ไม่มีปุ่ม/ลิงก์/ช่องที่มองเห็นตัดกับสี่เหลี่ยมของปุ่ม L · `data-in-app` ติด · `--fab-zone` 88px · ไม่มี pageerror/5xx/เลื่อนแนวนอน — 66 ผ่าน · 4 = 404 ของ path ที่ไม่มีหน้า (`/overview` `/etax-file` `/import` `/export` เป็นโฟลเดอร์ย่อย ไม่ใช่หน้า) · positive control `pw/pcontrol.js`: ถอด data-fab-pad ในหน้า ⇒ ตรวจเจอ /settings "บันทึกการตั้งค่า" · /journal ‹ › · /reports `reports-dbd` (3/3) — ตัวตรวจจับบั๊กเดิมได้จริง
  - หน้าขาย POS รุ่นเดิม (`pw/ppos.js`): รอบ 2 **ตก** — ปุ่ม `pos-pay-button` ท้ายแผงสิทธิ์ของหน้าตะกร้ายังทับ L (แก้แค่จอชำระ) ⇒ แก้ 8b0ebe779 (`pos-register` data-fab-pad) → ตรวจซ้ำบน build รอบ 3
  - 1440×900 (9 หน้า) ผ่าน 9/9 (นอกแอป `--fab-zone` 0 — ไม่เปลี่ยน)
- **ข้อ 2** `pitems.js postings-before`: หน้า รายการลงบัญชีที่ค้าง "ค้าง 2 · กันปิดงวด 1" (FAILED ของ 2026-09 กัน · "ไม่มี consumer" ไม่กัน) → กดรับทราบไม่มีเหตุผล = ไม่ส่ง (required) → ใส่เหตุผล ⇒ "รับทราบ 1 รายการ — ไม่กันปิดงวดแล้ว" · แถว ACKED พร้อมเวลา/เหตุผล · หัว "กันปิดงวด 0" (`shots/i-postings-acked.jpg`)
- **ข้อ 9** ยกเลิกการเชื่อม: แถวเงินเดือน "อนุมัติแล้ว (เจ้าของยกเลิกการเชื่อม…)" ไม่มีปุ่ม → เปิดการเชื่อม ⇒ ปุ่ม "ลงบัญชีตอนนี้" → "ลงบัญชีเงินเดือนงวด 2026-09 แล้ว" · แถวหายจากรายการ (`shots/i-postings-payroll-posted.jpg`)
- **ข้อ 8** `/po/new` กรอกผู้ขาย + รายการ ฿1,200 → "อนุมัติ" ⇒ ใบสั่งซื้อ **อนุมัติแล้ว** (ไม่มี "รอชำระเงิน") · ปุ่ม `t6-gr-create` ขึ้น → สร้างใบรับสินค้าได้ (`/goods-receipt/<id>?msg=สร้างใบ…`) (`shots/i-po-after.jpg` `i-po-gr-created.jpg`)

### build รอบ 3 (HEAD 8b0ebe779 · โค้ดสุดท้าย — หลังจากนี้มีแค่บันทึก)
- typecheck ไม่ใช้แคช 0 error (00:07Z) · `next build --webpack` rc=0 build `lsQEMlX1FTPlOFIcN3SWj` (00:19Z) · ลบ .next/cache · 3216 restart = build นี้ (/login 200)
- rv3 49/49 · fitness 57/57
- Playwright บน build นี้ (reseed + fixtures): F1 ทุก route 412 = 66 ผ่าน (+4 path ไม่มีหน้า 404 · +1 ขั้น POS ภายใน pfab ที่ไม่เลือกสมาชิกจึงไม่มีปุ่ม — แทนด้วย ppos) · **หน้าขาย POS รุ่นเดิม `ppos` ผ่าน**: ตะกร้า (สมาชิก + รายการ) เลื่อนสุด `pos-pay-button` ไม่ทับ L · จอชำระไม่ทับ (`shots/f1-412-pos-register-cart-end.jpg` `f1-412-pos-register-pay-end.jpg`) · positive control 3/3 · 1440 9/9
- ท้ายสุด: ลบฟิกซ์เจอร์ Playwright rc=0 · reseed บัญชีสะอาด rc=0 · seed-member rc=0 (00:35Z) · 3216 active = build รอบ 3 · ไม่มี .next/cache · ไฟล์ oracle ที่ seed เขียนทับไม่ได้ commit

### ไม่ได้รัน / ข้อจำกัด
- ไม่ได้รันชุดบัญชีเต็ม 198 ชุด (เลือกชุดที่แตะโค้ดที่เปลี่ยน + ชุดที่ตรวจ HTML/เลย์เอาต์ — layout เปลี่ยนแค่ attribute เดียวบน wrapper) · ไม่ได้รันโหมด shadow
- ชุดของเลนอื่น (HR `qc-hr-*` · SVC `qc-svc-*` · POS `qc-pos-*`) ต้องรันบนฐานของเลนนั้น (ดู "เปลี่ยนในเลนอื่น") · `qc-pdpa` ของ main ไม่ได้รัน
- Playwright ไม่ได้กดยืนยันขายที่หน้าขาย · ไม่ได้ปิดงวดจริง · ข้อ 2/8/9 ตรวจบนร้าน QC ด้วยฟิกซ์เจอร์ (event/รอบเงินเดือนที่สร้างตรงในฐาน)
- B2 5c ไม่ได้ทำ · m2.6 S4.2 ยังผ่านเปล่าเมื่อสมุดสมาชิกไม่จด VAT (ไม่ได้แตะข้อสอบสมาชิก)
