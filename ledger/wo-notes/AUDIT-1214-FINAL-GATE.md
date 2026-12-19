# AUDIT 1214 — ด่านรวมสุดท้าย (FINAL COMBINED GATE) บน rv2

ทรี `/root/projects/shark-acc` · branch `wip/acc-audit-1214-rv2` tip db53d296f (โค้ด = 6b1b37d4c · หลังจากนั้นมีแค่ข้อสอบ/บันทึก) · 3216 = build `4qrI303AA8xMvgts1tlvE` (build ของ RV2 18:45Z) · ไม่ build ใหม่ · ไม่ push · ฐาน QC `ep-broad-cell` เท่านั้น
หลักฐานทั้งหมด `/tmp/shark-acc-qc/audit1214/final/` — `SUMMARY.txt` (ทุกชุด 1 บรรทัด) · `logs/<ชุด>.<tag>.log` · `shadow-report.txt` `shadow-rows.json` · `pw/results.jsonl` + `pw/*.out` · ภาพ `shots/*.jpg` · ตัวรัน `run.sh` `run1.sh` `pwrun.sh` `pw/*.js`
ผู้ตรวจ: verifier (ไม่แก้โค้ดสินค้า) · **ไม่มี ORACLE-EDIT ในรอบนี้** (ไม่มีข้อตกที่เป็นข้อสอบล้าหลังจากการเปลี่ยนที่ตั้งใจ)

## 1. ผลชุดทดสอบ (รันจริงทั้งหมด · 19:25Z–20:51Z)
ลำดับ: reseed rc=0 → seed-member rc=0 → โหมดฐาน qc→**shadow** + ล้าง log → ชุดบัญชีเต็ม 198 ชุด + โมดูลอื่น 21 ชุด (ในหน้าต่าง shadow · `PGAPPNAME=<ชุด>`) → shadow-report → โหมดกลับ **qc** → audit-trail/shop-delete (โหมดปกติ · สองชุดนี้สลับ strict เอง) → KEEP 9 ชุด → visual 4 ตัว → fitness

| รอบ | ชุด | rc=0 | หมายเหตุ |
|---|---|---|---|
| final (shadow) | 198 (`qc-acc-v2-*` `qc-account-*` `qc-ai-*` ยกเว้น audit-trail/shop-delete + visual t4b t5b t7a t7b t7c t7d) | 191 | ไม่เขียว = baseline ทั้งหมด (ดู §2) |
| other (shadow) | 21 | 17 | สมาชิก 4 ชุด = baseline · qc-pdpa CRASH (ของ main — §2) |
| normal | audit-trail 67/67 · shop-delete 33/33 | 2 | |
| keep (KEEP=1) | 9 | 9 | |
| vis | t4b 24/24 · t5b 19/19 · t7a 15/15 · t7b 18/18 | 4 | เขียวหลัง KEEP ตาม baseline |
| fitness | 57/57 | 1 | |

- ข้อตรวจรวมจาก JSON_SUMMARY: **5390/5400**
- ชุดใหม่ของรอบ audit 1214: rv2 62/62 · a2 67/67 · b2 30/30 · r2 39/39 · s2a 65/65 · s2b 39/39
- ชุดที่เคยแดงใน A2 gate แล้วถูกแก้ใน m4: contact-profile 59/59 · products 100/100 · shop-delete 33/33 — เขียว
- ชุดที่ ORACLE-EDIT ใน RV2: expense-view 58/58 · write-docs 58/58 · inputvat (api) 13/13 — เขียว
- โมดูลอื่นบนฐานนี้: hotel-money 5/5 · hotel-refund 15/15 · hotel-public 15/15 · inventory-account 23/23 · ticket-money 6/6 · ticket-cancel 10/10 · clinic 8/8 · clinic-refund 13/13 · school 7/7 · school-refund 11/11 · public-links 11/11 · booking-deposit 18/18 · restaurant-pay 19/19 · pos-account 16/16 · payroll 19/19 · payroll-reverse 14/14
- typecheck/build: ไม่ได้รันซ้ำ (โค้ดเหมือน 6b1b37d4c ที่ RV2 typecheck 0 + build rc=0 แล้ว · ส่วนต่างหลังจากนั้นคือข้อสอบ 3 ไฟล์ซึ่ง tsx รันผ่านในรอบนี้)

