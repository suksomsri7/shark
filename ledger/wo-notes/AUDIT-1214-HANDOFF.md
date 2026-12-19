# ใบส่งไม้ — ตรวจ+แก้บัญชี V2 (audit 1214) · เขียน 15 ธ.ค. 2569 ~22:00 ไทย

เจ้าของสั่ง: "ให้สมบูรณ์ 100% ทำตามที่แนะนำ" · ใกล้ชนลิมิต → จบรอบที่เดินอยู่ บันทึก แล้ว**กลับมาทำต่อ 16 ธ.ค. 18:30 ไทย**
ห้าม push main / deploy / ส่ง OTA จนเจ้าของยืนยันชัดเจน

## สถานะ (≈65–70%)
- เสร็จ: รอบ 1 ทั้งหมด (merge `62fc345a8`) · ตรวจโค้ดรอบ 2–4 · กดจริงรอบ 2 · แก้รอบ 2 (แยกสิทธิ์รายจ่าย · เลขที่ · C1–C12 · D1–D3) + สาย H → รวมเป็น **`wip/acc-audit-1214-m2`** tip `68695dd22` (ทรี `shark-acc`) typecheck/build ผ่าน · 40 ชุดเขียว (baseline เดิม: schema ดัชนีหอ · inputvat G2 · mobile J3) · smoke 8/8
- กำลังเดินตอนส่งไม้ (2 สาย Opus จาก m2):
  - **S2-A** สิทธิ์/API/อนุมัติ — ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-s2a` · พอร์ต 3216 · บันทึก `ledger/wo-notes/AUDIT-1214-S2A.md` · ตอน 21:52 ไทยยังไม่มี commit
  - **S2-B** บัญชี/ภาษี/สะพานเงิน — ทรี `/root/projects/shark-acc-l2` · branch `wip/acc-audit-1214-s2b` · พอร์ต 3217 · บันทึก `AUDIT-1214-S2B.md` · มี 4 commit (082e8e181 กลุ่มหัวกลุ่ม/เช็ค · 71b4e402d บัตรของขวัญ · b81f309e4 คลัง/เงินเดือน/ห้องพัก · 3cb18e2c7 กลาง+ต่ำ) ยังไม่รันชุดเต็ม
- รายการที่สองสายรับ: `AUDIT-1214-R2-SECURITY.md` `-R3-SECURITY.md` `-R4-SECURITY.md` (สูง 6 · กลาง 43 · ต่ำ ~48) + ค้างจากรอบ 2 (ดูใบสั่งในหัวข้อ "รอบ 2"/"รวม m2" ของ `AUDIT-1214-FINDINGS.md`)

## เมื่อกลับมา (ตามลำดับ)
1. ดูผลสองสาย: `git log 68695dd22..` ในแต่ละทรี + อ่าน `AUDIT-1214-S2A.md` / `-S2B.md` (สถานะรายข้อ · ที่เหลือ) · ถ้าสายใดไม่จบ/หมดบริบท → เปิดสายใหม่ทำส่วนที่เหลือ (อ้างไฟล์บันทึก)
2. รวม s2a + s2b → branch ใหม่ (เช่น `wip/acc-audit-1214-m3`) ในทรี `shark-acc` · จุดชนที่คาด: `service.ts` (void/WHT_CERT · acceptProposal) `cheque.ts` `documents-write.ts` · typecheck ไม่ใช้แคช + build + ชุดที่เกี่ยวข้อง
3. ผู้ตรวจอิสระ (Opus อ่านอย่างเดียว) อ่าน diff `68695dd22..m3` + ไฟล์เล็ก ~25 ไฟล์ที่ยังไม่มีรอบใดอ่าน (ท้าย `AUDIT-1214-R4-SECURITY.md`) → รอบแก้เดียว
4. ด่านรวมสุดท้าย: ชุดบัญชีเต็ม · ชุดของเลนอื่น (POS · เลขา `qc-sec-*` · สมาชิก · SVC · HR — รายชื่อใน `ACCOUNT-HANDOFF.md` หัวข้อ "ก่อนขึ้น main") + โหมด shadow · กดจริง 412 หน้าที่ยังไม่ได้กด (ท้าย `AUDIT-1214-R2-CLICK.md`) + ซ้ำข้อที่แก้
5. สรุปให้เจ้าของ + รายการรอตัดสิน แล้วถามยืนยันก่อน push main/deploy/OTA (Lekaa OTA ต้อง 2 ที่: iOS production + Android preview)

## รอเจ้าของ/ต้องแจ้ง
- ก่อนขึ้นจริง: migration 3 ตัว (`20270115100000` `20270116100000` `20270117100000` + ของ S2 ถ้ามี) รันช่วงเงียบ · รัน migration สิทธิ์ซ้ำหลัง deploy · ตรวจ prod ร้านที่สร้างบัญชี 2160/2170 เอง
- แก้ไฟล์ของเลนอื่น ต้องแจ้งเจ้าของเลน: แชท/โครงหลัก (`nav-systems.ts` · หน้า channels) · POS/สมาชิก (บัตรของขวัญ) · โรงแรม (room charge) · คลัง/HR (ลงสมุดที่เชื่อม)
- ยังไม่มีฟีเจอร์: ตรวจนับเงินสดย่อย · ABB ของ POS คงรูปแบบเลขเดิม
- ยังไม่ได้ลองบนแอป Lekaa จริง/Safari จริง

## กติกาเครื่อง (ฝ่าฝืน = session ตาย)
งานหนัก + Playwright ผ่าน `bash scripts/iso.sh …` (+ `with-gate-lock.sh`) เท่านั้น · เบราว์เซอร์ทีละตัว · ห้ามรอด้วย `pgrep -f` ที่จับคู่ตัวเอง · ห้ามพิมพ์/แก้ `.env*` · `SHARK_AI_MOCK=1` · ห้าม commit ไฟล์ oracle 3 ไฟล์ที่ reseed เขียนทับ

## อัปเดตหลังส่งไม้ — S2-B ส่งรายงานแล้ว (จบบางส่วน)
- branch `wip/acc-audit-1214-s2b` tip `e2744c8a9` (ทรี l2) · typecheck 0 · build ผ่าน · ชุดเต็ม 199 แดงเฉพาะ baseline (inputvat เขียวแล้ว 57/57) · ชุดใหม่ `qc-acc-v2-audit1214-s2b` 39/39 · ไม่มี migration · `b81f309e4` คอมไพล์เดี่ยวไม่ได้ (export อยู่ใน 3cb18e2c7)
- เสร็จ: ระดับสูงทั้ง 3 กลุ่ม (หัวกลุ่ม · เช็คผูกเอกสาร · บัตรของขวัญ) + กลางส่วนใหญ่ · รายละเอียด/ข้อมูลเก่า/ข้อสอบที่แก้ = `AUDIT-1214-S2B.md` ในทรี l2
- **ยังไม่ได้ทำ (เปิดสายต่อ "S2-B2")**: R3 กลาง 9 (outbox ตาย + ปุ่มลองใหม่ + เช็กลิสต์ปิดงวด) · R3 กลาง 10 (ปิดงวดอัตโนมัติ) · R4 S4-M5 (ABB ห้องพัก) · S4-M7 + R3 กลาง 4 (ภ.ง.ด.1) · ส่วนที่เหลือของ R3 กลาง 1 (ฝั่งซื้อ) 2 (e-Tax PDF · contact-merge) 7 (CN ซื้อสินทรัพย์) 11 (ต่อ payType ที่หน้าจอ ตั๋ว/คลินิก/โรงเรียน) · REST `giftcards.use` ยังไม่มี VAT · ข้อต่ำที่เหลือ (รายชื่อท้ายรายงานใน S2B.md)
- ไม่ได้รัน: ชุด POS (`qc-pos-*` `qc-hf-tx`) และ HR (`qc-hr-*`) ต้องใช้ฐาน QC4 · `qc-svc-h.*` ต้องฐาน qc-svc — ทรี l2 ไม่มี env → ต้องรันในทรีของเลนนั้นที่ด่านรวม (แก้ข้อสอบ qc-pos-p1.12 Z2 ไว้แล้วแต่ยังไม่ได้รัน)
- รอเจ้าของตัดสิน: VAT บัตรของขวัญคิดตอนใช้ (คลังกฎหมายติดป้ายยังไม่ยืนยัน [U] — เลือกทางที่ไม่แจ้งภาษีขาด) · ปัด VAT ต่อบรรทัด vs ต่อเอกสาร ([U]) · ร้านที่มีหลายสมุดและยังไม่เชื่อม HR จะหยุดลงเงินเดือนจนกว่าจะเชื่อมสมุด
- ข้อมูลเก่าบน prod ที่อาจต้องแก้ (ยังไม่เขียนสคริปต์): การรับเงินที่ลงบนหัวกลุ่ม · เช็คที่ไม่มีรายการรับชำระ · บิล POS ที่ใช้บัตรของขวัญเป็นส่วนลด (VAT ขายขาด 7/107)

## อัปเดตหลังส่งไม้ — S2-A ส่งรายงานแล้ว (เกือบครบ) → รอบที่เดินอยู่จบทั้งสองสาย · พักจนถึง 16 ธ.ค. 18:30 ไทย
- branch `wip/acc-audit-1214-s2a` tip `27a42a5d7` (ทรี shark-acc) · typecheck 0 · build ผ่าน · ชุดเต็ม 190 แดงเฉพาะ baseline · ชุดใหม่ `qc-acc-v2-audit1214-s2a` 65/65 (โค้ดก่อนแก้ตก 22/35) · migration ใหม่ `20270118100000_acc_audit1214_s2a_approval_hash` (เพิ่มคอลัมน์ nullable · deploy บน QC 3216 แล้ว — **ฐาน QC ของทรี l2 ยังไม่มี**) · 3216 ยังรัน build e76661eea (commit b19add303 หลังจากนั้นย้าย action ของ op คืน/ริบมัดจำกลับเป็น doc.void — ยังไม่ rebuild)
- เสร็จ: สูง 2 (S2-H1 S2-H2) · กลาง R2 1–10, 20 · R3 8, 14, 15 · R4 M1–M4 · ตารางเทียบ 360 op (246 เท่ากัน · 39 ไม่มีคู่หน้าจอ · 75 ไม่เท่า → ยกฝั่งอ่อน ~20 op + 8 action) · ค้างจากการแยกสิทธิ์ทั้งหมด · การ์ดเงินสด · ข้อต่ำส่วนใหญ่ · รายละเอียด `AUDIT-1214-S2A.md`
- แตะไฟล์ของ S2-B: `service.ts` (voidDocumentInTx ปฏิเสธ WHT_CERT · `assertDocRefs` · `revokePublicLink`) · `expense.ts` · `bank-match.ts acceptProposal` (พารามิเตอร์ `can`) · `journal-v2.ts createManualEntry`
- **ยังไม่ได้ทำ (สายต่อ "S2-A2")**: ซ่อน/ยุบบรรทัดเงินเดือน HR ในสมุดรายวัน/แยกประเภทสำหรับผู้ไม่มี `hr.payroll.read` · แยกสิทธิ์ ดู/จัดการ ผู้ติดต่อ+สินค้า (H-09b — แบบร่างอยู่ใน S2A.md) แล้วค่อยยก REST contact/product reads · ทดสอบตอนรันของ: ZIP สมุด/closing pack · action จอเช็ค/สินทรัพย์ · สาขาของ financial_summary · Origin ของ upload
- พบเพิ่ม (ยังไม่แก้): `periods.signoff` ผ่านคีย์เก็บ keyId เป็นผู้ลงนาม · อนุมัติเกินวงเงินส่งเข้าโมดูลอนุมัติของแพลตฟอร์มแต่ไม่มีอะไรรับผล · หน้าตั้งค่าสิทธิ์ยังแสดงปุ่มให้คนที่ไม่มี `settings.staff.write`
- รอเจ้าของตัดสิน: วงเงินผู้ช่วย AI ต่อบทบาท "แทน" วงเงินของคน (ขัดมติ T7.6 ที่ข้อสอบ ai-fence F3.5 ยืนยันอยู่ — ไม่ได้เปลี่ยน)

## รวม m3 (16 ธ.ค.) — `wip/acc-audit-1214-m3` = s2a 1f0a48d1d + s2b e2744c8a9 (ทรี shark-acc · ไม่ push)
- ชนกันจริง 2 ไฟล์ แก้โดยเก็บทั้งสองฝั่ง: `bank-match.ts acceptProposal` (ด่านสิทธิ์ของ S2-A ก่อน → ปฏิเสธข้อเสนอที่ชี้หัวกลุ่มของ S2-B → ตรวจยอดค้าง) · `expense.ts` (import `WHT_CERT_VOID_REFUSAL`+`assertDocRefs`+`GROUP_HEAD_PAYMENT_REASON` · `voidExpenseDoc` ปฏิเสธ WHT_CERT แล้วตามด้วยด่านสินทรัพย์ที่ขึ้นทะเบียนแล้ว ใต้ล็อกเอกสารของ S2-B)
- ตรวจความสัมพันธ์ (อ่านโค้ด ไม่ต้องแก้): ผู้เรียก `acceptProposal` ทั้งสอง (หน้ากระทบยอด · REST `t6b`) ส่ง `can` · เช็คผูกเอกสาร: ด่าน `payment.record` + ฝั่งเอกสารอยู่หน้า `createCheque` ทั้งหน้าจอและ REST (ทางใหม่ `recordPaymentWithChequeInOneTx` ผ่าน `recordPaymentInTx` ที่ปฏิเสธหัวกลุ่ม) · 50 ทวิ: `replaceWhtCert` ย้ายลิงก์แบบมีเงื่อนไข `whtCertDocId: old.id` · ยกเลิกการจ่ายยกเลิกใบ+ล้างลิงก์โดยตรง (ไม่ผ่าน `voidDocumentInTx`) ⇒ เข้ากับ CAS `whtCertDocId: null` + ตรวจใบที่มีผลของ `issueWhtCert` · เพดานรายคน/ผู้สร้างเป็นคนจริงอยู่ที่ชั้นผู้เรียก (หน้าจอ ×2 · REST) ซึ่ง S2-B ไม่ได้แตะ · `assets/actions.ts` + `gl-write.ts` รวมอัตโนมัติ (คีย์ dispose/writeoff + ส่ง `error` ของค่าเสื่อม)
- ด่าน: db:generate rc=0 · typecheck ไม่ใช้แคช 0 error · `next build --webpack` rc=0 · 3216 restart (/login 200) · reseed สะอาด rc=0 (ท้ายสุด 11:59Z) — log `/tmp/shark-acc-qc/audit1214/m3/` (gates.txt · batch-g1.txt · batch-g2.txt · logs/)
- ชุด 72 ชุด (s2a 65/65 · s2b 39/39 · inputvat 57/57 · ชุดที่ทั้งสองสายแก้ · ชุดหลัก · qc-account-api-* ทั้งหมด · qc7) เขียวทั้งหมด · สมาชิก (หลัง seed-member) m2.6 23/25 · m2.7 22/23 · m2.8 22/31 · m2.10 19/20 = baseline เดิมเท่านั้น · ไม่ได้แก้ข้อสอบ · ไม่ได้รัน `qc-pos-p1.12` (ต้องฐาน QC4)

## รวม m4 (16 ธ.ค. 17:33Z)
- branch `wip/acc-audit-1214-m4` · A2 (a30c75744) + B2 (18e74890c) → merge 14984a813 (commit ของ A2 ปิด merge โดยบังเอิญ — เนื้อหาครบ ไม่มี conflict) + 3e8d887dc (`hr/index.ts` `payrollPnd1Part` เป็น lazy wrapper · fitness F10.1 → 57/57)
- ด่าน: typecheck 0 · build rc=0 · 3216 = build m4 · reseed rc=0 · 18 ชุดเขียวหมด (a2 67 · b2 30 · s2a 65 · s2b 39 · guard 218 · permissions 168 · security 330 · contacts 49 · contact-profile 59 · products 100 · shop-delete 33 · period-assets 129 · expense-view 58 · api-docs 17 · openapi 26 · read-master 38 · keys 55 · t6b 38) — `/tmp/shark-acc-qc/audit1214/m4/`
- ยังไม่รันชุดเต็มบน m4 (รอด่านรวมหลัง RV2)
- ดิสก์เครื่องเต็ม 100% ระหว่าง build (16:47Z) → ลบ `.next` ของ shark-acc/shark-acc-l2 + หยุด 3217 · หลัง build เหลือ ~4G → ลบ `.next/cache` หลัง build ทุกครั้ง · ทรี l2 ไม่มี build แล้ว
- ค้างเข้า RV2: REVIEW2 (MF1–4 · SF1–10) · A2: 4c อนุมัติเกินเพดาน · saveRole ครึ่งเดียว · route 500→403 (tax/export · import/template · etax-file) · financial_summary ไม่ตามสาขา/สิทธิ์รายจ่าย · B2: 5c ใบลดหนี้ซื้อสินทรัพย์ · Low ที่เหลือ 7 ข้อ
- รอมติเจ้าของเพิ่ม: หน้า ภ.ง.ด.1 แสดงยอดรวมเงินเดือนให้ผู้ไม่มี hr.payroll.read
