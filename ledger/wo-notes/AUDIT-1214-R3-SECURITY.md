# ตรวจรอบ 3 — บัญชี V2 + สะพานเงินจากระบบอื่น (อ่านอย่างเดียว · HEAD 436ff0e21 · 15 ธ.ค. 2569)

สถานะ: OPEN ทั้งหมด (เข้าสายแก้ "S2" พร้อม `AUDIT-1214-R2-SECURITY.md`) · path ใต้ `src/lib/modules/account/` เว้นแต่ระบุ · กฎอ้าง `/root/.claude/skills/shark-thai-law/references/`

## สูง (ผู้ตรวจไล่ซ้ำเองทั้งสาม)
- **S3-H1** ลงเงินตรงบนหัวกลุ่ม (ใบวางบิล BILLING_NOTE / จ่ายรวม COMBINED_PAYMENT ซึ่งไม่มี GL ของตัวเอง `gl.ts:845-851` · สถานะ AWAITING_PAYMENT `service.ts:256`) ได้ 3 ทาง → AR/AP ใน GL ลด แต่ใบลูกยังค้าง · เก็บใบลูกทีหลังลดซ้ำ · หัวกลุ่ม sync กลับ (`service.ts:4436-4468`) ตัดหนี้สูญซ้ำได้
  - (ก) ตัดหนี้สูญ: `bad-debt.ts:21` AR_TYPES มี BILLING_NOTE (`:57` `:142-173`)
  - (ข) ข้อเสนอกระทบยอด: `bank-match.ts:146-152` ไม่กรองชนิด → `acceptProposal :209-217` → recordPayment
  - (ค) เช็คผูกเอกสาร: `api/ops/finance-write.ts:478` → `cheque.ts:470-488`
  - `recordPayments` ปฏิเสธแล้ว (`payment.ts:266-273`) แต่ `recordPaymentInTx` ดูแค่สถานะ (`service.ts:3385`) → ปฏิเสธ GROUP_DOC_TYPES ใน `recordPaymentInTx` · `writeOffBadDebt` · `createChequeInTx` · query ของ smartMatch
- **S3-H2** เช็คที่ผูกกับใบมัดจำ/ใบแจ้งหนี้บริการผ่าน `cheques.create` (REST/AI · `account.cheque.manage`) ปิดเอกสารโดยไม่ผ่าน `recordPaymentInTx`: `cheque.ts:507-531` ตั้งสถานะเอง ลงแค่ Dr เช็คระหว่างทาง/Cr AR (`:571-606`) → มัดจำรับ: ไม่ตั้ง 2110 · ไม่ออกใบกำกับ/VAT ขายของมัดจำ · AR ติดลบ · บริการ VAT เมื่อรับเงิน: VAT ค้างใน VAT_OUTPUT_UNDUE (`service.ts:3426-3455` คือสิ่งที่ควรเกิด) · กฎ `common-vat-invoice.md` §4 → ให้ผ่าน `recordPaymentWithChequeInOneTx` (`cheque.ts:364`) หรือปฏิเสธ documentId ที่ไม่มี paymentId
- **S3-H3** ขาย/เติมบัตรของขวัญด้วย tender `DEPOSIT` = ยอดใช้ได้โดยไม่มีเงิน: `member/api/ops/giftcards.ts:22` (sell `:61` reload `:157`) · `giftcard/giftcard-actions.ts:85,108,136` ส่ง payType จาก client (สิทธิ์ `member.giftcard.sell`) · `pos/service.ts:367` ตรวจ DEPOSIT เฉพาะเมื่อมี refSaleId · `account/index.ts:983-996` → `gl.ts:2583-2584` Dr 2110 / Cr 2110 · อ้าง `domain-shark-accounting-cases.md` §3.5 · ROOM_CHARGE (เป็นไปได้): Dr 1100 ไม่มีคู่ค้า (`hotel/room-charge.ts:178` · `account/index.ts:2613-2626`) → ใน service ให้รับเฉพาะ CASH/TRANSFER/PROMPTPAY/CARD · `createSale` ปฏิเสธ DEPOSIT ที่ไม่มี refSaleId

