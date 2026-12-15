# ตรวจช่องโหว่รอบ 2 — บัญชี V2 (อ่านอย่างเดียว · HEAD 62fc345a8 · 15 ธ.ค. 2569)

ส่วนที่รอบ 1 ไม่ได้อ่าน: e-Tax · WHT · สินทรัพย์ · เช็ค/เงินสดย่อย/FX · จุดลงบัญชีจากระบบอื่น · REST op ทุกตัว · เครื่องมือ AI · นำเข้า/ส่งออก · webhook
สถานะ: OPEN ทั้งหมด (รอสายแก้ "S2" — ทำต่อบน branch รอบ 2 หลังสายแก้รอบ 2 จบ)

## สูง
- **S2-H1** REST op สิทธิ์ 4 ตัวทำงานในนามเจ้าของร้าน → พนักงานที่มี `account.settings.manage` ยกสิทธิ์ตัวเองได้ผ่านคีย์ API · `api/ops/settings-write.ts:487-492` `ownerActorId()` ใช้ที่ `:561 :582 :603 :624` → `permissions-service.ts` → `staff/service.ts:555 updateStaffAccess` (ผ่านกฎข้อ 3 `:565` และ `checkNoEscalation :211` เพราะเป็น OWNER) · UI `permissions-actions.ts:28-131` ส่ง userId จริง · แก้: ทำในนาม `createdById` ของคีย์ / ผู้ยืนยันของ AI หรือปฏิเสธ 4 op นี้สำหรับผู้เรียกที่ไม่ใช่ session
- **S2-H2** "ยกเลิกเอกสาร" ทั่วไปยกเลิก 50 ทวิ (WHT_CERT) ได้ ข้ามตัวกันเดือนที่ยื่นแล้ว (`pndCertGuardInTx` `service.ts:4396` `wht-cert.ts:196`) และไม่ล้าง `whtCertDocId` (`service.ts:4398-4401`) → ภาษีหักหายจาก ภ.ง.ด.3/53 (`wht.ts:491,499`) ขณะ 2130 ยังค้าง · ออกใหม่ไม่ได้ (`wht.ts:345`) · ทางเข้า: `documents-write.ts:835-861` · AI `account_void_document` · `actions.ts:342-351` · `voidDocumentInTx service.ts:5105-5190` · แก้: ปฏิเสธ WHT_CERT ใน `voidDocumentInTx`/`voidExpenseDoc` ชี้ไปทางออกแทน/ยกเลิกการชำระ
- **S2-H3** บัตรของขวัญที่ใช้ผ่านกระเป๋าสมาชิกกลายเป็น "ส่วนลด" → ส่วนนั้นไม่มี VAT ขาย และลงรายได้ค่าบริการ · `member/wallet.ts:575-610` · `pos/service.ts:1189-1199` · `account/gl.ts:2615-2630` (Dr 2110 / Cr 4030 ไม่มี VAT) · ขายบัตร `gl.ts:2566-2584` · ทางจ่ายแบบ STORED_VALUE (P2.9) คิด VAT เต็มบิล → ขายเดียวกันภาษีต่างกันตามวิธีคีย์ · แก้: ให้บัตรของขวัญไปทางการชำระเท่านั้น หรือลง VAT + คีย์รายได้ที่ถูกตอนใช้ · **ต้องอ้าง skill shark-thai-law · กระทบเลน POS/สมาชิก**

