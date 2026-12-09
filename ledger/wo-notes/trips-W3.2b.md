# W3.2b จอ "หน้าจองและช่องทาง" — บันทึกผู้สร้าง (เลน l3 · wip/trips-w3.2 · 9 ธ.ค. 2569 · ระดับเบา)

ภาพ `ledger/design-trips/06b-*` · ใบ `ledger/trips-briefs/W3.2.md` มติรอบ 1 S11 · รอบ 4 D1–D5 · log `/root/trips-runs/l3-w32b-b1/` · ภาพ `scratchpad/w3.2b/{shots,pairs}/`

## ที่สร้าง
- หน้า `/app/u/<unit>/trips/channels` (แทน TripsNotYet · `?days=7|30|90`) + `components/trips/TripsChannels{,Link,Embed,Domains,Parts}.tsx` · แท็บ channels available (W3.2)
- `trips/channels-core.ts` (บริสุทธิ์): `embedSnippetOf` (attribute ของ embed.js · slug รูป SL · ป้ายตัดอักขระควบคุม+ช่องว่าง ≤ 40 · escape & " < > ' · scriptUrl ต้องเป็น URL http(s) เต็ม · ปฏิทินไม่มีทริป ⇒ null · อัตโนมัติ ⇒ ไม่มี data-lang) · `{wait}` · เวลาตามเขตร้าน · ช่วง N วัน
- VM (`channels.ts`): `shopSlug` `timezone` · ต่อแถว `nextCheckAt` `pendingUntil` (pendingSince|createdAt + 48 ชม.) · `embed.scriptUrl` = null เมื่อ appOrigin ว่าง · `embed.pendingShop`/`pendingShopCap` · `views.days` · proof/token เฉพาะ canEdit (เดิม) · หน้าไม่ส่ง action เมื่อ !canEdit
- D1 `embed-domains.ts`: `pendingGate` ⇒ `PENDING_CAP` (ข้อความทั้งร้าน) · ORACLE-EDIT W3.2b D1 ข้อ Q-9 ของ w3.2a ข้อเดียว
- embed.js focus trap: ตัวกั้นโฟกัส span tabIndex 0 หัว/ท้ายโมดัล (Shift+Tab จากปุ่มปิด ⇒ เฟรมหรือลิงก์สำรอง · Tab ออกท้ายเฟรม ⇒ ปุ่มปิด) · ปิดคืนโฟกัสปุ่มเดิม (เดิม) · 4731 B / gzip 2225 B
- ชุด `scripts/qc-trips-w3.2b.mts` 18 ข้อ (P ตัวสร้างโค้ด · S VM/บริการ · A หน้า/ซอร์ส · R เรนเดอร์ th/en · E embed.js + chromium focus trap ไม่ยิงเครือข่าย) · `--dump <dir>` เขียน HTML ฉากไม่มีต้นทาง

## D4
หน้าสาธารณะ `/book/<ร้าน>/t/<สินค้า>` เปิดได้เฉพาะ `productType = 'TOUR'` (`public-catalog.ts` findPublicProduct + loadPublicCatalog) ⇒ ลิงก์ต่อทริป/ตัวเลือกฝังคง TOUR (LIVEABOARD/ATTRACTION ไม่มีหน้าจองสาธารณะ — ลิงก์จะ 404) · ข้อ A-2 ตรึงให้สองฝั่งเดินคู่กัน

## ต่างจากภาพ/มติ
- ตารางโดเมน = แถว grid เดียวต่อโดเมน (≥ xl ตาราง 5 ช่อง · ต่ำกว่าเป็นการ์ด) ไม่ใช่ table + list ซ้ำ (testid ไม่ซ้อน) · 1024 ใช้การ์ด
- ปุ่ม "ยืนยันใหม่" ใช้ testid `trips-channels-domain-check` + `data-reverify="1"` · ปุ่มยืนยันในกล่อง `trips-channels-dialog-ok` · เพิ่ม `trips-channels-embed-no-origin` `trips-channels-domain-status` (นอกรายการ 06b)
- กล่องยืนยันใช้ Dialog เดิมของจอ trips (มีหัว+ปุ่มปิด) แทนกล่องลอยในภาพ
- ภาษาตัวอย่าง `yourshop.com` แทน andamandive.com ในข้อความ (คีย์ i18n ไม่มีชื่อร้าน) · "ควรรู้" www/apex ใช้โดเมนแรกของหน่วย
- ฉาก "ไม่มีต้นทาง" ถ่ายจาก HTML ที่ชุดตรวจเรนเดอร์ (เซิร์ฟเวอร์ QC ตั้ง APP_URL ไว้ เปิดฉากนี้จริงไม่ได้) · ฉาก PENDING_CAP/CAP_REACHED/TOO_SOON ตรวจในชุด (S-3 · R-5) ไม่ได้ถ่ายภาพ

## ชุดเก่าที่แดงเพราะเปิดแท็บ (ต้องผู้คุม ORACLE-EDIT — ผู้สร้างไม่แก้)
- `qc-trips-t1.1` 98/100: S-3 (STUB_KEYS ยังมี channels) · NAV-1 (available ของ channels + wo ["A1.2","W1.1"]) ⇒ เสนอ STUB_KEYS = ["agents"] · available [true,true,true,false,true,true] · wo ["A1.2"]

## หนี้
- QC ไม่มีโดเมนร้าน ACTIVE ⇒ ตัวสลับ "โดเมนของร้าน" ตรวจแค่เรนเดอร์ (R-1) ไม่ได้เห็นบนเซิร์ฟเวอร์
- ป้าย A5 · การ์ด LINE · N3 (ตามมติ)