## กลาง
1. ยอดขาย marketplace หายจากฐาน ภ.พ.30 แต่ VAT อยู่: `gl.ts:3365-3381` refType AccountMarketplaceImport → `sales-tax-report.ts:177,429,477` ฐาน 0 · ฝั่งซื้อ `purchase-tax-report.ts:312-320` `reports.ts:680` · §19 → แถวชนิดของตัวเอง ฐาน = gross − VAT
2. เอกสารภาษีที่ออกแล้วตกไปใช้ข้อมูลผู้ติดต่อปัจจุบันเมื่อช่อง snapshot ว่าง: `service.ts:2739-2753` · `print-view.ts:96-102` · `sales-tax-report.ts:364-372` · `purchase-tax-report.ts:269-277` · e-Tax สร้าง PDF ใหม่ทุกครั้ง (`etax-ts.ts:367-370`) · `contact-merge.ts:396` · §18 §14 → snapshot มีแล้วถือเป็นที่สุด รวมช่องว่าง
3. 50 ทวิที่ออกหลังการจ่ายคำนวณฐานย้อนจากภาษี ทิ้งรหัสเงินได้/เงื่อนไข: `wht.ts:347-370` (ทางอัตโนมัติถูก `expense.ts:1519,1563-1570`) → ใช้ `pay.whtBaseSatang` + คัดลอกรหัส/เงื่อนไข · `common-withholding-tax.md` §7
4. (เป็นไปได้) ภ.ง.ด.1/1ก มีสองชุด (บัญชี `wht.ts:481-581,636-653` · HR `hr/filings/*`) ต่างไม่ครบ — กฎไม่พบในคลัง → แสดงยอดของอีกโมดูลบนแต่ละจอ
5. ตัดหนี้สูญพร้อมกัน/ย้อนวัน ใช้ค่าเผื่อซ้ำ: `gl.ts:1258-1264` ไม่ล็อก · `bad-debt.ts:157` → advisory lock ต่อสมุด + เพดาน
6. จ่ายเกินเอกสารเงินตราต่างประเทศ = กำไร FX: `fx-shared.ts:87-98` `fx.ts:211-233` ไม่จำกัดที่ยอดค้าง (`gl.ts:1210-1214`) · `fx.ts:229-230` ไม่หักใบลดหนี้
7. ยกเลิก/ลดหนี้เอกสารซื้อสินทรัพย์ไม่แตะทะเบียน: `expense.ts:1648-1715` · `asset.ts:381-384` · CN ลงบัญชีซื้อ (`gl.ts:786-805,1145-1150`) · `registerAsset` รับเอกสารร่าง/ยกเลิก (`asset.ts:288-291`)
8. "ยอมรับข้อเสนอ" กระทบยอด บันทึกรับเงิน/โอนด้วยสิทธิ์ account.reconcile อย่างเดียว: `api/ops/t6b.ts:260-276` · `finance/reconcile/actions.ts:93-96` → ตรวจ payment.record / finance.manage ตามชนิดใน `acceptProposal`
9. เหตุการณ์ outbox ที่ตายไม่ถูกลองใหม่และร้านไม่เห็น: `core/outbox.ts:289-299` (5 ครั้ง) · `platform/cron.ts:364-373` · กระทบ POS sale/refund/void · hr.payroll.paid · account.payment.recorded · giftcard.sold · payment.slip.approved · บัญชีมีรายการบิล POS ที่ยังไม่ลง (`pos-link.ts:66` `month-close.ts:128-135`) แต่ไม่มีปุ่มลงใหม่ → แสดงให้ร้าน + ปุ่มลองใหม่ + ใส่ในเช็กลิสต์ปิดงวด
10. ปิดงวดอัตโนมัติ (`period-sweep.ts:118-133` วันที่ 1 03:00) ไม่ดูเช็กลิสต์ปิดงวด/outbox ค้าง (`gl.ts:2152+`) → รายการที่มาช้าตายถาวร (`gl.ts:206`)
11. ขายตั๋ว/คลินิก/โรงเรียนลงเป็นเงินสดเสมอ: `ticket/service.ts:377` `clinic/service.ts:301` `school/service.ts:257` · `ai/proposals.ts:1521`
12. `/pay/<token>` ยังรับเงินหลังเอกสารถูกยกเลิก/ลดหนี้/จ่ายทางอื่น: `payment-request.ts:399-425` · Beam `:476-480` + webhook ตอบ 200 ตอนล้ม = เงินเข้าไม่มีบันทึก → ยกเลิกคำขอค้างตอน void/CN/ยอด 0 + ตรวจเอกสารใน `getPublicPaymentPage`
13. คำขอผ่าน `/r/<token>` ออกใบกำกับเต็มรูปใบที่สองของการขายเดียวได้ (พนักงานยังต้องอนุมัติ): `service.ts:5692-5699` `:2693-2713` vs ทางแปลงของพนักงาน `:2934-2937` → ย้ายการตรวจเข้า `issueDocumentInTx` · กฎทั่วไปไม่พบในคลัง
14. ตัวปิดบังผลลัพธ์ AI ปล่อยเลขภาษี/เลขบัญชี/พร้อมเพย์: `ai/tools.ts:2642` ID_KEY · `serialize-master.ts:33,71` · `serialize-finance.ts:33-34,201` · รายการ PII ของเลขา `ai/secretary/actions.ts:53-57` ไม่ถูกใช้ซ้ำ
15. `financial_summary` แสดงยอดขาย POS ทุกสาขาด้วย account.report.view: `ai/tools.ts:2038-2087` · `tool-access.ts:102` · รายจ่ายรวมร่าง

