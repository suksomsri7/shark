# AUDIT 1214 — สายแก้ S2-A (สิทธิ์ · ความเท่ากันของทางเข้า UI/REST/AI · การอนุมัติ · ข้อมูลรั่ว)

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-s2a` จาก `wip/acc-audit-1214-m2` 68695dd22 · ไม่ push · หลักฐาน `/tmp/shark-acc-qc/audit1214/s2a/` (logs/)
คู่ขนาน: S2-B (`shark-acc-l2` · `wip/acc-audit-1214-s2b`) — ไฟล์ของ S2-B ที่สายนี้แตะอยู่ในหัวข้อ "บรรทัดในไฟล์ของ S2-B"
ข้อสอบหลักของสายนี้: `scripts/qc-acc-v2-audit1214-s2a.mts` (ส่วน H1 H2 M1 M2 A A4 L1 P L S · `S2A_ONLY=H1,M1` รันเฉพาะส่วน)
ก่อนแก้ (โค้ดเดิม ข้อสอบใหม่): `logs/qc-acc-v2-audit1214-s2a.prefix.log` = ผ่าน 13 ตก 22 (ทุกข้อที่ตกคือช่องโหว่ที่ข้อนั้นจับ)

## สถานะต่อข้อ (commit ดูท้ายไฟล์ · "ตรวจด้วยการรัน" = มีข้อสอบรันผ่านหลังแก้)
| ข้อ | สถานะ | แก้ที่ | ข้อสอบ |
|---|---|---|---|
| S2-H1 op สิทธิ์ทำในนามเจ้าของ | ✅ | `api/actor.ts` (`createdById` + `actorHumanId`) · `account/api/actor.ts` · `ops/settings-write.ts` (`permissionActorId` + `assertKeyHoldsGrants`) | H1.1–H1.6 (ก่อนแก้ตก 4) |
| S2-H1 ทาง AI/MCP | ✅ ตรวจแล้ว: 4 op ไม่มี `tool` (AI เรียกไม่ได้) · MCP ใช้ด่าน REST เดียวกัน · op อื่นที่แทนตัวคน: `periods.signoff` ใช้ keyId เป็น userId (ไม่ได้ยกระดับ — บันทึกไว้ข้างล่าง) | — | — |
| S2-H2 ยกเลิก 50 ทวิ ทางทั่วไป | ✅ ปฏิเสธใน `voidDocumentInTx` + `voidExpenseDoc` (ข้อความชี้ "ออกใบแทน"/"ยกเลิกการจ่าย") · ทางที่ถูก (`replaceWhtCert` ย้ายลิงก์ + ด่านเดือนยื่น · `unwindPaymentInTx` ล้างลิงก์ + ด่าน) เปิดได้จาก UI/REST/AI เดิม | `service.ts` · `expense.ts` | H2.1–H2.4 |
| R2 กลาง 1 AI ด้วยคีย์ได้ชุดอ่านเต็ม | ✅ viewer = scope ของคีย์ | `ai/tools-account.ts` | M1.1–M1.2 |
| R2 กลาง 2 อ้างอิงข้ามสมุด | ✅ `assertDocRefs` ใน createDocument/updateDocument/createExpenseDoc/updateExpenseDoc/create+updateRecurringRule | `service.ts` · `expense.ts` | M2.1–M2.5 |
| R2 กลาง 3 remind | ✅ REST `payment.record` + AI fence `SEND` | `ops/documents-write.ts` · `ai/account-fence.ts` | P3 |
| R2 กลาง 4 replace-tax-invoice | ✅ + doc.void | `ops/documents-write.ts` | P4 |
| R2 กลาง 5 approve ข้ามวงเงิน | ✅ เพดานของผู้ออกคีย์/ผู้ยืนยัน | `ops/documents-write.ts` · `approval-cap.ts` | A3.3 |
| R2 กลาง 6 reconcile.reopen | ✅ REST `period.reopen` (service ไม่รู้ตัวผู้เรียก — ด่านอยู่ที่ op/หน้าจอ) | `ops/reconcile-write.ts` | P6 |
| R2 กลาง 7 payment-files | ✅ `payment.record` + `expense.view` | `ops/t6c.ts` | P7 |
| R2 กลาง 8 webhook ทั้งร้าน | ✅ REST บัญชีจัดการได้เฉพาะปลายทางที่รับ `account.*` ล้วน (สร้าง/แก้/ลบ/ทดสอบ/ประวัติ · รายการซ่อนของระบบอื่น) | `ops/webhooks.ts` | P8.1–P8.2 |
| R2 กลาง 9 UI จำหน่ายสินทรัพย์ | ✅ asset.dispose (+writeoff) | `assets/actions.ts` | S9 (โครงสร้าง) |
| R2 กลาง 10 เช็ค | ✅ UI คีย์เฉพาะขั้น · ผูกเอกสาร = payment.record ทั้ง UI/REST · REST ตรวจฝั่งเอกสาร | `cheque/actions.ts` · `ops/finance-write.ts` | P10 · S10 |
| R2 กลาง 20 ZIP สมุด/ชุดปิดบัญชี | ✅ journal+doc+expense view (+document.manage เมื่อมีไฟล์แนบ) · 5 ครั้ง/ชม. · log EXPORTED เฉพาะ `?download=1` (ลิงก์หน้าความเป็นส่วนตัวใส่แล้ว) · closing pack ต้อง tax.view ทั้งหน้าจอ/REST | `export/books/route.ts` · `closing-pack/route.ts` · `ops/t6b.ts` · `settings/privacy/page.tsx` | S20 S20b (โครงสร้าง) |
| R3 กลาง 8 acceptProposal | ✅ DOCUMENT = payment.record + ดูฝั่งเอกสาร · TRANSFER = finance.manage (ส่ง `can` เข้า service) | `bank-match.ts` (S2-B) · `ops/t6b.ts` · `finance/reconcile/actions.ts` | R3-8 R3-8b |
| R3 กลาง 14 PII | ✅ รายการเดียว `ai/pii-keys.ts` ใช้ทั้ง `maskToolOutput` และเลขา | `ai/tools.ts` · `ai/secretary/actions.ts` | R3-14a R3-14b |
| R3 กลาง 15 financial_summary | ✅ สาขาตามผู้ถาม · ไม่นับร่าง | `ai/tools.ts` | R3-15 (ร่าง) · สาขา = อ่านโค้ด |
| S4-M1 อนุมัติไม่ผูกเนื้อหา | ✅ `contentHash` (migration `20270118100000`) — แถว APPROVE ที่ hash ไม่ตรงไม่นับ · แถวเดิม null = นับตามกติกาเดิม | `approval-chain.ts` · schema | A1.1–A1.4 |
| S4-M2 ผู้สร้างจาก REST/AI | ✅ `createdById = actorHumanId` (เอกสาร · กลุ่ม · ใบแทนใบกำกับ · โอน · 50 ทวิ · มัดจำ · สต็อก+ผู้อนุมัติ) | ops ×5 | A2.1–A2.2 |
| S4-M3 เพดานรายคน | ✅ `checkPersonCapForDoc` ที่ ออกเอกสารชนิดมีเพดาน (หน้าจอ ×2 · REST/AI) · อนุมัติ PO REST · ขั้นสุดท้ายของสาย | `approval-cap.ts` · `expense-actions.ts` · `editor-actions.ts` · `approval-chain.ts` · `ops/documents-write.ts` | A3.1–A3.4 |
| S4-M4 เปลี่ยนรหัส/หมวดบัญชีที่มีรายการ | ✅ `updateLedgerV2` + `updateLedger` เดิม | `coa.ts` | A4.1–A4.4 |
| ตารางความเท่ากัน | ✅ ดูหัวข้อถัดไป | หลายไฟล์ | P* S* |
| R2 ต่ำ: คีย์ผิด rate limit | ✅ 30/นาที/IP (IP ไม่รู้ = ไม่นับ) | `api/require.ts` | L-RL |
| R2 ต่ำ: เพิกถอนลิงก์สาธารณะ | ✅ service + REST `documents.public-link.revoke` + เมนูส่ง "เพิกถอนลิงก์" | `service.ts` · `actions.ts` · `SendMenu.tsx` · `ops/documents-write.ts` | L-PL |
| R2 ต่ำ: books.retention | ✅ เฉพาะเล่มของคีย์ | `ops/compliance.ts` | — (อ่านโค้ด) |
| R2 ต่ำ: add-members | ✅ กลุ่ม/ผู้ติดต่อต้องเป็นของสมุด | `contacts-list.ts` | L-GRP |
| R2 ต่ำ: batch นอก scope · วงเงินตอนยืนยัน | ✅ (batch ผ่าน viewer = scope คีย์ · ยอดตอนยืนยัน = max(ตอนเสนอ, ตอนนี้)) | `tools-account.ts` · `account-ops.ts` | M1 (viewer) |
| R2 ต่ำ: วงเงินบทบาทแทนเพดานของคน | ⏸ ไม่แก้ — ขัดมติ T7.6 ที่ `qc-account-api-ai-fence` F3.5 ยืนยัน ("วงเงินของร้านชนะเพดานอนุมัติ") · ลองแก้แล้ว F3.5/F4 ตก ⇒ ถอยกลับ · รอผู้คุมตัดสิน | — | L1.2 (คงพฤติกรรม) |
| R2 ต่ำ: upload Origin + MIME | ✅ | `upload/route.ts` · `print-assets.ts` | L-MIME · S-ORIGIN |
| R2 ต่ำ: print.images.update | ✅ ทางเดียวของ API ที่ตั้งรูป (ไฟล์ตรวจไบต์ ไม่รับ URL) · ผู้ตั้ง = คนจริง · คอมเมนต์ settings-write ตรงกัน | `ops/t6a.ts` · `ops/settings-write.ts` | L-MIME |
| R4 ต่ำ 2 ตัดสินอนุมัติ UI | ✅ doc.approve (ตามฝั่ง) | `t6-actions.ts` | S-R4L2 |
| R4 ต่ำ 3 JV ยึดไฟล์แนบ | ✅ เฉพาะไฟล์ของสมุดที่ยังไม่ผูก | `journal-v2.ts` (S2-B? ไม่อยู่ในรายการ — ไฟล์ร่วม) | L-JVATT |
| R4 ต่ำ 5 doc-type-accounts | ✅ UI = mapping.manage (เท่า REST) | `settings-actions.ts` | — |
| R4 ต่ำ 6 สต็อกผ่าน REST | ✅ ผู้สร้าง/ผู้อนุมัติ = คนจริง | `ops/products-write.ts` | — |
| R4 ต่ำ 9 lockBeforeDate | ✅ ถอย/ล้าง = period.reopen (UI + REST) | `policy-actions.ts` · `ops/settings-write.ts` | L-LOCK |
| ของค้างรอบ 2: op ทั่วไปของคนฝั่งจ่ายล้วน | ✅ `altActions` ในแกน (`api/op.ts` · `require.ts` · `run.ts`) + side-guard (ฝั่งรายรับ = 404) + AI/MCP | `api/*` · `side-guard.ts` · `account-ops.ts` | P12 |
| ของค้างรอบ 2: ฟอร์มกฎเอกสารประจำ | ✅ `requireAccountPageAnySide(id, "create")` · ทะเบียน `ANY_SIDE_CREATE` | `guard.ts` · recurring pages | qc-acc-v2-guard G1 |
| ของค้างรอบ 2: รายชื่อผู้ติดต่อ (หน้า + REST) | ✅ ยอดค้าง/เอกสารล่าสุดตามฝั่งที่ดูได้ | `contacts-list.ts` · `contacts-ui.tsx` · contacts page · `ops/contacts-read.ts` | CONTACTS |
| ของค้างรอบ 2: การ์ดบอร์ดงาน | ✅ เอกสารฝั่งจ่าย = expense.view | `kanban/link-resolvers.ts` · `account/index.ts` | KANBAN |
| ของค้างรอบ 2: แท็บ "รายจ่าย" | ✅ ซ่อนแท็บฝั่งที่ดูไม่ได้ (เอกสารประจำ/นำเข้าอยู่ทั้งสองแท็บ) | `nav-access.ts` | NAV |
| ของค้างรอบ 2: ข้อสอบด่านนำเข้า | ❌ ยังไม่ได้เขียน | | |
| มติข้อ 12 การ์ดเงินสด | ✅ finance.manage ‖ report.view | `dashboard-home.ts` | V12 |
| มติข้อ 12 บรรทัดเงินเดือนใน JV/แยกประเภท | ❌ ยังไม่ทำ | | |
| H-09b แยก ดู/จัดการ ผู้ติดต่อ+สินค้า | ❌ ยังไม่ทำ | | |

## ตารางความเท่ากัน REST ↔ UI (360 op · ไล่ครบทุก op ใน `api/ops/*.ts`)
ตารางเต็ม (op · คีย์ REST · ฟังก์ชันบริการ · คู่หน้าจอ · คีย์หน้าจอ · ผล) ไล่ด้วยตัวช่วยอ่านโค้ด 2 ชุด แล้วผู้ลงมือเปิดตรวจแถวที่ไม่เท่ากันทุกแถวเอง
สรุป: SAME 246 · NO_UI 39 · ไม่เท่ากัน 75 แถว → ตัดสินดังนี้

**แก้แล้ว (ฝั่งที่อ่อนกว่าถูกยกขึ้น)**
- REST อ่อนกว่า → ยก: documents.remind (payment.record) · documents.replace-tax-invoice (+doc.void) · reconcile.reopen (period.reopen) · payment-files.templates/preview/list/content (payment.record + expense.view) · webhooks.* (account.* ล้วน) · cheques.create (+payment.record + ฝั่งเอกสาร) · documents.create กลุ่ม (+issue ตามฝั่ง) · assets.register (ฝั่งเอกสารต้นทาง) · etax.settings / reminders.settings / approval.settings / goods-receipts.settings (settings.manage) · periods.closing-pack (+tax.view) · documents.approve (เพดาน)
- UI อ่อนกว่า → ยก: assets.dispose (asset.dispose/writeoff) · documents.approval.decide (doc.approve ตามฝั่ง) · goods-receipts.void (+expense.view) · voidExpenseDoc / receivePtx / notClaimablePtx (+expense.view) · cheque ฝาก/ผ่าน/เด้ง/ยกเลิก (คีย์เฉพาะ) · หน้า accountant สรุปเช็กลิสต์ปิดเดือน (period.close)
- คีย์ต่าง → ตัดสินตามตารางสิทธิ์: documents.public-link (UI → doc.public_link = ช่อง "สร้าง" รายรับ) · doc-type-accounts.set (UI → mapping.manage) · mappings.set ทางนโยบาย (เปลี่ยนบัญชีที่ผูก = mapping.manage)

**คงไว้ (เหตุผล)**
- ช่องเดียวกันในตารางสิทธิ์ (ไม่มีบทบาทใดได้ต่างกัน): คืน/ริบมัดจำ (REST doc.void · หน้าจอ payment.void — ช่อง "ยกเลิก" รายรับเดียวกัน · ลองย้าย REST เป็น payment.void แล้ว qc-account-api-t2c ตก ⇒ ถอย) · goods-receipts.issue (REST expense.issue · หน้าจอ expense.approve — ช่อง "อนุมัติ" ฝั่งจ่ายเดียวกัน · คงไว้ตามข้อสอบ X5.2) · deferrals.list · audit.changes · reports.vat-pp30 / purchase-tax / revenue-without-vat · periods.list · periods.filed-differences (บัญชี "ดู" = journal.view+report.view+tax.view)
- หน้าจอเข้มกว่าโดยออกแบบ ไม่ใช่ช่องรั่ว: chart.list/get (ดูผัง = ดูบัญชี) · wht.list/cert/credits-owed (tax.view = ดูภาษี) · reconcile.channels/get (reconcile ⇒ ตารางบังคับ "ดู" การเงินก่อน) · documents.issue ของ PO (ส่งอนุมัติ = สร้าง) · documents.group-candidates / deposits / tags.list / favorites.list (อ่านอย่างเดียว ข้อมูลที่ผู้ดูเอกสารเห็นอยู่แล้ว)
- ข้อมูลอ้างอิงที่ผู้สร้างเอกสารต้องใช้: settings.tax / settings.tax.deadlines / settings.compliance / print.templates / fx.settings (อัตราภาษี/แม่แบบ/ค่าเงิน — ไม่มีข้อมูลลับ)
- documents.delete-attachment (REST ลบไฟล์ของเอกสารตัวเอง = สร้างตามฝั่ง · หน้าคลังเอกสาร = document.manage — คนละความสามารถ) · audit.list (REST settings.manage · หน้าจอบทบาท OWNER/MANAGER นอกโมดูล)
- ผู้ติดต่อ/สินค้า อ่านด้วย doc.view (REST) vs contact/product.manage (หน้า) — **รอ H-09b** (แยก view/manage) — ยังเปิด

## ข้อสอบเดิมที่เปลี่ยน (ORACLE-EDIT)
- `qc-account-api-write-settings` คีย์ `kS` ออกโดยเจ้าของ (`createdById: owner.id`) — เดิมไม่มีผู้ออก ⇒ หลัง S2-H1 op สิทธิ์ตอบ 403 (พฤติกรรมใหม่ที่ตั้งใจ · H1.5) · ข้อยืนยันไม่เปลี่ยน
- `qc-account-api-write-docs` C1-W10.1 สัญญา `documents.remind` → `account.payment.record`
- `qc-account-api-write-ops` สัญญา `reconcile.reopen` → `account.period.reopen`

- `qc-acc-v2-recurring` P0.6/P0.7 ทะเบียนฟอร์มกฎ new/edit = `account.doc.create|account.expense.create` + `requireAccountPageAnySide` (ของค้างรอบ 2 — เดิมบังคับคีย์ฝั่งรายรับ)
- `qc-acc-v2-taxinv-replace` คีย์ T22 · `qc-account-api-taxpoint` คีย์ kW ถือ `account.doc.void` เพิ่ม (R2 กลาง 4)
- `qc-account-api-read-docs` B1-D1.5 คีย์ read-only (มี report.view) **เห็น** ก้อนเงินคงเหลือตามมติข้อ 12 (เดิมยืนยันว่าไม่เห็น) · ด้านที่ไม่เห็นยังตรวจที่ B1-D1.8
- `qc-account-api-etax` E1.1 / `qc-account-api-t6a` T67-R1 T611-R2 / `qc-account-api-t6b` T61-R3 / `qc-account-api-t6c` T610-R1 R2 ฯลฯ: อ่านด้วยคีย์ที่ถือคีย์ใหม่ + ข้อใหม่ยืนยันว่าคีย์อ่านอย่างเดียวได้ 403 (E1.0 · T67-R1b · T610-R0)
- `qc-account-api-write-settings` / `write-ops`: คีย์ถือ `account.period.reopen` เพิ่ม

## บรรทัดในไฟล์ของ S2-B
- `bank-match.ts acceptProposal` — พารามิเตอร์ `can?` + 2 ด่าน (DOCUMENT / TRANSFER) ไม่แตะตรรกะจับคู่
- `service.ts voidDocumentInTx` — 1 บรรทัดปฏิเสธ WHT_CERT · ค่าคงที่ `WHT_CERT_VOID_REFUSAL` · `assertDocRefs` + เรียกใน createDocument/updateDocument/create+updateRecurringRule · `revokePublicLink`
- `expense.ts voidExpenseDoc` — 1 บรรทัดปฏิเสธ WHT_CERT · createExpenseDoc/updateExpenseDoc เรียก `assertDocRefs`
- `journal-v2.ts createManualEntry` — เงื่อนไข where ของการยึดไฟล์แนบ

## พบเพิ่มระหว่างแก้ (ไม่ได้ไล่ — นอกขอบเขต)
- `periods.signoff` ผ่านคีย์ใช้ keyId เป็น userId ของผู้ลงนาม และบทบาท OWNER ลงนามผ่านคีย์ไม่ได้เลย (membership ของคีย์เป็น STAFF) — ควรใช้ `actorHumanId`
- พนักงานที่ถือ `account.settings.manage` แต่ไม่มี `settings.staff.write` แก้สิทธิ์ผู้ใช้ไม่ได้ทั้งหน้าจอและ REST (ด่าน `updateStaffAccess`) — เท่ากันแล้ว แต่หน้าตั้งค่าสิทธิ์ยังแสดงปุ่มให้
- `checkApprovalCap` ยื่นคำขออนุมัติเข้าระบบอนุมัติของแพลตฟอร์มทุกครั้งที่เกินเพดาน แต่ไม่มีตัวรับผล (`approval-effects` ไม่มีในทรีนี้) — คำขอค้างไม่มีผล

## ด่านสุดท้าย (15 ธ.ค.)
- commit: e83444dd0 (แกนสิทธิ์) · 9d1bf871f (อนุมัติ + migration) · 29c8d7ce1 (บรรทัดในไฟล์ร่วม) · 1be5efbe0 (ความเท่ากัน + ของค้าง) · d756be2f6 (ข้อสอบ + ledger) · e76661eea · b19add303 (แก้ตามผลรัน)
- typecheck ไม่ใช้แคช 0 error (`/tmp/shark-acc-qc/audit1214/s2a/typecheck-final.log`, HEAD e76661eea) · `next build --webpack` rc=0 (`build-final.log`) · 3216 รัน build e76661eea · migration `20270118100000_acc_audit1214_s2a_approval_hash` deploy บนฐาน QC (ep-broad-cell) rc=0
- ชุดเต็ม 190 + KEEP 9 + vis 4 (`s2a/gate/SUMMARY.txt` 17:17–18:38Z): ไม่เขียวที่เป็นฐานเดิม = attachments · inputvat G2 · mobile J3 · schema (ดัชนีหอพัก) · visual ×4 รอบแรก (รอบ vis เขียว) · qc-ai-actions/analyst/growth (ของ main) · ไม่เขียวที่เกิดจากสายนี้ 5 ชุด (recurring · taxinv-replace · read-docs · t2c · taxpoint) → แก้ข้อสอบ/ถอยโค้ดแล้วรันซ้ำเขียว (`s2a/batch-g6.txt`)
- หลัง b19add303 (ถอยคีย์คืน/ริบมัดจำเป็น doc.void) ไม่ได้ build ใหม่ — 3216 ยังเป็น build e76661eea (ต่างกันแค่ action ของ 2 op นี้) · reseed สะอาดท้ายสุด rc=0

## ยังไม่ทำ (ตามลำดับความสำคัญที่เหลือ)
1. มติข้อ 12 ส่วนเงินเดือน: บรรทัด JV/แยกประเภทจาก HR payroll (refType `hr-payroll` · JV มือที่มีคีย์ `#HR_PAYROLL_V1:`) ซ่อน/รวมเป็นบรรทัดเดียวสำหรับผู้ไม่มี `hr.payroll.read` — จุดอ่าน: `listJournalPaged` `journalEntryDetail` `generalLedger` (journal-v2.ts) · `journalBookPage/All` `subsidiaryLedger` (books-report.ts) + หน้า/REST/AI ที่เรียก
2. H-09b แยก ดู/จัดการ ผู้ติดต่อ+สินค้า: แนวทางที่ไล่ไว้ — คีย์ใหม่ `account.contact.view` `account.product.view` (IMPLIES manage→view ⇒ สมาชิก/คีย์เดิมไม่ต้อง migrate) · ตาราง cellsV 3: contact ดู→view · สร้าง→manage · อนุมัติ→merge ; product ดู→view · สร้าง→manage · อัปเกรดตอนอ่าน v2→v3 (ดู⇒ดู+สร้าง · สร้าง⇒สร้าง+อนุมัติ) + SQL ของบทบาท · แม่แบบบทบาทดูอย่างเดียว · หน้า/REST อ่าน (ตอนนี้ REST อ่านผู้ติดต่อ/สินค้าด้วย doc.view — คงไว้เพื่อไม่ลดสิทธิ์คีย์เดิม)
3. R2 ต่ำ "วงเงินเลขาต่อบทบาทแทนเพดานของคน" — รอมติ (ขัด T7.6 F3.5)
4. ไม่มีข้อสอบรันจริงของ: ZIP สมุด/ชุดปิดบัญชี (route ต้องมี session — ตรวจโค้ด S20) · หน้าจอเช็ค/สินทรัพย์ (S9 S10) · financial_summary ตามสาขา · Origin ของอัปโหลด
