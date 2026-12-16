# ผู้ตรวจอิสระ รอบ 2 — diff `62fc345a8..03ac30184` (อ่านจาก git objects · 16 ธ.ค. 2569)

สถานะ: แก้ในรอบ RV2 (`wip/acc-audit-1214-rv2` · รายละเอียด `AUDIT-1214-RV2.md`) — MF1–MF4 ✅ · SF1–SF6 ✅ · SF7 🟡 บางส่วน (ไม่ตกไปสมุดที่ยกเลิกการเชื่อมแล้ว · ยังไม่มีปุ่ม "ลงตอนนี้") · SF8–SF10 ✅ (SF10 = สคริปต์รันซ้ำตัดตามเวลาสลับโค้ด) · path ใต้ `src/lib/modules/account/` เว้นแต่ระบุ · เลขบรรทัดที่ 03ac30184

## ต้องแก้
- **MF1** ✅ RV2 ผู้มีแค่สิทธิ์ฝั่งรายจ่ายเขียนทับร่างฝั่งรายรับได้: `expense-actions.ts:136-142 updateExpenseDocAction` ตรวจแค่ `account.expense.create` → `expense.ts:880 updateExpenseDoc` โหลดด้วย id ไม่ตรวจชนิด/ทิศ → ปฏิเสธเมื่อ `!isExpenseDocType` หรือใช้ `assertAccountCanDocId` · ตรวจ approve/reject/convertPurchaseOrder action ที่ใช้คีย์รายจ่ายตายตัวด้วย
- **MF2** ✅ RV2 ออกอัตโนมัติของเอกสารประจำข้ามวงเงินรายคน: `service.ts:~8455-8470 generateOneRecurringDocument` เรียก issue ตรง · `checkPersonCapForDoc` มีแค่ที่ `documents-write.ts:595` `editor-actions.ts:350` `expense-actions.ts:173` `approval-chain.ts:224` → ตรวจวงเงินของผู้กด / (cron) `autoApproveById ?? createdByUserId` เกิน = ร่าง + แจ้ง "รอตรวจ"
- **MF3** ✅ RV2 ยังเก็บ `createdById = null` (อนุมัติของตัวเองได้): `documents-write.ts:668 convertPurchaseOrder(…, null)` · `:676 convertDocument(…, null)` · `files-write.ts:~316 createExpenseFromAttachment(…, null)` · `t6a.ts:452/509` → ส่ง `actorHumanId(actor)` ทั้ง 5 ทาง
- **MF4** ✅ RV2 บัตรของขวัญใช้ที่จุดขายรุ่นเดิม (ค่าเริ่มต้น) ไม่ได้เลย: `member/wallet.ts:585` ปฏิเสธเสมอ · `pos/register-ui.tsx:29,201,609` ยังส่ง `memberChoices.giftCard` และมี tender แค่ CASH/PROMPTPAY · V2 ต้อง `registerV2 === true` (`register-shared.ts:113`) · REST `wallet.apply` ที่ส่ง giftCard ก็พัง → เพิ่ม tender GIFT_CARD ให้จุดขายรุ่นเดิม (หรือพาบัตรไปทาง tender) ก่อนบังคับ

