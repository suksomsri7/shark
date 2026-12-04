# wo-notes · T1.9b (ตัวช่วยเปิดร้าน — จอ) · ผู้เขียนข้อสอบรอบ 0 (3 ธ.ค. 2569)

> ข้อสอบ `scripts/qc-trips-t1.9b.mts` (ใหม่) · ตัวช่วยเลน `scripts/trips-lane-t19.mts` (ORACLE-EDIT รอบ 0: เพิ่ม `T19B_FILES` + `t19bBudgetOk` + ตัวควบคุม)
> เขียนจากใบ T1.9 §2 (รอบ b) §3.4–3.5 §5 §7 §8.2 §8.3 §13 + มติผู้คุมรอบ 1–4 (P1–P11) + ภาพ 14ข · ยังไม่มีโค้ดจอ
> ผู้คุมตัดสินทุกข้อในส่วน A ก่อนผู้สร้าง r1 — ข้อสอบตั้งค่าตามคอลัมน์ "ข้อสอบตั้งไว้" ชั่วคราว

## A. จุดที่ใบ / มติ / ภาพ ขัดกัน หรือทดสอบตามตัวอักษรไม่ได้ (ผู้คุมตัดสิน)

| # | เรื่อง | หลักฐาน | ข้อสอบตั้งไว้ |
|---|---|---|---|
| A1 | §5 ให้คีย์เป็นทั้ง "ค่า" และ "มีคีย์ย่อย" ชื่อเดียวกัน — JSON ทำไม่ได้: `type.<KEY>` + `.hint` · `photos` + `.hint` `.first` · `import` + `.hint` · `trips.products.setupCta` + `.hint` | §5 แถว `type.<KEY>` `photos` `import` `setupCta` | TX-2 รับฐาน = `base` หรือ `base.label/title/text/name/cta` · คีย์ย่อย = `base.hint` หรือ `baseHint` หรือ `<parent>.hint.<last>` |
| A2 | ทะเบียนปุ่ม: สคีมา (t1.1 S-12) รับ roles แค่ `owner/editor/viewer` แต่จอตัวช่วยแยก เจ้าของ/ผู้จัดการ/STAFF | t1.1:344 · §3.2 | IV-1 บังคับ owner/editor/viewer · wo `T1.9` หรือ `T1.9b` — ถ้าต้องการ `manager` ต้อง ORACLE-EDIT t1.1 S-12 + t1.2/t1.3 S-8 (ตรวจทั้งไฟล์) |
| A3 | งบที่ใบไม่ให้ตัวเลข: `visual-trips.mts` "≤ +50" ไม่มีเลขลบ แต่ต้องแก้บรรทัดชนิด `Spec.mockup` (visual-trips.mts:51) เพื่อเพิ่ม `"14"` `"14b"` (= −1) · ทะเบียนปุ่ม ไม่มีตัวเลขเลย | §2 แถวสุดท้าย 2 แถว | งบชั่วคราว: visual-trips −2/+50 · ทะเบียนปุ่ม −0/+600 (แถวเดิมห้ามแก้ — IV-4) |
| A4 | **P4 ทำไม่ได้โดยไม่แตะบริการ (น่าจะต้องหยุดรายงานตาม P4)**: `SetupPreviewVM.cutoffText` เป็นไทยตายตัว (`onboarding-core.ts:131 cutoffTextOf` คืน "… วันก่อนเดินทาง") · VM ไม่มีค่าดิบของปิดรับ · `sellCtx` ล็อก locale "th" (`onboarding.ts:56`) · ค่าดิบที่จอมีคือแถว `trips.sell.cutoff` ใน `SetupVM.defaults` ซึ่งเป็นค่าระดับหน่วย (ไม่ใช่ของสินค้า) และเป็น `null` สำหรับผู้ไม่มีสิทธิ์ settings | P4 · §6 | PV-4 บังคับ "การ์ด en ไม่มีอักษรไทย + มี 18:00" — ผู้คุมเลือก: (ก) ยอมใช้ค่าจาก defaults ของหน่วย (ข) อนุญาตเพิ่ม `cutoff` ดิบใน `SetupPreviewVM` (แตะ onboarding.ts — นอกงบรอบ b) (ค) ยอมไทยในการ์ด en |
| A5 | ภาษาอังกฤษมีอักษรไทยจากทะเบียนที่ไทยอย่างเดียว: ป้ายช่องผู้เดินทางในการ์ดค่าเริ่มต้น (`TripsSettingsValues.tsx` paxGroups ใช้ `tableSpec.labelTh`) · รายชื่อสิทธิ์ใน `missingPerm {list}` (`permissionLabel` ไทยอย่างเดียว) | P3 · §5 `missingPerm` | UI-14 ตัดก้อน `trips-setup-defaults` ออกก่อนตรวจไทย · ไม่เรนเดอร์ missing-perm เป็น en — ผู้คุมยืนยันว่ายอมได้ |
| A6 | §8.2 นักล่า "STAFF ดูอย่างเดียว ⇒ ทุกปุ่มเขียนปิดพร้อมเหตุ" ขัด §3.2 (เปิดหน้าต้องมี settings.edit ∨ money ∨ product.edit · `loadSetupVM` ⇒ FORBIDDEN) | §3.2 แถวแรก · onboarding.ts:144 | UI-13 ตาม §3.2: product.view อย่างเดียว ⇒ ไม่มีฟอร์ม/ปุ่ม (TripsForbidden หรือ notFound) |
| A7 | ภาพ 14ข-3 ง3 (STAFF) ใช้ข้อความ `missingPerm` "ให้เจ้าของร้านหรือผู้จัดการทำขั้นนี้" แต่ §13ง3 + P11 ให้คีย์ใหม่ "ให้เจ้าของร้านหรือผู้จัดการตั้ง" | 14b-onboarding-3-pay ง3 | TX-7 บังคับให้มีคีย์ P11 · UI-8 ตรวจแค่ว่ามี `trips-setup-missing-perm` ในส่วนพร้อมเพย์ (ไม่ตรึงข้อความ) |
| A8 | ปุ่มรอง "ข้าม" ของขั้น 3: ภาพใช้ "ข้ามขั้นนี้" (`skipStep`) แต่ §13ง/P11 ให้ "ข้ามไปก่อน" · และ §3.5 ไม่มี testid ของปุ่มข้ามขั้น ⇒ P7 "ข4 ไม่มีปุ่มข้าม" ตรวจไม่ได้ | §3.5 · P7 · ภาพ 14ข-2/-3 | ไม่ตรวจ · เสนอ testid `trips-setup-skip-step` |
| A9 | `trips-setup-done` ภาพใช้ซ้ำ 2 ที่: ปุ่ม "เสร็จ: ไปหน้าสินค้า" (ขั้น 4) และหัว "ร้านพร้อมขายแล้ว" (?step=done) | 14b-4 · 14b-5 | UI-10/UI-12 ตรวจแค่ "มี" ทั้งสองที่ |
| A10 | รูปตัวแปรใน testid: `trips-setup-default-<key>` ภาพใช้คีย์ค่าตั้งเต็ม (`trips-setup-default-trips.sell.cutoff`) · `trips-setup-type-change-<key>` ไม่ระบุ | ภาพ 14ข-1/-2 | ข้อสอบใช้คีย์ค่าตั้งเต็มทั้งสอง (UI-3) |
| A11 | การ์ดลองเป็นลูกค้าในภาพมีป้าย "รอบตัวอย่าง" และวันที่ "ศ. 4 ธ.ค. 2569" — ไม่มีคีย์ใน §5/P11 | 14b-4 จ4 | ไม่ตรวจ — ผู้คุมอนุญาตคีย์เพิ่มหรือตัด |
| A12 | แถว "ใบเสร็จ/ใบกำกับ" ในภาพ = "ออกเอกสารรับเงินทุกงวด รวมมัดจำ" — อ่านได้ว่า "ระบบออกให้" (X-9 ห้าม) | 14b-1 · X-9 · P3 | ไม่ตรวจข้อความแถวนี้ |
| A13 | หมายเหตุใต้ตารางยกเลิกในภาพ "…ตั้งผ่อนกว่านี้ (เช่น ฟรีถึง 48 ชม.)" — §5 ห้าม "ระยะเวลาคืนเงิน" | 14b-1 · §5 | คำต้องห้ามของข้อสอบไม่จับวลีนี้ (TX-5) — ผู้คุมตัดสิน |
| A14 | ความสูงแถวรายการทำต่อที่ 390: §13ฉ ≥ 44px · ภาพ ≥ 48px | 14b-5 | งานนักล่า/ภาพ |
| A15 | P11 ไม่ให้ชื่อคีย์ ⇒ ข้อสอบหาจากเนื้อความใต้ `setup.*` (TX-7 · UI-11) · "หัวส่วน LINE" ไม่มีวลีให้หา ⇒ ไม่ตรวจ | P11 | ตามนั้น |
| A16 | `NO_PRICE` (มติ E4) ไม่อยู่ในรายการ §3.3 แต่อยู่ใน `SETUP_ERROR_CODES` | onboarding-core.ts:14 | TX-2 บังคับ `setup.err.NO_PRICE` ด้วย (§5 "ทุกรหัส") |
| A17 | **สัญญาที่ข้อสอบตรึงเพื่อทดสอบโดยไม่มีเบราว์เซอร์** (P4 P8 P9 อยู่หลังการกดปุ่ม): `SetupParts.tsx` ส่งออก `SetupPreviewCard({ preview })` (ห่อด้วย `trips-setup-preview`) และ hook `useSetupErrText()` ⇒ `(out) => string` (แบบ `useBkFailText`) · หน้า `setup/page.tsx` บาง: ไม่ใช้ `next-intl/server` ไม่มี async server component ซ้อน (ยกเว้น `<TripsForbidden />` ที่คืนตรง ๆ) | หัวไฟล์ข้อสอบ | ผู้คุมอนุมัติ/ให้ชื่ออื่น |
| A18 | กล่องว่างของหน้าสินค้า: ใบให้ ≤ +6/−0 ⇒ ห้ามแก้บรรทัด `<p data-testid="trips-product-empty">` เดิม — ปุ่มต้องอยู่ใน `<p>` หรือเพิ่มบรรทัด fragment ใหม่ · เงื่อนไขแสดง "counts ทุกสถานะรวม ARCHIVED = 0 ∧ ไม่กรอง (q/type/archived)" | §1.0 M-1 · ProductsScreen.tsx:67 | S-2: ทุกบรรทัดที่เพิ่มต้องอยู่ในกิ่งว่าง (`list.items.length === 0 ? … ) : (`) หรือมี `canSetup` · EN-2 ตรวจหน่วย ARCHIVED-only · `?archived=1` · `?q=` |
| A19 | ค่าบูลีนของ data-* | §3.5 ไม่ระบุ | ตรึง `"true"`/`"false"` (การ์ดที่เปิดต้องมี `data-disabled="false"` · UI-2) |
| A20 | ช่องฟอร์ม: ข้อสอบคาดว่าทุก `trips-setup-f-*` มี `<input>` อยู่ข้างใน และ `f-from` มี `value="YYYY-MM-DD"` (พรุ่งนี้ตามเวลาไทย) | X-16 | UI-5 |
| A21 | ฉาก `setup-step2-en` (§8.3) ไม่มีภาพอังกฤษให้เทียบ (14ข วาด en เฉพาะ ก และ ง) | §13 หัว · §8.3 | ผู้คุมดูเองโดยไม่มีคู่ MOCKUP |
| A22 | หน้าขั้น 1 ของหน่วยที่มีโปรไฟล์: ภาพ ก ใช้หัว "ระบบจะตั้งให้จากแม่แบบ" (P11) แต่ภาพ ก3 (ขั้น 1 เหมือนกัน) ใช้ `defaults.title` "ระบบตั้งให้แล้วจากแม่แบบ" | 14b-1 ก · ก3 | ไม่ตรวจข้อความหัว |
| A23 | ตัวช่วยเลน `fromT19Lane` นับไฟล์รอบ b เฉพาะที่ **commit แล้ว** และอยู่ในงบ — builder ไม่ commit ⇒ ข้อขอบเขตของใบอื่นจะแดงจนผู้คุม commit งาน r1 | trips-lane-t19.mts:87 | ตามเดิม (แบบเดียวกับรอบ a) |

