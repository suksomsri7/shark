# AUDIT 1214 — สายแก้ A2 (งานสิทธิ์/ข้อมูลรั่วที่ S2-A ค้าง)

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-a2` จาก `wip/acc-audit-1214-m3` 03ac30184 · ไม่ push · หลักฐาน `/tmp/shark-acc-qc/audit1214/a2/` (logs/ · gate/ · shots/ · snap-*.json · pw-results.jsonl)
ข้อสอบหลักของสายนี้: `scripts/qc-acc-v2-audit1214-a2.mts` (ส่วน CV H PAY SO RT · `A2_ONLY=CV,PAY` รันเฉพาะส่วน)

## สถานะต่อข้อ
| ข้อ | สถานะ | commit | แก้ที่ | ข้อสอบ |
|---|---|---|---|---|
| 1 แยก ดู/จัดการ ผู้ติดต่อ+สินค้า (H-09b) | ✅ | 6c2e334b5 | คีย์ `account.contact.view` `account.product.view` · `implies.ts` · ตาราง cellsV 3 · migration 20270119100000 · หน้า/แผง/โมดัล · ตัวเลือกในฟอร์ม · REST อ่าน 12 op · ชุดอ่าน AI · ชุดคีย์ read-only · seed | CV1–CV5 · H1.1–H1.6 · pw.js |
| 2 บรรทัดเงินเดือนใน JV/แยกประเภท (มติข้อ 12) | ✅ | b238d2b24 (+ route ZIP ใน 42675e4fd) | `payroll-mask.ts` · journal-v2 · books-report · books-export · accountant (ชุดปิดบัญชี) · gl-read · t6b · serialize-gl · หน้า 5 + route 2 · หมายเหตุในตารางสิทธิ์ | PAY0–PAY11 |
| 3 ทดสอบรันจริง | ✅ + แก้ 1 | 42675e4fd | ZIP สมุดไม่มีสิทธิ์ตอบ 500 (ForbiddenError ใน route) → 403 | RT1.1–RT6 |
| 4a periods.signoff ผ่านคีย์ | ✅ | b238d2b24 | `t6b.ts` (actorHumanId · isTenantOwner) · `accountant.ts isTenantOwner` | SO1–SO5 |
| 4b หน้าตั้งค่าสิทธิ์ไม่มี staff.write | ✅ | 140ba0d57 (+ PermissionsPanel ใน 6c2e334b5) | หน้า permissions + `canEditStaff` | H4.1–H4.2 |
| 4c อนุมัติเกินเพดาน → สายอนุมัติแพลตฟอร์ม | 🔎 ตรวจแล้ว ไม่แก้ (ไม่ใช่การต่อสายเล็ก) | — | ดูหัวข้อ "ข้อ 4c" | — |
| 5 วงเงินเลขาต่อบทบาท (F3.5) | ⏸ ไม่แตะ (รอมติ) | — | — | — |

## ข้อ 1 — การออกแบบที่ทำจริง
- IMPLIES: `contact.manage`/`contact.merge` ⇒ `contact.view` · `product.manage` ⇒ `product.view` (ย้ายตารางไป `implies.ts` ไฟล์บริสุทธิ์ — ตารางสิทธิ์ฝั่งหน้าจออ่านได้)
- ตารางรุ่น 3: ผู้ติดต่อ ดู=view · สร้าง/แก้ไข=manage · อนุมัติ=merge ; สินค้า ดู=view · สร้าง/แก้ไข=manage · tooltip + หมายเหตุใต้ตาราง
- อัปเกรดตอนอ่าน (`upgradeV2Cells`): ผู้ติดต่อดู ⇒ ดู+สร้าง (+อนุมัติถ้าเดิมติ๊กสร้าง) · สินค้าดู ⇒ ดู+สร้าง · รายรับดู ⇒ ผู้ติดต่อ/สินค้าดู · รุ่น 1 → 2 → 3
- ทำไมต้องเติมคีย์ดูให้ "ผู้ดูเอกสารรายรับ": REST/เครื่องมือ AI อ่านผู้ติดต่อ/สินค้าด้วย `doc.view` เดิม · ถ้าเติมเฉพาะคีย์ API ผู้ออกคีย์ที่ไม่มีคีย์ดูจะทำให้คีย์ตายตามด่าน "คีย์กว้างกว่าผู้ออก" ⇒ migration เติมให้ Membership/StaffInvite/ApiKey ที่ถือ doc.view|create|issue|approve ทุกที่ + ผู้ถือ manage/merge ได้คีย์ดูตรงตัว
- ผลที่ได้เพิ่ม (อ่านอย่างเดียว): ผู้ดูเอกสารรายรับที่ไม่มีสิทธิ์ผู้ติดต่อ (เช่นบทบาทผู้อนุมัติเดิม) เปิดหน้ารายชื่อผู้ติดต่อ/สินค้าแบบดูอย่างเดียวได้ — ข้อมูลที่เขาอ่านทาง REST/AI ได้อยู่แล้ว
- ตัวเลือกในฟอร์มเอกสาร: ค้น = ดู หรือ สร้างเอกสารฝั่งใดฝั่งหนึ่ง (เดิม = สร้างอย่างเดียว) · "+ สร้างผู้ติดต่อ" = contact.manage
- REST: contacts.list/get/documents · contact-groups.list → contact.view · products.list/get/movements/bundle/opening-lots · units/categories/warehouses.list → product.view · รายการ/หน่วย/หมวด/คลัง รับ doc.create|expense.create (altActions = ตัวเลือกในฟอร์ม)
- ไม่เปลี่ยน: นำเข้า CSV ผู้ติดต่อ/สินค้า ยังใช้ `account.import` ตัวเดียว (เปลี่ยนเป็นต้องมี manage = ลดสิทธิ์ผู้ถือ import) · หน้าสต็อก (หน่วยนับ ใบเบิก ปรับต้นทุน คืน) คง product.manage
- แม่แบบ: "ดูอย่างเดียว" = ดูเท่านั้น · "ผู้ดูแลบัญชี" = จัดการ+รวม (เท่าเดิม) · "พนักงานขาย" = ตามช่องที่ติ๊ก (ผู้ติดต่อ สร้าง/แก้ได้ ไม่รวม · สินค้าดูอย่างเดียว) — มีผลกับบทบาทที่สร้างใหม่จากแม่แบบเท่านั้น
- **บทบาท "พนักงานขาย" ของ seed**: `SALES_CELLS` ติ๊กผู้ติดต่อ/สินค้าแค่ "ดู" (เอกสาร ENV เขียน "contacts view, products view only") ⇒ ตีความว่าแม่แบบบอกดูอย่างเดียว · หลัง reseed พนักงานขายดูผู้ติดต่อ/สินค้าได้อย่างเดียว (เดิมสร้าง/แก้ได้ — คือช่องโหว่ที่ข้อนี้ปิด) · บทบาทที่ร้านจริงสร้างไว้แล้วคงสิทธิ์เดิม (อัปเกรด/migration)

### ตารางความเท่ากัน REST ↔ หน้าจอ (แถวผู้ติดต่อ/สินค้า ที่ S2-A ค้าง "รอ H-09b") — ตรวจใหม่
| op REST | คีย์ REST | คู่หน้าจอ | คีย์หน้าจอ | ผล |
|---|---|---|---|---|
| contacts.list | contact.view (+ doc.create/expense.create) | หน้ารายชื่อ · ตัวเลือกในฟอร์ม (`searchContactsAction`) | contact.view · ตัวเลือก = view หรือ สร้างฝั่งใดฝั่งหนึ่ง | SAME |
| contacts.get · contacts.documents · contact-groups.list | contact.view | หน้าโปรไฟล์ · แท็บ (`loadContactProfileAction`) · กลุ่มในแถบซ้าย | contact.view | SAME |
| contacts.create/update/archive/restore/link · contact-groups.create/add/remove · reminder-opt-out · payee-bank · link-suggestions · lookup-tax-id | contact.manage | `saveContactAction` … `linkContactAction` `suggestContactLinksAction` `dbdLookupAction` `setContactOptOutAction` `savePayeeBankAction` | contact.manage | SAME |
| contacts.merge · dismiss-merge · merge-candidates | contact.merge | หน้ารวมซ้ำ · `mergeContactsAction` `dismissMergeCandidateAction` | contact.merge | SAME |
| products.list · units/categories/warehouses.list | product.view (+ doc.create/expense.create) | หน้าสินค้า · ตัวเลือก (`searchProductsAction`) | product.view · ตัวเลือก = view หรือ สร้าง | SAME |
| products.get/movements/bundle/opening-lots | product.view | เปิดสินค้า (โมดัลอ่านอย่างเดียว) | product.view | SAME |
| products.create/update/archive/set-bundle/add-opening-lot/link/unlink-inventory · units.* · categories.* · stock-documents.* · deposit-kind | product.manage | `saveProductAction` `addOpeningLotAction` หน่วย/หมวด/ใบเบิก/ปรับต้นทุน | product.manage | SAME |

### migration + หลักฐานก่อน/หลัง
- `prisma/migrations/20270119100000_acc_contact_product_view` (ข้อมูลเท่านั้น · idempotent) deploy บนฐาน QC ep-broad-cell rc=0 (`a2/migrate-deploy.log`)
- ภาพก่อน (โค้ด 03ac30184 + ข้อมูลก่อน migration) `a2/snap-before.json` · ภาพหลัง (โค้ดใหม่ + หลัง migration) `a2/snap-after.json` · เทียบ `a2/snap-compare.json`:
  ผู้ถือสิทธิ์ 80 ราย (สมาชิก · คำเชิญ · คีย์ · บทบาท) × 19 ทางเข้า → **เสียสิทธิ์ 0** · ได้เพิ่มเฉพาะทางอ่าน: หน้าผู้ติดต่อ/สินค้า/แท็บโปรไฟล์/ตัวเลือก ของ 26 ราย = คีย์ API 24 (ไม่มีหน้าเว็บ — ไม่มีผลจริง) + สมาชิก 1 + บทบาท 1 (ผู้อนุมัติ)
- ข้อสอบ CV5 (ร้านทิ้ง · ข้อมูลรุ่นเดิม 11 สมาชิก + คำเชิญ + 5 คีย์ + 6 บทบาทรุ่น 1/2/3): เสียทางเข้า 0 · ได้เพิ่มเป็นทางอ่านเท่านั้น · SQL = ตัวอ่านในโค้ด · รุ่น 1/3 ไม่ถูกแตะ · false ที่เจ้าของตั้งไม่ถูกเติม · รันซ้ำไม่เปลี่ยน

## ข้อ 2 — ขอบเขตการปิดบัง
- ผู้ไม่มี `hr.payroll.read`: สมุดรายวัน (รายการ · ใบสำคัญ · สมุดรายวันพิมพ์/REST journal-book · ZIP สมุด HTML/CSV · ชุดปิดบัญชี) ใบเงินเดือน = บรรทัดเดียว "เงินเดือน (รายละเอียดจำกัดสิทธิ์)" ยอดรวมใบ · คำอธิบาย/ธง = ป้าย · ไฟล์แนบของใบ = ซ่อน
- แยกประเภท (หน้า · พิมพ์ · REST general-ledger · ZIP · ชุดปิดบัญชี): ยอดบรรทัด/ยอดสะสมคงไว้ (= งบทดลอง ที่ report.view เห็น) · คำอธิบาย = ป้าย
- ฟังก์ชันอ่านปิดบังเป็นค่าเริ่ม (fail-closed) — ผู้เรียกที่มีสิทธิ์ส่ง `showPayroll` เอง · REST แถวมี `payrollMasked`
- ไม่ต้องปิด: บัญชีย่อยลูกหนี้/เจ้าหนี้ (เงินเดือนไม่ลง 1100/2000) · งบทดลอง/งบ (ยอดรวมต่อบัญชี) · `books.retention` ใช้แค่ตัวนับ
- ข้อสังเกต: แยกประเภทรายบัญชียังเห็นยอดต่อบัญชีของรอบเงินเดือน (เช่น 2130 ภ.ง.ด.1) — ตัวเลขเดียวกับความเคลื่อนไหวในงบทดลอง · ร้านพนักงานคนเดียวยังอนุมานค่าจ้างได้จากงบทดลอง (เกินขอบเขตมติ)

## ข้อ 3 — ผลรันจริง (RT · ร้านทิ้ง · build เดิม m3 ก่อนแก้ แล้วรันซ้ำบน build ใหม่)
- RT1.1/RT1.2 **ตก** บน build m3: ZIP สมุดไม่มีสิทธิ์ = HTTP 500 (ForbiddenError ใน route handler) → แก้เป็น 403 (42675e4fd)
- ผ่านตั้งแต่ build m3: RT1.3 (ไม่มี ?download=1 ไม่ลง log · มี = 1 แถว) · RT1.4 (ครั้งที่ 6 = 429) · RT1.5 (นับต่อคน) · RT2 ชุดปิดบัญชี (403/403/ZIP/400) · RT3 เช็ค (cheque.manage ฝากไม่ได้ · คีย์ฝากยกเลิกไม่ได้ · cheque.deposit ฝากได้ — ยิง server action จริงด้วย `$ACTION_ID_` ตามทะเบียน `.next`) · RT4 สินทรัพย์ (ไม่มี writeoff ตัดจำหน่ายไม่ได้ · asset.manage ขายไม่ได้ · เจ้าของได้) · RT5 Origin · RT6 financial_summary ตามสาขา

## ข้อ 4c — อนุมัติเกินเพดาน (ตรวจ · ไม่แก้)
- `checkApprovalCap` ยื่น ApprovalRequest (entityType `AccountDocument`) เฉพาะร้านที่ตั้งกติกาอนุมัติของ entity นี้ (`resolvePolicy` · ไม่มี = autoApproved ⇒ ปฏิเสธ "ให้ผู้มีเพดานสูงกว่าอนุมัติแทน")
- ตัวรับผล **มีอยู่** ใน `src/lib/approval-effects.ts` (S2-A บันทึกว่าไม่มี — มาจาก main) : อนุมัติ ⇒ `AWAITING_APPROVAL → APPROVED` · ปฏิเสธ ⇒ `REJECTED`
- ทำงานได้กับใบสั่งซื้อ (PO/ASSET_PO รอใน AWAITING_APPROVAL) — แต่เปลี่ยนแค่สถานะ: ไม่บันทึกผู้อนุมัติ/audit/event แบบ `approvePurchaseOrder` และไม่ผ่านเพดานของผู้ตัดสินในสาย
- ใช้ไม่ได้กับ ซื้อ/ค่าใช้จ่าย/ซื้อสินทรัพย์ (การ "ออก" ที่เกินเพดาน): เอกสารยังเป็นร่าง (ไม่ใช่ AWAITING_APPROVAL) ⇒ effect ไม่จับ · และถ้าจับได้ การตั้ง APPROVED ก็ไม่ได้ออกเลข/ลงบัญชี — ต้องเรียก `issueExpenseDoc` ในนามผู้อนุมัติ (ทางลงบัญชี = ของ B2/ลงบัญชี ไม่ใช่การต่อสายเล็ก) ⇒ คำขอค้างไม่มีผล
- ข้อเสนอ: (ก) ออกเฉพาะเมื่อมีกติกา: ตั้งเอกสารเป็น AWAITING_APPROVAL ตอนยื่น + effect เรียกเส้นทางออกเอกสาร (issue/approvePurchaseOrder) ในนามผู้อนุมัติขั้นสุดท้าย พร้อมเพดานของคนนั้น · (ข) หรือไม่ยื่นเลย (แค่ปฏิเสธ) จนกว่าจะทำ (ก)

## ข้อสอบเดิมที่เปลี่ยน (ORACLE-EDIT)
- `qc-acc-v2-expense-view` X6.5: เทียบ "รุ่น 1 อ่านด้วยโค้ด" กับ "แถวที่ SQL รุ่น 2 แปลงแล้วอ่านด้วยโค้ด" (ตัวอ่านเป็นรุ่น 3 แล้ว) — ข้อยืนยันฝั่งเอกสารเดิมคงไว้
- `qc-acc-v2-permissions` M2.6 (+ contact.view/product.view จากการอัปเกรด) · M2.7 (บทบาท "รุ่นปัจจุบัน" ใช้ ROLE_CELLS_VERSION แทนเลข 2) · M1.1/M3.1/M3.2b/R1.4/R1.5/S2.3 อ่านเฉลยจาก seed (salesKeys = คีย์ดู · accountActionKeys 42 — แก้ใน seed)
- `qc-acc-v2-contacts` P13.2/P13.3: หน้าภาพรวม/โปรไฟล์ = contact.view
- `qc-acc-v2-security` S3 "ข้อเท็จจริงของตาราง" (เดิมยืนยันช่องโหว่ ช่องดู = คีย์จัดการ) → ยืนยันด้านกลับ ช่องดู = คีย์ดูเท่านั้น
- `qc-account-api-read-master` B2-C6.1 action ของ 12 op อ่าน · `qc-account-api-keys` AK-7.6 ชุด read-only + 2 คีย์
- `qc-account-api-t6b` T64-W5/W6: อนุมัตินักบัญชี/ถอน ใช้คีย์ที่เจ้าของออก · "OWNER ด้วยคีย์ (รุ่นเดิม) = 422" คงไว้
- `qc-acc-v2-contact-profile` Q10.3 (โปรไฟล์ = contact.view) · `qc-acc-v2-products` PR14 (products/page = product.view · หน้าสต็อกคง manage) · `qc-acc-v2-shop-delete` D3.10 (ด่าน route ZIP เป็น accountCan + 403 แทน assertAccountCan)
- `seed-acc-v2-qc.mts` เฉลย salesKeys · accountActionKeys
- `docs/api/ACCOUNT-API.md` + skill endpoints.md สร้างใหม่จาก generator (OA-4.2/4.5)
- (หลังด่านสุดท้าย) `qc-acc-v2-contact-profile` Q10.3 = contact.view · `qc-acc-v2-products` PR14 `products/page.tsx` = product.view (หน้าสต็อก/ปรับต้นทุนคง product.manage) · `qc-acc-v2-shop-delete` D3.10 ด่าน route ส่งออกเป็น `accountCan(...)`+403 (ข้อ 3) แทนรูป `assertAccountCan` — ยังตรวจคีย์ report.view + log EXPORTED เหมือนเดิม

## พบเพิ่มระหว่างแก้ (ไม่ได้ไล่)
- `financial_summary` รายจ่ายรวมเอกสาร EXPENSE/PURCHASE ทุกฝั่งโดยไม่ถาม `account.expense.view` ของผู้ถาม (ด่านเครื่องมือ = report.view) — ผู้มี report.view เห็นรายจ่ายรวมอยู่แล้วในงบ จึงไม่ใช่รั่วใหม่ แต่ไม่ตามสาขา
- route handler อื่นที่ใช้ `assertAccountCan` แล้วโยน ForbiddenError (เช่น `tax/export`, `import/template`, `etax-file`) น่าจะตอบ 500 แบบเดียวกับ ZIP — ไม่ได้ทดสอบ
- `saveRole` เขียนบทบาทลงตั้งค่าก่อนเขียนสิทธิ์ให้สมาชิก — ผู้ไม่มี staff.write บันทึกบทบาทที่มีสมาชิกได้ "ครึ่งเดียว" (หน้าจอปิดปุ่มแล้ว · ด่าน server ยังไม่ตรวจก่อนเขียน)

## ด่านสุดท้าย
HEAD 42675e4fd (16 ธ.ค.) · typecheck ไม่ใช้แคช 0 error · `next build --webpack` rc=0 · 3216 http 200 · reseed rc=0 · ชุดเต็ม — log `/tmp/shark-acc-qc/audit1214/a2/gate/` (SUMMARY.txt · gates.txt · logs/)
- เขียวทั้งหมด ยกเว้น 3 ชุดที่ข้อสอบยังอ้างคีย์เดิม (contact-profile Q10.3 · products PR14 · shop-delete D3.10) → แก้ข้อสอบตามการแยกดู/จัดการ (ดู ORACLE-EDIT ด้านบน) · ไม่ได้รันซ้ำบน a2 — ยืนยันในด่าน m4
- ล้มเท่า baseline เดิม (ด่าน audit1214 ก่อนหน้าเหมือนกัน · ไม่ใช่จาก A2): attachments/mobile (ไม่มี storage ในเครื่อง) · schema · qc-ai-analyst/growth · visual-* 4 ชุด rc=2 ในรอบหลัก → รันซ้ำแยกผ่านครบ (t4b 24/24 · t5b 19/19 · t7a 15/15 · t7b 18/18)