## ต่ำ
`wht-filing.ts:82-88` ยื่นเพิ่มเติมอ่านก่อนล็อก (กดซ้ำลงสองครั้ง) · `purchase-tax-report.ts:280-286` ฐานซื้อรวมบรรทัด 0%/ยกเว้น · `expense.ts:1299-1302` ไม่มีวันที่ใบกำกับผู้ขาย = วันที่เคลม (ตัวเตือน 6 เดือนไม่ทำงาน §17) · `print-view.ts:51-61,105-107,123-128,169,193,201` ใช้ค่าปัจจุบัน (ธง VAT อัตรา §86/4 อีเมล) + คำนวณมูลค่าเดิมของ CN ใหม่ · `totals.ts:107-115` ปัด VAT ต่อบรรทัด vs §20 [U] ต่อเอกสาร · `reconcile.ts:538-636` autoMatch นอก tx · `unmatch :747-753` ไม่ตรวจเจ้าของ · `reconcile.ts:435` รายการกลับเป็นตัวเลือกจับคู่ · `group-actions.ts:185` คีย์สำรอง `grp-${Date.now()}` · `pos-link.ts:34-45` บิลบัตรของขวัญ "ยังไม่ลง" ตลอด · `account/index.ts:1227-1247` CRM auto-invoice เขียน external ref แยกขั้น · `hotel/checkout.ts:585-618` คืนมัดจำส่วนเกินล้ม = แค่คำเตือนในคำตอบ · `service.ts:5608,5628` ยอดบนหน้า /r ไม่หัก CN · `service.ts:5692` คนแรกที่ส่งกำหนดผู้ซื้อ · `core/origin.ts:15-21` เชื่อ x-forwarded-host · /doc /r นับบอตพรีวิวเป็น "เปิดแล้ว" · `storage/service.ts:224` เชื่อ MIME

## ตรวจแล้วสะอาด
แถวรายงานภาษีขาย (CN/DN · ยกเลิกข้ามเดือน · ใบแทน · แปลง) · ภ.พ.30 เครดิตยกมา · ฐาน WHT · e-Tax กันเอกสารยกเลิก/ร่าง · smartMatch เสนออย่างเดียว · สะพาน CRM ทั้งสองทาง · HR engine 2 mark-paid · หอพักย้ายออก/สลิป · POS ON_ACCOUNT · หน้า /pay /doc /r · token 18 ไบต์ · quoteSendGate · ไม่มีโมดูล trips ในทรีนี้

## ตัวเลขรายงานที่ไม่ได้มาจาก GL (สิ่งที่ทำให้ต่างกัน)
1 รายงานภาษีขาย: ฐานจากบรรทัดเอกสาร · ชื่อ/เลขภาษีจาก snapshot→ผู้ติดต่อ · POS จากข้อมูลบิล · 2 ภ.พ.30: ฐานจากรายงาน · เครดิตยกมาจากบันทึกยื่น/กรอกเอง · 3 รายงานภาษีซื้อ: ฐาน/ผู้ขาย/วันที่จากเอกสาร · 4 รายได้ไม่มี VAT: จากเอกสารล้วน (ยกเลิกข้ามเดือนเปลี่ยนเดือนเก่า · ไม่ผูกบัญชีรายได้) · 5 ภ.ง.ด. ทุกแบบ: จาก 50 ทวิ + การจ่าย ไม่กระทบ 2130 · 6 ผลต่างยื่นเพิ่มเติม · 7 AI financial_summary

## ไฟล์ที่ยังไม่มีรอบใดอ่าน (เรียงความสำคัญ) → รอบ 4
- ภาษี/ยื่น: `tax-add-back` `tax-point` `tax-point-shared` `tax-checks` `vat-threshold` `pp30-shared` `filed-guard` `filed-differences` `filing-history`
- เอกสาร/อนุมัติ: `seller-snapshot` `approval-chain` `approval-cap` `doc-carry` `bundle`
- สมุด/งบ: `import-core` `cash-book` `equity-statement` `books-report` `fiscal-rules` `jv-rules`
- มัดจำ/สินทรัพย์: `deposits-points` `collection-hold` `asset-tax` `asset-v2` `bad-debt-shared` `group-batch`
- เชื่อมระบบ: `inventory-link` `pos-bill-meta` `marketplace-shared` `bank-statement-csv` `goods-report`
- อื่น: `period-close` `payment-file-shared` `wht-forms` `wht-cert-print` `etax-provider-ext` `etax-actions` `inbox` `inbox-ai` `mcp-pending` `contact-links` `contact-profile` `legal-gate` `legal-lookup` `legal-values`
- server actions: `t5b-actions` `t6-actions` `t6c-actions` `tax-t5-actions` `tax-settings-actions` `sales-tax-actions` `settings-actions` `policy-actions` `product-actions` `quick-create-actions` `import-actions` `compliance-actions` `collection-hold-actions` `contact-modal-actions` `dashboard-actions` `assistant-daily-actions` `print-actions`
- API: `api/ops/{assistant-daily,assistant-t7,gl-read,gl-write,products-read,products-write,tax-t5}` · `api/{serialize-gl,serialize-purchase-tax,wht-income,idempotency,dispatch,openapi}` · `audit-checks/*`
- นอกโมดูล: `public-doc-pdf.tsx` · action ใบเสร็จ POS หลัง /r · `hr/filings/*` · บรรทัดรายได้ room-charge ของบิลเช็กเอาต์โรงแรม