## กลาง
1. AI tool ข้ามการซ่อนยอดหน้าหลักเมื่อเรียกด้วยคีย์ API: `ai/account-ops.ts:83-86 assistantActor` ให้ `ASSISTANT_READ_SCOPES` เต็มเมื่อ viewer null · `tools-account.ts:43` · `documents-read.ts:417` → ใช้ `membershipFromScopes(a.scopes)`
2. REST สร้าง/แก้เอกสารเก็บ `accountId`/`productId` ของสมุด/ร้านอื่นได้: `documents-write.ts:239-252 toServiceLines` (`:475 :482 :492 :533`) ไม่เรียก `assertEditorRefs` (UI `editor-actions.ts:156-161` · `service.ts:7044`) · ตอนออก `gl.ts:1033/1051/1069` ลงบัญชีนั้น · แม่แบบเอกสารประจำ `:1192` เหมือนกัน → เรียก `assertEditorRefs` ใน create/update ของ service
3. `documents.remind` ต้องการแค่ doc.view (`documents-write.ts:1072-1090`) แต่ส่งอีเมล + สร้างลิงก์ /r/ · UI ต้อง payment.record (`recurring-actions.ts:245`) · ไม่ติดป้าย SEND ในรั้ว AI
4. `documents.replace-tax-invoice` ต้องแค่ doc.issue (`documents-write.ts:1528`) · UI ต้อง issue + void (`actions.ts:192-193`)
5. `documents.approve` ผ่านคีย์ API ข้ามวงเงินอนุมัติรายคน (`documents-write.ts:710` ไม่ส่ง maxSatang · UI `expense-actions.ts:376-405`)
6. `reconcile.reopen` ต้องแค่ account.reconcile (`reconcile-write.ts:286-291`) · UI ต้อง period.reopen (`finance/reconcile/actions.ts:162`) · service ไม่ตรวจ
7. op ไฟล์จ่าย 4 ตัวต้องแค่ doc.view (`t6c.ts:100,150,189,210`) คืนเลขบัญชีธนาคารผู้ขาย · UI ต้อง payment.record (`payment-files/page.tsx:20`)
8. op webhook 6 ตัว (`webhooks.ts:71-199`) ใช้ account.settings.manage แต่จัดการ endpoint ทั้งร้าน (CRM/HR/แชท/สมาชิก · subscribe `hr.payroll.*`) → จำกัดตระกูล `account.*` หรือใช้ `webhook.endpoint.*`
9. UI จำหน่าย/ตัดจำหน่ายสินทรัพย์ต้องแค่ asset.manage (`assets/actions.ts:97-100`) · REST/ตารางสิทธิ์ต้อง asset.dispose/writeoff (`permissions-matrix.ts:132-137`)
10. UI เช็ค ฝาก/ผ่าน/เด้ง/ยกเลิก ตรวจแค่ cheque.manage (`cheque/actions.ts:64`) · REST แยก 4 คีย์ · `createChequeInTx` ที่มี documentId (`cheque.ts:470-545`) บันทึกรับ/จ่ายโดยไม่ต้อง payment.record ทั้ง UI และ REST
11. เบิกชดเชยเงินสดย่อยลงซ้ำได้: `finance-overview.ts:357-397` ตรวจก่อน → โอน (tx แยก id สุ่ม) → claim ทีหลัง → claim ก่อน + คีย์จาก paymentId ใน tx เดียว
12. ยกเลิกการตัดหนี้สูญไม่ดูรายการได้คืน (`service.ts:4330-4366` ไม่อ่าน `AccountBadDebtRecovery`)
13. ตีราคา FX ซ้ำลงผลต่างเต็มทุกครั้ง (`fx.ts` · กันซ้ำแค่ต่อวันที่)
14. งวดค่าเสื่อมไม่ normalize (`2026-1` vs `2026-01` · `assets/actions.ts:73`) + รับงวดอนาคต · `disposeAsset asset.ts:530-536` รวมค่าเสื่อมหลังวันจำหน่าย
15. ออก 50 ทวิพร้อมกันสำหรับการชำระเดียวได้ 2 ใบ (`wht.ts:333-389` ไม่มีล็อก/unique บางส่วนบน sourcePaymentId)
16. ทำเครื่องหมายยื่น ภ.ง.ด. ซ้ำทับ filedAt + ยอด (`wht.ts:983-1036`) ล้างผลต่างหลังยื่น · ภ.พ.30 ปฏิเสธกรณีนี้ (`pp30-filing.ts:32`)
17. ต้นทุนขายจากคลังลงสมุด ACCOUNT ตัวแรกของร้าน (`inventory/service.ts:541-548`) หลัง commit ใน `catch {}` ไม่ดูการเชื่อม ไม่ retry
18. HR payroll engine 1 (`hr/payroll.ts:1215,1273` · ค่าเริ่ม `payroll.ts:2401`) ลง `findFirst` ACCOUNT ไม่ดูลิงก์สมุด/สวิตช์ปิดการลง
19. บัตรของขวัญ: reversal ตอนคืนเงินหายหลังล้มครั้งเดียว (`giftcard/service.ts:999-1037` · return เร็วที่ `:993`) · หมดอายุ (`:1105-1124`) ตั้ง EXPIRED ก่อนลงบัญชีใน catch
20. ส่งออกสมุด ZIP ต้องแค่ report.view (`export/books/route.ts:12`) ได้สมุดรายวัน+เอกสาร+ไฟล์แนบทั้งหมด · ทุก GET บันทึกเหตุการณ์ EXPORTED ของการลบร้าน + สร้างใหม่ถึง 200MB ไม่มี rate limit · closing pack (`closing-pack/route.ts:12`) มีข้อมูล ภ.พ.30 โดยไม่ต้อง tax.view
21. (เป็นไปได้) `marketplace.ts parseSettlementCsv` ใช้ abs() → แถวคืนเงินกลายเป็นยอดขาย — ไม่มีไฟล์แพลตฟอร์มจริงให้เทียบ

