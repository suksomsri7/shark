# 07 · นำเข้าจาก Excel/CSV — ภาพร่างจอ T1.10d

> 9 ธ.ค. 2569 · ผู้วาดภาพร่าง · ฐาน `wip/trips-t1.10` @9f9b73b86 · ยึดใบ `ledger/trips-briefs/T1.10.md` (§10 จอ + มติผู้คุมรอบ 1–6 + "T1.10c — ใบสรุปปัจจุบัน") และบริการจริง `src/lib/modules/trips/import*.ts`
> ไฟล์: `07-import.html` (ฉาก A–E) · `07-import-states.html` (ฉาก F–N) · PNG `…-1440.png` `…-390.png` · HTML เปิดได้เอง (CSS ฝัง) · โทเคนสีจาก `src/app/globals.css` เท่านั้น · โฮสต์ตัวอย่าง `app.example`
> ⚠ เป็นภาพร่าง ไม่ใช่โค้ด · ที่ใดภาพขัดกับบริการ ให้ยึดบริการและแจ้งผู้คุม

## 1. ตัวเลขตัวอย่าง (ต้องตรงกันทุกฉาก)
- ร้าน อันดามันไดฟ์ · ดู ณ อ. 9 ธ.ค. 2569 · undoDays 7 ⇒ นำเข้า 9 ธ.ค. 10:42 ย้อนได้ถึง **16 ธ.ค. 2569 23:59**
- รอบ ส. 16 ม.ค. 2570 08:30 เกาะราชา (เต็มวัน) รับ 24 ขายแล้ว 15 ⇒ ว่าง 9 · ราคาระบบ ผู้ใหญ่ ฿3,500 เด็ก ฿2,450 · เพดานอนุมัติ 10 % ⇒ ต่ำกว่า ฿3,150 ต้องอนุมัติ
- ไฟล์ `การจองเดิม-ม.ค.2570.xlsx` 12 แถวข้อมูล (แถว 2–13) 13 คอลัมน์ · ผลตรวจ: พร้อม 3 (2·3·12) · เตือน 3 (7 รออนุมัติ · 8 ราคาระบบ · 9 มีแล้ว) · ต้องแก้ 5 (4 ที่นั่งไม่พอ: 9−3−4 = 2 < 3 · 5 รับแล้ว ฿5,000 · 6 เบอร์ลูกค้าอื่น · 10 "จ่ายแล้ว" · 11 ref ซ้ำแถว 3) · ข้ามตามเลือก 1 (13)
- ก่อนแก้: จะสร้าง 5 การจอง 14 คน ฿44,850 (9,450 + 14,000 + 11,900 + 6,000 + 3,500) · หลังข้าม 4·5·10·11 ติ๊ก 6 แถว 7 อนุมัติ ⇒ สร้าง 6 ข้าม 6 ยอดค้างรับ **฿51,850** (+ แถว 6 ฿7,000)

## 2. ฉากที่วาด
| ฉาก | ไฟล์ | เนื้อหา | บริการที่จอเรียก |
|---|---|---|---|
| A | 07-import | ประวัติการนำเข้า: ชนิด · ไฟล์ · แถว/ชีต · เมื่อ · โดย · สถานะ (นำเข้าแล้ว/ยังไม่ยืนยัน/ย้อนแล้ว) · สร้าง/ข้าม/ไม่สำเร็จ · "ย้อนได้ถึง …"/หมดเวลา · ปุ่มดูผล/ย้อน/ทำต่อ · ลำดับแนะนำ + ไฟล์ตัวอย่าง 3 ชนิด · ป้ายลบไฟล์ตามกำหนด | `listTripImports` |
| B | 07-import | ขั้น 1: เลือกชนิด 4 การ์ด (เอเจนซี่ = เร็ว ๆ นี้) · ป้ายเงิน · ลากไฟล์ · ข้อจำกัด (.xlsx/.csv · 2 MB · การจอง ≤ 200 แถว) · Google Sheets · CSV UTF-8 · ไม่นำเข้าข้อมูลอ่อนไหว | `uploadTripImport` |
| C | 07-import | ขั้น 2: ตาราง หัวคอลัมน์ · ตัวอย่าง 3 ค่า (ปิดเบอร์) · ใช้เป็น (ดรอปดาวน์) · คอลัมน์อ่อนไหวล็อก "ไม่นำเข้า" · คอลัมน์เงินที่ไม่ได้ใช้เตือน · ช่องที่ต้องมี · ชีต · รูปวันที่ · ถ้ามีแล้ว ข้าม/หยุด | `upload.proposal/samples/sheets` · `guessTripImport` |
| D | 07-import | ขั้น 3: สรุป 4 กล่อง · ป้ายเงิน · ป้ายข้อความเตือนก่อนเดินทาง (+ กฎอัตโนมัติร้าน) · ป้ายรายงานฐานวันจอง · เตือนระดับชุด `MONEY_COLUMN_UNMAPPED` · ติ๊ก `noPriorPayment` · ตัวกรอง ทั้งหมด/มีปัญหา/ต้องแก้ · CSV แถวมีปัญหา · แถวต้องแก้ + "ข้ามแถวนี้" · ติ๊ก "เป็นคนเดียวกัน" · รออนุมัติราคา + ลิงก์คำขอ · แถบยืนยันพร้อมเหตุที่ยังกดไม่ได้ | `previewTripImport` (ซ้ำทุกครั้งที่ติ๊ก/ข้าม) · `tripImportIssuesCsv` |
| E | 07-import | ขั้น 4: แถบความคืบหน้า "4 จาก 6" + ปิดหน้าได้ · ผลสำเร็จ + ลิงก์ TR-… ต่อแถว + ไปหน้าการจอง + กำหนดย้อน | `applyTripImport` (วนจน APPLIED) · `getTripImport` |
| F | states | ว่าง: 3 ขั้น + ไฟล์ตัวอย่างต่อชนิด | `listTripImports` |
| G | states | ไฟล์ใช้ไม่ได้ 6 แบบ + ไฟล์เดิม (duplicate) + ภาษาเพี้ยน | `uploadTripImport` fail |
| H | states | ช่องบังคับยังไม่จับคู่ (แดง) · หัวอังกฤษ · Allergy ล็อก | `guess.unmatched` · `MAPPING_INCOMPLETE` |
| I | states | ขั้น 3 ของสินค้า (แบบร่าง · สูตร Excel · ระยะเวลา · มีแล้ว) และรอบ (วันไม่มีจริง · เวลาเดิมที่เคยยกเลิก · ขั้นต่ำ > ที่นั่ง · วันกำกวม · ซ้ำในไฟล์) | `previewTripImport` |
| J | states | ค้างกลางทาง "ทำต่อ" · BUSY · STALE_PREVIEW · แถวไม่สำเร็จ (ที่นั่ง/ราคาเปลี่ยน/ปิดรับ) · ต้องให้คนตรวจ | `applyTripImport` |
| K | states | กล่องยืนยันย้อน (อะไรหาย อะไรย้อนไม่ได้ · เหตุผล · ยืนยันขั้น 2) · ย้อนไม่ได้ + "ย้อนเฉพาะที่ย้อนได้" (การจองเท่านั้น) · ย้อนค้างกลางทาง · หมดเวลา · DEPENDENT_BATCH · PRODUCT_IN_USE | `undoTripImport` |
| L | states | ไม่มี `trips.import` (ไม่มีปุ่ม · ลิงก์ตรง = ไม่พบ) · มี `trips.import` แต่ไม่มีสิทธิ์การจอง (การ์ดปิด · ดูอย่างเดียว · ย้อนไม่ได้) | — |
| M | states | ตั้งค่า › หมวดใหม่ "นำเข้าจากไฟล์" 4 ค่า (ขนาดแสดงเป็น MB) | ทะเบียน `trips.import.*` |
| N | states | ทางเข้า: รายการ "ทำต่อเมื่อพร้อม" + ปุ่ม "นำเข้าจาก Excel" บนหัวหน้าสินค้า/รอบ/การจอง | — |

