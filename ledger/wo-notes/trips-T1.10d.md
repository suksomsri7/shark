# wo-notes · TRIPS T1.10d — ผู้สร้างจอ รอบ 1 (9 ธ.ค. 2569 · เลน l1 · `wip/trips-t1.10`)

ใบ T1.10 + มติผู้คุม รอบ 7 (10 ข้อ + เงื่อนไขรับ) · ภาพร่าง `ledger/design-trips/07-import*` · ฐาน merge `session/trips` @54a512ff4 (ไม่ชน)

## สิ่งที่สร้าง
- **หน้า** `/app/u/[unitSlug]/trips/import` (ประวัติ/ว่าง/ดูอย่างเดียว) · `/import/new` (ขั้น 1) · `/import/[batchId]` (ขั้น 2–4 · ผล · ค้างกลางทาง · ย้อน)
  + GET `/import/template/[kind]` (ไฟล์ตัวอย่าง .csv) · GET `/import/[batchId]/issues` (CSV แถวมีปัญหา) — ด่านเดียวกับหน้า (requireUnit + บริการ) ไม่ผ่าน ⇒ 404
- **คอมโพเนนต์** `src/components/trips/import/` — ImportParts (ป้าย/ปุ่ม/ขั้น/วันที่) · ImportHistory · ImportUpload · ImportBatch · ImportUndo · ImportEntry
- **server action** `trips/import-actions.ts` — upload/preview/apply/undo: requireUnit → หน่วย TRIPS → `assertCan trips.import` → บริการ (unitId จาก slug เสมอ) · ไฟล์จำกัดแข็ง 10 MB ก่อนอ่านไบต์ (ค่าตั้งร้าน + ชนิดจากไบต์ตรวจที่บริการ)
- **ส่วนอ่าน/VM ใน `import.ts`** (มติข้อ 4 · ไม่แตะเส้นนำเข้า/ย้อน/เงิน/ที่นั่ง/claim/CAS · แฮชเดิม):
  ชื่อ+บทบาทผู้ทำ · skipped/kept/undone · `halted` (lastError ของการย้อนที่หยุด) · `draftExpiresAt` · samples/proposal/sheets ของร่าง (ก่อนลบตามกำหนด)
  · แถวผลตรวจ: `pax` `gross` `booker` `approvalRequestId` (ฟิลด์ `approvalRef` ใน PlanRow ไม่อยู่ในแฮช) · แถวผล: `refCode` (รหัสการจอง)
  · ตัวกั้น `DEPENDENT_BATCH` มี `batchId` + `fileName` · `loadTripImportVM` (ค่าตั้งสั้น + สิทธิ์ต่อชนิด + ประวัติ) · `canOpenTripImport` · `tripImportTemplateCsv`
  · รายการประวัติ: ตัวนับทุกการนำเข้าในคิวรีเดียว (เดิมคิวรีละการนำเข้า)
- **ข้อความต้นทาง** (มติข้อ 3/10): REFUND_STATE เป็นสถานะภาษาคน (ไม่มีรหัสคำขอ/สถานะดิบ) · CUTOFF_PASSED ไม่มีคีย์ค่าตั้ง · อังกฤษของรหัสปลายทางไม่มี "(CODE)" · EMPTY_FILE ครอบการจอง · "ชุด" ⇒ "การนำเข้า/ไฟล์" ในข้อความผู้ใช้ · ป้ายค่าตั้ง undoDays/keepFileDays
- **ทางเข้า** ปุ่ม "นำเข้าจาก Excel" (`trips-import-entry` · data-kind) บนหัวหน้าสินค้า/รอบ/การจอง (เฉพาะผู้มี trips.import) · รายการ "ทำต่อเมื่อพร้อม" ⇒ ลิงก์ `/trips/import` (onboarding-core 1 บรรทัด)
- **ค่าตั้ง** หมวด "นำเข้าจากไฟล์" (`trips-shared.ts`) · การ์ดแสดงขนาดไฟล์เป็น MB (fieldView `BYTES_MB`)
- **งานลบตามกำหนด** `runTripImportPurge` (`jobs.ts` — ไฟล์เดียวที่อ่านข้ามร้านได้) เรียก `purgeTripImports` ต่อหน่วยที่มีงาน · ลงทะเบียนใน `/api/cron/hourly` (best-effort · งบ 20 วิ) — ไม่อยู่ใน minute-jobs (CR-5)
- **i18n** `trips.import.*` ไทย+อังกฤษ (คีย์ตรงกัน) + `trips.settings.sections.import`
- ชุดตรวจ `scripts/qc-trips-t1.10d.mts` (+ `--shots` สร้างฟิกซ์เจอร์ภาพคู่แล้วเรียก `scratchpad/t1.10d/shots.mjs`)