## B. ข้อสอบเดิมที่คาดว่าจะแดงเมื่อรอบ b ลง (ยังไม่แก้ · แผน ORACLE-EDIT)

| ไฟล์:บรรทัด | ข้อ | ทำไมแดง | ORACLE-EDIT ที่วางแผน |
|---|---|---|---|
| `scripts/qc-trips-t1.9.mts:443–455` | S-1 | `allowed = A_FILES` เท่านั้น (:445) · `changedFiles()` (:435) กรองแค่ T1.8/W1.4b2 ⇒ ไฟล์จอรอบ b ทั้งหมด "นอกขอบเขต" | ไฟล์ใน `T19B_FILES` ที่ `t19bBudgetOk` ไม่นับ (งบ/ขอบเขตของรอบ b ตรวจใน t1.9b S-1) · ข้อความหัวข้อ "ไฟล์จอรอบ b ยังไม่อนุญาต" ⇒ "รอบ b ตรวจที่ t1.9b" |
| `scripts/qc-trips-t1.9.mts:462–466` | S-4 | :465 บังคับ `ProductsScreen.tsx` ตรงกับ session/trips | ตัด ProductsScreen ออกจากรายการ (t1.9b S-2 คุมจุดแก้) · คง `trips/layout.tsx` |
| ข้อสอบที่กรองด้วย `fromT19Lane` (t0.x · t1.1 S-14 · t1.2 · t1.3 S-10/S-? · w1.1 · w1.2 S-10 · w1.2b S-1 · w1.3 · w1.4 S-1/S-2 · w1.4b S-1–S-3 · w1.4b2 S-1–S-3 · a1.x) | ขอบเขต | ไม่ควรแดง — ตัวช่วยเลนรับไฟล์รอบ b ที่ commit แล้วและอยู่ในงบ (ORACLE-EDIT รอบ 0 ของตัวช่วย) · ถ้าแดง = ไฟล์ยังไม่ commit/เกินงบ | — |
| `scripts/qc-trips-t1.1.mts:337` S-12 · `qc-trips-t1.2.mts:329` S-8 · `qc-trips-t1.3.mts:400` S-8 | ทะเบียนปุ่ม | ตรวจแถวผี/สคีมา "ทั้งไฟล์" ⇒ แดงถ้าแถวใหม่ใช้ role อื่น (A2) หรือ testid ไม่มีในซอร์ส | ไม่วางแผนแก้ (ข้อสอบนี้ IV-1/IV-3 บังคับเงื่อนไขเดียวกัน) |
| `scripts/qc-trips-t1.1.mts:329` S-11 | เมนูหน่วย | regex `TRIPS: [ …≤400… /trips/products …≤400… /trips/settings` — เพิ่มบรรทัดเดียวไม่ควรเกิน | ไม่วางแผนแก้ |