## 3. องค์ประกอบ + `data-testid` ที่เสนอ
| testid | ที่ | หมายเหตุ |
|---|---|---|
| `trips-import` | รากหน้า | `data-readonly="true"` เมื่อดูอย่างเดียว |
| `trips-import-entry` | ปุ่มบนหน้าสินค้า/รอบ/การจอง | `data-kind` = ชนิดที่เลือกให้ล่วงหน้า · ไม่แสดงถ้าไม่มี `trips.import` |
| `trips-setup-todo-import` | รายการ "ทำต่อเมื่อพร้อม" | ต้องเปลี่ยน `onboarding-core.ts:267` จาก `soon("T1.10")` |
| `trips-import-new` | ปุ่มนำเข้าไฟล์ใหม่ | |
| `trips-import-list` · `trips-import-row` | ตารางประวัติ | แถว: `data-batch-id` `data-status` (DRAFT/APPLYING/APPLIED/UNDOING/UNDONE) `data-kind` |
| `trips-import-open` · `trips-import-resume` · `trips-import-undo` | ปุ่มในแถว | ย้อนซ่อนเมื่อ undoDeadline = null/เลย หรือไม่มีสิทธิ์ย้อน |
| `trips-import-empty` | สถานะว่าง | |
| `trips-import-template-<KIND>` | ไฟล์ตัวอย่าง | PRODUCTS/DEPARTURES/BOOKINGS |
| `trips-import-steps` | แถบ 4 ขั้น | `data-step` 1–4 |
| `trips-import-kind` · `trips-import-kind-<KIND>` | การ์ดชนิด | `aria-pressed` · AGENTS = `aria-disabled` |
| `trips-import-drop` · `trips-import-pick` · `trips-import-limits` | อัปโหลด | input file `accept=".xlsx,.csv"` |
| `trips-import-error` | ข้อความไฟล์ใช้ไม่ได้ | `data-code` |
| `trips-import-duplicate` | ไฟล์เดิม | ปุ่มเปิดรายการเดิม |
| `trips-import-mapping` · `trips-import-map-table` · `trips-import-map-<i>` | ขั้น 2 | i = ดัชนีคอลัมน์ · `data-field` ค่าที่เลือก · `data-sensitive="true"` ล็อก |
| `trips-import-required` | ช่องที่ต้องมี | `data-missing` = จำนวน |
| `trips-import-sheet` · `trips-import-dateformat` · `trips-import-onexisting` | ตัวเลือก | |
| `trips-import-check` | ปุ่มตรวจก่อนนำเข้า | |
| `trips-import-preview` | ขั้น 3 | `data-kind` |
| `trips-import-summary` | 4 กล่อง | `data-ready` `data-warn` `data-mustfix` `data-skip` |
| `trips-import-money-note` · `trips-import-reminder-note` · `trips-import-report-note` | ป้าย 3 ข้อ (BOOKINGS เท่านั้น) | ต้องมีทุกครั้งในขั้น 1 (เงิน) และขั้น 3 (ทั้ง 3) |
| `trips-import-batch-issue-<CODE>` | เตือนระดับชุด | จาก `batchIssues` |
| `trips-import-no-prior-payment` | ติ๊กยังไม่รับเงิน | checkbox · ส่ง `options.noPriorPayment` |
| `trips-import-filter` | ตัวกรอง | ค่า all/problem/mustfix |
| `trips-import-issues-csv` | ดาวน์โหลด CSV | |
| `trips-import-preview-rows` · `trips-import-prow` | ตารางผลตรวจ | `data-row` `data-severity` `data-action` |
| `trips-import-skip-row` | ข้ามแถว | เพิ่ม rowNo ใน `options.skipRows` แล้วตรวจใหม่ |
| `trips-import-same-party` | เป็นคนเดียวกัน | เพิ่มใน `options.samePartyRows` (เฉพาะ `PHONE_OTHER_CUSTOMER` — `PHONE_SHARED_NAMES` ติ๊กไม่ได้) |
| `trips-import-approval-link` | ดูคำขออนุมัติ | ต้องมีรหัสคำขอใน DTO (ข้อ 5) |
| `trips-import-confirm-bar` · `trips-import-apply` | แถบยืนยัน | ปิดเมื่อ mustFix > 0 · รออนุมัติ · ยังไม่ติ๊ก (BOOKINGS) |
| `trips-import-progress` | ความคืบหน้า | `data-done` `data-total` |
| `trips-import-incomplete` · `trips-import-continue` | ค้างกลางทาง | ใช้ idempotencyKey เดิม |
| `trips-import-result` · `trips-import-result-rows` · `trips-import-created-link` | ผล | ลิงก์ไปของที่สร้าง |
| `trips-import-failed-rows` | แถวไม่สำเร็จ | |
| `trips-import-goto-bookings` | ไปหน้าการจอง | กรองช่องทาง IMPORT ถ้าหน้าการจองรองรับ |
| `trips-import-undo-dialog` · `trips-import-undo-reason` · `trips-import-undo-confirm` | ย้อน | ยืนยันขั้น 2 = พิมพ์จำนวนรายการ |
| `trips-import-undo-blocked` · `trips-import-blockers` · `trips-import-undo-partial` | ย้อนไม่ได้ | partial เฉพาะ BOOKINGS |
| `trips-import-undo-halted` · `trips-import-undo-expired` | ค้างกลาง/หมดเวลา | |
| `trips-import-forbidden` | ไม่มีสิทธิ์ | ใช้หน้าไม่พบเดิม |
| `trips-settings-section-import` | หมวดค่าตั้ง | |