## ต่างจากภาพ/มติ (ตัดสินเอง)
1. กล่องย้อนใช้ `Dialog` เดิมของจอทัวร์ (มีปุ่ม "ปิด" ที่หัว · โฟกัสวน) แทนกล่องลอยของภาพ
2. ข้อความแถวผลตรวจ "การจองในไฟล์" ใช้ `label` ของบริการ (สินค้า · ตัวเลือก · วันที่ ISO · จำนวน) + ชื่อผู้จอง + "N คน · ฿ยอด" — ภาพเขียนวันแบบ "ส. 16 ม.ค. 2570" (บริการไม่ส่งวันที่แยก)
3. ขนาดไฟล์ในตัวแก้ค่าตั้งยังเป็นไบต์ (ฟอร์มกลาง SettingsForm ไม่ได้แตะ) — การ์ดแสดง MB และ help บอก 1 MB = 1,000,000 ไบต์
4. ลิงก์ "ดูการจองที่นำเข้า" ไป `bookings?ch=IMPORT&when=all` (หน้าการจองทิ้งค่าช่องทางที่ไม่รู้จักเอง)
5. ร่างที่กลับมาทำต่อเริ่มที่ขั้น 2 (การจับคู่ที่บันทึกไว้) แล้วกดตรวจใหม่ — ไม่เก็บผลตรวจเดิมไว้แสดง
6. การ์ด "เอเจนซี่และราคา" ซ่อน (มติข้อ 7) · แถบเมนูใช้ของจริง (ไม่มีแท็บใหม่)

## ข้อสอบเดิมที่แดงตามมติ (ไม่ได้แก้ — ให้ผู้เขียนข้อสอบ/ผู้คุม ORACLE-EDIT)
- `qc-trips-t1.9` **ST-10**: คาด import = SOON ไม่มีลิงก์ — มติรอบ 7 ข้อ 2 ให้เป็นลิงก์ ⇒ ได้ `TODO` + `/trips/import`
- `qc-trips-t1.1` **SET-1**: คาดหมวดค่าตั้ง 9 หมวด — มติรอบ 7 ข้อ 2 เพิ่มหมวด import ⇒ 10 หมวด (ORACLE-EDIT T1.10 เดิมเผื่อกลุ่ม import ไว้แล้ว แต่ข้อลำดับหมวดยังตรึง 9)

## ผลรัน (9 ธ.ค. 2569 · เลน l1)
| ชุด | ผล |
|---|---|
| qc-trips-t1.10d (`--base http://127.0.0.1:3241`) | 15/15 |
| qc-trips-t1.10a | 114/114 |
| qc-trips-t1.10c | 71/71 |
| qc-trips-t0.7 | 150/150 |
| qc-trips-t1.8 | 108/108 |
| qc-trips-t1.9 (ตัวช่วยเปิดร้าน) | 138/139 — ST-10 แดงตามมติ (ข้างบน) |
| qc-trips-t1.1 (ค่าตั้ง/แถบ) | 99/100 — SET-1 แดงตามมติ (ข้างบน) |
| pnpm fitness | 59/59 |
| next build (รวม TypeScript) | ผ่าน |