## ควรแก้
- SF1 ✅ 50 ทวิที่ออกให้ผู้ขาย (WHT_CERT ทิศ IN · `expense.ts:1565`) ถูกจัดเป็นฝั่งรายรับ (`doc-side.ts:26` · `doc-routes.ts:15-34`) → บทบาทขายเห็นชื่อ/เลขภาษี/ฐานของผู้ขาย · คนฝั่งรายจ่ายได้ 404 → ตัดสินตามทิศ หรือใช้ `tax.view`/`wht.manage`
- SF2 ✅ `doc.void` ยกเลิกเอกสารรายรับที่ผู้ถือมองไม่เห็นได้: `side-guard.ts:28-48` ตรวจ 404 เฉพาะรายจ่าย · `actions.ts:342` → ต้องมี `doc.view` ด้วย
- SF3 ✅ hash การอนุมัติไม่ครบ (`approval-chain.ts:66-80`): ขาด ไฟล์แนบ · ช่องธนาคารของผู้ติดต่อ (`payBankCode` `payBankName` `bankAccountNote`) · `inputVatStatus` `vatTiming` `whtIncomeType`/`whtRateBp` · สาขา · vendorInvoiceDate · โครงการ/ศูนย์ต้นทุนระดับเอกสาร · ยอดเงินตราต่างประเทศ · hash คำนวณตอนกด (`:226`) ไม่ใช่จากที่ผู้อนุมัติเห็น · แถวเก่า hash null ยังนับ (`:110`) → เพิ่มช่อง + ส่ง hash/`updatedAt` จากฟอร์มแล้วปฏิเสธเมื่อไม่ตรง + ทำใต้ล็อกแถว
- SF4 ✅ ตรวจวงเงินนอก tx การออก (`documents-write.ts:622` `expense-actions.ts:173` `editor-actions.ts:350`) → ตรวจซ้ำหลัง `lockDocumentRow`
- SF5 ✅ คีย์ API เก่าที่ `createdById` null ไม่มีวงเงิน (`access.ts:82`) → ปฏิเสธออก/อนุมัติชนิดมีวงเงินเมื่อไม่รู้คนเบื้องหลัง + ติดธงให้ออกคีย์ใหม่
- SF6 ✅ (เป็นไปได้) ล้างวงเงินของเพื่อนร่วมงานไม่นับเป็นการยกสิทธิ์: `permissions-service.ts:302-314` · `checkNoEscalation` → "เอาวงเงินออก" = เพิ่มเป็นไม่จำกัด ทำได้เมื่อวงเงินตัวเองไม่จำกัด
- SF7 🟡 เงินเดือนลงสมุดที่เจ้าของยกเลิกการเชื่อม: `payrollBookOf` (`connections.ts:~576`) กรอง enabled → ลิงก์ที่ปิดอ่านเป็น NONE → `payrollV1BookOf` (`hr/payroll.ts:1259`) ตกไปสมุดเดียวของร้าน · ร้านหลายสมุดไม่มีลิงก์หยุดลงโดยเหตุผลอยู่แค่ในโน้ตของรอบ ไม่มี "ลงตอนนี้" → ทำแบบ `inventoryBookOf`
- SF8 ✅ หน้าหลักบัญชีแสดงตัวเลขรายรับให้ผู้ดูฝั่งรายจ่ายอย่างเดียว: `ui.tsx:584-598` · `:207`
- SF9 ✅ ลิงก์ปฏิทิน/เลขา (`calendar/links.ts:80`) และ REST `contacts.create/update` (`contacts-write.ts:193,250` → `getContactDetail`) ไม่ดูฝั่ง
- SF10 ✅ "รัน migration สิทธิ์ซ้ำหลัง deploy" เสี่ยง: รันซ้ำหลังเจ้าของจงใจเอา `expense.*` ออก = ให้คืนเงียบ ๆ → รันซ้ำครั้งเดียวภายในไม่กี่นาทีหลังสลับโค้ด โดยงดแก้พนักงาน/บทบาท/คีย์ แล้วห้ามรันอีก (ดีกว่า: ผูกกับแถว marker)

