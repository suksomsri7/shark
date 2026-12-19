# AUDIT 1214 — รอบปิด FIN (B2 5c · ข้อต่ำ B2 สามข้อ · ด่านรวมสุดท้าย · รายการตรวจก่อนขึ้นจริง)

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-fin` จาก `wip/acc-audit-1214-rv3` d2286b100 · ไม่ push · ไม่ deploy · ฐาน QC `ep-broad-cell` เท่านั้น · หลักฐาน `/tmp/shark-acc-qc/audit1214/fin/`
ข้อสอบใหม่ `scripts/qc-acc-v2-audit1214-fin.mts` (ส่วน A D R C · `FIN_ONLY=` รันเฉพาะส่วน · ร้านทิ้ง)
กฎบัญชีอ้าง `/root/.claude/skills/shark-thai-law/references/domain-accounting-books.md` แถว "ที่ดิน อาคาร อุปกรณ์" (TFRS for NPAEs 10.5 · 10.29 · 10.30 · 10.35 · 10.41 — [V])

## 1. ส่วนที่ 1 — โค้ด

### ก. B2 5c ใบลดหนี้ที่รับของเอกสารซื้อสินทรัพย์ ✅
| ด้าน | ทำจริง | ข้อสอบ (ตกก่อนแก้) |
|---|---|---|
| บัญชี | `gl.postDocument` CREDIT_NOTE_RECEIVED ที่ใบต้นทางเป็น ASSET_PURCHASE → `postAssetCreditNote`: ขาต้นทุนลง **บัญชีสินทรัพย์** (ของทะเบียน · ยังไม่ขึ้นทะเบียน = บัญชีบรรทัดของใบต้นทาง) แทน Cr 5000 | A1.1 A4.1 |
| ภาษีซื้อ | ทางเดิมของใบลดหนี้ (`adjustPurchaseVat` ตามสถานะใบเดิม 1150/1155/ไม่ขอคืน) · ส่วนที่ขอคืนไม่ได้เข้าราคาทุนเสมอเหมือนตอนซื้อ (10.5) | A1.2 (positive — ผ่านทั้งก่อน/หลัง) |
| ลดบางส่วน | ราคาทุนลด · `originalCost` เก็บราคาเดิม · ค่าเสื่อมงวดต่อไป = (ทุนใหม่ − ซาก − สะสม) ÷ งวดที่เหลือ (`asset-tax.depreciationAmountFor` — ตัวเดียวที่ตัวคิดจริง/หน้าสินทรัพย์/ดูล่วงหน้า/REST ใช้) · **ไม่ย้อนแก้ค่าเสื่อมที่ลงแล้ว** | A1.3–A1.6 A9.1 |
| คืนทั้งหมด (ยอดลด ≥ ราคาทุน) | เลิกรับรู้: Dr ค่าเสื่อมสะสม · Cr ราคาทุน · ผลต่างเข้า 4900 (= สิ่งตอบแทน − มูลค่าตามบัญชี 10.41) · สถานะ DISPOSED วิธี `RETURN` ("คืนผู้ขาย (ใบลดหนี้)") · ไม่คิดค่าเสื่อมต่อ (10.30) | A2.1 A2.2 A2.4 |
| ปฏิเสธ | สินทรัพย์จำหน่าย/ตัดบัญชีแล้ว · มีค่าเสื่อมงวดหลังวันที่ใบลดหนี้ (ให้กลับใบค่าเสื่อมก่อน — แบบเดียวกับ disposeAsset) · มูลค่าตามบัญชีหลังลดต่ำกว่าซาก | A3.1 A1.7 A5.1 |
| ยกเลิกใบลดหนี้ | `voidExpenseDoc` → `reverseAssetCreditNoteInTx` ในธุรกรรมเดียวกับการกลับรายการ: ลดบางส่วน = คืนราคาทุน (ยังไม่เคยคิดค่าเสื่อมด้วยฐานใหม่ = ล้าง originalCost) · คืนทั้งหมด = กลับสถานะเดิม ล้างข้อมูลจำหน่าย · สินทรัพย์ถูกจำหน่าย/คืนหลังจากนั้น = ปฏิเสธ · ใบที่ออกก่อนขึ้นทะเบียน (ลด 16xx แล้ว ทะเบียนตั้งราคาสุทธิ) = ปฏิเสธ · ใบลดหนี้รุ่นก่อน FIN (ลง 5000) ยกเลิกได้ตามเดิม | A2.3 A7.1 A7.2 A8.1 |
| หน้าจอ | `adjustRefDocTypesFor(CREDIT_NOTE_RECEIVED)` เพิ่ม ASSET_PURCHASE (เดิมขั้น ① ของวิซาร์ดเลือกได้แค่ซื้อ/ค่าใช้จ่าย ⇒ ทางสินทรัพย์เข้าไม่ถึงจากจอ) · ฟอร์มขึ้นทะเบียนเสนอราคาทุนสุทธิหลังหักใบลดหนี้ (`listAssetSourceDocs`) | A4.1 + Playwright FA |
| positive control | ใบลดหนี้ของบันทึกซื้อสินค้า = Cr 5000 ทางเดิม · สินทรัพย์ที่ไม่ถูกปรับ = สูตรค่าเสื่อมเดิม (199,998) | A6.1 A1.6 |
- ข้อมูลใหม่ (migration `20270121100000_acc_audit1214_fin_asset_credit` · additive): `AccountFixedAsset.originalCost Int?` + ตาราง `AccountFixedAssetAdjustment` (1 แถวต่อใบลดหนี้ · unique documentId · kind/amount/costBefore/statusBefore/reversedAt) — จำเป็นเพื่อ (1) รู้ว่าสินทรัพย์ไหนต้องคิดแบบทันทีเป็นต้นไป (สูตรเดิมไม่มีข้อมูล) (2) ถอยทะเบียนได้แน่นอนตอนยกเลิกใบ · ลงทะเบียน scope (`core/scope.ts` แกน system)
- การตีความ: skill ระบุ "ทบทวนอายุ/วิธี เปลี่ยนแบบทันทีเป็นต้นไป (10.29, 10.35)" แต่ไม่มีข้อความตรงเรื่อง "ราคาทุนลดภายหลังด้วยใบลดหนี้" ⇒ ใช้หลักทันทีเป็นต้นไปโดยเทียบเคียง [U ระดับการตีความ] · คืนทั้งหมด = เลิกรับรู้ตาม 10.30/10.41 [V] · ไม่มีข้อที่บังคับย้อนแก้ค่าเสื่อมที่ลงแล้ว
- ไม่ได้ทำ: ใบเพิ่มหนี้ที่รับ (DEBIT_NOTE_RECEIVED) ของสินทรัพย์ — ยังลง 5000 และวิซาร์ดยังไม่ให้เลือกเอกสารซื้อสินทรัพย์ (ทางเดิม) · ใบลดหนี้ที่อ้างเอกสารซื้อสินทรัพย์ที่ขึ้นทะเบียน **หลายตัว** ไม่มี (ทะเบียน 1 ใบต่อ 1 สินทรัพย์ — sourceDocumentId)
- ก่อนแก้: `logs/qc-acc-v2-audit1214-fin.before.log` (worktree ชั่วคราวที่ d2286b100 + เพิ่มเฉพาะ schema/ทะเบียน scope ให้ client ใหม่เปิดได้ · ไม่มีโค้ดแก้) = ผ่าน 3 (A1.0 A1.2 A6.1 — positive) · ตก 19 · CRASH ที่ D1.2 (ยกเลิกซ้อน = ชนคีย์กลับรายการ) · `logs/qc-acc-v2-audit1214-fin.before-RC.log` (ส่วน R C) = R1.0 ตก (autoMatch ล้มด้วย unique) · C1.1 ตก (ร่าง 3 ใบ) · R1.1/R1.2/C1.2 ผ่าน (unique ของฐานกันจับคู่ซ้ำอยู่แล้ว — ผลเดิมคือ autoMatch ล้มทั้งรอบ)

### ข. ข้อต่ำของ B2 (3 ข้อ) ✅
| ข้อ | แก้ | ข้อสอบ |
|---|---|---|
| race ยกเลิก/รับรู้ รายได้รับล่วงหน้า | `deferral.recognizeDeferrals` ต่อตาราง: ล็อกแถว `FOR UPDATE` + อ่านสถานะใหม่ + ลง JV ในธุรกรรมเดียว · `cancelDeferral` ล็อกแถว + เปลี่ยนสถานะแบบ CAS ก่อนกลับรายการ (ยกเลิกซ้อน = กลับครั้งเดียว) · ผลข้างเคียง: งวดใดลงไม่ได้ (เช่นงวดปิด) = ตารางนั้นไม่ลงงวดใดเลยในรอบนั้น (เดิมลงบางงวดแล้วโยน) | D1.1 D1.2 |
| autoMatch นอก tx | `reconcile.autoMatch` เขียนในธุรกรรมเดียวที่ล็อกหัวรายการเดินบัญชี (ยืนยันเดือนระหว่างทาง = หยุด) · จองบรรทัดบัญชีก่อน (CAS ลำดับเดียวกับ manualMatch) · แถวที่ถูกแก้ด้วยมือระหว่างคำนวณ = ไม่ทับ | R1.0–R1.2 |
| CRM auto-invoice ร่างซ้ำ | `createExternalInvoice` เขียน refType/refId พร้อมการสร้าง · สองคำขอพร้อมกัน = ใบเก่าสุดชนะ ร่างที่แพ้ (ไม่มีเลข) ถูกลบ (`service.externalInvoiceWinner`) | C1.1 C1.2 |
- ไม่ได้ทำ (ตามคำสั่ง): พิมพ์บน GET กินต้นฉบับ · เงินปันผลแถว 4(ข) ของ 50 ทวิ · โรงแรม allowLegacyCash · (คีย์กันซ้ำใน body ของ deferrals.create/bad-debt.allowance ก็ยังไม่ได้ทำ)

### commit
- f8c78a04d asset credit note → register (B2 5c) + migration
- 60c306c38 B2 lows + ข้อสอบ fin
- 043ba4ebf วิซาร์ดรับใบลดหนี้อ้างเอกสารซื้อสินทรัพย์ได้ · ORACLE-EDIT `qc-acc-v2-adjust` AJ0.7

## 2. ด่านรวมสุดท้ายบน tip โค้ด 043ba4ebf (รันจริงทั้งหมด · `/tmp/shark-acc-qc/audit1214/fin/` gates.txt · SUMMARY.txt · logs/ · shadow-report.txt · shadow-rows.json · shadow-analysis.txt · pw/ · shots/)
ลำดับ (`chain.sh`): migrate deploy (QC · 20270121100000) → db:generate → typecheck ไม่ใช้แคช **rc=0 · 0 error** (01:19Z) → `next build --webpack` **rc=0** build `Vc5a95OGXfL1x0ihtHIGh` (01:33Z) → ลบ .next/cache → 3216 restart (/login 200) → reseed rc=0 → seed-member rc=0 → โหมดสมุด qc→**shadow** → ชุดบัญชีเต็ม 200 ชุด + โมดูลอื่น 21 ชุด → shadow-report → โหมด **qc** → audit-trail/shop-delete (ปกติ) → KEEP 9 → visual 4 → fitness
(รอบแรกของ chain ถูกหยุดระหว่าง typecheck เพื่อเพิ่ม commit 043ba4ebf — `gates-aborted1.txt` · ไม่มีผลใดนับจากรอบนั้น)

| รอบ | ชุด | rc=0 | ไม่เขียว |
|---|---|---|---|
| final (shadow) | 200 (`qc-acc-v2-*` `qc-account-*` `qc-ai-*` ยกเว้น audit-trail/shop-delete = 194 รวม audit1214 r2/s2a/s2b/a2/b2/rv2/rv3/**fin** + visual t4b t5b t7a t7b t7c t7d) | 193 | attachments (storage) · mobile J3 ×3 (54/57) · schema drift ดัชนีหอพัก (60/61) · visual t4b/t5b/t7a/t7b รอบแรก rc=2 — **baseline ทั้งหมด** · qc-ai-actions CRASH `Cannot read properties of null (reading 'id')` 11/12 · qc-ai-analyst AN-2.1 AN-3.3 7/9 · qc-ai-growth GR-2.1+CRASH 4/6 (rc=0 แต่มี finding — ของ main เหมือนเดิมทุกตัวอักษร) |
| other (shadow) | 21 | 17 | สมาชิก m2.6 23/25 (S1.1 S7.2) · m2.7 22/23 (S4.2) · m2.8 22/31 (S6.1 S7.1–S7.8) · m2.10 19/20 (S1.2) = baseline ทุก id · qc-pdpa CRASH BigInt 0/1 (rc=0 · ของ main) |
| normal | audit-trail 67/67 · shop-delete 33/33 | 2 | — |
| keep (KEEP=1) | audit-trail 67 · pos-link 24 · stock-deposits 24 · equity 23 · goods 23 · deferral 24 · branches 17 · t7a-leftovers 14 · audit-engine 37 | 9 | — |
| vis | t4b 24/24 · t5b 19/19 · t7a 15/15 · t7b 18/18 | 4 | — (เขียวหลัง KEEP ตาม baseline) |
| fitness | 57/57 | 1 | — |
- ชุด audit 1214: **fin 27/27** · rv3 49/49 · rv2 62/62 · a2 67/67 · b2 30/30 · s2a 65/65 · s2b 39/39 · r2 39/39
- ชุดที่โค้ดรอบนี้แตะ: adjust (ORACLE-EDIT AJ0.7) ผ่านทั้งหมด · deferral 24/24 (+KEEP) · bank-match 18/18 · depreciation 34/34 · period-assets · journal · reconcile/promptpay · write-docs — เขียว
- โมดูลอื่น: hotel-money 5/5 · hotel-refund 15/15 · hotel-public 15/15 · inventory-account 23/23 · ticket-money 6/6 · ticket-cancel 10/10 · clinic 8/8 · clinic-refund 13/13 · school 7/7 · school-refund 11/11 · public-links 11/11 · booking-deposit 18/18 · restaurant-pay 19/19 · pos-account 16/16 · payroll 19/19 · payroll-reverse 14/14
- ข้อตรวจรวมจาก JSON_SUMMARY ทุก log ที่มีตัวเลข (190 log รวมรอบ keep/vis/normal): **5652/5675** — ส่วนต่าง 23 = baseline ข้างบนทั้งหมด
- **ไม่พบข้อตกที่ไม่ใช่ baseline · ไม่มี ORACLE-EDIT จากด่าน** (ORACLE-EDIT เดียวของรอบ = AJ0.7 จากการเปลี่ยนที่ตั้งใจ)

### โหมด shadow
log 7,785 แถว · จำแนกด้วย `/tmp/shark-acc-qc/t5b/shadow/analyze.cjs`: FIXTURE_DELETE 7,716 · FIXTURE_UNLINK_REVERSAL 66 · UNEXPLAINED 3 = `qc-acc-v2-journal` ×2 (ฟิกซ์เจอร์ตั้ง source/refType/refId) + `qc-acc-v2-buyer-taxid` ×1 (ย้อนวันที่ JV ฟิกซ์เจอร์) — ตัวเดียวกับด่าน FINAL เดิม · **จาก shark-server = 0 · จากโค้ดแอป = 0** ⇒ ผ่านเกณฑ์ · โหมดกลับเป็น qc (ตรวจซ้ำท้าย chain)

### Playwright 412×915 (SharkApp UA + ปุ่ม L ปลอม 62px ล่าง 18/ขวา 20 · ทีละเบราว์เซอร์ใต้ gate lock · build สุดท้าย · `pw/pw.txt` `pw/*.out` `pw/results.jsonl` `shots/`)
- **67 route ไม่มีอะไรใต้ L เมื่อเลื่อนสุด** (`pfab412`): 66 ผ่าน · 4 = 404 ของ path ที่ไม่มีหน้า (`/overview` `/etax-file` `/import` `/export` — เหมือน RV3) · 1 = ขั้น POS ใน pfab ที่ไม่เลือกสมาชิกจึงไม่มีปุ่ม ⇒ แทนด้วย `ppos` (เลือกสมาชิก + รายการ → `pos-pay-button` ไม่ทับ L) **ผ่าน** · ทุกหน้าไม่มี pageerror/5xx/เลื่อนแนวนอน
- **สลับโหมดง่าย/นักบัญชีบน `/expense/new`** ผ่าน: aria-checked เปลี่ยน · แถว "ประเภทราคา" 3→0→3 · จำค่าหลังโหลดใหม่ · กลับโหมดนักบัญชีได้ · ProductModal ต่างกันตามโหมด (668 vs 350) · ไม่มีอะไรใต้ L
- **ใบลดหนี้ของสินทรัพย์ทางจอ** (`passet` · ฟิกซ์เจอร์ซื้อสินทรัพย์ ฿60,000 ขึ้นทะเบียนแล้ว): ขั้น ① มีชนิด "ซื้อสินทรัพย์" · เลือก AP-2026-09-0001 → ขั้น ② ชิปอ้างอิง + "ยอดคงเหลือ ฿60,000 — ลดได้ไม่เกินนี้" · ไม่มีอะไรใต้ L · เลือกเหตุผล → "อนุมัติ รับใบลดหนี้" ⇒ CNR-2026-12-0001 **ออกแล้ว** · หน้าสินทรัพย์ = "จำหน่ายแล้ว · คืนผู้ขาย (ใบลดหนี้)" (`shots/fa-*.jpg`) — ทางคืนทั้งหมด; ทางลดบางส่วนตรวจในข้อสอบ A1
- ท้ายสุด: ลบ session ฟิกซ์เจอร์ rc=0 · reseed บัญชีสะอาด rc=0 (03:21Z · tenantId `cmxqzq30a0000atkz60viduni` · systemId `cmxqzq33b0004atkz5we1vqfn`) · seed-member rc=0 (03:24Z) · 3216 active = build `Vc5a95OGXfL1x0ihtHIGh` (/login 200) · ไม่มี `.next/cache` · ไฟล์ oracle ที่ seed เขียนทับไม่ได้ commit

## 3. รายการตรวจก่อนขึ้นจริง (release checklist — รวมจาก REVIEW2 · REVIEW3 · RV2 · RV3 · B2 · A2 · FIN)
### 3.1 สถานะ branch เทียบ origin/main (ตรวจด้วย git 17 ธ.ค. · `git fetch origin main` เท่านั้น)
- origin/main = `eb282901d` · branch **ตามหลัง 1 commit** (eb282901d "lekaa: draggable floating button…" — แตะ `apps/mobile/.../LekaaFab.tsx` + fixture มือถือเท่านั้น) · **นำหน้า 350 commit** (ก่อน commit บันทึกนี้)
- `git merge-tree --write-tree origin/main HEAD` rc=0 → tree `04e1e0699…` **ไม่มี conflict** · main ไม่มี migration ใหม่หลังจุดแยก (f81145106)
- ⚠️ ปุ่ม L ของแอปมือถือบน main ลากได้และชิดขอบที่ใกล้สุด (eb282901d) — ด่าน "ไม่มีอะไรใต้ L" ตรวจที่ตำแหน่งตั้งต้น (ล่างขวา) เท่านั้น

### 3.2 migration ที่ branch นี้เพิ่ม (44 โฟลเดอร์ · `git diff --diff-filter=A origin/main...HEAD -- prisma/migrations` · ลำดับตามชื่อ = ลำดับที่ `migrate deploy` รัน)
20261228000000_acc_t12_line_kind · 20261228100000_account_vat_return_t13 · 20261228200000_acc_t14_input_vat · 20261229100000_acc_taxinvoice_source_uniq · 20261229110000_acc_t17_filing_unmark · 20261230000000_acc_t18_pos_vat_treatment · 20261231000000_acc_t27_print_log · 20261231000100_acc_t23_adjust_reason_code · 20261231000200_acc_t211_buyer_taxid_optional · 20261231100000_acc_t28_auto_receipt · 20261231100100_acc_t29_seller_snapshot · 20270101000100_acc_t3b_wht_cert_forms · 20270101100000_acc_t3_deposit_outcome · 20270101100050_acc_t3_wht_condition_prep · 20270101100100_acc_t3_wht · 20270101100200_acc_t3_wht_condition_unify · 20270102000050_acc_t3b_wht_index_name · 20270102000100_acc_t4a_books · 20270103100000_acc_t44_ledger_guard · 20270103100100_acc_t45_tenant_deletion_log · 20270104000000_acc_t5a_tax_features · 20270105100000_acc_t5a_ledger_guard_insert_shadow · 20270105100100_acc_t5b_goods_deferral_branch · 20270106000000_acc_t5c_etax_ts · 20270107100000_acc_merge_jv_approval_guard · 20270108100000_acc_t65_fx · 20270108100100_acc_t611_goods_receipt · 20270108100200_acc_t67_approval_dims · 20270108100300_acc_t66_print_template · 20270109100000_acc_t76_assistant_limits · 20270109110000_acc_t73_audit_dismissals · 20270110100000_acc_t612_mcp_keys · 20270111000100_acc_t6b_send_bank_accountant_marketplace · 20270111000200_acc_t64_accountant_invite_display · 20270112100000_acc_t79_collection_hold · 20270113100000_acc_merge_dispute_into_collection_hold · 20270114100000_acc_t610_payment_file · 20270115100000_acc_payment_idem_per_tenant · 20270116100000_acc_audit1214_r_round · 20270117100000_acc_expense_side_perms · 20270118100000_acc_audit1214_s2a_approval_hash · 20270119100000_acc_contact_product_view · 20270120100000_acc_audit1214_rv3_posting_ack · **20270121100000_acc_audit1214_fin_asset_credit**
- รายละเอียดของชุด audit 1214 (REVIEW2/REVIEW3/RV3/FIN): 0115 + 0116 สร้าง unique index แบบไม่ concurrent ในธุรกรรม (บล็อกการเขียน AccountDocumentPayment / AccountEtaxSubmission / AccountBadDebtRecovery ระหว่างสร้าง — รันช่วงเงียบ · 0116 เพิ่ม `autoApproveById` ที่โค้ดใหม่อ่าน ⇒ ต้องมาก่อนโค้ด · ย้อนกลับเป็น unique รวมอาจล้มถ้ามีคีย์ซ้ำข้ามร้าน) · 0118 / 0120 / 0121 = คอลัมน์ nullable/ตารางใหม่ ต้องมาก่อนโค้ด ไม่กระทบโค้ดเก่า · 0117 + 0119 = ข้อมูลล้วน idempotent (แปลงสิทธิ์)
- ⚠️ migration ก่อน audit 1214 (T1–T7 ของ RUN บัญชี V2) ยังไม่ได้ตรวจลำดับ/ล็อกในรอบนี้ — ดูบันทึกของ RUN บัญชี V2 (ledger guard 0103/0105 ต้องตั้งโหมดตาม T4.4-strict-proof)

### 3.3 ลำดับขึ้นจริง
1. **ก่อน deploy — นับบน production (อ่านอย่างเดียว · ต่อร้าน):**
   - (ก) `ApiKey` ที่ `createdById IS NULL` · ยังไม่เพิกถอน · มี scope ออก/อนุมัติฝั่งจ่าย → หลัง deploy จะ 403 จนเจ้าของออกคีย์ใหม่ (หน้าการเชื่อมต่อติดธง "ควรออกคีย์ใหม่")
   - (ข) `OutboxEvent` ชนิดลงบัญชีที่ FAILED หรือ PENDING นาน ต่อร้าน/เดือน → หลัง deploy ขึ้นหน้า รายงาน › รายการลงบัญชีที่ค้าง และ **กันปิดงวดของเดือนที่ยังไม่ปิด** จนลองใหม่สำเร็จหรือ "รับทราบ" (งวดที่ปิดแล้วไม่กัน · NO_CONSUMER ไม่กัน)
   - (ค) เอกสารกลางสายอนุมัติ (ร่าง/รออนุมัติที่มีการอนุมัติบางขั้น) → hash รุ่นใหม่ ⇒ ต้องอนุมัติใหม่ทุกขั้น · ApprovalRequest ค้างของการออกค่าใช้จ่าย/ซื้อ/ซื้อสินทรัพย์ไม่ถูกลบ
   - (ง) ใบสั่งซื้อที่ออกจากฟอร์มแล้วค้าง `AWAITING_PAYMENT` (docType PURCHASE_ORDER/ASSET_PURCHASE_ORDER) → รับสินค้า/แปลงไม่ได้ · ข้อเสนอแก้ (**ไม่ได้รัน** · เจ้าของตัดสิน): `UPDATE "AccountDocument" SET status='APPROVED', "approvedById"=<ผู้ออก> WHERE "docType" IN ('PURCHASE_ORDER','ASSET_PURCHASE_ORDER') AND status='AWAITING_PAYMENT'` ต่อร้านหลังตรวจรายชื่อ
   - (จ) ร้านที่สร้างบัญชี 2160/2170 เองในผังบัญชี (รหัสใหม่ของระบบหลัง audit 1214 M1 — ย้ายออกจาก 2120/2150 ที่ชน HR: 2160 = เงินรับแทนบุคคลอื่น (เก็บแทน) COLLECTED_ON_BEHALF · 2170 = สินค้ารับแล้วรอใบแจ้งหนี้ GRNI — ร้านที่ใช้รหัสนี้เองอยู่แล้วจะถูกแมปทับความหมาย)
   - (ฉ) ใบลดหนี้ที่รับซึ่งอ้างเอกสารซื้อสินทรัพย์ที่มีอยู่แล้ว (ลงขาต้นทุนที่ 5000 ตามโค้ดเดิม · ทะเบียนไม่ถูกปรับ) — FIN ไม่แก้ย้อน · นับเพื่อให้นักบัญชีปรับด้วย JV/ทะเบียน: `CREDIT_NOTE_RECEIVED` ที่ `sourceDocId` ชี้ `ASSET_PURCHASE` และไม่ VOIDED
2. **migrate deploy** ทั้ง 44 ตัวในคำสั่งเดียว **ก่อนสลับโค้ด** (ช่วงเงียบเพราะ 0115/0116) · งดแก้พนักงาน/บทบาท/คีย์ช่วงนั้น
3. **สลับโค้ด** (build ของ branch นี้หลัง merge main) · จดเวลาที่ deploy ใหม่เริ่มรับคำขอ
4. **หลังสลับทันที:** `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v switched_at='<เวลาที่โค้ดใหม่เริ่มรับคำขอ>' -v only_tenant='' -f scripts/audit1214/rerun-perm-splits.sql` (ครอบ 0117 + 0119 · แตะเฉพาะ Membership ที่ updatedAt < switched_at และ StaffInvite/ApiKey ที่ createdAt < switched_at · รันซ้ำ/รันช้าได้ · ใส่เวลาช้ากว่าความจริง = เติมคืนการแก้ช่วงนั้น · ถ้าโค้ดไปก่อน migration: STAFF เสียสิทธิ์รายจ่ายจนกว่าจะรัน — ปิด ไม่เปิด)
5. **สคริปต์ตรวจข้อมูลเดิม (SELECT ล้วน · `:tenant_id` · รันใน READ ONLY):** `scripts/audit1214/01-group-head-payments.sql` (เงินรับ/จ่ายที่บันทึกบนหัวกลุ่ม) · `02-cheques-without-payment-posting.sql` (เช็คที่ผูกเอกสารผ่านทางเก่า ไม่มี JV การชำระ) · `03-pos-giftcard-as-discount.sql` (บิล POS ที่ใช้บัตรกำนัลเป็นส่วนลด — ภาษีขายขาด 7/107) · ไม่มีสคริปต์แก้ — นักบัญชีตัดสินรายแถว · บนฐาน QC = 0 แถวทั้งสาม (ไม่มี positive control)
6. ตรวจ JV เงินเดือนรุ่น 1 กำพร้า (ไม่มีรอบผูก — ระบุ/ปิดบังไม่ได้): `AccountManualJV` memo `เงินเดือนงวด %` ที่ไม่อยู่ใน `HrPayrollRun.journalEntryId`

### 3.4 หลัง deploy — งานของเจ้าของ/นักบัญชี
- เปิด รายงาน › รายการลงบัญชีที่ค้าง ทุกร้านที่เชื่อมระบบอื่น: ลองใหม่ หรือ "รับทราบ" (เหตุผล ≥5 ตัว · `account.period.close`)
- ออกคีย์ API ใหม่แทนคีย์ที่ไม่มีผู้ออก (ข้อ ก) · ผู้อนุมัติกดอนุมัติใหม่ (ข้อ ค) · ตัดสินใบสั่งซื้อค้าง (ข้อ ง)
- ภ.ง.ด.1 เดือนที่ทำเครื่องหมายยื่นไปแล้ว: หน้าภาษีแสดง "ผลต่างหลังยื่น" เท่าส่วนเงินเดือน — ถ้ายื่นจริงรวมเงินเดือนแล้ว ให้ยกเลิกเครื่องหมายแล้วทำใหม่
- รอบเงินเดือนรุ่น 1 ที่อนุมัติแต่ไม่ได้ลงบัญชี: ลงย้อนด้วยปุ่ม "ลงบัญชีตอนนี้" (วันจ่ายในงวดที่ปิด = เปิดงวดก่อน)
- ข้อมูลเดิมที่ไม่ถูกแก้อัตโนมัติ: บิล settle โรงแรมก่อน deploy ใช้ทางกลับรายการเดิม · การใช้บัตรของขวัญผ่าน REST ก่อนแก้ไม่มี VAT · เงินเดือนที่ลงสมุดที่ยกเลิกเชื่อมไปแล้ว · ใบลดหนี้สินทรัพย์รุ่นเดิม (ข้อ ฉ)
- เจ้าของตัดสิน (ค้าง): S3 บัตรของขวัญที่ใช้ผ่าน REST มี VAT ตอนใช้แต่ไม่มีใบกำกับ · S1 บิลร้าน/โรงแรมคนละสมุดใช้ทางเดิมจนกว่าจะเลือก due-to/due-from · ปัด VAT ต่อบรรทัด vs ต่อเอกสาร (CVI §20 [U])

### 3.5 ชุดที่เลนอื่นต้องรันบนฐานของเลน (รันจากทรีนี้ไม่ได้ — ฐานเลนยังไม่มี migration ของ branch นี้ · ไม่ได้เปิดไฟล์ env ของเลนอื่น)
| เลน (ฐาน) | ชุด | ข้อที่คาดว่าเปลี่ยน |
|---|---|---|
| POS (QC4 ep-frosty-lab) | `qc-pos-p1.8 p1.12 p2.1 p2.9 p2.13 p3.4 p3.6` `qc-hf-tx` `qc-hf-o23` `qc-crm-c2.7` `qc-crm-buttons` + รายการ "ก่อนขึ้น main" (p1.6 p1.9b p1.10 p1.10u-print p1.11 p1.13 p2.9b p2.14 p3.5 p4.3 p5.1 qc-restaurant-pay visual-pos) | บัตรของขวัญบนจุดขายรุ่นเดิม = แถวชำระ GIFT_CARD (MF4) · REST บัตรใช้มี VAT (B2 5e) · wallet.apply + บัตรบนบิล SHARK POS = ปฏิเสธ (RV3 S2) · บิล sourceModule MEMBER รับเฉพาะเงินจริง (S2-B) · `data-fab-pad` ที่หน้าขายรุ่นเดิม (RV3) |
| SVC/โรงแรม/หอ (qc-svc) | `qc-svc-h.5` + `qc-svc-d.* qc-svc-b.* qc-svc-h.7/8/9-e2e qc-svc-r0.6` (โหมด shadow) | h.5 GL-1/GL-2/GL-3: บรรทัด POS_CHARGE ของบิลเช็กเอาต์ = ON_BEHALF เมื่อบิลร้านอยู่สมุดเดียวกัน (JV `#RCXFER#` แทนการกลับรายการบิลร้าน) · ปัดเศษไม่ลง POS_CHARGE (บรรทัดค่าห้องอาจแตกสองบรรทัด) · คืนมัดจำเกินล้ม = event `hotel.deposit.refund_due` |
| HR (QC4) | `qc-hr-h3.6*` `qc-hr-h3.7` `qc-hr-h3.4*` `qc-payroll*` | ภ.ง.ด.1/1ก นับเฉพาะรอบ PAID ตามวันจ่ายจริง (B2) · approveRunV2 ทางไม่มี userId ใช้ `postPayrollV1KeyedJV` (RV3 M1) · ลงเงินเดือนหลังยกเลิกการเชื่อม (RV2 SF7) · ใบเงินเดือนกลับที่สมุดรายวันไม่ได้ (ให้กลับที่ HR) |
| สมาชิก (ฐาน QC ของเลน) | `qc-member-m2.*` | m2.6 S4.2 (ORACLE-EDIT B2: ใช้บัตรนอก POS Cr 4030 สุทธิ + Cr 2200) · giftcard sell/reload รับเฉพาะ CASH/TRANSFER/PROMPTPAY/CARD (S2-B) |
| เลขา (ep-calm-flower) | `qc-sec-*` (แก้ `qc-sec-s3a5` `qc-sec-s3a1-r2` `qc-sec-real` ก่อนตาม ACCOUNT-HANDOFF) | `calendar/links.ts` (SF9) · AI `financial_summary` รายจ่ายตามสิทธิ์/สาขา |
| TRIPS | ชุดลงบัญชีมัดจำ/ตั๋วของทรี trips | ตัวลงบัญชีมัดจำ/ใบกำกับ (ดู REVIEW3) |
| แกน/platform | `qc-pdpa` (ล้มอยู่แล้วบน main: BigInt `Customer.spent12mSatang` ใน `platform/pdpa.exportTenantData`) · fitness F1.1 (ทะเบียน scope — FIN เพิ่ม `AccountFixedAssetAdjustment`) · `core/outbox.ts` (processOne/dispatchOutboxEvents · 3 คอลัมน์ ack) | — |
- ชุดบนฐานนี้ที่รันแล้วเขียว: hotel-money/refund/public · inventory-account · ticket · clinic · school · public-links · booking-deposit · restaurant-pay · pos-account · payroll · payroll-reverse (§2)

## 4. ตรวจด้วยการรัน vs อนุมาน
- รันจริง: ข้อสอบ fin ก่อน/หลังแก้ · typecheck/build · ชุดเต็ม + shadow + KEEP + visual + fitness · Playwright 3 ข้อ · migrate deploy บน QC · `git fetch` / `merge-tree` / นับ migration
- อนุมาน (ไม่ได้รัน): ผลบน production ของข้อ 3.3 (ไม่ได้แตะ prod) · ชุดของเลนอื่น (3.5) · การตีความ "ทันทีเป็นต้นไป" สำหรับการลดราคาทุน (skill ไม่มีข้อความตรง) · Playwright ไม่ได้ยกเลิกใบลดหนี้ทางจอและไม่ได้ทำทางลดบางส่วนทางจอ (ตรวจในข้อสอบ)

## 5. หลังรอบ FIN (ผู้คุม · 17 ธ.ค.)
### 5.1 มติเจ้าของ ("ทำตามแนะนำ" ต่อรายการ 11 ข้อ)
1. ขึ้นจริงหลัง FIN + เลนอื่นรันชุดของตัวเองผ่าน · ช่วงร้านเงียบ · **push main / migrate / deploy / OTA ต้องให้เจ้าของสั่งอีกครั้งพร้อมขอบเขต**
2. อนุญาตนับข้อมูลบน production แบบอ่านอย่างเดียว (ทำแล้ว §5.2)
3. PO ค้าง AWAITING_PAYMENT: นับก่อน · รัน SQL แก้หลังเจ้าของดูรายการ (prod = 0 ไม่ต้องทำ)
4. VAT บัตรของขวัญตอนใช้: คงไว้ · ให้นักบัญชียืนยัน ([U])
5. REST `giftcards.use` ไม่ออกใบกำกับ: ยอมรับ + เขียนในคู่มือ API (ทำแล้ว — summary ของ op + `docs/api/MEMBER-API.md`)
6. ปัดเศษ VAT: คงเดิม · 7. ยอดรวมเงินเดือนในหน้า ภ.ง.ด.1: คงไว้ · 8. วงเงินเลขาต่อบทบาท: ไม่ทำ
9. ร้านหลายสมุดไม่เชื่อม HR หยุดลงเงินเดือนอัตโนมัติ: ยอมรับ · 10. room charge ข้ามสมุด: ใช้ทางเดิม · 11. นับเงินสดย่อย / เลข ABB ของ POS: ไม่ทำรอบนี้

### 5.2 ผลนับบน production (17 ธ.ค. · READ ONLY tx · host `ep-royal-night` · `/tmp/shark-acc-qc/audit1214/prod/counts.sql` + `counts.out`)
- ขนาด: 10 ร้าน · AccountDocument 27 ใบ
- (ก) คีย์ API ไม่รู้ผู้สร้าง ยังไม่เพิกถอน: **1 คีย์ (1 ร้าน)** · ใช้ใน 90 วัน = ใช่ · **ไม่มี scope ออก/อนุมัติ/ปิดงวด** ⇒ ไม่โดน 403 ของ SF5 (ยังขึ้นธง "ควรออกคีย์ใหม่")
- (ข) OutboxEvent FAILED หรือ PENDING เกิน 1 วัน: **0**
- (ค) ตาราง `AccountDocApproval` ยังไม่มีบน prod ⇒ ไม่มีเอกสารกลางสายอนุมัติ
- (ง) PO/APO ค้าง AWAITING_PAYMENT: **0** · (จ) ร้านที่มีบัญชี 2160/2170 เอง: **0** · (ฉ) ใบลดหนี้ที่รับอ้างซื้อสินทรัพย์: **0**
- ยังไม่ได้รัน: สคริปต์ 01–03 ต่อร้าน · ตรวจ JV เงินเดือนกำพร้า (§3.3 ข้อ 5–6)

### 5.3 ชุดสมาชิกที่ตรวจคู่มือ API (หลังแก้ summary)
- `qc-member-m2.10` 19/20 (S1.2 = baseline) · `qc-member-m1.11` 24/26 (S3.3 สำเนาสกิลที่ `/root/.claude/skills/shark-member-api` · S5.2 ภาพ) · `qc-member-m3.10` 18/21 (S3.11/S3.12 join · S4.3 ภาพ) — m1.11/m3.10 ไม่เคยอยู่ในด่านของ audit นี้ · ข้อที่ตกไม่เกี่ยวกับข้อความ summary (อนุมาน — ไม่ได้รันก่อนแก้) ⇒ ให้เลนสมาชิกดู
