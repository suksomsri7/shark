# AUDIT 1214 — รอบแก้ RV2 (ข้อของผู้ตรวจอิสระรอบ 2 + ค้างจาก A2/B2)

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-rv2` จาก `wip/acc-audit-1214-m4` 0c5e62282 · ไม่ push · หลักฐาน `/tmp/shark-acc-qc/audit1214/rv2/`
ข้อสอบใหม่ `scripts/qc-acc-v2-audit1214-rv2.mts` (ส่วน MF1 MF2 MF3 MF4 SF1 SF2 SF3 SF4(+SF5) SF6 SF7 SF8 SF9 SF10 A2X H G3 · `RV2_ONLY=` รันเฉพาะส่วน · MF4 ใช้ร้านสมาชิก QC — ต้อง seed-member-qc ก่อน · H ต้องเป็น build ของโค้ดนี้บน 3216)
ก่อนแก้: `logs/qc-acc-v2-audit1214-rv2.before.log` (โค้ด m4 · ส่วน MF1–MF4 SF1 SF3) = ผ่าน 4 ตก 27 — ทุกข้อของ MF1–MF4 SF1 SF3 ตก ยกเว้น positive control 4 ข้อ

## สถานะต่อข้อ
| ข้อ | สถานะ | แก้ที่ | ข้อสอบ (ตกก่อนแก้) |
|---|---|---|---|
| MF1 ผู้มีสิทธิ์ฝั่งจ่ายเขียนทับร่างฝั่งรายรับ | ✅ | `access.assertExpenseDocId` (ต้องเป็นเอกสารฝั่งจ่ายจริง + คีย์ฝั่งจ่าย) ใช้กับ action หน้าจอฝั่งจ่ายทุกตัวที่ทำกับเอกสารใบเดียว (แก้ · ออก · ส่งอนุมัติ · อนุมัติ · ตีกลับ · แปลง · รับทรัพย์สิน · ยกเลิกเอกสาร · ยกเลิกการจ่าย) · service: `updateExpenseDoc` ล็อกแถว + ปฏิเสธชนิดฝั่งรายรับ · `rejectPurchaseOrder` เฉพาะ PO/APO (+CAS ชนิด) · `voidExpenseDoc` ปฏิเสธชนิดฝั่งรายรับ · `updateExpenseDocAction` ไม่กลืนผลล้มอีก | MF1.1 MF1.3 MF1.4 (ตก) · MF1.2 positive |
| MF2 ออกอัตโนมัติข้ามวงเงินรายคน | ✅ | `runRecurringRules` รับ `issuerUserId` (ผู้กด) · cron = `autoApproveById ?? createdByUserId` · `generateOneRecurringDocument` ชนิดที่มีวงเงิน: เกิน/ไม่รู้ตัวคน = ร่าง + แจ้ง "เอกสารประจำรอตรวจ" (เหตุผลมีตัวเลข) · ตรวจซ้ำใต้ล็อกแถวตอนออก (`personCap`) · หน้าจอ/REST ส่งผู้กด (REST = คนจริงเบื้องหลังคีย์) | MF2.1 MF2.3 MF2.5 (ตก) · MF2.2 MF2.4 positive |
| MF3 createdById null | ✅ | REST `documents.convert` (PO + เอกสารทั่วไป) · `inbox/{fileId}/create-expense` · `goods-receipts.create` · `goods-receipts/{id}/to-purchase` ส่ง `actorHumanId(actor)` | MF3.1–MF3.4 (ตก) |
| MF4 บัตรของขวัญที่จุดขายรุ่นเดิม | ✅ | ใหม่ `pos/legacy-giftcard.ts` (แยกบัตรออกจากสิทธิ์สมาชิก → แถวชำระ GIFT_CARD ≤ ยอดบิล + ส่วนที่เหลือด้วยเงินสด/พร้อมเพย์) · `actions/pos.ts` quote/ขาย ใช้ตัวแบ่ง (createSale ตัวเดียวกับหน้าขายใหม่ ⇒ VAT เต็มบิล/ตัดบัตรใน tx ของบิล/PIN ตรวจตอนขาย) · `register-ui.tsx` จอชำระแสดง "จ่ายด้วยบัตรของขวัญ" + "ต้องเก็บเพิ่ม" · QR/เงินทอน = ยอดที่ต้องเก็บ · REST `wallet.apply` ส่ง `giftCardAsTender` ⇒ `applyOnSale` ตัดบัตรเป็นการชำระด้วย `giftcard.use` (ตัวเดียวกับ REST `giftcards.use` · VAT ตอนใช้ตาม B2 5e) ไม่อยู่ในบรรทัดส่วนลด | MF4.1–MF4.6 (ตก) |
| SF1 50 ทวิ ทิศ IN = ฝั่งจ่าย | ✅ | `doc-side.isExpenseSideDoc/docSideActionOf` · ด่าน REST ใบเดียว (`side-guard`) และ `assertAccountCanDocId` ตัดสินตามทิศ · รายการรวม (`viewableDocTypes`) ไม่รวม 50 ทวิ สำหรับผู้ดูได้ฝั่งเดียว (กรองด้วยชนิดแยกทิศไม่ได้ — ดู ข้อตัดสินใจ) | SF1.1–SF1.4 (ตก) |
| SF2 void ต้องดูฝั่งนั้นได้ | ✅ | REST: เอกสารฝั่งรายรับ + `account.doc.void` + ไม่มี `doc.view` = 404 · หน้าจอ `voidDocumentAction` ตรวจ `doc.view` ตามฝั่งของเอกสาร | SF2.1–SF2.3 |
| SF3 hash การอนุมัติ | ✅ | `approval-chain` hash รุ่น 2 (`v2:`): + หมายเหตุ/อ้างอิง · inputVatStatus · vatTiming · WHT ประเภท/อัตรา · สาขา · vendorInvoiceDate · โครงการ/ศูนย์ต้นทุนระดับเอกสาร · สกุลเงิน/อัตรา/ยอด FC (เอกสาร+บรรทัด) · ผู้รับเงิน (ชื่อ เลขภาษี สาขา payBankCode payBankName payAccountNo payAccountName bankAccountNote) · ไฟล์แนบที่ยังไม่ลบ (id sha256 ขนาด) · `decideApproval` ทำใต้ล็อกแถวเอกสาร + รับ `expectedHash` (หน้าเอกสารส่ง `contentHash` ที่ผู้อนุมัติเห็น · REST `documents.approval.decide` รับ `contentHash` ไม่บังคับ · `GET …/approval` คืน `contentHash`) · แถวที่บันทึกใช้ hash ที่เทียบ | SF3.1–SF3.4 SF3.6 SF3.7 (ตก) · SF3.5 |
| SF4 วงเงินนอก tx | ✅ | `issueExpenseDoc({ personCap })` ล็อกแถวก่อนอ่าน แล้วตรวจวงเงินกับยอดที่ออกจริง (`approval-cap.personCapRefusal`) · หน้าจอ ×2 + REST ส่ง · `updateExpenseDoc` ล็อกแถวก่อนอ่าน (แก้ ∥ ออก) | SF4.1–SF4.4 |
| SF5 คีย์ไม่มีผู้ออก | ✅ | REST ออก/อนุมัติชนิดที่มีวงเงินด้วยคีย์ `createdById` ว่าง = 403 "ออกคีย์ใหม่" · ใต้ล็อก m=null = ปฏิเสธ · หน้าตั้งค่า › การเชื่อมต่อ ติดธง "ควรออกคีย์ใหม่" (`accountKeysNeedReissue`) | SF5.1–SF5.3 · ภาพ sf5 |
| SF6 ล้างวงเงินเพื่อน | ✅ | `staff/service.checkNoEscalation`: ค่าตัวเลขที่หายจากชุดใหม่ (= ไม่จำกัด) = ยกระดับ ทำได้เมื่อวงเงินตัวเองไม่จำกัด · `revokeAccountAccess` คงค่าวงเงินเดิม (ไม่ใช่การยกระดับ) | SF6.1–SF6.5 |
| SF7 เงินเดือนลงสมุดที่ยกเลิกการเชื่อม | 🟡 บางส่วน | `connections.payrollLinkRemoved` (แถวเชื่อม enabled=false ไม่ archive หรือ audit `hr.payroll.book.unlink`) · `hr/payroll.payrollV1BookOf` ไม่ตกไปสมุดเล่มเดียวเมื่อเจ้าของยกเลิกการเชื่อม (เหตุผลในบันทึกของรอบ) · **ไม่ได้ทำ**: ปุ่ม "ลงตอนนี้" ของรอบที่อนุมัติแล้วแต่ไม่ได้ลง (ต้องมีทางลงย้อนของรอบ — เลน HR) | SF7.0 positive · SF7.1 |
| SF8 หน้าหลักบัญชี | ✅ | `ui.tsx` การ์ดขายอะไรดีสุด/ขายใคร = ดูฝั่งรายรับ · รายได้ตามหมวด = report.view · REST ภาพรวมไม่ส่ง topProducts ให้ผู้ดูฝั่งจ่ายอย่างเดียว | SF8.1–SF8.2 · ภาพ sf8 |
| SF9 ปฏิทิน/เลขา + REST ผู้ติดต่อ | ✅ | `calendar/links.ts` เอกสารตามฝั่ง (doc.view / expense.view · 50 ทวิ ตามทิศ) · `getContactDetail(…, sides)` + `contacts.create/update` คืนยอดค้าง/เอกสารล่าสุดเฉพาะฝั่งที่ดูได้ | SF9.1–SF9.3 |
| SF10 รันแปลงสิทธิ์ซ้ำ | ✅ (แทนด้วยสคริปต์มีด่าน) | `scripts/audit1214/rerun-perm-splits.sql` — ดู ข้อตัดสินใจ | SF10.1–SF10.3 |
| A2: saveRole ครึ่งเดียว | ✅ | `saveRole` ตรวจก่อนเขียน (บทบาทมีพนักงาน ⇒ ต้องมี settings.staff.write · ไม่ใช่บทบาทของตัวเอง · ไม่ยกระดับต่อพนักงานทุกคน) | A2X.1–A2X.2 |
| A2: route 500 → 403 | ✅ | `tax/export` `import/template` `settings/advanced/upload` คืน 403 (sweep route.ts ทั้งโฟลเดอร์บัญชี: books/closing-pack แก้แล้วใน A2 · etax-file ใช้ `loadAccountSystem({can})` = 404) | H1 (HTTP บน build ใหม่) |
| A2: financial_summary | ✅ | รายจ่ายตอบเฉพาะผู้มี `account.expense.view` + เข้าถึงทุกสาขา (เอกสารฝั่งจ่ายไม่มีสาขา POS) · ไม่ได้ = ข้าม + บอกเหตุ (รายได้ตามสาขาเดิม) | A2X.3–A2X.4 · RT6 ของ A2 ยังผ่าน |
| A2 4c (ทาง ข) | ✅ | `checkApprovalCap` ยื่นสายอนุมัติเฉพาะ PO/APO · ออกซื้อ/ค่าใช้จ่าย/ซื้อสินทรัพย์เกินวงเงิน = ปฏิเสธ "ให้ผู้ที่มีวงเงินสูงกว่าเป็นผู้ออก" ไม่สร้างคำขอค้าง | G3.1 |
| B2 5c ใบลดหนี้ซื้อสินทรัพย์ | ❌ ไม่ได้ทำ | — | — |
| B2 ข้อต่ำที่เหลือ | ❌ ไม่ได้ทำ | print บน GET · race deferral · autoMatch นอก tx · CRM auto-invoice ซ้ำ | — |

## ข้อตัดสินใจ
- **SF1 รายการรวม**: `viewableDocTypes` คืนรายการชนิด (ใช้ในรายการเอกสาร REST/หน้าจอ · ตัวเลือกเช็ค · โปรไฟล์ผู้ติดต่อ) — กรองทิศไม่ได้ ⇒ ผู้ที่ดูได้ฝั่งเดียวไม่เห็น 50 ทวิในรายการรวมทั้งสองทิศ (ปิด ไม่เปิด) · เปิดรายใบได้ตามทิศ · หน้า 50 ทวิ/ภ.ง.ด. ใช้ `wht.manage`/`tax.view` ของตัวเองตามเดิม · ผู้ดูได้ทั้งสองฝั่ง (เจ้าของ/ผู้จัดการ/บทบาทเดิมหลัง migration) ไม่เปลี่ยน
- **SF2** บังคับเฉพาะ `account.doc.void` (ตามข้อผู้ตรวจ) · op ใบเดียวอื่นของฝั่งรายรับที่ไม่ใช่ view/create/issue/approve (payment.record · public_link · journal.adjust) ยังไม่บังคับ doc.view — แจ้งไว้ ไม่ขยายขอบเขต
- **SF3 แถวเก่า**: เอกสารที่ยังเปิด (ร่าง/รออนุมัติ) นับเฉพาะแถว APPROVE ที่ hash รุ่น 2 ตรงกับเนื้อหาปัจจุบัน ⇒ แถว null (ก่อน S2-A) และแถว hash รุ่น 1 (S2-A) **ไม่นับ — ต้องอนุมัติใหม่** · เอกสารที่ออก/ปิดแล้ว ไม่เทียบ hash (ด่านทำงานตอนออกไปแล้ว · ไฟล์แนบ/หมายเหตุหลังออกไม่ทำให้ประวัติสาย "ไม่ครบ" ในเช็กตรวจสอบ) — เดิม S2-A เทียบทุกสถานะเมื่อมี hash
  - หน้าจอ: ฟอร์มอนุมัติ/ตีกลับส่ง `contentHash` · ฟอร์มจากหน้าที่เปิดก่อน deploy (ไม่มีช่อง) = ค่าว่าง ⇒ อนุมัติถูกปฏิเสธ "โหลดหน้าใหม่" · ตีกลับไม่เทียบ
  - REST: `contentHash` ไม่บังคับ (ไม่ส่ง = เทียบไม่ได้ แต่ยังทำใต้ล็อกแถว) — เครื่องมือ AI ไม่ส่ง
- **SF10**: ไม่แก้ไฟล์ migration ที่ deploy บนฐาน QC แล้ว (checksum) และไม่เพิ่มตาราง marker (ต้องเพิ่ม model + ทะเบียน scope + migration) — แทนด้วยสคริปต์รันซ้ำที่ **ตัดตามเวลาสลับโค้ด**: แตะเฉพาะ Membership ที่ `updatedAt` < switched_at และ StaffInvite/ApiKey ที่ `createdAt` < switched_at (+ ด่าน: switched_at ไม่อยู่ในอนาคต · ไม่ก่อนเวลาที่ migration ทั้งสองรันเสร็จจาก `_prisma_migrations` · ทั้งชุดใน tx เดียว) ⇒ แถวที่เจ้าของแก้ด้วยโค้ดใหม่ไม่ถูกเติมคืน · รันซ้ำ/รันช้าได้ไม่เป็นอันตราย · ครอบทั้ง 20270117100000 และ 20270119100000 (ปัญหาเดียวกัน) · บทบาท (AccountSettings) ไม่ต้องรันซ้ำ — ตัวอ่านอัปเกรดรุ่น 1/2 เอง
  - ข้อจำกัด: Membership.updatedAt เปลี่ยนเฉพาะการเขียนผ่าน Prisma (raw SQL ไม่แตะ) · ถ้าใส่ switched_at ช้ากว่าความจริง แถวที่เจ้าของแก้ในช่วงนั้นจะถูกเติม — ใส่เวลาที่ deploy ใหม่เริ่มรับคำขอ
- **MF2** cron ไม่ยื่นสายอนุมัติ (ไม่มีคนกด) — ร่าง + แจ้งเตือนเท่านั้น
- **MF4** ช่องบัตรบนแผงสมาชิกของหน้ารุ่นเดิมคงหน้าตาเดิม เปลี่ยนความหมายเป็น "จ่ายด้วยบัตร" (มีข้อความใต้หัวการ์ด) · บัตรยอดเกินบิล = ใช้เท่ายอดบิล · ต้องใส่ PIN (ไม่มี = ปฏิเสธก่อนขาย) · PROMPTPAY ที่ยอดคงเหลือ 0 ยังติดกติกา manualConfirmRequiresManager เดิม (ไม่แตะ)

## ข้อสอบเดิมที่เปลี่ยน (ORACLE-EDIT)
- `qc-acc-v2-expense-view` X3.3 — ยอดรวมฝั่งรายรับที่คาดไม่รวม WHT_CERT (SF1: รายการรวมของผู้ดูได้ฝั่งเดียวไม่มี 50 ทวิ) · X5.1 — นับด่านคีย์ฝั่งจ่ายรวม `assertExpenseDocId(auth, "account.expense.*"` (MF1)
- `qc-account-api-write-docs` — คีย์ที่ใช้ออก/อนุมัติ (C1 write · danger · doc.approve only · create-only) ออกโดยเจ้าของร้านที่สร้างใหม่ (SF5: คีย์ไม่มีผู้ออกออก/อนุมัติชนิดที่มีวงเงินไม่ได้ — ตรวจใน rv2 SF5) · เดิมตก C1-W4.2 C1-W5.4 + CRASH
- `qc-account-api-inputvat` — คีย์เขียน (T14 write) ออกโดยเจ้าของร้าน (SF5) · เดิมตก T14-API.1b/2/2b + CRASH

## เปลี่ยนในเลนอื่น (แจ้งเจ้าของเลน)
- **POS**: `src/lib/actions/pos.ts` (posQuoteAction/registerSaleAction: บัตรของขวัญ → แถวชำระ GIFT_CARD · QuoteState + `giftCardSatang` `dueSatang` · QR = ยอดที่ต้องเก็บ) · `pos/register-ui.tsx` (จอชำระ/การ์ดบัตร) · ใหม่ `pos/legacy-giftcard.ts` — ชุด POS ต้องรันในเลน POS (ฐาน QC4): `qc-pos-p2.9` `qc-pos-p2.13` `qc-pos-p1.8` `qc-pos-p2.1` `qc-pos-p3.4` `qc-pos-p3.6` `qc-hf-o23` `qc-crm-c2.7` `qc-crm-buttons` `qc-hf-tx` `qc-pos-p1.12`
- **สมาชิก**: `member/wallet.ts` (`ApplyOnSaleInput.giftCardAsTender`) · `member/api/ops/wallet.ts` (wallet.apply ส่ง true) — m2.6/2.7/2.8/2.10 รันในทรีนี้แล้ว (ดูด่าน) · wallet.quote ผ่าน REST ยังแสดงข้อขัดแย้งบัตรแบบเดิม (ข้อความชี้ไปหน้าชำระ)
- **แกนสิทธิ์ (staff)**: `lib/staff/service.ts checkNoEscalation` (SF6 — มีผลกับทุกโมดูลที่ใช้ค่าตัวเลขในสิทธิ์: `_maxApproveSatang` `_maxDiscountBp` ฯลฯ — เอาค่าออก = ยกระดับ)
- **HR**: `hr/payroll.ts payrollV1BookOf` (SF7) — ชุด `qc-hr-*` ที่ทดสอบการลงเงินเดือนหลังยกเลิกการเชื่อม ต้องรันในเลน HR
- **ปฏิทิน/เลขา**: `calendar/links.ts` (SF9)
- **AI**: `ai/tools.ts financial_summary` (รายจ่ายตามสิทธิ์/สาขา)

## migration / ลำดับขึ้นจริง (เพิ่มจาก REVIEW2 "ลำดับขึ้นจริง")
- ไม่มี migration ใหม่
- แทนข้อ ③ "รัน ①–③ ซ้ำครั้งเดียวทันทีหลังสลับ": รัน `scripts/audit1214/rerun-perm-splits.sql` หลังสลับโค้ด ด้วย `-v switched_at='<เวลาที่ deploy ใหม่เริ่มรับคำขอ>' -v only_tenant=''` (รันซ้ำภายหลังได้ ไม่คืนสิทธิ์ที่เจ้าของเอาออก)

## ข้อมูลเดิม (production)
- คำขออนุมัติที่อยู่ระหว่างสาย (ร่าง/รออนุมัติ) ตอน deploy: การอนุมัติที่ให้ไว้แล้ว**ไม่นับ** (hash รุ่นใหม่) ⇒ ผู้อนุมัติต้องกดใหม่ทุกขั้น
- คีย์ API ที่ไม่มีผู้ออกและมีสิทธิ์ออก/อนุมัติฝั่งจ่าย: ออก/อนุมัติเอกสารซื้อ/ค่าใช้จ่าย/PO/ซื้อสินทรัพย์ไม่ได้แล้ว (403) — หน้าการเชื่อมต่อติดธง ให้เจ้าของออกคีย์ใหม่
- กฎเอกสารประจำที่ออกอัตโนมัติและยอดเกินวงเงินของผู้เปิดออกอัตโนมัติ: งวดถัดไปเป็นร่าง + แจ้งเตือน
- ApprovalRequest (entity AccountDocument) ที่ค้างของการออกค่าใช้จ่าย/ซื้อ/ซื้อสินทรัพย์ (ไม่มีวันมีผล) ยังค้างอยู่ — ไม่ได้ลบ
- เงินเดือนรอบที่เคยลงในสมุดที่เจ้าของยกเลิกการเชื่อมไปแล้ว (ก่อนแก้) — ไม่ได้ตรวจ/ย้อน

## ด่าน (HEAD 6b1b37d4c + ORACLE-EDIT ข้างบน · `/tmp/shark-acc-qc/audit1214/rv2/` gates.txt · batch-g1/mem/g2/g4.txt · logs/)
- db:generate rc=0 · typecheck ไม่ใช้แคช 0 error (18:32Z) · `next build --webpack` rc=0 (18:50Z) · ลบ .next/cache · 3216 restart = build นี้ (/login 200) · reseed rc=0 · seed-member rc=0
- rv2 62/62 (รวม H บน build ใหม่) · a2 67 · b2 30 · s2a 65 · s2b 39 · guard 218 · permissions 168 · security 330 · recurring 184 · approval-dims 28 · merge-glue 11 · t6a-screens 31 · t6b-ux 14 · period-assets 129 · goods-receipt 25 · inbox 128 · contacts 49 · home 92 · dashboard 175 · api-docs 17 · openapi 26 · keys 55 · api-t6a 32 · api-t6b 38 · read-master 38 · write-master 44 · read-docs 55
- ตกรอบแรกแล้วแก้ข้อสอบ (ORACLE-EDIT) รันซ้ำเขียว: expense-view 58/58 · write-docs 58/58 · inputvat 13/13
- รันเพิ่มเพราะอาจโดน SF5 (คีย์ไม่มีผู้ออก): warnings 61 · novat-mapping 36 · books-t4 39 · write-gl 37 · write-ops 29 · write-payments 32 · core 64 · taxpoint 12 · t7b 11 · mcp 27 · ai-fence 45 · t2c 11 — เขียวทั้งหมด
- สมาชิก: m2.6 23/25 (S1.1 S7.2) · m2.7 22/23 (S4.2) · m2.8 22/31 (S6.1 S7.1–S7.6) · m2.10 19/20 (S1.2) = baseline เดิมเท่านั้น
- fitness 57/57
- Playwright 412×915 (`pw/pw2.out` · `shots/`): SF8 ผู้ดูฝั่งจ่ายอย่างเดียวไม่มีการ์ดขาย/รายได้ (เจ้าของมี) · SF5 ธงคีย์ · MF4 หน้าขายรุ่นเดิม เลือกสมาชิก + บัตร ฿200 ⇒ จอชำระ "จ่ายด้วยบัตรของขวัญ −฿200 · ต้องเก็บเพิ่ม ฿2,300" · ไม่มีเลื่อนแนวนอน/pageerror (ไม่ได้กดยืนยันขายในเบราว์เซอร์ — การขายจริงตรวจใน rv2 MF4.2)
- ท้ายสุด: reseed สะอาด rc=0 (19:20Z) · ลบ .next/cache
- ไม่ได้รัน (ตามคำสั่ง): ชุดบัญชีเต็ม · ชุด POS/HR/SVC (ฐานอื่น — ดู "เปลี่ยนในเลนอื่น")