## 4. คีย์ i18n ของเปลือกจอ (`trips.import.*` ใน `src/messages/{th,en}/trips.json`)
| คีย์ | ไทย | English |
|---|---|---|
| `title` | นำเข้าข้อมูลจาก Excel | Import from Excel |
| `lead` | ย้ายสินค้า รอบเดินทาง และการจองล่วงหน้าที่มีอยู่ในไฟล์เข้าระบบ โดยไม่ต้องพิมพ์ใหม่ · ระบบตรวจให้ก่อนทุกครั้ง และย้อนทั้งไฟล์ได้ภายใน {days} วัน | Move products, departures and advance bookings from your spreadsheet without retyping. Everything is checked first, and a whole file can be undone within {days} days. |
| `new` | + นำเข้าไฟล์ใหม่ | + Import a file |
| `entry` | นำเข้าจาก Excel | Import from Excel |
| `order.title` | ลำดับที่แนะนำ: สินค้า → รอบเดินทาง → การจองล่วงหน้า | Suggested order: products → departures → advance bookings |
| `order.body` | การจองต้องลงในรอบที่มีอยู่แล้ว และรอบต้องอยู่ในสินค้าที่มีอยู่แล้ว | Bookings go into existing departures, and departures belong to existing products. |
| `template` | ไฟล์ตัวอย่าง{kind} | {kind} sample file |
| `kind.PRODUCTS` / `.DEPARTURES` / `.BOOKINGS` / `.AGENTS` | สินค้า / รอบเดินทาง / การจองล่วงหน้า / เอเจนซี่และราคา | Products / Departures / Advance bookings / Agencies and rates |
| `kindHint.PRODUCTS` | ชื่อทัวร์ ตัวเลือก ราคาผู้ใหญ่/เด็ก · สร้างเป็นแบบร่าง | Tour names, options, adult/child prices · created as drafts |
| `kindHint.DEPARTURES` | วัน เวลาออก จำนวนที่นั่ง ของสินค้าที่มีแล้ว | Dates, times and seats of existing products |
| `kindHint.BOOKINGS` | การจองที่ยังไม่ได้รับเงิน ลงในรอบที่มีแล้ว | Unpaid bookings into existing departures |
| `kindSoon` | เร็ว ๆ นี้ | Coming soon |
| `kindNoPerm` | ต้องมีสิทธิ์สร้างการจองและขายที่นั่ง — ให้เจ้าของร้านหรือผู้จัดการทำ | Needs permission to create bookings and sell seats. Ask the owner or a manager. |
| `col.kind` `col.file` `col.when` `col.status` `col.created` `col.skipped` `col.failed` `col.undo` | ข้อมูล · ไฟล์ · เมื่อ · โดย · สถานะ · สร้าง · ข้าม · ไม่สำเร็จ · ย้อนทั้งไฟล์ | Data · File · When · by · Status · Created · Skipped · Failed · Undo |
| `status.DRAFT` `APPLYING` `APPLIED` `UNDOING` `UNDONE` | ยังไม่ยืนยัน · กำลังนำเข้า · นำเข้าแล้ว · กำลังย้อน · ย้อนแล้ว | Not confirmed · Importing · Imported · Undoing · Undone |
| `draftExpires` | ลบเองถ้าไม่ทำต่อภายใน {date} | Deleted if not continued by {date} |
| `undoUntil` · `undoLeft` · `undoExpired` | ได้ถึง {date} 23:59 · อีก {n} วัน · หมดเวลาแล้ว ({date}) | Until {date} 23:59 · {n} days left · Expired ({date}) |
| `open` `resume` `undo` `continue` | ดูผล · ทำต่อ · ย้อน · ทำต่อ | View · Continue · Undo · Continue |
| `purgeNote` | ไฟล์ต้นฉบับและข้อมูลที่อ่านจากไฟล์ (ชื่อ เบอร์ลูกค้า) ถูกลบอัตโนมัติ {days} วันหลังนำเข้า — ผลที่สร้างแล้วยังอยู่ | Original files and data read from them (names, phone numbers) are deleted automatically {days} days after import. Created items stay. |
| `empty.title` · `empty.body` · `empty.cta` | ย้ายข้อมูลจาก Excel เข้าระบบใน 3 ขั้น · ดาวน์โหลดไฟล์ตัวอย่าง วางข้อมูลของร้านตามหัวคอลัมน์ แล้วนำเข้าตามลำดับ · + นำเข้าไฟล์แรก | Move your spreadsheet in 3 steps · Download a sample file, paste your data under its headers, then import in order · + Import your first file |
| `step.1` `step.2` `step.3` `step.4` | เลือกไฟล์ · บอกว่าคอลัมน์ไหนคืออะไร · ตรวจก่อนนำเข้า · นำเข้า | Choose file · Match columns · Check · Import |
| `upload.what` | ไฟล์นี้มีข้อมูลอะไร | What is in this file? |
| `upload.drop` · `upload.or` · `upload.pick` | ลากไฟล์มาวางที่นี่ · หรือ · เลือกไฟล์จากเครื่อง | Drop the file here · or · Choose a file |
| `upload.limits` | ไฟล์ .xlsx หรือ .csv · ไม่เกิน {mb} MB · {kind, select, BOOKINGS {การจองไม่เกิน 200 แถวต่อไฟล์} other {ไม่เกิน {rows} แถวต่อไฟล์}} · แถวแรกต้องเป็นหัวคอลัมน์ | .xlsx or .csv · up to {mb} MB · {kind, select, BOOKINGS {up to 200 bookings per file} other {up to {rows} rows per file}} · first row must be headers |
| `upload.gsheet.title` · `.body` | ใช้ Google Sheets? · เปิดชีต → ไฟล์ → ดาวน์โหลด → Microsoft Excel (.xlsx) แล้วนำไฟล์นั้นมาวางที่นี่ (ยังวางลิงก์ชีตไม่ได้) | Using Google Sheets? · Open the sheet → File → Download → Microsoft Excel (.xlsx) and drop that file here (sheet links are not supported yet). |
| `upload.encoding.title` · `.body` | บันทึกจาก Excel แล้วภาษาไทยเพี้ยน? · บันทึกเป็น .xlsx หรือ CSV UTF-8 (ไม่ใช่ CSV ธรรมดา) | Thai text looks garbled? · Save as .xlsx or CSV UTF-8 (not plain CSV). |
| `upload.privacy` | ระบบไม่นำเข้าเลขพาสปอร์ต เลขบัตรประชาชน หรือข้อมูลสุขภาพ แม้มีในไฟล์ · ชื่อและเบอร์ลูกค้าใช้เพื่อสร้างการจองเท่านั้น | Passport, ID card and health data are never imported, even if present. Customer names and phones are used only to create bookings. |
| `upload.errorTitle` | เปิดไฟล์ "{name}" ไม่ได้ | Could not open "{name}" |
| `upload.duplicate` · `upload.openExisting` | ไฟล์นี้เคยอัปโหลดเป็น{kind}แล้ว เมื่อ {when} ({status}) — ระบบเปิดรายการเดิมให้ ไม่สร้างซ้ำ · เปิดรายการเดิม | This file was already uploaded as {kind} on {when} ({status}). The existing import is opened; nothing is duplicated. · Open existing |
| `map.colFile` `map.colSample` `map.colUse` | คอลัมน์ในไฟล์ · ตัวอย่างจากไฟล์ · ใช้เป็น | Column in file · Sample · Use as |
| `map.choose` · `map.ignore` · `map.sensitive` · `map.sensitiveSample` | — เลือก — · ไม่นำเข้า · ไม่นำเข้า (ข้อมูลอ่อนไหว) · ระบบไม่แสดงและไม่นำเข้า | — Choose — · Don't import · Not imported (sensitive) · Not shown or imported |
| `map.moneyHint` | ดูเป็นเรื่องเงิน — ถ้ามีแถวที่จ่ายแล้ว อย่านำเข้าแถวนั้น | Looks money-related — don't import rows that were paid. |
| `map.footnote` | * = ต้องมี · แต่ละช่องใช้ได้คอลัมน์เดียว · เลือก "ไม่นำเข้า" ได้ทุกคอลัมน์ | * = required · each field takes one column · any column can be "Don't import" |
| `map.required` · `map.missing` | ช่องที่ต้องมี · ยังไม่ได้เลือกคอลัมน์ | Required fields · No column chosen |
| `map.sheet` · `map.sheetHint` | ชีตที่ใช้ · เปลี่ยนชีต = อ่านไฟล์ใหม่ | Sheet · Changing the sheet reads the file again |
| `map.dateFormat` · `BE_DMY` `CE_DMY` `ISO` · `map.dateHint` | วันที่ในไฟล์เขียนแบบ · วัน/เดือน/ปี พ.ศ. · วัน/เดือน/ปี ค.ศ. · ปี-เดือน-วัน · ชื่อเดือน เช่น "16 ม.ค. 2570" อ่านได้เสมอ | Dates are written as · Day/month/year (Buddhist) · Day/month/year (CE) · Year-month-day · Month names such as "16 Jan 2027" always work |
| `map.onExisting` · `SKIP` · `BLOCK` | ถ้า{kind}นี้เคยนำเข้าแล้ว · ข้ามแถวนั้น · หยุด ให้ฉันแก้ไฟล์ | If it was already imported · Skip that row · Stop so I can fix the file |
| `map.ready` · `map.next` · `map.otherFile` | จับคู่ครบแล้ว — ขั้นต่อไประบบจะตรวจทุกแถว ยังไม่สร้างอะไร · ตรวจก่อนนำเข้า → · เลือกไฟล์อื่น | All matched. Next, every row is checked; nothing is created yet. · Check before import → · Choose another file |
| `check.ready` `check.warn` `check.mustFix` `check.skipped` | พร้อมนำเข้า · มีคำเตือน (นำเข้าได้) · ต้องแก้ หรือเลือกข้าม · ข้ามตามที่เลือก | Ready · Warnings (can import) · Must fix or skip · Skipped by you |
| `check.moneyNote.title` · `.body` | รุ่นนี้ไม่บันทึกเงินจากไฟล์ · นำเข้าได้เฉพาะการจองที่ยังไม่รับเงิน · การจองที่รับมัดจำแล้วให้ลงหน้าร้านเอง · การจองที่นำเข้าจะขึ้นเป็น "ค้างรับเต็มจำนวน" แล้วเก็บเงินที่หน้าการจองตามปกติ | This version does not record money from the file · Only unpaid bookings can be imported. Bookings with a deposit must be entered at the counter. Imported bookings show the full amount as outstanding; collect it on the booking as usual. |
| `check.reminderNote.title` · `.body` | ลูกค้าที่นำเข้าจะได้รับข้อความเตือนก่อนเดินทางตามค่าร้าน · ระบบไม่ส่งข้อความยืนยันการจองหรือทวงเงินให้การจองที่นำเข้า · แต่ถ้าร้านเปิด "เตือน 1 วันก่อนเดินทาง" หรือมีกฎอัตโนมัติของร้าน (เช่น เมื่อมีการจองใหม่ / ค้างจ่ายเลยกำหนด) ลูกค้ากลุ่มนี้จะได้รับด้วย | Imported customers get the pre-trip reminder per your settings · No booking confirmation or payment request is sent for imported bookings, but the "1 day before" reminder and your own automation rules (e.g. new booking, overdue payment) still apply. |
| `check.reportNote.title` · `.body` | ยอดรายงานตามวันจองจะขึ้นในวันนำเข้า · รายงานแบบ "นับตามวันจอง" จะเห็นการจองชุดนี้เป็นของวันที่ {date} และนับในช่องทาง "อื่น ๆ" · รายงานตามวันเดินทางถูกต้องตามปกติ | Booking-date reports count these on the import day · Reports by booking date show them on {date} under "Other". Travel-date reports are unaffected. |
| `check.noPriorPayment` | ฉันยืนยันว่าทุกแถวที่จะนำเข้ายังไม่ได้รับเงินเลย (ไม่มีมัดจำ ไม่มีโอน) — ต้องติ๊กก่อนนำเข้า | I confirm none of the rows to import has received any money (no deposit, no transfer). Required. |
| `check.filter.all` `problem` `mustFix` | ทั้งหมด {n} · มีปัญหา {n} · ต้องแก้ {n} | All {n} · With issues {n} · Must fix {n} |
| `check.csv` | ดาวน์โหลดรายการแถวที่มีปัญหา (.csv) | Download rows with issues (.csv) |
| `check.colRow` `colItem` `colAction` `colResult` | แถว · {kind}ในไฟล์ · ระบบจะทำ · ผลตรวจ | Row · {kind} in file · Action · Check result |
| `action.CREATE` `SKIP_EXISTS` `SKIPPED` `BLOCKED` · `action.MUST_FIX` · `action.APPROVAL` | สร้าง{kind} · ข้าม (มีแล้ว) · ข้ามตามที่เลือก · หยุด (มีแล้ว) · ต้องแก้ · รออนุมัติราคา | Create · Skip (exists) · Skipped · Blocked (exists) · Must fix · Awaiting price approval |
| `check.skipRow` · `check.unskip` · `check.samePerson` · `check.approvalLink` | ข้ามแถวนี้ · เลิกข้าม · เป็นคนเดียวกัน ผูกกับลูกค้าเดิม · ดูคำขออนุมัติ | Skip this row · Unskip · Same person — link to existing customer · View approval request |
| `check.hidden` · `check.first200` | ซ่อนแถวที่ไม่มีปัญหา {n} แถว · แสดงได้สูงสุด 200 แถวแรก | {n} rows without issues hidden · Showing the first 200 rows |
| `check.willCreate` | จะสร้าง {n} {kind} · {pax} คน · ยอดค้างรับ {amount} | Will create {n} · {pax} travellers · {amount} outstanding |
| `check.blockedBy` · `.mustFix` · `.approval` · `.noPrior` | ยังนำเข้าไม่ได้: · ต้องแก้หรือข้าม {n} แถว · แถว {rows} รออนุมัติราคา · ยังไม่ได้ติ๊กยืนยันว่ายังไม่ได้รับเงิน | Cannot import yet: · {n} rows to fix or skip · rows {rows} await price approval · confirm no money was received |
| `check.apply` · `check.recheck` · `check.backToMap` | นำเข้า {n} {kind} · ตรวจใหม่ · ← แก้การจับคู่ | Import {n} · Check again · ← Edit matching |
| `check.productsDraft.title` · `.body` | สินค้าที่นำเข้าเป็นแบบร่าง · ยังไม่เปิดขาย — ตรวจรูป คำบรรยาย และราคาในหน้าสินค้าก่อนเปิด · ระบบไม่แก้สินค้าที่มีอยู่แล้ว | Imported products are drafts · Not on sale yet. Check photos, descriptions and prices before publishing. Existing products are never changed. |
| `run.title` · `run.progress` · `run.leave.title` · `.body` | กำลังนำเข้า… · {done} จาก {total} {kind} · ข้าม {skipped} แถว · ปิดหน้านี้ได้ · ถ้าปิดหรือเน็ตหลุด กลับมาที่ "ประวัติการนำเข้า" แล้วกด "ทำต่อ" — ระบบทำต่อจากแถวที่ค้าง ไม่สร้างซ้ำ | Importing… · {done} of {total} · {skipped} rows skipped · You can leave this page · If you close it or lose connection, open the import history and press Continue. It resumes without duplicating. |
| `run.incomplete.title` · `.body` | นำเข้ายังไม่ครบ — {done} จาก {total} {kind} · การเชื่อมต่อหลุดระหว่างทาง แถวที่ทำแล้วยังอยู่ · กด "ทำต่อ" ระบบจะทำต่อจากแถวที่ค้าง ไม่สร้างซ้ำ | Import not finished — {done} of {total} · The connection dropped. Rows already done are kept; press Continue to resume without duplicates. |
| `done.title` · `done.body` | นำเข้าสำเร็จ {n} {kind} · ข้าม {skipped} แถว · ไม่สำเร็จ {failed} · ยอดค้างรับรวม {amount} (ยังไม่ได้รับเงิน) · เก็บเงินได้ที่หน้าการจองตามปกติ | Imported {n} · {skipped} skipped · {failed} failed · {amount} outstanding (unpaid) · collect on each booking as usual |
| `done.failedTitle` · `done.needsReview` · `done.failedNote` | ผล: สร้าง {n} · ไม่สำเร็จ {f} · ต้องให้คนตรวจ {r} · ต้องให้คนตรวจ · แถวที่ไม่สำเร็จไม่ได้สร้างอะไร — จองหน้าร้านเองทีละรายการ หรือแก้ไฟล์ให้เหลือเฉพาะแถวเหล่านี้แล้วนำเข้าใหม่ | Result: {n} created · {f} failed · {r} need review · Needs review · Failed rows created nothing. Book them at the counter or import a file with just those rows. |
| `done.goto` · `done.undoNote` | ดู{kind}ที่นำเข้า · ย้อนทั้งไฟล์ได้ถึง {date} 23:59 · การจองที่รับเงินในระบบแล้วจะย้อนไม่ได้ | View imported {kind} · Undo the whole file until {date} 23:59 · bookings paid in the system cannot be undone |
| `undo.title` · `undo.until` | ย้อนการนำเข้า "{file}"? · ย้อนได้ถึง {date} 23:59 | Undo the import of "{file}"? · Undo allowed until {date} 23:59 |
| `undo.what.BOOKINGS` | ยกเลิกการจอง {n} รายการที่สร้างจากไฟล์นี้ และคืนที่นั่งให้รอบ · ไม่มีเงินเข้า-ออก · ไม่ออกเอกสารเงิน · รายชื่อลูกค้าที่สร้างจากไฟล์นี้ยังอยู่ในสมุดลูกค้า · ประวัติการนำเข้ายังอยู่ | Cancels the {n} bookings from this file and returns their seats · no money moves · no money documents · customers created stay in the customer book · import history is kept |
| `undo.what.PRODUCTS` / `.DEPARTURES` | เก็บสินค้า {n} รายการที่สร้างจากไฟล์นี้เข้าคลัง (ไม่ลบ) / ยกเลิกรอบ {n} รอบที่สร้างจากไฟล์นี้ (เวลาเดิมสร้างซ้ำไม่ได้) | Archives the {n} products (not deleted) / Cancels the {n} departures (the same times cannot be reused) |
| `undo.cannot.title` · `.BOOKINGS` | ย้อนไม่ได้ · การจองที่รับเงินในระบบแล้ว · ถูกแก้หลังนำเข้า · เดินทางไปแล้ว · มีคำขอคืนเงินอื่นค้าง — ระบบจะแจ้งรายการก่อน ไม่เปลี่ยนอะไร | Cannot be undone · bookings paid in the system, changed after import, already travelled or with another open refund. You will see the list first; nothing changes. |
| `undo.automationNote` | ร้านที่ตั้งกฎอัตโนมัติเมื่อ "ยกเลิกการจอง" หรือ "คืนเงิน" — ลูกค้าอาจได้รับข้อความตามกฎนั้น | If your shop has automation rules on cancellation or refund, customers may get those messages. |
| `undo.reason` · `undo.reasonMin` | เหตุผล * · ใส่เหตุผลอย่างน้อย 3 ตัวอักษร | Reason * · At least 3 characters |
| `undo.cancel` · `undo.confirm` · `undo.confirm2` | ไม่ย้อน · ย้อน {n} {kind} · ยืนยันยกเลิก {n} รายการ — พิมพ์ {n} เพื่อยืนยัน | Keep · Undo {n} · Confirm cancelling {n} — type {n} to confirm |
| `undo.blockedTitle` · `undo.partial.title` · `.body` · `.cta` | ย้อนทั้งไฟล์ไม่ได้ · ย้อนเฉพาะรายการที่ย้อนได้ ({n} การจอง) · {k} รายการข้างบนจะถูกเก็บไว้ตามเดิม · ย้อนแบบนี้แล้วทำซ้ำไม่ได้ และจะย้อนรายการที่เหลือภายหลังไม่ได้ · ย้อน {n} การจองที่ย้อนได้ | Cannot undo the whole file · Undo only what can be undone ({n} bookings) · The {k} items above are kept. This cannot be repeated and the rest cannot be undone later. · Undo {n} bookings |
| `undo.halted.title` · `undo.resume` · `undo.gotoRefunds` | ย้อนค้างกลางทาง · ย้อนต่อ · ไปหน้าคำขอคืนเงิน | Undo stopped part-way · Continue undo · Open refund requests |
| `undo.expired.title` · `undo.depsHint` | หมดเวลาย้อนทั้งไฟล์แล้ว ({date}) · สินค้าและรอบ: ย้อนได้ทั้งไฟล์เท่านั้น | Undo window ended ({date}) · Products and departures can only be undone as a whole file |
| `undo.noPerm` | ย้อนได้เฉพาะผู้มีสิทธิ์ยกเลิกและคืนเงินการจอง | Only staff who can cancel and refund bookings can undo |
| `failCodes.CUTOFF_PASSED` (ทับข้อความบริการ) | เลยเวลาปิดรับของช่องทางนำเข้า — จองหน้าร้านแทน หรือตั้งเวลาปิดรับของการนำเข้าที่ ตั้งค่า › ทั่วไปและการขาย | The import cut-off has passed. Book at the counter, or set the import cut-off in Settings › General and sales. |
| `failCodes.REFUND_STATE` (ทับข้อความบริการ) | คำขอคืนเงินของการย้อนอยู่ในสถานะ {status} — ตรวจในหน้าคำขอคืนเงิน · {status}: REQUESTED รอตรวจ · QUOTED รอตรวจ · APPROVED อนุมัติแล้ว · EXECUTING กำลังคืน | The undo refund request is {status}; check the refund page. |
| `settings.section` | นำเข้าจากไฟล์ | Import from file |
| `settings.maxFileMb` | ขนาดไฟล์สูงสุด (MB) | Maximum file size (MB) |
| `todo.import` (มีแล้ว `setup.todo.import`) | นำเข้าการจองเดิม | Import existing bookings |