## คำขอแรกของหน้านำเข้า (เคยวัด 38 วิ)
- วัดบนเซิร์ฟเวอร์ QC ของเลน (next start): คำขอแรกหลังเซิร์ฟเวอร์เพิ่งขึ้น (มีสิทธิ์ · หน่วยใหม่) 6.4 วิ · เซิร์ฟเวอร์อุ่นแล้ว 0.43–1.3 วิ (5 รอบ) — ไม่พบ 38 วิ
- ตัวอ่าน xlsx ของหอเป็น node:zlib ล้วน (ไม่มีไลบรารีหนัก) — ไม่ใช่สาเหตุ · สาเหตุที่หาเจอในโค้ด: รายการประวัติคิวรีตัวนับทีละการนำเข้า (≤ 200 รอบไปกลับฐาน) ⇒ แก้เป็น groupBy เดียว
- ส่วน 6.4 วิ ของคำขอแรกหลังเริ่มเซิร์ฟเวอร์ = โหลดโค้ดแอป + เชื่อมฐานครั้งแรก (เกิดกับทุกหน้า ไม่เฉพาะหน้านำเข้า)

## งานลบตามกำหนด
- `runTripImportPurge` (jobs.ts) · เรียกจาก `GET /api/cron/hourly` (Vercel cron ทุกต้นชั่วโมง · best-effort งบ 20 วิ) — ต่อหน่วยเรียก `purgeTripImports` ⇒ ลบไฟล์+ข้อมูลจากไฟล์เมื่อพ้น max(undoDays, keepFileDays) หลังปิด · ร่าง > 7 วันลบ
- ข้อ J-1 รันงานจริงบนฐาน QC: ของที่พ้นกำหนดถูกล้าง · ของใหม่/ร่างใหม่คง · ร้านอื่นไม่ถูกแตะจนถึงรอบของร้านนั้น
- การนำเข้าค้าง APPLYING (claim หมด) ไม่ถูกงานแตะ — ผู้ใช้กด "ทำต่อ"/ย้อนตามเดิม (ห้ามแตะ claim/CAS)

## หนี้ / ยังไม่ได้ทำ
- ฉาก J (ค้างกลางทาง/BUSY/แถวไม่สำเร็จ) ไม่ได้ถ่ายภาพคู่ (สร้างสถานะค้างจริงบนเซิร์ฟเวอร์ไม่ได้โดยไม่แตะเส้น apply) — จอมีโค้ดแล้ว (trips-import-incomplete/continue · failed-rows)
- เลขแถวที่จอ/บริการใช้ = ลำดับแถวข้อมูล (1 = แถวแรกใต้หัว) — ภาพใช้เลขแถวของ Excel (หัว = 1)
- ป้ายทำต่อเมื่อพร้อม "นำเข้าการจองเดิม" แสดงลิงก์ให้ทุกคนที่เห็นตัวช่วย (ผู้ไม่มี trips.import กดแล้วได้หน้าไม่พบ)
- รหัสคำขออนุมัติราคาต่อแถวมีเฉพาะผลตรวจล่าสุด (ร่างที่เปิดกลับมาต้องกดตรวจใหม่จึงเห็นลิงก์)
- ตัวแก้ค่าตั้งขนาดไฟล์ยังเป็นไบต์ (ฟอร์มกลาง)
- นักล่าบนเบราว์เซอร์/ผู้ตรวจโค้ดอิสระ — ขั้นถัดไปของผู้คุม

