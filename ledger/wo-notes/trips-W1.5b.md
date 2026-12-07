# wo-notes · TRIPS W1.5b — ที่ว่างสด + เขตเวลาเครื่อง + หนี้มติรอบ 7

## ผู้เขียนข้อสอบ รอบ 0 (3 ธ.ค. 2569 · ก่อนผู้สร้าง b)

ไฟล์: `scripts/qc-trips-w1.5b.mts` (ใหม่ · 45 ข้อ) · `scripts/trips-w15-v8.mts` (ใหม่ · ตัวตัด V8 ใช้ร่วม รุ่น 4) · `scripts/trips-lane-w15.mts` (+ W15B_FILES) · `scripts/qc-trips-w1.5a.mts` (ตัวตัด V8 → โมดูลร่วม · PC-6 = v8TodayControls · rehash) · `ledger/trips-probes/w1.5/v8-baseline.json` (rehash รุ่น 4 — เปลี่ยน sha ของหน้า app อย่างเดียว)

ผลรันครั้งเดียวบนโค้ดวันนี้ (ไม่มี --base · log `/root/trips-runs/w15b-oracle-r0.log`): **ผ่าน 11 · ยังไม่สร้าง 24 · ไม่ผ่าน 0 · ข้าม 10 · ล้ม 0** · เก็บกวาด: ร้าน/ผู้ใช้/session ชั่วคราวค้าง 0 · hold ร้านชั่วคราวค้าง 0 · hold ACTIVE ร้าน seed ก่อน 0 หลัง 0 · `pnpm fitness` 54/54

ข้อที่เขียวก่อนมีงาน (เหตุผล):
| ข้อ | ทำไมเขียวได้ก่อนมีงาน |
|---|---|
| PC-0 | ตัวช่วยของข้อสอบเอง (ตัวแยก RSC payload · ตัวจับคำสั่งเขียน · ตัวจับ "1 seats" · HMAC) |
| PC-1 | ตัวช่วยเลน/ตารางขอบเขตของผู้เขียนข้อสอบ + A_ACCEPTED เป็นบรรพบุรุษของ HEAD |
| PC-2 | ตัวควบคุมฟิกซ์เจอร์บนโค้ดเดิม: ทุกสภาพ (OPEN/LOW/FULL/CLOSED/NOT_RUNNING/NONE/PAST) เกิดได้จริง · holdTrips/releaseHold จริงเปลี่ยน/คืนที่ว่าง · สินค้าซ่อน/ของร้านอื่น ⇒ NOT_FOUND — ยืนยันว่าข้อ F จะวัดของจริงได้ |
| PC-3 | ตัวควบคุมของตัวตัด V8 รุ่น 4 (งานของรอบนี้ · มติรอบ 6) |
| S-2 S-3 S-4 | กฎ "ห้าม" ที่โค้ดวันนี้ไม่ละเมิด (ห้ามแตะ §2.5 · ไม่มี next/link/router.push · ไม่มี route/loading/error · ไม่มี dangerouslySetInnerHTML/"use client" อื่น) — ต้องยังเขียวหลังงาน b |
| V6-1..4 | คำสั่ง SQL ของหน้า = ค่าตรึงรอบ 0 ของ a พอดี (4/161/161/177 · ฟิกซ์เจอร์ V ชุดเดียวกับ w1.5a) — เกณฑ์คือ "ไม่เพิ่ม" หลัง b เพิ่ม `requested` |

## ก. ความกำกวม / ทางเลือกชั่วคราวของผู้เขียนข้อสอบ (ให้ผู้คุมตัดสิน)
1. **route อ่านหัวคำขอจากอาร์กิวเมนต์ `request`** (ไม่ใช่ `headers()` ของ next/headers) และ query จาก URL ของ request ⇒ ข้อ R เรียก `GET(new NextRequest(url), { params: Promise })` ตรงได้ (§4.2 "ยิง route handler ตรง") — ถ้าผู้สร้างใช้ `headers()` ข้อ R จะล้ม (throw นอก request scope)
2. **รูป props ของตัวเกาะ** ใน RSC payload: คีย์ `href` · `sig` · `departAtMs` · `goneHrefs` (ใบ §2.3) · `goneHrefs = { FULL, CLOSED, NOT_RUNNING, PAST }` (NONE ใช้ PAST) · ค่าตามตาราง §1.3 ข้อ 6 จาก VM ที่แสดง (m = vm.month · d = vm.selected.date · t = token ของรอบ `selected:true` · lang/a = carry)
3. **token ใน `live.href`** = token ของรอบ `selected:true` เสมอ (แม้วันมีรอบเดียว) — ต่างจากลิงก์สลับภาษาที่ใส่ t เฉพาะเมื่อมีหลายรอบ (`BookProduct.tsx` `view.t`) · ใบ §1.3 ข้อ 1 อ่านได้แบบนี้
4. `bookLiveHref`: ลำดับ m d t · ผิดรูปตัดทีละตัว · ไม่เหลือ ⇒ ไม่มี `?` · เข้ารหัส path ด้วย encodeURIComponent (แบบ `bookHref`)
5. `bookLiveFactsOf` "จาก … เท่านั้น": ข้อสอบตรึงว่าเปลี่ยนราคา/ข้อความ/full/cta/requested/locale/ร้าน/tz/เวลา-ความจุ-ราคาเริ่ม-ชื่อตัวเลือก-ปิดรับของรอบ ⇒ เท่าเดิม · **ไม่ตรึง** ธง `selected` ของช่องวัน/รอบ และ `month/prevMonth/nextMonth` (ใบไม่ระบุชัด)
6. กุญแจ `SESSION_SECRET` อ่าน ณ เวลาเรียก (แบบ `bookClientKey`) — ข้อ F-6 F-12 R-4 ลบ env ชั่วคราวในโพรเซส · ถ้าผู้สร้างแคชกุญแจตอนโหลดโมดูล ข้อเหล่านี้แดง
7. ไม่มีกุญแจ ⇒ `RATE_LIMITED` + `reason: "LIMITER_DOWN"` (ใบ §3.1 ท้ายลำดับ) · ข้อสอบไม่ตรึงว่าต้องตัดสินก่อนถามฐาน
8. endpoint ที่ไม่มี `d` (หรือ d ผิดรูป) ⇒ 200 `pick: null` (requested null) — ใบไม่พูดถึง
9. **B9 "live region ตัวเดียวของหน้า"** ขัดของเดิม: `BookSelect.tsx` มี `aria-live="polite"` ที่ตัวเลขจำนวนคนทุกแถว + `role="status"` ของ BookFull/requested-unavailable/closed · ข้อสอบตรวจเฉพาะ "BookLive มี live region ตัวเดียว (role=status ×1 · ไม่มี aria-live/role=alert อื่นในไฟล์)" + ตัวเกาะตัวเดียวต่อหน้า — ระดับหน้า = นักล่า
10. **หนี้มติรอบ 7 ไม่มีไฟล์/งบในใบ** ⇒ ผู้เขียนข้อสอบตั้งงบชั่วคราว (★ ใน SCOPE_B และ W15B_FILES): `book-i18n.ts` −3/+25 (ICU ใน bookT) · `BookSelect.tsx` −2/+10 (เตือน) · `BookProduct.tsx` b −3/+9 (ใบ +6 + หนี้ 3) · `th/book.json` −2/+12 · `en/book.json` −10/+22 — **หนี้ 3 อาจต้องแก้ `BookFull.tsx` (ห้ามแตะยกเว้น :12 ตาม §2.5)** ⇒ ผู้คุมตัดสินว่าจะให้แตะหรือแก้ทางอื่น (เช่นย้าย/ย่อหัวก้อนที่ BookProduct/BookSelectAnchor)
11. หนี้ 1 ตรวจที่ตัวแปล `bookT` (D-1 · มติบอก "ICU") + หน้าอังกฤษจริง (H-6) — ถ้าผู้สร้างเลือกแก้ที่คอมโพเนนต์ (เลือกคีย์ `…One` แบบ `full.leftOne` เดิม) D-1 จะแดงทั้งที่หน้าถูก ⇒ ผู้คุมเลือกแนวทาง
12. หนี้ 2: testid `book-pax-over` อยู่ในแผงเลือก/`#book-select` · ข้อความมีเลขที่ว่าง · ≤ ที่ว่าง ⇒ ไม่มี · ไม่ตรึง role · ไม่ตรึงว่าปุ่ม + ต้องปิด
13. หนี้ 3: เกณฑ์ = 1440×900 ปิด JS ลง `…e=SOLD_OUT#book-select` ⇒ หัว book-full top ≥ 0 **และ** แถว `book-pax-ADULT` อยู่ในจอทั้งแถว (th/en)
14. `scripts/probe-trips-book.mts` อยู่ทั้งตาราง b (−0/+80 `--live`) และ W15_ORACLE (ไฟล์ผู้เขียนข้อสอบของ a) — ใครเขียน `--live`? ชั่วคราว: นับงบใน S-1 ของ b (ไม่ยกเว้น)
15. V6 ใช้ค่าตรึงรอบ 0 ของ a (161/177 ไม่ใช่ 97 ของใบ — มติรอบ 2) ด้วยฟิกซ์เจอร์ V ชุดเดียวกัน · วัดซ้ำได้เท่าเดิมทุกตัว
16. ฐานขอบเขตของ b = `A_ACCEPTED = e80acc5d0` (มติรอบ 7) จนกว่า a รวมเข้า session/trips แล้วจึงเป็น merge-base — ถ้าผู้คุมรวม/rebase ต่างจากนี้ต้องแก้ค่าคงที่ในข้อสอบ
17. สภาพ CLOSED ในฟิกซ์เจอร์ = `status CLOSED` (ไม่ได้ทดสอบ stopSell/เลยเวลาปิดรับ) · NOT_RUNNING = `status CANCELLED` ไม่มี cancelKind
18. H-4 ตรึง "ตำแหน่งเลื่อนเดิม + ไม่โหลดหน้าใหม่" หลัง `router.refresh()` (ใบ R3 ยังไม่ยืนยัน) — ถ้า Next 16.2 รีเซ็ตเลื่อนจริง ข้อนี้แดง ผู้คุมตัดสินว่าเป็นข้อบกพร่องหรือรับ
19. ตรวจอัตโนมัติไม่ได้ (ต้องควบคุมนาฬิกาเบราว์เซอร์) ⇒ นักล่า: แท็บซ่อนไม่ถาม · กลับมาถาม ≥ 15 วิ · รีเฟรช ≤ 1/120 วิ · หยุดหลัง 30 รอบไม่โต้ตอบ · ผิด 3 ครั้งหยุด · sig ไม่ตรง 3 ครั้ง ⇒ paused · ฟอร์มที่ถูกแก้ ⇒ ปุ่ม refresh · Safari · 200 ครั้ง/นาที — ข้อสอบตรวจได้แค่ซอร์ส (C-1..C-3: ตัวฟังเหตุการณ์ · ค่าคงที่จาก core · ไม่ฝังตัวเลขเวลา)
20. ข้อความ: ห้าม "นาที/minute/วินาที/second/นับถอยหลัง" ใน live.* และใน BookLive.tsx (2.2.1) — เข้มกว่าใบเล็กน้อย
21. **ตัวตัด V8 รุ่น 4** ตัดเฉพาะ `"year":Y,"month":M` ที่ตามด้วย `,"events":` ในวัตถุเดียวกับ `"todayStr":"<วันนี้>"` · ความเสี่ยงที่เหลือ: prop `events` ของปฏิทินเดือน /app ของร้าน seed ในเดือนใหม่ไม่ว่าง (ข้อมูล ไม่ใช่โค้ด) ⇒ H-9 แดงเท็จได้ — ค่าตั้งต้นรอบ 0 `events: []`