## C. ข้อของข้อสอบนี้ (กลุ่ม · ระดับ)
- **PC** 1–6 ตัวควบคุม: ฟิกซ์เจอร์ · เครื่องเรนเดอร์หน้า (หน้าสินค้าเดิม + TripsForbidden) · เครื่องเรียก action · ลายนิ้วมือ/ตัวนับ SQL · ตัวตรวจ ICU/ไทย/คำต้องห้าม · ไม่มีคำขอออกนอกเครื่อง
- **S** 1 ขอบเขต+งบรอบ b (ตัวควบคุม 2 ชั้น: ตัวจัดกลุ่ม + เส้น git จริงจากก่อน T1.9a ⇒ แดง) · 2 ProductsScreen แตะเฉพาะจุด (ตัวควบคุมบนซอร์สจริง) · 3 ตัวช่วยเลน = ตาราง · 4 ห้ามแตะ
- **SC** 1–4 กติกาโค้ดจอใหม่ (ไม่ลาก db/facade · หน้าบาง · token sessionStorage + try · ขั้น 2 ไม่เรียก applySetupType · ไม่มีไทยตายตัว/คำต้องห้ามในซอร์ส)
- **TX** 1–9 ข้อความ: th=en · คีย์ §5 ครบ (+ err ทุกรหัส) · en ไม่มีไทย · ICU + plural · คำต้องห้าม · err เฉพาะ · คีย์ P11 (หาจากเนื้อความ รวมคำเตือน otherActiveProducts) · ป้าย 12 แถว · ความหมายหลัก
- **UI** 1–15 หน้า `/trips/setup` (เรนเดอร์ server page จริงด้วย session จริง): testid ในซอร์ส · ขั้น 1 (การ์ด/ขั้น/ข้าม) · การ์ดค่าเริ่มต้น (P2 P3 · differs · section) · ไม่มีโปรไฟล์/ผู้จัดการ · ขั้น 2 ฟอร์มว่าง (X-14 X-15 X-16 m-11) · STAFF ขาดราคา (P7) · ทริปค้าง/มีทริป (P6) · ขั้น 3 สองสถานะ + STAFF (D-6 PDPA) · ขั้น 4 ไม่มีผู้รับ (D-8 · todo) · ขั้น 4 มีผู้รับ + คำเตือน E5/P11 + contact · done · ด่านเข้า · en ไม่มีไทย · P8 ไม่มีรหัสดิบ
- **EN** 1–4 ปุ่ม `trips-product-setup` (แสดง/ไม่แสดง 5 กรณี · en · loadSetupGate)
- **NV** 1–3 UNIT_NAV · redirect `/trips` (ว่าง ⇒ setup · ARCHIVED/มีสินค้า ⇒ products) · `/trips/products` ไม่ redirect
- **AC** 1–3 ด่านชั้น action §3.2 (none · STAFF ขาดราคา · ผู้จัดการขั้น 1 · STAFF พร้อมเพย์ · STAFF ดูเปิดขาย) — ไม่มีแถวเปลี่ยน
- **PV** 1 P9 action ลองเป็นลูกค้า: ลายนิ้วมือทุกตาราง = เดิม · 0 คำสั่งเขียน · 3–4 การ์ด (P4 P9) th/en
- **ER** 1–2 P8: ทุกรหัส ⇒ err.<รหัส> · รหัสนอกรายการ ⇒ err.BUSY ไม่มีรหัสดิบ
- **IV** 1–4 ทะเบียนปุ่ม: สคีมา · ครอบ §3.5 · ไม่มีแถวผี · แถวเดิมไม่ถูกแก้