## ต่ำ
- e-Tax: `canSend` ตรวจนอก tx ไม่อ่านสถานะซ้ำหลังล็อก (`etax-ts.ts:331-334,398-419`) · ที่อยู่ to อิสระ + `tsSenderEmail` รับโดเมนใดก็ได้ (`defs/account.ts:382` · `etax-transport.ts:139`)
- เปิดหน้าพิมพ์ด้วย GET = นับการพิมพ์ (`print/[docId]/page.tsx:44-47` · `print/batch/page.tsx:39`) กินสิทธิ์ "ต้นฉบับ"
- `settings/advanced/upload/route.ts` ไม่ตรวจ Origin · `print-assets.ts:22` เชื่อ MIME ที่ประกาศ · REST `print.images.update` (`t6a.ts:210`)
- ไม่มีทางหมุน/เพิกถอนลิงก์สาธารณะรายเอกสาร (`service.ts:5492,5521`)
- ไม่มี rate limit คีย์ API ที่ผิด (`src/lib/api/require.ts:120`)
- Beam webhook: ลายเซ็นไม่มี timestamp (`payment/beam.ts:96-105`) · `beam/webhook/route.ts:59-65` ตอบ 200 เมื่อ `handleAccountCharge` ล้ม → เงินไม่ถูกบันทึก
- `reverseFor`/`reverseEntry` ข้าม `assertNotLockedGl` (`gl.ts:1500-1508,1590`)
- จำหน่ายสินทรัพย์ไม่ล็อกแถว (`asset.ts:514-583`) · `reverseJournalEntry` commit การลบแถวค่าเสื่อมแม้ข้ามการกลับรายการ (`journal-v2.ts:659-664`)
- ตกไปใช้บัญชีธนาคารค่าเริ่มเงียบ ๆ เมื่อ id เป็นของสมุดอื่น (`asset.ts:541-548` · `cheque.ts:503`)
- race `cancelDeferral`/`recognizeDeferrals` · `voidImport` ไม่อยู่ใน tx · `deferrals.create` `bad-debt.allowance` ไม่มีคีย์กันซ้ำใน body
- คีย์ไม่ตรงกัน: `goods-receipts.issue` (REST doc.issue / UI doc.approve) · `audit.changes` (journal.view / report.view) · `documents.public-link` (doc.public_link / doc.issue) · คืน/ริบมัดจำ (doc.void / payment.void) · `documents.discount-funder` (`t5b.ts:233`) ไม่มีคู่ UI
- `books.retention` (`compliance.ts:96`) คืนทุกสมุดของร้าน · `contact-groups.add-members` ไม่ตรวจ contactIds เป็นของสมุด
- `contacts.get` `products.get/movements/opening-lots` ต้องแค่ doc.view (UI ต้อง contact.manage/product.manage)
- AI: batch tool สร้างข้อเสนอ op นอก scope ของคีย์ได้ (`tools-account.ts:138` — ตอนทำจริงยังต้องคนมีสิทธิ์) · วงเงินตอนยืนยันใช้ยอดที่เก็บตอนเสนอ (`account-ops.ts:1102`) · วงเงินผู้ช่วยต่อบทบาทแทนวงเงินของคน (`account-fence.ts:184`)