## ข. แผน ORACLE-EDIT §4.3 (ตรวจบรรทัดจริงแล้ว · ยังไม่ลง)
| # | ใบ | บรรทัดจริงตอนนี้ | กฎ | แก้เป็น |
|---|---|---|---|---|
| OE-1 | w1.1:457-460 | `scripts/qc-trips-w1.1.mts:460-461` (S-7 · `uiSrc` นิยาม :339 = compFiles + appFiles) | `new Date(` / `Date.now(` บน uiSrc | ทดสอบ 2 regex นี้บน uiSrc ที่ไม่รวม `src/components/book/BookLive.tsx` (ชื่อไฟล์ตรงตัว) · regex อื่นของ :459-461 ยังครอบ BookLive |
| OE-2 | w1.2:774-777 | `scripts/qc-trips-w1.2.mts:781-782` (S-6 · uiSrc :714) | เหมือน OE-1 | เหมือน OE-1 |
| OE-3 | w1.2:787 | `scripts/qc-trips-w1.2.mts:792` (S-7) | `!/\bfetch\(/.test(uiSrc)` | uiSrc ไม่รวม BookLive.tsx |
| OE-4 | w1.3:647 | `scripts/qc-trips-w1.3.mts:648` (S-6 · uiSrc :597 = PAGE_RES + ACTIONS + compFiles) | `dangerouslySetInnerHTML` + `fetch(` | แยก: dangerouslySetInnerHTML ยังทั้ง uiSrc · fetch( ไม่รวม BookLive.tsx |
| OE-5 | w1.3:649 | `scripts/qc-trips-w1.3.mts:650` | ห้าม route/loading/error ใต้ src/app/book | ยกเว้น path ตรงตัว `src/app/book/[shop]/t/[productSlug]/live/route.ts` (loading/error ยังห้าม) |
| OE-6 | w1.4:526 | `scripts/qc-trips-w1.4.mts:527` (S-6) | เหมือน OE-5 | เหมือน OE-5 |

ORACLE-EDIT เพิ่มที่คาดว่าต้องมี (นอก §4.3 · ข้อเก่าที่จะแดงเมื่อ b ลง):
- `qc-trips-w1.5a` **S-1** (ไฟล์ของ b อยู่นอก SCOPE ของ a) → เติม W15B_FILES/`fromW15Lane` ในข้อ · **S-2** (FORBIDDEN มี `/^src\/messages\//` — b ได้รับ book.json) → ยกเว้น `src/messages/{th,en}/book.json` · **S-5** ถ้าหนี้ 2 ลบบรรทัดใน BookSelect.tsx (ยอมแค่ 3 แบบของ G1)
- `qc-trips-t1.9` S-1: เติม `fromW15Lane` (มติรอบ 6 อนุมัติแล้ว · ยังไม่ลง) — ตัวช่วยเลนตอนนี้รับไฟล์ของ b ในงบด้วย ⇒ ข้อขอบเขตของใบอื่นที่เรียก fromW15Lane (27 ชุด) ไม่ต้องแก้เพิ่ม
- อาจแดง (ตรวจตอนรันถดถอย): w1.1 S-3 (trips-public-core ต้องคง pure ไม่มี import ค่า — ฟังก์ชันใหม่ของ b ต้องตามนี้) · w1.1/w1.2 S-4 (import ของ BookLive = react/next/navigation/trips-public-core ผ่านอยู่แล้ว · route.ts = next/server + trips-public ผ่าน) · w1.4 S-6 (trips-public.ts ห้าม fetch( — ผู้สร้างต้องไม่ใช้)

## ค. สิ่งที่ยังไม่ได้ยืนยันด้วยการรันจริง
- ข้อ H ทั้งหมด (ต้องมี build + เซิร์ฟเวอร์ :3242) โดยเฉพาะ H-4 (รอการถามสดจริง ≤ 80 วิ) H-5 (emulateTimezone + DST) H-8 (ผัง 1440) — ตัวแยก RSC payload ผ่านตัวควบคุมสังเคราะห์ (PC-0) เท่านั้น ยังไม่เคยเห็น payload ของ client component จริงของ Next 16.2
- ข้อ R (route ตรง) ยังไม่เคยเรียก NextRequest จริงกับ route ของโปรเจกต์
- `qc-trips-w1.5a` หลังแก้ตัวตัด: รันเฉพาะ `--rehash-v8` (ไม่ใช้ฐาน/เซิร์ฟเวอร์) · PC-6 ของ w1.5a ใช้ `v8TodayControls` ตัวเดียวกับ PC-3 ของ w1.5b ที่ผ่าน แต่ตัวชุด w1.5a ไม่ได้รันในรอบนี้ (ตามคำสั่ง)

## ผู้สร้าง b รอบ 1 (3 ธ.ค. 2569 · กิ่ง wip/trips-w1.5b)

### endpoint `GET /book/{shop}/t/{slug}/live` (route.ts → loadBookLive)
- ลำดับ: clientKey ผิดรูป ⇒ NO_CLIENT (0 คำสั่ง) → resolveBookShop (Tenant + BusinessUnit) → visibleProduct (findPublicProduct · ตัวเดียวกับหน้า) → bookPageGate unit=null (คำสั่งเดียว: CTE ถังอ่าน `trips:book:<ร้าน>:<เครื่อง>` · ไม่นับเปิดดู) → productVM(prices=false: ไม่เรียก brandOf/priceOf/fromOf) = loadPublicProduct (สินค้า + listAvailability ของเดือน + รอบ + ตัวเลือก) + slotTokensOfDay (loadBookDay ของวันที่เลือก) → bookLiveSig · ไม่มีกุญแจ ⇒ LIMITER_DOWN
- **วัดจริง (qc-trips-w1.5b F-10): 23 คำสั่ง/ครั้ง · เขียน 1 (ChatRateBucket)** · ไม่แตะ TripLinkStat · ไม่เรียก bookSaleState/listAvailability 15 วัน (ก้อนรอบเต็มอยู่ที่หน้าเท่านั้น) · ข้อสอบไม่ได้พิมพ์รายการคำสั่งทีละตัว — รายการข้างบนมาจากซอร์ส
- route อ่านหัวจาก `request.headers` (มติรอบ 8) · query จาก `request.nextUrl.searchParams` (พารามิเตอร์ซ้ำ ⇒ null) · หัวตามใบ §3.2 · ไม่มี Set-Cookie/ETag/log

### จังหวะของตัวเกาะ (แท็บเดียวที่มองเห็น)
- ตัวนับวินาทีของตัวเกาะ (setInterval 1 วิ · ไม่อ่านนาฬิกา) ⇒ ถามทุก 60 วิ = **1 คำขอ/นาที** · + 1 เมื่อกลับมามองเห็นหลัง ≥ 15 วิ (ตัวนับวิ่งตอนซ่อนด้วย แต่ไม่ถาม — Chromium หน่วงตัวจับเวลาของแท็บซ่อน ⇒ ตัวนับอาจช้ากว่าจริง ⇒ อาจไม่ถามตอนกลับมาถ้าซ่อนไม่นาน แล้วไปถามรอบ 60 วิตามปกติ) · + 1 เมื่อ pageshow persisted
- หยุดถามหลัง 30 รอบติดที่ไม่มี pointerdown/keydown/scroll/input (≈ 30 นาที) · กลับมาเมื่อมีการโต้ตอบ · 429 ⇒ รอ retryAfterSec · ผิด 3 ครั้งติด ⇒ หยุดเงียบ (data-state คงเดิม)
- รีเฟรชเต็มหน้า (router.refresh · ≥ 161 คำสั่ง) เฉพาะ sig ต่าง + pick OPEN/LOW + ฟอร์ม #book-select ไม่ถูกแก้ + ห่างรีเฟรชก่อน ≥ 120 วิ (ครั้งแรกหลังโหลดทำได้เลย) ⇒ สูงสุด 1 ครั้ง/120 วิ · ไม่เข้าเงื่อนไข ⇒ data-state=changed + ปุ่ม book-live-refresh
- หลังรีเฟรช: คำตอบถัดไป sig ยัง ≠ prop ⇒ นับไม่ตรง · 3 ครั้งติด ⇒ data-state=paused หยุดถาม
- pick ∉ {OPEN, LOW} ⇒ data-state=gone + book-live-note (data-pick · NONE ใช้ PAST) + ลิงก์ goneHrefs · **หยุดถามหลัง gone** (ทางเลือกของผู้สร้าง — ใบไม่ระบุ)

### รูปที่เลือก (มติรอบ 8 เปิดให้)
- props ของตัวเกาะ = `{ href, sig, departAtMs, goneHrefs: {FULL, CLOSED, NOT_RUNNING, PAST}, text }` ตามรูปชั่วคราว · page.tsx สร้าง href/sig/departAtMs/goneHrefs · **text สร้างใน BookProduct (bookLiveText ใน book-i18n.ts)** ไม่ใช่ใน page (ประหยัดงบ page · ต่างจากใบ §2.3 เล็กน้อย)
- **หน้าได้ ref ของลายเซ็นทาง `bookLiveRefOf(vm)`** (WeakMap ใน trips-public.ts ที่ openBookProduct ใส่ไว้) — ไม่เพิ่มคีย์ในผลของ openBookProduct/ไม่ใส่ id ใน VM · bookLiveSig(vm, ref) ตามใบ
- `departAtMs` = `bookLiveDepartMs(vm)` (core · ใหม่ นอกรายการใบ) = วันที่ + HH:MM ของรอบ selected − vm.tz.offsetMin (offset ณ เวลาออก ⇒ DST ถูก)
- prices=false ทำโดย `Object.assign(data, { priceOf, fromOf })` หลัง loadPublicProduct (แทนการแก้ 2 บรรทัดที่เรียก — งบลบ −3)
- goneHrefs.FULL เมื่อ URL มี n.* = bookSelectHref(…, "SOLD_OUT") ด้วย selectionQuery(parseBookSelection(...)) (ค่าที่ตรวจรูปแล้ว · bookSelectHref ไม่พา `a`)

### หนี้มติรอบ 7
1. พหูพจน์: bookT รับ ICU `{n, plural, =1 {1 seat} other {{n} seats}}` (Intl.PluralRules) · en 8 ข้อความ (day.OPEN slotState.OPEN/LOW select.left summary.seats full.short full.left res.expiredNowOpen) · แขนง other ใช้ `{n}` (ไม่ใช่ `#`) เพื่อให้ w1.1 (`/\{n\}/` ของ day.OPEN) และ w1.4 S-? (ชุดตัวแปร th = en) ยังผ่าน · ข้อความก่อน `{` แรกเท่าเดิม (w1.4 head())
2. `book-pax-over` ใน BookSelectPanel (เซิร์ฟเวอร์) เมื่อที่นั่งของประเภทที่ใช้ที่นั่ง > options.left · ใช้ข้อความเดิม `full.short` (ไม่เพิ่มคีย์)
3. ผังที่ 1440 ปิด JS: เมื่อมีก้อนรอบเต็ม + แผงเลือก ⇒ แผงเลือกย้ายมาอยู่ต่อจากก้อน (ก่อนปฏิทิน) ใน BookProduct — ไม่แตะ BookFull.tsx · **ยังไม่ได้วัดบนเบราว์เซอร์** (H-8 ต้องมี --base)

### เบี่ยง/ข้อสงสัย
- 🔴 **`src/messages/th/book.json` +13 เกินงบ ★ +12 อยู่ 1 บรรทัด** (S-1 แดง): live 9 คีย์ในรูป JSON ปกติ = 12 บรรทัด (`live{` 4 คีย์ `gone{` 4 คีย์ `}` `}`) + tz.device 1 · ไม่ได้บีบ `gone` ไว้บรรทัดเดียวตามกติกาเจ้าของ · หนี้ 2 ไม่เพิ่มคีย์แล้ว · ขอผู้คุมปรับงบ th เป็น +13
- **w1.1 คีย์ VM** (`qc-trips-w1.1.mts:775` eq Object.keys(vm) 13 คีย์) จะแดงเพราะใบสั่งให้เพิ่ม `requested` — ต้อง ORACLE-EDIT (ไม่อยู่ใน OE-1..6) · ไม่ได้รัน w1.1
- ลำดับแผงเลือกกับปฏิทินเปลี่ยนเมื่อมีก้อนรอบเต็ม (หนี้ 3) — ข้อสอบเก่าที่ตรวจลำดับ DOM อาจแดง (ไม่ได้รันข้อ HTML)
- `probe-trips-book.mts --live` แทรกเป็นบล็อกก่อนตัวตรวจอาร์กิวเมนต์เดิม (งบ −0 ⇒ แก้บรรทัดเดิมไม่ได้) · ไม่ได้รัน (ไม่มีเซิร์ฟเวอร์)
- `scripts/visual-trips.mts` ใบ w1.5 **ไม่ได้ทำ** (ต้องมีเซิร์ฟเวอร์ตรวจ · ผู้คุม/รอบถัดไป)
- ไม่ได้ build/เปิดเซิร์ฟเวอร์/เบราว์เซอร์ ⇒ H-1..H-9 ไม่ได้รัน · R3 (refresh คงค่าที่ติ๊ก/เลื่อน) ยังไม่ยืนยัน
- (r1 ต่อ · 9f127d194) w1.4 หน้า [page] render หน้าตรงด้วย react-dom/server (ไม่มี app router) ⇒ useRouter() โยน "invariant expected app router to be mounted" 15 ข้อ ⇒ BookLive เรียก useRouter ใน try (ไม่มี router ⇒ ตัวเกาะไม่ทำงาน คงกล่อง off) — หลังแก้ w1.4 87/89
- ผลรัน (ไม่มี --base): w1.5b 34/45 แดง S-1 (th +13 ข้างบน) · w1.5a 22/40 แดง S-1 S-2 (ไฟล์ของ b — ORACLE-EDIT ที่มติรอบ 8 อนุมัติแล้ว) · w1.4 87/89 แดง S-6 (OE-6) S-7 (`createHmac(...).update(` ของ bookLiveSig ถูกจับเป็น ".update(" = เขียนฐาน — ผลบวกเท็จ ต้อง ORACLE-EDIT นอก OE-1..6) · typecheck exit 2 = 2 error นอกงาน b (scratchpad/hunter-w1.5a-r2/db.mts TS5097 · scripts/qc-trips-w1.5b.mts:846 TS2339 ไฟล์ข้อสอบ) · fitness 54/54

## ผู้สร้าง b รอบ 2 (มติผู้คุมรอบ 9)
1. หนี้ 3 ถอนแล้ว — BookProduct คืนลำดับเดิม (ก้อนรอบเต็ม → ปฏิทิน → BookLive → แผงเลือก `anchor={!vm.full}`) · หนี้ 3 คงเป็นหนี้ (รอภาพ 07)
2. prices=false ทำตรง: `productVM(..., prices = true)` · ตราสินค้า = ชื่อร้านเปล่าเมื่อ false · `pr = chosen === null || !prices ? null : …` · `froms`: `d.sellable && prices ? data.fromOf(…)` · ลบ Object.assign · trips-public.ts รวม +52/−4 (งบ +80/−8)
3. `scripts/visual-trips.mts` ใบ `w1.5` (ใบ §2.3 กำหนด: "อัปเดตแล้ว" + "รอบที่ดูเต็มแล้ว"): ฉาก `live-updated` · `live-gone-full` (public · 1440 + 390) · w15Prepare สร้างรอบชั่วคราว 06:15 + 13:15 ต่ออุปกรณ์ (ความจุ 8 · วัน W14_DAY(9)) · ขั้น `{ run }` ใหม่ถือที่ผ่าน quoteTrips/holdTrips จริงหลังเปิดหน้า (2 ที่ ⇒ อัปเดตแล้ว · อีก 6 ⇒ รอบเต็ม — ฉากที่สองพึ่งฉากแรก · `--only live-gone-full` เดี่ยวจะได้ LOW ไม่ใช่ FULL) · รอ 75 วิ แล้วรอ selector · ลบรอบ/hold/ตะกร้าใน finally ด้วย w13Cleanup · +30/−0 · **ยังไม่ได้รัน (ไม่มีเซิร์ฟเวอร์)** · ไม่มีภาพออกแบบ (D13) จึงอ้างภาพ 01

## ผู้สร้าง b รอบ 3 (มติผู้คุมรอบ 10 N1–N8 + รอบ 11 N9)
- **N1** `scripts/visual-trips.mts`: รอบชั่วคราวต่ออุปกรณ์เวลาไม่ซ้ำ (desktop 06:15/13:15 · mobile 06:45/13:45 — `06:${15+30*i}` ตามลำดับ DEVICES) ⇒ ไม่ชน unique `TripDeparture(productId, optionId, startsAt)` และไม่มีคู่ซ้ำ ⇒ token ไม่ null · w15Prepare เก็บ `W15.t[อุปกรณ์] = bookSlotToken(ร้าน, รอบเช้า)` · path ของ `live-updated` และ `live-gone-full` มี `&t=${W15.t[W13_DEV]}` ⇒ endpoint ได้ slotState ของรอบที่ดูจริง (gone-full ⇒ pick FULL)
- **N2** endpoint ไม่ล็อก `locale: "th"`: `bookLiveHref(…, { …, lang })` ต่อ `&lang=<vm.locale>` ท้ายลิงก์สด (หน้าใส่ทุกครั้ง) · route ส่ง `lang` (ค่าเดียว) + `acceptLanguage` ของคำขอ · `loadBookLive` ใช้ `bookLocaleOf(q.lang, acceptLanguage)` สูตรเดียวกับหน้า ⇒ ตัวอ้างรอบ (คู่ซ้ำคิดจากชื่อตัวเลือกที่แปลแล้ว) และ sig ของหน้า en = endpoint
- **N3** page.tsx: รอบที่ดู (`selected:true`) มีอยู่แต่ token = null ⇒ `live = null` (ไม่วางตัวเกาะ · ปิด JS เหมือนเดิม) · ไม่มีรอบที่ดู ⇒ คงเดิม (pick = สภาพวัน)
- **N4** 429 ⇒ `idle += 1` (แท็บที่ทิ้งไว้หยุดเมื่อครบ 30 รอบเสมอ) + ถอยห่าง: `wait = max(retryAfterSec, 60 × 2^min(n−1, 4))` โดย n = จำนวน 429 ติดกัน ⇒ **60 · 120 · 240 · 480 · 960 · 960 … วิ** (ค่าฐาน = BOOK_LIVE_POLL_SEC) · คำตอบ 200 ล้างตัวนับ n
- **N5** AbortController ต่อรอบ effect: cleanup `abort()` · fetch ใช้ `signal` · หลัง await เช็ก `aborted` ⇒ ไม่แตะสถานะ/ไม่ `refresh()` · การยกเลิกไม่นับเป็นข้อผิดพลาด
- **N6** sig ของ endpoint = ฐานของหน้าอีกครั้งขณะ `changed` ⇒ กลับ `idle` ข้อความว่าง (ไม่ประกาศซ้ำ · ไม่มีปุ่ม)
- **N7** ลิงก์ `gone.FULL` แบบมี `n.*` = `bookSelectHref(…, "SOLD_OUT")` + `&a=<carry.a>` ต่อท้าย (bookSelectHref ไม่รู้จัก `a` · ห้ามแตะ trips-book-core) · `CLOSED`/`NOT_RUNNING`/`PAST`/FULL ไม่มี `n.*` พา `a` อยู่แล้วผ่าน `bookHref(day)` · `a` = `r.carry.a` (เฉพาะรหัสที่ผูกลิงก์ได้จริง)
- **N8** `w15Hold` ใส่ `ctx.actor.clientKey` ลง `W13.clientKeys` ⇒ w13Cleanup ลบแถว ChatRateBucket `%:<key>`
- **N9** `BookSelect.tsx` ไม่มี `.reduce(` แล้ว: `BookSelectData.requested` (ที่นั่งที่ขอ) คิดที่ page ด้วย `bookSeatsRequested(state.pax, options.pax)` (trips-public-core · บริสุทธิ์ · ลูป for) · จอใช้ `data.requested` อย่างเดียว
- งบเทียบ e80acc5d0: BookLive.tsx 154 บรรทัด (≤170) · trips-public.ts +52/−4 · page.tsx +17/−2 · visual-trips.mts +33/−0 · trips-public-core.ts +40/−0 · BookSelect.tsx +8/−0 · route.ts +23/−0 — ตารางของข้อสอบยังเป็นงบรอบ 9 (C-1 ≤150 · page +14/−1 · visual +30) ⇒ แดงที่รอผู้เขียนข้อสอบรอบ 2
- ไม่ได้ build/เปิดเซิร์ฟเวอร์/เบราว์เซอร์/ฉากภาพ (ตามคำสั่ง) ⇒ N1 N3–N6 ยืนยันจากการอ่านเท่านั้น

## ผู้สร้าง b รอบ 4 (มติผู้คุมรอบ 12 O1–O3)
- **O1 แยกส่วน:** `BookLive.tsx` ไม่ import `next/navigation` แล้ว (เลิก `useRouter` ใน try/catch · ปิดหนี้ m4) · ส่วนรีเฟรช = `BookLiveRefresh.tsx` (14 บรรทัด · `useRouter()` + effect `n > 0 ⇒ router.refresh()`) โหลดด้วย `import("./BookLiveRefresh")` ใน `want()` ระดับโมดูล — เรียกเฉพาะตอนตัวเกาะตัดสินว่าต้องรีเฟรช (sig ต่าง + OPEN/LOW + ไม่ dirty + พ้นช่วง) หรือลูกค้ากดปุ่ม "อัปเดตตัวเลข" · ตัวเกาะเก็บ `n` (จำนวนครั้งที่ขอ) + คอมโพเนนต์ที่โหลดแล้วใน state แล้ววาง `<Refresh n={n} />` เป็นลูกตัวสุดท้ายของ `book-live` (ไม่มี DOM · ไม่ใช่ live region ที่สอง) · ไฮเดรต: state เริ่ม null ⇒ ไม่มีอะไรต่างจากเซิร์ฟเวอร์ · N5: `want()` ถูกเรียกหลังเช็ก `aborted` เท่านั้น · ถอดตัวเกาะ ⇒ ส่วนรีเฟรชถูกถอดด้วย (setState หลังถอด = ไม่มีผล) · โหลด chunk ไม่ได้ ⇒ ล้างแคช promise ให้ลองใหม่ครั้งหน้า
- **เบราว์เซอร์จริง (build ของเลน · เซิร์ฟเวอร์ :3242 · ดัก endpoint สดให้ตอบ sig ต่าง+OPEN · ไม่แตะฐาน):** chunk ส่วนรีเฟรช `71174.*.js` (262 B) **ไม่อยู่ในหน้าแรก** — ถูกขอที่ 61.15 วิ (8 ms หลังคำตอบ live) ตามด้วยคำขอ RSC refresh ที่ 61.18 วิ · ตำแหน่งเลื่อน 600 คงเดิม · สภาพ idle + "อัปเดตแล้ว" · โหมดปุ่ม: dirty → changed (65.8 วิ) → กด Enter ⇒ chunk โหลดตอนกด → RSC refresh → โฟกัสอยู่ที่ `<p data-testid="book-live-note" tabindex="-1">` · console ไม่มี error
- **🔴 V5 ยังไม่ผ่าน — สาเหตุไม่ใช่ `useRouter` ของตัวเกาะ:** JS แคชเย็น (encodedDataLength · บริบทใหม่ · วิธีเดียวกับ H-15) — P1.th 128,304 (ตัวควบคุม) · **P3.th 149,948 · P3.en 149,948** (r3 = 149,857 · ฐาน a = 128,284 · เพดาน 134,428 ⇒ เกิน 15,520 B) · หน้าแรกโหลด 7 สคริปต์: webpack 2,214 · main-app 879 · c066432d 63,319 · 79090 61,892 (เหมือนฐาน) + **79902 3,949** (next/link + useMergedRef + formatUrl + isLocalURL) + **53282 15,027** + page 2,668
  - manifest `page_client-reference-manifest.js`: ทุก client module ของ entry หน้านี้ (รวม BookLive) ชี้ chunk ชุดเดียวกัน `[79902, 53282, page]` ⇒ client component ตัวใดก็ตามที่ render บนหน้านี้ลากทั้งชุดมา
  - 53282 = client component ของบัญชี (DashChart · DashPinModal · DashQuerySelect · DashCollapseToggle · DashCreateMenu · AccountIcon · QuickCreate · UndoToast · Modal · server action searchContactsAction/undoAction) + ตัวส่งต่อ `next/navigation` (88915) — เข้ามาเพราะกราฟ import ฝั่งเซิร์ฟเวอร์ของหน้า: `app/book/[shop]/t/[productSlug]/page.tsx → lib/platform/trips-book.ts → lib/modules/trips/index.ts → trips/booking-screens.ts → lib/staff/service.ts → calendar/items.ts → calendar/links.ts → lib/ai/tool-access.ts → lib/ai/account-ops.ts → account/api/registry.ts → account/api/ops/contacts-read.ts → account/contact-profile.ts → account/ui.tsx → components/account-v2/Dash*.tsx` (ฐาน a ไม่มี client component บนหน้านี้เลย ⇒ ชุดนี้ไม่เคยถูกโหลด)
  - ⇒ แก้ในงบไฟล์ของใบนี้ไม่ได้ ต้องตัดสายนี้ (เช่น `contact-profile.ts` ไม่ import `./ui` (tsx ที่ลาก Dash*) — ย้าย `accountTone` ไปโมดูลไม่มี JSX หรือให้ `trips-book`/`booking-screens` ไม่ลาก `staff/service`) = ไฟล์นอกขอบเขต · รอผู้คุมเคาะ · การแยกส่วนรีเฟรชรอบนี้ยังจำเป็นหลังตัดสาย (ไม่งั้น `next/navigation` ของตัวเกาะเองจะคงอยู่ในหน้าแรก)
- **O2** `w15Hold(qty > 2)`: ให้ที่ถือของรอบชั่วคราว (ฉาก live-updated) หมดเวลา + `runExpireHolds` (บริการจริง · แบบเดียวกับ w14) แล้วตั้งความจุรอบชั่วคราว = qty (6) ⇒ ตะกร้านี้เป็นตะกร้าแรก (ข้อยกเว้นเพดาน X31 · Q1) ถือครบความจุ ⇒ FULL · live-updated ไม่เปลี่ยน (qty 2) · **ไม่ได้รันฉากภาพ** (ไม่อยู่ในรายการคำสั่งที่อนุญาต)
- **O3** `<p role="status" tabIndex={-1}>` + `ref` · กดปุ่ม ⇒ `note.current.focus()` (ยืนยันในเบราว์เซอร์ข้างบน)
- **ตัวจำลอง C-7/C-8/C-9:** ตัวจำลอง `require` ได้แค่ react · react/jsx-runtime · next/navigation · trips-public-core ⇒ `import("./BookLiveRefresh")` ถูกแปลงเป็น `Promise.resolve().then(() => require("./BookLiveRefresh"))` → reject → ถูกจับเงียบ (ไม่ล้ม) · แต่ `refreshes()` นับจาก `useRouter().refresh` ของ mock ซึ่งตัวเกาะไม่เรียกแล้ว ⇒ ข้อ/ตัวควบคุมที่คาด refresh() ≥ 1 (C-8 ตัวควบคุม "ไม่ถอด ⇒ refresh 1 ครั้ง") จะแดง · ทางปรับของผู้เขียนข้อสอบ: ให้ `req("./BookLiveRefresh")` คืน `{ BookLiveRefresh: Fake }` แล้วนับการขอรีเฟรชจาก props `n` ของลูกตัวสุดท้าย (children[3]) ใน `view()` หรือแปลง `BookLiveRefresh.tsx` ด้วย transpile เดียวกันแล้ว render effect ของมัน · ลำดับ children[0..2] (note · ปุ่ม · ลิงก์) คงเดิม
- งบ: BookLive.tsx 162 (≤170) · BookLiveRefresh.tsx 14 (≤40) · visual-trips.mts รวม +40/−0 · ไม่แตะ BookProduct/page

## ผู้เขียนข้อสอบ รอบ 3 (4 ธ.ค. 2569 · มติรอบ 12/13 · ผลิตภัณฑ์ 3635dcb2d · ข้อสอบ 7e3617c1c)
### ข้อที่ปรับตามรูปใหม่ของตัวเกาะ (ไม่ลดความเข้ม · ตัวควบคุมรันทุกครั้ง)
- **S-1 / ตารางเลน** (`SCOPE_B` = `W15B_FILES`): + `src/components/book/BookLiveRefresh.tsx` 0/40 · `scripts/visual-trips.mts` 0/40 · ตัวควบคุมขอบงบทุกแถว (พอดีผ่าน · +1 หรือ −1 แดง) ครอบแถวใหม่อัตโนมัติ · `w15ControlOk`: visual 40 ผ่าน/41 แดง/−1 แดง · Refresh 40 ผ่าน/41 แดง/−1 แดง · ไฟล์ book อื่นที่ไม่อยู่ในตาราง (`BookLiveRefresh2.tsx` · `BookLiveRouter.tsx`) แดง
- **S-4** `"use client"` ได้เฉพาะ `BookLive.tsx` + `BookLiveRefresh.tsx` (ตัวควบคุม: BookSelect/ไฟล์ใหม่ที่มี use client ⇒ จับ · บรรทัดคอมเมนต์ไม่จับ) · Satang ครอบ BookLiveRefresh ด้วย
- **C-2** BookLive.tsx: ห้าม `next/navigation` ทุกรูป (`from` · `import()` · `require`) · ห้าม `useRouter` · ต้องมี `import("./BookLiveRefresh")` · ไม่มีไฟล์ใดใต้ book import ส่วนรีเฟรชแบบคงที่ (import คงที่ ⇒ chunk + next/navigation กลับเข้าหน้าแรก) · BookLiveRefresh.tsx: `useRouter(` จาก next/navigation + `.refresh()` · ไม่มี push/replace/fetch/นาฬิกา · ไม่มี `useRouter` ใน try ทั้งสองไฟล์ — ตัวจับแต่ละตัวมีตัวอย่างบวก/ลบ (กฎ fetch/new Date/นาฬิกาเดิมคงไว้)
- **C-8** ตัวจำลอง: `require("./BookLiveRefresh")` คืนคอมโพเนนต์ปลอม (นับการโหลด) · หลังทุก commit ทำ effect ตามสัญญาของไฟล์จริง (mount n>0 หรือ n เปลี่ยน ⇒ refresh 1) · "ขอรีเฟรชหลังถอด" = setState หรือโหลดโมดูลรีเฟรชหลัง unmount (React ทิ้ง setState หลังถอดเงียบ ⇒ วัดที่ต้นทาง) · ตัวควบคุมบวก: ไม่ถอด ⇒ โหลด 1 · refresh 1 พอดี · แล้ว changed + กดปุ่ม ⇒ refresh 2 · ตัวควบคุมกลายพันธุ์ (ตัด `if (ac.signal.aborted) return`) ต้องถูกจับทั้งกรณีถอด (setState+โหลดหลังถอด) และ effect รันใหม่ (refresh 1) — ไม่มีรูปบรรทัดนี้ ⇒ แดง (เดิมข้าม)
- **C-11 (ใหม่)** BookLiveRefresh.tsx จริง (transpile): n=0 ⇒ 0 · n=1 ⇒ 1 · n เดิม ⇒ ไม่เพิ่ม · n=2 ⇒ 2 · remount ⇒ 3 · คืน null · ≤ 40 บรรทัด · กลายพันธุ์ (ตัด `n > 0` · deps `[]`) จับได้ — ยืนยันว่าสัญญาที่ตัวจำลอง C-8 ใช้ตรงกับไฟล์จริง
- **H-15** = หนี้ **W15-V5-CHAIN** (KNOWNRED แบบ w1.5a · ไม่นับไม่ผ่าน · ยังวัด/รายงานไบต์) · เกณฑ์เดิม ≤ ค่าหลังรับ a + 6,144 B · **รัดหนี้:** KNOWNRED เฉพาะเมื่อตัวควบคุม P1 ผ่านและ P3 ≤ 149,948 + 1,024 = 150,972 B (ค่าที่วัดตอนตั้งหนี้) — โตกว่านั้น FAIL · อยู่ในเกณฑ์ ⇒ PASS จริง (ต้องเป็นเขียวใน W1.5c) · ตัวควบคุมตัวตัดสิน 6 กรณี
- **H-16 (ใหม่ · ต้องเขียว)** เบราว์เซอร์จริง บริบทแยก 3 หน้า: (A) ถือ 4 ที่จริง ⇒ chunk ใหม่ถูกขอหลังคำตอบ live ที่ทำให้รีเฟรชเท่านั้น → RSC refresh · chunk มี `.refresh()` (C) changed ⇒ ยังไม่โหลด · กด Enter ⇒ chunk เดียวกันหลังกด → RSC → LOW · ค่าที่ติ๊กคง · **โฟกัส = `P[book-live-note]`** (O3) (F) หน้า en ไม่มีอะไรเปลี่ยน ⇒ 200 แต่ไม่โหลด chunk/ไม่ RSC · chunk ไม่อยู่ในชุดโหลดแรกของทั้ง 3 หน้า (th/en) · console error 0
- harness ของ w1.5b รับ KNOWNRED (exit/สรุป/JSON_SUMMARY `knownRed`) แบบ w1.5a · typecheck แยก (tsconfig เฉพาะ 3 ไฟล์ · strict) 0 error

### V8 rebaseline (มติรอบ 12) — หลักฐานก่อน rehash
- ตัวควบคุม: HTML ดิบรอบ 0 (`scratchpad/w1.5/baseline/v8/` · สำเนาเดิมเก็บที่ `scratchpad/w1.5/baseline/v8-r0-before-w15b-r3/`) ผ่าน normV8 รุ่น 4 ⇒ sha ตรงค่าตั้งต้นเดิมครบ 7 หน้า · หน้าปัจจุบัน = `scratchpad/w1.5/v8-now/*.norm.html` (จาก w1.5a `--base` ก่อน rehash · H-9 แดง 7/7 หน้า)
- diff ระดับโทเค็น (ไฟล์ `/root/trips-runs/l2-w15b-r3/v8/<หน้า>.added|removed.txt`): ทุกหน้าต่างเฉพาะ
  1. **ข้อความ trips.json** ของ T1.6a2 (4918c9951 · `statusMoved` + ก้อน `move{…}` 70–81 โทเค็น th/en) — ทุก 7 หน้า (ก้อนข้อความแอปใน RSC)
  2. **ชื่อ chunk / รหัสของ build**: login `page-de63ea97…js → page-7f3ca449…js` (ส่วนหลัง `(marketing)` ที่ตัวตัดไม่ตัดเพราะ `)`) · รหัสโมดูล client `12030→38970` (หน้า login) · `31127→5897` AppShell · `92225→66886` DashboardCustomizer · `70148→26344` BrandingSettings (ไฟล์ทั้งสามไม่ถูกแก้ตั้งแต่ค่าตั้งต้น ba79a0e4d ⇒ รหัสโมดูลของ build) · รหัส server action `requestLoginAction` (`lib/actions/auth.ts` · ไม่ถูกแก้) `607c4c49… → 60cdb607…`
  3. ไม่มีโทเค็นใดมาจาก `src/components/book` / `src/app/book` (ค้น book/live ในโทเค็นที่ต่าง: มีเฉพาะข้อความอังกฤษของ move "This booking …")
- แล้วจึงบันทึกใหม่ด้วย `qc-trips-w1.5a --base --record-v8` (ยิง 2 รอบต่อหน้า normV8 เท่ากัน · git 2dd39d26d · คีย์ `rebaseline` ในไฟล์) · w1.5a `--base` หลัง rehash: H-9 ✅ · PC-5/PC-6/PC-7 ✅ (ตัวตัด) · w1.5b H-9 ✅ PC-3 ✅

### ผลรัน (build ของเลน 3635dcb2d + ข้อสอบรอบ 3 · BUILD_DONE rc=0 · `/root/trips-runs/l2-w15b-r3/summary.txt`)
- **w1.5b `--base`: 59/61 · knownRed H-15 (W15-V5-CHAIN) · แดง H-8 (หนี้ 3 เดิม · รอภาพ 07)** · H-16 ✅ · H-9 (V8) ✅ · C 11/11 · hold ACTIVE ร้าน seed ก่อน 0 หลัง 0
- **w1.5a `--base`**: ก่อน rehash 35/40 (H-9 V8 + H-12 ตัวควบคุม fragment th 390 scrollY 0 — ไม่ซ้ำในอีก 2 รอบ ⇒ ไม่นิ่งจากเครื่องหนัก) · `--record-v8` 37/40 · หลัง rehash **37/40 · แดง 0** · knownRed H-10 H-14 H-15 (หนี้เดิม)
- เบราว์เซอร์จริง (H-4/H-16): รีเฟรชเอง 61–62 วิ (LOW · ตำแหน่งเลื่อนคง · ไม่โหลดหน้าใหม่ · โฟกัส checkbox คง) · changed + ปุ่ม: ค่าที่ติ๊กคง เลื่อนคง · โฟกัสหลังกด `P[book-live-note]` · gone FULL/CLOSED/NOT_RUNNING ลิงก์ตรง · console error 0 · ไม่มีไฮเดรต · CLS: en changed 0.0395 · th changed 0.0772 · th รีเฟรชเอง 0.0213
- **JS:** chunk ส่วนรีเฟรช `71174.80f5a99e189b3909.js` 262 B — ไม่อยู่ใน 7 สคริปต์ของการโหลดแรก (th/en) · A: live 200 ที่ 61,199 ms → chunk 61,205 → RSC 61,216 · C: กด 61,349 → chunk 61,375 → RSC 61,394 · F (ไม่ต้องรีเฟรช) ไม่โหลด · **V5 (แคชเย็น encoded): P1.th 128,304 · P3.th 149,948 · P3.en 149,948** (ค่าหลังรับ a 128,284 · เกณฑ์ 134,428 ⇒ เกิน 15,520 B = หนี้ W15-V5-CHAIN · ไม่โตจากที่ผู้สร้าง r4 วัด)
- **ฉากภาพ `visual-trips w1.5` (O2) 4/4 ✅ เปิดดูแล้ว:** live-updated 1440/390 = ข้อความ "ตัวเลขที่ว่างอัปเดตแล้ว" ใต้ปฏิทิน · รอบชั่วคราวของอุปกรณ์ "ว่าง 6 ที่" (8 − 2) · live-gone-full 1440/390 = "รอบที่คุณดูอยู่เต็มแล้ว" + ปุ่มลิงก์ "ดูรอบและวันอื่น" (ตัวเลขบนหน้าคงค่าเดิมตามแบบ — gone ไม่รีเฟรช) ⇒ ถึงสภาพที่ตั้งใจทั้ง 2 ขนาด · ภาพ `.qc-shots/trips/w1.5/`
- เซิร์ฟเวอร์ :3242 ปิดแล้ว (listener 0)
- **ถดถอยเลนครั้งเดียว (07:12–08:31 เวลาไทย):** 30 ชุดของ post-a14a1 เขียวทุกชุด (t1.9 130/130 รวม R-7 · w1.4b2 90/90 รวม VM-13/UI-12 ที่ 07:17–07:20 ไทย) · w1.5a 24/40 (ที่เหลือ SKIP ไม่มี --base · แดง 0) · fitness 54/54 · **w1.5b 44/61 แดง S-1 S-2 = ฐานเลื่อนระหว่างรัน (ไม่ใช่ข้อบกพร่องสินค้า):** session/trips รวม T1.6b1 (23f8a61b7 · 07:23 ไทย) หลังข้อสอบ `--base` ⇒ ไฟล์ T1.6b1 6 ไฟล์ (`modules/trips/index.ts` `jobs.ts` `cancel-departure*.ts` `DepartureCancel.tsx` `trips-lane-t16a2.mts`) บนเลนเท่ากับ merge-base 1069a784a (เลนไม่แตะ · diff ว่าง) แต่ต่างจาก session/trips ใหม่ ⇒ ตัวกรอง `sameAsSession` ไม่ยกเว้น · ที่ 07:05 ไทย (ก่อนรวม) S-1/S-2 เขียว · แก้โดยรวม session/trips เข้าเลน (งานของผู้คุม)
- **ข้อบกพร่องสินค้า: ไม่พบ** (นอกจากหนี้ที่มีชื่ออยู่แล้ว: W15-V5-CHAIN · หนี้ 3 H-8)

## ผู้สร้าง b รอบ 5 (4 ธ.ค. 2569 · มติผู้คุมรอบ 14 R1–R3 · ฐาน 5d6c2d79c)
- **ที่มาของการย้ายรอบ (อ่านก่อนแก้):** ตัวเลือกรอบปริยายไม่ได้อยู่ใน `trips-book*.ts` แต่อยู่ใน `productVM` ของ `src/lib/platform/trips-public.ts` (`chosen` ≈ บรรทัด 482) — เดิม `t` ชี้รอบที่ขายไม่ได้ ⇒ `chosen` = รอบแรกที่ขายได้ของวัน (ย้ายรอบแม้ URL ระบุรอบ) · URL **ไม่ระบุ** `t` ⇒ รอบแรกที่ขายได้ (คงไว้) · ลำดับ t9 ของนักล่า: หน้าเปิดโดยไม่มี `t` → `router.refresh()` ใช้ URL เดิม (ไม่มี `t`) → เซิร์ฟเวอร์เลือกรอบ 13:00 ⇒ ลิงก์สดกลายเป็น token 13:00
- **R1 ชั้นเซิร์ฟเวอร์** `trips-public.ts:481-484` (+3/−1 · นับในงบกลุ่ม "trips-book*.ts +15" เพราะไฟล์จริงคือ trips-public.ts ซึ่งอยู่ในตาราง §2.3 ของ b แล้ว): `t` ตรงตัวอ้างของรอบในวันที่เลือก (`askedK` จาก `tokens` ก่อนกรอง · ตัวเดียวกับ `requested.slotState`) และรอบนั้นขายไม่ได้ ⇒ `chosen` = รอบนั้น (ไม่เลือกรอบอื่นแทน) ⇒ หัวรอบ/ตารางราคามาจากรอบนั้น · ช่องรอบแสดง "เต็ม" + "เลือกอยู่" · `page.tsx` ไม่มีรอบที่ `selectable` ⇒ ไม่มีแผงเลือก/ฟอร์มถือที่ · ปุ่ม `book-cta` ปิด · ไม่มีตัวเกาะ (token ของรอบขายไม่ได้ = null ⇒ N3) · ไม่ระบุ `t` ⇒ เหมือนเดิม · ทั้งวันเต็ม ⇒ เหมือนเดิม (ก้อน W1.4a)
- **R1 ชั้นลูกค้า** `BookLive.tsx`: ปุ่ม "อัปเดตตัวเลข" ไม่รีเฟรชตรงอีกแล้ว — `update()` → `k.run(true)` = ถาม `/live` ของรอบที่ดูอยู่ (href เดิม · token เดิม) ก่อน: `pick` ∈ {OPEN, LOW} ⇒ รีเฟรช · ไม่ใช่ ⇒ gone + ลิงก์ทางเลือก (ทางเดิมของ §1.3 ข้อ 6) · ทางอัตโนมัติถาม `/live` อยู่แล้วก่อนรีเฟรช · ก่อนทุก `want()` (= `router.refresh()`) เรียก `pin(href)` (`BookLive.tsx:29`) — ใส่ `t` ของลิงก์สดลง URL ด้วย `history.replaceState` (Next ซิงก์เข้า router · `refresh()` ใช้ `canonicalUrl` — อ่านจาก `app-router.js` + `refresh-reducer.js` ของ node_modules) ⇒ คำขอรีเฟรชระบุรอบเสมอ ⇒ ชั้นเซิร์ฟเวอร์ปิดช่องมิลลิวินาที · `useRouter` ยังอยู่ใน `BookLiveRefresh.tsx` เท่านั้น (ไม่แก้ไฟล์นั้น) · ไม่มี `router.replace`
- **R2** `BookLive.tsx:113-121`: `wake(gap)` ใช้ทั้ง `visibilitychange` และ `online` — ซ่อนอยู่ ⇒ ไม่ทำ · หยุดเพราะผิดพลาดครบ 3 ⇒ ล้างตัวนับ + `done=false` + ถามเมื่อห่างครั้งก่อน ≥ 60 วิ (ไม่ถึง ⇒ tick ถามเมื่อครบ) · `online` ตอนไม่ได้หยุด ⇒ ไม่ทำอะไร · 429 ยังกันด้วย `k.wait` ใน `ask` (ไม่เปลี่ยน)
- **R3** `BookLive.tsx:88-91,122,132` + `BookSelect.tsx:234,265`: ปุ่มถือที่ทั้งสอง (แผงหลัก + แถบล่าง) มี `data-book-hold` + สไตล์ `aria-disabled:` · gone ⇒ ตั้ง `aria-disabled="true"` · ตัวฟัง `submit` แบบ capture บน window (ไม่ passive) กันการส่งฟอร์มที่มีปุ่ม `data-book-hold` (`preventDefault` + `stopPropagation` ⇒ server action ของ React ไม่ทำงาน) · ตัวเลขคงเดิม · ปิด JS ⇒ ไม่มีตัวเกาะ ⇒ ไม่มีผล
- **งบ (git diff --numstat เทียบ 5d6c2d79c):** `BookLive.tsx` +29/−10 (งบ +30 · 162→181 บรรทัด) · `BookLiveRefresh.tsx` 0 (งบ +10) · กลุ่มเซิร์ฟเวอร์ (`trips-public.ts`) +3/−1 (งบ +15) · ปุ่มจอง `BookSelect.tsx` +2/−2 (งบ +6) · ไม่มีไฟล์ใหม่ · ไม่มี `"use client"` ใหม่
- **แดงที่ตรึงพฤติกรรมเดิม (ไม่แก้ข้อสอบ · ไม่ดัดโค้ด):** w1.5b C-1 (≤ 170 บรรทัด · มติรอบ 14 ให้ +30) · w1.5b C-8 ตัวควบคุมบวก [0,0,""] — ตัวจำลองไม่มี `location`/`history` ⇒ `pin()` โยน ReferenceError ใน try ⇒ นับเป็นผิดพลาด ไม่รีเฟรช (ตัวจำลองต้องเพิ่ม location/history ให้ R1) · w1.5a S-1 (BookLive 181 > 170) · w1.5a S-5 (ปุ่มถือที่ 2 บรรทัดถูกแก้ = R3)
- **แดงจากฐานเลื่อน (ไม่ใช่งานรอบนี้):** w1.5b S-1/S-2 · w1.2 S-10 — ไฟล์ `capacity*.ts` `permissions.ts` `agency/index.ts` `labels.ts` `trips-lane-a14.mts` `modules/trips/{index,jobs,quota}.ts` ต่างจาก session/trips ใหม่ (502bf4cf5 · รวม A1.4a2) ที่เลนยังไม่รวม · `git diff HEAD` ของรอบนี้มีแค่ 3 ไฟล์ข้างบน
- **ยังไม่ได้ยืนยัน:** เบราว์เซอร์จริง (ลำดับ t9 · replaceState+refresh บน Next รุ่นนี้ · ค่าที่ติ๊กหลังรีเฟรชเมื่อ URL ได้ `t` เพิ่ม — อ่านซอร์ส: `layout-router.js:488` ใช้ key ของ segment แบบไม่มี search ⇒ หน้าไม่ควร remount แต่ยังไม่ได้เห็นบนเบราว์เซอร์) · Safari · ขนาด JS (ไม่ได้ build · คาดโตไม่กี่ร้อยไบต์ใน chunk ตัวเกาะ) — ให้ผู้เขียนข้อสอบรอบ 4 ตรึง
- **ผลรัน r5 (`/root/trips-runs/l2-w15b-b5/summary.txt` · ไม่มี --base):** w1.5b 42/61 แดง S-1 S-2 C-1 C-8 (ข้าม 15) · w1.5a 22/40 แดง S-1 S-5 (ข้าม 16) · w1.2 98/99 แดง S-10 · typecheck 0 error exit 0 · fitness 54/54 — แดงทั้งหมดจัดกลุ่มตามสองข้อบน (ตรึงพฤติกรรมเดิม 4 · ฐานเลื่อน 3) · ไม่พบแดงจากข้อบกพร่องสินค้า

## ผู้เขียนข้อสอบ รอบ 4 (4 ธ.ค. 2569 · มติรอบ 14 · ผลิตภัณฑ์ fba88ced5 · รวมฐาน 502bf4cf5 = 04734b326 · build ของเลน BUILD_DONE rc=0 · `/root/trips-runs/l2-w15b-r4/`)
### ปรับข้อสอบ
- รวมฐาน A1.4a2: ชน 1 จุด (a1.4a1 import) — เก็บทั้งสองฝั่ง · t0.4d บรรทัด `!(fromW14b2Lane(ROOT, x) || fromW15Lane(ROOT, x))` → `&& !a && !b`
- งบ (ตารางเลน = SCOPE_B): BookLive 0/200 (C-1 ≤ 200) · BookLiveRefresh 0/50 (C-11 ≤ 50) · trips-public +105/−8 · BookSelect +16/−8 (รวม a+b +25/−11) · ตัวควบคุมขอบทุกแถว + w15ControlOk · w1.5a S-1 ตัวควบคุมตาราง a+b ตามงบใหม่ · w1.5a S-5 รับเฉพาะ 2 บรรทัดปุ่มถือที่เดิมตรงตัว และบรรทัดใหม่ต้อง = เดิม + `data-book-hold` + คลาส `aria-disabled:` (ตัวควบคุม: type/form เปลี่ยน ⇒ ไม่รับ)
- ตัวจำลอง: + location/history (บันทึก replaceState + จำนวน refresh ก่อนหน้า) · ปุ่ม data-book-hold · online/visibility · submit · C-8 ตัวควบคุมบวก: กดปุ่ม ⇒ ถาม /live ก่อนแล้วจึง refresh ครั้งที่ 2
- C-12 R1 (ถามก่อนรีเฟรช · FULL ⇒ gone ไม่แตะ URL · OPEN ⇒ replaceState t ก่อน refresh · อัตโนมัติ · URL มี t แล้วไม่ซ้ำ · กลายพันธุ์ 2 แบบจับได้) · C-13 R2 · C-14 R3 — เขียวทั้งหมด
- H-17 (R1 ลำดับ t9 + R3 บนเบราว์เซอร์) · H-18 (R1 ชั้นเซิร์ฟเวอร์) · H-19 (R2 บนเบราว์เซอร์ · ดัก /live ตอบ 503) · H-20 (ผลข้างเคียงของ R1 ชั้นเซิร์ฟเวอร์ — ตรึงข้อบกพร่อง)

### ผลบนเบราว์เซอร์จริง (w1.5b `--base` รอบที่ 3: 61/68 · แดง H-4 H-8 H-16 H-17 H-20 H-9 · knownRed H-15)
- **R1 ทางปุ่ม (M):** เปิดไม่มี t (รอบ 08:00) · ติ๊กของ · ถือ 2 ⇒ changed+ปุ่ม · เต็มก่อนกด · กด ⇒ ถาม /live (t ของ 08:00) ⇒ **gone FULL "รอบที่คุณดูอยู่เต็มแล้ว" + "ดูรอบและวันอื่น"** · ไม่มี RSC refresh · หัว/แผง/ช่องรอบยัง 08:00 · ค่าที่ติ๊กคง · URL ไม่เปลี่ยน · ลิงก์สดทุกคำขอมี t ของ 08:00 ✅ (ภาพ `shots/r1-M-after-update-full-th-390.png`)
- **R3:** ปุ่มถือที่ 2 ปุ่ม aria-disabled=true · คลิก / Enter / requestSubmit / ปุ่มแถบล่าง ⇒ POST 0 · hold 2→2 ✅ · ตัวควบคุม Z (ไม่มี gone): POST 1 · hold 0→1 · ไปหน้ากรอกผู้จอง ✅
- **R1 อัตโนมัติ (A):** ถือ 2 ⇒ รีเฟรชเอง · URL ได้ t ของ 08:00 (replaceState · history.length เท่าเดิม) · โฟกัส checkbox คง · แล้วเต็มระหว่างรอบถาม ⇒ gone FULL ไม่รีเฟรช ยัง 08:00 ✅
- **R2 (H-19 ✅):** 503 ที่ 61·121·181 ⇒ หยุด · ซ่อน+online ⇒ 0 · กลับมามองเห็น ⇒ 1 (250 วิ) · ตัวนับเริ่มใหม่ (310·370 หยุด) · online 30 วิหลังหยุด ⇒ ไม่ถามทันที · ครบ 60 วิ ⇒ 1 (430)
- **ชั้นเซิร์ฟเวอร์ (H-18 ✅):** t ของ 08:00 ที่ FULL/CLOSED/NOT_RUNNING ⇒ หัว 08:00 · ช่อง 0 สภาพจริง · ไม่มีฟอร์มถือที่ · book-cta ปิด · ไม่มีตัวเกาะ · ไม่มี t ⇒ 13:00 (ตัวควบคุม) · ทั้งวันเต็ม ⇒ มี t = ไม่มี t (ก้อน W1.4 · ย้ายไปวันที่ 11 เหมือนเดิม) th/en
- **🔴 ข้อบกพร่อง D1 (ตำแหน่งเลื่อนหาย):** หน้าที่เปิดโดยไม่มี `t` (ทางปกติจากปฏิทิน) — การรีเฟรชทั้งปุ่ม (K) และอัตโนมัติ (A · H-4 A · H-16 A) หลัง `history.replaceState` เพิ่ม t ⇒ **scrollY 300 → 0 (กระโดดขึ้นบนสุด)** ทุกครั้ง 3 รอบรันติด · รอบ 3 (ไม่มี replaceState) ตำแหน่งเลื่อนคง (H-4 A ผ่าน) · หน้าที่ URL มี t อยู่แล้ว (H-4 C) ไม่เป็น · ค่าที่ติ๊ก/จำนวนคน/โฟกัส/history คง · Back ครั้งเดียวกลับหน้าร้าน ✅
- **🔴 ข้อบกพร่อง D2 (หน้ารอบที่ปักไว้แต่ขายไม่ได้):** t ของ 08:00 ที่เต็ม (วันเดียวกัน 13:00 ยังว่าง 8 · ร้านเปิดจองออนไลน์) ⇒ ปุ่ม "ไปชำระเงิน" ปิด + ข้อความ **"ยังไม่เปิดจองออนไลน์ — ติดต่อร้านเพื่อจอง"** (ผิด) · **ไม่มีลิงก์ "เลือกรอบ 13:00"** (ป้ายเลือกรอบแสดงเฉพาะเมื่อรอบที่เลือกได้ > 1) · หน้านี้คือปลายทางของ "ดูรอบและวันอื่น" ด้วย (…&t=<08:00>&e=SOLD_OUT): ก้อน W1.4 เสนอวันอื่น + ทริปอื่น แต่ไม่เสนอรอบ 13:00 ของวันเดียวกัน ⇒ ลูกค้าที่ถูกตัดรอบถูกพาออกจากรอบที่ยังว่าง (ภาพ `shots/r1-direct-t-full-th-390.png` · `shots/r1-M-gone-link-destination-th-390.png`) · ก่อน r5 หน้าเดียวกันเลือก 13:00 ให้ (นั่นคือการย้ายเงียบที่ R1 ห้าม) — ต้องให้ผู้คุมเคาะว่าหน้าที่ปักรอบที่ขายไม่ได้ต้องแสดงอะไร (H-20 แดง)
- **JS:** P3.th/en 150,183 B (รอบ 3 149,948 ⇒ +235 B ≤ +1 KB) · P1.th 128,304 · H-15 คง knownRed W15-V5-CHAIN (เพดาน 150,972) · chunk รีเฟรช 262 B ยังโหลดเมื่อจำเป็น (A: live 61,4 วิ → chunk → RSC · C: กด → chunk → RSC)
- **H-9 (V8) แดง = ฐานเลื่อน:** diff โทเค็นเทียบค่าตั้งต้นรอบ 3 — เพิ่มเฉพาะข้อความ trips.json ของ T1.6b1 (d265ec11c · ICU plural/refund/agency) 78–138 โทเค็นต่อหน้า · ลบ 0 · ไม่มีอะไรจาก book · ยังไม่ rehash (ไม่อยู่ในคำสั่งรอบนี้)
- H-8 = หนี้ 3 เดิม · เซิร์ฟเวอร์ปิดแล้ว

### รอบ 4 ต่อ (8 ธ.ค. 2569 · หลังพักตามคำสั่งเจ้าของ · TRIPS-PROCESS-LEAN)
- รวมฐาน 69e15880f (A1.4a2 · T1.9b · T1.6b2) = 7c24022db · ชนในชุดข้อสอบเก่า 16 ไฟล์ ⇒ ใช้ฝั่งฐานเฉพาะก้อนที่ชน (กระบวนการใหม่) · `visual-trips.mts` รวมทั้งสองฝั่ง (ฉาก w1.5 ของผู้สร้าง + ฉาก t1.9b ของฐาน)
- w1.5b S-1 / C-1 / C-11 (บรรทัด) และ w1.5a S-1 / S-5 (ขอบเขต/บรรทัด) = **ข้อมูลพิมพ์ ไม่ใช่ด่าน** · ตัวควบคุมของตัวตัดสินยังรัน
- build ใหม่ BUILD_DONE rc=0 · ผลซ้ำกับวันที่ 4 ทุกข้อ: w1.5b `--base` 61/68 แดง H-4 H-8 H-16 H-17 H-20 H-9 · knownRed H-15 · w1.5a `--base` 34/40 แดง PC-4 (หน้า / ไม่มีข้อความ trips.bk ใน RSC แล้ว = ฐานเปลี่ยน) H-9 (V8 ฐานเลื่อน) H-12 (fragment ไม่นิ่ง — วันที่ 4 ผ่านในรอบซ้ำ) · ไม่มีเซิร์ฟเวอร์: w1.5b/w1.5a แดง 0 · w1.4 88/89 (S-1 ขอบเขต) · w1.2 98/99 (S-10 ขอบเขต) · w1.2b 72/72 · w1.1 83/84 (S-12 ขอบเขต proxy.ts) · fitness 54/54 · ข้อบกพร่อง D1 D2 ยืนยันซ้ำ
