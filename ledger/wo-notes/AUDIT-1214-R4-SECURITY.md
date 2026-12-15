# ตรวจรอบ 4 (รอบปิดความครอบคลุม) — บัญชี V2 (อ่านอย่างเดียว · HEAD 82ce4288b · 15 ธ.ค. 2569)

ไม่พบระดับสูง · กลาง 7 · ต่ำ 11 · สถานะ OPEN (เข้าสายแก้ "S2" พร้อม R2/R3) · path ใต้ `src/lib/modules/account/` เว้นแต่ระบุ

## กลาง
- **S4-M1** การอนุมัติผูกแค่ ruleId + ยอด (`approval-chain.ts:80`) · ไม่มีโค้ดล้าง `AccountDocApproval` เมื่อแก้ร่าง → อนุมัติแล้วเปลี่ยนผู้ขาย/บรรทัด/บัญชีโดยคงยอด แล้วออกได้ (`service.ts:2628` `expense.ts:1109`) · หรือแก้ยอดไป B แล้วกลับ A → เก็บ hash เนื้อหากับแถวอนุมัติ หรือล้างสายเมื่อแก้ร่าง
- **S4-M2** กติกาห้ามอนุมัติของตัวเองไม่ทำงานกับเอกสารที่สร้างผ่าน REST/AI: `api/ops/documents-write.ts:451,464` ตั้ง `createdById: null` เสมอ (`approval-chain.ts:124-136,160,167` · `approval-cap.ts:73`) → บันทึกคนจริงเบื้องหลัง (actorRefId / ผู้ยืนยันข้อเสนอ AI)
- **S4-M3** วงเงินอนุมัติรายคนบังคับเฉพาะตอนอนุมัติ PO (`expense-actions.ts:376-406`) · `approval-cap.ts:23-29` ประกาศครอบ PURCHASE/EXPENSE/ASSET_PURCHASE แต่ `isCappedDocType` ไม่ถูกใช้ · การออกรายจ่าย (`expense-actions.ts:171` + REST) ไม่ดูวงเงิน · ขั้นสุดท้ายของสายอนุมัติเรียก `approvePurchaseOrder` ไม่ส่ง maxSatang (`approval-chain.ts:204`) → ใช้ `checkApprovalCap` ตอนออกชนิดที่มีวงเงิน + ใน `decideApproval`
- **S4-M4** เปลี่ยนรหัส/ประเภทบัญชีเขียนงวดที่ปิด/ยื่นแล้วใหม่เงียบ ๆ: `coa.ts:719-750 updateLedgerV2` กันเฉพาะบัญชีระบบ · ทางเข้า `api/ops/gl-write.ts:419-451` + `app/.../accounts/actions.ts:34` (chart.manage) · `reports.ts:247-249` ใช้รหัส/ประเภทปัจจุบัน → ปฏิเสธเมื่อบัญชีมีรายการ (เหมือน `setLedgerActive`)
- **S4-M5** บิลร้านที่ลงห้องพักโรงแรม: ใบกำกับอย่างย่อของร้านยัง ISSUED แต่ VAT ขายถูกกลับด้วย JV (ไม่มีใบลดหนี้) และบิลเช็กเอาต์ออกใบกำกับอย่างย่ออีกใบ: `hotel/room-charge.ts:132` → `hotel/checkout.ts:154,405` → `:621-631` → `account/index.ts:2547,2599,2626` · กฎ `common-vat-invoice.md` §7 §16 (ออกสองใบ: ไม่พบกฎในคลัง) → ไม่ออกใบกำกับอย่างย่อสำหรับ ROOM_CHARGE หรือยกเลิก/ลดหนี้ในขั้นกลับรายการ · **เลนโรงแรม/POS**
- **S4-M6** (เป็นไปได้) room charge ข้ามสมุดบัญชี: `hotel/room-charge.ts:110-113` จับคู่ HOTEL unit ใดก็ได้ในร้าน → ปฏิเสธเมื่อสมุดต่างกัน
- **S4-M7** ภ.ง.ด.1/1ก จอ HR กับจอบัญชีให้ยอดต่างกันในเดือนเดียว (ขยาย R3 กลาง 4): บัญชี `wht.ts:484-514,636-653` อ่านเฉพาะ WHT_CERT/การจ่าย (payroll ลงแค่ JV `hr/payroll.ts:3574`) · `markFiled :982-1031` บันทึกยอดที่ไม่มีเงินเดือน · HR `hr/filings/service.ts:250-258` ไม่รวม 40(1) ที่จ่ายผ่านเอกสารรายจ่าย + จัดกลุ่มตาม `run.payDate` ที่วางแผน และนับรอบ APPROVED ที่ยังไม่จ่าย (วันจ่ายจริง `payroll.ts:3555-3574`) · `common-withholding-tax.md` §8 §15 → แหล่งเดียวรวมกัน จัดกลุ่มตามวันจ่ายจริง

