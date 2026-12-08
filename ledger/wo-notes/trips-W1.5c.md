# wo-notes — TRIPS W1.5c (ผู้สร้าง รอบ 1 · 8–9 ธ.ค. 2569 · กิ่ง wip/trips-w1.5c จาก c9151bddf)

ใบ: `ledger/trips-briefs/W1.5.md` ส่วน "W1.5c — ใบสรุปปัจจุบัน" · เป้า V5 (JS โหลดแรก ≤ 134,428 B) + V1 (LCP p50 ≤ 2,000 ms · P2–P4 · 4G ช้า)

## V5 — สาย import ฝั่งเซิร์ฟเวอร์ของหน้าสินค้า
- **วิธีหาสาเหตุ:** กราฟ import (รวม `import()` แบบ dynamic · ตัดคอมเมนต์) จาก `src/app/book/[shop]/t/[productSlug]/page.tsx` ด้วยสคริปต์ `/root/trips-runs/l2-w15c-b1/graph.py` + `taint.py` (ไฟล์ "use client" ที่ไปถึง + ขอบที่ออกจากพื้นที่ /book·trips แล้วพาไปถึง) · Next นับ client component ที่ไปถึงผ่าน `import()` ฝั่งเซิร์ฟเวอร์ด้วย (พิสูจน์ด้วย build ข้างล่าง)
- **ขอบที่ 1 (TRIPS · ตัดแล้ว):** `platform/trips-public.ts` `trips-book.ts` `trips-self.ts` → barrel `modules/trips/index.ts` → `booking-screens.ts` → staff → calendar → ai → account/api → (import() ของ contacts-read) → `account/ui.tsx` → `account-v2/Dash*.tsx`
  - แก้: facade ที่สองแบบบาง `src/lib/modules/trips/public.ts` (ส่งออกเฉพาะชื่อที่สามไฟล์ platform ใช้ · ไม่ import จอหลังร้าน · ไม่ re-export จาก index) · สามไฟล์ import จาก `@/lib/modules/trips/public` แทน barrel (`trips-public.ts:27` · `trips-book.ts:45` · `trips-self.ts:27`) · fitness F2 คุมเฉพาะ module→module (platform/components ล้วงไฟล์ของ trips ได้อยู่แล้ว) ⇒ ไม่ต้องแก้กฎ
  - build หลังตัดขอบนี้อย่างเดียว: **150,304 B** (ไม่ลด) — ยังมีขอบที่ 2
- **ขอบที่ 2 (นอก TRIPS · ข้อเสนอ · commit แยก รอผู้คุมเคาะ):** `trips-public.ts:25` import `getPublicBranding` จาก `@/lib/branding/service` ซึ่งในทางเขียน `setBranding` มี `await import("@/lib/outbox-consumers")` → kanban-outbound → chat → ai → … → `account/ui.tsx` → Dash*
  - ทาง TRIPS ล้วนไม่มี: branding ห้ามอ่านแถว TenantBranding เอง (คอมเมนต์หัว `branding/service.ts` "ที่เดียวที่คำนวณโทเคนธีม")
  - ข้อเสนอที่แตะน้อยที่สุด: ย้ายทางอ่าน (ชนิด `PublicBranding`/`BrandingTokens` · ค่าปริยาย · แคช 60 วิ + `invalidateBrandingCache` · `tokensFrom` · `getBrandingTokens` · `getPublicBranding`) ไป `src/lib/branding/tokens.ts` (ไม่มี audit/outbox) · `service.ts` re-export ทุกชื่อเดิม และ `setBranding` ใช้ `invalidateBrandingCache` ตัวเดียวกัน (แคชตัวเดียว · พฤติกรรมเดิม) · `trips-public.ts:25` import จาก `@/lib/branding/tokens`
  - build หลังตัดทั้งสองขอบ: **131,031 B** (th/en เท่ากัน · 5 สคริปต์: webpack 2,214 · main-app 879 · page 2,727 · c066432d 63,319 · 79090 61,892 — ไม่มี 53282 (15,027 · บัญชี) และ 79902 (3,949 · next/link) แล้ว) · ข้อ H-15 ของ w1.5b `--base` **เขียวจริง**
  - ถ้าผู้คุมไม่รับการแตะ branding ⇒ revert commit "branding read split" แล้ว V5 กลับเป็น 150,304 B (ขอบที่ 1 ยังมีประโยชน์ — ตัดสายผ่าน barrel)