## 2. ไม่เขียว + การตัดสิน
| ชุด | ข้อ | ตัดสิน |
|---|---|---|
| qc-acc-v2-attachments | CRASH อัปโหลด "ยังไม่ได้ตั้งค่าที่เก็บไฟล์" (18/19) | baseline (QC ไม่มี storage) |
| qc-acc-v2-mobile | J3 ×3 (54/57) | baseline (storage) |
| qc-acc-v2-schema | drift: unique index หอพัก (unitId, buildingId, kind, periodKey) (60/61) | baseline |
| qc-ai-actions | CRASH `Cannot read properties of null (reading 'id')` (11/12) | baseline ของ main (เหมือน A2 gate ทุกตัวอักษร) |
| qc-ai-analyst | AN-2.1 AN-3.3 (7/9) | baseline ของ main |
| qc-ai-growth | GR-2.1 + CRASH (4/6) | baseline ของ main |
| visual t4b/t5b/t7a/t7b (รอบ final) | rc=2 | baseline — เขียวในรอบ vis หลัง KEEP |
| qc-member-m2.6 / 2.7 / 2.8 / 2.10 | S1.1 S7.2 · S4.2 · S6.1 S7.1–S7.8 (22/31 เท่ากับ RV2) · S1.2 | baseline (เท่ากับ m3/m4/RV2 ทุก id) |
| **qc-pdpa** | CRASH `Do not know how to serialize a BigInt` (0/1) | **ไม่ใช่ของ branch นี้ — บั๊กจริงของ main**: `platform/pdpa.exportTenantData` (บรรทัด 49 `JSON.stringify` — ไม่ต่างจาก origin/main) ส่งออกแถว `Customer` ที่มี `spent12mSatang BigInt` (member.prisma:62 · มีใน origin/main ตั้งแต่ f3c0f49da Member v2) ⇒ "ส่งออกข้อมูลร้าน (PDPA)" ล้มกับทุกร้านที่มีลูกค้า · ชุดนี้ไม่เคยอยู่ในด่าน audit 1214 มาก่อน · แจ้งเลน main/platform |

**ไม่พบ regression ของรอบนี้ในชุดทดสอบ**

## 3. โหมด shadow (ACCOUNT-HANDOFF "ก่อนขึ้น main" · T4.4-strict-proof §2)
- รันบนฐาน QC ของทรีนี้ได้: `acc-ledger-guard-mode.mts shadow` → 219 ชุด → `shadow-report` → `qc` (ตรวจซ้ำตอนจบ: โหมด = qc)
- log 7,179 แถว · จำแนกด้วย `/tmp/shark-acc-qc/t5b/shadow/analyze.cjs`: FIXTURE_DELETE 7,109 · FIXTURE_UNLINK_REVERSAL 67 · อื่น 3 = `qc-acc-v2-journal` ×2 (scripts/qc-acc-v2-journal.mts:353 ตั้ง source/refType/refId ของฟิกซ์เจอร์) + `qc-acc-v2-buyer-taxid` ×1 (ย้อนวันที่ JV ฟิกซ์เจอร์ — รู้จักแล้วใน §5 เดิม) · 1 แถว DELETE `TenantDeletionLog` ของ a2 (ล้างฟิกซ์เจอร์ตาม tenantId)
- **จากเซิร์ฟเวอร์ (shark-server) = 0 · จากโค้ดแอปในชุด = 0** ⇒ ผ่านเกณฑ์
- ชุดของเลนอื่นในโหมด shadow ต้องรันบนฐานของเลนนั้น (ดู §4)