## D. ฉากภาพ / แถวทะเบียนที่จะตรวจ (ไฟล์ของผู้สร้าง — ข้อสอบรอบนี้ไม่แก้)
- `scripts/visual-trips.mts`: `Spec.mockup` เพิ่ม `"14"` `"14b"` · ฉาก §8.3 ครบ 16 ฉาก (1440 + 390 อัตโนมัติ) และคู่ภาพ:
  `products-empty-setup` ↔ 14b-6 · `setup-step1` `setup-step1-confirm` `setup-step1-manager` ↔ 14b-1 (ก · ก3 · ก2) · `setup-step2` ↔ 14b-2 **ข0** (P10 · กรอก เกาะราชาใหญ่ … 3,500 · 24 · 08:00–16:30 · ทุกวัน) · `setup-step2-en` (ไม่มีภาพคู่ — A21) · `setup-step2-pending` ↔ 14b-2 ข2 · `setup-step2-partial` ↔ 14b-2 ค ·
  `setup-step3-empty` `setup-step3-exists` `setup-step3-staff` ↔ 14b-3 ง1 ง2 ง3 · `setup-step4` `setup-step4-contact` `setup-step4-open` `setup-preview` ↔ 14b-4 จ1 จ2 จ3 จ4 · `setup-done` ↔ 14b-5
  — ตรวจในด่านภาพของผู้คุม (คู่ MOCKUP|RENDER) + ข้อสอบรอบถัดไปถ้าผู้คุมให้เพิ่มข้อ "visual-trips มีฉากครบ" (แบบ t1.1 S-13)
- `scripts/trips-ui-inventory.json`: แถว page `/app/u/[unitSlug]/trips/setup` สำหรับ testid ตายตัว 37 ตัวของ §3.5 + แพตเทิร์น `trips-setup-step-*` `trips-setup-type-*` `trips-setup-type-change-*` `trips-setup-f-weekday-*` `trips-setup-default-*` `trips-setup-todo-*` + แถว `trips-product-setup` บน `/app/u/[unitSlug]/trips/products` · wo `T1.9`/`T1.9b` · roles ⊆ owner/editor/viewer (A2) · แถวเดิมไม่แตะ (IV-1–IV-4)

## E. ผลรันรอบ 0 (ก่อนมีจอ · 3 ธ.ค. · iso + qc-trips.sh + gate-lock)
- รัน 3 ครั้ง (ข้อสอบพังเอง 2 ครั้งแรก — ตัวควบคุม PC จับได้ ไม่มีข้อจริงเขียวผิด):
  1. `scratchpad/t1.9/qc-t19b-r0a.log` — ไม่ได้ตั้ง `globalThis.AsyncLocalStorage` ก่อนโหลด next ⇒ PC-2 PC-3 พัง (AC/PV-1 แดงตาม) · แก้: ตั้งต้นไฟล์ (แบบ w1.4b2:47)
  2. `scratchpad/t1.9/qc-t19b-r0b.log` — `TripsForbidden` เป็น async server component เรนเดอร์ด้วย renderToStaticMarkup ไม่ได้ ⇒ PC-2 พัง · แก้: หน้าคืน `<TripsForbidden />` ⇒ ใส่เครื่องหมายแทน
  3. `scratchpad/t1.9/qc-t19b-r0c.log` — **ผ่าน 13/22 · notBuilt 9 (S-2 SC-0 TX-0 UI-0 EN-0 NV-0 PV-0 ER-0 IV-0) · broken 0 · แดงอื่น 0** · ฟิกซ์เจอร์ค้าง 0
- ข้อที่เขียวก่อนมีจอ (เหตุผล): PC-1–6 ตัวควบคุม · S-1 ขอบเขต (ยังไม่แตะไฟล์ใด + ตัวควบคุม 2 ชั้นพิสูจน์ว่าแดงได้) · S-3 ตารางตัวช่วยเลน = ตารางข้อสอบ · S-4 ห้ามแตะ (ยังไม่มีการแตะ + ตัวควบคุมตัวจับ) · AC-1–3 ด่านชั้น action ของ T1.9a ที่จอเรียก (ข้อถดถอย — ต้องเขียวต่อหลังรอบ b) · PV-1 P9 ของเส้น action ลองเป็นลูกค้า (T1.9a · ส่วนของจอ = PV-3/PV-4 ยัง notBuilt)
- `pnpm fitness` 54/54 (`scratchpad/t1.9/fitness-t19b-r0.log`)
- ยังไม่ได้ตรวจในรอบนี้: ข้อทั้งหมดในกลุ่ม SC TX UI EN NV PV(3–4) ER IV ยังไม่เคยรันกับจอจริง — ผู้สร้างเจอข้อแดงที่น่าจะเป็นของข้อสอบ ⇒ รายงานพร้อมหลักฐาน ไม่แก้ข้อสอบ

---

# ส่วนผู้สร้าง รอบ 1 (3 ธ.ค. 2569 · กิ่ง `wip/trips-t1.9` · commit adea05ee4 + d02a38d61)