## รอบแก้เดียว r2 (มติผู้คุม รอบ 8 · 9 ธ.ค. 2569 · `64c9b969a`)
| ข้อ | ทำที่ | ข้อสอบ |
|---|---|---|
| 1 ตัดข้อมูลการจองที่เซิร์ฟเวอร์ (ไม่มี booking.view) | import.ts `getTripImport` (`hide` · `personalHidden`) · ImportBatch ป้าย `trips-import-personal-hidden` + สถานะแถว | V-6 |
| 2 ปิดบังอีเมลเสมอ + ยกเว้นเฉพาะวันที่จริง | import.ts `maskTripEmails` · `isRealDate` · `samplesOf` (ชั้นทัวร์ — หอไม่แตะ) | V-7 |
| 3 ล้างการนำเข้าค้าง APPLYING/UNDOING | import.ts `purgeUnit` (stale · logOps) + guard `FILE_PURGED` ก่อนแตะ claim · jobs.ts คิวรีหน่วย · จอ `trips-import-file-purged` + ปุ่มย้อน | J-2 |
| 4 รายการประวัติไม่ดึง parsed/proposal · ไม่เรียก gate/settings ซ้ำ | import.ts `LIST_SELECT` · `listItemsOf` | (เดิม V-4/B-1) |
| 5 ไฟล์ใหญ่: ตรวจก่อนส่ง + คำขอถูกตัด | ImportUpload `send` · ImportParts `requestTooLarge` · SheetPicker | B-5 |
| 6 ปุ่มทางเข้าต่อชนิด · ร่างทำต่อไม่ได้ | หน้า products/departures/bookings `canImportTripKind` · ImportBatch `trips-import-map-readonly` | B-6 · C-3 |
| 7 กำลังนำเข้า (claim มีชีวิต) · BUSY · รีเฟรชระหว่างตรวจซ้ำ | import.ts `running` · ImportBatch poll 3 วิ + `runMark` (localStorage 3 นาที) + `trips-import-refresh` | B-7 |
| 8 key ไม่ผูกสถานะ · ย้อนบางส่วนยืนยัน 2 ขั้น · นับแถวไม่ซ้ำ | [batchId]/page.tsx key · ImportUndo `partialAsk`/`keptRows` | B-2 (ข้อความผลค้างหลังรีเฟรช) |
| 9 ประวัติ "ย้อน n" | ImportHistory `trips-import-undone-n` | B-8 |
| 10 serial ทุกรูปวันที่ | import-file.ts `parseTripDate` | V-8 |
| 11 ลิงก์ดูการจอง | ตัวอ่านรายการการจองรับ `ch=IMPORT` อยู่แล้ว (DEPARTURE_SELL_CHANNELS มี IMPORT) ⇒ คงลิงก์ | B-2 (ตัวกรองค่า IMPORT) |
| 12 วันที่ตามภาษาในรายละเอียด | ImportParts `D.label`/`day` | B-2 |
| 13 ข้อย่อย | อังกฤษเลิก batch · `why` ไม่มีรหัสดิบ · `purgeUnit` orderBy · `/app/approvals` · ลบกิ่ง FORBIDDEN · ข้อความชื่อ .xlsx ⇒ UNSUPPORTED_FORMAT · ป้าย "อื่น ๆ" ตรงรายงาน (IMPORT ∈ CHANNEL_GROUPS.OTHER · report.chgroup.OTHER = "อื่น ๆ") คงไว้ | C-5 · V-9 |

ภาพคู่รอบ 2: `scratchpad/t1.10d/pairs-r2/` (A C D E ไทย/อังกฤษ 1440/390 · L · J · G2 · Cro)
หมายเหตุที่เห็นจากภาพ: แถวประวัติของการนำเข้าที่ claim ยังมีชีวิตยังเขียนย่อย "ค้างกลางทาง — กด ทำต่อ" + ปุ่มทำต่อ (มติข้อ 7 ครอบจอการนำเข้าหนึ่งไฟล์ — กดแล้วหน้าแสดง "กำลังนำเข้า") · ไม่แก้ในรอบนี้

### ผลรัน r2 (บนโค้ดที่ commit `64c9b969a` · เซิร์ฟเวอร์ build จากโค้ดเดียวกัน)
qc-trips-t1.10d 24/24 (`--base http://127.0.0.1:3241`) · t1.10a **113/114 (RV-7 แดงตามมติรอบ 8 ข้อ 3 — หยุด ไม่แก้ชุด)** · t1.10c 71/71 · t1.9 139/139 · t1.1 100/100 · t0.7 150/150 · t1.8 108/108 · t0.8 160/160 · fitness 59/59 · typecheck 0 · build ผ่าน
- RV-7 (t1.10a) ตรึงว่า "ชุด APPLYING/UNDOING เก่า 60 วันไม่ถูกแตะ" โดย purgeTripImports — มติรอบ 8 ข้อ 3 (PDPA ชนะ) ให้ล้าง parsed ของรายการค้างที่ claim หมด + เงียบเกิน max(undoDays, keepFileDays) ⇒ ต้อง ORACLE-EDIT: คาด `[["APPLYING", false], ["UNDOING", false]]` (status คงเดิม · parsed ถูกล้าง)