## 4. ชุดที่ต้องรันในเลนเจ้าของก่อนขึ้น main (รันจากทรีนี้ไม่ได้)
เหตุผล: ชุดเหล่านี้ล็อก host ของฐานเลนตัวเอง และฐานเลนยังไม่มี migration ของทรีนี้ — นับจากโฟลเดอร์ migration ของ worktree เจ้าของ (ทรีนี้ 280 โฟลเดอร์): shark-pos (QC4 `ep-frosty-lab` · `.env.qc4`/`scripts/qc4.sh`) ขาด 92 · shark-svc (`.env.qc-svc`/`scripts/qc-svc.sh`) ขาด 84 · shark-hr-merge (HR ใช้ `qc4Env` บังคับ QC4) ขาด 42 · shark-sec (`.env.qc-sec`) ขาด 83 · shark-trips ขาด 71 (+19 ของ trips เอง) ⇒ รันจากที่นี่ = ต้อง migrate ฐานของเลนอื่น — **ไม่ได้ทำ** (ไม่ได้เปิดไฟล์ env ใด ๆ)
- **POS** (ฐาน QC4): `qc-pos-p1.8 p1.12 p2.1 p2.9 p2.13 p3.4 p3.6` `qc-hf-tx` `qc-hf-o23` `qc-crm-c2.7` `qc-crm-buttons` + รายการ "ก่อนขึ้น main" (p1.6 p1.9b p1.10 p1.10u-print p1.11 p1.13 p2.9b p2.14 p3.5 p4.3 p5.1 qc-restaurant-pay visual-pos) — คาดว่าเปลี่ยน: บัตรของขวัญบนจุดขายรุ่นเดิม = แถวชำระ GIFT_CARD (MF4) · REST บัตรใช้มี VAT (B2 5e)
- **SVC/โรงแรม/หอ** (ฐาน qc-svc): `qc-svc-h.5` (คาด GL-1/2/3 เปลี่ยน — POS_CHARGE ของบิลเช็กเอาต์ = ON_BEHALF) + `qc-svc-d.* qc-svc-b.* qc-svc-h.7/8/9-e2e qc-svc-r0.6` ในโหมด shadow
- **HR** (QC4): `qc-hr-h3.6*` (ภ.ง.ด.1/1ก นับเฉพาะรอบ PAID ตามวันจ่ายจริง) · ชุด payroll หลังยกเลิกการเชื่อมสมุด (RV2 SF7) — `qc-payroll`/`qc-payroll-reverse` รันที่นี่เขียวแล้ว แต่ต้องรันซ้ำบนฐาน HR
- **เลขา** (ฐาน `ep-calm-flower`): `qc-sec-*` (ต้องแก้ `qc-sec-s3a5` `qc-sec-s3a1-r2` `qc-sec-real` ก่อน ตาม ACCOUNT-HANDOFF)
- **TRIPS**: ชุดลงบัญชีมัดจำ/ตั๋วของทรี trips

## 5. Playwright 412×915 (UA `… SharkApp/1.4.0` + ปุ่ม "L" ปลอม 62px ล่าง 18/ขวา 20 · ทีละเบราว์เซอร์ใต้ gate lock · ภาพ `shots/`)
รอบ: reseed + seed-member → ฟิกซ์เจอร์ (`pw/setup.mts`: ผู้ดูฝั่งจ่ายอย่างเดียว · ผู้ดูอย่างเดียว contact.view+product.view · คีย์ API ไม่มีผู้ออก · บัตรของขวัญ ฿200 ในร้านสมาชิก) → P1–P8 → cleanup → reseed สะอาด
ทุกหน้าที่เปิด: **ไม่มี pageerror · ไม่มี HTTP 5xx · ไม่มีเลื่อนแนวนอนระดับหน้า** (ยกเว้นข้อ console ของ /documents ข้างล่าง)

### ผ่าน
- **สลับโหมดง่าย/นักบัญชี (ข้อร้องเรียนเดิม)**: ใช้ได้จริงบน `/expense/new` `/docs/INVOICE/new` `/docs/QUOTATION/new` `/purchase/new` `/po/new` `/asset-buy/new` `/asset-po/new` `/deposit-payment/new` + ขั้น 2 ของ `/credit-note-received` `/debit-note-received` — aria-checked เปลี่ยน · แถว "ประเภทราคา" หาย/กลับ (3→0→3) · จำค่าข้ามการโหลดหน้า · ProductModal เนื้อหาต่างกันตามโหมด (668 vs 350 ตัวอักษร) — `p2-*-a/b.jpg` `p6-credit-note-received-step2.jpg`
  - `/docs/RECEIPT/new` `/purchase-tax-invoice/new` = หน้ารายการ + "สร้างได้จากการแปลงเท่านั้น" (ตั้งใจ) · ขั้น 1 ของ CN/DN = เลือกเอกสารอ้างอิง (ไม่มีสวิตช์ — ตั้งใจ)