## V1 — จำนวนคำสั่ง SQL ต่อหน้า
- ตัวถ่วงจริง: ราคา — `quoteTripLine` ทีละใบ (ใบละ ~19 คำสั่ง: หน่วย · สินค้า · รอบ · ตัวเลือก · ประเภทคน · รายการเสริม · ราคา · ฤดู · กฎ · ต้นทุน + ค่าตั้ง 3 ชุด) · หน้า P2/P3 ขอ ~10 ใบ (ตารางราคา 5 ใบ + ราคาเริ่มของรอบอื่น + ตัวเลือก 4 ใบ)
- แก้: อ่านข้อมูลราคาของรอบ **ครั้งเดียวต่อรอบต่อคำขอ** (`loadPricingInput`) แล้วคิดทุกใบด้วย `resolveTripPrice(ข้อมูลชุดนั้น + คน/รายการเสริมของใบ)` — สองขั้นเดียวกับ `quoteTripLine` (`pricing.ts:314-326`) · ช่องทาง WEB ผู้ซื้อสาธารณะไม่มีเอเจนซี่/จุดรับ/โค้ด/แต้ม ⇒ คน/รายการเสริมไม่มีผลต่อการอ่าน
  - `modules/trips/public-catalog.ts` (`quoteOf` · Map ต่อรอบในตัวโหลดของคำขอนั้น) · `platform/trips-book.ts` `optionsOf` (ตัวแปรในฟังก์ชัน) — ไม่มีแคชระดับโมดูล/ข้ามคำขอ · ตัวเลขที่ว่าง/ที่นั่งยังอ่านสดทุกคำขอ (`listAvailability` · `loadBookDay` ไม่แตะ) · `summaryOf` (มีโซนรับส่ง) ยังใช้ `quoteTripLine` ตรง
  - ไม่แตะ pricing.ts / pricing-core.ts / money / capacity / booking.ts
- ตัวเลข (ข้อ V6 ของ w1.5a · ร้านชั่วคราว · นาฬิกาตรึง): P1 4 → 4 · **P2 161 → 91 · P3 161 → 91 · P4 177 → 107** · ร้านทดสอบของผู้สร้าง (10 วันมีรอบ): 189/189/205 → 91/91/107
- LCP (probe-trips-book `--perf` · 7 รอบ · 4G ช้า · ค่าก่อนจากใบ: 2,048–2,408): ดูตารางผลรันข้างล่าง

## เพิ่มตามผู้คุม (ระหว่างรอบ)
- w1.4 D3-1..D3-6: เขียวทั้งหมดหลังลดคิวรี (ฐานแดงที่ 99 > 97 ก่อนรอบนี้)
- w1.1 LG-2: คีย์ `live.gone.*` `live.was.*` (รวม CHANGED) เขียนตรงตัวใน `book-i18n.ts:76-79` · `cta.pinned.FULL|CLOSED|NOT_RUNNING` ผ่านแผนที่ตรงตัวใน `BookProduct.tsx:39` · ผลลัพธ์เท่าเดิม ⇒ LG-2 เขียว

## ผลรัน (build สุดท้าย · `/root/trips-runs/l2-w15c-b1/summary.txt`)
- **V5:** 150,304 → **131,031 B** (th/en · แคชเย็น encoded · หลังตัดขอบ branding) · w1.5b `--base` H-15 ✅
- **V1 LCP p50 (4G ช้า · 7 รอบ):** วัด 03:49–03:54 UTC 9 ธ.ค. (งานฐานจบตามผู้คุม · load avg 3.3 · pgrep ยังเห็นชื่อสคริปต์ฐาน): P2 th 1,736 · P2 en 1,960 (IQR 12.7%) · P3 th 1,704 · P3 en 1,632 · P4 th 1,716 · P4 en 1,700 · TTFB p50 493–547 ms (เดิม 740–935) · รอบก่อนหน้าตอนเครื่องไม่ว่าง (02:42): 1,676–1,792
- **HTML:** H-9 (V8) ✅ ทั้ง w1.5a/w1.5b `--base` · ราคา/ตัวเลือกคิดจากข้อมูลชุดเดียวกับเดิม (ไม่ได้ diff HTML หน้า /book ก่อน/หลังโดยตรง)
- แดง: S-2/S-1/S-10/S-12 (ขอบเขตใบเก่า — ไฟล์ที่ใบนี้แตะ) · w1.4 S-2 (migration agency_a15 จากฐาน) · w1.1 PC-4 (ตรึง `export async function getPublicBranding` ใน branding/service.ts — แดงเพราะข้อเสนอแยก branding) · w1.5b H-8 (หนี้ 3 เดิม) · w1.5a H-12 (ไม่นิ่งเมื่อเครื่องหนัก · หนี้ในมติรอบ 15)

