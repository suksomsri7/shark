# W3.1 embed.js — บันทึกผู้สร้าง r1 (เลน l3 · wip/trips-w3.1 · 8–9 ธ.ค. 2569)

ใบ `ledger/trips-briefs/W3.1.md` + มติผู้คุมรอบ 1 (J1–J4 · N1–N8) · Q1–Q4 ค่าแนะนำ · ชุดตรวจ `scripts/qc-trips-w3.1.mts` (40 ข้อ) · โพรบภาพหัวตอบ `scripts/probe-trips-w3.1-snap.mts`

## ที่สร้าง
- `src/lib/platform/trips-embed-pass.ts` บัตรฝัง (Web Crypto ล้วน · ไม่มี import) — คุกกี้ `__Host-tep-<slug>` = `v1.<b64url origin>.<iat>.<exp>.<HMAC>` · กุญแจ `"trips.embed.pass.v1:"+SESSION_SECRET` · ข้อความ `v1|slug|origin|iat|exp` · `crypto.subtle.verify` · อายุ 2 ชม. เลื่อนเมื่อเหลือ < 30 นาที เพดาน iat+12 ชม. (J4) · `bookEmbedOf()` = ตัวตัดสินเดียวของ proxy
- `src/lib/platform/trips-embed-script.ts` เนื้อ `/embed.js` (4411 B · gzip 2113 B) + สคริปต์ในเฟรม (910 B)
- `src/app/embed.js/route.ts` · `src/app/book/[shop]/embed/route.ts` (M3) · `src/app/book/[shop]/t/[productSlug]/cal/page.tsx` (M7 ค)
- `src/proxy.ts` สาขาเดียว (embed ≠ null ⇒ CSP frame-ancestors แทน XFO + หัวภายใน + Set-Cookie เซ็นใหม่) · `proxy` กลายเป็น async · ลบหัว `x-shark-book-embed` ขาเข้าทุกกิ่ง
- `src/app/layout.tsx` กิ่งฝัง (แถบ "เปิดในแท็บใหม่" + `<style>` ปลดความสูงตายตัว + สคริปต์) · `trips-public.ts` `openBookEmbed` + `channel` ของ openBookProduct (M9) · หน้า product อ่านหัวภายใน · `BookCalendar` `dayTarget`/`monthHrefOf`

## ภาพหัวตอบก่อน/หลัง (ด่าน proxy.ts)
- ก่อน: build ของ 9947c6bac (ก่อนแตะโค้ดผลิตภัณฑ์) → `ledger/trips-probes/w3.1/before.json` (HTTP 29 กรณี) + `before-inproc.json` (proxy() ในโพรเซส 31 กรณี รวมกิ่ง rewrite `/use-app` ของ production)
- หลัง: ชุดตรวจ G-1 (ในโพรเซส · หัวทุกตัวรวม x-middleware-* ไม่ตัดอะไร นอกจากค่าคุกกี้บัตรจริงใน x-middleware-request-cookie → `<VALID>`) · G-2 (HTTP)
- กฎตัด HTTP = V8_DROP_HDR ของ W1.5 (date/etag/set-cookie/content-length/x-nextjs-*/keep-alive/connection/transfer-encoding) + ชื่อไฟล์ static · HTML = normV8 (buildId · ชื่อไฟล์ static · nonce · ก้อน RSC เรียงแถว)
- กรณีหัวขาเข้า `x-shark-book-embed` อยู่ใน HTTP เท่านั้น (ในโพรเซสต่างโดยตั้งใจ — หัวถูกลบ · ตรวจที่ P-6)
- พบระหว่างทาง: prop `target={undefined}` ทำให้ก้อน RSC ของหน้าสินค้ามี `"$undefined"` เพิ่ม ⇒ แก้เป็น spread เฉพาะเมื่อส่ง