- **ปุ่มหลักทำให้เกิดการเปลี่ยนที่เห็นได้**: 39 หน้าผ่าน (+ สร้าง/เพิ่ม → ฟอร์ม/แผ่น · /periods "เปิดงวดใหม่" → dialog · /audit "ตรวจใหม่" · /recurring "สร้างรอบที่ถึงกำหนด" → ข้อความผล · /accountant "เพิ่มความเห็น" ว่าง → ข้อความ "กรุณา…")
- **ไม่มีปุ่มใต้ L บนฟอร์มแก้ไข** ทุกฟอร์มข้างบน (ทั้งตอนหยุดและเลื่อนสุด)
- **หน้าใหม่รอบนี้**: รายงาน › รายการลงบัญชีที่ค้าง (`p3-postings.jpg` · ว่าง = "ไม่มีรายการค้าง" · ลิงก์จากหน้ารายงานมี) · ปิดเดือน ขั้น 7 POSTINGS "ไม่มีรายการค้าง" + "เปิดหน้า" → `/reports/postings` (`p3-month-close-postings.jpg`) · กล่อง ภ.ง.ด.1 รวม (`/tax?type=1&period=2026-09` · ส่วนเอกสาร + "สมุดนี้ยังไม่ได้เชื่อมระบบพนักงาน" + รวมที่ต้องยื่น — `p3-pnd1-combined.jpg`) · ตารางสิทธิ์ v3 มีแถว ผู้ติดต่อ ดู / สร้าง/แก้ไข และ สินค้า ดู / สร้าง/แก้ไข แยกกัน (`p5-permissions-matrix-table.jpg`) · ผู้ดูอย่างเดียว: /contacts /products 200 ไม่มีปุ่มเพิ่ม/แก้/นำเข้า/ปิดใช้งาน ทั้งหน้าและเมนู ⋯ · `?new=1` ไม่เปิดฟอร์ม · โปรไฟล์ผู้ติดต่อเปิดได้ไม่มีปุ่มแก้ · /settings/permissions และ /documents = 404 · ธง "ควรออกคีย์ใหม่" ที่คีย์ไม่มีผู้ออก (`p3-connections-reissue.jpg`) · หน้าหลักของผู้ดูฝั่งจ่ายอย่างเดียว ไม่มีการ์ดขายดี/ลูกค้า/รายได้ (เจ้าของมี) และ /docs/INVOICE = 404 (`p3-home-expense-only.jpg`) · จุดขายรุ่นเดิม สมาชิก + บัตร ฿200 → จอชำระ "จ่ายด้วยบัตรของขวัญ −฿200.00 · ต้องเก็บเพิ่ม ฿2,300.00" (`p3-pos-giftcard-pay.jpg` · ไม่ได้กดยืนยันขาย)
- **หน้าที่รอบ R2 ยังไม่ได้กด**: CN ฝั่งรับ — เลือก PC-2026-09-0005 → ขั้น 2 → ไม่เลือกเหตุผล = ช่องเหตุผลขึ้นกรอบแดง (ไม่บันทึก) → เลือกเหตุผล → บันทึกร่างได้ (`p7-cn-received-draft-saved.jpg`) · DN ฝั่งรับ ถึงขั้น 2 + สวิตช์โหมดใช้ได้ (ไม่ได้บันทึก) · เอกสารประจำฝั่งจ่าย (`/recurring/new?docType=EXPENSE`) เปิดได้ ไม่ติด L · ตั้งค่าแม่แบบพิมพ์ 18 ตัวเลือก ไม่ติด L · ตลาดออนไลน์ เปิดได้ (ไม่ได้สลับสวิตช์ — จะเปลี่ยนค่าตั้ง seed) · วิซาร์ดนำเข้าเอกสาร ดาวน์โหลดเทมเพลต `เทมเพลต-นำเข้าเอกสารรายรับ.csv` แล้วอัปกลับได้ · ชุดปิดบัญชี 2026-09 = zip 63,843 ไบต์ ชื่อไฟล์ไทยแบบ filename* · ฟอร์มขึ้นทะเบียนสินทรัพย์ (`/assets?add=1`) เปิดได้ไม่ติด L · กระทบยอดบนมือถือ: แถวจับคู่แล้วเปิดแผ่นที่มี "ยกเลิกการจับคู่" · แถวแนะนำมี "จับคู่ / สร้าง" · แถวรอจับคู่เปิดแผ่นได้ (`p6-reconcile-*.jpg`) · ฟอร์มเอกสาร: "เพิ่มเติม" / แท็ก / เพิ่มรายการ ตอบสนอง (`p5-extras-*.jpg`) · ส่วนลดทั้งใบ = `tot-discount-edit` ในกล่องยอด (ไม่ได้กด) · เรียง/ทำซ้ำบรรทัด ไม่ได้กด
- ซ้ำจากรายการ R2 ที่ 412: /periods ไม่มีเลื่อนแนวนอนระดับหน้า · /wht /cheque /finance/petty-cash /payment-files เปิดได้ไม่มี error

