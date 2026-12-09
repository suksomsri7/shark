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

## รอบ 5 (มติผู้คุม · รอบแก้เดียว หลังผู้ตรวจ `scratchpad/w3.2/review-code-b.md` + นักล่า `scratchpad/hunter-w3.2b/`)
- ข้อ 1 (MINOR-1/m1): "กำลังรอตรวจ" ผูกกับ `lastCheckedAt` ของแถว ณ ตอนกด + `nextCheckAt` ยังไม่เลื่อนไปอนาคต · ลบแถว ⇒ ล้าง queued/open/rowErr ของ host
- ข้อ 2 (m2): กันส่งซ้ำด้วย `busyRef` · ข้อ 3 (m10): เพิ่ม host ที่เป็น EXPIRED ⇒ `existedExpired` (ไม่เปิดแผง)
- ข้อ 4: ลบ ⇒ `role=status aria-live=polite` "ลบ … แล้ว" (testid `trips-channels-domain-note`) + โฟกัสช่องเพิ่มเว็บเมื่อแถวหายจาก VM · ป้ายสถานะตัวเดียวต่อแถว (grid 2 ช่องบนจอแคบ)
- ข้อ 5: เหตุของโค้ดว่าง `trips-channels-embed-why` (ไม่มีทริป · ยังไม่เลือกทริป · slug ไม่ผ่านรูป) · ข้อ 6: "เพิ่มโดย" บรรทัดเดียว truncate + title
- ข้อ 7: `waitPartsOf` ปัดเป็นนาทีก่อนแตกชั่วโมง (ไม่มี "60 นาที" · ชั่วโมงลงตัว = "22 ชั่วโมง") · `domainErrKeyOf`: TOO_SOON ขอตรวจ retryAfterSec > 60 ⇒ `TOO_SOON_CHECK_HOURLY` · INVALID_HOST + ที่พิมพ์ลงท้าย TLD ภายใน ⇒ `INTERNAL_TLD` (ชั้นจอ · รหัสบริการไม่เปลี่ยน · P-5 ตรึงรายการ TLD ให้ตรงบริการ)
- ข้อ 8: `hostDisplayOf`/`hostTextOf` (ถอด punycode RFC 3492 ในไฟล์ pure) — ตาราง/ข้อความเพิ่ม-ลบ/หัวกล่องยืนยัน · TXT/meta ยังเป็น punycode · ข้อ 9: www/apex เฉพาะโดเมนเปล่าหรือ www.
- **ข้อ 10 ตรรกะจริง** `src/lib/platform/trips-public.ts:665-692` `openBookEmbed`: มี `product` ⇒ `visibleProduct` แล้วตรวจ `bookFramePolicy` ของ **หน่วยของทริปนั้นหน่วยเดียว** (`:687` `p ? [p.unit] : r.shop.units`) · ไม่มี product (หน้ารวม) ⇒ วนทุกหน่วยทัวร์ ACTIVE ของร้าน ผ่านหน่วยใดก็ได้ · ไม่แก้ตรรกะ · แก้ถ้อยคำ facts.shop + เพิ่ม `embed.scopeShop/scopeTrip` ใต้โค้ด + ป้าย "ยังไม่มีเว็บที่ยืนยัน": ทั้งร้าน ⇒ `vm.embed.verifiedShop` (VERIFIED ของหน่วยทัวร์ ACTIVE ทั้งร้าน) · ระบุทริป/ปฏิทิน ⇒ หน่วยนี้ (`unverifiedTitleUnit`) · 06b.md แก้ตาม · ข้อสังเกต: บัตรฝังผูกร้าน (W3.1 MINOR-4) ⇒ เมื่อเข้าทางหน้ารวมแล้วกดไปทริปของหน่วยอื่นในเฟรมยังเปิดได้ (หนี้เดิม ไม่ใช่ทางเข้าแบบระบุทริป)
- ข้อ 11: `normalizeEmbedHost` ปฏิเสธป้ายขึ้นต้น/ลงท้ายด้วยขีด (embed-domains-core.ts จุดเดียว) + w3.2a H-2b (ORACLE-EDIT W3.2b เพิ่มกรณี)
- ข้อ 12: embed.js โหมดปุ่ม fallback ⇒ `a.focus()` ที่ลิงก์สำรอง (4810 B / gzip 2288 B)
- อื่น: ป้ายปุ่มไม่ตัดกลางอักขระคู่ (อีโมจิที่ตำแหน่ง 40) · QR ล้างภาพเก่าระหว่างวาดใหม่ (NIT)
- ชุด w3.2b 32 ข้อ: เพิ่ม P-5..7 · S-5..7 · B-1..3 (เซิร์ฟเวอร์จริง `--base` · ไม่มี ⇒ ข้าม) · R-6..8 · E-3..4 · ผู้ตรวจ 2 ยิง action จริงทาง HTTP (จับ action ID จากหน้าผู้แก้แล้วยิงด้วยคุกกี้ผู้อ่าน) ใน B-2
- คงไว้/หนี้: MINOR-7 · m8 · NIT อื่น · ดาวน์โหลด QR บน iOS Safari
