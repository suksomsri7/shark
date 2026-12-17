# ผู้ตรวจอิสระ รอบ 3 — diff `03ac30184..db53d296f` (A2 + B2 + RV2 · อ่านจาก git objects · 17 ธ.ค. 2569)

สถานะ: **แก้ในรอบ RV3** (`wip/acc-audit-1214-rv3` · รายละเอียด/ข้อสอบ `AUDIT-1214-RV3.md`) — M1 ✅ M2 ✅ S1 ✅ S2 ✅ S3 ⏸ เจ้าของตัดสิน S4 ✅ S5 ✅ S6 ✅ S7 ✅ · หมายเหตุ: SF3 ✅ (AI ส่ง hash · ตีกลับเทียบ) · หลายสมุด ✅ · m2.6 S4.2 ยังไม่แก้ (ผ่านเปล่าเมื่อสมุดสมาชิกไม่จด VAT — ไม่ได้แตะ) · SF6 SF9 HR-50ทวิ ไม่อยู่ในขอบเขต RV3

เดิม: OPEN → รอบแก้ "RV3" หลังด่านรวม · เลขบรรทัดที่ db53d296f · path ใต้ `src/lib/modules/` เว้นแต่ระบุ

## ต้องแก้
- **M1** ตัวปิดบังเงินเดือนไม่ fail-closed: `account/payroll-mask.ts:20 isPayrollEntry` รู้จักแค่ `refType "hr-payroll"` กับ `AccountManualJV` ที่ idempotencyKey มี `#HR_PAYROLL_V1:` · `hr/payroll.ts:3062` (กิ่งไม่ใช่ H3.7 ของ `approveRunV2` เมื่อไม่มี `actor.userId`) ยังเรียก `postPayrollJV` แบบไม่มีคีย์ (`gl.ts:2718`) → ไม่มี marker · JV เงินเดือน V1 เก่าบน prod ทั้งหมดก็รูปนี้ → ผู้ไม่มี `hr.payroll.read` เห็นบรรทัดเต็ม · แก้: ระบุด้วย `HrPayrollRun.journalEntryId` (join/ชุด prefetch) + เปลี่ยน :3062 เป็น `postPayrollV1KeyedJV` · ไม่มีข้อสอบ
- **M2** event FAILED/กำพร้าเก่ากันปิดงวดทุกงวดถัดไปโดยไม่มีทางออก: `account/posting-queue.ts:140-142 countBlockingPostings` นับ PENDING/FAILED ทุกตัวที่ `createdAt < สิ้นงวด` ไม่มีขอบล่าง ไม่มี dismiss · event ของงวดที่ปิดแล้ว error คือ "งวดปิดแล้ว" เอง · `NO_CONSUMER` ค้าง PENDING ตลอด ซ่อนปุ่มลองใหม่ (`page.tsx:61`) แต่ยังกัน → (ก) กันเฉพาะ event ที่วันลงบัญชีอยู่ในงวดที่ปิด/งวดเปิดถัดไป หรือ (ข) ปุ่ม "รับทราบ / ลงในงวดปัจจุบัน" มี audit (ต้อง `period.close`) + ไม่นับ NO_CONSUMER

## ควรแก้
- S1 (เป็นไปได้) room charge ข้ามสมุด: `account/index.ts:2621-2650 shiftRoomChargeTransfer` ลง Dr เก็บแทน / Cr 1100 ในสมุดของร้าน · ON_BEHALF ของบิลเช็กเอาต์เครดิต 2200 ในสมุดโรงแรม → สองสมุดต่างกัน = ค้างถาวรทั้งคู่ → ปฏิเสธ หรือใช้ due-to/due-from เมื่อสมุดต่างกัน · ขอบ: โหมด EXCLUSIVE การปัดเศษของ `buildPlan` อาจลงที่บรรทัด POS_CHARGE qty 1
- S2 (เป็นไปได้) REST `wallet.apply` + บัตรของขวัญ นับรายได้/VAT ซ้ำบนบิล SHARK POS: `member/wallet.ts:842` `giftCardAsTender` → `giftcard.use` ลง Dr 2110 / Cr 4030 + VAT เอง (`giftcard/service.ts:733`) ไม่ว่า saleId จะเป็นอะไร · bridge ของบิลก็ลงเต็ม → เมื่อ saleId เป็น PosSale ของ SHARK ให้ข้ามการลงของ `giftcard.use` (หรือบังคับแถว tender GIFT_CARD) · ไม่มีข้อสอบ
- S3 บัตรของขวัญใช้ผ่าน REST มี VAT แต่ไม่มีใบกำกับ (CVI §4 ม.86) · บัตรขายเพื่อบริการที่ระบุ = VAT ตอนขาย [V] ระบบไม่แยก → แจ้งเจ้าของ
- S4 ลองใหม่รัน handler ซ้อนได้: `posting-queue.ts:165` ข้ามแค่ PENDING attempts 0 · แถว RETRYING ที่ drainer ถือ lease (`availableAt` อนาคต) ถูก reset + dispatch ซ้อน · ผู้บริโภคบัญชีกันด้วย unique key แต่ CRM (`account.payment.recorded` `hr.payroll.paid`) ยิงซ้ำได้ → ข้ามแถวที่ `availableAt > now`
- S5 บัญชีย่อยไม่ปิดบัง: `account/books-report.ts:280 subsidiaryLedger` ไม่รับ `showPayroll` (เงินทดรอง/หักพนักงานที่ลง AR/AP)
- S6 การรับทราบของเจ้าของผ่านคีย์ API = ของใครก็ได้ที่ถือคีย์ (`account/api/…/t6b.ts:476`) → บทบาท OWNER เฉพาะจากหน้าจอ/ข้อเสนอ AI ที่ยืนยันแล้ว
- S7 เศษ MF1: `expense-actions.ts:194 recordVendorPaymentAction` `:276 receivePtxAction` `:313 notClaimablePtxAction` คีย์ตายตัว ไม่ตรวจฝั่ง (service ปฏิเสธเอกสารรายรับอยู่แล้ว · ไม่ต้องมี expense.view) — ต่ำ

