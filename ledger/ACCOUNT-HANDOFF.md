# ส่งไม้ต่อ RUN บัญชี V2 ภาษี — 20 พ.ย. 2569 (weekly limit 99%)

อ่านไฟล์นี้ก่อน แล้วอ่านตารางสถานะท้าย `ledger/ACCOUNT-TAX-PLAN.md` และ `ledger/wo-notes/T67-MERGE-HANDOFF.md`

## สถานะ
- **อัปเดตหลังด่านรวม: 72/83** — ด่านรวมจบครบ (341f0c88c) · 20 พ.ย. build 3 + รันซ้ำ 8 ชุดหลังแก้ UI เขียว (mobile J3 ที่เก็บไฟล์ตามคาด) + ดูภาพครบ — **ไม่มีงานค้างในเครื่อง · พักรอเจ้าของ**
- (ก่อนด่านรวม) ตรวจรับปิดแล้ว **63/83** (T0–T5 ครบ · T7.1–T7.7 · T6.12) + `ACCOUNT-FIX-RUN` A/B ครบ
- ตรวจผ่านแล้ว **รอผลด่านรวม** อีก 9 ใบ: T6.1 T6.3 T6.4 T6.5 T6.6 T6.7 T6.8 T6.9 T6.11 (+ T7.9 ลด token ไม่อยู่ในยอด 83)
- ถ้าด่านรวมผ่าน = **72/83**
- ค้างที่ต้องรอเจ้าของ: T7.8 (รันโมเดลจริง ~84 บาท/รอบ ยังไม่อนุมัติ — ห้ามรันเอง) · T6.2 (เลือกช่องทาง a/b/c ใน `wo-notes/T6.2.md`) · T6.10 T6.13 (รอเอกสารใน `refs-owner/`)
- **เจ้าของสั่งพัก**: จบรวม+ด่าน → บันทึก → หยุด · ห้ามเปิดงานใหม่จนเจ้าของสั่ง

- **20 พ.ย. เจ้าของสั่ง "ทำตามแนะนำ"** → `wo-notes/OWNER-DECISIONS-1120.md` (ค่าเริ่มทิป REVENUE_VAT + รายงานภาษีขายรวมทิป · ใบแทน e-Tax วันที่ใหม่ · /tax ปี พ.ศ. · T7.8 ติดเครดิต OpenRouter หมด)

- **20 พ.ย. ค่ำ: T7.8 ปิดแล้ว → 80/83 (96%)** · เหลือ T6.2 T6.10 T6.13 (รอเจ้าของ) · `wo-notes/T7.8.md` ท้ายไฟล์ · งานทดสอบโมเดลเปิด/ตัวคัดแยก/ชุดข้อมูลเทรน = เลนเลขา `SEC-MODEL-TIERS-HANDOFF.md` · ก่อนขึ้น main เพิ่ม: เลนเลขาต้องรับการแก้ `src/lib/ai/{persona,service,skills,tools-account}.ts` (ยกชั้น SMART เทิร์นบัญชี · เพดานคำตอบ 4,096 ชั้น SMART ทุกงาน · ตีกลับ ask_clarify งานเอกสารบัญชี) + อัปเดตสแนปช็อต `qc-sec-s1.2` `qc-sec-s1.10` + รัน `qc-sec-*`

## ทรีและสาขา (ยังไม่ push อะไรเลย · ห้าม push main จนเจ้าของสั่ง)
- เลน 1 `/root/projects/shark-acc` · `session/account-fix` · ฐาน Neon ep-broad-cell-aob0keyx (`.env.qc`) · พอร์ต 3216
  - merge เลน 2 เข้าแล้ว: `67e1cfa9e` · ด่านรวมกำลังเดินตอนส่งไม้ → สถานะจริงดู `wo-notes/T67-MERGE-HANDOFF.md` + `git log` + `/tmp/shark-acc-qc/t67-merged/`
- เลน 2 `/root/projects/shark-acc-l2` · `wip/acc-t0` 5c2c6f386 · ฐาน ep-nameless-fire-aonrn8nk · พอร์ต 3217 · ตามหลังเลน 1 → เมื่อกลับมา: restore oracle 3 ไฟล์ → `git merge session/account-fix` (ff) → `acc-qc-migrate deploy` → db:generate → guard `qc` → reseed สะอาด