## 5. รหัสจากบริการ — ข้อความที่จอแสดง (ครบทุกรหัสที่ `import.ts` / `import-file.ts` ส่งจริง)
> ข้อเสนอ: แสดง `reason` (ไทย) / `reasonEn` (อังกฤษ) ของบริการตาม locale — บริการทำครบสองภาษาแล้ว และหลายรหัสมีตัวแปร (เลขแถว ชื่อปิดบัง) · คีย์ i18n ของจอใช้เฉพาะเปลือกจอ + 2 รหัสที่ทับ (ข้อ 4 `failCodes.*`) · รหัสที่ไม่รู้จัก ⇒ แสดง reason ของบริการ (ไม่แสดงรหัสดิบ)

**5.1 ระดับคำขอ (`ok:false` · `code`)**

| รหัส | ไทย | English |
|---|---|---|
| `NOT_FOUND` | ไม่พบชุดนำเข้าหรือหน่วยที่ระบุ หรือบัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูล | The import batch or unit was not found, or this account cannot import data. |
| `FORBIDDEN` | บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ — ต้องมีสิทธิ์นำเข้าและสิทธิ์ของงานที่ไฟล์จะสร้าง (สินค้า/ราคา/รอบ) | This account lacks permission: importing needs the import permission and the permissions of what the file creates (products, prices, departures). |
| `INVALID_INPUT` | ข้อมูลที่ส่งมายังไม่ครบหรือรูปแบบไม่ตรง — ตรวจแล้วลองอีกครั้ง | The request is incomplete or malformed. Check it and try again. |
| `BUSY` | มีการนำเข้า/ย้อนกลับของหน่วยนี้กำลังทำอยู่ — รอสักครู่แล้วลองใหม่ | Another import or undo is running for this unit. Wait a moment and try again. |
| `UNAVAILABLE` | ระบบนำเข้าขัดข้องชั่วคราว — แถวที่ทำแล้วยังอยู่ ลองกดทำต่ออีกครั้ง | The import service hit a temporary error. Rows already done are kept; try continuing again. |
| `MAPPING_INCOMPLETE` | ยังจับคู่คอลัมน์ที่จำเป็นไม่ครบ — เลือกคอลัมน์ให้ช่องที่มีดอกจันทุกช่อง | Required columns are not mapped yet. Map every required field. |
| `HAS_MUST_FIX` | ยังมีแถวที่ต้องแก้ — แก้ไฟล์แล้วอัปโหลดใหม่ หรือเลือกข้ามแถวนั้นก่อนยืนยัน | Some rows must be fixed. Fix the file and upload again, or skip those rows before confirming. |
| `STALE_PREVIEW` | ข้อมูลในระบบเปลี่ยนไปหลังตรวจ — ตรวจใหม่อีกครั้งแล้วจึงยืนยัน | Data changed after the check. Run the check again before confirming. |
| `NOT_APPLIED` | ชุดนี้ยังไม่ได้นำเข้า จึงไม่มีอะไรให้ย้อน | This batch has not been imported, so there is nothing to undo. |
| `UNDO_EXPIRED` | เลยกำหนดย้อนกลับของชุดนี้แล้ว — แก้รายการทีละรายการในหน้าสินค้า/รอบแทน | The undo window for this batch has passed. Edit the items one by one instead. |
| `UNDO_BLOCKED` | ย้อนชุดนี้ไม่ได้ เพราะของบางรายการถูกใช้หรือถูกแก้ไปแล้ว — ดูรายการเหตุด้านล่าง (ระบบยังไม่ได้เปลี่ยนอะไร) | This batch cannot be undone because some items are in use or were edited. See the reasons below (nothing was changed). |
| `FILE_TOO_LARGE` | ไฟล์ใหญ่เกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้ | The file is larger than allowed. Split it or remove unused columns. |
| `TOO_MANY_ROWS` | ไฟล์มีแถวเกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์ | The file has more rows than allowed. Split it into several files. |
| `BAD_STATE` | ชุดนี้ย้อนกลับแล้ว — อัปโหลดไฟล์อีกครั้งเพื่อเริ่มชุดใหม่ | This batch was undone. Upload the file again to start over. |
| `INITIATOR_GONE` | ผู้ที่เริ่มนำเข้าชุดนี้ไม่ได้เป็นสมาชิกหรือไม่มีสิทธิ์แล้ว — ทำต่อแทนไม่ได้ ให้ย้อนชุดนี้แล้วนำเข้าใหม่ | The person who started this import is no longer a member or lost permission. It cannot be continued; undo it and import again. |
| `UNSUPPORTED_FORMAT` | ระบบอ่านไฟล์ชนิดนี้ไม่ได้ — ใน Excel หรือ Google Sheets ให้บันทึกเป็น .xlsx หรือ CSV UTF-8 แล้วอัปโหลดใหม่ | This file type cannot be read. Save it as .xlsx or CSV UTF-8 in Excel or Google Sheets and upload again. |
| `UNSAFE_FILE` | ไฟล์นี้ใหญ่ผิดปกติเมื่อคลายออกหรือมีส่วนประกอบมากเกินไป — ระบบไม่เปิดเพื่อความปลอดภัย บันทึกเป็นไฟล์ใหม่แล้วลองอีกครั้ง | This file expands to an unusual size or has too many parts, so it was not opened. Save it as a new file and try again. |
| `EMPTY_FILE` | ไฟล์ว่าง หรือมีแต่แถวหัวคอลัมน์ — ใส่ข้อมูลสินค้าหรือรอบเดินทางอย่างน้อย 1 แถว ⚠ (ข้อความไม่พูดถึงการจอง — ข้อ 6.9) | The file is empty or has only a header row. Add at least one row of products or departures. |
| `SHEET_NOT_FOUND` | ไม่พบชีตที่เลือกในไฟล์นี้ — เลือกชีตใหม่ | The selected sheet was not found in this file. Choose another sheet. |
| `TOO_MANY_COLUMNS` | ไฟล์มีเกิน 60 คอลัมน์ — ลบคอลัมน์ที่ไม่ใช้ออกก่อน | The file has more than 60 columns. Remove unused columns first. |
| `TOO_MANY_ROWS` (ตอนอัปโหลด) | ไฟล์มี {n} แถว เกินที่ตั้งไว้ {max} แถว — แบ่งเป็นหลายไฟล์ | The file has {n} rows, more than the {max} allowed. Split it into several files. |
| `FILE_TOO_LARGE` (ตอนอัปโหลด) | ไฟล์ใหญ่เกิน {mb} MB — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้ | The file is larger than {mb} MB. Split it or remove unused columns. |

