# T6+T7 merge — handoff (19–20 พ.ย. 2569 · หยุดตามคำสั่ง: โควตาใกล้หมด)

Merge commit `67e1cfa9e` (lane 2 `wip/acc-t0` 5c2c6f386 → `session/account-fix`) + checkpoint commit นี้. ไม่ได้ push.

## Collisions 1–9
1. Skill layout — DONE: `account_workflow` ยุบ · 57 เครื่องมือย้ายบ้าน → `account_advanced` 15 · `_approvals` 11 · `_sending` 7 · `_accountant` 7 · `_marketplace` 8 · reconcile 18 · settings 15 (ไม่มีหมวดเกิน 25/8k) · page→area (C3.10) · ตาราง+ตัวเลข `T7.9-token-cost.md` §7–8 · eval dry-run 40/40 · 0 ทำเกิน · ขาเข้า 1,171,869 = 27.7% ของฐาน
2. Hold vs dispute — DONE: เก็บ collectionHold · ถอด op `documents.dispute`/`account_set_document_dispute`/setDocDisputeAction/ฟอร์มโต้แย้ง · doc-send อ่าน isCollectionHeld · migration `20270113100000` (คัดลอก→ลบคอลัมน์ · idempotent · พิสูจน์ใน tx+rollback บนสภาพฐานเลน 2)
3. Fence — DONE (auto-merge สอดคล้อง) · ai-fence 45/45
4. Glue — DONE: ตามหนี้เสนอ `account_send_document` REMINDER · digest รายการเตือนอัตโนมัติ · 4 เช็กตรวจสมุด (FX_DOC_RATE_MISSING · GR_NO_VENDOR_INVOICE (30 วัน ค่าคงที่ — ไม่ทำเป็นค่าตั้ง) · APPROVAL_CHAIN_INCOMPLETE · MARKETPLACE_FEE_INVOICE_PENDING) · ปิดเดือน FX_REVALUE/SIGNOFF (เฉพาะสมุดที่ใช้) · suite `qc-acc-v2-merge-glue` 11/11
5. Eval harness — DONE (kind `account.documents.send`)
6. Document page — DONE + Step 3 fixes (ดูล่าง)
7. SUSPENSE_BALANCE — DONE (สิ้นวันไทย · audit-engine A0.5 ตรึง 00:10/13:00 ผ่าน)
8. Migrations — DONE บนฐานนี้ (deploy · db:generate · reseed สะอาด) · ฐานเลน 2 ต้อง: `acc-qc-migrate.mts deploy` (ได้ 20270109100000 20270109110000 20270110100000 20270112100000 20270113100000) แล้ว reseed
9. T4.4 — DONE `T4.4-strict-proof.md` §8 (แถว 34–43) · ยังไม่ได้เติมผลรัน shadow (ด้านล่าง)

## Step 2 (log ทั้งหมด `/tmp/shark-acc-qc/t67-merged/` · SUMMARY.txt · shadow/SUMMARY.txt)
- full gate (build 1) 190 ชุด + rerun-1/2 หลังแก้: แดงที่เหลือ = qc-acc-v2-schema (dorm index drift · คาดไว้) · qc-acc-v2-mobile J3 + qc-acc-v2-attachments (ต้องใช้ที่เก็บไฟล์ — ตัดออกตามคำสั่ง) · qc-ai-actions CRASH / qc-ai-analyst AN-2.1 AN-3.3 (rc=0 · ไฟล์เท่า origin/main · เท่ารอบก่อน)
- ORACLE-EDIT: ai-coverage C3.3 · ai-daily C7 · audit-engine (T6X/A0.4/A0.5) · doc-send S7.6/S7.7 · api-t6b T61-W2 + T6B-AI1 · t6b-screens T61.4 · ab-ui U3.5 · visual-t7b (จำนวนเช็กจากทะเบียน) · eval harness
- seed แก้: ที่เก็บไฟล์ปิด ⇒ ตัวเก็บว่างในเครื่อง (URL `https://qc-files.invalid`) · ⚠️ seed รอบแรก (ก่อนแก้) อัปไฟล์ตัวอย่างขึ้นที่เก็บไฟล์ QC จริง
- screens ของเลน 2 เคยเขียนภาพลง `/root/projects/shark-acc-l2/.qc-shots` (path ตายตัว — แก้แล้ว · gitignored ฝั่งนั้นถูกทับ 61 ภาพ)
- shadow: 6,316 แถว = ล้างฟิกซ์เจอร์ 6,269 + ล้าง reversalOfId 46 + 1 = ย้อนวันฟิกซ์เจอร์ qc-acc-v2-buyer-taxid (ตัวเดิมของ §7) · เซิร์ฟเวอร์ 0 · โค้ดแอป 0 · visual walkers ใน shadow rc=2 (ไม่มีฟิกซ์เจอร์ KEEP — ไม่กระทบผล)
- typecheck ไม่แคช rc=0 (`typecheck-final.log`) บนต้นไม้ปัจจุบัน
- audit-trail 67/67 · shop-delete ผ่านใน full gate (โหมด qc + ส่วน strict ภายในชุด) — ยังไม่ได้รันซ้ำหลัง shadow