## หมายเหตุ
- FX: `fx.ts:262,321` หักการตีราคาเดิมเฉพาะเอกสารที่ยังเปิด — เอกสารที่ตีราคาแล้วปิด ค้างในลูกหนี้ตลอด (มีก่อนรอบนี้) · จับคู่ด้วย docNo (`:290`) อาจชนข้ามชนิด
- ตรวจผู้สร้างคีย์ทุกคำขอ: ปิดเมื่อผู้สร้างออก/เสียสิทธิ์ · +2 query/คำขอ (`apiKey.findFirst` ซ้ำซ้อน) · ผลข้างเคียง: เจ้าของเอา `expense.*` ออกจากผู้สร้าง → คีย์เก่าของคนนั้นตายทั้งฝั่งรายรับ
- id ที่บันทึก: PO `documents.approve` เก็บ keyId เป็น `approvedById` · ตัดหนี้สูญ/ได้คืนเก็บ keyId ใน `createdById` (`tax-t5.ts:280,344`) · คำขออนุมัติเกินวงเงินของแพลตฟอร์มไม่มีผู้รับ
- บัตรของขวัญหมดอายุ ลองใหม่ข้ามทุกร้าน เก่าสุดก่อน จำกัด 500 (`giftcard/service.ts:1156`) · `nextAssetCode` max+1 ไม่ล็อก (ชน unique → error ไม่ซ้ำ) · คีย์ฝั่งรายจ่ายอย่างเดียวได้ 403 ที่ `dashboard.get` `overview.get?side=expense` `recurring.*` (ไม่มี altActions) · การ์ดข้อเสนอ AI ติดป้ายเอกสารอีกฝั่ง (`account-ops.ts:876` เป็นไปได้)
- ไม่มีข้อสอบที่ตกถ้าไม่มีการแก้: MF1 MF2 MF3 MF4 SF1 SF3 · `qc-pos-p1.12` Z2 ถูกแก้แต่ไม่เคยรัน · ข้อสอบ permissions H-09b ตรึง "ดูผู้ติดต่อ = จัดการ" (A2 กำลังแยก)
- ตรวจแล้วผ่าน: Content-Disposition (ไม่มี header injection) · error.tsx · hook บันทึก-แล้วเปลี่ยนหน้า · การกลับรายการตามนาฬิกาสมุด + ล็อกวันที่ (ไม่บล็อกของถูกต้อง) · หัวกลุ่ม (ไล่ผู้เรียกครบ) · เช็คผูกเอกสาร (ฝาก/ผ่าน/เด้ง/ยกเลิก) · ออก 50 ทวิ (ล็อก+CAS) · markFiled · ล็อกค่าเผื่อ · room charge ข้ามสมุด · เลขที่ WTI/สต็อกต่อเนื่อง ไม่ชน · fitness.mts ไม่ถูกแก้ · ไม่มี debug ค้าง

## สถานะข้อที่อ้างว่า DONE (ย่อ)
ปิดเต็ม: S2-H1 S2-H2 S3-H1 S3-H2 · R2 กลาง 1–4, 6–7, 9–12, 14–17, 19–21 · R3 กลาง 1(ฝั่งขาย) 3 5 6 8 12 13 15 · S4-M6 · R4 ต่ำ 1 2 3 5 6 9 · H-01 H-06 H-10 H-14
ปิดบางส่วน: S2-H3 (MF4) · R2 กลาง 5 (SF5) 13 18 (SF7) · R3 กลาง 2 7 11 · S4-M1 (SF3) S4-M2 (MF3) S4-M3 (MF2 SF4 SF5)
ตรวจไม่ได้: R2 กลาง 8 · R3 กลาง 14 · S4-M4 · R4 ต่ำ 4 · ข้อหน้าจอ H-02..H-18 ที่เหลือ

## ลำดับขึ้นจริง (migration)
1. `20270115100000` + `20270116100000`: สร้าง unique index แบบไม่ concurrent ใน tx (บล็อกการเขียน AccountDocumentPayment / AccountEtaxSubmission / AccountBadDebtRecovery ระหว่างสร้าง) → ช่วงเงียบ ก่อนโค้ด · โค้ดเก่าทำงานได้กับดัชนีทั้งสองแบบ · `…16` เพิ่ม `autoApproveById` ที่โค้ดใหม่ select → ต้องมาก่อนโค้ด · ย้อนกลับเป็น unique รวมอาจล้มเมื่อมีคีย์ซ้ำข้ามร้าน
2. `20270118100000`: คอลัมน์ nullable ต้องมาก่อนโค้ด ไม่กระทบโค้ดเก่า
3. `20270117100000`: ข้อมูลล้วน idempotent → รันใน `migrate deploy` เดียวกันก่อนสลับโค้ด · งดแก้พนักงาน/บทบาท/คีย์ช่วงนั้น · RV2: หลังสลับรัน `scripts/audit1214/rerun-perm-splits.sql -v switched_at=<เวลาเริ่มรับคำขอของ deploy ใหม่>` แทนการรัน ①–③ ซ้ำ (ครอบ 20270119100000 ด้วย · รันซ้ำภายหลังไม่คืนสิทธิ์ที่เจ้าของเอาออก) · ถ้าโค้ดไปก่อน: STAFF เสียสิทธิ์รายจ่ายจนกว่าจะรัน (ปิด ไม่เปิด)