## ต่ำ
1. ไฟล์จ่ายแบบ FIXED ไม่ปฏิเสธขึ้นบรรทัดใหม่: `payment-file-shared.ts:184-200` · `payment-file.ts:58-59` → ปฏิเสธอักขระควบคุมทุกรูปแบบ + ตอนบันทึก
2. ตัดสินการอนุมัติ: UI ต้องแค่ doc.view (`t6-actions.ts:135-139`) · REST ต้อง doc.approve (`api/ops/t6a.ts:291`)
3. REST `journal.create` ยึดไฟล์แนบของ JV อื่นได้ (`journal-v2.ts:557-562`)
4. REST JV ไม่ส่ง submitKey (`gl-write.ts:245-258`) → ซ้ำได้หลัง TTL 24 ชม.
5. `doc-type-accounts.set` REST ต้อง mapping.manage (`gl-write.ts:513`) · UI ต้อง settings.manage (`settings-actions.ts:295`)
6. เอกสารสต็อกผ่าน REST ไม่บันทึกผู้สร้าง/ผู้อนุมัติ (`products-write.ts:~690,718`) → `audit-checks/checks.ts:414` ติดธงตลอด
7. กล่องเอกสารเข้า "สร้างรายจ่าย" กดซ้ำได้สองร่าง (`inbox.ts:179,243`)
8. เงินปันผลพิมพ์ลงแถวดอกเบี้ยของ 50 ทวิ: `api/wht-income.ts:17` DIVIDEND→M40_4 → `wht-forms.ts:96,112` (ควรแถว 4(ข) · §7)
9. `lockBeforeDate` ล้างได้ด้วย settings.manage (`policy-actions.ts:142`) ขณะเปิดงวดต้อง period.reopen
10. อัตราแลกแต้มของระบบแต้มตัวแรกใช้ตีค่าทุกระบบ (`deposits-points.ts:94`)
11. โรงแรม `checkout.ts:360,387,517` allowLegacyCash ไม่มี POS = เงินสดปิดโดยไม่มีบิล/รายการบัญชี · `pos/receipt-tax-request.ts:104-111` รับคำขอหลังออกใบกำกับแล้ว/คืนเงินบางส่วน · `public-doc.ts:70,84` ใช้ค่าผู้ขายปัจจุบันแทน sellerSnapshot · `cash-book.ts:120` หน้าที่รายงานเงินสด ฉ.161 แสดงเฉพาะ INDIVIDUAL ขณะ `jv-rules.ts` ใช้กับ ORDINARY_PARTNERSHIP ด้วย ([U] ใน `domain-accounting-books.md`)

## ตรวจแล้วสะอาด
ทุก action ผ่าน `loadAccountSystem` + `assertAccountCan` · id ผ่าน `tenantDb` · ไม่มี export "use server" ที่รับ tenant โดยไม่ตรวจสิทธิ์ (17 ไฟล์ + 7 actions.ts ระดับหน้า) · นำเข้าสร้างแค่ร่าง idempotent ต่อ hash · inbox AI เก็บแค่ผลสกัด ต้องคนยืนยัน · mcp-pending อ่านอย่างเดียว · ด่านรับทราบกฎหมายบันทึกใน tx เดียว · เกณฑ์ VAT 1.8 ล้าน · เพดานรับรอง/บริจาค · อากรแสตมป์ · ภ.พ.30 · มัดจำหอ 6 เท่า · ขายโดยถือเสมือน · ส่งออกสมุดไม่มี SSRF · ทุก write ใช้ `withIdempotency`

## ยังไม่ได้อ่านหลังรอบนี้ (ประมาณ — ไล่จากชื่อไฟล์)
- api/ops: contacts-read, contacts-write, files-write, finance-read, payments-write, settings-read (R2 ระบุว่าอ่าน REST op ทุกตัวแล้ว)
- ไฟล์เล็กบนเส้นทางเงิน/สิทธิ์: doc-settings (เลขที่), print-log, events, deposit-outcome(-db), branches, dimensions, recurring-shared, import-shared, sales-tax-shared, input-vat-shared, wht-panel, wht-context, tax-calendar, receipt-duty, audit-trail, coa-v2, contacts-list, unique-conflict · contact-profile · legal-lookup
- นอกโมดูล: `r/[token]/page.tsx` `actions.ts` · `pos/receipt-issue.ts` · hr/filings rd/sso/cert/cert-pdf/build · hotel/folio
- ไฟล์ UI: DocEditorPage, ExpenseEditor, GoodsReturnEditor, *-ui.tsx, list-*, settings-nav