## F. สิ่งที่สร้าง
- หน้า `trips/setup/page.tsx` (บาง: requireUnit → loadSetupVM → `<SetupWizard>` · FORBIDDEN ⇒ `<TripsForbidden />` · BUSY ⇒ throw ให้ขอบเขตผิดพลาด · อื่น ⇒ notFound · `?step=` `?pick=`)
- `SetupWizard.tsx` กรอบ + แถบ 4 ขั้น (P5) + การ์ดค่าเริ่มต้น 12 แถว (P3 · พับที่ 390) + ตัวจัดรูปค่า + token sessionStorage `trips-setup-token:<unitId>` (ห่อ try · อ่านไม่ได้ ⇒ token ในหน่วยความจำของฟอร์ม · ล้างเมื่อ `complete`)
- `SetupStepType.tsx` ขั้น 1 + แถวการ์ด (ใช้ซ้ำที่ขั้น 2 แบบลิงก์ `?step=1&pick=`) + กล่องยืนยัน P1 (ทุกคีย์ของ `details.changes` รวม agency)
- `SetupStepProduct.tsx` ขั้น 2 (ฟอร์ม · ทริปค้าง · มีทริปแล้ว · ขาดสิทธิ์ P7 · กล่องสร้างไม่ครบ ค · แถบสำเร็จ ข5)
- `SetupStepPay.tsx` ขั้น 3 (พร้อมเพย์ ง1–ง3 · LINE 3 สถานะ) + ชิ้นท้ายของขั้น 2 (แถวรูป/Excel · การ์ดล่าง 3 ใบ) — ย้ายมาเพราะงบ 220 ของ SetupStepProduct
- `SetupStepLink.tsx` ขั้น 4 + `?step=done` (ลิงก์ · คัดลอก · QR · เปิดรับจอง + เหตุที่ปิด · ช่องทางติดต่อ · คำเตือน E5 · ลองเป็นลูกค้า · รายการทำต่อ)
- `SetupParts.tsx` ส่งออก `SetupPreviewCard({ preview })` + `useSetupErrText()` (R2) + รายการทำต่อ + กล่องสร้างไม่ครบ + แถบปุ่มล่าง (sticky ที่จอเล็ก) + Notice + ขั้นบันไดคืนเงิน
- ทางเข้า: ปุ่ม `trips-product-setup` ในกล่องว่าง (ProductsScreen +5/−0 · `canSetup` ส่งผ่าน `Object.assign(list.vm, …)` จาก `loadSetupGate` ในหน้าสินค้า ⇒ ไม่แก้บรรทัดเดิมของ ProductsScreen/หน้า) · `UNIT_NAV.TRIPS` +1 · redirect `/trips` เมื่อหน่วยไม่มีสินค้าสถานะใดเลย (รวม ARCHIVED) ∧ canSetup
- R1: `cutoffRawOf` (onboarding-core +9) · `SetupPreviewVM.cutoff` (onboarding.ts +4 · import แยกบรรทัดเพื่อไม่แก้บรรทัดเดิม) — `cutoffText` คงเดิม
- ทะเบียนปุ่ม 46 แถว (37 ตายตัว + 6 แพตเทิร์น + `trips-setup-skip-step` + `trips-setup-done-title` + `trips-product-setup`) · roles: owner/editor (ผู้จัดการ) · viewer = hiddenFor (เข้าไม่ได้ — ดู G7)
- ฉากภาพ `t1.9b` 16 ฉาก (ดู G8)

