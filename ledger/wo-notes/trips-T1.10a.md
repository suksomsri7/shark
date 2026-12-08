# wo-notes · TRIPS T1.10a — ผู้สร้าง รอบ 1 (8 ธ.ค. 2569 · เลน l1 · `wip/trips-t1.10`)

ใบ `ledger/trips-briefs/T1.10.md` (มติผู้คุม รอบ 1/2 ชนะ) · สัญญา `scripts/qc-trips-t1.10a.mts` @edfb8a763 (OD-1…OD-12) · ผลรัน `/root/trips-runs/l1-t110a-b1/`

## สิ่งที่สร้าง
- migration `20270205000000_trips_t110_import` (+ `down.sql` รันมือ) · `TripImportBatch` ขยาย (+ `applyActorId` `applyKey` นอกรายการ §2 — ผู้เริ่มชุด B4 / คีย์ผู้ถือ claim OD-5) · `TripImportRow` (+ `kind` `label` `meta` · status เพิ่ม `SKIPPED` ตาม OD-6) · ไม่มี FK (แบบตาราง Trip*)
- `trips/import-file.ts` (อะแดปเตอร์เดียว → `dorm/import-parse`) · `import-core.ts` (pure) · `import-fields.ts` · `import.ts` (9 บริการ) · facade `trips/index.ts`
- `core/permissions.ts` `trips.import` · `core/settings/defs/trips.ts` 4 คีย์ + ป้ายกลุ่ม `import` · `core/scope.ts` 1 บรรทัด · `scripts/fitness.mts` เส้น `trips→dorm` + ข้อ F2.5

## ต่างจากใบ/มติ (ตัดสินเอง · ผู้คุมแก้ได้)
1. แถว MUST_FIX มี action `BLOCKED` (ไม่ใช่ CREATE) — PV-2 ตรึงไว้
2. สินค้าที่มีอยู่แล้ว (ชื่อตรง หรือรหัสสินค้า = slug) ⇒ ทั้งแถว SKIP_EXISTS/BLOCKED — **ไม่เพิ่มตัวเลือก/ราคาให้สินค้าเดิม** (WARN `PRODUCT_EXISTS`) เพื่อให้ย้อนกลับ = archive สินค้าของชุดอย่างเดียว
3. สินค้าใหม่ slug = `imp-<batchId>-<rowNo>` เสมอ (รหัสสินค้าในไฟล์ใช้จับคู่ของเดิมเท่านั้น) · ตัวเลือกว่าง ⇒ "มาตรฐาน" · เวลาออกใน PRODUCTS ผิดรูป = WARN (OD-11 ไม่มีที่เก็บ)
4. ย้อนกลับเรียกบริการในนาม **ผู้ย้อน** (ไม่ใช่ผู้เริ่ม — AP-9 ผู้เริ่มออกจากร้านแล้วต้องย้อนได้) · บริการล้มกลางการย้อน ⇒ `UNDO_BLOCKED` + `partial:true` ชุดคง UNDOING ปล่อย claim ⇒ เรียกย้อนซ้ำทำต่อได้
5. ทำต่อหลังล้มกลางแถว: รอบที่ช่องเวลามีอยู่แล้วรับเป็นของแถวเมื่อ audit `trips.departure.create` เป็นของผู้เริ่มชุด และไม่มีแถวนำเข้าอื่นชี้ (ไม่งั้น FAILED `EXISTS_NOT_OURS`)
6. วันที่: BE_DMY + ปี 4 หลัก < 2400 ⇒ MUST_FIX `DATE_CE_IN_BE` (ไม่เดา) · ชื่อเดือนปี 2 หลัก ⇒ MUST_FIX `DATE_YEAR_4_DIGITS`
7. get/list/CSV ไม่มีสิทธิ์ `trips.import` ⇒ NOT_FOUND (อ่านอย่างเดียว)

## หนี้ / ยังไม่ยืนยัน
- งานลบตามกำหนด (`purgeTripImports`) รอบ a เรียกตอน `uploadTripImport` เท่านั้น ⇒ **รอบ d ลงทะเบียนงานรายวัน** (ไม่แตะ minute-jobs ตามมติ)
- CSV windows-874: ตามตัวอ่านหอ ⇒ รอบ d จอบอก "บันทึกเป็น CSV UTF-8 หรือ .xlsx"
- migration ใช้เลขเวลาเดียวกับเลน 4 (`20270205000000_agency_a16`) — ชื่อไม่ชน · ลำดับตามตัวอักษร agency → trips · คนละตาราง · คอลัมน์ NOT NULL ใหม่ไม่มีค่าเริ่ม ⇒ ทุกฐานต้อง `count(*) "TripImportBatch" = 0` ก่อนลง (ฐานเลน 1 = 0 ✓)
- ไม่ได้ทดสอบไฟล์จาก Excel/Google Sheets จริง · 500 แถวต่อชุด ≈ 5 คำขอ (≤ 100 แถว/≤ 20 วิ ต่อคำขอ)