**5.2 รายแถว (`issues[]` ของพรีวิว · `blockers[]` ของการย้อน) — ข้อความคงที่จาก `I` (`import.ts:180–258`)**

| รหัส | ไทย | English |
|---|---|---|
| `CELL_TOO_LONG` | ช่องในแถวนี้ยาวเกิน 1,000 ตัวอักษร — ย่อข้อความในไฟล์ | A cell in this row is longer than 1000 characters. Shorten it in the file. |
| `NAME_TOO_LONG` | ชื่อยาวเกิน 160 ตัวอักษร | The name is longer than 160 characters. |
| `NAME_REQUIRED` | ไม่มีชื่อสินค้า | The product name is empty. |
| `NAME_FORMULA` | ชื่อสินค้าเป็นสูตรของ Excel (ขึ้นต้นด้วย = + - @) — พิมพ์เป็นข้อความธรรมดา | The product name is a spreadsheet formula (starts with = + - @). Type plain text. |
| `OPTION_FORMULA` | ชื่อตัวเลือกเป็นสูตรของ Excel — พิมพ์เป็นข้อความธรรมดา | The option name is a spreadsheet formula. Type plain text. |
| `TYPE_INVALID` | ประเภทสินค้าอ่านไม่ได้ — ใช้ ทัวร์ / Liveaboard / สถานที่ (หรือ TOUR LIVEABOARD ATTRACTION) | Unknown product type. Use TOUR, LIVEABOARD or ATTRACTION. |
| `TIME_UNUSED` | เวลาออกอ่านไม่ได้ (ระบบยังไม่เก็บเวลาออกของสินค้า — ตั้งเวลาที่รอบแทน) | The departure time could not be read (product departure times are not stored; set times on departures). |
| `DURATION_INVALID` | ระยะเวลาอ่านไม่ได้ — ใช้รูป 8 ชม. · 4:00 · 90 นาที · 2 วัน | The duration could not be read. Use 8 h, 4:00, 90 min or 2 days. |
| `DURATION_MISSING` | ยังไม่มีระยะเวลา — ต้องใส่ในหน้าสินค้าก่อนสร้างรอบ | No duration yet. Set it on the product before creating departures. |
| `PRICE_REQUIRED` | ไม่มีราคาผู้ใหญ่ | The adult price is empty. |
| `PRICE_INVALID` | ราคาผู้ใหญ่ไม่ใช่จำนวนเงิน — ใช้ตัวเลข เช่น 2500 หรือ 2,500.00 | The adult price is not an amount. Use a number such as 2500 or 2,500.00. |
| `CHILD_PRICE_INVALID` | ราคาเด็กไม่ใช่จำนวนเงิน — ใช้ตัวเลข หรือเว้นว่าง | The child price is not an amount. Use a number or leave it empty. |
| `CHILD_TYPE_MISSING` | สินค้านี้ไม่มีประเภทผู้เดินทาง "เด็ก" ตามค่าตั้งช่วงอายุ — ไม่ได้ตั้งราคาเด็ก | This product has no child traveller type under the age settings; the child price was not set. |
| `PRODUCT_EXISTS` | มีสินค้านี้อยู่แล้ว — ระบบไม่แก้สินค้าเดิม (เพิ่มตัวเลือก/ราคาในหน้าสินค้า) | This product already exists. The import does not change existing products (add options or prices on the product page). |
| `PRODUCT_OPTION_EXISTS` | มีสินค้าและตัวเลือกนี้อยู่แล้ว (ข้าม) | This product and option already exist (skipped). |
| `ALREADY_IMPORTED` | แถวนี้นำเข้าแล้วในชุดก่อน (ยังไม่ได้ย้อน) | This row was already imported in an earlier batch (not undone). |
| `EXISTS_BLOCKED` | มีอยู่แล้วในระบบ และเลือกไว้ว่า "ห้ามมีซ้ำ" — ลบแถวนี้ออกจากไฟล์หรือเปลี่ยนเป็น "ข้ามที่มีแล้ว" | It already exists and the batch is set to block existing items. Remove the row or choose to skip existing items. |
| `PRODUCT_REQUIRED` | ไม่มีชื่อหรือรหัสสินค้า | The product name or code is empty. |
| `PRODUCT_NOT_FOUND` | ไม่พบสินค้าชื่อ/รหัสนี้ในหน่วย — นำเข้าสินค้าก่อน หรือแก้ชื่อให้ตรง | No product with this name or code in the unit. Import the product first or fix the name. |
| `PRODUCT_AMBIGUOUS` | ชื่อนี้ตรงกับสินค้ามากกว่า 1 รายการ — ใช้รหัสสินค้า (ชื่อลิงก์) แทน | This name matches more than one product. Use the product code (link name) instead. |
| `OPTION_NOT_FOUND` | ไม่พบตัวเลือกชื่อนี้ในสินค้า (หรือปิดใช้อยู่) | No active option with this name in the product. |
| `OPTION_REQUIRED` | สินค้านี้มีหลายตัวเลือก — ระบุตัวเลือก | This product has several options. Specify the option. |
| `DATE_REQUIRED` | ไม่มีวันเดินทาง | The date is empty. |
| `DATE_INVALID` | วันที่อ่านไม่ได้หรือไม่มีจริง — ใช้รูป 15/01/2570 · 15 ม.ค. 2570 · 2027-01-15 | The date is unreadable or does not exist. Use 15/01/2570, 15 Jan 2027 or 2027-01-15. |
| `DATE_YEAR_4_DIGITS` | วันที่แบบชื่อเดือนต้องเขียนปี 4 หลัก เช่น 15 ม.ค. 2570 หรือ 15 ม.ค. 2027 | Dates with a month name need a 4-digit year, e.g. 15 Jan 2027 or 15 ม.ค. 2570. |
| `DATE_CE_IN_BE` | ปีเป็น ค.ศ. แต่ชุดนี้ตั้งรูปวันที่เป็น พ.ศ. — เปลี่ยนรูปวันที่ของชุดเป็น ค.ศ. หรือแก้ปีในไฟล์ | The year is in CE but the batch date format is Buddhist Era. Switch the batch date format to CE or fix the year. |
| `DATE_AMBIGUOUS` | วันกับเดือนสลับกันได้ — ระบบอ่านตามรูปวันที่ของชุด (วัน/เดือน/ปี) ตรวจให้แน่ใจ | Day and month could be swapped; the batch date format (day/month/year) was used. Please double-check. |
| `DATE_OUT_OF_RANGE` | วันที่อยู่นอกช่วงที่ระบบรับ (ไม่เกิน 730 วันจากวันนี้) | The date is outside the accepted range (within 730 days of today). |
| `TIME_REQUIRED` | ไม่มีเวลาออก | The departure time is empty. |
| `TIME_INVALID` | เวลาออกอ่านไม่ได้ — ใช้รูป 08:30 · 8.30 · 0830 · 8:30 น. | The departure time could not be read. Use 08:30, 8.30, 0830 or 8:30 am. |
| `CAPACITY_INVALID` | จำนวนที่นั่งต้องเป็นจำนวนเต็ม 1–999 | Seats must be a whole number from 1 to 999. |
| `MINPAX_INVALID` | ขั้นต่ำออกเดินทางต้องเป็นจำนวนเต็ม 1–999 หรือเว้นว่าง | The minimum must be a whole number from 1 to 999, or empty. |
| `MINPAX_OVER_CAPACITY` | ขั้นต่ำออกเดินทางมากกว่าจำนวนที่นั่ง | The minimum to depart is larger than the seats. |
| `PAST_DEPARTURE` | เวลาออกของรอบนี้ผ่านไปแล้ว — รอบที่จบแล้วไม่ต้องนำเข้า | This departure time has already passed. Past trips are not imported. |
| `NO_DURATION` | ตัวเลือกนี้ยังไม่มีระยะเวลา — ใส่ระยะเวลาในหน้าสินค้าก่อน | This option has no duration yet. Set it on the product first. |
| `SLOT_CANCELLED_BEFORE` | เวลานี้เคยมีรอบที่ถูกยกเลิก (หรือย้อนการนำเข้า) แล้ว ระบบสร้างรอบเวลาเดิมซ้ำไม่ได้ — เปลี่ยนเวลาออกอย่างน้อย 1 นาที | A departure at this time was cancelled (or its import undone) and the same time cannot be reused. Shift the time by at least one minute. |
| `DEPARTURE_EXISTS` | มีรอบนี้อยู่แล้ว (ข้าม) | This departure already exists (skipped). |
| `DUP_IN_FILE` | ซ้ำกับแถวก่อนหน้าในไฟล์ (ข้าม) | Duplicates an earlier row in the file (skipped). |
| `CREATOR_FAILED` | สินค้าของแถวนี้สร้างไม่สำเร็จในแถวก่อนหน้า | The product for this row failed in an earlier row. |
| `SERVICE_ERROR` | ระบบสร้างรายการของแถวนี้ไม่สำเร็จ — ดูเหตุแล้วลองนำเข้าแถวนี้ใหม่ | The item for this row could not be created. Check the reason and import the row again. |
| `BOOKER_REQUIRED` | ไม่มีชื่อผู้จอง | The booker name is empty. |
| `BOOKER_FORMULA` | ชื่อผู้จองเป็นสูตรของ Excel (ขึ้นต้นด้วย = + - @) — พิมพ์เป็นข้อความธรรมดา | The booker name is a spreadsheet formula. Type plain text. |
| `EMAIL_INVALID` | อีเมลไม่ถูกรูปแบบ — แก้หรือเว้นว่าง | The email is not valid. Fix it or leave it empty. |
| `PHONE_INVALID` | เบอร์โทรไม่ครบ (ต้องมีอย่างน้อย 8 หลัก) — แก้หรือเว้นว่าง | The phone number is too short (at least 8 digits). Fix it or leave it empty. |
| `PAID_INVALID` | ช่อง "รับแล้ว" ไม่ใช่จำนวนเงิน (เช่น "จ่ายแล้ว" ✓) — ใส่ 0 ถ้ายังไม่ได้รับเงิน ระบบไม่ตีความเป็น 0 ให้ | The "paid" cell is not an amount (e.g. a tick or text). Enter 0 if nothing was paid; it is not read as 0. |
| `PRIOR_PAYMENT_NOT_SUPPORTED` | รุ่นนี้ยังนำเข้าการจองที่รับเงินแล้วไม่ได้ — บันทึกหน้าร้านเอง | Bookings with money already received cannot be imported yet. |
| `CURRENCY_NOT_THB` | สินค้านี้ขายเป็นเงินต่างประเทศ — รุ่นนี้นำเข้าได้เฉพาะการจองเงินบาท | This product is priced in a foreign currency; only baht bookings can be imported. |
| `DEPARTURE_NOT_FOUND` | ไม่มีรอบของสินค้าในวันและเวลานี้ — นำเข้ารอบก่อน | No departure of this product at this date and time. Import the departure first. |
| `DEPARTURE_CLOSED` | รอบนี้ปิดรับหรือยกเลิกแล้ว | This departure is closed or cancelled. |
| `DEPARTURE_PAST` | รอบนี้ออกเดินทางไปแล้ว — การเดินทางที่จบแล้วไม่นำเข้า | This departure has already left; past trips are not imported. |
| `CUTOFF_PASSED` | เลยเวลาปิดรับของช่องทางนำเข้า — ตั้งเวลาปิดรับของช่องทางนำเข้า (perChannel.IMPORT) ในค่าตั้ง trips.sell.cutoff หรือจองหน้าร้าน | The cut-off for the import channel has passed. Set perChannel.IMPORT in trips.sell.cutoff or book at the counter. |
| `STOP_SELL` | รอบนี้ถูกหยุดขายสำหรับช่องทางนำเข้า | Sales of this departure are stopped for the import channel. |
| `PAX_INVALID` | จำนวนคนต้องเป็นจำนวนเต็ม รวมกัน 1–50 คนต่อการจอง | The party size must be whole numbers totalling 1–50 per booking. |
| `PAX_TYPE_MISSING` | สินค้านี้ไม่มีประเภทผู้เดินทางที่ไฟล์ระบุ (ผู้ใหญ่/เด็ก) | This product has no traveller type for the file (adult/child). |
| `TOTAL_INVALID` | ราคารวมไม่ใช่จำนวนเงิน — แก้หรือเว้นว่าง | The total is not an amount. Fix it or leave it empty. |
| `TOTAL_MISMATCH` | ราคารวมในไฟล์ไม่ตรงกับจำนวนคน × ราคาต่อคน (ต่างเกิน 1 บาท) | The file total differs from party size × price per person by more than 1 baht. |
| `SYSTEM_PRICE` | ไฟล์ไม่มีราคาต่อคน — ใช้ราคาปัจจุบันของระบบ | No price per person in the file; the current system price is used. |
| `NO_OVERRIDE_PERMISSION` | ราคาในไฟล์ต่างจากราคาระบบ แต่บัญชีนี้ไม่มีสิทธิ์แก้ราคามือ | The file price differs from the system price but this account cannot override prices. |
| `PRICE_APPROVAL_NO_POLICY` | ราคาในไฟล์ต่ำกว่าเพดานที่ต้องอนุมัติ แต่ร้านยังไม่มีสายอนุมัติราคาแก้มือ — ตั้งสายอนุมัติ หรือปรับเพดานชั่วคราว | The file price is below the approval threshold but the shop has no price-override approval flow. |
| `PRICE_NEEDS_APPROVAL` | ราคาในไฟล์ต่ำกว่าเพดาน — ยื่นขออนุมัติแล้ว รอผู้อนุมัติก่อนยืนยันนำเข้า | The file price is below the threshold; approval was requested. Wait for it before confirming. |
| `PRICE_APPROVAL_REJECTED` | คำขออนุมัติราคานี้ถูกปฏิเสธหรือยกเลิก — แก้ราคาในไฟล์ | The price approval was rejected or cancelled. Fix the price in the file. |
| `QUOTE_FAILED` | คิดราคาของแถวนี้ไม่ได้ — ตรวจสินค้า รอบ และจำนวนคน | This row could not be priced. Check the product, departure and party size. |
| `REF_DUP_IN_FILE` | เลขที่จองเดิมซ้ำในไฟล์ | The original booking ref repeats in the file. |
| `POSSIBLE_DUPLICATE` | อาจเป็นการจองซ้ำ (รอบ เบอร์ และจำนวนคนเดียวกัน) | Possibly a duplicate booking (same departure, phone and party size). |
| `NOT_ENOUGH_SEATS` | ที่นั่งไม่พอ | Not enough seats. |
| `NEEDS_REVIEW` | แถวนี้ต้องให้คนตรวจ — อาจมีการจองแล้ว ระบบไม่ลองซ้ำ ตรวจในหน้าการจองแล้วทำรายการเอง | This row needs review; a booking may already exist. The system does not retry; check the bookings page. |
| `MONEY_COLUMN_UNMAPPED` | ไฟล์มีคอลัมน์ที่ดูเป็นเรื่องเงินแต่ไม่ได้จับคู่ | Some money-like columns are not mapped. |
| `NO_PRIOR_PAYMENT_UNCONFIRMED` | ยังไม่ได้ติ๊กยืนยันว่า "ทุกแถวยังไม่ได้รับเงินเลย" — ติ๊กก่อนยืนยันนำเข้า | Confirm that no row has received any money before importing. |
| `BOOKING_PAID` | การจองนี้มีการรับเงินแล้ว — ย้อนไม่ได้ ให้คืนเงินตามทางปกติ | This booking already has money received; it cannot be undone here. Refund it the normal way. |
| `BOOKING_CHANGED` | การจองนี้ถูกเปลี่ยนหลังนำเข้า — ย้อนไม่ได้ | This booking was changed after the import; it cannot be undone. |
| `BOOKING_TRAVELLED` | การจองนี้เดินทางไปแล้ว — ย้อนไม่ได้ | This booking has already travelled; it cannot be undone. |
| `DEPARTURE_CANCELLED` | รอบของการจองนี้ถูกร้านยกเลิก — จัดการผ่านหน้ายกเลิกรอบ | The shop cancelled this booking's departure; handle it on the departure cancellation page. |
| `REFUND_IN_PROGRESS` | การจองนี้มีคำขอคืนเงินที่ไม่ได้มาจากการย้อนนี้ค้างอยู่ | This booking has an open refund request that is not from this undo. |
| `REFUND_WITHDRAWN_BY_OTHER` | คำขอคืนเงินยอด 0 ของการย้อนถูกถอนหรือปฏิเสธโดยผู้อื่น — เก็บการจองไว้ ตรวจในหน้าการจอง | The zero refund request of this undo was withdrawn or rejected by someone else; the booking is kept. |
| `PRICE_CHANGED_SINCE_PREVIEW` | ราคาเปลี่ยนหลังตรวจแห้ง — ไม่ได้จองแถวนี้ | The price changed after the check; this row was not booked. |
| `REFUND_NOT_ZERO` | ยอดคืนเงินของการจองนี้ไม่เป็นศูนย์ (มีการรับเงินแทรก) — ถอนคำขอแล้ว และเก็บการจองไว้ | The refund amount is not zero (money was received meanwhile); the request was withdrawn and the booking kept. |
| `EXISTS_NOT_OURS` | มีรายการนี้ถูกสร้างระหว่างตรวจกับยืนยัน (ไม่ใช่ของชุดนี้) | This item was created by someone else between the check and the confirmation. |

