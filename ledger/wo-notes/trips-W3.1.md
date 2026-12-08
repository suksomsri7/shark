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

## รอบแก้ 2 (มติผู้คุมรอบ 2 · หลังผู้ตรวจโค้ด MERGE WITH DEBTS)
- merge session/trips 0c9ae5f46 (A1.5) → 6443304cc
- MAJOR-1: `proxy` กลับเป็นฟังก์ชันธรรมดา — `bookEmbedCandidate` (sync: J1 + iframe + ไม่ใช่ my?do + มีคุกกี้บัตร) · ครบเท่านั้นจึงคืน Promise (`bookEmbedOf(...).then(respond)`) · ทางอื่นคืน NextResponse sync (P-9 จำลองรูป qc-crm-c2.6:1259-1262 · P-12)
- route ออกบัตรย้ายเป็น `src/app/embed/[shop]/route.ts` (URL `/embed/<slug>`) — นอก J1 ⇒ ไม่มี Set-Cookie เซ็นใหม่ซ้อน (MINOR-1 · P-10) · 403 ได้ DENY · w1.1 S-5 / w1.5b S-3 ไม่ติด route แล้ว
- MINOR-3: `issueBookEmbed` ใน trips-public (ตรวจสิทธิ์ + ออกบัตร · อ่านกุญแจ/นาฬิกาเอง) · route ไม่อ่าน env/นาฬิกา · trips-public ไม่ส่งต่อ issueEmbedPass/embedPassSetCookie/embedTargetOf (M-6)
- MINOR-5 บัตรต้อง canonical (เทียบค่าที่ encode ใหม่) · MINOR-6 ด่านอ่านก่อนอ่านสินค้า (M-5) · MINOR-7 เซ็นใหม่/ตรวจล้ม ⇒ ใช้บัตรเดิม/DENY ไม่ใช่ 500 (P-10)
- N3 เข้ารหัส: proxy ถอด path ก่อนเทียบ my (`%6dy`) · path ที่ถอดแล้วมี `..` หรือ `\` ⇒ ไม่ผ่อน · `d%6f=` ถูกถอดโดย URLSearchParams อยู่แล้ว (P-5 · G-3 · G-4)
- DEBT-1: พบว่า `trips.public.embedDomains` **ร้านแก้ได้แล้ววันนี้** — อยู่กลุ่ม public ในการ์ด "ทั่วไปและการขาย" ของจอค่าตั้งทัวร์ (`/app/u/<unit>/trips/settings` · loadSettingsForm ไม่ซ่อน) และเขียนผ่าน setSettings ได้ (w1.1 EM-1 ทำอยู่) ⇒ ใส่ `hiddenUntil: "PHASE_2"` (กลไกเดิม: ฟอร์มซ่อน + setSettings ตอบ NOT_YET_AVAILABLE ทุกทาง · resolveSettings ยังอ่านแถวในฐาน) — M-7
  - ⚠️ ผลข้างเคียงกับชุดเก่า (ต้องผู้คุม ORACLE-EDIT): qc-trips-t0.1 R-10 (รายการ PHASE_2 ตายตัว) · qc-trips-w1.1 EM-1/EM-2 (ตั้งโดเมนด้วย setSettings) จะแดง
- MINOR-2 (www + apex สองแท็บ: คุกกี้ต่อ slug เก็บได้ origin เดียว แท็บหลังทับแท็บแรก) และ MINOR-4 (บัตรผูกร้าน ไม่ผูกหน่วย · P-11 ตรึงไว้) = รับเป็นข้อจำกัด v1 → หนี้ W3.2 (บอกในจอ/หน้าช่วย · ทางยาว: คุกกี้ต่อ origin + รวม frame-ancestors / ย้ายค่าตั้งเป็นระดับร้าน)
- ภาพหัวตอบ: G-2 เก็บชื่อคุกกี้ใน Set-Cookie · G-3 เทียบ proxy() ก่อนใบ (git 6e6cc8871 โหลดในโพรเซส) กับปัจจุบันบนกรณีเพิ่ม (/book · /book/ · /live · /b/<slug> · /api · /embed/<slug> · N3/จุดเข้ารหัส) · G-4 กรณี HTTP ใหม่ฝั่งหลังพร้อมค่าคาด · P-1 custom host ได้บัตรผ่าน route จริง
- H-9 (ตัวควบคุมบวก): build session/trips 0c9ae5f46 (ไม่มี W3.1) ⇒ w1.5a H-9 แดงเหมือนกันที่ 4 หน้าเดิม (login · app · app-branding th/en) · ไฟล์ norm ของ 4 หน้า base = W3.1 ทุกไบต์ (`/root/trips-runs/l3-w31-b2/v8-{base,buildB}`) ⇒ ไม่เกี่ยวใบนี้ · ค่าตั้งต้น v8-baseline.json (3d0b6574e · 7 ธ.ค.) เก่า · ข้อสันนิษฐาน "ต่างเฉพาะ action id" ยืนยันไม่ได้ (หน้า app ไม่มี hex 40 ตัวเลย · ไม่มี HTML ดิบของค่าตั้งต้น) — action id ของ login เท่ากันข้าม build ของซอร์สเดียวกัน (60e25c55…) · H-8: ก้อน book-full ขึ้น (top 0) แต่แถว pax ล่าง 1164 > 900 ที่ 1440 ปิด JS = หนี้ผัง W1.5 (debt) บนหน้าไม่ฝังที่ HTML เท่าก่อนใบ — ไม่เกี่ยวใบนี้

## รอบแก้ 4 (มติผู้คุมรอบ 4 · หลังนักล่าเบราว์เซอร์)
- H1: เฟรมสูงตามเนื้อหา (page/calendar) ได้ชื่อ `shark-trips-fit` จาก embed.js → สคริปต์ในเฟรมอ่าน window.name (คงอยู่ข้ามการนำทางในเฟรม) ตั้ง `data-book-embed-fit` บน <html> → CSS ของกิ่งฝัง (จอ < xl): มีแผงจำนวนคน ⇒ ซ่อนแถบล่าง fixed + คอลัมน์หลัก display:contents + order ย้ายกล่องสรุป/ปุ่มหลัก (aside) มาต่อท้ายแผง · ไม่มีแผง ⇒ แถบเป็น static · โมดัล (เฟรมสูงคงที่) ไม่มีชื่อ fit ⇒ แถบ fixed เดิม · ปิด JS ในเฟรมสูงตามเนื้อหา ⇒ ไม่มีป้าย fit (แถบ fixed เดิม) — แต่โหมดหน้าต้องมี JS ปรับสูงอยู่แล้ว
- H6: CSS กิ่งฝัง: ขอบข้างหน้า 12px · แถวจำนวนคนห่อบรรทัด (ป้าย min 9rem · ไม่ตัดกลางคำ) — ทั้งหมดอยู่ใน <style> ของกิ่งฝังเท่านั้น (หน้าไม่ฝังเท่าเดิม · G-2)
- H3: แถบตั้ง href ตอน pointerdown/contextmenu/focus/click + Navigation API `currententrychange` + popstate (ลองห่อ history.pushState แล้ว — ชนตัวนำทางของ Next ตามจังหวะ hydrate ⇒ เลิก) · เบราว์เซอร์ที่ไม่มี Navigation API ยังได้ค่าตอน pointerdown/contextmenu/focus/click
- H5: Esc ในเฟรม ⇒ ข้อความชนิดใหม่ `close` (3 คีย์ · ตรวจ origin/source/ns/v เดิม) ⇒ embed.js ปิดเฉพาะเฟรมโมดัลของตัวเอง · focus trap = หนี้ W3.2
- สคริปต์ในเฟรม 948 B (≤ 1 KB กับ origin shop.example) · ใช้ offsetHeight แทน getBoundingClientRect · แถบมี id="bkbar" · กล่องสรุป+ปุ่มขึ้นบนสุดของ aside ในโหมด fit
- H2 (N3 ตอนปิด JS): ทำไม่ได้โดยไม่แตะไฟล์ต้องห้าม — ลิงก์ `?do=cancel` สร้างใน `components/book/BookSelf.tsx` จาก `trips-self-core.ts` (ทั้งคู่อยู่ในรายการต้องห้าม) และ root layout ไม่รู้ path จึงใส่ `<base target>` เฉพาะหน้า my ไม่ได้ ⇒ คงไว้ (เปิด JS: สคริปต์ตั้ง _blank ตอนกด · ปิด JS: proxy ส่ง DENY ให้หน้า do ⇒ เฟรมไม่แสดงฟอร์ม = ปิดแบบปลอดภัย) · หนี้ W3.2: ให้ BookSelf รับ prop target ในกิ่งฝัง
- H4 (สองแท็บ www+apex · บัตรเสียกลางเส้นไม่มี fallback) = ข้อจำกัดที่รับไว้ (OQ139) · "SHOP.Example" ในรายการ = ถูกต้อง
- G-2: ภาพ "ก่อน" เดิม (8 ธ.ค.) ใช้เทียบหน้าสินค้าข้ามวันไม่ได้ (ปฏิทินมีวันนี้) ⇒ บันทึก before.json ใหม่จาก build ของ session/trips 0c9ae5f46 (ก่อนใบ) วันเดียวกับ "หลัง" · before-inproc.json ไม่ขึ้นกับวัน (คงเดิม)
- ผลวัด H1 ที่ 390 (เฟรม 350 · หลังเลือกผู้ใหญ่ 1): ก่อนแก้ ปุ่มหลักอยู่ในแถบล่าง top 3569/3642 (ท้ายเฟรม · นักล่า) · หลังแก้ th ก้อนจำนวนคนล่าง 1708 → ปุ่ม book-continue top 2051 (เฟรม 3927) · en 2002 → 2385 (เฟรม 4639) · ป้าย ผู้ใหญ่/Adult บรรทัดเดียว (B-10)
- B-7 (รอบ 4): pushState ด้วยสถานะที่ไม่ใช่ของ Next ⇒ Next รับไปนำทางเอง URL อาจยังไม่เปลี่ยนทันที — เกณฑ์เปลี่ยนเป็น "href ของแถบ = location.href ตอนกด" · การเปลี่ยน history ตรวจที่ B-9
- ชุดเพื่อนบ้านรอบ 4: w1.1 84/84 · w1.5b แดงเฉพาะ H-8/H-9 เดิม · w1.5a ครั้งแรกแดง H-9 + H-12 (fragment #book-select ไม่เลื่อน บนหน้าไม่ฝังปิด JS) · รันซ้ำ H-12 เขียว (แดงเฉพาะ H-9 + KNOWNRED เดิม) ⇒ H-12 ไม่นิ่ง (จังหวะเลื่อนของเบราว์เซอร์) ไม่เกี่ยวกิ่งฝัง