## ข้อเสนอสำหรับ 3 ข้อต่ำที่ค้างจากรอบ 1 (ส่งให้สายแก้รอบ 2 แล้วในใบสั่ง C9 — รายละเอียดเพิ่ม)
- S-L3: แก้ใน `sendDocToCustomer` (`doc-send.ts:291`) — to ที่ต่างจากอีเมลที่บันทึก = ad hoc ต้อง doc.issue · คีย์ API ห้าม ad hoc เว้นแต่มีธง · ถัง rate ใน `rate-limit.ts` (≈200/วัน/สมุด · 30/ชม./คน · 5/วัน/ผู้รับ · ad hoc 10/วัน) · สร้างลิงก์หลังผ่านการตรวจ · ใช้กติกาเดียวกับ e-Tax to/from และ `documents.remind`
- S-L5: `src/lib/core/client-ip.ts clientIp(h)` ลำดับ `x-vercel-forwarded-for` → `x-real-ip` → XFF (ค่าขวาสุดหลังข้าม `TRUSTED_PROXY_HOPS`) · ใช้ที่ `rate-limit.ts:100-108` `public-doc.ts:191-193` `dorm-portal.ts:129`
- S-L7: `t6b.ts:645 marketplace.post` `:666 marketplace.void` → `account.journal.adjust` · UI `t6b-actions.ts:214,229` · เปลี่ยน `bankFinanceId` ต้อง finance.manage (`t6b-actions.ts:~181` `t6b.ts:551`)

## การมองเห็นรายงาน (ข้อ 12) — สอดคล้องกับตารางสิทธิ์
report.view = "ดูงบการเงิน" เห็นเงินสดในงบโดยธรรมชาติ · ตัวที่แปลกคือการ์ดหน้าหลัก (`dashboard-home.ts:259` เงินสด = finance.manage) → เสนอ: กติกาการ์ด = `finance.manage || report.view` · เงินเดือน: ยอดรวมต่อรอบเห็นได้ด้วย journal.view/report.view โดยไม่ต้อง `hr.payroll.read` (ร้าน 1–2 คน = เห็นเงินเดือนรายคน) → ปิดบรรทัดอ้างอิง payroll สำหรับผู้ไม่มี `hr.payroll.read` หรือใส่หมายเหตุในตารางสิทธิ์

## ตรวจแล้วสะอาด
แยกร้าน/สมุดใน e-Tax สินทรัพย์ เช็ค FX deferral marketplace POS หอพัก บัตรของขวัญ · CSV กันสูตร · ไม่มี dangerouslySetInnerHTML · สิทธิ์ดาวน์โหลดไฟล์แนบ/e-Tax · zip-slip · webhook ขาออก (ลายเซ็น + ตรึง IP) · MCP ใช้ด่านเดียวกับ REST · AI เขียนผ่านข้อเสนอเสมอ · ไม่พบ open redirect · จำกัดนำเข้า 5MB/2000 แถว/20 ครั้งต่อชม. · รายงาน VAT ตาม cascade ยกเลิก

## ยังไม่ได้อ่าน
ตรรกะเงินของ `purchase-tax-report.ts` `input-vat.ts` `revenue-novat.ts` `pp30-return.ts` · การหัก CN/DN รายแถวในรายงานภาษีขาย · ปัดเศษ `wht-calc.ts` · `pnd1kAnnual` · เนื้อหา `etax-pdf.ts` · เช็คจ่ายรวม · `fxSettlement` · ค่าเผื่อหนี้สงสัยจะสูญ · สะพานเงิน CRM · `platform/cron.ts` · หอพัก billing/ย้ายออก · คืนมัดจำโรงแรม · HR engine 2 · POS tender ROOM_CHARGE/ON_ACCOUNT · outbox ที่ตาย · `maskToolOutput` `quoteSendGate` · `dbd-export.ts` `print-view.ts` `public-doc-pdf.tsx` · action ของ /pay /r · ตรวจชนิดไฟล์จริงใน `storage/service.ts` · `x-forwarded-host` ใน `publicOrigin()` · `smartMatch`