## ผู้เขียนข้อสอบ W1.5c รอบ 1 (8 ธ.ค. 2569 · build ก่อน c9151bddf / หลัง d8c54215d บนเลน l2 · `/root/trips-runs/l2-w15c-r1/`)
- **HTML ลูกค้าก่อน/หลัง (เครื่องมือใหม่ `scripts/qc-trips-w1.5c-html.mts` · setup/capture/diff/cleanup):** ร้านชั่วคราว `trips-w15ccap-*` ตัวเดียวคงอยู่ระหว่างสอง build (ไม่มีการเขียนระหว่างเก็บ): วันเดียวสองรอบ · รอบมีราคาของตัวเอง (4,200) · ราคาช่วงพิเศษ (3,900) · กติกาจองก่อนที่หมดอายุแล้ว/ยังไม่เริ่ม · รายการเสริมต่อคน (ทดลองดำน้ำ 1,900) + ต่อการจอง (อุปกรณ์ 500) · ค่าอุทยานเก็บแทน · วันเต็ม · วันเหลือ 1 · การจอง 1 รายการผ่านเส้นจริง (startBookHold → confirmBookHold) — 13 หน้า × th/en = 26 หน้า (หน้าร้าน · P2 · P3 ×5 สภาพ · P4 ×3 · ขั้นคน/รายการเสริม n.ADULT=2 + ติ๊ก 2 รายการ · my/[token])
  - ตัวตัด (กฎทั้งหมดพิมพ์ใน `html/diff-before-after.txt` · ตัวควบคุม: ค่า build ต่าง ⇒ เท่า · ราคา/ชื่อ export/ลิงก์ต่าง 1 ตัว ⇒ ต่าง): buildId · ชื่อไฟล์ static · nonce ของ script · เลขโมดูล/เลข chunk ในแถว RSC · รหัส server action · nonce ของฟอร์มถือที่ (ค่าต่อคำขอ) · ชุดแท็ก script chunk และรายการ chunk ของแถว RSC (จำนวน chunk ต่างตาม build — นับแยก) · เรียงแถว RSC
  - **ผล: เท่ากัน 26/26** · ต่างเฉพาะจำนวน chunk ของหน้าที่มีตัวเกาะ (แท็ก script 8 → 6 · ดิบเล็กลง 374 B) = ผลที่ตั้งใจของ V5 · หน้าร้าน/P2/my/ ไม่เปลี่ยนแม้แต่จำนวน chunk
- **V5 (H-15 ไม่มีช่องผ่อนหนี้แล้ว):** P1.th 128,304 · P3 th/en **131,031 B** ≤ 134,428 ✅ (รอบ 3: 149,948) · probe: P1 th/en 128,304 · P2–P4 th/en 131,031
- **V1 LCP p50 (probe `--perf` · 7 รอบ · 4G ช้า · load avg 4.7–9.4 ระหว่างวัด):** P2 th 1,616 · P2 en 1,904 · P3 th 1,696 · P3 en 1,720 · P4 th 1,836 · P4 en 1,820 · P2 en ซ้ำ 3 ครั้ง: 1,816 · 1,700 · 1,720 — ทุกค่า ≤ 2,000
- **V6 SQL:** P1 4 · P2 91 · P3 91 · P4 107
- ข้อสอบ: w1.1 PC-4 ORACLE-EDIT (getPublicBranding ประกาศที่เดียวใน branding/tokens.ts · service.ts ส่งต่อ · tokensCache ที่เดียว) · w1.5b S-6 ใหม่ (ไม่มีไฟล์ /book · platform trips-{public,book,self} import barrel `@/lib/modules/trips` · ตัวควบคุม 6 รูป) · H-15 ไม่มี KNOWNRED