## G. จุดเบี่ยง / ข้อสงสัย (ผู้คุมตัดสิน)
1. **งบข้อความเกิน:** `src/messages/{th,en}/trips.json` +245/−0 ต่อไฟล์ (งบ ≤ +170) — คีย์บังคับของ §5 + err 20 + P11 + R3 `.label` เขียนแบบเดิมของไฟล์ (1 คีย์ต่อบรรทัด) แล้วได้ 245 · ไม่บีบหลายคีย์ลงบรรทัดเดียว ⇒ t1.9b S-1 จะแดงที่งบเมื่อข้อ R1 ผ่าน · ขอมติงบ (หรือยอมรูปออบเจกต์บรรทัดเดียวแบบ `bk.kind` ที่มีในไฟล์แล้ว)
2. **R1 vs ข้อสอบ:** t1.9b S-1/S-4 แดงเพราะแตะ `onboarding*.ts` (ข้อสอบยังไม่มีข้อยกเว้น R1) · t1.9 S-1/S-4 แดงตามแผน ORACLE-EDIT ที่ R10 อนุมัติแล้ว (§B)
3. **t1.1 S-9 แดง (ข้อสอบเดิม — ไม่มี ORACLE-EDIT รองรับ):** regex `SETTING_KEY_RE` จับ (ก) คีย์สิทธิ์ `"trips.price.edit"` ใน SetupStepProduct (กลุ่ม `price` ซ้ำชื่อกลุ่มค่าตั้ง — จับผิดตัว) (ข) ตัวจัดรูป 12 แถวของการ์ดค่าเริ่มต้นใน SetupWizard ที่ต้องแยกตามคีย์ค่าตั้ง (VM ส่งค่าดิบตามคีย์ · อ่านอย่างเดียว ไม่เขียน) — ไม่เลี่ยงด้วยการแปลงชื่อคีย์ (จะเป็นการเขียนโค้ดเอาใจข้อสอบ) · ขอ ORACLE-EDIT ยกเว้นไฟล์ Setup* หรือมติให้ VM ส่งชนิดการแสดงผล (แบบ fieldViews) ในใบถัดไป
4. **QR:** ใช้ไลบรารี `qrcode` ตรง (ตัวเดียวกับ `QrCode`) แทนคอมโพเนนต์ `components/qr-code.tsx` เพราะคอมโพเนนต์นั้นมีไทยตายตัว ("กำลังสร้าง QR…" · alt "QR รับบัตรคิว") ⇒ จออังกฤษมีไทย · alt ของเรา = `setup.link.title`
5. **หลังสร้างทริปในขั้น 2:** อยู่ขั้น 2 แสดงแถบ ข5 ("สร้างรอบแล้ว {n} รอบ…" n จริง) + แถวรูปกลายเป็นลิงก์ แล้วปุ่ม "ต่อไป: รับเงิน" เป็นลิงก์ไปขั้น 3 (ไม่ข้ามไปเองทันที — ไม่งั้นไม่เห็นจำนวนรอบจริงตาม X-15)
6. **ทำต่อทริปค้าง (ข2):** แสดงช่องราคาเฉพาะเมื่อขาด PRICE (หรือ T28 = null) · ถ้าไม่ขาด ส่ง `adultPriceSatang: 1` เพราะ zod บังคับ ≥ 1 แต่บริการคงราคาฐานเดิม (E4 priceKept) — ⚠️ ถ้าราคาฐานถูกลบระหว่างโหลดหน้ากับกด จะเขียนราคา 1 สตางค์ · เสนอ: บริการรับ `adultPriceSatang: null` เมื่อ resume (ใบถัดไป)
7. **R7 ทำไม่ได้โดยไม่แตะบริการ ⇒ หยุดส่วนนี้:** ผู้มีแค่ `trips.product.view` ได้ `FORBIDDEN` จาก `loadSetupVM` (ด่าน §3.2 แถวแรกในบริการ) ⇒ ไม่มี VM ให้แสดงหน้าแบบปุ่มปิด · ตอนนี้หน้าแสดง `TripsForbidden` (UI-13 เขียว) · ถ้าต้องการตาม R7 ต้องเปิดด่าน loadSetupVM ให้ product.view (นอก R1)
8. **ฉากภาพ:** เรียงลำดับและเขียนฐานเลนจริง (เลือก ร้านดำน้ำ → กรอก → สร้างทริป → ตั้งพร้อมเพย์ 0812345678 → เปิดรับจอง) ⇒ รันครั้งเดียวบน seed ใหม่ · เพิ่มฉาก `setup-step2-created` (ข5 · ทำให้มีทริปให้ขั้น 4) · `setup-step2-partial` ไม่มีฉากอัตโนมัติ (ต้องฉีดล้ม — งานนักล่า) · `mintSession` หาผู้ใช้ใน SHOP_KATA ด้วย (คุกกี้ร้านยังเป็นร้าน DIVE แต่ getAuth ตกไปสมาชิกภาพแรกของผู้ใช้ = ร้านกะตะ)
9. **R8 แถวใบเสร็จ:** แสดง `labelTh` ของทะเบียน "ออกเอกสารรับเงินทุกงวด รวมมัดจำ" (ค่า true) / "<ป้าย>: ปิด" (false) — ⚠️ อ่านได้ว่า "ระบบออกให้" (ชน X-9 ตามที่ A12 ทัก) · และเป็นไทยบนจออังกฤษ (ทะเบียนไทยอย่างเดียว — นอกสองแหล่งที่ R6 ยกเว้น) · เช่นเดียวกับป้าย/ค่า enum ของคีย์นอก 12 แถวในกล่องยืนยัน P1 (ป้ายทะเบียน)
10. **การ์ดล่างใบที่ 3 ของขั้น 2:** หัว "หลังเปิดร้าน" (P11 · TX-7) แทน "ทำต่อเมื่อพร้อม" ในภาพ ข0 (เนื้อการ์ดขึ้นต้นด้วย 'รายการ "ทำต่อเมื่อพร้อม"' อยู่แล้ว)
11. **หัวการ์ดค่าเริ่มต้น (A22):** ขั้น 1 = "ระบบจะตั้งให้จากแม่แบบ …" · ขั้น 2 = `defaults.title` "ระบบตั้งให้แล้วจากแม่แบบ …" · ชื่อแม่แบบใช้ `type.<KEY>.label` ตามภาษา (ไม่ใช้ `labelTh` ของทะเบียน)
12. **ปุ่มเปิดรับจองปิด:** `data-blocked` = NO_PERM → NO_RECEIVER → NO_FUTURE_DEPARTURE → NO_PRICE (ลำดับตรวจ) + ข้อความเหตุ · NO_RECEIVER มีลิงก์ "ตั้งพร้อมเพย์ ›" ไปขั้น 3 · หลังเปิดแล้วไม่มีปุ่มปิดกลับ
13. **?pick= (X-14):** หน้า ขั้น 1 ทำเหมือนกดการ์ดครั้งเดียว (เรียก action ไม่ส่ง confirmChange ⇒ CONFIRM_REQUIRED ขึ้นกล่อง) แล้วลบ pick ออกจาก URL · เฉพาะเจ้าของ · ผู้อื่นไม่มีผล
14. agency `FAILED` ⇒ แสดง err.BUSY ใต้การ์ด · กดการ์ดเดิมซ้ำ = ลองใหม่ (upsert ปลอดภัย)
15. ช่องเวลาเป็นช่องข้อความ placeholder 08:00 / 16:30 (X-16) รับ 8:00 · 0800 · 08.00 · ช่องราคาไม่มี "฿" (อักษร ฿ อยู่ในช่วง Unicode ไทย — ข้อสอบนับเป็นอักษรไทย) · ยอดรวมในการ์ดตัวอย่างใช้ `settings.view.baht`
16. ไม่มีหัวส่วน LINE (P11 อนุญาตแต่ภาพไม่มี) · ขั้น 2 จอใหญ่: แถบปุ่มอยู่ใต้คอลัมน์ฟอร์ม (นอกกรอบการ์ดฟอร์ม) — เพื่อให้จอ 390 ปุ่มติดล่างทั้งหน้า
17. หน้าสินค้าเรียก `loadSetupGate` เพิ่ม 1 ครั้ง · `/trips` เรียก `loadProductListVM(includeArchived)` + `loadSetupGate` ก่อน redirect