**5.3 รหัสที่ข้อความสร้างตอนทำงาน (ไม่อยู่ในตาราง `I` — มีเลขแถว/ชื่อ)**

| รหัส | ไทย (รูป) | English (รูป) |
|---|---|---|
| `PHONE_OTHER_CUSTOMER` (MUST_FIX → WARN เมื่อติ๊ก) | เบอร์นี้เป็นของลูกค้า {ชื่อปิดบัง} ในสมุดลูกค้า — แก้เบอร์ หรือติ๊กยืนยันว่าเป็นคนเดียวกัน (การจองจะผูกกับลูกค้าเดิม) | This phone belongs to an existing customer ({masked}). Fix the phone or confirm it is the same person (the booking will be linked to that customer). |
| `PHONE_SHARED_NAMES` (MUST_FIX ติ๊กข้ามไม่ได้) | เบอร์นี้ใช้กับชื่ออื่นในแถว {n} ของไฟล์ — ระบบจะผูกเป็นลูกค้าคนเดียวกัน แก้เบอร์หรือชื่อให้ตรง | This phone is used with another name in row {n}; both bookings would be linked to one customer. Fix the phone or the name. |
| `PRICE_APPROVAL_SHARED` | ราคาที่ต้องอนุมัติของแถวนี้เหมือนแถว {n} ทุกอย่าง — คำอนุมัติใช้ได้ครั้งเดียว … | (ตามบริการ `import.ts:1685`) |
| `POSSIBLE_DUPLICATE` / `REF_DUP_IN_FILE` / `DUP_IN_FILE` | อาจซ้ำกับแถว {n} … / เลขที่จองเดิมซ้ำกับแถว {n} ในไฟล์ / ซ้ำกับแถวก่อนหน้าในไฟล์ (ข้าม) — แถว {n} | Possibly the same booking as row {n} … / The original booking ref repeats row {n} … / Duplicates an earlier row … Row {n}. |
| `DEPENDENT_BATCH` (ตัวกั้นย้อน) | สินค้าของแถว {n} มีรอบจากชุดนำเข้าอื่น ({batchId}) — ย้อนชุดนั้นก่อน ⚠ แสดงรหัสชุดดิบ — จอควรแปลงเป็นชื่อไฟล์ (ข้อ 6.6) | The product of row {n} has departures from another import batch ({batchId}). Undo that batch first. |
| `PRODUCT_IN_USE` | สินค้าของแถว {n} มีรอบที่สร้างนอกชุดนี้แล้ว / มีการจองแล้ว / ถูกแก้หลังนำเข้า | The product of row {n} has departures created outside this batch / already has bookings / was edited after the import. |
| `DEPARTURE_SOLD` | รอบของแถว {n} มีที่นั่งถูกถือ/ขาย/กันโควตาแล้ว {k} ที่ — ย้อนทั้งชุดไม่ได้ (+ "ย้อนชุดการจองก่อน" เมื่อมาจากชุดการจอง) | The departure of row {n} already has {k} seats held, sold or reserved. |
| `REFUND_STATE` | คำขอคืนเงินของการย้อนอยู่ในสถานะ {STATUS ดิบ} — ตรวจในหน้าคำขอคืนเงิน ⚠ จอทับด้วย `failCodes.REFUND_STATE` | The undo refund request is {STATUS}; check it on the refund page. |
| `REFUND_NOT_CREATED` | (ใช้ข้อความ `SERVICE_ERROR`) | (SERVICE_ERROR) |
| `UNDO_BLOCKED` แบบหยุดกลางทาง (`halted:true`) | ย้อนไปแล้ว {u} รายการ ยังเหลือ {r} รายการที่ย้อนไม่ได้ — ชุดกลับเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง แก้แล้วกดย้อนอีกครั้งได้ภายในกำหนดเดิม | {u} items were undone and {r} could not be. The batch is back to "imported". See the reasons below; fix them and undo again within the original window. |
| รหัสของบริการปลายทาง (ผ่าน `serviceIssue`: `VALIDATION` `SLUG_TAKEN` `SETTINGS_INVALID` ฯลฯ) | ข้อความไทยของบริการนั้น | ⚠ `The item for this row could not be created… (CODE)` — มีรหัสดิบในวงเล็บ (ข้อ 6.8) |