## หมายเหตุ
- SF3: REST `contentHash` ไม่บังคับ · เครื่องมือ AI ไม่ส่ง · reject ไม่เทียบ hash
- SF6: `crm._maxDealDiscountBp` ไม่มีค่า = ค่าเริ่ม 10% ไม่ใช่ไม่จำกัด → เอาค่า 20% ออก (ลดสิทธิ์) ถูกปฏิเสธสำหรับ STAFF ที่มีค่าของตัวเอง (วงแคบ)
- SF9: `calendar/links.ts` ใช้ `membershipCan` ไม่ผ่าน IMPLIES → คนมีแค่ `expense.create` ไม่ได้ลิงก์ (ปิด ไม่เปิด)
- ร้านหลายสมุด: event ที่มีแค่ `unitId` (`hotel.deposit.refund_due`) หรือ systemId ของสมาชิก/บัตร (`giftcard.sold`) ไม่ตรง `scopeWhere` → มองไม่เห็น + ไม่กันปิดงวด
- ข้อสอบ: `qc-member-m2.6` S4.2 ผ่านเปล่าถ้าสมุด QC ไม่จด VAT · ORACLE-EDIT อื่นชอบธรรม · ไม่มีข้อสอบ: M1 · room charge ข้ามสมุด · wallet.apply ซ้ำ · ทางออก M2
- HR 50 ทวิรายปียังใช้ `runsIn`

## ตรวจแล้วผ่าน
MF1 (ยกเว้น S7) · MF2 · MF3 · MF4 จุดขายรุ่นเดิม (ตัดบัตรใน tx ของบิล · PIN) · SF1 SF2 SF3 (ใต้ FOR UPDATE) SF4 SF5 SF7 · `contacts.documents` · `saveRole` preflight · scope ของ `AccountSystemLink` · room charge สมุดเดียวสมดุล รายได้/VAT ครั้งเดียว · `processOne` = drain เดิม

## ลำดับขึ้นจริง / ข้อมูลเดิม
1. migration: 0115/0116 → 0118 → 0117 + 0119 (ข้อมูลล้วน) ใน `migrate deploy` เดียว ก่อนสลับโค้ด
2. หลังสลับ: `scripts/audit1214/rerun-perm-splits.sql -v switched_at=<เวลาที่โค้ดใหม่เริ่มรับคำขอ>` · Membership กันด้วย `updatedAt` (เฉพาะ Prisma) · ApiKey/StaffInvite กันด้วย `createdAt` อย่างเดียว · ตั้ง `switched_at` ช้า = เติมคืนการแก้ช่วงนั้น
3. ก่อน deploy นับบน prod: (ก) `ApiKey` ที่ `createdById IS NULL` ยังไม่เพิกถอน มี scope ออก/อนุมัติ → จะ 403 จนออกคีย์ใหม่ (ข) `OutboxEvent` FAILED/PENDING นานของชนิดที่กันปิดงวด ต่อร้าน (ค) เอกสารกลางสายอนุมัติ → ต้องอนุมัติใหม่ทุกขั้น
4. อื่น: ภ.ง.ด.1 เดือนที่ยื่นแล้วโชว์ส่วนต่าง = ส่วนเงินเดือน · บิล settle ก่อน deploy ใช้ทางกลับรายการเดิม · REST บัตรของขวัญเก่าไม่มี VAT · เงินเดือนที่ลงสมุดที่ยกเลิกเชื่อมไปแล้วไม่ถูกแก้
