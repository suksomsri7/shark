# wo-notes — TRIPS W1.5a (ผู้สร้าง · 2 ธ.ค. 2569)

ทรี `shark-trips-l2` · กิ่ง `wip/trips-w1.5` · ฐาน f6f0688ec · commit งาน `cfbe5f965` (หลัก) + `e01c493c0` (R2 แยกไว้ — ดู "งบ")
ไม่ได้ build / ไม่ได้เปิดเซิร์ฟเวอร์ (ตามกติกา) ⇒ ข้อ H ทั้งหมด + โพรบ perf/a11y ยังไม่ได้รันกับงานนี้

## สิ่งที่ทำ (ไฟล์ · +/− เทียบ BASE 2c209037f · งบ)
| ไฟล์ | +/− | งบ | หมายเหตุ |
|---|---|---|---|
| `src/proxy.ts` | +19/−2 | +22/−3 | `bookRequestHeaders()` · ทาง `/book` หรือมีหัวขาเข้า ⇒ สำเนาหัว · ลบ `x-shark-book-locale` · `/book` ⇒ ตั้งค่า `bookLocaleOf(getAll("lang") ยาว 1 ? [0] : null, accept-language)` · ส่งต่อด้วย `NextResponse.next({ request: { headers } })` / `NextResponse.rewrite(url, { request: { headers } })` |
| `src/app/layout.tsx` | +11/−0 | +12/−3 | `headers()` · หัวเป็น `th`/`en` ⇒ `<html lang={หัว}>` class/body เดิม ไม่ห่อ `NextIntlClientProvider` ไม่เรียก `getLocale()` · อื่น ⇒ โค้ดเดิมทุกบรรทัด (ไม่ลบบรรทัดใดเลย) |
| `BookShell.tsx` | +31/−2 | +32/−2 | `bookAccentOf` (ส่งออก) · `--book-accent-ink`/`--book-accent-line` บนกล่องนอกสุด (null ⇒ ไม่ตั้ง) · `data-book-shell` · `<style>{SCROLL_PAD}</style>` · โลโก้ `width/height 40 decoding="async"` |
| `BookIndex.tsx` `BookFull.tsx` `BookSelect.tsx` | +1/−1 ต่อไฟล์ | ตามใบ | ink · ink · `#book-select` |
| `BookProduct.tsx` | +4/−4 | +4/−4 | `:19` line · `:20` `:120` ink · `:177` `data-book-bottombar` |
| `BookCheckout.tsx` | +8/−7 | +8/−7 (R3) | `BOOK_CHECKOUT_ERR_ID` (ส่งออก) · `:40` ink · `BookError id` · name/phone/email/accept `aria-describedby` เฉพาะเมื่อช่องนั้น `aria-invalid` · `:63` text-sm |
| `BookFlowParts.tsx` | +4/−4 | +4/−4 (R3) | text-xs → text-sm ×2 · `BookError({ id, … })` ใส่ `id` ที่กล่อง `role="alert"` |
| `BookCalendar.tsx` | +4/−4 | +2/−2 ใบ · **+6/−6 ตาม R2** | `:15` `:150` line + (R2) ชื่อวันบนช่องวัน `:131,138` `group-data-[selected=true]:text-[color:var(--color-ink-soft)]` (#737373 บนทินท์ 4.19 ⇒ #404040) |
รวม src: +84/−26 · ไม่มีไฟล์ใหม่ · ไม่แตะ `src/messages/**` · ไม่แตะตรรกะเงิน/ถือ/ตัวนับ/ด่าน · V6 เท่าเดิม (4/161/161/177)

## จุดเบี่ยง (จากถ้อยคำใบ)
1. **คลาสสีมีค่าสำรอง:** ใช้ `text-[color:var(--book-accent-ink,var(--color-accent))]` / `border-[color:var(--book-accent-line,var(--color-accent))]` แทน `var(--book-accent-ink)` เปล่า — เพราะใบ §2.2 ให้ "ไม่มีสีแบรนด์ ⇒ ไม่ตั้งตัวแปร (ใช้ `--color-accent` ปริยาย)" ถ้าไม่มีค่าสำรอง ร้านที่ไม่ตั้งสีจะได้ `color: var(<ไม่มี>)` ⇒ สืบทอดสีดำ (เสียสีเน้นเดิม) · A6 ผ่าน (ไม่ใช่ `var(--color-accent)` ตรง)
2. **`<style>{SCROLL_PAD}</style>`** (ค่าคงที่) แทน `<style>{"…"}</style>` ตรงตัว — ข้อความ CSS เท่ากันทุกตัวอักษร (S-7 ตรวจ `includes`) แต่ regex ข้อความลูกของ S-7 `/<style[^>]*>\s*\{[^}]+\}\s*<\/style>/` จับรูปสตริงตรงตัวไม่ได้ (CSS มี `}` ⇒ `[^}]+` ไม่มีทางจับ) · ยังเป็นข้อความลูก ไม่ใช่ `dangerouslySetInnerHTML`
3. **layout ตรวจค่า `th`/`en` ก่อนใช้** — กันกรณี path ที่ matcher ของ proxy ข้าม (เช่น `/book/x.png` · `/app/x.png` — ลงท้าย .png/.svg ฯลฯ ⇒ proxy ไม่ทำงาน หัวลูกค้าไม่ถูกลบ) · ค่าอื่น ⇒ ทางเดิม · ผลที่เหลือ: ลูกค้าส่ง `en` เองไปยัง path ที่ proxy ข้าม ⇒ คำขอของตัวเองได้ lang=en/ไม่มี provider (ไม่มีผลต่อผู้อื่น · ทุกหน้า dynamic ไม่มีแคชร่วม · React หนีอักขระ attribute)
4. `bookAccentOf("ผิดรูป")` ⇒ `var(--color-ink)` ทั้งคู่ (R4) · ช่องสีปัด `Math.round` · k = (100−5i)/100 (double เดียวกับ 0.95 …) · ทินท์ปัดเป็น hex
5. หัวไฟล์ BookShell บรรทัด 2 ยังเขียน "(html lang มาจากคุกกี้ของแอป)" — ล้าสมัยแล้ว แต่แก้ = −1 เกินงบ −2 ⇒ คงไว้ (หนี้ความเห็น)

## ผล R1 — หน้า 404 ใต้ /book (H-10) · สาเหตุอยู่ที่ Next ไม่ใช่โค้ดของเรา ⇒ ไม่แก้ในใบนี้
- หน้า `/book/**` เรียก `notFound()` ในคอมโพเนนต์หน้า (force-dynamic · ไม่มี Suspense/loading เหนือ — ตั้งใจให้ได้ 404 จริง)
- Next 16.2.11 ทาง dynamic `renderToStream` (`node_modules/next/dist/server/app-render/app-render.js` ~1959–2000): Fizz SSR ไม่มี error boundary ⇒ `notFound` หลุดถึง shell ⇒ catch ตั้ง 404 แล้วเรนเดอร์ `getErrorRSCPayload` (~1089–1135) ซึ่ง seedData ตายตัวเป็น `<html id="__next_error__"><head/><body/></html>` — **ไม่ผ่าน root layout และไม่ผ่าน `not-found.tsx` เลย** ⇒ ไม่มี lang · body ว่าง · เนื้อหาไม่พบมาจากฝั่งลูกค้าภายหลัง
- ทาง prerender เท่านั้นที่มี `findPrerenderHTTPErrorBoundaryTree` (~256–277, 4315–4335) เรนเดอร์ not-found boundary บนเซิร์ฟเวอร์ — หน้า dynamic ไม่ได้ใช้
- ⇒ ทุกหน้า dynamic ในแอปที่เรียก `notFound()` น่าจะได้โครงเดียวกัน (ข้อสันนิษฐาน — ยังไม่ได้ยิงจริง · ผู้คุมยืนยันได้ด้วย curl หน้า `/b/<slug>/documents/<ไม่มี>`) · หน้า 404 นอก /book ที่ "เรนเดอร์ปกติ" ในรอบ 0 คือ URL ที่ไม่ตรง route (ไปทาง `/_not-found` ซึ่งเป็นหน้าปกติ)
- ทางแก้ที่มีล้วนนอกขอบเขต: (ก) Suspense/loading ⇒ ได้ 200 แบบสตรีม (ขัด "404 จริง" · ข้อสอบ w1.3/w1.4 ห้าม loading) (ข) แสดงหน้าไม่พบในตัวหน้าเองโดยไม่ `notFound()` ⇒ สถานะ 200 (ขัด 404) (ค) `global-not-found` ต้องแก้ `next.config.ts` (ห้าม) และใช้กับ URL ที่ไม่ตรง route เท่านั้น (ง) layout แก้ไม่ได้เพราะโครงข้อผิดพลาดไม่ผ่าน layout
- ⇒ H-10 คาดว่ายังแดง (lang null · ไม่มี book-not-found ใน HTML) = หนี้ตาม R1 ไม่บล็อก a · V4 ของ P6: โครงข้อผิดพลาดจะไม่มี provider ของ root ⇒ ข้อความแอปน่าจะหาย แต่ยังไม่ได้พิสูจน์ (รอบ 0 พบ pos/trips ใน P6 — ไม่ทราบว่ามาจากส่วนไหนของ payload)

## ผลรันจริง (ไม่มี --base)
- `qc-trips-w1.5a`: ผ่าน 21/33 · FAIL 1 (S-1) · SKIP 11 · NOTBUILT 0 — PC 4/5 (PC-4 skip) · S 7/8 · P 3/3 · PX 3/3 · V6 4/4 (4/161/161/177) · H 0/10 (skip ทั้งหมด)
- `qc-trips-w1.1`: 84/84 ✅
- `qc-trips-w1.2`: 98/99 — S-4 แดง (ดูด้านล่าง)
- `qc-trips-w1.4`: 87/89 — S-1 S-7 แดง (ดูด้านล่าง)
- typecheck (`rm -rf .next/types tsconfig.tsbuildinfo` ก่อน): exit 0
- fitness: 54/54 · CRITICAL 0 MAJOR 0 MINOR 0 (pre-commit fitness ผ่านทั้ง 2 commit)

## ข้อแดงที่เหลือ
**โค้ดยังไม่ครบ:** ไม่มีเท่าที่รันได้ (ข้อ H รอ build)
**ข้อสอบน่าจะผิด / ขัดใบหรือมติ (หลักฐาน):**
- w1.5a **S-1** "BookCalendar.tsx +4/−4 (ได้ +2/−2)" — R2 ขยายงบ BookCalendar +4/−4 เพิ่มจากเดิม แต่ `SCOPE` ของข้อสอบ + `W15A_FILES` ของ `scripts/trips-lane-w15.mts:19` ยัง 2/2 · งาน R2 แยกเป็น commit `e01c493c0` (revert ได้ทันทีถ้าผู้คุมเลือกไม่ทำ)
- w1.4 **S-1** "แตะไฟล์นอกขอบเขต: BookCalendar.tsx" — สาเหตุเดียวกัน (ตัวช่วยเลนไม่ยกเว้นเมื่อเกิน 2/2)
- w1.4 **S-7** "มีบรรทัดเขียน: `headers.delete("x-shark-book-locale")`" — regex `\.(…|delete|…)\(` (`qc-trips-w1.4.mts:536`) จับเมธอด `Headers.delete` ว่าเป็นการเขียนฐาน · ขณะที่ w1.5a **S-8** บังคับให้มี `.delete("x-shark-book-locale")` ตรงตัว (`qc-trips-w1.5a.mts:412`) ⇒ สองข้อสอบขัดกันโดยตรง ผ่านพร้อมกันไม่ได้ · ต้องการ ORACLE-EDIT (เช่น ยกเว้น `src/proxy.ts` บรรทัด `headers.delete(` หรือยกเว้นไฟล์ที่ fromW15Lane รับ)
- w1.2 **S-4** "import ต้องห้าม: book/BookShell.tsx ← @/lib/branding/color" — whitelist ของ w1.2 รับ `branding/public` เท่านั้น แต่ใบ §2.2 สั่งตรงตัว "ใช้ `hexToRgb`/`contrastRatio` ของ `branding/color.ts`" (§2.5 "branding เรียกได้") ⇒ ต้อง ORACLE-EDIT เพิ่ม `@/lib/branding/color` ให้ components/book (ทางเลี่ยง = เขียนสูตร contrast ซ้ำใน BookShell ⇒ เกินงบ +32 และซ้ำกับ branding)
**งบ:** ไม่มีไฟล์เกินงบของใบ/มติ (BookCalendar อยู่ในงบ R2 แต่เกินตารางข้อสอบ — ข้างบน)

## ทำไมมั่นใจว่าทางของ path นอก /book ไม่เปลี่ยน
proxy — `bookRequestHeaders` คืน `null` เมื่อ path ไม่ใช่ `^/book(/|$)` และไม่มีหัวขาเข้า ⇒ `res = NextResponse.next()` (เหมือนเดิม) และทาง rewrite = `NextResponse.rewrite(url)` (เหมือนเดิม) · ทางออกทั้ง 3: (1) backoffice `return applySecurity(res…)` ใช้ `res` เดียวกัน (2) rewrite `/use-app` เลือก `NextResponse.rewrite(url)` เดิม (3) ทางปกติ `applySecurity(res…)` · ลำดับ/เงื่อนไขเดิมไม่เปลี่ยน (ฟังก์ชันใหม่ไม่ตั้งหัวตอบใด ๆ และเรียกก่อนตรรกะเดิมโดยไม่มีผลข้างเคียง) · `applySecurity` ไม่แตะ · PX-3 เทียบหัวตอบกับ proxy ของ BASE ครบ 9 ทาง (/ · /app · /f · /doc · backoffice · custom host · prod rewrite · /b · /bookx) เท่ากันทุกตัว ✅
- มีหัวปลอมขาเข้าบน path นอก /book ⇒ ตั้งใจให้ต่าง: ส่งต่อด้วย override ที่ไม่มีหัวนี้ (PX-2 ✅) — ผู้ใช้ทั่วไปไม่ส่งหัวนี้ ⇒ V8 ไม่กระทบ
layout — บรรทัดเดิมไม่ถูกลบ/แก้แม้แต่บรรทัดเดียว (+11/−0) · เพิ่มเฉพาะ `import { headers }` และกิ่ง `if` ที่ทำงานเมื่อหัวเป็น th/en เท่านั้น · หน้านอก /book: proxy ลบหัวทุกทาง ⇒ `get()` = null ⇒ ไหลไปโค้ดเดิม · ฟอนต์/metadata/viewport เท่า BASE (S-2 ✅) · การเรียก `headers()` ไม่เปลี่ยนสถานะแคช (root layout dynamic อยู่แล้วจาก `cookies()` ใน `getLocale()` — ใบ §0.2) — ยังไม่ได้พิสูจน์ด้วย build (ดูด้านล่าง)

## สิ่งที่ยังไม่ได้พิสูจน์ (ต้องมี build/เบราว์เซอร์)
- H-1…H-10 ทั้งหมด: `<html lang>` จริง · ไม่มีข้อความ pos/trips ใน HTML (V4) · V7 ปิด JS · **V8 HTML/หัวตอบหน้านอก /book เท่าเดิมทุกไบต์** · หัวปลอมบนเซิร์ฟเวอร์จริง
- `next build` ผ่าน (proxy bundle รวม `trips-public-core` · ไม่มี route ใดกลายเป็น static/dynamic ต่างไปจากเดิมเพราะ `headers()`)
- Tailwind v4 สร้างคลาส `var(--book-accent-ink,var(--color-accent))` จริง · `group-data-[selected=true]:` ของ R2
- B1/B10 คอนทราสต์ 3 ตราสินค้า · B2 14px (ป้ายขั้นตอน `text-sm` ใน grid 4 คอลัมน์ที่ 390 — truncate มากขึ้น?) · B5 scroll-padding กับแถบล่าง · B8 fragment `#book-select` หลังกด +/−
- V1–V3 (LCP/TTFB) หลังเลิกส่งข้อความแอป
- R1 ข้อสันนิษฐานว่าหน้า notFound() นอก /book ได้โครง `__next_error__` เหมือนกัน

## หนี้
- H-10 (R1) — ข้อจำกัดของ Next 16.2.11 ทาง dynamic · ต้องตัดสินระดับแพลตฟอร์ม
- ความเห็นหัวไฟล์ BookShell ล้าสมัย (จุดเบี่ยง 5)
- path ที่ matcher ของ proxy ข้าม รับหัว `x-shark-book-locale` จากลูกค้าได้ (จุดเบี่ยง 3 · กระทบเฉพาะคำขอของตัวเอง)
- `/book` ไม่ห่อ `NextIntlClientProvider` ⇒ ห้ามมี client ที่ใช้ next-intl ใต้ /book ในอนาคต (A9 กันแค่ next/link/router — ไม่ได้กัน `useTranslations` ใน client)