## H. ข้อความที่ผู้สร้างเขียนเอง (ไม่อยู่ใน §5 ตรงตัว — ให้ผู้คุมตรวจ)
| คีย์ `trips.setup.*` | ไทย | อังกฤษ |
|---|---|---|
| skipNow | ข้ามไปก่อน (R8) | Skip for now |
| pending / pendingCta (แยกจาก §5 คีย์เดียว) | ทริป {name} ยังขาด: {list} · เติมให้ครบด้วยตัวช่วย | {name} is still missing: {list} · Finish it with the setup helper |
| missingPerm / missingPermList (แยกบรรทัดตามภาพ) | ให้เจ้าของร้านหรือผู้จัดการทำขั้นนี้ · สิทธิ์ที่ยังไม่มี: {list} | Ask the owner or a manager to do this step · Missing permissions: {list} |
| doneTitle · afterTitle | ร้านพร้อมขายแล้ว · หลังเปิดร้าน | Your shop is ready to sell · After you open |
| type.<KEY>.hint (en) | (ไทยตามภาพ) | Day trips + courses · certification level and gear sizes · risk acknowledgement / Hotel pickup · adult/child prices · minimum to depart / Deck plan · cabins · deposit + instalments · passport details / Time slots · single tickets · gate scanning |
| defaults.willSet · defaults.fold | ระบบจะตั้งให้จากแม่แบบ "{name}" · ระบบจะตั้งให้ {n} ข้อ | Will be set up from the "{name}" template · {n} setting(s) set up for you |
| defaults.ladderNote (R8) | ตามประกาศธุรกิจนำเที่ยว · ร้านเดย์ทริปส่วนมากตั้งผ่อนกว่านี้ | Follows the tour-business notice · most day-trip shops set gentler terms |
| rows.* (7 ป้าย · ไทยตามภาพ) | ช่วงอายุเด็ก · ร้านยกเลิกรอบ · ข้อมูลผู้เดินทาง · เอกสารก่อนเดินทาง · ใบเสร็จ/ใบกำกับ · แจ้งเตือนลูกค้า · ภาษาหน้าจอง | Child ages · Shop cancels a departure · Traveller details · Pre-trip documents · Receipts/tax invoices · Customer notifications · Booking page languages |
| v.ageBand · v.pct · v.off · v.msgOn | {from}–{to} ปี · {n}% ของค่าทริป · ปิด · เปิดแล้ว # ชนิด | Ages {from}–{to} · {n}% of the trip price · Off · # type(s) on |
| v.waiver.ALL/SCUBA_ONLY/NONE | ทุกสินค้า · เฉพาะดำน้ำลึก · ไม่ต้องลงนาม (= ป้าย enum ของทะเบียน) | All trips · Scuba dives only · Not required |
| v.locale.th/en | ไทย · English | Thai · English (zh ⇒ ป้ายตัวเลือกของทะเบียน — ห้ามมีคีย์ zh ในไฟล์ตาม t1.1 S-10) |
| partial.fix · pay.manage · pay.staff | แก้ในหน้าสินค้า · จัดการบัญชีรับเงิน · ให้เจ้าของร้านหรือผู้จัดการตั้ง | Fix it on the trips page · Manage payment account · Ask the owner or a manager to set this up |
| open.others (E5 · P11) | สินค้าที่เปิดขายอยู่อีก # รายการ จะเปิดรับจองพร้อมกัน | # other live trip(s) will open for online booking at the same time |
| preview.cutoff · preview.cutoffSameDay (R1/P4) | {hm} · {days} วันก่อนเดินทาง · {hm} · วันเดินทาง | {hm} · # day(s) before travel · {hm} on the travel day |
| todo.<key> (en ทั้ง 10) | (ไทยตาม §1.5) | Add photos and description · Connect LINE · Embed booking on your website · Invite your first agent · Add staff · Import existing bookings · Set up PromptPay · Shop contact on the booking page · Turn on customer notifications · Infant price (not shown on the booking page yet) |
| err.* (en ทั้ง 20 · ไทยส่วนใหญ่จาก SETUP_MSG ของบริการ) | ปรับเอง: OWNER_ONLY "เฉพาะเจ้าของร้านเลือกประเภทกิจการได้" · TYPE_CONFLICT (สลับลำดับประโยค) · PRODUCT_TYPE_NOT_AVAILABLE "…ข้ามขั้นนี้ไปก่อน" · CAPACITY_BELOW_MIN เพิ่ม "({min} คน)" · NO_RECEIVER "ตั้งพร้อมเพย์ก่อนเปิดรับจอง — ไม่งั้นลูกค้าจ่ายเงินไม่ได้" · NO_FUTURE_DEPARTURE "ทริปนี้ยังไม่มีรอบในอนาคตให้จอง" · NO_SELLABLE_DEPARTURE "ยังไม่มีรอบที่ลูกค้าจองได้ตอนนี้" · **BUSY "ระบบยังทำรายการนี้ไม่สำเร็จ — ลองอีกครั้งในอีกสักครู่"** (เป็นข้อความกลางของ P8 ด้วย จึงไม่ใช้ "มีคนทำรายการอยู่พร้อมกัน") | ดูไฟล์ en |
| `UNIT_NAV.TRIPS` (หน้าหน่วย · ไทยตายตัวแบบรายการข้างเคียง) | ตัวช่วยเปิดร้าน | — |

## I. ผลรัน (iso + qc-trips.sh + gate-lock · log ใน `scratchpad/t1.9b-build/`)
- `qc-trips-t1.9b` 55/57 · notBuilt 0 · broken 0 · แดง S-1 S-4 (แตะ onboarding*.ts ตาม R1 — ข้อสอบยังไม่ยกเว้น) · งบข้อความ (G1) จะแดงต่อเมื่อ S-1 ผ่านเรื่องขอบเขต
- `qc-trips-t1.9` 128/130 · แดง S-1 S-4 (ORACLE-EDIT ที่ R10 อนุมัติ) · K งบคิวรีเขียว (R1 ไม่เพิ่มคำสั่ง)
- `qc-trips-t1.1` 99/100 · แดง S-9 (G3) · S-10 เขียวหลังลบคีย์ zh
- `qc-trips-t1.2` 98/98
- typecheck 0 error · `pnpm fitness` 54/54
- **ยังไม่ได้เห็นเบราว์เซอร์** — 390/1440 · ปุ่มติดล่าง · ป้าย en ล้น · QR สแกน · คัดลอก · ดับเบิลคลิก/รีโหลด · ภาพคู่ MOCKUP|RENDER ยังไม่ได้ตรวจ