### พบ (ไม่ได้แก้)
1. **ปุ่ม/ลิงก์ท้ายหน้าอยู่ใต้ปุ่ม L เมื่อเลื่อนสุด** (main padding-bottom 40px < 80px ที่ L กิน · `data-in-app` ติดแล้ว) — ข้อร้องเรียนเดิมยังเหลือบนหน้ารายการ/ตั้งค่า (ฟอร์มแก้ไขผ่านแล้ว):
   - `/settings` ปุ่ม "บันทึกการตั้งค่า" (`p5-fabend-settings.jpg`)
   - `/settings/permissions?s=matrix` ปุ่ม `matrix-save-bottom` "บันทึก"
   - `/journal` ลิงก์หน้า ‹ › (`p5-fabend-journal.jpg`)
   - `/reports` ลิงก์ `reports-dbd` (`p5-fabend-reports.jpg`)
   - `/accountant` ลิงก์ "สิทธิ์ผู้ใช้งาน"
   - หน้าหลักบัญชี การ์ด `pinned-ledger-card` (5000 ซื้อสินค้า/ต้นทุนขาย) (`p5-fabend-home.jpg`)
   - POS จุดขายรุ่นเดิม: ปุ่ม `pos-pay-button` "ใช้สิทธิ์และรับชำระ" อยู่ใต้ L เมื่อเลื่อนสุด (เลน POS)
2. **ใบสั่งซื้อที่กด "อนุมัติ" จากฟอร์มรับสินค้าไม่ได้** — `/po/new` → อนุมัติ ⇒ audit `account.doc.issue` · สถานะ `AWAITING_PAYMENT` (ป้าย "รอชำระเงิน" บนใบสั่งซื้อ) ขณะที่แถบขั้นแสดง "อนุมัติแล้ว" · แผง "การรับสินค้าของใบสั่งซื้อนี้" แสดง "รับสินค้าได้เมื่อใบสั่งซื้ออนุมัติแล้ว" และไม่มีปุ่ม `t6-gr-create` (เงื่อนไข `doc.status === "APPROVED"` ใน `T6DocPanel.tsx`) ⇒ ทาง UI จากฟอร์มไปถึงใบรับสินค้าไม่ได้ (ทางที่ได้คือ ส่งอนุมัติ → `approvePurchaseOrder` ตามชุด goods-receipt G0) · **มีมาก่อนรอบนี้**: `approveDocAction` เรียก `issueExpenseDoc` สำหรับเอกสารฝั่งจ่ายตั้งแต่ a7441128d (ไม่ใช่ RV2) · ภาพ `p6-po-after.jpg` `p8-gr-section.jpg`
3. `/documents` (คลังเอกสาร): console error `ERR_NAME_NOT_RESOLVED` 2 รายการ — รูปไฟล์แนบของ seed ชี้ `https://qc-files.invalid/…` (สภาพ QC ไม่มี storage · ไม่ใช่บั๊กสินค้า)
4. `/payment-files`: สร้างไฟล์จ่ายไม่ได้จนกว่าจะตั้ง "แม่แบบไฟล์" ของธนาคาร (ไม่ได้ตั้ง — เปลี่ยนค่าตั้ง seed) · `/periods` ปิดงวด 2026-09 จากแถวไม่มีปุ่มปิด มีแค่ "ตรวจเช็กลิสต์" (สอดคล้องกับ "ติดข้อบังคับ") · ใบรวมจ่าย: seed ไม่มีใบ ⇒ ไม่ได้ทดสอบ "จ่ายใบรวมจ่าย" (เปิดฟอร์มสร้างได้ ไม่ติด L)
5. (เล็ก) ป้ายสถานะใบสั่งซื้อ "รอชำระเงิน" — คำไม่เข้ากับใบสั่งซื้อ (ตามข้อ 2)

## 6. สิ่งที่ไม่ได้ทำ/ข้อจำกัด
- ไม่ได้รันชุด POS/HR/SVC/เลขา/trips (เหตุผล §4) · ไม่ได้ typecheck/build ใหม่ (§1)
- Playwright: ไม่ได้กดยืนยันขายบนจุดขาย · ไม่ได้บันทึกค่าตั้ง/แม่แบบ/การจับคู่ · DN ไม่ได้บันทึก · ไม่ได้ปิดงวดจริง
- ไฟล์ untracked `ledger/wo-notes/AUDIT-1214-REVIEW3.md` เกิดระหว่างรอบนี้ (ไม่ใช่ของผู้ตรวจนี้) — ไม่ได้ commit
- ท้ายสุด: cleanup ฟิกซ์เจอร์ rc=0 · seed-member rc=0 · reseed บัญชีสะอาด rc=0 (21:31Z · systemId `cmxqn8e6b000487kzr425y1hg` · tenantId `cmxqn8e4x000087kz1mf72h47`) · โหมดด่านสมุด = qc · 3216 active (/login 200) · ไฟล์ oracle ที่ seed เขียนทับไม่ได้ commit