## 6. สิ่งที่บริการ/VM ของรอบ a/c ยังไม่มีแต่จอต้องใช้
1. **ชื่อผู้ทำ** — `listTripImports`/`getTripImport` คืนแค่ `createdById` · จอต้องการชื่อ+บทบาท (ฉาก A) ⇒ VM ฝั่งหน้า (page loader) แปลงจากสมาชิกของร้าน หรือบริการเพิ่ม `createdByName`
2. **ตัวนับต่อชุดในรายการ** — view มี `done` `failed` + `summary` (ของตอนตรวจ) แต่ไม่มี `skipped` `kept` `undone` (มีใน `countsOf` ภายใน) ⇒ เพิ่มใน `TripImportView`
3. **ข้อมูลหยุดย้อนหลังโหลดหน้าใหม่** — `lastError` (haltedAt/undone/remaining/blockers) ไม่ออก view · ผลแบบนี้มีเฉพาะในคำตอบของ `undoTripImport` ครั้งนั้น ⇒ ฉาก K "ย้อนค้างกลางทาง" แสดงซ้ำไม่ได้หลังรีเฟรช ⇒ เพิ่ม `halted` ใน view
4. **ตัวอย่างค่า (samples) ตอนกลับมาทำต่อ** — `samples` มีเฉพาะผลอัปโหลด · `getTripImport`/`guessTripImport` ไม่คืน ⇒ ร่างที่ "ทำต่อ" จากประวัติจะไม่มีคอลัมน์ตัวอย่าง (ข้อมูลส่วนบุคคล — ต้องปิดบังแบบเดียวกับตอนอัปโหลด) ⇒ เพิ่ม `samples` (ปิดบัง) ใน `getTripImport` ขณะยังไม่ purge · รวมถึง `proposal`/`sheets`
5. **คำขออนุมัติราคาต่อแถว** — แถว `PRICE_NEEDS_APPROVAL` ไม่มีรหัสคำขอ/สถานะใน DTO (`summary.approvalIds` เป็น map entityId → requestId ภายใน) ⇒ ลิงก์ "ดูคำขออนุมัติ" + สถานะ "อนุมัติแล้ว" ทำไม่ได้ ⇒ เพิ่ม `approvalRequestId` ต่อแถวพรีวิว
6. **ชื่อไฟล์ของชุดที่กั้น** — `DEPENDENT_BATCH` ใส่ batchId ดิบในข้อความ · ตัวกั้นไม่มีฟิลด์ `batchId` แยก ⇒ จอแปลงเป็นชื่อไฟล์ไม่ได้
7. **ยอดเงิน/จำนวนคนต่อแถวและรวม** — พรีวิวมีแค่ `label` ข้อความ · ไม่มี `pax` `expectedGross` ต่อแถว ⇒ "จะสร้าง N การจอง · คน · ยอดค้างรับ" (ฉาก D/E) และคอลัมน์ยอดในผล (ฉาก E) ทำไม่ได้ ⇒ เพิ่มในแถวพรีวิว (ไม่ใช่ข้อมูลบุคคล) หรือตัดออกจากจอ · ที่นั่งก่อน/หลังต่อรอบ (ใบ §10 จอ 4) ก็ไม่มี ⇒ ภาพนี้ใส่ไว้แค่ในข้อความ `NOT_ENOUGH_SEATS` ("เหลือ 2 ที่") ซึ่งบริการ**ยังไม่**ใส่ตัวเลข
8. **ข้อความภาษาอังกฤษของรหัสปลายทาง** มีรหัสดิบในวงเล็บ (`serviceIssue` `import.ts:265`) · `REFUND_STATE` มีสถานะดิบ · `CUTOFF_PASSED` พูดถึงคีย์ค่าตั้ง `perChannel.IMPORT` `trips.sell.cutoff` (ภาษาเทคนิค) ⇒ จอทับ 2 รหัส (ข้อ 4) · ที่เหลือแก้ที่บริการ
9. **`EMPTY_FILE`** ข้อความพูดถึง "สินค้าหรือรอบเดินทาง" แม้เป็นไฟล์การจอง
10. **ไฟล์ตัวอย่างต่อชนิด** — ไม่มีบริการ ⇒ เสนอสร้างฝั่งเซิร์ฟเวอร์จาก `TRIP_IMPORT_FIELDS` (หัวคอลัมน์ `labelTh` + 2 แถวตัวอย่าง) ผ่าน `safeCsvLine` + BOM UTF-8 · เส้นทางดาวน์โหลดใหม่ใต้ `trips/import/**`
11. **สิทธิ์สำหรับวาดจอ** — ไม่มี VM บอกว่าผู้ใช้ทำอะไรได้: นำเข้าชนิดไหน (`KIND_PERMS`) · ย้อนชนิดไหน (`UNDO_PERMS`) · มี `trips.price.override` ไหม ⇒ จอซ่อนปุ่มก่อนกดไม่ได้ ⇒ เพิ่ม `capabilities` ใน list/get หรือ page loader ตรวจสิทธิ์เอง · `listTripImports` ของผู้ไม่มี `trips.import` คืน NOT_FOUND (ใช้เป็น "หน้าไม่พบ" ได้)
12. **ค่าตั้งที่จอต้องรู้** — จอแสดง "ย้อนได้ภายใน {undoDays} วัน" "ไม่เกิน {mb} MB" "{maxRows} แถว" "ลบใน {keepFileDays} วัน" แต่ไม่มีบริการอ่านค่า `trips.import.*` แบบสั้น (มี `settingsOf` ภายใน) ⇒ ส่งใน VM
13. **กำหนดลบร่าง** — ร่างลบเมื่อค้าง > 7 วัน (`DRAFT_KEEP_DAYS`) แต่ view ไม่มีวันหมดอายุ ⇒ จอคิดเอง `createdAt + 7 วัน` หรือบริการส่ง `draftExpiresAt`
14. **ค่าตั้งหมวดนำเข้าไม่แสดงในจอตั้งค่า** — กลุ่ม `import` (จาก `trips.import.*`) ไม่อยู่ใน `TRIPS_SETTINGS_SECTIONS` (`trips-shared.ts:27`) ⇒ ตอนนี้ไม่มีที่แก้ค่าเลย · `maxFileBytes` ชนิด `int` ไบต์ (จอควรแสดง MB)
15. **ลงทะเบียนงานลบตามกำหนด** (`purgeTripImports` · ล้างชุดค้าง APPLYING/UNDOING) — เงื่อนไขรับรอบ d ตามมติรอบ 3 · ไม่ใช่จอ แต่ป้าย "ลบอัตโนมัติ 30 วัน" ในฉาก A จะไม่จริงจนกว่าจะลงทะเบียน
16. **คำขอแรกช้า** — ตรวจแห้ง 200 แถว ≈ 20 วิ (มติรอบ 5) ⇒ จอต้องมีสถานะ "กำลังตรวจ…" ระหว่างรอ (ไม่ได้วาดเป็นฉากแยก — ใช้แถบความคืบหน้าแบบไม่มีตัวเลข)