## งานถัดไปตามลำดับ
1. จบด่านรวม T6+T7 ตาม brief (collision 1–9 · ชุดเต็ม · โหมดเงา · typecheck ไม่ใช้แคช · เปิดดูภาพ ~33 ภาพที่ยังไม่มีใครดู) — ดูว่าค้างตรงไหนใน `T67-MERGE-HANDOFF.md`
2. ผู้คุมตรวจ log เอง → อัปเดตตาราง ledger เป็น 72/83 → ความจำ → tg 1 ครั้ง → พัก
3. เมื่อเจ้าของอนุมัติ: รัน T7.8 (`wo-notes/T7.8.md` มีคำสั่ง · ตั้ง `--max-cost-thb`) · T6.2 ตามทางที่เลือก · T6.10/T6.13 เมื่อมีเอกสาร

## กติกาเครื่อง (ฝ่าฝืน = session ตาย)
- งานหนักทุกอย่างผ่าน `scripts/iso.sh` + `scripts/with-gate-lock.sh` · typecheck `NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M` · build `next build --webpack` + `SHARK_TSC_PREBUILD_OK=1` · commit ผ่าน iso ห้าม `--no-verify`
- typecheck รอบสุดท้ายลบ `.next/types` + `tsconfig.tsbuildinfo` ก่อน
- ห้ามแตะ `.env` · ห้ามพิมพ์ `.env*` (ใน `.env.qc` มีคีย์ AI จริง → บังคับ `SHARK_AI_MOCK=1`) · ห้าม `pnpm neon:gc` · ห้ามมีอะไรออกนอกเครื่อง (อีเมล LINE ที่เก็บไฟล์ โมเดลจริง)
- ด่านแบบย่อในเลน · ชุดเต็มครั้งเดียวตอนรวม · Fable คุม/ตรวจ Opus ลงมือ · ตอบเจ้าของเป็นไทย · tg สั้นมี %

## ก่อนขึ้น main (ยังไม่ได้ทำ)
- ทุกเลน (POS SVC CRM member HR trips secretary) รัน `scripts/acc-ledger-guard-mode.mts qc` บนฐาน QC ของตัวเอง + ชุดของเลนในโหมด shadow (`wo-notes/T4.4-strict-proof.md` · ต้องมี qc-svc-h.5)
- ชุดเลนอื่นที่ต้องรัน: POS p1.6 p1.8 p1.9b p1.10 p1.10u-print p1.11 p1.13 p2.1 p2.9 p2.9b p2.13 p2.14 p3.5 p3.6 p4.3 p5.1 qc-pos-account qc-restaurant-pay visual-pos + ชุดโรงแรม · qc-member-m2.6 · qc-svc-d.3 qc-svc-b.* qc-booking-deposit · qc-pdpa · qc-public-links
- เลนเลขาต้องแก้ `qc-sec-s3a5` `qc-sec-s3a1-r2` `qc-sec-real` (ออกใบเสนอราคาจากแชท = ยืนยันสองขั้น) และรัน `qc-sec-*` · `qc-ai-analyst` AN-2.1/3.3 + `qc-ai-actions` AA-5 ล้มเป็นของ main (ชุดทดสอบล้าหลัง)
- T5.4 e-Tax: ไม่มีช่องทางส่งอีเมลจริง · PDF/A-3 ยังไม่ผ่านตัวตรวจ · ไฟล์เก็บใน DB

## คำถามรอเจ้าของ (ใช้ค่าแนะนำไปก่อนแล้วทุกข้อ)
ทิป (เงินรับฝาก) · เงินขาด/เกินกดลงเอง · สวิตช์เชื่อมระบบ 3 ตัวซ่อนไว้ · QR ขอใบกำกับบนใบเสร็จ · ปี พ.ศ. หน้า /tax · หนี้สูญได้คืนลงรายได้ทั้งก้อน · ออกแทนใบที่ส่ง e-Tax แล้ว = เตือน · แท็บตัดหนี้สูญซ่อนเมื่อว่าง · ส่งเอกสารต้องมีสิทธิ์สร้าง · WHT ค่าธรรมเนียมตลาดออนไลน์เตือนอย่างเดียว · ชุดเครื่องมือเลขาแบ่งย่อย (ตัวต่อภายนอกเห็น `/skills/account` เป็นแกน 14 ตัว)