## Step 3 — ดูภาพแล้ว (t6b 9 ภาพที่ระบุ · t6a 18/23 · t7d 4) แก้: ปุ่ม "นำเข้า" จางในรายการใบรับสินค้า (ลบ) · ปุ่มหัว "บันทึก/ตั้งเจ้าหนี้" บนร่างใบรับสินค้า ออกผ่านทางค่าใช้จ่าย (ซ่อน + กันใน issueExpenseDoc) · เมนูส่งของใบเสนอราคามีรายการแชร์/ลิงก์ชำระที่ไม่รองรับ (ซ่อน) · ตารางโครงการ/ศูนย์ต้นทุนหัวคอลัมน์ทับ · ตารางภาพรวมการเชื่อมบนมือถือ (เลื่อนแนวนอน)
- ✅ **20 พ.ย. build 3 + รันซ้ำแล้ว** (`SUMMARY.txt` · `== run rerun3`): t6a-screens 31/31 · t6b-screens 33/33 · ab-ui 86/86 · goods-receipt 25/25 · t6b-ux 14/14 · detail ✅ · editor ✅ · mobile 52/55 (J3 ที่เก็บไฟล์ — ตัดตามคำสั่ง เท่าเดิม) · เปิดภาพ t6a ที่เหลือแล้ว: d-gr-draft ไม่มีปุ่มหัวบันทึก/ตั้งเจ้าหนี้ ✓ · d-gr-list ไม่มีปุ่มนำเข้า ✓ · d-settings-advanced หัวตารางโครงการ/ศูนย์ต้นทุนตรง ✓ · d-doc-fx-draft-after · m-po-gr · m-report-dimensions (เลื่อนแนวนอน) · print-gr-th · print-tax-invoice-classic-en ✓ · (มีรอบ full ที่เผลอเริ่มเพราะ iso.sh ไม่ส่ง env ต่อ — หยุดที่ชุด detail · ชุดที่รันไปเขียวหมด)
- (เดิม) การแก้ Step 3 ยังไม่ได้ build/รันซ้ำ ⇒ ต่อ: build → server → รัน qc-acc-v2-t6a-screens · -t6b-screens · -ab-ui · -goods-receipt · -mobile · -t6b-ux · -detail · -editor แล้วเปิดภาพ t6a ที่เหลือ (d-doc-fx-draft-after · d-settings-advanced · m-po-gr · m-report-dimensions · print-*) + ยืนยัน GR draft ไม่มีปุ่มหัว
- รายการใหญ่ที่ไม่แก้: แถบ "เร็ว ๆ นี้" (e-Tax · bank feed) · หน้า PO ที่เจ้าของอนุมัติแทน ไม่บอกบนหน้า (อยู่ในประวัติ) · ตารางแม่แบบต่อชนิดบนมือถือแคบ

## คำสั่งต่อ
`ISO_MEM=14000M NODE_OPTIONS=--max-old-space-size=12288 bash scripts/iso.sh bash /tmp/shark-acc-qc/t67-merged/build.sh` → `systemd-run --unit=shark-acc-qc-3216 --collect -p MemoryMax=3G --working-directory=$PWD --setenv=PATH="$PATH" --setenv=HOME=/root bash /tmp/shark-acc-qc/t67-merged/start.sh` → `SUITES="…" bash scripts/iso.sh bash scripts/with-gate-lock.sh bash /tmp/shark-acc-qc/t67-merged/runall.sh` (strip.sh ตัดกุญแจทุกตัว) → หยุด unit