## 7. จุดที่ต้องให้ผู้คุมตัดสิน
1. **ทางเข้า**: ภาพใช้ปุ่ม "นำเข้าจาก Excel" บนหัวหน้าสินค้า/รอบ/การจอง + รายการ "ทำต่อเมื่อพร้อม" · **ไม่เพิ่มแท็บที่ 7** ในแถบทัวร์ — ถ้าต้องการแท็บ ต้องแตะ `trips-shared.ts` + `TripsNav.tsx` + `loadTripsNav`
2. **ไฟล์ต้องห้าม**: เปลี่ยนรายการ "ทำต่อเมื่อพร้อม" ต้องแก้ `onboarding-core.ts:267` (`soon("T1.10")` → `done(false, …/trips/import)`) — ใบ §8 ห้าม `onboarding*.ts` แต่ §8(d) สั่ง "ลิงก์ 1 บรรทัดในจอ T1.9" ⇒ อนุญาต 1 บรรทัดหรือไม่ · หมวดค่าตั้ง (ข้อ 6.14) ต้องแก้ `trips-shared.ts` (+ การแสดง MB)
3. **ข้อความของบริการหรือคีย์ i18n**: เสนอแสดง `reason/reasonEn` ของบริการสำหรับผลตรวจรายแถวและตัวกั้น · ทับเฉพาะ `CUTOFF_PASSED` `REFUND_STATE` · ทางเลือก: ย้ายทุกข้อความเป็นคีย์ i18n (≈ 95 คีย์ + ตัวแปร) — งานมากขึ้นและข้อความสองที่อาจไม่ตรงกัน
4. **ข้อ 6.1–6.7, 6.11–6.13** ต้องเพิ่มใน `import.ts` (ไฟล์ของรอบ a/c) — รอบ d แตะได้ไหม หรือทำใน page loader อย่างเดียว (ข้อ 6.4–6.7 ทำใน loader ไม่ได้เพราะข้อมูลอยู่ใน `parsed`/plan ภายใน) · ถ้าไม่ให้แตะ: ตัดยอดเงิน/คน/ลิงก์คำขออนุมัติ/ชื่อไฟล์ตัวกั้น ออกจากภาพ
5. **ยืนยันขั้นที่ 2 ของการย้อน** — ภาพเสนอ "พิมพ์จำนวนรายการ" (กันกดพลาด) · ทางเลือก: กล่องยืนยันซ้ำธรรมดา
6. **ติ๊ก/ข้ามแถว = ตรวจใหม่อัตโนมัติ** (`skipRows` `samePartyRows` อยู่ใน previewHash) — การจอง 200 แถวใช้ ~20 วิ ต่อครั้ง · เสนอ: เก็บการติ๊กไว้ฝั่งจอ แล้วตรวจใหม่ครั้งเดียวเมื่อกด "ตรวจใหม่" หรือ "นำเข้า" (ปุ่มนำเข้าเปิดเมื่อผลตรวจล่าสุดตรงกับสิ่งที่ติ๊ก)
7. **รายการชนิด "เอเจนซี่และราคา"** แสดงเป็น "เร็ว ๆ นี้" (T1.10b แยกนอกตัวนับ) — หรือซ่อน
8. **ข้อความบนป้าย "ข้อความเตือนก่อนเดินทาง"** — ภาพรวมกฎอัตโนมัติของร้าน (MINOR-7 · c.8) ไว้ในป้ายเดียว · ป้ายกฎอัตโนมัติตอนย้อน (คืนเงิน 0 บาท) อยู่ในกล่องยืนยันย้อน
9. **ป้ายรายงานฐานวันจอง (OQ-c3)** — ภาพวางไว้ในขั้นตรวจของการนำเข้า · ใบบอก "ป้ายบนจอรายงาน" ⇒ ต้องใส่ที่จอรายงานด้วยไหม (แตะ `ReportScreen.tsx` นอกขอบเขต d)
10. **คำว่า "ชุด"** — ข้อความของบริการใช้ "ชุด/ชุดนำเข้า" หลายที่ · เปลือกจอใช้ "ไฟล์/การนำเข้า" (ภาษาคนทั่วไป) ⇒ ให้บริการเปลี่ยนคำ หรือยอมรับสองคำ