## J. ผู้สร้าง r9 (มติรอบ 15 · Z1–Z5)
- **Z1** `SetupStepProduct.tsx`: ป้าย "70% ของผู้ใหญ่" < sm = บรรทัดช่วยใต้ช่อง (flex-col) · ≥ sm คงลอยในช่องตามภาพ 14b-2 (คลาส `sm:absolute …`) · ช่องเวลาใช้ `TIME` = INPUT + `px-1.5 text-center tabular-nums` ("16:30" ครบ · ไม่ล้น) · ราคาผู้ใหญ่ออกจากช่อง ⇒ แสดง `formatBahtShort` ("3,500") · ค่าใน state/ที่ส่งยังเป็นค่าที่พิมพ์ (bahtToSatang เดิม)
- **Z2** `onboarding.ts` (ทางสร้างใหม่เท่านั้น ก่อน createProduct): horizon ไม่ใช่ตัวเลข ⇒ `STATE_CONFLICT` `{reason:"HORIZON_OFF"}` ไม่เขียนอะไร · ทำต่อ (resumeProductId / token ที่เจอสินค้าเดิม) ไม่ผ่านจุดนี้ = เหมือนเดิม · `STATE_CONFLICT` เพิ่มใน `SETUP_ERROR_CODES` + `SETUP_MSG` (ข้อสอบ TX-2/ER-1 ต้องการ `setup.err.<รหัส>` ทุกรหัส ⇒ เพิ่ม `setup.err.STATE_CONFLICT` ข้อความกลางของรหัส — **ผู้สร้างเขียนเอง ให้ผู้คุมตรวจ**: "ค่าตั้งของร้านตอนนี้ไม่ให้ทำขั้นนี้ — แก้ที่หน้าตั้งค่า แล้วกลับมาทำต่อ" / "The shop's current settings do not allow this step — change them in Settings, then come back") · จอ: `useSetupErrText` reason HORIZON_OFF ⇒ `setup.err.horizonOff` · ไม่มีการ์ดทำต่อ · ค่าคงอยู่
- **Z3** `SetupStepProduct.tsx`: TOKEN_DONE ⇒ `tokenDone` (token ไม่ล้าง) · ปุ่มหลักกลายเป็นลิงก์ขั้น 3 · ปุ่ม "เพิ่มทริปใหม่ด้วยตัวช่วย" แสดงด้วย (ล้าง token + tokenDone) = ทางเดียวที่สร้างทริปอื่น · การกันซ้ำฝั่งบริการไม่แตะ
- **Z4** `onboarding.ts`: กฎ WEEKLY ได้ 0 รอบ ⇒ `{field:"dateFrom", reason:"NO_WEEKDAY_IN_WINDOW"}` (DAILY คง field อย่างเดียว) · จอใช้ `setup.fe.fromWeekday` · `onboarding-core.ts` refine เวลาเริ่ม<จบ มี `path:["endHhmm"]`
- **Z5** `SetupStepPay.tsx`: RECEIVER_EXISTS ⇒ ข้อความ + " · " + `setup.pay.lostNotSaved` · ErrorLine แสดงต่อหลัง refresh (เมื่อมีบัญชีแล้ว)
- ภาพ Z1: ไม่ได้รัน build/เซิร์ฟเวอร์ (สคริปต์ build-l3 source `.env.qc-trips` = ห้ามสำหรับผู้สร้าง) · ตรวจแทนด้วยหน้า static ที่ใช้ CSS ที่คอมไพล์แล้วของ build เดิม + โครง DOM เดียวกันที่ 390 (`/root/trips-runs/l3-t19b-b9/vis/{before,after}-{th,en}.png`): ก่อน = ช่องเวลา scrollWidth 41 > clientWidth 39 + ป้ายทับช่องเด็ก · หลัง = 51/51 · ป้ายไม่ทับ · เอกสารไม่ล้น (390/390) — ต้องให้นักล่า/ผู้คุมดูบน build จริง
- งบเทียบ merge-base 2001d4d08: `onboarding.ts` +107/−9 (≤ +135/−12) · `onboarding-core.ts` +23/−4 (≤ +50/−4 · ลบชนเพดานพอดี) · ไฟล์จอ +18/−11 รวมเทียบ ad4464abd (≤ +45) · `SetupStepProduct.tsx` 299 (เพดานต่อไฟล์ 300) · `trips.json` +7/−3 ต่อไฟล์ (≤ +8)
- ผลรัน (`/root/trips-runs/l3-t19b-b9/`): t1.9b 123/124 — แดง **X1f-3 = ตรึงพฤติกรรมเดิม**: ตรวจค่าช่องผู้ใหญ่หลังถูกปฏิเสธ = "1234" แต่ Z1(ค) ให้แสดง "1,234" เมื่อไม่อยู่ในช่อง (ค่าที่ส่งไม่เปลี่ยน) ⇒ ข้อสอบรอบ 6 ปรับ · t1.9 139/139 · typecheck 0 exit 0 · fitness 54/54

## K. ผู้สร้าง r10 (มติรอบ 16 · Z1b Z3b)
- **Z1b** `SetupStepProduct.tsx:198-200` ป้ายราคาเด็กเป็นบรรทัดช่วยใต้ช่องทุกความกว้าง (กล่อง `flex min-w-0 flex-col gap-1` · ป้าย `text-sm` สีจาง · ไม่มี absolute/sm: บนป้ายหรือกล่อง)
- **Z3b** `SetupStepProduct.tsx:100` TOKEN_DONE ⇒ ข้อความเดิม + " · " + `setup.err.tokenDoneNotSaved` (th/en ตามมติ · `trips.json:270`)
- ผลรัน (`/root/trips-runs/l3-t19b-b10/`): t1.9b 135/136 — แดง **Z1-1 = ตรึงแบบจอกว้างเดิม** (`sm:absolute …`) ตามที่ผู้คุมคาด · ไม่แก้ข้อสอบ
- typecheck 0 exit 0 · fitness 54/54