## ต่างจากใบ/มติ (เหตุผล)
- N8 "bookPageGate ก่อนอ่านร้าน": ทำแบบหน้าเดิม — resolve ร้าน (1 คำสั่ง) → ไม่พบ ⇒ ถังเดา · พบ ⇒ ถังร้าน → แล้วจึงอ่านนโยบาย (ทุกคำขอถูกนับ · M-5) · ตีความตามตัวอักษร (ถังเดาก่อนทุกคำขอ) จะกินเพดาน 30/10 นาทีของผู้ชมปกติ
- หน้าร้าน (ไม่มี p): ผ่านถ้าหน่วยทัวร์ใดของร้านอนุญาต origin · บัตรผูกร้าน (ไม่ผูกหน่วย) ⇒ ฝังสินค้าของหน่วยอื่นในร้านเดียวกันได้ด้วย
- N3: proxy ไม่ผ่อน `/book/<slug>/my/…?do=` + สคริปต์ในเฟรมตั้ง target=_blank ให้ลิงก์ที่มี `do` ตอนกด (ไม่แตะไฟล์ต้องห้าม my/**) · ปิด JS ⇒ หน้า do ในเฟรมโดน DENY (ปิดแบบปลอดภัย)
- หน้าไม่ผ่านของ /embed ตอบ 403 (ทุกกรณีรวมถูกจำกัด) · แถบเปิดแท็บใหม่ `href="#"` (ปิด JS ⇒ เปิด URL ของเอกสารปัจจุบัน) และสคริปต์ตั้งเป็น location.href (J3)
- h นอก 120–20000 ⇒ ทิ้ง (ไม่ตัดช่วง) ตามข้อตรวจของผู้ตรวจ
- ข้อตรวจเบราว์เซอร์ใช้ puppeteer-core + HTTPS ของตัวเอง (host-resolver-rules: shop.example/evil.example/app.test → 127.0.0.1) แทน Playwright page.route

## ยังไม่ได้ยืนยัน (หนี้ผู้คุม/นักล่า)
- เส้นถือที่ → ยืนยัน → QR ในเฟรม (ไม่ถือที่ในร้าน seed) · redirect ฝั่งไคลเอนต์จริงจาก server action (B-7 จำลองด้วย pushState)
- Safari/iOS · Firefox Strict · Chrome Incognito · Vercel (proxy อ่าน SESSION_SECRET + Web Crypto) · ตัวนับ EMBED บนเซิร์ฟเวอร์จริง (ตรวจด้วยตัวดัก SQL)
- W3.2: N2 (ลบโดเมนแล้วบัตรเดิมใช้ได้ถึงหมดอายุ ≤ 12 ชม. แบบเลื่อน) · ยืนยันความเป็นเจ้าของโดเมน · `/f/*` ฝังได้ทุกเว็บ (CRM)

## ชุดเพื่อนบ้าน (--base · build ของใบ)
- ปรับตามกติกาเดิมแล้ว: app/book import ผ่าน trips-public (W1.1 S-4) · ข้อความหน้าแจ้ง/นาฬิกาอยู่ใน platform (S-7 S-9) · /cal ใช้ cache()+generateMetadata แบบหน้าสินค้า (S-5)
- ⚠️ ขัดกับใบ (ต้องผู้คุมตัดสิน · ไม่แก้ชุดเก่า): w1.1 S-5 + w1.5b S-3 "ใต้ src/app/book ไม่มี route นอก live/route.ts" ↔ ใบ M3 กำหนด `src/app/book/[shop]/embed/route.ts`
- w1.5a/w1.5b H-9 (HTML หน้านอก /book เทียบค่าตั้งต้นเก่า: ขนาดเท่ากันทุกไบต์แต่เนื้อต่าง — น่าจะเป็นค่าต่อ build) · w1.5b H-8 (ผังปิด JS 1440 ของก้อน SOLD_OUT) — ยังไม่ได้ยืนยันว่าแดงก่อนใบ (ไม่มีผลก่อนใบของสองข้อนี้) · G-2 ยืนยันว่า HTML หน้า /book ที่ไม่ฝังเท่าก่อนใบทุกไบต์
